// Local frames and mesh primitives shared by the landmark, street and block builders.
// Positions are metres east, up and south. Colours are linear RGB bytes.
import { face, turned, walls, lid, GLYPHS } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';

const pearl = [163, 173, 177], leaf = [17, 56, 10];
export const frame = (x, z, dx = 0, dz = 1) => ({ x, z, dx, dz, y: 0 });
export const at = (f, u, v) => [f.x + f.dz * u + f.dx * v, f.z - f.dx * u + f.dz * v];
export const up = ([x, z], y) => [x, y, z];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const curve = (a, b, c, count = 12) => Array.from({ length: count + 1 }, (_, i) => {
  const t = i / count;
  return mix(mix(a, b, t), mix(b, c, t), t);
});
export function prism(S, path, low, high, color, finish = M.solid, roof = color, glow = 0) {
  const p = turned(path);
  walls(S, p, low, high, color, finish, glow);
  lid(S, p, high, true, roof, finish === M.shop ? M.panel : finish);
  if (low > 0.2) lid(S, p, low, false, pearl, M.solid);
}

// A round column or handrail. The rings share the same two axes even on an incline.
export function rod(S, a, b, r, color, n = 6, r1 = r, glow = 0) {
  const [x, y, z] = b.map((v, i) => v - a[i]), len = Math.hypot(x, y, z), w = Math.hypot(x, z);
  if (len < 0.001) return;
  const e = w ? [z / w, 0, -x / w] : [1, 0, 0];
  const g = [y * e[2], z * e[0] - x * e[2], -y * e[0]].map(v => v / len);
  const dir = i => e.map((v, j) => v * Math.cos(i * Math.PI * 2 / n) + g[j] * Math.sin(i * Math.PI * 2 / n));
  const point = (p, d, k) => p.map((v, j) => v + k * d[j]);
  let d = e;
  for (let i = 1; i <= n; i++) {
    const next = dir(i);
    face(S, [point(a, d, r), point(a, next, r), point(b, next, r1), point(b, d, r1)], mix(d, next, 0.5), color, M.solid, null, glow);
    d = next;
  }
}

const signs = {
  J: [[0, 1, 1, 1], [0.7, 1, 0.7, 0.15, 0.5, 0, 0.18, 0, 0, 0.19]],
  K: [[0, 0, 0, 1], [1, 1, 0, 0.5, 1, 0]],
  O: GLYPHS[0], P: [[0, 0, 0, 1, 1, 1, 1, 0.5, 0, 0.5]],
  S: [[1, 1, 0, 1, 0, 0.5, 1, 0.5, 1, 0, 0, 0]],
  U: [[0, 1, 0, 0, 1, 0, 1, 1]], V: [[0, 1, 0.5, 0, 1, 1]],
  Q: [...GLYPHS[0], [0.56, 0.36, 1.13, -0.1]],
  W: [[0, 1, 0.18, 0, 0.5, 0.55, 0.82, 0, 1, 1]],
  Y: [[0, 1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0]],
  Z: [[0, 1, 1, 1, 0, 0, 1, 0]],
};

export function lettering(S, f, text, y, v, height, color, flat = false) {
  const pitch = height * 0.86;
  for (let i = 0; i < text.length; i++) {
    const glyph = GLYPHS[text[i]] || signs[text[i]];
    for (const stroke of glyph || []) {
      let last;
      for (let j = 0; j < stroke.length; j += 2) {
        const p = up(at(f, pitch * (i - (text.length - 1) / 2) + (stroke[j] - 0.5) * height * 0.57, v), y + stroke[j + 1] * height);
        if (last && flat) {
          const dx = p[0] - last[0], dy = p[1] - last[1], dz = p[2] - last[2];
          const r = height * 0.065 / Math.hypot(dx, dy, dz);
          const offset = (a, k) => [a[0] - f.dz * dy * k, a[1] + (dx * f.dz - dz * f.dx) * k, a[2] + f.dx * dy * k];
          face(S, [offset(last, r), offset(p, r), offset(p, -r), offset(last, -r)], [f.dx, 0, f.dz], color, M.solid, null, 95);
        } else if (last) rod(S, last, p, height * 0.062, color, 5, height * 0.062, 95);
        last = p;
      }
    }
  }
}

