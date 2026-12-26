import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildings, index, piece, read } from './fixtures/map.js';
import { ROUTES, onRoute, along, drawSceneryRoute } from '../src/island/scenery/routes.js';
import { districtLots, linkDistricts } from '../src/island/scenery/districts.js';
import { locateFlightSites, linkEstates } from '../src/island/scenery/estates.js';
import { baseWalls, buildTile, matchTiles, planTiles } from '../src/island/scenery/tiles.js';
import { setBase } from '../src/island/scenery/stream.js';
import { sameRing } from '../src/island/scenery/rings.js';
import { accent, estates } from '../src/island/scenery/estateDetails.js';
import { paintFor, paintRule } from '../tools/island/paint.js';
import { CENTRES } from '../src/island/scenery/townCentres.js';
import { facades, raise, random } from '../src/island/build.js';
import { works } from '../src/island/airport.js';
import { at, edge, frame, lettering, planting } from '../src/island/scenery/geometry.js';
import { FINISH } from '../src/island/buonaVistaSite.js';
import { STARTS } from '../src/starts.js';
import { createFlight } from '../src/flight.js';
import { CORE, field, groundHeight } from '../src/world.js';
import { course, flightWindows } from '../outputs/island-flight/flight.js';

const city = buildings(), sites = districtLots(city);
const { blocks, lots } = locateFlightSites(city);
const [x0, z0, width] = index.grid;
function layout(stage, before = () => {}, disabled) {
  const sectors = index.sectors.map(([c, r, , tag]) => {
    const x = x0 + c * width, z = z0 + r * width;
    return { c, r, tag, core: x >= CORE.x && z >= CORE.z &&
      x + width <= CORE.x + CORE.w && z + width <= CORE.z + CORE.h };
  });
  const cells = index.cells.map(([c, r, , tag]) => ({ c, r, tag }));
  before(sectors, cells);
  linkEstates(sectors, cells, blocks);
  linkDistricts(sectors, cells, sites, index.cell, stage, disabled);
  return { sectors, cells };
}

test('eight departures follow the planned stations and both batches are independently selectable', () => {
  const { stations } = JSON.parse(read('src/data/stations.json'));
  const starts = new Map(STARTS.map(s => [s.id, s]));
  assert.equal(starts.size, STARTS.length);
  assert.equal(ROUTES.length, 8);
  for (const route of ROUTES) {
    const start = starts.get(route.id.toLowerCase());
    assert.ok(start.far && start.at === route.at && start.hello);
    const [x, , z, h] = start.at;
    assert.ok(along(route, x, z));
    assert.ok(along(route, x + Math.sin(h) * 1000, z - Math.cos(h) * 1000));
    assert.equal(route.path.map(([x, z]) => stations.find(([,, a, b]) => x === a && z === b)[0]).join(' → '), route.name);
  }
  for (const [stage, fill, total, trim] of [['pilot', 0, 54, 0], ['routes', 28, 4212, 93], [null, 180, 5978, 93]]) {
    const { sectors } = layout(stage);
    assert.equal(sectors.length, 192);
    assert.equal(sectors.filter(s => s.estate?.fill).length, fill);
    assert.equal(sectors.flatMap(s => s.estate?.sites || []).length, total);
    assert.equal(sectors.flatMap(s => s.estate?.trim || []).length, trim);
    assert.ok(!sectors.some(s => s.core && s.estate?.sites.length));
    if (stage === 'routes') assert.ok(sectors.every(s => !s.estate?.fill || onRoute(s.c, s.r)));
  }
});

test('climb instructions follow the measured route and the four district starts remain free flights', () => {
  const starts = new Map(STARTS.map(s => [s.id, s]));
  for (const route of ROUTES) {
    const { hello, at } = starts.get(route.id.toLowerCase());
    if (route.climb) {
      assert.ok(route.climb > at[1]);
      assert.ok(hello.startsWith(`Climb to ${route.climb} m. `));
    } else assert.equal(hello, route.hello);
  }
  for (const id of ['tuas', 'marine-drive', 'macpherson', 'seafront']) {
    const start = starts.get(id);
    assert.ok(start.far && !start.route && start.hello);
    assert.equal(start.at.length, 4);
    assert.ok(start.at.every(Number.isFinite));
  }
});

