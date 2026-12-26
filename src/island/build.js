import earcut from 'three/src/extras/lib/earcut.js';
import { settle } from '../overlap.js';
import { outset } from '../outline.js';
import { groundHeight } from '../world.js';

// Runs in the worker (worker.js): turns outlines into arrays the graphics card can take as they are. Nothing here knows about three.js.
export const POOL = 6; // a kind of its own beside the six in city.js: just water at ground level
export const random = (seed) => { let s = seed % 2147483646 + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const POOL_BLUE = [6, 118, 150], GREY = [150, 146, 138], DARK = [120, 118, 112]; // linear bytes, like the palettes from city.js

/** A mesh in the making. spec: name of each attribute, its type and how many numbers it has. */
export class Shape {
  constructor(spec, room = 2048) { this.spec = spec; this.n = 0; this.k = 0; this.room = room; for (const [name, T, w] of spec) this[name] = new T(room * w); this.x = new Uint32Array(room * 2); }
  /** Makes sure there is space for this many more corners and indices. */
  need(v, i) {
    if (this.n + v > this.room) { this.room = Math.max(this.n + v, (this.room * 1.8) | 0); for (const [name, T, w] of this.spec) { const a = new T(this.room * w); a.set(this[name].subarray(0, this.n * w)); this[name] = a; } }
    if (this.k + i > this.x.length) { const a = new Uint32Array(Math.max(this.k + i, (this.x.length * 1.8) | 0)); a.set(this.x.subarray(0, this.k)); this.x = a; }
  }
  tri(a, b, c) { this.x[this.k++] = a; this.x[this.k++] = b; this.x[this.k++] = c; }
  /** Trimmed copies, with the box they fill. */
  done() {
    if (!this.k) return null; const out = { x: this.x.slice(0, this.k) }; for (const [name, , w] of this.spec) out[name] = this[name].slice(0, this.n * w);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], p = out.p; for (let i = 0; i < p.length; i += 3) for (let j = 0; j < 3; j++) { if (p[i + j] < lo[j]) lo[j] = p[i + j]; if (p[i + j] > hi[j]) hi[j] = p[i + j]; }
    out.box = [...lo, ...hi]; return out;
  }
}
export const buffers = (o) => Object.values(o).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer);

/** The same corners the city's facades are made of, see createBuildings in city.js: place, normal, colour, kind and windows. */
export const facades = () => new Shape([['p', Float32Array, 3], ['n8', Int8Array, 4], ['c', Uint8Array, 4], ['i', Uint8Array, 4], ['w', Float32Array, 2]]);
const corner = (C, x, y, z, nx, ny, nz, col, info, roof, u, v) => {
  const k = C.n++, a = k * 3, b = k * 4, c = k * 2; C.p[a] = x; C.p[a + 1] = y; C.p[a + 2] = z; C.n8[b] = nx; C.n8[b + 1] = ny; C.n8[b + 2] = nz;
  C.c[b] = col[0]; C.c[b + 1] = col[1]; C.c[b + 2] = col[2]; C.c[b + 3] = 255; C.i[b] = info[0]; C.i[b + 1] = info[1]; C.i[b + 2] = info[2]; C.i[b + 3] = roof; C.w[c] = u; C.w[c + 1] = v; return k;
};
const wall = (C, a, b, y0, y1, nx, nz, u0, u1, v0, v1, col, info) => {
  C.need(4, 6); const x = nx * 127, z = nz * 127, k = corner(C, a[0], y0, a[1], x, 0, z, col, info, 0, u0, v0); corner(C, b[0], y0, b[1], x, 0, z, col, info, 0, u1, v0); corner(C, b[0], y1, b[1], x, 0, z, col, info, 0, u1, v1); corner(C, a[0], y1, a[1], x, 0, z, col, info, 0, u0, v1);
  C.tri(k, k + 2, k + 1); C.tri(k, k + 3, k + 2);
};
/** Triangles of an outline, all facing up. */
export function cover(pts) {
  const o = pts[0], f = new Array(pts.length * 2); pts.forEach((p, i) => { f[i * 2] = p[0] - o[0]; f[i * 2 + 1] = p[1] - o[1]; }); const t = earcut(f);
  for (let i = 0; i < t.length; i += 3) { const a = pts[t[i]], b = pts[t[i + 1]], c = pts[t[i + 2]]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) { const s = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = s; } }
  return t;
}
const lid = (C, pts, y, col, info) => { const t = cover(pts); C.need(pts.length, t.length); const k = C.n; for (const p of pts) corner(C, p[0], y, p[1], 0, 127, 0, col, info, 255, 0, 0); for (let i = 0; i < t.length; i += 3) C.tri(k + t[i], k + t[i + 1], k + t[i + 2]); };

