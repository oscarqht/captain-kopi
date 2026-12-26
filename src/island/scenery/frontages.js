// Dressing for the original shells. It never suppresses a base building.
// All colours are linear RGB bytes, dimensions in metres. The only pieces
// higher than the old roofs or projecting over the ground go in roofs, so
// the worker can rasterise a matching flight surface for them.
import { inside, outset } from '../../outline.js';
import { groundHeight } from '../../world.js';
import { box, face, turned, walls, lid } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { estates } from './estateDetails.js';
import { at, distance, edge, frame, lettering, normal, up } from './geometry.js';
import { gap } from './streets.js';
import { townCentre } from './townCentres.js';

const chalk = [221, 217, 201], ecru = [182, 163, 129], shadow = [25, 34, 35];
const tin = [150, 165, 166], glass = [40, 84, 100], red = [161, 41, 14], honey = [246, 156, 21];
const tile = [[149, 52, 27], [111, 32, 16], [86, 42, 29], [60, 65, 65], [153, 67, 33]];
const plaster = [[218, 189, 142], [166, 202, 181], [225, 201, 186], [196, 209, 213], [229, 218, 187]];
const ink = [[12, 61, 57], [102, 46, 25], [39, 76, 107], [105, 24, 17], [54, 59, 54]];
const fascia = [M.solid, null, M.solid, M.solid, M.solid, M.solid];

// A single rectangular face, sometimes measured in bays and floors.
function panel(S, f, lo, hi, bottom, top, d, color, kind, u = hi - lo, v = top - bottom, glow = 0) {
  const a = at(f, lo, d), b = at(f, hi, d);
  face(S, [up(a, f.y + bottom), up(b, f.y + bottom), up(b, f.y + top), up(a, f.y + top)],
    [f.dx, 0, f.dz], color, kind, [[0, 0], [u, 0], [u, v], [0, v]], glow, Math.floor(Math.abs(f.x + f.z)) % 251);
}

// Prefer the public street to the yard. Reject party walls. A row of
// terraces should have porches facing the road, not their neighbours.
function streetSide(pts, b, plan, y) {
  let best, score = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], q = pts[(i + 1) % pts.length], w = distance(a, q);
    if (w < 3.8 || b.hid?.has(i)) continue;
    const f = edge(a, q);
    const [x, z] = at(f, 0, 0.55);
    const obstacles = plan?.obstacles.near(x, z) || [];
    let road = 45, blocked = false;
    for (const o of obstacles) {
      if (o.pts) {
        if (inside(o.pts, x, z)) { blocked = true; break; }
      } else if (o.kind === 4 || o.kind === 1) {
        const outside = (o.a[0] - x) * f.dx + (o.a[1] - z) * f.dz;
        if (outside > 0 && Math.abs(o.dx * f.dz - o.dz * f.dx) > 0.75)
          road = Math.min(road, Math.sqrt(gap(o, x, z)) + (o.kind === 1 ? 6 : 0));
      }
    }
    const grade = Math.min(30, w) - 1.3 * road;
    if (blocked || grade <= score) continue;
    score = grade; f.y = y;
    best = { f, r: w / 2 - 0.14, road };
  }
  return best;
}

// Minimum distance to the nearest road edge, railway, water or neighbouring
// plot. Include the ends of a canopy and allow for the one-metre roof cells.
function porch(f, r, plan, land, max) {
  const n = Math.ceil(2 * r);
  for (let j = 0; j <= n; j++) {
    const u = r * (j * 2 / n - 1), [x, z] = at(f, u, 0);
    const nearby = plan.obstacles.near(x, z);
    for (const o of nearby) if (!o.pts)
      max = Math.min(max, Math.sqrt(gap(o, x, z)) - o.half - (o.kind === 5 ? 4 : 1.15));
    for (let d = 0.45; d <= max + 0.43; d += 0.45) {
      const p = at(f, u, Math.min(max, d));
      if (!land(...p) || nearby.some(o => o.pts && inside(o.pts, ...p))) { max = d - 0.45; break; }
    }
    if (max < 0.7) return 0;
  }
  return max;
}

// Inside the hand-detailed city use the existing windows, roof heights,
// entrances and collisions. Dress the existing end bays with estate colours.
function cityTrim({ base, close }, { f, r }, { number, paint }, h) {
  const colors = estates[paint], w = Math.min(1.35, r * 0.17), d = 0.34;
  for (const side of [-1, 1]) {
    const a = (r - w * 0.5) * side;
    box(base, f, a - w / 2, a + w / 2, 3.2, h - 0.17, 0, d, colors.trim);
    panel(close, f, a - w / 4, a + w / 4, 4, h - 0.43, d + 0.04, colors.shade, M.vent);
  }
  box(base, f, -r, r, h - 0.86, h - 0.27, 0, 0.41, colors.bay);
  const size = Math.min(1.4, (2 * r - 2 * w - 0.6) / (number.length * 0.86 + 0.7));
  const t = (number.length * 0.43 + 0.27) * size;
  box(base, f, -t, t, 3.4, 3.4 + size * 1.5, 0, 0.37, colors.wall);
  lettering(base, f, number, f.y + 3.4 + size * 0.25, 0.43, size, shadow, true);
}

