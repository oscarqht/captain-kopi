import * as THREE from 'three';
import { U } from '../env.js';
import { Buf } from '../world.js';
import { extend, surfaced } from './surface.js';

/** How a small part takes the light: roughness, metalness, glow after dark (above 1: lit by day as well), and how much grain shows. */
export const SKINS = {
  paint: [0.42, 0.05, 0, 0.5], satin: [0.58, 0, 0, 0.6], metal: [0.34, 0.80, 0, 0.35], steel: [0.22, 0.95, 0, 0.15], iron: [0.62, 0.45, 0, 0.9], stone: [0.86, 0, 0, 1], rubber: [0.90, 0, 0, 0.5], wood: [0.72, 0, 0, 0.9], cloth: [0.94, 0, 0, 0.7], glass: [0.06, 0.30, 0, 0], leaf: [0.70, 0, 0, 0.6], plastic: [0.36, 0, 0, 0.3], lamp: [0.45, 0, 1, 0], screen: [0.20, 0, 1.6, 0], dim: [0.50, 0, 0.35, 0],
};
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1), rod: () => new THREE.CylinderGeometry(1, 1, 1, 12), pole: () => new THREE.CylinderGeometry(0.62, 1, 1, 12), ball: () => new THREE.IcosahedronGeometry(1, 2), cone: () => new THREE.ConeGeometry(1, 1, 14), ring: () => new THREE.TorusGeometry(1, 0.12, 8, 22),
  // the same shapes with fewer sides, for pieces too small to show the difference
  wire: () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), bead: () => new THREE.IcosahedronGeometry(1, 1), hoop: () => new THREE.TorusGeometry(1, 0.12, 5, 14), stud: () => new THREE.CylinderGeometry(0.7, 1, 1, 7).translate(0, 0.5, 0),
};
const Y = new THREE.Vector3(0, 1, 0), hue = new THREE.Color();

/** One material for every bollard, bin, bracket and bulb: paint, metal and light differ per piece, so a whole block of clutter is a handful of draws. */
export function createBits({ chunk = 60, far = 105 } = {}) {
  const bins = new Map(); let total = 0; const M = new THREE.Matrix4(), L = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  const mat = extend(surfaced(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 'plaster', { bump: 0.35, keep: 0.55, grime: 0.55 }), 'bits', (s) => {
    s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSkin; varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSkin; uniform float uNight;').replace('float roughnessFactor = roughness;', '').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=vSkin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSkin.y;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(vSkin.z>1.?mix(.55,1.5,uNight):vSkin.z*mix(.06,3.2,uNight));');
  });
  const put = (shape, skin, hex, m) => { const e = m.elements, k = `${shape}|${Math.floor(e[12] / chunk)}|${Math.floor(e[14] / chunk)}`; let b = bins.get(k); if (!b) bins.set(k, (b = { shape, m: new Buf(Float32Array, 4096), c: new Buf(Float32Array, 768), s: new Buf(Float32Array, 1024) })); b.m.push(...e); hue.set(hex); b.c.push(hue.r, hue.g, hue.b); b.s.push(...SKINS[skin]); total++; };
  const api = {
    /** A workbench at (x, y, z) turned by yaw: everything drawn on it is in metres from there, +z to the front. */
    at(x, y, z, yaw = 0, k = 1) {
      const F = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(k, k, k));
      const bench = {
        F, box(skin, hex, a, b, c, w, h, d, rx = 0, ry = 0, rz = 0) { put('box', skin, hex, M.multiplyMatrices(F, L.compose(P.set(a, b, c), rx || ry || rz ? Q.setFromEuler(E.set(rx, ry, rz)) : Q.identity(), S.set(w, h, d)))); return bench; },
        /** A round bar from one point to another. taper draws it narrower at the far end. */
        rod(skin, hex, p, q, r, taper = false) { A.set(...p); B.set(...q).sub(A); const l = B.length(); P.copy(A).addScaledVector(B, 0.5); put(taper ? 'pole' : r < 0.021 ? 'wire' : 'rod', skin, hex, M.multiplyMatrices(F, L.compose(P, Q.setFromUnitVectors(Y, B.divideScalar(l)), S.set(r, l, r)))); return bench; },
        ball(skin, hex, a, b, c, rx, ry = rx, rz = rx) { put(Math.max(rx, ry, rz) < 0.10 ? 'bead' : 'ball', skin, hex, M.multiplyMatrices(F, L.compose(P.set(a, b, c), Q.identity(), S.set(rx, ry, rz)))); return bench; },
        cone(skin, hex, a, b, c, r, h) { put('cone', skin, hex, M.multiplyMatrices(F, L.compose(P.set(a, b, c), Q.identity(), S.set(r, h, r)))); return bench; },
        ring(skin, hex, a, b, c, r, rx = 0, ry = 0, rz = 0, fat = 1) { put(r < 0.16 ? 'hoop' : 'ring', skin, hex, M.multiplyMatrices(F, L.compose(P.set(a, b, c), Q.setFromEuler(E.set(rx, ry, rz)), S.set(r, r, r * fat)))); return bench; },
        /** A low domed button: rivets, bolts, the raised dots of tactile paving. */
        stud(skin, hex, a, b, c, r, h) { put('stud', skin, hex, M.multiplyMatrices(F, L.compose(P.set(a, b, c), Q.identity(), S.set(r, h, r)))); return bench; },
      }; return bench;
    },
    /** The same bench set against a wall: s along it, out from it. */
    on(w, s, y, out = 0) { return api.at(w.x + w.ux * s + w.nx * out, y, w.z + w.uz * s + w.nz * out, Math.atan2(w.nx, w.nz)); },
    material: mat,
    build(group) {
      const list = [], geo = {}; for (const b of bins.values()) { const n = b.c.length / 3, g = (geo[b.shape] ??= SHAPES[b.shape]()).clone(); g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(b.s.done(), 4)); const I = new THREE.InstancedMesh(g, mat, 0); I.instanceMatrix = new THREE.InstancedBufferAttribute(b.m.done(), 16); I.instanceColor = new THREE.InstancedBufferAttribute(b.c.done(), 3); I.count = n; I.computeBoundingSphere(); I.castShadow = I.receiveShadow = true; I.matrixAutoUpdate = false; I.name = `bits ${b.shape}`; group.add(I); list.push({ I, c: I.boundingSphere.center, r: I.boundingSphere.radius }); }
      bins.clear(); return { count: total, meshes: list.map((o) => o.I), update(eye, range = 1) { for (const o of list) o.I.visible = Math.hypot(o.c.x - eye.x, o.c.z - eye.z) - o.r < far * range; } };
    },
  }; return api;
}