/** Outlines as they come from the file, measured and sorted out among themselves. set: a hair's breadth that keeps their walls clear of the other sets', which are not here to compare with. */
export function survey(list, set) {
  for (const b of list) {
    const { pts, h, mh } = b, n = pts.length; let cx = 0, cz = 0, area = 0; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; cx += p[0]; cz += p[1]; area += p[0] * q[1] - q[0] * p[1]; }
    if (area < 0) { pts.reverse(); area = -area; } // outward normal of an edge (dx, dz) is (dz, -dx)
    b.cx = cx /= n; b.cz = cz /= n; b.area = area / 2; b.gy = groundHeight(cx, cz); b.foot = b.gy + (mh > 0.5 ? mh : 0); b.y0 = mh > 0.5 ? b.foot : b.gy - 6; b.y1 = b.gy + h; b.lift = 0;
  }
  settle(list.filter((b) => b.type !== POOL)); for (const b of list) b.lift += set; return list;
}

/** Walls, windows and roofs. at(x, z, building) names the mesh a building goes into. colours: the palettes of city.js. */
export function raise(list, at, colours, rnd) {
  const pick = (a) => a[(rnd() * a.length) | 0];
  for (const b of list) {
    const { pts, type, h, mh, cx, cz, area, y0, inner, hid, lift } = b, C = at(cx, cz, b); if (inner) continue;
    if (type === POOL) { lid(C, pts, b.gy + 0.4, POOL_BLUE, [4, 0, 1]); continue; }
    const n = pts.length, ring = outset(pts, lift), gy = b.gy + lift, y1 = gy + h, sd = (rnd() * 255) | 0, col = pick(colours.walls[type]), info = [type, sd, Math.min(255, h / 2)]; let u = 0;
    for (let i = 0; i < n; i++) { const a = ring[i], q = ring[(i + 1) % n], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) continue; if (!hid?.has(i)) wall(C, a, q, y0, y1, dz / l, -dx / l, u, u + l, y0 - gy, h, col, info); u += l; }
    if (type === 3 && n <= 8 && area < 700 && h < 17 && ring.every((a, i) => { const q = ring[(i + 1) % n]; return (q[0] - a[0]) * (cz - a[1]) >= (q[1] - a[1]) * (cx - a[0]); })) { // a tiled roof, hipped, if the middle can be its peak
      const t = pick(colours.tile), top = y1 + Math.min(4, Math.sqrt(area) * 0.22); C.need(n * 3, n * 3);
      for (let i = 0; i < n; i++) { const a = ring[i], q = ring[(i + 1) % n], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = (dz / l) * 62, nz = (-dx / l) * 62, k = corner(C, a[0], y1, a[1], nx, 110, nz, t, info, 255, 0, 0); corner(C, q[0], y1, q[1], nx, 110, nz, t, info, 255, 0, 0); corner(C, cx, top, cz, nx, 110, nz, t, info, 255, 0, 0); C.tri(k, k + 2, k + 1); }
      continue;
    }
    lid(C, ring, y1, pick(colours.flat), info); if (mh > 0.5) { const t = cover(ring), k = C.n; C.need(n, t.length); for (const p of ring) corner(C, p[0], y0, p[1], 0, -127, 0, DARK, info, 255, 0, 0); for (let i = 0; i < t.length; i += 3) C.tri(k + t[i], k + t[i + 2], k + t[i + 1]); }
    if (area > 180 && h > 16 && type !== 5) { // plant rooms and lift cores
      const s = Math.sqrt(area), ex = pts[1][0] - pts[0][0], ez = pts[1][1] - pts[0][1], l = Math.hypot(ex, ez) || 1, ax = ex / l, az = ez / l;
      for (let j = h > 60 ? 2 : 1; j--;) {
        const w = s * (0.12 + rnd() * 0.16), d = s * (0.1 + rnd() * 0.12), ox = cx + (rnd() - 0.5) * s * 0.34, oz = cz + (rnd() - 0.5) * s * 0.34, t = y1 + 2.5 + rnd() * 3.5, B = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [ox + ax * x - az * z, oz + az * x + ax * z]), inf = [4, sd, 1];
        for (let i = 0; i < 4; i++) { const a = B[i], q = B[(i + 1) % 4], dx = q[0] - a[0], dz = q[1] - a[1], L = Math.hypot(dx, dz) || 1; wall(C, a, q, y1, t, dz / L, -dx / L, 0, L, 40, 44, GREY, inf); } lid(C, B, t, DARK, inf);
      }
    }
  }
}

