import * as THREE from 'three';
import { V3, mergeGeometries } from './geo.js';

// The captain's rounds: x, height, z.
export const ROUTE = [
  [60, 165, 1500], [-285, 95, 420], [-335, 48, -270], [-90, 62, -470], [285, 85, -590], [740, 100, -330], [735, 92, 330],
  [235, 285, 60], [-420, 345, 10], [-1000, 330, 260], [-1915, 225, 675], [-2350, 120, 1500], [-1250, 90, 2500], [-150, 90, 1550],
];
export const FINISH = [-285, 6, -40];
const R = 30;

export function createGates() {
  const group = new THREE.Group(), n = 72, c = document.createElement('canvas'); c.width = 512; c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 512, 8); g.fillStyle = '#e0362f'; for (let i = 0; i < 4; i++) g.fillRect(i * 128 + 32, 0, 64, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 1;
  const geo = new THREE.TorusGeometry(R, 3.1, 18, n), rope = []; for (let i = 0; i < 4; i++) { const a0 = (i / 4) * 6.2832 + 0.785; rope.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, j) => { const u = j / 8, a = a0 + (u - 0.5) * 1.45, r = R + 3.4 + Math.sin(u * Math.PI) * 2.6; return V3(Math.cos(a) * r, Math.sin(a) * r, 0); })), 24, 0.42, 6)); }
  const rg = mergeGeometries(rope), rings = ROUTE.map(([x, y, z], i) => {
    const m = new THREE.MeshPhysicalMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.5, clearcoat: 0.5, transparent: true }), o = new THREE.Group(), a = new THREE.Mesh(geo, m), r = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: '#f4e2b0', roughness: 0.8, transparent: true })); a.castShadow = true; o.add(a, r); o.position.set(x, y, z);
    const p = i ? ROUTE[i - 1] : [120, 190, 2650], q = ROUTE[i + 1] || FINISH, d = V3(x - p[0], 0, z - p[2]).normalize().add(V3(q[0] - x, 0, q[2] - z).normalize()).setY(0); if (d.length() < 0.1) d.set(x - p[0], 0, z - p[2]); d.normalize(); o.lookAt(x + d.x, y, z + d.z); group.add(o); return { o, m, r: r.material, d, pop: 0, spin: 0, near: 1e9 };
  });
  // the landing buoys in Marina Bay
  const fin = new THREE.Group(), bu = new THREE.InstancedMesh(new THREE.SphereGeometry(2.2, 20, 14), new THREE.MeshStandardMaterial({ color: '#ff5a36', emissive: '#ff4a20', emissiveIntensity: 0.9, roughness: 0.4 }), 18), M = new THREE.Matrix4(); for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, k = (i / 2) | 0; bu.setMatrixAt(i, M.makeTranslation(FINISH[0] + s * 46 + 0, 0.8, FINISH[2] + 250 - k * 58)); } bu.frustumCulled = false; fin.add(bu); group.add(fin);
  let cur = 0; const l = V3();
  return {
    group, reset() { cur = 0; rings.forEach((r) => { r.o.visible = true; r.pop = 0; r.o.scale.setScalar(1); }); },
    focus(i) { cur = i; },
    passed(i, p) { const r = rings[i]; l.copy(p).sub(r.o.position); const s = l.dot(r.d), prev = r.near; r.near = s; const rad = l.addScaledVector(r.d, -s).length(); if (rad < R + 2 && Math.abs(s) < 60 && (Math.abs(s) < 4 || prev < 1e8 && Math.sign(prev) !== Math.sign(s))) { r.pop = 0.001; r.near = 1e9; return true; } return false; },
    update(t) {
      fin.visible = cur >= ROUTE.length;
      rings.forEach((r, i) => { const live = i === cur; if (r.pop) { r.pop += 0.045; r.o.scale.setScalar(1 + r.pop * 0.9); r.m.opacity = r.r.opacity = Math.max(0, 1 - r.pop); if (r.pop >= 1) r.o.visible = false; return; } r.o.visible = i >= cur && i < cur + 3; r.m.opacity = r.r.opacity = live ? 1 : i === cur + 1 ? 0.72 : 0.42; r.m.emissiveIntensity = live ? 0.42 + 0.18 * Math.sin(t * 4) : 0.12; r.o.children[0].rotation.z = r.o.children[1].rotation.z = t * (live ? 0.35 : 0.08); });
    },
  };
}

