/* Hero banner background: a real Leaflet map (free tiles) with an overlay, showing the areas where
   drone pilots / footage are available, per city. Data comes from data.js. */
(function () {
  const host = document.getElementById("hero-map");
  if (!host || typeof ZONEIQ === "undefined" || !window.L || typeof ZQ_MAPS === "undefined") return;
  const D = ZONEIQ, COL = { available: "#34D399", partial: "#F5B84B", none: "#7C8CA3" };
  let city = "Hyderabad";

  const map = L.map(host, {
    zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
    boxZoom: false, keyboard: false, touchZoom: false, tap: false, zoomSnap: .25
  });
  L.tileLayer(ZQ_MAPS.dark.url, { attribution: ZQ_MAPS.dark.attr, maxZoom: ZQ_MAPS.dark.maxZoom }).addTo(map);
  const circles = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);

  const list = () => D.areas.filter(a => a.city === city);
  function fit(animate) {
    const bounds = L.latLngBounds(list().map(a => [a.lat, a.lng]));
    const mobile = window.innerWidth < 960, w = host.clientWidth;
    const opts = mobile
      ? { paddingTopLeft: [24, 110], paddingBottomRight: [24, 280], maxZoom: 12 }
      : { paddingTopLeft: [Math.round(w * 0.44), 100], paddingBottomRight: [50, 150], maxZoom: 12 };
    if (animate) map.flyToBounds(bounds, { ...opts, duration: 1.6 }); else map.fitBounds(bounds, { ...opts, animate: false });
  }
  function draw() {
    circles.clearLayers(); pins.clearLayers();
    list().forEach(a => {
      circles.addLayer(L.circle([a.lat, a.lng], {
        radius: a.radiusM, color: COL[a.status], weight: 1.2, opacity: a.status === "none" ? .35 : .8,
        fillColor: COL[a.status], fillOpacity: a.status === "none" ? .05 : .16, dashArray: a.status === "none" ? "4 6" : null, interactive: false }));
      const m = L.marker([a.lat, a.lng], { icon: zqIcon(a), riseOnHover: true });
      m.bindTooltip(`<b>${a.area}</b><br>${{ available: "Available", partial: "Partial / older", none: "No coverage" }[a.status]}<br>${a.pilotsNearby ? "Drone pilots available: " + a.pilotsNearby : "No pilots nearby"}`, { direction: "top", offset: [0, -12] });
      m.on("click", () => { document.getElementById("coverage").scrollIntoView({ behavior: "smooth" }); });
      pins.addLayer(m);
    });
  }
  function caption() {
    const cap = document.getElementById("hero-cap"); if (!cap) return;
    const l = list(), pilots = D.pilots.filter(p => p.city === city && p.status === "approved").length;
    const withPilots = l.filter(a => a.pilotsNearby > 0).length, withData = l.filter(a => a.status !== "none").length;
    cap.innerHTML = `<span class="eyebrow" style="margin-bottom:2px">Live availability</span>
      <div class="hero-cities" role="group" aria-label="Choose city">${D.cities.map(c => `<button type="button" data-hc="${c}" aria-pressed="${c === city}">${c}</button>`).join("")}</div>
      <b>${pilots}</b> verified pilots · <b>${withPilots}</b> areas with pilots · <b>${withData}</b> with footage
      <div class="hero-key"><span>${ZQ_DRONE}Pilots available</span><span><i class="dot s-available" style="margin:0"></i>Available</span><span><i class="dot s-partial" style="margin:0"></i>Partial</span><span><i class="dot s-none" style="margin:0"></i>None</span></div>
      <small>Illustrative prototype data</small>`;
  }
  document.getElementById("hero-cap").addEventListener("click", e => {
    const b = e.target.closest("[data-hc]"); if (!b || b.dataset.hc === city) return;
    city = b.dataset.hc; draw(); caption(); fit(true);
  });
  draw(); caption(); fit(false);
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { map.invalidateSize(); fit(false); }, 200); });
})();
