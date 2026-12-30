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
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics · Roads © OpenStreetMap" }).addTo(map);
  // on a wide screen the card covers the left third, so the places sit to the right of it
  map.setView([17.4125, phone ? 78.3440 : 78.3330], phone ? 14 : 15);

  // made-up sample places
  const green = "#34d399", amber = "#fbbf24";
  const places = [
    { name: "Sample site A", type: "Site", pct: 100, note: "filmed this month", color: green, site: [[17.4172, 78.3405], [17.4176, 78.3452], [17.4140, 78.3458], [17.4136, 78.3410]] },
    { name: "Sample site B", type: "Site", pct: 62, note: "part still to film", color: green, site: [[17.4098, 78.3372], [17.4100, 78.3420], [17.4066, 78.3424], [17.4064, 78.3375]], done: [[17.4098, 78.3372], [17.4099, 78.3402], [17.4065, 78.3405], [17.4064, 78.3375]] },
    { name: "Sample road C", type: "Road", pct: 100, note: "filmed this month", color: green, road: [[17.41931,78.33469],[17.4189,78.33535],[17.41862,78.33576],[17.41988,78.33667],[17.41997,78.33688],[17.41947,78.33772],[17.41909,78.33837],[17.41891,78.33867],[17.41863,78.33911],[17.41838,78.33954],[17.41826,78.33975],[17.4181,78.34002],[17.41767,78.34085],[17.41741,78.34137],[17.41722,78.34178],[17.41713,78.34198],[17.41695,78.34233],[17.41623,78.34379],[17.41589,78.34446],[17.41542,78.34534],[17.41492,78.34628],[17.41487,78.34653],[17.41476,78.34676],[17.41463,78.34702],[17.41458,78.34765],[17.41454,78.34788],[17.41452,78.34847],[17.41449,78.34873],[17.41448,78.34909],[17.41441,78.34954],[17.41417,78.34949],[17.41363,78.34937],[17.41287,78.34919],[17.41247,78.34915],[17.41212,78.34928],[17.41191,78.34935],[17.41162,78.34937],[17.41116,78.34949],[17.41077,78.34978],[17.40901,78.34866],[17.40837,78.34994],[17.4081,78.35061],[17.40776,78.35052],[17.40749,78.35048],[17.40728,78.34925],[17.40726,78.3492]] },
    { name: "Sample road D", type: "Road", pct: 100, note: "filmed 8 months ago", color: amber, road: [[17.41244,78.33859],[17.41214,78.34014],[17.41197,78.34109],[17.41173,78.3424],[17.41209,78.34013],[17.41255,78.3377],[17.41267,78.3371],[17.41273,78.33678],[17.41285,78.33628],[17.41299,78.33552],[17.41309,78.33502],[17.41319,78.33464],[17.41349,78.334],[17.41377,78.33344],[17.41353,78.33275],[17.41288,78.33235],[17.41214,78.33188],[17.41175,78.33164],[17.41145,78.33145],[17.41091,78.3311],[17.41063,78.33092],[17.41029,78.33073],[17.40873,78.33052],[17.40805,78.33041],[17.40767,78.33074],[17.40712,78.33181],[17.40643,78.33315]] }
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
