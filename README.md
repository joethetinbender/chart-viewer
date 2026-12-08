# Spot Chart

Spot Chart opens GPX fishing spots on a real NOAA chart, on a phone or a PC. Turn on the GPS to see the boat on the chart. Mark new spots, save the chart onto the phone so it works offshore, and send spots back out as a GPX file.

Live at: https://joethetinbender.github.io/chart-viewer/

## Put it on a phone

1. Open the address above in the phone's browser: Safari on an iPhone, Chrome on Android.
2. Add it to the home screen. On an iPhone, tap Share, then "Add to Home Screen." On Android, tap the ⋮ menu, then "Add to Home screen" or "Install app."
3. Open it from the home screen icon from then on.

## Using it

- **Open GPX** loads a file, like the DeepRead structure file. Spots stay on the phone after that, so nobody needs the SD card.
- **Spots** shows the list. Search it, turn wrecks, reefs and ledges on and off, set a depth range, and sort by shallow first, closest first, or name. Tap a spot to fly to it.
- **On a spot** you get the depth, the position in degrees and minutes (the way plotters show it), the distance and heading from the boat, the notes, **Go to**, and **Copy position**.
- **GPS** shows the boat. Drag the chart and it stops following the boat. Tap GPS again to center on the boat, and tap it once more to turn the GPS off.
- **Go to** shows a line to the spot, the distance and heading, your speed in knots, and minutes to get there.
- **Mark spot** drops a spot where the boat is. A long press on the chart (right-click on a PC) marks a spot there instead, or sets a home point. Give the spot a name, depth, type and notes. Your own spots have an orange ring.
- **Measure** works by tapping points on the chart. It shows the total in nautical miles and the heading of the last leg.
- **Offline** saves the chart for the area around all your spots, or for what's on the screen. Do it at the dock on Wi-Fi. Anywhere you've already looked at while online is saved too.
- **Files** lets you show or hide each file, delete it, or **Send** it: on a phone that opens the share sheet (text, email, AirDrop); on a PC it downloads a .gpx file.

## KNOWN LIMITS

- **Not for navigation.** It's for planning and finding spots. Steer by the boat's plotter.
- **Headings are true (°T), not magnetic.** Off Canaveral, magnetic runs a few degrees different.
- **The chart comes from NOAA's free Chart Display Service.** If NOAA is down or changes its address, the chart goes blank and the spots still show. Saved charts keep working.
- **How big an offline save is, is a guess** until it's saved. The Offline screen shows the real space used afterward.
- **The phone can delete saved charts and spots** if it runs very low on space. iPhones do this to web apps that haven't been opened in a few weeks. Open it before a trip, and keep your own spots sent somewhere (Files → Send).
- **Spots live on one phone in one browser.** They don't sync between phones. To share, use Send, then Open GPX on the other phone.
- **GPS needs location permission** for the browser or the home screen app. With the screen off, the GPS stops, same as any web app.
- **The depth comes from the file's own note.** Spots with no depth in the file show "Depth not given."
- **It reads waypoints, routes and tracks.** It sends out waypoints only.
- **Not yet tried on the water or on a real phone** as of build 2026.12.08.5. It was tested in a phone-sized browser with a test GPS position and stand-in chart pictures.

Chart data: NOAA Office of Coast Survey. Map engine: Leaflet 1.9.4 (in `vendor/`).
