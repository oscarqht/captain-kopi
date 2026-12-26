import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { works } from '../src/island/airport.js';
import { buffers, facades, raise, random } from '../src/island/build.js';
import { FINISH, siteHeight } from '../src/island/buonaVistaSite.js';
import { GRID, heights, restoreRoofs } from '../src/island/roofs.js';
import { linkEstates, locateFlightSites, NORTH_WALK, TOA_PAYOH, YISHUN } from '../src/island/scenery/estates.js';
import { housing } from '../src/island/scenery/housing.js';
import { sameRing } from '../src/island/scenery/rings.js';
import { streetPlan, streets } from '../src/island/scenery/streets.js';
import { baseWalls, buildTile, matchTiles, planTiles } from '../src/island/scenery/tiles.js';
import { buildings, index, piece, read } from './fixtures/map.js';

const { lots, blocks } = locateFlightSites(buildings());
const cell = piece(2, 0, true);
const remote = YISHUN.filter(s => s.source === 'far');
const distant = matchTiles(remote, cell.near, [], true);

function district(c, r, sites, walks) {
  const data = piece(c, r);
  const { x, z, size, near, ghosts } = data;
  const d = matchTiles(sites, near, ghosts);
  const top = heights([...near, ...ghosts], x, z, size, d);
  const build = light => {
    const { builders, plan } = planTiles(d, { ...data, walks, light, trees: [] });
    const details = builders.map((build, i) => buildTile(build, plan.tiles[i].id));
    return { plan, details, meshes: details.flatMap(t => t.meshes), patches: details.map(t => t.patch).filter(Boolean) };
  };
  return { ...data, d, top, full: build(false), light: build(true) };
}
const toa = district(11, 6, blocks, [NORTH_WALK]);
const yishun = district(10, 2, YISHUN, []);
const areas = [toa, yishun];

test('only the reviewed revisions opt in and the west keeps its 32 own sites', () => {
  const make = () => [index.sectors, index.cells].map(entries =>
    entries.map(([c, r, , tag]) => ({ c, r, tag })));
  const [sectors, cells] = make();
  linkEstates(sectors, cells, blocks);
  assert.equal(lots.length, 32);
  assert.deepEqual(sectors.filter(s => s.estate).map(s => s.estate.sites.length).sort(), [14, 40]);
  assert.deepEqual(cells.filter(c => c.estate).map(c => c.estate.sites.length), [10]);
  assert.equal(new Set([...lots, ...blocks].map(l => l.id)).size, 72);
  for (const tag of ['f424bd9a', 'a39c7840', '76e5efa4']) {
    const [ss, cc] = make();
    [...ss, ...cc].find(s => s.tag === tag).tag = 'changed';
    linkEstates(ss, cc, blocks);
    assert.equal(ss.filter(s => s.estate).length, 1);
    assert.equal(cc.filter(s => s.estate).length, +(tag === 'f424bd9a'));
  }
});

