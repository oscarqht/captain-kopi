// The playable quarter: the Merlion waterfront, Collyer Quay and the Raffles Place blocks behind it.
// Same frame as the rest of the city (metres, +x east, +z south). Centrelines, names and crossings are from OpenStreetMap.
export const AREA = { x: -940, z: -440, w: 560, h: 580 }, CELL = 0.5;
export const KERB = 0.2, ROAD = 0.05, DECK = 1.55, STEPS = 8, TREAD = 0.42;
const RISE = STEPS * TREAD, BAND = 14, DECK_OUT = 3.4;

/** name: what the signs say. w: kerb to kerb. two: traffic runs both ways here. */
export const ROADS = [
  { name: 'Fullerton Road', w: 13.2, p: [[-507, -356], [-509, -342], [-510, -335], [-512, -324], [-515, -311], [-519, -292], [-525, -275], [-533, -248], [-541, -228], [-545, -219], [-584, -134], [-591, -115], [-604, -82], [-620, -42]] },
  { name: 'Collyer Quay', w: 14, p: [[-620, -42], [-625, -25], [-635, 2], [-642, 21], [-647, 34], [-659, 55], [-670, 71], [-684, 92], [-693, 107], [-712, 128]] },
  { name: 'Collyer Quay', w: 13.2, p: [[-718, 83], [-702, 73], [-691, 61], [-680, 48], [-671, 34], [-661, 12], [-648, -29], [-636, -58]] },
  { name: 'Fullerton Road', w: 13.2, p: [[-636, -58], [-631, -71], [-622, -97], [-617, -110], [-582, -184], [-568, -214], [-561, -232], [-553, -253], [-543, -284], [-539, -298], [-535, -313], [-533, -320], [-527, -343], [-525, -356]] },
  { name: 'Collyer Quay', w: 11, p: [[-684, 92], [-702, 90], [-718, 87], [-731, 92], [-751, 97]] },
  { name: 'Collyer Quay', w: 10, p: [[-718, 83], [-725, 88], [-751, 97], [-776, 95], [-789, 94], [-812, 94]] },
  { name: "D'Almeida Street", w: 8.4, p: [[-811, 94], [-810, 86], [-808, 66], [-807, 57], [-806, 42], [-805, 26], [-803, 8], [-803, -17], [-804, -24]] },
  { name: 'Malacca Street', w: 9, p: [[-804, -23], [-812, -25], [-840, -27], [-865, -29], [-880, -30], [-902, -33], [-907, -36]] },
  { name: 'Market Street', w: 8.4, p: [[-907, -34], [-906, -49], [-904, -87], [-903, -104], [-902, -117], [-900, -138], [-898, -168], [-897, -175]] },
  { name: 'Chulia Street', w: 8.6, p: [[-793, -161], [-811, -163], [-871, -171], [-877, -171], [-899, -174]] },
  { name: 'Battery Road', w: 9, p: [[-672, -212], [-685, -209], [-703, -199], [-716, -193], [-743, -179], [-775, -163], [-793, -161]] },
  { name: 'Fullerton Square', w: 8.6, p: [[-617, -112], [-605, -156], [-601, -173], [-602, -183], [-605, -188], [-609, -192], [-617, -195], [-627, -198], [-653, -206], [-672, -212]] },
  { name: 'Fullerton Square', w: 9, p: [[-603, -181], [-592, -183], [-582, -184]] },
  { name: 'Fullerton Road', w: 9, p: [[-514, -314], [-524, -317], [-534, -318]] },
  { name: 'Fullerton Road', w: 7.5, p: [[-561, -232], [-549, -243], [-533, -248]] },
];

