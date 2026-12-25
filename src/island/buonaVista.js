// One flight sector. As at the airports, assemble the meshes in the map worker.
// Dimensions, reference dates and the boundary between observations and estimates
// are in outputs/buona-vista/report.md. No photos or map services are needed here.
import { works, face, box, turned, walls, lid, GLYPHS } from './airport.js';
import { random } from './build.js';
import { outset } from '../outline.js';
import { FINISH as M } from './buonaVistaSite.js';

const white = [202, 207, 204], pearl = [163, 173, 177], metal = [85, 103, 108], glass = [12, 43, 51];
const dark = [12, 18, 22], deck = [84, 86, 80], warm = [231, 168, 81], orange = [247, 69, 5];
const leaf = [17, 56, 10], lime = [48, 92, 16], soil = [23, 15, 7];
const frame = (x, z, dx = 0, dz = 1) => ({ x, z, dx, dz, y: 0 });
const at = (f, u, v) => [f.x + f.dz * u + f.dx * v, f.z - f.dx * u + f.dz * v];
const up = ([x, z], y) => [x, y, z];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const curve = (a, b, c, count = 12) => Array.from({ length: count + 1 }, (_, i) => {
  const t = i / count;
  return mix(mix(a, b, t), mix(b, c, t), t);
});
function prism(S, path, low, high, color, finish = M.solid, roof = color, glow = 0) {
  const p = turned(path);
  walls(S, p, low, high, color, finish, glow);
  lid(S, p, high, true, roof, finish === M.shop ? M.panel : finish);
  if (low > 0.2) lid(S, p, low, false, pearl, M.solid);
}

// A round column or handrail. The rings share the same two axes even on an incline.
function rod(S, a, b, r, color, n = 6, r1 = r, glow = 0) {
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

function lettering(S, f, text, y, v, height, color) {
  const pitch = height * 0.86;
  for (let i = 0; i < text.length; i++) {
    const glyph = text[i] === 'S' ? [[1, 1, 0, 1, 0, 0.5, 1, 0.5, 1, 0, 0, 0]] : GLYPHS[text[i]];
    for (const stroke of glyph || []) {
      let last;
      for (let j = 0; j < stroke.length; j += 2) {
        const p = up(at(f, pitch * (i - (text.length - 1) / 2) + (stroke[j] - 0.5) * height * 0.57, v), y + stroke[j + 1] * height);
        if (last) rod(S, last, p, height * 0.062, color, 5, height * 0.062, 95);
        last = p;
      }
    }
  }
}

// The Star. Local +u runs north along the concave glass front, +v faces the MRT approach to the east.
const star = frame(-7794, -2580, 1, 0);
const world = p => p.map(([u, v]) => at(star, u, v));
const point = (u, y, v) => up(at(star, u, v), y);

function auditorium(S, fine) {
  // Successive changes of batter form the projecting white facets, clerestories
  // and the deep double lip over the bowed foyer. Keep the soffit above the plaza.
  const profile = (scale, bow) => world([
    [-25, -64], [33, -57], [44, -34], [43, 27], [43, 62 + bow],
    ...curve([34, 60 + bow], [7, 27 + bow], [-29, 33 + bow], 18),
    [-43, 30 + bow], [-50, 12], [-45, -13],
  ].map(([u, v]) => [u * scale, v * scale]));
  // height, width, projection at the front, wrap finish, glazed front
  const levels = [
    [24, 0.76, -3], [31, 0.87, 1, M.panel, true], [32, 0.87, 1, M.solid, true],
    [33, 0.95, 3, M.solid, true], [35.5, 0.94, 3, M.curtain, true],
    [36, 0.99, 3, M.solid, true], [46, 1.055, 3, M.panel, true],
    [46.7, 1.075, 9, M.solid], [47.2, 1.075, 9, M.solid],
    [47.45, 0.972, 1, M.solid], [50.5, 0.99, 2, M.curtain, true],
    [51, 1.04, 2, M.solid, true], [60, 1.08, 4, M.panel, true],
    [61.8, 1.09, 10, M.panel], [62.3, 1.09, 10, M.solid],
    [62.6, 0.94, -4, M.solid], [67, 0.99, -1, M.curtain],
    [68.6, 1.04, 0, M.panel], [69, 1.04, 0, M.solid],
  ];
  // A second set of distances keeps the mullions aligned as the glass flares out.
  const reference = profile(1, 0);
  const sweep = reference.map(([x, z]) => {
    const u = star.z - z, v = x - star.x;
    return Math.max(0, (v + 8) / 70) * (4.8 * (u / 43) ** 2 - 1.35);
  });
  const loft = (y, scale, bow) => profile(scale, bow).map((p, i) => up(p, y + sweep[i] * Math.min(1, (y - 24) / 9, (69 - y) / 6)));
  let lower = loft(...levels[0]), low = levels[0][0];
  lid(S, lower.map(([x, , z]) => [x, z]), low, false, pearl, M.panel);
  for (const [y, scale, bow, finish, glazed] of levels.slice(1)) {
    const upper = loft(y, scale, bow);
    let along = 0;
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length, a = lower[i], b = lower[j], c = upper[j], d = upper[i];
      const len = distance(reference[i], reference[j]);
      const front = i >= 5 && i < 23, kind = front && glazed ? M.curtain : finish;
      const color = kind === M.curtain ? (front ? glass : dark) : finish === M.panel ? pearl : white;
      const uv = [[along, low], [along + len, low], [along + len, y], [along, y]];
      face(S, [a, b, c, d], normal(a, d, b), color, kind, uv, kind === M.curtain ? 156 : 0);
      if (front && glazed && y - low > 3) rod(fine, a, d, 0.12, metal, 5);
      if (front && (y === 47.2 || y === 62.3)) rod(fine, d, c, 0.14, white, 5, 0.14, 255);
      along += len;
    }
    lower = upper;
    low = y;
  }
  // A shallow folded roof. Use the actual edge of the clerestory as the eave.
  const back = point(-3, 73, -46), peak = point(-3, 75, 24);
  const roof = (a, b, c) => {
    const n = normal(a, b, c);
    face(S, [a, b, c], n[1] < 0 ? n.map(v => -v) : n, white, M.panel, [a, b, c].map(([x, , z]) => [x, z]));
  };
  for (let i = 0; i < lower.length; i++) {
    roof(lower[i], lower[(i + 1) % lower.length], i >= 3 && i < 25 ? peak : back);
  }
  for (const i of [3, 25]) roof(lower[i], back, peak);
}

