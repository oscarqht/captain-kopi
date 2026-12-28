import '@fontsource/bowlby-one/400.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './style.css';
import * as THREE from 'three';
import { GRAPHICS, outputScale, lightDevice, framePacer, frameWindow, flightResolution, streetResolution } from './performance.js';
import { U, createEnvironment, TIMES, TIME_ORDER } from './env.js';
import { createGround, createReflection } from './ground.js';
import { createBuildings, createTrees, createRoads, createHarbour, carGeometry, carMaterial } from './city.js';
import vec from './data/vectors.json';
import { createDetail, createStreets } from './detail.js';
import { createLandmarks, SIGHTS } from './landmarks.js';
import { createFleet, FLEET } from './fleet.js';
import { PLUME } from './vehicles/common.js';
import { furWind } from './captain.js';
import { CREW } from './crew.js';
import { createPost } from './post.js';
import { createFlight, createInput } from './flight.js';
import { createGates, createEffects, ROUTE, FINISH } from './rounds.js';
import { STARTS } from './starts.js';
import { drawSceneryRoute } from './island/scenery/routes.js';
import { createGuide } from './guide.js';
import { createAtlas } from './atlas.js';
import { PLACES, metres } from './places.js';
import { createCityLights, createSmoke } from './lights.js';
import { createAudio } from './audio.js';
import { RECORDINGS } from './recordings.js';
import { createWeather, WEATHERS, WEATHER_ORDER } from './weather.js';
import { SNOW, snowify } from './snow.js';
import { CORE, field } from './world.js';
import { createStreet } from './street/index.js';
import { AREA } from './street/map.js';
import { loadStreetAssets } from './street/assets.js';
import { readyExtras } from './street/extras.js';
import { createTrailer } from './trailer.js';
import { createGallery } from './gallery.js';
import { createShutter } from './photos.js';
import { createIsland, locateFlightSites } from './island/index.js';

