/* Shared map icons: a drone pin shows wherever pilots are available (with a count badge). */
const ZQ_DRONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="5.5" r="2.6"/><circle cx="18.5" cy="5.5" r="2.6"/><circle cx="5.5" cy="18.5" r="2.6"/><circle cx="18.5" cy="18.5" r="2.6"/><path d="M7.4 7.4l3.2 3.2M16.6 7.4l-3.2 3.2M7.4 16.6l3.2-3.2M16.6 16.6l-3.2-3.2"/><rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1.4"/></svg>';

function zqIcon(a, sel) {
  const has = a.pilotsNearby > 0;
  return L.divIcon({
    className: "zm-wrap", iconSize: [40, 40], iconAnchor: [20, 20],
    html: `<div class="zm ${a.status} ${has ? "pilot" : "nopilot"}${sel ? " sel" : ""}"><span class="pin">${has ? ZQ_DRONE : ""}</span>${has ? `<em title="Pilots available">${a.pilotsNearby}</em>` : ""}</div>`
  });
}
