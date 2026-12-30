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

// dates are compared as YYYY-MM-DD in India time
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const date = (v, name, required = true) => {
  const s = text(v, 10, name, required);
  if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || new Date(s + "T00:00:00Z").toJSON()?.slice(0, 10) !== s)) throw new Fail(400, "Check the " + name);
  return s;
};
const points = (v, min, max, name) => {
  const ok = Array.isArray(v) && v.length >= min && v.length <= max && v.every(p => Array.isArray(p) && p.length === 2 &&
    p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
  if (!ok) throw new Fail(400, `Check the ${name}: ${min} to ${max} points of [latitude, longitude]`);
  return JSON.stringify(v);
};
// certificate and insurance must both be on file and in date; the expiry day itself still counts
const cleared = c => !!(c && c.cert_no && c.cert_expiry >= today() && c.insurance_expiry >= today());
const paperwork = (db, id) => db.prepare("SELECT cert_no,cert_expiry,uin,insurance_expiry FROM compliance WHERE user_id=?").bind(id).first();
const missing002 = e => /no such table: (places|captures|compliance)\b/.test(String(e.message));

const cookie = (value, age) => `zq=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const token = request => (request.headers.get("cookie") || "").match(/(?:^|;\s*)zq=([0-9a-f]{64})/)?.[1];

async function route({ request, env }) {
  const db = env.DB, url = new URL(request.url), path = url.pathname.replace(/^\/api\/?/, ""), now = Math.floor(Date.now() / 1000);
  if (!db) throw new Fail(503, "Database is not connected yet");
  let b = {};
  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin || !(request.headers.get("content-type") || "").startsWith("application/json")) throw new Fail(403, "Blocked");
    const raw = await request.text();
    if (raw.length > 200000) throw new Fail(413, "That is too large to save");
    try { b = JSON.parse(raw) || {}; } catch { throw new Fail(400, "Bad request"); }
  }
  const POST = p => request.method === "POST" && path === p, GET = p => request.method === "GET" && path === p;

  // first admin account: needs the SETUP_KEY secret, and works only while there are no users
  // count the try first, in one statement, so parallel requests can't slip past the limit
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const limit = async (key, max) => {
    const r = await db.prepare("INSERT INTO attempts (key,n,until) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN until<?3 THEN 1 ELSE n+1 END, until=CASE WHEN until<?3 THEN ?2 ELSE until END RETURNING n")
      .bind(key, now + 900, now).first();
    if (r.n > max) throw new Fail(429, "Too many tries. Wait 15 minutes.");
  };
  if (POST("setup")) {
    if (await db.prepare("SELECT 1 FROM users LIMIT 1").first()) throw new Fail(409, "Setup is already done");
    await limit("setup|" + ip, 5);
    if (!env.SETUP_KEY || await sha(String(b.key)) !== await sha(env.SETUP_KEY)) throw new Fail(403, "Wrong setup key");
    await addUser(db, b, "admin"); return json({ ok: true });
  }
  if (POST("login")) {
    // limited per address, and per address + email, so a stranger can't lock the owner out
    const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200), mine = `login|${ip}|${email}`;
    await limit("ip|" + ip, 40);
    await limit(mine, 5);
    await limit("email|" + email, 100);
    const u = await db.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    // unknown emails do the same work and get the same answer
    const hash = await hashPassword(String(b.password ?? "").slice(0, 200), u ? u.salt : "no-such-user");
    if (!u || hash !== u.hash || await db.prepare("SELECT 1 FROM disabled WHERE user_id=?").bind(u.id).first()) throw new Fail(401, "Wrong email or password");
    const t = random();
    await db.batch([
      db.prepare("DELETE FROM attempts WHERE key=? OR until<?").bind(mine, now),
      db.prepare("DELETE FROM sessions WHERE expires<?").bind(now),
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").bind(await sha(t), u.id, now + 604800)
    ]);
    return json({ role: u.role, name: u.name }, 200, { "set-cookie": cookie(t, 604800) });
  }

  if (POST("leads")) { // public enquiry forms
    await limit("lead|" + ip, 5);
    if (!["builder", "pilot"].includes(b.kind)) throw new Fail(400, "Bad request");
    if (b.consent !== true) throw new Fail(400, "Please agree to be contacted");
    await db.prepare("INSERT INTO leads (kind,name,contact,details,created) VALUES (?,?,?,?,?)")
      .bind(b.kind, text(b.name, 100, "name"), text(b.contact, 200, "email or phone"), text(b.details, 1000, "details", false), today()).run();
    return json({ ok: true });
  }

  const t = token(request);
  const me = t && await db.prepare("SELECT u.id,u.name,u.role,u.city FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.id NOT IN (SELECT user_id FROM disabled)").bind(await sha(t), now).first();
  if (!me) throw new Fail(401, "Please log in");
  const only = role => { if (me.role !== role) throw new Fail(403, "Not allowed"); };

  if (POST("logout")) { await db.prepare("DELETE FROM sessions WHERE token=?").bind(await sha(t)).run(); return json({ ok: true }, 200, { "set-cookie": cookie("", 0) }); }
  if (GET("me")) {
    if (me.role !== "pilot") return json(me);
    try { const c = await paperwork(db, me.id); return json({ ...me, compliance: { ...c, ok: cleared(c) } }); }
    catch (e) { if (!missing002(e)) throw e; return json(me); }
  }
  const setPassword = async (id, password) => {
    if (password.length < 10 || password.length > 200) throw new Fail(400, "Password needs at least 10 characters");
    const salt = random();
    return db.prepare("UPDATE users SET salt=?,hash=? WHERE id=?").bind(salt, await hashPassword(password, salt), id);
  };
  if (POST("password")) { // your own password
    await limit("pw|" + me.id, 5);
    const u = await db.prepare("SELECT salt,hash FROM users WHERE id=?").bind(me.id).first();
    if (await hashPassword(String(b.current ?? "").slice(0, 200), u.salt) !== u.hash) throw new Fail(403, "Your current password is wrong");
    // log out every other device
    await db.batch([await setPassword(me.id, String(b.password ?? "")), db.prepare("DELETE FROM sessions WHERE user_id=? AND token<>?").bind(me.id, await sha(t)), db.prepare("DELETE FROM attempts WHERE key=?").bind("pw|" + me.id)]);
    return json({ ok: true });
  }
  if (GET("users")) {
    only("admin");
    return json((await db.prepare(`SELECT id,name,email,role,city,id IN (SELECT user_id FROM disabled) AS off,
      EXISTS (SELECT 1 FROM requests r WHERE r.builder_id=users.id OR r.pilot_id=users.id) OR EXISTS (SELECT 1 FROM captures c WHERE c.pilot_id=users.id) AS used
      FROM users ORDER BY role,name`).all()).results);
  }
  const manage = request.method === "POST" && path.match(/^users\/(\d+)\/(disable|enable|delete|password)$/);
  if (manage) {
    only("admin");
    const uid = +manage[1], what = manage[2];
    if (uid === me.id) throw new Fail(400, "Use the password page for your own account. You can't disable or delete yourself.");
    if (!await db.prepare("SELECT 1 FROM users WHERE id=?").bind(uid).first()) throw new Fail(404, "No such account");
    const logOut = db.prepare("DELETE FROM sessions WHERE user_id=?").bind(uid);
    // unfinished jobs of a pilot who is leaving go back to SPIM
    const release = db.prepare("UPDATE requests SET status='New',pilot_id=NULL,assign=NULL,price=NULL,fee=NULL WHERE pilot_id=? AND status IN ('Assigned','Accepted')").bind(uid);
    if (what === "password") await db.batch([await setPassword(uid, String(b.password ?? "")), logOut]);
    else if (what === "disable") await db.batch([db.prepare("INSERT OR IGNORE INTO disabled VALUES (?)").bind(uid), logOut, release]);
    else if (what === "enable") await db.prepare("DELETE FROM disabled WHERE user_id=?").bind(uid).run();
    else {
      // accounts with orders or shoots are kept so the records stay complete
      if (await db.prepare("SELECT 1 FROM requests WHERE builder_id=?1 OR pilot_id=?1 UNION SELECT 1 FROM captures WHERE pilot_id=?1 LIMIT 1").bind(uid).first())
        throw new Fail(409, "This account has orders or shoots. Disable it instead.");
      await db.batch([logOut, ...["compliance", "disabled"].map(x => db.prepare(`DELETE FROM ${x} WHERE user_id=?`).bind(uid)),
        db.prepare("DELETE FROM declines WHERE pilot_id=?").bind(uid), db.prepare("DELETE FROM users WHERE id=?").bind(uid)]);
    }
    return json({ ok: true });
  }
  if (POST("users")) { only("admin"); if (!["builder", "pilot", "admin"].includes(b.role)) throw new Fail(400, "Pick a role"); await addUser(db, b, b.role); return json({ ok: true }); }
  if (GET("pilots")) {
    only("admin");
    try {
      const rows = (await db.prepare("SELECT u.id,u.name,u.city,c.cert_no,c.cert_expiry,c.uin,c.insurance_expiry FROM users u LEFT JOIN compliance c ON c.user_id=u.id WHERE u.role='pilot' AND u.id NOT IN (SELECT user_id FROM disabled) ORDER BY u.name").all()).results;
      return json(rows.map(p => ({ ...p, ok: cleared(p) })));
    } catch (e) {
      if (!missing002(e)) throw e; // pilot list still works before 002.sql; "ok" is left out
      return json((await db.prepare("SELECT id,name,city FROM users WHERE role='pilot' AND id NOT IN (SELECT user_id FROM disabled) ORDER BY name").all()).results);
    }
  }
  const comp = request.method === "POST" && path.match(/^pilots\/(\d+)\/compliance$/);
  if (comp) {
    only("admin");
    if (!await db.prepare("SELECT 1 FROM users WHERE id=? AND role='pilot'").bind(+comp[1]).first()) throw new Fail(404, "No such pilot");
    await db.prepare("INSERT OR REPLACE INTO compliance (user_id,cert_no,cert_expiry,uin,insurance_expiry) VALUES (?,?,?,?,?)")
      .bind(+comp[1], text(b.cert_no, 40, "certificate number", false), date(b.cert_expiry, "certificate expiry", false), text(b.uin, 40, "drone UIN", false), date(b.insurance_expiry, "insurance expiry", false)).run();
    return json({ ok: true });
  }

  if (GET("leads")) { only("admin"); return json((await db.prepare("SELECT * FROM leads ORDER BY id DESC LIMIT 200").all()).results); }
  const lead = request.method === "POST" && path.match(/^leads\/(\d+)\/delete$/);
  if (lead) { only("admin"); await db.prepare("DELETE FROM leads WHERE id=?").bind(+lead[1]).run(); return json({ ok: true }); }

  if (GET("places")) {
    const [places, caps] = await db.batch([
      db.prepare("SELECT id,name,kind,city,geometry FROM places ORDER BY name"),
      db.prepare("SELECT c.id,c.place_id,c.date,c.status,c.path,c.footprint,c.note,c.pilot_id,u.name AS pilot_name FROM captures c LEFT JOIN users u ON u.id=c.pilot_id ORDER BY c.date,c.id")
    ]);
    const visible = caps.results.filter(c => me.role === "admin" || c.status === "approved" || (me.role === "pilot" && c.pilot_id === me.id));
    const shape = c => ({ id: c.id, date: c.date, status: c.status, ...(me.role === "admin" || (me.role === "pilot" && c.pilot_id === me.id) ? { pilot_name: c.pilot_name } : {}), path: JSON.parse(c.path), footprint: c.footprint ? JSON.parse(c.footprint) : null, note: me.role === "builder" || (me.role === "pilot" && c.pilot_id !== me.id) ? "" : c.note });
    return json(places.results.map(p => ({ ...p, geometry: JSON.parse(p.geometry), captures: visible.filter(c => c.place_id === p.id).map(shape) })));
  }
  if (POST("places")) {
    only("admin");
    if (!["road", "site"].includes(b.kind)) throw new Fail(400, "Pick road or site");
    const r = await db.prepare("INSERT INTO places (name,kind,city,geometry) VALUES (?,?,?,?) RETURNING id")
      .bind(text(b.name, 100, "name"), b.kind, text(b.city, 60, "city"), points(b.geometry, b.kind === "road" ? 2 : 3, 500, "shape")).first();
    return json({ id: r.id });
  }
  const shot = request.method === "POST" && path.match(/^places\/(\d+)\/captures$/);
  if (shot) {
    if (me.role === "builder") throw new Fail(403, "Not allowed");
    if (!await db.prepare("SELECT 1 FROM places WHERE id=?").bind(+shot[1]).first()) throw new Fail(404, "No such place");
    const day = date(b.date, "shoot date");
    if (day > today()) throw new Fail(400, "The shoot date can't be in the future");
    // a capture needs a flight path, a drawn footprint, or both
    const footprint = b.footprint == null ? null : points(b.footprint, 3, 2000, "covered area");
    const flight = footprint && (b.path == null || (Array.isArray(b.path) && !b.path.length)) ? "[]" : points(b.path, 2, 2000, "flight path");
    const r = await db.prepare("INSERT INTO captures (place_id,pilot_id,date,status,path,footprint,note) VALUES (?,?,?,?,?,?,?) RETURNING id")
      .bind(+shot[1], me.role === "pilot" ? me.id : null, day, me.role === "admin" ? "approved" : "pending", flight, footprint, text(b.note, 500, "note", false)).first();
    return json({ id: r.id });
  }
  const spot = request.method === "POST" && path.match(/^places\/(\d+)\/(update|delete)$/);
  if (spot) {
    only("admin");
    const pid = +spot[1];
    if (!await db.prepare("SELECT 1 FROM places WHERE id=?").bind(pid).first()) throw new Fail(404, "No such place");
    if (spot[2] === "update") await db.prepare("UPDATE places SET name=?,city=? WHERE id=?").bind(text(b.name, 100, "name"), text(b.city, 60, "city"), pid).run();
    else await db.batch([db.prepare("DELETE FROM captures WHERE place_id=?").bind(pid), db.prepare("DELETE FROM places WHERE id=?").bind(pid)]);
    return json({ ok: true });
  }
  const drop = request.method === "POST" && path.match(/^captures\/(\d+)\/delete$/);
  if (drop) {
    // SPIM can delete any shoot; a pilot only their own while it is still waiting
    if (me.role === "builder") throw new Fail(403, "Not allowed");
    const q = me.role === "admin" ? db.prepare("DELETE FROM captures WHERE id=?").bind(+drop[1])
      : db.prepare("DELETE FROM captures WHERE id=? AND pilot_id=? AND status='pending'").bind(+drop[1], me.id);
    if (!(await q.run()).meta.changes) throw new Fail(409, "You can't delete this shoot, or it is already gone");
    return json({ ok: true });
  }
  const ok = request.method === "POST" && path.match(/^captures\/(\d+)\/approve$/);
  if (ok) {
    only("admin");
    if (!(await db.prepare("UPDATE captures SET status='approved' WHERE id=? AND status='pending'").bind(+ok[1]).run()).meta.changes) throw new Fail(409, "Already approved, or no such shoot");
    return json({ ok: true });
  }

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
    const deadline = date(b.deadline, "deadline", false);
    if (deadline && deadline < today()) throw new Fail(400, "The deadline can't be in the past");
    const v = [me.id, text(b.city, 60, "city"), text(b.area, 80, "area"), text(b.deliverables, 100, "deliverables")];
    // check and insert in one statement, so a double click can't create two
    const r = await db.prepare("INSERT INTO requests (builder_id,city,area,deliverables,deadline,budget,notes) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE NOT EXISTS (SELECT 1 FROM requests WHERE builder_id=?1 AND city=?2 AND area=?3 AND deliverables=?4 AND status='New') RETURNING id")
      .bind(...v, deadline, rupees(b.budget || 0), text(b.notes, 1000, "notes", false)).first();
    if (!r) throw new Fail(409, "You already have this request waiting with SPIM");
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
      if (!await db.prepare("SELECT 1 FROM users WHERE id=? AND role='pilot' AND city=? AND id NOT IN (SELECT user_id FROM disabled)").bind(+b.pilot, r.city).first()) throw new Fail(400, "Pick a pilot in " + r.city);
      if (!cleared(await paperwork(db, +b.pilot))) throw new Fail(409, "This pilot's certificate or insurance is missing or expired");
      pilot = +b.pilot;
    } else if (assign !== "any") throw new Fail(400, "Pick who shoots it");
    await db.prepare("DELETE FROM declines WHERE request_id=?").bind(id).run();
    return run(db.prepare("UPDATE requests SET status=?,assign=?,pilot_id=?,price=?,fee=? WHERE id=? AND status='New'").bind(status, assign, pilot, price, fee, id));
  }
  if (act === "approve") { only("admin"); return run(db.prepare("UPDATE requests SET status='Delivered' WHERE id=? AND (status='Shot' OR (status='Accepted' AND assign='house'))").bind(id)); }
  only("pilot");
  if (act === "accept" && !cleared(await paperwork(db, me.id))) throw new Fail(409, "Your certificate or insurance is missing or expired. Ask SPIM to update it.");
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
    if (missing002(e)) return json({ error: "Database update needed: run db/002.sql in the D1 console" }, 503);
    console.error(e); return json({ error: "Something went wrong" }, 500);
  }
}
