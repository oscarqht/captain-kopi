import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, loft, ring, tube, rod, mergeGeometries } from '../geo.js';
import { clamp, mix, sstep, gauss, curve, sheet, flip, trim, canvasTexture, adder, plume } from './common.js';

// ------------------------------------------------------------------ body surface
// B(z, T): z is the station along the car (nose -4.8, tail 4.8); T runs -1 (left sill) over 0 (centre line) to 1 (right sill).
const halfW = curve([[-4.8, 1.8], [-4.2, 2.0], [-2.85, 2.15], [-1.4, 2.08], [0, 2.05], [1.4, 2.13], [2.95, 2.27], [4.1, 2.14], [4.8, 1.95]]);
const topY = curve([[-4.8, 0.02], [-4.2, 0.2], [-2.85, 0.47], [-1.7, 0.7], [-0.6, 0.79], [1, 0.84], [2.4, 0.98], [3.4, 0.99], [4.2, 0.95], [4.55, 0.97], [4.8, 0.98]]);
const botY = curve([[-4.8, -0.66], [-4.2, -0.74], [-2.85, -0.78], [0, -0.8], [2.95, -0.76], [4.2, -0.6], [4.8, -0.44]]);
const SEC = (() => { // unit section |x|^5 + |y|^3 = 1, resampled evenly from crown to sill
  const raw = Array.from({ length: 2001 }, (_, i) => { const a = (i / 2000) * Math.PI / 2; return [Math.sin(a) ** 0.4, Math.cos(a) ** (2 / 3)]; }), L = [0];
  for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + Math.hypot((raw[i][0] - raw[i - 1][0]) * 2.1, (raw[i][1] - raw[i - 1][1]) * 1.6));
  const N = 400, out = []; let k = 0; for (let i = 0; i <= N; i++) { const d = (i / N) * L[2000]; while (k < 1999 && L[k + 1] < d) k++; const f = (d - L[k]) / (L[k + 1] - L[k] || 1); out.push([mix(raw[k][0], raw[k + 1][0], f), mix(raw[k][1], raw[k + 1][1], f)]); }
  return (t) => { const f = clamp(t, 0, 1) * N, i = Math.min(N - 1, f | 0), q = f - i; return [mix(out[i][0], out[i + 1][0], q), mix(out[i][1], out[i + 1][1], q)]; };
})();
const NOSE_Y = -0.2, TAIL_Y = 0.3;
function B(z, T) {
  const [cx, cy] = SEC(Math.abs(T)), w = halfW(z), yb = botY(z), H = topY(z) - yb, s = T < 0 ? -1 : 1;
  let x = w * cx, y = yb + H * cy, zz = z;
  if (cy < 0.34) x -= 0.2 * (1 - cy / 0.34) ** 2; // sill tucks under
  x -= 0.17 * gauss(z + 0.35, 1.25) * gauss(cy - 0.4, 0.2); // scalloped door
  x += 0.05 * gauss(z - 1.9, 0.7) * gauss(cy - 0.62, 0.2); // muscle ahead of the rear wheel
  const up = sstep(cy, 0.6, 0.9);
  y += up * (0.25 * gauss(z + 2.8, 1.05) * gauss(x - 1.55, 0.42) + 0.17 * gauss(z - 2.85, 1.25) * gauss(x - 1.65, 0.46)); // fenders and haunches
  y -= up * 0.05 * gauss(z + 3.1, 1.3) * gauss(x - 0.85, 0.32); // valleys beside the bonnet spine
  y += up * 0.05 * sstep(z, 3.7, 4.62) * (1 - 0.4 * cx); // ducktail
  if (z < -4.25) { const q = (-4.25 - z) / 0.55, c = Math.sqrt(Math.max(0, 1 - q * q)); y = NOSE_Y + (y - NOSE_Y) * c; }
  if (z > 4.6) { const q = (z - 4.6) / 0.2, c = Math.max(0, 1 - q ** 2.6) ** (1 / 2.6); y = TAIL_Y + (y - TAIL_Y) * c; }
  const f = cx; if (z < -3.4) zz += 0.72 * f ** 2.6 * ((-3.4 - z) / 1.4) ** 1.5; if (z > 3.6) zz -= 0.42 * f ** 3 * ((z - 3.6) / 1.2) ** 1.5;
  return V3(s * x, y, zz);
}
const find = (f, lo, hi) => { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return (lo + hi) / 2; };
const tX = (x, z) => Math.sign(x || 1) * find((t) => B(z, t).x - Math.abs(x), 0, 0.8); // T for a given x on the upper surface
const tY = (y, z) => find((t) => y - B(z, t).y, 0.05, 1); // T for a given height on the flank
const skinY = (x, z) => B(z, tX(x, z)).y;
const normal = (z, T) => { const e = 0.004, a = B(clamp(z + e, -4.8, 4.8), T).sub(B(clamp(z - e, -4.8, 4.8), T)), b = B(z, clamp(T + e, -1, 1)).sub(B(z, clamp(T - e, -1, 1))); return a.cross(b).normalize(); };
/** Panel that follows the bodywork: fn(u, v) gives [z, T]. */
const patch = (fn, nu, nv, off = 0.012) => sheet((u, v) => { const [z, T] = fn(u, v); return B(z, T).addScaledVector(normal(z, T), off); }, nu, nv);