test('the guide draws one disc per station, one arrow per long leg and restores the map transform', () => {
  const points = [], angles = [];
  let balance = 0;
  const noop = () => {};
  const g = { beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, fill: noop,
    save() { balance++; }, restore() { balance--; }, arc(x, z) { points.push([x, z]); },
    translate: noop, scale: noop, rotate(a) { angles.push(a); } };
  drawSceneryRoute(g, null, 1);
  assert.equal(points.length, 0);
  for (const route of ROUTES) {
    drawSceneryRoute(g, route, 8);
    assert.deepEqual(points.splice(0), route.path);
    assert.deepEqual(angles.splice(0), route.path.slice(1).map(([x, z], i) =>
      Math.atan2(z - route.path[i][1], x - route.path[i][0])));
    assert.equal(balance, 0);
  }
  drawSceneryRoute(g, ROUTES[0], 100);
  assert.equal(angles.length, 0);
});

test('street references respect repaint ranges, block suffixes and breaks between schemes', () => {
  assert.equal(paintRule('BEDOK RESERVOIR RD', '613A'), 'citrine');
  assert.equal(paintRule('BEDOK RESERVOIR RD', '101'), undefined);
  assert.equal(paintRule('CLEMENTI AVE 4', '304'), 'mint');
  assert.equal(paintRule('CLEMENTI AVE 4', '318'), 'rose');
  assert.equal(paintRule('CLEMENTI AVE 4', '311B'), undefined);
  const a = { street: 'GANGSA RD', town: 'BP', n: '111' };
  assert.equal(paintFor(a), 'prism');
  const local = sites.get('8,4').filter(l => l.number === a.n);
  assert.deepEqual(local.map(l => l.paint), [paintFor(a)]);
  assert.notEqual(paintFor({ ...a, n: '170' }), 'prism');
  assert.equal(paintFor({ ...a, n: '170' }), paintFor({ ...a, n: '171' }));
});

test('painted gallery panels stay on the parapets, clear of windows and lobby', () => {
  const lot = { district: '8,4', paint: 'prism', levels: 13, number: '111' };
  const pitch = 2.93, roof = 4.05 + pitch * (lot.levels - 1), s = works();
  accent(s, lot, frame(0, 0), 25, roof, pitch, false, true, estates.prism, 8);
  const colors = new Set();
  for (let i = 0; i < s.n; i++) {
    const y = s.p[i * 3 + 1];
    if (y > roof - 0.2) continue;
    assert.ok(y > 4.05 && (y - 4.05) % pitch < pitch * 0.3);
    assert.ok(Math.abs(s.p[i * 3]) < 12.5);
    colors.add(s.c.slice(4 * i, 4 * i + 3).join());
  }
  assert.equal(colors.size, 4);
});

test('individual sectors can revert without disturbing pilots or other homes of the same far cell', () => {
  const { sectors } = layout(null, undefined, new Set(['10_2', '10_8']));
  const yi = sectors.find(s => s.c === 10 && s.r === 2);
  assert.equal(yi.estate.sites.length, 14);
  assert.ok(!yi.estate.fill && yi.remote.home === yi);
  assert.equal(sectors.find(s => s.c === 10 && s.r === 8).estate, undefined);
  assert.ok(yi.remote.homes.size && !yi.remote.homes.has(yi));
  assert.ok(!yi.remote.estate.sites.some(t => t.district === '10,2'));
});

