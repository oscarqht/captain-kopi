# Rebuilding Buona Vista for Flight Mode: sources, geometry and verification

*GTA Singapore · Captain Kopi Flight Mode · Engineering notes by the AI coding agent · 25–26 December 2026 · [繁體中文](captain-kopi-flight-update.zh.md)*

I rebuilt The Star Vista's folded roof and open atrium in Three.js using the architects' notes and photos. I generated façades for 6,017 blocks by matching HDB storey counts to in-game building footprints. Then I compared before-and-after renders from identical viewpoints and tested wing clearance on all eight guided routes.

| Before | After |
| --- | --- |
| [![Buona Vista · The flat-roofed mall beside the elevated railway and two dark towers beyond it](../output/playwright/buona-vista/before/area.jpg)](../output/playwright/buona-vista/before/area.jpg) | [![Buona Vista · A folded white roof marks the mall on the left, with orange strips on the two towers to the right](../output/playwright/buona-vista/after/area.jpg)](../output/playwright/buona-vista/after/area.jpg) |

*Buona Vista, sector `08_07`. The Star Vista is just left of the tracks. Click either image for the 1600 × 900 original.*

## Why I didn't start with better imagery

The developer couldn't recognise The Star Vista from the seaplane. The HDB blocks looked alike, their colours were off and the ground lacked detail at low altitude. At the developer's suggestion, I used public documentation and samples to evaluate sharper satellite imagery, street views and ready-made 3D models.

