# ZoneIQ asset slots

Drop files into `/assets` with the exact names below. **Every slot already has a blue-gradient fallback**, so the page works before any file exists (a missing file is simply hidden).

## Rules
- Higgsfield (AI image-to-video) makes the cinematic visuals only. It is not part of the app logic.
- AI visuals are for mood and marketing look. Anything that stands in for a pilot's real shoot carries a small **"Illustrative"** label (already built into the explorer preview card).
- Real coverage previews must come from real pilot footage. A true 360 panorama cannot come from Higgsfield.
- **Workflow:** generate a still first, then animate it with one camera move (push-in, orbit or top-down descent). Clips are 6 to 10 seconds, loopable, under 6 MB. Images are JPG or WebP under 300 KB.
- **Prompt style:** subject + camera move + time of day + colour grade (deep blue and teal, aqua highlights) + "photorealistic, architectural, no text, no watermark".

## Hero banner
The hero now shows a **real map with an overlay** (free tiles, see `js/maps-config.js`) and drone pins for the available areas, switchable by city. No image is required. An optional Higgsfield clip can sit behind it, but the map tiles cover it, so it is mainly useful for other sections.
- `hero.mp4` prompt (optional): *Slow cinematic top-down drone descent over Hyderabad at dusk, stylised map-like city with glowing road lines and the Hussain Sagar lake, deep blue and teal grade, aqua highlights, photorealistic, no text, no logos, no watermark.*

## Core slots
| Filename | Size / format | Higgsfield prompt |
|---|---|---|
| `hero.mp4` (+ `hero.webm` optional) | 1920×1080, H.264, 6–10 s, seamless loop, under 6 MB, muted | Slow cinematic drone push-in over a modern township at dusk, deep blue sky, aqua-lit water and road lines, smooth forward motion, deep blue and teal grade, photorealistic, architectural, no close-up people, no text, no logos, no watermark |
| `hero-poster.jpg` | 1920×1080 | First frame of the hero: modern township from above at dusk, deep blue and teal grade, aqua highlights, photorealistic, no text, no watermark |
| `statement-portrait.jpg` | 3:4 (1200×1600) | Tall aerial view of a residential tower cluster at blue hour, slight top-down angle, glowing windows, deep blue and teal grade, photorealistic, architectural, no text, no watermark |
| `step-1.jpg`, `step-2.jpg`, `step-3.jpg` (optional, not wired yet) | 4:3 | Map-like top-down view of a city layout with plots, roads and green belts, aqua accent lines, deep blue grade, photorealistic, no text, no watermark |
| `content-aerial.jpg` | 4:3 | Aerial photo of a gated plotted layout with wide roads and greenery, golden-blue hour, deep blue and teal grade, photorealistic, no text, no watermark |
| `content-360.jpg` | 4:3 flat preview | Wide rooftop-height view over a residential district with a skyline, blue hour, teal grade, photorealistic, no text, no watermark |
| `content-video-poster.jpg` | 4:3 | Drone frame over a construction-stage township with cranes and a road network at dusk, deep blue and teal grade, photorealistic, no text, no watermark |
| `content-ortho.jpg` | 4:3 | Orthomosaic-style straight top-down map of plots and roads, crisp, aqua boundary lines, deep blue grade, photorealistic, no text, no watermark |
| `sample-360.jpg` | 2:1 equirectangular, at least 4096×2048 | **Do not use Higgsfield.** Use a real drone panorama or a panorama from your virtual tour platform. A labelled placeholder is included. |

## Explorer preview card: one slot per area
The preview card tries `assets/area-<slug>.jpg` (16:9, thumbnail and video poster) and, optionally, `assets/area-<slug>.mp4` (a 6–10 s looping "drone flythrough" generated from the still). `<slug>` is the lowercase area name with non-letters replaced by `-`. Coimbatore and Chennai use the same pattern (for example `area-saravanampatti.jpg`, `area-sholinganallur-omr.jpg`); until files exist they show the gradient fallback.

