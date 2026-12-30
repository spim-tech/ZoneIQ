/* shared dashboard helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmtINR = n => "₹" + n.toLocaleString("en-IN");

const ICONS = {
  home: "M4 11l8-7 8 7M6 10v10h12V10", orders: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", check: "M20 6L9 17l-5-5",
  papers: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5", demand: "M5 20V10M12 20V4M19 20v-7", mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  users: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 6.5M18 14.5a6 6 0 013.5 5.5",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14", lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3", out: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01", money: "M7 6h10M7 10h10M7 6c8 0 8 8 0 8l7 6", more: "M6 12h.01M12 12h.01M18 12h.01", close: "M6 6l12 12M18 6L6 18"
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ""}"${n === "more" ? ' stroke-width="3"' : ""}/></svg>`;
$$("[data-icon]").forEach(el => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));

function toast(msg) {
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); if (t.showPopover) t.popover = "manual"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on");
  // shown again each time so it sits above an open dialog
  if (t.popover) { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); }
  clearTimeout(t._h); t._h = setTimeout(() => { if (t.popover && t.matches(":popover-open")) t.hidePopover(); t.classList.remove("on"); }, 3200);
}
/* drawers are native modal dialogs: focus moves in, Escape closes, focus returns */
function openDrawer(id) {
  const d = $("#" + id);
  $$(".err", d).forEach(e => e.textContent = "");
  if (!d.open) d.showModal();
}
const closeDrawers = () => $$("dialog[open].drawer").forEach(d => d.close());
/* a confirm or one-field prompt. Resolves to true / the typed text, or null if dismissed. */
function ask({ title, text = "", ok = "Confirm", danger, input }) {
  return new Promise(done => {
    const d = document.createElement("dialog");
    d.className = "ask"; d.setAttribute("aria-labelledby", "ask-t");
    d.innerHTML = `<h2 id="ask-t"></h2><p class="lead"></p><form method="dialog" novalidate>
      ${input ? `<div class="field"><label class="f" for="ask-i"></label><input id="ask-i"><p class="err" role="alert"></p></div>` : ""}
      <div class="form-foot"><button class="btn" type="button" value="no">Cancel</button><button class="btn ${danger ? "danger" : "primary"}" value="yes"></button></div></form>`;
    $("h2", d).textContent = title; $("p.lead", d).textContent = text; $("button[value=yes]", d).textContent = ok;
    const i = $("input", d);
    if (i) { $("label", d).textContent = input.label; i.type = input.type || "text"; i.value = input.value || ""; if (input.max) i.maxLength = input.max; i.autocomplete = input.type === "password" ? "new-password" : "off"; }
    let result = null;
    $("button[value=no]", d).onclick = () => d.close();
    $("form", d).addEventListener("submit", e => {
      e.preventDefault();
      const problem = input && input.check && input.check(i.value);
      if (problem) { i.setAttribute("aria-invalid", "true"); $(".err", d).textContent = problem; return i.focus(); }
      result = i ? i.value : true; d.close();
    });
    d.addEventListener("close", () => { d.remove(); done(result); });
    document.body.appendChild(d); d.showModal();
    (i || $("button[value=no]", d)).focus();
  });
}
document.addEventListener("click", e => {
  const o = e.target.closest("[data-open]"); if (o) openDrawer(o.dataset.open);
  const c = e.target.closest("[data-close]"); if (c) c.closest("dialog").close();
  // a click on the dark area beside a drawer closes it
  if (e.target.matches("dialog.drawer")) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left) e.target.close(); }
  $$("details.menu[open]").forEach(m => { if (!m.contains(e.target) || e.target.closest("button")) m.open = false; });
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  $$("details.menu[open]").forEach(m => { m.open = false; $("summary", m).focus(); });
  $(".side")?.classList.remove("open"); $(".more-btn")?.setAttribute("aria-expanded", "false");
});
/* "2026-12-30" -> "30 Dec 2026" */
const fmtDate = s => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || "");
  return m ? `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[2] - 1]} ${m[1]}` : "";
};
/* redraw only when something changed, so the 15s refresh doesn't steal focus or a text selection */
function setHTML(sel, html) { const el = $(sel); if (el._html !== html) { el._html = html; el.innerHTML = html; } }

/* building blocks */
const STEPS = ["New", "Assigned", "Accepted", "Shot", "Delivered"];
const badge = s => `<span class="badge ${{ New: "", Assigned: "", Accepted: "warn", Shot: "warn", Delivered: "ok", Cancelled: "bad" }[s] ?? "mute"}">${esc(s)}</span>`;
const pipeline = s => s === "Cancelled" ? "" : `<ol class="steps" aria-label="Progress: ${esc(s)}">${STEPS.map((x, i) => `<li class="${i < STEPS.indexOf(s) ? "done" : i === STEPS.indexOf(s) ? "done now" : ""}">${x}</li>`).join("")}</ol>`;
const menu = (items, label) => items ? `<details class="menu end"><summary class="btn" aria-label="${esc(label)}">${icon("more")}</summary><div>${items}</div></details>` : "";
const empty = (title, text = "", extra = "") => `<div class="empty"><b>${esc(title)}</b>${esc(text)}${extra}</div>`;
/* title, sub and note are plain text; facts values, actions and menu items are trusted HTML */
const orderCard = o => `<article class="card order"><header><div><h3>${esc(o.title)}</h3><p>${esc(o.sub)}</p></div>${badge(o.status)}</header>
  ${pipeline(o.status)}<dl class="facts">${o.facts.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
  ${o.note ? `<p class="note">${esc(o.note)}</p>` : ""}
  ${o.actions || o.menu ? `<footer>${o.actions || ""}${menu(o.menu, "More actions for " + o.title)}</footer>` : ""}</article>`;
function setCount(name, n, hot) { $$(`[data-count="${name}"]`).forEach(el => { el.textContent = n || ""; el.classList.toggle("hot", !!hot); }); }

/* one view at a time, picked by the #hash */
(function () {
  const views = $$(".view"); if (!views.length) return;
  const side = $(".side"), more = $(".more-btn");
  const toggle = open => { side.classList.toggle("open", open); more.setAttribute("aria-expanded", open); };
  more.addEventListener("click", e => { e.stopPropagation(); toggle(!side.classList.contains("open")); });
  document.addEventListener("click", e => { if (!e.target.closest(".more")) toggle(false); if (e.target.closest(".more a")) toggle(false); });
  const title = document.title;
  const show = () => {
    const cur = views.find(v => "#" + v.id === location.hash) || views[0];
    views.forEach(v => v.hidden = v !== cur);
    $$("a.nav").forEach(a => { const on = a.getAttribute("href") === "#" + cur.id; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    if (more) more.classList.toggle("on", !!$(".more a.on"));
    closeDrawers(); scrollTo(0, 0);
  };
  addEventListener("hashchange", show); show();
})();

/* phone layout stacks table rows, so each cell needs its column name */
$$("table.t").forEach(table => {
  const heads = $$("th", table).map(th => th.textContent.trim()), body = table.tBodies[0];
  const label = () => [...body.rows].forEach(tr => [...tr.cells].forEach((td, i) => { if (td.colSpan === 1 && heads[i]) td.dataset.label = heads[i]; }));
  new MutationObserver(label).observe(body, { childList: true }); label();
});

/* show / hide a password */
$$(".pw").forEach(w => {
  const i = $("input", w), b = $("button", w);
  b.addEventListener("click", () => { const show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-pressed", show); });
});
