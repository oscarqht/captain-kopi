import * as THREE from 'three';
import { U } from '../env.js';
import { Buf } from '../world.js';
import { extend, glazed, surfaced } from './surface.js';

const lin = new Map(), rgb = (c) => { if (Array.isArray(c)) return c; if (!lin.has(c)) { const k = new THREE.Color(c); lin.set(c, [k.r, k.g, k.b]); } return lin.get(c); };
const BOX = (() => { const g = new THREE.BoxGeometry(1, 1, 1); return { p: g.attributes.position.array, n: g.attributes.normal.array, i: g.index.array }; })();
const CHUNK = 150;

/** Adds light after dark to any lit material. expr is GLSL and may use diffuseColor. */
export const nightGlow = (m, expr) => extend(m, `night ${expr}`, (s) => { s.uniforms.uNight = U.uNight; if (!s.fragmentShader.includes('uniform float uNight;')) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;'); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=${expr};`); });

export function materials() {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  return {
    stone: surfaced(std({ roughness: 0.86 }), 'plaster', { bump: 0.9, blocks: [0.92, 0.46] }), clad: surfaced(std({ roughness: 0.70 }), 'granite', { bump: 0.7, grime: 0.8, blocks: [1.2, 0.6] }), conc: surfaced(std({ roughness: 0.88 }), 'concrete', { bump: 1.1, blocks: [2.4, 1.2] }), wood: surfaced(std({ roughness: 0.74 }), 'planks', { bump: 0.8, grime: 0.3 }),
    metal: surfaced(std({ roughness: 0.42, metalness: 0.6 }), 'plaster', { bump: 0.12, keep: 0.4, grime: 0.45 }), gloss: surfaced(std({ roughness: 0.30, metalness: 0.02 }), 'plaster', { bump: 0.10, keep: 0.35, grime: 0.7 }),
    glass: glazed(std({ roughness: 0.05, metalness: 0.16 })), shop: glazed(std({ roughness: 0.04, metalness: 0.10 }), { shop: true }),
    pane: std({ roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.24, depthWrite: false }), // clear glass you can see the street through
    lit: nightGlow(std({ roughness: 0.5 }), 'diffuseColor.rgb*mix(.05,2.4,uNight)'),
    leaf: std({ roughness: 0.92, side: THREE.DoubleSide }),
    // clay pantiles: ridges run down the slope, courses across it
    tile: extend(surfaced(std({ roughness: 0.82, side: THREE.DoubleSide }), 'plaster', { bump: 0.6, keep: 0.5 }), 'pantile', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 N=normalize(cross(dFdx(vSP),dFdy(vSP))); if(dot(N,cameraPosition-vSP)<0.) N=-N; vec3 D=normalize(vec3(N.x,-(N.x*N.x+N.z*N.z)/max(N.y,.05),N.z)+1e-5), A=normalize(cross(N,D)); float a=dot(vSP,A)/.21, c=dot(vSP,D)/.32, w=fwidth(a), k=1.-smoothstep(.2,.6,w), r=fract(a)-.5, e=fract(c);
        diffuseColor.rgb*=mix(1.,(.62+.55*sqrt(max(0.,1.-r*r*4.)))*(1.-.45*smoothstep(.88,1.,e)),k)*(.84+.30*hash21(vec2(floor(a),floor(c)))); normal=normalize(normal+(viewMatrix*vec4(A*r*1.5*k,0.)).xyz); }`); }),
  };
}

/** Collects thousands of small coloured parts and merges them into a few meshes per block. */
export function createBatch(mats) {
  const bins = new Map();
  const bin = (mat, x, z) => { const k = `${mat}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`; let b = bins.get(k); if (!b) bins.set(k, (b = { mat, p: new Buf(Float32Array), n: new Buf(Float32Array), c: new Buf(Float32Array), i: new Buf(Uint32Array) })); return b; };
  const B = {
    /** A box centred at (x, y, z) whose width runs along the unit vector (ux, uz). */
    box(mat, color, x, y, z, w, h, d, ux = 1, uz = 0) {
      const b = bin(mat, x, z), c = rgb(color), k = b.p.length / 3;
      for (let i = 0; i < 24; i++) { const a = BOX.p[i * 3] * w, e = BOX.p[i * 3 + 2] * d, na = BOX.n[i * 3], ne = BOX.n[i * 3 + 2]; b.p.push(x + ux * a - uz * e, y + BOX.p[i * 3 + 1] * h, z + uz * a + ux * e); b.n.push(ux * na - uz * ne, BOX.n[i * 3 + 1], uz * na + ux * ne); b.c.push(c[0], c[1], c[2]); }
      for (let i = 0; i < 36; i++) b.i.push(k + BOX.i[i]);
    },
    /** Any geometry, optionally moved by a matrix. */
    add(mat, color, g, m) {
      if (m) g.applyMatrix4(m); g.computeBoundingBox(); const q = g.boundingBox.getCenter(new THREE.Vector3()), b = bin(mat, q.x, q.z), c = rgb(color), k = b.p.length / 3, p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { b.p.push(p.getX(i), p.getY(i), p.getZ(i)); b.n.push(n.getX(i), n.getY(i), n.getZ(i)); b.c.push(c[0], c[1], c[2]); }
      if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(k + g.index.getX(i)); else for (let i = 0; i < p.count; i++) b.i.push(k + i); g.dispose();
    },
    cyl(mat, color, x, y, z, r0, r1, h, seg = 12) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z); B.add(mat, color, g); },
    build(group) {
      let tris = 0;
      for (const b of bins.values()) { const g = new THREE.BufferGeometry(); tris += b.i.length / 3; g.setAttribute('position', new THREE.BufferAttribute(b.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.n.done(), 3)); g.setAttribute('color', new THREE.BufferAttribute(b.c.done(), 3)); g.setIndex(new THREE.BufferAttribute(b.i.done(), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mats[b.mat]); m.castShadow = b.mat !== 'pane'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
      bins.clear(); return tris;
    },
  };
  return B;
}

/** Lettering for every sign in the quarter, drawn once into a shared sheet. */
export function createSigns() {
  const W = 2048, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rows = new Map(), P = [], N = [], T = [], I = []; let y = 0, x = 0, row = 64;
  const cell = (text, { bg = '#0c2350', fg = '#ffffff', font = 700, pad = 26, sub } = {}) => {
    const k = `${text}|${bg}|${fg}|${sub || ''}`; if (rows.has(k)) return rows.get(k);
    g.font = `${font} 44px "Barlow Semi Condensed"`; const w = Math.min(1020, Math.ceil(g.measureText(text).width + pad * 2)); if (x + w > W) { x = 0; y += row; } if (y + row > H) throw new Error('sign sheet is full');
    g.fillStyle = bg; g.fillRect(x, y, w, row); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + (sub ? 25 : 34)); if (sub) { g.font = '600 20px "Barlow Semi Condensed"'; g.fillText(sub, x + w / 2, y + 52); }
    const r = { u0: (x + 1) / W, u1: (x + w - 1) / W, v0: 1 - (y + row - 1) / H, v1: 1 - (y + 1) / H, aspect: w / row }; rows.set(k, r); x += w; return r;
  };
  return {
    /** A flat sign facing (nx, nz). h is its height in metres; width follows the text unless w is given. */
    put(text, x0, y0, z0, nx, nz, h, o = {}) {
      const r = cell(text, o); if (o.fit) h = Math.min(o.fit[1], o.fit[0] / r.aspect); const w = o.w || h * r.aspect; for (const s of o.both ? [1, -1] : [1]) { const n = [nx * s, nz * s], ux = n[1], uz = -n[0], k = P.length / 3, e = o.out ?? 0.012; for (const [a, b, u, v] of [[-1, -1, r.u0, r.v0], [1, -1, r.u1, r.v0], [1, 1, r.u1, r.v1], [-1, 1, r.u0, r.v1]]) { P.push(x0 + ux * a * w * 0.5 + n[0] * e, y0 + b * h * 0.5, z0 + uz * a * w * 0.5 + n[1] * e); N.push(n[0], 0, n[1]); T.push(u, v); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } return w;
    },
    build(group) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); geo.setIndex(I);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(geo, nightGlow(new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }), 'diffuseColor.rgb*uNight*.95')); m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); return rows.size;
    },
  };
}

/** Push every edge of a footprint outward. Works for either winding. */
export function outset(pts, by) {
  let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }); const p = area < 0 ? [...pts].reverse() : pts, n = p.length;
  const L = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; return { nx, nz, d: nx * a[0] + nz * a[1] + by }; });
  return p.map((a, i) => { const q = L[(i + n - 1) % n], r = L[i], det = q.nx * r.nz - q.nz * r.nx; let x, z; if (Math.abs(det) > 0.2) { x = (q.d * r.nz - r.d * q.nz) / det; z = (q.nx * r.d - r.nx * q.d) / det; } if (x === undefined || Math.hypot(x - a[0], z - a[1]) > Math.abs(by) * 2.6) { const mx = q.nx + r.nx, mz = q.nz + r.nz, m = Math.hypot(mx, mz) || 1; x = a[0] + (mx / m) * by; z = a[1] + (mz / m) * by; } return [x, z]; });
}
/** The walls of a footprint: midpoint, direction along the wall, outward normal and length. */
export function walls(pts) {
  let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }); const p = area < 0 ? [...pts].reverse() : pts;
  return p.map((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1e-6; return { a, b, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ux: dx / l, uz: dz / l, nx: dz / l, nz: -dx / l, l }; });
}
/** A flat lid over a footprint. */
export function slab(pts, y, thick) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); g.deleteAttribute('uv'); return g;
}
export function random(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
