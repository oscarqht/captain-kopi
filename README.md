# Captain Kopi: Singapore by Seaplane

![Captain Kopi flying over Singapore at golden hour](docs/cover.jpg)

Fly over the real Singapore with a plush sailor at the helm. Pick a 1930s-style floatplane, an open-top hover roadster,
a magic carpet or a flying banana before take-off (click, or press `1` to `4`).

**Play:** run `npm ci` and `npm run build`, then open `dist/index.html` in a recent desktop browser with WebGL 2 (it is one self-contained file).

| Keys | |
|---|---|
| `W` `S` / arrows | climb and dive (can be inverted in the pause menu) |
| `A` `D` / arrows | bank and turn |
| `E` `Q` | more or less power |
| `Shift`, `Space` | boost, barrel roll |
| `C`, drag | change view, look around |
| `T` | midday, golden hour, sunset, blue hour |
| `G` | clear, light rain, heavy rain, storm, snow, passing storm |
| `F` | airshow smoke (also on with boost) |
| `R`, `Esc` | back in the air, pause |
| `M`, `H` | sound, hide the display |

Gamepads and touch are supported too. To land, ease off the power and settle onto open water.

## Develop

    npm install
    npm run dev
    npm run build    # writes dist/index.html

`src/env.js` holds the light and colour of each hour, `src/ground.js` land and water, `src/city.js` buildings, trees,
traffic and port, `src/detail.js` balconies, fins, signs, roof plant, lamps, lane paint,
parked cars and cranes, `src/landmarks.js` the hand-built sights and captain's lines, `src/captain.js` the plush,
`src/plane.js` the seaplane, `src/fleet.js` the choice of vehicles and how each one handles water and weather,
`src/vehicles/` the other three and their sounds, `src/flight.js` handling, `src/rounds.js` the lifebuoy route, `src/lights.js` city lights and smoke, `src/post.js`
clouds, haze, contact shading and exposure, `src/weather.js` rain, snow, lightning, air temperature and the weather dial,
`src/snow.js` snow settling on the city and the plane,
`src/lens.js` rainwater, snow and frost on the camera glass.

To refresh the map: run `tools/fetch_map.py` and `tools/fetch_detail.py` in an empty folder, then `tools/bake_map.py <that folder> src/data`.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Satellite imagery: [Sentinel-2 cloudless 2016 by EOX](https://s2maps.eu/) (contains modified Copernicus Sentinel data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map data and imagery were processed for the game.