function normal(a, b, c) {
  const [x, y, z] = b.map((v, i) => v - a[i]), [u, v, w] = c.map((v, i) => v - a[i]);
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}

function terraces(S, fine) {
  const rear = world([[-24, -65], [44, -53], [41, -13], [8, -23], [-30, -20], [-44, -11]]);
  prism(S, rear, 0, 35, pearl, M.panel);
  for (const y of [6, 12, 18, 24, 30]) prism(S, outset(rear, 0.6), y, y + 0.35, white);
  // Three horseshoe galleries leave the arrival court open to the east and south.
  const north = [[6, -31], [43, -36], [40, 32], [37, 58], ...curve([32, 61], [9, 65], [10, 45]), ...curve([10, 37], [34, 3], [6, -15])];
  const south = [[-32, -37], [-8, -27], [-15, -13], ...curve([-20, -8], [-33, 8], [-29, 23]), ...curve([-28, 28], [-28, 40], [-43, 36]), [-53, 20], [-47, -5]];
  for (const [wing, edge] of [[north, 1], [south, -1]]) {
    for (let i = 0; i < 3; i++) {
      const floor = 6 * i, path = world(wing.map(([u, v]) => [u + edge * i * 1.35, v - i * 2]));
      const lip = outset(path, 3.8 - i * 0.45);
      prism(S, path, floor, floor + 5.8, glass, M.shop, deck, 150);
      prism(S, lip, floor + 5.45, floor + 6, white, M.solid, deck);
      walls(fine, lip, floor + 6, floor + 6.9, metal, M.curtain, 30);
      if (i === 1) {
        const arc = lip.filter(([x]) => x > star.x + (edge > 0 ? 50 : 31));
        // Short planted runs follow the curved gallery rim.
        for (const [j, p] of arc.entries()) if (j % 3 !== 0) {
          const q = arc[j - 1];
          if (distance(p, q) < 6) rod(fine, up(p, 12.48), up(q, 12.48), 0.56, leaf, 6);
        }
      }
      for (let j = 0; j < lip.length; j++) {
        const p = up(lip[j], floor + 6.92), q = up(lip[(j + 1) % lip.length], floor + 6.92);
        rod(fine, p, q, 0.07, white, 4);
        if (i < 2) rod(fine, up(lip[j], floor + 5.61), up(lip[(j + 1) % lip.length], floor + 5.61), 0.068, warm, 4, 0.068, 255);
      }
    }
  }
  // Splayed structural columns frame the open atrium, with a second storey of glass to the north.
  prism(S, world([[16, 10], [38, 15], [33, 51], [12, 47]]), 18, 28, metal, M.shop, deck, 115);
  for (const [u, v, du, dv] of [[-23, 21, -9, 0], [-22, 21, 0, -5], [12, 20, 7, 4], [14, 12, -4, -8], [-9, -9, -8, 5], [9, -10, 12, 2], [-40, 7, 6, -4], [33, 23, 3, -5]]) {
    rod(S, point(u, 0, v), point(u + du, 30, v + dv), 1.04, white, 12, 1.5);
  }
  // Paved fan between the gallery wings and the drop-off, with contrasting inlays.
  const fan = [[-34, 15], [-30, -14], [0, -25], [30, -15], [32, 58], [7, 65], [-18, 71], [-37, 56], [-44, 42]];
  prism(S, world(fan), 0, 0.115, [154, 136, 114], M.paving);
  for (const u of [-16, 4]) {
    for (const d of [0, 0.7]) box(fine, star, u + d, u + d + 0.3, 0.12, 0.126, 1, 64, metal);
  }
  // Recessed shops, the stepped amphitheatre and an escalator at each side.
  prism(S, world([[-16, -23], [11, -24], [13, -15], [-16, -14]]), 0, 17, glass, M.shop, deck, 158);
  for (let i = 0; i < 10; i++) {
    const r = 6 + i * 0.93;
    const step = [...curve([-r, 0], [-6, -r - 6], [r, -4]), ...curve([r, -5.2], [-6, -r - 7.6], [-r, -1.2])];
    prism(fine, world(step), 0, 0.3 + 0.29 * i, i % 2 ? pearl : deck);
  }
  for (const side of [-1, 1]) {
    const start = 11 * side - 4, end = start + side * 10;
    const step = (t, offset, y) => point(start + (end - start) * t, 0.14 + t * 5.86 + y, 8 + offset);
    for (let i = 0; i < 30; i++) {
      const a = i / 30, b = (i + 1) / 30;
      const corners = [step(a, -1.9, 0), step(b, -1.9, 0), step(b, 1.9, 0), step(a, 1.9, 0)];
      for (const p of corners) p[1] = corners[1][1];
      face(fine, corners, [0, 1, 0], i % 2 ? metal : dark);
      face(fine, [step(a, -1.9, 0), corners[0], corners[3], step(a, 1.9, 0)], [0, 0, side], metal);
    }
    for (const v of [-1.9, 0, 1.9]) {
      const col = [step(0, v, -0.12), step(1, v, -0.7), step(1, v, 1.13), step(0, v, 1.13)];
      face(S, col, [1, 0, 0], metal);
      face(S, col, [-1, 0, 0], pearl);
      rod(fine, step(0, v, 1.1), step(1, v, 1.1), 0.095, warm, 5, 0.095, 238);
    }
  }
  const rnd = random(392);
  // Bench planters beside the columns, clear of the central approach.
  for (const u of [-20, 6]) for (const v of [23, 38]) {
    box(fine, star, u - 1.05, u + 1.05, 0.1, 0.8, v, v + 6, pearl, M.stone);
    for (let i = 0; i < 6; i++) shrub(fine, at(star, u, v + i + 0.5), 0.76, 0.82, rnd);
    const side = Math.sign(-u);
    for (let i = 0; i < 4; i++) {
      const x = u + side * (1.1 + i * 0.15);
      box(fine, star, x - 0.06, x + 0.06, 0.53, 0.6, v + 0.2, v + 5.8, [115, 55, 19]);
    }
    for (const z of [v + 0.5, v + 3, v + 5.5]) {
      const x = u + side * 1.3;
      box(fine, star, x - 0.25, x + 0.25, 0.1, 0.54, z - 0.06, z + 0.06, metal);
    }
  }
  for (let i = 0; i < 3; i++) {
    const v = 63.8 - i * 2.15, y = 1.1 + i * 1.23;
    const outer = curve([-9, v], [20, v + 9], [36, v - 5], 24);
    const strip = world([...outer, ...outer.map(([u, v]) => [u, v - 2]).reverse()]);
    prism(S, strip, 0, y, white, M.solid, soil);
    prism(S, outset(strip, -0.25), y, y + 0.62, i === 1 ? lime : leaf, M.grass);
    for (const [u, v] of outer) shrub(fine, at(star, u, v - 0.7), y + 0.22, 1.05, rnd);
  }
  // Bronze face and raised letters at the edge of the water garden.
  const sign = frame(-7741, -2547, 0.78, 0.626);
  box(S, sign, -7.7, 7.7, 0, 1.38, -3, 0, [60, 28, 13], M.stone);
  box(S, sign, -7.55, 7.55, 1.38, 1.47, -2.9, -0.12, [8, 53, 52], M.curtain);
  for (let i = -7; i <= 7; i++) shrub(fine, at(sign, i, -2.4), 1.42, 0.82, rnd);
  lettering(fine, sign, 'THE STAR', 0.39, 0.15, 1.38, white);
}

