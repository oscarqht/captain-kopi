import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { works } from '../src/island/airport.js';
import { buffers } from '../src/island/build.js';
import { FINISH, siteHeight } from '../src/island/buonaVistaSite.js';
import { at, frame, planting } from '../src/island/scenery/geometry.js';
import { housing } from '../src/island/scenery/housing.js';
import { locateScenery, sectorWalks, SITES } from '../src/island/scenery/sites.js';
import { streets, streetPlan } from '../src/island/scenery/streets.js';
import { input, lots, scenery } from './fixtures/west.js';

const sectors = [input(8), input(9)];
const full = sectors.map(data => scenery(data));
const light = sectors.map(data => scenery(data, true));

test('only two sectors opt in, each with independent city replacements and road zones', () => {
  const { grid: [x, z, size], sectors: grid } = JSON.parse(readFileSync(new URL('../public/island/index.json', import.meta.url)));
  const covered = grid.filter(([c, r]) => sectorWalks(x + c * size, z + r * size, size).length);
  assert.deepEqual(covered.map(([c, r]) => [c, r]), [[8, 7], [9, 7]]);
  assert.equal(lots.length, 32);
  assert.equal(lots.length, SITES.length);
  assert.deepEqual(full.map(s => s.removed.size), [4, 28]);
  const ids = full.flatMap(s => s.replaced);
  assert.equal(new Set(ids).size, 32);
  for (const lot of lots) assert.ok(ids.includes(lot.id));
  for (const [i, sector] of sectors.entries()) {
    assert.deepEqual(full[i].replaced, light[i].replaced);
    for (const ghost of full[i].removed) assert.ok(sector.ghosts.includes(ghost));
    for (const { name, box } of full[i].meshes) {
      assert.ok(box[0] >= sector.x && box[3] <= sector.x + size, name);
      assert.ok(box[2] >= sector.z && box[5] <= sector.z + size, name);
    }
  }
});

test('ambiguous, inner or stale matches retain the base model and collision independently', () => {
  const a = lots[0], b = lots[1];
  const record = site => ({ id: site.id, cx: site.at[0], cz: site.at[1], h: site.at[2], pts: site.pts });
  const one = record(a), two = record(b);
  for (const candidates of [[one, one], [{ ...one, inner: true }], [{ ...one, h: 999 }]]) {
    assert.deepEqual(locateScenery([...candidates, two]).map(l => l.id), [b.id]);
  }
  const data = { ...sectors[0], walks: [], lines: [], near: [], lots: [a, b] };
  const twin = { ...one, pts: [...one.pts].reverse() };
  const rotated = { ...two, pts: [...two.pts.slice(1), two.pts[0]] };
  for (const candidates of [[one, twin], [{ ...one, pts: one.pts.slice(1) }], [{ ...one, h: 999 }]]) {
    const result = scenery({ ...data, ghosts: [...candidates, rotated] });
    assert.deepEqual(result.replaced, [b.id]);
    assert.deepEqual([...result.removed], [rotated]);
    assert.ok(!result.meshes.some(m => m.name.startsWith('Star Vista')));
  }
  assert.deepEqual(scenery({ ...data, ghosts: [twin, rotated] }).replaced, [a.id, b.id]);
});

