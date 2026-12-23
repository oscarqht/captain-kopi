import * as THREE from 'three';
import { V3, loft, tube, mergeGeometries } from '../geo.js';
import { felt, fur } from '../captain.js';
import { TAU, TORSO, add, ball, times, loop, brass, velour, canvas, sheet, lock, locks, on, button, onFace, smile, mane, plush, brows, cuffs, cast } from '../characters.js';
import { PILE, apron, bob, camera, cap, collar, cup, curls, glasses, neckline, pad, shirt, skirt, stitches, tape, tudung, belt } from './wardrobe.js';

// Five neighbours for Street Play, sewn like the original crew: same head, dot eyes, blush, felt and pile. Only skin, hair, clothes and belongings differ.
const { lerp } = THREE.MathUtils;
const nose = (head, color, w = 0.06, y = -0.045) => add(head, ball(w, w * 0.84, w * 0.8, 0, y, 0.55, 24), velour(color));

/** Delivers it, whatever it is: rider's jacket, cap, moustache and an insulated box. */
function ravi() {
  const O = '#f47a1f', INK = '#22304a', HAIR = '#1d1411', SILVER = '#dfe5ec';
  const o = plush({ tone: '#b57a4e', ear: '#93583a', blush: '196,78,58', trousers: INK, shoes: '#f3efe6', sole: O, welt: INK, sleeve: O }), { body, head } = o;
  shirt(body, O, INK, INK); collar(body, INK, { drop: 0.13 }); for (const [y, c, r] of [[0.79, INK, 0.05], [0.79, SILVER, 0.028]]) belt(body, y, c === INK ? -0.02 : 0.012, r, c);
  body.add(stitches(times(9, (i) => on(TORSO, 0, lerp(0.68, 1.24, i / 8), 0.008)), SILVER, 13, 0.009)); cup(body, on(TORSO, 0.5, 1.04, 0.0), 0.5, 0.13);
  cuffs(o.arms, [[-0.61, 0.2], [-0.6, 0.222], [-0.5, 0.226], [-0.48, 0.2]], INK, [[-0.33, 0.205, 0.022, SILVER]]);
  for (const s of [-1, 1]) add(body, tape([on(TORSO, s * 0.98, 0.72, 0.012), on(TORSO, s * 0.80, 0.95, 0.024), on(TORSO, s * 0.72, 1.18, 0.03), on(TORSO, s * 0.95, 1.36, 0.045), on(TORSO, s * 2.1, 1.38, 0.045), on(TORSO, s * 2.5, 1.15, 0.03)], 0.05, 0.018), felt(INK));
  // the delivery box
  fur(add(body, pad(0.74, 0.68, 0.36, 0.06, 0, 1.02, -0.66), felt('#1f9e94')), PILE); add(body, pad(0.77, 0.10, 0.39, 0.04, 0, 1.33, -0.66), felt('#f7f5ef')); add(body, pad(0.755, 0.05, 0.375, 0.02, 0, 0.80, -0.66), felt(SILVER)); cup(body, V3(0, 1.06, -0.845), Math.PI, 0.21);

  o.mouth = smile(head, -0.215, 0.13, 0.115, true); nose(head, '#a2603c', 0.07, -0.04); o.brow = brows(head, [[0.09, 0.205], [0.18, 0.245], [0.28, 0.255], [0.345, 0.215]], 0.036, HAIR);
  // short hair running into a trimmed beard, and a proper moustache
  mane(head, HAIR, (x, y) => Math.max(Math.abs(x) - 0.475 + 0.12 * Math.max(0, -y), -0.375 + 0.35 * x * x - y, y - 0.30), { puff: 0.055, low: 0.035, len: 0.02 });
  locks(head, [-1, 1].map((s) => lock([onFace(s * 0.01, -0.112, 0.045), onFace(s * 0.09, -0.125, 0.05), onFace(s * 0.17, -0.155, 0.04), onFace(s * 0.235, -0.145, 0.03)], 0.046, { tip: 0.3, root: 0.8, flat: 0.8 })), HAIR, 0.014);
  cap(head, INK, O, '#f7f5ef'); return o;
}

