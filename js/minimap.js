/* The small coverage map on each dashboard overview. The full map lives in coverage.html. */
(async () => {
  const box = document.getElementById("mini-map"), list = document.getElementById("mini-list");
  if (!box) return;
  const say = text => { list.innerHTML = ""; const li = document.createElement("li"); li.className = "empty"; li.textContent = text; list.append(li); };
  const CDN = "https://unpkg.com/leaflet@1.9.4/dist/";
  const load = () => new Promise((ok, no) => {
    if (window.L) return ok();
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = CDN + "leaflet.css";
    const js = document.createElement("script"); js.src = CDN + "leaflet.js"; js.onload = ok; js.onerror = no;
    document.head.append(css, js);
  });
  let places;
  try { places = await api("places"); } catch (e) { return say("Coverage could not load. Reload the page."); }
  const ago = new Date(); ago.setMonth(ago.getMonth() - 6);
  const latest = p => p.captures.filter(c => c.status === "approved").map(c => c.date).sort().pop();
  // judged on the ground covered, the same way as the full map
  const stateOf = p => {
    const caps = p.captures.filter(c => c.status === "approved");
    if (!caps.length) return ["mute", "Not shot"];
    const r = (p.kind === "road" ? ZQGeo.roadCoverage : ZQGeo.siteCoverage)(p.geometry, caps, ago), least = p.kind === "road" ? 40 : 200;
    if (!r.done) return caps.some(c => new Date(c.date) >= ago) ? ["ok", "Recent"] : ["warn", "Older"];
    return r.older <= least ? ["ok", "Recent"] : r.done - r.older <= least ? ["warn", "Older"] : ["warn", "Partly older"];
  };
  list.innerHTML = "";
  if (!places.length) say("No roads or sites on the map yet.");
  places.forEach(p => {
    const d = latest(p), li = document.createElement("li"), state = stateOf(p);
    li.innerHTML = `<a href="coverage.html#place=${encodeURIComponent(p.id)}"><span><b>${esc(p.name)}</b><small>${esc(p.city)} · ${p.kind === "road" ? "Road" : "Site"}${d ? " · last shot " + fmtDate(d) : ""}</small></span><span class="badge ${state[0]}">${state[1]}</span></a>`;
    list.append(li);
  });
  try { await load(); } catch (e) { box.textContent = "The map could not load."; return; }
  const map = L.map(box, { zoomControl: true, scrollWheelZoom: false }).setView([17.44, 78.38], 12);
  L.tileLayer(ZQ_MAPS.light.url, { attribution: ZQ_MAPS.light.attr, maxZoom: ZQ_MAPS.light.maxZoom }).addTo(map);
  map.attributionControl.setPrefix(false);
  const all = [], G = window.ZQGeo, green = "#10b981", amber = "#f59e0b", red = "#f43f5e";
  places.forEach(p => {
    const caps = p.captures.filter(c => c.status === "approved");
    const add = layer => layer.bindTooltip(esc(p.name)).on("click", () => location.href = "coverage.html#place=" + encodeURIComponent(p.id)).addTo(map);
    if (p.kind === "road") {
      // the same covered / not covered pieces the full map draws
      G.roadCoverage(p.geometry, caps, ago).pieces.forEach(s => { L.polyline(s.pts, { color: "#fff", weight: 10, interactive: false }).addTo(map); add(L.polyline(s.pts, { color: !s.covered ? red : s.old ? amber : green, weight: 6, lineCap: s.covered ? "round" : "butt", dashArray: s.covered ? null : "6 6" })); });
    } else {
      add(L.polygon(p.geometry, { color: red, weight: 2, dashArray: "6 6", fillOpacity: .06 }));
      caps.filter(c => c.footprint && c.footprint.length > 2).sort((a, b) => a.date.localeCompare(b.date)).forEach(c => {
        L.polygon(c.footprint, { stroke: false, fillColor: new Date(c.date) >= ago ? green : amber, fillOpacity: .5, fillRule: "nonzero", interactive: false }).addTo(map);
      });
    }
    all.push(...p.geometry);
  });
  const fit = () => { map.invalidateSize(); if (all.length) map.fitBounds(all, { padding: [24, 24], maxZoom: 16 }); };
  // the overview can be hidden when the page opens on another section
  new ResizeObserver(() => { if (box.clientWidth) fit(); }).observe(box);
})();
