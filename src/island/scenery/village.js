import { box, face, lid, turned, walls } from '../airport.js';
import { random } from '../build.js';
import { inside, outset } from '../../outline.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { at, distance, edge, frame, lettering, mix, planting, prism, rod, shrub, thinTrees, up } from './geometry.js';

const white = [206, 203, 187], ivory = [230, 201, 151], shade = [68, 51, 40];
const steel = [72, 84, 83], glass = [19, 43, 48], leaf = [33, 86, 11], tile = [146, 40, 23];
const awnings = [[131, 19, 9], [10, 51, 33], [18, 42, 65], [220, 130, 39], [52, 30, 18]];
const paving = [159, 143, 125], letteringBlue = [7, 35, 88], lit = [249, 197, 112];
const inset = (pts, by) => outset(pts, by).map(p => p.map(Math.fround));
const slab = Array(6).fill(M.solid);

const menu = ['KOPI', 'NASI', 'LAKSA', 'TEH', 'ROTI', 'SATAY', 'KAYA', 'MEE'];

function counter(S, f, half, color, name) {
  box(S, f, -half, half, 0.15, 3.65, -1.6, -0.1, [14, 22, 23], M.shop, 150);
  box(S, f, -half, half, 0.15, 1, -0.1, 0.48, steel, M.panel);
  box(S, f, -half, half, 1, 1.12, -0.14, 0.66, white);
  box(S, f, -half, half, 2.72, 3.53, -0.12, 0.35, color, M.panel, 62);
  box(S, f, -half, half, 2.58, 2.72, -0.02, 0.44, lit, M.solid, 198);
  if (name) lettering(S, f, name, 2.9, 0.38, 0.46, white, true);
}

function table(S, f, u, v, parasol) {
  const p = at(f, u, v);
  rod(S, up(p, 0.18), up(p, parasol ? 2.98 : 0.96), 0.068, steel, 4);
  box(S, f, u - 0.54, u + 0.54, 0.96, 1.06, v - 0.4, v + 0.4, ivory);
  for (const s of [-0.78, 0.78]) {
    box(S, f, u - 0.28, u + 0.28, 0.19, 0.58, v - 0.2 + s, v + 0.2 + s, tile);
    box(S, f, u - 0.29, u + 0.29, 0.58, 0.63, v - 0.21 + s, v + 0.21 + s, [190, 59, 16]);
  }
  if (!parasol) return;
  const rim = a => [p[0] + 1.64 * Math.cos(a), 2.39, p[1] + 1.64 * Math.sin(a)];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const wedge = [rim(a), rim(a + Math.PI / 4), up(p, 2.98)];
    face(S, wedge, [Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35], i % 2 ? ivory : parasol);
    face(S, wedge, [0, -1, 0], ivory);
  }
}

