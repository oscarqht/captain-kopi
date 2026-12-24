# Making Captain Kopi: from a seaplane to a kopi run

![The Singapore skyline seen from the north in Captain Kopi](captain-kopi-making-of-cover.jpg)

I'm a software engineer who has always loved playing and making games, but rarely has time for it. I also like exploring the frontier and finding out what the latest AI models can actually do.

When people started posting projects built with Claude Opus 5.6, especially 3D games, I wanted to test it on one of my own. How far could I push it, both as a coder and as a designer?

The result is a WebGL 2 browser game about a plush captain in Singapore, built on real map data. It began as a seaplane flight. Now you can also walk and drive from the Merlion to Raffles Place, and deliver kopi against the clock. The game is now titled *GTA Singapore*, and Captain Kopi is still its star.

| | |
|---|---|
| **Start to latest commit** | 22 December 2026, around 16:00, to 24 December, 14:42: about 47 hours, including sleep and breaks |
| **My hands-on time** | About 2 hours, at a guess, mostly reviewing and steering |
| **Agent working time** | Roughly 18 hours: about 3 for the first version, by my estimate, and 15 across the recorded build chats |
| **Model** | Claude Opus 5.6 at high to ultra thinking effort, in our internal agent harness, for the characters, Street Mode, touch and mouse controls, flicker fix and promo videos |
| **Cost** | Roughly US$500; my own ballpark, not a billed total |

## Prompting: a short feedback loop

Most of my prompts described an outcome, not an implementation. Street Mode started with one very broad requirement:

> pls make a GTA style game with the existing characters and extend a few more variants (different race, different skin tone, cloth, accessories, etc). also use Singapore downtown as game map but now that we're doing GTA style ground level gameplay, i need those buildings and city landscapes to be way more realistic and detailed.

The first version was playable, but the rendering wasn't what I had in mind. Visual style is hard to specify in words, so I attached six reference images, with *Grand Theft Auto* shots among them: palm-lined streets, big skies and a dense city skyline.

> the visual details and the rendering style are still not exactly what I want. So I have attached some images you can reference.

The streets, cars and lighting improved, but the agent also applied the references to the new characters and made them realistic. I had never said the plush style was a constraint, so I made it explicit:

> Okay, the scene looks better, but I want to keep those original cartoon plush toy style characters

That set the art direction: plush people in a detailed city.

![Plush characters at Raffles Place](../outputs/street/05-raffles-place.jpg)

The next request had plenty of ambition and no technical detail:

> buildings, trees, items along the roads, still not enough details! i need more! and also the lighting is not ideal, i want those AAA level game's lighting condition and effects!!

The agent translated that into recessed windows, rooms behind the glass, bus shelters, hire bikes, sunbeams and wet reflections. By its count, the streets went from about 4,200 separate pieces to 113,000.

![Collyer Quay at night](../outputs/street/14-night.jpg)

### Reviewing the design before integration

For the pirate, sailor girl and sailor boy, I sent a reference picture of each and asked for them "in the same style of the existing captain character", on a separate showroom page before any integration. The first round came back with faces "filled with dots", so I rejected it. Later, I changed my mind about the eyes and used the same gate:

> i think their eyes look strange, can you change all their eyes (including captain's) to small dot eyes without eye white or the white highlights? show me the design first

![Character eyes before and after the dot-eye change](../outputs/characters/dot-eyes-before-after.jpg)

The promo videos worked the same way. I asked for "some visual storyboard options first before making the video", got three and picked two. Changing direction is much cheaper at the storyboard stage than after rendering.

![Storyboard for The Kopi Job](../outputs/promo/storyboard-b-kopi-job.jpg)

## Compared with traditional engineering

Traditionally, I'd turn an idea into a design, break it into tasks and write the code, and only then find out how it feels to play. Here I described the behaviour I wanted, played the build and gave feedback. My role shifted from implementer to something closer to tech lead and reviewer.

The engineering discipline still mattered. Work went through scoped plans, feature branches, production builds and before-and-after measurements. The agent did most of the execution; I owned the requirements and the acceptance decisions.

Taste was the part I couldn't delegate. An automated check can confirm that a face has two dot eyes, but not that the captain still feels like the captain.

### Point, don't micromanage

Coding agents have changed a lot in the last year. Working with one used to feel like teaching a junior engineer: I'd spell out which tools to use, in what order, and what to check at the end.

I rarely need to do that now. The latest agents can take on harder, longer tasks and work out the steps themselves. For Street Mode, I described the game I wanted and left the approach to the agent. For the flickering buildings below, I gave it a symptom and a guess, and it traced the causes.

So I'd rather point an agent in the right direction than restrict it to one way of doing things. I still spell out the goal, the constraints that matter, such as keeping the plush characters, and the points where I want to review. How it gets there is mostly up to the agent.

## The hard parts

**Flickering buildings.** My bug report was a symptom and a guess:

> i noticed that some of the buildings keep flickering like something is overlapping on them. pls investigate and fix

The guess was right, but incomplete. There were three separate root causes:

1. **Z-fighting in both modes.** The map data drew some buildings twice or had them share a wall, so two surfaces competed for the same depth.
2. **Rounding errors in Street Mode.** Walls worked out their orientation from neighbouring pixels, and small errors made stone and shop interiors shift on every frame.
3. **Unstable frame blending in Street Mode.** Details thinner than a pixel kept dropping in and out of the blend, so they shimmered even with the camera still.

Across ten flight test views, flickering pixels where surfaces overlap fell from 49,867 to 507. It isn't perfect: very thin window frames on distant towers can still sparkle.

![Flickering buildings before and after the fix](../outputs/flicker/before-after.jpg)

**Visual verification.** In several sessions the agent had no way to open its own screenshots, so it relied on pixel measurements and asked me to check the result. Measurements work well for regressions, but they can't judge whether a scene looks good. That review stayed with me.

## The result

![Flight Mode: choosing a character and a plane](../outputs/modes/02-flight-mode.jpg)

![Street Mode at sunset](../outputs/street/12-sunset.jpg)

- **Play it:** [gtasg.vercel.app](https://gtasg.vercel.app/)
- **Watch:** [One Day, One Take](../outputs/promo/one-day-one-take-landscape.mp4) (43 seconds) and [The Kopi Job](../outputs/promo/the-kopi-job-landscape.mp4) (48 seconds)
