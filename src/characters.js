import * as THREE from 'three';
import { V3, loft, ring, tube, rod, mergeGeometries } from './geo.js';
import { HEAD, bareFace, dotEye, felt, fur, puppet, stitches } from './captain.js';

// The rest of the crew. src/crew.js lists who can fly; the showroom sets them side by side.
// Head, body and limb sizes are the captain's (see src/captain.js), so the four compare like for like.
const TAU = Math.PI * 2, X = V3(1, 0, 0), Z = V3(0, 0, 1), BACK = V3(0, 0, -1);
const { smoothstep: smooth, lerp } = THREE.MathUtils;
const C = { white: '#f7f5ef', cream: '#f3e9d2', navy: '#0c2350', skin: '#fcc8a9', ear: '#ec9c80', nose: '#f0937f', mouth: '#7a1c26', tongue: '#ef6f78', gold: '#e8bb42', red: '#e2343a', darkRed: '#a81f2a', black: '#1a1c26', brown: '#94552f', umber: '#4a2a1c', leather: '#7a4526', hairRed: '#ea4043', bow: '#ee78c4', bowDark: '#d2509f', ink: '#16244f', band: '#2773bf', collar: '#4ea0e3', pale: '#b3daf8', ginger: '#f7a823' };

const add = (parent, geometry, material) => { const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const ball = (rx, ry, rz, x = 0, y = 0, z = 0, s = 32) => { const g = new THREE.SphereGeometry(1, s, Math.round(s * 0.7)); g.scale(rx, ry, rz); g.translate(x, y, z); return g; };
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const loop = (n, f) => times(n, (i) => f((i / n) * TAU));
const bump = (x, at, width) => Math.exp(-(((x - at) / width) ** 2));
const brass = () => new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.55, roughness: 0.32 });
const cloth = (color, o) => felt(color, { side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.35, 0.35), ...o });
/** Smooth velour for skin: the looped pile the clothes use reads as spots on a face. */
const velour = (color, o = {}) => felt(color, { normalMap: null, roughness: 0.88, ...o });

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Combed strands running the length of a lock. */
let combed = null;
function hairFelt(color) {
  combed ??= canvas(512, 4, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 4); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(70,20,10,${0.05 + r() * 0.17})`; g.fillRect(r() * 512, 0, 1 + r() * 5, 4); }
  });
  return velour(color, { map: combed });
}

/** A sheet of cloth from f(u, v), both running 0 to 1. */
function sheet(f, nu, nv) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** A chunky lock of hair: swells in the middle, tapers to a soft point. `up` sets which way its thin side faces. */
function lock(pts, r, { tip = 0.2, root = 0.75, flat = 0.75, up, n = 22, seg = 16 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p)))), f = up ? null : c.computeFrenetFrames(n);
  return loft(times(n + 1, (i) => {
    const t = i / n, w = r * (t < 0.4 ? root + (1 - root) * Math.sin((t / 0.4) * Math.PI / 2) : tip + (1 - tip) * Math.cos(((t - 0.4) / 0.6) * Math.PI / 2)), T = c.getTangentAt(t);
    const a = up ? V3().crossVectors(T, up).normalize() : f.normals[i], b = up ? V3().crossVectors(a, T).normalize() : f.binormals[i];
    return ring(c.getPointAt(t), a, b, w, w * flat, seg);
  }));
}

// ------------------------------------------------ body surface: angle 0 is the front, positive toward the character's left
const TORSO = [[0.55, 0.50], [0.58, 0.565], [0.68, 0.575], [0.85, 0.55], [1.02, 0.52], [1.18, 0.475], [1.3, 0.40], [1.4, 0.27]];
const COAT = [[0.42, 0.665], [0.55, 0.645], [0.70, 0.612], [0.85, 0.585], [1.02, 0.55], [1.18, 0.505], [1.3, 0.43], [1.41, 0.30]];
function girth(prof, y) {
  const n = prof.length - 1; let i = 0; while (i < n - 1 && y > prof[i + 1][0]) i++;
  const p = (k) => prof[Math.max(0, Math.min(n, k))], t = THREE.MathUtils.clamp((y - prof[i][0]) / (prof[i + 1][0] - prof[i][0]), 0, 1), slope = (k) => (p(k + 1)[1] - p(k - 1)[1]) / (p(k + 1)[0] - p(k - 1)[0]), h = p(i + 1)[0] - p(i)[0];
  return (2 * t ** 3 - 3 * t * t + 1) * p(i)[1] + (t ** 3 - 2 * t * t + t) * h * slope(i) + (3 * t * t - 2 * t ** 3) * p(i + 1)[1] + (t ** 3 - t * t) * h * slope(i + 1);
}
const on = (prof, a, y, lift = 0) => { const r = girth(prof, y) + lift; return V3(Math.sin(a) * r, y, Math.cos(a) * r * 0.84); };
const torso = (prof) => { const lo = prof[0][0], hi = prof[prof.length - 1][0]; return loft(times(27, (i) => { const y = lerp(lo, hi, i / 26); return loop(72, (a) => on(prof, a, y)); }), { caps: false }); };
/** A brass or cloth button sitting flat on the body. */
function button(prof, a, y, lift, r = 0.04) { const g = new THREE.SphereGeometry(1, 20, 14); g.scale(r, r, r * 0.42); g.rotateY(a); const p = on(prof, a, y, lift); g.translate(p.x, p.y, p.z); return g; }

// ------------------------------------------------ face surface
const onFace = (x, y, lift = 0) => { const z = HEAD.z * Math.sqrt(Math.max(0, 1 - (x / HEAD.x) ** 2 - (y / HEAD.y) ** 2)); return V3(x, y, z).addScaledVector(V3(x / HEAD.x ** 2, y / HEAD.y ** 2, z / HEAD.z ** 2).normalize(), lift); };
/** A padded patch sewn to the face. outline(angle) gives its edge as [x, y]. */
function patch(outline, height, lift = 0) {
  const pts = loop(56, outline), cx = pts.reduce((s, p) => s + p[0], 0) / 56, cy = pts.reduce((s, p) => s + p[1], 0) / 56;
  return sheet((u, v) => { const q = Math.sin(v * Math.PI / 2), [x, y] = outline(u * TAU); return onFace(cx + (x - cx) * q, cy + (y - cy) * q, lift + height * Math.sqrt(Math.max(0, 1 - q * q)) - (v === 1 ? 0.004 : 0)); }, 56, 12);
}
/** An open smile lying on the curve of the face: lip seam, tongue and, if asked, a row of teeth. */
function smile(face, y, w, depth, teeth) {
  const head = new THREE.Group(); head.userData.y = y; face.add(head);
  const lift = depth * 0.42, edge = (k, top, low) => (a) => { const x = Math.cos(a) * w * k, s = Math.sin(a); return [x, y + lift * (x / w) ** 2 + (s > 0 ? top * s : low * s)]; }, side = { side: THREE.DoubleSide };
  add(head, patch(edge(1, 0.012, depth), 0.004, 0.004), velour(C.mouth, side));
  add(head, patch((a) => [Math.cos(a) * w * 0.56, y - depth * 0.66 + Math.sin(a) * depth * (Math.sin(a) > 0 ? 0.34 : 0.27)], 0.012, 0.007), velour(C.tongue, side));
  if (teeth) add(head, patch(edge(0.88, 0.004, depth * 0.3), 0.012, 0.008), velour('#fffdf6', side));
  add(head, tube(loop(48, (a) => onFace(...edge(1, 0.012, depth)(a), 0.006)), 0.0095, 120, 8, true), velour('#8e2a2c')); return head;
}

/** Hair as one puffy shell. open(x, y) is below zero where the face shows; drop(x, y, z) hangs it lower; top is where a bald crown starts. */
function mane(head, color, open, { puff = 0.19, low = 0.09, drop = () => 0, len = 0.04, top = 9 } = {}) {
  const g = new THREE.SphereGeometry(1, 168, 116), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (z > 0 ? smooth(open(x * HEAD.x, y * HEAD.y), -0.012, 0.05) : 1) * (1 - smooth(y * HEAD.y, top - 0.05, top + 0.05)), l = smooth(-y * HEAD.y, 0.05, 0.5), wave = 0.016 * Math.sin(Math.atan2(x, z) * 13 + y * 2.5) * smooth(1 - Math.abs(y), 0, 0.4);
    const r = 0.9 + k * (0.03 + puff + low * l + wave); p.setXYZ(i, x * HEAD.x * r, y * HEAD.y * r - drop(x, y, z) * k, z * HEAD.z * r);
  }
  g.computeVertexNormals(); return fur(add(head, bareFace(g), hairFelt(color)), { len, layers: 12, density: 62, wind: 0.5 });
}
const locks = (parent, list, color, len = 0.022) => fur(add(parent, mergeGeometries(list), hairFelt(color)), { len, layers: 8, density: 78, wind: 0.4 });

/** Skin in any tone. Pale sheen turns dark cloth ashy, so other tones glow in their own colour. */
const glow = (tone) => new THREE.Color(tone).lerp(new THREE.Color('#ffb98a'), 0.35).multiplyScalar(0.4), skinCloth = (tone) => (tone === C.skin ? velour(tone) : velour(tone, { sheenColor: glow(tone) }));
/**
 * Shared plush: legs, shoes, mitten arms, head and face. Faces +Z, feet at the origin, about 3 units tall.
 * tone, ear, blush: skin colours. bare: how far down a short sleeve reaches, 0 for none. socks: shorts with socks this colour, or 'none' for bare shins.
 */
function plush({ trousers, shoes, sole, welt, sleeve, socks, eye = [0.205, 0.07], tone = C.skin, ear = C.ear, blush = '240,98,96', bare }) {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body); body.add(head); head.position.y = 1.92;
  const skin = skinCloth(tone), shoe = felt(shoes), breeches = felt(trousers), legs = new THREE.Group(); legs.userData.hips = []; body.add(legs);
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(), leg = new THREE.Group(); hip.position.set(s * 0.235, 0.64, 0); leg.position.copy(hip.position).negate(); hip.add(leg); legs.add(hip); legs.userData.hips.push(hip); // each side turns at the hip to sit
    const cut = (ys, rs) => loft(ys.map((y, i) => ring(V3(s * 0.235, y, 0), X, BACK, rs[i], rs[i], 32)));
    if (socks) { add(leg, cut([0.12, 0.3, 0.52], [0.185, 0.19, 0.195]), skin); if (socks !== 'none') add(leg, cut([0.14, 0.24, 0.33, 0.37, 0.40, 0.41], [0.2, 0.208, 0.21, 0.222, 0.218, 0.195]), felt(socks)); add(leg, cut([0.44, 0.45, 0.48, 0.6, 0.72], [0.215, 0.245, 0.252, 0.245, 0.24]), breeches); }
    else add(leg, cut([0.12, 0.3, 0.5, 0.72], [0.2, 0.215, 0.23, 0.24]), breeches);
    fur(add(leg, ball(0.27, 0.165, 0.36, s * 0.26, 0.16, 0.09, 40), shoe), { len: 0.018, layers: 7, density: 84, wind: 0 });
    add(leg, loft([[0, 0.262, 0.35], [0.012, 0.28, 0.372], [0.055, 0.284, 0.377], [0.07, 0.27, 0.36]].map(([y, a, b]) => ring(V3(s * 0.26, y, 0.09), X, BACK, a, b, 48))), felt(sole));
    leg.add(stitches(times(13, (i) => { const a = (i / 12) * Math.PI; return V3(s * 0.26 + Math.cos(a) * 0.285, 0.1, 0.09 + Math.sin(a) * 0.372); }), welt, 18, 0.008));
  }
  const arms = [1, -1].map((s) => {
    const g = new THREE.Group(); g.position.set(s * 0.40, 1.24, 0); body.add(g);
    const limb = (rows, material) => add(g, loft(rows.map(([y, r]) => ring(V3(0, y, 0), X, BACK, r, r, 32)).reverse()), material);
    if (bare === undefined) limb([[0.075, 0.07], [0.05, 0.135], [-0.02, 0.178], [-0.12, 0.19], [-0.26, 0.19], [-0.42, 0.205], [-0.52, 0.2]], felt(sleeve));
    else { limb([[0.07, 0.065], [0.045, 0.13], [-0.02, 0.17], [-0.12, 0.176], [-0.3, 0.166], [-0.5, 0.158], [-0.68, 0.14]], skin); if (bare) limb([[0.08, 0.075], [0.055, 0.145], [-0.02, 0.19], [-0.12, 0.207], [bare, 0.226], [bare - 0.012, 0.216], [bare + 0.02, 0.17]], felt(sleeve)); }
    add(g, ball(0.155, 0.175, 0.15, 0, -0.72, 0.01), skin); add(g, lock([[-s * 0.07, -0.6, 0.06], [-s * 0.14, -0.66, 0.09], [-s * 0.165, -0.75, 0.1]], 0.062, { tip: 0.75, flat: 1 }), skin);
    for (const x of [-0.045, 0.045]) g.add(stitches([V3(x, -0.79, 0.142), V3(x * 1.05, -0.835, 0.118), V3(x * 1.1, -0.87, 0.075)], ear, 4, 0.006)); return g;
  });

  legs.userData.arms = [arms[1], arms[0]]; // right then left, as the vehicles pose them

  // head, with the blush dyed into the cloth so it has no edge
  add(head, ball(HEAD.x, HEAD.y, HEAD.z, 0, 0, 0, 72), velour('#ffffff', { sheenColor: tone === C.skin ? new THREE.Color('#ffd9c4').multiplyScalar(0.45) : glow(tone), map: canvas(1024, 512, (g) => {
    g.fillStyle = tone; g.fillRect(0, 0, 1024, 512);
    for (const s of [-1, 1]) { const x = 256 + s * 104, y = 279, b = g.createRadialGradient(x, y, 4, x, y, 46); b.addColorStop(0, `rgba(${blush},.78)`); b.addColorStop(0.45, `rgba(${blush},.5)`); b.addColorStop(1, `rgba(${blush},0)`); g.fillStyle = b; g.fillRect(x - 50, y - 50, 100, 100); }
  }) }));
  const eyes = [];
  for (const s of [-1, 1]) {
    add(head, ball(0.135, 0.17, 0.1, s * 0.665, 0, 0.02, 32), skin); add(head, ball(0.072, 0.105, 0.05, s * 0.70, 0, 0.083, 24), velour(ear));
    const e = new THREE.Group(), at = onFace(s * eye[0], eye[1]); e.position.copy(at); e.quaternion.setFromUnitVectors(Z, V3(at.x / HEAD.x ** 2, at.y / HEAD.y ** 2, at.z / HEAD.z ** 2).normalize()); e.add(dotEye()); head.add(e); eyes.push(e);
  }
  return { root, body, head, legs, leg: (s) => legs.userData.hips[s < 0 ? 0 : 1].children[0], arms, eyes, skin };
}
/** Brows follow the face, thick at the nose end. Points are [x, y] for the character's left side. */
function brows(head, pts, r, color) { return fur(add(head, mergeGeometries([-1, 1].map((s) => lock(pts.map(([x, y]) => onFace(s * x, y, r * 0.35)), r, { root: 0.8, tip: 0.35, flat: 0.8 }))), velour(color)), { len: 0.016, layers: 7, density: 80, wind: 0.2 }); }
const cuffs = (arms, rows, color, trims) => { for (const g of arms) { fur(add(g, loft(rows.map(([y, r]) => ring(V3(0, y, 0), X, BACK, r, r, 40))), felt(color)), { len: 0.012, layers: 5, density: 88, wind: 0.1 }); for (const [y, r, w, c] of trims) add(g, tube(loop(24, (a) => V3(Math.cos(a) * r, y, Math.sin(a) * r)), w, 64, 10, true), felt(c)); } };

// ------------------------------------------------ sailor suit
function sailorTop(body, { collar, trim, knot, hem }) {
  add(body, torso(TORSO), cloth(C.white));
  add(body, sheet((u, v) => { const y = lerp(1.0, 1.39, v); return on(TORSO, lerp(-1, 1, u) * 0.62 * v, y, 0.012); }, 20, 12), velour(C.skin, { side: THREE.DoubleSide }));
  body.add(stitches(times(6, (i) => on(TORSO, 0, lerp(0.66, 0.86, i / 5), 0.006)), '#9fb6d6', 7, 0.007));
  add(body, tube(loop(48, (a) => on(TORSO, a, 0.61, -0.005)), 0.04, 96, 12, true), felt(hem)); add(body, ball(0.5, 0.1, 0.42, 0, 0.58, 0), felt(hem));
  // collar: two lapels running up from the knot, a square flap behind
  const inner = (a) => lerp(1.0, 1.385, smooth(Math.abs(a), 0.02, 0.72)), outer = (a) => { const b = Math.abs(a); return b < 2.1 ? lerp(0.965, 1.13, smooth(b, 0.02, 1.5)) : lerp(1.13, 0.9, smooth(b, 2.1, 2.26)); };
  const at = (u, v, lift) => { const a = lerp(-Math.PI, Math.PI, u); return on(TORSO, a, lerp(outer(a), inner(a), v), lift); };
  add(body, sheet((u, v) => at(u, v, 0.03 + 0.012 * Math.sin(v * Math.PI)), 180, 10), cloth(collar));
  const line = (v, lift) => times(180, (i) => at(i / 180, v, lift));
  add(body, tube(line(0, 0.028), 0.015, 420, 8, true), felt(collar)); add(body, tube(line(0.2, 0.042), 0.0115, 420, 8, true), felt(trim));
  // neckerchief
  const k = felt(knot);
  for (const s of [-1, 1]) {
    fur(add(body, lock([V3(s * 0.02, 0.985, 0.485), V3(s * 0.1, 0.9, 0.52), V3(s * 0.13, 0.79, 0.52), V3(s * 0.17, 0.7, 0.5)], 0.075, { tip: 0.7, flat: 0.32, up: Z }), k), { len: 0.01, layers: 5, density: 90, wind: 0 });
    fur(add(body, loft([[0.02, 0.035, 0.03], [0.07, 0.07, 0.045], [0.14, 0.088, 0.05], [0.19, 0.075, 0.042], [0.215, 0.03, 0.02]].map(([x, h, d]) => ring(V3(s * x, 1.0 + x * 0.12, 0.5 - x * 0.2), V3(0, 1, 0), Z, h, d, 24))), k), { len: 0.01, layers: 5, density: 90, wind: 0 });
  }
  fur(add(body, ball(0.055, 0.062, 0.05, 0, 0.995, 0.52, 24), k), { len: 0.01, layers: 5, density: 90, wind: 0 });
}
const swoop = (n, r, y, rise, out, depth = 0.935) => loop(n, (a) => { const f = Math.max(0, Math.sin(a)); return V3(Math.cos(a) * r, y + rise * f ** 1.5, Math.sin(a) * r * depth + out * f); });
/** A soft hat crown turned from a profile, with quilted seams. shape(point, y) can slouch it. */
function crown(hat, profile, material, seam, shape = (p) => p, seams = 8) {
  const at = (a, y, r) => shape(V3(Math.cos(a) * r, y, Math.sin(a) * r * 0.93)), c = new THREE.CatmullRomCurve3(profile.map(([y, r]) => V3(r, y, 0))), n = 26, rows = times(n + 1, (i) => c.getPointAt(i / n));
  fur(add(hat, loft(rows.map((q) => loop(80, (a) => { const puff = 1 + 0.014 * Math.cos(a * seams); return at(a, q.y, q.x * puff); })), { caps: false }), material), { len: 0.02, layers: 8, density: 74, wind: 0.3 });
  for (let k = 0; k < seams; k++) hat.add(stitches(times(12, (i) => { const q = c.getPointAt(lerp(0.2, 0.93, i / 11)), a = ((k + 0.5) / seams) * TAU; return at(a, q.y + 0.008, q.x + 0.012); }), seam, 20, 0.0075));
}

// ------------------------------------------------ the pirate
function pirate() {
  const o = plush({ trousers: C.umber, shoes: C.black, sole: C.leather, welt: C.gold, sleeve: C.red }), { body, head } = o, gold = brass(), red = felt(C.red), black = felt(C.black), leather = felt(C.leather, { roughness: 0.7 });
  for (const s of [-1, 1]) { // folded boot tops
    fur(add(o.leg(s), loft([[0.2, 0.222], [0.34, 0.238], [0.36, 0.272], [0.45, 0.285], [0.47, 0.262]].map(([y, r]) => ring(V3(s * 0.235, y, 0), X, BACK, r, r, 36))), black), { len: 0.012, layers: 5, density: 88, wind: 0 });
    const q = times(4, (i) => V3(s * 0.26 + [-1, 1, 1, -1][i] * 0.062, 0.288 + [1, 1, -1, -1][i] * 0.02, 0.265 - [1, 1, -1, -1][i] * 0.05)); add(o.leg(s), mergeGeometries(q.map((p, i) => rod(p, q[(i + 1) % 4], 0.014, 0.014, 10)).concat(q.map((p) => ball(0.014, 0.014, 0.014, p.x, p.y, p.z, 10)))), gold);
  }
  // white shirt, leather strap and belt
  add(body, torso([[0.50, 0.50], ...TORSO.slice(1)]), cloth(C.white));
  body.add(stitches(times(6, (i) => on(TORSO, 0, lerp(0.92, 1.2, i / 5), 0.006)), '#b9ab94', 8, 0.007));
  const band = (f, half, thick) => sheet((u, v) => { const [a, y, l] = f(u), w = Math.cos(v * TAU) * half, d = Math.sin(v * TAU) * thick; return on(TORSO, a, y + w, l + d); }, 64, 14);
  add(body, band((u) => [lerp(0.62, -0.62, u), lerp(1.27, 0.84, u), 0.02], 0.052, 0.016), leather);
  for (const d of [-0.036, 0.036]) body.add(stitches(times(9, (i) => on(TORSO, lerp(0.55, -0.55, i / 8), lerp(1.245, 0.865, i / 8) + d, 0.038)), C.gold, 16, 0.006));
  // the coat hangs open over it, edged in gold cord
  const gap = (y) => lerp(0.60, 0.34, smooth(y, 0.42, 0.8)) + 0.10 * smooth(y, 0.8, 1.1) - 0.16 * smooth(y, 1.15, 1.41), hem = (a) => 0.42 + 0.03 * smooth(Math.abs(a), 0.5, 1.4);
  add(body, sheet((u, v) => { const y0 = lerp(0.42, 1.41, v), a = lerp(gap(y0), TAU - gap(y0), u), b = Math.PI - Math.abs(a - Math.PI), y = lerp(hem(b), 1.41, v), fold = 0.018 * Math.cos(a * 9) * smooth(0.85 - y, 0, 0.4); return on(COAT, a, y, fold); }, 110, 30), cloth(C.red));
  const skirt = times(73, (i) => { const a = lerp(gap(0.42), TAU - gap(0.42), i / 72); return on(COAT, a, hem(Math.PI - Math.abs(a - Math.PI)), 0.004 + 0.018 * Math.cos(a * 9)); }); add(body, tube(skirt, 0.02, 160, 10), felt(C.gold));
  for (const s of [-1, 1]) {
    add(body, tube(times(16, (i) => { const y = lerp(0.42, 1.40, i / 15); return on(COAT, s * gap(y), y, 0.006 + (i ? 0 : 0.014)); }), 0.024, 80, 10), felt(C.gold));
    // turned-back lapel
    fur(add(body, sheet((u, v) => { const y = lerp(0.9, 1.36, v), w = 0.34 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.75)) ** 0.8; return on(COAT, s * (gap(y) + 0.02 + u * w), y - 0.05 * u, 0.016 + 0.02 * Math.sin(u * Math.PI)); }, 14, 20), cloth(C.darkRed)), { len: 0.01, layers: 5, density: 90, wind: 0 });
    add(body, mergeGeometries([0.72, 0.6, 0.5].map((y) => button(COAT, s * (gap(y) + 0.13), y, 0.02))), gold);
    // pocket flap
    add(body, sheet((u, v) => on(COAT, s * lerp(0.95, 1.42, u), lerp(0.70, 0.585 - 0.02 * Math.sin(u * Math.PI), v), 0.022 + 0.012 * Math.sin(v * Math.PI)), 16, 8), cloth(C.darkRed)); body.add(stitches(times(7, (i) => on(COAT, s * lerp(0.98, 1.39, i / 6), 0.605 - 0.016 * Math.sin((i / 6) * Math.PI), 0.036)), C.gold, 11, 0.007));
  }
  add(body, band((u) => [lerp(-0.60, 0.60, u), 0.79, 0.034], 0.062, 0.026), leather);
  { const q = times(4, (i) => on(TORSO, [-1, 1, 1, -1][i] * 0.165, 0.79 + [1, 1, -1, -1][i] * 0.078, 0.072)); add(body, mergeGeometries([...q.map((p, i) => rod(p, q[(i + 1) % 4], 0.021, 0.021, 12)), ...q.map((p) => ball(0.021, 0.021, 0.021, p.x, p.y, p.z, 12)), rod(on(TORSO, 0, 0.79, 0.078), on(TORSO, 0.165, 0.79, 0.078), 0.012, 0.012, 10)]), gold); }
  cuffs(o.arms, [[-0.61, 0.215], [-0.6, 0.236], [-0.4, 0.262], [-0.375, 0.24]], C.darkRed, [[-0.385, 0.258, 0.018, C.gold], [-0.6, 0.232, 0.016, C.gold]]);
  o.arms.forEach((g, i) => add(g, mergeGeometries([-0.45, -0.54].map((y) => ball(0.026, 0.026, 0.016, (i ? -1 : 1) * 0.06, y, 0.25, 16))), gold));

  // face: heavy dark brows, a broad grin, a full brown beard
  o.brow = brows(head, [[0.085, 0.185], [0.17, 0.235], [0.27, 0.27], [0.355, 0.235]], 0.05, C.black);
  o.mouth = smile(head, -0.165, 0.168, 0.15, true); add(head, ball(0.082, 0.066, 0.06, 0, -0.035, 0.552, 28), velour(C.nose));
  mane(head, C.brown, (x, y) => Math.max(Math.abs(x) - 0.45 + 0.1 * Math.max(0, -y), -0.355 + 0.022 * Math.cos(x * 15) - y), { puff: 0.15, low: 0.11, drop: (x, y) => 0.05 * smooth(-y, 0.1, 0.9) });
  const beard = [], hair = [];
  for (const [x, y, r] of [[0, -0.86, 0.13], [0.17, -0.80, 0.125], [-0.17, -0.80, 0.125], [0.33, -0.68, 0.12], [-0.33, -0.68, 0.12]]) beard.push(lock([[x * 0.85, -0.43, 0.42], [x, -0.58, 0.47], [x * 1.02, y + 0.08, 0.42], [x * 0.9 + 0.02, y, 0.46]], r));
  for (const s of [-1, 1]) {
    beard.push(lock([[s * 0.5, -0.05, 0.3], [s * 0.53, -0.28, 0.33], [s * 0.47, -0.5, 0.34], [s * 0.5, -0.63, 0.37]], 0.115));
    hair.push(lock([[s * 0.60, 0.25, 0.02], [s * 0.76, -0.08, 0.05], [s * 0.74, -0.4, 0.08], [s * 0.85, -0.58, 0.12], [s * 0.94, -0.55, 0.14]], 0.15), lock([[s * 0.55, 0.15, -0.16], [s * 0.73, -0.22, -0.16], [s * 0.67, -0.56, -0.12], [s * 0.78, -0.74, -0.08]], 0.17), lock([[s * 0.32, 0.1, -0.42], [s * 0.44, -0.35, -0.46], [s * 0.4, -0.78, -0.42]], 0.19));
  }
  hair.push(lock([[0, 0.1, -0.5], [0, -0.35, -0.56], [0.03, -0.82, -0.5]], 0.2)); locks(head, beard, C.brown); locks(head, hair, C.brown);

  const hat = new THREE.Group(); hat.position.set(0, 0.39, -0.01); hat.rotation.x = -0.12; head.add(hat);
  // red bandana, knotted behind his right ear
  fur(add(hat, mergeGeometries([tube(swoop(48, 0.70, -0.055, 0.075, 0.045), 0.068, 110, 14, true), tube(swoop(48, 0.695, -0.135, 0.085, 0.045), 0.05, 110, 14, true)]), red), { len: 0.012, layers: 5, density: 88, wind: 0.1 });
  add(hat, tube(swoop(48, 0.752, -0.098, 0.08, 0.045), 0.008, 120, 6, true), felt(C.darkRed));
  fur(add(hat, mergeGeometries([ball(0.09, 0.08, 0.075, -0.52, -0.12, -0.52, 24), lock([[-0.54, -0.13, -0.54], [-0.68, -0.26, -0.62], [-0.7, -0.44, -0.64], [-0.8, -0.58, -0.62]], 0.1, { tip: 0.6, flat: 0.3 }), lock([[-0.5, -0.14, -0.56], [-0.52, -0.32, -0.7], [-0.46, -0.5, -0.72], [-0.5, -0.66, -0.76]], 0.09, { tip: 0.6, flat: 0.3 })]), red), { len: 0.012, layers: 5, density: 88, wind: 0.4 });
  // tricorn: low crown, brim folded up into two front peaks and a point over each ear
  crown(hat, [[0, 0.63], [0.12, 0.655], [0.26, 0.62], [0.38, 0.52], [0.46, 0.34], [0.49, 0.14], [0.492, 0.02]], black, '#4b5063');
  const rim = (q, t, inset) => { const b = Math.abs(q), point = bump(b, 1.45, 0.3), h = 0.45 + 0.14 * bump(b, 0.58, 0.27) - 0.15 * point + 0.12 * smooth(b, 2.1, 3.1), r = 0.70 + t * (0.07 + 0.34 * point) + 0.045 * Math.sin(t * Math.PI) - inset; return V3(Math.sin(q) * r, -0.02 + t * h, Math.cos(q) * r * 0.94); };
  const turn = (f, n = 120) => times(n, (j) => f(-Math.PI + (j / n) * TAU));
  fur(add(hat, loft([...[0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.98].map((t) => turn((q) => rim(q, t, 0))), turn((q) => rim(q, 1.02, 0.035)), ...[0.98, 0.75, 0.5, 0.25, 0.05].map((t) => turn((q) => rim(q, t, 0.07)))], { caps: false }), black), { len: 0.014, layers: 6, density: 84, wind: 0.1 });
  fur(add(hat, tube(turn((q) => rim(q, 1.015, 0.034)), 0.034, 260, 12, true), felt(C.cream)), { len: 0.01, layers: 5, density: 92, wind: 0 });
  hat.add(stitches(times(121, (j) => { const q = -Math.PI + (j / 120) * TAU; return rim(q, 0.84, -0.016); }), C.gold, 84, 0.0085));
  { // skull and crossbones badge
    const g = new THREE.Group(); g.position.set(0, 0.215, 0.762); g.rotation.x = 0.16; g.scale.setScalar(1.12); hat.add(g); const bone = [];
    for (const s of [-1, 1]) { const a = V3(-0.15 * s, -0.075, -0.012), b = V3(0.15 * s, 0.045, -0.012); bone.push(rod(a, b, 0.016, 0.016, 12)); for (const [p, k] of [[a, -1], [b, 1]]) bone.push(ball(0.023, 0.023, 0.02, p.x + 0.004 * k * s, p.y + 0.018, p.z, 14), ball(0.023, 0.023, 0.02, p.x + 0.014 * k * s, p.y - 0.014, p.z, 14)); }
    add(g, mergeGeometries([...bone, ball(0.086, 0.078, 0.04, 0, 0.045, 0.005), ball(0.05, 0.036, 0.032, 0, -0.03, 0.008, 24)]), velour(C.cream));
    add(g, mergeGeometries([ball(0.023, 0.026, 0.012, -0.033, 0.038, 0.039, 16), ball(0.023, 0.026, 0.012, 0.033, 0.038, 0.039, 16), ball(0.009, 0.012, 0.008, 0, 0.004, 0.041, 10), ...[-0.018, 0, 0.018].map((x) => rod(V3(x, -0.022, 0.038), V3(x, -0.052, 0.034), 0.0042, 0.0042, 6))]), velour(C.black));
  }
  { // ostrich plume: a cord spine with a barb of felt every step along both sides
    const c = new THREE.CatmullRomCurve3([[0.44, 0.16, 0.36], [0.54, 0.46, 0.33], [0.70, 0.74, 0.16], [0.90, 0.85, -0.10], [1.05, 0.72, -0.34]].map((p) => V3(...p))), out = V3(0.45, 0.35, 0.82).normalize(), barbs = [], N = 30;
    for (let i = 0; i < N; i++) { const t = 0.12 + (i / (N - 1)) * 0.88, p = c.getPointAt(t), T = c.getTangentAt(t), S = V3().crossVectors(T, out).normalize(), L = 0.27 * Math.sin(Math.PI * (0.16 + 0.72 * t)) ** 0.7 * (1 + 0.12 * Math.sin(i * 2.4)); for (const s of [-1, 1]) barbs.push(lock([p.clone(), p.clone().addScaledVector(S, s * L * 0.45).addScaledVector(T, L * 0.3).addScaledVector(out, 0.03), p.clone().addScaledVector(S, s * L * 0.85).addScaledVector(T, L * 0.72), p.clone().addScaledVector(S, s * L).addScaledVector(T, L * 1.05).addScaledVector(out, -0.05)], 0.043, { up: out, flat: 0.42, tip: 0.3, n: 10, seg: 10 })); }
    fur(add(hat, mergeGeometries(barbs), velour('#fffdf8')), { len: 0.014, layers: 5, density: 88, wind: 0.8 }); add(hat, tube(times(12, (i) => c.getPointAt(i / 11).addScaledVector(out, 0.03)), 0.015, 48, 8), velour('#e9dcc0'));
  }
  return o;
}

// ------------------------------------------------ the sailor girl
function sailorGirl() {
  const o = plush({ trousers: C.ink, shoes: C.ink, sole: C.white, welt: C.pale, socks: C.white, sleeve: C.white, eye: [0.195, 0.075] }), { body, head } = o, ink = felt(C.ink);
  sailorTop(body, { collar: C.collar, trim: '#ffffff', knot: C.band, hem: C.ink });
  cuffs(o.arms, [[-0.61, 0.2], [-0.6, 0.222], [-0.47, 0.226], [-0.45, 0.2]], C.collar, [[-0.535, 0.236, 0.012, '#ffffff']]);
  for (const s of [-1, 1]) { add(o.leg(s), tube(times(9, (i) => { const a = lerp(-0.1, Math.PI + 0.1, i / 8); return V3(s * 0.26 + Math.cos(a) * 0.235, 0.2 + Math.sin(a) * 0.115, 0.2 - Math.sin(a) * 0.03); }), 0.026, 36, 10), ink); add(o.leg(s), ball(0.028, 0.028, 0.018, s * 0.46, 0.245, 0.225, 16), brass()); }
  { // pleated skirt with a pale stripe
    const rows = [[0.74, 0.56, 0], [0.68, 0.592, 0.3], [0.58, 0.64, 0.7], [0.48, 0.69, 1], [0.425, 0.712, 1.1], [0.41, 0.69, 1.1], [0.5, 0.62, 0.7]], pleat = (a, r, k) => { const w = ((a * 18) / TAU) % 1, q = r + 0.04 * k * (w < 0.75 ? w / 0.75 : (1 - w) / 0.25) - 0.02 * k; return [Math.cos(a) * q, Math.sin(a) * q * 0.86]; };
    add(body, loft(rows.map(([y, r, k]) => loop(216, (a) => { const [x, z] = pleat(a, r, k); return V3(x, y, z); })), { caps: false }), cloth(C.ink));
    add(body, tube(loop(216, (a) => { const [x, z] = pleat(a, 0.7, 1.05); return V3(x * 1.012, 0.468, z * 1.012); }), 0.011, 432, 6, true), felt(C.pale));
  }
  o.mouth = smile(head, -0.175, 0.125, 0.125, false); add(head, ball(0.05, 0.043, 0.042, 0, -0.055, 0.55, 24), velour('#e8584f')); o.brow = brows(head, [[0.10, 0.262], [0.19, 0.305], [0.29, 0.285]], 0.026, C.darkRed);

  // red hair: a swept fringe, a full wave each side that flicks out at the shoulder
  mane(head, C.hairRed, (x, y) => Math.max(Math.abs(x) - 0.47, y - 0.32), { puff: 0.15, low: 0.08, len: 0.03, drop: (x, y, z) => (z < 0.2 ? 0.12 * smooth(-y, 0, 0.9) : 0) });
  const hair = [];
  for (const s of [-1, 1]) hair.push(
    lock([[s * 0.44, 0.38, 0.33], [s * 0.60, 0.14, 0.36], [s * 0.63, -0.16, 0.34], [s * 0.60, -0.42, 0.34], [s * 0.72, -0.60, 0.36], [s * 0.86, -0.56, 0.36]], 0.13),
    lock([[s * 0.55, 0.32, 0.14], [s * 0.78, 0.02, 0.18], [s * 0.82, -0.28, 0.2], [s * 0.78, -0.50, 0.22], [s * 0.92, -0.68, 0.22], [s * 1.05, -0.58, 0.2]], 0.17),
    lock([[s * 0.58, 0.25, -0.08], [s * 0.84, -0.1, -0.05], [s * 0.86, -0.45, 0], [s * 0.80, -0.70, 0.04], [s * 0.95, -0.86, 0.04]], 0.185),
    lock([[s * 0.48, 0.15, -0.28], [s * 0.70, -0.25, -0.3], [s * 0.66, -0.65, -0.24], [s * 0.76, -0.90, -0.2]], 0.2),
    lock([[s * 0.24, 0.1, -0.45], [s * 0.36, -0.35, -0.5], [s * 0.32, -0.78, -0.42], [s * 0.4, -0.96, -0.4]], 0.2));
  hair.push(lock([[0, 0.1, -0.5], [0, -0.35, -0.56], [0.02, -0.85, -0.46]], 0.2)); locks(head, hair, C.hairRed);
  const sweep = (pts) => pts.map(([x, y, l = 0.05]) => onFace(x, y, l));
  locks(head, [
    lock(sweep([[0.12, 0.47], [-0.02, 0.40, 0.08], [-0.2, 0.31, 0.08], [-0.37, 0.18, 0.06], [-0.47, 0.02, 0.06]]), 0.095, { flat: 0.6 }), lock(sweep([[-0.1, 0.47], [-0.27, 0.38, 0.07], [-0.42, 0.24, 0.07], [-0.5, 0.08, 0.07]]), 0.1, { flat: 0.65 }),
    lock(sweep([[0.1, 0.47], [0.06, 0.40, 0.09], [-0.05, 0.31, 0.09], [-0.13, 0.215, 0.05]]), 0.075, { flat: 0.6 }), lock(sweep([[0.08, 0.47], [0.22, 0.39, 0.08], [0.37, 0.26, 0.07], [0.475, 0.06, 0.06]]), 0.1, { flat: 0.6 }), lock(sweep([[0.26, 0.45], [0.4, 0.33, 0.07], [0.5, 0.14, 0.07]]), 0.1, { flat: 0.65 }),
  ], C.hairRed, 0.016);

  // slouchy navy cap with a two-blue band
  const hat = new THREE.Group(); hat.position.set(0, 0.40, -0.02); hat.rotation.set(-0.12, 0, -0.05); head.add(hat);
  crown(hat, [[0, 0.66], [0.06, 0.715], [0.15, 0.81], [0.25, 0.865], [0.35, 0.855], [0.45, 0.775], [0.54, 0.62], [0.595, 0.42], [0.625, 0.2], [0.63, 0.02]], ink, '#6f86c4', (p) => { p.y -= 0.12 * p.x * (p.y / 0.6); p.x -= 0.05 * p.y; return p; });
  fur(add(hat, ball(0.06, 0.045, 0.06, -0.03, 0.645, 0, 20), felt(C.band)), { len: 0.012, layers: 5, density: 88, wind: 0 });
  fur(add(hat, tube(swoop(48, 0.71, 0.005, 0.085, 0.045), 0.08, 110, 16, true), felt(C.band)), { len: 0.012, layers: 6, density: 86, wind: 0.1 });
  add(hat, tube(swoop(48, 0.785, 0.045, 0.085, 0.045), 0.018, 130, 10, true), felt(C.collar)); add(hat, tube(swoop(48, 0.787, -0.03, 0.085, 0.045), 0.018, 130, 10, true), felt(C.collar));
  { // the pink bow, on her left like the drawing
    const bow = new THREE.Group(); bow.position.set(0.52, 0.36, 0.64); bow.rotation.set(-0.2, 0.6, -0.25); bow.scale.setScalar(0.88); hat.add(bow); const pink = felt(C.bow), deep = velour(C.bowDark), pile = { len: 0.014, layers: 6, density: 82, wind: 0.2 };
    for (const s of [-1, 1]) {
      fur(add(bow, loft([[0.02, 0.055, 0.05], [0.09, 0.105, 0.08], [0.18, 0.165, 0.105], [0.28, 0.205, 0.115], [0.37, 0.2, 0.1], [0.43, 0.15, 0.07], [0.455, 0.06, 0.03]].map(([x, h, d]) => ring(V3(s * x, 0.05 * (x / 0.4), 0.02), V3(0, 1, 0), Z, h, d, 36))), pink), pile);
      for (const [y0, y1, l] of [[0.035, 0.09, 0.3], [0, 0.015, 0.25], [-0.03, -0.055, 0.21]]) add(bow, lock([[s * 0.07, y0, 0.088], [s * l * 0.6, (y0 + y1) / 2 + 0.02, 0.128], [s * l, y1 + 0.03, 0.137]], 0.015, { tip: 0.15, n: 12, seg: 10 }), deep);
      fur(add(bow, lock([[s * 0.03, -0.03, 0.03], [s * 0.11, -0.16, 0.08], [s * 0.15, -0.28, 0.06], [s * 0.24, -0.38, 0.08]], 0.095, { tip: 0.75, flat: 0.32, up: Z }), pink), pile);
    }
    fur(add(bow, ball(0.085, 0.1, 0.085, 0, 0, 0.07, 28), pink), pile); for (const x of [-0.03, 0.03]) add(bow, tube([V3(x, 0.07, 0.137), V3(x * 1.3, 0, 0.163), V3(x, -0.07, 0.137)], 0.007, 16, 8), deep);
  }
  return o;
}

// ------------------------------------------------ the sailor boy
function anchor() {
  const t = new THREE.TorusGeometry(0.052, 0.021, 12, 28); t.translate(0, 0.185, 0);
  const a = [t, rod(V3(0, 0.13, 0), V3(0, -0.13, 0), 0.026, 0.026, 12), rod(V3(-0.085, 0.085, 0), V3(0.085, 0.085, 0), 0.022, 0.022, 12), ball(0.022, 0.022, 0.022, -0.085, 0.085, 0, 12), ball(0.022, 0.022, 0.022, 0.085, 0.085, 0, 12), tube([V3(-0.155, -0.035, 0), V3(-0.12, -0.105, 0), V3(0, -0.145, 0), V3(0.12, -0.105, 0), V3(0.155, -0.035, 0)], 0.026, 32, 12)];
  for (const s of [-1, 1]) { const k = new THREE.ConeGeometry(0.052, 0.09, 16); k.translate(s * 0.158, -0.01, 0); a.push(k); } return mergeGeometries(a);
}
function sailorBoy() {
  const o = plush({ trousers: C.band, shoes: C.navy, sole: C.white, welt: C.pale, socks: C.white, sleeve: C.white }), { body, head } = o, white = felt(C.white);
  sailorTop(body, { collar: C.band, trim: '#ffffff', knot: C.navy, hem: C.band });
  cuffs(o.arms, [[-0.61, 0.2], [-0.6, 0.222], [-0.47, 0.226], [-0.45, 0.2]], C.band, [[-0.535, 0.236, 0.012, '#ffffff']]);
  for (const s of [-1, 1]) { add(o.leg(s), mergeGeometries([0.23, 0.31].map((z) => tube(times(7, (i) => { const x = lerp(-0.085, 0.085, i / 6); return V3(s * 0.26 + x, 0.163 + 0.158 * Math.sqrt(1 - ((z - 0.09) / 0.36) ** 2 - (x / 0.27) ** 2) + 0.012, z); }), 0.012, 16, 8))), white); o.leg(s).add(stitches(loop(16, (a) => V3(s * 0.235 + Math.cos(a) * 0.256, 0.5, Math.sin(a) * 0.256)), C.pale, 22, 0.007)); }
  o.mouth = smile(head, -0.165, 0.155, 0.135, true); add(head, ball(0.06, 0.05, 0.048, 0, -0.045, 0.55, 24), velour(C.nose)); o.brow = brows(head, [[0.12, 0.222], [0.205, 0.262], [0.3, 0.235]], 0.03, '#b9700c');

  // ginger hair: short at the back, a scalloped fringe under the cap
  mane(head, C.ginger, (x, y) => Math.max(Math.abs(x) - 0.52, y - 0.3, -y * 0.9 - 0.02 - 2 * Math.max(0, 0.5 - Math.abs(x))), { puff: 0.1, low: -0.12, len: 0.026 });
  locks(head, [[-0.44, 0.1, 0.095], [-0.32, 0.215, 0.1], [-0.17, 0.27, 0.1], [-0.01, 0.255, 0.105], [0.16, 0.285, 0.1], [0.31, 0.22, 0.1], [0.44, 0.11, 0.095]].map(([x, y, r]) => lock([onFace(x * 0.8, 0.44, 0.05), onFace(x * 0.95, (y + 0.44) / 2 + 0.02, 0.085), onFace(x + 0.015, y + 0.05, 0.065), onFace(x + 0.045, y, 0.03)], r, { tip: 0.3, flat: 0.6 }))
    .concat([-1, 1].map((s) => lock([[s * 0.55, 0.3, 0.16], [s * 0.615, 0.12, 0.2], [s * 0.6, -0.08, 0.21]], 0.075, { tip: 0.2 }))), C.ginger, 0.016);

  // white cap: soft round top on an upright band, ribbons behind
  const hat = new THREE.Group(); hat.position.set(0, 0.40, -0.02); hat.rotation.x = -0.12; head.add(hat);
  crown(hat, [[0.1, 0.69], [0.2, 0.80], [0.3, 0.89], [0.41, 0.915], [0.52, 0.87], [0.61, 0.73], [0.665, 0.5], [0.685, 0.25], [0.688, 0.02]], white, '#9fb6d6', (p) => { p.y += 0.05 * p.z * (p.y / 0.6); return p; });
  fur(add(hat, ball(0.065, 0.045, 0.065, 0, 0.70, 0, 20), felt(C.band)), { len: 0.012, layers: 5, density: 88, wind: 0 });
  const wall = [[-0.05, 0.69], [-0.035, 0.73], [0.06, 0.742], [0.17, 0.738], [0.195, 0.70]].map(([y, r]) => swoop(72, r, y, 0.05, 0.03)); fur(add(hat, loft(wall, { caps: false }), white), { len: 0.012, layers: 5, density: 88, wind: 0.1 });
  add(hat, tube(swoop(48, 0.745, -0.03, 0.05, 0.03), 0.028, 120, 12, true), felt(C.band)); add(hat, tube(swoop(48, 0.755, 0.165, 0.05, 0.03), 0.013, 120, 10, true), felt(C.band)); hat.add(stitches([...swoop(48, 0.762, 0.045, 0.05, 0.03), V3(0.762, 0.045, 0)], C.collar, 72, 0.0075));
  { const m = add(hat, anchor(), felt(C.band)); m.position.set(0, 0.385, 0.915); m.rotation.x = -0.06; m.scale.setScalar(1.15); }
  for (const s of [-1, 1]) { fur(add(hat, lock([[s * 0.05, 0.05, -0.72], [s * 0.15, -0.14, -0.82], [s * 0.13, -0.42, -0.80], [s * 0.26, -0.66, -0.88]], 0.1, { tip: 0.85, flat: 0.2, up: BACK }), felt(C.band)), { len: 0.01, layers: 5, density: 90, wind: 0.6 }); hat.add(stitches([V3(s * 0.06, -0.52, -0.862), V3(s * 0.17, -0.54, -0.875), V3(s * 0.28, -0.56, -0.888)], '#ffffff', 5, 0.008)); }
  fur(add(hat, ball(0.09, 0.07, 0.06, 0, 0.05, -0.73, 24), felt(C.band)), { len: 0.01, layers: 5, density: 90, wind: 0 });
  return o;
}

/** Hand the parts to the captain's acting. The mouth opens and the brows lift as they talk. */
function cast({ root, body, head, legs, arms, eyes, mouth, brow }, reach) {
  root.traverse((o) => o.layers.enable(1));
  return { root, head, legs, ...puppet({ body, head, arms, eyes, reach, face(t, mood, talk) {
    const s = 1 + talk * 0.2; mouth.scale.y = s; mouth.position.y = mouth.userData.y * (1 - s);
    brow.position.y = (mood === 'cheer' || mood === 'wave' ? 0.03 : mood === 'hold' ? -0.02 : 0) + talk * 0.01;
  } }) };
}

export const createPirate = () => cast(pirate(), 2.0);
export const createSailorGirl = () => cast(sailorGirl(), 1.85);
export const createSailorBoy = () => cast(sailorBoy(), 2.2);

// Street Play cuts its locals and passers-by from the same cloth (src/street/wardrobe.js).
export { TAU, BACK, TORSO, add, ball, times, loop, brass, cloth, velour, canvas, sheet, lock, locks, on, torso, button, onFace, patch, smile, mane, plush, brows, cuffs, swoop, crown, cast };
