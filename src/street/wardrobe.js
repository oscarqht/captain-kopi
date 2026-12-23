import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, loft, ring, tube, rod, mergeGeometries } from '../geo.js';
import { HEAD, bareFace, felt, fur, stitches } from '../captain.js';
import { TAU, BACK, TORSO, add, ball, times, loop, cloth, sheet, lock, locks, on, torso, onFace, mane, swoop, crown } from '../characters.js';

// Hair, headgear, clothes and bags for the plush people of Street Play. Sizes are plush units: the body is about 3 tall and the head sits on its own group.
const { lerp, smoothstep: smooth } = THREE.MathUtils;
const PILE = { len: 0.012, layers: 5, density: 88, wind: 0.1 };

/** A flat strip of cloth that follows a path round the body, broad side out. */
export function tape(pts, half, thick, n = 44) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p))));
  return loft(times(n + 1, (i) => { const p = c.getPointAt(i / n), out = V3(p.x, 0.12, p.z).normalize(), T = c.getTangentAt(i / n), W = V3().crossVectors(T, out).normalize(); return ring(p, W, V3().crossVectors(W, T).normalize(), half, thick, 14, 0.7); }));
}
export const pad = (w, h, d, r, x = 0, y = 0, z = 0) => new RoundedBoxGeometry(w, h, d, 4, r).translate(x, y, z);
export const belt = (body, y, lift, r, color, prof = TORSO) => add(body, tube(loop(48, (a) => on(prof, a, y, lift)), r, 96, 10, true), felt(color));

