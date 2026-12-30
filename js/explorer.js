/* Coverage Explorer (map-first): clusters, hotspots, coverage circles, area multi-select, list/map sync */
(function () {
  const D = ZONEIQ;
  const $ = (s) => document.querySelector(s);
  const state = { city: "Hyderabad", filter: "all", view: "map", selected: null, picked: new Set(), q: "", base: "dark" };
  const COLORS = { available: "#34D399", partial: "#F5B84B", none: "#7C8CA3" };
  const fmt = (d) => d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "No shoot yet";

  const tabsEl = $("#city-tabs"), tbody = $("#area-body"), preview = $("#preview");
  let map, cluster, circles, markers = {}, tiles = {};

  // ---------- data helpers ----------
  const cityAreas = () => D.areas.filter(a => a.city === state.city);
  function visible() {
    return cityAreas().filter(a =>
      (state.filter === "all" || a.status === state.filter) &&
      (state.picked.size === 0 || state.picked.has(a.id)));
  }

  // ---------- UI renderers ----------
  function renderTabs() {
    tabsEl.innerHTML = D.cities.map(c =>
      `<button class="tab" role="tab" aria-selected="${c === state.city}" data-city="${c}">${c}</button>`).join("");
  }
  function renderSummary() {
    const l = cityAreas(), n = s => l.filter(a => a.status === s).length;
    $("#city-summary").innerHTML =
      `<b>${n("available")}</b> areas covered · <b>${n("partial")}</b> partial · <b>${n("none")}</b> no coverage`;
  }
  function renderMsel() {
    const q = state.q.toLowerCase();
    const items = cityAreas().filter(a => a.area.toLowerCase().includes(q));
    $("#msel-list").innerHTML = items.length ? items.map(a => `
      <li><label><input type="checkbox" value="${a.id}" ${state.picked.has(a.id) ? "checked" : ""}>
        <span class="dot s-${a.status}" style="margin:0"></span>${a.area}
        <small class="muted" style="margin-left:auto">${D.statusLabel[a.status]}</small></label></li>`).join("")
      : `<li class="muted" style="padding:8px;font-size:13px">No areas match.</li>`;
    const n = state.picked.size;
    $("#msel-btn").firstElementChild.textContent = n ? `${n} area${n > 1 ? "s" : ""} selected` : `All areas (${cityAreas().length})`;
  }
  function renderTable() {
    const rows = visible();
    if (!rows.length) { tbody.innerHTML = `<tr><td colspan="5" class="muted">No areas match these filters.</td></tr>`; return; }
    tbody.innerHTML = rows.map(a => `
      <tr data-id="${a.id}" tabindex="0" class="${state.selected && state.selected.id === a.id ? "sel" : ""}">
        <td>${a.area}</td>
        <td><span class="dot s-${a.status}"></span>${D.statusLabel[a.status]}</td>
        <td>${fmt(a.lastShot)}</td>
        <td>${a.types.length ? a.types.join(", ") : "—"}</td>
        <td>${a.pilotsNearby}</td>
      </tr>`).join("");
  }
  function renderPreview() {
    const a = state.selected;
    if (!a) { preview.innerHTML = `<span class="eyebrow">Choose an area</span><h3>Select a hotspot or a row</h3>`; return; }
    let actions, callout = "";
    if (a.status === "available") {
      actions = `<button class="pill" data-act="use">Use existing</button>`;
    } else if (a.status === "partial") {
      actions = `<button class="pill" data-act="use">Use existing</button><button class="pill ghost" data-act="new">Reshoot</button>`;
      callout = `<div class="callout">Older footage on file. Reuse it or ask for a fresh shoot.</div>`;
    } else {
      actions = `<button class="pill" data-act="new">Request new shoot</button>`;
      callout = `<div class="callout">${a.demandCount} builders asked for this area · ${a.pilotsNearby} pilot${a.pilotsNearby === 1 ? "" : "s"} within 50 km</div>`;
    }
    preview.innerHTML = `
      <span class="eyebrow">${a.city} · sample</span>
      <h3>${a.area}</h3>
      <span class="chip s-${a.status}">${D.statusLabel[a.status]}</span>
      <dl>
        <dt>Latest shoot</dt><dd>${fmt(a.lastShot)}</dd>
        <dt>Content</dt><dd>${a.types.length ? a.types.join(", ") : "None yet"}</dd>
        <dt>Pilots available</dt><dd>${a.pilotsNearby}</dd>
        <dt>Hosting</dt><dd>${a.hosting ? (a.hosting === "Platform" ? "Platform-hosted" : "Self-hosted by pilot") : "—"}</dd>
        <dt>Demand</dt><dd>${a.demandCount} builder requests</dd>
      </dl>
      ${callout}
      <div class="pv-actions">${actions}</div>
      <p class="fake-note">Sample data, not real availability.</p>`;
  }

  // ---------- map ----------
  const iconFor = (a, sel) => zqIcon(a, sel);

  function initMap() {
    $("#map").textContent = "";
    map = L.map("map", { zoomSnap: .25, scrollWheelZoom: false }).setView(D.cityCenters[state.city], 11);
    tiles.dark = L.tileLayer(ZQ_MAPS.dark.url, { attribution: ZQ_MAPS.dark.attr, maxZoom: ZQ_MAPS.dark.maxZoom }).addTo(map);
    tiles.sat = L.tileLayer(ZQ_MAPS.sat.url, { attribution: ZQ_MAPS.sat.attr, maxZoom: ZQ_MAPS.sat.maxZoom });
    // if the tiles can't be fetched, say so and point to the list
    let loaded = 0, failed = 0;
    const note = $("#map-note");
    Object.values(tiles).forEach(t => t.on("tileload", () => { loaded++; note.hidden = true; }).on("tileerror", () => { if (++failed > 3 && !loaded) note.hidden = false; }));
    cluster = !L.markerClusterGroup ? L.layerGroup().addTo(map) : L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 46, spiderfyOnMaxZoom: true,
      iconCreateFunction: c => L.divIcon({ html: `<div class="zc"><span>${c.getChildCount()}</span></div>`, className: "zc-wrap", iconSize: [44, 44] })
    }).addTo(map);
    circles = L.layerGroup();
    const syncCircles = () => { if (map.getZoom() >= 10) { if (!map.hasLayer(circles)) circles.addTo(map); } else map.removeLayer(circles); };
    map.on("zoomend", syncCircles);
    map.on("click", () => map.scrollWheelZoom.enable());
    map.on("mouseout", () => map.scrollWheelZoom.disable());
    map._syncCircles = syncCircles;
    syncCircles();
  }

  function drawMap() {
    if (!map) return;
    cluster.clearLayers(); circles.clearLayers(); markers = {};
    visible().forEach(a => {
      const sel = state.selected && state.selected.id === a.id;
      const m = L.marker([a.lat, a.lng], { icon: iconFor(a, sel), title: a.area, riseOnHover: true });
      m.bindTooltip(`<b>${a.area}</b><br>${D.statusLabel[a.status]} · ${a.lastShot ? "Last shoot " + fmt(a.lastShot) : "No shoot yet"}<br>${a.pilotsNearby ? "Drone pilots available: " + a.pilotsNearby : "No pilots nearby"}`, { direction: "top", offset: [0, -12] });
      m.on("click", () => select(a, { fromMap: true }));
      markers[a.id] = m; cluster.addLayer(m);
      circles.addLayer(L.circle([a.lat, a.lng], {
        radius: a.radiusM, color: COLORS[a.status], weight: 1.5, opacity: a.status === "none" ? .35 : .8,
        fillColor: COLORS[a.status], fillOpacity: a.status === "none" ? .05 : .14, dashArray: a.status === "none" ? "4 6" : null, interactive: false
      }));
    });
  }

  function fitMap() {
    if (!map || state.view !== "map") return;
    const l = visible();
    if (!l.length) { map.flyTo(D.cityCenters[state.city], 11, { duration: 1.1 }); return; }
    if (l.length === 1) { map.flyTo([l[0].lat, l[0].lng], 13, { duration: 1.1 }); return; }
    map.flyToBounds(L.latLngBounds(l.map(a => [a.lat, a.lng])), { padding: [60, 60], maxZoom: 12, duration: 1.2 });
  }

  function scrollRowIntoView(id) {
    const tr = tbody.querySelector(`tr[data-id="${id}"]`), wrap = $("#list-view");
    if (!tr || !wrap) return;
    const top = tr.offsetTop - wrap.offsetTop, h = tr.offsetHeight;
    if (top < wrap.scrollTop + 40) wrap.scrollTo({ top: top - 40, behavior: "smooth" });
    else if (top + h > wrap.scrollTop + wrap.clientHeight) wrap.scrollTo({ top: top - wrap.clientHeight + h + 8, behavior: "smooth" });
  }

  // ---------- selection / refresh ----------
  function select(a, opts = {}) {
    const prev = state.selected;
    state.selected = a;
    renderTable(); renderPreview();
    if (map) {
      if (prev && markers[prev.id]) markers[prev.id].setIcon(iconFor(prev, false));
      if (a && markers[a.id]) markers[a.id].setIcon(iconFor(a, true));
      if (a && !opts.fromMap && state.view === "map") map.flyTo([a.lat, a.lng], Math.max(map.getZoom(), 13), { duration: 1 });
    }
    if (a && opts.fromMap) scrollRowIntoView(a.id);
  }

  function refresh(fit) {
    renderTabs(); renderSummary(); renderMsel();
    const rows = visible();
    if (!state.selected || !rows.includes(state.selected)) state.selected = rows[0] || null;
    renderTable(); renderPreview(); drawMap();
    if (map && markers[state.selected && state.selected.id]) markers[state.selected.id].setIcon(iconFor(state.selected, true));
    if (fit) fitMap();
  }

  function setView(v) {
    state.view = v;
    $("#map-shell").hidden = v !== "map";
    $("#list-view").classList.toggle("tall", v === "list");
    document.querySelectorAll("#view-toggle button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === v));
    if (v === "map" && map) { setTimeout(() => { map.invalidateSize(); fitMap(); }, 60); }
  }

  // ---------- events ----------
  tabsEl.addEventListener("click", e => {
    const b = e.target.closest("[data-city]"); if (!b || b.dataset.city === state.city) return;
    state.city = b.dataset.city; state.selected = null; state.picked.clear(); state.q = ""; $("#msel-q").value = "";
    refresh(true);
  });
  document.querySelectorAll(".fchip").forEach(c => c.addEventListener("click", () => {
    state.filter = c.dataset.filter;
    document.querySelectorAll(".fchip").forEach(x => x.setAttribute("aria-pressed", x === c));
    refresh(true);
  }));
  document.querySelectorAll("#view-toggle button").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));

  const pick = (e) => {
    const tr = e.target.closest("tr[data-id]"); if (!tr) return;
    select(D.areas.find(a => a.id === +tr.dataset.id));
  };
  tbody.addEventListener("click", pick);
  tbody.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e); } });

  // multi-select
  const mbtn = $("#msel-btn"), mpanel = $("#msel-panel");
  const toggleMsel = (open) => { mpanel.hidden = !open; mbtn.setAttribute("aria-expanded", open); if (open) $("#msel-q").focus(); };
  mbtn.addEventListener("click", () => toggleMsel(mpanel.hidden));
  document.addEventListener("click", e => { if (!e.target.closest("#msel")) toggleMsel(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggleMsel(false); });
  $("#msel-q").addEventListener("input", e => { state.q = e.target.value; renderMsel(); });
  $("#msel-list").addEventListener("change", e => {
    const id = +e.target.value; e.target.checked ? state.picked.add(id) : state.picked.delete(id);
    refresh(true);
  });
  $("#msel-clear").addEventListener("click", () => { state.picked.clear(); state.q = ""; $("#msel-q").value = ""; refresh(true); });

  // map ui
  document.querySelectorAll("[data-base]").forEach(b => b.addEventListener("click", () => {
    if (!map) return;
    const to = b.dataset.base; if (to === state.base) return;
    map.removeLayer(tiles[state.base]); tiles[to].addTo(map).bringToBack(); state.base = to;
    document.querySelectorAll("[data-base]").forEach(x => x.setAttribute("aria-pressed", x === b));
  }));
  $("#reset-view").addEventListener("click", () => { state.picked.clear(); state.q = ""; $("#msel-q").value = ""; refresh(true); });

  // preview actions
  const dialog = $("#action-dialog");
  preview.addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b || !state.selected) return;
    const a = state.selected;
    $("#dialog-body").innerHTML = `This is sample data, so nothing has been sent. To request coverage for <b>${a.area}</b>, <a href="login.html">log in as a builder</a>, or <a href="#contact" onclick="this.closest('dialog').close()">send us an enquiry</a>.`;
    dialog.showModal();
  });
  $("#dialog-close").addEventListener("click", () => dialog.close());

  // The list works at once. Map libraries are fetched only when the explorer is nearly on screen.
  const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/", CLUSTER = "https://unpkg.com/leaflet.markercluster@1.5.3/dist/";
  const add = (tag, attrs) => new Promise((ok, bad) => {
    const el = Object.assign(document.createElement(tag), attrs, { onload: ok, onerror: bad });
    document.head.appendChild(el);
  });
  async function loadMap() {
    try {
      const css = href => add("link", { rel: "stylesheet", href });
      await Promise.all([css(LEAFLET + "leaflet.css"), add("script", { src: LEAFLET + "leaflet.js" })]);
    } catch (_) {
      $("#map").innerHTML = '<p class="map-msg">The map could not load. Use the list below, or check your connection and reload.</p>';
      return;
    }
    // clustering is optional: without it, plain markers are drawn
    await Promise.all([add("link", { rel: "stylesheet", href: CLUSTER + "MarkerCluster.css" }), add("script", { src: CLUSTER + "leaflet.markercluster.js" })]).catch(() => {});
    initMap(); drawMap(); fitMap();
  }
  refresh(false);
  if (!window.IntersectionObserver) loadMap();
  else {
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); loadMap(); } }, { rootMargin: "500px" });
    io.observe($("#coverage"));
  }
})();
