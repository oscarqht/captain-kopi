import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, tube, rod, mergeGeometries } from '../geo.js';
import { mix, sstep, gauss, curve, sheet, flip, canvasTexture, adder } from './common.js';

// ------------------------------------------------------------------ fruit surface
// s runs along the fruit (-1.24 stem tip, 0 saddle, 1 blossom end); f is the angle around it, 0 at the top.
const R = 4.7, SPAN = 0.72, CUT = 0.52, TAU = Math.PI * 2;
const rad = curve([[-1.24, 0.2], [-1.17, 0.165], [-1.06, 0.17], [-0.98, 0.25], [-0.87, 0.45], [-0.68, 0.68], [-0.36, 0.82], [0, 0.86], [0.34, 0.82], [0.6, 0.7], [0.82, 0.5], [0.94, 0.32], [0.985, 0.16], [1, 0.02]]);
const ang = (s) => s * SPAN, mid = (s) => V3(0, R - R * Math.cos(ang(s)), R * Math.sin(ang(s))), fwd = (s) => V3(0, Math.sin(ang(s)), Math.cos(ang(s)));
const out = (s, f) => { const a = ang(s); return V3(Math.sin(f), Math.cos(f) * Math.cos(a), -Math.cos(f) * Math.sin(a)); };
const ridge = (f) => 1 - 0.034 * Math.cos(5 * f) + 0.011 * Math.cos(10 * f);
const S = (s, f, off = 0, k = 1) => mid(s).addScaledVector(out(s, f), rad(s) * k * mix(1, ridge(f), k) + off);
const seal = (g, nu) => { const n = g.attributes.normal, a = V3(), b = V3(), m = nu + 1; for (let i = 0; i < n.count; i += m) { a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, i + nu)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(i + nu, a.x, a.y, a.z); } return g; };
/** Make a skin face away from the fruit's core. */
const outward = (g) => { const p = g.attributes.position, n = g.attributes.normal; let d = 0; for (let i = 0; i < p.count; i += 7) { const s = Math.atan2(p.getZ(i), R - p.getY(i)) / SPAN, c = mid(s); d += n.getX(i) * p.getX(i) + n.getY(i) * (p.getY(i) - c.y) + n.getZ(i) * (p.getZ(i) - c.z); } return d < 0 ? flip(g) : g; };

function peelTexture() { // x: around the fruit from the belly seam; y: stem (0) to blossom end (1)
  return canvasTexture(2048, 2048, (g, w, h) => {
    let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), at = (s) => ((s + 1.24) / 2.24) * h;
    const b = g.createLinearGradient(0, 0, 0, h); for (const [s, c] of [[-1.24, '#5a4422'], [-1.2, '#7d7a2c'], [-1.1, '#a3ad38'], [-0.96, '#c3c03a'], [-0.78, '#ecc92f'], [-0.4, '#fbcf2b'], [0.5, '#fccd29'], [0.85, '#f2bb27'], [0.97, '#a8792a'], [1, '#4c3519']]) b.addColorStop((s + 1.24) / 2.24, c); g.fillStyle = b; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5 + 0.5) % 1 * w; const k = g.createLinearGradient(x - 46, 0, x + 46, 0); k.addColorStop(0, 'rgba(150,120,20,0)'); k.addColorStop(0.5, 'rgba(150,115,20,.30)'); k.addColorStop(1, 'rgba(150,120,20,0)'); g.fillStyle = k; g.fillRect(x - 46, 0, 92, h); }
    g.lineCap = 'round'; for (let i = 0; i < 900; i++) { const x = r() * w, y = at(-0.9 + r() * 1.8), l = 10 + r() * 70; g.strokeStyle = r() > 0.5 ? 'rgba(255,236,130,.13)' : 'rgba(170,125,20,.10)'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + l); g.stroke(); }
    for (let i = 0; i < 640; i++) { const x = r() * w, s = -0.8 + 1.75 * r() ** 0.8, y = at(s), z = 1.4 + 6.5 * r() ** 4; g.fillStyle = `rgba(${92 + r() * 30},${52 + r() * 20},18,${0.35 + 0.45 * r()})`; g.beginPath(); g.ellipse(x, y, z * 0.8, z * 1.25, r() * 0.5, 0, 7); g.fill(); }
  }, { flipY: false, wrapS: THREE.RepeatWrapping });
}
const flesh = () => canvasTexture(512, 512, (g) => { g.fillStyle = '#fbeec6'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 150; i++) { const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 512; g.strokeStyle = i % 3 ? 'rgba(222,190,120,.20)' : 'rgba(255,255,240,.45)'; g.lineWidth = 1 + (i % 4); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, 170, x - 8, 340, x + 3, 512); g.stroke(); } }, { wrapS: THREE.RepeatWrapping, flipY: false });
const sticker = () => canvasTexture(512, 640, (g) => {
  g.fillStyle = '#f7f5ef'; g.beginPath(); g.ellipse(256, 320, 250, 314, 0, 0, 7); g.fill(); g.fillStyle = '#0b57c9'; g.beginPath(); g.ellipse(256, 320, 226, 288, 0, 0, 7); g.fill(); g.strokeStyle = '#f3c831'; g.lineWidth = 8; g.beginPath(); g.ellipse(256, 320, 204, 262, 0, 0, 7); g.stroke();
  g.fillStyle = '#f7f5ef'; g.textAlign = 'center'; g.font = '700 104px "Bowlby One", Impact, sans-serif'; g.fillText('KOPI', 256, 300); g.fillStyle = '#f3c831'; g.font = '700 72px "Bowlby One", Impact, sans-serif'; g.fillText('AIR', 256, 384); g.fillStyle = '#f7f5ef'; g.font = '600 40px Helvetica, Arial'; g.fillText('No. 4011', 256, 460);
  g.strokeStyle = '#f3c831'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.arc(256, 90, 92, 0.5, Math.PI - 0.5); g.stroke();
});

