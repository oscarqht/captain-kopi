import * as THREE from 'three';
import { U } from './env.js';
import { groundHeight, field, Buf } from './world.js';
import { V3, rod, mergeGeometries } from './geo.js';

let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[(rnd() * a.length) | 0];
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const SIGN = ['#e23b2e', '#1f7ae0', '#f2b41c', '#12a36b', '#e8559a', '#f4f0e6', '#19b5c9', '#f07a24'].map(lin), AWN = ['#b8402f', '#2f6f63', '#d79a2b', '#2d5a9a', '#e8dfca', '#8b3f5c'].map(lin);
const GREY = lin('#9a9d9f'), DARK = lin('#4c5155'), PALE = lin('#dfddd6'), LEAF = lin('#3d6b2c');
const CH = 420, scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/**
 * Real geometry for things a facade texture cannot fake: balconies, corridors, fins, parapets, awnings,
 * signs and rooftop plant. Everything is one instanced box, grouped in tiles that only draw near the plane.
 */
export function createDetail() {
  const tiles = new Map(); let total = 0;
  /** ux,uz is the unit vector along the box's width. glow: 0 none, 1 sign, 2 red beacon, 3 warm lamp. */
  const add = (x, y, z, ux, uz, w, h, d, c, glow = 0) => {
    const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`; let t = tiles.get(k);
    if (!t) tiles.set(k, (t = { x: (Math.floor(x / CH) + 0.5) * CH, z: (Math.floor(z / CH) + 0.5) * CH, m: new Buf(Float32Array), c: new Buf(Float32Array), g: new Buf(Float32Array) }));
    t.m.push(ux * w, 0, uz * w, 0, 0, h, 0, 0, -uz * d, 0, ux * d, 0, x, y, z, 1); t.c.push(c[0], c[1], c[2]); t.g.push(glow); total++;
  };
  /** Dress one building. pts wind so that the outward normal of an edge (dx,dz) is (dz,-dx). inner, hid, lift: how it shares its place with others, see overlap.js. */
  const dress = ({ pts, type, h, gy, floating, sd, cx, cz, area, col, inner, hid, lift }) => {
    const box = inner ? () => {} : add, base = scale(col.map((v) => v / 255), 1), top = gy + h, E = []; let long = null, per = 0;
    pts.forEach((a, i) => { const q = pts[(i + 1) % pts.length], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz); if (l < 1.2) return; const e = { x: (a[0] + q[0]) / 2, z: (a[1] + q[1]) / 2, ux: dx / l, uz: dz / l, l, hid: hid?.has(i) }; per += l; E.push(e); if (!long || l > long.l) long = e; });
    if (!long) return;
    const at = (e, s, out) => [e.x + e.ux * s + e.uz * (out + lift), e.z + e.uz * s - e.ux * (out + lift)], put = (e, s, y, out, w, hh, d, c, g) => { if (e.hid) return; const [x, z] = at(e, s, out); box(x, y, z, e.ux, e.uz, w, hh, d, c, g); };
    const style = (sd / 255 * 11) % 1, tint = scale(base, 1.06);
    if (h > 7 && type !== 3) for (const e of E) if (e.l > 2.4) put(e, 0, top + 0.4, -0.05, e.l + 0.3, 1.5, 0.5, type === 0 ? GREY : tint);
    if (type === 1 && h > 16) { // housing blocks: access corridors, or service bays with little balconies
      const n = Math.min(45, Math.floor(h / 2.9) - 1); let budget = 260;
      for (const e of E) { if (e.l < 9) continue;
        if (style >= 0.5) { if (e.l > 14) for (let k = 1; k <= n && budget-- > 0; k++) put(e, 0, gy + k * 2.9 + 0.35, 0.65, e.l - 0.6, 1.0, 1.3, tint); }
        else { const m = Math.floor(e.l / 12.8); for (let j = 0; j <= m; j++) put(e, (j - m / 2) * 12.8, gy + h / 2, 0.45, 1.5, h - 1, 0.9, scale(base, 0.93)); for (let j = 0; j < m; j++) for (let k = 2; k <= n && budget-- > 0; k += 1) put(e, (j - m / 2 + 0.5) * 12.8, gy + k * 2.9 + 0.35, 0.6, 3.4, 1.0, 1.2, tint); }
      }
    } else if (type === 2 && h > 16) { // condominiums and hotels: stacked balconies with glass fronts
      const n = Math.min(60, Math.floor(h / 3.4) - 1); let budget = 300; const w = 3.6 + style * 2.4, gap = w + 2.6;
      for (const e of [...E].sort((a, b) => b.l - a.l)) { const m = Math.floor((e.l - 1) / gap); if (m < 1) continue; for (let k = 2; k <= n; k++) for (let j = 0; j < m; j++) { if (budget-- <= 0) break; const s = (j - (m - 1) / 2) * gap; put(e, s, gy + k * 3.4 + 0.05, 0.85, w, 0.24, 1.7, PALE); put(e, s, gy + k * 3.4 + 0.65, 1.62, w, 0.95, 0.1, [0.34, 0.45, 0.48]); if (rnd() < 0.12) put(e, s, gy + k * 3.4 + 0.75, 1.3, w * 0.7, 0.7, 0.5, LEAF); } }
    } else if (type === 0 && h > 30) { // office towers: fins, or brise-soleil bands
      if (style < 0.6) for (const e of E) { const m = Math.min(26, Math.floor(e.l / 4.8)); for (let j = 0; j <= m; j++) put(e, (j - m / 2) * (e.l / Math.max(1, m)) * 0.98, gy + h / 2 + 3, 0.35, 0.28, h - 6, 0.75, GREY); }
      else { const st = h > 140 ? 8 : 4; for (const e of E) if (e.l > 5) for (let y = 8; y < h - 3; y += st) put(e, 0, gy + y, 0.4, e.l, 0.32, 0.9, PALE); }
      if (h > 90) { const sc = 3 + style * 5; for (const e of E) if (e.l > 4) put(e, 0, top + sc / 2, -1.4, e.l - 2, sc, 0.35, DARK); }
    } else if (type === 3 && !floating) { // shophouses: five-foot-way awnings and blade signs
      const e = E.filter((q) => q.l > 3.4 && q.l < 11).sort((p, q) => q.l - p.l)[0] || long;
      if (rnd() < 0.7) put(e, 0, gy + 3.35, 0.95, Math.min(e.l, 9) - 0.3, 0.2, 1.9, pick(AWN)); if (rnd() < 0.3) { const [x, z] = at(e, e.l * 0.35, 0.8), c = pick(SIGN); if (!e.hid) box(x, gy + 5.6, z, e.uz, -e.ux, 1.1, 2.3, 0.2, c, 1); }
    } else if (type === 4 && !floating && h > 6 && long.l > 9) {
      put(long, 0, gy + 4.5, 1.6, long.l * 0.8, 0.35, 3.2, PALE); if (area > 260) { for (const e of E) if (e.l > 14 && rnd() < 0.6) put(e, (rnd() - 0.5) * e.l * 0.4, top - 2.2, 0.25, Math.min(e.l * 0.42, 15), 2.1, 0.35, pick(SIGN), 1); }
      if (h > 13) for (const e of E) if (e.l > 10) for (let y = 7.2; y < h - 3; y += 3.4) put(e, 0, gy + y, 0.3, e.l, 0.28, 0.7, tint);
    } else if (type === 5 && area > 600) { const n = Math.min(12, Math.floor(long.l / 9)); for (let j = 0; j < n; j++) box(cx + long.ux * (j - (n - 1) / 2) * 9, top + 0.7, cz + long.uz * (j - (n - 1) / 2) * 9, long.ux, long.uz, 1.8, 1.3, 1.8, GREY); }
    // street-level shopfront lights and the clutter every Singapore roof collects
    if (area > 170 && h > 9 && type !== 3 && type !== 5) {
      const s = Math.sqrt(area), n = Math.min(16, 3 + (area / 130) | 0), rows = n > 7 ? 2 : 1; for (let j = 0; j < n; j++) { const u = ((j % Math.ceil(n / rows)) - Math.ceil(n / rows) / 2) * 2.3, v = Math.floor(j / Math.ceil(n / rows)) * 2.2 - s * 0.2; if (Math.abs(u) < s * 0.36) box(cx + long.ux * u - long.uz * v, top + 0.75, cz + long.uz * u + long.ux * v, long.ux, long.uz, 1.5, 1.3, 1.2, j % 3 ? PALE : GREY); }
      box(cx - long.uz * s * 0.1, top + 0.45, cz + long.ux * s * 0.1, long.ux, long.uz, s * 0.55, 0.4, 0.5, GREY); if (h > 24) box(cx + long.ux * s * 0.22, top + 1.6, cz + long.uz * s * 0.22, long.ux, long.uz, 3.4, 2.8, 2.6, scale(PALE, 0.85));
      if (type === 2 && area > 420) box(cx - long.ux * s * 0.2, top + 0.3, cz - long.uz * s * 0.2, long.ux, long.uz, Math.min(18, s * 0.45), 0.5, 4.5, [0.03, 0.42, 0.5], 4);
    }
    if (h > 110) { const m = 9 + style * 16; box(cx, top + m / 2, cz, 1, 0, 0.45, m, 0.45, PALE); box(cx, top + m, cz, 1, 0, 1.1, 1.1, 1.1, lin('#ff3322'), 2); }
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.05 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying float vD;').replace('#include <project_vertex>', '#include <project_vertex>\nvGlow=aGlow; vD=-mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow,vD; uniform float uNight,uTime;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(vGlow>3.5) roughnessFactor=.06;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vGlow>.5){ float k=vGlow<1.5?mix(.06,1.7,uNight):(vGlow<2.5?mix(.5,5.,uNight)*(.35+.65*step(.5,fract(uTime*.7))):uNight*.9); totalEmissiveRadiance+=diffuseColor.rgb*k; }`);
  };
  const group = new THREE.Group(); let list = [], range = 1500;
  return {
    box: add, dress, group, get total() { return total; }, setRange(r) { range = r; },
    build() {
      for (const t of tiles.values()) {
        const n = t.g.length, g = new THREE.BoxGeometry(1, 1, 1); g.deleteAttribute('uv'); g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(t.g.done(), 1));
        const m = new THREE.InstancedMesh(g, mat, 0); m.instanceMatrix = new THREE.InstancedBufferAttribute(t.m.done(), 16); m.instanceColor = new THREE.InstancedBufferAttribute(t.c.done(), 3); m.count = n;
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.x, 90, t.z), 360); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); list.push([m, t.x, t.z]);
      }
      tiles.clear();
    },
    update(p) { for (const [m, x, z] of list) m.visible = Math.hypot(x - p.x, z - p.z, p.y * 0.5) < range; },
  };
}

