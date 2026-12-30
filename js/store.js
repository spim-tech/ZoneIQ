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
    $("a[href='login.html']").addEventListener("click", async e => {
      e.preventDefault();
      try { await api("logout", {}); location.href = "login.html"; } catch (x) { if (x.status === 401) location.href = "login.html"; else toast(x.message); }
    });
    await render(me);
    drawAlerts();
    setInterval(() => { render(me).catch(e => { if (e.status === 401) location.replace("login.html"); }); drawAlerts(); }, 15000);
  } catch (e) {
    if (e.status === 401) location.replace("login.html");
    else { toast(e.message + " Retrying…"); setTimeout(() => location.reload(), 10000); }
  }
}
/* "New for you": changes to your orders since you last marked them as read */
let news = [];
async function drawAlerts() {
  try { news = await api("alerts"); } catch (e) { return; } // keeps what is on screen; the page itself reports errors
  let box = $("#news");
  if (!box) {
    box = document.createElement("section"); box.id = "news"; box.className = "card news"; box.setAttribute("aria-live", "polite");
    $("#news-slot").append(box);
    box.addEventListener("click", async e => {
      if (!e.target.closest("button")) return;
      try { await api("alerts/seen", { items: news.map(n => ({ id: n.id, state: n.state })) }); await drawAlerts(); } catch (x) { toast(x.message); }
    });
  }
  box.hidden = !news.length;
  document.title = document.title.replace(/^\(\d+\) /, "");
  if (news.length) document.title = `(${news.length}) ${document.title}`;
  setHTML("#news", `<div><b>New for you (${news.length})</b><button class="btn" type="button">Mark as read</button></div><ul>${news.map(n => `<li>${esc(n.msg)}</li>`).join("")}</ul>`);
}
/* Do something, show the result, redraw. An error from a form in a dialog stays beside the form. */
let busy = false, pressed = null;
// remember which button started the action, so it can be greyed out while saving
document.addEventListener("click", e => { pressed = e.target.closest("button") || pressed; }, true);
document.addEventListener("submit", e => { pressed = e.submitter || pressed; }, true);
async function act(fn, render) {
  if (busy) return toast("Still saving, one moment…"); // no double submits
  busy = true;
  const btn = pressed, box = btn && btn.isConnected ? btn.closest("dialog.drawer[open]") : null;
  if (btn) btn.disabled = true;
  if (box) $$(".err", box).forEach(e => e.textContent = "");
  try {
    const msg = await fn();
    if (box && !box.dataset.keep) box.close();
    if (msg) toast(msg);
  } catch (e) {
    const slot = box && box.open && $(".err", box);
    if (slot) slot.textContent = e.message; else toast(e.message);
  }
  await render().catch(() => {});
  if (btn) btn.disabled = false;
  busy = false;
}
