# GTA Singapore

![Captain Kopi flying over Singapore at golden hour](docs/cover.jpg)

The home screen has two big buttons, and each opens a page to choose from before anything starts.

- **Flight Mode**: pick who flies (Captain Kopi, the pirate, the sailor girl or the sailor boy) and what (a 1930s-style floatplane, an open-top hover roadster, a magic carpet or a flying banana; `1` to `4` work too). Then explore at your own pace in **Free flight**, or follow the lifebuoy route in **Fly the rounds**.
- **Street Mode**: walk and drive a real corner of Singapore, from the Merlion along Collyer Quay to Raffles Place.

Both pages have the **Weather** and the **Time**, which carry over from one mode to the other. Pause a flight to change character or plane.

**Play:** run `npm ci`, `npm run build` and `npm run build:showroom`, then open `dist/index.html` in a recent browser with WebGL 2. The game is one self-contained file; the showroom it links to is another beside it.
To try it on a phone or tablet on the same Wi-Fi, run `npm run dev -- --host` and open the Network address it prints.

### Street Mode

Pick who walks (Captain Kopi, the pirate, the sailor girl, the sailor boy, or one of five locals: Ravi, Mei, Nurul, Uncle Lim and Zuri), then explore freely or take a job. Jobs also start in the street, at the kopi cart and the chequered flag.

- **Kopi Run** (timed delivery): collect three kopi by the Merlion and deliver them to Clifford Pier, Raffles Place and the Fullerton within three minutes, on foot or by car.
- **Bay Lap** (checkpoint drive): fourteen checkpoints round the quarter by car. Each one adds time.

| Keys | |
|---|---|
| `W` `A` `S` `D` / arrows | walk, or drive and steer |
| `Shift`, `Space` | run; jump, or handbrake in a car |
| `E` | get in or out of a car, start a job |
| `R` | recover if you or the car are stuck |
| Mouse | turn whoever is walking, and the view with them; look around from a car |
| Drag, `C` | look around without turning, camera distance |
| `Q`, `Esc` | horn, pause |

### Flight Mode