const $ = (id) => document.getElementById(id), { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x, y, z) => new THREE.Vector3(x, y, z);
const canvas = $('view'), progress = (p, t) => { $('loadBar').style.width = `${Math.round(p * 100)}%`; if (t) $('loadText').textContent = t; return new Promise((r) => setTimeout(r, 0)); };
const CARD = [480, 360], STILL = matchMedia('(prefers-reduced-motion: reduce)'); // CARD: how large the pictures on the flight page's buttons are drawn; they are kept at half that
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(`kopi.${k}`)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(`kopi.${k}`, JSON.stringify(v)); } catch { /* private mode */ } } };
const trailer = createTrailer(); // before anything heavy, to play while the rest loads

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 1, 0.6, 60000); scene.add(camera);
  const light = lightDevice({ coarse: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, maxTextureSize: renderer.capabilities.maxTextureSize });
  const profiles = Object.keys(GRAPHICS), savedGraphics = key => {
    const value = store.get(key);
    return profiles.includes(value) ? value : 'balanced';
  };
  let graphics = savedGraphics('flightGraphics'), streetGraphics = savedGraphics('streetGraphics');
  const env = createEnvironment(renderer, scene, light, GRAPHICS[graphics].shadow), refl = createReflection(1024); env.setTime('golden'); const kit = loadStreetAssets(); // decodes in the background while the city goes up
  env.sun.shadow.streetSize = GRAPHICS[streetGraphics].shadow;
  await document.fonts.load('700 84px "Barlow Semi Condensed"').catch(() => {});

  await progress(0.06, 'Unrolling the charts'); const ground = await createGround(renderer, refl); scene.add(ground.mesh);
  await progress(0.2, "Raising the city, block by block"); const detail = createDetail(), city = await createBuildings((p) => progress(0.2 + p * 0.45), detail, AREA, locateFlightSites); scene.add(city.group);
  await progress(0.68, 'Watering the rain trees'); const trees = await createTrees(); scene.add(trees.group);
  await progress(0.76, 'Opening the bridges'); const roads = createRoads(vec); scene.add(roads.group); const streets = createStreets(vec, carGeometry, carMaterial); scene.add(streets.group); const harbour = createHarbour(); scene.add(harbour.group);
  await progress(0.84, 'Polishing the durians'); const marks = createLandmarks(roads.helix, detail); scene.add(marks.group); detail.build(); scene.add(detail.group);
  await progress(0.92, 'Fluffing the crew');
  const cast = Object.fromEntries(CREW.map((d) => [d.id, d.make()])); let who = CREW.find((d) => d.id === store.get('crew', 'captain')) || CREW[0], captain = cast[who.id]; // captain: whoever is flying
  const gates = createGates(), fx = createEffects(); const glints = createCityLights(streets.lamps, city.spots), smoke = createSmoke(); scene.add(gates.group, fx.group, glints.mesh, smoke.mesh);
  const post = createPost(renderer, light), weather = createWeather(env, post.main.depthTexture, renderer.capabilities.reversedDepthBuffer), audio = trailer.sound = createAudio(RECORDINGS), fly = createFlight(), input = createInput(canvas), fleet = createFleet(scene, captain, { fly, fx, smoke, weather, uJet: SNOW.uJet });

  // everything beyond the middle of town comes over the network while somebody flies
  const island = createIsland({ renderer, ground, city, trees, roads, glints, small: light, say: (line) => S.mode === 'play' && say(line, 'hold'), warm: (o) => { const to = renderer.getRenderTarget(); renderer.setRenderTarget(post.main); renderer.compileAsync(o, camera, scene); renderer.setRenderTarget(to); } }); scene.add(island.group);

  // where snow can settle
  for (const c of Object.values(cast)) snowify(c.root, { plane: true, amount: 0.72 });
  snowify(city.group); snowify(marks.group); snowify(detail.group); snowify(trees.group, { amount: 0.86 }); snowify(roads.group, { amount: 0.62 }); snowify(streets.group, { moving: true, amount: 0.8 }); snowify(harbour.group, { moving: true });

  const S = { mode: 'title', choosing: false, kind: 'free', paused: false, time: 0, clock: 0, gate: 0, cam: 0, stamps: new Set(store.get('stamps', [])), hint: 0, done: false, away: 0, warned: -99, wheel: 0 };

  // ---------------------------------------------------------------- captain's chatter
  let speechT = 0, actT = 0, armW = 1, queue = null; const talkTo = $('speech');
  const say = (text, mood = 'fly', secs = 0) => { talkTo.textContent = text; talkTo.classList.add('on'); speechT = secs || 2.2 + text.length * 0.052; captain.say(mood, S.time, Math.min(speechT, 2.6)); actT = mood === 'fly' ? 0 : Math.min(speechT, 2.6); audio.speak(text.split(' ').length, who.voice, who.id); };
  const any = (a) => a[(Math.random() * a.length) | 0];

  const STREET_WARM = { day: 0.15, golden: 0.1, dusk: 0.2, night: 0.2 }; let street = null; // Street Play, once the city is up
  let seen = 0, pressed, clicked = -1e3; // when the screen now up was first drawn, when a finger or a mouse button last went down on it, and when that last did something
  const timings = frameWindow(), pacer = framePacer();
  let last = 0, redraw = true, sleeping = false;
  const invalidate = () => {
    redraw = true; last = 0; timings.reset(); pacer.reset();
    if (sleeping) { sleeping = false; requestAnimationFrame(loop); }
  };
  /** Something new is coming up under the pointer. */
  const fresh = () => { seen = Infinity; pressed = undefined; requestAnimationFrame(() => setTimeout(() => { seen = performance.now(); })); };
  const gallery = createGallery({ fresh }), shutter = createShutter(() => playing() || (S.mode === 'street' && street.mode === 'play' && !street.paused));
  const setScreen = (n) => { invalidate(); shutter.cancel(); document.body.dataset.screen = n; $('hud').setAttribute('aria-hidden', String(n !== 'play')); island.show(n === 'play' || n === 'pause' || n === 'map'); input.touch.letGo(); input.mouse.play(n === 'play' || n === 'street'); trailer.home(n === 'title'); fresh(); };
  // A tap meant for the last screen must not press what the new one puts under it: one made before the new screen was there to see, or the rest of a double tap.
  addEventListener('pointerdown', (e) => { pressed = e.timeStamp; }, true);
  addEventListener('click', (e) => { if (!e.detail) return; const at = pressed ?? e.timeStamp; if (seen >= clicked && at < Math.max(seen, clicked + 350)) { e.preventDefault(); e.stopPropagation(); } else clicked = at; }, true); // no detail: it came from a key
  const tell = (code, text) => document.querySelectorAll(`[data-tap=${code}]`).forEach((b) => { b.textContent = text; }); // the pause sheets' buttons for touch say how things stand
  /** The same dropdown on both modes' pages. Returns a way to set what they show. */
  const dropdowns = (name, order, label, choose) => { const all = document.querySelectorAll(`[data-set=${name}]`); for (const s of all) { for (const n of order) s.add(new Option(label(n), n)); s.onchange = () => choose(s.value); } return (n) => all.forEach((s) => { s.value = n; }); };
  const pauseSkies = $('skies2'), showHour = dropdowns('hour', TIME_ORDER, (n) => TIMES[n].label, (n) => setHour(n)), showSky = dropdowns('sky', WEATHER_ORDER, (n) => WEATHERS[n], (n) => setSky(n));
  const setHour = (n) => { invalidate(); env.setTime(n); showHour(n); tell('KeyT', `Time: ${TIMES[n].label}`); };
  setHour('golden');
  const setSky = (n, now) => { invalidate(); weather.set(n, now ?? (S.paused || street?.paused)); showSky(weather.name); tell('KeyG', `Weather: ${WEATHERS[weather.name]}`); for (const b of pauseSkies.children) b.setAttribute('aria-pressed', String(b.dataset.w === weather.name)); };
  for (const n of WEATHER_ORDER) { const b = document.createElement('button'); b.textContent = WEATHERS[n]; b.dataset.w = n; b.onclick = () => setSky(n); pauseSkies.append(b); }
  setSky('clear'); post.setWeather(weather);
  const skyTalk = { light: 'Bit of drizzle. Good for the orchids.', heavy: 'Now it is raining cats and otters!', storm: 'Hold tight! Sumatra squall coming through.', snow: 'Snow? In Singapore? Who left the freezer open?', front: 'Smell that? Rain on the way.' };
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const showBest = () => { const b = store.get('best', 0); $('fpTour').textContent = b ? `Best rounds ${fmt(b)}` : 'No rounds yet'; showFlightNote(); };

  /** One button with a picture for each thing to choose from. The pictures are taken while the game loads. */
  const cards = (id, list, choose) => list.map((d) => { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = CARD[0] / 2; c.height = CARD[1] / 2; b.append(c, d.name); b.dataset.id = d.id; b.onclick = () => choose(d.id); $(id).append(b); return b; });
  const mark = (list, id) => { for (const b of list) b.setAttribute('aria-pressed', String(b.dataset.id === id)); };

  // ---------------------------------------------------------------- choosing a vehicle
  const greet = () => { fleet.wait(); captain.say(fleet.id === 'plane' ? 'stand' : 'wave', S.time, fleet.id === 'plane' ? 1e9 : 2.6); actT = 2.6; };
  const setRide = (id) => { const fresh = fleet.pick(id); store.set('ride', fleet.id); mark(rides, fleet.id); $('by').textContent = fleet.def.by; if (fresh && S.mode === 'title') { fly.pos.y = fleet.def.rig.float; greet(); } };
  const rides = cards('rides', FLEET, setRide);
  FLEET.forEach((d, i) => input.on(`Digit${i + 1}`, () => S.mode === 'title' && S.choosing && setRide(d.id)));

  // ---------------------------------------------------------------- choosing who flies
  const setCrew = (id) => { const d = CREW.find((c) => c.id === id) || CREW[0], fresh = d !== who; who = d; mark(pilots, d.id); $('with').textContent = d.by; if (fresh) { fleet.board(captain = cast[d.id]); if (S.mode === 'title') greet(); else fleet.seat(); } };
  const pilots = cards('crew', CREW, (id) => { setCrew(id); store.set('crew', who.id); });

  // ---------------------------------------------------------------- choosing where a free flight starts
  const place = (id) => STARTS.find((p) => p.id === id) || STARTS[0], showStart = dropdowns('start', STARTS.map((p) => p.id), (id) => place(id).name, (id) => { from = place(id); store.set('start', id); tellStart(); });
  let from = place(store.get('start', 'bay')), offered = null; const ahead = { pos: V(0, 0, 0), fwd: V(0, 0, 0), speed: 70 }; // offered: whether the page lets one choose the places that take the island's map
  const origin = () => (from.far && !island.charted ? STARTS[0] : from);
  let route;
  function showFlightNote() {
    const trip = origin().route;
    $('fpFree').textContent = trip ? 'To ' + trip.name.split(' → ').at(-1) : `${S.stamps.size} of ${SIGHTS.length} postcards`;
  }
  const tellStart = () => { showStart(origin().id); $('fpFrom').textContent = `From ${origin().name}`; showFlightNote(); };
  /** Every frame of the flight page: offers the places there is a map of, and has it fetched round the one chosen, to be there when the flight begins. */
  function scout(dt) {
    const on = island.charted; if (on !== offered) { offered = on; for (const o of $('fpStart').options) { const p = place(o.value); o.disabled = !!p.far && !on; o.text = p.name + (o.disabled ? ' (needs the full map)' : ''); } tellStart(); }
    const [x, y, z, h] = origin().at; ahead.pos.set(x, y, z); ahead.fwd.set(Math.sin(h), 0, -Math.cos(h)); island.supply(dt, ahead);
  }

  const BAY = V(-292, 0, -118), BAY_PREVIEW_ANGLE = Math.PI / 6;
  // The title camera is west of the bay. Show the nose and the captain’s side of the float.
  const BAY_HEADING = -Math.PI / 2 - BAY_PREVIEW_ANGLE;
  /** Moored in the bay: behind the home screen, and behind the flight page (choosing) once somebody picks Flight Mode. */
  function moor(choosing) { if (S.mode !== 'title') aside = +choosing; S.mode = 'title'; S.choosing = choosing; S.paused = false; S.done = false; gates.group.visible = false; fly.set(BAY.x, fly.rig.float, BAY.z, BAY_HEADING, 0, 0, true); greet(); talkTo.classList.remove('on'); showBest(); setScreen(choosing ? 'flight-pick' : 'title'); }
  const title = () => moor(false), hangar = () => { moor(true); island.start(); $('goFree').focus(); }, home = () => { title(); $('goFlight').focus(); };
  function start(kind) {
    route = kind === 'free' ? origin().route : null;
    audio.start(); S.mode = 'play'; S.kind = kind; S.paused = false; S.done = false; S.clock = 0; S.gate = 0; S.hint = 0; S.cam = 0; S.away = 0; input.look.x = input.look.y = 0; fleet.seat(); captain.say('fly', 0, 0); $('mapKey').hidden = $('setTarget').hidden = kind !== 'free';
    if (kind === 'tour') { fly.set(120, 190, 2650, -0.05, 72, 0.62); gates.group.visible = true; gates.reset(); say('Rounds first, kopi after. Follow the lifebuoys!', 'wave'); } else { const p = origin(); fly.set(...p.at, 70, 0.58); gates.group.visible = false; say(p.hello || (fleet.id === 'plane' ? 'No plan, no hurry. Best kind of flying.' : fleet.def.hello), 'wave'); }
    guide.set(guide.target); camPos.copy(fly.pos).addScaledVector(fly.fwd, -26).add(V(0, 9, 0)); setScreen('play'); canvas.focus?.(); document.activeElement?.blur?.();
  }
  function pause(on, result) { if (S.mode !== 'play') return; S.paused = on; $('pauseTitle').textContent = result ? result.title : 'Paused'; $('result').hidden = !result; $('result').textContent = result?.text || ''; $('resume').textContent = result ? 'Fly on' : 'Keep flying'; setScreen(on ? 'pause' : 'play'); if (on) $('resume').focus(); else { audio.start(); document.activeElement?.blur?.(); } } // phones cut the sound when you switch apps
  function finish() {
    S.done = true; gates.group.visible = false; const t = S.clock, best = store.get('best', 0), rec = !best || t < best; if (rec) store.set('best', t); const medal = t < 180 ? 'Gold anchor' : t < 230 ? 'Silver anchor' : t < 330 ? 'Bronze anchor' : 'Home and dry';
    audio.bell(); say('Home, dry, and not one stitch loose. Kopi time!', 'cheer', 5); setTimeout(() => S.mode === 'play' && S.done && !S.paused && pause(true, { title: medal, text: `${fmt(t)}${rec && best ? ', a new best' : ''}. ${who.owes}` }), 4200);
  }

  $('goFlight').onclick = $('change').onclick = hangar; $('goStreet').onclick = () => street.open(); $('fpBack').onclick = $('quit').onclick = home; $('goTour').onclick = () => start('tour'); $('goFree').onclick = () => start('free'); $('resume').onclick = () => pause(false); $('restart').onclick = () => start(S.kind); $('menuBtn').onclick = () => pause(true);
  const inv = $('invert'); inv.checked = input.invert = store.get('invert', false); inv.onchange = () => { input.invert = inv.checked; store.set('invert', inv.checked); };
  const musicBoxes = document.querySelectorAll('[data-music]');
  const setMusic = (on) => { audio.setMusic(on); for (const box of musicBoxes) box.checked = on; };
  setMusic(store.get('music', true));
  for (const box of musicBoxes) box.onchange = () => { setMusic(box.checked); store.set('music', box.checked); };
  const playing = () => S.mode === 'play' && !S.paused; const CAMS = ['Chase', 'Captain', 'Wing', 'Cockpit'];
  const nextCam = () => { if (playing()) { redraw = true; S.cam = (S.cam + 1) % CAMS.length; input.look.x = input.look.y = 0; snap = true; } };
  const setSmoke = (on) => { S.smoke = on; tell('KeyF', `Smoke: ${on ? 'on' : 'off'}`); }, setSound = (on) => tell('KeyM', `Sound: ${on ? 'on' : 'off'}`); setSmoke(false); setSound(true); $('lift').onclick = () => { pause(false); input.touch.tap('KeyB'); };
  input.on('KeyC', nextCam); input.on('KeyT', () => setHour(TIME_ORDER[(TIME_ORDER.indexOf(env.time) + 1) % TIME_ORDER.length])); input.on('KeyF', () => { if (S.mode !== 'street') setSmoke(!S.smoke); }); input.on('KeyM', () => setSound(audio.toggle())); input.on('KeyH', () => document.body.classList.toggle('bare')); input.on('KeyK', shutter.press); input.on('Escape', () => { if (atlas.open) closeMap(); else if (S.mode === 'play') pause(!S.paused); else if (S.mode === 'title' && S.choosing) home(); }); input.on('KeyP', () => S.mode === 'play' && !atlas.open && pause(!S.paused));
  const nextSky = () => { const n = WEATHER_ORDER[(WEATHER_ORDER.indexOf(weather.name) + 1) % WEATHER_ORDER.length]; setSky(n); if (playing()) say(skyTalk[n] || who.clear, n === 'heavy' || n === 'storm' ? 'hold' : 'fly'); };
  input.on('KeyG', nextSky); input.on('KeyR', () => { if (playing()) nextSky(); });
  input.on('KeyB', () => { if (playing()) { fly.rescue(); input.aim.on = false; snap = true; say('Hup! Back in the air.', 'hold'); } }); input.on('Space', () => { if (playing() && fly.roll()) { weather.shake(); say(any(['Hold my hat!', 'Wheee! Ahem. Steady as she goes.', 'My stuffing has moved.']), 'hold', 2.4); } });
  addEventListener('visibilitychange', () => { invalidate(); if (document.hidden && playing()) pause(true); }); input.mouse.lost = () => { if (S.mode === 'street') street.pause(true); else pause(true); }; // while the cursor is put away, browsers keep Esc to themselves

  // ---------------------------------------------------------------- minimap
  const map = $('map').getContext('2d'), chart = document.createElement('canvas'); chart.width = 1024; chart.height = 768;
  { const g = chart.getContext('2d'); g.drawImage(ground.minimap, 0, 0, 1024, 768); const d = g.getImageData(0, 0, 1024, 768), p = d.data; for (let i = 0; i < p.length; i += 4) { const land = p[i + 2] > 128, r = p[i], gr = p[i + 1]; const c = !land ? [23, 80, 120] : r > 110 ? [255, 244, 214] : gr > 60 ? [122, 160, 92] : [214, 200, 170]; p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255; } g.putImageData(d, 0, 0); }
  const drawMap = () => {
    const W = 360, k = 0.13 / (S.kind === 'free' && island.state === 'open' ? 1 + 1.9 * smoothstep(fly.pos.y, 380, 1300) : 1), unit = 0.13 / k; map.setTransform(1, 0, 0, 1, 0, 0); map.fillStyle = 'rgb(23,80,120)'; map.fillRect(0, 0, W, W); map.translate(W / 2, W / 2); map.rotate(-fly.heading); map.scale(k, k); map.translate(-fly.pos.x, -fly.pos.z); island.drawMap(map); map.drawImage(chart, CORE.x, CORE.z, CORE.w, CORE.h); island.drawSectors(map, fly.pos.x, fly.pos.z, W / 2 / k + 60, unit);
    for (const s of SIGHTS) { map.fillStyle = S.stamps.has(s.id) ? '#0b57c9' : '#fff'; map.strokeStyle = '#0c2350'; map.lineWidth = 16 * unit; map.beginPath(); map.arc(s.x, s.z, 52 * unit, 0, 7); map.fill(); map.stroke(); }
    if (S.kind === 'free' && !guide.target) drawSceneryRoute(map, route, 2 / k);
    guide.drawMap(map, W / 2 / k, unit, S.kind === 'free');
    if (S.kind === 'tour' && !S.done) { const g = ROUTE[S.gate] || FINISH; map.strokeStyle = '#d8322c'; map.lineWidth = 44; map.beginPath(); map.arc(g[0], g[2], 95, 0, 7); map.stroke(); map.lineWidth = 16; map.setLineDash([60, 50]); map.beginPath(); map.moveTo(fly.pos.x, fly.pos.z); map.lineTo(g[0], g[2]); map.stroke(); map.setLineDash([]); }
    map.setTransform(1, 0, 0, 1, W / 2, W / 2); map.fillStyle = '#d8322c'; map.strokeStyle = '#fff'; map.lineWidth = 4; map.beginPath(); map.moveTo(0, -19); map.lineTo(14, 15); map.lineTo(0, 7); map.lineTo(-14, 15); map.closePath(); map.fill(); map.stroke();
  };

  // ---------------------------------------------------------------- what is around, and a target to fly to
  const within = (x, z) => { const out = island.beyond(x, z); return out ? out[0] <= 0 : Math.hypot(x + 400, z) < 9000; }; // as far as simulate() lets a free flight go
  const guide = createGuide({ camera, fly, open: () => island.charted, tap: (p) => playing() && S.kind === 'free' && aimAt(p) });
  const atlas = createAtlas({ island, chart, fly, guide, within, route: () => route, go: (p) => { closeMap(true); aimAt(p); }, drop: () => guide.set(null), back: () => closeMap() });
  const called = ({ name }) => name.replace(/^(The|Your) /, (w) => w.toLowerCase()), aimAt = (p) => { guide.set(p); audio.chime(0); say(`${any(['Course set for', 'Next stop:'])} ${called(p)}. Follow the gold arrow.`, 'wave'); };
  /** The big map opens over a free flight or its pause sheet, and closes to the same, or straight to the flight once a target is set. */
  let sheet = false; const openMap = () => { if (S.mode !== 'play' || S.kind !== 'free' || atlas.open) return; sheet = S.paused; S.paused = true; setScreen('map'); atlas.show(true, input.touch.on); }, closeMap = (off) => { atlas.show(false); pause(sheet && !off); };
  $('mapKey').onclick = $('setTarget').onclick = openMap; input.on('KeyN', () => (atlas.open ? closeMap() : openMap()));
  input.on('KeyX', () => { if (!playing() || S.kind !== 'free') return; if (guide.target) { guide.set(null); say('No target, no hurry.'); return; } const p = guide.ahead(); if (p) aimAt(p); else say('Nothing with a name nearby. Try the map.'); });

  // ---------------------------------------------------------------- cameras
  const camPos = V(0, 0, 0), camTo = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), up = V(0, 1, 0), q = new THREE.Quaternion(); let snap = true, camRoll = 0, shake = 0; const lean = { x: 0, y: 0 }; // lean: how far the view turns ahead of the plane, towards where the mouse points it
  let aside = 0, middle = 0; // aside: how far the view has slid from the home screen's to the flight page's, 0..1. middle: what it is centred on there, see FLEET
  /** What the flight page's panel leaves free, in pixels: the space beside it, or above it on anything upright. */
  const clearing = () => {
    const page = $('flightPick'), panel = page.firstElementChild, sky = panel.querySelector('.sky'), W = innerWidth, H = innerHeight, top = page.clientTop + (getComputedStyle(sky).position === 'absolute' ? sky.offsetTop + sky.offsetHeight : 0); // on a phone the dropdowns are up there
    return W > H && (W > 760 || H <= 480) ? [page.clientLeft + panel.offsetLeft + panel.offsetWidth, top, W, H] : [0, top, W, page.clientTop + [...panel.children].find((e) => e.offsetHeight).offsetTop];
  };
  /** Stand back until the vehicle and whoever flies it fit that space, and turn so they land in the middle of it. */
  function makeRoom(dir) {
    const [l, t, r, b] = clearing(), lens = Math.tan(47 * Math.PI / 360), far = clamp((innerHeight * Math.max(9.6 / (r - l), 5.8 / (b - t))) / (2 * lens), 10.4, 20), eye = V(0, camPos.y - fly.pos.y, 1.2).addScaledVector(dir, far).add(fly.pos);
    const x = (l + r) / innerWidth - 1, y = 1 - (2 * Math.max((t + b) / 2, t + (2.8 * innerHeight) / (2 * lens * far))) / innerHeight; // where they go, -1..1; heads stay on screen even if feet have to go behind the panel
    const to = fly.pos.clone().add(V(0, 1.2, middle)).sub(eye), yaw = Math.atan2(to.x, to.z) + Math.atan(x * lens * camera.aspect), pitch = Math.asin(to.y / to.length()) - Math.atan(y * lens);
    camPos.lerp(eye, aside); camTo.lerp(eye.add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(10)), aside);
  }
  const yawPitch = new THREE.Euler(0, 0, 0, 'YXZ'), off = V(0, 0, 0), seatOff = () => off.copy(fleet.base).sub(PLANE_SEAT), PLANE_SEAT = V(0, 0.18, 0.41); // the on-board cameras were framed around the captain in the plane; carry them to wherever he sits
  function cameraUpdate(dt) {
    if (S.mode === 'title') {
      const t = S.time * 0.06, narrow = innerWidth < innerHeight, dst = narrow ? 17 : 10.4; a.set(-0.94, 0, -0.10 + Math.sin(t) * 0.07).normalize(); camPos.copy(fly.pos).addScaledVector(a, dst).add(V(0, 1.5 + Math.sin(t * 1.3) * 0.25, 0)); camPos.z += 1.2;
      camTo.copy(fly.pos).add(V(0, narrow ? -1.6 : 2.0, narrow ? 0 : -1.3)); const goal = +S.choosing, ease = STILL.matches ? 1 : 1 - Math.exp(-dt * 5); middle = lerp(middle, fleet.def.middle, aside ? ease : 1); aside = Math.abs(goal - aside) < 0.002 ? goal : lerp(aside, goal, ease); if (aside) makeRoom(a);
      if (fleet.id === 'plane') {
        // On the float, Kopi is off-centre, so use his own sightline to the camera.
        b.copy(camPos).sub(captain.root.getWorldPosition(a));
        captain.root.rotation.set(0, Math.atan2(b.x, b.z) + fly.heading + BAY_PREVIEW_ANGLE, 0);
      }
      camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(camTo); camera.fov = lerp(narrow ? 62 : 47, 47, aside); return;
    }
    const { look, aim } = input, lag = snap ? 1 : 1 - Math.exp(-dt * 9); lean.x = lerp(lean.x, aim.on ? (aim.yaw - fly.heading) / 2 : 0, lag); lean.y = lerp(lean.y, aim.on ? (aim.pitch - fly.pitch) / 2 : 0, lag);
    const L = S.cam % 3 ? look : { x: look.x - lean.x, y: look.y - lean.y }, sp = fly.speed, chase = S.cam === 0, tall = clamp(1 - camera.aspect, 0, 0.55); let fov = 56; // tall: an upright phone sees little to either side, so stand back and open the lens
    if (chase) {
      yawPitch.set(clamp(fly.pitch * 0.55, -0.5, 0.5) - L.y, -fly.heading + L.x, 0); q.setFromEuler(yawPitch);
      // Above the towers, open up the view of the island; keep the tour and low passes tight.
      const cruise = S.kind === 'free' ? smoothstep(fly.pos.y, 260, 680) : 0;
      const d = 15.5 + sp * 0.025 + fly.boost * 2.5 + 10.5 * cruise;
      a.set(0, 4.6 + 13 * cruise, d).multiplyScalar(1 + tall * 0.6).applyQuaternion(q).add(fly.pos); a.y = Math.max(a.y, 1.2);
      const k = snap ? 1 : 1 - Math.exp(-dt * (Math.abs(L.x) + Math.abs(L.y) > 0.02 ? 14 : 7.5)); if (!snap) camPos.addScaledVector(fly.fwd, sp * dt); camPos.lerp(a, k); b.set(0, 2.0 - 2.65 * cruise, -14).applyQuaternion(q).add(fly.pos); camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(b); camRoll = lerp(camRoll, -fly.bank * 0.24, 1 - Math.exp(-dt * 4)); camera.rotateZ(camRoll); fov = 54 + smoothstep(sp, 60, 160) * 16;
    } else {
      const P = S.cam === 1 ? [[2.7, 3.5, -5.6], [-0.2, 1.9, 0.6]] : S.cam === 2 ? [[-9.4, 2.6, 3.0], [1.0, 1.0, -2.5]] : [[0, 2.26, -0.64], [0, 1.5, -9]]; a.set(...P[0]).add(seatOff()); b.set(...P[1]).add(off); yawPitch.set(-L.y * 0.7, L.x, 0); q.setFromEuler(yawPitch); a.sub(V(0, 1, 0)); if (S.cam < 3) a.applyQuaternion(q); else b.sub(a).applyQuaternion(q).add(a).add(V(0, 1, 0)); a.add(V(0, 1, 0));
      a.applyQuaternion(fly.quat).add(fly.pos); b.applyQuaternion(fly.quat).add(fly.pos); a.y = Math.max(a.y, 0.8); up.set(0, 1, 0).applyQuaternion(fly.quat).lerp(V(0, 1, 0), 0.45).normalize(); camera.position.copy(a); camera.up.copy(up); camera.lookAt(b); camPos.copy(a); fov = S.cam === 1 ? 50 : S.cam === 2 ? 58 : 64;
    }
    if (shake > 0) { shake = Math.max(0, shake - dt * 1.8); camera.position.add(V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)); }
    fov += tall * 22; camera.fov = snap ? fov : lerp(camera.fov, fov, 1 - Math.exp(-dt * 3)); snap = false;
  }

  // ---------------------------------------------------------------- resolution follows the frame rate
  const fixed = +new URLSearchParams(location.search).get('scale') || 0;
  const deviceScale = () => Math.min(devicePixelRatio, light ? 1 : 1.5);
  let scale, flightRatio, flightOutput, airborne = 1, streetRatio, streetOutput;
  const resize = (onFoot = S.mode === 'street') => {
    invalidate();
    const choice = onFoot ? streetGraphics : graphics, profile = GRAPHICS[choice], reduced = light || choice === 'low';
    scale = fixed || outputScale(profile, innerWidth, innerHeight, deviceScale());
    if (onFoot && streetOutput !== scale) {
      streetOutput = scale;
      streetRatio = streetResolution(scale, profile.fps);
    }
    if (!onFoot && flightOutput !== scale) {
      flightOutput = scale; airborne = 1;
      flightRatio = flightResolution(scale, profile.fps);
    }
    if (renderer.getPixelRatio() !== scale || canvas.width !== Math.floor(innerWidth * scale) || canvas.height !== Math.floor(innerHeight * scale)) {
      renderer.setDrawingBufferSize(innerWidth, innerHeight, scale);
    }
    post.ratio = fixed ? 1 : onFoot ? streetRatio() : airborne;
    post.resize(innerWidth * scale, innerHeight * scale, reduced);
    const portSize = graphics === 'full' ? 384 : 224;
    post.port.samples = graphics === 'full' ? 4 : 2;
    post.port.setSize(portSize, portSize);
    const mirror = scale * (reduced ? 0.38 : 0.55);
    refl.rt.setSize(Math.round(clamp(innerWidth * mirror, 256, 1100)), Math.round(clamp(innerHeight * mirror, 192, 720)));
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    ranges(onFoot);
  };
  const ranges = (onFoot) => {
    const reduced = light || post.ratio <= 0.8 || (onFoot && streetGraphics === 'low');
    if (onFoot) {
      trees.setRange(reduced ? 130 : 170, reduced ? 1350 : 1900); detail.setRange(reduced ? 460 : 620);
      street.setRange(streetGraphics === 'low' ? 0.65 : streetGraphics === 'balanced' ? 0.85 : 1);
    }
    else if (graphics === 'low') { trees.setRange(250, 2400); detail.setRange(750); }
    else if (reduced) { trees.setRange(340, 3200); detail.setRange(900); }
    else if (graphics === 'balanced') { trees.setRange(400, 3600); detail.setRange(1100); }
    else { trees.setRange(560, 5200); detail.setRange(1500); }
  };
  const showGraphics = dropdowns('power', profiles, n => GRAPHICS[n].label, n => {
    graphics = n; store.set('flightGraphics', n); showGraphics(n);
    env.sun.shadow.setFlightSize(GRAPHICS[n].shadow);
    flightOutput = undefined; // reset the timing budget even when the output size is unchanged
    resize();
  });
  const showStreetGraphics = dropdowns('streetPower', profiles, n => GRAPHICS[n].label, n => {
    streetGraphics = n; store.set('streetGraphics', n); showStreetGraphics(n);
    env.sun.shadow.streetSize = GRAPHICS[n].shadow;
    streetOutput = undefined;
    if (S.mode === 'street') {
      street.light.open(); // resizing the atlas also invalidates the fixed city shadow
      post.cinema.cut();
      resize();
    }
  });
  showGraphics(graphics);
  showStreetGraphics(streetGraphics);
  addEventListener('resize', () => resize()); resize();
  const adapt = (dt) => {
    if (fixed || document.hidden) return;
    const ms = timings.sample(dt);
    if (!ms) return;
    const previous = post.ratio;
    if (S.mode === 'street') post.ratio = streetRatio(ms);
    else post.ratio = airborne = flightRatio(ms);
    if (previous !== post.ratio) ranges(S.mode === 'street');
  };

  // ---------------------------------------------------------------- HUD
  const pointer = $('pointer'), sight = $('aim'), sp = V(0, 0, 0), dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']; let hudT = 0;
  const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function hud(dt) {
    if (atlas.open) { atlas.update(); return; } guide.update(dt, S.kind === 'free');
    { const { aim, mouse } = input; let on = aim.on && !S.paused && S.cam % 3 === 0 && (mouse.still < 2.5 || Math.hypot(aim.yaw - fly.heading, aim.pitch - fly.pitch) > 0.06); // gone once the plane has come round
      if (on) { sp.set(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), -Math.cos(aim.yaw) * Math.cos(aim.pitch)); on = sp.dot(camera.getWorldDirection(b)) > 0.1; sp.multiplyScalar(900).add(fly.pos).project(camera); sight.style.transform = `translate(${((clamp(sp.x, -0.94, 0.94) * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - clamp(sp.y, -0.9, 0.9) * 0.5) * innerHeight).toFixed(1)}px)`; } sight.classList.toggle('on', on); }
    if (S.kind === 'tour' && !S.done && S.mode === 'play') {
      const g = ROUTE[S.gate] || FINISH; sp.set(g[0], g[1], g[2]); const dist = sp.distanceTo(fly.pos); sp.project(camera); const behind = sp.z < 0 ? false : a.set(g[0], g[1], g[2]).sub(camera.position).dot(camera.getWorldDirection(b)) < 0; let x = sp.x, y = sp.y; if (a.set(g[0], g[1], g[2]).sub(camera.position).dot(camera.getWorldDirection(b)) < 0) { x = -x; y = -y; const m = Math.max(Math.abs(x), Math.abs(y), 0.01); x /= m; y /= m; }
      const off = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72) > 1 || behind; pointer.style.display = 'block'; const m = off ? Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72) : 1, X = (x / m * 0.5 + 0.5) * innerWidth, Y = (-y / m * 0.5 + 0.5) * innerHeight - (off ? 0 : 58); pointer.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; pointer.firstElementChild.style.transform = `rotate(${off ? Math.atan2(x, y) : Math.PI}rad)`; if (hudT <= 0) setText(pointer.lastElementChild, dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist / 10) * 10} m`);
    } else pointer.style.display = 'none';
    if ((hudT -= dt) > 0) return; hudT = 0.1;
    setText($('gSpeed'), String(Math.round(fly.speed * 3.6))); setText($('gAlt'), String(Math.max(0, Math.round(fly.pos.y - fly.rig.float)))); setText($('gTemp'), String(Math.round(weather.temp)).replace('-', '−')); setText($('gHead'), dirs[((Math.round(fly.heading / (Math.PI / 4)) % 8) + 8) % 8]); $('gThr').style.width = `${Math.round(fly.throttle * 100)}%`;
    setText($('stamps'), `${S.stamps.size} of ${SIGHTS.length} postcards`);
    if (S.kind === 'tour') { const n = ROUTE.length; setText($('taskMain'), S.done ? 'Rounds complete' : S.gate < n ? `Lifebuoy ${S.gate + 1} of ${n}` : 'Splash down in Marina Bay'); setText($('taskSub'), S.done ? '' : S.gate < n ? fmt(S.clock) : `${fmt(S.clock)}, ease off with ${input.touch.on ? 'Power −' : 'Q'} and touch down gently`); }
    else if (guide.target) { const p = guide.target, d = Math.hypot(p.x - fly.pos.x, p.z - fly.pos.z), min = Math.round(d / fly.speed / 60); setText($('taskMain'), `To ${called(p)}`); setText($('taskSub'), metres(d) + (fly.speed < 20 ? '' : min < 1 ? ', less than a minute' : `, about ${min} min`)); }
    else { setText($('taskMain'), 'Free flight'); const nx = SIGHTS.filter((s) => !S.stamps.has(s.id)).map((s) => [Math.hypot(s.x - fly.pos.x, s.z - fly.pos.z), s]).sort((p, r) => p[0] - r[0])[0]; setText($('taskSub'), nx ? `Next postcard: ${nx[1].name}, ${(nx[0] / 1000).toFixed(1)} km` : 'Every postcard collected'); }
    drawMap(); { const n = island.note(fly.pos.x, fly.pos.z); setText($('mapNote'), n); $('mapNote').hidden = !n; }
  }

  // ---------------------------------------------------------------- simulation
  const card = $('postcard'); let cardT = 0, lastBump = -9;
  function simulate(dt) {
    const inp = S.auto ? S.auto(fly) : input.read(dt, fly);
    if (S.mode === 'title') { fly.pos.y = fly.rig.float + Math.sin(S.time * 1.1) * 0.07; fly.pitch = Math.sin(S.time * 0.9) * 0.012; fly.bank = Math.sin(S.time * 0.75) * 0.018; fly.apply(); return; }
    const out = S.kind === 'free' && island.beyond(fly.pos.x, fly.pos.z), away = out ? out[0] : Math.hypot(fly.pos.x + 400, fly.pos.z) - 9000; if (away > 0) { const home = out ? Math.atan2(out[1] - fly.pos.x, fly.pos.z - out[2]) : Math.atan2(-400 - fly.pos.x, fly.pos.z), d = Math.atan2(Math.sin(home - fly.heading), Math.cos(home - fly.heading)); if (Math.abs(d) > 0.35) { const k = clamp(away / 700, 0, 1); inp.x = lerp(inp.x, Math.sign(d), k); input.aim.yaw = lerp(input.aim.yaw, fly.ahead(), k); } if (S.time - S.warned > 22) { S.warned = S.time; say('Too far, too far! My kopi is back that way.', 'hold'); } }
    if (weather.state.storm > 0 && !fly.water) { const k = weather.state.storm, t = S.time; inp.x += k * (0.10 * Math.sin(t * 1.7) + 0.09 * Math.sin(t * 4.3 + 1)); inp.y += k * (0.07 * Math.sin(t * 2.3 + 2) + 0.07 * Math.sin(t * 5.1)); shake = Math.max(shake, k * 0.07); } // squalls buffet the plane
    const ev = fly.step(dt, inp);
    if (ev === 'crash') { fx.puff(fly.pos); audio.crash(); shake = 1.6; fly.rescue(); input.aim.on = false; snap = true; post.uniforms.uFlash.value = 0.9; say(any(['Soft landing! Mostly because I am soft.', 'That building came out of nowhere. In 1972.', 'Good thing I\'m full of stuffing.']), 'hold'); }
    else if (ev === 'touchdown' || ev === 'splash') { fx.splash(fly.pos, ev === 'splash' ? 60 : 34); audio[ev](); shake = 0.35; const inBay = fly.pos.x > -470 && fly.pos.x < -20 && fly.pos.z > -460 && fly.pos.z < 330; if (S.kind === 'tour' && S.gate >= ROUTE.length && !S.done) { if (inBay) finish(); else say('Lovely, but wrong puddle. Marina Bay, please.', 'fly'); } else say(any(fleet.def.land), 'cheer'); }
    else if (ev === 'takeoff') say(any(['Up she goes!', 'Goodbye, puddle!']), 'cheer', 2);
    else if ((ev === 'bump' || ev === 'skip' || ev === 'hop') && S.time - lastBump > 5) { lastBump = S.time; shake = 0.7; say(any(fleet.def.bump), 'hold'); }
    if (fly.water && fly.speed > 6 && fly.rig.wake) fx.wake(fly.pos, fly.heading, fly.speed, dt, fly.rig.wake);
    if (S.kind === 'tour' && !S.done) { S.clock += dt; if (S.gate < ROUTE.length && gates.passed(S.gate, fly.pos, dt)) { S.gate++; audio.chime(S.gate); fx.confetti(fly.pos, fly.fwd, fly.speed); const l = { 1: 'One down. Straight between the towers!', 4: 'Lovely flying. Nobody spill the kopi.', 7: 'Up we go, over the boat on the roof!', 10: 'Mind the skyscrapers. They never give way.', [ROUTE.length]: 'That\'s the lot! Set her down in Marina Bay.' }[S.gate]; if (l) say(l, 'cheer'); else captain.say('cheer', S.time, 1.3); } gates.focus(S.gate); }
    for (const s of SIGHTS) if (!S.stamps.has(s.id) && Math.hypot(s.x - fly.pos.x, (s.y - fly.pos.y) * 0.7, s.z - fly.pos.z) < s.r) { S.stamps.add(s.id); store.set('stamps', [...S.stamps]); card.lastElementChild.textContent = s.name; card.classList.add('on'); cardT = 4.2; audio.stamp(); say(who.sights[s.id] || s.line, 'wave'); break; }
    { const p = S.kind === 'free' && guide.arrived(); if (p) { audio.chime(3); fx.confetti(fly.pos, fly.fwd, fly.speed); if (cardT <= 0) say(`Here we are: ${called(p)}.`, 'cheer'); } } // a new postcard has a line of its own
    { const dx = fly.pos.x - 515, dz = fly.pos.z + 653, side = dx * 0.613 + dz * 0.79; if (side * S.wheel < 0 && Math.abs(side) < 30 && Math.hypot(dx * 0.79 - dz * 0.613, fly.pos.y - 90) < 71) { audio.bell(); fx.confetti(fly.pos, fly.fwd, fly.speed); say('Through the wheel! Don\'t tell the harbour master.', 'cheer'); } S.wheel = side; }
    if (cardT > 0 && (cardT -= dt) <= 0) card.classList.remove('on');
  }

  const portCam = new THREE.PerspectiveCamera(33, 1, 0.3, 60000); portCam.layers.set(1); scene.add(portCam); let frame = 0;
  const hideRefl = [ground.mesh, trees.group, roads.group, detail.group, streets.group, glints.mesh, smoke.mesh]; let hideStreet = hideRefl;
  function render(dt) {
    glints.update(scale * post.ratio); renderer.info.reset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); trees.update(camera.position); detail.update(camera.position); streets.update(camera.position); const onFoot = S.mode === 'street'; env.sun.shadow.focus.copy(onFoot ? street.focus : fly.pos); env.sun.shadow.split = onFoot ? 128 : 46; post.film = onFoot ? 1 : 0; post.focus = onFoot ? street.portrait : 0; post.samples = onFoot || light || graphics !== 'full' ? 2 : 4; post.sun = env.sun;
    const backAtBay = !refl.on.value && onFoot && street.waterfront;
    refl.on.value = !onFoot || street.waterfront ? 1 : 0; // no mirror pass between the towers
    if (onFoot) {
      const c = post.cinema;
      if (street.cuts !== S.cuts) { S.cuts = street.cuts; c.cut(); env.sun.shadow.whole = true; }
      c.aim(camera); c.movers(street.movers());
      if (U.uNight.value > 0.02) c.glows(street.places.lamps, camera);
      street.prepareView(streetGraphics === 'full');
    }
    // Share one traversal across the main camera, the bay and the paint/glass probe.
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    if (onFoot) {
      street.reflect();
      // Stagger the bay and middle-distance shadows. Keep the near shadow live
      // and the original faster refresh while driving or using Full detail.
      const interval = streetGraphics === 'full' || street.you.car ? 2 : streetGraphics === 'low' ? 3 : 4;
      const refresh = redraw || env.sun.shadow.whole || S.manual;
      if (refresh || backAtBay || frame % interval === 1) refl.render(renderer, scene, camera, hideStreet);
      env.sun.shadow.skip = !refresh && frame % interval !== 0;
    } else {
      const stagger = S.mode === 'play' && !S.manual && !redraw && (graphics !== 'full' || light || post.ratio <= 0.8);
      // Keep the faster reflections close to the water and around the bay.
      // On lighter devices we can stagger them earlier over the outer districts.
      const outer = light && S.kind === 'free' && field.sector?.(fly.pos.x, fly.pos.z)?.core === false;
      const interval = graphics === 'balanced' && fly.pos.y > (outer ? 36 : 150) ? 4 : 2;
      env.sun.shadow.skip = stagger && frame % interval !== 0;
      if (!stagger || frame % interval === 1) refl.render(renderer, scene, camera, island.group.visible ? [...hideRefl, ...island.hidden] : hideRefl);
    }
    renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(scene, camera);
    const showPort = document.body.dataset.screen === 'play' && !document.body.classList.contains('bare') && $('porthole').offsetWidth > 0; // phones do without it
    if (showPort && frame % 2 === 0) { a.set(0.5, 2.35, -4.6).add(seatOff()).applyQuaternion(fly.quat).add(fly.pos); b.set(0, 2.32, 0.2).add(off).applyQuaternion(fly.quat).add(fly.pos); portCam.position.copy(a); portCam.up.set(0, 1, 0).applyQuaternion(fly.quat).lerp(up.set(0, 1, 0), 0.35).normalize(); portCam.lookAt(b); portCam.updateMatrixWorld(); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(post.port); renderer.clear(); renderer.render(scene, portCam); renderer.shadowMap.autoUpdate = sh; }
    scene.matrixWorldAutoUpdate = true;
    post.render(camera, env.preset, S.manual ? 1 : dt);
    if (shutter.take()) gallery.shoot(canvas, onFoot ? 'street' : 'flight'); // before the porthole goes on top; everything else on the display is not on the canvas at all
    if (showPort) { const r = $('porthole').getBoundingClientRect(); post.drawPort(r.left, innerHeight - r.bottom, r.width); }
    frame++;
  }

  let roadTime = 0;
  /** Street Play runs its own player, camera and display; only the sky, sea and city keep going here. */
  function updateStreet(dt) {
    S.time += dt; U.uTime.value += dt; const live = !street.paused; env.setLift(1); post.warm = STREET_WARM[env.time]; street.update(dt, S.time);
    // Only the background cars outside the playable streets are batched.
    const fps = GRAPHICS[streetGraphics].fps;
    if (live) roadTime += dt;
    if (redraw || S.manual || !fps || street.cuts !== S.cuts || roadTime >= 2 / fps - 0.001) {
      roads.update(roadTime, camera.position);
      roadTime = 0;
    }
    harbour.update(U.uTime.value); marks.update(U.uTime.value); weather.frozen = !live; for (const b of weather.update(dt, camera, 0, !live)) audio.thunder(b.d); post.uniforms.uFlash.value *= Math.exp(-dt * 5); post.uniforms.uSpeed.value = live && street.you.car ? smoothstep(street.you.speed, 9, 27) * 0.55 : 0;
    audio.update({ ride: 'plane', beat: 0, steer: 0, throttle: 0, speed: 0, engine: 0, water: street.you.z < -300 ? 0.7 : 0.3, paused: !live, rain: weather.glass.rain, snow: weather.glass.snow, storm: weather.state.storm });
  }
  function update(dt) {
    if (S.mode === 'street') { updateStreet(dt); return; }
    S.time += dt; U.uTime.value += dt; if (!S.paused) { simulate(dt); fx.update(dt, fly, S.mode === 'play'); smoke.update(dt, fly, S.mode === 'play' && !fly.water && (S.smoke || fly.boost > 0.35)); }
    const body = fleet.ride.root; body.position.copy(fly.pos); body.quaternion.copy(fly.quat); body.updateMatrix(); SNOW.uSnowInv.value.copy(body.matrix).invert(); const thr = S.mode === 'title' ? 0 : Math.max(0.25, fly.throttle + fly.boost * 0.4); PLUME.value = 1 - 0.45 * U.uNight.value; if (!S.paused) fleet.update(S.time, dt, thr, S.mode === 'play', !field.isLand(fly.pos.x, fly.pos.z));
    furWind.value = lerp(furWind.value, S.mode === 'title' ? 0.12 : clamp(fly.speed / 95, 0.1, 1.1), 0.08); if (speechT > 0 && (speechT -= dt) <= 0) talkTo.classList.remove('on');
    if (!S.paused) captain.update(S.time, dt, { roll: S.mode === 'title' ? 0 : fly.ix, pitch: fly.iy, talking: speechT > 0.6, stand: S.mode === 'title' && fleet.id === 'plane' }); if (!S.paused) { actT -= dt; armW = lerp(armW, actT > 0 ? 0 : 1, 1 - Math.exp(-dt * 6)); fleet.arms(S.time, armW); }
    roads.update(S.paused ? 0 : dt, camera.position); harbour.update(U.uTime.value); marks.update(U.uTime.value); gates.update(U.uTime.value); cameraUpdate(dt);
    if (S.mode === 'play') island.update(dt, fly, camera, S.paused, redraw || S.manual ? 0 : GRAPHICS[graphics].fps / 2);
    else if (S.choosing) scout(dt);
    weather.frozen = S.paused; for (const b of weather.update(dt, camera, S.mode === 'play' ? fly.speed : 0, S.paused)) audio.thunder(b.d); if (S.mode === 'play') hud(dt);
    if (weather.name !== 'snow') S.iced = false; else if (!S.iced && playing() && weather.glass.frost > 0.45) { S.iced = true; say(who.iced, 'hold'); }
    post.uniforms.uFlash.value *= Math.exp(-dt * 5); post.uniforms.uSpeed.value = playing() ? smoothstep(fly.speed, 95, 160) : 0;
    audio.update({ ride: fleet.id, beat: fleet.ride.beat || 0, steer: fly.ix, throttle: thr, speed: fly.speed, engine: S.mode === 'play' ? 1 : 0, water: fly.water ? 1 : 0, falls: S.mode === 'play' ? island.falls : 0, paused: S.paused, rain: weather.glass.rain, snow: weather.glass.snow, storm: weather.state.storm });
  }
  const loop = (now) => {
    const paused = S.paused || street.paused;
    if (paused && !atlas.open && !redraw) { sleeping = true; return; }
    requestAnimationFrame(loop);
    if (S.manual || (trailer.open && S.time > 1) || (gallery.open && S.mode === 'title')) { last = 0; return; }
    // The map still needs uploads and pointer feedback, but no 3D scene.
    if (atlas.open && !redraw) {
      island.supply(Math.min((now - last) / 1000, 0.05), fly);
      atlas.update(); last = now;
      return;
    }
    const rate = S.mode === 'title' ? (S.choosing ? 30 : 20)
      : street.mode === 'pick' ? 30 : GRAPHICS[S.mode === 'street' ? streetGraphics : graphics].fps;
    if (!pacer.due(now, rate, light && S.mode === 'play' && S.kind === 'free')) return;
    const raw = last ? Math.min(0.25, (now - last) / 1000) : 1 / 60;
    if (!paused && last && (playing() || street.mode === 'play')) adapt(raw);
    last = now;
    update(paused ? 0 : Math.min(raw, 0.05));
    if (!atlas.open) render(raw);
    // A street mission can open its results during update. Give audio and weather one paused update.
    redraw = !paused && street.paused;
  };

  // Build and draw everything there is to choose from behind the loading screen, so switching only swaps cached models. What is drawn is the picture for its button.
  const shoot = (button, [away, above, aim], fov) => {
    renderer.setPixelRatio(1); renderer.setSize(...CARD, false); post.resize(...CARD); camera.aspect = CARD[0] / CARD[1]; camera.position.set(BAY.x - away, fly.pos.y + above, BAY.z); camera.up.set(0, 1, 0); camera.lookAt(BAY.x, fly.pos.y + aim, BAY.z); camera.fov = fov;
    render(1); const c = button.firstElementChild; c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  };
  const savedRide = FLEET.find((d) => d.id === store.get('ride', 'plane')) || FLEET[0];
  const warmup = [...FLEET.filter((d) => d !== savedRide), savedRide];
  const savedCrew = who, understudies = [...CREW.filter((d) => d !== savedCrew), savedCrew];
  gates.group.visible = false;
  for (const [i, d] of warmup.entries()) {
    await progress(0.94 + i * 0.008, `Preparing the fleet (${i + 1}/${warmup.length})`);
    fleet.pick(d.id);
    fly.set(BAY.x, fly.rig.float, BAY.z, d.card.turn - Math.PI / 2, 0, 0, true);
    greet();
    update(0.016);
    if (i === 0) { renderer.setRenderTarget(post.main); await renderer.compileAsync(scene, camera); } // compile for the target they are drawn to, or it all happens twice
    captain.root.visible = false; shoot(rides[FLEET.indexOf(d)], d.card.from, 30); captain.root.visible = true;
  }
  fleet.ride.root.visible = false;
  for (const [i, d] of understudies.entries()) {
    await progress(0.972 + i * 0.007, `Dressing the crew (${i + 1}/${understudies.length})`);
    setCrew(d.id); update(0.016); scene.add(captain.root); captain.root.position.copy(fly.pos); captain.root.rotation.set(0, -Math.PI / 2, 0); captain.update(9, 1, { stand: true }); captain.update(9, 0.001, { stand: true }); // arms down, eyes open
    shoot(pilots[CREW.indexOf(d)], [5.5, 2.4, 2.2], 24);
  }
  fleet.ride.root.visible = true; fly.set(BAY.x, fly.rig.float, BAY.z, BAY_HEADING, 0, 0, true); greet(); resize(); update(0.016); render(1);
  await progress(0.985, 'Sweeping the pavements');
  const remote = [], farShadows = (on) => remote.forEach((o) => { o.castShadow = on; }); // ships and landmarks stand too far off to throw a shadow into the quarter
  street = await createStreet({ step: (p) => progress(0.985 + p * 0.007), renderer, assets: (await Promise.all([kit, readyExtras()]))[0], scene, env, camera, view: post.view, size: post.uniforms.uRes, chart: ground.chart, city, trees, streets, roads, harbour, detail, marks, crew: CREW, cast, audio, input, store, screen: setScreen,
    onEnter() {
      roadTime = 0; env.setStreet(true); resize(true); farShadows(false); S.mode = 'street'; S.paused = S.done = false;
      // Park flight-only objects, including any streamed sectors, until the next visit home.
      scene.remove(island.group, fleet.ride.root, gates.group, fx.group, smoke.mesh);
      setSmoke(false); smoke.clear(); fx.clear(); speechT = 0; talkTo.classList.remove('on');
    },
    onHome() {
      scene.add(island.group, fleet.ride.root, gates.group, fx.group, smoke.mesh);
      resize(false); farShadows(true); env.setLift(1); env.setStreet(false); post.warm = 0; title(); $('goStreet').focus();
    } });
  post.loose = street.effects.scene; hideStreet = [...hideRefl, street.effects.group, street.ground, ...street.places.minor, street.crowd.group, ...Object.values(street.dolls).map((d) => d.root), ...[...street.cars, ...street.traffic.list].map((c) => c.root)]; // the deck hides them from the water
  for (const g of [harbour.group, marks.group, roads.group]) g.traverse((o) => o.castShadow && remote.push(o));
  await progress(0.992, 'Waking the neighbours'); { const was = S.mode; S.mode = 'street'; street.group.visible = true; renderer.setRenderTarget(post.main); await renderer.compileAsync(street.group, camera, scene); street.dressRehearsal(() => render(0.016)); S.mode = was; fleet.seat(); greet(); }
  setRide(savedRide.id); showBest();
  await progress(1); document.querySelector('.modes').inert = false; setScreen('title'); requestAnimationFrame(loop);
  window.__kopi = { weather, setSky, THREE, renderer, scene, camera, fly, S, env, post, refl, trees, detail, streets, field, get captain() { return captain; }, get who() { return who; }, cast, fleet, setRide, setCrew, CREW, audio, street, input, FLEET, city, harbour, island, start, title, setHour, pause, update, render, nextCam, ROUTE, SIGHTS, STARTS, PLACES, guide, atlas, get scale() { return scale; }, snap: () => { snap = true; } };
}

boot().catch((e) => { console.error(e); document.querySelector('.modes').style.visibility = 'hidden'; $('loadText').textContent = /webgl/i.test(String(e)) ? 'This game needs WebGL 2. Try a recent Chrome, Edge, Safari or Firefox.' : 'The charts did not load. Refresh to try again.'; });