test('all selected owners, pilots and distant copies have one exact match and an unambiguous tile id', () => {
  const shell = new Set(lots.map(l => l.id)), ids = new Map(), count = { near: 0, far: 0, city: 0 };
  const { sectors, cells } = layout();
  for (const s of sectors) {
    if (!s.estate?.sites.length) continue;
    const { near, ghosts } = piece(s.c, s.r);
    const { owners, tiles } = matchTiles(s.estate.sites, near, ghosts);
    assert.equal(owners.size, s.estate.sites.length);
    for (const tile of tiles) {
      assert.ok(!ids.has(tile.id));
      ids.set(tile.id, tile);
      for (const l of tile.lots) {
        assert.ok(estates[l.paint] && /^[0-9]+[A-J]?$/.test(l.number));
        if (l.source === 'city') { assert.ok(!shell.has(l.id)); shell.add(l.id); }
        if (l.district) count[l.source]++;
        assert.ok(l.levels >= 4 && l.levels <= 47 && l.year <= 2026);
        assert.ok(!['-1494,-5644', '-1095,-5566'].includes(l.at.slice(0, 2).join()));
      }
    }
  }
  assert.deepEqual(count, { near: 390, far: 2939, city: 2595 });
  let far = 0;
  for (const s of cells.filter(c => c.estate)) {
    const { near } = piece(s.c, s.r, true);
    const district = matchTiles(s.estate.sites, near, [], true);
    assert.equal(district.owners.size, s.estate.sites.length);
    far += district.owners.size;
    for (const t of district.tiles) {
      const local = ids.get(t.id);
      assert.equal(t.lots.length, local.lots.length);
      assert.ok(t.lots.every((l, i) => sameRing(l.pts, local.lots[i].pts)));
    }
  }
  assert.equal(far, 2949);
});

test('an unrelated city edit or a stale map revision cannot hide a different building', () => {
  const s = [...sites.values()].flat().find(l => l.source === 'city');
  const changed = city.slice();
  changed[s.id] = { ...city[s.id], h: s.at[2] + 0.1 };
  assert.ok(!districtLots(changed).get(s.district).some(l => l.id === s.id));
  const stale = layout(null, (sectors, cells) => {
    sectors.find(o => o.c === 11 && o.r === 6).tag = 'stale';
    cells.find(o => o.c === 2 && o.r === 0).tag = 'stale';
  });
  assert.ok(!stale.sectors.find(o => o.c === 11 && o.r === 6).estate.sites.length);
  assert.ok(stale.sectors.filter(o => o.c >> 2 === 2 && o.r < 4).every(o => !o.remote));
});

test('far groups share buffers, never spans, and restore the index exactly', () => {
  const remote = layout().cells.find(s => s.homes?.size >= 2);
  const { near } = piece(remote.c, remote.r, true);
  const d = matchTiles(remote.estate.sites, near, [], true);
  const grey = [[101, 101, 101]], colours = { walls: Array(6).fill(grey), tile: grey, flat: grey };
  const a = random(21), b = random(21), joined = facades(), rest = facades();
  raise(near, () => joined, colours, a);
  const groups = baseWalls(d, near, () => rest, colours, b, true);
  assert.equal(a(), b());
  assert.equal(rest.k + groups.reduce((n, g) => n + g.x.length, 0), joined.k);
  assert.ok(groups.length < d.tiles.length);
  for (const g of groups.filter(m => m.slots)) {
    const old = g.x.slice(), index = { array: g.x, addUpdateRange() {} };
    const entries = [...g.slots.values()].map(o => ({ ...o, mesh: { geometry: { index } } }));
    for (const entry of entries) { setBase(entry, false); setBase(entry, false); }
    assert.ok(g.x.every(v => v === 0));
    for (const entry of entries.reverse()) { setBase(entry, true); setBase(entry, true); }
    assert.deepEqual(g.x, old);
  }
});

function draw(data, light = false) {
  const kind = new Uint8Array(512 * 512 * 4).fill(255);
  const d = { tiles: [], base: new Uint32Array(), owners: new Map() };
  const { builders, plan } = planTiles(d, { x: 0, z: 0, size: width, kind, near: [], ghosts: [], lines: [],
    fill: true, walks: [], gutter: 40, ...data, light });
  // Real sector replies transfer these buffers before any tile is built.
  structuredClone(kind, { transfer: [kind.buffer] });
  const stats = {};
  const drawn = builders.map((b, i) => buildTile(b, plan.tiles[i].id, stats));
  return { drawn, meshes: drawn.flatMap(t => t.meshes), stats };
}
const house = { pts: [[45, 22], [65, 22], [65, 44], [45, 44]], h: 8, mh: 0, type: 3 };

test('every letter and digit on a centre or block has a drawable glyph', () => {
  const text = [...CENTRES.map(c => c[0]), ...[...sites.values()].flat().map(l => l.number)].join('');
  for (const char of new Set(text.replaceAll(' ', ''))) {
    const s = works();
    lettering(s, frame(), char, 2, 0.1, 1.7, [1, 2, 3], true);
    assert.ok(s.k > 0, char);
  }
});

