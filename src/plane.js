import * as THREE from 'three';
import { V3, loft, ring, tube, rod, mergeGeometries } from './geo.js';

const BLUE = '#0b57c9', CREAM = '#f7f5ef', RED = '#d8322c';

function livery() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); // x: around (0 = right side, .25 top, .5 left, .75 belly), y: tail (bottom) to nose (top)
  g.fillStyle = CREAM; g.fillRect(0, 0, 2048, 1024);
  g.fillStyle = BLUE; g.fillRect(1180, 0, 720, 1024); g.fillRect(0, 0, 2048, 150); // belly and cowl
  g.fillStyle = RED; for (const x of [0, 2048, 1024]) g.fillRect(x - 34, 0, 40, 1024); g.fillRect(0, 150, 2048, 16);
  g.fillStyle = CREAM; g.fillRect(1080, 166, 18, 860); g.fillRect(1998, 166, 18, 860);
  g.strokeStyle = 'rgba(30,40,60,.20)'; g.lineWidth = 2; for (const y of [150, 268, 402, 540, 690, 830, 930]) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); }
  g.fillStyle = 'rgba(30,40,60,.28)'; for (const y of [142, 276, 410, 548, 698, 838]) for (let x = 0; x < 2048; x += 14) g.fillRect(x, y, 2.4, 2.4);
  const word = (x, flip) => { g.save(); g.translate(x, 700); g.transform(0, flip ? -1 : 1, flip ? -1 : 1, 0, 0, 0); g.scale(0.62, 1); g.fillStyle = BLUE; g.font = '700 84px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('9V-KPI', 0, 0); g.restore(); };
  word(170, true); word(856, false);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}
function wingTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = CREAM; g.fillRect(0, 0, 2048, 512); for (const x of [0, 2048]) { g.fillStyle = BLUE; g.fillRect(x - 210, 0, 420, 512); g.fillStyle = RED; g.fillRect(x ? x - 232 : 210, 0, 22, 512); }
  g.strokeStyle = 'rgba(30,40,60,.18)'; g.lineWidth = 2; for (let x = 60; x < 2048; x += 107) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (const x of [470, 1578]) { // anchor roundel
    g.fillStyle = BLUE; g.beginPath(); g.ellipse(x, 256, 104, 134, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 256, 84, 108, 0, 0, 7); g.fill();
    g.save(); g.translate(x, 256); g.scale(0.78, 1); g.strokeStyle = BLUE; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.arc(0, -58, 16, 0, 7); g.moveTo(0, -40); g.lineTo(0, 66); g.moveTo(-32, -18); g.lineTo(32, -18); g.moveTo(-56, 20); g.quadraticCurveTo(-44, 66, 0, 68); g.quadraticCurveTo(44, 66, 56, 20); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** A stubby 1930s-style racing floatplane. Nose points to -Z; origin is the centre of mass. */
export function createPlane() {
  const root = new THREE.Group(), X = V3(1, 0, 0), Y = V3(0, 1, 0);
  const paint = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2, ...o });
  const A = (g, m, p = root) => { const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; p.add(k); return k; };
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ced3', metalness: 0.95, roughness: 0.24 }), black = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.5, metalness: 0.4 }), leather = new THREE.MeshStandardMaterial({ color: '#7a4526', roughness: 0.62 });
  const cream = paint({ color: CREAM }), blue = paint({ color: BLUE }), red = paint({ color: RED });

  const S = [[5.6, 0.42, 0.10, 0.16], [5.0, 0.38, 0.24, 0.32], [3.6, 0.26, 0.50, 0.58], [2.0, 0.12, 0.82, 0.86], [0.6, 0.02, 1.05, 1.02], [-0.6, 0, 1.13, 1.06], [-1.9, 0, 1.12, 1.08], [-2.9, 0, 1.08, 1.08], [-3.5, 0, 1.02, 1.02], [-3.75, 0, 0.86, 0.86]];
  const fc = new THREE.CatmullRomCurve3(S.map(([z, y, a]) => V3(a, y, z))), fb = new THREE.CatmullRomCurve3(S.map(([z, y, a, b]) => V3(b, y, z))), rings = [];
  for (let i = 0; i <= 44; i++) { const p = fc.getPoint(i / 44), q = fb.getPoint(i / 44); rings.push(ring(V3(0, p.y, p.z), X, Y, p.x, q.x, 40, 0.92)); }
  const fg = loft(rings, { caps: true }); { const u = fg.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  A(fg, paint({ map: livery(), color: '#ffffff' }));

  // radial engine and three-blade propeller
  const en = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; en.push(rod(V3(Math.cos(a) * 0.2, Math.sin(a) * 0.2, -3.86), V3(Math.cos(a) * 0.72, Math.sin(a) * 0.72, -3.86), 0.13, 0.15, 10)); for (let k = 0; k < 4; k++) { const t = new THREE.CylinderGeometry(0.175, 0.175, 0.022, 12); t.rotateZ(a - Math.PI / 2); t.translate(Math.cos(a) * (0.36 + k * 0.09), Math.sin(a) * (0.36 + k * 0.09), -3.86); en.push(t); } }
  A(mergeGeometries(en), black); A(new THREE.TorusGeometry(0.95, 0.11, 14, 48), metal).position.z = -3.72;
  const hub = new THREE.CylinderGeometry(0.2, 0.3, 0.4, 20); hub.rotateX(-Math.PI / 2); A(hub, metal).position.z = -4.0;
  for (const s of [-1, 1]) A(tube([V3(s * 0.7, -0.66, -3.3), V3(s * 1.02, -0.72, -2.8), V3(s * 1.12, -0.7, -1.9)], 0.085, 16, 10), new THREE.MeshStandardMaterial({ color: '#8a6a52', metalness: 0.85, roughness: 0.38 }));
  const prop = new THREE.Group(); prop.position.z = -4.3; root.add(prop);
  const sp = new THREE.SphereGeometry(0.3, 24, 14, 0, 6.2832, 0, Math.PI / 2); sp.rotateX(-Math.PI / 2); sp.scale(1, 1, 1.7); A(sp, red, prop);
  const bl = []; for (let i = 0; i < 3; i++) { const R = []; for (let j = 0; j <= 9; j++) { const t = j / 9, tw = 0.95 - t * 0.7, w = 0.17 * Math.sin(Math.min(1, t * 1.25 + 0.2) * 2.5) + 0.02; R.push(ring(V3(0, 0.2 + t * 1.75, 0), V3(Math.cos(tw), 0, Math.sin(tw)), V3(-Math.sin(tw), 0, Math.cos(tw)), w, 0.028, 12)); } const g = loft(R); g.rotateZ((i / 3) * 6.2832); bl.push(g); }
  const blades = A(mergeGeometries(bl), new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.35, side: THREE.DoubleSide }), prop);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.98, 56), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uA,uT; void main(){ float r=length(v)/1.98,a=atan(v.y,v.x); float s=.5+.5*sin(a*3.+uT*5.); float tip=smoothstep(.90,.92,r)*(1.-smoothstep(.985,1.,r)); vec3 c=mix(vec3(.10,.09,.08),vec3(.95,.72,.15),tip); gl_FragColor=vec4(c,uA*(.10+.15*s*s+tip*.30)*(1.-smoothstep(.985,1.,r))); }' }));
  disc.position.z = -4.3; root.add(disc);

  // wing: one tapered, slightly raised plank with rounded tips
  const foil = (c, chord, th) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 6.2832, x = Math.cos(a), y = Math.sin(a), k = (1 - x) / 2; return c.clone().add(V3(0, y * th * (0.35 + 1.1 * Math.sqrt(1 - k)) * (y < 0 ? 0.45 : 1), -x * chord / 2)); });
  const wing = (span, c0, c1, th, dih, z0, y0, n = 36) => { const R = []; for (let i = 0; i <= n; i++) { const s = -Math.cos((i / n) * Math.PI), a = Math.abs(s), tip = Math.sqrt(Math.max(0.0004, 1 - a ** 7)); R.push(foil(V3(s * span, y0 + a * span * dih, z0 + a * 0.25), (c0 + (c1 - c0) * a) * tip, th * (1 - 0.55 * a) * tip)); } const g = loft(R), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / span / 2 + 0.5, 0.5 - (p.getZ(i) - z0) / c0); return g; };
  A(wing(6.7, 2.35, 1.65, 0.2, 0.055, -0.95, -0.42), paint({ map: wingTexture() }));
  A(wing(2.35, 1.35, 0.9, 0.09, 0.02, 4.85, 0.5, 20), blue);
  { const R = []; for (let i = 0; i <= 14; i++) { const t = i / 14, e = Math.sqrt(Math.max(0.001, 1 - t ** 5)); R.push(ring(V3(0, 0.45 + t * 1.75, 5.0 + t * 0.32), V3(0, 0, 1), V3(1, 0, 0), (0.98 - 0.32 * t) * e, 0.085 * (1 - 0.5 * t) * e + 0.004, 20)); } A(loft(R), blue); const st = R.slice(5, 8).map((r) => r.map((p) => p.clone().multiply(V3(1.12, 1, 1)))); A(loft(st, { caps: false }), cream); }
  // navigation lights
  const lamp = (c, x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 5 })); m.position.set(x, -0.05, -0.9); root.add(m); return m; }; lamp('#ff2a20', -6.66); lamp('#22e07a', 6.66);

  // twin floats
  for (const s of [-1, 1]) {
    const R = []; for (let i = 0; i <= 30; i++) { const t = i / 30, z = -4.3 + t * 7.8, w = 0.46 * Math.min(1, Math.sqrt(t * 5 + 0.01)) * (1 - 0.72 * Math.max(0, t - 0.55) ** 1.3 * 2.2), up = 0.42 * Math.max(0, 1 - t * 5) ** 2 + 0.34 * Math.max(0, t - 0.6); R.push(ring(V3(s * 1.95, -2.35 + up, z), X, Y, Math.max(0.03, w), Math.max(0.03, w * 0.92 - (t > 0.56 ? 0.05 : 0)), 22, 0.82)); }
    A(loft(R), cream); const k = R.map((r) => r.filter((_, i) => i > 11 || i === 0).map((p) => p.clone().sub(V3(s * 1.95, 0, 0)).multiplyScalar(1).multiply(V3(1.025, 1, 1)).add(V3(s * 1.95, -0.018, 0)))); A(loft(k, { caps: false, closed: false }), new THREE.MeshPhysicalMaterial({ color: BLUE, roughness: 0.32, clearcoat: 1, side: THREE.DoubleSide }));
    const f = V3(s * 1.95, -2.0, 0); A(mergeGeometries([rod(f.clone().setZ(-2.6), V3(s * 0.75, -0.7, -2.3), 0.075), rod(f.clone().setZ(0.7), V3(s * 0.8, -0.65, 0.3), 0.075), rod(f.clone().setZ(-2.6), V3(s * 1.9, -0.42, -1.4), 0.06), rod(f.clone().setZ(0.7), V3(s * 1.9, -0.42, -0.7), 0.06), rod(f.clone().setZ(0.7), V3(s * 0.75, -0.7, -2.3), 0.045)]), metal);
  }
  A(mergeGeometries([rod(V3(-1.95, -2.0, -2.6), V3(1.95, -2.0, -2.6), 0.055), rod(V3(-1.95, -2.0, 0.7), V3(1.95, -2.0, 0.7), 0.055)]), metal);

  // open cockpit
  const ck = new THREE.Group(); ck.position.set(0, 0.92, 0.35); root.add(ck);
  { const p = Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * 6.2832; return V3(Math.cos(a) * 0.78, 0.10 - 0.16 * Math.cos(a) ** 2 - 0.05 * Math.sin(a), Math.sin(a) * 0.92); }); A(tube(p, 0.1, 60, 12, true), leather, ck); const pit = new THREE.CircleGeometry(0.8, 32); pit.rotateX(-Math.PI / 2); pit.scale(0.96, 1, 1.12); A(pit, new THREE.MeshStandardMaterial({ color: '#120d0a', roughness: 1 }), ck).position.y = 0.02; }
  { const rows = []; for (let i = 0; i <= 6; i++) { const t = i / 6; rows.push(Array.from({ length: 21 }, (_, j) => { const a = -1.15 + (j / 20) * 2.3; return V3(Math.sin(a) * (0.82 - 0.10 * t), 0.02 + t * (0.62 * Math.cos(a * 0.75)), -0.86 - Math.cos(a) * 0.5 + t * 0.24); })); }
    const gl = new THREE.Mesh(loft(rows, { caps: false, closed: false }), new THREE.MeshPhysicalMaterial({ color: '#dff0f5', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false })); gl.renderOrder = 3; ck.add(gl); A(tube(rows[6], 0.022, 30, 8), metal, ck); }
  { const w = new THREE.Group(); w.position.set(0, 0.24, -0.68); w.rotation.x = -0.35; ck.add(w); const h = new THREE.MeshStandardMaterial({ color: '#8a5229', roughness: 0.4 }); A(new THREE.TorusGeometry(0.25, 0.028, 8, 32), h, w); const sp2 = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; sp2.push(rod(V3(), V3(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0), 0.016, 0.02, 6)); } A(mergeGeometries(sp2), h, w); root.userData.helm = w; }
  root.traverse((o) => o.layers.enable(1));
  return {
    root, prop, cockpit: ck, helm: root.userData.helm,
    update(t, dt, thr, roll) { prop.rotation.z -= dt * (4 + thr * 46); blades.visible = thr < 0.3; disc.material.uniforms.uA.value = Math.min(1, thr * 2.2); disc.material.uniforms.uT.value = t * 3; root.userData.helm.rotation.z = -roll * 1.1; },
  };
}