// A through driveway may run under a mapped shell. Never fill it with a
// new roof. Probe the full perimeter, not just the side facing the street.
function clearRoof(pts, { obstacles }) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.ceil(distance(a, b) / 2);
    for (let j = 0; j < n; j++) {
      const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n;
      for (const o of obstacles.near(x, z)) {
        if (!o.pts && gap(o, x, z) < (o.half + (o.kind === 5 ? 3 : 1.5)) ** 2) return false;
      }
    }
  }
  return true;
}

// A pitched cap is only appropriate on small city shells left flat outside
// the centre. The near builder already puts a hip on the same class of house.
function hip(S, pts, x, z, area, y, color, plan) {
  if (pts.length > 8 || area >= 700) return;
  const top = [x, y + Math.min(4, Math.sqrt(area) * 0.22), z];
  const sides = pts.map((p, i) => [up(p, y), top, up(pts[(i + 1) % pts.length], y)]);
  if (sides.some(p => normal(...p)[1] < 0.05) || !clearRoof(pts, plan)) return;
  for (const [a, q, b] of sides) {
    const width = Math.hypot(a[0] - b[0], a[2] - b[2]);
    const u = ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / width;
    const v = Math.sqrt(Math.max(0, (q[1] - y) ** 2 + (x - a[0]) ** 2 + (z - a[2]) ** 2 - u ** 2));
    face(S, [a, q, b], normal(a, q, b), color, M.tiles, [[0, 0], [u, v], [width, 0]]);
  }
}

function house({ base, close, roofs }, { f, r }, h, depth, seed, row, light) {
  const color = plaster[seed % 5], trim = ink[seed % 5], bays = Math.max(1, Math.round(r * 2 / 5.4));
  const floors = Math.max(1, Math.round((h - 3.4) / 3.25));
  const first = Math.min(3.5, h * 0.55);
  panel(base, f, -r, r, first, h - 0.16, 0.13, color, row ? M.shophouse : M.home, bays * 2, floors);
  panel(base, f, -r, r, 0.08, first, 0.14, color, row ? M.stall : M.veranda, bays, row ? 3.32 : 1);
  box(base, f, -r, r, h - 0.32, h - 0.04, 0, 0.32, chalk, fascia);
  if (row) {
    // Plaster reliefs and timber shutters on the upper floor. One connected
    // five-foot way runs under the building's row of individual shop bays.
    for (let j = 0; j <= bays; j++) {
      const u = r * (2 * j / bays - 1);
      box(close, f, u - 0.12, u + 0.12, first, h - 0.3, 0, 0.37, chalk);
      if (depth) box(close, f, u - 0.13, u + 0.13, 0, first, depth - 0.34, depth - 0.07, color);
      if (light || !j) continue;
      // Shallow cornices shade both upper windows of a shop bay.
      const a = u - 2 * r / bays + 0.14;
      for (let k = 1; k <= floors; k++) {
        const y = first + (h - first - 0.16) * k / floors - 0.19;
        box(close, f, a, u - 0.14, y - 0.085, y, 0.09, 0.41, chalk, fascia);
      }
      if (!depth) continue;
      const mid = u - r / bays;
      box(close, f, mid - 0.76, mid + 0.76, first - 0.77, first - 0.2, depth - 0.54, depth - 0.43, trim);
      const sign = frame(...at(f, mid, depth - 0.4), f.dx, f.dz);
      lettering(close, sign, ['KOPI', 'MEE', 'TEH', 'KUIH'][(seed + j) % 4], f.y + first - 0.65, 0, 0.32, chalk, true);
    }
  }
  if (!depth) return;
  box(roofs, f, -r, r, first - 0.13, first + 0.12, 0, depth, trim, fascia);
  if (row) box(base, f, -r, r, -0.05, 0.19, 0, depth, ecru, M.bricks);
  else if (!light) {
    // Leave a gateway along the other half of a terrace house's frontage.
    box(close, f, -r, -0.2, -0.12, 0.64, depth - 0.25, depth, chalk);
    box(close, f, -r, -0.2, 0.64, 1.1, depth - 0.37, depth, [24, 59, 18], M.grass);
  }
}