test('the verified 40 + 14 records match the actual owners, floor counts and upper-storey rows', () => {
  const [head, ...table] = read('output/playwright/heartlands/verification/hdb.csv').toString().trim().split(/\r?\n/);
  const records = table.map(line => {
    const values = line.split(',');
    return Object.fromEntries(head.split(',').map((k, i) => [k, values[i]]));
  });
  assert.equal(TOA_PAYOH.length, 40);
  assert.equal(blocks.length, 40);
  assert.equal(YISHUN.length, 14);
  assert.deepEqual(records.filter(r => r.status === 'keep_lane').map(r => r.blk_no), ['147', '177']);
  const used = new Set();
  for (const data of areas) {
    const plan = streetPlan(data);
    for (const { lots } of data.d.tiles) for (const lot of lots) {
      const row = records.find(r => r.street === lot.street && r.blk_no === lot.number);
      assert.equal(row.status, 'replace');
      assert.ok(+row.footprint_iou >= 0.65 && +row.postal_outside_m === 0);
      assert.equal(row.owner, lot.source);
      assert.equal(row.palette, lot.paint);
      assert.equal(+row.old_height_m, lot.at[2]);
      assert.equal(+row.max_floor_lvl, lot.levels);
      assert.equal(+row.year_completed, lot.year);
      assert.equal(row.commercial === 'Y', lot.commercial);
      assert.ok(!used.has(row.postal));
      used.add(row.postal);
      const main = works(), fine = works(), roof = housing(main, fine, lot, false, plan);
      const m = main.done();
      assert.ok(fine.done() && m.box[4] > roof && m.box[4] < roof + 5);
      for (const type of [FINISH.home, FINISH.veranda]) {
        const rows = new Set();
        for (let i = 0; i < m.w.length; i += 4) if (m.w[i] === type) rows.add(m.t[i / 2 + 1]);
        assert.deepEqual(rows, new Set([0, lot.levels - 1]), lot.number);
      }
    }
  }
  assert.equal(used.size, 54);
  assert.equal(distant.owners.size, 10);
  for (const tile of yishun.d.tiles.filter(t => t.source === 'far')) {
    const other = distant.tiles.find(t => t.id === tile.id);
    assert.equal(other.lots.length, tile.lots.length);
    for (const [i, lot] of tile.lots.entries()) assert.ok(sameRing(lot.pts, other.lots[i].pts));
  }
});

test('block 86 keeps its blue ground sign, red piers and nine window rows on the numbered return', () => {
  const plan = streetPlan(toa), lot = blocks.find(l => l.number === '86');
  for (const light of [false, true]) {
    const main = works();
    housing(main, works(), lot, light, plan);
    const { p, c, w, t } = main.done();
    const sign = [], piers = [], rows = new Set();
    // Only the north face of the south wing, across the courtyard from the camera.
    for (let i = 0; i < p.length / 3; i++) {
      const [x, y, z] = p.subarray(i * 3, i * 3 + 3);
      if (x < -1205 || x > -1191 || z > -5755.5 || z < -5756) continue;
      const [red, green, blue] = c.subarray(i * 4, i * 4 + 3);
      if (blue > 60 && blue > 3 * green) sign.push(y);
      if (red > 60 && red > 4 * green) piers.push(y);
      if (w[i * 4] === FINISH.home) rows.add(t[i * 2 + 1]);
    }
    assert.ok(sign.length && Math.max(...sign) < 4);
    assert.ok(piers.length && Math.min(...piers) > 4 && Math.max(...piers) > 29);
    assert.deepEqual(rows, new Set([0, 9]));
  }
});

test('a duplicate, changed owner, modified ring or unrecognised height stays on the base map', () => {
  for (const [b, tile] of [...toa.d.owners, ...yishun.d.owners, ...distant.owners]) {
    const copy = b.cx === undefined, far = distant.owners.has(b);
    const lot = tile.lots.find(l => sameRing(l.pts, b.pts));
    const check = (records, ghost = copy) => matchTiles([lot], ghost ? [] : records, ghost ? records : [], far).owners.size;
    assert.equal(check([b]), 1);
    assert.equal(check([b, b]), 0);
    assert.equal(check([b], !copy), 0);
    assert.equal(check([{ ...b, inner: true }]), 0);
    assert.equal(check([{ ...b, h: b.h + 0.1 }]), 0);
    assert.equal(check([{ ...b, pts: b.pts.slice(1) }]), 0);
    if (copy) assert.equal(check([{ ...b, pts: b.pts.slice().reverse() }]), 1);
  }
});

test('streamed originals and local stand-ins leave the building and tree random stream unchanged', () => {
  const greys = [[80, 80, 80]], colours = { walls: Array(6).fill(greys), tile: greys, flat: greys };
  for (const [data, d, far] of [[cell, distant, true], [yishun, yishun.d, false]]) {
    const a = random(123), b = random(123), joined = facades(), separate = facades();
    raise(data.near, () => joined, colours, a);
    const groups = baseWalls(d, data.near, () => separate, colours, b, far);
    assert.equal(a(), b());
    assert.equal(groups.length, far ? 4 : 6);
    const active = groups.filter(g => far || g.slot.startsWith('near:'));
    assert.equal(separate.k + active.reduce((n, g) => n + g.x.length, 0), joined.k);
    assert.equal(active.reduce((n, g) => n + g.rings.length, 0), far ? 10 : 4);
  }
});