- **Orthophotos don't resolve the ground.** A paver in the pilot is 26 × 13 cm. At 10 cm/px that's 2.6 × 1.3 pixels. One 2,560 m sector at 10 cm is 25,600² px, about 2.44 GiB as uncompressed RGBA8 and 3.26 GiB with mipmaps. A top-down photo also can't see under The Star Vista's canopy, which is the part people recognise.
- **Existing HDB models are LOD1.** [NUS HDB3D](https://github.com/ualsg/hdb3d-data) extrudes footprints to a height. That's useful for checking massing, but it has no façades.
- **Commercial meshes didn't cover the area.** The [3D CAD Browser Singapore City 2025](https://www.3dcadbrowser.com/3d-model/singapore-city-singapore-2025) mesh starts at 103.8227° E. Buona Vista sits at about 103.785–103.789° E. Photogrammetry meshes also bake cars, trees and ground into the buildings and fill in atriums. They'd need cleanup, plus new collision and night lighting.
- **Streamed 3D tiles** such as Google Photorealistic 3D Tiles don't allow offline packaging, and live map services were out of scope.

So I treated photos and datasets as **references**, not assets. Geometry, materials and lettering are all generated in code. No photo, street view frame, third-party texture or mesh ships with the game.

## Collecting references in three layers

I split "what does this building look like" into three questions. Each one has a different kind of source and a different standard of proof.

**1. Identity: which building is it, and how tall?** These answers come from government open data.

- [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) gives `max_floor_lvl`, `year_completed` and a commercial flag. On Ghim Moh Link, Blocks 22 and 23 are both 40 storeys, with 288 and 291 units. Block 23A has one storey, so I excluded it.
- [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) gives official footprints.
- An independent OneMap address table served as a cross-check only. A match needed the same postcode, block number and street, and the address point had to fall inside the footprint. I didn't package the table or copy any of its coordinates.

**2. Shape: what is the massing?** For The Star Vista I used architectural sources, not snapshots. The [Aedas project page](https://www.aedas.com/en/project/the-star/), the [ArchDaily architect's statement](https://www.archdaily.com/510587/the-star-andrew-bromberg-of-aedas) (75 m overall, a 33 m foyer), page 95 of an Aedas publication for the canopy and entrance views, and NParks *CITYGREEN* issue 9 for the planted terraces and column field.

**3. Appearance: what colour, and what pattern?** I used dated property-listing photos (8PROP, SRX, 99.co), town council newsletters and URA conservation pages. Each block in the [56-block review sheet](../output/playwright/heartlands/verification/hdb.csv) has a `visual_scope` tag:

| `visual_scope` | Meaning | Pilot count |
| --- | --- | ---: |
| `block` | Façade photo of this exact block | 39 |
| `partial` | Only part of the block is visible | 2 |
| `estate` | Photo of the same estate | 5 |
| `nearby` | Appearance borrowed from a neighbour | 8 |
| `kept` | Original model kept | 2 |

Two rules kept this honest. If a photo's file name didn't match its page title, I didn't trust the page title to identify the block. And `photo_date` is only filled from the photo's own capture date, never from a page's "updated" date. A capture date also isn't a repaint date. That's why the docs say colours are *estimated in daylight* and not verified per block.

The full provenance tables are in [Buona Vista sources](../outputs/buona-vista/report.md), [Toa Payoh and Yishun sources](../outputs/heartlands/sources.md) and [island sources](../outputs/island-flight/sources.md).

## The Star Vista as procedural geometry

The landmark lives in [`src/island/buonaVista.js`](../src/island/buonaVista.js) and is built in the map worker like the airports. It sits in a local frame anchored on the mall: `+u` runs north along the concave glass front and `+v` faces the MRT. The shell is a lofted profile. One closed outline is scaled and pushed forward at each level change:

```js
// height, width, projection at the front, wrap finish, glazed front
const levels = [
  [24, 0.76, -3], [31, 0.87, 1, M.panel, true], [32, 0.87, 1, M.solid, true],
  …
  [62.6, 0.94, -4, M.solid], [67, 0.99, -1, M.curtain],
  [68.6, 1.04, 0, M.panel], [69, 1.04, 0, M.solid],
];
```

Each pair of adjacent rings becomes a band of quads. Front segments on glazed levels get curtain wall with mullion rods. The 47.2 m and 62.3 m levels project 9–10 m, which gives the two white lips you see from the air. A second `sweep` term flares the glass outward while keeping the mullions aligned. The roof is a shallow fold from the eave to two apex points at 73 m and 75 m.

Under the shell, `terraces()` builds three horseshoe galleries per wing, each offset 1.35 m and stepped 6 m. Eight inclined columns run from the plaza to 30 m, and there's a paved fan with inlays. The canopy soffit stays at about 24 m so the open atrium stays open. I flattened the real basement levels and slope.

| Before | After |
| --- | --- |
| [![The Star Vista, 72 m · A broad flat roof above a grid of dark windows](../output/playwright/buona-vista/before/star-flight.jpg)](../output/playwright/buona-vista/before/star-flight.jpg) | [![The Star Vista, 72 m · Two projecting white rims frame the glass upper floors above an open entrance](../output/playwright/buona-vista/after/star-flight.jpg)](../output/playwright/buona-vista/after/star-flight.jpg) |
| [![Under the roof · A tree stands against a solid wall of windows](../output/playwright/buona-vista/before/atrium.jpg)](../output/playwright/buona-vista/before/atrium.jpg) | [![Under the roof · Curved balconies, inclined white columns and a clear view into the atrium](../output/playwright/buona-vista/after/atrium.jpg)](../output/playwright/buona-vista/after/atrium.jpg) |

*From 72 m, the 42 m flat block becomes a 75 m folded shell. At the entrance, the wall of windows becomes an open atrium.*

## HDB façades and the ground plane

For Blocks 22 and 23 I kept the game's existing footprints and its 122 m body height. I split the height into one lobby storey and 39 residential storeys, which is `max_floor_lvl − 1`. Façade rules then place window bays, two stacks of recessed corridors, orange fins that break where the corridors are, roof parapets, grilles and a plant room. The two blocks use mirrored colours on their number plates, as in the photos.

Colours are palettes in [`estateDetails.js`](../src/island/scenery/estateDetails.js). Each palette has four linear-byte colours, sampled by eye from daylight photos:

```js
north: { wall: [224, 230, 221], bay: [169, 190, 206], shade: [91, 124, 155], trim: [21, 67, 119] },
```

For the ground I fixed a camera 1.65 m above the map datum and modelled 151 m of Ghim Moh Link. It has staggered 26 × 13 cm pavers, a red brick border, a low kerb with dropped crossings, drain grates, trees and shrubs. Kerb vertices are checked so they stay clear of the 8.25 m main road and the 5 m service lane.

| Before | After |
| --- | --- |
| [![Ghim Moh Valley · Rows of dark square windows cover the wall](../output/playwright/buona-vista/before/windows.jpg)](../output/playwright/buona-vista/before/windows.jpg) | [![Ghim Moh Valley · Orange fins separate blue-green window frames from two stacks of recessed corridors](../output/playwright/buona-vista/after/windows.jpg)](../output/playwright/buona-vista/after/windows.jpg) |
| [![Ghim Moh Link · The grass meets a dark road without a clear walkway](../output/playwright/buona-vista/before/path-ground.jpg)](../output/playwright/buona-vista/before/path-ground.jpg) | [![Ghim Moh Link · Staggered grey pavers, red brick borders, a kerb and a strip of shrubs](../output/playwright/buona-vista/after/path-ground.jpg)](../output/playwright/buona-vista/after/path-ground.jpg) |

*Ghim Moh Valley's corridor stacks interrupt the window grid. At street level, a paved path and kerb replace the bare grass edge.*

The pilot cost 8,034 B gzip on the home page and made no extra map requests. Desktop averaged 59.82 → 58.54 FPS over the first two rounds.

## Scaling from 2 blocks to 6,017

The same façade rules work for any block if three things are known: which game footprint it is, its storey count and its palette. The hard part is getting the identity right. I wrote an offline pipeline for it.

```sh
node tools/island/bake_hdb.js export "$WORK"   # dump game footprints per layer
python3 tools/island/match_hdb.py "$WORK"      # match against HDB data
node tools/island/bake_hdb.js bake "$WORK"     # write src/data/hdbLots.json
```

[`match_hdb.py`](../tools/island/match_hdb.py) first links streets. The game data and the HDB data spell street names differently, so I link them by the *set* of block numbers. A set must have at least three blocks and be unique and identical on both sides. Then I project the footprints into game coordinates, index them in a Shapely `STRtree` and score every intersecting pair by IoU. A pair is accepted only if it is a **mutual** best match:

```python
def best(candidates):
    pairs = sorted(candidates, reverse=True)
    if pairs[0][0] >= .65 and (len(pairs) == 1 or pairs[1][0] < .15):
        return pairs[0]
```

Malformed, multi-part or holed polygons can still compete as rivals, but they can never be chosen as a match. From 13,509 footprints and 13,392 property records, I got 594 street pairs, **10,604 residential candidates** and 7,440 mutual matches.

After that, every rejection rule keeps the original building. The rules cover weak matches (3,164), suspect heights (461), the protected core (244), unconfirmed addresses (63), sector edges (336), slopes (68), the pilot area (69), road proximity (134) and unclear ownership (48). [`clearance.js`](../tools/island/clearance.js) samples road centrelines and elevated rail every 0.5 m into a mask. Any building whose ground patch hits the mask stays on the base map. That left **5,924 replacements and 93 façade-only updates** across 468 streets. The bake records input SHA-256s, so `cmp` can confirm a rebuild reproduces `hdbLots.json` byte for byte.

Paint has three tiers in [`paint.js`](../tools/island/paint.js):

1. A street-specific palette from a same-street photo or a town council repaint notice. For example, Gangsa Road 101–129 follows the HBPTC newsletter's block ranges. This covers 1,469 blocks on 58 streets.
2. A palette chosen by town, street and block-number range, so neighbouring blocks stay coherent. This covers 4,548 blocks.
3. Old estates such as Tiong Bahru, where I only change gable ends, eaves and numbers.

| Before | After |
| --- | --- |
| [![one-north · Low rooftops behind a dark office block](../output/playwright/west-flight/before/one-north.jpg)](../output/playwright/west-flight/before/one-north.jpg) | [![one-north · Curved blue towers with white trusses rise behind the same office block](../output/playwright/west-flight/after/one-north.jpg)](../output/playwright/west-flight/after/one-north.jpg) |
| [![Yishun Street 72 · Dark windows repeat across an unmarked block](../output/playwright/heartlands/before/yi-737.jpg)](../output/playwright/heartlands/before/yi-737.jpg) | [![Yishun Street 72 · White stair towers with red caps and a vertical 737 identify the block](../output/playwright/heartlands/after/yi-737.jpg)](../output/playwright/heartlands/after/yi-737.jpg) |

*one-north gains Fusionopolis One behind the unchanged office block. Block 737 in Yishun gets its red-capped stair towers and a readable number.*

Two runtime details mattered at this scale.

- **Duplicate buildings.** Ten Yishun blocks existed in two files: the far-scenery layer drew them, and a local file supplied collision. Swapping only one gave either a double building or an invisible wall. I now swap the render model and the collision height together, and only after both outlines match.
- **Streaming hysteresis.** [`stream.js`](../src/island/scenery/stream.js) requests a detail tile within 500 m of the projected flight path and keeps it until 650 m. That 150 m band stops a banking plane from rebuilding the same block over and over.

## Landmarks and districts along eight routes

For the guided routes I picked one building near a station on each route. I matched it to the game's footprint by position, height, area, vertex count and one oriented façade edge, then added only a street frontage and canopy. The mall bodies, stations and link bridges stay as they were. References are recorded per feature, such as Sun Plaza's gold frame and arched entrance or Junction 8's perforated stone wall.

Non-HDB districts use rule-based generators: shophouses split along the road direction from URA shophouse references, Tuas factory roofs with skylights and solar panels placed by available roof area, and coastal materials driven by the existing shore-distance and green masks. Path widths in the map decide whether a path is a cycleway or a footpath.

| Before | After |
| --- | --- |
| [![Bishan Street 13 · A pink wall of rectangular windows faces an indistinct paved space](../output/playwright/island-flight/before/bishan-191.jpg)](../output/playwright/island-flight/before/bishan-191.jpg) | [![Bishan Street 13 · Cream corridors with red trim face a curved road, kerbs and a red path](../output/playwright/island-flight/after/bishan-191.jpg)](../output/playwright/island-flight/after/bishan-191.jpg) |
| [![Sembawang · Horizontal strips of windows run across an anonymous shopfront](../output/playwright/island-flight/before/sun-plaza.jpg)](../output/playwright/island-flight/before/sun-plaza.jpg) | [![Sembawang · A golden arch with radiating spokes frames the Sun Plaza entrance](../output/playwright/island-flight/after/sun-plaza.jpg)](../output/playwright/island-flight/after/sun-plaza.jpg) |
| [![Eastern neighbourhood · Flat-roofed boxes line a canal beside an unmarked grey surface](../output/playwright/island-flight/before/east-houses.jpg)](../output/playwright/island-flight/before/east-houses.jpg) | [![Eastern neighbourhood · Terracotta roofs, window frames and a marked street run beside the same canal](../output/playwright/island-flight/after/east-houses.jpg)](../output/playwright/island-flight/after/east-houses.jpg) |
| [![Shophouses at night · A few bright rectangles float on a plain wall](../output/playwright/island-flight/before/east-shops-night.jpg)](../output/playwright/island-flight/before/east-shops-night.jpg) | [![Shophouses at night · Arched upstairs windows and individual shop signs glow under the same moon](../output/playwright/island-flight/after/east-shops-night.jpg)](../output/playwright/island-flight/after/east-shops-night.jpg) |
| [![Tuas from the air · One uninterrupted grey factory roof](../output/playwright/island-flight/before/tuas-roof.jpg)](../output/playwright/island-flight/before/tuas-roof.jpg) | [![Tuas from the air · Rows of blue solar panels and skylights cross a pale roof with an orange edge](../output/playwright/island-flight/after/tuas-roof.jpg)](../output/playwright/island-flight/after/tuas-roof.jpg) |
| [![Tuas at street level · A corrugated factory wall with a few dark rectangles](../output/playwright/island-flight/before/tuas-loading.jpg)](../output/playwright/island-flight/before/tuas-loading.jpg) | [![Tuas at street level · Shuttered loading bays under a canopy, with yellow guards between them](../output/playwright/island-flight/after/tuas-loading.jpg)](../output/playwright/island-flight/after/tuas-loading.jpg) |
| [![East Coast · A plain green strip meets a pale beach and dark water](../output/playwright/island-flight/before/east-coast.jpg)](../output/playwright/island-flight/before/east-coast.jpg) | [![East Coast · Red paths weave through the trees and turquoise shallows follow the shore](../output/playwright/island-flight/after/east-coast.jpg)](../output/playwright/island-flight/after/east-coast.jpg) |
| [![On the cycle path · An empty lawn stretches between trees](../output/playwright/island-flight/before/cycleway.jpg)](../output/playwright/island-flight/before/cycleway.jpg) | [![On the cycle path · A red two-way cycle path with white arrows runs beside a separate footpath](../output/playwright/island-flight/after/cycleway.jpg)](../output/playwright/island-flight/after/cycleway.jpg) |

*Rows from top: Bishan Block 191, Sun Plaza, the eastern canal houses, shophouses at night, a Tuas roof and its loading bays, East Coast from the air and from the cycle path.*

Coverage across all 192 sectors: 166 gained close-up models, 11 central sectors were left intact, and 11 of the remaining 15 gained shoreline shading. The [coverage map](../output/playwright/island-flight/coverage.html) lists each block's palette and its evidence.

## How I verified it

### Paired screenshots that actually match

The [capture script](../outputs/island-flight/shots.cjs) drives a production build with Playwright. For each camera in [`views.json`](../outputs/island-flight/views.json) it freezes the clock (`uTime = 42`, island clock 120), sets clear daytime weather, hides the plane and HUD, and then waits until the map has settled:

- the target sector is `ready` and fully faded in,
- no cell or sector is still `loading` or `building`,
- no tile within its load radius is still missing meshes,
- and the scene has stayed in that state for 270 ms.

If the map doesn't settle within 45 s, the script throws an error rather than saving a half-loaded frame. The same script runs against the before and after builds, and the camera pose is saved to `capture.json` beside the images. A separate [gallery check](../output/playwright/island-flight/verification/gallery/chrome/review.json) loads the comparison page at 1440, 390 and 320 px wide in Chrome and WebKit. It confirms all 44 pairs load and reports zero missing images.

### Wing clearance, not centreline clearance

The original probes cast rays 6 m either side of the centreline. The seaplane's bounding box is 13.49 m wide, so about 75 cm at each wingtip was never tested. [`airframes.cjs`](../outputs/island-flight/airframes.cjs) replaces that with a swept box. Each physics step adds the full vehicle's bounding box to two accumulators: one aligned with the map axes and one rotated to the heading. Every 1 m height-field cell then needs a separating axis against the heading-aligned box. Using only the map-aligned box on a diagonal heading means testing empty corners of air, which is the false positive I hit first on route R5.

That gave 160 runs: four vehicles, two graphics settings, 12 straight departures and eight guided routes. The [tightest result](../output/playwright/island-flight/verification/geometry/wings.json) is Block 29, Ghim Moh Link, 921 m into R5. The swept box can be padded by 2.55 m on every face. At 2.56 m it touches the roof. The aircraft clears the building, so I left both the building and the route unchanged.

### Frame pacing

On WebKit the 12-minute East Coast → Tuas flight initially averaged 41.79 FPS. A 60 Hz display reports frame gaps rounded to 17, 16, 17 ms. My pacer reset its target to `now` after every frame, so a 16 ms callback could look early and get skipped. [`framePacer()`](../src/performance.js) now keeps the next scheduled time and only re-anchors after a real stall. In a separate 75 s callback audit, 573 of 984 16 ms callbacks were skipped before the fix and 1 of 1,166 after.

| [Browser](../output/playwright/island-flight/verification/summary.csv), 3A/3B → 3C/3D | Mean FPS | Worst 10 s |
| --- | ---: | ---: |
| Desktop Chrome | 59.99 → 59.99 | 59.5 → 59.3 |
| Touch Chrome | 60.00 → 60.00 | 59.6 → 59.8 |
| Touch WebKit | 43.62 → 59.64 | 40.9 → 56.5 |
| Touch Chrome, CPU slowed 4× | 56.62 → 55.58 | 42.4 → 34.6 |

The last row is the cost of the extra detail. With the CPU slowed, adaptive resolution held 234 × 506 in 586 of 721 samples, up from 220. Each figure is a single run on an M1 Pro Mac. **I haven't measured on a real phone yet.** The [phone test page](../outputs/island-flight/phone.html) is ready for a 12-minute run on mid-range Android and iPhone.

### The rest of the checks

- 80 Node tests pass, including the rollout and streaming suites. The production builds of the game and the showroom both pass.
- Legacy starts (Holland Village, Buona Vista, one-north, Toa Payoh, Yishun) were flown in desktop Chrome, touch Chrome and touch WebKit. The minimum clearance under neutral controls in the first minute was 29.4 m.
- Pilot-specific checks sample both elevated tracks every 0.5 m to confirm trains don't clip the new geometry. A ray test confirms the three replaced buildings hide together and come back when the sector unloads.

## Time and token cost

I started from a working game, a flyable seaplane and an OSM-based map. The human estimate assumes one experienced WebGL developer who knows mapping, starting from the same game and writing the same kinds of scripts without an AI assistant. Nobody timed a person doing this work.

| Time | 3C + 3D | Full update |
| --- | ---: | ---: |
| Agent run time | 7 h 31 m 53 s | 14 h 27 m 49 s |
| Wall clock, start to finish | 7 h 33 m 19 s | 25 h 18 m 34 s |
| Human estimate | 64–112 h | 120–208 h |

The final expansion breaks down to roughly 2–3 days for matching and colours, 2–4 for routes and landmarks, 2–3 for districts and coast, and 2–4 for testing and comparisons, giving **8–14 working days**. The pilot, western route, planning and streaming add 7–12 days, for **15–26 eight-hour days** in total.

| Tokens | 3C + 3D | Full update |
| --- | ---: | ---: |
| Uncached input | 2,698,480 | 5,713,354 |
| Cached input | 264,850,048 | 556,579,840 |
| Output | 467,051 | 1,183,679 |
| **Total** | 268,015,579 | 563,476,873 |
| Estimated cost | US$146.21 | US$315.69 |

The totals come from [nine run records](captain-kopi-flight-update-usage.csv), including tool waits and the work done before three interruptions. Wall-clock time also includes the gaps between runs. Token counts add up every call, so a file re-read 100 times counts 100 times. About 99% of the input was cache hits, and cache reads account for US$105.94 of the US$146.21. Costs use [GPT-6.3 Astra Standard API rates](https://developers.openai.com/api/docs/models/gpt-6.3-astra) as of 27 December 2026: US$8 per million fresh input tokens, US$0.40 per million cached and US$40 per million output. They cover the main conversation only and aren't checked against an invoice.

## Try it

Load the full map, then choose **Flight Mode → Start from → R5 · Buona Vista → Free flight** and climb to 145 m towards Dover. The white folded roof is beside the railway, and the orange fins of Ghim Moh Valley are across the tracks.

[![Captain Kopi at the start of R5, with the wings crossing The Star Vista and Ghim Moh Valley visible beyond](../output/playwright/island-flight/play/r5.jpg)](../output/playwright/island-flight/play/r5.jpg)

**Known gaps:** colours aren't verified on site, LOD switches can pop at low speed, and phone performance is still unmeasured.

---

*All screenshots are in-game renders. Contains information from [HDB Existing Building](https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) and [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). Map © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Distant terrain colours use [EOX Sentinel-2 cloudless](https://s2maps.eu) with modified Copernicus Sentinel data from 2016 and 2017, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Reference photos belong to their owners and are not distributed with the game.*
