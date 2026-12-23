import * as THREE from 'three';
import { V3, tube, rod, mergeGeometries } from '../geo.js';
import { clamp, mix, sstep, gauss, canvasTexture, adder } from './common.js';

const W = 4.1, LEN = 6.4, NU = 56, NV = 88, SEAT_Z = 0.35, HALF = 0.035;
const C = { field: '#2d1b69', deep: '#1c1048', red: '#9c1b34', gold: '#e2ac3f', pale: '#f4dfae', teal: '#1f8f97', rose: '#d8576a' };

/** One quarter of the rug is drawn from the centre outward, then mirrored, the way a loom card works. */
function rugCanvas() {
  const w = 768, h = 1184, q = document.createElement('canvas'); q.width = w; q.height = h; const g = q.getContext('2d'); g.lineCap = g.lineJoin = 'round';
  const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const flower = (x, y, r, n, a, b, c) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; disc(x + Math.cos(t) * r * 0.62, y + Math.sin(t) * r * 0.62, r * 0.4, a); } disc(x, y, r * 0.5, b); disc(x, y, r * 0.22, c); };
  const curl = (x, y, r, turn, dir, wd = 5) => { g.strokeStyle = C.gold; g.lineWidth = wd; g.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, a = turn + dir * k * 8.2, rr = r * (1 - k * 0.86); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); for (const k of [0.12, 0.3, 0.48]) { const a = turn + dir * k * 8.2, rr = r * (1 - k * 0.86); g.save(); g.translate(x + Math.cos(a) * rr * 1.13, y + Math.sin(a) * rr * 1.13); g.rotate(a + 0.7 * dir); g.fillStyle = k === 0.3 ? C.rose : C.teal; g.beginPath(); g.ellipse(0, 0, r * 0.17, r * 0.075, 0, 0, 7); g.fill(); g.restore(); } };
  const lobes = (rx, ry, n, d, c, edge) => { g.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * Math.PI * 2, k = 1 - d + d * Math.abs(Math.cos(a * n / 2)) ** 0.7; const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.fillStyle = c; g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = 9; g.stroke(); } };
  const f = g.createRadialGradient(0, 0, 60, 0, 0, 1100); f.addColorStop(0, '#41278c'); f.addColorStop(1, C.field); g.fillStyle = f; g.fillRect(0, 0, w, h);
  // arabesques across the field
  curl(420, 150, 92, 2.6, 1); curl(250, 520, 104, 1.2, -1); curl(452, 420, 88, 4.1, 1); curl(120, 700, 84, 0.4, 1); curl(385, 700, 78, 5.2, -1);
  g.strokeStyle = C.gold; g.lineWidth = 5; g.beginPath(); g.moveTo(352, 210); g.bezierCurveTo(300, 330, 330, 380, 385, 470); g.moveTo(330, 470); g.bezierCurveTo(330, 590, 240, 610, 190, 670); g.stroke();
  for (const [x, y, r] of [[330, 330, 30], [520, 290, 24], [60, 560, 26], [330, 610, 26], [240, 800, 24], [510, 570, 22]]) flower(x, y, r, 8, C.rose, C.pale, C.red);
  // scalloped corner spandrel
  g.save(); g.translate(w - 148, h - 148); lobes(330, 430, 16, 0.12, C.red, C.gold); lobes(262, 350, 16, 0.1, C.deep, C.pale); curl(-120, -150, 78, 0.3, 1, 5); flower(-66, -52, 34, 8, C.gold, C.red, C.pale); g.restore();
  // centre medallion with pendant
  g.fillStyle = C.gold; g.beginPath(); g.ellipse(0, 452, 44, 84, 0, 0, 7); g.fill(); g.fillStyle = C.teal; g.beginPath(); g.ellipse(0, 452, 30, 64, 0, 0, 7); g.fill(); flower(0, 452, 20, 6, C.pale, C.red, C.gold);
  lobes(318, 380, 16, 0.15, C.red, C.gold); lobes(256, 306, 16, 0.13, C.deep, C.pale); for (let i = 0; i < 5; i++) { const a = 0.16 + i * 0.315; flower(Math.cos(a) * 196, Math.sin(a) * 236, 27, 7, C.gold, C.rose, C.pale); }
  lobes(150, 182, 8, 0.2, C.teal, C.gold); lobes(96, 116, 8, 0.24, C.pale, C.red); lobes(50, 60, 8, 0.2, C.red, C.gold);
  // borders, inside out
  const band = (d, t, c) => { g.fillStyle = c; g.fillRect(w - d, 0, t, h - d + t); g.fillRect(0, h - d, w - d + t, t); };
  band(150, 10, C.gold); band(140, 20, C.teal); band(120, 7, C.gold); band(113, 80, C.red); band(33, 7, C.gold); band(26, 26, C.deep);
  const along = (n, len, fn) => { for (let i = 0; i < n; i++) fn((i + 0.5) * (len / n), i); };
  const vine = (len, n, at) => { g.strokeStyle = C.gold; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 200; i++) { const s = (i / 200) * len, [x, y] = at(s, Math.cos((s / len) * n * Math.PI) * 21); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); };
  vine(h - 73, 10, (s, o) => [w - 73 + o, s]); vine(w - 73, 6, (s, o) => [s, h - 73 + o]);
  along(10, h - 73, (s, i) => flower(w - 73, s, 25, 8, i % 2 ? C.pale : C.gold, C.deep, C.rose)); along(6, w - 73, (s, i) => flower(s, h - 73, 25, 8, i % 2 ? C.pale : C.gold, C.deep, C.rose)); flower(w - 73, h - 73, 34, 8, C.gold, C.teal, C.pale);
  along(44, h - 130, (s) => disc(w - 130, s, 5, C.pale)); along(26, w - 130, (s) => disc(s, h - 130, 5, C.pale));

  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const k = c.getContext('2d', { willReadFrequently: true });
  for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { k.setTransform(a, 0, 0, b, w, h); k.drawImage(q, 0, 0); } k.setTransform(1, 0, 0, 1, 0, 0);
  // abrash: hand-dyed wool drifts in shade from row to row
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let y = 0; y < h * 2; y += 6) { k.fillStyle = rnd() > 0.5 ? `rgba(255,235,200,${rnd() * 0.05})` : `rgba(10,0,30,${rnd() * 0.09})`; k.fillRect(0, y, w * 2, 6); }
  const m = document.createElement('canvas'); m.width = w * 2; m.height = h * 2; const mk = m.getContext('2d'), I = k.getImageData(0, 0, w * 2, h * 2), d = I.data;
  for (let i = 0; i < d.length; i += 4) { const gold = clamp((d[i] - d[i + 2] - 90) / 50, 0, 1) * clamp((d[i + 1] - 120) / 40, 0, 1); d[i] = 255; d[i + 1] = 240 - 145 * gold; d[i + 2] = 190 * gold; } mk.putImageData(I, 0, 0);
  return [c, m];
}
const knots = () => canvasTexture(64, 64, (g) => { g.fillStyle = '#333'; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (const s of [-1, 1]) { g.save(); g.translate(x * 16 + 8 + s * 3.6, y * 16 + 8); g.rotate(s * 0.45); const r = g.createRadialGradient(0, 0, 0, 0, 0, 7); r.addColorStop(0, '#fff'); r.addColorStop(1, '#444'); g.fillStyle = r; g.beginPath(); g.ellipse(0, 0, 3.4, 7, 0, 0, 7); g.fill(); g.restore(); } }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace });

const dyn = (n, idx, uv) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const a = new THREE.BufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 5.5); return g; };

/** A hand-knotted rug that ripples through the air. The front hem points to -Z. */
export function createCarpet() {
  const root = new THREE.Group(), A = adder(root), D = THREE.DoubleSide;
  const [cv, mv] = rugCanvas(), map = new THREE.CanvasTexture(cv), mr = new THREE.CanvasTexture(mv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = mr.anisotropy = 12;
  const bump = knots(); bump.repeat.set(46, 72);
  const pile = new THREE.MeshPhysicalMaterial({ map, metalnessMap: mr, roughnessMap: mr, metalness: 1, roughness: 1, bumpMap: bump, bumpScale: 1.1, sheen: 0.45, sheenRoughness: 0.5, sheenColor: '#8d6bff' });
  const back = new THREE.MeshStandardMaterial({ map, color: '#b7a58c', roughness: 0.95, bumpMap: bump, bumpScale: 0.6 });
  const gold = new THREE.MeshPhysicalMaterial({ color: '#dca437', metalness: 0.62, roughness: 0.38, sheen: 0.5, sheenColor: '#ffe3a0', side: D }), silk = new THREE.MeshPhysicalMaterial({ color: '#f0c865', metalness: 0.25, roughness: 0.55, sheen: 0.8, sheenColor: '#fff0c4', side: D });

  // the moving sheet: rest-space grid, solved on the CPU so fringe, tassels, cushion and rider all follow it
  const m = NU + 1, N = m * (NV + 1), P = new Float32Array(N * 3), Q = new Float32Array(N * 3); let ph = 0, amp = 0.15, steer = 0, thrust = 0, heavy = 0;
  const shape = (x, z, o, i) => {
    const q = z / (LEN / 2), e = (x / (W / 2)) ** 2, near = gauss(Math.hypot(x * 0.85, z - SEAT_Z), 1.35), curl = Math.max(0, (-q - 0.56) / 0.44), tail = Math.max(0, (q - 0.45) / 0.55), loose = 1 - 0.88 * near;
    let y = 0.7 * curl ** 2 * (1 - 0.25 * e) - 0.1 * tail - 0.12 * e * (1 - curl) - 0.05 * near;
    y += amp * loose * (0.3 + 0.95 * sstep(q, -0.8, 1)) * Math.sin(1.85 * z - ph) + amp * 0.62 * e * loose * Math.sin(1.45 * z - ph * 0.92 + Math.sign(x) * 0.7 + 1.2);
    y += 0.022 * loose * Math.sin(4.3 * z + 2.1 * x - ph * 1.7) + steer * x * 0.13 * -q;
    o[i] = x * (1 - 0.035 * tail - 0.02 * Math.sin(1.85 * z - ph) * loose); o[i + 1] = y; o[i + 2] = z + 0.34 * curl ** 2.4;
  };
  const solve = () => {
    for (let j = 0, i = 0; j <= NV; j++) for (let k = 0; k <= NU; k++, i += 3) shape((k / NU - 0.5) * W, (j / NV - 0.5) * LEN, P, i);
    for (let j = 0; j <= NV; j++) for (let k = 0; k <= NU; k++) {
      const a = (j * m + Math.max(0, k - 1)) * 3, b = (j * m + Math.min(NU, k + 1)) * 3, c = (Math.max(0, j - 1) * m + k) * 3, d = (Math.min(NV, j + 1) * m + k) * 3, i = (j * m + k) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const l = Math.hypot(nx, ny, nz) || 1; Q[i] = nx / l; Q[i + 1] = ny / l; Q[i + 2] = nz / l;
    }
  };
  const uv = [], up = [], dn = []; for (let j = 0; j <= NV; j++) for (let k = 0; k <= NU; k++) uv.push(k / NU, j / NV);
  for (let j = 0; j < NV; j++) for (let k = 0; k < NU; k++) { const a = j * m + k, b = a + 1, c = a + m, d = c + 1; up.push(a, c, b, b, c, d); dn.push(a, b, c, b, d, c); }
  const top = dyn(N, up, uv), und = dyn(N, dn, uv); A(top, pile).name = 'rug'; A(und, back);

  // whipped edge: a cord that follows the hem
  const hem = []; for (let k = 0; k < NU; k++) hem.push(k); for (let j = 0; j < NV; j++) hem.push(j * m + NU); for (let k = NU; k > 0; k--) hem.push(NV * m + k); for (let j = NV; j > 0; j--) hem.push(j * m);
  const HN = hem.length, HR = 8, hi = []; for (let i = 0; i < HN; i++) for (let r = 0; r < HR; r++) { const a = i * HR + r, b = i * HR + ((r + 1) % HR), c = ((i + 1) % HN) * HR + r, d = ((i + 1) % HN) * HR + ((r + 1) % HR); hi.push(a, c, b, b, c, d); }
  const cord = dyn(HN * HR, hi); A(cord, gold).name = 'hem';

  // knotted fringe along both short ends
  const FN = 92, FS = 6, FR = 4, fi = []; for (let i = 0; i < FN * 2; i++) for (let s = 0; s < FS - 1; s++) for (let r = 0; r < FR; r++) { const a = (i * FS + s) * FR + r, b = (i * FS + s) * FR + ((r + 1) % FR); fi.push(a, a + FR, b, b, a + FR, b + FR); }
  const fringe = dyn(FN * 2 * FS * FR, fi); A(fringe, silk).name = 'fringe'; const wob = Float32Array.from({ length: FN * 2 }, (_, i) => (Math.sin(i * 12.9898) * 43758.5453) % 1);

  // corner tassels
  const skirt = []; for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.2832, r = i % 2 ? 0.105 : 0.075, k = 0.94 + 0.12 * Math.abs(wob[i]); skirt.push(tube([V3(Math.cos(a) * r * 0.55, -0.23, Math.sin(a) * r * 0.55), V3(Math.cos(a) * r * 1.12, -0.42, Math.sin(a) * r * 1.12), V3(Math.cos(a) * r * 1.2, -0.72 * k, Math.sin(a) * r * 1.2)], 0.014, 7, 5)); }
  const skirtG = mergeGeometries(skirt), knob = new THREE.LatheGeometry([[0, 0.02], [0.03, 0.01], [0.035, -0.03], [0.085, -0.07], [0.1, -0.13], [0.07, -0.19], [0.078, -0.21], [0.078, -0.25], [0.06, -0.27], [0, -0.27]].map((p) => new THREE.Vector2(...p)), 24);
  const tassels = [0, NU, NV * m, NV * m + NU].map((i, n) => { const g = new THREE.Group(); root.add(g); g.scale.setScalar(1.15); A(knob, gold, g); A(skirtG, silk, g); return { g, i, n }; });

  // cushion under the captain
  const saddle = new THREE.Group(); root.add(saddle); {
    const se = (v, e) => Math.sign(v) * Math.abs(v) ** e, R = 0.86, H = 0.17, pos = [], u2 = [], ix = [], a = 72, b = 28;
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = (i / a) * 6.2832, p = (j / b - 0.5) * Math.PI, c = Math.cos(p) ** 0.75, r = 1 / (Math.abs(Math.cos(t)) ** 3.2 + Math.abs(Math.sin(t)) ** 3.2) ** (1 / 3.2), k = 1 + 0.05 * Math.cos(4 * t - Math.PI); pos.push(Math.cos(t) * r * c * R * k, H + se(Math.sin(p), 0.85) * H * (1 - 0.22 * gauss(c, 0.35) * (p > 0 ? 1 : 0)), Math.sin(t) * r * c * R * k); u2.push(i / a, j / b); }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = j * (a + 1) + i, q = p + a + 1; ix.push(p, q, p + 1, p + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); g.setIndex(ix); g.computeVertexNormals();
    A(g, new THREE.MeshPhysicalMaterial({ color: '#a3203c', roughness: 0.72, sheen: 1, sheenRoughness: 0.4, sheenColor: '#ff8f9c', side: D }), saddle);
    const pipe = []; for (let i = 0; i < 64; i++) { const t = (i / 64) * 6.2832, r = 1 / (Math.abs(Math.cos(t)) ** 3.2 + Math.abs(Math.sin(t)) ** 3.2) ** (1 / 3.2), k = 1 + 0.05 * Math.cos(4 * t - Math.PI); pipe.push(V3(Math.cos(t) * r * R * k, H, Math.sin(t) * r * R * k)); } A(tube(pipe, 0.03, 160, 8, true), gold, saddle);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const t = new THREE.Group(); t.position.set(x * 0.73, H, z * 0.73); t.rotation.set(z * -0.9, 0, x * 0.9); t.scale.setScalar(0.6); saddle.add(t); A(knob, gold, t); A(skirtG, silk, t); }
  }

  const q = V3(), n = V3(), t1 = V3(), t2 = V3(), Y = V3(0, 1, 0), QQ = new THREE.Quaternion();
  const write = (thr) => {
    solve(); const tp = top.attributes.position.array, tn = top.attributes.normal.array, up2 = und.attributes.position.array, un = und.attributes.normal.array;
    for (let i = 0; i < N * 3; i++) { tp[i] = P[i] + Q[i] * HALF; tn[i] = Q[i]; up2[i] = P[i] - Q[i] * HALF; un[i] = -Q[i]; }
    const cp = cord.attributes.position.array, cn = cord.attributes.normal.array;
    for (let i = 0; i < HN; i++) {
      const a = hem[(i + HN - 1) % HN] * 3, b = hem[(i + 1) % HN] * 3, c = hem[i] * 3; t1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); n.set(Q[c], Q[c + 1], Q[c + 2]); t2.crossVectors(n, t1).normalize();
      for (let r = 0; r < HR; r++) { const w = (r / HR) * 6.2832, x = Math.cos(w), y = Math.sin(w), o = (i * HR + r) * 3; for (let k = 0; k < 3; k++) { const v = t2.getComponent(k) * x + n.getComponent(k) * y; cn[o + k] = v; cp[o + k] = P[c + k] + v * 0.062; } }
    }
    const fp = fringe.attributes.position.array, fn = fringe.attributes.normal.array;
    for (let i = 0; i < FN * 2; i++) {
      const rear = i >= FN, u = ((i % FN) + 0.5) / FN * NU, k0 = Math.floor(u), f = u - k0, row = rear ? NV : 0, a = (row * m + k0) * 3, b = a + 3, inn = (rear ? -m : m) * 3; q.set(mix(P[a], P[b], f), mix(P[a + 1], P[b + 1], f), mix(P[a + 2], P[b + 2], f)); t1.set(q.x - mix(P[a + inn], P[b + inn], f), q.y - mix(P[a + inn + 1], P[b + inn + 1], f), q.z - mix(P[a + inn + 2], P[b + inn + 2], f)).normalize(); const len = 0.44 + 0.05 * wob[i];
      for (let s = 0; s < FS; s++) { const v = s / (FS - 1), v2 = v * v, sw = 0.055 * v * Math.sin(ph * 1.6 + i * 0.35 - v * 2.4), x = q.x + t1.x * len * v + 0.03 * v * wob[i] + sw * 0.4, y = q.y + t1.y * len * v - (0.2 - 0.12 * thr) * v2 + sw, z = q.z + t1.z * len * v + (rear ? 0.05 : 0.34) * thr * v2, r = s === 1 ? 0.027 : 0.016 + 0.007 * v;
        for (let e = 0; e < FR; e++) { const w = (e / FR) * 6.2832, cx = Math.cos(w), cy = Math.sin(w), o = ((i * FS + s) * FR + e) * 3; fn[o] = cx; fn[o + 1] = cy; fn[o + 2] = 0; fp[o] = x + cx * r; fp[o + 1] = y + cy * r; fp[o + 2] = z; } }
    }
    for (const g of [top, und, cord, fringe]) g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    for (const { g, i, n: k } of tassels) { g.position.set(P[i * 3], P[i * 3 + 1] - 0.03, P[i * 3 + 2]); g.rotation.set(-(0.18 + 0.95 * thr) + 0.16 * Math.sin(ph * 1.1 + k * 1.7), 0, 0.14 * Math.sin(ph * 0.8 + k * 2.1) + steer * 0.3); }
    const c = (Math.round((SEAT_Z / LEN + 0.5) * NV) * m + NU / 2) * 3; saddle.position.set(P[c], P[c + 1] + HALF - 0.02, P[c + 2]); n.set(Q[c], Q[c + 1], Q[c + 2]); saddle.quaternion.slerpQuaternions(QQ.identity(), t2.set(0, 0, 0) && new THREE.Quaternion().setFromUnitVectors(Y, n), 0.8);
  };
  write(0); root.traverse((o) => o.layers.enable(1));
  return {
    id: 'carpet', root, seat: { parent: saddle, position: V3(0, -0.26, 0.04), legs: 'forward', arms: 'balance' },
    /** Ripple phase in radians: one crest passes the rider every 2 pi. */
    get beat() { return ph; },
    /** load 0..1: soaked or snowed-on wool ripples lower and slower. */
    update(t, dt, thr, roll = 0, load = 0) { const k = 1 - Math.exp(-dt * 4); heavy += (load - heavy) * k; thrust += (thr - thrust) * k; steer += (roll - steer) * k; ph += dt * (2.5 + 6.2 * thrust) * (1 - 0.2 * heavy); amp = (0.18 + 0.1 * thrust) * (1 - 0.3 * heavy); write(thrust); },
  };
}
