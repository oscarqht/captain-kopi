import { inside, outset } from '../outline.js';
import { random } from './build.js';
import { GRID } from './roofs.js';
import { box, face, paint, stroke, works, PLAIN, LEAF, ASPHALT, PAVERS, LAMP } from './airport.js';
import { bush, letters, sprig, FLOWERS, GREENS } from './changi.js';
import { BROAD, SHRUB } from './sprays.js';

// Runs in the worker, with each sector of the map that Changi reaches into: the roads round the terminals laid out properly, with kerbs, lanes,
// crossings and signs, and planting along them. The map gives the middle of each road and how wide it is; the rest is the game's own.
const { abs, ceil, floor, hypot, max, min, round, sqrt } = Math;
const WHITE = [150, 151, 148], YELLOW = [196, 128, 8], KERB = [128, 126, 118], STEEL = [92, 98, 102], TAR = [24, 25, 27], SLAB = [120, 108, 88], BLUE = [8, 40, 92]; // linear bytes
const CELL = 640, SPOT = 8, HEART = [[14430, -8180, 1050], [13960, -6080, 620]]; // metres: how the pieces are cut up to be drawn; a square of the plan; where people drive up to the terminals, and how far round that the planting goes
const steps = (f, k = 10) => { let x = 0, z = 0; const out = []; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; out.push([x / k, z / k]); } return out; };

/** What planes need, from the airport's own file: squares of 8 m that nothing may grow or stand on. */
function airside(d, x, z, size) {
  const n = size / SPOT, no = new Uint8Array(n * n), hard = new Uint8Array(n * n), mark = (px, pz, r, on = no) => { const c0 = max(0, floor((px - r - x) / SPOT)), c1 = min(n - 1, floor((px + r - x) / SPOT)), r0 = max(0, floor((pz - r - z) / SPOT)), r1 = min(n - 1, floor((pz + r - z) / SPOT)); for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) if (hypot(x + (i + 0.5) * SPOT - px, z + (j + 0.5) * SPOT - pz) < r + SPOT * 0.7) on[j * n + i] = 1; };
  const along = (P, r, every, on) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= l; s += every) mark(a[0] + ((b[0] - a[0]) * s) / (l || 1), a[1] + ((b[1] - a[1]) * s) / (l || 1), r, on); } };
  const by = (P, r) => { let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity; for (const [u, v] of P) { a = min(a, u); b = max(b, u); c = min(c, v); e = max(e, v); } return b > x - r && a < x + size + r && e > z - r && c < z + size + r; };
  for (const f of d.lines) { const P = steps(f); if (by(P, 60)) along(P, 58, 24); } for (const [ax, az, bx, bz] of d.runways) { const l = hypot(bx - ax, bz - az), ex = ((bx - ax) / l) * 1100, ez = ((bz - az) / l) * 1100; along([[ax / 10 - ex, az / 10 - ez], [bx / 10 + ex, bz / 10 + ez]], 240, 90); along([[ax / 10, az / 10], [bx / 10, bz / 10]], 34, 24, hard); }
  const fill = (P) => { const X = P.map((p) => p[0]), Z = P.map((p) => p[1]); for (let j = max(0, floor((min(...Z) - z) / SPOT)); j <= min(n - 1, floor((max(...Z) - z) / SPOT)); j++) for (let i = max(0, floor((min(...X) - x) / SPOT)); i <= min(n - 1, floor((max(...X) - x) / SPOT)); i++) if (inside(P, x + (i + 0.5) * SPOT, z + (j + 0.5) * SPOT)) no[j * n + i] = hard[j * n + i] = 1; };
  for (const [, f] of d.pave) { const P = steps(f); if (by(P, 10)) { fill(P); along([...P, P[0]], 8, 8); } }
  const look = (plan) => (px, pz) => plan[min(n - 1, max(0, floor((pz - z) / SPOT))) * n + min(n - 1, max(0, floor((px - x) / SPOT)))] === 1; return [look(no), look(hard)];
}