/** Tiles of instances that appear only within range of the camera. */
function tiled(geo, mat, items, size, range, group, cast = false) {
  const T = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V3(0, 1, 0), out = [];
  for (const it of items) { const k = `${Math.floor(it[0] / size)},${Math.floor(it[1] / size)}`; (T.get(k) || T.set(k, []).get(k)).push(it); }
  for (const l of T.values()) {
    const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach(([x, z, a, s = 1, c], i) => { m.setMatrixAt(i, M.compose(V3(x, groundHeight(x, z) + 0.08, z), Q.setFromAxisAngle(Y, a), V3(s, s, s))); if (c) m.setColorAt(i, c); });
    const x = (Math.floor(l[0][0] / size) + 0.5) * size, z = (Math.floor(l[0][1] / size) + 0.5) * size; m.boundingSphere = new THREE.Sphere(V3(x, 30, z), size); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); out.push([m, x, z]);
  }
  return (p) => { for (const [m, x, z] of out) m.visible = Math.hypot(x - p.x, z - p.z, p.y * 0.8) < range; };
}
const solid = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

/** Lane paint, street lamps, parked cars and tower cranes. */
export function createStreets(V, carGeo, carMat) {
  const group = new THREE.Group(), upd = [], lamps = [], pos = [], idx = [];
  const dash = (x, z, dx, dz, l, w) => { const k = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = x + dx * l * 0.5 * a - dz * w * 0.5 * b, Z = z + dz * l * 0.5 * a + dx * w * 0.5 * b; pos.push(X, groundHeight(X, Z) + 0.22, Z); } idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  for (const c of V.cars) {
    const lanes = Math.max(2, Math.round(c.w / 3.5)); let run = 0;
    for (let i = 0; i < c.p.length - 2; i += 2) {
      const x0 = c.p[i], z0 = c.p[i + 1], dx = c.p[i + 2] - x0, dz = c.p[i + 3] - z0, l = Math.hypot(dx, dz); if (l < 1) continue; const ux = dx / l, uz = dz / l;
      for (let s = 4 - (run % 10); s < l; s += 10) { if (s < 1.5) continue; for (let k = 1; k < lanes; k++) { const o = (k / lanes - 0.5) * c.w; dash(x0 + ux * s - uz * o, z0 + uz * s + ux * o, ux, uz, 3.4, 0.24); } }
      for (const o of [-c.w / 2 + 0.45, c.w / 2 - 0.45]) dash(x0 + dx / 2 - uz * o, z0 + dz / 2 + ux * o, ux, uz, l, 0.2);
      for (let s = 16 - (run % 32); s < l; s += 32) if (s > 0) { const o = c.w / 2 + 1.1; lamps.push([x0 + ux * s - uz * o, z0 + uz * s + ux * o, Math.atan2(-uz, -ux) + Math.PI]); if (c.w > 12) lamps.push([x0 + ux * s + uz * o, z0 + uz * s - ux * o, Math.atan2(-uz, -ux)]); }
      run += l;
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setIndex(idx);
  const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL: U.uLight, uNight: U.uNight, uH: U.uZen }, vertexShader: 'varying float d; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float d; uniform vec3 uL,uH; uniform float uNight; void main(){ float a=.75*(1.-smoothstep(350.,1500.,d)); if(a<.01) discard; gl_FragColor=vec4((uL*.085+uH*.35+vec3(.5,.34,.18)*uNight)*.9,a); }' });
  const paint = new THREE.Mesh(lg, lm); paint.frustumCulled = false; paint.renderOrder = 1; group.add(paint);

  const lamp = mergeGeometries([solid(rod(V3(), V3(0, 8.6, 0), 0.11, 0.07, 5), '#8e9498'), solid(rod(V3(0, 8.5, 0), V3(0, 9.1, 2.3), 0.06, 0.05, 4), '#8e9498'), solid(new THREE.BoxGeometry(0.34, 0.12, 0.9).translate(0, 9.08, 2.6), '#fff1d0')]);
  const lmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }); lmat.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=step(.8,vColor.r)*vec3(1.,.66,.34)*7.*uNight;'); };
  const okLamp = lamps.filter(([x, z]) => field.isLand(x, z) && field.top(x, z) === 0); upd.push(tiled(lamp, lmat, okLamp, 480, 900, group));

  const PC = ['#e9e9ea', '#c9ccd0', '#232428', '#2b4a8a', '#a7282b', '#f2f2f2', '#7d8288', '#b89a5a'].map((c) => new THREE.Color(c)), parked = [];
  for (let i = 0; i < V.parked.length; i += 3) parked.push([V.parked[i], V.parked[i + 1], V.parked[i + 2] / 100, 1, pick(PC)]); upd.push(tiled(carGeo, carMat, parked.filter(([x, z]) => field.top(x, z) === 0), 480, 1000, group));

  const cr = [], Yl = '#e0a21c', H = 62; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cr.push(solid(rod(V3(a, 0, b), V3(a, H, b), 0.16, 0.16, 4), Yl));
  for (let y = 0; y < H; y += 4) for (const [p, r] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) cr.push(solid(rod(V3(p[0], y, p[1]), V3(r[0], y + 4, r[1]), 0.09, 0.09, 3), Yl));
  for (const y of [0, 1.8]) for (const x of [-0.8, 0.8]) cr.push(solid(rod(V3(x * (y ? 0 : 1), H + 1 + y, -15), V3(x * (y ? 0 : 1), H + 1 + y, 48), 0.13, 0.13, 4), Yl)); for (let z = -14; z < 47; z += 3) cr.push(solid(rod(V3(-0.8, H + 1, z), V3(0, H + 2.8, z + 1.5), 0.07, 0.07, 3), Yl), solid(rod(V3(0, H + 2.8, z + 1.5), V3(0.8, H + 1, z + 3), 0.07, 0.07, 3), Yl));
  cr.push(solid(rod(V3(0, H, 0), V3(0, H + 9, 0), 0.5, 0.15, 4), Yl), solid(rod(V3(0, H + 9, 0), V3(0, H + 2.8, 34), 0.06, 0.06, 3), '#333333'), solid(rod(V3(0, H + 9, 0), V3(0, H + 2, -13), 0.06, 0.06, 3), '#333333'), solid(new THREE.BoxGeometry(2.4, 3, 3.6).translate(0, H + 0.4, -13), '#8d8a84'), solid(new THREE.BoxGeometry(1.8, 2.2, 2).translate(1.6, H - 0.4, 1.4), '#f0ede4'), solid(rod(V3(0, H + 1, 30), V3(0, 20, 30), 0.05, 0.05, 3), '#333333'));
  const sites = []; for (let i = 0; i < V.sites.length; i += 2) { const x = V.sites[i], z = V.sites[i + 1]; if (field.top(x, z) < 1) { sites.push([x, z, rnd() * 6.28, 0.8 + rnd() * 0.5]); field.stamp(x, z, 72, 3); } }
  if (sites.length) { const m = new THREE.InstancedMesh(mergeGeometries(cr), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), sites.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(); sites.forEach(([x, z, a, s], i) => m.setMatrixAt(i, M.compose(V3(x, groundHeight(x, z), z), Q.setFromAxisAngle(V3(0, 1, 0), a), V3(s, s, s)))); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); }
  return { group, lamps: okLamp, stats: { dashes: idx.length / 6, lamps: okLamp.length, parked: parked.length, cranes: sites.length }, update(p) { for (const f of upd) f(p); paint.visible = p.y < 700; } };
}
