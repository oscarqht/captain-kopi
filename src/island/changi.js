import { inside, outset } from '../outline.js';
import { random } from './build.js';
import { BROAD, SHRUB } from './sprays.js';
import { box, face, works, GLYPHS, PLAIN, GLASS, SHEET, SKYLIGHT, LAMP, LEAF, POOL, WATER, TARMAC, PAVERS } from './airport.js';

// Runs in the worker, after airport.js has raised the buildings: what makes Changi worth a closer look. The garden inside Jewel, the fronts of the
// terminals, and the furniture round the gates, the tower and the runways. All of it is the game's own; only the outlines come from the map.
const { sin, cos, min, max, abs, hypot, floor, ceil, round, PI } = Math, TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const WHITE = [150, 151, 148], PALE = [118, 122, 123], STONE = [132, 120, 98], METAL = [92, 98, 102], GREY = [58, 60, 62], DARK = [9, 10, 12];
const YELLOW = [196, 128, 8], ORANGE = [205, 62, 8], RED = [140, 12, 9], CREAM = [170, 158, 130]; // linear bytes
export const GREENS = [[22, 70, 10], [38, 96, 12], [14, 52, 14], [70, 104, 12], [18, 82, 28]], FLOWERS = [[170, 26, 60], [196, 92, 8], [178, 150, 160]];

/** Letters standing on a wall that looks along (nx, nz). (x, y, z) is the middle of the line; T: how high they are. */
export function letters(S, text, x, y, z, nx, nz, T, col, glow = 0) {
  const w = T * 0.56, g = T * 0.3, all = text.length * (w + g) - g, half = T * 0.075;
  [...text].forEach((ch, i) => {
    const u0 = -all / 2 + i * (w + g);
    for (const q of GLYPHS[ch] || []) for (let j = 0; j + 3 < q.length; j += 2) {
      const a = [u0 + q[j] * w, (q[j + 1] - 0.5) * T], b = [u0 + q[j + 2] * w, (q[j + 3] - 0.5) * T];
      const l = hypot(b[0] - a[0], b[1] - a[1]), ux = ((b[0] - a[0]) / l) * half, uy = ((b[1] - a[1]) / l) * half;
      const Q = [[a[0] - ux + uy, a[1] - uy - ux], [b[0] + ux + uy, b[1] + uy - ux], [b[0] + ux - uy, b[1] + uy + ux], [a[0] - ux - uy, a[1] - uy + ux]];
      face(S, Q.map(([u, v]) => [x + nz * u, y + v, z - nx * u]), [nx, 0, nz], col, PLAIN, null, glow);
    }
  });
}

/** A spray of leaves, cut out of a flat card that looks along n. (r, spin): how big and turned how far; o: which way it is lit from; k: how light. */
export function sprig(S, [x, y, z], [nx, ny, nz], r, spin, o, col, k, [u0, v0, u1, v1]) {
  let tx = nz, tz = -nx, l = hypot(tx, tz); if (l < 0.05) { tx = 1; tz = 0; l = 1; } tx /= l; tz /= l; const bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx, c = cos(spin) * r, s = sin(spin) * r, i = S.n, q = 127 / (hypot(...o) || 1); S.need(4, 6);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = a * c - b * s, v = a * s + b * c, j = S.n++; S.p.set([x + tx * u + bx * v, y + by * v, z + tz * u + bz * v], j * 3); S.n8.set([o[0] * q, o[1] * q, o[2] * q, 0], j * 4); S.c.set([min(255, col[0] * k), min(255, col[1] * k), min(255, col[2] * k), 70], j * 4); S.t.set([a > 0 ? u1 : u0, b > 0 ? v1 : v0], j * 2); S.w.set([LEAF, 2, 0, 0], j * 4); }
  S.tri(i, i + 1, i + 2); S.tri(i, i + 2, i + 3);
}

/** A clump of leaves: a dome of a few sides with its normals smoothed. full: with sprays of leaves standing out from it. */
export function bush(S, x, y, z, r, high, col, n, full = false) {
  if (full) { // the sprays; what is left of the dome is the shade behind them
    let s = floor(abs(x * 73.1 + z * 19.7) * 97) % 2147483646 + 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), m = round(8 + 4 * min(r, 2)), a0 = rnd() * TAU;
    for (let i = 0; i < m; i++) { const up = ((i + 0.5) / m) ** 0.8, out = Math.sqrt(1 - up * up), a = a0 + i * 2.39996, d = [cos(a) * out, up, sin(a) * out], w = r * (0.34 + rnd() * 0.12), far = 0.60 + rnd() * 0.14;
      sprig(S, [x + d[0] * r * far, y + high * (0.12 + 0.76 * up), z + d[2] * r * far], [d[0] + (rnd() - 0.5) * 0.9, d[1] + 0.25 + (rnd() - 0.5) * 0.7, d[2] + (rnd() - 0.5) * 0.9].map((v, _, q) => v / hypot(...q)), w, rnd() * TAU, [d[0], d[1] + 0.35, d[2]], col, (0.62 + 0.5 * up) * (0.8 + rnd() * 0.5), rnd() < 0.5 ? SHRUB : BROAD); }
    r *= 0.74; high *= 0.8; col = col.map((v) => v * 0.62);
  }
  const rows = [[0.86, 0], [1, 0.42], [0.62, 0.84], [0, 1]], k = S.n;
  S.need(rows.length * n, rows.length * n * 6);
  rows.forEach(([q, v], i) => { for (let j = 0; j < n; j++) {
    const a = ((j + i * 0.5) / n) * TAU, up = [0.1, 0.45, 0.85, 1][i], out = Math.sqrt(1 - up * up), c = S.n++;
    S.p.set([x + cos(a) * r * q, y + high * v, z + sin(a) * r * q], c * 3);
    S.n8.set([cos(a) * out * 127, up * 127, sin(a) * out * 127, 0], c * 4);
    const shade = 0.55 + 0.45 * v; S.c.set([col[0] * shade, col[1] * shade, col[2] * shade, 70], c * 4); // darker at the foot
    S.t.set([0, 0], c * 2); S.w.set([LEAF, 1, 0, 0], c * 4);
  } });
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = k + i * n + j, b = k + i * n + ((j + 1) % n); S.tri(a, a + n, b); S.tri(b, a + n, b + n); }
}

