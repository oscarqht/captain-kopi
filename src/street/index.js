import './style.css';
import * as THREE from 'three';
import { U } from '../env.js';
import { V3 } from '../geo.js';
import { SNOW, snowify } from '../snow.js';
import { furWind } from '../captain.js';
import { AREA, CELL, CROSSINGS, DECK, LAND, ROADS, createMap, segment, track } from './map.js';
import { createStreetGround } from './ground.js';
import { createPlaces, sortPlots } from './places.js';
import { createCar, createTraffic } from './cars.js';
import { createCrowd } from './crowd.js';
import { createGait } from './gait.js';
import { createMissions, DELIVERY, MISSIONS } from './missions.js';
import { LOCALS } from './people.js';
import { random } from './kit.js';
import { createProbe } from './probe.js';
import { mirrors } from './cars.js';
import { useSurfaces } from './surface.js';
import { createStreetLight, relight } from './light.js';
import { createOutlook } from './unseen.js';
import { createEffects } from './effects.js';

const { clamp, lerp } = THREE.MathUtils, ease = (r, dt) => 1 - Math.exp(-r * dt), turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), $ = (id) => document.getElementById(id);
const FLIGHT_NEAR = 0.6; // the camera's near plane outside Street Play
const SIZE = 0.6, BODY = 0.42, SPAWN = [-468.5, -345.5, 1.9]; // metres per plush unit, a walker's elbow room, and where a stroll begins
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const SPOTS = [['The Fullerton Hotel', -590, -285, 62], ['Cavenagh Bridge', -672, -300, 45], ['The Waterboat House', -560, -385, 48], ['Clifford Pier', -555, -48, 48], ['Customs House', -562, 100, 50], ['Raffles Place', -835, -90, 90]];
const HINTS = { foot: ['W A S D  walk\nMouse  turn\nShift  run\nSpace  jump\nK  take a picture\nEsc  pause', 'Left thumb: walk, push further to run\nRight thumb: drag to look around'], car: ['W S  drive\nA D  steer\nMouse  look\nSpace  handbrake\nR  recover\nK  take a picture\nEsc  pause', 'Left thumb: steer\nRight thumb: Gas and Brake'] }; // with keys, with thumbs
const LINES = {
  hello: ['Lovely evening for a walk.', 'Which way to the kopi?', 'Smell that? Sea, rain and toast.'], in: ['Seat belt. Mirrors. Kopi in the holder.', 'Mind the paint!', 'Keep left, keep calm.'], out: ['Legs. Forgot I had those.', 'Parked. Nobody look at the kerb.'],
  bump: ['Sorry! Sorry, ah!', 'That wall came out of nowhere.', 'It will buff out.'], hop: ['Sorry! Coming through!', 'Wah, good reflexes!'], back: ['There. Good as new.', 'Dusted off. Off we go.'], lost: ['Cold kopi. Nobody wants that.', 'Out of time! One more go?'],
};

