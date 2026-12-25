import { box, face, lid, turned, walls, works } from '../airport.js';
import { random } from '../build.js';
import { outset } from '../../outline.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { at, clearance, distance, edge, frame, lettering, mix, prism, rod, shrub, up } from './geometry.js';

const white = [219, 225, 219], aluminium = [169, 185, 187], slate = [48, 60, 65];
const glass = [36, 91, 120], dark = [19, 42, 55], deck = [88, 93, 87], garden = [26, 68, 14];
const local = (f, p) => turned(p.map(([u, v]) => at(f, u, v).map(Math.fround)));
const lip = (pts, d) => outset(pts, d).map(p => p.map(Math.fround));

// Keep the horizontal floor bands continuous around the curved curtain walls.
function offices(S, pts, low, high, levels, color) {
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], f = edge(a, b), v = u + distance(a, b);
    face(S, [up(a, low), up(b, low), up(b, high), up(a, high)], [f.dx, 0, f.dz], color, M.office,
      [[u, 0], [v, 0], [v, levels], [u, levels]], 0, Math.round(pts[0][0]) & 255);
    u = v;
  }
  lid(S, pts, high, true, deck, M.stone);
  if (low) lid(S, pts, low, false, aluminium, M.panel);
}

// The two buildings fronting North Buona Vista Drive retain their own
// ground-floor outlines. The glazed office plates sit above a recessed lobby.
export function metropolis(S, fine, lot, light) {
  const first = lot.levels === 23, h = first ? -2.07 : 2.072;
  const f = first ? frame(-7485, -2506, Math.sin(h), Math.cos(h)) : frame(-7425, -2451, Math.sin(h), Math.cos(h));
  const pts = local(f, first
    ? [[-40, -14], [20, -14], [27, -3], [27, 19], [24, 22], [-48, 22]]
    : [[-31, -14], [38, -14], [40, -11], [40, 17], [-33, 17], [-33, -10]]);
  const y = 9.4, floors = lot.levels - 2, roof = y + 4.08 * floors;
  prism(S, lot.pts, 0, 0.21, [142, 142, 130], M.stone);
  prism(S, lip(pts, -2.75), 0.2, y - 0.6, dark, M.shop, deck, 105);
  prism(S, pts, y - 0.6, y, slate, M.panel);
  offices(S, pts, y, roof, floors, first ? [18, 59, 72] : [26, 67, 83]);
  const fins = lip(pts, 0.68);
  for (let i = 0; i <= floors; i++) {
    const base = i % 5 === 0 || i === floors, level = y + i * 4.08;
    if (light && !base && i % 2) continue;
    walls(base ? S : fine, fins, level - 0.31, level + (base ? 0.22 : -0.04), base ? aluminium : [83, 120, 128], M.solid);
  }
  walls(S, pts, roof, roof + 2.35, glass, M.curtain);
  box(S, f, -19, 18, roof, roof + 4, -7.8, 9.2, aluminium, M.grille);
  box(S, f, -20, 19, roof + 4, roof + 4.38, -8.8, 10.2, white);
  for (let i = -3; i <= 3; i++) box(fine, f, 5 * i - 1.8, 5 * i + 1.8, roof + 4.38, roof + 4.95, -5, 6, slate, M.grille);
  const entrance = first ? frame(...at(f, 4, 22.1), f.dx, f.dz) : frame(...at(f, 7, -14.1), -f.dx, -f.dz);
  for (let i = -3; i <= 3; i++) {
    const p = at(entrance, i * 8, -1.48);
    rod(S, up(p, 0.12), up(p, y), 0.65, aluminium, 6);
    if (i % 2) continue;
    const a = up(at(entrance, i * 8, -2.76), 5.7);
    rod(fine, a, up(at(entrance, i * 8, 4.3), 6.5), 0.15, white, 4);
  }
  box(S, entrance, -16.8, 16.8, 5.75, 6.06, -2.86, 4.42, [107, 161, 158], M.curtain, 72);
  lettering(fine, entrance, 'THE METROPOLIS', 6.22, -1.05, 1.04, white, true);
}

// Fusionopolis One. The broad side of the L faces Ayer Rajah Avenue.
const f = frame(-7892, -1740, Math.sin(-2.075), Math.cos(-2.075));
const point = (u, y, v) => up(at(f, u, v), y);
const arc = (u, v, r, start, end) => Array.from({ length: 9 }, (_, i) => {
  const a = start + (end - start) * i / 8;
  return [u + r * Math.cos(a), v + r * Math.sin(a)];
});

