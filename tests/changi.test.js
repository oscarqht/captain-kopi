import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { airfield } from '../src/island/airport.js';
import { grounds } from '../src/island/changiGround.js';
import { sheets } from '../src/island/rain.js';
import { GRID } from '../src/island/roofs.js';
import { inside } from '../src/outline.js';

const data = JSON.parse(inflateRawSync(readFileSync(new URL('../public/island/air/changi.bin', import.meta.url))).toString());
const [full] = airfield(structuredClone(data)), [lite] = airfield(structuredClone(data), { lite: true });
const triangles = (o) => o.chunks.reduce((n, c) => n + (c.works?.x.length || 0), o.jewel.shape.x.length) / 3;

test('every corner of the airport is a real place and every index points at one', () => {
  for (const o of [full, lite]) for (const s of [o.jewel.glass, o.jewel.shape, ...o.chunks.flatMap((c) => [c.works, c.marks])]) {
    if (!s) continue;
    assert.ok(s.p.every(Number.isFinite));
    assert.ok(s.x.every((i) => i < s.p.length / 3));
  }
});

test('phones get a lighter garden and less of the rest', () => {
  assert.ok(lite.jewel.shape.x.length < full.jewel.shape.x.length * 0.6);
  assert.ok(lite.jewel.palms.length + lite.jewel.trees.length < (full.jewel.palms.length + full.jewel.trees.length) * 0.6);
  assert.ok(triangles(lite) < triangles(full));
});

test('what grows in Jewel stays under the glass and out of the rain', () => {
  const { x, z, glass, shape, palms, trees } = full.jewel, roof = (px, pz) => { // the height of the glass right above a place
    const { p, x: ix } = glass; let y = Infinity;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => ix[i + j] * 3), d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-6) continue;
      const u = ((p[b + 2] - p[c + 2]) * (px - p[c]) + (p[c] - p[b]) * (pz - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (px - p[c]) + (p[a] - p[c]) * (pz - p[c + 2])) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) y = Math.min(y, u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1]);
    } return y;
  };
  for (const [set, tall] of [[palms, 11.1], [trees, 10.1]]) for (let i = 0; i < set.length; i += 16) {
    const px = set[i + 12], py = set[i + 13], pz = set[i + 14];
    assert.ok(Math.hypot(px - x, pz - z) > 12);
    const wide = 3 * Math.hypot(set[i], set[i + 2]), least = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => roof(px + a * wide, pz + b * wide)));
    assert.ok(Number.isFinite(least) && py + tall * set[i + 5] < least, `a tree at ${px.toFixed(0)}, ${pz.toFixed(0)} reaches the glass`);
  }
  assert.ok(shape.box[4] < 20);
});

test('the rain in Jewel starts at the edge of the hole, closes up as it falls and lands in the pool', () => {
  for (const [o, light] of [[full, false], [lite, true]]) {
    const { p, flow, x } = sheets(o.jewel.lip, light), hole = []; for (let i = 0; i < o.jewel.lip.length; i += 2) hole.push(Math.hypot(o.jewel.lip[i], o.jewel.lip[i + 1]));
    assert.ok(p.every(Number.isFinite) && flow.every(Number.isFinite) && x.every((i) => i < p.length / 3));
    const last = Math.max(...flow.filter((_, i) => i % 3 === 1));
    for (let i = 0; i < p.length; i += 3) {
      const r = Math.hypot(p[i], p[i + 2]), t = flow[i + 1];
      if (t === 0) { assert.ok(Math.abs(p[i + 1] - 22) < 0.1); assert.ok(r > Math.min(...hole) - 0.3 && r < Math.max(...hole)); }
      if (t === last) { assert.ok(Math.abs(p[i + 1] - 0.95) < 0.1); assert.ok(r < 3); }
    }
  }
  assert.ok(sheets(lite.jewel.lip, true).x.length < sheets(full.jewel.lip).x.length * 0.6);
});

