# Changi Airport gets a close-up: Jewel, trees, runways and a 45-second promo

*GTA Singapore · Captain Kopi Flight Mode · Devlog · 28 December 2026 · [繁體中文](captain-kopi-changi-update.zh.md)*

Changi Airport was already in the game, with its runways, terminals and a timetable of planes. Today it's worth flying low over. Jewel has a planted garden and a waterfall you can hear, the terminals have lit doors and planted canopies, and the trees have leaves. I then filmed it all as "Rush hour with Captain Kopi", a 45-second promo in landscape and portrait.

[![Changi at midday, before on the left and after on the right: Jewel from outside, inside and above, Terminal 2, gate A17, the tower and runway 02L](../outputs/changi-rush-hour/before-after-day.jpg)](../outputs/changi-rush-hour/before-after-day.jpg)

*Seven viewpoints, before on the left and after on the right. Click for the full image.*

## What's new in the game

- **Jewel.** A planted garden sits inside the dome and shows through the glass as you fly near. The waterfall used to be a static shape. It's now falling water that breaks into strands and drops, with spray at the foot and mist around it. At night it picks up the colour of the light show.
- **The waterfall has a sound.** A looping recording gets louder and clearer as the camera gets closer, is dull from far away, and fades out on the pause screen.
- **Terminals.** Blades down the glass, lit doors, planted canopies high enough to clear the raised road to departures, plants on the roofs, and numbers and guidance boards at the gates.
- **Runways.** Drains and distance boards beside them, masts under the approach lights, and smoke from the tyres at touchdown.
- **Roads and planting.** The roads to the terminals follow the map's own lines, with kerbs, lanes, crossings, signs, lamp posts, hedges and palms. There are woods behind the runways, and grass that stands up around a camera flying low.
- **Leafy trees.** Around Changi and inside Jewel, trees are crowns of leaf sprays on real limbs. They replace the smooth balls the rest of the island uses. One shape per kind, and the graphics card moves, narrows and leans it, so no two look alike.
- **Phones get a lighter version**, without the grass and with plainer surfaces.

[![Inside Jewel](../outputs/changi-rush-hour/airport-detail/inside-jewel.jpg)](../outputs/changi-rush-hour/airport-detail/inside-jewel.jpg)

[![The new waterfall, before and after](../outputs/changi-rush-hour/waterfall/before-after.jpg)](../outputs/changi-rush-hour/waterfall/before-after.jpg)

All of it is the game's own and made up. Only the outlines of the terminals, runways and roads come from the map, and heights are approximate. `docs/island-map.md` says so.

## The promo

"Rush hour with Captain Kopi" follows the floatplane as it weaves around Changi while big jets land and take off. It passes the tower and Jewel, then ends beside a departing jet at sunset. There are 11 shots, including a close touchdown and a close lift-off. Each shape is framed for itself, not cropped from the other.

- [Landscape, 1920 × 1080](../outputs/changi-rush-hour/rush-hour-landscape.mp4)
- [Portrait, 1080 × 1920](../outputs/changi-rush-hour/rush-hour-vertical.mp4)

Both are 45 s at 30 fps, H.264 with AAC sound, at about −15 LUFS. I approved a storyboard of real game frames in both shapes before the final render. The waterfall landed late, so I filmed all 11 shots again in both shapes. The captain, jets and camera followed the same paths. Only Jewel and a few cars changed.

## How it was checked

- 107 tests pass, and both the game and showroom builds pass.
- Both films are 1350 frames each, with no dark frames and no still stretches.
- Across 2.47 million sampled points, no plane, moving or parked, touches anything added to the airport. About 198,000 car positions near the terminals touch no kerbside item or plant, and no tree goes through a raised road.
- Flights from Changi to Jewel in a headless browser, desktop and a simulated phone, ran with no problems. The waterfall's level rises as the lens gets closer and drops to zero on pause.

## What it costs

Changi is heavier. Median of three runs in headless Chromium; the phone is a simulation, not a real phone. These were measured before the waterfall went in.

| | Before | After |
| --- | --- | --- |
| Desktop, frame median | 18.7 ms | 20.6 ms |
| Desktop, airport ready | 246 ms | 420 ms |
| Desktop, triangles | 7.25 M | 9.55 M |
| Phone, frame median | 26.8 ms | 28.2 ms |
| Phone, triangles | 5.10 M | 5.80 M |

The waterfall added about 0.2 MB to the game file, which is now 17.5 MB before compression. I didn't repeat the frame-time runs after it, so treat these numbers as a close estimate and not a final one.

## Notes

- The waterfall recording was generated with Seedance 2.5 (second take; the first had piano notes in it) and cut into a loop with `tools/audio/waterfall.py`. The source clip isn't in the repository.
- The falling water is drawn against the time each bit has been in the air, so it speeds up and stretches on its way down without any per-frame simulation.
- Terminal 5 is still a building site. There are no real airlines or timetable, and the plane schedule is made up.

*Branch `bro-changi-rush-hour-promo`. Checks are in [`outputs/changi-rush-hour/checks.txt`](../outputs/changi-rush-hour/checks.txt).*
