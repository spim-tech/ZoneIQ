/* ZoneIQ landing page behaviours */
(function () {
  // mobile nav
  const mb = document.querySelector(".menu-btn"), ul = document.querySelector("nav.top ul");
  if (mb) {
    mb.addEventListener("click", () => {
      const open = ul.classList.toggle("open");
      mb.setAttribute("aria-expanded", open);
    });
    const shut = () => { ul.classList.remove("open"); mb.setAttribute("aria-expanded", "false"); };
    ul.addEventListener("click", e => { if (e.target.tagName === "A") shut(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") shut(); });
  }

  // scroll reveal
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));

  // hero video fallback: drop the element if the file is missing
  const v = document.getElementById("hero-video");
  if (v) {
    const src = v.querySelector("source:last-of-type"); // only when every format has failed
    src.addEventListener("error", () => v.remove());
    v.addEventListener("error", () => v.remove());
  }

  const D = (typeof ZONEIQ !== "undefined") ? ZONEIQ : null;

  // city -> area selectors (contact form, pilot teaser)
  if (D) {
    document.querySelectorAll(".city-select").forEach(sel => {
      sel.innerHTML = '<option value="">Select city</option>' + D.cities.map(c => `<option>${c}</option>`).join("");
      sel.addEventListener("change", () => {
        const t = document.getElementById(sel.dataset.target); if (!t) return;
        const list = D.areas.filter(a => a.city === sel.value);
        if (t.tagName === "SELECT") t.innerHTML = '<option value="">Select area</option>' + list.map(a => `<option>${a.area}</option>`).join("");
        else t.innerHTML = list.length ? list.map(a => `<label><input type="checkbox" value="${a.area}"> ${a.area}</label>`).join("") : "<small>Choose a city first</small>";
      });
    });
  }

  // 360 viewer
  if (!window.pannellum && document.getElementById("pano")) {
    document.getElementById("pano").innerHTML = '<p class="load-fail">The 360 viewer could not load. Check your connection and reload.</p>';
  }
  if (window.pannellum && document.getElementById("pano")) {
    try {
      pannellum.viewer("pano", {
        type: "equirectangular", panorama: "assets/sample-360.jpg",
        autoLoad: true, autoRotate: -2, showControls: true, compass: false, hfov: 100
      });
    } catch (e) { console.warn(e); }
  }

  // contact tabs
  const ctabs = document.querySelectorAll("[data-ctab]");
  const builderFields = document.getElementById("fields-builder"), pilotFields = document.getElementById("fields-pilot");
  // fields on the hidden tab are disabled, so a half-typed email there can't silently block sending
  function showTab(b) {
    ctabs.forEach(x => x.setAttribute("aria-selected", (x.dataset.ctab === "builder") === b));
    builderFields.hidden = !b; pilotFields.hidden = b;
    ["bn", "be"].forEach(id => document.getElementById(id).required = b);
    ["cn", "ce"].forEach(id => document.getElementById(id).required = !b);
    [[builderFields, !b], [pilotFields, b]].forEach(([box, off]) => box.querySelectorAll("input,select,textarea").forEach(i => i.disabled = off));
  }
  if (builderFields) showTab(true);
  ctabs.forEach(t => t.addEventListener("click", () => {
    showTab(t.dataset.ctab === "builder");
    const f = builderFields.closest("form"), btn = f.querySelector("button[type=submit]");
    if (btn.dataset.sent) { delete btn.dataset.sent; btn.disabled = false; f.querySelector(".success").style.display = "none"; }
  }));

  // enquiry forms: saved for the SPIM team
  const val = id => (document.getElementById(id) || {}).value || "";
  document.querySelectorAll("form[data-lead]").forEach(f => f.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = f.querySelector("button[type=submit]"), out = f.querySelector(".success");
    const ticked = () => [...f.querySelectorAll(".area-chips input:checked")].map(i => i.value).join(", ");
    const tab = f.dataset.lead === "pilot" ? "teaser" : (builderFields.hidden ? "pilot" : "builder");
    const body = tab === "teaser" ? { kind: "pilot", name: val("pn"), contact: val("pm"), details: [val("pc"), ticked(), val("pd"), val("pl")] }
      : tab === "pilot" ? { kind: "pilot", name: val("cn"), contact: val("ce"), details: [val("ccity"), ticked(), val("cd"), val("cl")] }
      : { kind: "builder", name: val("bn"), contact: val("be"), details: [val("bc"), val("ba"), val("barea"), val("bm")] };
    body.details = body.details.filter(Boolean).join(" · ").slice(0, 1000); body.consent = true;
    body.name = body.name.trim(); body.contact = body.contact.trim();
    const say = (text, bad) => { out.textContent = text; out.classList.toggle("error", !!bad); out.style.display = "block"; };
    if (!body.name) return say("Please enter your name.", true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contact) && !(tab === "teaser" && /^\+?[\d\s()-]+$/.test(body.contact) && body.contact.replace(/\D/g, "").length >= 8))
      return say(tab === "teaser" ? "Enter a valid email address or phone number." : "Enter a valid email address.", true);
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…"; out.style.display = "none";
    try {
      let res;
      try {
        res = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
      } catch (_) { throw new Error("No connection, so we can't confirm it was sent. Check your internet and try again."); }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(res.status >= 400 && res.status < 500 && data && data.error ? data.error : "Our server had a problem and your details were not saved. Please try again later.");
      btn.dataset.sent = "1"; say("Thank you. We have your details and will be in touch.");
    } catch (x) { btn.disabled = false; say(x.message, true); }
    btn.textContent = label;
  }));
})();