// Slightly overlapping, faceted crowns, with a darker lower tier.
function shrub(S, [x, z], y, r, rnd) {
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

// 22 and 23 Ghim Moh Link. The street side of each actual footprint has two
// projecting stacks separated by a recessed stair bay. The end wings differ.
const lobby = 4.4, storeys = 40, roofLine = 120.8, pitch = (roofLine - lobby) / (storeys - 1);
const both = Array(6).fill(M.solid);
function homes(S, fine, lot, number) {
  const pts = turned(lot.pts);
  const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const grey = [93, 100, 99], pale = [184, 190, 192];
  const roadSide = p => (p[0] - x) * 0.614 - (p[1] - z) * 0.789;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = distance(a, b);
    const f = frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[1] - a[1]) / len, (a[0] - b[0]) / len);
    const front = Math.min(roadSide(a), roadSide(b));
    const stack = front > 14, centre = front > 11 && !stack && len > 10;
    const open = centre || (len > 5 && len < 8.5 && Math.abs(f.dx) > 0.7);
    const bays = open ? 2 : Math.max(1, Math.round(len / (stack ? 4.7 : 3.4)));
    const wall = (low, high, color, kind, columns = 1, rows = 1) =>
      face(S, [up(b, low), up(a, low), up(a, high), up(b, high)], [f.dx, 0, f.dz], color, kind,
        [[0, 0], [columns, 0], [columns, rows], [0, rows]], 0, i + number);
    const half = len / 2;
    wall(0, lobby, len > 6 ? grey : pale, len > 6 ? M.vent : M.solid, len, lobby);
    if (len < 4.6) {
      wall(lobby, roofLine, i % 3 ? pale : grey, M.panel, len, roofLine - lobby);
      continue;
    }
    wall(lobby, roofLine, open ? white : grey, open ? M.corridor : M.flats, bays, storeys - 1);
    // Vertical concrete piers and the projecting shades in front of each window row.
    for (let col = 0; col <= bays; col++) {
      const u = (col / bays - 0.5) * (len - 0.36);
      box(S, f, u - 0.18, u + 0.18, 0, 122, -0.14, open ? 0.1 : 0.38, pale);
    }
    if (len > 8 || centre) {
      for (let level = 1; level < storeys; level++) {
        const y = lobby + (level - 1) * pitch + (open ? 0.18 : 0.7);
        box(fine, f, -half + 0.15, half - 0.15, y - 0.13, y, -0.02, 0.48, pearl, both);
        // Some of the top-hung lights are propped open. Keep the rhythm of the five-pane bays.
        if (stack && level % 3 !== 0) {
          const width = len / bays, bay = (level + number) % bays, pane = (level * 7 + number) % 5;
          const a = -half + width * (bay + 0.064 + pane * 0.1744), b = a + 0.1744 * width;
          const bottom = y + pitch * 0.34, top = y + pitch * 0.59;
          const left = up(at(f, a, 0.4), bottom), right = up(at(f, b, 0.4), bottom);
          face(fine, [left, right, up(at(f, b, 0.04), top), up(at(f, a, 0.04), top)], [f.dx, 0.45, f.dz], [25, 73, 76]);
          rod(fine, left, right, 0.043, white, 4);
          for (const u of [a, b]) rod(fine, up(at(f, u, 0.4), bottom), up(at(f, u, 0.04), top), 0.03, pale, 4);
        }
      }
      if (stack) {
        // Broken orange blades flank the paired window stacks, stopping short of the crown.
        for (const side of [-1, 1]) {
          const u = side * (half - 0.22);
          for (const floor of [6, 15, 24, 33]) {
            const y = lobby + (floor - 2) * pitch;
            box(S, f, u - 0.21, u + 0.21, y, y + pitch * 5.8, 0.3, 1.04, orange, both);
          }
          box(S, f, u - 0.13, u + 0.13, roofLine, 125, -4.7, 0.48, white);
        }
        for (let j = 0; j < 4; j++) box(S, f, -half, half, 122 + j * 0.82, 122.23 + j * 0.82, -0.18, 0.19, grey, both);
      }
    }
    if (centre) {
      box(S, f, -2.45, 2.45, 0, lobby, 0.02, 0.4, dark);
      if (number === 23) {
        box(fine, f, -2.12, 2.12, 0, 3.14, 0.4, 0.47, grey, M.grille);
      } else {
        for (const u of [-1, 1]) box(fine, f, u - 0.57, u + 0.57, 0, 2.44, 0.4, 0.44, metal, M.panel);
        box(fine, f, -0.78, 0.78, 2.78, 2.88, 0.41, 0.56, warm, M.solid, 200);
      }
      box(S, f, -2.6, 2.6, 3.14, 4.42, 0.39, 1.5, number === 22 ? orange : white, both, 36);
      lettering(fine, f, String(number), 3.34, 1.58, 0.87, number === 22 ? white : orange);
      for (const u of [-2.3, 2.3]) box(S, f, u - 0.2, u + 0.2, 0, lobby, 0.44, 1.22, pale);
    }
  }
  // Flat roof, coping and screened lift overruns. The exact plant layout is illustrative.
  lid(S, pts, roofLine, true, deck, M.stone);
  walls(S, pts, roofLine, 122, pale, M.solid);
  walls(S, [...pts].reverse(), roofLine, 122, pearl, M.solid);
  const f = frame(x, z, -0.614, 0.789);
  box(S, f, -5, 5, roofLine, 124, -9.4, -4.5, pearl, M.grille);
  box(S, f, -5.2, 5.2, 124, 124.35, -9.6, -4.3, white);
  for (const u of [-20, 20]) {
    box(S, f, u - 2.3, u + 2.3, roofLine, 122.6, 4, 8.5, pearl, M.grille);
    for (let j = 0; j < 3; j++) box(fine, f, u - 1.9 + j * 1.4, u - 0.85 + j * 1.4, 122.6, 122.86, 4.5, 7.5, metal);
  }
}

