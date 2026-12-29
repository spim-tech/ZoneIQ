/* Small flat-earth geometry and DJI .SRT parsing. Good enough for site and road sized shapes; all results are approximate. */
(function (root) {
  const R = 111320, rad = d => d * Math.PI / 180;
  const xy = (p, o) => [(p[1] - o[1]) * R * Math.cos(rad(o[0])), (p[0] - o[0]) * R];
  const ll = (q, o) => [o[0] + q[1] / R, o[1] + q[0] / (R * Math.cos(rad(o[0])))];
  const dist = (a, b) => Math.hypot(...xy(b, a));
  const length = line => line.slice(1).reduce((s, p, i) => s + dist(line[i], p), 0);
  function area(ring) { // square metres
    if (ring.length < 3) return 0;
    const q = ring.map(p => xy(p, ring[0]));
    return Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
  }
  function inside(p, ring) { // non-zero winding, so overlapping strips count once
    let w = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const side = (b[1] - a[1]) * (p[0] - a[0]) - (p[1] - a[1]) * (b[0] - a[0]);
      if (a[0] <= p[0]) { if (b[0] > p[0] && side > 0) w++; } else if (b[0] <= p[0] && side < 0) w--;
    }
    return w !== 0;
  }
  function nearLine(p, line, m) {
    const q = line.map(v => xy(v, p));
    if (q.length === 1) return Math.hypot(...q[0]) <= m;
    return q.slice(1).some((b, i) => {
      const a = q[i], dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len)) : 0;
      return Math.hypot(a[0] + t * dx, a[1] + t * dy) <= m;
    });
  }
  /* A capture covers a point if it is in its footprint; with no footprint, if it is within 60 m of the path. */
  const covers = (c, p) => c.footprint && c.footprint.length > 2 ? inside(p, c.footprint) : !!(c.path && c.path.length && nearLine(p, c.path, 60));
  /* Road split into pieces of about 20 m, each marked covered or not. */
  function roadCoverage(line, caps) {
    const pieces = []; let done = 0, total = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], d = dist(a, b), n = Math.max(1, Math.ceil(d / 20));
      for (let k = 0; k < n; k++) {
        const at = f => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        const hit = caps.some(c => covers(c, at((k + .5) / n)));
        total += d / n; if (hit) done += d / n;
        const last = pieces[pieces.length - 1];
        if (last && last.covered === hit) last.pts.push(at((k + 1) / n));
        else pieces.push({ covered: hit, pts: [at(k / n), at((k + 1) / n)] });
      }
    }
    return { pieces, done, total };
  }
  /* Share of a site covered, by sampling a grid of points inside it. */
  function siteCoverage(ring, caps) {
    const lat = ring.map(p => p[0]), lng = ring.map(p => p[1]), N = 80;
    const lo = [Math.min(...lat), Math.min(...lng)], hi = [Math.max(...lat), Math.max(...lng)];
    let all = 0, hit = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p = [lo[0] + (hi[0] - lo[0]) * (i + .5) / N, lo[1] + (hi[1] - lo[1]) * (j + .5) / N];
      if (!inside(p, ring)) continue;
      all++; if (caps.some(c => covers(c, p))) hit++;
    }
    const total = area(ring), share = all ? hit / all : 0;
    return { total, done: total * share, share };
  }
  /* Keep points at least `gap` metres apart, and no more than `max` of them. */
  function thin(path, gap = 5, max = 150) {
    let out = path;
    for (;;) {
      const kept = [out[0]];
      out.forEach(p => { if (dist(kept[kept.length - 1], p) >= gap) kept.push(p); });
      const end = out[out.length - 1];
      if (kept[kept.length - 1] !== end && kept.length > 0 && dist(kept[kept.length - 1], end) > 0) kept.push(end);
      if (kept.length <= max) return kept;
      out = kept; gap *= 1.5;
    }
  }
  /* Ground seen from a path, as one ring made of a rectangle per leg.
     height m above ground, hfov degrees, tilt degrees away from straight down (0 = nadir), camera facing travel. */
  function footprint(path, height, hfov, tilt) {
    if (!(height > 0) || !(hfov > 0 && hfov < 170) || path.length < 1) return null;
    const half = rad(hfov / 2), vhalf = Math.atan(Math.tan(half) * 9 / 16), t = rad(Math.max(0, Math.min(80, tilt || 0)));
    const near = height * Math.tan(t - vhalf), far = height * Math.tan(Math.min(rad(80), t + vhalf));
    const w = height / Math.cos(t) * Math.tan(half), o = path[0];
    const q = path.map(p => xy(p, o));
    const legs = q.length === 1 ? [[q[0], q[0]]] : q.slice(1).map((b, i) => [q[i], b]);
    const rects = legs.map(([a, b]) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = d ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [0, 1], n = [-u[1], u[0]];
      const pt = (p, f, s) => ll([p[0] + u[0] * f + n[0] * s, p[1] + u[1] * f + n[1] * s], o);
      return [pt(a, near, -w), pt(b, far, -w), pt(b, far, w), pt(a, near, w)];
    });
    const ring = [];
    rects.forEach(r => ring.push(...r, r[0]));
    for (let i = rects.length - 2; i >= 0; i--) ring.push(rects[i][0]); // retrace the links so they cancel out
    return ring;
  }
  /* DJI subtitle files differ by model: "[latitude: x] [longitude: y]" (some spell it longtitude) or "GPS(lon,lat,alt)". */
  function parseSRT(txt) {
    const num = (s, re) => { const m = s.match(re); return m ? +m[1] : null; };
    const points = [], alts = [], tilts = []; let date = null;
    for (const block of String(txt).split(/\r?\n\s*\r?\n/)) {
      let lat = num(block, /\[\s*latitude\s*:\s*(-?[\d.]+)/i), lng = num(block, /\[\s*long?t?itude\s*:\s*(-?[\d.]+)/i);
      if (lat === null || lng === null) {
        const g = block.match(/GPS\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/i);
        if (g) { lng = +g[1]; lat = +g[2]; }
      }
      date = date || (block.match(/\b(20\d\d)[-.](\d\d)[-.](\d\d)\b/) || []).slice(1).join("-") || null;
      if (lat === null || lng === null || !isFinite(lat) || !isFinite(lng) || (!lat && !lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      points.push([lat, lng]);
      const alt = num(block, /rel_alt\s*:\s*(-?[\d.]+)/i); if (alt > 0) alts.push(alt);
      const p = num(block, /gb_pitch\s*:\s*(-?[\d.]+)/i); if (p !== null) tilts.push(90 + p);
    }
    const mid = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : null;
    return { points, date, height: mid(alts), tilt: mid(tilts) };
  }
  root.ZQGeo = { dist, length, area, inside, covers, roadCoverage, siteCoverage, thin, footprint, parseSRT };
})(typeof window !== "undefined" ? window : globalThis);