/** Roads near a place, to ask what is on one. */
export function finder(roads) {
  const map = new Map(), key = (i, j) => i * 8192 + j, C = 24;
  roads.forEach((r, id) => { for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.01) continue; const s = { a, l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, h: r.w / 2, id }, p = s.h + 8; for (let u = floor((min(a[0], b[0]) - p) / C); u <= floor((max(a[0], b[0]) + p) / C); u++) for (let v = floor((min(a[1], b[1]) - p) / C); v <= floor((max(a[1], b[1]) + p) / C); v++) { const k = key(u, v); (map.get(k) || map.set(k, []).get(k)).push(s); } } });
  /** Is a place on a road other than id, by more than edge metres? along: only roads that do not run this way. */
  return (x, z, id, edge = 0, along = null) => (map.get(key(floor(x / C), floor(z / C))) || []).some((s) => { if (s.id === id || (along && abs(s.dx * along[0] + s.dz * along[1]) > 0.9)) return false; const u = (x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz, t = max(0, min(s.l, u)); return hypot(x - s.a[0] - s.dx * t, z - s.a[1] - s.dz * t) < s.h - edge; });
}

/** A road as places no more than 6 m apart, each with the way to its right. */
function walk(pts, every = 6) {
  const out = []; let s = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; const n = max(1, ceil(l / every)); for (let j = out.length ? 1 : 0; j <= n; j++) out.push({ x: a[0] + ((b[0] - a[0]) * j) / n, z: a[1] + ((b[1] - a[1]) * j) / n, s: s + (l * j) / n }); s += l; }
  out.forEach((p, i) => { const a = out[max(0, i - 1)], b = out[min(out.length - 1, i + 1)], l = hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l; }); return out;
}
const beside = (p, u) => [p.x - p.dz * u, p.z + p.dx * u];

/**
 * air: the airport's file. plot(x, z): below 0 where there is water, a building or a road, otherwise how green it is. posts: x and z of the street lamps.
 * Gives { cells: [{ x, z, works, greens, marks }], trees: [x, z, size, 1 for a palm, ...] }.
 */