function business({ base, close, roofs }, { f, r }, h, depth, seed, office) {
  const y = Math.min(h * 0.54, 4.78), color = ink[seed % 5];
  panel(base, f, -r, r, 0.12, y, 0.16, glass, M.shop, 2 * r, 4.75, 217);
  if (office) {
    panel(base, f, -r, r, y, h - 0.12, 0.12, glass, M.office, 2 * r, Math.round((h - y) / 4));
    const n = Math.ceil(2 * r / 7);
    for (let j = 0; j <= n; j++) {
      const u = ((2 * j / n) - 1) * r;
      box(close, f, u - 0.1, u + 0.1, y, h - 0.15, 0, 0.57, tin);
    }
  } else {
    box(base, f, -r, r, y, y + 0.93, 0, 0.34, color, M.panel);
    box(close, f, -r, r, y + 0.11, y + 0.2, 0.34, 0.4, chalk, M.solid, 138);
  }
  if (!depth) return;
  box(roofs, f, -r, r, y - 0.23, y, 0, depth, chalk, fascia);
  box(base, f, -r, r, -0.1, 0.18, 0, depth, ecru, M.paving);
  const n = Math.ceil(r / 3.65);
  for (let j = 0; j <= n; j++) {
    const u = ((2 * j / n) - 1) * r;
    box(close, f, u - 0.16, u + 0.16, 0, y - 0.23, depth - 0.46, depth - 0.14, chalk);
  }
}

// Test the whole footprint of a roof feature against a potentially concave
// building. Do not place skylights across the cut-outs of L-shaped sheds.
function fits(pts, f, r, a, b) {
  for (const d of [a, b]) {
    if (!inside(pts, ...at(f, -r, d)) || !inside(pts, ...at(f, r, d))) return false;
  }
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] - f.x, z = pts[i][1] - f.z;
    const u = x * f.dz - z * f.dx, v = x * f.dx + z * f.dz;
    if (Math.abs(u) < r && v > a && v < b) return false;
    const q = pts[(i + 1) % pts.length], s = q[0] - f.x, t = q[1] - f.z;
    const du = s * f.dz - t * f.dx - u, dv = s * f.dx + t * f.dz - v;
    for (const d of [a, b]) {
      const ratio = (d - v) / dv;
      if (ratio > 0 && ratio < 1 && Math.abs(u + du * ratio) < r) return false;
    }
    if (du) for (const side of [-r, r]) {
      const ratio = (side - u) / du;
      if (ratio > 0 && ratio < 1 && v + dv * ratio > a && v + dv * ratio < b) return false;
    }
  }
  return true;
}

// Round industrial footprints have no street-facing loading doors. Keep the
// surveyed outline even on a slightly irregular ring, with a level, rolled
// lip and either a shallow crown or a darker, flat cover inside it.
function tank({ roofs, base }, pts, u, v, radius, top, h, seed, seam) {
  const r3 = Math.round(radius * 3), r = r3 / 3;
  const color = seed % 7 === 3 ? [153, 176, 169] : [205, 211, 209];
  // At seams cover the baked windows without lifting the existing roofline.
  walls(seam ? base : roofs, pts, top - h - 0.9, top, color, M.drum, 0, Math.round((h + 0.9) * 3));
  if (seam) return 'wraps';
  const flat = seed % 3 === 0, cover = flat ? [47, 39, 42] : seed % 4 ? tin : [102, 123, 130];
  const peak = [u, top - 0.18 + (flat ? 0 : Math.min(1.85, r * 0.079)), v];
  const edge = pts.map(p => up(p, top));
  const inner = pts.map(([x, z]) => {
    const inset = Math.min(0.08, 0.67 / radius);
    return [x + (u - x) * inset, top - 0.18, z + (v - z) * inset];
  });
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const a = inner[i], b = inner[j];
    face(roofs, [edge[i], a, b, edge[j]], normal(edge[i], a, b), color, M.solid);
    face(roofs, [a, peak, b], normal(a, peak, b), cover, M.cap, [[-r / 2, r], [0, 0], [r / 2, r]], 0, r3);
  }
  return 'tanks';
}

