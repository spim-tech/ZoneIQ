/* Demo store: one request list shared by the three dashboards, kept in this browser only. */
const ZQStore = {
  key: "zoneiq-requests-v1",
  all() {
    try { const s = JSON.parse(localStorage.getItem(this.key)); if (Array.isArray(s)) return s; } catch (_) {}
    const seed = { "R-1002": "P1", "R-1008": "P7" };
    return ZONEIQ.requests.map(r => ({ ...r, pilot: seed[r.id] || null }));
  },
  save(list) { localStorage.setItem(this.key, JSON.stringify(list)); },
  update(id, changes) { this.save(this.all().map(r => r.id === id ? { ...r, ...changes } : r)); },
  add(req) {
    const list = this.all(), n = Math.max(1000, ...list.map(r => +r.id.slice(2))) + 1;
    list.push({ ...req, id: "R-" + n, status: "New", pilot: null }); this.save(list); return "R-" + n;
  },
  reset() { localStorage.removeItem(this.key); },
  // redraw when another tab changes the list
  watch(fn) { window.addEventListener("storage", e => { if (e.key === this.key || e.key === null) fn(); }); fn(); }
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pilotName = id => id === "ANY" ? "Open to city pilots" : id === "HOUSE" ? "In-house team" : (ZONEIQ.pilots.find(p => p.id === id) || {}).name || "";
