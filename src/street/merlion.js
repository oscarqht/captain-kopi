import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { V3, loft, ring, mergeGeometries } from '../geo.js';
import { nightGlow } from './kit.js';

const TAU = Math.PI * 2, times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const ball = (x, y, z, rx, ry, rz, s = 20) => { const g = new THREE.SphereGeometry(1, s, Math.round(s * 0.7)); g.scale(rx, ry, rz); g.translate(x, y, z); return g; };
/** A carved lock of mane: fat at the root, curling to a point. */
function curl(pts, r, n = 12, seg = 9) { const c = new THREE.CatmullRomCurve3(pts), f = c.computeFrenetFrames(n); return loft(times(n + 1, (i) => { const t = i / n, w = r * (0.55 + 0.45 * Math.sin(Math.min(1, t * 2.2) * 1.57)) * (1 - 0.86 * t ** 1.8); return ring(c.getPointAt(t), f.normals[i], f.binormals[i], w, w * 0.72, seg); })); }

/** The Merlion for close company: 8.6 m of lion and fish, seen from the park. The flight model is much larger, to read from the air. */
export function buildMerlion() {
  const at = { x: -434.2, z: -371.2 }, group = new THREE.Group(), P = [], shade = []; group.position.set(at.x, 0, at.z); group.rotation.y = 0.06;
  // wave-carved base
  { const g = new THREE.CylinderGeometry(2.7, 3.0, 3.0, 36); g.translate(-0.2, -0.3, 0); P.push(g); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const a = ((i + k * 0.5) / 13) * TAU, d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, 0, d.x), R = 2.75 - k * 0.6, y = 0.95 + k * 0.55, p = (o, h, q) => V3(-0.2, y + h, 0).addScaledVector(d, R + o).addScaledVector(s, q); P.push(curl([p(-0.3, -0.5, -0.5), p(0.1, 0.0, -0.2), p(0.0, 0.62, 0.15), p(-0.3, 0.75, 0.42), p(-0.38, 0.5, 0.5)], 0.36)); }
  // body, scale by scale
  const spine = new THREE.CatmullRomCurve3([V3(-0.55, 1.1, 0), V3(-0.35, 2.4, 0), V3(-0.1, 3.7, 0), V3(0, 4.9, 0), V3(0.12, 6.2, 0)]), girth = (t) => 1.28 + 0.42 * Math.sin(Math.min(1, t * 1.35 + 0.12) * Math.PI) - 0.22 * t;
  P.push(loft(times(25, (i) => { const t = i / 24, r = girth(t); return ring(spine.getPointAt(t), V3(1, 0, 0), V3(0, 0, -1), r, r * 0.94, 28); })));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = V3(0, 0, 1);
  for (let j = 0; j < 17; j++) { const t = 0.05 + (j / 17) * 0.86, c = spine.getPointAt(t), r = girth(t), n = 19; for (let i = 0; i < n; i++) { const a = ((i + (j % 2) / 2) / n) * TAU, d = V3(Math.cos(a), 0, Math.sin(a) * 0.94), g = new THREE.SphereGeometry(1, 9, 6); g.applyMatrix4(M.compose(c.clone().addScaledVector(d, r - 0.02), Q.setFromUnitVectors(Z, V3(d.x, 0.34, d.z).normalize()), V3((r * 3.14 * 1.12) / n, 0.31, 0.12))); P.push(g); } }
  // tail and fins
  P.push(curl([V3(-1.0, 1.3, 0.5), V3(-2.1, 1.4, 1.1), V3(-2.7, 2.2, 1.45), V3(-2.65, 3.1, 1.5), V3(-2.4, 3.6, 1.45)], 0.78, 16, 14));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const k = i / 4; P.push(curl([V3(-2.55, 3.0, 1.48), V3(-2.65 - k * 0.5, 3.7, 1.48 + s * (0.25 + k * 0.45)), V3(-2.7 - k * 0.35, 4.6 - k * 0.7, 1.48 + s * (0.35 + k * 0.95))], 0.2, 9, 8)); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) P.push(curl([V3(0.5, 2.3 + i * 0.16, s * 1.35), V3(0.35, 2.2 + i * 0.3, s * 1.9), V3(-0.25 - i * 0.1, 2.0 + i * 0.45, s * (2.35 - i * 0.1))], 0.17, 9, 8));
  // head
  P.push(ball(0.3, 7.1, 0, 1.18, 1.16, 1.06, 28), ball(1.18, 6.86, 0, 0.8, 0.52, 0.66, 26), ball(1.18, 7.22, 0, 0.82, 0.32, 0.36, 22), ball(1.96, 7.04, 0, 0.25, 0.19, 0.3), ball(1.3, 6.06, 0, 0.62, 0.2, 0.46, 22), ball(0.95, 6.3, 0, 0.5, 0.34, 0.6));
  for (const s of [-1, 1]) {
    P.push(ball(1.7, 6.74, s * 0.27, 0.4, 0.27, 0.34), ball(0.86, 6.78, s * 0.72, 0.5, 0.46, 0.36), ball(0.2, 8.12, s * 0.82, 0.2, 0.36, 0.32), ball(1.12, 7.56, s * 0.5, 0.42, 0.13, 0.3), ball(1.14, 7.2, s * 0.6, 0.26, 0.08, 0.2));
    shade.push(ball(1.24, 7.37, s * 0.53, 0.17, 0.15, 0.16, 16), ball(0.33, 8.12, s * 0.84, 0.1, 0.22, 0.18, 12), ball(2.17, 6.98, s * 0.12, 0.05, 0.06, 0.07, 10));
    for (const [x, y, h] of [[1.86, 6.5, -0.24], [1.72, 6.28, 0.2]]) { const g = new THREE.ConeGeometry(0.06, Math.abs(h), 8); if (h < 0) g.rotateX(Math.PI); g.translate(x, y, s * 0.26); P.push(g); }
  }
  shade.push(ball(1.28, 6.4, 0, 0.66, 0.2, 0.44, 20));
  // mane, four rows deep
  for (let k = 0; k < 4; k++) { const n = 15; for (let i = 0; i < n; i++) { const a = ((i + (k % 2) / 2) / n) * TAU, u = Math.cos(a), v = Math.sin(a), R = 1.02 + k * 0.1, o = V3(0.62 - k * 0.42, 7.0 + u * R, v * R), drop = 0.55 + 0.35 * k; P.push(curl([o, o.clone().add(V3(-0.28, u * 0.42, v * 0.42)), o.clone().add(V3(-0.6, u * 0.45 - drop * 0.45, v * 0.62)), o.clone().add(V3(-0.62, u * 0.22 - drop, v * 0.66)), o.clone().add(V3(-0.3, u * 0.1 - drop * 1.18, v * 0.74))], 0.33 - k * 0.012, 13, 9)); } }
  const clean = (l) => mergeGeometries(l.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })), stone = new THREE.Mesh(clean(P), nightGlow(new THREE.MeshStandardMaterial({ color: '#efece2', roughness: 0.68 }), 'diffuseColor.rgb*vec3(1.,.93,.80)*uNight*.42')), dark = new THREE.Mesh(clean(shade), new THREE.MeshStandardMaterial({ color: '#4a463e', roughness: 0.8 }));
  stone.castShadow = stone.receiveShadow = dark.receiveShadow = true; group.add(stone, dark);
  // the jet, breaking up as it falls into the bay
  const arc = (t) => V3(1.95 + t * 8.6, 6.42 + t * 1.7 - t * t * 8.3, 0), water = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uLight: U.uLight, uZen: U.uZen, uNight: U.uNight },
    vertexShader: 'varying vec2 v; varying vec3 n; void main(){ v=uv; n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${NOISE_GLSL}\nvarying vec2 v; varying vec3 n; uniform float uTime,uNight; uniform vec3 uLight,uZen; void main(){ float s=vnoise(vec2(v.x*9.,v.y*26.-uTime*11.))*.6+vnoise(vec2(v.x*23.,v.y*70.-uTime*19.))*.4; float a=mix(.86,.50,v.y)*smoothstep(.10+.42*v.y,.62+.2*v.y,s+.28*(1.-v.y)); a*=smoothstep(1.,.93,v.y); vec3 c=uZen*1.5+uLight*(.10+.13*abs(n.y))+vec3(.55,.68,.80)*uNight*.35; gl_FragColor=vec4(c*(.8+.4*s),a); }`,
  });
  for (const k of [1, 0.55]) group.add(new THREE.Mesh(loft(times(31, (i) => { const t = i / 30, r = k * (0.15 + 0.5 * t ** 1.6); return ring(arc(t), V3(0, 0, 1), V3(0.75 * (1 - t) + 0.9 * t, 0.6 * (1 - t) + 0.2, 0).normalize(), r, r * 0.9, 14); }), { caps: false }), water));
  const splash = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: water.uniforms, vertexShader: 'varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `${NOISE_GLSL}\nvarying vec2 v; uniform float uTime,uNight; uniform vec3 uLight,uZen; void main(){ float r=length(v)*2.,k=fract(r*2.4-uTime*.9); float a=smoothstep(1.,.15,r)*(.35*smoothstep(.55,.95,k)+.75*smoothstep(.45,.75,vnoise(v*34.+uTime*3.))*smoothstep(.55,.0,r)); if(a<.01) discard; gl_FragColor=vec4(uZen*1.6+uLight*.13+vec3(.5,.6,.7)*uNight*.3,a); }` }));
  splash.position.set(10.4, 0.06, 0); group.add(splash);
  return { group, x: at.x, z: at.z, update() {} }; // spray and mist: effects.js
}
