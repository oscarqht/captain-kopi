import * as THREE from 'three';
import { U } from './env.js';
import { V3, loft, ring, tube, rod, mergeGeometries } from './geo.js';

// Colours lifted from the reference sticker.
const K = { white: '#f7f5ef', blue: '#0a63dd', skin: '#f6b595', cheek: '#ee6a68', gold: '#f3c831', red: '#e5463f', stripe: '#4aa3f5', shade: '#b9dcff' };

let knit = null;
function fabricNormal() { // looped terry-cloth bump shared by all the short pile
  if (knit) return knit; const n = 128, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n); let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 520; k++) { const cx = r() * n, cy = r() * n, q = 2.5 + r() * 2.5; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const e = Math.hypot(x, y) / q; if (e < 1) { const i = (((cy + y) | 0) + n) % n * n + ((((cx + x) | 0) + n) % n); h[i] = Math.max(h[i], Math.sqrt(1 - e * e)); } } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], b = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; d[i * 4] = 128 - a * 70; d[i * 4 + 1] = 128 - b * 70; d[i * 4 + 2] = 230; d[i * 4 + 3] = 255; }
  knit = new THREE.DataTexture(d, n, n); knit.wrapS = knit.wrapT = THREE.RepeatWrapping; knit.generateMipmaps = true; knit.minFilter = THREE.LinearMipmapLinearFilter; knit.magFilter = THREE.LinearFilter; knit.repeat.set(7, 7); knit.needsUpdate = true; return knit;
}
const felt = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.96, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55).multiplyScalar(0.5), normalMap: fabricNormal(), normalScale: new THREE.Vector2(0.55, 0.55), ...o });

