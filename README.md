# GTA Singapore

<p>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/cover.jpg">
    <source type="image/avif" srcset="docs/cover.avif">
    <img src="docs/cover.jpg" alt="The trailer: a seaplane crosses Marina Bay, four of the crew are introduced, and three cups of kopi are rushed through the streets of Singapore">
  </picture>
</p>

**The Kopi Job**, the trailer: three kopi, three minutes. It plays here without sound; [download it](https://github.com/oscarqht/captain-kopi/raw/main/public/trailer.mp4) (21 MB) to hear the music.

Walk and drive around Singapore's Marina Bay with a plush sailor and friends, and fly over the whole island. The home screen has two big buttons, and each opens a page to choose from before anything starts. The trailer is there too, with its sound, and can be watched while the game loads.

- **Flight Mode**: pick who flies (Captain Kopi, the pirate, the sailor girl or the sailor boy) and what (a 1930s-style floatplane, an open-top hover roadster, a magic carpet or a flying banana; `1` to `4` work too). Then explore at your own pace in **Free flight**, from Tuas to Changi and out to the islands, or follow the lifebuoy route round the bay in **Fly the rounds**. A free flight can **start from** Marina Bay, Sentosa, Orchard Road, East Coast Park, Changi Airport, Pulau Ubin, Singapore Zoo, Jurong Lake, Holland Village, Buona Vista or one-north.
- **Street Mode**: walk and drive a real corner of Singapore, from the Merlion along Collyer Quay to Raffles Place.

Both pages have the **Weather** and the **Time**, which carry over from one mode to the other. Pause a flight to change character, plane or start.

For lower laptop load, choose **Graphics → Low power · 30 fps** on the Flight Mode or Street Mode setup screen. You can also change **Flight graphics** or **Street graphics** while paused. Each mode remembers its own choice when local storage is available. **Balanced** is the default and caps gameplay at 60 fps. **Full detail** removes the gameplay cap. See the [flight measurements](outputs/flight-load/README.md) and [street measurements](outputs/street-load/README.md) for the trade-offs.

**Play:** run `npm ci`, `npm run build` and `npm run build:showroom`, then open `dist/index.html` in a recent browser with WebGL 2. The game is one self-contained file; the showroom it links to is another beside it. Opened like that it has Marina Bay and the middle of town, with three local starts at Marina Bay, Sentosa and Orchard Road. **For the whole island** the page has to come from a web server, because browsers do not let a file on disk fetch the map pieces in `dist/island`: run `npm run preview` and open the address it prints, or put the `dist` folder on any static host. The trailer is two video files next to them, and without those the home screen just leaves it out.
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
| Mouse | turn the character and the view; in a car, look around |
| Drag, `C` | look around without turning, camera distance |
| `K` | take a picture |
| `Q`, `Esc` | horn, pause |

### Flight Mode

On the full map choose **Start from → R1–R8 → Free flight**. Follow the yellow line through the stations on the little map. Open **Set target** (or press `N`) to see the whole route. A target you pick takes priority until you arrive or clear it. The line shows direction only. Watch for climb advice at takeoff, especially the 210 m climb towards Tiong Bahru.

For an industrial flight try **Tuas Ave 12**. Choose **Marine Drive** for terraces and shopfronts, **MacPherson** to fly from Circuit Road past offices and workshops, or **East Coast shore** for the beach. See the [route guide and matched views](output/playwright/island-flight/compare.html), [searchable coverage map](output/playwright/island-flight/coverage.html), [measurements](outputs/island-flight/report.md) and [scenery sources](outputs/island-flight/sources.md).

Choose **Start from → Toa Payoh → Free flight** on the full map to fly north from the town centre towards Palm Spring. Choose **Yishun St 72** to fly south past the red bands of block 737 and the shops at blocks 747 and 748. See the [matched views](output/playwright/heartlands/compare.html) and [block register, sources and performance checks](outputs/heartlands/report.md).

With the full map available, choose **Start from → Holland Village → Free flight**. Fly straight for about 37 seconds. Look left for the red market roof, right for The Star Vista beside the MRT, then left for the silver theatre at Fusionopolis. Choose **one-north** to fly back. See the [flight guide (PDF)](output/pdf/west-flight.pdf), [matched views](output/playwright/west-flight/compare.html) and [scenery and test notes](outputs/west-flight/report.md).

For the original close approach, choose **Buona Vista**. Look to the right for The Star Vista and beyond the tracks for blocks 22 and 23 on Ghim Moh Link. The [pilot comparison](output/playwright/buona-vista/compare.html) and [source and performance notes](outputs/buona-vista/report.md) cover this one flight sector.

| Keys | |
|---|---|
| `W` `S` / arrows | climb and dive (can be inverted in the pause menu) |
| `A` `D` / arrows | bank and turn |
| Mouse | point the plane where to go (inverts with `W` `S`) |
| `E` `Q` | more or less power |
| `Shift`, `Space` | boost, barrel roll |
| `C`, drag | change view, look around |
| `T` | midday, golden hour, sunset, blue hour |
| `R` or `G` | cycle the current weather: Clear → Light rain → Heavy rain → Storm → Snow → Passing storm → Clear |
| `F` | airshow smoke (also on with boost) |
| `N` | open the map to set a target |
| `X` | make the place whose name is straight ahead the target, or clear it |
| `K` | take a picture |
| `B`, `Esc` | back in the air, pause |
| `M`, `H` | sound, hide the display |

Gamepads are supported in flight. To land, ease off the power and settle onto open water: the sea, or one of the reservoirs.

Come near a landmark or an MRT or LRT station and a small name hangs over it, with its distance: a gold star for a landmark, from 2 km away, and a ring in the colours of its lines for a station, from 1.2 km. From high up it is half as far again. The nearest six (four on a phone) get a name if there is room for it, others nearby only the sign. In free flight any place on the map can be your **target**, near or far. Press `N` and pick it on the map or in the list, which can be searched, or click anywhere else on the map to drop a pin. A gold arrow then stands over the place. When it is out of view, the arrow waits at the side of the screen you have to turn to, and the little map draws a line there. It stays until you arrive, choose another or clear it.

In free flight the map of the island arrives a piece at a time, from the plane outwards. The pieces round the start come in while you choose on the flight page. The little map shows where you are, with every landmark and station and the MRT and LRT where they run in the open, and zooms out as you climb. Trains run on those tracks to a made-up timetable, and cars drive on the roads and wait at the lights. At **Changi**, 15 km east of the bay, and at Seletar in the north, planes land, taxi, dock, are pushed back and take off; go down among them for a closer look, but do not touch. If a piece is late or missing you fly on over a plainer ground, and the little map says so.

### Pictures

`K`, or the camera button on a touch screen, takes a picture while you play, in both modes. It shows the view alone, without the display, at the size the game is being drawn. The **Gallery** on the home screen and in both pause menus has them all, the newest first, to look at full size, download as PNG or delete.

There is no server, so pictures stay in the browser they were taken in. They are gone if its data is cleared, and Safari may clear them by itself after a week without a visit, so download the ones to keep. Nothing is deleted to make room: when storage is full, the game says so. In a private window, or with `dist/index.html` opened straight from disk, some browsers store nothing or forget it afterwards.

### Mouse

Playing hides the cursor; `Esc` pauses and brings it back. In flight the mouse moves a ring and the plane turns towards it. Keys work alongside, and holding a button while moving the mouse (a drag) only looks around.

Some embedded previews do not let a page hide the cursor. There the plane flies towards it, and level while it is in the middle; in the street the view turns as it moves and goes on turning near the left and right edges.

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
| Little map, **Set target**, a name in view | open the map to set a target; tap a name to make that place the target |
| Camera button | take a picture |
| **II** | pause; also the hour, weather, sound and smoke trail |

Uncheck **Background music** in either pause menu to keep voices and sound effects without the soundtrack. The game remembers this choice for both modes. **M** still toggles all sound.

## Develop

    npm install
    npm run dev
    npm run build    # writes dist/index.html

`src/env.js` holds the light and colour of each hour, `src/ground.js` land and water, `src/city.js` buildings, trees,
traffic and port, `src/overlap.js` which building stands in front where the map draws two in one place, `src/detail.js` balconies, fins, signs, roof plant, lamps, lane paint,
parked cars and cranes, `src/landmarks.js` the hand-built sights and captain's lines, `src/captain.js` the plush captain and the acting everyone shares,
`src/characters.js` the pirate and the two young sailors, `src/crew.js` the choice of character and what each one says,
`src/plane.js` the seaplane, `src/fleet.js` the choice of vehicles, how each one handles water and weather and how it poses for its picture on the flight page (the pictures are taken from the models while the game loads),
`src/vehicles/` the other three and their sounds, `src/audio.js` everything you hear, `src/recordings.js` and `src/takes.js` the recorded sounds and how they load, `src/flight.js` handling, `src/touch.js` the on-screen controls for every mode, `src/mouse.js` steering with the mouse, `src/trailer.js` the trailer on the home screen, `src/gallery.js` taking pictures and the gallery, `src/photos.js` how they are stored, `src/darkroom.js` the worker that makes the files, `src/rounds.js` the lifebuoy route, `src/starts.js` the places a free flight can start from, `src/places.js` the landmarks and stations with a name, `src/guide.js` those names in the air and the marker of the target, `src/atlas.js` the map to set one on, `src/lights.js` city lights and smoke, `src/post.js`
clouds, haze, contact shading and exposure, `src/weather.js` rain, snow, lightning, air temperature and the weather dial,
`src/snow.js` snow settling on the city and the plane,
`src/lens.js` rainwater, snow and frost on the camera glass.

The island beyond the middle of town lives in `src/island/` and `public/island/`. [docs/island-map.md](docs/island-map.md) has its sources and licences, what it covers and leaves out, how to host it and how to rebuild it.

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

To refresh the map: run `tools/fetch_map.py` and `tools/fetch_detail.py` in an empty folder, then `tools/bake_map.py <that folder> src/data`, and the island after it (see [docs/island-map.md](docs/island-map.md)).

The loading screen is the home screen over a still of its first frame: `src/data/loading-home.webp` (2.2 to 1) and `src/data/loading-home-portrait.webp` (3 to 4). Shoot them again when the view over the bay changes.

### Sound

The band, the hover car, the carpet, the banana, the weather, most of the short sounds and the nine mumbling voices are recordings in `src/data/audio/`, one MP3 each, with the times of their pieces in `index.json`. The build puts them inside the page, about 1.5 MB. The floatplane, the street car's engine, the chime and the bell are synthesised in `src/audio.js`. So is everything else whenever its recording does not load.

The recordings are the sound of clips made with Seedance in Video Flow, a video studio on the author's computer. `tools/audio/clips.py` has what was asked for. `generate.py` makes the clips within a budget, `prep.py` trims, loops and measures them, `page.py` builds the page to listen and choose on, and `bake.py` packs the choice into the game. The Python tools need NumPy, SciPy and FFmpeg. To change how loud something is, edit `MIX` in `src/audio.js`; `render.mjs` and `compare.py` set the result beside an older version. The takes, the choice and what they cost are in `outputs/game-audio/`.

The trailer and the cover of this page are cut from `outputs/promo/the-kopi-job-landscape.mp4`. After a new edit of the film, run `tools/bake_trailer.sh`; it picks the button's silent teaser and the cover's still by frame number, so check that the teaser still falls between the titles and the still on the title card. GitHub does not play video files in a README, so the cover is an animated picture, `docs/cover.avif`. `docs/cover.jpg` takes its place in browsers that cannot show it, and for anyone who has asked for less motion.

## Credits

Flight Mode contains information from [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) and [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view), accessed on 25–26 December 2026 via data.gov.sg under the [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence). Façade colours, entrances and street details are artistic approximations.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Street Play textures, furniture and plants: [Poly Haven](https://polyhaven.com/), CC0. Satellite imagery: [Sentinel-2 cloudless 2016 by EOX](https://s2maps.eu/) (contains modified Copernicus Sentinel data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map data and imagery were processed for the game. Recorded sounds in the game were generated with Seedance. Music in the trailer: "Uprising" by Scott Buckley, released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/), [www.scottbuckley.com.au](https://www.scottbuckley.com.au).