// ------------------------------------------------ clothes
/** A shirt over the plush body, with trousers showing below the hem. */
export function shirt(body, top, legs, hem = top) { add(body, torso(TORSO), cloth(top)); add(body, ball(0.5, 0.1, 0.42, 0, 0.58, 0), felt(legs)); belt(body, 0.60, -0.004, 0.04, hem); }
/** Two soft points folded down from the neck. */
export function collar(body, color, { open = 0.07, drop = 0.2 } = {}) {
  const at = (u, v) => { const a = lerp(open, TAU - open, u), b = Math.min(a, TAU - a), low = 1.33 - drop * (1 - smooth(b, 0.1, 0.95)); return on(TORSO, a, lerp(low, 1.4, v), lerp(0.05, 0.022, v) + 0.012 * Math.sin(v * Math.PI)); };
  add(body, sheet(at, 96, 8), cloth(color)); add(body, tube(times(80, (i) => at(i / 79, 0)), 0.013, 220, 8), felt(color));
}
export const neckline = (body, color) => add(body, tube(loop(40, (a) => on(TORSO, a, 1.335 - 0.07 * Math.max(0, Math.cos(a)) ** 3, 0.012)), 0.026, 90, 10, true), felt(color));
const FRONT = [[0.40, 0.655], [0.55, 0.625], [0.68, 0.61], [0.85, 0.582], [1.02, 0.55], [1.18, 0.50], [1.3, 0.42], [1.4, 0.29]];
/** Bib, skirt, pocket, neck loop and a bow behind. */
export function apron(body, color, trim) {
  const half = (y) => lerp(1.12, 0.40, smooth(y, 0.78, 0.96)), at = (u, v, l = 0) => { const y = lerp(0.42, 1.14, v), a = lerp(-1, 1, u) * half(y); return on(FRONT, a, y, l + 0.008 * Math.cos(a * 11) * smooth(0.8 - y, 0, 0.3)); };
  add(body, sheet((u, v) => at(u, v), 60, 34), cloth(color)); const edge = [...times(14, (i) => at(0, i / 14, 0.004)), ...times(10, (i) => at(i / 10, 1, 0.004)), ...times(14, (i) => at(1, 1 - i / 14, 0.004)), ...times(20, (i) => at(1 - i / 20, 0, 0.004))]; add(body, tube(edge, 0.014, 300, 8, true), felt(trim));
  for (const s of [-1, 1]) add(body, tape([on(FRONT, s * 0.38, 1.12, 0.004), on(FRONT, s * 0.62, 1.27, 0.004), on(FRONT, s * 1.1, 1.385, 0.012), on(FRONT, s * 2.1, 1.41, 0.012), on(FRONT, s * 3.05, 1.40, 0.012)], 0.03, 0.01), felt(trim));
  add(body, tape(times(30, (i) => on(FRONT, lerp(1.08, TAU - 1.08, i / 29), 0.80, -0.004)), 0.03, 0.012), felt(trim));
  const knot = [ball(0.05, 0.05, 0.04, 0, 0.80, -0.52, 16)]; for (const s of [-1, 1]) knot.push(lock([[0, 0.8, -0.53], [s * 0.13, 0.86, -0.57], [s * 0.21, 0.79, -0.55], [s * 0.05, 0.78, -0.53]], 0.05, { tip: 0.6, flat: 0.4 }), lock([[0, 0.79, -0.53], [s * 0.07, 0.66, -0.58], [s * 0.12, 0.5, -0.60]], 0.045, { tip: 0.8, flat: 0.3 })); add(body, mergeGeometries(knot), felt(trim));
  add(body, sheet((u, v) => on(FRONT, lerp(-0.46, 0.46, u), lerp(0.52, 0.72, v), 0.012 + 0.014 * Math.sin(v * Math.PI)), 20, 8), cloth(trim)); body.add(stitches(times(9, (i) => on(FRONT, lerp(-0.42, 0.42, i / 8), 0.70, 0.026)), color, 14, 0.006));
}
/** A gathered skirt or long tunic from y0 down to y1. */
export function skirt(body, color, { y0 = 0.80, y1 = 0.42, flare = 0.14, folds = 14, trim } = {}) {
  const at = (a, k) => { const r = 0.572 + flare * k + 0.02 * k * Math.cos(a * folds); return V3(Math.cos(a) * r, lerp(y0, y1, k), Math.sin(a) * r * 0.86); };
  add(body, loft([...times(9, (i) => loop(120, (a) => at(a, i / 8))), loop(120, (a) => at(a, 1).multiply(V3(0.95, 1, 0.95))), loop(120, (a) => at(a, 0.6).multiply(V3(0.93, 1, 0.93)))], { caps: false }), cloth(color)); if (trim) add(body, tube(loop(120, (a) => at(a, 0.96).multiply(V3(1.012, 1, 1.012))), 0.02, 260, 8, true), felt(trim));
}
/** A headscarf: a smooth hood round the face and a cape over the shoulders. */
export function tudung(body, head, color, trim) {
  const g = new THREE.SphereGeometry(1, 128, 88), p = g.attributes.position, EX = 0.43, EY = 0.435, cy = -0.035;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot((x * HEAD.x) / EX, (y * HEAD.y - cy) / EY) - 1, k = z > 0 ? smooth(d * EX, -0.02, 0.05) : 1, low = smooth(-y, 0.1, 0.9), r = 0.9 + k * (0.17 + 0.05 * low + 0.008 * Math.sin(Math.atan2(x, z) * 9 + y * 6)); p.setXYZ(i, x * HEAD.x * r * (1 - 0.06 * low * k), y * HEAD.y * r, z * HEAD.z * r); }
  g.computeVertexNormals(); fur(add(head, bareFace(g), cloth(color)), { len: 0.012, layers: 5, density: 92, wind: 0.2 });
  add(head, tube(loop(56, (a) => onFace(Math.cos(a) * EX * 1.03, cy + Math.sin(a) * EY * 1.03, 0.034)), 0.03, 150, 12, true), felt(trim));
  const rows = [[1.60, 0.36, 0], [1.48, 0.45, 0.1], [1.35, 0.565, 0.3], [1.21, 0.642, 0.6], [1.08, 0.675, 0.9], [1.0, 0.68, 1], [0.985, 0.655, 1], [1.06, 0.62, 0.8]];
  fur(add(body, loft(rows.map(([y, r, k]) => loop(108, (a) => { const f = Math.max(0, Math.sin(a)), q = r + 0.018 * k * Math.cos(a * 8); return V3(Math.cos(a) * q, y - 0.13 * k * f ** 2, Math.sin(a) * q * 0.9); })), { caps: false }), cloth(color)), { len: 0.012, layers: 5, density: 92, wind: 0.2 });
  for (const s of [0, 1]) add(body, tube([V3(-0.30 + s * 0.04, 1.40 - s * 0.05, 0.42), V3(-0.05, 1.33 - s * 0.09, 0.545), V3(0.24, 1.36 - s * 0.10, 0.49), V3(0.46, 1.42 - s * 0.10, 0.25)], 0.016, 40, 8), felt(color));
}
/** Straps over both shoulders. */
export const straps = (body, color, w = 0.05) => { for (const s of [-1, 1]) add(body, tape([on(TORSO, s * 0.95, 0.72, 0.012), on(TORSO, s * 0.74, 0.95, 0.022), on(TORSO, s * 0.66, 1.18, 0.028), on(TORSO, s * 0.9, 1.36, 0.045), on(TORSO, s * 2.1, 1.38, 0.045), on(TORSO, s * 2.5, 1.15, 0.03)], w, 0.018), felt(color)); };
export function backpack(body, color, trim) { fur(add(body, pad(0.62, 0.60, 0.26, 0.11, 0, 0.98, -0.60), felt(color)), PILE); add(body, pad(0.42, 0.26, 0.12, 0.06, 0, 0.86, -0.75), felt(trim)); straps(body, trim); }
/** A bag on one long strap. s: the hip it hangs on. */
export function satchel(body, color, trim, s = 1) { add(body, tape([[s * 0.56, 0.68, 0.10], [s * 0.40, 0.86, 0.45], [s * 0.05, 1.08, 0.485], [-s * 0.30, 1.35, 0.28], [-s * 0.34, 1.42, 0.02], [-s * 0.22, 1.36, -0.30], [s * 0.2, 1.0, -0.47], [s * 0.52, 0.72, -0.18]], 0.032, 0.012, 70), felt(trim)); add(body, pad(0.17, 0.32, 0.40, 0.07, s * 0.68, 0.60, 0), felt(color)); add(body, pad(0.19, 0.15, 0.42, 0.06, s * 0.685, 0.70, 0), felt(trim)); }
export function camera(body, y = 0.93, z = 0.66) {
  const dark = felt('#2b2e38', { roughness: 0.7 }); add(body, pad(0.36, 0.22, 0.13, 0.045, 0, y, z), dark); add(body, pad(0.15, 0.07, 0.10, 0.025, 0, y + 0.13, z), dark); add(body, pad(0.365, 0.05, 0.135, 0.02, 0, y + 0.055, z), felt('#b9bec9'));
  add(body, rod(V3(0, y - 0.01, z + 0.05), V3(0, y - 0.01, z + 0.17), 0.088, 0.082, 28), dark); add(body, ball(0.062, 0.062, 0.02, 0, y - 0.01, z + 0.17, 20), new THREE.MeshPhysicalMaterial({ color: '#16305c', roughness: 0.08, clearcoat: 1 })); add(body, ball(0.02, 0.014, 0.02, 0.12, y + 0.12, z, 12), felt('#e5463f'));
  for (const s of [-1, 1]) add(body, tape([[s * 0.17, y + 0.05, z], [s * 0.30, y + 0.24, z - 0.09], [s * 0.42, 1.36, 0.36], [s * 0.42, 1.47, 0.02], [s * 0.2, 1.50, -0.32], [0, 1.49, -0.40]], 0.022, 0.01), felt('#e5463f'));
}
/** A little embroidered cup of kopi, facing +z. */
export function cup(parent, at, turn, size, color = '#f7f5ef') {
  const g = new THREE.Group(); g.position.copy(at); g.rotation.y = turn; g.scale.setScalar(size); parent.add(g); const c = felt(color);
  add(g, loft([[-0.5, 0.26], [-0.47, 0.32], [-0.1, 0.42], [0.22, 0.46], [0.26, 0.44]].map(([y, r]) => ring(V3(0, y, 0), V3(1, 0, 0), BACK, r, 0.12, 28))), c); add(g, tube(times(11, (i) => { const a = lerp(-1.35, 1.35, i / 10); return V3(0.40 + Math.cos(a) * 0.23, -0.06 + Math.sin(a) * 0.2, 0); }), 0.06, 30, 10), c); add(g, ball(0.39, 0.06, 0.11, 0, 0.27, 0.01, 20), felt('#6b3a1e')); add(g, ball(0.6, 0.06, 0.12, 0, -0.56, 0, 20), c);
  for (const s of [-1, 1]) add(g, tube([V3(s * 0.14, 0.44, 0.03), V3(s * 0.14 + 0.08, 0.56, 0.03), V3(s * 0.14 - 0.06, 0.70, 0.03), V3(s * 0.14 + 0.03, 0.84, 0.03)], 0.035, 24, 8), c);
}