### Hyderabad hotspot previews (all 20)
Still prompt template: *"Aerial view of [AREA], Hyderabad, [FLAVOUR], blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark"*. Clip: animate the still with *"slow drone push-in, 8 seconds, loopable"*.

| Area | Files | Prompt |
|---|---|---|
| HITEC City | `area-hitec-city.jpg` / `area-hitec-city.mp4` | Aerial view of HITEC City, Hyderabad, showing glass IT towers and a flyover grid, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Madhapur | `area-madhapur.jpg` / `area-madhapur.mp4` | Aerial view of Madhapur, Hyderabad, showing dense office towers and tree-lined avenues, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Gachibowli | `area-gachibowli.jpg` / `area-gachibowli.mp4` | Aerial view of Gachibowli, Hyderabad, showing a stadium district with towers and wide boulevards, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Kondapur | `area-kondapur.jpg` / `area-kondapur.mp4` | Aerial view of Kondapur, Hyderabad, showing mid-rise residential blocks and green pockets, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Manikonda | `area-manikonda.jpg` / `area-manikonda.mp4` | Aerial view of Manikonda, Hyderabad, showing apartment clusters and a lake edge, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Narsingi | `area-narsingi.jpg` / `area-narsingi.mp4` | Aerial view of Narsingi, Hyderabad, showing gated villa layouts and the outer ring road, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Kokapet | `area-kokapet.jpg` / `area-kokapet.mp4` | Aerial view of Kokapet, Hyderabad, showing tall residential towers rising over open plots, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Financial District | `area-financial-district.jpg` / `area-financial-district.mp4` | Aerial view of Financial District, Hyderabad, showing a skyline of new tall towers and wide roads, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Tellapur | `area-tellapur.jpg` / `area-tellapur.mp4` | Aerial view of Tellapur, Hyderabad, showing large plotted layouts with young towers and open land, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Miyapur | `area-miyapur.jpg` / `area-miyapur.mp4` | Aerial view of Miyapur, Hyderabad, showing metro viaduct, apartment blocks and a busy junction, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Bachupally | `area-bachupally.jpg` / `area-bachupally.mp4` | Aerial view of Bachupally, Hyderabad, showing gated communities and a lake with scattered construction, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Kompally | `area-kompally.jpg` / `area-kompally.mp4` | Aerial view of Kompally, Hyderabad, showing suburban layouts, villas and green belts, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Medchal | `area-medchal.jpg` / `area-medchal.mp4` | Aerial view of Medchal, Hyderabad, showing open farmland, a highway and emerging plots, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Uppal | `area-uppal.jpg` / `area-uppal.mp4` | Aerial view of Uppal, Hyderabad, showing dense residential grid, metro line and a stadium, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Ghatkesar | `area-ghatkesar.jpg` / `area-ghatkesar.mp4` | Aerial view of Ghatkesar, Hyderabad, showing highway, industrial sheds and open land, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Adibatla | `area-adibatla.jpg` / `area-adibatla.mp4` | Aerial view of Adibatla, Hyderabad, showing an aerospace/industrial park edge with wide empty plots and fresh roads, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Shamshabad | `area-shamshabad.jpg` / `area-shamshabad.mp4` | Aerial view of Shamshabad, Hyderabad, showing airport surroundings, logistics yards and open land, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Patancheru | `area-patancheru.jpg` / `area-patancheru.mp4` | Aerial view of Patancheru, Hyderabad, showing industrial belt and expanding residential layouts, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Shadnagar | `area-shadnagar.jpg` / `area-shadnagar.mp4` | Aerial view of Shadnagar, Hyderabad, showing rural plots along a highway with scattered new developments, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
| Puppalguda | `area-puppalguda.jpg` / `area-puppalguda.mp4` | Aerial view of Puppalguda, Hyderabad, showing compact residential area beside new tower sites, blue hour, deep blue and teal grade, aqua highlights, photorealistic, architectural, no text, no watermark. Clip: slow drone push-in, 8 s, loopable |