| Keys | |
|---|---|
| `W` `S` / arrows | climb and dive (can be inverted in the pause menu) |
| `A` `D` / arrows | bank and turn |
| Mouse | point the plane where to go (the pause menu's inversion counts here too) |
| `E` `Q` | more or less power |
| `Shift`, `Space` | boost, barrel roll |
| `C`, drag | change view, look around |
| `T` | midday, golden hour, sunset, blue hour |
| `R` or `G` | cycle the current weather: Clear → Light rain → Heavy rain → Storm → Snow → Passing storm → Clear |
| `F` | airshow smoke (also on with boost) |
| `B`, `Esc` | back in the air, pause |
| `M`, `H` | sound, hide the display |

Gamepads are supported in flight. To land, ease off the power and settle onto open water.

### Mouse

The game takes the cursor when you start to play and gives it back when you pause; `Esc` does both. A ring marks where the plane is heading. Keys and mouse work together, and to drag is to move the mouse with a button held.

Where the browser will not hand over the cursor, as in some embedded previews, it stays on screen. The plane then flies towards it, and level while it is in the middle. In the street the view turns as it moves, and goes on turning at the sides.

### Touch

Phones and tablets get controls on the screen, upright or on their side. On a laptop with a touch screen they appear with the first touch and step aside for the keyboard or mouse.

| Touch | |
|---|---|
| Stick, on foot | walk; push further to run |
| Stick, in a car | steer; push mostly up or down to drive and brake with one thumb |
| Stick, in flight | climb, dive, bank and turn |
| **Gas**, **Brake**, **Drift**, **Horn** | drive; hold Brake to reverse |
| **Jump** | jump |
| Yellow button | get in or out of a car, start a job, get unstuck |
| **Power +**, **Power −**, **Boost**, **Roll** | hold for power or speed, tap for a barrel roll |
| Drag the view, **View** | look around, camera |
| **II** | pause; also the hour, weather, sound and smoke trail |

## Develop

    npm install
    npm run dev
    npm run build    # writes dist/index.html

`src/env.js` holds the light and colour of each hour, `src/ground.js` land and water, `src/city.js` buildings, trees,
traffic and port, `src/overlap.js` which building stands in front where the map draws two in one place, `src/detail.js` balconies, fins, signs, roof plant, lamps, lane paint,
parked cars and cranes, `src/landmarks.js` the hand-built sights and captain's lines, `src/captain.js` the plush captain and the acting everyone shares,
`src/characters.js` the pirate and the two young sailors, `src/crew.js` the choice of character and what each one says,
`src/plane.js` the seaplane, `src/fleet.js` the choice of vehicles, how each one handles water and weather and how it poses for its picture on the flight page (the pictures are taken from the models while the game loads),
`src/vehicles/` the other three and their sounds, `src/flight.js` handling, `src/touch.js` the on-screen controls for every mode, `src/mouse.js` steering with the mouse, `src/rounds.js` the lifebuoy route, `src/lights.js` city lights and smoke, `src/post.js`
clouds, haze, contact shading and exposure, `src/weather.js` rain, snow, lightning, air temperature and the weather dial,
`src/snow.js` snow settling on the city and the plane,
`src/lens.js` rainwater, snow and frost on the camera glass.

Street Mode, or Street Play as the code calls it, lives in `src/street/` and only runs while someone is in it. `map.js` has the streets, the edge of the quarter and the distance fields that everything walks, drives and collides on,
`ground.js` roads, kerbs, steps and paint, `places.js` the landmarks and where everything goes, `facade.js` the towers' windows, ledges and fins, `fronts.js` their shops and lobbies, `roadside.js` and `kerbside.js` what stands along the streets, `furniture.js` hedges, benches and cafe tables, `bits.js` the small parts it is all made of, `art.js` posters, maps and screens, `merlion.js` and `flora.js` the statue and the trees, `kit.js` shared materials and signs, `surface.js` photographed surfaces and shop windows, `probe.js` street reflections, `assets.js` loads the lot. [docs/street-assets.md](docs/street-assets.md) lists where the props and textures come from and how to rebuild them,
`people.js` the list of five locals, `locals.js` how each is sewn, `wardrobe.js` the hair, hats, clothes and bags they share, `extras.js` the plush passers-by (one light mesh each, dyed to order), `gait.js` how everybody walks, runs and sits, `body.js` car bodies, `cars.js` handling and traffic, `crowd.js` passers-by, `missions.js` the rules of both jobs and
`index.js` controls, camera, display and the hand-over to and from flight.

Its light and air have their own modules. `light.js` follows sunlight, skylight and lamplight as they bounce between the buildings, `cinema.js` draws the lit air and clouds, blends frames and grades the picture, and `effects.js` adds dust in the sunbeams, spray, steam, falling leaves, tyre smoke and birds.
`unseen.js` works out which parts of the island the towers hide from each spot, so they are not drawn. The hours themselves are in `src/env.js`: Street Play overrides some of flight's settings under `street`.

### Character showroom

`showroom.html` sets the whole crew side by side, at one scale and under one set of lights, for looking at the models up close.
The game does not load it.

    npm run dev               # then open /showroom.html
    npm run build:showroom    # writes dist/showroom.html, one self-contained file

Run `build:showroom` after `build`, which empties `dist` first. Drag or use the arrow keys to turn the characters, pick a
name (or press `1` to `4`) for a closer look, and press `Esc` to see all four again.

To refresh the map: run `tools/fetch_map.py` and `tools/fetch_detail.py` in an empty folder, then `tools/bake_map.py <that folder> src/data`.

The loading screen is the home screen over a still of its first frame: `src/data/loading-home.webp` (2.2 to 1) and `src/data/loading-home-portrait.webp` (3 to 4). Shoot them again when the view over the bay changes.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Street Play textures, furniture and plants: [Poly Haven](https://polyhaven.com/), CC0. Satellite imagery: [Sentinel-2 cloudless 2016 by EOX](https://s2maps.eu/) (contains modified Copernicus Sentinel data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map data and imagery were processed for the game.
