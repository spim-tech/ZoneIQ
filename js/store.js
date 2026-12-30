/* Talks to the ZoneIQ API. The server decides what each role may see and do. */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PAGES = { admin: "admin.html", builder: "builder.html", pilot: "pilot.html" };
async function api(path, body) {
  const res = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error("No connection. Check your internet and try again."); });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw Object.assign(new Error(data?.error || "Server is not available"), { status: res.status });
  return data;
}
/* Check the login, then draw, and redraw every 15 seconds so other people's changes appear. */
async function start(role, render) {
  try {
    const me = await api("me");
    if (me.role !== role) return location.replace(PAGES[me.role]);
    $("#who-role").textContent = me.name;
    $("a[href='login.html']").textContent = "Log out";
    $("a[href='login.html']").addEventListener("click", async e => {
      e.preventDefault();
      try { await api("logout", {}); location.href = "login.html"; } catch (x) { if (x.status === 401) location.href = "login.html"; else toast(x.message); }
    });
    await render(me);
    setInterval(() => render(me).catch(e => { if (e.status === 401) location.replace("login.html"); }), 15000);
  } catch (e) {
    if (e.status === 401) location.replace("login.html");
    else { toast(e.message + " Retrying…"); setTimeout(() => location.reload(), 10000); }
  }
}
/* Do something, show the result, redraw. */
let busy = false, pressed = null;
// remember which button started the action, so it can be greyed out while saving
document.addEventListener("click", e => { pressed = e.target.closest("button"); }, true);
document.addEventListener("submit", e => { pressed = e.submitter || pressed; }, true);
async function act(fn, render) {
  if (busy) return toast("Still saving, one moment…"); // no double submits
  busy = true;
  const btn = pressed;
  if (btn) btn.disabled = true;
  try { const msg = await fn(); closeDrawers(); if (msg) toast(msg); } catch (e) { toast(e.message); }
  await render().catch(() => {});
  if (btn) btn.disabled = false;
  busy = false;
}
