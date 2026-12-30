/* Home page: the sample coverage map and gentle reveal on scroll. */
(function () {
  // "Apply as a pilot" opens the pilot side of the contact form
  document.querySelectorAll("[data-pilot]").forEach(a => a.addEventListener("click", () => document.querySelector('[data-ctab="pilot"]').click()));
  if ("IntersectionObserver" in window) {
    document.documentElement.classList.add("js");
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(el => io.observe(el));
  }

  const box = document.getElementById("hero-map"), $ = id => document.getElementById(id);
  if (!window.L) { box.textContent = ""; return; }
  const phone = matchMedia("(max-width:920px)").matches;
  const map = L.map(box, { zoomControl: false, scrollWheelZoom: false, dragging: !phone, attributionControl: true });
  map.attributionControl.setPrefix(false);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" }).addTo(map);
  // on a wide screen the card covers the left third, so the places sit to the right of it
  map.setView([17.4125, phone ? 78.3440 : 78.3330], phone ? 14 : 15);

  // made-up sample places
  const green = "#34d399", amber = "#fbbf24";
  const places = [
    { name: "Sample site A", type: "Site", pct: 100, note: "filmed this month", color: green, site: [[17.4172, 78.3405], [17.4176, 78.3452], [17.4140, 78.3458], [17.4136, 78.3410]] },
    { name: "Sample site B", type: "Site", pct: 62, note: "part still to film", color: green, site: [[17.4098, 78.3372], [17.4100, 78.3420], [17.4066, 78.3424], [17.4064, 78.3375]], done: [[17.4098, 78.3372], [17.4099, 78.3402], [17.4065, 78.3405], [17.4064, 78.3375]] },
    { name: "Sample road C", type: "Road", pct: 100, note: "filmed this month", color: green, road: [[17.4195, 78.3345], [17.4160, 78.3372], [17.4125, 78.3386], [17.4090, 78.3448], [17.4078, 78.3490]] },
    { name: "Sample road D", type: "Road", pct: 100, note: "filmed 8 months ago", color: amber, road: [[17.4125, 78.3386], [17.4118, 78.3345], [17.4088, 78.3318], [17.4046, 78.3312]] }
  ];
  function show(p) {
    $("pc-name").textContent = p.name; $("pc-pct").textContent = p.pct + "%";
    $("pc-sub").textContent = p.type + " · " + p.note; $("pc-bar").style.width = p.pct + "%"; $("pc-bar").style.background = p.color;
  }
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  places.forEach(p => {
    let layers;
    if (p.site) {
      layers = [L.polygon(p.site, { color: "#fff", weight: 2, dashArray: p.done ? "6 6" : null, fillColor: p.color, fillOpacity: p.done ? 0 : .32 })];
      if (p.done) layers.push(L.polygon(p.done, { stroke: false, fillColor: p.color, fillOpacity: .38 }));
    } else {
      layers = [L.polyline(p.road, { color: "#0d0920", weight: 10, opacity: .55 }), L.polyline(p.road, { color: p.color, weight: 5 })];
    }
    layers.forEach(l => {
      l.addTo(map).on("mouseover click", () => show(p));
      const el = l.getElement();
      // roads draw themselves once; the drawing class is removed so zooming can't cut them short
      if (el && p.road && !still && el.getTotalLength) {
        el.style.setProperty("--len", el.getTotalLength()); el.classList.add("draw");
        el.addEventListener("animationend", () => el.classList.remove("draw"), { once: true });
      }
    });
  });
  show(places[1]);
})();