// The market's tall straight spine faces the shops. Four overlapping fans
// open towards Lorong Mambong, with dark louvred ventilation between them.
export function villageMarket(S, fine, { pts }, light, { trees }) {
  const f = frame(-7078, -3050, 0.442, 0.897);
  const arc = (r, v) => Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20 - 0.5) * Math.PI;
    return at(f, 1.4 + r * Math.cos(a), -1.6 + v * Math.sin(a));
  });
  const fan = (r, v, back) => [at(f, back, -1.6 - v), ...arc(r, v), at(f, back, -1.6 + v)];
  // Widen the apron around the dining hall, keeping the adjacent service lanes free.
  const apron = [[-25, -22], [3, -23.5], [19, -20], [25, -9], [27, 0], [23, 18],
    [14, 23], [4, 25], [-14, 21], [-25, 18]].map(p => at(f, ...p));
  prism(S, apron, 0, 0.19, paving, M.paving);
  const palms = [], rnd = random(731);
  for (const [u, v] of [[-14, 19], [14, 20.6], [22, 13.7], [23, -14.4], [-22, 18.6]]) {
    box(S, f, u - 1.31, u + 1.31, 0, 0.69, v - 0.76, v + 0.76, white, M.stone);
    palms.push([...at(f, u, v), 0.84 + 0.23 * rnd(), 0.6]);
    for (const d of [-0.72, 0, 0.72]) shrub(fine, at(f, u + d, v), 0.68, 0.75, rnd);
  }
  thinTrees(trees, (x, z) => inside(pts, x, z) || inside(apron, x, z));
  trees.push(planting(f.x, f.z, [], palms));
  const base = fan(21.4, 19.2, -23.4);
  for (let j = 0; j < base.length; j++) {
    const a = base[j], b = base[(j + 1) % base.length], count = Math.ceil(distance(a, b) / 5.4);
    for (let i = 0; i < count; i++) {
      const p = mix(a, b, i / count);
      rod(S, up(p, 0.18), up(p, 4.3), 0.22, white, 5);
    }
  }
  prism(S, fan(13.5, 12.9, -20.6), 0.18, 4.1, glass, M.shop, steel, 145);
  const inner = arc(15.4, 14.9);
  for (let i = 0; i < 20; i += 2) {
    const g = edge(inner[i], inner[i + 2]);
    counter(fine, g, 2.15, awnings[(i + 1) % awnings.length], menu[i / 2 % menu.length]);
    if (!light) for (const u of [-1.15, 1.15]) table(fine, g, u, 2.86);
  }
  for (let i = 0; i < 4; i++) {
    const u = -16.5 + i * 4.8, g = frame(...at(f, u, 11.68), f.dx, f.dz);
    counter(fine, g, 2.33, awnings[i], menu[i]);
    table(fine, f, u, 14.9);
    if (!light) table(fine, f, u + 2.31, 14.9);
  }
  for (const u of [-5.8, -2, 2, 5.8, 18]) table(fine, f, u, u === 18 ? 17.2 : 22.3, u < 0 ? tile : awnings[1]);
  for (let k = 0; k < 4; k++) {
    const y = 4.1 + k * 1.84, r = 24.9 - k * 3.16, v = 21.9 - k * 2.65;
    const outer = fan(r, v, -24.4 + 4.55 * k), inner = fan(r - 4.1, v - 3.7, -20.3 + k * 4.55);
    walls(S, outer, y, y + 0.23, [110, 32, 19], M.solid);
    lid(S, outer, y, false, ivory, M.solid);
    let offset = 0;
    for (let j = 0; j < outer.length; j++) {
      const next = (j + 1) % outer.length, a = outer[j], b = outer[next], len = distance(a, b);
      const n = edge(a, b);
      face(S, [up(a, y + 0.23), up(b, y + 0.23), up(inner[next], y + 1.38), up(inner[j], y + 1.38)],
        [n.dx * 0.3, 1, n.dz * 0.3], k % 2 ? [165, 45, 26] : tile, M.tiles,
        [[offset, 0], [offset + len, 0], [offset + len, 4.2], [offset, 4.2]]);
      offset += len;
    }
    if (k < 3) {
      walls(S, inner, y + 1.38, y + 1.86, [109, 62, 33], M.grille, 126);
      walls(S, outer, y - 0.068, y, [224, 117, 54], M.solid, 143);
    }
    else lid(S, inner, y + 1.38, true, tile, M.tiles);
  }
  const sign = frame(...at(f, 0, 19.8), f.dx, f.dz);
  box(S, sign, -9.1, 9.1, 3.26, 4.55, -1.8, 0.74, ivory, slab);
  box(fine, sign, -9.1, 9.1, 3.21, 3.27, -0.1, 0.79, lit, M.solid, 223);
  lettering(fine, sign, 'HOLLAND VILLAGE', 3.51, 0.8, 0.85, letteringBlue, true);
  for (const u of [-8.6, 8.6]) box(S, sign, u - 0.2, u + 0.2, 0.16, 3.27, -0.1, 0.3, white);
  // Skylit wet-market wing behind the curved dining hall.
  box(S, f, -21.4, -17.5, 6.2, 8.4, -16.5, 13.5, shade, M.grille);
  box(S, f, -22.2, -16.7, 8.4, 8.69, -17.3, 14.3, tile, M.tiles);
}