/** The Street Play mode: a walkable, drivable quarter that exists only while someone is in it. */
export async function createStreet({ step, renderer, assets, scene, env, camera, view, size, chart, city, trees, streets, roads, harbour, detail, marks, crew: CREW, cast, audio, input, store, screen, onEnter, onHome }) {
  useSurfaces(assets); const people = [...CREW, ...LOCALS], dolls = { ...cast }, rnd = random(97), any = (a) => a[(Math.random() * a.length) | 0];
  for (const d of LOCALS) { dolls[d.id] = d.make(); snowify(dolls[d.id].root, { plane: true, amount: 0.72 }); }
  const plots = sortPlots(city.plots), M = createMap(plots.solid), near = (x, z, pad) => M.within(x, z) && M.at(M.play, x, z) > -pad;
  await step(0.2); // a pause after each big piece, so that the home screen can answer a click while the street goes up

  // ------------------------------------------------ what the flight city hides while the street is open
  const stash = [], spots = [], done = new Set();
  const instances = (root, test, take) => root.traverse((o) => { const a = o.isInstancedMesh && o.instanceMatrix; if (!a || done.has(a)) return; done.add(a); const ids = []; for (let i = 0; i < a.count; i++) { const e = a.array, k = i * 16; if (test(e[k + 12], e[k + 14], e[k + 13], e[k + 5])) { ids.push(k); take?.(e[k + 12], e[k + 14]); } } if (ids.length) stash.push({ a, ids, n: 12, keep: ids.map((k) => a.array.slice(k, k + 12)), gone: 0 }); });
  const vertices = (mesh, test) => { const a = mesh.geometry.attributes.position, ids = []; for (let i = 0; i < a.count; i++) if (test(a.array[i * 3], a.array[i * 3 + 2])) ids.push(i * 3 + 1); if (ids.length) stash.push({ a, ids, n: 1, keep: ids.map((k) => a.array.slice(k, k + 1)), gone: -60 }); };
  instances(trees.group, (x, z) => near(x, z, 13), (x, z) => spots.push([x, z])); instances(streets.group, (x, z) => near(x, z, 13)); instances(detail.group, (x, z, y, h) => plots.replaced(x, z) || (y < 7 && h < 3 && near(x, z, 8)));
  streets.group.children.forEach((o) => o.isMesh && !o.isInstancedMesh && vertices(o, (x, z) => near(x, z, 13)));
  city.group.children.forEach((o) => { const b = o.geometry.boundingBox; if (b.max.x > AREA.x - 90 && b.min.x < AREA.x + AREA.w + 90 && b.max.z > AREA.z - 90 && b.min.z < AREA.z + AREA.h + 90) vertices(o, plots.replaced); });
  vertices(roads.group.children[0], (x, z) => x > -659 && x < -599 && z > -47 && z < -15); // the ramped footbridge across Collyer Quay
  const swap = (on) => { for (const s of stash) { s.ids.forEach((k, i) => (on ? s.a.array.fill(s.gone, k, k + s.n) : s.a.array.set(s.keep[i], k))); s.a.needsUpdate = true; } for (const o of marks.merlion) o.visible = !on; roads.clear = on ? (x, z) => near(x, z, 3) : null; };

  // ------------------------------------------------ the quarter itself
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  // Hidden children still update their world transforms. Park the whole block between visits.
  const park = () => { group.visible = false; group.removeFromParent(); };
  const kerbside = (road, s, out = 0, side = -1) => { const r = ROADS[road], a = track(r.line).at(s), o = side * (r.w > 11 ? r.w / 2 - 1.12 : r.w / 2 + 0.3) + out; return [a.x - a.dz * o, a.z + a.dx * o, Math.atan2(a.dx, a.dz)]; };
  const BAYS = [['hatch', 0, 40], ['cabrio', 0, 128], ['taxi', 1, 70], ['van', 3, 236], ['hatch', 6, 58, '#1d2b2a'], ['cabrio', 8, 62, '#7d8488'], ['taxi', 9, 44, '#c9a21a'], ['van', 10, 40], ['hatch', 3, 60, '#d9d9d6']]; // type, street, metres along it, paint
  const ground = createStreetGround(M, chart), places = createPlaces(M, plots, spots, assets, BAYS.map(([, road, s]) => kerbside(road, s))), grid = new Map(), HASH = 8;
  for (const s of places.solids) for (let x = Math.floor((s.x - s.r) / HASH); x <= Math.floor((s.x + s.r) / HASH); x++) for (let z = Math.floor((s.z - s.r) / HASH); z <= Math.floor((s.z + s.r) / HASH); z++) { const k = `${x},${z}`; (grid.get(k) || grid.set(k, []).get(k)).push(s); }
  const solids = (x, z, r) => { const out = []; for (let i = Math.floor((x - r) / HASH); i <= Math.floor((x + r) / HASH); i++) for (let j = Math.floor((z - r) / HASH); j <= Math.floor((z + r) / HASH); j++) { const l = grid.get(`${i},${j}`); if (l) for (const s of l) if (!out.includes(s) && Math.hypot(s.x - x, s.z - z) < s.r + r) out.push(s); } return out; };
  const canWalk = M.flood(M.foot, SPAWN[0], SPAWN[1], BODY), canDrive = M.flood(M.wheel, -519, -292, 1.05), clearOf = (x, z, r) => !solids(x, z, r).length;
  const QUAY = LAND.slice(0, 58);
  await step(0.4);
  // of the far city, only what shows above the towers from wherever the camera is. The bay looks too, upside down
  const lookouts = [[-420.8, -381.7, DECK + 11]]; for (let z = AREA.z + 16; z < AREA.z + AREA.h; z += 34) for (let x = AREA.x + 16; x < AREA.x + AREA.w; x += 34) if (canWalk(x, z) || canDrive(x, z)) lookouts.push([x, z, M.height(x, z) + 11]); else if (M.at(M.shore, x, z) < -4 && M.at(M.shore, x, z) > -70 && near(x, z, 70)) lookouts.push([x, z, 1]);
  const outlook = createOutlook([city, trees, streets, detail, roads, harbour, marks].map((q) => q.group), lookouts, [AREA.x + AREA.w / 2, AREA.z + AREA.h / 2, 340]); let whole = true; // whole: draw everything, for the fixed shadow picture and for flight
  await step(0.7);
  const cars = BAYS.map(([type, road, s, paint]) => { const c = createCar(type, ...kerbside(road, s), paint); group.add(c.root); return c; });
  const lapFlag = (() => { const [x, z] = kerbside(0, 30, -2.9); return M.clear(M.foot, x, z, 0.9, (a, b) => clearOf(a, b, 1)) || { x, z }; })();
  const traffic = createTraffic(M, group, CROSSINGS, places.signal, rnd), crowd = createCrowd(M, DELIVERY.stops.slice(1).map((s, i) => ({ x: s.x, z: s.z, kind: ['auntie', 'office', 'turban'][i], top: ['#d8322c', '#f0b02e', '#2b4a8a'][i] })), rnd, (x, z, r) => M.at(M.foot, x, z) > r && canWalk(x, z) && clearOf(x, z, r * 0.6));
  await step(1);
  group.add(ground.group, places.group, crowd.group); snowify(ground.group, { amount: 0.7 }); snowify(places.group, { amount: 0.86 }); for (const c of [...cars, ...traffic.list]) snowify(c.root, { moving: true, amount: 0.8 });
  for (const m of places.mirrors) mirrors.add(m); const probe = createProbe(renderer, scene, mirrors);
  const world = { M, solids, get cars() { return live; } }, live = [...cars, ...traffic.list];
  // everything that moves steps out of the fixed shadow picture; everything here then takes its light from the street itself
  const still = (shoot) => { const l = [fx.group, crowd.group, marker, flags, ...gates, ...live.map((c) => c.root), ...Object.values(dolls).map((d) => d.root)], was = l.map((o) => o.visible); const far = places.minor.filter((o) => !places.fine.includes(o)), seen = far.map((o) => o.visible); l.forEach((o) => { o.visible = false; }); far.forEach((o) => { o.visible = true; }); outlook.look(null); shoot(); l.forEach((o, i) => { o.visible = was[i]; }); far.forEach((o, i) => { o.visible = seen[i]; }); };
  const light = createStreetLight({ renderer, scene, env, M, lamps: places.lamps, trees: places.canopies, still }); let hourLit = ''; const fx = createEffects({ renderer, M, sun: env.sun, light, places, view, size, open: (x, z, r) => M.at(M.foot, x, z) > r && canWalk(x, z) && clearOf(x, z, r) }); group.add(fx.group); env.sun.shadow.fine = [...places.fine]; for (const d of Object.values(dolls)) d.root.traverse((o) => { if (o.castShadow) env.sun.shadow.fine.push(o); }); env.sun.shadow.cast = places.flora.cast;

  // ------------------------------------------------ mission markers
  const marker = new THREE.Group(), column = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color('#ffc83a') } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uTime; uniform vec3 uC; void main(){ float a=pow(clamp(1.-v.y,0.,1.),1.7)*(.42+.18*sin(v.y*26.-uTime*4.)); gl_FragColor=vec4(uC*1.25,a); }' }));
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2).translate(0, 0.05, 0), new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.95, depthWrite: false })), arrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 4).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: '#d8322c', emissive: '#d8322c', emissiveIntensity: 0.5, roughness: 0.4 })); marker.add(column, disc, arrow); group.add(marker);
  const stripes = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 512, 4); g.fillStyle = '#e0362f'; for (let i = 0; i < 6; i++) g.fillRect(i * 85.34, 0, 42.67, 4); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; })();
  const gates = [0, 1].map((i) => { const g = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 14, 60, Math.PI), new THREE.MeshStandardMaterial({ map: stripes, emissiveMap: stripes, emissive: '#ffffff', emissiveIntensity: i ? 0.08 : 0.32, roughness: 0.5, transparent: true, opacity: i ? 0.4 : 1 })); g.castShadow = !i; group.add(g); return g; });
  const flags = new THREE.Group(); { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 10).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.4 })), t = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#14181c' : '#f7f5ef'; g.fillRect(x * 32, y * 32, 32, 32); } const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; return q; })(), cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8, 14, 1).translate(0.8, 2.95, 0), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 })); flags.add(pole, cloth); flags.position.set(lapFlag.x, M.height(lapFlag.x, lapFlag.z), lapFlag.z); flags.userData.wave = (time) => { const p = cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 0.05; p.setZ(i, Math.sin(x * 4 - time * 6) * 0.09 * x); } p.needsUpdate = true; cloth.geometry.computeVertexNormals(); }; group.add(flags); }

  relight(group, mirrors); for (const d of Object.values(dolls)) relight(d.root, mirrors);

  // ------------------------------------------------ state
  const gait = createGait(), missions = createMissions(store), keys = new Set(), eye = V3(), look = V3(), focus = V3(SPAWN[0], DECK, SPAWN[1]), dir = { x: 0, z: 0 };
  const you = { x: SPAWN[0], z: SPAWN[1], y: DECK, yaw: SPAWN[2], vx: 0, vz: 0, vy: 0, aloft: false, speed: 0, car: null, turn: 0, pivot: 0 }; // pivot: how fast the feet go when turning on the spot
  const cam = { yaw: SPAWN[2], pitch: 0.10, dist: 4, rest: 9, far: 0, snap: true }; let who = people.find((p) => p.id === store.get('stroller', 'captain')) || people[0], doll = dolls[who.id];
  let mode = 'off', paused = false, time = 0, talk = 0, act = 0, quiet = 0, stuck = 0, buried = 0, hint = 0, hinted = '', place = '', safe = [SPAWN[0], SPAWN[1]], after = 0, hudT = 0, tidy = 1, nudge = '', waterfront = true, face = null; // face: which way the mouse has them stand, until they walk off

  const say = (line, mood = 'fly', loud = false) => { if (!loud && quiet > 0) return; $('sSpeech').textContent = line; $('sSpeech').classList.add('on'); talk = 1.8 + line.length * 0.05; quiet = 5; act = mood === 'fly' ? 0 : Math.min(talk, 2.2); doll.say(mood, time, act); audio.speak(line.split(' ').length, who.voice, who.id); };
  const wear = () => { group.add(doll.root); doll.root.visible = true; gait.take(doll); doll.root.scale.setScalar(SIZE); doll.say('fly', time, 0); if (you.car) sit(you.car); };
  const drop = () => { gait.release(doll); doll.root.removeFromParent(); };
  const choose = (id) => { const d = people.find((p) => p.id === id) || people[0]; if (d !== who || !doll.root.parent) { drop(); who = d; doll = dolls[d.id]; if (mode !== 'off') wear(); } store.set('stroller', who.id); for (const b of $('spWho').children) b.setAttribute('aria-pressed', String(b.dataset.id === who.id)); $('spBy').textContent = `${who.name} ${/^(a|an) /.test(who.by) ? 'is ' : ''}${who.by}.`; if (mode === 'pick') { doll.say('wave', time, 2.4); act = 2.4; } };

  // ------------------------------------------------ getting in, getting out, getting unstuck
  function sit(car) { const [x, y, z, big] = car.seat; if (!doll.tall) { doll.root.removeFromParent(); doll.root.scale.setScalar(1); doll.root.position.set(0, 0, 0); doll.root.rotation.set(0, 0, 0); doll.root.updateMatrixWorld(true); doll.tall = new THREE.Box3().setFromObject(doll.root.children[0]).max.y; } const s = Math.min(big, car.type === 'cabrio' ? 9 : (car.roof - 0.09 - y) / (doll.tall - 0.62)); // hats stay under the roof
    car.body.add(doll.root); doll.root.position.set(x, y - 0.62 * s, z); doll.root.rotation.set(0, 0, 0); doll.root.scale.setScalar(s); doll.legs.visible = false; }
  const enter = (car) => { you.car = car; you.vx = you.vz = you.vy = 0; you.aloft = false; face = null; sit(car); cam.rest = 9; stuck = 0; audio.door(); };
  const free = (x, z) => canWalk(x, z) && clearOf(x, z, BODY + 0.08) && !live.some((c) => Math.hypot(c.x - x, c.z - z) < 4 && c.spots().some(([a, b]) => Math.hypot(a - x, b - z) < 1.42));
  function exit(quietly) {
    const c = you.car; if (!c) return; const rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), tries = [[rx * 1.7, rz * 1.7], [-rx * 1.7, -rz * 1.7], [-fx * 3.2, -fz * 3.2], [fx * 3.2, fz * 3.2]].map(([x, z]) => ({ x: c.x + x, z: c.z + z })).find((p) => M.at(M.foot, p.x, p.z) > BODY + 0.1 && free(p.x, p.z));
    const p = tries || M.clear(M.foot, c.x, c.z, BODY + 0.1, free) || { x: safe[0], z: safe[1] }; c.vx = c.vz = 0; c.brake(false); you.car = null; doll.legs.visible = true; group.add(doll.root); doll.root.scale.setScalar(SIZE); Object.assign(you, { x: p.x, z: p.z, y: M.height(p.x, p.z), yaw: c.yaw, vx: 0, vz: 0, vy: 0, aloft: false }); if (!quietly) audio.door();
  }
  function recover() {
    stuck = buried = 0; nudge = ''; if (you.car) { const c = you.car, s = M.street(c.x, c.z), flip = Math.sin(c.yaw) * s.dx + Math.cos(c.yaw) * s.dz < 0 ? -1 : 1, yaw = Math.atan2(s.dx * flip, s.dz * flip), ok = (x, z) => canDrive(x, z) && clearOf(x, z, 1.1) && !live.some((q) => q !== c && Math.hypot(q.x - x, q.z - z) < 4.6), p = M.clear(M.wheel, s.x, s.z, 1.6, ok, 90); if (p) { const t = M.street(p.x, p.z), g = Math.sin(yaw) * t.dx + Math.cos(yaw) * t.dz < 0 ? -1 : 1; c.place(p.x, p.z, Math.atan2(t.dx * g, t.dz * g)); } }
    else { const p = M.clear(M.foot, safe[0], safe[1], BODY + 0.25, free) || { x: SPAWN[0], z: SPAWN[1] }; Object.assign(you, { x: p.x, z: p.z, y: M.height(p.x, p.z), vx: 0, vz: 0, vy: 0, aloft: false }); } cam.snap = true; cam.rest = 9; say(any(LINES.back), 'fly', true);
  }

  // ------------------------------------------------ starting, stopping, changing screens
  const show = (n) => { screen(n); $('street').setAttribute('aria-hidden', String(n !== 'street')); };
  function stand(x, z, yaw) { if (you.car) exit(true); Object.assign(you, { x, z, y: M.height(x, z), yaw, vx: 0, vz: 0, vy: 0, aloft: false, speed: 0 }); face = null; safe = [x, z]; cam.yaw = yaw; cam.pitch = 0.10; cam.snap = true; cam.rest = 9; }
  /** The home screen's Street Mode button lands here: pick somebody, pick something to do. Nothing starts yet. */
  function open() { if (mode === 'off') { onEnter(); swap(true); scene.add(group); group.visible = true; light.open(); whole = false; hourLit = env.time; } missions.stop(); if (you.car) exit(true); keys.clear(); mode = 'pick'; paused = false; act = 0; wear(); choose(who.id); $('sSpeech').classList.remove('on'); talk = 0; const b = missions.best; text($('spDelivery'), b.delivery ? `Best: ${fmt(b.delivery)} to spare` : 'No deliveries yet'); text($('spLap'), b.lap ? `Best lap ${fmt(b.lap)}` : 'No laps yet'); show('street-pick'); $('spFree').focus(); }
  function begin(kind) {
    audio.start(); keys.clear(); input.look.x = input.look.y = 0; mode = 'play'; paused = false; stuck = buried = quiet = after = 0; hinted = ''; missions.stop(); wear(); if (kind === 'free') stand(...SPAWN); else setup(kind); show('street'); document.activeElement?.blur?.(); if (kind === 'free') say(any(LINES.hello), 'wave', true);
  }
  /** Put everything where a mission expects it, then start its clock. fresh is false when it is taken up from the pavement. */
  function setup(kind, fresh = true) {
    const d = missions.start(kind); after = 0; if (kind === 'lap') { const c = you.car && !fresh ? you.car : cars[1]; if (you.car && you.car !== c) exit(true); const s = M.street(-516.4, -303); c.place(s.x, s.z, Math.atan2(s.dx, s.dz)); if (you.car !== c) enter(c); cam.yaw = c.yaw; cam.pitch = 0.13; cam.snap = true; say('Fourteen gates. The clock starts when we do.', 'cheer', true); }
    else { if (fresh) { stand(-471.5, -346.5, 2.2); const [x, z, y] = cars[0].home; if (Math.hypot(cars[0].x - x, cars[0].z - z) > 3) cars[0].place(x, z, y); } say('Three kopi to go. Cart first!', 'wave', true); } return d;
  }
  function pause(on, result) {
    if (mode !== 'play') return; paused = on; keys.clear(); const m = missions.run; $('stTitle').textContent = result ? result.title : 'Paused'; $('stResult').hidden = !result; $('stResult').textContent = result?.text || '';
    $('stResume').textContent = result ? 'Keep exploring' : m ? `Back to the ${MISSIONS[m.id].name}` : 'Keep exploring'; $('stRetry').hidden = !m; $('stRetry').textContent = m?.state === 'run' ? `Restart the ${MISSIONS[m.id].name}` : m?.state === 'lost' ? 'Try again' : 'Run it again'; $('stDrop').hidden = !(m?.state === 'run'); $('stDelivery').hidden = m?.state === 'run' || m?.id === 'delivery'; $('stLap').hidden = m?.state === 'run' || m?.id === 'lap';
    show(on ? 'street-pause' : 'street'); if (on) (result && m ? $('stRetry') : $('stResume')).focus(); else { audio.start(); document.activeElement?.blur?.(); if (m && m.state !== 'run') missions.stop(); } // phones cut the sound when you switch apps
  }
  /** Hand the city back exactly as flight left it. */
  function leave() { if (mode === 'off') return; missions.stop(); if (you.car) exit(true); for (const c of cars) c.place(...c.home); drop(); fx.clear(); keys.clear(); input.look.x = input.look.y = 0; mode = 'off'; paused = false; park(); whole = true; outlook.look(null); swap(false); light.close(); $('sSpeech').classList.remove('on'); $('street').setAttribute('aria-hidden', 'true'); audio.street(null); camera.near = FLIGHT_NEAR; }
  const home = () => { leave(); onHome(); };

  for (const p of people) { const b = document.createElement('button'); b.textContent = p.name; b.dataset.id = p.id; b.onclick = () => choose(p.id); $('spWho').append(b); }
  $('spFree').onclick = () => begin('free'); $('spGoDelivery').onclick = () => begin('delivery'); $('spGoLap').onclick = () => begin('lap'); $('spBack').onclick = home; $('sMenu').onclick = () => pause(true); $('stResume').onclick = () => pause(false); $('stRetry').onclick = () => { const id = missions.run?.id; if (id) begin(id); }; $('stDrop').onclick = () => { missions.stop(); pause(false); say('No hurry, then.', 'fly', true); }; $('stDelivery').onclick = () => begin('delivery'); $('stLap').onclick = () => begin('lap'); $('stWho').onclick = open; $('stHome').onclick = home; $('stFree').onclick = () => { pause(false); recover(); };

  // ------------------------------------------------ keys
  const near2 = (p, r) => Math.hypot(p.x - you.x, p.z - you.z) < r, closest = () => cars.filter((c) => near2(c, 3.6)).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))[0];
  /** What E does right now, and what to call it. */
  function offer() {
    if (you.car) return Math.abs(you.car.speed) < 5 ? { label: 'Get out', go: () => { exit(); say(any(LINES.out)); } } : null; if (you.aloft) return null; const c = closest(); if (c) return { label: `Drive the ${c.def.name.toLowerCase()}`, go: () => { enter(c); say(any(LINES.in)); } };
    if (!missions.active && near2(places.cart, 3.4)) return { label: 'Start the Kopi Run', go: () => setup('delivery', false) }; if (!missions.active && near2(lapFlag, 3)) return { label: 'Start the Bay Lap', go: () => setup('lap', false) }; return null;
  }
  const PLAIN = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);
  addEventListener('keydown', (e) => {
    if (mode === 'off' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('select')) return; if (mode === 'pick') { if (e.code === 'Escape' && !e.repeat) home(); return; }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (!(paused && missions.run && missions.run.state !== 'run')) pause(!paused); else pause(false); return; } if (paused) return; if (PLAIN.has(e.code)) { keys.add(e.code); e.preventDefault(); } if (e.repeat) return;
    if (e.code === 'KeyE' || e.code === 'Enter') offer()?.go(); else if (e.code === 'KeyR') recover(); else if (e.code === 'KeyC') { cam.far = (cam.far + 1) % 3; } else if (e.code === 'KeyQ' && you.car) audio.honk(); else if (e.code === 'Space' && !you.car && !you.aloft) { you.vy = 5.4; you.aloft = true; }
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !paused) pause(true); });
  const down = (...c) => (c.some((k) => keys.has(k)) ? 1 : 0);
  /** Forward or back from the left thumb. In a car the stick steers; pushed mostly up or down it drives too, for playing with one thumb. */
  const thumb = (car) => { const { x, y } = input.touch; return car ? Math.sign(y) * clamp((Math.abs(y) - Math.abs(x) * 0.6 - 0.15) * 1.8, 0, 1) : y; };
  /** Top speed on foot. The further the stick, the quicker, up to a run at the rim. */
  const pace = () => { const l = Math.hypot(input.touch.x, input.touch.y); return down('ShiftLeft', 'ShiftRight') ? 6.6 : !l ? 2.2 : l < 0.7 ? 2.2 * Math.min(1, l / 0.45) : lerp(2.2, 6.6, (l - 0.7) / 0.3); };

  // ------------------------------------------------ on foot
  function walk(dt, mx, mz, top) {
    const l = Math.hypot(mx, mz); let gx = 0, gz = 0; if (l > 0.05) { gx = (mx / l) * top; gz = (mz / l) * top; } const k = ease(you.aloft ? 2.5 : l > 0.05 ? 11 : 15, dt); you.vx += (gx - you.vx) * k; you.vz += (gz - you.vz) * k;
    you.x += you.vx * dt; you.z += you.vz * dt;
    for (let i = 0; i < 3; i++) {
      const room = M.at(M.foot, you.x, you.z) - BODY; if (room < 0) { M.slope(M.foot, you.x, you.z, dir); you.x += dir.x * Math.min(0.5, -room); you.z += dir.z * Math.min(0.5, -room); const vn = you.vx * dir.x + you.vz * dir.z; if (vn < 0) { you.vx -= dir.x * vn; you.vz -= dir.z * vn; } }
      const shove = (x, z, r) => { const dx = you.x - x, dz = you.z - z, d = Math.hypot(dx, dz) || 1e-3; if (d < r) { you.x += (dx / d) * (r - d); you.z += (dz / d) * (r - d); const vn = (you.vx * dx + you.vz * dz) / d; if (vn < 0) { you.vx -= (dx / d) * vn; you.vz -= (dz / d) * vn; } } };
      for (const s of solids(you.x, you.z, BODY)) shove(s.x, s.z, s.r + BODY); for (const c of live) if (Math.hypot(c.x - you.x, c.z - you.z) < 4) for (const [x, z] of c.spots()) shove(x, z, 1.02 + BODY * 0.8);
    }
    const g = M.height(you.x, you.z); if (you.aloft) { you.vy -= 15.5 * dt; you.y += you.vy * dt; if (you.y <= g && you.vy < 0) { you.y = g; you.aloft = false; audio.step(1); } } else you.y += (g - you.y) * ease(20, dt);
    you.speed = Math.hypot(you.vx, you.vz); if (l > 0.05) face = null; const want = l > 0.05 ? Math.atan2(mx, mz) : face, d = want === null ? 0 : turnTo(you.yaw, want); you.yaw += d * ease(11, dt); you.turn = clamp(-d, -1, 1); you.pivot = l > 0.05 ? 0 : Math.min(1.1, Math.abs(d) * 4);
  }

  // ------------------------------------------------ camera
  const VIEWS = [[3.35, 6.1], [2.3, 4.9], [6.0, 10.5]]; let cuts = 0; // on foot, driving
  /** Whatever moves by itself near the camera, so the picture can follow it from frame to frame. */
  const movers = () => { const e = camera.position, l = live.map((c, i) => ({ id: `c${i}`, x: c.x, y: c.root.position.y, z: c.z, yaw: c.yaw, half: [1.05, 2.1, 2.55] })); if (!you.car) { const p = doll.root.position; l.push({ id: 'you', x: p.x, y: p.y, z: p.z, yaw: doll.root.rotation.y, half: [0.62, 1.7, 0.62] }); } crowd.folk.forEach((f, i) => { if (f.man.root.visible) l.push({ id: `f${i}`, x: f.x, y: f.man.root.position.y, z: f.z, yaw: f.yaw, half: [0.6, 1.5, 0.6] }); }); for (const o of l) o.far = Math.hypot(o.x - e.x, o.z - e.z); return l.filter((o) => o.far < 110).sort((a, b) => a.far - b.far); };
  function follow(dt) {
    const car = you.car, L = input.look, m = input.mouse.take(dt), tall = clamp(1 - camera.aspect, 0, 0.55); // tall: an upright phone sees little to either side, so stand back, open the lens and keep whoever it is near the middle
    L.x -= m.x * 0.0025; L.y += m.y * 0.0025; if (Math.abs(L.x) + Math.abs(L.y) > 1e-5) { cam.yaw += L.x; cam.pitch = clamp(cam.pitch + L.y * 0.8, -0.32, 1.1); L.x = L.y = 0; cam.rest = 0; if (m.x && !car) face = cam.yaw; } else if (!L.drag) cam.rest += dt;
    const v = car ? car.speed : you.speed; if (cam.rest > (car ? 0.9 : input.mouse.still < 5 ? 5 : 1.6) && Math.abs(v) > 0.6) { const back = car && v < -1.2, goal = car ? car.yaw + (back ? Math.PI : 0) : you.yaw, d = turnTo(cam.yaw, goal), rate = car ? 3.4 : 1.35 * Math.abs(Math.sin(d)) + 0.1; if (!(car && back)) cam.yaw += d * ease(rate, dt); cam.pitch += ((car ? 0.13 : 0.10) - cam.pitch) * ease(1.6, dt); }
    const f = V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)), want = VIEWS[cam.far][car ? 1 : 0] * (1 + tall * 0.6) + (car ? clamp(Math.abs(v) - 8, 0, 20) * 0.09 : 0), tx = car ? car.x : you.x, tz = car ? car.z : you.z, ty = (car ? car.y + 1.25 : you.y + 1.42), side = car ? 0 : 0.42 * (1 - tall), sx = -Math.cos(cam.yaw) * side, sz = Math.sin(cam.yaw) * side;
    let room = want; for (let d = 0.4; d <= want; d += 0.3) { const x = tx + sx - f.x * d, y = ty - f.y * d, z = tz + sz - f.z * d; if (M.within(x, z) && M.at(M.bld, x, z) < 0.34 && y < M.at(M.roof, x, z) + 1) { room = Math.max(car ? 2.5 : 1.1, d - 0.35); break; } } cam.dist = cam.snap ? room : room < cam.dist ? lerp(cam.dist, room, ease(18, dt)) : lerp(cam.dist, room, ease(3.2, dt));
    doll.root.visible = !!car || cam.dist > 1.35; // backed against a wall, look past whoever is walking instead of into their fur
    const aim = V3(tx + sx, ty, tz + sz); if (cam.snap) look.copy(aim); else look.lerp(aim, ease(car ? 24 : 16, dt)); eye.copy(look).addScaledVector(f, -cam.dist); const floor = M.within(eye.x, eye.z) ? Math.max(M.at(M.shore, eye.x, eye.z) < 0 && M.at(M.lift, eye.x, eye.z) < 0 ? 0.5 : M.height(eye.x, eye.z) + 0.35, 0.5) : 0.6; eye.y = Math.max(eye.y, floor);
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(look.x, look.y + (car ? 0.25 : 0.1), look.z); const fov = tall * 26 + (car ? 56 + clamp(Math.abs(v) - 8, 0, 20) * 0.75 : 55 + clamp(you.speed - 3.2, 0, 4) * 1.1); camera.fov = cam.snap ? fov : lerp(camera.fov, fov, ease(4, dt)); camera.near = 0.2; if (cam.snap) cuts++; cam.snap = false;
  }
  const PICK = { eye: V3(-420.8, DECK + 1.5, -381.7), x: -423.05, z: -378.1 };
  function portrait() { const e = PICK.eye, side = innerHeight <= 480 && innerWidth > innerHeight, narrow = !side && (innerWidth < innerHeight || innerWidth < 760), a = side ? Math.atan2(PICK.z - e.z, PICK.x - e.x) - Math.atan(0.6 * Math.tan(0.375) * camera.aspect) : narrow ? 2.12 : 2.09; // side: a phone on its side, where the panel takes the left and whoever it is stands on the right
    camera.position.copy(e); camera.up.set(0, 1, 0); camera.lookAt(e.x + Math.cos(a) * 10, e.y + (narrow ? -2.9 : -0.35), e.z + Math.sin(a) * 10); camera.fov = narrow ? 52 : 43; camera.near = 0.2; }

  // ------------------------------------------------ heads-up display
  const map = $('sMap').getContext('2d'), plan = document.createElement('canvas'); plan.width = M.W; plan.height = M.H; { const g = plan.getContext('2d'), d = g.createImageData(M.W, M.H); for (let k = 0; k < M.W * M.H; k++) { const c = M.bld[k] < 0 ? [58, 64, 67] : M.shore[k] < 0 && M.lift[k] < -1 ? [31, 62, 80] : M.road[k] < 0 ? [146, 151, 152] : M.lift[k] > -3.3 ? [78, 80, 78] : M.play[k] < 0 ? [40, 45, 47] : [70, 75, 76]; d.data.set([c[0], c[1], c[2], 255], k * 4); } g.putImageData(d, 0, 0); }
  const dot = (x, z, r, fill, line = '#0c2350') => { map.fillStyle = fill; map.strokeStyle = line; map.lineWidth = r * 0.4; map.beginPath(); map.arc((x - AREA.x) / CELL, (z - AREA.z) / CELL, r, 0, 7); map.fill(); map.stroke(); };
  function drawMap(goal) { const W = 560, H = 344, k = you.car ? 0.95 : 1.3, px = (you.x - AREA.x) / CELL, pz = (you.z - AREA.z) / CELL; map.setTransform(1, 0, 0, 1, 0, 0); map.fillStyle = 'rgb(31,62,80)'; map.fillRect(0, 0, W, H); map.translate(W / 2, H * 0.60); map.rotate(cam.yaw + Math.PI); map.scale(k, k); map.translate(-px, -pz); map.drawImage(plan, 0, 0); for (const c of cars) if (c !== you.car) dot(c.x, c.z, 6, '#7fb2e6', '#14181a'); if (!missions.active) { dot(places.cart.x, places.cart.z, 9, '#f3c831', '#14181a'); dot(lapFlag.x, lapFlag.z, 9, '#fff', '#14181a'); } if (goal) { map.strokeStyle = '#f3c831'; map.lineWidth = 7; map.setLineDash([]); map.beginPath(); map.moveTo(px, pz); map.lineTo((goal.x - AREA.x) / CELL, (goal.z - AREA.z) / CELL); map.stroke(); map.setLineDash([]); dot(goal.x, goal.z, 13, '#f3c831', '#14181a'); }
    map.setTransform(1, 0, 0, 1, W / 2, H * 0.60); map.rotate(cam.yaw - (you.car ? you.car.yaw : you.yaw)); map.fillStyle = '#fff'; map.strokeStyle = '#14181a'; map.lineWidth = 3; map.beginPath(); map.moveTo(0, -17); map.lineTo(12, 13); map.lineTo(0, 6); map.lineTo(-12, 13); map.closePath(); map.fill(); map.stroke(); }
  const p3 = V3(), pointer = $('sPoint'), told = new Set(); // told: what the thumbs have had explained; the labels on the buttons do the rest
  function hud(dt) {
    const goal = missions.target?.now, run = missions.run; if (goal) { p3.set(goal.x, M.height(goal.x, goal.z) + 2.6, goal.z); const d = Math.hypot(goal.x - you.x, goal.z - you.z), behind = p3.clone().sub(camera.position).dot(camera.getWorldDirection(look.clone())) < 0; p3.project(camera); let x = p3.x, y = p3.y; if (behind) { x = -x; y = -y; const m = Math.max(Math.abs(x), Math.abs(y), 0.01); x /= m; y /= m; } const m = Math.max(Math.abs(x) / 0.84, Math.abs(y) / (y < 0 && input.touch.on ? 0.3 : 0.62)), off = behind || m > 1, k = off ? Math.max(m, 0.01) : 1; pointer.style.display = 'block'; pointer.style.transform = `translate(${((x / k * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-y / k * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`; pointer.firstElementChild.style.transform = `rotate(${off ? Math.atan2(x, y) : Math.PI}rad)`; text(pointer.lastElementChild, `${Math.round(d / 5) * 5} m`); } else pointer.style.display = 'none';
    const o = offer(), tip = nudge || (you.car && !o && Math.abs(you.car.speed) >= 5 ? '' : o?.label || ''); $('sPrompt').classList.toggle('on', !!tip); if (tip) { $('sPrompt').dataset.key = nudge ? 'KeyR' : 'KeyE'; text($('sPrompt').firstElementChild, nudge ? 'R' : 'E'); text($('sPrompt').lastElementChild, tip); }
    if ((hudT -= dt) > 0) return; hudT = 0.1; const s = M.street(you.x, you.z), here = s.d < s.w / 2 + 9 ? s.name : M.at(M.lift, you.x, you.z) > 0 ? (you.z < -300 ? 'Merlion Park' : 'Marina Bay promenade') : you.x < -745 && you.x > -800 && you.z > -160 && you.z < 90 ? 'Raffles Place' : SPOTS.find(([, x, z, r]) => Math.hypot(you.x - x, you.z - z) < r)?.[0] || place; if (here) place = here; text($('sPlace'), place);
    $('sSpeed').hidden = !you.car; if (you.car) text($('sSpeed').firstElementChild, String(Math.round(Math.abs(you.car.speed) * 3.6)));
    if (run && run.state === 'run') { const d = MISSIONS[run.id], lap = run.id === 'lap'; text($('sMain'), lap ? `Checkpoint ${run.step + 1} of ${missions.total}` : missions.target.now.task); text($('sSub'), lap ? (you.car ? (run.started ? `Lap time ${fmt(run.clock)}` : 'Pull away to start the clock') : 'Get back in a car') : run.step ? `Cup ${run.step} of 3, on foot or by car` : 'Walk up to the cart'); $('sClock').hidden = false; text($('sClock'), fmt(Math.max(0, run.left))); $('sClock').classList.toggle('low', run.left < 15); $('sBar').hidden = false; $('sBar').firstElementChild.style.width = `${(run.step / missions.total) * 100}%`; }
    else { text($('sMain'), 'Free roam'); text($('sSub'), you.car ? 'Follow any street you like' : 'Kopi cart: deliveries. Chequered flag: laps'); $('sClock').hidden = $('sBar').hidden = true; }
    const kind = you.car ? 'car' : 'foot', thumbs = input.touch.on; text($('sKeys'), HINTS[kind][thumbs ? 1 : 0]); if (kind !== hinted) { hinted = kind; hint = thumbs && told.has(kind) ? 0 : 9; if (thumbs) told.add(kind); $('touch').dataset.kit = kind; } hint -= 0.1; $('sKeys').classList.toggle('on', hint > 0); drawMap(goal);
  }

  // ------------------------------------------------ one frame
  /** Inside a wall, or in a pocket no street leads to: nowhere within a metre joins the rest of the quarter. */
  const astray = (F, reach) => M.at(F, you.x, you.z) < 0 || ![-1, 0, 1].some((a) => [-1, 0, 1].some((b) => reach(you.x + a, you.z + b)));
  function marks3(t) {
    const run = missions.run, goal = missions.target, lap = run?.id === 'lap'; marker.visible = (!!goal && !lap) || (!run && mode === 'play'); if (marker.visible) { const p = goal ? goal.now : places.cart, r = goal ? (run.step ? 2.2 : 1.5) : 2.6; marker.position.set(p.x, M.height(p.x, p.z), p.z); column.scale.set(r, goal ? 5.5 : 1.1, r); disc.scale.setScalar(r * (1 + 0.04 * Math.sin(t * 4))); arrow.position.y = 3.6 + Math.sin(t * 3) * 0.18; arrow.rotation.y = t * 1.5; arrow.visible = !!goal; }
    gates.forEach((g, i) => { const p = lap && goal && (i ? goal.next : goal.now); g.visible = !!p; if (!p) return; const s = M.street(p.x, p.z), r = s.w / 2 + 0.7; g.position.set(s.x, 0.05, s.z); g.rotation.y = Math.atan2(s.dx, s.dz); g.scale.setScalar(r); }); flags.userData.wave(t);
  }
  let range = 1;
  function update(dt, t) {
    time = t; if (mode === 'off') return; if (!paused) places.update(t); quiet -= dt; if (talk > 0 && (talk -= dt) <= 0) $('sSpeech').classList.remove('on');
    if (mode === 'pick') { doll.root.position.set(PICK.x, DECK, PICK.z); doll.root.rotation.set(0, Math.atan2(PICK.eye.x - PICK.x, PICK.eye.z - PICK.z), 0); act -= dt; doll.update(t, dt, { stand: true }); gait.pose(doll, t, dt, { speed: 0, acting: true }); focus.copy(doll.root.position); traffic.update(dt, t, []); crowd.update(dt, t, { x: 0, z: 0 }, null, camera.position); for (const c of cars) c.settle(M, dt); marks3(t); marker.visible = false; portrait(); fx.update(dt, t, { eye: camera.position, camera, threats: [] }); audio.street(null); furWind.value = lerp(furWind.value, 0.14, 0.08); SNOW.uSnowInv.value.copy(doll.root.matrixWorld).invert(); return; }
    if (paused) { audio.street(null); return; }
    const car = you.car, up = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') || thumb(car), right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') || input.touch.x, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    if (car) { const inp = { gas: up, turn: right, hand: !!down('Space') }; let hit = 0; for (let i = 0; i < n; i++) { car.step(h, inp, world); hit = Math.max(hit, car.hit); } you.x = car.x; you.z = car.z; you.yaw = car.yaw; you.speed = Math.abs(car.speed); if (hit > 4.5) { audio.crash(Math.min(0.5, hit * 0.03)); if (hit > 8) say(any(LINES.bump), 'hold'); } stuck = Math.abs(up) > 0.3 && you.speed < 0.7 ? stuck + dt : Math.max(0, stuck - dt * 3); }
    else { const f = [Math.sin(cam.yaw), Math.cos(cam.yaw)], mx = f[0] * up - f[1] * right, mz = f[1] * up + f[0] * right; const ox = you.x, oz = you.z; for (let i = 0; i < n; i++) walk(h, mx, mz, pace()); stuck = Math.hypot(up, right) > 0.2 && Math.hypot(you.x - ox, you.z - oz) < dt * 0.35 ? stuck + dt : Math.max(0, stuck - dt * 3); if (M.at(M.foot, you.x, you.z) > 0.9 && !you.aloft && canWalk(you.x, you.z)) safe = [you.x, you.z]; }
    const lost = !Number.isFinite(you.x + you.z + you.y) || astray(car ? M.wheel : M.foot, car ? canDrive : canWalk); buried = lost ? buried + dt : 0; if (buried > 0.5) { if (!Number.isFinite(you.x + you.z)) { you.x = safe[0]; you.z = safe[1]; if (car) car.place(safe[0], safe[1], 0); } recover(); } nudge = stuck > 1.8 ? 'Stuck? Back to the street' : '';
    traffic.update(dt, t, [{ x: you.x, z: you.z, r: car ? 1.4 : 0.7 }, ...cars.filter((c) => c !== car).map((c) => ({ x: c.x, z: c.z, r: 0.95 }))]); crowd.update(dt, t, you, car, camera.position); if (crowd.shouts && car) say(any(LINES.hop), 'hold'); for (const c of cars) { if (c !== car && Math.hypot(c.vx, c.vz) > 0.02) c.step(dt, {}, world); c.settle(M, dt); }
    if ((tidy -= dt) < 0) { tidy = 1; waterfront = QUAY.some((a, i) => i && segment(camera.position.x, camera.position.z, QUAY[i - 1], a).d < 75); for (const c of cars) if (c !== car && Math.hypot(c.x - c.home[0], c.z - c.home[1]) > 6 && Math.hypot(c.x - you.x, c.z - you.z) > 70 && !live.some((q) => q !== c && Math.hypot(q.x - c.home[0], q.z - c.home[1]) < 5) && Math.hypot(you.x - c.home[0], you.z - c.home[1]) > 30) c.place(...c.home); } // a car left in the road goes back to its bay once you are well away

    const ev = missions.update(dt, { x: you.x, z: you.z, speed: you.speed, driving: !!car }), run = missions.run; if (ev === 'step') { audio.chime(run.step); if (run.id === 'delivery') { say(DELIVERY.stops[run.step - 1].done, 'cheer', true); crowd.cheer(run.step - 2); } }
    else if (ev) { after = 1.9; if (ev === 'won') { audio.bell(); say(run.id === 'lap' ? 'Round the bay and home again!' : DELIVERY.stops[3].done, 'cheer', true); if (run.id === 'delivery') crowd.cheer(2); } else say(any(LINES.lost), 'hold', true); }
    if (after > 0 && (after -= dt) <= 0 && run) { const lap = run.id === 'lap', best = missions.best[run.id]; pause(true, run.state === 'won' ? { title: run.medal, text: lap ? `Lap time ${fmt(run.clock)}${run.record ? ', a new best' : best < run.clock ? `. Your best is ${fmt(best)}` : ''}.` : `All three delivered with ${fmt(run.left)} to spare${run.record ? ', a new best' : ''}.` } : { title: 'Out of time', text: lap ? `You reached ${run.step} of ${missions.total} checkpoints. Brake before the corners and keep left.` : `${Math.max(0, run.step - 1)} of 3 kopi delivered. A car makes the trip to Raffles Place much quicker.` }); }

    act -= dt; doll.update(t, dt, { talking: talk > 0.6 }); const bob = gait.pose(doll, t, dt, { speed: Math.max(you.speed, you.pivot), aloft: you.aloft, seated: !!car, steer: car?.steer || 0, turn: you.turn, acting: act > 0 && !car }); if (!car) { doll.root.position.set(you.x, you.y + bob, you.z); doll.root.rotation.set(0, you.yaw, 0); if (gait.step) audio.step(you.speed > 4 ? 0.9 : 0.5); }
    audio.street(car ? { speed: you.speed, top: car.def.top, gas: Math.abs(up), slip: car.slip } : null); furWind.value = lerp(furWind.value, clamp(you.speed / (car ? 26 : 9), 0.12, 0.9), 0.08); focus.set(you.x, you.y, you.z); doll.root.updateWorldMatrix(true, false); SNOW.uSnowInv.value.copy(doll.root.matrixWorld).invert(); marks3(t); follow(dt); hud(dt); fx.update(dt, t, { eye: camera.position, camera, car, hand: !!down('Space'), threats: [{ x: you.x, z: you.z, r: car ? 7.5 : 3.4 }, ...traffic.list.map((c) => ({ x: c.x, z: c.z, r: 3.6 }))] });
  }
  // Choose the visible blocks before computing the shared world transforms.
  const prepareView = (refineLight) => {
    places.cull(camera.position, range);
    for (const c of live) c.trim(camera.position, range);
    if (env.time !== hourLit) { hourLit = env.time; light.retake(); }
    light.update(camera.position, refineLight);
    if (!whole) outlook.look(camera.position.x, camera.position.z);
  };
  const prepareProbe = () => {
    places.flora.view(camera, true, range);
    return [fx.group, crowd.group, doll.root, marker, ...live.map(c => c.root), ...gates];
  };
  /** Refresh what paint and glass reflect, a face at a time, whenever the surroundings have changed enough. */
  const reflect = (now) => {
    if (mode === 'off' && !now) return;
    const at = now ? PICK.eye : mode === 'play' ? you : camera.position;
    probe.update(at.x, (mode === 'play' ? you.y : DECK) + 1.7, at.z, prepareProbe, now);
    places.flora.view(camera, false, range);
  };
  /** Draw everybody once behind the loading screen, so nothing hitches later. */
  const dressRehearsal = (draw) => { group.visible = true; light.open(); reflect(true); const was = mode; mode = 'pick'; for (const p of people) { drop(); who = p; doll = dolls[p.id]; wear(); update(0.016, 0); draw(p); } drop(); mode = was; who = people.find((p) => p.id === store.get('stroller', 'captain')) || people[0]; doll = dolls[who.id]; park(); light.close(); camera.near = FLIGHT_NEAR; };
  return { effects: fx, setRange(k) { range = k; }, prepareView, reflect, light, outlook, lookouts, movers, get cuts() { return cuts; }, probe, open, begin, leave, pause, update, choose, recover, enter, exit, group, focus, ground: ground.group, people, dolls, dressRehearsal, get mode() { return mode; }, get paused() { return paused; }, get portrait() { return mode === 'pick' ? Math.hypot(PICK.eye.x - PICK.x, PICK.eye.z - PICK.z) : 0; }, get waterfront() { return mode === 'pick' || waterfront; }, get who() { return who; }, you, cam, cars, traffic, crowd, missions, places, M, world, keys, canWalk, canDrive, lapFlag, roads: ROADS, stats: { ...places.stats, ...ground.stats, hidden: stash.reduce((s, q) => s + q.ids.length, 0) }, setup, offer, get astray() { return astray(you.car ? M.wheel : M.foot, you.car ? canDrive : canWalk); } };
}
