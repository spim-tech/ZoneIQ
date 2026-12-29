/* shared dashboard helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmtINR = n => "₹" + n.toLocaleString("en-IN");
function toast(msg) {
  let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2800);
}
function openDrawer(id) { $("#" + id).classList.add("on"); $(".scrim").classList.add("on"); }
function closeDrawers() { $$(".drawer").forEach(d => d.classList.remove("on")); $(".scrim").classList.remove("on"); }
document.addEventListener("click", e => {
  const o = e.target.closest("[data-open]"); if (o) openDrawer(o.dataset.open);
  if (e.target.closest("[data-close]") || e.target.classList.contains("scrim")) closeDrawers();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawers(); });
// guard: show role in sidebar from fake login
(function () {
  const role = sessionStorage.getItem("zoneiq-role");
  const w = $("#who-role"); if (w && role) w.textContent = role + " (demo)";
})();
document.addEventListener("submit", e => {
  const f = e.target.closest("form[data-fake]"); if (!f) return;
  e.preventDefault(); closeDrawers(); toast(f.dataset.fake || "Saved (prototype, nothing stored)");
});