export function normal(a, b, c) {
  const [x, y, z] = b.map((v, i) => v - a[i]), [u, v, w] = c.map((v, i) => v - a[i]);
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}

// Keep the island's existing rain trees and palms in the same instance layout.
// Roof gardens can set a planting height above ground.
export function planting(x, z, trees, palms = []) {
  const instances = list => {
    const out = new Float32Array(list.length * 16);
    list.forEach(([u, v, size, y = -0.12], i) => {
      const c = Math.cos(i) * size, s = Math.sin(i) * size;
      out.set([c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, u, y, v, 1], i * 16);
    });
    return out;
  };
  return { x, z, tree: instances(trees), palm: instances(palms) };
}

export function thinTrees(groups, blocked) {
  for (const group of groups) for (const type of ['tree', 'palm']) {
    const a = group[type];
    let end = 0;
    for (let i = 0; i < a.length; i += 16) {
      if (blocked(a[i + 12], a[i + 14])) continue;
      if (i !== end) a.copyWithin(end, i, i + 16);
      end += 16;
    }
    if (end !== a.length) group[type] = a.slice(0, end);
  }
}

// Slightly overlapping, faceted crowns, with a darker lower tier.
export function shrub(S, [x, z], y, r, rnd) {
  const h = r * (0.96 + rnd() * 0.42);
  const top = [x + (rnd() - 0.5) * r * 0.5, y + h, z + (rnd() - 0.5) * r * 0.5];
  const c = rnd() > 0.45 ? [25, 60, 10] : [15, 46, 9], start = rnd();
  const ring = Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3 + start, size = r * (0.86 + 0.3 * rnd());
    return [x + size * Math.cos(a), y + h * (0.56 + rnd() * 0.32), z + size * Math.sin(a)];
  });
  const foot = ([a, , b]) => [x + 0.55 * (a - x), y, z + 0.55 * (b - z)];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    face(S, [a, top, b], normal(a, top, b), c, M.grass);
    face(S, [a, b, foot(b), foot(a)], normal(a, b, foot(b)), leaf, M.grass);
  });
}

// Rasterise the actual triangles once in the worker. Store two spans at the
// mall so that the tall roof doesn't close the space underneath it.
export function clearance(base, hall) {
  const box = (base || hall).box;
  const x = Math.floor(Math.min(box[0], hall?.box[0] ?? Infinity));
  const z = Math.floor(Math.min(box[2], hall?.box[2] ?? Infinity));
  const w = Math.ceil(Math.max(box[3], hall?.box[3] ?? -Infinity)) - x;
  const h = Math.ceil(Math.max(box[5], hall?.box[5] ?? -Infinity)) - z;
  const ground = new Uint16Array(w * h);
  const ceiling = hall && new Uint16Array(w * h).fill(65535), roof = hall && new Uint16Array(w * h);
  function project({ p, x: indices }, high, low) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
      const ax = p[a] - x, az = p[a + 2] - z, bx = p[b] - x, bz = p[b + 2] - z, cx = p[c] - x, cz = p[c + 2] - z;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 0.0001) continue;
      for (let r = Math.floor(Math.min(az, bz, cz)); r + 0.5 <= Math.max(az, bz, cz); r++) {
        for (let col = Math.floor(Math.min(ax, bx, cx)); col + 0.5 <= Math.max(ax, bx, cx); col++) {
          const u = col + 0.5 - ax, v = r + 0.5 - az;
          const s = (u * (cz - az) - v * (cx - ax)) / det, t = ((bx - ax) * v - (bz - az) * u) / det;
          if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
          const y = Math.round(((1 - s - t) * p[a + 1] + s * p[b + 1] + t * p[c + 1]) * 10);
          const k = r * w + col;
          high[k] = Math.max(high[k], y);
          if (low) low[k] = Math.min(low[k], y);
        }
      }
    }
  }
  if (base) project(base, ground);
  if (hall) project(hall, roof, ceiling);
  return { x, z, w, h, ground, roof, ceiling };
}

// A local frame at the centre of a counter-clockwise edge, +v facing out.
export function edge(a, b) {
  const len = distance(a, b);
  return frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[1] - a[1]) / len, (a[0] - b[0]) / len);
}
