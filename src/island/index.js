import * as THREE from 'three';
import { U } from '../env.js';
import { CORE, field } from '../world.js';
import { facadeMaterial, COLOURS } from '../city.js';
import { snowify } from '../snow.js';
import { createTrains } from './trains.js';
import { createCars } from './cars.js';
import { createAirport, groundwork } from './apron.js';
import { createTurf } from './turf.js';
import { createGreenery } from './greenery.js';
import { createAirliners } from './airliners.js';
import MapWorker from './worker.js?worker&inline';
import { siteHeight } from './buonaVistaSite.js';
import { vistaMaterial } from './buonaVistaMaterial.js';
import { sectorWalks } from './scenery/sites.js';
import { linkEstates, locateFlightSites as pilotSites } from './scenery/estates.js';
import { districtLots, linkDistricts } from './scenery/districts.js';
import { streamEstates } from './scenery/stream.js';
export function locateFlightSites(buildings) {
  return { ...pilotSites(buildings), districts: districtLots(buildings) };
}

// The rest of Singapore, fetched a piece at a time while somebody flies over it. The files are in public/island (tools/bake_island.py),
// beside the game; without them, or straight from a file on disk, the game goes on with the map it carries.
const CELLS = 16; // squares along a sector in the picture that says what is loaded
const AHEAD = 8, BESIDE = 3, SLOTS = [24, 14]; // seconds of flight to look ahead; requests at once; sectors kept: on a computer, on a phone or tablet
const REACH = [3700, 2500], FAR_REACH = 11500, KEEP = 1.3; // metres from which sectors and far cells are fetched, and how much further off they are let go
const AIR = [9000, 6500]; // metres from an airport's middle, past its own size, at which it is fetched
const TREES = [560, 3000], GREEN = [1100, 520], CLOSE = [230, 110], PATIENCE = 1.2; // metres to which trees are drawn in full and at all; the same round Changi, where they have leaves, and to which they have all of them; seconds before saying that the map is late

const gap = (x, z, x0, z0, s) => Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s)); // from a point to a square
const attributes = (o, spec) => { const g = new THREE.BufferGeometry(); for (const [name, key, size, unit] of spec) g.setAttribute(name, new THREE.BufferAttribute(o[key], size, !!unit)); g.setIndex(new THREE.BufferAttribute(o.x, 1)); const [a, b, c, d, e, f] = o.box; g.boundingBox = new THREE.Box3(new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; };
const WALLS = [['position', 'p', 3], ['normal', 'n8', 4, 1], ['color', 'c', 4, 1], ['aInfo', 'i', 4], ['aWall', 'w', 2]], DECK = [['position', 'p', 3], ['normal', 'n8', 4, 1], ['aLane', 'l', 2]], TRACK = [['position', 'p', 3], ['normal', 'n8', 4, 1], ['aTone', 'c', 4, 1], ['aAt', 't', 2]], YARD = [...TRACK, ['aStuff', 'w', 4]], PAINT = [['position', 'p', 3], ['aSide', 's', 4], ['aTone', 'c', 4, 1]];

/** Concrete, ballast and steel. aTone is a colour and how much it glows after dark; aAt is where on the track a point lies, in metres across and along. */
function trackMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTone; attribute vec2 aAt; varying vec4 vTone; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone=aTone; vAt=aAt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTone; varying vec2 vAt; uniform float uNight; float gRail;').replace('#include <color_fragment>', /* glsl */`
      { diffuseColor.rgb=vTone.rgb; gRail=0.; float a=abs(vAt.x); if(a<9.){ // plinths, sleepers and two rails, fading to their average with distance
          float w=max(fwidth(vAt.x),.004), l=max(fwidth(vAt.y),.004); float bed=(1.-smoothstep(1.05-w,1.05+w,a)); diffuseColor.rgb*=mix(1.,mix(1.32,1.55,step(fract(vAt.y/.7),.42)*(1.-clamp(l*2.4-.3,0.,1.))),bed);
          gRail=(1.-smoothstep(.038,.038+w,abs(a-.7175)))*min(1.,.09/w); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.40,.38),gRail); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.32,gRail);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.86,.62)*vTone.a*uNight*.9;');
  }; return m;
}