export function grounds({ air, x, z, size, lines, decks, plot, top, posts, light, seed }) {
  const cells = new Map(), rnd = random(seed), mine = (px, pz) => px >= x && pz >= z && px < x + size && pz < z + size;
  const cell = (px, pz) => { const i = floor((px - x) / CELL), j = floor((pz - z) / CELL), k = j * 64 + i; let c = cells.get(k); if (!c) cells.set(k, (c = { x: x + (i + 0.5) * CELL, z: z + (j + 0.5) * CELL, w: works(), g: works(), m: paint() })); return c; }; // w: what stands there, g: what grows there, m: what is painted
  const [planes, hard] = airside(air, x, z, size), zone = (px, pz) => HEART.some(([a, b, r]) => hypot(px - a, pz - b) < r * 1.75), heart = (px, pz) => HEART.some(([a, b, r]) => hypot(px - a, pz - b) < r), roof = (px, pz) => top[min(GRID - 1, max(0, floor(((pz - z) / size) * GRID))) * GRID + min(GRID - 1, max(0, floor(((px - x) / size) * GRID)))];
  const halls = air.halls.flatMap((h) => [...h[1], ...h[3]]).map((f) => outset(steps(f), 2.2)); if (air.jewel) halls.push(outset(steps(air.jewel[0]), 2)); const boxes = halls.map((P) => [min(...P.map((p) => p[0])), max(...P.map((p) => p[0])), min(...P.map((p) => p[1])), max(...P.map((p) => p[1]))]), built = (px, pz) => halls.some((P, i) => px > boxes[i][0] && px < boxes[i][1] && pz > boxes[i][2] && pz < boxes[i][3] && inside(P, px, pz));
  const roads = lines.filter((l) => (l.v === 4 && l.w >= 5 && l.pts.some(([a, b]) => zone(a, b))) || (l.v === 1 && l.w >= 4.5 && l.pts.some(([a, b]) => zone(a, b) || planes(a, b)))), on = finder(roads), above = finder(decks), quad = (S, a, b, hw0, hw1, y, col, what, tone, u0 = -hw0, u1 = hw1) => { const p = beside(a, u0), q = beside(a, u1), r = beside(b, u1), t = beside(b, u0); face(S, [[p[0], y, p[1]], [q[0], y, q[1]], [r[0], y, r[1]], [t[0], y, t[1]]], [0, 1, 0], col, what, [[u0, a.s], [u1, a.s], [u1, b.s], [u0, b.s]], 0, tone); };
  const free = (px, pz) => !planes(px, pz) && !built(px, pz), dry = (px, pz) => mine(px, pz) && plot(px, pz) >= 0 && free(px, pz) && !on(px, pz, -1, -1.6) && !above(px, pz, -1, -4.5), trees = [], strips = [];

  roads.forEach((r, id) => {
    const P = walk(r.pts), h = r.w / 2, main = r.v === 4, lanes = main ? max(1, round(r.w / 3.6)) : 1, close = r.pts.some(([a, b]) => heart(a, b)); let dash = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, dx: b.dx, dz: b.dz }; if (!mine(m.x, m.z) || (main ? !zone(m.x, m.z) || planes(m.x, m.z) : hard(m.x, m.z)) || roof(m.x, m.z) > 0 || built(m.x, m.z)) continue;
      const C = cell(m.x, m.z), y = main ? 0.045 : 0.04, len = b.s - a.s; quad(C.w, a, b, h, h, y, TAR, ASPHALT, lanes); if (!close && light) continue;
      for (const e of [-1, 1]) { // the edge: a line, then a kerb with a strip of paving behind it
        const [ex, ez] = beside(m, e * (h - 0.35)), [kx, kz] = beside(m, e * (h + 0.6)); if (on(ex, ez, id, 0.2)) continue;
        if (main) stroke(C.m, [beside(a, e * (h - 0.35)), beside(b, e * (h - 0.35))], 0.07, r.w > 9 ? WHITE : YELLOW, y + 0.012);
        if (!close || light || planes(kx, kz) || on(kx, kz, id, -0.2) || built(kx, kz)) continue;
        const o = [h, h + 0.32].map((v) => e * v), hi = 0.17, A0 = beside(a, o[0]), B0 = beside(b, o[0]), A1 = beside(a, o[1]), B1 = beside(b, o[1]), n = [-m.dz * e, 0, m.dx * e];
        face(C.w, [[A0[0], 0, A0[1]], [B0[0], 0, B0[1]], [B0[0], hi, B0[1]], [A0[0], hi, A0[1]]], n.map((v) => -v), KERB); face(C.w, [[A0[0], hi, A0[1]], [B0[0], hi, B0[1]], [B1[0], hi, B1[1]], [A1[0], hi, A1[1]]], [0, 1, 0], KERB);
        if (main) { const g = [h + 0.32, h + 2.1].map((v) => e * v), [gx, gz] = beside(m, e * (h + 2.3)); if (!on(gx, gz, id, -0.2)) quad(C.w, a, b, 0, 0, hi - 0.03, SLAB, PAVERS, 0, min(...g), max(...g)); }
      }
      if (!main) continue;
      for (let k = 1; k < lanes; k++) { const u = -h + (r.w * k) / lanes, [qx, qz] = beside(m, u); if (on(qx, qz, id, 0.2, [m.dx, m.dz])) continue; const wide = lanes === 2 && r.w < 9; if (floor(a.s / 6) % 2 && !wide) continue; const t = min(1, 3 / len), c = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: b.dx, dz: b.dz }; stroke(C.m, [beside(a, u), beside(c, u)], 0.065, WHITE, y + 0.012); }
      if (close && lanes > 1 && (dash += len) > 74 && !on(m.x, m.z, id, -6, [m.dx, m.dz])) { dash = 0; for (let k = 0; k < lanes; k++) { const u = -h + (r.w * (k + 0.5)) / lanes, at = (v, s) => [m.x - m.dz * (u + v) + m.dx * s, m.z + m.dx * (u + v) + m.dz * s]; stroke(C.m, [at(0, -2.2), at(0, 1.2)], 0.09, WHITE, y + 0.012); stroke(C.m, [at(-0.5, 0.7), at(0, 2.2), at(0.5, 0.7)], 0.1, WHITE, y + 0.012); } }
      if (close && main) strips.push([m, h, id, r.w]);
    }
    if (main && close && !light && r.w > 11) for (let i = 8; i < P.length - 8; i += 26) { // signs over the road
      const p = P[i], w = h + 1.1, ends = [-w, w].map((u) => beside(p, u)); if (!mine(p.x, p.z) || ends.some(([a, b]) => on(a, b, id, -0.6) || !free(a, b) || roof(a, b) > 0 || above(a, b, -1, -3)) || above(p.x, p.z, -1, -3) || on(p.x, p.z, id, -2, [p.dx, p.dz])) continue;
      const S = cell(p.x, p.z).w, f = { x: p.x, y: 0, z: p.z, dx: -p.dx, dz: -p.dz }; for (const u of [-w, w]) box(S, f, u - 0.16, u + 0.16, 0, 7, -0.16, 0.16, STEEL, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, null]); box(S, f, -w, w, 6.7, 7, -0.14, 0.14, STEEL, [PLAIN, PLAIN, null, null, PLAIN, PLAIN]);
      const names = [['T1', 'T3'], ['T2', 'GATE A'], ['T2', 'T3'], ['T1', 'T2']][floor(i / 26) % 4], pw = min(3.1, w / 2 - 0.3); names.forEach((t, k) => { const u = (k - 0.5) * w * 0.98; box(S, f, u - pw, u + pw, 5.5, 7.5, 0.16, 0.26, k ? BLUE : [6, 70, 40], [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, PLAIN], 60); const o = [p.x + f.dz * u + f.dx * 0.29, p.z - f.dx * u + f.dz * 0.29]; letters(S, t, o[0], 6.5, o[1], f.dx, f.dz, 1.05, WHITE, 230); });
    }
  });

  if (!light) for (const l of lines) if (l.v === 0) { // footpaths, and stripes where they cross a road
    const P = walk(l.pts, 4), h = l.w / 2; let was = false;
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, dx: b.dx, dz: b.dz }; if (!mine(m.x, m.z) || !heart(m.x, m.z) || planes(m.x, m.z) || roof(m.x, m.z) > 0 || built(m.x, m.z)) continue; const over = on(m.x, m.z, -1); if (!over) quad(cell(m.x, m.z).w, a, b, h, h, 0.05, SLAB, PAVERS, 1); else { const C = cell(m.x, m.z); for (let s = 0.3; s < b.s - a.s; s += 1.1) stroke(C.m, [[a.x + m.dx * s - m.dz * 1.6, a.z + m.dz * s + m.dx * 1.6], [a.x + m.dx * s + m.dz * 1.6, a.z + m.dz * s - m.dx * 1.6]], 0.26, WHITE, 0.06); } was = over; }
  }

  for (let i = 0; i < posts.length; i += 2) { // a post under each street lamp
    const px = posts[i], pz = posts[i + 1]; if (!mine(px, pz) || !(light ? heart : zone)(px, pz) || !free(px, pz) || roof(px, pz) > 0 || on(px, pz, -1, 0) || above(px, pz, -1, -2)) continue; const S = cell(px, pz).w, f = { x: px, y: 0, z: pz, dx: 0, dz: 1 }; box(S, f, -0.08, 0.08, 0, 9, -0.08, 0.08, STEEL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); box(S, f, -0.75, 0.75, 8.95, 9.1, -0.14, 0.14, STEEL, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, LAMP], 120);
  }

  // hedges, flowers and palms along the roads to the terminals
  let run = 0; for (const [m, h, id] of strips) for (const e of [-1, 1]) {
    run++; const off = h + 3.3, [px, pz] = beside(m, e * off); if (!dry(px, pz)) continue; const S = cell(px, pz).g, kind = floor(run / 14) % 4, f = { x: px, y: 0, z: pz, dx: m.dx, dz: m.dz };
    if (kind < 2) { const g = kind ? FLOWERS[floor(run / 56) % 2] : GREENS[floor(run / 56) % GREENS.length], a = [-0.75, 0.55, 0.3], c = (u, y, v) => [f.x + f.dz * u + f.dx * v, y, f.z - f.dx * u + f.dz * v], tall = 0.97 + 0.02 * rnd(), wave = (v) => tall + 0.13 * Math.sin((px + m.dx * v) * 0.9) * Math.sin((pz + m.dz * v) * 0.7), q = wave(0) * (light ? 1 : 0.8); if (!light) for (let k = 0; k < 34; k++) { const h = (j) => { const w = Math.sin(px * 12.99 + pz * 78.2 + k * 3.7 + j * 9.1) * 437.58; return w - floor(w); }, v = -2.7 + 5.4 * ((k + h(0)) / 34), kindof = k % 3, y = kindof ? 0.16 + h(1) * 0.55 : wave(v) * 0.84, s = kindof === 1 ? 1 : -1, u = kindof ? s * (0.62 - y * 0.14) : (h(2) - 0.5) * 0.7, n = kindof ? [f.dz * s, 0.45, -f.dx * s] : [f.dz * u, 1, -f.dx * u]; sprig(S, c(u, y, v), [n[0] + (h(3) - 0.5) * 0.8, n[1] + (h(4) - 0.5) * 0.5, n[2] + (h(5) - 0.5) * 0.8].map((w, _, all) => w / hypot(...all)), 0.24 + h(6) * 0.12, h(7) * 6.28, n, g, (kindof ? 0.6 + y * 0.45 : 1.05) * (0.8 + h(8) * 0.45), h(9) < 0.6 ? SHRUB : BROAD); }
      for (const s of [-1, 1]) face(S, [c(s * 0.8, 0, -3), c(s * 0.8, 0, 3), c(s * 0.55, q, 3), c(s * 0.55, q, -3)], [f.dz * s, 0.25, -f.dx * s], g, LEAF, null, 40); face(S, [c(-0.55, q, -3), c(0.55, q, -3), c(0.55, q, 3), c(-0.55, q, 3)], [0, 1, 0], g, LEAF, null, 40); for (const s of [-1, 1]) face(S, [c(-0.8, 0, s * 3), c(0.8, 0, s * 3), c(0.55, q, s * 3), c(-0.55, q, s * 3)], [f.dx * s, 0, f.dz * s], g, LEAF, null, 40); }
    else if (!light || run % 2) for (let v = -2; v <= 2; v += 2) { const r = 0.7 + rnd() * 0.75, [bx, bz] = [px + m.dx * v + (rnd() - 0.5), pz + m.dz * v + (rnd() - 0.5)]; if (dry(bx, bz)) bush(S, bx, -0.05, bz, r, r * 1.05, rnd() < 0.2 ? FLOWERS[floor(rnd() * 3)] : GREENS[floor(rnd() * GREENS.length)], 5, !light); }
    if (run % 3 === 0) { const big = rnd(), [tx, tz] = beside(m, e * (off + 2.6 + ((big * 7.3) % 1) * 1.7)); if (dry(tx, tz)) trees.push(tx, tz, 0.6 + big * 0.42, 1); } // no two alike, and not in a dead straight line
  }
  // lawns in between: rain trees, and shrubs in groups under them
  const gap = light ? 26 : 17; for (let v = gap / 2; v < size; v += gap) for (let u = gap / 2; u < size; u += gap) {
    const px = x + u + (rnd() - 0.5) * gap * 0.9, pz = z + v + (rnd() - 0.5) * gap * 0.9, r = rnd(), n = 1 + floor(rnd() * 4); if (!heart(px, pz) || !dry(px, pz) || plot(px, pz) < 45) continue;
    if (r < 0.34) trees.push(px, pz, 0.7 + rnd() * 0.75, rnd() < 0.3 ? 1 : 0);
    if (r > 0.2 && r < 0.62) { const S = cell(px, pz).g, c = GREENS[floor(rnd() * GREENS.length)]; for (let k = 0; k < n + 1; k++) { const bx = px + (rnd() - 0.5) * 5, bz = pz + (rnd() - 0.5) * 5, q = 0.7 + rnd() * 1.1; if (dry(bx, bz)) bush(S, bx, -0.05, bz, q, q * 0.95, rnd() < 0.14 ? FLOWERS[floor(rnd() * 3)] : c, 5, !light); } }
  }
  // woods, further off: what stands on the skyline behind the runways
  const wild = (a, b) => { const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - floor(v); }, i = floor(a), j = floor(b), f = a - i, g = b - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  const close = light ? 17 : 11.5; for (let v = close / 2; v < size; v += close) for (let u = close / 2; u < size; u += close) { const bx = x + u, bz = z + v, thick = wild(bx / 170, bz / 170) * 0.7 + wild(bx / 52 + 9, bz / 52) * 0.3; if (thick < 0.54 || heart(bx, bz)) continue; const px = bx + (rnd() - 0.5) * close, pz = bz + (rnd() - 0.5) * close; if (hypot(px - 15200, pz + 7500) < 4700 && dry(px, pz) && plot(px, pz) >= 50) trees.push(px, pz, 0.85 + rnd() * 0.85, rnd() < 0.1 ? 1 : 0); }
  return { cells: [...cells.values()].map((c) => ({ x: c.x, z: c.z, works: c.w.done(), greens: c.g.done(), marks: c.m.done() })), trees };
}
