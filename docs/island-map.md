# The island map

Flight Mode covers all of Singapore. The middle of town, 10 by 7.7 km, is in the game's own file and was dressed by hand. Everything else is in `public/island/`, which the build copies to `dist/island/`: 13 MB in small files that the game fetches while somebody flies near them. Nothing in there is asked for before the flight page is opened. That page fetches what lies round the place chosen to start from, 0.7 to 2.5 MB, so that it is there when the flight begins.

## What is in it

| File | What | Size |
| --- | --- | --- |
| `index.json` | the list of what there is, how far out one may fly, and a tag for each file made from its contents | 6 KB |
| `s/CC_RR.bin` | 192 sectors of 2560 m: ground cover, shore, roads, buildings, road bridges, and the streets as cars use them | 33 KB typically, 209 KB at most |
| `far/C_R.bin` | 14 cells of 4 by 4 sectors: the tall and the large buildings, for the skyline | 764 KB in all |
| `rail.bin` | the MRT and LRT in the open: tracks, stations, tunnel mouths and the way trains go | 120 KB |
| `air/NAME.bin` | Changi and Seletar: paving, markings, lamps, stands, jet bridges, the outlines of the terminals, and the planes with their timetable | 118 and 17 KB |
| `overview.webp`, `north.webp`, `horizon.webp` | the region from far off, and the little map | 950 KB in all |
| `LICENSE.txt` | sources and licences. It has to stay with the files | 1 KB |

Columns count from the west and rows from the north, starting at x = -30720, z = -21760 in the frame of `src/world.js`: metres, x east, z south, origin beside Marina Bay. The middle of town is exactly sectors 10 to 13 by 7 to 9. Their files hold only what the game itself does not have, so nothing is drawn twice.

A sector or cell is `KSG1`, two lengths, a WebP picture and a body squeezed with raw deflate. `tools/island/pack.py` writes them and `src/island/worker.js` reads them.

## Where it comes from