/** Outline of the walkable quarter. It runs over the water where the shore itself is the limit. */
export const PLAY = [
  [-539, -346], [-499, -346], [-489, -347], [-486, -404], [-400, -404], [-400, -300], [-470, -90], [-480, 124], [-596, 124], [-650, 112], [-690, 112], [-712, 104], [-752, 108], [-822, 104],
  [-820, -12], [-917, -17], [-917, -188], [-862, -187], [-800, -180], [-778, -178], [-748, -193], [-712, -210], [-690, -222], [-692, -292], [-680, -340], [-604, -424], [-552, -424], [-541, -396],
];
// The shoreline from the city map, Merlion Park to the Boat Quay bend; the last points close the shape inland.
export const LAND = [
  [-594, 152], [-590, 153], [-589, 124], [-590, 117], [-522, 121], [-519, 62], [-544, 61], [-546, 92], [-573, 90], [-571, 55], [-519, 58], [-516, 8], [-554, 6], [-551, -31], [-520, -30], [-520, -23], [-509, -23], [-507, -71], [-556, -75], [-556, -85], [-558, -87], [-551, -87], [-550, -99], [-546, -99], [-544, -119], [-549, -119], [-549, -124], [-537, -124], [-535, -139], [-547, -140], [-546, -150], [-542, -150], [-541, -157], [-507, -161], [-451, -317], [-449, -317], [-450, -313], [-446, -312], [-430, -344], [-439, -351], [-442, -383], [-432, -386], [-416, -373], [-409, -380], [-426, -396], [-488, -374],
  [-550, -420], [-547, -433], [-535, -455], [-539, -460], [-544, -457], [-562, -437], [-575, -436], [-586, -432], [-584, -424], [-588, -418], [-582, -410], [-633, -364], [-659, -326], [-657, -323], [-677, -307], [-673, -299], [-691, -288], [-690, -286], [-730, -264], [-731, -266], [-762, -249], [-788, -245], [-788, -242], [-879, -256], [-914, -267], [-980, -290], [-980, 180], [-594, 180],
];
const BAYSIDE = 45; // edges of LAND before this one face the bay and carry the raised promenade
/** Merlion Park is one level: it sits at promenade height throughout. */
const PARK = [[-484, -371], [-426, -392], [-410, -380], [-431, -344], [-447, -312], [-474, -322], [-484, -340]];

/** Signalled crossings: middle, and the direction people walk. */
export const CROSSINGS = [
  { x: -510, z: -335, a: 0 }, { x: -529, z: -337, a: 0 }, { x: -640, z: 16 }, { x: -663, z: 18 }, { x: -593, z: -110 }, { x: -619, z: -105 }, { x: -643, z: -203 }, { x: -790, z: -161 }, { x: -867, z: -170.5 }, { x: -806, z: 40 }, { x: -902, z: -112 }, { x: -752, z: 97 },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function segment(px, pz, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a[0] + dx * t, z = a[1] + dz * t; return { d: Math.hypot(px - x, pz - z), x, z, t }; }
export function inside(p, x, z) { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
/** Round the corners of a polyline, keeping its ends. */
export function smooth(p, rounds = 2, closed = false) {
  for (let k = 0; k < rounds; k++) { const q = closed ? [] : [p[0]], n = closed ? p.length : p.length - 1; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % p.length]; q.push([mix(a[0], b[0], 0.25), mix(a[1], b[1], 0.25)], [mix(a[0], b[0], 0.75), mix(a[1], b[1], 0.75)]); } if (!closed) q.push(p[p.length - 1]); p = q; }
  return p;
}
/** Distance along a polyline: at(s) gives the point, its heading and the segment it is on. */
export function track(p, closed = false) {
  const pts = closed ? [...p, p[0]] : p, D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = D[D.length - 1];
  return { pts, L, at(s) { s = closed ? ((s % L) + L) % L : clamp(s, 0, L); let a = 0, b = D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= s) a = m; else b = m; } const l = D[b] - D[a] || 1, t = (s - D[a]) / l, dx = (pts[b][0] - pts[a][0]) / l, dz = (pts[b][1] - pts[a][1]) / l; return { x: mix(pts[a][0], pts[b][0], t), z: mix(pts[a][1], pts[b][1], t), dx, dz }; } };
}