/** Runs the kopi orders: blunt bob, round glasses, apron. */
function mei() {
  const Y = '#ffd045', A = '#7a4a2f', o = plush({ tone: '#fbd3b2', ear: '#eda689', trousers: '#4b6fa8', shoes: '#e5463f', sole: '#f7f5ef', welt: '#f7f5ef', sleeve: Y, bare: -0.3 }), { body, head } = o;
  shirt(body, Y, '#4b6fa8'); neckline(body, '#f7f5ef'); apron(body, A, '#f3e9d2'); cup(body, V3(0, 0.945, 0.50), 0, 0.16, '#f3e9d2');
  o.mouth = smile(head, -0.175, 0.115, 0.11, false); nose(head, '#f3967c', 0.048, -0.055); o.brow = brows(head, [[0.12, 0.20], [0.20, 0.235], [0.29, 0.215]], 0.021, '#2a2022'); bob(head, '#231b22'); glasses(head, '#c9363a');
  { const at = onFace(0.40, 0.27, 0.165); add(head, mergeGeometries([-1, 1].map((s) => ball(0.075, 0.055, 0.04, at.x + s * 0.062, at.y + s * -0.03, at.z - s * 0.035, 20))), felt('#e5463f')); add(head, ball(0.034, 0.034, 0.034, at.x, at.y, at.z + 0.02, 16), felt('#f7f5ef')); }
  // an order slip in the pocket, a pencil behind it
  add(body, pad(0.17, 0.2, 0.02, 0.01, -0.10, 0.76, 0.548), velour('#ffffff')); body.add(stitches([V3(-0.155, 0.81, 0.563), V3(-0.05, 0.81, 0.563)], '#4b6fa8', 3, 0.006), stitches([V3(-0.155, 0.775, 0.563), V3(-0.07, 0.775, 0.563)], '#4b6fa8', 3, 0.006)); add(body, tube([V3(0.09, 0.68, 0.545), V3(0.12, 0.88, 0.555)], 0.018, 6, 8), felt('#f7a823')); return o;
}

/** Waiting for the good light: tudung, embroidered baju and a camera. */
function nurul() {
  const T = '#e08aa0', B = '#2f8f94', CREAM = '#f7e6cf', o = plush({ tone: '#d39a68', ear: '#b87448', blush: '222,92,74', trousers: '#235f6b', shoes: CREAM, sole: '#d8a93c', welt: '#d8a93c', sleeve: B }), { body, head } = o;
  shirt(body, B, '#235f6b'); skirt(body, B, { y0: 0.86, y1: 0.36, flare: 0.115, folds: 9, trim: CREAM }); cuffs(o.arms, [[-0.61, 0.2], [-0.6, 0.22], [-0.52, 0.224], [-0.5, 0.2]], CREAM, []);
  // flowers sewn round the hem and up the front
  const petals = [], hearts = [], bloom = (a, y, r, s) => { const c = V3(Math.sin(a) * r, y, Math.cos(a) * r * 0.86), u = V3(Math.cos(a), 0, -Math.sin(a)); hearts.push(ball(0.02 * s, 0.02 * s, 0.02 * s, c.x, c.y, c.z, 10)); loop(5, (q) => petals.push(ball(0.027 * s, 0.027 * s, 0.018 * s, c.x + u.x * Math.cos(q) * 0.043 * s, c.y + Math.sin(q) * 0.043 * s, c.z + u.z * Math.cos(q) * 0.043 * s, 10))); };
  loop(11, (a) => bloom(a + 0.28, 0.475, 0.672, 1.1)); loop(11, (a) => bloom(a, 0.60, 0.648, 0.75)); add(body, mergeGeometries(petals), felt('#f6b7c4')); add(body, mergeGeometries(hearts), felt('#f3c831'));
  tudung(body, head, T, CREAM); add(body, ball(0.045, 0.045, 0.03, 0.27, 1.345, 0.495, 18), brass()); camera(body, 0.90, 0.68);
  o.mouth = smile(head, -0.175, 0.12, 0.105, false); nose(head, '#c97a52', 0.054, -0.05); o.brow = brows(head, [[0.11, 0.215], [0.20, 0.25], [0.30, 0.225]], 0.025, '#33211a'); return o;
}