| Source | Used for | Licence |
| --- | --- | --- |
| OpenStreetMap, the [Geofabrik](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) extract of 1 December 2026, with coastlines of the same day from the Overpass API | everything but colour | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| [Sentinel-2 cloudless 2016](https://s2maps.eu/) by EOX, contains modified Copernicus Sentinel data | colour of the ground far off, and where unmapped ground looks wooded | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

Both may be passed on, changed and used commercially. OpenStreetMap asks for its credit, which the home and pause screens show, and for a database made from its data to stay under the same licence and be available: `public/island/` is that database, `LICENSE.txt` says so, and the tools below rebuild it. Later Sentinel-2 mosaics by EOX are not free for commercial use, so keep to 2016.

## What to expect

- **Heights.** OpenStreetMap has one for 28% of the 82,587 buildings added here. The others are estimated from the kind of building and its size.
- **Road bridges.** The map does not say how high they are either. Each gets 6 m for every layer the map gives it, less for a short hop over a canal and more where the railway below needs the room. Ramps are steeper than real ones: about 35% at most, but for two over the railway. At some 130 of the 925 places where one crosses a street, mostly near the foot of a ramp, there is less room below than a double-decker needs.
- **Railway.** A track is drawn only where the map has one in the open: the North South and East West lines, the three LRTs, and the depots. Tunnels are left out, and trains go in and out at their mouths. The map does not say how high the tracks are. 10 m is assumed for viaducts, 5 m for banks and ground level for the rest, then raised where a road or another line passes below, or where two tracks run one above the other, with slopes a train could climb. Sidings and depot links fit in between the lines and the ground. Sentosa's monorail and the airport's Skytrain are not included.
- **Trains** keep to a made-up timetable, not the real one: one every 140 seconds each way on the MRT and every 110 on the LRT, stopping at every station, and timed so that no two are ever in one place. Expo's branch has half as many.
- **Cars** drive on every public street the map has, from motorways to back streets, but not on service roads. Lanes, one-way streets, speed limits, bridges and the places of traffic lights come from the map, with usual values where it says nothing. How many cars there are, where each one goes and when the lights change is made up. They keep left, hold their distance, wait at red and go down into tunnels, steeply where a tunnel starts right behind a bridge or a junction, as at the Tuas checkpoint. At most 2,200 are about at once, within 2.3 km of the plane; on phones 900 within 1.3 km.
- **Station names.** All 184 stations open on the day of the extract have one, underground too, and the big map draws every line whole. They are in the game's own file, so those in the middle of town are there without the island. A name stands where the trains stop. Where a station has platforms both in the open and underground, that is the part in the open. The landmarks are a choice of well-known places, listed by hand in `src/places.js` with the spot OpenStreetMap has for each.
- **Airports.** Runways, taxiways, stands, jet bridges and the outlines of the terminals are mapped. The buildings raised on them, with the control tower and Jewel, are the game's own, and their heights are approximate. Concrete is filled in between stands where the map leaves a gap. The planes are made up: seven kinds of airliner, business and light aircraft in general shapes, airlines that do not exist, and a timetable that is not the real one. Changi has 20 landings and 20 take-offs in half an hour and then starts over, Seletar 4 of each in 20 minutes, always towards the north as in the north-east monsoon. Each plane lands, taxis to its stand along the painted lines, is unloaded, is pushed back and leaves; the timetable was worked out so that no two touch, moving or parked. Terminal 5 is a building site and stays empty, and the military airfields have no planes. Airport Boulevard goes under two taxiways, where the game's flat ground turns that into a short tunnel. Changi has more to see close by, all of it made up too: a planted garden inside Jewel that shows through the glass as one comes near, canopies and lit doors along the roads, numbers and guidance boards at the gates, masts under the approach lights, and smoke from the tyres as a plane lands. The roads to the terminals are laid from the map's own lines, with kerbs, lanes, crossings, signs, lamp posts, hedges and palms; there is plant on the roofs, grass that stands up round a camera flying low, drains and distance boards beside the runways, and woods behind them. Phones get a lighter version, without the grass and with plainer surfaces.
- **Ground.** Hills are 18 smooth mounds, not a survey. Lakes that would hang on a slope of one, such as the old quarries, are left out. Tracks in a cutting lie level with the ground.
- **Trees and street lamps** stand where the map has woods, parks, roads and buildings, but each one's place is made up.
- **Range.** Singapore's land and islands with some 2.4 km of water round them, without distant Pedra Branca. Johor and Batam are seen from afar only.

## Hosting

Any static web server will do. Keep `island/` beside `index.html`; the address is worked out from the page's own. The files are compressed already, so the server need not be. Each is asked for as `name?tag` with a tag that changes with its contents and may be cached for good, but `index.json` should be checked for changes every time. Put new files up before the new `index.json`.

Browsers do not let a page opened straight from disk fetch files beside it. Then, and whenever the list does not arrive, Flight Mode stays round Marina Bay with the map inside the game, the flight page takes the starts beyond the middle of town off its list, and the little map says "Basic map". A missing sector shows the ground from far off, and is asked for again after 5 seconds, then less and less often, up to once a minute. A missing airport is treated alike. Until it arrives, Terminals 1 to 3, the tower and Jewel are plain blocks, and Terminal 4 and the planes are not there.

## Rebuilding

Needs Python 3 (made with 3.13) with `numpy scipy shapely pillow osmium`, and `curl`. The download is some 260 MB; the bake takes about a minute and a half.

    python tools/fetch_island.py work            # or: work YYMMDD, for another day's extract
    python tools/bake_island.py work public/island
    python tools/bake_stations.py work src/data/stations.json

The same downloads give the same files, byte for byte. Geofabrik keeps the extract of 1 December for about three months and that of 1 January for good, so a later rebuild may have to name another day. The bake reads `src/data/buildings.bin` and `src/data/vectors.json` to know what the game has already, the hills in `src/world.js` and the sizes of the planes in `src/island/planes.json`: run it again after changing any of these.

| Tool | Does |
| --- | --- |
| `tools/fetch_island.py` | downloads, checks and crops the sources |
| `tools/bake_island.py` | runs the rest and writes `public/island/` |
| `tools/island/common.py` | the frame, the features and the coastline |
| `tools/island/ground.py`, `solids.py`, `decks.py` | ground cover and roads, buildings, road bridges |
| `tools/island/rails.py` | tracks, their heights, stations and tunnel mouths |
| `tools/island/roads.py` | streets for the cars: lanes, limits, traffic lights and heights |
| `tools/island/airport.py` | airports: paving, who is parked where, the ways planes take and their timetable |
| `tools/island/pack.py` | the file format |
| `tools/bake_stations.py` | names and places of the stations and the ways of the lines, for `src/places.js` |

## In the game

`src/starts.js` lists the places a free flight can start from. `src/island/index.js` decides what to fetch, keeps at most 24 sectors (14 on phones) and puts them in the scene a little per frame. `worker.js` fetches and unpacks away from the frame loop, `build.js` raises buildings and road bridges, `tracks.js` the railway, `timetable.js` decides when each train is where and `trains.js` draws them. `roads.js` moves the cars and `cars.js` draws them. Airports are fetched from 9 km off (6.5 on phones): `airport.js` builds them in the worker with the close-up detail of Changi from `changi.js` (its roads and planting come with the sectors, from `changiGround.js`, the grass from `turf.js`, and the trees, with leaves near the camera, from `greenery.js`), `apron.js` draws them with the jet bridges, tugs and trucks round the planes, `planes.js` shapes the planes from the sizes in `planes.json`, `livery.js` paints the airlines, and `airliners.js` works out where each plane is, draws it in one of three grades by distance and tells the flight when somebody has flown into one. The ground shader in `src/ground.js` blends the sectors in, and `field` in `src/world.js` answers what is land and what the plane would hit.