test('20 Holland blocks keep one entrance level plus the recorded number of upper storeys on both facades', () => {
  const expected = {
    'Holland Ave': { 2: 22, 8: 22, 9: 22, 10: 14, 12: 22 },
    'Holland Dr': { 11: 22, 13: 22, '18A': 40, '18B': 34, '18C': 40, '18D': 40, 20: 25, 21: 25,
      40: 4, 41: 4, 42: 4, 43: 4, 45: 4, 46: 4, 47: 4 },
  };
  const plan = streetPlan(sectors[1]);
  const blocks = lots.filter(l => l.model === 'housing');
  assert.equal(blocks.length, 20);
  for (const lot of blocks) {
    const { street, number, levels, paint, year } = lot, modern = String(number).startsWith('18');
    assert.equal(levels, expected[street][number]);
    delete expected[street][number];
    assert.equal(year, modern ? 2010 : [9, 10].includes(number) ? 1973 : 1974);
    const main = works(), fine = works();
    const height = housing(main, fine, lot, false, plan);
    const m = main.done(), rows = new Map();
    assert.ok(fine.done() && height < m.box[4] && m.box[4] - height < 5);
    const types = paint === 'brick' ? [FINISH.walkup, FINISH.gallery] : [FINISH.flats, FINISH.corridor];
    for (let i = 0; i < m.w.length / 4; i++) {
      const k = m.w[i * 4];
      if (!rows.has(k)) rows.set(k, new Set());
      rows.get(k).add(m.t[i * 2 + 1]);
    }
    for (const type of types) assert.deepEqual(rows.get(type), new Set([0, levels - 1]), street + ' ' + number);
    if (modern) assert.ok(rows.has(FINISH.grille));
  }
});

test('the theatre and three bridges leave separate vertical gaps, even on light devices', () => {
  const f = frame(-7892, -1740, Math.sin(-2.075), Math.cos(-2.075));
  for (const [{ patches }] of [full, light]) {
    const height = (v, y) => siteHeight(patches, ...at(f, -5, v), y);
    for (const [bottom, v] of [[38, 6], [65, 17], [87.4, 23]]) {
      assert.ok(height(v, bottom - 2) < bottom - 2);
      assert.ok(height(v, bottom) >= bottom + 4);
    }
    // At this point 15 m is above the vaulted entrance and below the sphere.
    assert.equal(height(28, 15), 10.4);
    assert.ok(height(28, 28) >= 35);
    assert.ok(height(17, 50) < 45 && height(17, 66) > 69);
  }
});

test('road and service-lane centrelines stay clear of projecting awnings and buildings', () => {
  const totals = { 1: 0, 4: 0 };
  for (const [index, { lines, x: origin, size }] of sectors.entries()) {
    const { patches } = full[index];
    for (const { pts, v } of lines) {
      if (v !== 1 && v !== 4) continue;
      for (let i = 1; i < pts.length; i++) {
        const [x, z] = pts[i - 1], dx = pts[i][0] - x, dz = pts[i][1] - z, len = Math.hypot(dx, dz);
        for (let j = 0; j < len; j += 0.5) {
          const a = x + dx * j / len, b = z + dz * j / len;
          if (a < origin || a >= origin + size || a < -8450 || a > -6700 || b < -3490 || b > -1470) continue;
          const h = siteHeight(patches, a, b, 4.2);
          if (h > 0.25) assert.fail('Road ' + v + ' at ' + [a, b, h]);
          totals[v]++;
        }
      }
    }
  }
  assert.ok(totals[1] > 40000 && totals[4] > 90000);
});

test('both sides and the centre of each elevated MRT span clear the local collision grids', () => {
  const { tracks } = JSON.parse(inflateRawSync(readFileSync(new URL('../public/island/rail.bin', import.meta.url))));
  const patches = full.flatMap(s => s.patches);
  let count = 0;
  for (const [, , loose, flat] of tracks) {
    if (loose) continue;
    const prev = [0, 0, 0, 0, 0];
    for (let i = 0; i < flat.length; i += 6) {
      const x = prev[0] / 10, z = prev[1] / 10;
      for (let j = 0; j < prev.length; j++) prev[j] += flat[i + j];
      if (!i || x < -8390 || z < -3250 || x > -6900 || z > -1470) continue;
      const dx = prev[0] / 10 - x, dz = prev[1] / 10 - z, len = Math.hypot(dx, dz);
      for (let j = 0; j < len; j += 0.5) for (const w of [-prev[3] / 100, 0, prev[4] / 100]) {
        const a = x + (j * dx - w * dz) / len, b = z + (j * dz + w * dx) / len;
        assert.ok(siteHeight(patches, a, b, prev[2] / 100 + 6) < 0.25);
        count++;
      }
    }
  }
  assert.ok(count > 20000);
});