test('the eight station elevations resolve against the actual rings, with no loose sign on a partial match', () => {
  for (const [, x, z, h, , , ax, az, bx, bz] of CENTRES) {
    const input = piece(Math.floor((x - x0) / width), Math.floor((z - z0) / width));
    const list = input.ghosts.filter(b => b.h === h &&
      Math.round(b.pts.reduce((s, q) => s + q[0], 0) / b.pts.length) === x &&
      Math.round(b.pts.reduce((s, q) => s + q[1], 0) / b.pts.length) === z);
    assert.equal(list.length, 1);
    const f = edge([ax, az], [bx, bz]);
    const trees = () => [planting(x, z, [[...at(f, 0, 6), 1], [...at(f, 0, 20), 1]])];
    const one = { x: input.x, z: input.z, ghosts: list, trees: trees() };
    assert.equal(draw(one).stats.centres, 1);
    assert.equal(one.trees[0].tree.length, 16);
    assert.equal(draw(one, true).stats.centres, 1);
    const wrong = { ...one, ghosts: [{ ...list[0], h: h + 0.3 }], trees: trees() };
    assert.ok(!draw(wrong).stats.centres);
    assert.equal(wrong.trees[0].tree.length, 32);
  }
});

test('pitched roofs, loading bays and solar panels follow existing lots and keep through routes open', () => {
  const shed = { ...house, type: 5, h: 12, pts: [[186, 32], [309, 32], [309, 108], [186, 108]] };
  const small = draw({ ghosts: [house, shed] }, true), full = draw({ ghosts: [house, shed] });
  assert.equal(full.stats.industrial, 1);
  assert.equal(full.stats.houses, 1);
  for (const finish of [FINISH.sheet, FINISH.solar, FINISH.shutter, FINISH.tiles])
    assert.ok(full.meshes.some(m => m.w.some((v, i) => i % 4 === 0 && v === finish)));
  const patches = a => a.drawn.map(t => t.patch?.ground);
  assert.deepEqual(patches(small), patches(full));
  const drive = { v: 1, pts: [[307, 12], [307, 150]], w: 4 };
  assert.ok(!draw({ ghosts: [shed], lines: [drive] }).stats.industrial);
  const hidden = draw({ ghosts: [house], removed: new Set([house]) });
  assert.equal(hidden.meshes.length, 0);
  const crossed = draw({ ghosts: [house], lines: [{ ...drive, pts: [[30, 32], [90, 32]] }] });
  assert.ok(!crossed.meshes.some(m => m.w.includes(FINISH.tiles)));
});

test('round industrial outlines keep a continuous lip and collision cap instead of loading bays', () => {
  const points = Array.from({ length: 18 }, (_, i) => {
    const a = i * Math.PI / 9;
    return [130 + 19 * Math.cos(a), 115 + 19 * Math.sin(a)];
  });
  const tank = { type: 5, pts: points, h: 16, mh: 0 };
  const all = draw({ near: [tank] }), lite = draw({ ghosts: [{ ...tank, pts: points.slice().reverse() }] }, true);
  for (const run of [all, lite]) {
    assert.equal(run.stats.tanks, 1);
    const kinds = new Set(run.meshes.flatMap(m => [...m.w.filter((_, i) => i % 4 === 0)]));
    assert.ok(kinds.has(FINISH.drum) && kinds.has(FINISH.cap));
    assert.ok(!kinds.has(FINISH.solar) && !kinds.has(FINISH.shutter));
    const { x, z, w, ground } = run.drawn.find(t => t.patch).patch;
    // Both the summit and the rim must clear the original roof.
    for (const u of [112, 130, 148])
      assert.ok(ground[(115 - z) * w + u - x] / 10 > groundHeight(130, 115) + tank.h);
  }
  assert.deepEqual(all.drawn.map(t => t.patch), lite.drawn.map(t => t.patch));
  assert.ok(!draw({ near: [{ ...tank, hid: new Set([0]) }] }).stats.tanks);
  assert.ok(!draw({ near: [{ ...tank, type: 4 }] }).stats.tanks);
  const oval = points.map(([x, z]) => [x, z * 0.6]);
  assert.ok(!draw({ near: [{ ...tank, pts: oval }] }).stats.tanks);
  // At a sector seam only repaint the old shell. Keep the original cap,
  // omit loading doors and never introduce cross-sector roof samples.
  const moved = shift => points.map(([x, z]) => [x - shift, z]);
  const seam = draw({ near: [{ ...tank, pts: moved(124) }] });
  assert.equal(seam.stats.wraps, 1);
  assert.ok(!seam.drawn.some(t => t.patch));
  assert.ok(seam.meshes.every(m => m.w.every((v, i) => i % 4 !== 0 || v === FINISH.drum)));
  assert.ok(!draw({ near: [{ ...tank, pts: moved(134) }] }).stats.wraps);
  assert.equal(draw({ near: [{ ...tank, pts: oval.map(([x, z]) => [x - 124, z]) }] }).meshes.length, 0);
  const road = { v: 4, w: 7, pts: [[40, 115], [210, 115]] };
  assert.ok(!draw({ near: [tank], lines: [road] }).stats.tanks);
});

