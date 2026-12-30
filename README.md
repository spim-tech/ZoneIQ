# ZoneIQ

Drone coverage marketplace. Static pages (no build step) with a small API in Cloudflare Pages Functions and a D1 database.

## Pages
- `index.html` public landing page. Its map, areas and pilot numbers are **sample data** from `data.js`; the enquiry forms are real and saved for the team.
- `privacy.html` privacy notice (draft).
- `login.html`, `account.html` (change password), `builder.html`, `pilot.html`, `admin.html`, `coverage.html` need the API.

## Code
- `functions/api/[[path]].js` API. `db/*.sql` database tables.
- `js/maps-config.js` map tile links. The Geoapify key there is public, so restrict it to your site address.
- `assets/` optional media, names in `ASSETS.md`. A missing file is hidden.

## Deploy
A push to `main` runs `.github/workflows/deploy.yml`, which publishes the site **live**.

## Local run
`index.html` works from any static server (the forms need the API). For everything, use `wrangler pages dev` with a D1 binding named `DB`.