/** Road bridges, like createRoads in city.js: a slab with a kerb, on columns. */
export function span(decks) {
  const S = new Shape([['p', Float32Array, 3], ['n8', Int8Array, 4], ['l', Float32Array, 2]], 1024), over = [];
  const quad = (P, n, l) => { S.need(4, 6); const k = S.n; for (let i = 0; i < 4; i++) { const v = S.n++; S.p.set(P[i], v * 3); S.n8.set(n, v * 4); if (l) S.l.set(l[i], v * 2); } S.tri(k, k + 1, k + 2); S.tri(k, k + 2, k + 3); };
  for (const { pts, w, rise } of decks) {
    const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = D[D.length - 1]; if (len < 6) continue;
    const X = pts.map((p) => p[0]), Z = pts.map((p) => p[1]), x0 = Math.min(...X) - w / 2, x1 = Math.max(...X) + w / 2, z0 = Math.min(...Z) - w / 2, z1 = Math.max(...Z) + w / 2, met = new Set(over.filter((s) => s[0] < x1 && s[1] > x0 && s[2] < z1 && s[3] > z0).map((s) => s[4])); let step = 0; while (met.has(step)) step++; over.push([x0, x1, z0, z1, step]); // decks that share a height would flicker
    const n = Math.max(2, Math.ceil(len / 9)), ramp = Math.min(70, len * 0.48), ease = (t) => { t = Math.min(1, t); return t * t * (3 - 2 * t); }; let k = 0, was = null;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * len; while (k < D.length - 2 && D[k + 1] < s) k++; const a = pts[k], b = pts[k + 1], l = D[k + 1] - D[k] || 1, t = Math.min(1, (s - D[k]) / l), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, g = groundHeight(x, z);
      const h = s < len / 2 ? rise[0] + (rise[1] - rise[0]) * ease(s / ramp) : rise[2] + (rise[1] - rise[2]) * ease((len - s) / ramp), y = g + 0.35 + step * 0.03 + h, L = [x + dz * w / 2, z - dx * w / 2], R = [x - dz * w / 2, z + dx * w / 2], now = { L, R, y, s, dx, dz };
      if (was) {
        const { L: A, R: C, y: q } = was, m = was.s, nx = Math.round(dz * 127), nz = Math.round(-dx * 127); quad([[A[0], q, A[1]], [C[0], q, C[1]], [R[0], y, R[1]], [L[0], y, L[1]]], [0, 127, 0, 0], [[0, m], [w, m], [w, s], [0, s]]);
        quad([[A[0], q + 1, A[1]], [L[0], y + 1, L[1]], [L[0], y - 1.1, L[1]], [A[0], q - 1.1, A[1]]], [nx, 0, nz, 0]); quad([[R[0], y + 1, R[1]], [C[0], q + 1, C[1]], [C[0], q - 1.1, C[1]], [R[0], y - 1.1, R[1]]], [-nx, 0, -nz, 0]); quad([[A[0], q - 1.1, A[1]], [L[0], y - 1.1, L[1]], [R[0], y - 1.1, R[1]], [C[0], q - 1.1, C[1]]], [0, -127, 0, 0]);
      }
      if (i % 4 === 2 && h > 3.6) { const r = Math.min(w * 0.16, 1.7), B = Array.from({ length: 6 }, (_, j) => [x + Math.cos(j * 1.0472) * r, z + Math.sin(j * 1.0472) * r]); for (let j = 0; j < 6; j++) { const p = B[j], e = B[(j + 1) % 6], c = Math.cos((j + 0.5) * 1.0472) * 127, d = Math.sin((j + 0.5) * 1.0472) * 127; quad([[e[0], g - 2, e[1]], [p[0], g - 2, p[1]], [p[0], y - 1.1, p[1]], [e[0], y - 1.1, e[1]]], [c, 0, d, 0]); } }
      was = now;
    }
  }
  return S.done();
}