test('the street side of a low shop row has shuttered upper windows and a sheltered walkway', () => {
  const road = { v: 4, w: 7, pts: [[10, 12], [150, 12]] };
  for (const light of [false, true]) {
    const row = draw({ lines: [road], ghosts: [house] }, light);
    assert.equal(row.stats.shops, 1);
    assert.ok(row.meshes.some(m => m.w.some((v, i) => i % 4 === 0 && v === FINISH.shophouse)));
    assert.ok(row.drawn.some(t => t.patch));
    assert.equal(draw({ ghosts: [house] }, light).stats.shops, undefined);
    const names = new Set();
    for (const m of row.meshes) for (let j = 0; j < m.p.length / 3; j++) {
      if (m.c[4 * j + 3] !== 95) continue;
      const x = m.p[3 * j];
      names.add(Math.floor((x - 45) / 5));
      assert.ok(Math.abs((x - 45) % 5 - 2.5) < 0.77);
    }
    assert.deepEqual([...names].sort(), light ? [] : [0, 1, 2, 3]);
  }
});

test('cycle lanes keep their paint phase over tile cuts and park furniture stays beside the lane', () => {
  const bike = { v: 0, w: 3, pts: [[20, 95], [126, 95], [676, 95]] };
  for (const light of [false, true]) {
    const trees = [planting(100, 100, [[256, 95, 1], [257, 97, 1]], [[51, 93.6, 1], [40, 84, 1]])];
    const { meshes, stats } = draw({ lines: [bike], trees }, light);
    assert.equal(trees[0].tree.length, 16);
    assert.equal(trees[0].tree[12], 257);
    assert.equal(trees[0].palm.length, 16);
    assert.equal(trees[0].palm[12], 40);
    assert.ok(stats.cycle >= 65 && stats.seats > 0);
    assert.equal(stats.cycle, stats.paths);
    const cut = new Map();
    for (const m of meshes) for (let j = 0; j < m.p.length / 3; j++) {
      const x = m.p[j * 3], z = m.p[j * 3 + 2];
      if (m.name.startsWith('Frontages')) assert.ok(Math.abs(z - 95) > 1.5);
      if (m.w[j * 4] !== FINISH.cycle) continue;
      assert.ok(Math.abs(m.t[j * 2] - (x - 20)) < 0.001);
      if (x === 256 || x === 512) {
        // Triangulation can share a seam vertex within one mesh.
        const key = [x, z, m.t[j * 2 + 1]].join();
        if (!cut.has(key)) cut.set(key, new Set());
        cut.get(key).add(m.name);
      }
    }
    assert.equal(cut.size, 4);
    for (const owners of cut.values()) assert.equal(owners.size, 2);
  }
  const water = { kind: new Uint8Array(512 * 512 * 4) };
  assert.equal(draw({ ...water, lines: [bike] }).meshes.length, 0);
});

