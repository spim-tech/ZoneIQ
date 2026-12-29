/* ZoneIQ landing page behaviours */
(function () {
  // mobile nav
  const mb = document.querySelector(".menu-btn"), ul = document.querySelector("nav.top ul");
  if (mb) {
    mb.addEventListener("click", () => {
      const open = ul.classList.toggle("open");
      mb.setAttribute("aria-expanded", open);
    });
    ul.addEventListener("click", e => { if (e.target.tagName === "A") ul.classList.remove("open"); });
  }

  // scroll reveal
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));

  // hero video fallback: drop the element if the file is missing
  const v = document.getElementById("hero-video");
  if (v) {
    const src = v.querySelector("source");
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
  ctabs.forEach(t => t.addEventListener("click", () => {
    ctabs.forEach(x => x.setAttribute("aria-selected", x === t));
    const b = t.dataset.ctab === "builder";
    builderFields.hidden = !b; pilotFields.hidden = b;
    ["bn", "be"].forEach(id => document.getElementById(id).required = b);
    ["cn", "ce"].forEach(id => document.getElementById(id).required = !b);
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
    btn.disabled = true; out.style.display = "block";
    try {
      const res = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send. Please try again.");
      out.textContent = "Thank you. We have your details and will be in touch.";
    } catch (x) { btn.disabled = false; out.textContent = x.message; }
  }));
})();
