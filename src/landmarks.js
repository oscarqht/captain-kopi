import * as THREE from 'three';
import { U, NOISE_GLSL } from './env.js';
import { facadeMaterial, rnd } from './city.js';
import { field } from './world.js';
import { V3, loft, ring, tube, rod, mergeGeometries } from './geo.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
/** Adds night-time light to a material; expr is GLSL that may use vW (world position), uTime and N1(vec2) noise. */
function glow(mat, expr, colour = '') {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvW=(modelMatrix*q).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec3 vW; uniform float uNight,uTime;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uNight*(${expr});`);
  };
  mat.customProgramCacheKey = () => expr + colour;
  return mat;
}

/** Vertical rings of [x,z] points at given heights, skinned with the procedural windows. */
function facadeLoft(rings, type, color, seed) {
  const c = new THREE.Color(color), P = [], N = [], C = [], I = [], W = [], X = [], H = rings[rings.length - 1].y - rings[0].y, n = rings[0].p.length;
  for (let i = 0; i < n; i++) {
    let u = 0; for (let k = 0; k < i; k++) u += Math.hypot(rings[0].p[k][0] - rings[0].p[k + 1][0], rings[0].p[k][1] - rings[0].p[k + 1][1]);
    const j = (i + 1) % n, l = Math.hypot(rings[0].p[i][0] - rings[0].p[j][0], rings[0].p[i][1] - rings[0].p[j][1]);
    for (let r = 0; r < rings.length - 1; r++) {
      const A = rings[r], B = rings[r + 1], a = V3(A.p[i][0], A.y, A.p[i][1]), b = V3(A.p[j][0], A.y, A.p[j][1]), d = V3(B.p[j][0], B.y, B.p[j][1]), e = V3(B.p[i][0], B.y, B.p[i][1]);
      const nn = d.clone().sub(a).cross(b.clone().sub(a)).normalize(), k = P.length / 3;
      for (const q of [a, b, d, e]) { P.push(q.x, q.y, q.z); N.push(nn.x, nn.y, nn.z); C.push(c.r * 255, c.g * 255, c.b * 255, 255); I.push(type, seed, Math.min(255, H / 2), 0); }
      W.push(u, A.y, u + l, A.y, u + l, B.y, u, B.y); X.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  }
  const T = rings[rings.length - 1], k = P.length / 3; for (const p of T.p) { P.push(p[0], T.y, p[1]); N.push(0, 1, 0); C.push(120, 118, 112, 255); I.push(4, seed, 3, 255); W.push(0, 0); }
  for (let i = 1; i < n - 1; i++) X.push(k, k + i + 1, k + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C), 4, true));
  g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(I), 4)); g.setAttribute('aWall', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(X); return g;
}

export function createLandmarks(helixPts, detail) {
  const G = new THREE.Group(), anim = [], merlion = []; // merlion: parts Street Play swaps for its own
  const box = detail.box, CREAM = [0.72, 0.7, 0.65], GLASS = [0.3, 0.42, 0.46];
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; G.add(m); return m; };
  const white = std('#f1efe9', { roughness: 0.42 }), steel = std('#dfe3e6', { roughness: 0.35, metalness: 0.4 }), dark = std('#26313a', { roughness: 0.2, metalness: 0.5 });

  // ------------------------------------------------ Marina Bay Sands
  {
    const H = 193, tw = [[187, 92, 57, -102, 68], [244, -10, 44, -100, 62], [275, -107, 31, -97, 56]], parts = [];
    tw.forEach(([cx, cz, dx, dz, L], t) => {
      const l = Math.hypot(dx, dz), sx = dx / l, sz = dz / l, nx = sz, nz = -sx; // n points west across the bay
      const slab = (inner, outer) => {
        const R = []; for (let i = 0; i <= 18; i++) {
          const y = (i / 18) * H, k = 1 - i / 18, a = inner(k), b = outer(k), q = (s, n) => [cx + sx * s + nx * n, cz + sz * s + nz * n], h = L / 2 - 1.5 * k;
          R.push({ y, p: [q(-h, a), q(-h, b), q(h, b), q(h, a)] });
        } return R;
      };
      const splay = [27, 24, 19][t];
      parts.push(facadeLoft(slab((k) => 0.6 + 2 * k, (k) => 13.5 + 5 * k * k), 2, '#d9dcd9', 60 + t * 31), facadeLoft(slab((k) => -12.5 - splay * k ** 2.6, (k) => -1 - splay * k ** 2.1), 2, '#e4e0d6', 74 + t * 23));
      const ledge = (n, y, out) => { box(cx + nx * (n + out * 0.7), y, cz + nz * (n + out * 0.7), sx, sz, L - 3, 0.28, 1.5, CREAM); box(cx + nx * (n + out * 1.4), y + 0.6, cz + nz * (n + out * 1.4), sx, sz, L - 3, 0.9, 0.09, GLASS); };
      for (let y = 8; y < H - 3; y += 3.5) { const k = 1 - y / H; ledge(13.5 + 5 * k * k, y, 1); ledge(-12.5 - splay * k ** 2.6, y, -1); }
      for (const n of [-26, -2, 16]) for (let j = -3; j <= 3; j++) box(cx + sx * j * (L / 7) + nx * n, 6.2, cz + sz * j * (L / 7) + nz * n, sx, sz, L / 9, 0.5, 5, CREAM);
      for (let s = -L / 2; s <= L / 2; s += 6) for (let n = -34; n <= 18; n += 5) field.stamp(cx + sx * s + nx * n, cz + sz * s + nz * n, n < -14 ? 110 : H, 3);
    });
    const tm = add(mergeGeometries(parts), facadeMaterial()); tm.receiveShadow = true;
    // atrium infill between the splayed legs
    const curve = new THREE.CatmullRomCurve3([[156, 140], [187, 92], [244, -10], [275, -107], [298, -188]].map(([x, z]) => V3(x, 0, z))), secs = [], pool = [], deck = [];
    const up = V3(0, 1, 0);
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, p = curve.getPointAt(t), d = curve.getTangentAt(t), n = V3(d.z, 0, -d.x), e = Math.min(1, Math.sin(Math.min(t * 5, (1 - t) * 3.2, Math.PI / 2))), w = 3 + 17 * e, dep = 2 + 8.5 * e;
      const c = p.clone().setY(203 + 1.2 * Math.sin(t * Math.PI)), R = [];
      for (let j = 0; j < 20; j++) { const a = (j / 20) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); R.push(c.clone().addScaledVector(n, x * w).addScaledVector(up, y > 0 ? Math.min(1.3, y * 5) : y * dep)); }
      secs.push(R);
      if (t > 0.1 && t < 0.62) pool.push([c.clone().addScaledVector(n, w - 1).setY(c.y + 1.75), c.clone().addScaledVector(n, w - 9).setY(c.y + 1.75)]);
      deck.push([c.clone().addScaledVector(n, w - 3).setY(c.y + 1.42), c.clone().addScaledVector(n, -w + 1).setY(c.y + 1.42)]);
    }
    add(loft(secs), glow(std('#e9e8e3', { roughness: 0.38, metalness: 0.15 }), 'vec3(1.,.86,.64)*(.10+.5*smoothstep(203.2,204.4,vW.y))'));
    const strip = (rows) => { const g = loft(rows, { caps: false, closed: false }); return g; };
    add(strip(pool.map(([a, b]) => [b, a])), glow(new THREE.MeshStandardMaterial({ color: '#2fb7c6', roughness: 0.06, side: THREE.DoubleSide }), 'vec3(.10,.75,.85)*1.3'), false);
    { const S = curve.getSpacedPoints(40); field.solids.push((p) => p.y > 191 && p.y < 208 && S.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 17)); }
    add(strip(deck.map(([a, b]) => [b, a])), glow(std('#a8825a', { side: THREE.DoubleSide }), 'vec3(1.,.6,.3)*.25*step(.6,N)', 'float N=vnoise(vW.xz*.3); diffuseColor.rgb*=.7+.5*step(.5,fract((vW.x+vW.z)*.6)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.13,.035),step(.68,vnoise(vW.xz*.22+4.)));'), false);
    const palms = []; for (let i = 0; i < 46; i++) { const t = 0.08 + rnd() * 0.84, p = curve.getPointAt(t), d = curve.getTangentAt(t), o = -2 - rnd() * 11; const b = new THREE.IcosahedronGeometry(1.7 + rnd() * 1.2, 1); b.scale(1, 0.8, 1); b.translate(p.x + d.z * o, 209 + rnd() * 2, p.z - d.x * o); palms.push(b); }
    add(mergeGeometries(palms), std('#3f6a2c', { roughness: 0.95 }));
  }

  // ------------------------------------------------ ArtScience Museum: ten lotus fingers
  {
    const c = V3(85, 0, -283), body = [], tips = [], hs = [52, 47, 40, 32, 25, 21, 24, 31, 39, 47];
    for (let f = 0; f < 10; f++) {
      const a = (f / 10) * Math.PI * 2 + 0.9, rd = V3(Math.cos(a), 0, Math.sin(a)), sd = V3(-Math.sin(a), 0, Math.cos(a)), h = hs[f], R = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, r = 5 + 33 * Math.sin(t * 1.35), y = 5 + h * t ** 1.75, tan = V3().addScaledVector(rd, 44 * Math.cos(t * 1.35)).add(V3(0, 1.75 * h * Math.max(t, 0.02) ** 0.75, 0)).normalize(), nr = sd.clone().cross(tan).normalize();
        R.push(ring(c.clone().addScaledVector(rd, r).setY(y), sd, nr, 1.6 + r * 0.29 * (1 - 0.32 * t), 1.6 + 4.2 * Math.sin(Math.min(1, t * 1.2 + 0.12) * 2.2), 16, 0.8));
      }
      body.push(loft(R)); const last = R[14], ct = last.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / 16), dir = last[0].clone().sub(ct).cross(last[4].clone().sub(ct)).normalize();
      if (dir.dot(rd) < 0) dir.negate(); const k = last.map((p) => p.clone().lerp(ct, 0.2).addScaledVector(dir, 0.35)); tips.push(loft([k, k.map((p) => p.clone().addScaledVector(dir, 0.3))]));
    }
    add(mergeGeometries(body), glow(std('#f4f1ea', { roughness: 0.4, side: THREE.DoubleSide }), 'mix(vec3(.9,.35,.75),vec3(.35,.55,1.),.5+.5*sin(uTime*.25+vW.y*.05))*.42*smoothstep(55.,4.,vW.y)'));
    add(mergeGeometries(tips), glow(dark.clone(), 'vec3(1.,.8,.5)*1.2'));
    const pond = new THREE.CylinderGeometry(44, 45, 1.6, 48); pond.translate(c.x, 0.8, c.z); add(pond, std('#1f5a58', { roughness: 0.08 }), false); field.stamp(c.x, c.z, 48, 32);
  }

  // ------------------------------------------------ Singapore Flyer
  {
    const c = V3(515, 90, -653), ax = V3(112, 0, -87).normalize(), wheel = new THREE.Group(), R = 75, nrm = V3(-ax.z, 0, ax.x), bits = [];
    for (const o of [-1.6, 1.6]) { const t = new THREE.TorusGeometry(R, 0.55, 6, 120); t.translate(0, 0, o); bits.push(t); }
    for (let i = 0; i < 112; i++) { const a = (i / 112) * 6.2832, p = V3(Math.cos(a) * R, Math.sin(a) * R, -1.6), q = V3(Math.cos(a + 0.056) * R, Math.sin(a + 0.056) * R, 1.6); bits.push(rod(p, q, 0.16, 0.16, 4)); }
    for (let i = 0; i < 56; i++) { const a = (i / 56) * 6.2832; bits.push(rod(V3(0, 0, i % 2 ? 4 : -4), V3(Math.cos(a) * R, Math.sin(a) * R, i % 2 ? 1.4 : -1.4), 0.09, 0.09, 3)); }
    const hub = new THREE.CylinderGeometry(2.4, 2.4, 13, 20); hub.rotateX(Math.PI / 2); bits.push(hub);
    const w = new THREE.Mesh(mergeGeometries(bits), glow(steel.clone(), 'mix(vec3(.25,.55,1.),vec3(1.,.4,.7),.5+.5*sin(uTime*.4+vW.y*.05))*1.1')); w.castShadow = true; wheel.add(w);
    const cg = new THREE.CapsuleGeometry(1.9, 3.6, 6, 14); cg.rotateX(Math.PI / 2);
    const caps = new THREE.InstancedMesh(cg, glow(new THREE.MeshStandardMaterial({ color: '#8fb3c4', roughness: 0.1, metalness: 0.6 }), 'vec3(1.,.85,.6)*.9'), 28); caps.castShadow = true; caps.frustumCulled = false; wheel.add(caps);
    wheel.position.copy(c); wheel.lookAt(c.clone().add(nrm)); G.add(wheel); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    anim.push((t) => { const a0 = t * 0.018; w.rotation.z = a0; for (let i = 0; i < 28; i++) { const a = a0 + (i / 28) * 6.2832; caps.setMatrixAt(i, M.compose(V3(Math.cos(a) * (R + 3.4), Math.sin(a) * (R + 3.4), 0), Q.setFromEuler(E), V3(1, 1, 1))); } caps.instanceMatrix.needsUpdate = true; });
    const legs = []; for (const s of [-1, 1]) for (const k of [-1, 1]) legs.push(rod(c.clone().addScaledVector(ax, s * 26).addScaledVector(nrm, k * 20).setY(0), c.clone().addScaledVector(nrm, k * 6), 1.5, 1.1, 12));
    add(mergeGeometries(legs), white);
    // the wheel is open: only its rim, hub and legs are solid, so you can fly straight through
    field.solids.push((p) => { const dx = p.x - c.x, dz = p.z - c.z, off = Math.abs(dx * nrm.x + dz * nrm.z); if (off > 9 || p.y > 172) return false; const r = Math.hypot(dx * ax.x + dz * ax.z, p.y - c.y); return (off < 3.5 && r > R - 3.5 && r < R + 6) || r < 5; });
    const plat = new THREE.CylinderGeometry(20, 21, 2, 40); plat.scale(1.5, 1, 0.55); plat.rotateY(Math.atan2(87, 112)); plat.translate(c.x, 13.6, c.z); add(plat, white);
  }

  // ------------------------------------------------ Esplanade: two spiky durians
  {
    const spike = new THREE.ConeGeometry(1.25, 2.6, 3, 1); spike.rotateX(Math.PI / 2); spike.translate(0, 0, 0.9);
    const sm = glow(std('#d8cfbb', { metalness: 0.55, roughness: 0.34, flatShading: true }), 'vec3(1.,.62,.26)*.16'), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    for (const [x, z, rx, rz, h, rot] of [[-369, -650, 50, 36, 33, 0.35], [-330, -741, 53, 37, 35, 1.25]]) {
      const g = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(rx, h, rz); g.rotateY(-rot); g.translate(x, 0, z); add(g, glow(std('#5b5a50', { roughness: 0.15, metalness: 0.6 }), 'vec3(1.,.66,.3)*.55'));
      const L = []; for (let i = 0; i < 26; i++) { const p = ((i + 0.6) / 27) * 1.5, m = Math.max(5, Math.round(96 * Math.sin(p))); for (let j = 0; j < m; j++) L.push([p, ((j + (i % 2) / 2) / m) * 6.2832]); }
      const im = new THREE.InstancedMesh(spike, sm, L.length); im.castShadow = im.receiveShadow = true;
      L.forEach(([p, a], i) => { const n = V3(Math.sin(p) * Math.cos(a), Math.cos(p), Math.sin(p) * Math.sin(a)), q = V3(n.x * rx, n.y * h, n.z * rz).applyAxisAngle(V3(0, 1, 0), -rot), d = V3(n.x / rx, n.y / h, n.z / rz).applyAxisAngle(V3(0, 1, 0), -rot).normalize(); d.y -= 0.35; d.normalize(); im.setMatrixAt(i, M.compose(q.add(V3(x, 0, z)), Q.setFromUnitVectors(V3(0, 0, 1), d), V3(1, 1, 1).multiplyScalar(0.8 + 0.7 * Math.sin(p)))); });
      im.computeBoundingSphere(); G.add(im); field.stamp(x, z, h, 40);
    }
  }

  // ------------------------------------------------ Gardens by the Bay: conservatories
  for (const [x, z, len, wid, h, rot, peak] of [[688, -113, 86, 46, 38, 0.32, 0.35], [839, -42, 56, 42, 58, 0.5, 0.2]]) {
    const q = (s, a) => { const e = Math.sqrt(Math.max(0, 1 - s * s)), lean = peak * h * 0.5 * e, c = Math.cos(a), y = Math.sin(a); return V3(s * len, y ** 0.85 * h * e ** 0.8, c * wid * e + lean * y).applyAxisAngle(V3(0, 1, 0), rot).add(V3(x, 0, z)); };
    const rows = []; for (let i = 0; i <= 40; i++) { const s = -0.998 + (i / 40) * 1.996; rows.push(Array.from({ length: 21 }, (_, j) => q(s, (j / 20) * Math.PI))); }
    const g = loft(rows, { caps: false, closed: false });
    add(g, glow(new THREE.MeshStandardMaterial({ color: '#8fb4b4', roughness: 0.07, metalness: 0.55, side: THREE.DoubleSide }), 'mix(vec3(.5,1.,.65),vec3(.75,.6,1.),smoothstep(0.,50.,vW.y))*.30*(.6+.6*vnoise(vW.xz*.12))', 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.22,.08),smoothstep(26.,2.,vW.y)*.55*(.5+vnoise(vW.xz*.15)));'));
    const ribs = []; for (let i = 1; i < 22; i++) { const s = -0.97 + (i / 22) * 1.94; ribs.push(tube(Array.from({ length: 13 }, (_, j) => q(s, (j / 12) * Math.PI).add(V3(0, 0.5, 0))), 0.5, 20, 5)); }
    for (const a of [0.5, 1, 1.57, 2.1, 2.6]) ribs.push(tube(Array.from({ length: 15 }, (_, i) => q(-0.97 + (i / 14) * 1.94, a)), 0.22, 30, 4));
    add(mergeGeometries(ribs), white); field.stamp(x, z, h, wid * 0.9);
  }

  // ------------------------------------------------ Supertree Grove
  {
    const wood = [], br = [], cr = [], spots = [[601, 177, 50], [566, 158, 42], [632, 150, 42], [640, 196, 37], [574, 205, 37], [610, 226, 30], [540, 186, 30], [660, 172, 30], [598, 132, 34], [545, 226, 25], [650, 232, 25], [676, 205, 27], [470, 250, 30], [492, 276, 26], [455, 282, 24], [742, 92, 30], [766, 112, 25], [728, 122, 24]];
    for (const [x, z, h] of spots) {
      const r = h * 0.075, R = []; for (let i = 0; i <= 14; i++) { const t = i / 14; R.push(ring(V3(x, t * h * 0.92, z), V3(1, 0, 0), V3(0, 0, -1), r * (1.35 - 1.0 * Math.sin(t * 1.9)) + r * 1.5 * t ** 6, r * (1.35 - 1.0 * Math.sin(t * 1.9)) + r * 1.5 * t ** 6, 14)); }
      wood.push(loft(R)); const n = 26, W = h * 0.34;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, at = (k) => { const q = r * 0.5 + (W - r * 0.5) * k ** 1.25; return V3(x + Math.cos(a + k * 0.25) * q, h * (0.72 + 0.28 * Math.sin(Math.min(1, k * 1.1) * 1.5)), z + Math.sin(a + k * 0.25) * q); }; for (let j = 0; j < 4; j++) br.push(rod(at(j / 4), at((j + 1) / 4), 0.26 - j * 0.045, 0.21 - j * 0.045, 4)); }
      for (const k of [0.55, 0.8, 1]) { const t = new THREE.TorusGeometry(r * 0.5 + (W - r * 0.5) * k ** 1.25, 0.14, 4, 40); t.rotateX(Math.PI / 2); t.translate(x, h * (0.72 + 0.28 * Math.sin(Math.min(1, k * 1.1) * 1.5)), z); cr.push(t); }
      field.stamp(x, z, h, W * 0.7);
    }
    const hue = '(.5+.5*cos(6.2831*(vec3(.72,.42,.12)+floor(vW.x/36.)*.17+uTime*.03)))';
    add(mergeGeometries(wood), glow(std('#5a4a55', { roughness: 0.95 }), `${hue}*.55*smoothstep(0.,45.,vW.y)`, 'float vn=vnoise(vec2(atan(vW.x*.2,vW.z*.2)*30.+vW.x,vW.y)*.9); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.07,.15,.04),vec3(.22,.08,.16),step(.62,vn)),.85);'));
    add(mergeGeometries([...br, ...cr]), glow(std('#8d5a78', { roughness: 0.5 }), `${hue}*1.5`));
    const sk = []; for (let i = 0; i <= 24; i++) { const a = -2.9 + (i / 24) * 2.6; sk.push(V3(603 + Math.cos(a) * 41, 22, 180 + Math.sin(a) * 38)); }
    const w = tube(sk, 1.1, 60, 8); w.scale(1, 0.45, 1); w.translate(0, 12.1, 0); add(w, glow(std('#d9a441', { roughness: 0.4 }), 'vec3(1.,.7,.25)*.9'));
  }

  // ------------------------------------------------ National Stadium and the Indoor Stadium
  {
    const g = new THREE.SphereGeometry(1, 96, 28, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(156, 78, 156); g.translate(1763, 0, -2315);
    add(g, glow(std('#eceff0', { roughness: 0.32, metalness: 0.2 }), 'mix(vec3(1.,.25,.2),vec3(.95,.95,1.),step(.5,fract(length(vW.xz-vec2(1763.,-2315.))/26.)))*.45', `
      { vec2 q=vW.xz-vec2(1763.,-2315.); float a=atan(q.y,q.x),r=length(q); float rib=smoothstep(.06,.0,abs(fract(a*7.6394)-.5)); float band=step(.62,fract(vW.y*.085)); diffuseColor.rgb*=1.-.35*rib-.22*band*step(60.,r);
        float open=(1.-smoothstep(34.,36.,abs(q.x*.94+q.y*.34)))*(1.-smoothstep(96.,98.,abs(q.y*.94-q.x*.34))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.42,.50),open*.8); }`)); field.stamp(1763, -2315, 74, 120);
    const p = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push(new THREE.Vector2(92 * (1 - t) + 0.2, 16 + 34 * t ** 1.9)); } const r = new THREE.LatheGeometry(p, 4); r.rotateY(Math.PI / 4 + 0.4); r.translate(1772, 0, -1917);
    add(r.toNonIndexed(), std('#6e8f95', { roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide })).geometry.computeVertexNormals(); const b = new THREE.CylinderGeometry(78, 84, 18, 4); b.rotateY(Math.PI / 4 + 0.4); b.translate(1772, 9, -1917); add(b, std('#d9d4c8')); field.stamp(1772, -1917, 45, 60);
  }

  // ------------------------------------------------ Merlion, spouting toward the bay
  {
    const m = new THREE.Group(), stone = glow(std('#f3f0e6', { roughness: 0.6 }), 'vec3(1.,.93,.8)*.55'), P = [], S = 2.3;
    const path = [[-1.1, 0.2, 1.3], [-1.35, 0.9, 0.5], [-0.9, 1.6, 0], [-0.3, 2.6, 0], [0, 3.9, 0], [0.05, 5.0, 0], [0.25, 6.0, 0]], cv = new THREE.CatmullRomCurve3(path.map((p) => V3(...p))), rs = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, c = cv.getPointAt(t), d = cv.getTangentAt(t), sd = V3(0, 0, 1).cross(d).normalize(), r = 0.25 + 1.05 * Math.sin(Math.min(1, t * 1.25) * 1.75); rs.push(ring(c, sd, d.clone().cross(sd), r, r * 0.92, 18)); } P.push(loft(rs));
    const hd = new THREE.SphereGeometry(1.05, 24, 18); hd.scale(1.05, 1.05, 0.95); hd.translate(0.55, 6.55, 0); P.push(hd); const mz = new THREE.SphereGeometry(0.62, 18, 14); mz.scale(1.1, 0.8, 1.05); mz.translate(1.45, 6.25, 0); P.push(mz);
    for (let i = 0; i < 30; i++) { const a = (i / 15) * 6.2832, k = i < 15 ? 1.18 : 1.36, s = new THREE.SphereGeometry(i < 15 ? 0.36 : 0.42, 8, 6); s.scale(0.8, 1.25, 0.8); s.translate(i < 15 ? 0.15 : -0.35, 6.5 + Math.cos(a) * k, Math.sin(a) * k); P.push(s); }
    for (const z of [-0.6, 0.6]) { const e = new THREE.ConeGeometry(0.24, 0.5, 8); e.translate(0.4, 7.65, z); P.push(e); }
    const tl = new THREE.SphereGeometry(0.9, 12, 8); tl.scale(0.25, 1.1, 1); tl.translate(-1.2, 0.9, 1.7); P.push(tl); const ped = new THREE.CylinderGeometry(2.4, 2.9, 1.2, 24); ped.translate(-0.4, -0.4, 0.2); P.push(ped);
    m.add(new THREE.Mesh(mergeGeometries(P.map((g) => (g.index ? g : g))), stone));
    const jet = new THREE.Mesh(tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return V3(1.9 + t * 9.5, 6.2 + t * 1.6 - t * t * 8.6, 0); }), 0.24, 24, 8), new THREE.MeshStandardMaterial({ color: '#eaf6fb', roughness: 0.15, transparent: true, opacity: 0.72, emissive: '#9cc7d8', emissiveIntensity: 0.18 })); m.add(jet);
    m.children[0].castShadow = true; m.scale.setScalar(S); m.position.set(-436, 2, -372); m.rotation.y = 0.12; G.add(m); field.stamp(-436, -372, 19, 6);
    const pier = new THREE.CylinderGeometry(13, 13, 3, 32); pier.translate(-440, 0, -372); merlion.push(m, add(pier, std('#c9c1b2', { roughness: 0.9 })));
    anim.push((t) => { jet.scale.y = 1 + Math.sin(t * 9) * 0.012; });
  }

  // ------------------------------------------------ Helix Bridge
  if (helixPts.length > 3) {
    const c = new THREE.CatmullRomCurve3(helixPts.filter((p, i, a) => !i || p.distanceTo(a[i - 1]) > 4)), L = c.getLength(), bits = [], n = Math.round(L / 1.6), at = (i, ph, r) => { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), s = V3(d.z, 0, -d.x).normalize(), a = i * 0.24 + ph; return p.addScaledVector(s, Math.cos(a) * r).add(V3(0, 2.4 + Math.sin(a) * r, 0)); };
    for (const [ph, r] of [[0, 5.2], [Math.PI, 5.2], [0.8, 4.5], [0.8 + Math.PI, 4.5]]) bits.push(tube(Array.from({ length: n + 1 }, (_, i) => at(i, ph, r)), 0.24, n * 2, 5));
    for (let i = 0; i < n; i += 2) bits.push(rod(at(i, 0, 5.2), at(i, 0.8, 4.5), 0.1, 0.1, 4), rod(at(i, Math.PI, 5.2), at(i, 0.8 + Math.PI, 4.5), 0.1, 0.1, 4));
    add(mergeGeometries(bits), glow(steel.clone(), 'mix(vec3(.75,.35,1.),vec3(.3,.6,1.),.5+.5*sin(vW.x*.05+uTime*.4))*1.3'));
  }
  return { group: G, merlion, update(t) { for (const f of anim) f(t); } };
}

/** Places the captain has something to say about; also used for postcards and the minimap. */
export const SIGHTS = [
  { id: 'mbs', name: 'Marina Bay Sands', x: 235, y: 210, z: -15, r: 330, line: 'Three towers wearing one boat for a hat. As a captain, I approve.' },
  { id: 'merlion', name: 'The Merlion', x: -430, y: 20, z: -372, r: 210, line: 'Half lion, half fish, never once seasick. Wave to the Merlion!' },
  { id: 'art', name: 'ArtScience Museum', x: 85, y: 45, z: -283, r: 200, line: 'A lotus the size of a harbour. Somebody water that thing.' },
  { id: 'flyer', name: 'Singapore Flyer', x: 515, y: 90, z: -653, r: 240, line: 'Biggest ship\'s wheel I ever saw. Who\'s steering?' },
  { id: 'esplanade', name: 'Esplanade', x: -350, y: 30, z: -695, r: 220, line: 'Ah, the durians. Beautiful, spiky, and best kept off the plane.' },
  { id: 'gardens', name: 'Supertree Grove', x: 603, y: 45, z: 180, r: 240, line: 'Trees with their own electricity bill! Mind the branches.' },
  { id: 'domes', name: 'Flower Dome', x: 730, y: 40, z: -90, r: 230, line: 'The coolest garden in town. I mean the air-con.' },
  { id: 'cbd', name: 'Raffles Place', x: -850, y: 260, z: -80, r: 420, line: 'All that glass, and not one porthole that opens.' },
  { id: 'stadium', name: 'National Stadium', x: 1763, y: 80, z: -2315, r: 380, line: 'The Kallang Roar! You can hear it over the engine.' },
  { id: 'pinnacle', name: 'Pinnacle@Duxton', x: -1915, y: 160, z: 675, r: 330, line: 'Fifty storeys of flats, all joined at the top. Very neighbourly.' },
  { id: 'port', name: 'Keppel Harbour', x: -2300, y: 60, z: 2050, r: 650, line: 'My old workplace! Those boxes don\'t stack themselves, you know.' },
  { id: 'faber', name: 'Mount Faber', x: -4300, y: 110, z: 1290, r: 480, line: 'Mount Faber. Singapore calls it a mountain, so we salute it.' },
];