export function driveMarket(S, fine, { pts }, light) {
  const f = frame(-7312, -2724, 0.293, 0.956);
  prism(S, inset(pts, 0.94), 0, 0.18, paving, M.paving);
  prism(S, inset(pts, -2), 0.18, 4.15, glass, M.shop, steel, 115);
  prism(S, pts, 4.15, 4.64, [139, 50, 23]);
  prism(S, inset(pts, -1.4), 4.64, 8.44, white, M.vent, steel);
  prism(S, inset(pts, 0.3), 8.44, 8.92, white);
  for (let i = 0; i < 3; i++) {
    const u = -24 + i * 23;
    box(S, f, u - 8.1, u + 8.1, 8.91, 10.12, -7.4, 12.2, steel, M.grille);
    box(S, f, u - 8.4, u + 8.4, 10.12, 10.36, -7.7, 12.5, [99, 103, 106], M.panel);
  }
  const gate = edge(pts[1], pts[2]);
  box(S, gate, -9.8, 9.8, 3.1, 4.62, -2, 1.4, [225, 77, 17], slab);
  lettering(fine, gate, 'HOLLAND DRIVE', 3.38, 1.44, 0.91, white, true);
  for (let i = -4; i <= 4; i++) {
    const u = i * 7.2;
    box(S, f, u - 0.24, u + 0.24, 0.12, 4.16, 17.4, 17.98, white);
    if (!light) counter(fine, frame(...at(f, u, 17.1), f.dx, f.dz), 2.91, awnings[(i + 4) % 5], menu[(i + 4) % menu.length]);
  }
}

// The old street is a row of narrow, individually painted units with deep
// awnings and shutters. Follow the actual bends instead of tiling axis-aligned lots.
export function shopfronts(S, fine, lot, light, { shadeDepth }) {
  const pts = turned(lot.pts), rnd = random(lot.id);
  const washes = [white, [184, 162, 114], [142, 171, 162], [185, 135, 100], [163, 171, 181]];
  prism(S, pts, 0, 7.35, white, M.solid, tile);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = distance(a, b);
    if (len < 5) continue;
    const f = edge(a, b), n = Math.max(1, Math.round(len / 6.35)), pitch = len / n;
    for (let j = 0; j < n; j++) {
      const u = -len / 2 + j * pitch, v = u + pitch, mid = (u + v) / 2;
      const color = washes[Math.floor(rnd() * washes.length)], fabric = awnings[Math.floor(rnd() * awnings.length)];
      box(S, f, u + 0.07, v - 0.07, 0.08, 3.64, 0, 0.12, glass, M.shop, 139);
      box(S, f, u + 0.01, v - 0.01, 3.64, 7.43, 0, 0.15, color);
      box(S, f, u + 0.1, v - 0.1, 3.21, 3.91, 0.14, 0.22, fabric, M.solid, 39);
      if ((i + j) % 3 === 0) {
        const g = frame(...at(f, mid, 0), f.dx, f.dz);
        lettering(fine, g, menu[(i + j) % menu.length], 3.36, 0.25, 0.41, white, true);
        box(fine, g, -1.28, 1.28, 2.78, 2.88, 0.15, 0.5, lit, M.solid, 150);
      }
      box(S, f, u + 0.04, u + 0.34, 0, 7.46, 0.12, 0.43, white);
      const span = Math.min(1.74, pitch * 0.25);
      for (const side of [-1, 1]) {
        const h = mid + side * pitch * 0.213;
        box(S, f, h - span / 2, h + span / 2, 4.53, 6.8, 0.13, 0.24, glass, M.curtain, 105);
        box(fine, f, h - span / 2 - 0.15, h + span / 2 + 0.15, 4.4, 4.55, 0.12, 0.42, white);
        if (!light) for (const dx of [-1, 1]) {
          const x = h + dx * (span / 2 + 0.21);
          box(fine, f, x - 0.18, x + 0.18, 4.58, 6.73, 0.16, 0.23, fabric, M.grille);
        }
      }
      const awning = (lo, hi, y, depth, y2, back, col, finish) => {
        const p = (x, h, d) => up(at(f, x, d), h);
        face(S, [p(lo, y, depth), p(hi, y, depth), p(hi, y2, back), p(lo, y2, back)],
          [f.dx * 0.33, 1, f.dz * 0.33], col, finish, [[0, 0], [pitch, 0], [pitch, depth - back], [0, depth - back]]);
      };
      const depth = shadeDepth(f, u, v, 1.85);
      awning(u, v, 2.5, depth, 3.19, 0.18, fabric, M.solid);
      box(S, f, u, v, 2.32, 2.52, depth - 0.09, depth + 0.01, fabric);
      if (inside(pts, ...at(f, mid, -6))) {
        awning(u, v, 7.45, 0.6, 9.28, -6, j % 3 ? tile : [95, 45, 29], M.tiles);
        // Close the ends of a pitched bay, including the exposed backs around corners.
        box(S, f, u, v, 7.34, 9.27, -6.06, -6, shade, [null, M.grille, null, null, M.solid]);
        for (const side of [-1, 1]) {
          const x = side < 0 ? u + 0.012 : v - 0.012;
          face(S, [up(at(f, x, -6), 7.34), up(at(f, x, 0.6), 7.45), up(at(f, x, -6), 9.28)],
            [side * f.dz, 0, -side * f.dx], tile);
        }
        box(fine, f, u, u + 0.14, 7.4, 7.63, -0.6, 0.68, white);
      }
    }
  }
}