test('the timetable is the one in the file', () => {
  assert.equal(full.moves.length, data.moves.length);
  full.moves.forEach((m, i) => { assert.equal(m.t, data.moves[i].t); assert.deepEqual(m.at, data.moves[i].at); });
});

// A crossroads by Terminal 2, on open grass: what changiGround.js makes of it.
const patch = { x: 14080, z: -8960, size: 2560 }, crossing = [14412, -8010];
const lay = (light) => grounds({ air: data, ...patch, light, seed: 3, posts: [crossing[0] + 20, crossing[1] + 40], top: new Uint16Array(GRID * GRID), plot: () => 90, decks: [{ w: 12, pts: [[14380, -7900], [14380, -8100]] }],
  lines: [{ v: 4, w: 11.75, pts: [[crossing[0], crossing[1] - 160], [crossing[0], crossing[1] + 160]] }, { v: 4, w: 7, pts: [[crossing[0] - 60, crossing[1]], [crossing[0] + 60, crossing[1]]] }, { v: 0, w: 2.5, pts: [[crossing[0] - 30, crossing[1] + 60], [crossing[0] + 30, crossing[1] + 60]] }] });

test('roads by the terminals are laid without gaps in the sums, and phones get fewer things beside them', () => {
  const [a, b] = [lay(false), lay(true)], count = (o, part) => o.cells.reduce((n, c) => n + (c[part]?.x.length || 0) / 3, 0);
  for (const o of [a, b]) for (const c of o.cells) for (const s of [c.works, c.greens, c.marks]) if (s) { assert.ok(s.p.every(Number.isFinite)); assert.ok(s.x.every((i) => i < s.p.length / 3)); }
  assert.ok(count(a, 'works') > 0 && count(a, 'marks') > 0 && count(a, 'greens') > 0);
  assert.ok(count(b, 'works') < count(a, 'works')); assert.ok(count(b, 'greens') < count(a, 'greens'));
});

test('nothing grows on a road, under a raised one, in a building or where planes go', () => {
  const { trees, cells } = lay(false), steps = (f) => { let x = 0, z = 0; const out = []; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; out.push([x / 10, z / 10]); } return out; };
  const spots = []; for (let i = 0; i < trees.length; i += 4) spots.push([trees[i], trees[i + 1]]); for (const { greens } of cells) if (greens) for (let i = 0; i < greens.p.length; i += 3) spots.push([greens.p[i], greens.p[i + 2]]);
  assert.ok(trees.length > 40);
  const halls = data.halls.flatMap((h) => [...h[1], ...h[3]]).map(steps), ways = data.lines.map(steps);
  for (const [px, pz] of spots) {
    assert.ok(!(Math.abs(px - crossing[0]) < 5.8 && Math.abs(pz - crossing[1]) < 150), `on the road at ${px}, ${pz}`);
    assert.ok(!(Math.abs(px - 14380) < 7 && pz < -7900 && pz > -8100));
    assert.ok(!halls.some((P) => inside(P, px, pz)));
  }
  for (let i = 0; i < trees.length; i += 4) for (const P of ways) for (const [wx, wz] of P) assert.ok(Math.hypot(wx - trees[i], wz - trees[i + 1]) > 45);
});

test('sprays of leaves are whole cards on the sheet, and phones do without them', () => {
  const LEAF = 12, sprays = (s) => { let n = 0; for (let i = 0; i < s.w.length; i += 4) if (s.w[i] === LEAF && s.w[i + 1] === 2) { n++; const k = (i / 4) * 2; assert.ok(s.t[k] >= 0 && s.t[k] <= 1 && s.t[k + 1] >= 0 && s.t[k + 1] <= 1); } return n; };
  const inJewel = sprays(full.jewel.shape), beside = (light) => lay(light).cells.reduce((n, c) => n + (c.greens ? sprays(c.greens) : 0), 0);
  assert.ok(inJewel > 4000 && inJewel % 4 === 0); assert.ok(beside(false) > 400);
  assert.equal(sprays(lite.jewel.shape), 0); assert.equal(beside(true), 0);
});