test('road dressing can run alone and clips at sector seams, driveways and junctions', () => {
  const road = { pts: [[-96, 0], [96, 0]], w: 8, v: 4 };
  const crossing = { pts: [[-32, -45], [-32, 55]], w: 6, v: 4 };
  const drive = { pts: [[40, 0], [40, 21]], w: 5, v: 1 };
  const walks = [{ path: road.pts, radius: 14 }];
  const data = { near: [], ghosts: [], lots: [], lines: [road, crossing, drive], walks, z: -64, size: 128 };
  for (const x of [-128, 0]) {
    const tree = planting(0, 0, [[15, 5.1, 1], [15, 20, 1]]);
    const lamps = { p: new Float32Array([[18, 9, 5], [18, 6, 5], [40, 9, 5]].flat()) };
    const input = { ...data, lamps, trees: [tree], x }, meshes = [];
    const posts = streets(input, streetPlan(input), (s, name) => {
      const m = s.done();
      if (m) meshes.push({ ...m, name });
    });
    assert.equal(posts, x === 0 ? 1 : 0);
    assert.ok(meshes.length);
    let seam = false;
    for (const { name, p } of meshes) if (name.startsWith('Paving ')) {
      for (let i = 0; i < p.length; i += 3) {
        const u = p[i], v = p[i + 2];
        if (u === 0) seam = true;
        assert.ok(u >= x && u <= x + 128);
        assert.ok(Math.abs(v) >= 4 && Math.abs(u + 32) >= 3);
        if (v > 0) assert.ok(Math.abs(u - 40) >= 2.5);
      }
    }
    assert.ok(seam);
    if (!x) assert.equal(tree.tree.length, 16);
  }
  assert.equal(scenery({ ...data, x: 0, walks: [] }).meshes.length, 0);

  // Check the actual seam too. The two files round road vertices independently.
  // Compare the edges of the kerb and paving, not the triangles inside the verge.
  for (const finish of [FINISH.solid, FINISH.stone, FINISH.paving]) {
    const [west, east] = full.map(({ meshes }) => {
      const ends = new Set();
      for (const { name, p, w } of meshes) if (name.startsWith('Paving ')) {
        for (let i = 0; i < p.length / 3; i++) {
          if (p[3 * i] === sectors[1].x && w[i * 4] === finish) ends.add(p[3 * i + 2]);
        }
      }
      return [...ends].sort((a, b) => a - b);
    });
    assert.ok(west.length > 0);
    assert.equal(west.length, east.length);
    assert.ok(west.every((z, i) => Math.abs(z - east[i]) < 0.1));
  }
});

test('light mode cuts geometry and preserves collisions, triangle winding and finite coordinates', () => {
  for (const [i, { meshes, patches }] of full.entries()) {
    assert.deepEqual(light[i].patches, patches);
    const cost = list => list.flatMap(buffers).reduce((n, b) => n + b.byteLength, 0);
    assert.ok(cost(light[i].meshes) < cost(meshes) * 0.9);
    for (const { name, p, x, n8, t } of [...meshes, ...light[i].meshes]) {
      assert.ok(p.every(Number.isFinite) && t.every(Number.isFinite));
      assert.equal(x.length % 3, 0);
      for (let j = 0; j < x.length; j += 3) {
        const a = x[j] * 3, b = x[j + 1] * 3, c = x[j + 2] * 3, k = x[j] * 4;
        const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
        const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
        const dot = (dy * w - dz * v) * n8[k] + (dz * u - dx * w) * n8[k + 1] + (dx * v - dy * u) * n8[k + 2];
        if (!(dot > 0)) assert.fail(name + ' triangle ' + j / 3);
      }
    }
  }
});
