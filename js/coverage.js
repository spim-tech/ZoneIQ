/* Coverage view: roads and sites, each with dated shoots. Sample data only for visitors who aren't logged in. */
(function () {
  const G = ZQGeo, $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SHAPES_FROM = 13.5; // below this zoom, places are pins
  let me = null, demo = false, places = [], sel = null, view = "all", cmp = null, drawing = null, upload = null, gapMark = null;
  let cache = new Map(), pic = { id: null, busy: false, msg: "" };
  const asked = new Set(); // requests already sent from this page
  if (!window.L) { $("banner").hidden = false; $("banner").textContent = "The map could not load. Check your connection and reload the page."; return; }
  $("banner").hidden = false; $("banner").textContent = "Loading coverage…";

  async function api(path, body) {
    const res = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .catch(() => { throw new Error("No connection. Check your internet and try again."); });
    const data = await res.json().catch(() => null);
    if (res.status === 401 && me && me.role) { $("banner").hidden = false; $("banner").innerHTML = `Your session has ended. <a href="login.html">Log in again</a>.`; }
    if (!res.ok || data === null) throw Object.assign(new Error(data?.error || "Server is not available"), { status: res.status });
    return data;
  }

  // ---------- sample data ----------
  function samples() {
    const cap = (id, date, path, h) => ({ id, date, status: "approved", pilot_name: "Sample pilot", path, footprint: G.footprint(path, h, 82, 0), note: "" });
    const road = [[17.3900, 78.3200], [17.3925, 78.3290], [17.3920, 78.3400], [17.3955, 78.3500]];
    const site = [[17.4005, 78.3285], [17.4018, 78.3362], [17.3972, 78.3390], [17.3941, 78.3344], [17.3960, 78.3280]];
    const rows = (lat, n) => Array.from({ length: n }, (_, i) => [[lat - i * .0012, i % 2 ? 78.3385 : 78.3285], [lat - i * .0012, i % 2 ? 78.3285 : 78.3385]]).flat();
    return [
      { id: 1, name: "Sample road, Kokapet", kind: "road", city: "Hyderabad", geometry: road, captures: [
        cap(11, "2026-05-14", road.slice(0, 2), 80), cap(12, "2026-10-21", road.slice(0, 3), 80)] },
      { id: 2, name: "Sample site, Kokapet north", kind: "site", city: "Hyderabad", geometry: site, captures: [
        cap(21, "2025-08-03", rows(17.4010, 3), 60), cap(22, "2026-10-21", rows(17.4012, 4), 60)] },
      { id: 3, name: "Sample site, Puppalguda (not shot)", kind: "site", city: "Hyderabad", geometry: [[17.4055, 78.3685], [17.4060, 78.3760], [17.3995, 78.3765], [17.3990, 78.3695]], captures: [] }
    ];
  }

  // ---------- helpers ----------
  const isAdmin = () => demo || me.role === "admin";
  const canShoot = () => demo || me.role === "admin" || me.role === "pilot";
  const season = d => { const m = +String(d).slice(5, 7); return m >= 3 && m <= 5 ? "Summer" : m >= 6 && m <= 9 ? "Monsoon" : m >= 10 && m <= 11 ? "Post-monsoon" : "Winter"; };
  const approved = p => p.captures.filter(c => c.status === "approved");
  const dates = p => [...new Set(p.captures.map(c => c.date))].sort();
  const capsFor = (p, v) => v === "all" ? approved(p) : p.captures.filter(c => c.date === v);
  const sixAgo = new Date(); sixAgo.setMonth(sixAgo.getMonth() - 6);
  const COLOUR = { recent: "#10b981", mixed: "#10b981", old: "#f59e0b", none: "#f43f5e" };
  const EDGE = { recent: "#047857", mixed: "#047857", old: "#b45309", none: "#be123c" };
  const LABEL = { recent: ["ok", "Recent"], mixed: ["warn", "Partly older"], old: ["warn", "Older"], none: ["mute", "Not shot"] };
  const badge = age => `<span class="badge ${LABEL[age][0]}">${LABEL[age][1]}</span>`;
  const day = d => { const t = new Date(d + "T00:00:00"); return isNaN(t) ? String(d) : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  /* One bar: solid for recently shot ground, striped for ground last shot long ago. */
  const bar = r => { const t = r.total || 1, old = Math.min(100, 100 * (r.older || 0) / t), now = Math.max(0, Math.min(100, 100 * r.done / t) - old);
    return `<span class="bar" role="img" aria-label="${r.pct}% covered"><i style="width:${now}%"></i><i class="old" style="width:${old}%"></i></span>`; };
  const ICON = { road: '<svg viewBox="0 0 24 24"><path d="M8 3L4 21M16 3l4 18M12 5v2M12 11v2M12 17v2"/></svg>', site: '<svg viewBox="0 0 24 24"><path d="M4 7l8-4 8 4v10l-8 4-8-4z"/></svg>' };
  const phone = matchMedia("(max-width:760px)");
  const WORD = { recent: "● recent", mixed: "◧ partly older", old: "▨ older", none: "◌ not shot" };
  /* Judged on the ground covered: one new shoot doesn't make the rest of a place recent. */
  function ageOf(p, caps) {
    if (!caps.length) return "none";
    const r = measure(p, caps), least = p.kind === "road" ? 40 : 200;
    if (!r.done) return caps.some(c => new Date(c.date) >= sixAgo) ? "recent" : "old";
    return r.older <= least ? "recent" : r.done - r.older <= least ? "old" : "mixed";
  }
  const km = m => (m / 1000).toFixed(2), acres = m2 => (m2 / 4046.86).toFixed(1);
  const metres = m => m >= 1000 ? km(m) + " km" : Math.round(m) + " m";
  const today = () => new Date().toLocaleDateString("en-CA");
  const centre = p => { const b = L.latLngBounds(p.geometry); return p.kind === "road" ? L.latLng(p.geometry[Math.floor((p.geometry.length - 1) / 2)]) : b.getCenter(); };
  function measure(p, caps) {
    const key = p.id + "|" + caps.map(c => c.id).join(",");
    let r = cache.get(key);
    if (!r) {
      if (p.kind === "road") { r = G.roadCoverage(p.geometry, caps, sixAgo); r.text = `${km(r.done)} of ${km(r.total)} km`; }
      else { r = G.siteCoverage(p.geometry, caps, sixAgo); r.text = `${acres(r.done)} of ${acres(r.total)} acres`; }
      r.pct = r.total ? Math.round(100 * r.done / r.total) : 0;
      cache.set(key, r);
    }
    return r;
  }
  const gapsOf = r => r.pieces.filter(s => !s.covered).map(s => ({ pts: s.pts, m: G.length(s.pts) })).filter(g => g.m >= 10);
  function shown() {
    const q = $("q").value.trim().toLowerCase(), city = $("fcity").value, type = $("ftype").value, age = $("fage").value;
    return places.filter(p => (!q || (p.name + " " + p.city).toLowerCase().includes(q)) && (!city || p.city === city) && (!type || p.kind === type) && (!age || ageOf(p, approved(p)) === age));
  }

  // ---------- maps ----------
  let satellite = false;
  try { satellite = localStorage.getItem("zoneiq-sat") === "1"; } catch (_) {}
  function setBase(m) {
    Object.values(m.tiles).forEach(t => m.removeLayer(t));
    m.tiles[satellite ? "sat" : "street"].addTo(m);
    m.getContainer().classList.toggle("sat", satellite);
    $("base").textContent = satellite ? "Street map" : "Satellite";
  }
  function makeMap(id) {
    const map = L.map(id, { zoomSnap: .25, zoomControl: false }).setView([17.3945, 78.335], 14);
    const t = c => L.tileLayer(c.url, { attribution: c.attr, maxZoom: c.maxZoom });
    map.tiles = { street: t(ZQ_MAPS.light || ZQ_MAPS.osm), sat: t(ZQ_MAPS.sat) };
    let loaded = 0, failed = 0;
    const street = map.tiles.street;
    street.on("tileload", () => loaded++).on("tileerror", () => {
      if (loaded || ++failed !== 4) return;
      map.removeLayer(street); map.tiles.street = t(ZQ_MAPS.osm); if (!satellite) map.tiles.street.addTo(map);
    });
    setBase(map);
    map.layer = L.layerGroup().addTo(map);
    map.halo = L.layerGroup().addTo(map);
    L.control.scale({ imperial: false, position: "bottomright" }).addTo(map);
    return map;
  }
  const map = makeMap("map"); let map2 = null, syncing = false;
  function sync(a, b) { a.on("move", () => { if (syncing || !cmp) return; syncing = true; b.setView(a.getCenter(), a.getZoom(), { animate: false }); syncing = false; }); }
  $("base").onclick = () => {
    satellite = !satellite;
    try { localStorage.setItem("zoneiq-sat", satellite ? "1" : "0"); } catch (_) {}
    [map, map2].forEach(m => m && setBase(m));
  };

  function arrows(m, path) {
    const total = G.length(path); if (!total) return;
    const icon = (cls, html, size) => L.divIcon({ className: cls, html, iconSize: [size, size] });
    let next = total / 8, run = 0, n = 0;
    for (let i = 1; i < path.length && n < 7; i++) {
      const a = path[i - 1], b = path[i], d = G.dist(a, b);
      while (run + d >= next && n < 7 && d) {
        const f = (next - run) / d, p = m.project(b, 18).subtract(m.project(a, 18));
        L.marker([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], { interactive: false, icon: icon("dir", `<span style="transform:rotate(${Math.atan2(p.y, p.x)}rad)">➤</span>`, 14) }).addTo(m.layer);
        next += total / 7; n++;
      }
      run += d;
    }
    [["S", path[0]], ["E", path[path.length - 1]]].forEach(([t, at]) => L.marker(at, { interactive: false, icon: icon("end", `<span>${t}</span>`, 20) }).addTo(m.layer));
  }

  const card = (p, r) => `<div class="tip"><b>${esc(p.name)}</b><span>${r.pct}% · ${esc(r.text)}</span><i><u style="width:${Math.min(100, r.pct)}%"></u></i>${approved(p).length ? `<small>Last filmed ${esc(day(approved(p).map(c => c.date).sort().pop()))}</small>` : "<small>Not filmed yet</small>"}</div>`;
  /* A glow around one place, used when it is hovered on the map or in the list. */
  function highlight(p) {
    map.halo.clearLayers();
    if (!p || cmp || drawing || upload) return;
    const shape = p.kind === "road" ? L.polyline : L.polygon;
    shape(p.geometry, { color: "#a855f7", weight: p.kind === "road" ? 28 : 18, opacity: .6, fill: false, interactive: false, className: "z-halo" }).addTo(map.halo);
    shape(p.geometry, { color: "#7c3aed", weight: p.kind === "road" ? 16 : 7, opacity: .95, fill: false, interactive: false }).addTo(map.halo);
    map.halo.getLayers().reverse().forEach(l => l.bringToBack()); // glow furthest back, white rim just above it
  }
  function drawPlace(m, p, v, detail) {
    const caps = capsFor(p, v), age = ageOf(p, caps), colour = COLOUR[age], edge = EDGE[age], r = measure(p, caps), chosen = sel === p;
    const pick = layer => layer.bindTooltip(card(p, r), { sticky: true, className: "ztip", opacity: 1 })
      .on("click", () => { if (!drawing && !cmp) select(p, false); })
      .on("mouseover", () => { if (!chosen) highlight(p); }).on("mouseout", () => map.halo.clearLayers()).addTo(m.layer);
    const line = (pts, o) => pick(L.polyline(pts, { lineCap: "round", ...o }));
    const under = (layer) => layer.addTo(m.layer); // decoration, never takes the pointer
    // what the camera saw, faint, so it can't be mistaken for the covered part
    caps.forEach(c => {
      if (!(c.footprint && c.footprint.length > 2)) return;
      const pending = c.status !== "approved";
      pick(L.polygon(c.footprint, { stroke: pending, color: "#475569", weight: 1, dashArray: "2 5", fillRule: "nonzero", fillColor: pending ? "#64748b" : colour, fillOpacity: .13, className: age === "old" ? "k-old" : "k-new" }));
    });
    if (p.kind === "site") {
      if (age !== "none") under(L.polygon(p.geometry, { color: colour, weight: 16, opacity: .5, fill: false, interactive: false, className: "z-glow " + (age === "old" ? "k-old" : "k-new") }));
      pick(L.polygon(p.geometry, { stroke: false, fillColor: age === "old" ? "url(#p-old)" : age === "none" ? "#fff" : "url(#g-new)", fillOpacity: age === "none" ? .01 : 1, className: age === "old" ? "k-old" : "k-new" }));
      if (age !== "old" && r.stale.length) pick(L.polygon(r.stale.map(g => [g]), { stroke: false, fillColor: "url(#p-old)", fillOpacity: 1, className: "k-old" }));
      if (r.gaps.length) pick(L.polygon(r.gaps.map(g => [g]), { stroke: false, fillColor: "url(#p-gap)", fillOpacity: 1, className: "k-gap" }));
      pick(L.polygon(p.geometry, { fill: false, color: "#fff", weight: chosen ? 8 : 6 }));
      pick(L.polygon(p.geometry, { fill: false, color: edge, weight: chosen ? 3.5 : 2.5, dashArray: age === "none" ? "8 7" : null, className: age === "none" ? "k-gap" : age === "old" ? "k-old" : "k-new" }));
      if (chosen && detail) under(L.polygon(p.geometry, { fill: false, color: "#fff", weight: 1.5, dashArray: "6 10", interactive: false, className: "z-march" }));
    } else {
      const k = chosen ? 1.25 : 1;
      // glow, then casings, so joins between covered and missing pieces stay clean
      r.pieces.forEach(s => { if (s.covered) under(L.polyline(s.pts, { color: s.old ? COLOUR.old : COLOUR.recent, weight: 22 * k, opacity: .42, interactive: false, className: "z-glow " + (s.old ? "k-old" : "k-new") })); });
      r.pieces.forEach(s => { if (s.covered) line(s.pts, { color: s.old ? EDGE.old : EDGE.recent, weight: 13 * k, className: s.old ? "k-old" : "k-new" }); });
      r.pieces.forEach(s => line(s.pts, { color: "#fff", weight: (s.covered ? 10.5 : 9) * k, lineCap: s.covered ? "round" : "butt", className: s.covered ? (s.old ? "k-old" : "k-new") : "k-gap" }));
      r.pieces.forEach(s => {
        if (!s.covered) return void line(s.pts, { color: COLOUR.none, weight: 5.5 * k, dashArray: "9 7", lineCap: "butt", className: "k-gap" });
        const cls = s.old ? "k-old" : "k-new";
        line(s.pts, { color: s.old ? COLOUR.old : COLOUR.recent, weight: 8 * k, className: cls });
        if (s.old) line(s.pts, { color: "#b45309", weight: 8 * k, dashArray: "3 9", lineCap: "butt", className: cls });
        // a thin highlight along the top gives the line depth
        under(L.polyline(s.pts, { color: "#fff", weight: 1.8 * k, opacity: .65, interactive: false, className: cls }));
        if (chosen && detail && !s.old) under(L.polyline(s.pts, { color: "#fff", weight: 3, opacity: .85, dashArray: "1 17", interactive: false, className: "z-flow " + cls }));
      });
    }
    if (detail) caps.forEach(c => { if (c.path && c.path.length > 1) {
      L.polyline(c.path, { color: "#fff", weight: 4, opacity: .7, interactive: false }).addTo(m.layer);
      L.polyline(c.path, { color: "#7c3aed", weight: 2, dashArray: "4 5", interactive: false }).addTo(m.layer); arrows(m, c.path);
    } });
    if (!chosen && !cmp) L.marker(centre(p), { interactive: false, keyboard: false, icon: L.divIcon({ className: "pct-tag " + age, html: `<span>${age === "none" ? "Not filmed" : r.pct + "%"}</span>`, iconSize: [90, 22] }) }).addTo(m.layer);
  }

  function drawPins(m, list) {
    const groups = [];
    list.forEach(p => {
      const at = m.project(centre(p), m.getZoom());
      const g = groups.find(g => g.at.distanceTo(at) < 75);
      if (g) g.items.push(p); else groups.push({ at, items: [p] });
    });
    groups.forEach(g => {
      const one = g.items.length === 1 && g.items[0];
      let cls, mark, label;
      if (one) {
        const caps = approved(one), r = measure(one, caps);
        cls = ageOf(one, caps); mark = ICON[one.kind];
        label = (one.kind === "road" ? `${km(r.done)}/${km(r.total)} km` : `${acres(r.done)} ac · ${r.pct}%`) + (cls === "mixed" ? " · part older" : cls === "old" ? " · older" : "");
      } else {
        const roads = g.items.filter(p => p.kind === "road").reduce((s, p) => s + measure(p, approved(p)).done, 0);
        const sites = g.items.filter(p => p.kind === "site").reduce((s, p) => s + measure(p, approved(p)).done, 0);
        cls = "many"; mark = g.items.length; label = [roads && km(roads) + " km", sites && acres(sites) + " ac"].filter(Boolean).join(" · ") || "not shot";
        if (g.items.some(p => ["old", "mixed"].includes(ageOf(p, approved(p))))) label += " · some older";
      }
      const at = one ? centre(one) : L.latLngBounds(g.items.map(centre)).getCenter();
      L.marker(at, { title: one ? `${one.name} (${WORD[cls].slice(2)})` : `${g.items.length} places`, icon: L.divIcon({ className: "pin " + cls, html: `<i>${mark}</i><b>${label}</b>`, iconSize: [110, 44] }) })
        .on("click", () => { if (one) select(one, true); else m.fitBounds(L.latLngBounds(g.items.flatMap(p => p.geometry)), { ...pad(), maxZoom: 16 }); })
        .addTo(m.layer);
    });
  }

  /* Replay: a drone marker flies the recorded paths, oldest first, leaving a glowing trail. */
  let flight = null;
  const flown = p => capsFor(p, view).filter(c => c.path && c.path.length > 1).sort((a, b) => a.date.localeCompare(b.date));
  function stopReplay() {
    if (!flight) return;
    cancelAnimationFrame(flight.frame); flight.layer.remove(); flight = null;
    const b = $("replay"); if (b) b.textContent = "▶ Replay flight";
  }
  function replay() {
    if (flight) return stopReplay();
    const caps = flown(sel); if (!caps.length) return;
    if (phone.matches) sheet("peek");
    const layer = L.layerGroup().addTo(map);
    const drone = L.marker(caps[0].path[0], { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: "drone", iconSize: [36, 36], html: '<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="5" cy="5" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M7 7l10 10M17 7L7 17"/></g></svg>' }) }).addTo(layer);
    let i = 0, start = 0, trail = null, glow = null, lengths = [];
    const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const step = now => {
      const path = caps[i].path;
      if (!start) {
        start = now; lengths = path.slice(1).map((b, k) => G.dist(path[k], b));
        glow = L.polyline([], { color: "#c084fc", weight: 12, opacity: .3, interactive: false }).addTo(layer);
        trail = L.polyline([], { color: "#c084fc", weight: 4, interactive: false }).addTo(layer);
        drone.bindTooltip(esc(day(caps[i].date)), { permanent: true, direction: "top", offset: [0, -16] }).openTooltip();
        drone.setTooltipContent(esc(day(caps[i].date)));
      }
      const total = lengths.reduce((a, b) => a + b, 0), t = still ? 1 : Math.min(1, (now - start) / 5000);
      let left = total * t, k = 0;
      while (k < lengths.length - 1 && left > lengths[k]) left -= lengths[k++];
      const a = path[k], b = path[k + 1], f = lengths[k] ? Math.min(1, left / lengths[k]) : 1, at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const done = [...path.slice(0, k + 1), at];
      glow.setLatLngs(done); trail.setLatLngs(done);
      drone.setLatLng(at);
      if (t >= 1) {
        if (++i >= caps.length) { flight.done = true; const btn = $("replay"); if (btn) btn.textContent = "Clear replay"; return; }
        start = 0;
      }
      flight.frame = requestAnimationFrame(step);
    };
    flight = { layer, frame: requestAnimationFrame(step) };
    $("replay").textContent = "Stop replay";
  }

  function redraw() {
    map.layer.clearLayers(); map.halo.clearLayers(); if (map2) map2.layer.clearLayers();
    if (cmp && sel) { drawPlace(map, sel, cmp[0], true); drawPlace(map2, sel, cmp[1], true); }
    else {
      const list = shown();
      if (sel && !list.includes(sel)) list.push(sel);
      const near = map.getZoom() >= SHAPES_FROM;
      list.forEach(p => { if (p !== sel && near) drawPlace(map, p, "all", false); });
      if (sel) {
        // spotlight: everything else steps back behind a soft shade
        if (!drawing && !upload) L.rectangle([[-85, -180], [85, 180]], { stroke: false, fillColor: "#0d0920", fillOpacity: .24, interactive: false }).addTo(map.layer);
        drawPlace(map, sel, view, true);
      }
      if (!near && !drawing && !upload) drawPins(map, list.filter(p => p !== sel));
    }
    if (gapMark) L.polyline(gapMark, { color: "#facc15", weight: 18, opacity: .55, interactive: false }).addTo(map.layer);
    if (upload && upload.path) {
      if (upload.footprint) L.polygon(upload.footprint, { stroke: false, fillRule: "nonzero", fillColor: "#e11d48", fillOpacity: .25, interactive: false }).addTo(map.layer);
      L.polyline(upload.path, { color: "#e11d48", weight: 3, interactive: false }).addTo(map.layer); arrows(map, upload.path);
    }
    if (drawing) {
      (drawing.line ? L.polyline : L.polygon)(drawing.pts, { color: "#e11d48", interactive: false }).addTo(map.layer);
      (drawing.pts.length > 40 ? [drawing.pts[0], drawing.pts[drawing.pts.length - 1]] : drawing.pts).forEach(p => L.circleMarker(p, { radius: 4, color: "#e11d48", fillColor: "#fff", fillOpacity: 1, interactive: false }).addTo(map.layer));
    }
  }
  map.on("zoomend", () => { if (!cmp) redraw(); });
  /* keep what we zoom to clear of the floating panel (or the sheet on a phone) */
  function pad() {
    if (cmp) return { padding: [30, 30] };
    if (phone.matches) return { paddingTopLeft: [30, 60], paddingBottomRight: [70, Math.min($("panel").offsetHeight, innerHeight * .55) + 24] };
    const left = document.body.classList.contains("collapsed") ? 40 : $("panel").offsetWidth + 56;
    return { paddingTopLeft: [left, 70], paddingBottomRight: [90, 60] };
  }
  const fit = pts => { if (pts.length) map.fitBounds(L.latLngBounds(pts), { ...pad(), maxZoom: 17, animate: false }); };

  // ---------- panel ----------
  function renderFilters() {
    const now = $("fcity").value, cities = [...new Set(places.map(p => p.city))].sort();
    $("fcity").innerHTML = `<option value="">All cities</option>` + cities.map(c => `<option${c === now ? " selected" : ""}>${esc(c)}</option>`).join("");
  }
  function renderList() {
    const list = shown();
    const sum = k => list.filter(p => p.kind === k).reduce((s, p) => { const r = measure(p, approved(p)); return [s[0] + r.done, s[1] + r.total]; }, [0, 0]);
    const road = sum("road"), site = sum("site");
    const stat = (label, x, unit, fmt) => `<div class="stat"><small>${label}</small><b>${fmt(x[0])}<span> ${unit}</span></b><small>of ${fmt(x[1])} ${unit}</small></div>`;
    $("totals").innerHTML = `<div class="stat"><small>Places</small><b>${list.length}</b><small>shown</small></div>${stat("Roads covered", road, "km", km)}${stat("Sites covered", site, "acres", acres)}`;
    $("list").innerHTML = list.length ? list.map(p => {
      const caps = approved(p), r = measure(p, caps), age = ageOf(p, caps);
      return `<li><button data-i="${places.indexOf(p)}" aria-pressed="${sel === p}">
        <span class="kind ${age}">${ICON[p.kind]}</span>
        <span class="txt"><strong>${esc(p.name)}</strong><small>${p.kind === "road" ? "Road" : "Site"} · ${esc(p.city)}${caps.length ? " · " + esc(day(caps.map(c => c.date).sort().pop())) : ""}</small></span>
        ${badge(age)}${bar(r)}<small class="amount">${r.text}</small><small class="pct">${r.pct}%</small></button></li>`;
    }).join("") : `<li class="empty">${places.length ? "Nothing matches these filters." : "No roads or sites yet."}${geoKey && $("q").value.trim() ? `<br><button class="btn sm findbtn" type="button" data-find="${esc($("q").value.trim())}">Look for “${esc($("q").value.trim())}” on the map</button>` : ""}</li>`;
  }
  const mine = c => me.role === "pilot" && c.pilot_name !== undefined && c.status === "pending";
  const capLine = c => `<div class="shoot"><div><b>${esc(day(c.date))}</b> ${c.status === "approved" ? "" : '<span class="badge warn">Waiting for approval</span>'}<small>${season(c.date)} · ${esc(c.pilot_name || "Pilot")}${c.note ? " · " + esc(c.note) : ""}</small></div><span>${c.status !== "approved" && isAdmin() ? `<button class="btn primary sm" data-approve="${esc(c.id)}">Approve</button> ` : ""}${isAdmin() || mine(c) ? `<button class="btn danger sm no" data-drop="${esc(c.id)}" aria-label="Delete shoot of ${esc(day(c.date))}">Delete</button>` : ""}</span></div>`;
  const ask = (p, id, what, label, cls) => asked.has(p.id + "|" + what) ? `<button class="btn" disabled>${demo ? "Requested (sample, nothing sent)" : "Request sent to SPIM"}</button>` : `<button class="btn ${cls}" id="${id}">${label}</button>`;
  const picSrc = x => x.src || "/api/previews/" + encodeURIComponent(x.id);
  function picsHtml(p, hasShoot) {
    const list = p.previews || [], admin = isAdmin();
    if (!list.length && !admin && !hasShoot) return "";
    const mineNow = pic.id === p.id;
    return `<h3>Preview pictures</h3>${list.length ? `<div class="pics">${list.map((x, i) => `<figure><button class="thumb" data-pic="${esc(x.id)}" aria-label="Enlarge preview ${i + 1} of ${esc(p.name)}"><img src="${esc(picSrc(x))}" alt="Preview ${i + 1} of ${esc(p.name)}" loading="lazy"></button>${admin ? `<button class="btn danger sm no" data-unpic="${esc(x.id)}" aria-label="Remove preview ${i + 1}"${pic.busy ? " disabled" : ""}>Remove</button>` : ""}</figure>`).join("")}</div>` : `<p class="muted">No preview pictures yet.</p>`}
      ${admin ? list.length < 4 ? `<label>Add a picture (JPG, PNG or WebP, up to 4)<input type="file" id="padd" accept="image/jpeg,image/png,image/webp"${pic.busy ? " disabled" : ""}></label>` : `<p class="muted">4 of 4 pictures. Remove one to add another.</p>` : ""}
      <p id="perr" role="status">${pic.busy && mineNow ? "Working…" : mineNow ? esc(pic.msg) : ""}</p>`;
  }
  /* Shrink, watermark and compress a picture in the browser, so the full-size file never leaves this computer. */
  async function makePreview(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPG, PNG or WebP picture.");
    if (file.size > 30e6) throw new Error("That picture is too large (30 MB at most).");
    const img = await createImageBitmap(file).catch(() => { throw new Error("Could not read that picture. Try another file."); });
    for (let side = 1000; side >= 300; side = Math.round(side * .8)) {
      const k = Math.min(1, side / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      const size = Math.max(14, Math.round(w / 16));
      x.font = `bold ${size}px system-ui,sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillStyle = "rgba(255,255,255,.45)"; x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = Math.max(1, size / 14);
      x.translate(w / 2, h / 2); x.rotate(-Math.PI / 8);
      for (const dy of [-h / 3, 0, h / 3]) { x.strokeText("ZoneIQ preview", 0, dy); x.fillText("ZoneIQ preview", 0, dy); }
      for (const q of [.82, .7, .58, .45]) {
        const data = c.toDataURL("image/jpeg", q);
        if ((data.length - data.indexOf(",") - 1) * .75 <= 200 * 1024) return data;
      }
    }
    throw new Error("Could not make that picture small enough. Try another one.");
  }
  async function changePics(place, work, done) {
    if (pic.busy) return;
    pic = { id: place.id, busy: true, msg: "" }; renderInfo();
    let msg = done;
    try { await work(); }
    catch (e) { msg = e.message; if (!demo && (e.status === 404 || e.status === 409)) await reload().catch(() => {}); }
    pic = { id: place.id, busy: false, msg }; render();
  }
  function renderInfo() {
    const p = sel, box = $("info"), open = !!p;
    document.body.classList.toggle("detail", open); box.hidden = !open; $("browse").hidden = open;
    if (!open) { box.innerHTML = ""; return; }
    const ds = dates(p), caps = capsFor(p, view), r = measure(p, caps), all = measure(p, approved(p)), age = ageOf(p, caps);
    const top = `<div class="dtop"><button class="back" id="tolist" type="button"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>All places</button><button class="btn sm" id="share" type="button">Copy link</button></div>
      <div class="dname"><h2>${esc(p.name)}</h2>${badge(age)}</div><p class="sub">${p.kind === "road" ? "Road" : "Site"} · ${esc(p.city)}</p>`;
    let body;
    if (cmp) {
      const opt = v => ds.map(d => `<option value="${esc(d)}"${d === v ? " selected" : ""}>${esc(day(d))} · ${season(d)}</option>`).join("");
      const a = measure(p, capsFor(p, cmp[0])), b = measure(p, capsFor(p, cmp[1])), diff = b.done - a.done;
      body = `<h3>Compare two dates</h3><div class="pair"><label>Left map<select id="d0" aria-label="First date">${opt(cmp[0])}</select></label><label>Right map<select id="d1" aria-label="Second date">${opt(cmp[1])}</select></label></div>
        <div class="pair">${[a, b].map((x, i) => `<div class="stat"><small>${i ? "Second" : "First"}</small><b>${x.pct}%</b><small>${x.text}</small>${bar(x)}</div>`).join("")}</div>
        <p class="diff">${diff >= 0 ? "+" : "−"}${p.kind === "road" ? km(Math.abs(diff)) + " km" : acres(Math.abs(diff)) + " acres"} on the second date</p>
        <p class="hint">Compare like with like: same route, height, camera angle and time of day.</p><button class="btn" id="cmp">Close compare</button>`;
    } else {
      let gaps = "";
      if (p.kind === "road") {
        const g = gapsOf(r);
        gaps = g.length ? `<h3>Gaps · tap to see</h3><div class="chips">${g.map((x, i) => `<button class="chip gap" data-gap="${i}">Gap ${i + 1} · ${metres(x.m)}</button>`).join("")}</div>` : `<p class="good">No gaps along this road.</p>`;
      } else if (r.total - r.done > 40) gaps = `<p class="bad">Not covered: <b>${acres(r.total - r.done)} acres</b> (crossed on the map).</p>`;
      const builder = demo || me.role === "builder", hasShoot = approved(p).length > 0;
      const actions = builder ? `${hasShoot ? ask(p, "req", "Existing tour", "Request this tour", "primary") : ""}${all.pct < 100 ? ask(p, "reshoot", "New shoot of gaps", hasShoot ? "Request a shoot of the gaps" : "Request a shoot", hasShoot ? "" : "primary") : ""}` : "";
      const tools = canShoot() ? `<button class="btn" id="srt">Upload flight file</button><button class="btn" id="patch">Draw covered patch</button>` : "";
      body = `<div class="figure"><b>${r.pct}<span>%</span></b><p>${r.text} covered<small>approximate</small></p></div>${bar(r)}
        ${r.older > (p.kind === "road" ? 40 : 200) ? `<p class="stale">${p.kind === "road" ? km(r.older) + " km" : acres(r.older) + " acres"} of this was last shot over 6 months ago.</p>` : ""}
        ${ds.length ? `<h3>Dates shot</h3><div class="chips timeline">${["all", ...ds].map(d => `<button class="chip" data-d="${esc(d)}" aria-pressed="${view === d}">${d === "all" ? "All approved" : `${esc(day(d))}<small>${season(d)}</small>`}</button>`).join("")}</div>` : ""}
        ${ds.length > 1 ? `<button class="btn sm" id="cmp">Compare two dates</button>` : ""}
        ${flown(p).length ? `<button class="btn sm" id="replay">${flight ? flight.done ? "Clear replay" : "Stop replay" : "▶ Replay flight"}</button>` : ""}
        ${gaps}
        ${picsHtml(p, hasShoot)}
        <h3>Shoots</h3>${(view === "all" ? p.captures : caps).slice().sort((a, b) => b.date.localeCompare(a.date)).map(capLine).join("") || `<p class="hint">Not shot yet.</p>`}
        ${isAdmin() ? `<div class="manage"><button class="btn sm" id="rename">Rename</button><button class="btn sm danger no" id="remove">Delete place</button></div>` : ""}
        ${actions || tools ? `<div class="actions">${actions}${tools}</div>` : ""}`;
    }
    const scroller = box.parentElement, at = box.dataset.place === String(p.id) ? scroller.scrollTop : 0;
    box.innerHTML = top + body; box.dataset.place = p.id; scroller.scrollTop = at;
  }
  function render() { renderFilters(); renderList(); renderInfo(); redraw(); }

  function setHash() { history.replaceState(null, "", sel ? "#place=" + sel.id : location.pathname + location.search); }
  function select(p, zoom = true) {
    endTools(); sel = p; view = "all"; setCompare(null); setHash(); render();
    if (phone.matches) sheet("half"); else collapse(false);
    if (zoom) fit(p.geometry);
  }
  function showAll() {
    endTools(); sel = null; view = "all"; setCompare(null); setHash();
    $("q").value = ""; $("fcity").value = ""; $("ftype").value = ""; $("fage").value = "";
    render(); fit(places.flatMap(p => p.geometry));
  }
  const hover = e => { const b = e.target.closest("button[data-i]"); highlight(b ? places[+b.dataset.i] : null); };
  $("list").addEventListener("mouseover", hover); $("list").addEventListener("focusin", hover);
  $("list").addEventListener("mouseleave", () => highlight(null)); $("list").addEventListener("focusout", () => highlight(null));
  document.querySelectorAll("[data-focus]").forEach(b => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    document.querySelectorAll("[data-focus]").forEach(x => x.setAttribute("aria-pressed", on && x === b));
    $("maps").dataset.focus = on ? b.dataset.focus : "";
  }));
  if (matchMedia("(max-width:760px)").matches) $("legend").open = false;
  function back() { endTools(); sel = null; view = "all"; setCompare(null); setHash(); render(); fit(shown().flatMap(p => p.geometry)); }
  function setCompare(c) {
    cmp = c; gapMark = null; document.body.classList.toggle("comparing", !!c);
    $("pane2").hidden = !c; $("labelA").hidden = !c;
    if (c) {
      if (!map2) { map2 = makeMap("map2"); sync(map, map2); sync(map2, map); }
      $("labelA").textContent = `${day(c[0])} · ${season(c[0])}`; $("labelB").textContent = `${day(c[1])} · ${season(c[1])}`;
    }
    map.invalidateSize();
    if (c) { map2.invalidateSize(); fit(sel.geometry); map2.setView(map.getCenter(), map.getZoom(), { animate: false }); }
  }

  let toastTimer = 0;
  function note(msg) {
    clearTimeout(toastTimer); const t = $("tool"); t.className = "toast"; t.setAttribute("role", "status"); t.hidden = false; t.textContent = msg;
    toastTimer = setTimeout(() => { if (t.className === "toast") t.hidden = true; }, 8000);
  }
  function openTool() {
    endTools(); const t = $("tool"); t.className = "sheetform"; t.removeAttribute("role"); t.hidden = false; document.body.classList.add("tooling");
    if (phone.matches) sheet("half"); else collapse(false);
    return t;
  }
  function endTools() { stopReplay(); drawing = null; upload = null; gapMark = null; clearTimeout(toastTimer); document.body.classList.remove("tooling"); $("tool").hidden = true; $("tool").innerHTML = ""; }
  function fail(msg) { const el = $("err"); if (el) el.textContent = msg; else note(msg); }
  async function reload(keep) {
    places = await api("places"); cache = new Map();
    const id = keep === undefined ? sel && sel.id : keep; // no argument: whatever is selected by then
    sel = places.find(p => p.id === id) || null;
  }
  let saving = false;
  async function save(fn, done) {
    if (saving) return; saving = true;
    try { await fn(); endTools(); setHash(); render(); note(done + (demo ? " (sample mode: kept until you reload the page)" : "")); }
    catch (e) { fail(e.message); }
    finally { saving = false; }
  }
  async function addCapture(place, cap) {
    if (demo) { place.captures.push({ id: Date.now(), status: "pending", pilot_name: "You (sample)", ...cap }); cache = new Map(); }
    else { await api(`places/${encodeURIComponent(place.id)}/captures`, cap); await reload(place.id); }
    view = cap.date;
  }
  async function readShape(file) {
    if (file.size > 5e6) throw new Error("That file is too large (5 MB at most).");
    const s = G.parseShape(await file.text());
    if (!s) throw new Error("No line or area found. Use a KML or GeoJSON file.");
    return s;
  }

  // ---------- flight file upload ----------
  function openUpload() {
    const t = openTool();
    t.innerHTML = `<h2>Upload flight file for ${esc(sel.name)}</h2>
      <label>DJI .SRT, or a KML / GeoJSON line<input type="file" id="file" accept=".srt,.SRT,.kml,.geojson,.json"></label>
      <div id="fields" hidden><label>Date flown<input type="date" id="udate" max="${today()}"></label>
      <label>Height above ground (m)<input type="number" id="h" min="1" max="500"></label>
      <label>Camera width of view (degrees)<input type="number" id="fov" min="10" max="160" value="82"></label>
      <label>Camera tilt from straight down (degrees)<input type="number" id="tilt" min="0" max="80" value="0"></label>
      <label>Note<input id="unote" maxlength="500"></label></div>
      <p id="sum" class="muted"></p><p><small>The red area is approximate: it assumes flat ground and a camera facing the way the drone flies.</small></p>
      <p id="err" role="alert"></p><div class="row"><button class="btn primary pri" id="usave" disabled>Save</button><button class="btn" id="cancel">Cancel</button></div>`;
    redraw();
  }
  function preview() {
    if (!upload) return;
    upload.footprint = G.footprint(upload.path, +$("h").value, +$("fov").value, +$("tilt").value);
    $("sum").textContent = `Path ${km(G.length(upload.path))} km, ${upload.count} points. ` + (upload.footprint ? "Approximate footprint shown." : "Enter the height to see the footprint.");
    $("usave").disabled = false; redraw();
  }
  async function pickFlight(f) {
    upload = null; $("usave").disabled = true; $("fields").hidden = true; $("sum").textContent = ""; $("err").textContent = "";
    let s;
    if (/\.srt$/i.test(f.name)) {
      if (f.size > 30e6) throw new Error("That file is too large.");
      s = G.parseSRT(await f.text());
      if (!s.points.length) throw new Error("No GPS positions found in this file.");
      upload = { path: G.thin(s.points), count: s.points.length };
    } else {
      const g = await readShape(f);
      if (g.type !== "line") throw new Error("This file holds an area. Use \"Draw covered patch\" to import it.");
      s = { date: null, height: null, tilt: null }; upload = { path: G.simplify(g.pts, 500), count: g.pts.length };
    }
    $("fields").hidden = false; $("udate").value = s.date || today();
    $("h").value = s.height ? Math.round(s.height) : ""; $("tilt").value = s.tilt === null ? 0 : Math.round(Math.max(0, Math.min(80, s.tilt)));
    preview(); fit(upload.path.concat(sel.geometry));
  }

  // ---------- drawing and import ----------
  function live() {
    const d = drawing; if (!d || !$("live")) return;
    const n = d.pts.length;
    $("live").textContent = d.line ? `${n} point${n === 1 ? "" : "s"} · ${metres(G.length(d.pts))}` : `${n} point${n === 1 ? "" : "s"} · ${acres(G.area(d.pts))} acres`;
    $("undo").disabled = !n;
  }
  /* Real streets and places, from OpenStreetMap data through Geoapify (the same key as the street map). */
  const geoKey = typeof ZQ_GEOAPIFY_KEY === "string" ? ZQ_GEOAPIFY_KEY : "";
  async function geo(path) {
    const res = await fetch("https://api.geoapify.com/v1/" + path + "&apiKey=" + geoKey, { signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined });
    if (!res.ok) throw new Error("map service");
    return res.json();
  }
  const near = c => c[1].toFixed(6) + "," + c[0].toFixed(6);
  async function route(a, b) {
    const d = await geo(`routing?waypoints=${a[0]},${a[1]}|${b[0]},${b[1]}&mode=drive`);
    const g = d.features && d.features[0] && d.features[0].geometry;
    const pts = g ? (g.type === "MultiLineString" ? g.coordinates.flat() : g.coordinates).map(c => [+c[1].toFixed(6), +c[0].toFixed(6)]) : [];
    if (pts.length < 2) throw new Error("no road");
    // a wild detour means the two clicks are not joined by one street
    if (G.length(pts) > 3 * G.dist(a, b) + 300) throw new Error("detour");
    return pts;
  }
  async function findPlace(text) {
    const q = String(text).trim(); if (!q) return;
    if (!geoKey) return fail("Place search is not set up.");
    try {
      const d = await geo(`geocode/search?text=${encodeURIComponent(q)}&bias=proximity:${near([map.getCenter().lat, map.getCenter().lng])}&filter=countrycode:in&limit=1`);
      const f = d.features && d.features[0];
      if (!f) return fail(`No place found for "${q}".`);
      map.setView([f.properties.lat, f.properties.lon], 16);
      if ($("err")) $("err").textContent = f.properties.formatted || "";
    } catch (_) { fail("Place search is unavailable right now."); }
  }
  async function addPoint(at) {
    const d = drawing; if (!d || d.busy) return;
    const last = d.pts[d.pts.length - 1];
    let add = [at];
    if (d.line && last && geoKey && $("follow") && $("follow").checked) {
      d.busy = true; $("live").textContent = "Finding the road…";
      try { add = (await route(last, at)).slice(1); $("err").textContent = ""; }
      catch (_) { if (drawing === d) $("err").textContent = "No road found between those points, so a straight line was drawn."; }
      d.busy = false;
      if (drawing !== d) return;
    }
    d.steps.push(add.length); d.pts.push(...add); redraw(); live();
  }
  function startDraw(kind) {
    const t = openTool();
    if (kind === "patch") t.innerHTML = `<h2>Draw the patch you shot</h2><label>Date flown<input type="date" id="ddate" value="${today()}" max="${today()}"></label><p>Click each corner on the map, or import an area.</p>`;
    else t.innerHTML = `<h2>Add road or site</h2><label>Name<input id="pname" maxlength="100"></label><label>Type<select id="pkind"><option value="site">Site (area)</option><option value="road">Road (line)</option></select></label>
      <label>City<input id="pcity" maxlength="60" value="Hyderabad"></label><label>Go to a street or area<input type="search" id="pfind" placeholder="Type, then press Enter" enterkeyhint="search"></label>
      <label class="tick" id="followrow" hidden><input type="checkbox" id="follow" checked> Follow real roads between clicks</label>
      <p>Click along the road or each corner of the site, or import a file.</p>`;
    t.insertAdjacentHTML("beforeend", `<label>Import KML or GeoJSON<input type="file" id="shape" accept=".kml,.geojson,.json"></label><p><b id="live"></b></p><p id="err" role="alert"></p><div class="row"><button class="btn primary pri" id="finish">Finish</button><button class="btn" id="undo">Undo point</button><button class="btn" id="cancel">Cancel</button></div>`);
    setCompare(null); drawing = { kind, pts: [], steps: [], line: false, place: sel }; redraw(); live();
  }
  map.on("click", e => { if (drawing) addPoint([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]); });
  $("tool").addEventListener("keydown", e => { if (e.target.id === "pfind" && e.key === "Enter") { e.preventDefault(); findPlace(e.target.value); } });
  async function pickShape(f) {
    const d = drawing, s = await readShape(f);
    if (drawing !== d) return;
    if (d.kind === "patch" && s.type !== "polygon") throw new Error("This file holds a line. Use \"Upload flight file\" for a path.");
    if (d.kind === "place") {
      d.line = s.type === "line"; $("pkind").value = d.line ? "road" : "site"; $("followrow").hidden = !d.line || !geoKey;
      if (!$("pname").value && s.name) $("pname").value = s.name;
    }
    d.pts = G.simplify(s.pts, d.kind === "place" ? 500 : 2000); d.steps = d.pts.map(() => 1);
    $("err").textContent = d.pts.length < s.pts.length ? `Simplified from ${s.pts.length} to ${d.pts.length} points.` : "";
    redraw(); live(); fit(d.pts);
  }
  function finishDraw() {
    const d = drawing; if (!d || d.busy) return;
    if (d.line && d.pts.length > 500) d.pts = G.simplify(d.pts, 500);
    const min = d.line ? 2 : 3, max = d.kind === "place" ? 500 : 2000;
    if (d.pts.length < min) return fail(`Click at least ${min} points.`);
    if (d.pts.length > max) return fail(`Too many points (${max} at most).`);
    if (d.kind === "patch") {
      const date = $("ddate").value; if (!date) return fail("Enter the date flown."); if (date > today()) return fail("The date flown can't be in the future.");
      return save(() => addCapture(d.place, { date, path: [], footprint: d.pts, note: "Drawn by hand" }), "Patch saved, waiting for approval");
    }
    const body = { name: $("pname").value.trim(), kind: $("pkind").value, city: $("pcity").value.trim(), geometry: d.pts };
    if (!body.name || !body.city) return fail("Enter a name and city.");
    save(async () => {
      if (demo) { sel = { id: Date.now(), captures: [], ...body }; places.push(sel); }
      else { const r = await api("places", body); await reload(r && r.id); }
      view = "all";
    }, "Added");
  }
  function openRename() {
    const t = openTool();
    t.innerHTML = `<h2>Rename</h2><label>Name<input id="rname" maxlength="100" value="${esc(sel.name)}"></label><label>City<input id="rcity" maxlength="60" value="${esc(sel.city)}"></label>
      <p id="err" role="alert"></p><div class="row"><button class="btn primary pri" id="rsave">Save</button><button class="btn" id="cancel">Cancel</button></div>`;
  }

  // ---------- panel size ----------
  const SHEET = { peek: () => 172, half: () => Math.round(innerHeight * .55), full: () => Math.round(innerHeight * .92) };
  function sheet(state) {
    document.body.dataset.sheet = state;
    document.documentElement.style.setProperty("--sheet", SHEET[state]() + "px");
  }
  function collapse(yes) { document.body.classList.toggle("collapsed", yes); $("expand").hidden = !yes; }
  $("collapse").onclick = () => collapse(true);
  $("expand").onclick = () => collapse(false);
  (function () {
    const grip = $("grip"); let from = null, moved = false;
    grip.addEventListener("pointerdown", e => { from = { y: e.clientY, h: $("panel").offsetHeight }; moved = false; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener("pointermove", e => {
      if (!from) return; const d = from.y - e.clientY; if (Math.abs(d) > 6) moved = true;
      if (moved) { document.body.classList.add("dragging"); document.documentElement.style.setProperty("--sheet", Math.max(120, Math.min(innerHeight * .94, from.h + d)) + "px"); }
    });
    const end = () => {
      if (!from) return; from = null; document.body.classList.remove("dragging"); if (!moved) return;
      const h = $("panel").offsetHeight; sheet(Object.keys(SHEET).sort((a, b) => Math.abs(SHEET[a]() - h) - Math.abs(SHEET[b]() - h))[0]);
    };
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("click", () => { if (moved) return void (moved = false); sheet({ peek: "half", half: "full", full: "peek" }[document.body.dataset.sheet] || "half"); });
    addEventListener("resize", () => sheet(document.body.dataset.sheet || "half"));
    sheet("half");
    if (!phone.matches) $("legend").open = true;
  })();
  $("q").addEventListener("focus", () => { if (phone.matches) sheet("full"); });
  $("zin").onclick = () => map.zoomIn(1);
  $("zout").onclick = () => map.zoomOut(1);

  // ---------- events ----------
  $("add").onclick = () => startDraw("place");
  $("reset").onclick = showAll;
  ["q", "fcity", "ftype", "fage"].forEach(id => $(id).addEventListener("input", () => {
    renderList(); redraw();
    if (id !== "q" && !sel) fit(shown().flatMap(p => p.geometry));
  }));
  $("list").addEventListener("click", e => { const f = e.target.closest("[data-find]"); if (f) return void findPlace(f.dataset.find); const b = e.target.closest("[data-i]"); if (b) select(places[+b.dataset.i]); });
  $("tool").addEventListener("change", async e => {
    try {
      const f = e.target.files && e.target.files[0];
      if (e.target.id === "file") { if (f) await pickFlight(f); }
      else if (e.target.id === "shape") { if (f) await pickShape(f); }
      else if (e.target.id === "pkind" && drawing) { drawing.line = e.target.value === "road"; $("followrow").hidden = !drawing.line || !geoKey; redraw(); live(); }
      else if (["follow", "pfind"].includes(e.target.id)) return;
      else preview();
    } catch (x) { fail(x.message); redraw(); }
  });
  // update as you type, so the form doesn't shift just as Save is being clicked
  $("tool").addEventListener("input", e => { if (["h", "fov", "tilt"].includes(e.target.id)) preview(); });
  $("tool").addEventListener("click", e => {
    const id = e.target.id;
    if (id === "cancel") { endTools(); redraw(); }
    else if (id === "undo" && drawing && !drawing.busy) { drawing.pts.length -= drawing.steps.pop() || 1; redraw(); live(); }
    else if (id === "finish") finishDraw();
    else if (id === "usave" && upload) {
      const date = $("udate").value; if (!date) return fail("Enter the date flown."); if (date > today()) return fail("The date flown can't be in the future.");
      const cap = { date, path: upload.path, footprint: upload.footprint, note: $("unote").value.trim() }, place = sel;
      save(() => addCapture(place, cap), "Saved, waiting for approval");
    } else if (id === "rsave") {
      const name = $("rname").value.trim(), city = $("rcity").value.trim(), place = sel;
      if (!name || !city) return fail("Enter a name and city.");
      save(async () => {
        if (demo) Object.assign(place, { name, city });
        else { await api(`places/${encodeURIComponent(place.id)}/update`, { name, city }); await reload(place.id); }
      }, "Renamed");
    }
  });
  async function request(btn, body) {
    const p = sel, key = p.id + "|" + body.deliverables;
    if (asked.has(key)) return;
    btn.disabled = true; asked.add(key);
    try {
      if (!demo) await api("requests", { city: p.city, area: p.name.slice(0, 80), ...body });
      renderInfo();
    } catch (x) { asked.delete(key); btn.disabled = false; note(x.message); }
  }
  $("info").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b || !sel) return;
    const p = sel;
    if (b.id === "replay") replay();
    else if (b.dataset.d) { stopReplay(); view = b.dataset.d; gapMark = null; render(); }
    else if (b.dataset.gap) { const g = gapsOf(measure(p, capsFor(p, view)))[+b.dataset.gap]; if (g) { gapMark = g.pts; if (phone.matches) sheet("half"); fit(g.pts); redraw(); } }
    else if (b.id === "tolist") back();
    else if (b.id === "cmp") { if (cmp) setCompare(null); else { endTools(); const d = dates(p); setCompare([d[d.length - 2], d[d.length - 1]]); } render(); }
    else if (b.id === "srt") openUpload();
    else if (b.id === "patch") startDraw("patch");
    else if (b.id === "rename") openRename();
    else if (b.id === "share") {
      const url = location.origin + location.pathname + "#place=" + p.id;
      try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; } catch (_) { note(url); }
    } else if (b.id === "remove") {
      if (!confirm(`Delete "${p.name}" and all its shoots? This can't be undone.`)) return;
      save(async () => {
        if (demo) { places = places.filter(x => x !== p); sel = null; }
        else { await api(`places/${encodeURIComponent(p.id)}/delete`, {}); await reload(null); }
      }, "Deleted");
    } else if (b.dataset.drop || b.dataset.approve) {
      const id = b.dataset.drop || b.dataset.approve, drop = !!b.dataset.drop;
      if (drop && !confirm("Delete this shoot? This can't be undone.")) return;
      b.disabled = true;
      try {
        if (demo) { if (drop) p.captures = p.captures.filter(c => String(c.id) !== id); else p.captures.find(c => String(c.id) === id).status = "approved"; cache = new Map(); }
        else { await api(`captures/${encodeURIComponent(id)}/${drop ? "delete" : "approve"}`, {}); await reload(p.id); }
        if (sel && view !== "all" && !dates(sel).includes(view)) view = "all";
        render();
      } catch (x) {
        b.disabled = false; note(x.message);
        if (x.status === 404 || x.status === 409) await reload().then(render, () => {});
      }
    } else if (b.dataset.pic) {
      const x = (p.previews || []).find(v => String(v.id) === b.dataset.pic); if (!x) return;
      $("bigimg").src = picSrc(x); $("bigimg").alt = "Preview of " + p.name; $("big").showModal();
    } else if (b.dataset.unpic) {
      if (pic.busy || !confirm("Remove this preview picture?")) return;
      const id = b.dataset.unpic;
      changePics(p, async () => {
        if (demo) p.previews = p.previews.filter(v => String(v.id) !== id);
        else { await api(`previews/${encodeURIComponent(id)}/delete`, {}); await reload(); }
      }, "Picture removed.");
    } else if (b.id === "req") request(b, { deliverables: "Existing tour" });
    else if (b.id === "reshoot") {
      const r = measure(p, approved(p));
      const what = !approved(p).length ? "Whole " + p.kind + " not shot yet." : p.kind === "road" ? "Gaps: " + gapsOf(r).map(g => metres(g.m)).join(", ") : `About ${acres(r.total - r.done)} acres not covered.`;
      request(b, { deliverables: "New shoot of gaps", notes: `${what} (coverage map place ${p.id})`.slice(0, 1000) });
    }
  });
  $("info").addEventListener("change", e => {
    if (e.target.id === "d0" || e.target.id === "d1") { setCompare([$("d0").value, $("d1").value]); render(); }
    const f = e.target.id === "padd" && e.target.files[0], place = sel;
    if (f) changePics(place, async () => {
      const data = await makePreview(f);
      if (demo) (place.previews = place.previews || []).push({ id: Date.now(), src: data });
      else { await api(`places/${encodeURIComponent(place.id)}/previews`, { data }); await reload(); }
    }, demo ? "Added (sample mode, not saved)." : "Picture added.");
  });
  // a picture that can't be loaded must say so, not show a broken box
  $("info").addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.replaceWith("Picture unavailable"); }, true);
  $("big").addEventListener("click", e => { if (e.target === $("big")) $("big").close(); });
  // another tab or person may have changed things while this one was hidden
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || demo || !me || cmp || drawing || upload || saving || pic.busy || !$("tool").hidden) return;
    reload().then(render, () => {});
  });
  // live: pick up newly approved shoots without a reload, without disturbing anything being done
  setInterval(async () => {
    if (document.visibilityState !== "visible" || demo || !me || cmp || drawing || upload || saving || pic.busy || flight || !$("tool").hidden || $("panel").contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const before = JSON.stringify(places);
    try { await reload(); } catch (e) { return; }
    if (JSON.stringify(places) !== before) { render(); note("Coverage just updated"); }
  }, 20000);
  function fromHash() {
    const id = (location.hash.match(/^#place=(\d+)$/) || [])[1];
    const p = id && places.find(x => String(x.id) === id);
    if (p && p !== sel) select(p);
    if (id && !p) note(demo ? "Log in to open that link." : "The place in that link is no longer on the map.");
    return !!p;
  }
  addEventListener("hashchange", fromHash);

  (async function () {
    try { me = await api("me"); if (!me.role) throw new Error("no role"); }
    catch (e) {
      // samples are only for visitors who aren't logged in; a failure must not look like real coverage
      if (e.status !== 401) {
        $("banner").hidden = false; $("banner").textContent = "Could not load coverage. Retrying…"; $("add").hidden = true;
        return void setTimeout(() => location.reload(), 10000);
      }
      demo = true; me = { role: "", name: "" };
    }
    if (demo) { places = samples(); $("banner").hidden = false; $("banner").textContent = "Sample data: not real surveys. Nothing is saved. Log in to see real coverage."; }
    else {
      const a = $("back"); a.href = { admin: "admin.html", builder: "builder.html", pilot: "pilot.html" }[me.role] || "login.html"; a.textContent = "Back to dashboard";
      try { places = await api("places"); $("banner").hidden = true; }
      catch (e) { $("banner").hidden = false; $("banner").textContent = "Could not load coverage: " + e.message + " Retrying…"; return void setTimeout(() => location.reload(), 10000); }
    }
    $("add").hidden = !isAdmin();
    render();
    if (!fromHash()) fit(places.flatMap(p => p.geometry));
  })();
})();
