# RadarAtlas Chrome Extension

Shows who owns an aircraft, and adds curated map filters, on ADS-B tracking sites: the new
globe.adsbexchange.com, and sites that run tar1090 (airplanes.live, adsb.lol, adsb.fi and others).

## Installation

1. Clone or download this repo somewhere permanent.
2. Open `chrome://extensions` and turn on Developer Mode.
3. Click `Load unpacked` and select this folder.

After changing any file, click the reload icon on the extension's card, then refresh the map.

## Features

* **Owner card:** select an aircraft and its owner appears in the details on the left.
* **RadarAtlas sidebar:** docked on the right. Close it with ×; the button at the bottom of the map, or the toolbar icon, brings it back.
  * Interesting filters: athletes, companies, NASA, and so on. `New filter` makes your own named one from a list of hex codes; `Edit filters` changes yours and hides or shows the built-in ones. Your changes are shared across all supported sites and stay in your browser.
  * Look up an aircraft by registration, or zoom to an airport by ICAO code
  * Quick filters
  * Filters keep a replay going: they use the site's own filter controls instead of reloading
  * Map logger: records the hex code of every aircraft that appears on the map while it runs. The log is shared across sites; Copy gives a comma-separated list.

## Files

* `src/content.js` - the sidebar, the owner card, and how each kind of site is read
* `src/background.js` - looks things up in the bundled data
* `src/keys.js` - stops typing in the sidebar from triggering the site's keyboard shortcuts
* `src/in-page.js` - runs inside the page: reports which aircraft are on the map, and sets tar1090's LADD filter
* `src/styles.js`, `src/page.css` - styles for our UI, and for the page itself

## Data

Hex codes are always six lowercase digits.

* `data/groups.json` - the interesting filter buttons. Buttons are sorted alphabetically; `"pinned": true` puts one at the top in red, and `"hidden": true` leaves it out.
* `data/quick-filters.json` - the quick filters, as map URL parameters. ADSBx ignores patterns over 100 characters.
* `data/curated-owners.json` - hand-maintained owners; these win over the list below
* `data/owners/` - owners from the [OpenSky Network](https://opensky-network.org/datasets/metadata/), split by the first two hex digits
* `data/airports.json` - airport name, latitude and longitude by ICAO code
