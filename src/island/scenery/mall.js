import { box, face } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { random } from '../build.js';
import { at, frame, prism, rod, shrub, up } from './geometry.js';

const sandstone = [136, 84, 48], eave = [222, 214, 183], teal = [35, 115, 151];
const pewter = [98, 112, 117], post = [16, 24, 30], glow = [250, 202, 147];

// The two rounded shop entrances facing each other across the driveway.
// Stay inside the shop apron and use the same clearance in both profiles.
export function entrance(S, fine, f, half, depth, light) {
  const outline = d => {
    const path = [at(f, -half, 0)];
    for (let i = 0; i <= 12; i++) {
      const a = i * Math.PI / 12;
      path.push(at(f, -half * Math.cos(a), (0.44 + 0.56 * Math.sin(a)) * d));
    }
    path.push(at(f, half, 0));
    return path;
  };
  prism(S, outline(depth), 0, 0.11, sandstone, M.bricks, eave);
  prism(S, outline(depth), 3.18, 4.09, sandstone, M.bricks);
  prism(S, outline(depth + 0.05), 4.09, 4.2, eave);
  prism(S, outline(depth), 4.2, 4.32, teal);
  for (const side of [-1, 1]) {
    const p = at(f, half * 0.66 * side, depth * 0.65);
    rod(S, up(p, 0.11), up(p, 3.18), 0.24, eave, 9);
    if (!light) rod(fine, up(p, 0.12), up(p, 0.46), 0.28, sandstone, 9);
  }
  for (let i = -2; i <= 2; i++) {
    const a = i * Math.PI / 9, u = Math.sin(a), v = Math.cos(a);
    const [x, z] = at(f, half * u, (0.44 + 0.56 * v) * depth);
    const t = Math.atan2(u * depth * 0.56, v * half);
    const g = frame(x, z, f.dx * Math.cos(t) + f.dz * Math.sin(t), f.dz * Math.cos(t) - f.dx * Math.sin(t));
    box(fine, g, -0.27, 0.27, 3.37, 3.91, -0.11, 0.04, eave);
    for (const j of [-0.11, 0.11]) for (const k of [-0.11, 0.11])
      box(fine, g, j - 0.086, j + 0.086, 3.55 + k, 3.73 + k, 0.04, 0.065, [101, 42, 13], [M.solid], 114);
  }
}

function bench(S, f, light) {
  box(S, f, -1.12, 1.12, 0.52, 0.61, -0.25, 0.28, pewter);
  box(S, f, -1.12, 1.12, 0.6, 1.06, -0.31, -0.22, pewter, M.grille);
  for (const end of [-0.89, 0.89]) {
    box(S, f, end - 0.045, end + 0.045, 0.08, 0.53, -0.18, 0.21, post);
    if (light) continue;
    box(S, f, end - 0.035, end + 0.035, 0.6, 0.84, 0.14, 0.2, pewter);
    box(S, f, end - 0.035, end + 0.035, 0.8, 0.85, -0.23, 0.2, pewter);
  }
}

function lightPole(S, f) {
  const p = (x, y) => up(at(f, x, 0), y);
  rod(S, p(0, 0.08), p(0, 4.44), 0.095, post, 6, 0.065);
  for (const side of [-0.85, 0.85]) {
    rod(S, p(0, 4.28), p(side, 4.71), 0.052, post, 5);
    rod(S, p(side, 4.7), p(side, 4.88), 0.12, glow, 8, 0.38, 234);
    rod(S, p(side, 4.88), p(side, 4.99), 0.43, post, 8, 0.03);
  }
}

// Stagger the branches to avoid a row of identical crowns on the promenade.
function tree(S, bed, rnd, light) {
  const p = at(bed, 0, 0), h = 3.85 + 0.74 * rnd(), trunk = [55, 37, 20];
  rod(S, up(p, 0.54), up(p, h + 0.8), 0.16, trunk, 6, 0.074);
  shrub(S, p, h, 1.74, rnd);
  const arms = light ? 3 : 5;
  for (let i = 0; i < arms; i++) {
    const a = (i + rnd() * 0.2) * Math.PI * 2 / arms;
    const q = at(bed, Math.cos(a) * 1.28, Math.sin(a) * 0.98);
    const y = h - 0.95 + rnd() * 0.54;
    rod(S, up(p, y - 1.11), up(q, y + 0.26), 0.068, trunk, 4, 0.033);
    shrub(S, q, y, 1.12 + rnd() * 0.46, rnd);
  }
}

// The baked pedestrian line between blocks 178 and 183 runs along z =
// -5524.5. Keep its full 2.5 m width open. Both frontages share one tile.
export function marketWalk(S, fine, lots, light) {
  if (!['178', '183'].every(n => lots.some(l => l.number === n && l.street === 'Toa Payoh Central'))) return;
  const f = frame(-1040, -5524.5);
  const strip = (a, b, c, d, y, colour) => {
    const corners = [[a, c], [a, d], [b, d], [b, c]];
    // Continuous metre coordinates relative to the first double-headed lamp.
    face(S, corners.map(([u, v]) => up(at(f, u, v), y)), [0, 1, 0], colour, M.mall,
      corners.map(([u, v]) => [u + 62.85, v]));
  };
  strip(-76, 76, -4.2, 4.2, 0.085, [195, 141, 82]);
  for (let i = -73; i <= 73; i += 5.8) {
    strip(i, i + 0.58, -1.85, 1.85, 0.106, [78, 78, 70]);
    strip(i + 2.9, i + 3.48, -1.85, 1.85, 0.106, eave);
  }
  const rnd = random(178183);
  for (const side of [-1, 1]) {
    const v = side * 2.62;
    strip(-76, 76, v - 0.64, v + 0.64, 0.102, [95, 89, 73]);
    for (let u = side < 0 ? -65 : -51; u < 70; u += 28) {
      const g = frame(...at(f, u, v), 0, -side);
      bench(fine, g, light);
      lightPole(fine, frame(...at(f, u + 2.15, v)));
      const bed = frame(...at(f, u - 5, v));
      box(fine, bed, -2.43, 2.43, 0.08, 0.54, -0.61, 0.61, [144, 124, 97], M.stone);
      box(fine, bed, -2.25, 2.25, 0.52, 0.56, -0.47, 0.47, [44, 54, 22]);
      for (let j = -2; j <= 2; j++) shrub(fine, at(bed, j * 0.87, 0), 0.55, 0.5 + 0.12 * rnd(), rnd);
      if (side > 0) tree(fine, bed, rnd, light);
    }
  }
}