// Station along Ghim Moh Link, offset towards the flats. Follow the bends of
// the baked 8.25 m carriageway and leave the service loop open between the blocks.
const link = frame(-8139, -2897.5, -0.606, 0.79548);
const bends = [[0, 0], [69, -1.02], [86.89, -1.45], [107.2, -1.205], [129.2, -0.37], [154.51, -0.16]];
function street(S, fine, trees) {
  const rnd = random(271022);
  const verge = u => {
    const i = bends.findIndex(([x]) => x >= u);
    if (i <= 0) return 0;
    const [x, a] = bends[i - 1], [z, b] = bends[i];
    return a + (b - a) * (u - x) / (z - x);
  };
  const place = (u, v) => at(link, u, verge(u) + v);
  // Neck in by the projecting corner of 22. Keep the inside edge of the path
  // and the kerb parallel to the road, including at the dropped ends.
  const stops = [...bends.map(b => b[0]), 39, 48.7, 51].sort((a, b) => a - b);
  const edge = (u, v) => {
    const taper = Math.max(0, Math.min((u - 39) / 9.7, (51 - u) / 2.3));
    return place(u, v - Math.max(0, v - 4.6) * taper * 0.42);
  };
  function strip(mesh, left, right, v0, v1, height, color, kind = M.solid) {
    const xs = [left, ...stops.filter(x => x > left && x < right), right];
    const leftEdge = xs.map(x => edge(x, v0)), rightEdge = xs.map(x => edge(x, v1));
    walls(mesh, [...leftEdge, ...rightEdge.slice().reverse()], 0, height, color, M.solid);
    // Join adjacent stations directly. A fan along a 150 m strip can leave
    // paper-thin triangles at a bend after conversion to Float32.
    for (let i = 1; i < xs.length; i++) {
      const q = [leftEdge[i - 1], leftEdge[i], rightEdge[i], rightEdge[i - 1]];
      const uv = q.map(([x, z]) => [(x - link.x) * link.dz - (z - link.z) * link.dx, (x - link.x) * link.dx + (z - link.z) * link.dz]);
      face(mesh, q.map(p => up(p, height)), [0, 1, 0], color, kind, uv);
    }
  }
  const concrete = [140, 134, 122], turf = [30, 59, 14];
  for (const [a, b, side] of [[2, 81, 1], [112, 153, 1], [2, 153, -1]]) {
    const band = (mesh, x, z, h, c, m) => strip(mesh, a, b, side > 0 ? x : -z, side > 0 ? z : -x, h, c, m);
    band(S, 4.14, 4.39, 0.17, concrete, M.stone);
    band(S, 4.39, 6.23, 0.15, [113, 102, 85], M.bricks);
    band(S, 6.23, 6.45, 0.16, concrete, M.stone);
    band(fine, 4.4, 4.58, 0.155, [133, 42, 19], M.bricks);
    band(fine, 6, 6.14, 0.157, [133, 42, 19], M.bricks);
    for (let u = a + 2; u < b - 1; u += 9) {
      const v = 3.94 * side;
      strip(fine, u, u + 0.8, v - 0.15, v + 0.15, 0.035, dark, M.grille);
    }
  }
  for (const [u, du] of [[81, 1.35], [112, -1.35]]) {
    const path = [[u, 4.14], [u + du, 4.14], [u + du, 6.45], [u, 6.45]];
    const ramp = path.map(([x, v]) => up(place(x, v), x === u ? 0.15 : 0.025));
    face(S, ramp, [0, 1, 0], concrete, M.paving, path);
    for (const [i, j, side] of [[0, 1, -1], [2, 3, 1]]) {
      face(S, [ramp[i], ramp[j], up(place(...path[j]), 0), up(place(...path[i]), 0)], [link.dx * side, 0, link.dz * side], concrete);
    }
  }
  for (const [u, depth] of [[54.25, 9.74], [136.1, 10.65]]) strip(S, u - 2.05, u + 2.05, 6.45, depth, 0.15, concrete, M.paving);
  for (const [a, b, depth] of [[6, 38, 11.8], [71, 81, 12], [112, 120, 11.1], [4, 32, -8], [38, 82, -10], [90, 116, -5.8], [126, 151, -10]]) {
    const side = Math.sign(depth);
    strip(S, a, b, side > 0 ? 6.45 : depth, side > 0 ? depth : -4.4, 0.11, turf, M.grass);
    for (let u = a + 4; u < b - 2; u += 11) {
      const [x, z] = place(u, side * (side > 0 ? 9.4 : 9.9));
      trees.push([x, z, 0.67 + 0.25 * rnd()]);
    }
    // Ground cover, a clipped crown and a broken fringe of pointed leaves.
    for (let u = a + 0.6; u < b - 0.4; u += 0.85) {
      const v = side * (side > 0 ? 7.4 : 8.1) + (rnd() - 0.5) * 0.3;
      const h = 0.49 + rnd() * 0.2;
      shrub(S, place(u, v), 0.1, h, rnd);
      for (let j = 0; j < 7; j++) {
        const stem = place(u + rnd() * 0.7 - 0.35, v - side * 0.54);
        const tip = place(u + rnd() * 1.1 - 0.55, v - side * (rnd() * 0.69 + 0.2));
        const end = up(tip, h + rnd() * 0.3);
        const left = up([stem[0] - 0.077, stem[1] + 0.1], 0.12), right = up([stem[0] + 0.077, stem[1] - 0.1], 0.12);
        const color = rnd() < 0.5 ? lime : [57, 89, 19];
        face(fine, [left, right, end], [0, 1, -side], color);
        face(fine, [left, right, end], [0, -1, side], leaf);
      }
    }
  }
  // Fill the breaks between planted beds. The two existing paths meet this side of the road.
  for (const [u, v] of [[34, -11.8], [122, -16.5]]) strip(S, u - 1.3, u + 1.3, v, -6.45, 0.15, concrete, M.paving);
  for (const u of [16, 75, 116, 147]) {
    const base = place(u, -7.1), head = place(u, -5.1);
    rod(S, up(base, 0), up(base, 6.5), 0.085, metal, 7, 0.056);
    rod(S, up(base, 6.5), up(head, 7), 0.06, metal);
    rod(S, up(head, 7), up(place(u, -4.2), 7), 0.135, warm, 6, 0.11, 230);
  }
}