// White Warren trusses wrapping the transfer floors, including curved bays.
function truss(S, pts, y, h) {
  const frame = lip(pts, 0.47);
  walls(S, frame, y, y + 0.45, white, M.solid);
  walls(S, frame, y + h - 0.45, y + h, white, M.solid);
  for (let i = 0; i < frame.length; i++) {
    const a = frame[i], b = frame[(i + 1) % frame.length], count = Math.max(1, Math.round(distance(a, b) / 5));
    const e = edge(a, b), n = [e.dx, 0, e.dz];
    for (let j = 0; j < count; j++) {
      const L = mix(a, b, j / count), R = mix(a, b, (j + 1) / count);
      const m = mix(L, R, 0.5);
      for (const side of [L, R]) {
        face(S, [up(side, y + h - 0.44), up(mix(side, m, 0.27), y + h - 0.44),
          up(mix(m, side, -0.15), y + 0.42), up(mix(m, side, 0.12), y + 0.42)], n, white, M.solid, null, 30);
      }
    }
  }
}

// The two front towers finish in swept, cantilevered silver canopies. The
// curved ribbons fan out from the side columns into the projecting eaves.
function crown(S, fine, side, left, right) {
  const width = right - left, mid = (left + right) / 2;
  const span = width + 3.6;
  const section = (t, rear) => {
    const h = 107.4 + 5 * Math.sin(t * Math.PI * 0.76);
    const v = rear ? -4 + 6.4 * t ** 4 : 37.6 - (side < 0 ? 10.2 : 5.5) * t ** 3;
    return point(mid + side * (t - 0.5) * span, h + (rear ? 1.3 : 0), v);
  };
  const lower = ([x, y, z]) => [x, y - 0.82, z];
  const trim = (a, b, n) => face(S, [a, b, lower(b), lower(a)], n, white, M.solid, null, 54);
  for (let i = 0; i < 12; i++) {
    const a = section(i / 12, false), b = section((i + 1) / 12, false);
    const c = section((i + 1) / 12, true), d = section(i / 12, true);
    const slope = side * (a[1] - b[1]) / (span / 12);
    face(S, [a, b, c, d], [slope * f.dz, 1, -slope * f.dx], aluminium, M.panel,
      [[i * 3, 0], [(i + 1) * 3, 0], [(i + 1) * 3, 36], [i * 3, 36]]);
    face(S, [lower(a), lower(b), lower(c), lower(d)], [0, -1, 0], white, M.solid, null, 11);
    trim(a, b, [f.dx, 0, f.dz]);
    trim(c, d, [-f.dx, 0, -f.dz]);
    if (i === 0) trim(a, d, [-side * f.dz, 0, side * f.dx]);
    if (i === 11) trim(b, c, [side * f.dz, 0, -side * f.dx]);
    rod(fine, lower(a), lower(d), 0.134, slate, 4);
    if (i >= 3 && i < 10 && i % 2) {
      // Carry the roof on raked columns that actually meet the soffit.
      for (const t of [0.18, 0.79]) {
        const top = mix(a, d, t);
        rod(S, [top[0], 106.4, top[2]], lower(top), 0.36, aluminium);
      }
    }
  }
  const blade = (t, s) => {
    const u = mid + side * (4.9 + s * (1.4 + 10.2 * t ** 3));
    const top = lower(section((u - mid) * side / span + 0.5, false));
    return mix(point(u, 87.2, 34.85), top, t);
  };
  for (let i = 0; i < 10; i++) {
    const a = i / 10, b = (i + 1) / 10;
    face(S, [blade(a, -1), blade(a, 1), blade(b, 1), blade(b, -1)], [f.dx, 0.12, f.dz], white, M.solid, null, 26);
  }
}

function theatre(S, fine) {
  const p = (a, b) => point(-5 + 10.3 * Math.cos(b) * Math.cos(a), 28 + 10.3 * Math.sin(b), 22 + 10.3 * Math.cos(b) * Math.sin(a));
  for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) {
    const a = Math.PI * i / 16, b = Math.PI * j / 16 - Math.PI / 2, step = Math.PI / 16;
    const vs = [p(a, b), p(a + step, b), p(a + step, b + step), p(a, b + step)];
    if (j === 0) vs.shift();
    if (j === 15) vs.pop();
    const centre = point(-5, 28, 22), n = p(a + step / 2, b + step / 2).map((v, k) => v - centre[k]);
    // The silver cladding catches a wash of cool light below the bridges.
    const glow = 17 + 59 * Math.sin((j + 0.5) * step) ** 2;
    face(S, vs, n, [131, 159, 176], M.panel, [[0, 0], [2, 0], [2, 0.86], [0, 0.86]], glow);
    if (j === 8) rod(fine, vs[0], vs[1], 0.093, [99, 197, 229], 5, 0.093, 154);
  }
}

