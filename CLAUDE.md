# Spot Chart - the map

A phone web app for a small fishing group: open GPX spots on a NOAA chart, see the boat by GPS, mark spots, save the chart for offshore use. Built from no template. Live on GitHub Pages: https://joethetinbender.github.io/chart-viewer/ (a push to `main` is a deploy).

## Requirements
- Open and view GPX spot files (Lowrance / Garmin style mapping) on a phone, so the files do not depend on an SD card left in a vehicle.
- Add new spots on the map at a location of interest.

Status: build 2026.12.08.5 is live and accepted by the owner.

## Where things are
- `index.html` - the screen: top bar, sheets (Spots, one spot, Files, Offline), styles.
- `app.js` - everything else. `const BUILD` at the top: bump it every release, format YYYY.MM.DD.n, and with it the cache name and `app.js?v=` in `sw.js` and the `app.js?v=` in `index.html` (GitHub Pages lets browsers keep old files 10 minutes; the version on the address beats that).
- `sw.js` - keeps the app and chart pieces on the phone (cache `cv-tiles-v1` for chart pieces).
- `manifest.json`, `icons/` - home screen app.
- `vendor/leaflet.*` - Leaflet 1.9.4, kept here so the app works with no signal.
- Chart: NOAA Chart Display Service, `MCS/NOAAChartDisplay/.../MaritimeChartService/MapServer/export`, one call per square, depths in feet; `tileUrl()` in app.js. The WMTS/cached tile paths of `MarineChart_Services/NOAACharts` answer 400/404 (checked 2026-12-08). DO NOT switch back to them.
- Saved on the phone (localStorage): `spotChart.files`, `spotChart.home`, `spotChart.view`, `spotChart.ui`. NEVER rename these keys: renaming loses saved spots.
- Tests: a playwright script outside the repo; to test, serve the folder (`python -m http.server`), load a GPX, check `window.spotChart`.

## Rules special to this program
- NEVER commit user spots to git. The repo is public.
- Headings MUST be true (not magnetic). Depths MUST be in feet.

## KNOWN LIMITS
In README.md.
