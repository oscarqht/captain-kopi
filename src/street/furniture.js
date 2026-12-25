import * as THREE from 'three';
import { V3 } from '../geo.js';
import { CROSSINGS, ROADS, STEPS, TREAD, track } from './map.js';
import { extend } from './surface.js';

const RISE = STEPS * TREAD;
/** Kerbside clutter that makes a street look used: hydrants, bins, cabinets, manholes, clipped hedges, flower beds, roadworks and cafe tables. */
export function dress({ M, B, rnd, drop, hedges, beds, pillar, free, table = () => {} }) {
  const walk = (x, z) => M.at(M.lift, x, z) < -RISE - 0.4;
  for (const r of ROADS) {
    const T = track(r.line); if (T.L < 30) continue; let n = 0;
    for (let s = 8; s < T.L - 6; s += 9.3) { // things that stand at the kerb
      const a = T.at(s), side = n++ % 2 ? 1 : -1, o = side * (r.w / 2 + 1.4), x = a.x - a.dz * o, z = a.z + a.dx * o; if (M.at(M.road, x, z) < 1.2 || !free(x, z, 0.75) || !walk(x, z)) continue; const y = M.height(x, z), yaw = Math.atan2(a.dz * side, -a.dx * side), k = n % 7;
      if (k === 1) { drop('hydrant', x, y, z, yaw); pillar(x, z, 0.2); } else if (k === 3 || k === 6) { drop('bin', x, y, z, yaw, 0.95); pillar(x, z, 0.32); } else if (k === 4) { drop('cabinet', x, y, z, yaw); pillar(x, z, 0.46); }
    }
    for (let s = 11; s < T.L - 5; s += 23) { const a = T.at(s), o = (rnd() - 0.5) * r.w * 0.55; drop('manhole', a.x - a.dz * o, 0.012, a.z + a.dx * o, rnd() * 6, 1.05); }
    for (const side of [-1, 1]) { // hedges and flower beds along the wide pavements, with gaps to walk through
      for (let s = 6; s < T.L - 6; s += 2) {
        if ((s + (side > 0 ? 0 : 9)) % 22 > 14) continue; const a = T.at(s), o = side * (r.w / 2 + 1.75), x = a.x - a.dz * o, z = a.z + a.dx * o; if (r.w < 11 || M.at(M.road, x, z) < 1.4 || M.at(M.bld, x, z) < 4.6 || !walk(x, z) || !free(x, z, 1.0) || CROSSINGS.some((c) => Math.hypot(c.x - x, c.z - z) < c.w / 2 + 6)) continue;
        const y = M.height(x, z); B.box('conc', '#8d877b', x, y + 0.14, z, 2.02, 0.28, 0.92, a.dx, a.dz); hedges.push([x, y + 0.22, z, Math.atan2(-a.dz, a.dx), 2.0, 0.74, 0.66, (Math.floor(s / 22) + (side > 0 ? 1 : 0)) % 3 === 0 ? 1 : 0]); pillar(x, z, 0.72);
        for (const e of [-0.75, -0.25, 0.25, 0.75]) beds.push(['tuft', x + a.dx * e + a.dz * side * 0.40, y + 0.26, z + a.dz * e - a.dx * side * 0.40, 0.72]); if (Math.floor(s / 2) % 2) beds.push(['heliconia', x - a.dz * side * 0.26, y + 0.24, z + a.dx * side * 0.26, 1]); // lilies along the kerb, heliconias rising out of the back
      }
    }
  }
  // cafe tables outside One Fullerton and under the towers
  for (const [x, z, n] of [[-487.5, -338.5, 3], [-498, -205, 4], [-540, -166, 4], [-776, -138, 4], [-772, 34, 4], [-752, -40, 3]]) for (let i = 0; i < n; i++) { const a = i * 2.4 + 0.4, r = 1.6 * Math.sqrt(i), p = [x + Math.cos(a) * r * 1.5, z + Math.sin(a) * r * 1.5]; if (!free(p[0], p[1], 1.25) || M.at(M.road, ...p) < 2.4) continue; const y = M.height(...p); drop('table', p[0], y, p[1], a); const k = rnd() * 6; for (const e of [0, Math.PI * 0.9]) drop('chair', p[0] + Math.sin(k + e) * 0.66, y, p[1] + Math.cos(k + e) * 0.66, k + e); pillar(p[0], p[1], 0.85); table(p[0], y, p[1], i); }
  // a small roadworks on Battery Road's pavement: cones and striped boards
  const cone = (x, z) => { const y = M.height(x, z); B.box('gloss', '#1b1b1c', x, y + 0.02, z, 0.36, 0.04, 0.36); B.cyl('gloss', '#c8441a', x, y + 0.04, z, 0.135, 0.035, 0.66, 18); B.cyl('gloss', '#d9d6cc', x, y + 0.26, z, 0.098, 0.074, 0.13, 18); B.cyl('gloss', '#d9d6cc', x, y + 0.48, z, 0.064, 0.050, 0.07, 18); };
  for (const [ri, s0, side] of [[0, 62, -1], [10, 46, 1], [3, 150, -1], [9, 60, 1]]) { const r = ROADS[ri], T = track(r.line); for (let i = 0; i < 6; i++) { const a = T.at(s0 + i * 1.5), o = side * (r.w / 2 + 0.62), x = a.x - a.dz * o, z = a.z + a.dx * o; if (M.at(M.road, x, z) > 0.3 && free(x, z, 0.3)) cone(x, z); } }
  // planting on the lawns
  for (const [n, s] of [['calathea', 26], ['anthurium', 26], ['fern', 30]]) for (let i = 0; i < s; i++) { const x = -800 + rnd() * 50, z = -150 + rnd() * 230; if (free(x, z, 0.6) && M.at(M.road, x, z) > 2 && M.at(M.bld, x, z) < 2.1 && M.at(M.bld, x, z) > 0.4) drop(n, x, M.height(x, z), z, rnd() * 6, 1 + rnd() * 0.5); }
}

