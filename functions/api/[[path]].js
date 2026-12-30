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

const noMessages = e => /no such table: messages\b/.test(String(e.message));
// how far a user has read a thread is kept in "seen" under a negative id, so it can never meet an order number
const threadKey = (rid, thread) => -(rid * 2 + (thread === "pilot" ? 1 : 0));
// run statements together with the message clean-up they need; works before db/007.sql too
async function withMessages(db, cleanup, statements) {
  try { return (await db.batch([...cleanup, ...statements])).slice(cleanup.length); }
  catch (e) { if (!noMessages(e)) throw e; return db.batch(statements); }
}

const cookie = (value, age) => `zq=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const token = request => (request.headers.get("cookie") || "").match(/(?:^|;\s*)zq=([0-9a-f]{64})/)?.[1];

async function route({ request, env }) {
  const db = env.DB, url = new URL(request.url), path = url.pathname.replace(/^\/api\/?/, ""), now = Math.floor(Date.now() / 1000);
  if (!db) throw new Fail(503, "Database is not connected yet");
  let b = {};
  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin || !(request.headers.get("content-type") || "").startsWith("application/json")) throw new Fail(403, "Blocked");
    const raw = await request.text();
    if (raw.length > (/^places\/\d+\/previews$/.test(path) ? 300000 : 200000)) throw new Fail(413, "That is too large to save");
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
    else if (what === "disable") {
      // the next pilot on a released job must not see this pilot's conversation with SPIM
      const talk = db.prepare("DELETE FROM messages WHERE thread='pilot' AND request_id IN (SELECT id FROM requests WHERE pilot_id=? AND status IN ('Assigned','Accepted'))").bind(uid);
      await withMessages(db, [talk], [db.prepare("INSERT OR IGNORE INTO disabled VALUES (?)").bind(uid), logOut, release]);
    }
    else if (what === "enable") await db.prepare("DELETE FROM disabled WHERE user_id=?").bind(uid).run();
    else {
      // accounts with orders or shoots are kept so the records stay complete
      if (await db.prepare("SELECT 1 FROM requests WHERE builder_id=?1 OR pilot_id=?1 UNION SELECT 1 FROM captures WHERE pilot_id=?1 LIMIT 1").bind(uid).first())
        throw new Fail(409, "This account has orders or shoots. Disable it instead.");
      // what a team member wrote stays in the threads as "SPIM" (author 0, as account numbers can be reused); anyone else's goes
      const theirs = [
        db.prepare("UPDATE messages SET user_id=0 WHERE user_id=?1 AND EXISTS (SELECT 1 FROM users WHERE id=?1 AND role='admin')").bind(uid),
        db.prepare("DELETE FROM messages WHERE user_id=?").bind(uid)
      ];
      await withMessages(db, theirs, [logOut, ...["compliance", "disabled", "seen"].map(x => db.prepare(`DELETE FROM ${x} WHERE user_id=?`).bind(uid)),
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
    const [places, caps, pics] = await db.batch([
      db.prepare("SELECT id,name,kind,city,geometry FROM places ORDER BY name"),
      db.prepare("SELECT c.id,c.place_id,c.date,c.status,c.path,c.footprint,c.note,c.pilot_id,u.name AS pilot_name FROM captures c LEFT JOIN users u ON u.id=c.pilot_id ORDER BY c.date,c.id"),
      db.prepare("SELECT id,place_id FROM previews ORDER BY id")
    ]);
    const visible = caps.results.filter(c => me.role === "admin" || c.status === "approved" || (me.role === "pilot" && c.pilot_id === me.id));
    const shape = c => ({ id: c.id, date: c.date, status: c.status, ...(me.role === "admin" || (me.role === "pilot" && c.pilot_id === me.id) ? { pilot_name: c.pilot_name } : {}), path: JSON.parse(c.path), footprint: c.footprint ? JSON.parse(c.footprint) : null, note: me.role === "builder" || (me.role === "pilot" && c.pilot_id !== me.id) ? "" : c.note });
    return json(places.results.map(p => ({ ...p, geometry: JSON.parse(p.geometry), captures: visible.filter(c => c.place_id === p.id).map(shape), previews: pics.results.filter(x => x.place_id === p.id).map(x => ({ id: x.id })) })));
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
    else await db.batch([db.prepare("DELETE FROM captures WHERE place_id=?").bind(pid), db.prepare("DELETE FROM previews WHERE place_id=?").bind(pid), db.prepare("DELETE FROM places WHERE id=?").bind(pid)]);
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

  // preview pictures of a place: SPIM adds them, anyone logged in can look
  const addPic = request.method === "POST" && path.match(/^places\/(\d+)\/previews$/);
  if (addPic) {
    only("admin");
    const pid = +addPic[1], data = String(b.data ?? "").match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
    let bytes;
    try { bytes = atob(data); } catch { bytes = ""; }
    if (!data || !bytes.startsWith("\xff\xd8\xff")) throw new Fail(400, "The picture must be a JPEG");
    if (bytes.length > 204800) throw new Fail(413, "The picture must be under 200 KB");
    if (!await db.prepare("SELECT 1 FROM places WHERE id=?").bind(pid).first()) throw new Fail(404, "No such place");
    const r = await db.prepare("INSERT INTO previews (place_id,data) SELECT ?1,?2 WHERE (SELECT COUNT(*) FROM previews WHERE place_id=?1)<4 RETURNING id").bind(pid, data).first();
    if (!r) throw new Fail(409, "A place can have 4 pictures. Delete one first.");
    return json({ id: r.id });
  }
  const pic = request.method === "GET" && path.match(/^previews\/(\d+)$/);
  if (pic) {
    const row = await db.prepare("SELECT data FROM previews WHERE id=?").bind(+pic[1]).first();
    if (!row) throw new Fail(404, "No such picture");
    return new Response(Uint8Array.from(atob(row.data), c => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  }
  const dropPic = request.method === "POST" && path.match(/^previews\/(\d+)\/delete$/);
  if (dropPic) {
    only("admin");
    if (!(await db.prepare("DELETE FROM previews WHERE id=?").bind(+dropPic[1]).run()).meta.changes) throw new Fail(404, "No such picture");
    return json({ ok: true });
  }

  // a pilot's jobs: theirs, or open ones in their city that they haven't declined
  const forPilot = "(r.pilot_id=?1 OR (r.status='Assigned' AND r.assign='any' AND r.city=?2 AND NOT EXISTS (SELECT 1 FROM declines d WHERE d.request_id=r.id AND d.pilot_id=?1)))";
  if (GET("requests")) {
    // each role gets only its own columns: pilots never see price or budget, builders never see the fee
    const from = "FROM requests r JOIN users u ON u.id=r.builder_id LEFT JOIN users p ON p.id=r.pilot_id LEFT JOIN order_extra x ON x.request_id=r.id";
    const paid = "(SELECT COALESCE(SUM(amount),0) FROM payments y WHERE y.request_id=r.id AND y.kind=";
    const base = "r.id,r.city,r.area,r.deliverables,r.deadline,r.status,r.notes";
    let q;
    if (me.role === "admin") q = db.prepare(`SELECT ${base},r.budget,r.price,r.fee,r.assign,r.pilot_id,u.name AS builder,p.name AS pilot,x.cancel_reason,x.cancelled_by,x.tour_url,${paid}'builder') AS paid,${paid}'pilot') AS paid_out ${from} ORDER BY r.id`);
    else if (me.role === "builder") q = db.prepare(`SELECT ${base},r.budget,r.price,(r.pilot_id IS NOT NULL OR r.assign='house') AS shoot,x.cancel_reason,x.cancelled_by,CASE WHEN r.status='Delivered' THEN x.tour_url END AS tour_url,${paid}'builder') AS paid ${from} WHERE r.builder_id=? ORDER BY r.id`).bind(me.id);
    else q = db.prepare(`SELECT ${base},r.fee,r.pilot_id IS ?1 AS mine,${paid}'pilot' AND y.pilot_id=?1) AS paid_out ${from} WHERE ${forPilot} ORDER BY r.id`).bind(me.id, me.city);
    const rows = (await q.all()).results;
    if (me.role === "admin") {
      const pays = (await db.prepare("SELECT id,request_id,kind,amount,date,ref FROM payments ORDER BY date,id").all()).results;
      rows.forEach(r => r.payments = pays.filter(y => y.request_id === r.id));
    }
    return json(rows);
  }

  // messages on an order. SPIM is in the middle: the builder and the pilot each have their own thread
  // with SPIM and can never read the other one.
  // unread = written by the other side, after the last message this user has seen
  const unread = async () => {
    const who = me.role === "admin" ? "u.role IN ('builder','pilot') AND ?1>0"
      : me.role === "builder" ? "m.thread='builder' AND r.builder_id=?1 AND m.user_id<>?1"
        : "m.thread='pilot' AND r.pilot_id=?1 AND m.user_id<>?1";
    try {
      return (await db.prepare(`SELECT m.request_id,m.thread,r.area,COUNT(*) AS n,MAX(m.id) AS last,MAX(u.name) AS name
        FROM messages m JOIN requests r ON r.id=m.request_id LEFT JOIN users u ON u.id=m.user_id
        LEFT JOIN seen s ON s.user_id=?1 AND s.request_id=-(m.request_id*2+(m.thread='pilot'))
        WHERE ${who} AND m.id>COALESCE(CAST(s.state AS INTEGER),0)
        GROUP BY m.request_id,m.thread ORDER BY last DESC`).bind(me.id).all()).results;
    } catch (e) { if (!noMessages(e)) throw e; return []; }
  };
  if (GET("messages/unread")) return json((await unread()).map(x => ({ request_id: x.request_id, thread: x.thread, n: x.n })));
  const chat = path.match(/^messages\/(\d{1,12})(\/read)?$/);
  if (chat && (request.method === "POST" || (request.method === "GET" && !chat[2]))) {
    const rid = +chat[1], wanted = request.method === "GET" ? url.searchParams.get("thread") : b.thread;
    const thread = me.role === "admin" ? wanted || "builder" : me.role;
    if (!["builder", "pilot"].includes(thread)) throw new Fail(400, "Bad request");
    if (wanted && wanted !== thread) throw new Fail(403, "Not allowed");
    const r = await db.prepare("SELECT r.builder_id,r.pilot_id,u.name AS builder,p.name AS pilot FROM requests r LEFT JOIN users u ON u.id=r.builder_id LEFT JOIN users p ON p.id=r.pilot_id WHERE r.id=?").bind(rid).first();
    // someone else's order (or a job only offered to a pilot) looks the same as a missing one
    if (!r || (me.role === "builder" && r.builder_id !== me.id) || (me.role === "pilot" && r.pilot_id !== me.id)) throw new Fail(404, "No such order");
    if (chat[2]) {
      const last = Number(b.last);
      if (!Number.isSafeInteger(last) || last < 1) throw new Fail(400, "Bad request");
      // only moves forward, and never past what the thread holds
      await db.prepare(`INSERT INTO seen (user_id,request_id,state) SELECT ?1,?2,CAST(MAX(id) AS TEXT) FROM messages WHERE request_id=?3 AND thread=?4 AND id<=?5 HAVING MAX(id) IS NOT NULL
        ON CONFLICT(user_id,request_id) DO UPDATE SET state=excluded.state WHERE CAST(excluded.state AS INTEGER)>CAST(seen.state AS INTEGER)`)
        .bind(me.id, threadKey(rid, thread), rid, thread, last).run();
      return json({ ok: true });
    }
    if (request.method === "GET") {
      const rows = (await db.prepare("SELECT m.id,m.user_id,m.body,m.created,u.name,u.role FROM messages m LEFT JOIN users u ON u.id=m.user_id WHERE m.request_id=? AND m.thread=? ORDER BY m.id DESC LIMIT 201").bind(rid, thread).all()).results;
      const messages = rows.slice(0, 200).reverse().map(m => {
        const spim = !m.role || m.role === "admin";
        // outside SPIM, nobody learns which team member wrote
        const from = me.role === "admin" ? m.name || "SPIM" : spim ? "SPIM" : m.name;
        return { id: m.id, body: m.body, created: m.created, from, spim, mine: me.role === "admin" ? spim : m.user_id === me.id };
      });
      return json({ thread, messages, more: rows.length > 200, ...(me.role === "admin" ? { builder: r.builder, pilot: r.pilot, pilot_id: r.pilot_id } : {}) });
    }
    if (typeof b.body !== "string" || !b.body.trim()) throw new Fail(400, "Write a message first");
    const body = b.body.trim();
    if (body.length > 1000) throw new Fail(400, "Keep the message under 1000 characters");
    // the team says which pilot it is writing to, so words for one pilot can't reach their replacement
    const to = me.role === "admin" && thread === "pilot" ? Number(b.to) : null;
    if (me.role === "admin" && thread === "pilot" && (!r.pilot_id || r.pilot_id !== to)) throw new Fail(409, r.pilot_id ? "The pilot on this order has changed. Check, then send again." : "No pilot is on this order yet");
    const perMinute = me.role === "admin" ? 60 : 15, perDay = me.role === "admin" ? 2000 : 300;
    const still = me.role === "builder" ? "builder_id=?3" : me.role === "pilot" ? "pilot_id=?3" : thread === "pilot" ? "pilot_id=?5" : "1";
    // the last message in the thread sent again within 20 seconds is a repeat, not a second message
    const repeat = "SELECT id FROM messages WHERE id=(SELECT MAX(id) FROM messages WHERE request_id=?1 AND thread=?2) AND user_id=?3 AND body=?4 AND created>datetime('now','-20 seconds')";
    const binds = [rid, thread, me.id, body, ...(still.includes("?5") ? [to] : [])];
    // checked and saved in one statement, so parallel requests can't slip past
    const saved = await db.prepare(`INSERT INTO messages (request_id,thread,user_id,body) SELECT ?1,?2,?3,?4
      WHERE EXISTS (SELECT 1 FROM requests WHERE id=?1 AND ${still}) AND NOT EXISTS (${repeat})
      AND (SELECT COUNT(*) FROM messages WHERE user_id=?3 AND created>datetime('now','-60 seconds'))<${perMinute}
      AND (SELECT COUNT(*) FROM messages WHERE user_id=?3 AND created>datetime('now','-1 day'))<${perDay} RETURNING id`).bind(...binds).first();
    if (saved) return json({ id: saved.id });
    const same = await db.prepare(repeat).bind(rid, thread, me.id, body).first();
    if (same) return json({ id: same.id });
    const sent = await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id=? AND created>datetime('now','-60 seconds')").bind(me.id).first();
    if (sent.n >= perMinute) throw new Fail(429, "You are sending too fast. Wait a minute.");
    const day = await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id=? AND created>datetime('now','-1 day')").bind(me.id).first();
    if (day.n >= perDay) throw new Fail(429, "That is the most messages for one day. Try again tomorrow.");
    throw new Fail(409, "This job has already changed. Refresh and try again.");
  }

  // "new for you": unread messages, and orders whose state this user hasn't marked as read
  const news = async () => {
    const mine = me.role === "admin" ? "1" : me.role === "builder" ? "r.builder_id=?1" : forPilot;
    const q = db.prepare(`SELECT r.id,r.area,r.status,x.cancelled_by,x.cancel_reason,
      (SELECT COALESCE(SUM(amount),0) FROM payments y WHERE y.request_id=r.id AND y.kind='${me.role === "pilot" ? "pilot" : "builder"}'${me.role === "pilot" ? " AND y.pilot_id=?1" : ""}) AS paid
      FROM requests r LEFT JOIN order_extra x ON x.request_id=r.id WHERE ${mine} ORDER BY r.id DESC`);
    const [talk, rows, read] = await Promise.all([
      unread(),
      (me.role === "admin" ? q : me.role === "builder" ? q.bind(me.id) : q.bind(me.id, me.city)).all(),
      db.prepare("SELECT request_id,state FROM seen WHERE user_id=?").bind(me.id).all()
    ]);
    const was = new Map(read.results.map(s => [s.request_id, s.state]));
    // a message alert uses the thread's read mark, so "Mark as read" and opening the thread agree
    const said = talk.map(x => ({ id: threadKey(x.request_id, x.thread), state: String(x.last),
      msg: `${x.n > 1 ? x.n + " new messages" : "New message"} from ${me.role !== "admin" ? "SPIM" : `${x.name} (${x.thread})`} on R-${x.request_id} (${x.area})` }));
    return said.concat(rows.results.map(r => {
      const state = me.role === "admin" ? r.status : r.status + "|" + r.paid, job = `R-${r.id} (${r.area})`;
      let msg = "";
      if (me.role === "admin") msg = r.status === "New" ? `New request ${job}` : r.status === "Shot" ? `${job} is shot and waiting for your check` : r.status === "Cancelled" && r.cancelled_by === "builder" ? `The builder cancelled ${job}` : "";
      else if (me.role === "builder") msg = r.status === "Cancelled" ? (r.cancelled_by === "admin" ? `SPIM cancelled ${job}: ${r.cancel_reason}` : "") : r.status === "New" ? "" : `${job} is now ${r.status}` + (r.paid ? `, ${"₹" + r.paid.toLocaleString("en-IN")} payment recorded` : "");
      else msg = r.status === "Assigned" ? `New job ${job}` : r.status === "Cancelled" ? `Job ${job} was cancelled` : r.status === "Delivered" ? `${job} was approved` + (r.paid ? `, ${"₹" + r.paid.toLocaleString("en-IN")} payout recorded` : "") : r.paid ? `Payout recorded for ${job}` : "";
      return { id: r.id, state, msg };
    }).filter(n => n.msg && was.get(n.id) !== n.state)).slice(0, 30);
  };
  if (GET("alerts")) return json(await news());
  if (POST("alerts/seen")) {
    // only what was on screen is marked, so a change that arrived meanwhile still shows
    const shown = new Map((Array.isArray(b.items) ? b.items.slice(0, 30) : []).map(i => [Number(i?.id), String(i?.state)]));
    const marks = (await news()).filter(n => shown.get(n.id) === n.state)
      .map(n => db.prepare("INSERT OR REPLACE INTO seen VALUES (?,?,?)").bind(me.id, n.id, n.state));
    if (marks.length) await db.batch(marks);
    return json({ ok: true });
  }

  const unpay = request.method === "POST" && path.match(/^payments\/(\d+)\/delete$/);
  if (unpay) {
    only("admin");
    if (!(await db.prepare("DELETE FROM payments WHERE id=?").bind(+unpay[1]).run()).meta.changes) throw new Fail(404, "That payment is already gone");
    return json({ ok: true });
  }
  const extra = request.method === "POST" && path.match(/^requests\/(\d+)\/(cancel|tour|pay)$/);
  if (extra) {
    const rid = +extra[1], what = extra[2];
    if (what !== "cancel") only("admin"); else if (me.role === "pilot") throw new Fail(403, "Not allowed");
    const r = await db.prepare("SELECT builder_id,pilot_id,status,price,fee FROM requests WHERE id=?").bind(rid).first();
    // a builder can't tell someone else's order from a missing one
    if (!r || (me.role === "builder" && r.builder_id !== me.id)) throw new Fail(404, "No such order");
    if (what === "cancel") {
      const reason = text(b.reason, 300, "reason", me.role === "admin");
      const from = me.role === "admin" ? "('New','Assigned','Accepted','Shot')" : "('New','Assigned')";
      const [done] = await db.batch([
        db.prepare(`UPDATE requests SET status='Cancelled' WHERE id=? AND status IN ${from}`).bind(rid),
        // written only if the line above cancelled it just now
        db.prepare("INSERT INTO order_extra (request_id,cancel_reason,cancelled_by) SELECT ?1,?2,?3 WHERE changes()>0 ON CONFLICT(request_id) DO UPDATE SET cancel_reason=?2,cancelled_by=?3").bind(rid, reason, me.role)
      ]);
      if (!done.meta.changes) throw new Fail(409, me.role === "admin" ? "This order is already delivered or cancelled" : "Work has already started. Ask SPIM to cancel it.");
      return json({ ok: true });
    }
    if (what === "tour") {
      const link = text(b.url, 500, "tour link", false);
      if (r.status === "Cancelled") throw new Fail(409, "This order is cancelled");
      let u = null;
      if (link) {
        try { u = new URL(link); } catch { }
        if (!u || u.protocol !== "https:" || u.username || u.password || !(u.hostname === "hookbot.in" || u.hostname.endsWith(".hookbot.in"))) throw new Fail(400, "Use a tour link that starts with https://hookbot.in/");
      }
      await db.prepare("INSERT INTO order_extra (request_id,tour_url) VALUES (?1,?2) ON CONFLICT(request_id) DO UPDATE SET tour_url=?2").bind(rid, u ? u.href : null).run();
      return json({ ok: true });
    }
    if (!["builder", "pilot"].includes(b.kind)) throw new Fail(400, "Pick who paid or was paid");
    const amount = rupees(b.amount), day = date(b.date, "payment date");
    if (!amount) throw new Fail(400, "Check the amount");
    if (day > today()) throw new Fail(400, "The payment date can't be in the future");
    const pilot = b.kind === "pilot" ? r.pilot_id : null;
    if (b.kind === "builder" && !r.price) throw new Fail(409, "Set a price on this order first");
    if (b.kind === "pilot" && (!pilot || !r.fee || r.status === "Assigned")) throw new Fail(409, "No pilot has taken this job");
    try {
      // the total can never pass the price (or the pilot's fee), even with two tabs open
      const col = b.kind === "builder" ? "price" : "fee";
      const res = await db.prepare(`INSERT INTO payments (request_id,kind,pilot_id,amount,date,ref) SELECT ?1,?2,?3,?4,?5,?6 WHERE ?4 + (SELECT COALESCE(SUM(amount),0) FROM payments WHERE request_id=?1 AND kind=?2 AND pilot_id IS ?3) <= (SELECT ${col} FROM requests WHERE id=?1)`)
        .bind(rid, b.kind, pilot, amount, day, text(b.ref, 100, "payment reference")).run();
      if (!res.meta.changes) throw new Fail(409, "That is more than is left to pay on this order");
    } catch (e) { if (String(e.message).includes("UNIQUE")) throw new Fail(409, "This payment is already recorded"); throw e; }
    return json({ ok: true });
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
  const changed = ([res]) => { if (!res.meta.changes) throw new Fail(409, "This job has already changed. Refresh and try again."); return json({ ok: true }); };
  const run = async q => changed([await q.run()]);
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
    // whoever is put on the job now starts with an empty pilot thread
    const clear = db.prepare("DELETE FROM messages WHERE thread='pilot' AND request_id=?1 AND EXISTS (SELECT 1 FROM requests WHERE id=?1 AND status='New')").bind(id);
    return changed(await withMessages(db, [clear], [db.prepare("UPDATE requests SET status=?,assign=?,pilot_id=?,price=?,fee=? WHERE id=? AND status='New'").bind(status, assign, pilot, price, fee, id)]));
  }
  if (act === "approve") { only("admin"); return run(db.prepare("UPDATE requests SET status='Delivered' WHERE id=? AND (status='Shot' OR (status='Accepted' AND assign='house'))").bind(id)); }
  only("pilot");
  if (act === "accept" && !cleared(await paperwork(db, me.id))) throw new Fail(409, "Your certificate or insurance is missing or expired. Ask SPIM to update it.");
  if (act === "accept") return run(db.prepare(`UPDATE requests AS r SET status='Accepted',pilot_id=?1 WHERE r.id=?3 AND r.status='Assigned' AND ${forPilot}`).bind(me.id, me.city, id));
  if (act === "shot") return run(db.prepare("UPDATE requests SET status='Shot' WHERE id=? AND pilot_id=? AND status='Accepted'").bind(id, me.id));
  const job = await db.prepare(`SELECT r.assign FROM requests r WHERE r.id=?3 AND r.status='Assigned' AND ${forPilot}`).bind(me.id, me.city, id).first();
  if (!job) throw new Fail(409, "This job has already changed. Refresh and try again.");
  if (job.assign === "any") { await db.prepare("INSERT OR IGNORE INTO declines VALUES (?,?)").bind(id, me.id).run(); return json({ ok: true }); }
  const talk = db.prepare("DELETE FROM messages WHERE thread='pilot' AND request_id=?1 AND EXISTS (SELECT 1 FROM requests WHERE id=?1 AND pilot_id=?2 AND status='Assigned')").bind(id, me.id);
  return changed(await withMessages(db, [talk], [db.prepare("UPDATE requests SET status='New',pilot_id=NULL,assign=NULL,price=NULL,fee=NULL WHERE id=? AND pilot_id=? AND status='Assigned'").bind(id, me.id)]));
}

export async function onRequest(context) {
  try { return await route(context); }
  catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    if (missing002(e)) return json({ error: "Database update needed: run db/002.sql in the D1 console" }, 503);
    if (/no such table: (order_extra|payments|previews|seen)\b/.test(String(e.message))) return json({ error: "Database update needed: run db/006.sql in the D1 console" }, 503);
    if (noMessages(e)) return json({ error: "Messages are not switched on yet: run db/007.sql in the D1 console" }, 503);
    console.error(e); return json({ error: "Something went wrong" }, 500);
  }
}