/** Remembers when this was sea: bald crown, striped polo and shorts, towel round the neck, kopi in a bag. */
function uncleLim() {
  const W = '#f7f5ef', G = '#e9e6df', S = '#7d9a6b', o = plush({ tone: '#efb88c', ear: '#d98a68', blush: '232,92,80', trousers: '#b39a6d', shoes: '#4a6fa5', sole: '#f7f5ef', welt: W, socks: 'none', sleeve: S, bare: -0.32 }), { body, head } = o;
  shirt(body, S, '#b39a6d'); collar(body, W, { drop: 0.17, open: 0.14 }); for (const y of [0.72, 0.87, 1.02]) belt(body, y, 0.0, 0.018, W); add(body, mergeGeometries([1.08, 0.94, 0.80].map((y) => button(TORSO, 0, y, 0.012, 0.028))), felt('#f3e9d2'));
  for (const g of o.arms) add(g, tube(loop(28, (a) => V3(Math.cos(a) * 0.222, -0.27, Math.sin(a) * 0.222)), 0.014, 60, 8, true), felt(W));
  // the good-morning towel
  const path = [[-0.31, 0.80, 0.52], [-0.30, 1.02, 0.50], [-0.32, 1.24, 0.42], [-0.40, 1.41, 0.20], [-0.36, 1.47, -0.12], [0, 1.47, -0.36], [0.36, 1.47, -0.12], [0.40, 1.41, 0.20], [0.32, 1.24, 0.42], [0.30, 1.05, 0.50], [0.30, 0.90, 0.52]]; fur(add(body, tape(path, 0.105, 0.028, 80), felt(W)), { ...PILE, len: 0.018 });
  for (const [s, y] of [[-1, 0.86], [1, 0.96]]) for (const d of [0, 0.045]) add(body, tube([V3(s * 0.20, y + d, 0.565), V3(s * 0.30, y + d, 0.552), V3(s * 0.405, y + d, 0.50)], 0.013, 12, 8), felt('#e0362f'));
  o.mouth = smile(head, -0.215, 0.12, 0.10, true); nose(head, '#e88f70', 0.072, -0.045); o.brow = brows(head, [[0.095, 0.215], [0.19, 0.265], [0.29, 0.255], [0.36, 0.205]], 0.043, G);
  mane(head, G, (x) => Math.abs(x) - 0.54, { puff: 0.13, low: -0.04, len: 0.045, top: 0.19 });
  locks(head, [-1, 1].map((s) => lock([onFace(s * 0.01, -0.115, 0.045), onFace(s * 0.08, -0.125, 0.05), onFace(s * 0.17, -0.165, 0.035)], 0.042, { tip: 0.35, root: 0.85, flat: 0.85 })), G, 0.016);
  locks(head, [0, 1, 2].map((i) => lock([[-0.44, 0.40 + i * 0.01, 0.06 - i * 0.13], [-0.18, 0.59, 0.10 - i * 0.13], [0.12, 0.60, 0.10 - i * 0.13], [0.36, 0.49, 0.06 - i * 0.13]], 0.032, { flat: 0.5, tip: 0.2, n: 16, seg: 10 })), G, 0.010); // three brave strands
  glasses(head, '#3a3330', { square: true, r: 0.125 });
  { // takeaway kopi: a bag, a string and a straw, hanging from his right hand
    const g = new THREE.Group(); g.position.set(-0.10, -0.80, 0.15); o.arms[1].add(g); o.arms[1].userData.hang = g; add(g, loft([[-0.32, 0.075], [-0.31, 0.10], [-0.22, 0.112], [-0.13, 0.095], [-0.085, 0.05], [-0.06, 0.022]].map(([y, r]) => loop(24, (a) => V3(Math.cos(a) * r, y, Math.sin(a) * r * 0.8)))), new THREE.MeshPhysicalMaterial({ color: '#8a4e26', roughness: 0.22, clearcoat: 0.8 }));
    add(g, tube([V3(0, -0.07, 0), V3(-0.05, 0.0, 0), V3(0, 0.06, -0.04), V3(0.05, 0.0, 0)], 0.010, 30, 8, true), felt('#e5463f')); add(g, tube([V3(0.01, -0.16, 0), V3(0.03, -0.03, 0.02), V3(0.09, 0.06, 0.05)], 0.014, 14, 8), felt('#ee78c4'));
  } return o;
}

