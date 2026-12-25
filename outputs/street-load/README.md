# Street Mode performance

For lower laptop load, choose **Street Mode → Graphics → Low power · 30 fps** on the [character screen](graphics.jpg). You can also change **Street graphics** on the [pause screen](mobile-pause.jpg). Each mode saves its choice separately in the browser when storage is available.

| Setting | Gameplay limit | Output budget | What changes |
| --- | ---: | ---: | --- |
| Balanced (default) | 60 fps | 1.60 million pixels | Shorter detail distance and less frequent updates to distant shadows and water reflections while walking. |
| Low power | 30 fps | 1.024 million pixels | Softer scenery and shadows. Motion and inputs update about every 33 ms at the target rate. |
| Full detail | Uncapped | Up to 1.5× the CSS dimensions | Original Street detail distances, shadow budget and continuous lighting refinement. |

All three settings cap character selection at 30 fps. Device limits still apply. The game keeps the output size steady and adjusts the resolution used to draw fresh detail when frames take too long. The explicit `?scale=` override still works.

## Changes

- Street cameras share one scene update. The paint and glass reflection camera prepares its trees only when it takes a picture. Flight-only objects leave the scene until you return home.
- Near shadows and interactive traffic still update on every game frame. Balanced and Low power update background traffic in batches and stagger the more distant shadows and water reflections. [Driving](driving.jpg) keeps the faster reflection cadence.
- Balanced and Low power reuse the indirect lighting after it settles. Changing the time, weather or shadow size refreshes it. Pausing leaves a still frame and stops the mission clock. Resizing or changing the settings while paused refreshes the view.

## Three-minute comparison

The same waterfront walk used **45.1% less Chrome CPU time** in Low power and **21.3% less** in Balanced than the previous build. Low power also submitted **57.5% fewer draw calls** and **56.6% fewer triangles** per second. The position at each of the 12 checkpoints matched across all three runs to the nearest metre.

| Build or setting | Mean fps | Chrome CPU | Draw calls/s | Million triangles/s | Minute 3 fps | Longest gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous build | 59.41 | 91.20% | 28,974 | 193.0 | 59.27 | 33.4 ms |
| Balanced | 60.00 | 71.75% | 25,380 | 173.3 | 60.00 | 16.8 ms |
| Low power | 30.00 | 50.03% | 12,314 | 83.8 | 30.00 | 33.5 ms |

The table compares the first 180 seconds of the final Low power walk with a repeat on the previous build and then the final Balanced walk. These runs were sequential. No swap-outs were recorded during them. Other system activity varied. The [15-second measurements](windows.csv) include all six runs in order, including the initial baseline and two development runs. Machine-wide load and swap data were added for the final three runs. Blank fields indicate missing measurements.

## Five-minute walk

Low power averaged **30.00 fps** across 9,010 frames. The first, third and fifth minutes each averaged 30.00 fps. The scene stayed at 1311 × 780 throughout the 20 samples. The 99th percentile frame interval was 33.4 ms and the longest recorded interval was 33.5 ms. The simulation advanced 300.32 seconds during 300.32 seconds of samples. Chrome used 50.2% of one CPU core on average. The two-second pause check recorded zero new frames and no change to game time.

The machine recorded no swap-outs during this run. An **earlier Low power build** under heavy system load averaged 27.52 fps and had a 2.43-second gap. The game advanced only 167.86 seconds during that 180.28-second sample. The cause of that gap is unresolved. Other applications were active and system-wide memory paging was high around that test. This earlier build was still refining the lighting continuously.

These measurements describe the browser workload on an M1 Pro. They do not measure electrical power, laptop temperature, fan speed or the result on an M6.

## Method

Each walk used a fresh headless Chrome 159.0.8154.113 browser on an Apple M1 Pro with 16 GB of memory, macOS 27.0.1 and the Metal renderer. The viewport was 1512 × 900 CSS pixels with device pixel ratio 2. The game opened directly from the production HTML with its built-in central map, clear weather and golden-hour light. The controller walked Captain Kopi along the Merlion promenade for 14 seconds, then turned for one second and retraced the route. It used the normal movement and collision logic. No CPU throttle was applied to these walks.

The [measurement script](measure.cjs) counts displayed game frames by detecting changes in the renderer's frame counter. Draw calls and triangles include the extra cameras, shadows and post-processing passes. Chrome CPU time includes the test browser's processes, with 100% equal to one busy CPU core. Whole-machine load and swap activity, where recorded, include other applications. Frame intervals exclude gaps between sample windows. The game limits a simulation step to 50 ms, so a long stall can cost game time.

The baseline included the earlier Flight optimizations. The SHA-256 prefixes for the HTML files were `b0fa15b1872b` for the baseline, `0108399a1e7b` for the measured Street build and `cf5ad895132f` for the final build. The last change adjusted the Street setup layout. The measured and final files were identical outside the inlined CSS.

## Browser checks

The [general checks](../performance-check/check.cjs) ran eight scenarios in each of three Chrome configurations. Desktop used 1280 × 720. Touch emulation used 390 × 844 at device pixel ratio 3. The constrained profile advertised four CPU cores and applied 4× CPU throttling during free flight. All 24 checks passed, including zero new 3D frames during either pause screen and while viewing the map.

The [Street checks](check.cjs) exercise walking, jumping, the camera, Bay Lap driving in a storm, getting out of and back into a car, switching characters, picking up the cups in Kopi Run, results and retries. They shorten the delivery clock after pickup to test the timeout. They also switch graphics while paused, rotate the viewport, verify the saved settings after reload, return to Flight Mode and check the fixed-scale override. The touch run uses the onscreen stick and buttons. The constrained run applies 4× CPU throttling during the walk. These checks use browser emulation for phones and slower CPUs.

All [52 browser samples](regression.csv) passed. The 28 Street samples cover Chrome on desktop, touch emulation and a constrained profile, plus desktop WebKit 27.2. Each Street sample lasts about 1.6 seconds, so one extra frame at a window boundary can read slightly above the cap. The longer walks give the steadier frame-rate measurement.

The final setup and pause screens were checked at 30 viewport sizes in both Chrome and WebKit. All buttons and selections fit without overlap. On seven short screens the controls guide scrolls below the pause actions.

Separate Chrome checks confirmed the game works when browser storage is blocked or the saved graphics value is invalid. With storage blocked the selection lasts until the next page load. The game and showroom production builds passed, along with 15 Node tests.

## Reproduce

The browser checks require Playwright, Chrome and Playwright's WebKit browser. These runs used Playwright 1.65.1. Run the following from the project root with Playwright available to Node. Use a fresh JSON filename on each run. The `default` argument leaves the graphics selector untouched for testing an earlier build.

```sh
npm run build
npm run build:showroom
node --test
node outputs/street-load/measure.cjs dist walk-low.json low 300
node outputs/street-load/measure.cjs dist walk-balanced.json balanced 180
for device in desktop touch low webkit; do
  node outputs/street-load/check.cjs dist "$device"
done
for device in desktop touch low; do
  node outputs/performance-check/check.cjs dist "$device"
done
```
