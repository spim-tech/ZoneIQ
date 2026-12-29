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

  // hero stats from data
  const D = (typeof ZONEIQ !== "undefined") ? ZONEIQ : null;
  if (D) {
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set("stat-pilots", D.pilots.filter(p => p.status === "approved").length * 6 + "+");
    set("stat-cities", D.cities.length);
    set("stat-acres", "12,400+");
  }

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
  }));

  // fake form submits
  document.querySelectorAll("form[data-fake]").forEach(f => f.addEventListener("submit", e => {
    e.preventDefault();
    const s = f.querySelector(".success"); if (s) s.style.display = "block";
    f.querySelectorAll("button[type=submit]").forEach(b => b.disabled = true);
  }));

  // NOC placeholder
  document.querySelectorAll("[data-noc]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    alert("Placeholder: a lawyer-reviewed Content Licence & Consent Agreement will be linked here.");
  }));
})();
