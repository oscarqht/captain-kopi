// The station-side elevations, one anchor per route. These sit on the
// actual shells and keep the original rooflines, including the stepped
// upper floors at West Mall. No station, skybridge or terminal is replaced.
// Name, vertex mean, base height, 8 * area, vertex count, outward edge.
import { box, face, turned } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { at, distance, edge, frame, lettering, rod, shrub, up } from './geometry.js';

export const CENTRES = [
  ['JUNCTION 8', -1104, -7410, 17.2, 74679, 12, -1124, -7406.5, -1106, -7485.5],
  ['SUN PLAZA', -4329, -18222, 21, 51282, 9, -4399, -18229.5, -4307, -18251],
  ['TAMPINES MALL', 9594, -7623, 17.2, 78747, 25, 9553, -7657, 9601.5, -7697],
  ['COMPASS ONE', 4062, -12024, 17.2, 72269, 14, 4063, -11945.5, 4012.5, -11963.5],
  ['CLEMENTI MALL', -10503, -3468, 21, 59953, 34, -10444.5, -3532, -10420, -3478],
  ['JURONG POINT', -16862, -6239, 13.4, 105362, 21, -16880, -6312, -16865, -6270.5],
  ['WEST MALL', -12162, -7360, 5.8, 47067, 14, -12116, -7333, -12137.5, -7303.5],
  ['QUEENSTOWN LIBRARY', -5898, -1677, 9.6, 14681, 8, -5884.5, -1644.5, -5940, -1674],
];

const white = [228, 225, 211], black = [9, 17, 22], blue = [21, 44, 112], red = [151, 17, 18];
const pale = [181, 189, 179], slate = [51, 67, 76], glass = [36, 91, 99], ochre = [208, 128, 11];
const faceOnly = [M.panel, null, M.solid, M.solid, M.solid, M.solid];
const lamps = [[25, 113, 117], [181, 33, 30], [193, 151, 21], [22, 78, 130], [98, 30, 99]];

// Validate once while the untransferred planting data is still available.
// A failed footprint match keeps both the original trees and the normal façade.
export function centreFront({ u, v, b, area }) {
  const i = CENTRES.findIndex(([, x, z, h, a, n]) => x === Math.round(u) && z === Math.round(v) &&
    b.h === h && a === area * 8 && n === b.pts.length);
  if (i < 0) return;
  const pts = turned(b.pts);
  const [name, , , , , , ax, az, bx, bz] = CENTRES[i];
  const a = [ax, az], q = [bx, bz];
  const k = pts.findIndex(([x, z]) => x === ax && z === az);
  if (k < 0 || distance(pts[(k + 1) % pts.length], q)) return;
  const f = edge(a, q), r = distance(a, q) / 2 - 0.2;
  const span = Math.min(r - 0.3, [22, 13, 22, 17, 9.5, 20.8, 12.5, 28][i]);
  return { i, name, f, r, span, h: (i === 6 ? 13.4 : b.h) - 0.15 };
}