const SHIRTS = [[150, 24, 20], [20, 62, 128], [170, 168, 160], [190, 120, 20], [24, 92, 60]];
/** Somebody standing about, seen from some way off. */
function person(S, x, y, z, turn, shirt) {
  const f = { x, y, z, dx: sin(turn), dz: cos(turn) }, side = [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, null], s = 0.94 + ((shirt * 37) % 11) * 0.012;
  box(S, f, -0.17, 0.17, 0, 0.84 * s, -0.1, 0.1, [14, 16, 24], side); box(S, f, -0.24, 0.24, 0.84 * s, 1.44 * s, -0.13, 0.13, SHIRTS[shirt], side, 20); box(S, f, -0.1, 0.1, 1.47 * s, 1.72 * s, -0.11, 0.11, [92, 54, 34], side, 20);
}

/**
 * The inside of Jewel, seen through the glass from close by: floors of shops round the wall, terraces of planting stepping down to the pool
 * that the rain falls into, and two walks over the trees. edge: 72 points round the foot of the dome; (cx, cz) its middle.
 */
export function garden({ edge, cx, cz, lite, seed }) {
  const S = works(), rnd = random(seed), loose = random(8), n = edge.length, step = lite ? 2 : 1, trees = [], palms = [];
  const at = (t, j, y) => { const i = floor(j), f = j - i, p = edge[((i % n) + n) % n], q = edge[(((i + 1) % n) + n) % n]; return [mix(mix(p[0], q[0], f), cx, t), y, mix(mix(p[1], q[1], f), cz, t)]; };
  const gap = (j) => { const q = ((j % 36) + 36) % 36; return q < 2 || q >= 34; }; // a flight of steps on either side
  const ring = (t0, y0, t1, y1, hint, col, what = PLAIN, glow = 0, skip = null) => { let u = 0; for (let j = 0; j < n; j += step) { const a = at(t0, j, y0), b = at(t0, j + step, y0), c = at(t1, j + step, y1), e = at(t1, j, y1), l = hypot(b[0] - a[0], b[2] - a[2]), v = hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]); if (!skip?.(j)) { const o = [(a[0] + b[0]) / 2 - cx, 0, (a[2] + b[2]) / 2 - cz], N = hint === 'up' ? [0, 1, 0] : hint === 'down' ? [0, -1, 0] : hint === 'in' ? [-o[0], 0, -o[2]] : o; face(S, [a, b, c, e], N, col, what, [[u, 0], [u + l, 0], [u + l, v], [u, v]], glow); } u += l; } };

  ring(0.015, 0.4, 0.99, 0.4, 'up', STONE, PAVERS, 60);
  // shops: two floors behind glass, with a walk in front of each and a park on the roof
  ring(0.2, 0.4, 0.2, 10, 'out', [40, 58, 64], GLASS, 235); ring(0.22, 0.4, 0.22, 10, 'in', [40, 58, 64], GLASS, 235); ring(0.1, 10.75, 0.215, 10.75, 'up', [22, 58, 12], LEAF, 30); ring(0.1, 10.4, 0.1, 10.75, 'out', STONE); ring(0.215, 10.4, 0.215, 10.75, 'in', STONE, PLAIN, 60);
  for (const [y, t0, t1] of [[5.2, 0.05, 0.3], [10.4, 0.08, 0.3]]) {
    ring(t0, y, t1, y, 'up', STONE, PAVERS, 40); ring(t0, y - 0.45, t1, y - 0.45, 'down', CREAM, PLAIN, 170);
    ring(t0, y - 0.45, t0, y + 0.1, 'out', WHITE); ring(t1, y - 0.45, t1, y + 0.1, 'in', WHITE, PLAIN, 40);
    ring(t1, y + 1.0, t1, y + 1.15, 'in', METAL); ring(t0, y + 1.0, t0, y + 1.15, 'out', METAL);
  }
  // terraces, from the walk down to the pool
  const T = [0.31, 0.39, 0.47, 0.55, 0.63, 0.71], high = (i) => 8.6 - i * 1.75, steps = 4;
  for (let i = 0; i + 1 < T.length; i++) {
    const y = high(i), low = i + 2 < T.length ? high(i + 1) : 0.4;
    ring(T[i], y, T[i + 1], y, 'up', [22, 58, 12], LEAF, 30, gap);
    ring(T[i + 1], low - 0.1, T[i + 1], y + 0.45, 'in', [104, 92, 74], PLAIN, 90, gap); ring(T[i + 1] - 0.008, y + 0.45, T[i + 1], y + 0.45, 'up', STONE, PLAIN, 0, gap); // the planters' stone edge
    for (let q = 0; q < steps; q++) { const a = mix(T[i], T[i + 1], q / steps), b = mix(T[i], T[i + 1], (q + 1) / steps), h = mix(y, low, q / steps), l = mix(y, low, (q + 1) / steps), other = (j) => !gap(j); ring(a, h, b, h, 'up', PALE, PLAIN, 50, other); ring(b, l, b, h, 'in', STONE, PLAIN, 90, other); }
  }
  // two walks through the treetops
  const walks = [[8, 30], [44, 66]].map(([a, b]) => { const p = at(0.3, a, 10.4), q = at(0.3, b, 10.4), l = hypot(q[0] - p[0], q[2] - p[2]), f = { x: p[0], y: 10.4, z: p[2], dx: (q[0] - p[0]) / l, dz: (q[2] - p[2]) / l }; box(S, f, -1.4, 1.4, -0.35, 0.02, 0, l, WHITE, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, PLAIN], 60); for (const e of [-1, 1]) { box(S, f, e * 1.35 - 0.04, e * 1.35 + 0.04, 1.05, 1.13, 0, l, METAL); for (let v = 0; v <= l; v += lite ? 8 : 4) box(S, f, e * 1.35 - 0.04, e * 1.35 + 0.04, 0, 1.08, v - 0.04, v + 0.04, METAL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); } return { ...f, l }; });
  const clear = (x, z, r) => walks.every((f) => { const v = (x - f.x) * f.dx + (z - f.z) * f.dz, u = (x - f.x) * f.dz - (z - f.z) * f.dx; return v < -r || v > f.l + r || abs(u) > r; });
  // what grows there
  const plant = (list, x, y, z, s) => { const a = rnd() * TAU, c = cos(a) * s, q = sin(a) * s; list.push(c, 0, -q, 0, 0, s * (0.9 + rnd() * 0.25), 0, 0, q, 0, c, 0, x, y, z, 1); };
  for (let i = 0; i + 1 < T.length; i++) {
    const y = high(i), rows = [0.22, 0.52, 0.8], spread = [0.16, 0.34, 0.05];
    rows.forEach((v, row) => { const round_ = (1 - mix(T[i], T[i + 1], v)) * 580, every = [4.4, 5.6, 2.6][row] * (lite ? 2 : 1), m = floor(round_ / every); for (let q = 0; q < m; q++) {
      const t = mix(T[i], T[i + 1], v + (loose() - 0.5) * spread[row]), j = ((q + rnd() * 0.6) / m) * n; if (gap(floor(j)) || gap(floor(j) + 1)) continue; const [x, , z] = at(t, j, y);
      if (row === 1) { if (rnd() < 0.9 && clear(x, z, 3.6)) rnd() < 0.55 ? plant(palms, x, y, z, 0.4 + rnd() * 0.28) : plant(trees, x, y, z, 0.42 + rnd() * 0.24); continue; }
      const r = row ? 0.8 + rnd() * 0.5 : 1.2 + rnd() * 1.1; bush(S, x, y - 0.05, z, r, r * (row ? 0.85 : 1.15), rnd() < (row ? 0.22 : 0.05) ? FLOWERS[floor(rnd() * 3)] : GREENS[floor(rnd() * GREENS.length)], lite ? 5 : 6, !lite);
    } });
    if (!lite) for (let j = 0, far = 0; j < n; j += far) { // creepers over the stone edge, in some places thick and in others hardly any
      far = (1.1 + loose() * 1.7) / ((1 - T[i + 1]) * 580) * n; if (gap(floor(j)) || gap(floor(j) + 1) || loose() > 0.5 + 0.45 * sin(j * 0.7 + i * 2)) continue; const [x, , z] = at(T[i + 1] + 0.004, j, 0), l = hypot(cx - x, cz - z), o = [(cx - x) / l, 0.45, (cz - z) / l], long = 1 + floor(loose() * 3), g = GREENS[floor(loose() * GREENS.length)];
      for (let k = 0; k < long; k++) sprig(S, [x, y + 0.42 - k * 0.5, z], [o[0] + (loose() - 0.5) * 0.5, 0.5 - k * 0.2, o[2] + (loose() - 0.5) * 0.5].map((v, _, q) => v / hypot(...q)), 0.62 - k * 0.1, loose() * TAU, o, g, 0.7 + loose() * 0.5, SHRUB);
    }
  }
  for (let q = 0, m = lite ? 40 : 96; q < m; q++) { // the park on the roof of the shops
    const j = ((q + rnd() * 0.5) / m) * n; { const [x, y, z] = at(0.125 + rnd() * 0.02, j, 10.75), r = 1.1 + rnd() * 0.9; bush(S, x, y - 0.05, z, r, r, rnd() < 0.12 ? FLOWERS[floor(rnd() * 3)] : GREENS[floor(rnd() * GREENS.length)], lite ? 5 : 6, !lite); }
    const far = (i) => { const [x, , z] = at(0, i, 0); return hypot(x - cx, z - cz); }, even = [-3, -2, -1, 1, 2, 3].every((i) => far(j + i) > far(j) * 0.95); // where the outline juts out the glass comes down on either side
    if (q % 2 && even) { const [x, y, z] = at(0.18, j, 10.75); plant(q % 4 === 1 ? palms : trees, x, y, z, 0.42 + rnd() * 0.24); }
  }
  // people looking round, on the walks, the floors and the bridges
  const folk = lite ? 44 : 170; for (let q = 0; q < folk; q++) {
    const r = rnd(); let p; if (r < 0.14) { const f = walks[q % 2], v = 4 + rnd() * (f.l - 8), u = (rnd() - 0.5) * 2; p = [f.x + f.dz * u + f.dx * v, 10.42, f.z - f.dx * u + f.dz * v]; } else { const [t, y] = r < 0.4 ? [0.245 + rnd() * 0.045, 5.2] : r < 0.68 ? [0.245 + rnd() * 0.045, 10.4] : [0.745 + rnd() * 0.05, 0.4]; p = at(t, rnd() * n, y); }
    person(S, ...p, rnd() * TAU, floor(rnd() * 5));
  }
  // the pool, in a stone rim
  const N = lite ? 24 : 40; for (let j = 0; j < N; j++) { const a = (j / N) * TAU, b = ((j + 1) / N) * TAU, p = (r, y, t) => [cx + cos(t) * r, y, cz + sin(t) * r], r = 13.5; for (const [r0, r1] of [[0.1, 4], [4, r]]) face(S, [p(r0, 0.95, a), p(r0, 0.95, b), p(r1, 0.95, b), p(r1, 0.95, a)], [0, 1, 0], [12, 44, 46], POOL, [[a, r0], [b, r0], [b, r1], [a, r1]], 170); face(S, [p(r, 1.25, a), p(r, 1.25, b), p(r + 1.1, 1.25, b), p(r + 1.1, 1.25, a)], [0, 1, 0], STONE); face(S, [p(r + 1.1, 0.4, a), p(r + 1.1, 0.4, b), p(r + 1.1, 1.25, b), p(r + 1.1, 1.25, a)], [cos(a), 0, sin(a)], STONE, PLAIN, null, 60); face(S, [p(r, 0.9, a), p(r, 0.9, b), p(r, 1.25, b), p(r, 1.25, a)], [-cos(a), 0, -sin(a)], STONE); }
  return { shape: S.done(), trees: new Float32Array(trees), palms: new Float32Array(palms) };
}

