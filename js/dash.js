/* shared dashboard helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmtINR = n => "₹" + n.toLocaleString("en-IN");
function toast(msg) {
  let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2800);
}
/* drawers are modal: focus moves in, the page behind can't be reached, focus returns on close */
let opener = null;
const behind = on => $$("aside.side, main").forEach(el => el.inert = on);
function openDrawer(id) {
  opener = document.activeElement;
  const d = $("#" + id);
  d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
  d.classList.add("on"); $(".scrim").classList.add("on"); behind(true);
  const first = d.querySelector("input,select,textarea,button");
  if (first) first.focus();
}
function closeDrawers() {
  if (!$(".drawer.on")) return;
  $$(".drawer").forEach(d => d.classList.remove("on")); $(".scrim").classList.remove("on"); behind(false);
  if (opener && opener.isConnected) opener.focus();
}
document.addEventListener("click", e => {
  const o = e.target.closest("[data-open]"); if (o) openDrawer(o.dataset.open);
  if (e.target.closest("[data-close]") || e.target.classList.contains("scrim")) closeDrawers();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawers(); });
/* "2026-12-30" -> "30 Dec 2026" */
const fmtDate = s => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || "");
  return m ? `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[2] - 1]} ${m[1]}` : "";
};
/* redraw only when something changed, so the 15s refresh doesn't steal focus or a text selection */
function setHTML(sel, html) { const el = $(sel); if (el._html !== html) { el._html = html; el.innerHTML = html; } }

/* sidebar: phone menu, and highlight the section being read */
(function () {
  const side = $(".side"); if (!side) return;
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "menu-toggle"; btn.textContent = "Menu"; btn.setAttribute("aria-expanded", "false");
  side.querySelector(".logo").after(btn);
  const toggle = open => { side.classList.toggle("open", open); btn.setAttribute("aria-expanded", open); };
  btn.addEventListener("click", () => toggle(!side.classList.contains("open")));
  const links = $$('a.nav[href^="#"]', side);
  const mark = a => links.forEach(l => { l.classList.toggle("on", l === a); if (l === a) l.setAttribute("aria-current", "true"); else l.removeAttribute("aria-current"); });
  let picked = 0;
  side.addEventListener("click", e => { const a = e.target.closest("a.nav"); if (!a) return; toggle(false); if (links.includes(a)) { mark(a); picked = Date.now(); } });
  addEventListener("scroll", () => {
    if (Date.now() - picked < 800) return;
    let cur = links[0];
    links.forEach(l => { const t = $(l.getAttribute("href")); if (t && t.getBoundingClientRect().top < 140) cur = l; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = links[links.length - 1];
    mark(cur);
  }, { passive: true });
})();

/* phone layout stacks table rows, so each cell needs its column name */
$$("table.t").forEach(table => {
  const heads = $$("th", table).map(th => th.textContent.trim()), body = table.tBodies[0];
  const label = () => [...body.rows].forEach(tr => [...tr.cells].forEach((td, i) => { if (td.colSpan === 1 && heads[i]) td.dataset.label = heads[i]; }));
  new MutationObserver(label).observe(body, { childList: true }); label();
});
document.addEventListener("submit", e => {
  const f = e.target.closest("form[data-fake]"); if (!f) return;
  e.preventDefault(); closeDrawers(); toast(f.dataset.fake || "Saved (prototype, nothing stored)");
});
