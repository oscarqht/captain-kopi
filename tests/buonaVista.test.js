import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { inside } from '../src/outline.js';
import { BUONA_VISTA, FINISH, siteHeight } from '../src/island/buonaVistaSite.js';
import { buildBuonaVista } from '../src/island/buonaVista.js';

// Read the actual outlines in city.js order. Fail visibly if the base map is rebaked.
function footprints() {
  const data = readFileSync(new URL('../src/data/buildings.bin', import.meta.url));
  const lots = BUONA_VISTA.map(() => []);
  let offset = 4;
  for (let id = 0; id < data.readUInt32LE(0); id++) {
    const count = data[offset], h = data.readUInt16LE(offset + 2) / 10;
    offset += 6;
    const start = offset;
    offset += 4 * count;
    if (!BUONA_VISTA.some(site => site[2] === h)) continue;
    const pts = Array.from({ length: count }, (_, i) =>
      [data.readInt16LE(start + 4 * i) / 2, data.readInt16LE(start + 4 * i + 2) / 2]);
    const centre = axis => pts.reduce((sum, p) => sum + p[axis], 0) / count;
    BUONA_VISTA.forEach(([x, z, height], i) => {
      if (h === height && Math.abs(x - centre(0)) < 1 && Math.abs(z - centre(1)) < 1) lots[i].push({ id, pts });
    });
  }
  for (const matches of lots) assert.equal(matches.length, 1);
  return lots.flat();
}
const lots = footprints(), trees = [];
const { meshes, patches } = buildBuonaVista(lots, trees);
const byName = name => meshes.find(m => m.name === name);

test('three local outlines, including the two corresponding Ghim Moh Link addresses', () => {
  assert.equal(new Set(lots.map(b => b.id)).size, 3);
  assert.ok(inside(lots[0].pts, -7770, -2586));
  assert.ok(inside(lots[1].pts, -8125, -2859));
  assert.ok(inside(lots[2].pts, -8032, -2779));
  for (const m of meshes) {
    assert.ok(m.box[0] >= -10240 && m.box[3] < -7680 && m.box[2] >= -3840 && m.box[5] < -1280);
  }
});

test('each tower has one void deck, 39 upper levels on both bay types and a screened crown', () => {
  for (const n of [22, 23]) {
    const m = byName('Ghim Moh ' + n);
    assert.equal(m.box[4], 125);
    for (const finish of [FINISH.flats, FINISH.corridor, FINISH.vent, FINISH.grille]) {
      const rows = new Set(), heights = new Set();
      for (let i = 0; i < m.w.length; i += 4) if (m.w[i] === finish) {
        rows.add(m.t[i / 2 + 1]);
        heights.add(m.p[3 * i / 4 + 1]);
      }
      assert.ok(rows.size && heights.size);
      if (finish === FINISH.flats || finish === FINISH.corridor) {
        assert.deepEqual([...rows].sort((a, b) => a - b), [0, 39]);
        assert.equal(Math.round(Math.min(...heights) * 10), 44);
      }
    }
  }
});

test('collision follows both spans of the mall, the crowns and the edges of the site', () => {
  assert.equal(byName('Star Vista hall').box[4], 75);
  const height = y => siteHeight(patches, -7776, -2580, y);
  assert.ok(height(11) < 1 && height(23.1) < 1);
  assert.ok(height(23.2) > 70 && height() === height(23.2));
  assert.ok(siteHeight(patches, -7814, -2580, 10) > 10);
  for (const [x, z] of [[-8125, -2859], [-8032, -2779]]) assert.ok(siteHeight(patches, x, z, 4) >= 120);
  for (const [x, z] of [[-7776, -2638], [-8069, -2846], [-7700, -2600], [0, 0]]) assert.equal(siteHeight(patches, x, z), 0);
});

test('both elevated tracks clear the mall at train and canopy height', () => {
  const { tracks } = JSON.parse(inflateRawSync(readFileSync(new URL('../public/island/rail.bin', import.meta.url))));
  let count = 0;
  for (const [, , loose, flat] of tracks) {
    if (loose) continue;
    const at = [0, 0, 0, 0, 0];
    let sampled = false;
    for (let i = 0; i < flat.length; i += 6) {
      const x = at[0] / 10, z = at[1] / 10;
      for (let j = 0; j < at.length; j++) at[j] += flat[i + j];
      if (!i || Math.hypot(x + 7791, z + 2634) > 160) continue;
      const dx = at[0] / 10 - x, dz = at[1] / 10 - z, len = Math.hypot(dx, dz);
      for (let s = 0; s < len; s += 0.5) {
        for (const width of [-at[3] / 100, 0, at[4] / 100]) {
          const a = x + (s * dx - width * dz) / len, b = z + (s * dz + width * dx) / len;
          assert.equal(siteHeight(patches, a, b, at[2] / 100 + 6), 0);
          sampled = true;
        }
      }
    }
    if (sampled) count++;
  }
  assert.equal(count, 2);
});

test('kerbs leave the mapped carriageway and its service loop open', () => {
  // Centreline points and widths in s/08_07, including the return by the lobby.
  const link = [[-8139, -2897.5], [-8083.5, -2856.5], [-8069, -2846], [-8053, -2833.5], [-8036, -2819.5], [-8016, -2804]];
  const loop = [[-8053, -2833.5], [-8060, -2834.5], [-8067.5, -2833.5], [-8072.5, -2837.5], [-8073, -2840.5], [-8069, -2846]];
  const clear = (x, z, road, halfWidth) => {
    for (let i = 1; i < road.length; i++) {
      const [a, b] = road[i - 1], dx = road[i][0] - a, dz = road[i][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      assert.ok(Math.hypot(x - a - t * dx, z - b - t * dz) >= halfWidth, [x, z, i].join(','));
    }
  };
  const { p } = byName('Ghim Moh Link');
  for (let i = 0; i < p.length; i += 3) {
    clear(p[i], p[i + 2], link, 4.125);
    clear(p[i], p[i + 2], loop, 2.5);
  }
  assert.ok(trees[0].tree.length > 0);
});

test('the worker returns finite, nondegenerate triangles with consistent winding', () => {
  for (const { name, x, p, n8, t } of meshes) {
    assert.ok(t.every(Number.isFinite) && p.every(Number.isFinite), name);
    assert.equal(x.length % 3, 0);
    for (let i = 0; i < x.length; i += 3) {
      const a = x[i] * 3, b = x[i + 1] * 3, c = x[i + 2] * 3, k = x[i] * 4;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
      const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
      const dot = (dy * w - dz * v) * n8[k] + (dz * u - dx * w) * n8[k + 1] + (dx * v - dy * u) * n8[k + 2];
      assert.ok(dot > 0, name + ' triangle ' + i / 3);
    }
  }
});
