/* ZoneIQ API (Cloudflare Pages Functions + D1 binding "DB"). Every permission check lives here, not in the pages. */
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256));
}
const text = (v, max, name, required = true) => {
  const s = String(v ?? "").trim();
  if ((required && !s) || s.length > max) throw new Fail(400, "Check the " + name);
  return s;
};
const rupees = v => { const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 1e9) throw new Fail(400, "Check the amount"); return n; };

async function addUser(db, b, role) {
  const email = text(b.email, 200, "email").toLowerCase(), name = text(b.name, 100, "name");
  const password = String(b.password ?? "");
  if (password.length < 10 || password.length > 200) throw new Fail(400, "Password needs at least 10 characters");
  const salt = random();
  try {
    await db.prepare("INSERT INTO users (email,name,role,city,salt,hash) VALUES (?,?,?,?,?,?)")
      .bind(email, name, role, text(b.city, 60, "city", role === "pilot") || null, salt, await hashPassword(password, salt)).run();
  } catch (e) { if (String(e.message).includes("UNIQUE")) throw new Fail(409, "That email already has an account"); throw e; }
}

const cookie = (value, age) => `zq=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const token = request => (request.headers.get("cookie") || "").match(/(?:^|;\s*)zq=([0-9a-f]{64})/)?.[1];

async function route({ request, env }) {
  const db = env.DB, url = new URL(request.url), path = url.pathname.replace(/^\/api\/?/, ""), now = Math.floor(Date.now() / 1000);
  if (!db) throw new Fail(503, "Database is not connected yet");
  let b = {};
  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin || !(request.headers.get("content-type") || "").startsWith("application/json")) throw new Fail(403, "Blocked");
    b = await request.json().catch(() => { throw new Fail(400, "Bad request"); }) || {};
  }
  const POST = p => request.method === "POST" && path === p, GET = p => request.method === "GET" && path === p;

  // first admin account: needs the SETUP_KEY secret, and works only while there are no users
  if (POST("setup")) {
    if (!env.SETUP_KEY || await sha(String(b.key)) !== await sha(env.SETUP_KEY)) throw new Fail(403, "Wrong setup key");
    if (await db.prepare("SELECT 1 FROM users LIMIT 1").first()) throw new Fail(409, "Setup is already done");
    await addUser(db, b, "admin"); return json({ ok: true });
  }
  if (POST("login")) {
    const u = await db.prepare("SELECT * FROM users WHERE email=?").bind(String(b.email ?? "").trim().toLowerCase()).first();
    if (u && u.locked_until > now) throw new Fail(429, "Too many tries. Wait 15 minutes.");
    const ok = u && await hashPassword(String(b.password ?? "").slice(0, 200), u.salt) === u.hash;
    if (!ok) {
      if (u) await db.prepare("UPDATE users SET locked_until=CASE WHEN fails>=4 THEN ? ELSE locked_until END, fails=CASE WHEN fails>=4 THEN 0 ELSE fails+1 END WHERE id=?").bind(now + 900, u.id).run();
      throw new Fail(401, "Wrong email or password");
    }
    const t = random();
    await db.batch([
      db.prepare("UPDATE users SET fails=0 WHERE id=?").bind(u.id),
      db.prepare("DELETE FROM sessions WHERE expires<?").bind(now),
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").bind(await sha(t), u.id, now + 604800)
    ]);
    return json({ role: u.role, name: u.name }, 200, { "set-cookie": cookie(t, 604800) });
  }

  const t = token(request);
  const me = t && await db.prepare("SELECT u.id,u.name,u.role,u.city FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?").bind(await sha(t), now).first();
  if (!me) throw new Fail(401, "Please log in");
  const only = role => { if (me.role !== role) throw new Fail(403, "Not allowed"); };

  if (POST("logout")) { await db.prepare("DELETE FROM sessions WHERE token=?").bind(await sha(t)).run(); return json({ ok: true }, 200, { "set-cookie": cookie("", 0) }); }
  if (GET("me")) return json(me);
  if (POST("users")) { only("admin"); if (!["builder", "pilot", "admin"].includes(b.role)) throw new Fail(400, "Pick a role"); await addUser(db, b, b.role); return json({ ok: true }); }
  if (GET("pilots")) { only("admin"); return json((await db.prepare("SELECT id,name,city FROM users WHERE role='pilot' ORDER BY name").all()).results); }

  // a pilot's jobs: theirs, or open ones in their city that they haven't declined
  const forPilot = "(r.pilot_id=?1 OR (r.status='Assigned' AND r.assign='any' AND r.city=?2 AND NOT EXISTS (SELECT 1 FROM declines d WHERE d.request_id=r.id AND d.pilot_id=?1)))";
  if (GET("requests")) {
    // each role gets only its own columns: pilots never see price or budget, builders never see the fee
    const from = "FROM requests r JOIN users u ON u.id=r.builder_id LEFT JOIN users p ON p.id=r.pilot_id";
    const base = "r.id,r.city,r.area,r.deliverables,r.deadline,r.status,r.notes";
    let q;
    if (me.role === "admin") q = db.prepare(`SELECT ${base},r.budget,r.price,r.fee,r.assign,u.name AS builder,p.name AS pilot ${from} ORDER BY r.id`);
    else if (me.role === "builder") q = db.prepare(`SELECT ${base},r.budget,r.price,(r.pilot_id IS NOT NULL OR r.assign='house') AS shoot ${from} WHERE r.builder_id=? ORDER BY r.id`).bind(me.id);
    else q = db.prepare(`SELECT ${base},r.fee ${from} WHERE ${forPilot} ORDER BY r.id`).bind(me.id, me.city);
    return json((await q.all()).results);
  }
  if (POST("requests")) {
    only("builder");
    const r = await db.prepare("INSERT INTO requests (builder_id,city,area,deliverables,deadline,budget,notes) VALUES (?,?,?,?,?,?,?) RETURNING id")
      .bind(me.id, text(b.city, 60, "city"), text(b.area, 80, "area"), text(b.deliverables, 100, "deliverables"), text(b.deadline, 10, "deadline", false), rupees(b.budget || 0), text(b.notes, 1000, "notes", false)).first();
    return json({ id: r.id });
  }

  const m = request.method === "POST" && path.match(/^requests\/(\d+)\/(assign|approve|accept|decline|shot)$/);
  if (!m) throw new Fail(404, "Not found");
  const id = +m[1], act = m[2];
  const run = async q => { if (!(await q.run()).meta.changes) throw new Fail(409, "This job has already changed. Refresh and try again."); return json({ ok: true }); };
  if (act === "assign") {
    only("admin");
    const price = rupees(b.price), fee = rupees(b.fee);
    if (!price || fee > price) throw new Fail(400, "Pilot amount can't be higher than the price");
    const r = await db.prepare("SELECT city,deliverables FROM requests WHERE id=? AND status='New'").bind(id).first();
    if (!r) throw new Fail(409, "This job has already changed. Refresh and try again.");
    let status = "Assigned", assign = b.to, pilot = null;
    if (r.deliverables === "Existing tour") { status = "Delivered"; assign = "existing"; }
    else if (assign === "house") status = "Accepted";
    else if (assign === "one") {
      if (!await db.prepare("SELECT 1 FROM users WHERE id=? AND role='pilot' AND city=?").bind(+b.pilot, r.city).first()) throw new Fail(400, "Pick a pilot in " + r.city);
      pilot = +b.pilot;
    } else if (assign !== "any") throw new Fail(400, "Pick who shoots it");
    await db.prepare("DELETE FROM declines WHERE request_id=?").bind(id).run();
    return run(db.prepare("UPDATE requests SET status=?,assign=?,pilot_id=?,price=?,fee=? WHERE id=? AND status='New'").bind(status, assign, pilot, price, fee, id));
  }
  if (act === "approve") { only("admin"); return run(db.prepare("UPDATE requests SET status='Delivered' WHERE id=? AND (status='Shot' OR (status='Accepted' AND assign='house'))").bind(id)); }
  only("pilot");
  if (act === "accept") return run(db.prepare(`UPDATE requests AS r SET status='Accepted',pilot_id=?1 WHERE r.id=?3 AND r.status='Assigned' AND ${forPilot}`).bind(me.id, me.city, id));
  if (act === "shot") return run(db.prepare("UPDATE requests SET status='Shot' WHERE id=? AND pilot_id=? AND status='Accepted'").bind(id, me.id));
  const job = await db.prepare(`SELECT r.assign FROM requests r WHERE r.id=?3 AND r.status='Assigned' AND ${forPilot}`).bind(me.id, me.city, id).first();
  if (!job) throw new Fail(409, "This job has already changed. Refresh and try again.");
  if (job.assign === "any") { await db.prepare("INSERT OR IGNORE INTO declines VALUES (?,?)").bind(id, me.id).run(); return json({ ok: true }); }
  return run(db.prepare("UPDATE requests SET status='New',pilot_id=NULL,assign=NULL,price=NULL,fee=NULL WHERE id=? AND pilot_id=? AND status='Assigned'").bind(id, me.id));
}

export async function onRequest(context) {
  try { return await route(context); }
  catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e); return json({ error: "Something went wrong" }, 500);
  }
}