// Planted terraces around a walk-through courtyard at One Holland Village.
export function villageSquare(S, fine, { pts }, light, { trees }) {
  const f = frame(-7167, -3050, 0.53, 0.848), rnd = random(7107);
  prism(S, pts, 0, 0.18, paving, M.paving);
  const garden = [], palms = [];
  const block = (x0, x1, z0, z1, levels, step) => {
    for (let i = 0; i < levels; i++) {
      const y = 0.18 + i * 4.72, b = i >= 2 ? step * Math.floor(i / 2) : 0;
      const right = x1 - b;
      box(S, f, x0 + 0.78, right - 1.36, y, y + 4.02, z0 + 1.02, z1 - 1.05, glass, i < 3 ? M.shop : M.curtain, 110);
      box(S, f, x0, right, y + 4.02, y + 4.72, z0, z1, white, slab);
      for (let v = z0 + 1; v < z1; v += 7.25)
        box(S, f, right - 1.6, right - 0.85, y, y + 4.04, v - 0.38, v + 0.38, white);
      if (i + 1 === levels || (i % 2 && step > 0)) {
        const w = i + 1 === levels ? right - x0 - 1.9 : step - 0.55;
        box(S, f, right - w - 0.55, right - 0.55, y + 4.72, y + 5.13, z0 + 0.75, z1 - 0.75, leaf, M.grass);
        if (i + 1 === levels) {
          const path = right - w * 0.49, lawn = y + 5.13;
          box(S, f, path - 1.04, path + 1.04, lawn, lawn + 0.05, z0 + 1.3, z1 - 1.3, paving, M.paving);
          for (let v = z0 + 4; v < z1 - 3; v += 7.4) {
            garden.push([...at(f, path - 4.1 + rnd() * 0.8, v), 0.48 + rnd() * 0.26, lawn - 0.04]);
            if (!light) box(fine, f, path + 1.1, path + 1.87, lawn, lawn + 0.48, v, v + 2.4, shade);
          }
        }
        for (let v = z0 + 2; v < z1 - 1.4; v += light ? 4.3 : 2.1)
          shrub(fine, at(f, right - 1.88, v), y + 5.13, 1.1 + rnd() * 0.8, rnd);
      }
    }
  };
  block(-17.5, 16.1, -84, -34, 7, 3.7);
  block(-20, 2.1, -32, 30, 4, 3.2);
  block(12, 31, -30, 11, 3, 3);
  block(14, 38, 25, 55, 3, 2.8);
  block(-14.8, 10, 34, 62, 2, 0);
  for (let i = 0; i < 6; i++)
    box(S, f, 16 - i, 37, 0.18, 0.37 + 0.21 * i, 19 + i, 20 + i, white, M.stone);
  const sign = frame(...at(f, 23, 11.3), f.dx, f.dz);
  lettering(fine, sign, 'ONE HOLLAND VILLAGE', 8.98, 0, 0.54, shade, true);
  for (const v of [-25, -14, -3, 8, 19, 28]) {
    palms.push([...at(f, 5, v), 0.8 + 0.18 * rnd(), 0.16]);
    box(S, f, 4.13, 5.83, 0.18, 0.53, v - 1.9, v + 1.9, white);
    for (const k of [-1, 0, 1]) shrub(fine, at(f, 5, v + k), 0.53, 0.77, rnd);
  }
  for (let i = 0; i < 5; i++) {
    table(fine, f, 15 + i * 4.3, 14.9, i % 2 ? tile : awnings[3]);
    palms.push([...at(f, 40.5, -9 + 9.9 * i), 0.84 + rnd() * 0.35, 0.1]);
  }
  thinTrees(trees, (x, z) => inside(pts, x, z));
  trees.push(planting(f.x, f.z, garden, palms));
}