/** Spray, stuffing, confetti and wingtip vapour. */
export function createEffects() {
  const N = 700, P = new Float32Array(N * 3), C = new Float32Array(N * 4), Z = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), full = new Float32Array(N), grav = new Float32Array(N), size = new Float32Array(N), thin = new Float32Array(N); let head = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setAttribute('aS', new THREE.BufferAttribute(Z, 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {}, vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aS*900./max(-m.z,1.),220.); }', fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.25,d)*vC.a; if(a<.01) discard; gl_FragColor=vec4(vC.rgb*(1.1-.35*gl_PointCoord.y),a); }' })); pts.frustumCulled = false;
  const emit = (x, y, z, vx, vy, vz, s, l, c, gr, a = 1) => { const i = head; head = (head + 1) % N; P.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); C.set([...c, 1], i * 4); size[i] = s; life[i] = full[i] = l; grav[i] = gr; thin[i] = a; };
  const K = 70, rp = [new Float32Array(K * 6), new Float32Array(K * 6)], hist = [[], []], ribbons = rp.map((a) => { const b = new THREE.BufferGeometry(), al = new Float32Array(K * 2), ix = []; for (let i = 0; i < K; i++) al[i * 2] = al[i * 2 + 1] = 1 - i / (K - 1); for (let i = 0; i < K - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); b.setAttribute('position', new THREE.BufferAttribute(a, 3)); b.setAttribute('aA', new THREE.BufferAttribute(al, 1)); b.setIndex(ix); const m = new THREE.Mesh(b, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(1.15, 1.15, 1.15) } }, vertexShader: 'attribute float aA; varying float v; void main(){ v=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; uniform float uA; uniform vec3 uC; void main(){ gl_FragColor=vec4(uC,v*v*uA); }' })); m.frustumCulled = false; return m; });
  const group = new THREE.Group(); group.add(pts, ...ribbons); const r = () => Math.random() * 2 - 1, tip = V3(), side = V3(), W = [0.95, 0.97, 1]; let last = V3();
  return {
    group,
    clear() { life.fill(0); ribbons.forEach((m, k) => { hist[k].length = 0; m.material.uniforms.uA.value = 0; }); },
    /** Colour of the two trails: vapour, or the car's tail lights. */
    trail(c) { ribbons.forEach((m, k) => { m.material.uniforms.uC.value.set(...c); hist[k].length = 0; }); },
    /** Something leaving the vehicle at a local point: steam off the thrusters, drips, powder snow. */
    shed(kind, at, fly, col) { const steam = kind === 'steam', v = fly.speed * (steam ? 0.86 : kind === 'snow' ? 0.72 : 0.9); tip.set(at[0] + r() * 0.12, at[1], at[2] + r() * 0.12).applyQuaternion(fly.quat).add(fly.pos); const c = [col.r, col.g, col.b]; emit(tip.x, tip.y, tip.z, fly.fwd.x * v + r() * 0.8, fly.fwd.y * v + (steam ? -5 : r() * 0.5), fly.fwd.z * v + r() * 0.8, steam ? 0.55 + Math.random() * 0.5 : kind === 'snow' ? 0.2 + Math.random() * 0.22 : 0.1, steam ? 0.5 + Math.random() * 0.35 : 0.6, c, steam ? 2 : kind === 'snow' ? -1.5 : -9.8, steam ? 0.3 : 0.7); },
    /** Thruster wash flattening the water below a hovering car. */
    wash(p, k) { for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, s = 4 + Math.random() * 5; emit(p.x + Math.cos(a) * 2.4, 0.15, p.z + Math.sin(a) * 2.4, Math.cos(a) * s, 0.8 + Math.random() * 1.6, Math.sin(a) * s, 0.35 + Math.random() * 0.4, 0.4 + Math.random() * 0.35, W, -7, 0.6 * k); } },
    splash(p, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 3 + Math.random() * 9; emit(p.x + r() * 2.5, 0.4, p.z + r() * 2.5, Math.cos(a) * s, 3 + Math.random() * 8, Math.sin(a) * s, 0.5 + Math.random() * 0.9, 0.7 + Math.random() * 0.7, W, -13); } },
    wake(p, h, v, dt, half = 1.95) { let n = Math.min(6, v * dt * 3 + Math.random()); const fx = Math.sin(h), fz = -Math.cos(h); while (n-- > 1) for (const s of [-1, 1]) emit(p.x - fz * half * s + r() * 0.4 + fx * 2, 0.2, p.z + fx * half * s + r() * 0.4 + fz * 2, -fz * s * v * 0.13 + fx * v * 0.3 + r(), 1 + Math.random() * v * 0.06, fx * s * v * 0.13 + fz * v * 0.3 + r(), 0.35 + v * 0.012, 0.5 + Math.random() * 0.5, W, -8); },
    puff(p) { for (let i = 0; i < 60; i++) emit(p.x, p.y, p.z, r() * 12, r() * 10 + 3, r() * 12, 0.8 + Math.random() * 1.4, 1 + Math.random() * 1.2, [1, 0.98, 0.93], -2); },
    confetti(p, f, v) { const c = [[0.95, 0.75, 0.1], [0.85, 0.15, 0.12], [0.05, 0.3, 0.85], [1, 1, 1]]; for (let i = 0; i < 44; i++) emit(p.x + f.x * 9 + r() * 9, p.y + r() * 9, p.z + f.z * 9 + r() * 9, f.x * v * 0.8 + r() * 9, f.y * v * 0.8 + r() * 9, f.z * v * 0.8 + r() * 9, 0.28 + Math.random() * 0.25, 1 + Math.random(), c[i % 4], -7); },
    update(dt, fly, on) {
      for (let i = 0; i < N; i++) { if (life[i] <= 0) { Z[i] = 0; continue; } life[i] -= dt; const j = i * 3; vel[j + 1] += grav[i] * dt; const d = Math.exp(-dt * 0.9); vel[j] *= d; vel[j + 2] *= d; P[j] += vel[j] * dt; P[j + 1] += vel[j + 1] * dt; P[j + 2] += vel[j + 2] * dt; if (P[j + 1] < 0.05) { P[j + 1] = 0.05; vel[j + 1] = 0; } const u = Math.max(0, life[i] / full[i]); C[i * 4 + 3] = Math.min(1, u * 1.6) * 0.8 * thin[i]; Z[i] = size[i] * (1.7 - u * 0.7); }
      for (const n of ['position', 'aC', 'aS']) g.attributes[n].needsUpdate = true;
      const jump = last.distanceTo(fly.pos) > 40; last.copy(fly.pos); const A = on && !fly.water ? THREE.MathUtils.clamp((Math.abs(fly.bank) - 0.42) * 1.0 + fly.boost * 0.32 + (fly.spin ? 0.5 : 0), 0, 0.62) : 0;
      ribbons.forEach((m, k) => { tip.set(k ? fly.rig.tips[0] : -fly.rig.tips[0], fly.rig.tips[1], fly.rig.tips[2]).applyQuaternion(fly.quat).add(fly.pos); const H = hist[k]; if (jump) H.length = 0; H.unshift([tip.x, tip.y, tip.z]); if (H.length > K) H.pop(); side.set(0, 0.075, 0).applyQuaternion(fly.quat); for (let i = 0; i < K; i++) { const q = H[Math.min(i, H.length - 1)], w = 1 + i * 0.035; rp[k].set([q[0] + side.x * w, q[1] + side.y * w, q[2] + side.z * w, q[0] - side.x * w, q[1] - side.y * w, q[2] - side.z * w], i * 6); } m.geometry.attributes.position.needsUpdate = true; const u = m.material.uniforms.uA; u.value += (A - u.value) * Math.min(1, dt * 3); m.visible = u.value > 0.01; });
    },
  };
}