// Replace only the procedural trees that would grow through the two entrances
// or the new path. Keep the sector's original random sequence and tree models.
function plant(groups, trees) {
  for (const group of groups) for (const type of ['tree', 'palm']) {
    const a = group[type];
    let end = 0;
    for (let i = 0; i < a.length; i += 16) {
      const x = a[i + 12], z = a[i + 14], u = (x - link.x) * link.dz - (z - link.z) * link.dx, v = (x - link.x) * link.dx + (z - link.z) * link.dz;
      if ((u >= 0 && u < 155 && v > -13 && v < 13) || (x > -7755 && x < -7712 && z > -2620 && z < -2530)) continue;
      if (i !== end) a.copyWithin(end, i, i + 16);
      end += 16;
    }
    if (end !== a.length) group[type] = a.slice(0, end);
  }
  const tree = new Float32Array(trees.length * 16);
  trees.forEach(([x, z, size], i) => {
    const c = Math.cos(i) * size, s = Math.sin(i) * size;
    tree.set([c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, -0.12, z, 1], i * 16);
  });
  groups.push({ x: -8077, z: -2852, tree, palm: new Float32Array(0) });
}

// Rasterise the actual triangles once in the worker. Store two spans at the
// mall so that the tall roof doesn't close the space underneath it.
function clearance(base, hall) {
  const x = Math.floor(Math.min(base.box[0], hall?.box[0] ?? Infinity));
  const z = Math.floor(Math.min(base.box[2], hall?.box[2] ?? Infinity));
  const w = Math.ceil(Math.max(base.box[3], hall?.box[3] ?? -Infinity)) - x;
  const h = Math.ceil(Math.max(base.box[5], hall?.box[5] ?? -Infinity)) - z;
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
  project(base, ground);
  if (hall) project(hall, roof, ceiling);
  return { x, z, w, h, ground, roof, ceiling };
}

export function buildBuonaVista(lots, trees) {
  const meshes = [], patches = [], plants = [];
  const add = (s, name, range = 0) => {
    const mesh = s.done();
    meshes.push({ ...mesh, name, range });
    return mesh;
  };
  const hall = works(), podium = works(), trim = works();
  auditorium(hall, trim);
  terraces(podium, trim);
  patches.push(clearance(add(podium, 'Star Vista terraces'), add(hall, 'Star Vista hall')));
  add(trim, 'Star Vista details', 650);
  for (const [i, number] of [22, 23].entries()) {
    const main = works(), fine = works();
    homes(main, fine, lots[i + 1], number);
    patches.push(clearance(add(main, 'Ghim Moh ' + number)));
    add(fine, 'Ghim Moh ' + number + ' details', 420);
  }
  const paving = works(), edge = works();
  street(paving, edge, plants);
  plant(trees, plants);
  add(paving, 'Ghim Moh Link', 850);
  add(edge, 'Ghim Moh Link details', 260);
  return { meshes, patches };
}