function industrial({ base, close, roofs }, { f, r }, pts, h, depth, seed, light) {
  const colors = [[159, 178, 184], [99, 131, 159], [166, 164, 149], [134, 146, 149]];
  const color = colors[seed % 4], y = h + 0.12;
  lid(roofs, pts, f.y + y, true, color, M.sheet, [f.dx, f.dz]);
  const n = Math.min(16, Math.floor(r / 4));
  // Keep maintenance aisles and alternate the spacing of rooflights by lot.
  const pitch = 3 + seed % 3;
  for (let j = 0; j < n; j++) {
    const u = (j - n / 2 + 0.5) * 8;
    const a = frame(...at(f, u, 0), f.dx, f.dz);
    a.y = f.y;
    for (let k = 0; k < 9; k++) {
      const d = -5 - k * 16;
      if (!fits(pts, a, 3.25, d - 14, d)) continue;
      const glazing = (j + seed) % pitch === 1;
      if (!glazing && (seed + k * 5) % 7 === 0) continue;
      const w = glazing ? 0.81 : 3.22;
      box(roofs, a, -w, w, y + 0.01, y + (glazing ? 0.52 : 0.29), d - 14, d, glazing ? glass : [13, 23, 44],
        [M.solid, M.solid, M.solid, M.solid, glazing ? M.curtain : M.solar], glazing ? 56 : 0);
    }
  }
  // Deep shade over the loading bays, high-contrast dock stops, yellow
  // corner guards and reversing marks on the private side of the road.
  const w = Math.min(38, r), atY = Math.min(5.8, h - 0.63);
  box(base, f, -r, r, h - 0.55, h, 0, 0.32, seed % 2 ? glass : red);
  if (depth) box(roofs, f, -w, w, atY - 0.22, atY, 0, depth, tin, fascia);
  const count = Math.min(7, Math.floor(w / 3.2));
  for (let j = 0; j < count; j++) {
    const u = (j - count / 2 + 0.5) * 6.4;
    panel(base, f, u - 2.55, u + 2.55, 0, atY - 0.3, 0.13, shadow, M.solid);
    panel(base, f, u - 2.18, u + 2.18, 0.6, atY - 0.67, 0.16, tin, M.shutter);
    if (!depth) continue;
    box(base, f, u - 2.36, u + 2.36, 0, 0.64, 0, 0.64, shadow);
    for (const sign of [-1, 1]) {
      const s = u + sign * 2.34;
      box(close, f, s - 0.09, s + 0.09, 0.46, 1.88, 0.18, 0.39, honey);
      if (!light) box(close, f, s - 0.08, s + 0.08, 0.01, 0.075, 0.65, depth, honey);
    }
  }
}

export function frontage(lot, out, plan, light) {
  const { b, u, v, area, ghost, trim } = lot, { h, type } = b, pts = turned(b.pts);
  const y = b.gy ?? groundHeight(u, v), seed = Math.abs(Math.floor(u * 7 + v * 13));
  if (lot.centre) {
    townCentre(out, lot.centre, y, (f, r, max) => porch(f, r, plan, out.land, max));
    return 'centres';
  }
  if (type === 5 && pts.length >= 12 && area >= 50) {
    const r = Math.sqrt(area / Math.PI);
    if (r <= 80 && pts.every(([x, z]) => Math.abs(Math.hypot(x - u, z - v) - r) <= r * 0.13)) {
      if (b.hid?.size || !out.land(u, v)) return;
      const ring = outset(pts, (b.lift || 0) + 0.09);
      // A cap fan must face up on every wedge, without crossing a concavity.
      if (!ring.every(([x, z], i) => {
        const [a, q] = ring[(i + 1) % ring.length];
        return (x - u) * (q - v) - (z - v) * (a - u) > 0.05;
      }) || !clearRoof(ring, plan)) return;
      const top = y + h + (b.lift || 0) + (lot.seam ? 0 : 0.32);
      return tank(out, ring, u, v, r, top, h, seed, lot.seam);
    }
  }
  if (lot.seam) return;
  const side = streetSide(pts, b, trim ? null : plan, y);
  if (!side) return;
  if (trim) {
    cityTrim(out, side, trim, h);
    return 'trim';
  }
  const { f, r, road } = side;
  if (Math.abs(groundHeight(f.x, f.z) - y) > 0.8 || !out.land(u, v)) return;
  const room = max => porch(f, r, plan, out.land, max);
  if (type === 5) {
    if (r < 4 || area < 130 || !clearRoof(pts, plan)) return;
    industrial(out, side, pts, h, room(3.7), seed, light);
    return 'industrial';
  }
  if (type === 3 && h < 17 && area < 700) {
    const row = road < 17 && ((u > 5100 && u < 5800 && v > -3910 && v < -1960) ||
      (area > 265 && r > 9 && h <= 12));
    if (ghost) hip(out.roofs, pts, u, v, area, y + h + 0.04, tile[seed % 5], plan);
    house(out, side, h, room(row ? 1.85 : 1.43), seed, row, light);
    return row ? 'shops' : 'houses';
  }
  if (type === 2 || type === 3) {
    panel(out.base, f, -r, r, 3.24, h - 0.21, 0.14, plaster[seed % 5], M.veranda,
      Math.ceil(r / 2.9), Math.max(1, Math.round((h - 3) / 3.2)));
    box(out.base, f, -r, r, h - 0.59, h - 0.07, 0, 0.49, chalk, fascia);
    return 'residential';
  }
  if ((type === 0 || type === 4) && area >= 140 && h >= 6.5 && r > 3.6) {
    business(out, side, h, road < 40 ? room(2.9) : 0, seed, type === 0);
    return type === 0 ? 'office' : 'commercial';
  }
}