test('all partial swaps restore the original grid exactly, even for overlaps', () => {
  for (const { near, ghosts, x, z, size, top, d, full } of areas) {
    const all = [...near, ...ghosts];
    const initial = heights(all, x, z, size);
    assert.deepEqual(top, initial);
    const layers = full.plan;
    for (const tile of layers.tiles) {
      if (!tile.original) continue;
      tile.meshes = [];
      restoreRoofs(top, layers);
      const remaining = all.filter(b => d.owners.get(b)?.id !== tile.id);
      assert.deepEqual(top, heights(remaining, x, z, size));
      tile.meshes = null;
      restoreRoofs(top, layers);
      assert.deepEqual(top, initial);
    }
    assert.equal(top.length, GRID * GRID);
  }
  const block = h => ({ pts: [[0, 0], [5, 0], [5, 5], [0, 5]], h, type: 1 });
  const a = block(20), b = block(30), c = block(8);
  const tiles = [{ original: [] }, { original: [] }];
  const d = { tiles, owners: new Map([[a, tiles[0]], [b, tiles[1]]]) };
  const top = heights([a, b, c], 0, 0, 2560, d);
  for (const [active, expected] of [[0, 300], [2, 200], [3, 80], [1, 300], [0, 300]]) {
    tiles.forEach((t, i) => { t.meshes = active & (1 << i) ? [] : null; });
    restoreRoofs(top, d);
    assert.equal(top[0], expected);
  }
});

test('divided roads move a post and its light together only on a clear outside kerb', () => {
  // Two real 9 m sprites from 11_06. One faces a clear verge, one a junction.
  const original = new Float32Array([-1297.5564, 9, -5569.999, -1273.2531, 9, -6310.3926,
    -1297.5564, 8, -5569.999, -1941, 9, -5850]);
  const p = original.slice(), plan = streetPlan({ ...toa, walks: [NORTH_WALK] });
  const input = { ...toa, trees: [], lamps: { p } };
  const builds = [];
  assert.equal(streets(input, plan, null, (_, build) => builds.push(build)), 1);
  assert.ok(Math.abs(Math.hypot(p[0] - original[0], p[2] - original[2]) - 10.25) < 0.002);
  assert.deepEqual(p.slice(3), original.slice(3));
  const [x, y, z] = p;
  // The worker transfers the light positions before the first tile job.
  structuredClone(p, { transfer: [p.buffer] });
  for (let i = 0; i < 2; i++) {
    const heads = [];
    for (const build of builds) for (const mesh of buildTile(build).meshes)
      for (let j = 0; j < mesh.p.length / 3; j++) if (mesh.c[j * 4 + 3] === 245)
        heads.push(mesh.p.slice(j * 3, j * 3 + 3));
    assert.equal(heads.length, 20);
    assert.ok(heads.every(([u, h, v]) => Math.hypot(u - x, h - y, v - z) < 0.5));
  }
});

test('street and service lane centre lines stay open at 0.5 m intervals', () => {
  for (const { x, z, size, lines, full } of areas) {
    const counts = [0, 0];
    for (const { pts, v } of lines) {
      if (v !== 1 && v !== 4) continue;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = pts[i - 1], dx = pts[i][0] - a, dz = pts[i][1] - b, len = Math.hypot(dx, dz);
        for (let u = 0; u < len; u += 0.5) {
          const px = a + dx * u / len, pz = b + dz * u / len;
          if (px < x || px >= x + size || pz < z || pz >= z + size) continue;
          if (siteHeight(full.patches, px, pz, 4.2) > 0.25) assert.fail('Obstructed road ' + [v, px, pz]);
          counts[+(v === 4)]++;
        }
      }
    }
    assert.ok(counts.every(c => c > 10000));
  }
});