/** On her second lap: puff and headband, running vest with a number, watch and earbuds. */
function zuri() {
  const P = '#ff5d5d', L = '#4a3a8c', M = '#37c5b4', HAIR = '#20130f', o = plush({ tone: '#8a573a', ear: '#6b3d28', blush: '176,58,52', trousers: L, shoes: '#f7f5ef', sole: P, welt: M, sleeve: P, bare: 0 }), { body, head } = o;
  shirt(body, P, L); neckline(body, M); for (const s of [-1, 1]) { add(o.leg(s), tape([[s * 0.475, 0.62, 0], [s * 0.468, 0.45, 0], [s * 0.45, 0.30, 0]], 0.035, 0.012, 12), felt(M)); add(o.leg(s), mergeGeometries([0.23, 0.31].map((z) => tube(times(7, (i) => { const x = lerp(-0.085, 0.085, i / 6); return V3(s * 0.26 + x, 0.163 + 0.158 * Math.sqrt(1 - ((z - 0.09) / 0.36) ** 2 - (x / 0.27) ** 2) + 0.012, z); }), 0.012, 16, 8))), felt(M)); }
  const number = canvas(256, 192, (g) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#37c5b4'; g.fillRect(0, 0, 256, 38); g.fillStyle = '#ffffff'; g.font = '700 28px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('MARINA BAY', 128, 29); g.fillStyle = '#231b3c'; g.font = '400 118px "Bowlby One", sans-serif'; g.fillText('2', 128, 156); });
  add(body, sheet((u, v) => on(TORSO, lerp(-0.42, 0.42, u), lerp(0.745, 1.06, v), 0.016), 20, 10), velour('#ffffff', { map: number, side: THREE.DoubleSide })); add(body, mergeGeometries([[-0.39, 0.765], [0.39, 0.765], [-0.39, 1.04], [0.39, 1.04]].map(([a, y]) => button(TORSO, a, y, 0.02, 0.016))), brass());
  { const g = o.arms[0]; add(g, tube(loop(28, (a) => V3(Math.cos(a) * 0.155, -0.52, Math.sin(a) * 0.155)), 0.03, 60, 10, true), felt('#22304a')); add(g, pad(0.05, 0.12, 0.12, 0.02, 0.18, -0.52, 0), new THREE.MeshStandardMaterial({ color: '#0e1a2c', emissive: '#37c5b4', emissiveIntensity: 0.35, roughness: 0.2 })); }
  o.mouth = smile(head, -0.17, 0.155, 0.135, true); nose(head, '#71402b', 0.064, -0.045); o.brow = brows(head, [[0.11, 0.205], [0.20, 0.245], [0.30, 0.215]], 0.027, HAIR); curls(head, HAIR, { rise: 1 });
  fur(add(head, tape(times(61, (i) => { const a = (i / 60) * TAU, f = Math.max(0, Math.sin(a)); return V3(Math.cos(a) * 0.635, 0.265 + 0.055 * f, Math.sin(a) * (0.56 - 0.02 * f)); }), 0.062, 0.022, 120), felt(M)), PILE); for (const s of [-1, 1]) { add(head, ball(0.034, 0.038, 0.034, s * 0.70, -0.02, 0.135, 16), velour('#ffffff')); add(head, tube([V3(s * 0.70, -0.03, 0.14), V3(s * 0.70, -0.10, 0.145)], 0.016, 6, 8), velour('#ffffff')); }
  return o;
}

export const createRavi = () => cast(ravi(), 2.2);
export const createMei = () => cast(mei(), 2.15);
export const createNurul = () => cast(nurul(), 1.95);
export const createUncleLim = () => cast(uncleLim(), 2.1);
export const createZuri = () => cast(zuri(), 2.2);