test('lane paint follows the cars between stop lines and never repeats across tile edges or on a deck', () => {
  const road = { v: 4, w: 11, pts: [[100, 450], [550, 450]] };
  const traffic = { n: 1, kind: [3], lanes: [18], count: [3], deep: [0], stop: [[50], [90]],
    X: [-11800, 2520, 1980], Z: [-8300, 0, 0], H: [0, 0, 0] };
  const marks = (extra, lines = [road]) => draw({ lines, traffic: { ...traffic, ...extra } });
  const { meshes, stats } = marks({});
  const strips = new Set();
  for (const m of meshes) for (let i = 0; i < m.p.length / 3; i++) {
    if (m.c[i * 4 + 3] !== 49) continue;
    const x = m.p[i * 3], z = m.p[i * 3 + 2];
    assert.ok(x > 105 && x < 541 && Math.abs(Math.abs(z - 450) - 1.7) < 0.1);
    assert.ok(!strips.has([x, z].join()));
    strips.add([x, z].join());
  }
  assert.equal(stats.dashes, 98);
  assert.equal(strips.size, stats.dashes * 4);
  assert.ok(!marks({ H: [0, 40, 0] }).stats.dashes);
  assert.ok(!marks({ deep: [1] }).stats.dashes);
  assert.ok(!marks({ kind: [19] }).stats.dashes);
  assert.ok(!marks({ lanes: [1] }).stats.dashes);
  assert.ok(!marks({}, [{ ...road, pts: [[100, 440], [550, 440]] }]).stats.dashes);
});

test('the last coastal samples leave a clear strip between tree trunks and the water', () => {
  const kind = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < kind.length; i += 4) kind[i + 2] = (i / 4) % 512 >= 256 ? 157 : 121;
  const trees = [planting(1280, 250, [[1282, 250, 1], [1286, 250, 1]])];
  draw({ trees, kind });
  assert.equal(trees[0].tree.length, 16);
  assert.equal(trees[0].tree[12], 1286);
});

test('paving fits hills on both sides of a cut, avoids slip roads and never crosses water', () => {
  const x = -10000, z = -8400;
  const road = { v: 4, w: 8, pts: [[x + 100, z + 450], [x + 730, z + 450]] };
  const data = { x, z, lines: [road] };
  const a = draw(data);
  assert.ok(a.meshes.length);
  const seam = [];
  for (const m of a.meshes.filter(m => m.name.startsWith('Streets '))) {
    for (let i = 0; i < m.p.length; i += 3) {
      const [u, y, v] = m.p.subarray(i, i + 3);
      const d = y - groundHeight(u, v);
      assert.ok(Math.min(Math.abs(d - 0.16), Math.abs(d + 0.04)) < 0.002);
      if (u === x + 512) seam.push(y);
    }
  }
  assert.ok(seam.length > 0 && seam.every(y => seam.filter(a => a === y).length >= 2));
  assert.equal(draw({ ...data, kind: new Uint8Array(512 * 512 * 4) }).meshes.length, 0);
  const traffic = { n: 1, kind: [0], lanes: [3], count: [2], X: [-11800, 6300], Z: [-8300, 0], H: [0, 0] };
  assert.equal(draw({ ...data, traffic }).meshes.length, 0);
});

test('flight timing counts the first interval and includes exact millisecond boundaries', () => {
  const rows = Array.from({ length: 116 }, (_, i) => [i ? 100 : 500, 1, 1, (500 + i * 100) / 1000]);
  assert.deepEqual(flightWindows(rows), {
    rolling1: { start: 0, fps: 6 }, rolling10: { start: 0, fps: 9.6 },
  });
  assert.equal(flightWindows(rows, false).rolling1.fps, 10);
  assert.equal(rows.length, 116);
  // At 118 ms a floating-point addition of 1 s falls just short of 1118 ms.
  const edges = [0.118, 0.618, 1.118].map(t => [0, 1, 1, t]);
  assert.deepEqual(flightWindows(edges), { rolling1: { start: 0, fps: 2 }, rolling10: null });
});

test('the continuous performance course passes every waypoint with the real stick model', t => {
  t.mock.method(field, 'isLand', () => true);
  for (const hz of [20, 30, 60]) {
    const plane = createFlight(), path = course(plane);
    for (let i = 0; i < 720 * hz; i++) assert.equal(plane.step(1 / hz, path.steer(plane)), null);
    assert.equal(path.leg, 'West');
    assert.ok(Object.entries(path.closest).every(([name, d]) => name === 'West' || d < 100));
  }
});