const AXLE = { f: -2.85, r: 2.95, y: -0.52, R: 0.8, arch: 0.93 };
const OPEN = { z: 0.55, hz: 1.6, hx: 1.6, r: 0.55 };
const opening = (x, z) => { const a = Math.abs(x) - OPEN.hx + OPEN.r, b = Math.abs(z - OPEN.z) - OPEN.hz + OPEN.r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - OPEN.r; };
const outline = (n, k = 1) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = find((q) => opening(c * q, OPEN.z + s * q), 0, 4); return [c * r * k, OPEN.z + s * r * k]; });

/** Open-top electric roadster with hover thrusters. Nose points to -Z; origin is the centre of mass. */
export function createRoadster() {
  const root = new THREE.Group(), A = adder(root), D = THREE.DoubleSide;
  const paint = new THREE.MeshPhysicalMaterial({ color: '#dfe2e6', metalness: 0.42, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, side: D });
  const gloss = new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', roughness: 0.16, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, side: D });
  const satin = new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.62, metalness: 0.25, side: D });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d5d9de', metalness: 1, roughness: 0.18 });
  const hide = new THREE.MeshPhysicalMaterial({ color: '#e9e2d6', roughness: 0.55, sheen: 0.4, side: D }), dark = new THREE.MeshPhysicalMaterial({ color: '#24252a', roughness: 0.6, sheen: 0.3, side: D });
  const glow = (c, i) => new THREE.MeshStandardMaterial({ color: '#000000', emissive: c, emissiveIntensity: i, side: D, roughness: 0.3 });

  // shell, trimmed for the cockpit and wheel arches
  const st = (v) => { const a = -4.8 + 9.6 * v; return a; }, ends = (v) => (v < 0.12 ? -4.8 + 0.7 * (v / 0.12) ** 2 : v > 0.9 ? 4.8 - 0.35 * ((1 - v) / 0.1) ** 2 : mix(-4.1, 4.45, (v - 0.12) / 0.78));
  let shell = sheet((u, v) => B(ends(v), u * 2 - 1), 150, 260); { const n = shell.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i); if (up < 0) flip(shell); }
  shell = trim(shell, (x, y, z) => (y > 0.3 ? opening(x, z) : 1));
  for (const z0 of [AXLE.f, AXLE.r]) shell = trim(shell, (x, y, z) => Math.hypot(z - z0, y - AXLE.y) - AXLE.arch);
  A(shell, paint).name = 'body';

  // nose and tail faces under the shell's edge, floor, wheel wells
  const face = (zEnd, y1, back, nx = 60) => sheet((u, v) => { const T = u * 2 - 1, p = B(zEnd, T), e = Math.sin(v * Math.PI) * 0.1; return V3(p.x * (1 - 0.03 * v), mix(p.y, y1, v), p.z - Math.sign(zEnd) * (back * v + e)); }, nx, 10);
  A(face(-4.8, -0.7, 0.05), gloss); A(face(4.8, -0.52, 0.42), gloss);
  let floor = sheet((u, v) => { const z = mix(-4.62, 4.34, v), p = B(clamp(z, -4.7, 4.5), 1), t = Math.abs(u * 2 - 1); return V3(p.x * (u * 2 - 1), mix(botY(z), -0.5, sstep(z, 3.6, 4.34)), z < 0 ? z + (p.z - Math.max(z, -4.7)) * t ** 2.6 : z - 0.46 * t ** 3 * Math.max(0, (z - 3.3) / 1.04) ** 1.5); }, 60, 160); // corners tuck in behind the rounded nose and tail
  for (const z0 of [AXLE.f, AXLE.r]) floor = trim(floor, (x, y, z) => Math.max(1.2 - Math.abs(x), Math.abs(z - z0) - 0.9));
  A(floor, satin);
  for (const z0 of [AXLE.f, AXLE.r]) for (const s of [-1, 1]) {
    const arch = Array.from({ length: 41 }, (_, i) => mix(-0.3, Math.PI + 0.3, i / 40)), at = (a, x) => V3(s * x, AXLE.y + Math.sin(a) * (AXLE.arch - 0.004), z0 + Math.cos(a) * (AXLE.arch - 0.004)), rim = arch.map((a) => { const y = AXLE.y + Math.sin(a) * AXLE.arch, z = z0 + Math.cos(a) * AXLE.arch; return B(z, tY(Math.max(y, botY(z) + 0.01), z)).x; });
    A(sheet((u, v) => { const i = Math.round(u * 40); return at(arch[i], mix(rim[i] - 0.005, 1.15, v)); }, 40, 6), satin);
    A(sheet((u, v) => { const a = mix(-0.3, Math.PI + 0.3, u); return V3(s * 1.15, AXLE.y + Math.sin(a) * AXLE.arch * v, z0 + Math.cos(a) * AXLE.arch * v); }, 24, 2), satin);
    A(tube(arch.filter((_, i) => i > 3 && i < 37 && i % 2 === 0).map((a) => { const i = arch.indexOf(a); return at(a, rim[i] + 0.004); }), 0.022, 60, 8), gloss);
  }

  // wheels
  const wheels = []; {
    const tyre = new THREE.LatheGeometry([[0.56, -0.27], [0.62, -0.30], [0.72, -0.31], [0.775, -0.27], [0.8, -0.18], [0.803, 0], [0.8, 0.18], [0.775, 0.27], [0.72, 0.31], [0.62, 0.30], [0.56, 0.27]].map((p) => new THREE.Vector2(...p)), 72); tyre.rotateZ(-Math.PI / 2);
    const barrel = new THREE.LatheGeometry([[0.5, -0.27], [0.565, -0.27], [0.575, -0.2], [0.54, 0], [0.575, 0.24], [0.605, 0.285], [0.585, 0.295], [0.55, 0.25]].map((p) => new THREE.Vector2(...p)), 72); barrel.rotateZ(-Math.PI / 2);
    const spokes = []; for (let i = 0; i < 5; i++) for (const d of [-0.13, 0.13]) { const a = (i / 5) * 6.2832, R = []; for (let j = 0; j <= 6; j++) { const q = j / 6, b = a + d * (0.35 + 0.9 * q), r = 0.09 + q * 0.49; R.push(ring(V3(0.2 + 0.07 * Math.sin(q * 2.6), Math.cos(b) * r, Math.sin(b) * r), V3(0, -Math.sin(b), Math.cos(b)), V3(1, 0, 0), mix(0.058, 0.036, q), 0.032, 12, 0.7)); } spokes.push(loft(R)); }
    const hub = new THREE.CylinderGeometry(0.11, 0.125, 0.07, 32); hub.rotateZ(-Math.PI / 2); hub.translate(0.25, 0, 0); spokes.push(hub);
    const spokeG = mergeGeometries(spokes), disc = new THREE.CylinderGeometry(0.43, 0.43, 0.035, 56); disc.rotateZ(Math.PI / 2); disc.translate(0.05, 0, 0);
    const rub = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.86, side: D }), alloy = new THREE.MeshPhysicalMaterial({ color: '#3a3d43', metalness: 0.95, roughness: 0.3, clearcoat: 0.6, side: D }), iron = new THREE.MeshStandardMaterial({ color: '#8d9095', metalness: 0.9, roughness: 0.42 }), cal = new THREE.MeshPhysicalMaterial({ color: '#c3161c', roughness: 0.3, clearcoat: 1 });
    for (const [z, front] of [[AXLE.f, 1], [AXLE.r, 0]]) for (const s of [-1, 1]) {
      const g = new THREE.Group(), sp = new THREE.Group(); g.position.set(s * (front ? 1.76 : 1.86), AXLE.y, z); g.rotation.y = s < 0 ? Math.PI : 0; root.add(g); g.add(sp);
      A(tyre, rub, sp); A(barrel, alloy, sp); A(spokeG, alloy, sp); A(disc, iron, sp);
      const c = new RoundedBoxGeometry(0.16, 0.42, 0.17, 3, 0.05); c.translate(0.06, 0, 0.36); A(c, cal, g); wheels.push({ g, sp, s, front });
    }
  }

  // lamps
  for (const s of [-1, 1]) {
    const lamp = (a, b, k) => (u, v) => { const q = mix(a, b, u), z = mix(-4.5, -3.5, q) + (v - 0.5) * k * (0.24 * Math.sin(Math.PI * (0.18 + 0.72 * q))), x = mix(0.88, 1.68, q ** 0.8); return [z, tX(s * x, z)]; };
    A(patch(lamp(0, 1, 1), 40, 8, 0.008), gloss); A(patch(lamp(0.05, 0.95, 0.2), 40, 3, 0.016), glow('#eaf4ff', 5)).name = 'headlamp';
    for (const q of [0.35, 0.58]) { const z = mix(-4.5, -3.5, q) + 0.055, T = tX(s * mix(0.88, 1.68, q ** 0.8), z), e = new THREE.SphereGeometry(0.045, 16, 10); e.scale(1, 0.5, 1); const m = A(e, glow('#dcecff', 4)); m.position.copy(B(z, T)).addScaledVector(normal(z, T), 0.012); m.quaternion.setFromUnitVectors(V3(0, 1, 0), normal(z, T)); }
  }
  const tailZ = (x, y) => find((z) => y - B(z, tX(x, z)).y, 4.45, 4.7995); // station where the tail reaches height y
  const bar = (h, off, wide) => { const N = 96; return sheet((u, v) => { const x = (u * 2 - 1) * wide, y0 = Math.min(0.7, skinY(x, 4.55) - 0.1), y = y0 + (v - 0.5) * h * Math.sqrt(Math.max(0.05, 1 - Math.abs(u * 2 - 1) ** 6)), z = tailZ(x, y); const p = B(z, tX(x, z)); p.z += off; return p; }, N, 4); };
  A(bar(0.17, 0.012, 1.74), gloss); A(bar(0.07, 0.024, 1.7), glow('#ff1a16', 6)).name = 'tail bar';
  { const t = canvasTexture(1024, 96, (g) => { g.fillStyle = '#2a2d32'; g.font = '600 74px "Barlow Semi Condensed", Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'ROADSTER'].forEach((c, i) => g.fillText(c, 100 + i * 118, 50)); });
    const m = A(sheet((u, v) => { const x = (0.5 - u) * -1.15, y = 0.5 + (v - 0.5) * 0.11, z = tailZ(x, y), p = B(z, tX(x, z)); p.z += 0.014; return p; }, 24, 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, metalness: 0.6, roughness: 0.3, side: D })); m.castShadow = false; m.name = 'lettering'; }

  // glass deck behind the seats, shut lines, sill blades
  A(patch((u, v) => { const z = mix(2.32, 4.05, v), x = (u * 2 - 1) * mix(1.12, 0.78, v); return [z, tX(x || 1e-4, z)]; }, 40, 30, 0.01), new THREE.MeshPhysicalMaterial({ color: '#07090d', roughness: 0.05, clearcoat: 1, metalness: 0.2, side: D }));
  const seam = (pts, r = 0.0085) => { const k = new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.9 }); A(tube(pts.map(([z, T]) => B(z, T).addScaledVector(normal(z, T), -0.002)), r, pts.length * 4, 6), k); };
  const run = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  for (const s of [-1, 1]) {
    seam(run(16, (q) => { const z = mix(-1.55, -4.32, q); return [z, tX(s * mix(1.38, 0.72, q ** 1.4), z)]; }));
    seam(run(14, (q) => [mix(-0.92, -1.12, Math.sin(q * 2.2)), s * mix(Math.abs(tX(1.72, -0.92)), 0.94, q)])); seam(run(14, (q) => [mix(1.72, 1.5, q * q), s * mix(Math.abs(tX(1.76, 1.72)), 0.94, q)])); seam(run(16, (q) => [mix(-1.1, 1.5, q), s * 0.94]));
    A(patch((u, v) => [mix(-1.75, 1.88, u), s * mix(0.945, 0.998, v)], 40, 4, 0.02), gloss);
    const h = B(1.05, tY(0.34, 1.05)), hd = new RoundedBoxGeometry(0.03, 0.045, 0.46, 3, 0.014); A(hd, chrome).position.set(s * (h.x + 0.008), h.y, 1.05);
    // slim mirrors on stalks
    const m0 = B(-0.95, Math.abs(tX(1.78, -0.95))).multiply(V3(s, 1, 1)), m1 = V3(s * 2.32, 0.98, -0.88); A(tube([m0, V3(s * 2.05, 0.9, -0.93), m1], 0.028, 14, 8), gloss);
    const pod = new THREE.SphereGeometry(1, 28, 18); pod.scale(0.23, 0.115, 0.13); const pm = A(pod, paint); pm.position.copy(m1); pm.rotation.y = s * -0.16; const gl = new THREE.CircleGeometry(1, 28); gl.scale(0.185, 0.082, 1); gl.translate(0, 0, 0.118); A(gl, chrome, pm);
  }
  { // nose badge: a plain shield, no trademark
    const z = -4.3, T = 0, sh = new THREE.Shape(); sh.moveTo(-0.07, 0.08); sh.quadraticCurveTo(0, 0.1, 0.07, 0.08); sh.quadraticCurveTo(0.07, -0.05, 0, -0.1); sh.quadraticCurveTo(-0.07, -0.05, -0.07, 0.08); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }); const m = A(g, chrome); m.position.copy(B(z, T)); m.quaternion.setFromUnitVectors(V3(0, 0, 1), normal(z, 0.001)); }
  A(sheet((u, v) => { const T = u * 2 - 1, p = B(-4.8, T); return V3(p.x * 0.97, -0.62 - 0.03 * v, p.z - 0.09 + v * 0.26); }, 60, 2), paint); // splitter
  { const fins = []; for (const x of [-0.95, -0.57, -0.19, 0.19, 0.57, 0.95]) { const f = new RoundedBoxGeometry(0.035, 0.42, 0.62, 2, 0.012); f.rotateX(-0.42); f.translate(x, -0.36, 4.5); fins.push(f); } A(mergeGeometries(fins), satin); }

  // ---------------------------------------------------------------- cockpit
  const ck = new THREE.Group(); root.add(ck); { // tub, rubber lip
    const o = outline(96), rows = [o.map(([x, z]) => V3(x, skinY(x, z) - 0.006, z)), o.map(([x, z]) => V3(x * 0.975, 0.5, OPEN.z + (z - OPEN.z) * 0.98)), o.map(([x, z]) => V3(x * 0.95, 0.05, OPEN.z + (z - OPEN.z) * 0.96)), o.map(([x, z]) => V3(x * 0.92, -0.5, OPEN.z + (z - OPEN.z) * 0.94))];
    A(loft(rows.reverse(), { caps: false }), dark, ck); const fl = outline(64, 0.93), sh = new THREE.Shape(fl.map(([x, z]) => new THREE.Vector2(x, -z))), fg = new THREE.ShapeGeometry(sh); fg.rotateX(-Math.PI / 2); fg.translate(0, -0.49, 0); A(fg, dark, ck);
    A(tube(o.filter((_, i) => i % 2 === 0).map(([x, z]) => V3(x, skinY(x, z) + 0.004, z)), 0.036, 160, 10, true), satin, ck);
  }
  const SX = 0.8; // Singapore drives on the left, so the captain sits on the right
  for (const s of [-1, 1]) {
    const seat = new THREE.Group(); seat.position.set(s * SX, -0.12, 0.72); ck.add(seat); const R = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 5, r);
    A(R(1.12, 0.5, 1.2, 0.13).translate(0, 0.1, 0), hide, seat); const back = new THREE.Group(); back.position.set(0, 0.1, 0.62); back.rotation.x = 0.2; seat.add(back);
    const b = R(1.14, 1.2, 0.26, 0.12); b.translate(0, 0.55, 0); A(b, hide, back); const ins = R(0.62, 0.92, 0.06, 0.03); ins.translate(0, 0.55, -0.125); A(ins, dark, back);
    for (const k of [-1, 1]) { const c = new THREE.CapsuleGeometry(0.115, 0.78, 8, 18); c.translate(k * 0.47, 0.5, -0.11); A(c, hide, back); }
    const hr = R(0.6, 0.34, 0.22, 0.1); hr.translate(0, 1.31, -0.02); A(hr, hide, back); A(mergeGeometries([rod(V3(-0.13, 1.05, 0), V3(-0.13, 1.25, 0), 0.018), rod(V3(0.13, 1.05, 0), V3(0.13, 1.25, 0), 0.018)]), chrome, back);
    // fairing behind each seat
    const hump = []; for (let i = 0; i <= 14; i++) { const q = i / 14, z = 2.2 + q * 1.7, e = Math.sqrt(Math.max(0.0005, 1 - q ** 2.4)); hump.push(ring(V3(s * SX, skinY(s * SX, z) - 0.05, z), V3(1, 0, 0), V3(0, 1, 0), 0.46 * e + 0.004, 0.36 * e + 0.004, 28, 0.9)); } A(loft(hump), paint);
  }
  { const d = new RoundedBoxGeometry(3.02, 0.3, 0.56, 5, 0.13); d.translate(0, 0.56, -0.82); A(d, dark, ck); const tr = new RoundedBoxGeometry(2.8, 0.045, 0.04, 3, 0.018); tr.translate(0, 0.55, -0.535); A(tr, chrome, ck);
    const con = new RoundedBoxGeometry(0.34, 0.34, 1.7, 4, 0.08); con.translate(0, -0.1, 0.3); A(con, dark, ck);
    const scr = canvasTexture(384, 512, (g) => { g.fillStyle = '#061018'; g.fillRect(0, 0, 384, 512); g.strokeStyle = '#16405a'; g.lineWidth = 2; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 30 + i * 34); g.lineTo(384, 10 + i * 34); g.moveTo(i * 36, 0); g.lineTo(i * 30 + 20, 400); g.stroke(); } g.strokeStyle = '#ff8a2a'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(70, 390); g.lineTo(130, 270); g.lineTo(230, 240); g.lineTo(290, 90); g.stroke(); g.fillStyle = '#7fe3ff'; g.beginPath(); g.moveTo(130, 240); g.lineTo(150, 290); g.lineTo(130, 278); g.lineTo(110, 290); g.fill(); g.fillStyle = '#0d2230'; g.fillRect(0, 410, 384, 102); g.fillStyle = '#dff6ff'; g.font = '600 54px Helvetica, Arial'; g.fillText('88', 34, 482); g.font = '26px Helvetica, Arial'; g.fillText('HOVER', 120, 478); });
    const bz = new RoundedBoxGeometry(0.5, 0.66, 0.04, 3, 0.018), S = new THREE.Group(); S.position.set(0, 0.5, -0.42); S.rotation.x = -0.32; ck.add(S); A(bz, gloss, S); const pg = new THREE.PlaneGeometry(0.45, 0.6); pg.translate(0, 0, 0.022); A(pg, new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: scr, emissiveIntensity: 1.1, roughness: 0.2 }), S); }
  const helm = new THREE.Group(); helm.position.set(SX, 0.86, -0.14); helm.rotation.x = -0.35; ck.add(helm); // yoke
  A(tube([[-0.2, 0.17, 0], [-0.3, 0.14, 0], [-0.33, 0, 0], [-0.29, -0.14, 0], [-0.15, -0.19, 0], [0.15, -0.19, 0], [0.29, -0.14, 0], [0.33, 0, 0], [0.3, 0.14, 0], [0.2, 0.17, 0]], 0.04, 60, 12), satin, helm); { const c = new RoundedBoxGeometry(0.5, 0.15, 0.07, 4, 0.03); c.translate(0, -0.03, -0.02); A(c, satin, helm); } A(rod(V3(SX, 0.85, -0.16), V3(SX, 0.6, -0.62), 0.05, 0.07, 14), satin, ck);

  { // raked wraparound windscreen
    const base = (q) => { const a = q * 2 - 1, x = a * 1.66, z = -1.72 + 0.72 * Math.abs(a) ** 2.3; return V3(x, skinY(x, z), z); }, top = (q) => { const a = q * 2 - 1; return V3(a * 1.3, 1.5 - 0.09 * a * a, -0.62 + 0.3 * Math.abs(a) ** 2.3); };
    const at = (u, v) => { const p = base(u).lerp(top(u), v), b = Math.sin(v * Math.PI) * 0.055; p.z -= b; p.y += b * 0.7; return p; };
    const g = new THREE.Mesh(sheet(at, 48, 12), new THREE.MeshPhysicalMaterial({ color: '#c9dbe2', roughness: 0.02, transparent: true, opacity: 0.17, side: D, clearcoat: 1, depthWrite: false, envMapIntensity: 1.6 })); g.renderOrder = 3; ck.add(g);
    A(tube(run(24, (q) => at(q, 1)), 0.034, 60, 10), gloss, ck); for (const u of [0, 1]) A(tube(run(8, (q) => at(u, q)), 0.045, 20, 10), gloss, ck); A(tube(run(24, (q) => at(q, 0.005)), 0.02, 60, 8), satin, ck);
  }

  // ---------------------------------------------------------------- thrusters
  const jets = [], bell = (r) => new THREE.LatheGeometry([[0.62, 0.42], [0.66, 0.3], [0.6, 0.18], [0.7, 0.06], [0.88, -0.1], [1, -0.28], [0.95, -0.28], [0.82, -0.1], [0.6, 0.08], [0.2, 0.12], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x * r, y * r * 1.5)), 40);
  const burnt = new THREE.MeshStandardMaterial({ color: '#7d746f', metalness: 0.95, roughness: 0.34, side: D }), collar = new THREE.MeshStandardMaterial({ color: '#0a1020', emissive: '#3f86ff', emissiveIntensity: 1.5 });
  for (const [x, y, z, r, len, aft] of [[-1.42, -0.86, -1.62, 0.3, 3.9, 0], [1.42, -0.86, -1.62, 0.3, 3.9, 0], [-1.42, -0.86, 1.72, 0.32, 4.2, 0], [1.42, -0.86, 1.72, 0.32, 4.2, 0], [-1.38, -0.18, 4.66, 0.2, 3, 1], [1.38, -0.18, 4.66, 0.2, 3, 1]]) {
    const g = new THREE.Group(); g.position.set(x, y, z); if (aft) g.rotation.x = -Math.PI / 2; root.add(g); A(bell(r), burnt, g); const c = new THREE.TorusGeometry(r * 0.72, r * 0.07, 10, 36); c.rotateX(Math.PI / 2); c.translate(0, r * 0.42, 0); const cm = A(c, collar, g); cm.castShadow = false;
    const p = plume(r * (aft ? 0.8 : 0.95), len); p.group.position.y = -r * 0.1; g.add(p.group); jets.push({ g, p, aft });
  }
  const wash = new THREE.PointLight('#5a93ff', 0, 9, 1.7); wash.position.set(0, -1.7, 0); wash.name = 'wash'; root.add(wash);

  root.traverse((o) => o.layers.enable(1));
  let tilt = 0, steer = 0;
  return {
    id: 'roadster', root, helm, hot: jets.map((j) => j.g), wheels: wheels.map((w) => w.g), seat: { parent: ck, position: V3(SX, -0.11, 0.5), legs: 'hide' },
    update(t, dt, thr, roll = 0) {
      const k = 1 - Math.exp(-dt * 5); steer += (roll - steer) * k; tilt += (thr * 0.62 - tilt) * k;
      for (const w of wheels) { w.sp.rotation.x -= w.s * dt * (0.6 + thr * 5); if (w.front) w.g.rotation.y = (w.s < 0 ? Math.PI : 0) - steer * 0.3; }
      jets.forEach((j, i) => { const f = 0.94 + 0.06 * Math.sin(t * 31 + i * 2.1); if (j.aft) j.p.set(sstep(thr, 0.12, 0.9) * f, t); else { j.g.rotation.x = -tilt; j.g.rotation.z = steer * 0.16; j.p.set((0.58 + 0.42 * thr + 0.1 * steer * Math.sign(j.g.position.x) * -1) * f, t + i); } });
      collar.emissiveIntensity = 1.2 + 2.6 * thr; wash.intensity = 24 + 30 * thr; helm.rotation.z = -steer * 0.9;
    },
  };
}