/** Fur: concentric instanced shells whose strands thin out toward the tip. */
function fur(mesh, { len = 0.05, layers = 12, density = 46, wind = 1 } = {}) {
  const src = mesh.material, mat = src.clone(); mat.normalMap = null;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uWind: furWind, uFur: { value: new THREE.Vector4(len, layers, density, wind) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind; uniform vec4 uFur; varying vec3 vO; varying float vS;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vO=position; vS=(float(gl_InstanceID)+1.)/uFur.y;
        vec3 comb=vec3(0.,-.42,.0)+vec3(sin(uTime*9.+position.y*7.)*.10,sin(uTime*7.+position.x*9.)*.12,-.75-.15*sin(uTime*13.+position.x*6.))*uWind*uFur.w;
        transformed+=normalize(normal+comb*vS*.75)*vS*uFur.x;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uFur; varying vec3 vO; varying float vS; float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=vO*uFur.z; vec3 c=floor(q); float r=h3(c), d=length(fract(q)-.5); if(r<vS*.86||d>.72*(1.05-vS*.62)) discard; diffuseColor.rgb*=mix(.70,1.12,vS)*(.93+.14*r); }`);
  };
  mat.customProgramCacheKey = () => 'fur'; // one program for every pile: the measurements travel in uFur
  const shells = new THREE.InstancedMesh(mesh.geometry, mat, layers), I = new THREE.Matrix4(); for (let i = 0; i < layers; i++) shells.setMatrixAt(i, I);
  // The shader moves each hair by at most len. Let off-screen cameras cull all its layers.
  shells.computeBoundingSphere(); shells.boundingSphere.radius += len;
  shells.receiveShadow = true; mesh.add(shells); return mesh;
}
export const furWind = { value: 0 };

function jacketTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = K.white; g.fillRect(0, 0, 1024, 512);
  const X = 512; // front centre; v runs hem (bottom) to collar (top)
  g.save(); g.beginPath(); g.moveTo(X - 92, 0); g.lineTo(X + 92, 0); g.lineTo(X - 8, 232); g.closePath(); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 300); g.fillStyle = K.stripe; for (let y = 6; y < 260; y += 46) g.fillRect(0, y, 1024, 22); g.restore();
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#8f98a8'; g.lineWidth = 5; g.beginPath(); g.moveTo(X + 92, 0); g.lineTo(X - 8, 232); g.lineTo(X - 78, 330); g.lineTo(X - 82, 512); g.moveTo(X - 92, 0); g.lineTo(X - 8, 232); g.stroke();
  g.strokeStyle = K.blue; g.lineWidth = 4; g.setLineDash([13, 10]); g.beginPath(); g.moveTo(X + 112, 0); g.lineTo(X + 8, 240); g.lineTo(X - 64, 336); g.lineTo(X - 68, 512); g.moveTo(X - 112, 0); g.lineTo(X - 26, 214); g.stroke();
  const shade = g.createLinearGradient(0, 400, 0, 512); shade.addColorStop(0, 'rgba(120,150,200,0)'); shade.addColorStop(1, 'rgba(120,150,200,.28)'); g.fillStyle = shade; g.fillRect(0, 400, 1024, 112);
  g.strokeStyle = K.blue; g.beginPath(); g.moveTo(0, 492); g.lineTo(1024, 492); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Row of little embroidery stitches following a curve. */
function stitches(pts, color, n, r = 0.011, len = 0.6) {
  const c = new THREE.CatmullRomCurve3(pts), L = c.getLength(), g = new THREE.CapsuleGeometry(r, (L / n) * len, 3, 6), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; m.setMatrixAt(i, M.compose(c.getPointAt(t), Q.setFromUnitVectors(V3(0, 1, 0), c.getTangentAt(t)), V3(1, 1, 1))); } m.frustumCulled = false; return m;
}

export { felt, fur, stitches }; // the rest of the crew is cut from the same cloth

export const HEAD = V3(0.63, 0.57, 0.55); // radii of every plush head
/** Drop the part of a hair shell buried under the skin. Left in, its pile pokes through the face as a rash of dots. */
export function bareFace(geometry) {
  const p = geometry.attributes.position, hid = (i) => p.getZ(i) > 0 && Math.hypot(p.getX(i) / HEAD.x, p.getY(i) / HEAD.y, p.getZ(i) / HEAD.z) < 0.985, old = geometry.index.array, keep = [];
  for (let i = 0; i < old.length; i += 3) if (!(hid(old[i]) && hid(old[i + 1]) && hid(old[i + 2]))) keep.push(old[i], old[i + 1], old[i + 2]);
  geometry.setIndex(keep); return geometry;
}

/** A small matte dot for an eye: no white, no highlight. */
export function dotEye() {
  const g = new THREE.SphereGeometry(1, 24, 16); g.scale(0.046, 0.05, 0.022);
  const e = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#0b1226', roughness: 1 })); e.receiveShadow = true; return e;
}

/** The old sailor as a plush toy. Faces +Z, feet at the origin, about 3 units tall. */
export function createCaptain() {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  const M = (g, mat, parent = body) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const white = felt(K.white), blue = felt(K.blue), skin = felt(K.skin, { normalMap: null }), gold = new THREE.MeshStandardMaterial({ color: K.gold, metalness: 0.55, roughness: 0.32 });
  const ball = (rx, ry, rz, x, y, z, s = 32) => { const g = new THREE.SphereGeometry(1, s, Math.round(s * 0.7)); g.scale(rx, ry, rz); g.translate(x, y, z); return g; };
  root.add(body); body.add(head);

  // legs and shoes
  const legs = new THREE.Group(); body.add(legs);
  for (const s of [-1, 1]) {
    M(loft([0.12, 0.3, 0.5, 0.72].map((y, i) => ring(V3(s * 0.235, y, 0), V3(1, 0, 0), V3(0, 0, -1), [0.2, 0.215, 0.23, 0.24][i], [0.2, 0.215, 0.23, 0.26][i], 24))), blue, legs);
    fur(M(ball(0.27, 0.165, 0.36, s * 0.26, 0.15, 0.09), blue, legs), { len: 0.022, layers: 7, density: 70, wind: 0 });
    legs.add(stitches(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return V3(s * 0.26 + Math.cos(a) * 0.262, 0.1, 0.09 + Math.sin(a) * 0.355); }), K.shade, 14, 0.009));
  }
  // jacket: a stuffed bell with painted lapels, seam at the back
  const prof = [[0.55, 0.50], [0.58, 0.565], [0.68, 0.575], [0.85, 0.55], [1.02, 0.52], [1.18, 0.475], [1.3, 0.40], [1.4, 0.27]];
  const jg = loft(prof.map(([y, r]) => Array.from({ length: 48 }, (_, j) => { const a = (j / 48) * Math.PI * 2; return V3(-Math.sin(a) * r, y, -Math.cos(a) * r * 0.84); })), { caps: false });
  { // even out v so the painted front maps by height
    const p = jg.attributes.position, u = jg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 1 - u.getX(i), (p.getY(i) - 0.55) / 0.85);
    const ix = jg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } jg.computeVertexNormals();
  }
  const nrm = jg.attributes.normal, pp = jg.attributes.position; let out = 0; for (let i = 0; i < nrm.count; i++) out += nrm.getX(i) * pp.getX(i) + nrm.getZ(i) * pp.getZ(i);
  if (out < 0) { const ix = jg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } jg.computeVertexNormals(); }
  M(jg, felt('#ffffff', { map: jacketTexture(), normalScale: new THREE.Vector2(0.35, 0.35) }));
  M(ball(0.5, 0.1, 0.42, 0, 0.58, 0), blue);
  // brass button and medal
  const btn = new THREE.CylinderGeometry(0.066, 0.075, 0.035, 24); btn.rotateX(Math.PI / 2 - 0.05); btn.translate(-0.235, 1.03, 0.40); M(btn, gold);
  const rib = new THREE.BoxGeometry(0.15, 0.075, 0.03); rib.rotateY(0.42); rib.translate(0.22, 1.13, 0.385); M(rib, felt(K.red));
  const dia = new THREE.BoxGeometry(0.105, 0.105, 0.035); dia.rotateZ(Math.PI / 4); dia.rotateY(0.42); dia.translate(0.225, 1.015, 0.415); M(dia, gold);

  // arms pivot at the shoulder; the hand is a mitten
  const arm = (s) => {
    const g = new THREE.Group(); g.position.set(s * 0.40, 1.24, 0);
    M(loft([[0.06, 0.13], [-0.02, 0.175], [-0.2, 0.185], [-0.42, 0.20], [-0.5, 0.2]].map(([y, r]) => ring(V3(0, y, 0), V3(1, 0, 0), V3(0, 0, -1), r, r, 24)).reverse()), white, g);
    fur(M(loft([-0.62, -0.6, -0.48, -0.46].map((y, i) => ring(V3(0, y, 0), V3(1, 0, 0), V3(0, 0, -1), [0.2, 0.222, 0.222, 0.2][i], [0.2, 0.222, 0.222, 0.2][i], 28))), blue, g), { len: 0.02, layers: 6, density: 74, wind: 0.2 });
    M(ball(0.155, 0.17, 0.16, 0, -0.72, 0.01), skin, g); M(ball(0.06, 0.085, 0.06, -s * 0.12, -0.68, 0.07, 16), skin, g);
    body.add(g); return g;
  };
  const armL = arm(1), armR = arm(-1); // his left is +x
  for (const s of [-1, 1]) {
    const e = new THREE.CapsuleGeometry(0.095, 0.24, 8, 20); e.rotateZ(Math.PI / 2); e.scale(1, 0.72, 1.35); e.rotateZ(-s * 0.16); e.translate(s * 0.42, 1.335, 0); M(e, blue);
    body.add(stitches(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 6.2832; return V3(s * 0.42 + Math.cos(a) * 0.17, 1.398 - s * 0 - Math.abs(Math.cos(a)) * 0.012 - s * Math.cos(a) * s * 0.027, Math.sin(a) * 0.085); }), K.gold, 16, 0.009));
  }

  // ---------------------------------------------- head
  head.position.y = 1.92;
  M(ball(0.63, 0.57, 0.55, 0, 0, 0, 48), skin, head);
  for (const s of [-1, 1]) { fur(M(ball(0.135, 0.17, 0.1, s * 0.665, 0.0, 0.02, 24), skin, head), { len: 0.012, layers: 5, density: 90, wind: 0 }); M(ball(0.07, 0.1, 0.05, s * 0.70, 0.0, 0.085, 16), felt('#e58f72'), head); }
  { // beard and hair: one puffy shell with a wavy opening for the face
    const g = new THREE.SphereGeometry(1, 120, 90), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), fx = x * 0.63, fy = y * 0.57;
      const chin = -0.215 + 0.045 * Math.cos(fx * 15.5) * Math.exp(-fx * fx * 9), side = Math.abs(fx) - 0.415 + 0.05 * Math.max(0, -fy), sd = Math.max(side, chin - fy); // <0 inside the face
      const k = z > 0 ? THREE.MathUtils.smoothstep(sd, -0.035, 0.055) : 1, low = THREE.MathUtils.smoothstep(-fy, 0.05, 0.5);
      const r = 0.93 + k * (0.185 + 0.09 * low + 0.02 * Math.sin(x * 9 + y * 7) * Math.sin(y * 11 + z * 5));
      p.setXYZ(i, x * 0.63 * r, y * 0.57 * r - 0.05 * low * k, z * 0.55 * r + 0.03 * low * k * (z > 0 ? 1 : 0));
    }
    g.computeVertexNormals(); fur(M(bareFace(g), felt(K.white), head), { len: 0.062, layers: 15, density: 44 });
  }
  // moustache, brows, eyes, cheeks, mouth
  const mg = mergeGeometries([-1, 1].map((s) => { const c = new THREE.CapsuleGeometry(0.088, 0.17, 10, 20); c.rotateZ(Math.PI / 2 + s * 0.10); c.scale(1, 1, 0.82); c.rotateY(s * 0.28); c.translate(s * 0.115, -0.075, 0.585); return c; }));
  const mous = fur(M(mg, felt(K.white), head), { len: 0.045, layers: 13, density: 54, wind: 0.5 });
  const brows = [];
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.set(s * 0.215, 0.215, 0.495); head.add(b); brows.push(b);
    const g = tube(Array.from({ length: 7 }, (_, i) => { const t = i / 6 - 0.5; return V3(t * 0.27, 0.055 * Math.cos(t * 3) - 0.045, -Math.abs(t * 0.27 + s * 0.05) * 0.32); }), 0.05, 18, 12); const e1 = ball(0.05, 0.05, 0.05, -0.135, -0.041, -0.03 - (s < 0 ? 0.03 : 0), 14), e2 = ball(0.05, 0.05, 0.05, 0.135, -0.041, -0.03 - (s > 0 ? 0.03 : 0), 14);
    fur(M(mergeGeometries([g, e1, e2]), felt(K.white), b), { len: 0.03, layers: 9, density: 62, wind: 0.3 });
  }
  const eyes = [];
  for (const s of [-1, 1]) { const e = dotEye(); e.position.set(s * 0.2, 0.085, 0.522); e.rotation.y = s * 0.32; head.add(e); eyes.push(e); }
  for (const s of [-1, 1]) { const c = M(ball(0.095, 0.066, 0.03, 0, 0, 0, 24), felt(K.cheek, { normalMap: null }), head); c.position.set(s * 0.335, -0.03, 0.452); c.rotation.y = s * 0.6; }
  { const g = new THREE.SphereGeometry(0.09, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); g.scale(1, 1.0, 0.45); g.translate(0, -0.135, 0.548); M(g, felt(K.red), head); }
  { const g = ball(0.07, 0.055, 0.05, 0, 0.02, 0.56, 20); M(g, skin, head); }

  // ---------------------------------------------- hat
  const hat = new THREE.Group(); hat.position.set(0, 0.37, -0.01); hat.rotation.x = -0.12; head.add(hat);
  { // crown: narrow at the band, ballooning out, soft flat top
    const pr = [[0.0, 0.63], [0.05, 0.68], [0.14, 0.80], [0.24, 0.885], [0.34, 0.905], [0.45, 0.86], [0.56, 0.74], [0.65, 0.56], [0.70, 0.36], [0.72, 0.16], [0.725, 0.02]];
    const g = loft(pr.map(([y, r]) => Array.from({ length: 56 }, (_, j) => { const a = -(j / 56) * Math.PI * 2, puff = 1 + 0.012 * Math.cos(a * 8); return V3(Math.cos(a) * r * puff, y + 0.055 * Math.sin(a) * (y / 0.7), Math.sin(a) * r * 0.93 * puff); })), { caps: false });
    fur(M(g, white, hat), { len: 0.026, layers: 8, density: 66, wind: 0.35 });
    const pr2 = (a, k) => { const n = pr.length - 1, f = k * n, i = Math.min(n - 1, f | 0), t = f - i, y = pr[i][0] * (1 - t) + pr[i + 1][0] * t, r = pr[i][1] * (1 - t) + pr[i + 1][1] * t + 0.022; return V3(Math.cos(a) * r, y + 0.055 * Math.sin(a) * (y / 0.7), Math.sin(a) * r * 0.93); };
    for (let q = 0; q < 8; q++) { const a = (q / 8) * 6.2832 + 0.3927; hat.add(stitches(Array.from({ length: 10 }, (_, i) => pr2(a, 0.16 + (i / 9) * 0.76)), '#9fb6d6', 20, 0.008)); }
    for (const s of [-1, 1]) { const rows = []; for (let i = 0; i <= 8; i++) rows.push(Array.from({ length: 13 }, (_, j) => { const a = (s > 0 ? 0.02 : Math.PI - 0.02 - 0.75) + (j / 12) * 0.75, p = pr2(a, 0.12 + (i / 8) * 0.17 * Math.sin((j / 12) * Math.PI) ** 0.5); return p.multiplyScalar(1.012); })); const g2 = loft(rows, { caps: false, closed: false }); M(g2, felt(K.shade, { side: THREE.DoubleSide }), hat); }
  }
  { // cobalt band swooping up over the brow
    const pts = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 6.2832; const f = Math.max(0, Math.sin(a)); return V3(Math.cos(a) * 0.70, 0.015 + 0.085 * f ** 1.5, Math.sin(a) * 0.655 + 0.045 * f); });
    const g = tube(pts, 0.078, 90, 14, true); fur(M(g, blue, hat), { len: 0.018, layers: 6, density: 76, wind: 0.15 });
  }
  { // patent-leather peak
    const rows = []; for (let i = 0; i <= 8; i++) { const t = i / 8; rows.push(Array.from({ length: 33 }, (_, j) => { const a = (j / 32) * 2.3 + (Math.PI - 2.3) / 2, e = Math.sin((j / 32) * Math.PI) ** 0.55, r = 0.66 + t * 0.30 * e; return V3(Math.cos(a) * r * 0.98, 0.045 * Math.sin(a) - t * 0.13 * e - t * t * 0.02, Math.sin(a) * r * 0.97); })); }
    M(loft(rows, { caps: false, closed: false }), new THREE.MeshPhysicalMaterial({ color: '#0d1118', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }), hat);
    M(tube(rows[8], 0.019, 60, 8), felt(K.blue), hat);
  }
  { // padded anchor patch
    const a = []; const t0 = new THREE.TorusGeometry(0.052, 0.021, 10, 24); t0.translate(0, 0.185, 0); a.push(t0, rod(V3(0, 0.13, 0), V3(0, -0.13, 0), 0.024, 0.024, 10), rod(V3(-0.075, 0.085, 0), V3(0.075, 0.085, 0), 0.02, 0.02, 10));
    a.push(tube([V3(-0.155, -0.035, 0), V3(-0.12, -0.105, 0), V3(0, -0.145, 0), V3(0.12, -0.105, 0), V3(0.155, -0.035, 0)], 0.024, 24, 10)); for (const s of [-1, 1]) { const k = new THREE.ConeGeometry(0.05, 0.085, 12); k.translate(s * 0.158, -0.01, 0); a.push(k); }
    const m = M(mergeGeometries(a), felt('#0a52c4'), hat); m.position.set(0, 0.365, 0.858); m.rotation.x = -0.12; m.scale.setScalar(1.12);
  }
  root.traverse((o) => { o.layers.enable(1); });

  // ---------------------------------------------- acting
  return { root, head, legs, ...puppet({ body, head, arms: [armL, armR], eyes, face(t, mood, talk) {
    hat.position.y = 0.37 + (furWind.value > 0.4 ? Math.sin(t * 21) * 0.004 : 0); mous.scale.set(1, 1 + talk * 0.16, 1); mous.position.y = talk * 0.012;
    brows.forEach((b, i) => { b.position.y = 0.215 + (mood === 'cheer' || mood === 'wave' ? 0.045 : 0) + talk * 0.012; b.rotation.z = (i ? -1 : 1) * (mood === 'hold' ? -0.35 : 0.02); });
  } }) };
}

/** Acting shared by everyone who flies. arms: left then right. reach: how far a wave lifts the arm. face(t, mood, talk) moves whatever else the character has. */
export function puppet({ body, head, arms: [armL, armR], eyes, face, reach = 2.35 }) {
  let mood = 'fly', until = 0, blink = 2, steer = 0, pitch = 0;
  const L = (o, x, y, z, k) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
  return {
    say(m, t, d = 3) { mood = m; until = t + d; },
    update(t, dt, s = {}) {
      const k = 1 - Math.exp(-dt * 7); steer += ((s.roll || 0) - steer) * k; pitch += ((s.pitch || 0) - pitch) * k; if (t > until && mood !== 'stand') mood = s.stand ? 'stand' : 'fly'; if (!s.stand && mood === 'stand') mood = 'fly';
      const bob = Math.sin(t * 2.1) * 0.02, talk = s.talking ? Math.abs(Math.sin(t * 13)) : 0;
      if (mood === 'cheer') { const w = Math.sin(t * 13) * 0.25; L(armL, 0, 0, reach + 0.15 + w, k); L(armR, 0, 0, -reach - 0.15 + w, k); }
      else if (mood === 'wave' || mood === 'stand') { const w = Math.sin(t * 7) * 0.35; L(armL, 0, 0, mood === 'wave' || Math.sin(t * 0.45) > 0.1 ? reach + w : 0.42, k); L(armR, 0, 0, -0.42, k); }
      else if (mood === 'hold') { L(armL, -2.6, 0, 0.35, k); L(armR, -1.15, 0, 0.3, k); }
      else { L(armL, -1.12 + steer * 0.32, 0, -0.32, k); L(armR, -1.12 - steer * 0.32, 0, 0.32, k); }
      const cheer = mood === 'cheer' ? Math.sin(t * 13) * 0.07 : 0;
      L(head, -pitch * 0.28 + bob + (mood === 'cheer' ? -0.12 : 0), steer * -0.42 + (mood === 'stand' ? Math.sin(t * 0.6) * 0.3 : 0), steer * 0.2 + Math.sin(t * 1.3) * 0.02 + cheer, k);
      body.scale.set(1 + bob * 0.25, 1 - bob * 0.25, 1 + bob * 0.25); face(t, mood, talk);
      blink -= dt; const c = blink < 0.12 ? 0.12 : 1; if (blink < 0) blink = 1.8 + Math.random() * 3.4; eyes.forEach((e) => (e.scale.y = c));
    },
  };
}