/** A saddled banana, half peeled: the peel becomes the tail. The stem points to -Z. */
export function createBanana() {
  const root = new THREE.Group(), A = adder(root), D = THREE.DoubleSide, map = peelTexture(), fl = flesh();
  const peel = new THREE.MeshPhysicalMaterial({ map, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.42, sheen: 0.25, sheenColor: '#fff2a0' }), pith = new THREE.MeshPhysicalMaterial({ map: fl, color: '#fff6da', roughness: 0.82, sheen: 0.4, sheenColor: '#ffffff', side: D }), fruit = new THREE.MeshPhysicalMaterial({ map: fl, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const leather = new THREE.MeshPhysicalMaterial({ color: '#7a3f1d', roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.35, side: D }), strap = new THREE.MeshStandardMaterial({ color: '#4a2512', roughness: 0.6, side: D }), brass = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.24 }), thread = new THREE.MeshStandardMaterial({ color: '#f2dcae', roughness: 0.7 }), rubber = new THREE.MeshStandardMaterial({ color: '#1d1b1c', roughness: 0.75 });
  const skin = (s0, s1, nu, nv, off, k = 1) => seal(outward(sheet((u, v) => S(mix(s0, s1, v), (u - 0.5) * TAU, off, k), nu, nv)), nu);
  const body = skin(-1.24, CUT, 120, 170, 0); { const u = body.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * ((CUT + 1.24) / 2.24)); }
  A(body, peel).name = 'peel';
  { const c = outward(sheet((u, v) => mid(-1.24).addScaledVector(out(-1.24, (u - 0.5) * TAU), rad(-1.24) * (1 - v)).addScaledVector(fwd(-1.24), 0.02 * v - 0.012 * Math.sin(v * 9)), 40, 8)); A(c, new THREE.MeshStandardMaterial({ color: '#4b361b', roughness: 0.95, side: D })); }
  { const f = skin(CUT - 0.1, 1, 96, 90, 0, 0.915), u = f.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 3); A(f, fruit).name = 'fruit'; const tip = new THREE.SphereGeometry(0.085, 20, 12); tip.scale(1, 1, 0.6); A(tip, new THREE.MeshStandardMaterial({ color: '#4a3016', roughness: 0.9 })).position.copy(mid(0.992)); }
  A(sheet((u, v) => S(CUT + 0.002, (u - 0.5) * TAU, -v * 0.085), 120, 2), pith); // cut lip

  // peel petals: V-tail above, keel petals below. They swim like a jellyfish bell: a quick squeeze, a slow bloom, and a wave running out to the tips.
  const NU = 26, NVV = 64, petals = []; for (const [f0, len, bend, k] of [[Math.PI * 0.25, 2.7, 1.12, 0], [-Math.PI * 0.25, 2.7, 1.12, 1], [Math.PI * 0.75, 2.05, 1.3, 2], [-Math.PI * 0.75, 2.05, 1.3, 3]]) {
    const T = fwd(CUT), E = out(CUT, f0), B = T.clone().cross(E).normalize(), side = out(CUT, f0 + 0.001).sub(E).normalize(), r0 = rad(CUT);
    const cols = Array.from({ length: NU + 1 }, (_, i) => { const q = (i / NU) * 2 - 1, f = q * Math.PI * 0.25; return { q, sin: Math.sin(f), drop: 1 - Math.cos(f), rib: ridge(f0 + f), pad: 0.075 * Math.max(0, 1 - q ** 4) }; });
    const rows = Array.from({ length: NVV + 1 }, (_, i) => { const v = i / NVV; return { v, a: bend * (1.18 * sstep(v, 0, 0.62) - 0.42 * sstep(v, 0.6, 1)), w: (1 + 0.16 * Math.sin(v * 2.6)) * Math.max(0.02, 1 - v ** 2.6) ** 0.62, free: sstep(v, 0, 0.5), end: Math.min(1, (1 - v) * 9) }; });
    /** Write both faces for swim phase ph; the root row never moves, so the peel stays joined to the skin. */
    const pose = (faces, ph, speed) => {
      let pt = 0, pe = 0; const lag = k < 2 ? 0 : 0.35;
      for (let i = 0; i <= NVV; i++) {
        const { v, a: a0, w: w0, free, end } = rows[i], x = ph - lag - 2.1 * v, squeeze = Math.sin(x + 0.6 * Math.sin(x));
        const a = a0 * (1 - 0.22 * speed) - free * (0.46 + 0.1 * speed) * squeeze + 0.34 * v * v * Math.sin(ph - lag - 4.4 * v), c = Math.cos(a), s = Math.sin(a), w = w0 * (1 - 0.1 * free * squeeze);
        if (i) { pt += (c * len) / NVV; pe += (s * len) / NVV; }
        for (let j = 0; j <= NU; j++) {
          const o = cols[j], frill = 0.075 * free * end * o.q * o.q * Math.sin(2 * ph - 11 * v + (o.q > 0 ? 0 : 1.3)), h = -r0 * o.drop * mix(1, 0.35, v) * w * (1 + 0.45 * free * squeeze) + r0 * (mix(o.rib, 1, free) - 1) + frill, sx = o.sin * r0 * w;
          for (let n = 0; n < 2; n++) { const H = h - (n ? o.pad * end : 0), t = pt - s * H, e = pe + c * H, P = faces[n], at = (i * (NU + 1) + j) * 3; P[at] = T.x * t + E.x * e + side.x * sx; P[at + 1] = T.y * t + E.y * e + side.y * sx; P[at + 2] = T.z * t + E.z * e + side.z * sx; }
        }
      }
    };
    const g = new THREE.Group(); g.position.copy(mid(CUT)).addScaledVector(E, r0); root.add(g);
    const o = sheet(() => V3(), NU, NVV), i = sheet(() => V3(), NU, NVV), faces = [o.attributes.position.array, i.attributes.position.array]; pose(faces, 0, 0); o.computeVertexNormals(); i.computeVertexNormals();
    { let d = 0; const n = o.attributes.normal; for (let j = 0; j < 27 * 6; j++) d += n.getX(j) * E.x + n.getY(j) * E.y + n.getZ(j) * E.z; if (d < 0) flip(o); else flip(i); }
    { const u = o.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, 0.5 + (f0 + (u.getX(j) * 2 - 1) * Math.PI * 0.25) / TAU, mix((CUT + 1.24) / 2.24, 0.985, u.getY(j) ** 1.2)); }
    const m = peel.clone(); m.side = D; for (const x of [o, i]) x.attributes.position.setUsage(THREE.DynamicDrawUsage), x.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const mo = A(o, m, g), mi = A(i, pith, g); mo.name = 'petal'; mo.frustumCulled = mi.frustumCulled = false; // the shape changes every frame
    petals.push({ g, B, k, swim(ph, speed) { pose(faces, ph, speed); for (const x of [o, i]) { x.attributes.position.needsUpdate = true; x.computeVertexNormals(); } } });
  }

  // saddle: padded seat with pommel and cantle, blanket, girth straps
  const pad = (s0, s1, f0, h, lift = () => 0) => sheet((u, v) => { const a = u * 2 - 1, b = v * 2 - 1, e = Math.max(0, 1 - a ** 8) * Math.max(0, 1 - b ** 8); return S(mix(s0, s1, v), a * f0 * (1 - 0.18 * b * b), 0.006 + (h + lift(b, a)) * e ** 0.5); }, 56, 56);
  A(outward(pad(-0.27, 0.3, 1.02, 0.03)), new THREE.MeshPhysicalMaterial({ color: '#0b57c9', roughness: 0.95, sheen: 1, sheenColor: '#7db1ff', side: D }));
  A(outward(pad(-0.21, 0.235, 0.72, 0.085, (b, a) => (0.17 * gauss(b - 0.8, 0.2) + 0.12 * gauss(b + 0.82, 0.16)) * (1 - 0.5 * a * a))), leather).name = 'saddle';
  for (const k of [0.93, 0.83]) { const p = []; for (let i = 0; i < 72; i++) { const t = (i / 72) * TAU, c = Math.cos(t), s = Math.sin(t), q = 1 / (Math.abs(c) ** 6 + Math.abs(s) ** 6) ** (1 / 6), a = c * q * 0.96, b = s * q * 0.96; p.push(k > 0.9 ? S(mix(-0.27, 0.3, (b + 1) / 2), a * 1.02 * (1 - 0.18 * b * b), 0.034) : S(mix(-0.21, 0.235, (b * 0.93 + 1) / 2), a * 0.93 * 0.72 * (1 - 0.18 * b * b), 0.006 + (0.085 + (0.17 * gauss(b * 0.93 - 0.8, 0.2) + 0.12 * gauss(b * 0.93 + 0.82, 0.16)) * (1 - 0.5 * a * a * 0.86)) * Math.sqrt(Math.max(0, 1 - (a * 0.93) ** 8) * Math.max(0, 1 - (b * 0.93) ** 8)))); } A(tube(p, 0.011, 260, 6, true), thread); }
  for (const s of [-0.17, 0.19]) { A(outward(sheet((u, v) => S(s + (v - 0.5) * 0.045, (u - 0.5) * TAU, 0.036 - 0.03 * (v * 2 - 1) ** 6), 120, 6)), strap); for (const x of [-1, 1]) { const f = x * 1.42, b = new THREE.TorusGeometry(0.085, 0.017, 10, 4); b.rotateZ(Math.PI / 4); const m = A(b, brass); m.position.copy(S(s, f, 0.05)); m.quaternion.setFromUnitVectors(V3(0, 0, 1), out(s, f)); } }

  // handlebar with a lamp, clamped to the neck
  const H = V3(0, 1.33, -0.7), foot = S(-0.32, 0, -0.03), helm = new THREE.Group(); helm.position.copy(H); root.add(helm); A(rod(foot, H, 0.05, 0.04, 16), brass); { const c = new THREE.CylinderGeometry(0.15, 0.19, 0.08, 28); const m = A(c, brass); m.position.copy(S(-0.32, 0, 0.03)); m.quaternion.setFromUnitVectors(V3(0, 1, 0), out(-0.32, 0)); }
  A(tube([[-0.52, 0.0, 0.17], [-0.36, 0.03, 0.04], [-0.18, 0.01, 0], [0, 0, 0], [0.18, 0.01, 0], [0.36, 0.03, 0.04], [0.52, 0, 0.17]], 0.03, 60, 12), brass, helm); for (const x of [-1, 1]) { A(rod(V3(x * 0.37, 0.03, 0.045), V3(x * 0.55, -0.005, 0.195), 0.05, 0.05, 16), rubber, helm); const k = new THREE.SphereGeometry(0.052, 16, 10); A(k, rubber, helm).position.set(x * 0.55, -0.005, 0.195); }
  { const c = new THREE.LatheGeometry([[0, 0.17], [0.07, 0.16], [0.125, 0.1], [0.15, 0], [0.165, -0.03], [0.15, -0.05]].map((p) => new THREE.Vector2(...p)), 32); c.rotateX(Math.PI / 2); const m = A(c, brass, helm); m.position.set(0, 0.02, -0.16); const l = new THREE.SphereGeometry(0.145, 28, 14, 0, TAU, 0, Math.PI / 2); l.scale(1, 0.4, 1); l.rotateX(-Math.PI / 2); A(l, new THREE.MeshStandardMaterial({ color: '#fff4d0', emissive: '#ffd98a', emissiveIntensity: 2.4, roughness: 0.15 }), helm).position.set(0, 0.02, -0.2); }
  for (const x of [-1, 1]) { const f = x * 1.72, w = 0.24, m = A(outward(sheet((u, v) => { const a = u * TAU, q = v; return S(-0.52 + Math.sin(a) * q * 0.085, f + Math.cos(a) * q * w * 1.05, 0.006); }, 48, 6)), new THREE.MeshPhysicalMaterial({ map: sticker(), roughness: 0.35, clearcoat: 0.6, side: D })); const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) { const a = u.getX(i) * TAU, q = u.getY(i); u.setXY(i, 0.5 + 0.5 * q * Math.sin(a) * -x, 0.5 + 0.5 * q * Math.cos(a) * -x); } m.castShadow = false; }

  root.traverse((o) => o.layers.enable(1)); let ph = 0, k0 = 0, steer = 0; const seatY = S(0.02, 0, 0.09).y;
  return {
    id: 'banana', root, helm, seat: { parent: root, position: V3(0, seatY - 0.52, 0.06), legs: 'astride' },
    /** Swim phase in radians: one pulse every 2 pi. */
    get beat() { return ph; },
    update(t, dt, thr, roll = 0) {
      const k = 1 - Math.exp(-dt * 5); k0 += (thr - k0) * k; steer += (roll - steer) * k; ph += dt * (2.6 + 4.4 * k0);
      for (const p of petals) { p.g.quaternion.setFromAxisAngle(p.B, (p.k % 2 ? -1 : 1) * steer * 0.16); p.swim(ph, k0); }
      helm.rotation.y = -steer * 0.4;
    },
  };
}