/** say(line): something for the captain to remark on. warm(object): gets its materials ready before it is first seen. small: a phone or tablet. */
export function createIsland({ renderer, ground, city, trees, roads, glints, small = false, say = () => {}, warm = () => {} }) {
  const base = new URL('island/', document.baseURI), slots = SLOTS[+small], reach = REACH[+small], group = new THREE.Group(), track = trackMaterial(), beam = new THREE.MeshStandardMaterial({ color: '#a9a59c', roughness: 0.9 }), unit = new THREE.BoxGeometry(1, 1, 1); group.visible = false; group.matrixAutoUpdate = false;
  let state = 'shut', index = null, worker = null, asked = 0, sectors = [], cells = [], grid = null, where = null, trains = null, cars = null, rail = null, chart = null, routes = null, airports = [], airliners = null, models = null, clock = Math.random() * 1800, late = 0, told = false, next = 0, reopen = 0, turn = 0;
  const waiting = new Map(), chores = [], free = [], fading = new Set(), hidden = [], log = { requests: 0, bytes: 0, failed: 0, dropped: 0, ms: [] }; // log: for measuring
  const dressed = new Set();
  const options = new URLSearchParams(location.search), stage = options.get('scenery');
  const skip = new Set(options.getAll('skipScenery'));
  let sceneryMaterial, green_ = null, turf = null, field_ = null, yard = null; // yard: what the ground round Changi is drawn with

  // ---------------------------------------------------------------- the worker
  const ask = (job, then, move = []) => { const id = ++asked; worker.postMessage({ id, ...job }, move); waiting.set(id, then); return id; }, drop = (id) => { waiting.delete(id); worker.postMessage({ do: 'drop', id }); };
  const answer = ({ data: { id, out, error, ms } }) => { const then = waiting.get(id); if (!then) { out?.map?.close(); return; } waiting.delete(id); if (out && !out.tile) log.ms.push(Math.round(ms)); then(error, out); };
  const url = (name, tag) => new URL(`${name}?${tag}`, base).href, picture = async (name) => { const [size, tag] = index.files[name], r = await fetch(url(name, tag)); if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`); log.requests++; log.bytes += size; return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };

  /** Fetches the list of what there is, and what is needed everywhere: the distance and the railway. Safe to call again; it only tries what has not worked yet. */
  async function start() {
    if (state !== 'shut') return; if (!/^http/.test(location.protocol)) { state = 'none'; return; } state = 'opening';
    try {
      const r = await fetch(new URL('index.json', base), { cache: 'no-cache', signal: AbortSignal.timeout?.(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); index = await r.json(); if (index.v !== 1) throw new Error('made for another version of the game'); worker ||= new MapWorker(); log.requests++; log.bytes += JSON.stringify(index).length;
    } catch (e) { console.warn('The map of the island did not load:', e.message); state = 'shut'; reopen = performance.now() + 20000; log.failed++; return; }
    const [x, z, size, cols, rows, past] = index.grid; grid = { x, z, size, cols, rows, past }; worker.onmessage = answer; worker.postMessage({ do: 'start', grid: index.grid, cell: index.cell, colours: COLOURS });
    where = new THREE.DataTexture(new Uint8Array(cols * rows * CELLS * CELLS * 2), cols * CELLS, rows * CELLS, THREE.RGFormat); where.minFilter = where.magFilter = THREE.LinearFilter; where.needsUpdate = true; ground.open(index.grid, slots, where); for (let i = slots; i--;) free.push(i);
    sectors = new Array(cols * rows).fill(null); for (const [c, r, bytes, tag] of index.sectors) sectors[r * cols + c] = { c, r, x: x + c * size, z: z + r * size, bytes, tag, state: 'idle', tries: 0, again: 0, fade: 0, meshes: [], trees: [], isLand, top, core: x + c * size >= CORE.x && x + (c + 1) * size <= CORE.x + CORE.w && z + r * size >= CORE.z && z + (r + 1) * size <= CORE.z + CORE.h };
    for (const o of sectors) if (o) {
      const walks = sectorWalks(o.x, o.z, size);
      if (walks.length) o.walks = walks;
    }
    // Each base building belongs to exactly one near sector. Only send the
    // small list of matching outlines to the worker when this sector is wanted.
    for (const lot of city.lots) {
      const [px, pz] = lot.at;
      const o = sectors[Math.floor((pz - z) / size) * cols + Math.floor((px - x) / size)];
      if (o) (o.lots ||= []).push(lot);
    }
    const S = size * index.cell; cells = index.cells.map(([c, r, bytes, tag]) => ({ c, r, x: x + c * S, z: z + r * S, size: S, bytes, tag, state: 'idle', tries: 0, again: 0, meshes: [], far: true }));
    linkEstates(sectors.filter(Boolean), cells, city.blocks);
    linkDistricts(sectors.filter(Boolean), cells, city.districts, index.cell, stage, skip);
    airports = (index.air || []).map(([name, mx, mz, r, bytes, tag]) => ({ name, x: mx, z: mz, r, bytes, tag, state: 'idle', tries: 0, again: 0, field: null }));
    const at = (px, pz) => { const c = Math.floor((px - x) / size), r = Math.floor((pz - z) / size), s = c >= 0 && r >= 0 && c < cols && r < rows ? sectors[r * cols + c] : null; return s?.shore ? s : null; }; field.sector = at;
    cars = createCars({ small }); group.add(cars.group); state = 'open'; region(); railway();
  }
  async function region() {
    try {
      const [whole, north, wide] = await Promise.all(['overview.webp', 'north.webp', 'horizon.webp'].map(picture));
      const overview = await new Promise((resolve, reject) => {
        ask({ do: 'overview', whole, w: field.fw, h: field.fh },
          (error, out) => error ? reject(new Error(error)) : resolve(out), [whole]);
      });
      ground.distance(overview, index.far, north, wide, index.wide);
      chart = overview.map;
    } catch (e) { console.warn('The distance stays as it was:', e.message); log.failed++; setTimeout(region, 30000); }
  }
  function railway(tries = 0) {
    const [bytes, tag] = index.files['rail.bin']; log.requests++;
    ask({ do: 'rail', url: url('rail.bin', tag) }, (error, out) => {
      if (error) { console.warn('The railway did not load:', error); log.failed++; setTimeout(() => railway(tries + 1), Math.min(60, 4 * 2 ** tries) * 1000); return; } log.bytes += bytes;
      rail = out; trains = createTrains(out); group.add(trains.group); city.hide(out.hide, group.visible); chores.push(() => { trees.thin(out.strip); trees.hide(group.visible); }); routes = new Map(); for (const r of out.runs) { const p = routes.get(r.line) || routes.set(r.line, new Path2D()).get(r.line); for (let i = 0; i < r.p.length; i += 3) i ? p.lineTo(r.p[i], r.p[i + 1]) : p.moveTo(r.p[i], r.p[i + 1]); }
      for (const c of out.chunks) chores.push(() => { const o = []; if (c.track) o.push(new THREE.Mesh(attributes(c.track, TRACK), track)); if (c.hall) o.push(new THREE.Mesh(attributes(c.hall, WALLS), facadeMaterial())); if (c.piers.length) { const m = new THREE.InstancedMesh(unit, beam, 0); m.instanceMatrix = new THREE.InstancedBufferAttribute(c.piers, 16); m.count = c.piers.length / 16; m.computeBoundingSphere(); o.push(m); } for (const m of o) { solid(m); m.userData.mid = [c.x, c.z]; m.userData.rail = true; } c.meshes = o; });
      chores.push(() => { snowify(group); warm(group); });
    });
  }
  /** What the plane finds in a sector that is loaded: land or water, and the height of the roofs. */
  function isLand(x, z) { const k = 512 / (grid.size + 2 * grid.past); return this.shore[(((z - this.z + grid.past) * k) | 0) * 512 + (((x - this.x + grid.past) * k) | 0)] > 128; }
  function top(x, z, altitude) {
    const y = this.roofs[(((z - this.z) / 5) | 0) * 512 + (((x - this.x) / 5) | 0)] / 10;
    return this.patches ? Math.max(y, siteHeight(this.patches, x, z, altitude)) : y;
  }
  const solid = (m) => { m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); return m; }, shed = (o) => { for (const m of o.meshes) { group.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); } o.meshes = []; if (o.trees) { for (const t of o.trees) for (const m of t.all) { group.remove(m); m.dispose(); } o.trees = []; } };

  const mid = (o, m) => {
    const s = m.geometry.boundingSphere.center;
    m.userData.mid = [s.x, s.z];
    o.meshes.push(solid(m));
  };
  function mount(o, parts) {
    sceneryMaterial ||= vistaMaterial();
    for (const part of parts) {
      const g = attributes(part, [...TRACK, ['aStuff', 'w', 4]]);
      const m = new THREE.Mesh(g, sceneryMaterial);
      m.name = part.name;
      m.userData.range = part.range * (small ? 0.7 : 1);
      m.userData.dry = !!part.range;
      m.visible = !part.range; // sift enables the close-up geometry on the next distance check
      snowify(m);
      mid(o, m);
    }
  }
  const estates = streamEstates({ ask, drop, chores, city, group, dressed, mount, shed, limit: small ? 3 : 4 });

  // ---------------------------------------------------------------- pieces coming and going
  const trouble = (o, error) => { o.state = 'failed'; o.tries++; o.again = performance.now() + Math.min(60, 2.5 * 2 ** o.tries) * 1000; log.failed++; if (!o.far && !told && group.visible) { told = true; say('No chart for this bit. We fly by eye until it turns up.'); } if (o.tries === 1) console.warn(`Map ${o.far ? 'cell' : 'sector'} ${o.c},${o.r} did not load (${error}). Trying again.`); };
  function fetchPiece(o) {
    o.state = 'loading'; log.requests++;
    const job = o.far ? { do: 'cell', url: url(`far/${o.c}_${o.r}.bin`, o.tag) } : { do: 'sector', most: small ? 4500 : 9000, url: url(`s/${String(o.c).padStart(2, '0')}_${String(o.r).padStart(2, '0')}.bin`, o.tag) };
    if (o.estate) { job.estate = o.estate; job.light = small; }
    const field = !o.far && airports.find((a) => a.name === 'changi' && gap(a.x, a.z, o.x, o.z, grid.size) < a.r); if (field) { job.air = url(`air/${field.name}.bin`, field.tag); job.light = small; field_ = field; }
    if (o.lots || o.walks) { job.lots = o.lots || []; job.walks = o.walks; job.light = small; }
    o.id = ask({ ...job, c: o.c, r: o.r }, (error, out) => {
      if (error) { trouble(o, error); return; } log.bytes += o.bytes; o.tries = 0; o.state = 'building'; const mine = (o.job = {}), chore = (f) => chores.push(() => { if (o.job === mine) f(); });
      const wall = w => {
        const m = new THREE.Mesh(attributes(w, WALLS), facadeMaterial());
        mid(o, m);
        return m;
      };
      for (const w of out.walls) if (!w.slot && !w.slots) chore(() => wall(w));
      const bases = () => {
        const groups = new Map();
        for (const w of out.walls) {
          if (w.slot) groups.set(w.slot, { mesh: wall(w), rings: w.rings });
          if (w.slots) {
            const mesh = wall(w);
            for (const [id, { spans, rings }] of w.slots)
              groups.set(id, { mesh, rings, spans: w.backup ? null : spans });
          }
        }
        estates.arrive(o, groups, out.plan);
      };
      if (o.far) {
        chore(() => { if (o.estate) bases(); o.state = 'ready'; });
        return;
      }
      o.layer = free.pop(); chore(() => ground.put(o.layer, out.road, null));
      chores.push(() => {
        // A turn can evict the sector after decoding but before its first upload.
        if (o.job !== mine) { out.map.close(); return; }
        ground.put(o.layer, null, out.kind); o.shore = out.shore; o.roofs = out.top; o.map = out.map; fading.add(o);
        // Fixed western landmarks share two sectors with moving detail.
        // Always retain their masks and patches when rebuilding a tile grid.
        if (out.scenery) {
          mount(o, out.scenery.meshes);
          o.patches = out.scenery.patches;
          o.replaced = out.scenery.replaced;
          if (out.plan) o.fixed = { patches: o.patches, replaced: o.replaced };
          dressed.add(o);
          if (group.visible) city.hide(o.replaced);
        }
        if (out.plan) bases();
      });
      for (const c of out.field || []) chore(() => {
        yard ||= groundwork(renderer.capabilities.reversedDepthBuffer, !small);
        for (const [part, spec, mat, range] of [[c.works, YARD, yard.works, 2400], [c.greens, YARD, yard.works, 1000], [c.marks, PAINT, yard.ink, 1700]]) if (part) { const m = new THREE.Mesh(attributes(part, spec), mat); mid(o, m); m.userData.mid = [c.x, c.z]; m.userData.range = range * (small ? 0.6 : 1); m.userData.dry = true; m.visible = false; if (mat === yard.ink) { m.castShadow = false; m.renderOrder = 1; } else snowify(m, { amount: 0.8 }); }
      });
      if (out.deck) chore(() => { const g = attributes(out.deck, DECK), m = new THREE.Mesh(g, roads.deck); m.userData.dry = true; mid(o, m); });
      if (!o.core) for (let i = 0; i < out.trees.length; i += 5) chore(() => { for (const t of out.trees.slice(i, i + 5)) wood(o, t, out.field ? green() : null); }); // the middle of town has its own trees and lamps
      if (out.lamps && !o.core) chore(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out.lamps.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(out.lamps.c, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.x + grid.size / 2, 30, o.z + grid.size / 2), grid.size * 0.75); const m = new THREE.Points(g, glints.material); m.renderOrder = 2; m.userData.lamps = m.userData.dry = true; m.userData.mid = [o.x + grid.size / 2, o.z + grid.size / 2]; m.matrixAutoUpdate = false; group.add(m); o.meshes.push(m); });
      chore(() => { cars.add(o, out.drive); o.drives = true; }); chore(() => { o.state = 'ready'; });
    });
  }
  /** The trees round Changi, made when they are first wanted. */
  const green = () => { if (!green_) { green_ = createGreenery(small); group.add(green_.group); warm(green_.group); } return green_; };
  function wood(o, { x, z, tree, palm }, leafy) {
    const all = [], sets = [[tree, leafy ? leafy.tree[1] : trees.shapes.rain, trees.shapes.low], [palm, leafy ? leafy.palm[1] : trees.shapes.palm, trees.shapes.palm]].filter(([a]) => a.length).map(([a, hi, lo]) => { const at = new THREE.InstancedBufferAttribute(a, 16), ball = new THREE.Sphere(new THREE.Vector3(x, 40, z), 520); const m = new THREE.InstancedMesh(lo, trees.mat, 0); m.instanceMatrix = at; m.count = a.length / 16; m.boundingSphere = ball; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); all.push(m); return [m, hi, lo]; }); o.trees.push({ x, z, sets, all, leafy, wide: 460, at: [tree, palm] });
  }
  function release(o) {
    if (o.estate && (o.state === 'building' || o.state === 'ready')) estates.leave(o);
    if (dressed.delete(o)) { city.hide(o.replaced, false); o.patches = o.replaced = null; }
    if (o.state === 'loading') { drop(o.id); log.dropped++; } o.job = null; shed(o); if (o.layer !== undefined) { free.push(o.layer); o.layer = undefined; } if (o.drives) { cars.drop(o); o.drives = false; } if (o.shore) { o.shore = o.roofs = null; o.map?.close(); o.map = null; o.fade = 0; fading.delete(o); mask(o); } o.state = 'idle';
  }

  // ---------------------------------------------------------------- airports, with everything that moves on them
  function openAirport(o) {
    const mine = (o.job = {}), fail = (error) => { o.state = 'failed'; o.tries++; o.again = performance.now() + Math.min(60, 2.5 * 2 ** o.tries) * 1000; log.failed++; if (o.tries === 1) console.warn(`The airport at ${o.name} did not load (${error}). Trying again.`); };
    o.state = 'loading'; log.requests++; models ||= new Promise((then) => ask({ do: 'planes' }, (error, out) => then(out))); // shapes of the planes, made once
    o.id = ask({ do: 'air', url: url(`air/${o.name}.bin`, o.tag), light: small }, async (error, out) => {
      if (error) { fail(error); return; }
      log.bytes += o.bytes; o.tries = 0; o.state = 'building'; const shapes = await models; if (o.job !== mine) return; if (!shapes) { models = null; fail('no planes'); return; } if (!airliners) { airliners = createAirliners({ shapes, renderer, small }); group.add(airliners.group); field.solids.push((p) => airliners.hit(p)); const { sheet } = airliners; sheet.fonts.then(() => { for (let i = 0; i < sheet.count; i++) chores.push(() => sheet.paint(i)); }); }
      o.field = createAirport({ out, small, deep: renderer.capabilities.reversedDepthBuffer, add: (f) => chores.push(f), green }); group.add(o.field.group); airliners.add(o.name, out); chores.push(() => { if (o.job !== mine) return; o.state = 'ready'; city.hide(out.hide, group.visible); warm(group); });
    });
  }
  function closeAirport(o) { if (o.state === 'loading') { drop(o.id); log.dropped++; } o.job = null; if (o.field) { city.hide(o.field.out.hide, false); group.remove(o.field.group); o.field.dispose(); airliners.drop(o.name); o.field = null; } o.state = 'idle'; }

  // ---------------------------------------------------------------- what the ground shows
  const beside = (c, r) => { const s = c >= 0 && r >= 0 && c < grid.cols && r < grid.rows ? sectors[r * grid.cols + c] : null; return s ? s.fade : 0; };
  /** Redraws a sector's squares in the picture of what is loaded, and its neighbours' edges: they only reach the border when there is something on the other side. */
  function mask(o) {
    const d = where.image.data, W = grid.cols * CELLS, L = CELLS - 1;
    for (let r = o.r - 1; r <= o.r + 1; r++) for (let c = o.c - 1; c <= o.c + 1; c++) {
      const s = c >= 0 && r >= 0 && c < grid.cols && r < grid.rows ? sectors[r * grid.cols + c] : null; if (!s) continue; const f = s.fade, n = [-1, 0, 1].map((j) => [-1, 0, 1].map((i) => beside(c + i, r + j)));
      for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) { const i = x === 0 ? 0 : x === L ? 2 : 1, j = y === 0 ? 0 : y === L ? 2 : 1, k = ((r * CELLS + y) * W + c * CELLS + x) * 2; d[k] = Math.round(255 * Math.min(f, n[j][i], n[1][i], n[j][1])); d[k + 1] = s.layer ?? 0; }
    } where.needsUpdate = true;
  }

  // ---------------------------------------------------------------- every frame, while somebody flies or is about to
  const want = [], P = new THREE.Vector3(), SIZE2 = new THREE.Vector2();
  function plan(fly) {
    const now = performance.now(); P.copy(fly.pos).addScaledVector(fly.fwd, Math.min(1100, fly.speed * AHEAD)); let busy = 0; want.length = 0;
    const weigh = (o, size, far) => { const d = Math.min(gap(P.x, P.z, o.x, o.z, size), gap(fly.pos.x, fly.pos.z, o.x, o.z, size)); o.d = d; if (d > far * KEEP && o.state !== 'idle') release(o); else if (o.state === 'loading') busy++; else if (d < far && (o.state === 'idle' || (o.state === 'failed' && now > o.again))) want.push(o); };
    for (const o of sectors) if (o) weigh(o, grid.size, reach); for (const o of cells) weigh(o, o.size, FAR_REACH); want.sort((a, b) => a.d + (a.far ? 1500 : 0) - b.d - (b.far ? 1500 : 0));
    for (const o of airports) { const d = Math.min(Math.hypot(P.x - o.x, P.z - o.z), Math.hypot(fly.pos.x - o.x, fly.pos.z - o.z)) - o.r, far = AIR[+small]; if (d > far * KEEP && o.state !== 'idle') closeAirport(o); else if (d < far && (o.state === 'idle' || (o.state === 'failed' && now > o.again))) openAirport(o); }
    estates.plan(fly.pos, P);
    for (const o of want) { if (busy >= BESIDE) break; if (!o.far && !free.length) { const worst = sectors.filter((s) => s && s.layer !== undefined).sort((a, b) => b.d - a.d)[0]; if (!worst || worst.d <= o.d + 300) continue; release(worst); } if (!o.far && sectors.filter((s) => s?.state === 'loading').length >= free.length) continue; fetchPiece(o); busy++; }
  }
  /** What the bay's mirror and the far distance can do without. */
  function sift(eye) {
    hidden.length = 0;
    for (const m of group.children) {
      const { mid, range, rail, dry } = m.userData;
      if (!mid) { hidden.push(m); continue; }
      const d = Math.hypot(mid[0] - eye.x, mid[1] - eye.z);
      // Give the camera a little room to bank on a detail boundary.
      if (range) m.visible = Math.hypot(d, eye.y * 0.8) < range + (m.visible ? 6 : -6);
      if (rail) m.visible = d < 8500;
      if (dry || d > 3300) hidden.push(m);
    }
    const [near, far] = small ? [TREES[0] * 0.7, TREES[1] * 0.75] : TREES; for (const o of sectors) if (o) for (const t of o.trees) { const d = Math.hypot(t.x - eye.x, t.z - eye.z, eye.y * 0.8); const full = d < (t.leafy ? GREEN[+small] : near); for (const [m, hi, lo] of t.sets) { m.visible = d < far; m.geometry = full ? hi : lo; if (t.leafy) { m.material = full ? t.leafy.mat : trees.mat; m.customDepthMaterial = full ? t.leafy.depth : undefined; } } }
    if (green_) green_.close(eye, sectors.flatMap((o) => (o ? o.trees.filter((t) => t.leafy) : [])), CLOSE[+small]);
  }
  /** Keeps the map coming round the plane, or round where a flight is about to start: fly needs no more than pos, fwd and speed. False while there is no map. */
  function supply(dt, fly) {
    if (state === 'shut' && performance.now() > reopen) start(); if (state !== 'open') return false; const t = performance.now(); if (t > next) { next = t + 220; plan(fly); }
    estates.pump();
    do chores.shift()?.(); while (chores.length && performance.now() - t < 1.5);
    if (fading.size) { for (const o of fading) { o.fade = Math.min(1, o.fade + dt * 1.4); mask(o); if (o.fade >= 1) fading.delete(o); } }
    return true;
  }
  let trafficTime = 0;
  function update(dt, fly, camera, still = false, trafficHz = 0) {
    const eye = camera.position; if (!supply(dt, fly)) return; if (turn++ % 6 === 0) sift(eye);
    for (const o of group.children) if (o.userData.lamps) o.visible = U.uNight.value > 0; if (trains) trains.update(still ? 0 : dt, eye); const dots = glints.material.uniforms.uPR.value;
    // Above the rooftops, batch distant car updates. Preserve elapsed time and refresh on cuts.
    if (!still) { clock += dt; trafficTime += dt; }
    if (still || !trafficHz || eye.y < 260 || trafficTime >= 1 / trafficHz - 0.001) {
      cars.update(still ? 0 : trafficTime, fly, eye, camera.quaternion, dots);
      if (!still) trafficTime = 0;
    }
    if (field_ && !small) { ground.uniforms.uField.value.set(field_.x, field_.z, field_.r, 1); { if (!turf) group.add((turf = createTurf(ground)).mesh); turf.update(eye, (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.getDrawingBufferSize(SIZE2).y, Math.hypot(eye.x - field_.x, eye.z - field_.z) < field_.r); } }
    if (yard) yard.pixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.getDrawingBufferSize(SIZE2).y;
    if (airliners) { airliners.update(clock, eye, camera.quaternion, dots); for (const o of airports) if (o.field) o.field.update(clock, eye, (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.getDrawingBufferSize(SIZE2).y, dots); }
    const here = under(fly.pos.x, fly.pos.z); late = here && !here.shore && here.state !== 'failed' ? late + dt : 0;
  }
  const under = (x, z) => { const c = Math.floor((x - grid.x) / grid.size), r = Math.floor((z - grid.z) / grid.size); return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows ? sectors[r * grid.cols + c] : null; };

  // ---------------------------------------------------------------- the little map, and how far out one may fly
  function drawMap(g) { if (chart) { g.imageSmoothingEnabled = true; const [x, z, w, h] = index.far; g.drawImage(chart, x, z, w, h); } }
  /** r: how far the little map reaches. unit: how many metres a mark should grow by as it zooms out. */
  function drawSectors(g, x, z, r, unit) {
    if (state !== 'open') return; for (const s of sectors) if (s?.map && !s.core && gap(x, z, s.x, s.z, grid.size) < r) g.drawImage(s.map, s.x, s.z, grid.size, grid.size); if (!routes) return;
    g.lineJoin = 'round'; for (const wide of [30, 18]) for (const [k, p] of routes) { g.strokeStyle = wide === 30 ? '#fff' : rail.lines[k].colour; g.lineWidth = wide * unit; g.stroke(p); }
  }
  /** Is there an island to fly to? Its map is here, or has just been asked for. */
  const charted = () => state === 'open' || (state === 'opening' && !log.failed);
  /** How far outside the island's waters a place is, in metres, and the way back: [metres, x, z]. Null while there is no island to fly to. */
  function beyond(x, z) {
    if (!charted()) return null; if (state !== 'open') return [0, x, z]; const p = index.range, n = p.length; let best = Infinity, bx = 0, bz = 0, inside = false;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az, t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz); if (d < best) { best = d; bx = qx; bz = qz; } if (az > z !== p[i + 1] > z && x < (dx * (z - az)) / dz + ax) inside = !inside; }
    return [inside ? -best : best, bx + (-3000 - bx) * 0.15, bz + (-4000 - bz) * 0.15];
  }
  /** What to say about the map where the plane is: nothing if all is well or nothing is missed. */
  function note(x, z) {
    if (x > CORE.x && x < CORE.x + CORE.w && z > CORE.z && z < CORE.z + CORE.h) return ''; if (state === 'none' || (state === 'shut' && log.failed)) return 'Basic map'; if (state !== 'open') return state === 'opening' ? 'Loading map' : '';
    const s = under(x, z); return !s || s.shore ? '' : s.state === 'failed' ? 'Basic map' : late > PATIENCE ? 'Loading map' : '';
  }
  addEventListener('online', () => { reopen = 0; for (const o of [...sectors, ...cells, ...airports]) if (o) o.again = 0; });
  return {
    /** How loud the waterfall in Jewel is, 0 to 1. */ get falls() { let v = 0; for (const o of airports) if (o.field) v = Math.max(v, o.field.falls); return v; },
    group, hidden, log, start, supply, update, drawMap, drawSectors, beyond, note, show(on) { if (on === group.visible) return; group.visible = on; ground.districts(on && stage !== 'pilot' && stage !== 'routes'); estates.show(); for (const o of dressed) city.hide(o.replaced, on); if (rail) { city.hide(rail.hide, on); trees.hide(on); } for (const o of airports) if (o.state === 'ready') city.hide(o.field.out.hide, on); roads.clear = on ? (x, z) => state === 'open' && under(x, z)?.drives : null; if (on) { told = false; turn = 0; } }, get state() { return state; }, get charted() { return charted(); }, get trains() { return trains; }, get cars() { return cars; }, get rail() { return rail; }, get airports() { return airports; }, get airliners() { return airliners; }, get clock() { return clock; }, set clock(t) { clock = t; }, get index() { return index; }, get sectors() { return sectors.filter(Boolean); }, get cells() { return cells; }, get chores() { return chores.length; },
  };
}