/** How the rain falls: rows for lathe() in airport.js, drawn together by its own pull as it comes down. */
export const fall = () => [[2.5, 0.8], ...[[2.6, 5], [3.1, 11], [4.1, 17.5], [5.6, 24.5]].map(([r, y]) => [r, y, [170, 190, 196], WATER, 160])];

/** The fronts of the terminals, for every wall of a hall: blades down the glass, and where the road runs, lit doors and a planted canopy, high enough to clear the raised road to departures. */
export function fronts({ d, chunk, steps, turned, mid, lite }) {
  const pave = d.pave.map(([, f]) => steps(f)), all = d.halls.flatMap((h) => [...h[1], ...h[3]]).map((f) => turned(steps(f))), jewel = d.jewel && turned(steps(d.jewel[0]));
  for (const [, H, high] of d.halls) for (const f of H) {
    const P = turned(steps(f)), S = chunk(...mid(P)).w, own = all.find((p) => p.length === P.length && p[0][0] === P[0][0] && p[0][1] === P[0][1]); let u = 0, door = 1;
    outset(P, 0.12).forEach((a, i, Q) => {
      const b = Q[(i + 1) % Q.length], dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz), from = u; u += l; if (l < 6) return;
      const g = { x: a[0], y: 0, z: a[1], dx: dx / l, dz: dz / l }, at = (v, o) => [a[0] + g.dx * v + g.dz * o, a[1] + g.dz * v - g.dx * o]; // box() has its +x on the left of its way: outward
      const free = (v, o) => { const [x, z] = at(v, o); return !all.some((p) => p !== own && inside(p, x, z)); }, open = (v) => [4, 9, 14].every((o) => { const [x, z] = at(v, o); return free(v, o) && !pave.some((p) => inside(p, x, z)) && !(jewel && inside(jewel, x, z)); });
      const road = l > 24 && [0.12, 0.5, 0.88].every((q) => open(l * q)), every = lite ? 18 : 9;
      for (let v = ceil((from + 0.8) / every) * every - from; v < l - 0.8; v += every) if (free(v, 2)) box(S, g, 0, road ? 1.3 : 0.75, road ? 12.6 : 5.1, high - 1.65, v - 0.11, v + 0.11, WHITE, [PLAIN, PLAIN, PLAIN, null, null, PLAIN], 14);
      if (!road) return;
      const e = 1.2, y = 12.2; box(S, g, 0.05, 8.4, y, y + 0.45, e, l - e, WHITE, [PLAIN, PLAIN, PLAIN, null, SHEET, null]); { const c = [at(e, 0.05), at(l - e, 0.05), at(l - e, 8.4), at(e, 8.4)]; face(S, c.map(([x, z]) => [x, y - 0.01, z]), [0, -1, 0], CREAM, PLAIN, null, 235); }
      for (let v = 6; v < l - 3; v += lite ? 27 : 13.5) { const p = at(v, 8), q = at(v, 1.2); for (const s of [1, -1]) face(S, [[p[0], y + 0.45, p[1]], [p[0], y + 0.67, p[1]], [q[0], y + 4.27, q[1]], [q[0], y + 4.05, q[1]]], [g.dx * s, 0, g.dz * s], WHITE); } // the rods it hangs from
      for (let v = 13.5; v < l - 8; v += 27, door++) {
        box(S, g, 0.02, 0.1, 0.05, 3.9, v - 3.6, v + 3.6, [52, 70, 74], [null, null, GLASS, null, null, null], 255); box(S, g, 0, 0.16, 3.9, 4.3, v - 3.9, v + 3.9, WHITE, [PLAIN, PLAIN, PLAIN, null, PLAIN, PLAIN], 60);
        const p = at(v, 8.44); box(S, g, 8.38, 8.43, y - 0.5, y + 1.3, v - 2.1, v + 2.1, DARK, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, PLAIN]); letters(S, String(door), p[0], y + 0.4, p[1], g.dz, -g.dx, 1.25, YELLOW, 255);
        if (v + 20 < l) { box(S, g, 5.2, 7.6, y + 0.45, y + 0.95, v + 6.6, v + 20.4, STONE, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); box(S, g, 5.3, 7.5, y + 0.9, y + 1.08, v + 6.7, v + 20.3, GREENS[0], [null, null, null, null, LEAF, null], 50); for (let q = 0, m = lite ? 6 : 10; q < m; q++) { const h = (sin((v + q) * 12.99 + a[0]) * 437.5) % 1, k = abs(h), [x, z] = at(v + 7.6 + (q / (m - 1)) * 11.8, 6.4 + h * 0.35); bush(S, x, y + 0.92, z, 0.86 + k * 0.3, 0.75 + k * 0.95, k > 0.86 ? FLOWERS[door % 2] : GREENS[(door + floor(k * 7)) % GREENS.length], 5, !lite); } }
      }
    });
  }
}