test('the mall retains its pedestrian strip and both rounded entrances clear the Yishun driveway', () => {
  for (const mode of ['full', 'light']) {
    const { patches, meshes } = toa[mode];
    // The path is 2.5 m wide between the two parallel shopfronts.
    for (let x = -1114; x <= -965; x += 0.25) for (let v = -1.25; v <= 1.25; v += 0.25)
      assert.equal(siteHeight(patches, x, -5524.5 + v), 0.1);
    const mall = meshes.filter(m => m.w.some((t, i) => i % 4 === 0 && t === FINISH.mall));
    assert.equal(mall.length, 1);
    for (let x = -2795; x < -2776; x += 0.25) {
      const z = -15969 + 1.5 * (x + 2806.5) / 35;
      for (let v = -4.125; v <= 4.125; v += 0.25)
        assert.equal(siteHeight(yishun[mode].patches, x, z + v), 0);
    }
  }
  for (const except of ['178', '183']) {
    const partial = matchTiles(blocks.filter(b => b.number !== except), toa.near, toa.ghosts);
    const { builders, plan } = planTiles(partial, { ...toa, trees: [], walks: [] });
    const n = plan.tiles.findIndex(t => t.blocks.includes(except === '178' ? '183' : '178'));
    const { meshes } = buildTile(builders[n], plan.tiles[n].id);
    assert.ok(!meshes.some(m => m.w.some((t, i) => i % 4 === 0 && t === FINISH.mall)));
  }
});

test('no elevated MRT centre or rail edges pass through the new blocks', () => {
  const { tracks } = JSON.parse(inflateRawSync(read('public/island/rail.bin')));
  const patches = areas.flatMap(a => a.full.patches);
  let count = 0;
  for (const [, , loose, flat] of tracks) {
    if (loose) continue;
    const prev = [0, 0, 0, 0, 0];
    for (let i = 0; i < flat.length; i += 6) {
      const x = prev[0] / 10, z = prev[1] / 10;
      for (let j = 0; j < prev.length; j++) prev[j] += flat[i + j];
      if (!i || !areas.some(a => x >= a.x - 150 && x <= a.x + a.size + 150 && z >= a.z - 150 && z <= a.z + a.size + 150)) continue;
      const dx = prev[0] / 10 - x, dz = prev[1] / 10 - z, len = Math.hypot(dx, dz);
      for (let u = 0; u < len; u += 0.5) for (const w of [-prev[3] / 100, 0, prev[4] / 100]) {
        const a = x + (u * dx - w * dz) / len, b = z + (u * dz + w * dx) / len;
        assert.ok(siteHeight(patches, a, b, prev[2] / 100 + 6) < 0.25);
        count++;
      }
    }
  }
  assert.ok(count > 1000);
});

test('both profiles stay inside the sector with identical clearance, finite faces and consistent winding', () => {
  const cost = meshes => meshes.flatMap(buffers).reduce((n, b) => n + b.byteLength, 0);
  for (const { full, light, x, z, size } of areas) {
    assert.deepEqual(full.patches, light.patches);
    assert.ok(cost(light.meshes) < cost(full.meshes) * 0.85);
    for (const { name, p, t, n8, box, x: ids } of [...full.meshes, ...light.meshes]) {
      assert.ok(box[0] >= x && box[2] >= z && box[3] <= x + size && box[5] <= z + size, name);
      assert.ok(p.every(Number.isFinite) && t.every(Number.isFinite));
      for (let j = 0; j < ids.length; j += 3) {
        const a = ids[j] * 3, b = ids[j + 1] * 3, c = ids[j + 2] * 3, k = ids[j] * 4;
        const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
        const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
        const dot = (dy * w - dz * v) * n8[k] + (dz * u - dx * w) * n8[k + 1] + (dx * v - dy * u) * n8[k + 2];
        if (!(dot > 0)) assert.fail(name + ' triangle ' + j / 3);
      }
    }
  }
  assert.equal(toa.full.meshes.filter(m => m.name.startsWith('Paving ')).length, 7);
  assert.ok(!yishun.full.meshes.some(m => m.name.startsWith('Paving ')));
});
