import * as THREE from 'three';
import { V3 } from '../geo.js';

export const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, sstep = THREE.MathUtils.smoothstep;
export const gauss = (x, w) => Math.exp(-((x / w) ** 2));

/** Smooth curve through [x, y] pairs. */
export function curve(p) {
  const n = p.length, m = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return (x) => { x = clamp(x, p[0][0], p[n - 1][0]); let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}

/** Grid surface: fn(u, v) returns a Vector3, u and v run 0..1. */
export function sheet(fn, nu, nv) {
  const pos = [], uv = [], idx = [], m = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * m + i; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function flip(g) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); return g; }

/** Trim a surface along the zero line of f(x, y, z), keeping f > 0. Edges are cut exactly, so openings stay crisp. */
export function trim(g, f) {
  const P = [...g.attributes.position.array], N = [...g.attributes.normal.array], T = [...g.attributes.uv.array], D = [], out = [], cut = new Map();
  for (let i = 0; i < P.length / 3; i++) D.push(f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const edge = (a, b) => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; if (cut.has(k)) return cut.get(k); const t = D[a] / (D[a] - D[b]), id = P.length / 3; for (const [arr, s] of [[P, 3], [N, 3], [T, 2]]) for (let c = 0; c < s; c++) arr.push(mix(arr[a * s + c], arr[b * s + c], t)); cut.set(k, id); return id; };
  const I = g.index.array;
  for (let i = 0; i < I.length; i += 3) {
    let v = [I[i], I[i + 1], I[i + 2]]; const s = v.map((k) => D[k] > 0), n = s.filter(Boolean).length;
    if (n === 3) out.push(...v); if (n === 3 || n === 0) continue;
    const odd = s.indexOf(n === 1); v = [v[odd], v[(odd + 1) % 3], v[(odd + 2) % 3]]; const p = edge(v[0], v[1]), q = edge(v[0], v[2]);
    if (n === 1) out.push(v[0], p, q); else out.push(p, v[1], v[2], p, v[2], q);
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); r.setIndex(out); return r;
}

export function canvasTexture(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o);
}
export function adder(root) { return (g, m, p = root) => { const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; p.add(k); return k; }; }

/** Overall brightness of every plume, so a scene with its own exposure can match them. */
export const PLUME = { value: 1 };

/** A thruster plume pointing down -Y from its origin: halo, flame and hot core. It tints what is behind it as well as glowing, so it still shows against a bright sky. */
export function plume(r, len, { core = '#d3f0ff', edge = '#0f4dff' } = {}) {
  const grp = new THREE.Group(), uP = { value: 0 }, uT = { value: 0 }, mats = [];
  for (const [k, l, c, a, gain, order] of [[1.6, 0.86, edge, 0.6, 0.8, 4], [1, 1, edge, 2.2, 0.9, 4.1], [0.5, 0.7, core, 1.5, 1.6, 4.2]]) {
    const pts = []; for (let i = 0; i <= 30; i++) { const v = i / 30; pts.push(new THREE.Vector2(r * k * (0.82 + 0.5 * Math.sin(Math.min(1, v * 2.4) * 1.57)) * (1 - 0.55 * v * v), -v * len * l)); }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, uniforms: { uP, uT, uG: PLUME, uC: { value: new THREE.Color(c).multiplyScalar(gain) }, uA: { value: a } },
      vertexShader: 'uniform float uP,uT; varying float vV; varying vec3 vN,vE; void main(){ vV=1.-uv.y; vV=uv.y; vec3 p=position; float s=.35+.65*uP; p.y*=s; p.xz*=1.+.05*sin(uT*37.+p.y*5.)*vV; vec4 e=modelViewMatrix*vec4(p,1.); vE=normalize(-e.xyz); vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*e; }',
      fragmentShader: 'uniform float uP,uT,uA,uG; uniform vec3 uC; varying float vV; varying vec3 vN,vE; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vE))),1.6); float d=.72+.28*sin(vV*44.-1.); float fl=.93+.07*sin(uT*53.+vV*9.); float a=min(1.,f*pow(max(0.,1.-vV),1.15)*d*fl*uA*(.35+.65*uP)); gl_FragColor=vec4(uC*uG*a,a); }' });
    const g = new THREE.LatheGeometry(pts, 28), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, -p.getY(i) / (len * l));
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = order; mesh.frustumCulled = false; grp.add(mesh); mats.push(m);
  }
  return { group: grp, set(p, t) { uP.value = p; uT.value = t; grp.visible = p > 0.01; } };
}

/** Give plush legs hip joints and note where the arms are, so they can sit or walk. Safe to call again. */
export function jointLegs(captain) {
  const L = captain.legs; if (L.userData.hips) return;
  // the plush legs are built as [leg, shoe, stitches] per side; give each side a hip joint
  const kids = [...L.children]; L.userData.hips = [-1, 1].map((s, i) => { const h = new THREE.Group(), at = V3(s * 0.235, 0.64, 0); h.position.copy(at); for (const k of kids.slice(i * 3, i * 3 + 3)) { h.add(k); k.position.sub(at); } L.add(h); return h; });
  L.userData.arms = captain.root.children[0].children.filter((c) => c.isGroup && Math.abs(Math.abs(c.position.x) - 0.4) < 1e-6 && c.position.y > 1).sort((a, b) => a.position.x - b.position.x);
}

/** Put the captain in a vehicle. Styles: 'hide' (legs below the sill), 'forward' (sitting on the floor), 'astride'. */
export function seatRider(vehicle, captain) {
  const { parent, position, legs = 'hide', lean = 0 } = vehicle.seat, L = captain.legs;
  parent.add(captain.root); captain.root.position.copy(position); captain.root.rotation.set(-lean, Math.PI, 0); captain.root.scale.setScalar(1);
  jointLegs(captain);
  L.visible = legs !== 'hide';
  L.userData.hips.forEach((h, i) => { const s = i ? 1 : -1; h.rotation.set(0, 0, 0); if (legs === 'forward') h.rotation.set(-1.42, s * 0.32, 0); if (legs === 'astride') h.rotation.set(-0.62, 0, s * 1.02, 'ZXY'); });
}
/** Optional arm pose, blended over the captain's own acting. Call after captain.update. */
export function poseArms(captain, style, t, steer, w = 1) {
  const arms = captain.legs.userData.arms; if (!arms || style !== 'balance' || w <= 0) return;
  arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(mix(a.rotation.x, -0.42 + 0.05 * Math.sin(t * 1.7 + i), w), 0, mix(a.rotation.z, s * (0.88 + 0.07 * Math.sin(t * 2.3 + i * 2)) + steer * 0.4, w)); });
}