// ------------------------------------------------ things on the head
export function glasses(head, color, { r = 0.118, square = false, eye = [0.205, 0.068], thick = 0.0135 } = {}) {
  const parts = []; for (const s of [-1, 1]) {
    const rim = (a) => { const e = square ? 0.45 : 1, c = Math.cos(a), k = Math.sin(a); return onFace(s * eye[0] + Math.sign(c) * Math.abs(c) ** e * r, eye[1] + Math.sign(k) * Math.abs(k) ** e * r * (square ? 0.78 : 1), 0.05); };
    parts.push(tube(loop(40, rim), thick, 90, 8, true), tube([rim(s > 0 ? 0.25 : Math.PI - 0.25), V3(s * 0.55, 0.10, 0.34), V3(s * 0.68, 0.10, 0.10)], thick * 0.9, 24, 8));
  } parts.push(tube([onFace(-eye[0] + r, eye[1] + 0.02, 0.05), onFace(0, eye[1] + 0.045, 0.062), onFace(eye[0] - r, eye[1] + 0.02, 0.05)], thick, 16, 8)); add(head, mergeGeometries(parts), new THREE.MeshStandardMaterial({ color, roughness: 0.35 }));
}
const hatAt = (head, y, tilt = -0.12) => { const g = new THREE.Group(); g.position.set(0, y, -0.01); g.rotation.x = tilt; head.add(g); return g; };
/** A baseball cap. */
export function cap(head, color, trim, badge) {
  const hat = hatAt(head, 0.33), rows = times(9, (i) => { const t = i / 8; return times(33, (j) => { const a = (j / 32) * 2.1 + (Math.PI - 2.1) / 2, e = Math.sin((j / 32) * Math.PI) ** 0.5, r = 0.70 + t * 0.36 * e; return V3(Math.cos(a) * r * 0.98, 0.05 * Math.sin(a) - t * 0.10 * e - t * t * 0.03, Math.sin(a) * r * 0.95); }); });
  crown(hat, [[-0.02, 0.705], [0.1, 0.725], [0.22, 0.705], [0.34, 0.62], [0.43, 0.46], [0.485, 0.24], [0.495, 0.02]], felt(color), trim, (q) => q, 6); add(hat, tube(swoop(48, 0.715, -0.005, 0.03, 0.02), 0.028, 100, 10, true), felt(trim)); add(hat, ball(0.05, 0.035, 0.05, 0, 0.5, 0, 16), felt(trim));
  add(hat, loft(rows, { caps: false, closed: false }), cloth(trim)); add(hat, loft(rows.map((q) => q.map((v) => v.clone().add(V3(0, -0.022, 0)))), { caps: false, closed: false }), cloth(trim)); add(hat, tube(rows[8].map((v) => v.clone().add(V3(0, -0.011, 0))), 0.02, 60, 8), felt(trim)); if (badge) cup(hat, V3(0, 0.215, 0.70), 0, 0.17, badge); return hat;
}
/** A floppy cotton sun hat. */
export function bucket(head, color, trim) { const hat = hatAt(head, 0.30); fur(add(hat, loft([[0.44, 0.02], [0.44, 0.34], [0.41, 0.50], [0.32, 0.60], [0.1, 0.69], [0, 0.72], [-0.05, 0.80], [-0.12, 0.95], [-0.135, 0.955], [-0.09, 0.80], [-0.04, 0.70]].map(([y, r]) => loop(80, (a) => V3(Math.cos(a) * r, y + (r > 0.78 ? 0.025 * Math.sin(a * 5) : 0), Math.sin(a) * r * 0.95))), { caps: false }), cloth(color)), PILE); add(hat, tape(times(41, (i) => { const a = (i / 40) * TAU; return V3(Math.cos(a) * 0.70, 0.07, Math.sin(a) * 0.665); }), 0.045, 0.014, 90), felt(trim)); }
/** Wound cloth, crossed over the brow. */
export function turban(head, color) {
  const g = hatAt(head, 0.28, -0.08), wraps = []; add(g, ball(0.60, 0.42, 0.56, 0, 0.10, 0), cloth(color));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y = 0.02 + i * 0.085, r = 0.70 - i * i * 0.018; wraps.push(tube(loop(40, (a) => { const f = Math.max(0, Math.sin(a)); return V3(Math.cos(a) * r, y + f * f * 0.10 * (1 - s * Math.cos(a) * 1.7), Math.sin(a) * r * 0.95); }), 0.078 - i * 0.004, 80, 12, true)); }
  fur(add(g, mergeGeometries(wraps), felt(color)), { len: 0.01, layers: 4, density: 92, wind: 0 }); return g;
}

