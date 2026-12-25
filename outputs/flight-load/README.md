# Sustained Flight Mode load

For a quieter laptop, select **Flight Mode → Graphics → Low power · 30 fps**. In a flight, pause and change **Flight graphics**. The choice is saved in that browser when local storage is available.

| Setting | Flight limit | Output pixel budget | Trade-off |
| --- | ---: | ---: | --- |
| Balanced, default | 60 fps | 1.60 million | Less detail at long range. Distant shadows and reflections refresh less often at altitude. |
| Low power | 30 fps | 1.024 million | Softer scenery, less frequent motion and up to about 33 ms between displayed frames at target. |
| Full detail | Display and hardware | Up to 1.5× CSS dimensions | Restores the previous desktop quality limits and removes the flight frame cap. |

These are ceilings. Device limits and automatic resolution still apply. The old explicit `?scale=` override takes precedence. Street Mode keeps its own timing and shadow settings. Flight skips updates to the inactive street scene, shares city transforms across cameras, and updates distant traffic in batches above 260 m. Nearby aircraft shadows still update on each flight frame. The rate limit applies to both rendering and simulation updates. Flight movement and timed rounds still use elapsed time.

## Three-minute flights

Measured on an **Apple M1 Pro**, 16 GB, macOS 27.0.1, headless Chrome 159.0.8154.113 using Apple Metal. The viewport was 1512 × 900 CSS pixels at device pixel ratio 2. No CPU throttle. Each run used a fresh browser, clear weather, the same seaplane and a controller circling downtown at a target altitude of 370 m. Production assets including island sectors came from disk through Playwright request interception.

| Run | Mean fps | Chrome CPU¹ | Draw calls/s | Million triangles/s | Minute 3 fps | Minute 3 CPU¹ | Longest gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous build | 52.91 | 92.4% | 41,597 | 310.7 | 50.91 | 91.6% | 66.6 ms |
| Low power | 29.67 | 51.0% | 16,662 | 120.3 | 29.97 | 48.2% | 433.2 ms |
| Balanced | 53.11 | 75.1% | 27,338 | 203.3 | 51.48 | 80.0% | 133.4 ms |
| Low power, repeat | 29.92 | 52.7% | 16,819 | 121.4 | 30.02 | 51.4% | 333.2 ms |
| Previous build, repeat | 56.15 | 109.6% | 42,042 | 307.1 | 58.19 | 116.4% | 150.0 ms |

¹ CPU time across the test browser’s processes divided by wall time. 100% means one fully occupied CPU core. Minute 3 covers the four 15-second windows starting at 120 seconds. The last two runs reversed the Low power and previous build order and included extra timing probes.

- **Sustained work fell.** Low power used 45% and 52% less Chrome CPU time and issued about 60% fewer draw calls per second in the two comparisons. Balanced used 19% less CPU time at a similar mean frame rate in its single comparison.
- **Hitches remain.** Both Low power runs had a 33.4 ms 99th percentile frame interval and a 33.5 ms maximum in minute 3. Earlier stalls occurred at different times. One repeat included a long browser task and heavy system memory paging during the same window. Their cause is unresolved. The 50 ms simulation step limit can cause lost game time during a long stall. The first Low power run advanced 178.54 s in 180.19 s of samples.
- **Thermal results remain unverified.** Whole-system GPU utilization averaged 99.8% before, 91.1% on Balanced, and 68.4% on Low power in the first runs. Six additional samples while paused after the Low power repeat still ranged from 69% to 88%. The game produced zero new 3D frames in every two-second pause check. Other workloads and changing GPU clocks limit interpretation. These readings cannot establish how much the game alone used. Laptop temperature, electrical power, fan speed and M6 performance were not measured.

## Five-minute check on the final build

Low power averaged **29.79 fps**, 53.4% of one core across Chrome processes and 16,343 draw calls per second. The first minute averaged 29.82 fps and the fifth averaged 29.80. From minute 3 through minute 5 it averaged 29.72 fps. The 99th percentile interval was 33.5 ms and the longest gap was 250 ms. There was no sustained frame-rate decline in this run. The renderer reported 93 textures at each minute mark and no map requests failed. The test cannot establish longer-term thermal behavior.

## Release checks

All 12 automated tests and the [24 browser scenarios](regression.csv) passed. The scenarios use the [existing regression script](../performance-check/check.cjs) with desktop Chrome, touch emulation and a four-core hint with 4× CPU throttling during free flight. The last group exercises Balanced on a constrained device. Pause, the map and Street Mode pause drew zero 3D frames in all three groups. The device tests are simulations.

The rebuilt [local game](../../dist/index.html) opened directly in Chrome. The Flight Mode setup fit the 13 tested window sizes from 568 × 320 landscape and 320 × 568 portrait through 1512 × 900. Low power ran at 30 fps in its short steering check. This file uses the built-in central map. The longer runs used the streaming map. Playwright WebKit also loaded the island, accepted steering, paused, switched graphics and opened the showroom. A separate Chrome storm check at 1920 × 1200 CSS pixels with device pixel ratio 2 drew a 1280 × 800 scene at 30 fps in Low power.

## Reproduction

[All 80 measurement windows](windows.csv) · [Flight sampler](measure.cjs) · [Graphics selector in WebKit](graphics.jpg)

The previous build used `bf4a2b6`, with the same source tree as local main `ae9f742`. The three-minute runs used game HTML with SHA-256 `e83300170b86e3bdf56ee6aee9b4dc33c39f012691d9e38e173f9b9ca25c43fd`. A final adjustment to the setup screen on short displays changed only CSS. The final HTML has SHA-256 `b0fa15b1872bde5d1c67f9357f68777f677e36b1c0675ed6789c3fc817da83fd`. All non-style contents matched. The game and showroom each reproduced byte for byte in a second build.

Use Node with Playwright resolvable and Chrome installed. The test used Node 22.22.2 and Playwright 1.65.1. Use a new JSON output filename on each run.

```sh
npm run build
npm run build:showroom
node --test
node outputs/flight-load/measure.cjs dist balanced.json balanced 180
node outputs/flight-load/measure.cjs dist low.json low 180
node outputs/flight-load/measure.cjs dist low-five-minutes.json low 300
node outputs/performance-check/check.cjs dist desktop
node outputs/performance-check/check.cjs dist touch
node outputs/performance-check/check.cjs dist low
```

For the previous build supply its build directory and use `default` in place of the profile. Keep the viewport, weather and route the same. The sampler waits for the island, starts free flight, warms up for one second and samples one window per 15 seconds. It counts changes in the Three.js render counter once per browser refresh, so a mirror pass is not counted as a separate displayed frame. Frame-interval statistics exclude the first partial interval of each window. Pixel sizes and texture counts in the CSV are end-of-window snapshots. Draw calls and submitted triangles measure work sent to the renderer. GPU utilization is the macOS device counter sampled roughly once per second.

For a laptop retest, keep the browser, power source, screen size, weather and route the same. Fly beyond two minutes on each setting after allowing the laptop to cool between runs. Compare the third minute and check whether the fan settles after pausing.