// Each suspended object gets a separate span. A lower bridge must not turn
// the air between two bridges into a solid column on the collision map.
export function fusionopolis(lot, light, add, patches) {
  const S = works(), fine = works(), globe = works(), rnd = random(311);
  const left = local(f, [[-57, 6], [-32, -1], [-16, -9], [-16, 35], ...arc(-38, 16, 19, Math.PI / 2, Math.PI)]);
  const right = local(f, [[6, -13], [44, -13], ...arc(27, 14, 21, 0, Math.PI / 2), [6, 35]]);
  const rear = local(f, [[10, -60], [25, -60], [37, -52], [43, -19], [2, -19], [3, -38]]);
  prism(S, lot.pts, 0, 0.19, [134, 137, 126], M.paving);
  for (const [i, ring] of [left, right, rear].entries()) {
    const back = i === 2, terrace = back ? 88 : 91.5;
    prism(S, lip(ring, -1.8), 0.19, 10.2, dark, M.shop, deck, 153);
    offices(S, ring, 10.2, terrace, back ? 17 : 18, i ? glass : [43, 106, 133]);
    const outer = lip(ring, 0.28);
    for (const h of [10.2, 38, 65, terrace - 4.1]) truss(S, ring, h, 4.14);
    for (let k = 1; k < 17; k++) {
      const y = 10.2 + 4.5 * k;
      if (Math.abs(y - 38) < 4 || Math.abs(y - 65) < 4) continue;
      if (!light || k % 2 === 0) walls(fine, outer, y, y + 0.36, aluminium, M.solid);
    }
    prism(S, lip(ring, -1), terrace, terrace + 0.48, garden, M.grass);
    if (back) {
      box(S, f, 13, 31, terrace, 95, -48, -23, aluminium, M.grille);
      continue;
    }
    const u = i ? 10 : -48, v = i ? 40 : -20;
    box(S, f, u, v, terrace + 0.48, 106.9, 3, 31, [58, 114, 140], M.curtain, 85);
    for (let k = 0; k <= 6; k++) {
      const x = u + (v - u) * k / 6;
      box(S, f, x - 0.29, x + 0.29, 68, 107.4, 30.98, 31.44, white);
      box(fine, f, x - 0.24, x + 0.24, 69, 87.4, 34.7, 35.5, white);
    }
    for (let x = u; x < v; x += 2.8) shrub(fine, at(f, x, 32.8), terrace + 0.48, 1.55 + 0.3 * rnd(), rnd);
    crown(S, fine, i ? 1 : -1, i ? 6 : -56, i ? 47 : -16);
  }
  for (const [bottom, front] of [[38, 9], [65, 19], [87.4, 25]]) {
    const bridge = works();
    box(bridge, f, -16.4, 6.4, bottom, bottom + 4.15, front - 5.2, front, dark, Array(6).fill(M.curtain), 105);
    truss(bridge, local(f, [[-16, front - 5.2], [6, front - 5.2], [6, front], [-16, front]]), bottom, 4.15);
    patches.push(clearance(null, add(bridge, 'Fusionopolis bridge ' + bottom)));
  }
  for (const u of [12, 34]) box(S, f, u - 3.2, u + 3.2, 10.2, 88, -20, -12, dark, M.curtain, 113);
  theatre(globe, fine);
  box(S, f, -15.9, 5.9, 0.19, 12.64, -1, 20, glass, M.curtain, 190);
  box(S, f, -7, -3, 12, 18.2, 17, 24, slate);
  for (let i = 0; i < 12; i++) {
    const roof = j => [point(-17 + 2 * j, 7.1 + 3.3 * Math.sin(Math.PI * j / 12), 19),
      point(-17 + 2 * j, 7.1 + 3.3 * Math.sin(Math.PI * j / 12), 37)];
    const [a, b] = roof(i), [c, d] = roof(i + 1);
    face(S, [a, b, d, c], [0, 1, 0], [95, 155, 163], M.panel);
    rod(fine, a, b, 0.17, white, 5);
    rod(S, b, d, 0.28, white, 5);
  }
  for (const u of [-17, 7]) rod(S, point(u, 0.18, 35), point(u, 7.24, 35), 0.42, white, 6);
  box(S, f, -17, 7, 0.19, 1.76, 37, 37.55, slate);
  lettering(fine, frame(...at(f, -5, 37.62), f.dx, f.dz), 'FUSIONOPOLIS', 0.49, 0, 0.99, white, true);
  patches.push(clearance(add(S, 'Fusionopolis One')));
  patches.push(clearance(null, add(globe, 'Genexis Theatre')));
  add(fine, 'Fusionopolis details', 640);
}