// ------------------------------------------------ hair
const side = (x, y) => Math.max(Math.abs(x) - 0.5, y - 0.30), stripe = (n, x0, x1, f) => times(n, (i) => f(lerp(x0, x1, i / (n - 1)), i));
/** Short all round, brushed to one side. */
export function crop(head, color, { part = 1 } = {}) {
  mane(head, color, (x, y) => Math.max(Math.abs(x) - 0.53, y - 0.31, -y * 0.9 - 0.04 - 2 * Math.max(0, 0.52 - Math.abs(x))), { puff: 0.1, low: -0.1, len: 0.026 });
  locks(head, stripe(6, -0.40, 0.40, (x, i) => lock([onFace(x * 0.75 + part * 0.10, 0.47, 0.07), onFace(x * 0.92, 0.42, 0.13), onFace(x - part * 0.05, 0.33, 0.10), onFace(x - part * 0.12, 0.26 - 0.10 * Math.abs(x), 0.04)], 0.1 + 0.012 * (i % 2), { tip: 0.35, flat: 0.65 })), color, 0.018);
}
/** A blunt fringe with a chin-length bob. */
export function bob(head, color) {
  mane(head, color, (x, y) => Math.max(Math.abs(x) - 0.47, y - 0.24), { puff: 0.15, low: 0.05, len: 0.028, drop: (x, y, z) => (z < 0.2 ? 0.05 * smooth(-y, 0, 0.9) : 0) }); const hair = [];
  for (const s of [-1, 1]) hair.push(lock([[s * 0.44, 0.38, 0.33], [s * 0.60, 0.14, 0.36], [s * 0.65, -0.14, 0.34], [s * 0.62, -0.36, 0.34], [s * 0.52, -0.49, 0.38]], 0.135), lock([[s * 0.55, 0.32, 0.14], [s * 0.76, 0.04, 0.17], [s * 0.79, -0.24, 0.18], [s * 0.72, -0.45, 0.22], [s * 0.58, -0.55, 0.28]], 0.175), lock([[s * 0.56, 0.24, -0.1], [s * 0.80, -0.06, -0.1], [s * 0.79, -0.34, -0.06], [s * 0.66, -0.56, 0.0]], 0.185), lock([[s * 0.42, 0.16, -0.32], [s * 0.60, -0.16, -0.34], [s * 0.55, -0.46, -0.28], [s * 0.45, -0.60, -0.2]], 0.2), lock([[s * 0.16, 0.1, -0.47], [s * 0.22, -0.2, -0.56], [s * 0.2, -0.5, -0.46], [s * 0.16, -0.62, -0.36]], 0.2)); locks(head, hair, color);
  locks(head, stripe(8, -0.40, 0.40, (x) => lock([onFace(x * 0.8, 0.46, 0.07), onFace(x * 0.96, 0.36, 0.10), onFace(x, 0.255, 0.085), onFace(x, 0.185 - 0.05 * x * x * 6, 0.05)], 0.078, { tip: 0.75, flat: 0.62 })), color, 0.014);
}
/** Long and loose, past the shoulders. */
export function long(head, color) {
  mane(head, color, (x, y) => Math.max(Math.abs(x) - 0.47, y - 0.30), { puff: 0.14, low: 0.06, len: 0.028, drop: (x, y, z) => (z < 0.2 ? 0.1 * smooth(-y, 0, 0.9) : 0) }); const hair = [];
  for (const s of [-1, 1]) hair.push(lock([[s * 0.44, 0.38, 0.33], [s * 0.60, 0.14, 0.36], [s * 0.64, -0.2, 0.34], [s * 0.60, -0.55, 0.36], [s * 0.54, -0.86, 0.42]], 0.13), lock([[s * 0.55, 0.32, 0.14], [s * 0.76, 0.02, 0.15], [s * 0.77, -0.4, 0.12], [s * 0.70, -0.8, 0.12], [s * 0.66, -1.0, 0.18]], 0.175), lock([[s * 0.5, 0.2, -0.2], [s * 0.70, -0.2, -0.26], [s * 0.64, -0.68, -0.32], [s * 0.54, -1.02, -0.34]], 0.2), lock([[s * 0.2, 0.1, -0.46], [s * 0.28, -0.35, -0.58], [s * 0.25, -0.82, -0.56], [s * 0.2, -1.08, -0.52]], 0.21)); locks(head, hair, color);
  locks(head, [-1, 1].flatMap((s) => [lock([onFace(s * 0.02, 0.475, 0.06), onFace(s * 0.16, 0.41, 0.10), onFace(s * 0.33, 0.29, 0.08), onFace(s * 0.46, 0.07, 0.06)], 0.1, { flat: 0.62 }), lock([onFace(s * 0.16, 0.47, 0.06), onFace(s * 0.33, 0.37, 0.09), onFace(s * 0.48, 0.18, 0.07)], 0.1, { flat: 0.65 })]), color, 0.016);
}
/** Hair combed back into one, two or no knots. */
export function bun(head, color, knots = 1) {
  mane(head, color, side, { puff: 0.085, low: -0.02, len: 0.022 }); for (const x of knots === 2 ? [-0.36, 0.36] : [0]) { const y = knots === 2 ? 0.55 : 0.68, z = knots === 2 ? -0.02 : -0.16; fur(add(head, ball(0.215, 0.195, 0.205, x, y, z, 36), felt(color, { normalMap: null })), { len: 0.03, layers: 9, density: 60, wind: 0.2 }); add(head, tube(loop(24, (a) => V3(x * 0.93 + Math.cos(a) * 0.16, y - 0.13, z + Math.sin(a) * 0.15)), 0.035, 50, 8, true), felt('#f3c831')); }
  locks(head, [-1, 1].map((s) => lock([onFace(s * 0.03, 0.40, 0.05), onFace(s * 0.22, 0.40, 0.07), onFace(s * 0.42, 0.26, 0.06), onFace(s * 0.50, 0.08, 0.04)], 0.075, { flat: 0.55, tip: 0.3 })), color, 0.014);
}
/** A round cloud of curls. rise lifts it off the brow, for a puff above a headband. */
export function curls(head, color, { size = 1, rise = 0 } = {}) {
  if (rise) mane(head, color, (x, y) => Math.max(Math.abs(x) - 0.52, y - 0.34), { puff: 0.055, low: -0.02, len: 0.02 }); const g = new THREE.SphereGeometry(1, 112, 80), p = g.attributes.position, [rx, ry, rz, cy, cz] = rise ? [0.47, 0.40, 0.45, 0.62, -0.13] : [0.86, 0.80, 0.76, 0.18, -0.13];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.035 * Math.sin(x * 13 + y * 5) * Math.sin(y * 12 + z * 7) * Math.sin(z * 14 + x * 4), k = rise ? 1 : lerp(1, 0.66, z > 0 ? (1 - smooth(Math.max(Math.abs(x * rx) - 0.5, y * ry + cy - 0.32), -0.03, 0.07)) : 0); p.setXYZ(i, x * rx * n * k * size, cy + y * ry * n * k * size, cz + z * rz * n * k * size); }
  g.computeVertexNormals(); fur(add(head, rise ? g : bareFace(g), felt(color, { normalMap: null })), { len: 0.055, layers: 12, density: 34, wind: 0.3 });
}
export { stitches, PILE };
