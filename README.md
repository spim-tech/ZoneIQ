# ZoneIQ: Phase 1 visual prototype

Front-end only, clickable, mock data. No backend, no build step.

**Latest requirements (addendum) are built in:** map-first Coverage Explorer for Hyderabad (20 areas, most detailed), Coimbatore (8) and Chennai (10).

## Run
- Open `index.html` directly, or from this folder run `npx serve` (or `python3 -m http.server 8000`) and open the URL.
- Needs internet for Google Fonts, Leaflet, Leaflet.markercluster, Pannellum and the free map tiles (CDN, pinned versions). Dark basemap: CARTO; satellite: Esri World Imagery.

## Pages
`index.html` landing · `login.html` fake role login · `builder.html` · `admin.html` · `pilot.html`

## Swap in real assets
- Hero video/poster, section images: drop files in `/assets` using the names in `ASSETS.md`. No code change needed.
- **360 panorama:** replace `assets/sample-360.jpg` (2:1 equirectangular, 4096×2048+). Config is in `js/main.js` (Pannellum).
- **Mock data:** `data.js` (38 areas with `radiusM`, 10 pilots, 12 requests, all fictional; coordinates approximate).
- **Area preview media:** `assets/area-<slug>.jpg` / `.mp4`, see `ASSETS.md` (prompts for every Hyderabad hotspot).
- **Colours:** dark blue and aqua palette. All colours are CSS variables at the top of `css/style.css` (`--navy-*`, `--blue-700`, `--aqua-*`, `--ice-50`).
- **Hero banner:** a real Leaflet map (free tiles) behind a gradient overlay, built in `js/hero-map.js` from `data.js`. Drone pins show where pilots are available; the city buttons (Hyderabad / Coimbatore / Chennai) fly the map. A Higgsfield `hero.mp4` is optional.
- **Free map links:** `js/maps-config.js` holds the tile URLs (CARTO dark, Esri satellite, OpenStreetMap; no API key). Change a URL there to change every landing-page map. A keyed MapTiler example is in the file.
- **Drone pin markers:** `js/icons.js` (pilot icon + count badge wherever pilots are available).

## Choices made (no clarifying questions asked)
- Status colours (green / amber / grey) are always paired with a text label.
- Map: CARTO dark basemap with an Esri satellite toggle; status hotspots (drone icon with count = pilots available; ring colour = status; pulsing = available), coverage circles and clusters.
- "Hosted in virtual tour ✓" is a visual state only. NOC link is a placeholder.
- Fake auth: any email/password routes to the chosen role (stored only in sessionStorage to label the sidebar).
- Stats on the landing page are illustrative.
- `step-*.jpg` slots are documented but not wired; gradients are used. Area previews are wired and carry an "Illustrative" label.
- Map circles show from zoom 10 up so the zoomed-out view stays clean; clusters take over when zoomed out.

## Demo script (about 5 minutes)
1. **Landing hero (30s):** headline, stats, the two buttons. Scroll to the statement and "How it works".
2. **Coverage Explorer (2 min, the main event):** stay on **Hyderabad**. Point out the pulsing green hotspots, amber partial, dim grey none, coverage circles, and the legend plus summary counts. Hover a hotspot for the tooltip, click **Kokapet** (View sample / Use existing), **Narsingi** (Reshoot), **Adibatla** (demand signal, pilots within 50 km, Request new shoot). Click a list row to fly to it and a marker to highlight its row. Open the **area dropdown**, search and tick two or three areas (map shows only those), then **Reset view**. Use the status chips, toggle **Satellite**, zoom out to show clusters, then switch to **Coimbatore** and **Chennai**.
3. **Content + 360 (30s):** drag the 360 viewer to rotate.
4. **Two ways + gap ladder (45s):** the two cards, then the radial diagram and fallback ladder.
5. **Pilots, hosting, standards (45s):** pilot teaser, Platform-hosted vs Self-hosted, specifications grid. Submit the contact form (builder / pilot tabs).
6. **Login → dashboards (90s):** `login.html`. **Builder:** map, requests with status chips, *New shoot request* drawer, delivered library. Back, log in as **Admin:** approve a pilot, *Assign / broadcast* on a New request, the in-house button, demand heatmap. Back, log in as **Pilot:** *Add coverage* drawer (click map to pin, tick NOC), Accept/Decline, self-hosting guide.