/**
 * Distance fields for the quarter, in metres. plots are building footprints ({ pts, h, mh }).
 * road and bld are negative inside; shore is positive on land; lift is positive on the promenade deck and falls to -RISE at the foot of its steps;
 * foot and wheel are how much room a walker or a car has before the nearest wall, water or edge of the quarter.
 */
export function createMap(plots) {
  const W = Math.round(AREA.w / CELL), H = Math.round(AREA.h / CELL), N = W * H, mk = (v) => new Float32Array(N).fill(v);
  const road = mk(BAND), bld = mk(BAND), shore = mk(BAND), play = mk(BAND), lift = mk(-BAND), foot = mk(0), wheel = mk(0), edge = mk(0), bay = new Uint8Array(N), roof = mk(0);
  const X = (c) => AREA.x + (c + 0.5) * CELL, Z = (r) => AREA.z + (r + 0.5) * CELL;
  const near = (a, b, R, f) => { const c0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - R - AREA.x) / CELL)), c1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + R - AREA.x) / CELL)), r0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - R - AREA.z) / CELL)), r1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + R - AREA.z) / CELL)); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) f(r * W + c, X(c), Z(r)); };
  const dist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
  const fill = (p, f) => { // every cell whose centre is inside the polygon
    let z0 = 1e9, z1 = -1e9; for (const q of p) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    for (let r = Math.max(0, Math.floor((z0 - AREA.z) / CELL)); r <= Math.min(H - 1, Math.ceil((z1 - AREA.z) / CELL)); r++) { const z = Z(r), xs = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z) xs.push(((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]); } xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - AREA.x) / CELL - 0.5)); c < W && X(c) < xs[k + 1]; c++) f(r * W + c); }
  };
  for (const r of ROADS) { r.line = smooth(r.p, 2); for (let i = 0; i < r.line.length - 1; i++) near(r.line[i], r.line[i + 1], BAND + r.w / 2, (k, x, z) => { const d = dist(x, z, r.line[i], r.line[i + 1]) - r.w / 2; if (d < road[k]) road[k] = d; }); }
  const signed = (p, out, tag) => { const S = new Uint8Array(N); fill(p, (k) => (S[k] = 1)); p.forEach((a, i) => near(a, p[(i + 1) % p.length], BAND, (k, x, z) => { const d = dist(x, z, a, p[(i + 1) % p.length]); if (d < Math.abs(out[k])) { out[k] = d; tag?.(k, i); } })); for (let k = 0; k < N; k++) if (!S[k]) out[k] = -out[k]; };
  signed(PLAY, play); signed(LAND, shore, (k, i) => (bay[k] = i < BAYSIDE ? 1 : 0));
  for (const b of plots) { if (b.mh > 3) { fill(b.pts, (k) => (roof[k] = Math.max(roof[k], b.h))); continue; } const S = new Set(); fill(b.pts, (k) => { S.add(k); roof[k] = Math.max(roof[k], b.h); }); b.pts.forEach((a, i) => near(a, b.pts[(i + 1) % b.pts.length], BAND, (k, x, z) => { const d = dist(x, z, a, b.pts[(i + 1) % b.pts.length]); if (S.has(k)) { if (bld[k] >= 0 || -d > bld[k]) bld[k] = -d; } else if (bld[k] > 0 && d < bld[k]) bld[k] = d; })); for (const k of S) if (bld[k] >= 0) bld[k] = -BAND; }
  const park = mk(BAND); signed(PARK, park);
  for (let k = 0; k < N; k++) {
    const x = X(k % W), z = Z((k / W) | 0), d = shore[k], wide = z < -345 ? mix(-6, 6.5, ss(x, -494, -476)) : 6.5;
    let f = bay[k] ? wide - d : -BAND; if (z < -300) f = Math.max(f, Math.min(park[k], d + DECK_OUT)); if (d < 0) f = bay[k] ? d + DECK_OUT : -BAND; // the deck overhangs the water a little
    lift[k] = Math.min(f, road[k] - RISE - 2.2);
    const water = d < 0 || lift[k] > -1 ? (lift[k] > -RISE ? d + DECK_OUT - 0.5 : d) : d - (bay[k] ? 0 : 1.1);
    edge[k] = Math.min(play[k] + 13, bay[k] ? d + DECK_OUT : d); // where the paving ends, a little past the barriers
    foot[k] = Math.min(bld[k], play[k], water); wheel[k] = Math.min(bld[k], play[k], -lift[k] - RISE - 0.3, d - 1.6);
  }
  const at = (F, x, z) => { const u = clamp((x - AREA.x) / CELL - 0.5, 0, W - 1.001), v = clamp((z - AREA.z) / CELL - 0.5, 0, H - 1.001), c = u | 0, r = v | 0, a = u - c, b = v - r, k = r * W + c; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + W] * (1 - a) + F[k + W + 1] * a) * b; };
  const slope = (F, x, z, o) => { const e = 0.6, gx = at(F, x + e, z) - at(F, x - e, z), gz = at(F, x, z + e) - at(F, x, z - e), l = Math.hypot(gx, gz) || 1; o.x = gx / l; o.z = gz / l; return o; };
  const M = {
    W, H, road, bld, shore, lift, foot, wheel, edge, bay, roof, play, at, slope,
    within: (x, z) => x > AREA.x && z > AREA.z && x < AREA.x + AREA.w && z < AREA.z + AREA.h,
    /** Height of the pavement under a walker: the steps feel like a ramp, the kerb like a small bump. */
    height(x, z) { const f = at(lift, x, z); if (f > 0) return DECK; if (f > -RISE) return mix(DECK, KERB, -f / RISE); return mix(ROAD, KERB, ss(at(road, x, z), -0.12, 0.12)); },
    /** Nearest point on a street, its direction and name. */
    street(x, z) { let best = null; for (const r of ROADS) for (let i = 0; i < r.line.length - 1; i++) { const s = segment(x, z, r.line[i], r.line[i + 1]); if (!best || s.d < best.d) { const dx = r.line[i + 1][0] - r.line[i][0], dz = r.line[i + 1][1] - r.line[i][1], l = Math.hypot(dx, dz) || 1; best = { ...s, dx: dx / l, dz: dz / l, name: r.name, w: r.w, road: r }; } } return best; },
    /** Nearest spot with at least r metres of room in field F, spiralling out from (x, z). ok can veto a spot. */
    clear(F, x, z, r, ok = () => true, far = 60) { if (at(F, x, z) >= r && ok(x, z)) return { x, z }; for (let d = 0.5; d < far; d += 0.5) { const n = Math.max(8, Math.round(d * 5)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (M.within(px, pz) && at(F, px, pz) >= r && ok(px, pz)) return { x: px, z: pz }; } } return null; },
  };
  /** Cells connected to (x, z) with at least r metres of room: nobody is ever put down outside these. */
  M.flood = (F, x, z, r) => { const S = new Uint8Array(N), k0 = Math.floor((z - AREA.z) / CELL) * W + Math.floor((x - AREA.x) / CELL), q = [k0]; S[k0] = 1; while (q.length) { const k = q.pop(); for (const j of [k + 1, k - 1, k + W, k - W]) if (j >= 0 && j < N && !S[j] && F[j] >= r) { S[j] = 1; q.push(j); } } return (px, pz) => M.within(px, pz) && S[Math.floor((pz - AREA.z) / CELL) * W + Math.floor((px - AREA.x) / CELL)] === 1; };
  for (const c of CROSSINGS) { const s = M.street(c.x, c.z); Object.assign(c, { x: s.x, z: s.z, dx: s.dx, dz: s.dz, w: s.w }); }
  return M;
}
