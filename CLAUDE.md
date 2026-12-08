# Spot Chart - the map

A phone web app for Joe, his son and the guys he fishes with: open GPX spots on a NOAA chart, see the boat by GPS, mark spots, save the chart for offshore. Started 12/8/2026, new, from no template. Live on GitHub Pages: https://joethetinbender.github.io/chart-viewer/ (a push to `main` is a deploy).

Joe's words (12/8/2026): "could you build a lowrance or garmin type mapping thing for us to open and look at files like that?" / "my son and the guys I fish with are a bit absent minded at times and would probably leave the card in the truck. I'd look cool if I had it on my phone as well." / "can we add spots on the map if we come across a great location?"

Joe, 12/8/2026, on seeing it live (build 2026.12.08.5): "wow!   great job!   that is badass"

## Where things are
- `index.html` - the screen: top bar, sheets (Spots, one spot, Files, Offline), styles.
- `app.js` - everything else. `const BUILD` at the top: bump it every release, format YYYY.MM.DD.n, and with it the cache name and `app.js?v=` in `sw.js` and the `app.js?v=` in `index.html` (GitHub Pages lets browsers keep old files 10 minutes; the version on the address beats that).
- `sw.js` - keeps the app and chart pieces on the phone (cache `cv-tiles-v1` for chart pieces).
- `manifest.json`, `icons/` - home screen app.
- `vendor/leaflet.*` - Leaflet 1.9.4, kept here so the app works with no signal.
- Chart: NOAA Chart Display Service, `MCS/NOAAChartDisplay/.../MaritimeChartService/MapServer/export`, one call per square, depths in feet; `tileUrl()` in app.js. The WMTS/cached tile paths of `MarineChart_Services/NOAACharts` answer 400/404 (checked 12/8/2026): don't switch back.
- Saved on the phone (localStorage): `spotChart.files`, `spotChart.home`, `spotChart.view`, `spotChart.ui`. Keep these names, or people lose their spots.
- Tests: a playwright script outside the repo; to test, serve the folder (`python -m http.server`), load a GPX, check `window.spotChart`.

## Rules special to this program
- The user's spots never go in git. The repo is public.
- Headings are true. Depths are feet.

## KNOWN LIMITS
In README.md.
