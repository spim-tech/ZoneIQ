/* Coverage view: roads and sites, each with dated captures. Falls back to sample data when not logged in. */
(function () {
  const G = ZQGeo, $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let me = null, demo = false, places = [], sel = null, view = "all", cmp = null, drawing = null, upload = null;

  async function api(path, body) {
    const res = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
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
        cap(21, "2025-08-03", rows(17.4010, 3), 60), cap(22, "2026-10-21", rows(17.4012, 6), 60)] },
      { id: 3, name: "Sample site, Puppalguda (not shot)", kind: "site", city: "Hyderabad", geometry: [[17.4055, 78.3685], [17.4060, 78.3760], [17.3995, 78.3765], [17.3990, 78.3695]], captures: [] }
    ];
  }

  // ---------- helpers ----------
  const canAdd = () => demo || me.role === "admin";
  const canShoot = () => demo || me.role === "admin" || me.role === "pilot";
  const season = d => { const m = +String(d).slice(5, 7); return m >= 3 && m <= 5 ? "Summer" : m >= 6 && m <= 9 ? "Monsoon" : m >= 10 && m <= 11 ? "Post-monsoon" : "Winter"; };
  const approved = p => p.captures.filter(c => c.status === "approved");
  const dates = p => [...new Set(p.captures.map(c => c.date))].sort();
  const capsFor = (p, v) => v === "all" ? approved(p) : p.captures.filter(c => c.date === v);
  const sixAgo = new Date(); sixAgo.setMonth(sixAgo.getMonth() - 6);
  const ageColour = caps => caps.some(c => new Date(c.date) >= sixAgo) ? "#16a36a" : "#d98a00";
  const km = m => (m / 1000).toFixed(2), acres = m2 => (m2 / 4046.86).toFixed(1);
  function measure(p, caps) {
    if (p.kind === "road") { const r = G.roadCoverage(p.geometry, caps); return { ...r, text: `${km(r.done)} of ${km(r.total)} km` }; }
    const r = G.siteCoverage(p.geometry, caps); return { ...r, text: `${acres(r.done)} of ${acres(r.total)} acres` };
  }

  // ---------- maps ----------
  function makeMap(id) {
    const map = L.map(id, { zoomSnap: .25 }).setView([17.3945, 78.335], 14);
    const t = c => L.tileLayer(c.url, { attribution: c.attr, maxZoom: c.maxZoom });
    map.tiles = { street: t(ZQ_MAPS.osm), sat: t(ZQ_MAPS.sat) }; map.tiles.street.addTo(map);
    map.layer = L.layerGroup().addTo(map);
    return map;
  }
  const map = makeMap("map"); let map2 = null, syncing = false;
  function sync(a, b) { a.on("move", () => { if (syncing || !cmp) return; syncing = true; b.setView(a.getCenter(), a.getZoom(), { animate: false }); syncing = false; }); }
  $("base").onclick = e => {
    const sat = e.target.textContent === "Satellite";
    [map, map2].forEach(m => { if (!m) return; m.removeLayer(m.tiles[sat ? "street" : "sat"]); m.tiles[sat ? "sat" : "street"].addTo(m); });
    e.target.textContent = sat ? "Street map" : "Satellite";
  };

  function drawPlace(m, p, v, detail) {
    const caps = capsFor(p, v), line = (pts, o) => L.polyline(pts, o).addTo(m.layer), colour = caps.length ? ageColour(caps) : "#2563eb";
    const pick = layer => layer.bindTooltip(esc(p.name), { sticky: true }).on("click", () => { if (!drawing) select(p); });
    if (p.kind === "site") pick(L.polygon(p.geometry, { color: "#2563eb", weight: 2, dashArray: "8 8", fillOpacity: .04 }).addTo(m.layer));
    caps.forEach(c => {
      const pending = c.status !== "approved";
      if (c.footprint && c.footprint.length > 2) pick(L.polygon(c.footprint, { stroke: false, fillRule: "nonzero", fillColor: pending ? "#64748b" : colour, fillOpacity: p.kind === "road" ? .18 : .4 }).addTo(m.layer));
    });
    if (p.kind === "road") G.roadCoverage(p.geometry, caps).pieces.forEach(s => pick(line(s.pts, s.covered ? { color: colour, weight: 7 } : { color: "#2563eb", weight: 4, dashArray: "6 9" })));
    if (detail) caps.forEach(c => { if (c.path && c.path.length > 1) line(c.path, { color: "#7c3aed", weight: 2 }); });
  }
  function redraw() {
    map.layer.clearLayers(); if (map2) map2.layer.clearLayers();
    if (cmp && sel) { drawPlace(map, sel, cmp[0], true); drawPlace(map2, sel, cmp[1], true); }
    else places.forEach(p => drawPlace(map, p, sel === p ? view : "all", sel === p));
    if (upload && upload.path) { L.polyline(upload.path, { color: "#e11d48", weight: 3 }).addTo(map.layer); if (upload.footprint) L.polygon(upload.footprint, { stroke: false, fillRule: "nonzero", fillColor: "#e11d48", fillOpacity: .25 }).addTo(map.layer); }
    if (drawing) drawing.shape = (drawing.line ? L.polyline : L.polygon)(drawing.pts, { color: "#e11d48" }).addTo(map.layer);
  }
  const fit = pts => { if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 17, animate: false }); };

  // ---------- panel ----------
  function renderList() {
    $("list").innerHTML = places.length ? places.map((p, i) => {
      const caps = approved(p), r = measure(p, caps);
      return `<li><button data-i="${i}" aria-pressed="${sel === p}"><span>${p.kind === "road" ? "Road" : "Site"} · ${esc(p.name)}<br><small>${esc(p.city)} · ${caps.length ? "last shot " + esc(caps.map(c => c.date).sort().pop()) : "not shot yet"}</small></span><small>${r.text}</small></button></li>`;
    }).join("") : `<li class="muted">No roads or sites yet.</li>`;
  }
  const capLine = c => `<p><small>${esc(c.date)} · ${season(c.date)} · ${esc(c.pilot_name || "Pilot")}${c.status === "approved" ? "" : " · waiting for approval"}${c.note ? " · " + esc(c.note) : ""}</small>${c.status !== "approved" && canAdd() ? ` <button data-approve="${esc(c.id)}">Approve</button>` : ""}</p>`;
  function renderInfo() {
    const p = sel; if (!p) { $("info").textContent = "Pick a road or site."; return; }
    const ds = dates(p), caps = capsFor(p, view), r = measure(p, view === "all" ? approved(p) : caps);
    let body;
    if (cmp) {
      const opt = v => ds.map(d => `<option value="${esc(d)}"${d === v ? " selected" : ""}>${esc(d)} · ${season(d)}</option>`).join("");
      const a = measure(p, capsFor(p, cmp[0])), b = measure(p, capsFor(p, cmp[1])), diff = b.done - a.done;
      body = `<div class="row"><select id="d0" aria-label="Left date">${opt(cmp[0])}</select><select id="d1" aria-label="Right date">${opt(cmp[1])}</select></div>
        <p>Left: <b>${a.text}</b><br>Right: <b>${b.text}</b></p><p>${diff >= 0 ? "+" : "−"}${p.kind === "road" ? km(Math.abs(diff)) + " km" : acres(Math.abs(diff)) + " acres"} on the right</p>
        <p><small>Compare like with like: same route, height, camera angle and time of day.</small></p><button id="cmp">Close compare</button>`;
    } else {
      body = `<div class="row">${["all", ...ds].map(d => `<button data-d="${esc(d)}" aria-pressed="${view === d}">${d === "all" ? "All approved" : esc(d) + " · " + season(d)}</button>`).join("")}</div>
        <p><b>${r.text}</b> covered (approximate)</p>${(view === "all" ? p.captures : caps).map(capLine).join("") || "<p>Not shot yet.</p>"}
        ${ds.length > 1 ? `<button id="cmp">Compare two dates</button>` : ""}
        ${approved(p).length ? `<div class="glimpse">Glimpse preview goes here</div>${demo || me.role === "builder" ? `<button class="pri" id="req">Request this tour</button>` : ""}` : ""}
        ${canShoot() ? `<div class="row"><button id="srt">Upload flight file (.SRT)</button><button id="patch">Draw covered patch</button></div>` : ""}`;
    }
    $("info").innerHTML = `<h2>${esc(p.name)}</h2>${body}`;
  }
  function render() { renderList(); renderInfo(); redraw(); }

  function select(p) {
    endTools(); sel = p; view = "all"; setCompare(null); render();
    fit(p.geometry);
  }
  function setCompare(c) {
    cmp = c;
    $("pane2").hidden = !c; $("labelA").hidden = !c;
    if (c) {
      if (!map2) { map2 = makeMap("map2"); sync(map, map2); sync(map2, map); if ($("base").textContent !== "Satellite") { map2.removeLayer(map2.tiles.street); map2.tiles.sat.addTo(map2); } }
      $("labelA").textContent = `${c[0]} · ${season(c[0])}`; $("labelB").textContent = `${c[1]} · ${season(c[1])}`;
    }
    map.invalidateSize();
    if (c) { map2.invalidateSize(); fit(sel.geometry); map2.setView(map.getCenter(), map.getZoom(), { animate: false }); }
  }

  function note(msg) { $("tool").hidden = false; $("tool").textContent = msg; }
  function endTools() { drawing = null; upload = null; $("tool").hidden = true; $("tool").innerHTML = ""; }
  async function reload(keep) {
    places = await api("places");
    sel = places.find(p => p.id === keep) || null;
  }
  async function save(fn, done) {
    try { await fn(); endTools(); render(); note(done + (demo ? " (sample mode: kept until you reload the page)" : "")); }
    catch (e) { const el = $("err"); if (el) el.textContent = e.message; else note(e.message); }
  }
  async function addCapture(place, cap) {
    if (demo) place.captures.push({ id: Date.now(), status: "pending", pilot_name: "You (sample)", ...cap });
    else { await api(`places/${encodeURIComponent(place.id)}/captures`, cap); await reload(place.id); }
    view = cap.date;
  }
  const today = () => new Date().toLocaleDateString("en-CA");

  // ---------- SRT upload ----------
  function openUpload() {
    endTools(); const t = $("tool"); t.hidden = false;
    t.innerHTML = `<h2>Upload flight file for ${esc(sel.name)}</h2>
      <label>DJI .SRT file<input type="file" id="file" accept=".srt,.SRT"></label>
      <div id="fields" hidden><label>Date flown<input type="date" id="udate"></label>
      <label>Height above ground (m)<input type="number" id="h" min="1" max="500"></label>
      <label>Camera width of view (degrees)<input type="number" id="fov" min="10" max="160" value="82"></label>
      <label>Camera tilt from straight down (degrees)<input type="number" id="tilt" min="0" max="80" value="0"></label>
      <label>Note<input id="unote" maxlength="500"></label></div>
      <p id="sum" class="muted"></p><p><small>The red area is approximate: it assumes flat ground and a camera facing the way the drone flies.</small></p>
      <p id="err" role="alert"></p><div class="row"><button class="pri" id="usave" disabled>Save</button><button id="cancel">Cancel</button></div>`;
    redraw();
  }
  function preview() {
    if (!upload) return;
    upload.footprint = G.footprint(upload.path, +$("h").value, +$("fov").value, +$("tilt").value);
    $("sum").textContent = `Path ${km(G.length(upload.path))} km, ${upload.count} GPS points. ` + (upload.footprint ? "Approximate footprint shown." : "Enter the height to see the footprint.");
    $("usave").disabled = false; redraw();
  }
  $("tool").addEventListener("change", async e => {
    if (e.target.id !== "file") return preview();
    const f = e.target.files[0]; if (!f) return;
    upload = null; $("usave").disabled = true; $("fields").hidden = true; $("sum").textContent = ""; $("err").textContent = "";
    if (f.size > 30e6) { $("err").textContent = "That file is too large."; return redraw(); }
    const s = G.parseSRT(await f.text());
    if (!s.points.length) { $("err").textContent = "No GPS positions found in this file."; return redraw(); }
    upload = { path: G.thin(s.points), count: s.points.length };
    $("fields").hidden = false; $("udate").value = s.date || today();
    $("h").value = s.height ? Math.round(s.height) : ""; $("tilt").value = s.tilt === null ? 0 : Math.round(Math.max(0, Math.min(80, s.tilt)));
    preview(); fit(upload.path.concat(sel.geometry));
  });
  $("tool").addEventListener("click", e => {
    if (e.target.id === "cancel") { endTools(); redraw(); }
    if (e.target.id === "usave" && upload) {
      const date = $("udate").value; if (!date) { $("err").textContent = "Enter the date flown."; return; }
      const cap = { date, path: upload.path, footprint: upload.footprint, note: $("unote").value.trim() }, place = sel;
      e.target.disabled = true;
      save(() => addCapture(place, cap), "Saved, waiting for approval").then(() => { const b = $("usave"); if (b) b.disabled = false; });
    }
    if (e.target.id === "finish") finishDraw();
  });

  // ---------- drawing ----------
  function startDraw(kind) {
    endTools(); const t = $("tool"); t.hidden = false;
    if (kind === "patch") t.innerHTML = `<h2>Draw the patch you shot</h2><label>Date flown<input type="date" id="ddate" value="${today()}"></label><p>Click each corner on the map.</p>`;
    else t.innerHTML = `<h2>Add road or site</h2><label>Name<input id="pname" maxlength="100"></label><label>Type<select id="pkind"><option value="site">Site (area)</option><option value="road">Road (line)</option></select></label>
      <label>City<input id="pcity" maxlength="60" value="Hyderabad"></label><p>Click along the road, or each corner of the site.</p>`;
    t.insertAdjacentHTML("beforeend", `<p id="err" role="alert"></p><div class="row"><button class="pri" id="finish">Finish</button><button id="cancel">Cancel</button></div>`);
    setCompare(null); drawing = { kind, pts: [], line: false, place: sel }; redraw();
    const k = $("pkind"); if (k) k.onchange = () => { drawing.line = k.value === "road"; redraw(); };
  }
  map.on("click", e => { if (!drawing) return; drawing.pts.push([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]); redraw(); });
  function finishDraw() {
    const d = drawing; if (!d) return;
    const min = d.line ? 2 : 3;
    if (d.pts.length < min) { $("err").textContent = `Click at least ${min} points.`; return; }
    if (d.kind === "patch") {
      const date = $("ddate").value; if (!date) { $("err").textContent = "Enter the date flown."; return; }
      return save(() => addCapture(d.place, { date, path: [], footprint: d.pts, note: "Drawn by hand" }), "Patch saved, waiting for approval");
    }
    const body = { name: $("pname").value.trim(), kind: $("pkind").value, city: $("pcity").value.trim(), geometry: d.pts };
    if (!body.name || !body.city) { $("err").textContent = "Enter a name and city."; return; }
    save(async () => {
      if (demo) { sel = { id: Date.now(), captures: [], ...body }; places.push(sel); }
      else { const r = await api("places", body); await reload(r && r.id); }
      view = "all";
    }, "Added");
  }

  // ---------- events ----------
  $("add").onclick = () => startDraw("place");
  $("list").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) select(places[+b.dataset.i]); });
  $("info").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b || !sel) return;
    if (b.dataset.d) { view = b.dataset.d; render(); }
    else if (b.id === "cmp") { if (cmp) setCompare(null); else { endTools(); const d = dates(sel); setCompare([d[d.length - 2], d[d.length - 1]]); } render(); }
    else if (b.id === "srt") openUpload();
    else if (b.id === "patch") startDraw("patch");
    else if (b.dataset.approve) {
      const id = b.dataset.approve, keep = sel.id; b.disabled = true;
      try {
        if (demo) sel.captures.find(c => String(c.id) === id).status = "approved";
        else { await api(`captures/${encodeURIComponent(id)}/approve`, {}); await reload(keep); }
        render();
      } catch (x) { b.disabled = false; note(x.message); }
    } else if (b.id === "req") {
      b.disabled = true;
      try {
        if (!demo) await api("requests", { city: sel.city, area: sel.name.slice(0, 80), deliverables: "Existing tour" });
        b.textContent = demo ? "Requested (sample, nothing sent)" : "Request sent to SPIM";
      } catch (x) { b.disabled = false; note(x.message); }
    }
  });
  $("info").addEventListener("change", e => {
    if (e.target.id === "d0" || e.target.id === "d1") { setCompare([$("d0").value, $("d1").value]); render(); }
  });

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
      const a = document.querySelector("aside > a"); a.href = { admin: "admin.html", builder: "builder.html", pilot: "pilot.html" }[me.role] || "login.html"; a.textContent = "Back to dashboard";
      try { places = await api("places"); } catch (e) { $("banner").hidden = false; $("banner").textContent = "Could not load coverage: " + e.message; }
    }
    $("add").hidden = !canAdd();
    render();
    fit(places.flatMap(p => p.geometry));
  })();
})();