/** The roofs, as one sees them from the air: plant with fans, ducts and pipes, walks for whoever looks after it all, and panels that make power. And the piers' own fronts: shades over the windows, pipes, lamps and a rail along the edge. */
export function roofs({ d, chunk, steps, turned, mid, lite }) {
  const dark = [7, 12, 26], pave = d.pave.map(([, f]) => steps(f)), sides = [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, null];
  for (const [, H, high, L, low] of d.halls) for (const [f, h, hall] of [...H.map((q) => [q, high, true]), ...L.map((q) => [q, low, false])]) {
    const P = turned(steps(f)), S = chunk(...mid(P)).r; let long = 0, ax = 1, az = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = hypot(b[0] - a[0], b[1] - a[1]); if (l > long) { long = l; ax = (b[0] - a[0]) / l; az = (b[1] - a[1]) / l; } });
    const fit = (u, v, a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].every(([p, q]) => inside(P, az * (u + p) + ax * (v + q), -ax * (u + p) + az * (v + q))); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of P) { const u = x * az - z * ax, v = x * ax + z * az; x0 = min(x0, u); x1 = max(x1, u); z0 = min(z0, v); z1 = max(z1, v); }
    const frame = (u, v) => ({ x: az * u + ax * v, y: h, z: -ax * u + az * v, dx: ax, dz: az }), fan = (g, u, v, y, r) => { const n = lite ? 6 : 10, at = (a, q, up) => { const p = u + cos(a) * q, w = v + sin(a) * q; return [g.x + g.dz * p + g.dx * w, g.y + up, g.z - g.dx * p + g.dz * w]; }; face(S, Array.from({ length: n }, (_, i) => at((i / n) * TAU, r * 0.86, y + 0.16)), [0, 1, 0], DARK); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; face(S, [at(a, r, y), at(b, r, y), at(b, r, y + 0.2), at(a, r, y + 0.2)], [cos((a + b) / 2) * g.dz + sin((a + b) / 2) * g.dx, 0, -cos((a + b) / 2) * g.dx + sin((a + b) / 2) * g.dz], METAL); face(S, [at(a, r, y + 0.2), at(b, r, y + 0.2), at(b, r * 0.86, y + 0.2), at(a, r * 0.86, y + 0.2)], [0, 1, 0], METAL); } };
    if (hall) {
      for (let u = x0 + 9; u < x1; u += 14) for (let v = z0 + 12; v < z1; v += 19) { const x = az * u + ax * v, z = -ax * u + az * v; if ((round(u / 14) + round(v / 19)) % 7 !== 3 || !fit(u, v, 6, 9)) continue; const g = frame(u, v); for (const q of [-1.8, 1.8]) fan(g, 0, q, 3.1, 1.25); box(S, g, 3.4, 4.6, 0.3, 1.3, -1, 1, METAL, sides); }
      for (let u = x0 + 16, i = 0; u < x1; u += 14, i++) for (let v = z0 + 12; v < z1; v += 19) { if (!fit(u, v, 2.6, 9.5)) continue; const g = frame(u, v), kind = i % 3;
        box(S, g, -1.6, -0.5, 0.3, 0.38, -9.5, 9.5, GREY, sides); 
        if (kind === 0) { box(S, g, 0.3, 1.5, 0.35, 1.25, -9.5, 9.5, PALE, [PLAIN, PLAIN, SHEET, SHEET, SHEET, null]); if (floor(v / 19) % 3 === 0) box(S, g, -0.1, 1.9, 0.2, 1.7, -1.5, 1.5, WHITE, sides); } else for (const e of [0.5, 0.95, 1.4]) box(S, g, e - 0.11, e + 0.11, 0.3, 0.52, -9.5, 9.5, e < 0.9 ? WHITE : METAL, [null, null, PLAIN, PLAIN, PLAIN, null]);
        if (kind === 2 && !lite) box(S, g, 1.9, 2.5, 0, 1.1, -4, -3.4, METAL, sides); }
    } else {
      for (let v = z0 + 13; v < z1; v += 26) { if (floor((v - z0) / 26) % 2) { for (let u = x0 + 6; u < x1; u += 11) if (fit(u, v, 4.4, 5)) { const g = frame(u, v); box(S, g, -2.6, 2.6, 0.2, 2.5, -4.4, 4.4, PALE, [SHEET, SHEET, SHEET, SHEET, PLAIN, null]); for (const q of [-2.9, 0, 2.9]) fan(g, 0, q, 2.5, 1.2); } continue; }
        for (let u = x0 + 5; u < x1; u += 9.4) for (let q = -10.4; q <= 10.4; q += lite ? 5.2 : 2.6) { if (!fit(u, v + q, 4.4, 1.2)) continue; const g = frame(u, v + q), at = (a, y, b) => [g.x + g.dz * a + g.dx * b, h + y, g.z - g.dx * a + g.dz * b]; face(S, [at(-4.1, 0.35, -0.95), at(4.1, 0.35, -0.95), at(4.1, 0.95, 0.85), at(-4.1, 0.95, 0.85)], [-ax * 0.3, 1, -az * 0.3], dark, SKYLIGHT, [[0, 0], [8.2, 0], [8.2, 1.9], [0, 1.9]]); } }
    }
    outset(P, hall ? 2.4 : 1.2).forEach((a, i, Q) => { const b = Q[(i + 1) % Q.length], l = hypot(b[0] - a[0], b[1] - a[1]); if (lite || l < 4) return; const g = { x: a[0], y: h, z: a[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; for (const y of [0.98]) box(S, g, -0.06, 0.06, y, y + 0.12, 0, l, WHITE, [null, null, PLAIN, PLAIN, null, null]); for (let v = 0; v < l; v += 5) box(S, g, -0.05, 0.05, 0, 1.08, v - 0.07, v + 0.07, WHITE, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); });
    if (!hall) outset(P, 0.12).forEach((a, i, Q) => { const b = Q[(i + 1) % Q.length], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 6) return; const g = { x: a[0], y: 0, z: a[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; if (h > 11) for (const y of lite ? [8.2] : [8.2, 10.4]) box(S, g, 0.05, 0.95, y, y + 0.1, 0.3, l - 0.3, WHITE, [PLAIN, PLAIN, PLAIN, null, PLAIN, PLAIN], 30); if (lite) return; for (let v = 4; v < l - 2; v += 9) { if (!pave.some((q) => inside(q, a[0] + g.dx * v + g.dz * 5, a[1] + g.dz * v - g.dx * 5))) continue; box(S, g, 0, 0.12, 0, 4, v - 0.12, v + 0.12, METAL, [PLAIN, PLAIN, PLAIN, null, null, null]); box(S, g, 0, 0.35, 3.6, 3.85, v + 3.6, v + 4.6, WHITE, [PLAIN, PLAIN, LAMP, null, PLAIN, LAMP], 190); } });
  }
}

/** Round the gates: a lit number over each bridge, the board that a pilot steers in by, and the box where the vehicles wait. */
export function gates({ d, chunk, stands, bridges, stroke, steps, lite }) {
  const walls = d.halls.flatMap((h) => [...h[1], ...h[3]]).map((f) => outset(steps(f), 1.5)), built = (x, z) => walls.some((p) => inside(p, x, z)), seen = new Set();
  for (const b of bridges) {
    const s = stands[b.stand]; if (!s || seen.has(b.stand)) continue; seen.add(b.stand); const name = s.ref.replace(/[^0-9A-GLR]/g, '').slice(0, 3); if (!name) continue;
    { const S = chunk(b.x, b.z).w, f = { x: b.x, y: 8.1, z: b.z, dx: -s.fx, dz: -s.fz }, w = 0.75 + name.length * 0.72; box(S, f, -0.08, 0.08, 0, 0.6, -0.08, 0.08, METAL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); box(S, f, -w, w, 0.5, 2.3, -0.16, 0.16, YELLOW, PLAIN, 210); for (const e of [1, -1]) letters(S, name, b.x - s.fx * 0.18 * e, 9.5, b.z - s.fz * 0.18 * e, -s.fx * e, -s.fz * e, 1.2, DARK); }
    const x = s.x + s.fx * (s.front + 10.5), z = s.z + s.fz * (s.front + 10.5); if (!built(x, z)) { const S = chunk(x, z).w, f = { x, y: 0, z, dx: -s.fx, dz: -s.fz }; box(S, f, -0.16, 0.16, 0, 5.4, -0.16, 0.16, PALE, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); box(S, f, -0.95, 0.95, 5.2, 7.7, -0.22, 0.22, DARK, PLAIN); letters(S, name, x - s.fx * 0.25, 7.0, z - s.fz * 0.25, -s.fx, -s.fz, 0.8, YELLOW, 255); box(S, f, -0.09, 0.09, 5.45, 6.35, 0.22, 0.26, [30, 180, 60], [LAMP, null, null, null, null, null], 120); }
    if (lite) continue;
    { const n = s.front, w = 21, at = (u, v) => [s.x + s.fz * u + s.fx * v, s.z - s.fx * u + s.fz * v], C = chunk(...at(0, n + 17)).m; for (const v of [n + 13.4, n + 20.6]) for (let u = -w; u < w; u += 6) { const a = at(u, v), b = at(u + 6, v); if (!built(...a) && !built(...b)) stroke(C, [a, b], 0.1, WHITE, 0.112); } for (let u = -w; u < w; u += 7) { const a = at(u, n + 17), b = at(u + 3, n + 17); if (!built(...a) && !built(...b)) stroke(C, [a, b], 0.08, WHITE, 0.112); } } // the road that the trucks keep to, along the noses
    const to = (u, v) => [s.x + s.fz * u + s.fx * v, s.z - s.fx * u + s.fz * v], n = s.front, c = to(-18, n + 7), S = chunk(...c).m, R = [[-31, n + 2.4], [-5.4, n + 2.4], [-5.4, n + 10.6], [-31, n + 10.6]].map(([u, v]) => to(u, v)); if (R.some(([x, z]) => built(x, z))) continue;
    stroke(S, R, 0.08, WHITE, 0.112, true); for (let u = -5; u < -1; u += 1.3) stroke(S, [to(u + 9.5, n - 3), to(u + 11.5, n - 7)], 0.09, RED, 0.112);
  }
}

/** The tower: ribs up the shaft, bars between the panes, a rail round the walk and dishes on the roof. The radar that turns is drawn by apron.js. */
export function tower({ d, chunk, light, lite }) {
  const [x, z, h] = d.tower, S = chunk(x, z).w, m = lite ? 6 : 10, out = (a) => ({ dx: cos(a), dz: sin(a) });
  for (let i = 0; i < m; i++) { const f = { x, y: 0, z, ...out((i / m) * TAU) }; box(S, f, -0.16, 0.16, 7.2, h - 24, 3.6, 4.75, WHITE, [PLAIN, null, PLAIN, PLAIN, PLAIN, null]); }
  for (let i = 0, k = lite ? 10 : 20; i < k; i++) { const a = ((i + 0.5) / k) * TAU, c = cos(a), s = sin(a), w = 0.11, at = (r, y, e) => [x + c * r - s * w * e, y, z + s * r + c * w * e]; face(S, [at(7.76, h - 10.1, -1), at(7.76, h - 10.1, 1), at(9.4, h - 5.1, 1), at(9.4, h - 5.1, -1)], [c, -0.33, s], WHITE); const f = { x, y: 0, z, dx: c, dz: s }; box(S, f, -0.04, 0.04, h - 13.6, h - 12.5, 8.66, 8.74, METAL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); }
  for (const y of [h - 12.55, h - 13.05]) for (let i = 0, k = 28; i < k; i++) { const a = (i / k) * TAU, b = ((i + 1) / k) * TAU, p = (t, y) => [x + cos(t) * 8.72, y, z + sin(t) * 8.72]; for (const e of [1, -1]) face(S, [p(a, y), p(b, y), p(b, y + 0.07), p(a, y + 0.07)], [cos(a) * e, 0, sin(a) * e], METAL); }
  for (const [a, r, y] of [[0.6, 5.4, h - 3], [2.4, 5.8, h - 3.1], [4.3, 5.2, h - 3]]) { const f = { x: x + cos(a) * r, y, z: z + sin(a) * r, ...out(a) }; box(S, f, -0.08, 0.08, 0, 1.1, -0.08, 0.08, METAL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); box(S, f, -0.85, 0.85, 0.8, 2.3, 0.1, 0.34, WHITE); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; light(x + cos(a) * 4.9, 34, z + sin(a) * 4.9, [1, 0.05, 0.03], 1.4, cos(a), sin(a)); }
  for (let i = 0; i < 4; i++) { const f = { x, y: 0, z, ...out((i / 4) * TAU + 0.35) }; box(S, f, -2.4, 2.4, 3.2, 3.5, 12.6, 15.8, WHITE, [PLAIN, null, PLAIN, PLAIN, SHEET, PLAIN], 90); box(S, f, -1.5, 1.5, 0, 3.1, 12.6, 13.4, [52, 70, 74], [GLASS, null, GLASS, GLASS, null, null], 230); }
}

/** Off the ends of the runways: paving with chevrons before the threshold, masts under the lights that lead in, and red boards where planes hold short. */
export function runways({ d, chunk, light, runs, stroke, steps, lite }) {
  const ways = d.lines.map((f) => steps(f)).filter((P) => P.length > 1).map((P) => { const X = P.map((p) => p[0]), Z = P.map((p) => p[1]); return { P, x0: min(...X), x1: max(...X), z0: min(...Z), z1: max(...Z) }; });
  /** Is there no line to taxi along nearer than r? Engines and wings swing wide. */
  const room = (x, z, r) => ways.every(({ P, x0, x1, z0, z1 }) => x < x0 - r || x > x1 + r || z < z0 - r || z > z1 + r || P.every((b, i) => { if (!i) return true; const a = P[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return hypot(x - a[0] - dx * t, z - a[1] - dz * t) > r; }));
  for (const r of runs) for (const end of [0, 1]) {
    const s = end ? -1 : 1, o = end ? r.b : r.a, h = r.w / 2, dx = r.dx * s, dz = r.dz * s, at = (u, v) => [o[0] - dz * u + dx * v, o[1] + dx * u + dz * v], c = at(0, -30), C = chunk(...c);
    face(C.w, [[-h - 3, -60], [h + 3, -60], [h + 3, -0.2], [-h - 3, -0.2]].map(([u, v]) => { const p = at(u, v); return [p[0], 0.07, p[1]]; }), [0, 1, 0], [24, 24, 25], TARMAC, [[0, 0], [66, 0], [66, 60], [0, 60]]);
    for (let v = -5; v > -36; v -= 15) stroke(C.m, [at(-h + 2, v - 21), at(0, v), at(h - 2, v - 21)], 0.45, YELLOW, 0.13);
    if (r.used) for (let v = 30; v <= 900; v += lite ? 60 : 30) { const p = at(0, -v); if (!room(...p, 46)) continue; const y = 1.05 + v * 0.012, w = v === 300 ? 15.6 : 2.1, S = chunk(...p).w, f = { x: p[0], y: 0, z: p[1], dx, dz }; box(S, f, -w, w, y - 0.14, y, -0.07, 0.07, ORANGE, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, null]); for (const u of v === 300 ? [-12, 0, 12] : [0]) box(S, f, u - 0.1, u + 0.1, 0, y - 0.1, -0.1, 0.1, v % 60 ? WHITE : ORANGE, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); }
  }
  const paved = d.pave.map(([, f]) => steps(f)).map((P) => ({ P, x0: min(...P.map((p) => p[0])), x1: max(...P.map((p) => p[0])), z0: min(...P.map((p) => p[1])), z1: max(...P.map((p) => p[1])) })), solid = (x, z) => paved.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && inside(q.P, x, z)), CONC = [112, 108, 98];
  for (const r of runs) { // beside each runway: a drain for the storms, boards that count down what is left, and the mast planes slide down to
    const at = (u, v, y = 0) => [r.a[0] - r.dz * u + r.dx * v, y, r.a[1] + r.dx * u + r.dz * v], up = [0, 1, 0], strip = (S, u0, u1, v0, v1, y, col, what = PLAIN) => face(S, [at(u0, v0, y), at(u1, v0, y), at(u1, v1, y), at(u0, v1, y)], up, col, what, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    for (const e of [-1, 1]) for (let v = 0; v < r.l; v += 30) { const m = at(e * 58, v + 15); if ([0, 15, 30].some((q) => { const p = at(e * 58, v + q); return solid(p[0], p[2]) || !room(p[0], p[2], 16); })) continue; const S = chunk(m[0], m[2]).w, u = e * 58; strip(S, u - 1.7, u - 0.75, v, v + 30, 0.07, CONC); strip(S, u + 0.75, u + 1.7, v, v + 30, 0.07, CONC); strip(S, u - 0.75, u + 0.75, v, v + 30, 0.05, [10, 13, 11]); if (v % 120 === 60) strip(S, u - 0.75, u + 0.75, v, v + 3.4, 0.075, CONC); }
    if (r.w > 40) for (let k = 1; k * 305 < r.l; k++) for (const e of [-1, 1]) { const p = at(e * 46, k * 305); if (!room(p[0], p[2], 36) || solid(p[0], p[2])) continue; const S = chunk(p[0], p[2]).w; for (const s of [-1, 1]) { const n = String(s < 0 ? floor((r.l - k * 305) / 305) + 1 : k), f = { x: p[0], y: 0, z: p[2], dx: r.dx * s, dz: r.dz * s }; box(S, f, -1.15, 1.15, 0.45, 2.3, 0, 0.12, DARK, PLAIN); letters(S, n, p[0] + f.dx * 0.15, 1.38, p[2] + f.dz * 0.15, f.dx, f.dz, 1.35, WHITE, 235); } }
    if (r.used) for (const end of [0, 1]) { const p = at(end ? 122 : -122, end ? r.l - 335 : 335); if (!room(p[0], p[2], 46) || solid(p[0], p[2])) continue; const S = chunk(p[0], p[2]).w, f = { x: p[0], y: 0, z: p[2], dx: r.dx, dz: r.dz }; for (let i = 0; i < 7; i++) box(S, f, -0.35, 0.35, i * 2.1, i * 2.1 + 2.1, -0.35, 0.35, i % 2 ? WHITE : ORANGE, [PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, null]); for (const y of [4.6, 9.2, 13.6]) box(S, f, -1.1, 1.1, y, y + 0.5, 0.35, 0.7, WHITE); box(S, f, -7, -2.6, 0, 2.9, -2, 2, PALE, [SHEET, SHEET, SHEET, SHEET, SHEET, null]); box(S, f, -7.2, -2.4, 2.9, 3.1, -2.2, 2.2, ORANGE); light(p[0], 15, p[2], [1, 0.05, 0.03], 1.6); }
  }
  for (const [X, Z, hx, hz] of d.holds) {
    const x = X / 10, z = Z / 10, dx = hx / 100, dz = hz / 100; let best = null;
    for (const r of runs) { const v = (x - r.a[0]) * r.dx + (z - r.a[1]) * r.dz, u = abs((x - r.a[0]) * r.dz - (z - r.a[1]) * r.dx); if (v > -200 && v < r.l + 200 && u < 260 && (!best || u < best[0])) best = [u, v < r.l / 2 ? r.names[0] : r.names[1]]; }
    if (!best) continue;
    for (const e of [-1, 1]) { const px = x - dz * 36 * e, pz = z + dx * 36 * e; if (!room(px, pz, 35)) continue; const S = chunk(px, pz).w, f = { x: px, y: 0, z: pz, dx: -dx, dz: -dz }; box(S, f, -1.9, 1.9, 0.35, 1.75, -0.14, 0.14, RED, PLAIN, 235); for (const u of [-1.3, 1.3]) box(S, f, u - 0.06, u + 0.06, 0, 0.4, -0.06, 0.06, METAL, [PLAIN, PLAIN, PLAIN, PLAIN, null, null]); letters(S, best[1], px - dx * 0.16, 1.05, pz - dz * 0.16, -dx, -dz, 0.86, WHITE, 255); }
  }
}