/** One draw call per model, all sharing a sheet of photographed colour. */
export function furnish(group, spots, assets) {
  const mk = (o) => extend(new THREE.MeshStandardMaterial({ map: assets.props, roughness: 1, metalness: 0, ...o }), 'prop', (s) => { s.uniforms.tPB = { value: assets.propsBump }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tPB;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(texture2D(tPB,vMapUv).b,.08,1.);').replace('#include <normal_fragment_maps>', '{ vec3 k=texture2D(tPB,vMapUv).xyz*2.-1.; vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition); vec2 u=dFdx(vMapUv),v=dFdy(vMapUv); vec3 T=cross(b,normal)*u.x+cross(normal,a)*v.x, Bt=cross(b,normal)*u.y+cross(normal,a)*v.y; float q=inversesqrt(max(max(dot(T,T),dot(Bt,Bt)),1e-20)); normal=normalize(normal+(T*k.x-Bt*k.y)*q*.9); }'); });
  const hard = mk({}), soft = mk({ side: THREE.DoubleSide }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = V3(0, 1, 0);
  const small = { flower: 45, fern: 70, calathea: 60, anthurium: 60, board: 80, chair: 80, manhole: 90 }, cells = [];
  for (const [n, all] of Object.entries(spots)) {
    const d = assets.mesh[n], bins = new Map(), CELL = small[n] ? 34 : 70; if (!d) continue; for (const p of all) { const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`; (bins.get(k) || bins.set(k, []).get(k)).push(p); }
    for (const list of bins.values()) { const I = new THREE.InstancedMesh(d.geometry, d.plant ? soft : hard, list.length); list.forEach(([x, y, z, yaw, k], i) => I.setMatrixAt(i, m.compose(V3(x, y, z), q.setFromAxisAngle(Y, yaw), V3(k, k, k)))); I.castShadow = n !== 'manhole' && n !== 'flower'; I.receiveShadow = true; I.computeBoundingSphere(); I.name = n; group.add(I); cells.push({ I, c: I.boundingSphere.center, far: small[n] || 150 }); }
  }
  /** Small things are only worth drawing up close. */
  return { all: cells.map((c) => c.I), fine: cells.filter((c) => small[c.I.name]).map((c) => c.I), cull: (x, z, range = 1) => { for (const { I, c, far } of cells) I.visible = Math.hypot(c.x - x, c.z - z) < far * range + I.boundingSphere.radius; } };
}