export function townCentre({ base, roofs, close }, { i, name, f, r, span, h }, y, room) {
  f.y = y;
  const p = (x, height, d) => up(at(f, x, d), height + y);
  const n = [f.dx, 0, f.dz];
  const panel = (x0, x1, lo, hi, z, c, finish = M.panel, glow = 0) =>
    face(base, [p(x0, lo, z), p(x1, lo, z), p(x1, hi, z), p(x0, hi, z)], n, c, finish,
      [[0, 0], [x1 - x0, 0], [x1 - x0, hi - lo], [0, hi - lo]], glow, i);
  const band = (lo, hi, depth, color, width = r) => box(base, f, -width, width, lo, hi, 0.03, depth, color, faceOnly);
  const sign = (height, z, size, c) => lettering(base, f, name, y + height, z, size, c, true);
  const shaft = (u, w, lo, hi, d, c) => box(base, f, u - w, u + w, lo, hi, 0, d, c, faceOnly);
  const roof = room(f, span, [4.6, 4.1, 3.3, 4.3, 3.8, 4.2, 4, 3.3][i]);
  // The sheltered arcade and ground-floor glazing face the same way as
  // the sign. Carry the overhang in the collision mesh even on light mode.
  panel(-r, r, 0.05, 4.44, 0.14, glass, M.shop, 114);
  const entrance = Math.min(8, span * 0.61);
  const accent = [ochre, ochre, blue, red, glass, red, slate, glass][i];
  // Individual display windows flank the central pair of sliding doors.
  if (i !== 7) for (const side of [-1, 1]) {
    const a = side * (entrance + 0.56), b = side * (r - 0.22);
    const bays = Math.max(1, Math.round((r - entrance) / 5.8));
    face(base, [p(a, 0.12, 0.19), p(b, 0.12, 0.19), p(b, 3.94, 0.19), p(a, 3.94, 0.19)], n, white, M.stall,
      [[0, 0], [bays, 0], [bays, 3.36], [0, 3.36]], 148, i * 9 + side + 1);
  }
  box(base, f, -entrance, entrance, 0.04, 3.98, 0.06, 0.31, black, faceOnly);
  for (const side of [-1, 1]) {
    shaft((entrance + 0.26) * side, 0.23, 0, 4.18, 0.46, accent);
    const x = (entrance - 1.1) * side;
    panel(x - 0.64, x + 0.64, 0.48, 2.87, 0.45, black, M.solid);
    panel(x - 0.57, x + 0.57, 0.57, 2.79, 0.48, accent, M.panel, 87);
    for (const y of [2.37, 2.06, 1.1, 0.92])
      panel(x - 0.43, x + (y > 2 ? 0.41 : 0.21), y, y + (y > 2 ? 0.17 : 0.05), 0.52, white, M.solid, 175);
  }
  for (let j = -2; j < 2; j++) {
    const lo = j * entrance / 2 + 0.085, hi = lo + entrance / 2 - 0.17;
    panel(lo, hi, 0.21, 3.47, 0.34, glass, M.curtain, 189);
    panel(lo, hi, 1.32, 1.48, 0.37, pale, M.solid);
    panel(lo, hi, 3.64, 3.79, 0.37, white, M.solid, 155);
    for (const x of [lo, hi]) shaft(x, 0.043, 0.17, 3.54, 0.4, pale);
    const mid = (lo + hi) / 2;
    shaft(mid, 0.029, 0.19, 3.47, 0.39, slate);
    for (const x of [mid - 0.13, mid + 0.13])
      box(close, f, x - 0.033, x + 0.033, 0.78, 1.27, 0.39, 0.49, white);
  }
  if (roof) {
    box(roofs, f, -span, span, 4.18, 4.43, 0, roof, white, faceOnly);
    box(base, f, -span, span, -0.08, 0.18, 0, roof, pale, M.mall);
    // Carry the paving up to the kerb, inside the existing clearance grid.
    const apron = room(f, entrance + 1.5, 5.85);
    if (apron > roof + 0.25)
      box(base, f, -entrance - 1.5, entrance + 1.5, -0.04, 0.178, roof, apron, [141, 151, 144], M.stone);
    for (const side of [-1, 1]) {
      const x = (entrance + 0.58) * side;
      box(close, f, x - 0.11, x + 0.11, 0.18, 0.2, 0.46, apron, slate, M.solid);
      box(close, f, side * 2 - 0.14, side * 2 + 0.14, 0.18, 0.21, 0.46, apron, ochre, M.grille);
    }
    box(close, f, -entrance, entrance, 0.18, 0.209, 0.36, 0.85, slate, M.grille);
    const bays = Math.floor(2 * span / 5);
    for (let j = 0; j <= bays; j++) {
      const x = (span - 0.22) * (2 * j / bays - 1);
      if (Math.abs(x) > entrance * 0.8)
        box(close, f, x - 0.145, x + 0.145, 0, 4.18, roof - 0.34, roof - 0.05, white, M.solid);
      if (j < bays) box(close, f, x + 0.32, x + 2.65, 4.04, 4.16, roof - 0.55, roof - 0.31, white, M.solid, 152);
    }
    // Low planters at the two ends keep the central doors clear.
    if (roof >= 2.5) for (const sign of [-1, 1]) {
      const x = sign * (span - 2.75);
      box(close, f, x - 1.75, x + 1.75, 0.17, 0.61, roof - 1.55, roof - 0.55, slate, M.stone);
      for (let k = -2; k <= 2; k++) shrub(close, at(f, x + k * 0.68, roof - 1), y + 0.61, 0.54, () => 0.43);
    }
  }

  if (i === 0) {
    // Bishan. LED ribbon above the recessed glazing and slotted stone wall.
    panel(-r, r, 4.43, h, 0.15, slate, M.curtain, 62);
    for (let j = -2; j <= 2; j++) shaft(j * 14, 0.21, 0, 11, 0.93, slate);
    band(5.2, 10.55, 0.43, [166, 120, 89], r * 0.89);
    for (let j = 0; j < 36; j++) {
      const a = (j * 1.735 - 31) * r / 40, lo = 6 + (j * 7 % 11) * 0.3;
      panel(a, a + 1.35, lo, lo + 0.23, 0.46, j % 4 ? black : white, M.solid, j % 4 ? 0 : 224);
    }
    band(11, h - 0.3, 0.97, black);
    for (let j = 0; j < 40; j++) {
      const a = r * (j / 20 - 1);
      const color = lamps[Math.floor(j / 4) % 5];
      panel(a + 0.03, a + r / 20 - 0.03, 11.23, h - 0.51, 1.01, color, M.curtain, 103);
    }
    band(11.75, 15.97, 1.06, black, 14.21);
    sign(12.3, 1.16, 3.12, white);
  } else if (i === 1) {
    // Sembawang. Golden returns and an arched, ribbed entrance fan.
    panel(-r, r, 4.44, h, 0.15, [157, 139, 89], M.panel);
    panel(-r, r, 14.8, 18.6, 0.24, glass, M.curtain);
    band(4.52, h - 0.5, 0.35, ochre, 16.5);
    band(4.45, 9.73, 0.56, black, 11.6);
    const arch = (j, w, z) => p(Math.cos(j * Math.PI / 16) * w, 9.86 + Math.sin(j * Math.PI / 16) * w * 0.8, z);
    for (let j = 0; j < 16; j++) {
      face(base, [arch(j, 0.2, 0.44), arch(j, 12.5, 0.44), arch(j + 1, 12.5, 0.44), arch(j + 1, 0.2, 0.44)], n,
        j % 2 ? [43, 110, 105] : [58, 129, 137], M.solid, null, 53);
      face(base, [arch(j, 1, 0.55), arch(j, 12.7, 0.55), arch(j + 0.12, 12.7, 0.55),
        arch(j + 0.12, 1, 0.55)], n, [246, 172, 34]);
    }
    if (roof > 2) {
      // The glass fan continues out over the door, with golden rafters.
      const end = roof * 0.79;
      const rim = (j, s) => arch(j, 11.9, s);
      for (let j = 0; j < 16; j++) {
        const angle = (j + 0.5) * Math.PI / 16;
        const radial = [Math.cos(angle) * f.dz, Math.sin(angle), -Math.cos(angle) * f.dx];
        face(roofs, [rim(j, 0.44), rim(j + 1, 0.44), rim(j + 1, end), rim(j, end)], radial, glass, M.solid, null, 48);
        rod(close, rim(j, end), rim(j + 1, end), 0.22, ochre);
        if (!(j % 2)) rod(close, rim(j, 0.44), rim(j, end), 0.21, ochre);
      }
      for (const side of [-1, 1]) box(roofs, f, 12 * side - 0.7, 12 * side + 0.7, 0, 10.25, 0, end, ochre);
    }
    sign(5.63, 0.69, 2.98, [253, 56, 17]);
  } else if (i === 2) {
    // Tampines. Glazed shopping galleries between white angled fins.
    panel(-r, r, 4.45, h, 0.17, glass, M.curtain, 138);
    for (const lo of [5, 9, 13, h - 0.51]) band(lo, lo + 0.38, 0.39, pale);
    for (const s of [-1, 1]) for (let j = 0; j < 8; j++) {
      const x = s * (r - 1 - j * 2.14);
      const skew = j % 2 ? 1.22 : -1.22;
      face(base, [p(x, 4.73, 0.46), p(x + 0.44, 4.73, 0.57), p(x + skew + 0.44, h, 0.57), p(x + skew, h, 0.46)], n, white);
    }
    band(9.24, 13.95, 0.53, pale, 14.64);
    sign(10.58, 0.62, 2.12, blue);
  } else if (i === 3) {
    // Sengkang. The front curve is on the street side clear of the LRT.
    panel(-r, r, 4.44, h, 0.14, white, M.panel);
    const width = 17, depth = Math.max(0.93, Math.min(3, roof - 0.24));
    const bulge = t => 0.27 + (depth - 0.27) * (1 - t * t);
    for (let j = -12; j < 12; j++) {
      const a = j / 12, b = (j + 1) / 12;
      const x = a * width, z = b * width, d = bulge(a), e = bulge(b);
      const v = (d - e) / (z - x);
      const normal = [f.dx + v * f.dz, 0, f.dz - v * f.dx];
      const top = t => h - 1.49 * Math.sqrt(Math.max(0, 1 - t * t * 10));
      const ribbon = (lo, hi, offset, c, finish = M.panel) => face(base,
        [p(x, lo, d + offset), p(z, lo, e + offset), p(z, hi, e + offset), p(x, hi, d + offset)],
        normal, c, finish, [[x, lo], [z, lo], [z, hi], [x, hi]]);
      ribbon(4.45, h - 2.05, 0.01, white);
      for (const lo of [5.17, 6.89, 9.36, 13.87]) {
        ribbon(lo, lo + 0.14, 0.09, slate, M.solid);
        ribbon(lo + 0.14, lo + 0.53, 0.16, pale);
      }
      face(base, [p(x, h - 2.07, d), p(z, h - 2.07, e), p(z, top(b), e), p(x, top(a), d)], normal, white);
      face(roofs, [p(x, h, 0), p(z, h, 0), p(z, top(b), e), p(x, top(a), d)], [0, 1, 0], slate);
    }
    for (let j = 0; j < name.length; j++) {
      const x = 2.32 * (j - (name.length - 1) / 2);
      const t = x / width, slope = 2 * t * (depth - 0.27) / width;
      const norm = Math.hypot(1, slope);
      const signFrame = frame(...at(f, x, bulge(t) + 0.15), (f.dx + slope * f.dz) / norm, (f.dz - slope * f.dx) / norm);
      lettering(base, signFrame, name[j], y + 10.42, 0, 2.66, j < 7 ? blue : red, true);
    }
  } else if (i === 4) {
    // Clementi. Narrow coloured panes set into a charcoal envelope.
    panel(-r, r, 4.45, h, 0.13, slate, M.panel);
    panel(-16, 16, 4.53, 16.65, 0.22, glass, M.curtain, 143);
    for (let j = 0; j < 12; j++) for (let k = 0; k < 3; k++) {
      const a = -15.92 + j * 2.66, lo = 4.55 + k * 4.04;
      if ((k + j) % 4 !== 0) panel(a, a + 1.16, lo, lo + 3.95, 0.33, lamps[(k + j * 3) % 4], M.panel, 31);
    }
    for (let j = 0; j < 4; j++) band(4.51 + 4.04 * j, 4.75 + 4.04 * j, 0.42, pale, 16.2);
    for (let j = 0; j < 13; j++) shaft(-15.96 + j * 2.66, 0.077, 4.5, 16.89, 0.45, pale);
    band(16.94, h, 0.52, [139, 155, 159], 16.2);
    sign(17.88, 0.64, 2.16, blue);
  } else if (i === 5) {
    // Boon Lay. Broad white spandrels over a projecting glass canopy.
    panel(-r, r, 4.45, h, 0.14, white, M.panel);
    for (const lo of [5.73, 7.06, 8.39, 9.72, 11.05]) band(lo, lo + 0.32, 0.36, pale);
    band(6.65, 11.39, 0.43, white, 16.4);
    lettering(base, f, 'JURONG      ', y + 7.7, 0.55, 2.67, red, true);
    lettering(base, f, '       POINT', y + 7.7, 0.55, 2.67, slate, true);
    if (roof) for (let j = -5; j <= 5; j++) {
      box(close, f, j * 4 - 0.11, j * 4 + 0.11, 4.45, 4.69, 0.18, roof, pale);
    }
  } else if (i === 6) {
    // Bukit Batok. Four stone piers with deep blue bays.
    panel(-r, r, 4.46, h, 0.15, [24, 57, 67], M.curtain, 69);
    for (const t of [-0.95, -0.32, 0.32, 0.95]) shaft(t * r, 1.02, 0, h, 0.51, [180, 146, 108]);
    band(5.36, 6.5, 0.58, [106, 65, 43]);
    band(h - 1.14, h, 0.58, [184, 148, 109]);
    band(5.07, 7.23, 0.61, black, 5.7);
    sign(5.53, 0.69, 1.21, [124, 226, 129]);
  } else {
    // Queenstown library. Repeated concave parapets with glazed arches.
    const bays = 10, pitch = r * 2 / bays;
    for (let j = 0; j < bays; j++) {
      const m = -r + (j + 0.5) * pitch;
      shaft(m - pitch / 2, 0.19, 0.08, h, 0.46, pale);
      for (let k = 0; k < 8; k++) {
        const x = m + (k / 8 - 0.5) * pitch, x1 = x + pitch / 8;
        const a = Math.sin(k * Math.PI / 8), b = Math.sin((k + 1) * Math.PI / 8);
        face(base, [p(x, 4.45, 0.23), p(x1, 4.45, 0.23), p(x1, 6.92 + b * 1.42, 0.23),
          p(x, 6.92 + a * 1.42, 0.23)], n, [38, 64, 58], M.solid, null, 76);
        face(base, [p(x, 6.92 + a * 1.42, 0.32), p(x1, 6.92 + b * 1.42, 0.32),
          p(x1, h - 0.74 * b, 0.32), p(x, h - 0.74 * a, 0.32)], n, white);
      }
    }
    band(5.12, 6.53, 0.55, white, 7.55);
    sign(5.39, 0.63, 0.88, black);
  }
}
