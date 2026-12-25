import * as THREE from 'three';
import { U } from '../env.js';
import { V3, loft, ring, rod, tube, mergeGeometries } from '../geo.js';
import { ROADS, STEPS, TREAD, track } from './map.js';
import { contour } from './ground.js';
import { extend, surfaced } from './surface.js';

const TAU = Math.PI * 2, clamp01 = (v) => Math.min(1, Math.max(0, v)), hue = new THREE.Color();
const paint = (g, hex, vary = 0) => { const c = new THREE.Color(hex), q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 1 + vary * Math.sin(Math.floor(i / 3) * 12.9898); a.set([c.r * k, c.g * k, c.b * k], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
/** Bends with the breeze from a given height up; flutter shakes each leaf on top of that. */
const sway = (m, k, from = 3, flutter = 0) => extend(m, `sway ${k} ${from} ${flutter}`, (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uGust = U.uGust; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uGust;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 ip=instanceMatrix[3].xyz; float g=1.+3.*uGust, h=max(position.y-${from.toFixed(2)},0.)*${k}*g; transformed.x+=sin(uTime*1.25+ip.x*.3+position.z*.7)*h; transformed.z+=cos(uTime*1.05+ip.z*.3+position.x*.7)*h; ${flutter ? `transformed+=normal*sin(uTime*3.7+dot(position,vec3(5.1,3.7,4.3))+ip.x)*${flutter}*g;` : ''} }`); });
/** Leaves let light through: the side away from the sun glows a warm green instead of going grey. */
const lucent = (m, k = 0.42) => extend(m, `lucent ${k}`, (s) => { Object.assign(s.uniforms, { uSun: U.uSun, uLight: U.uLight }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun,uLight;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 V=normalize(vViewPosition), S=normalize((viewMatrix*vec4(uSun,0.)).xyz); float back=pow(max(dot(-V,S),0.),3.), wrap=.35+.65*back; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.10,1.16,.42)*uLight*${k.toFixed(2)}*wrap*max(0.,.5+.5*dot(normal,-S))*.32; }`); });

// ------------------------------------------------ leaves
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** Flat cards of photographed leaves. Each: p place, q turn, s half size, k which picture, n (point) => the way its clump faces there, c colour. */
function cards(list) {
  const pos = [], nor = [], uv = [], col = [], idx = [], v = V3();
  for (const { p, q, s, k, n, c } of list) { const i0 = pos.length / 3, u0 = (k & 1) * 0.5, v0 = (k >> 1) * 0.5; for (const [x, y] of CORNERS) { v.set(x * s, y * s, 0).applyQuaternion(q).add(p); const m = n(v); pos.push(v.x, v.y, v.z); nor.push(m.x, m.y, m.z); uv.push(u0 + (x + 1) * 0.25, v0 + (1 - y) * 0.25); col.push(...c); } idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const turn = (rnd, tilt) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 2 * tilt, rnd() * TAU, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), rnd() * TAU));
/** Fewer, bigger cards for trees further off. */
const thin = (list, every, grow) => list.filter((_, i) => i % every === 0).map((o) => ({ ...o, s: o.s * grow }));

/** A strip of leaf: rib down the middle, edges a little raised. base, heading, length, how far it arches over, width. */
function blade(out, x, y, z, a, L, arch, w, lo, hi, seg = 4, droop = 0) {
  const c = Math.cos(a), s = Math.sin(a), k0 = out.pos.length / 3, l = hue.set(lo).toArray(), h = hue.set(hi).toArray();
  for (let i = 0; i <= seg; i++) { const t = i / seg, r = L * arch * t ** 1.5, up = L * (t * (1 - 0.35 * arch) - droop * t * t), b = w * Math.sin(Math.min(1, t * 0.90 + 0.10) * Math.PI) ** 0.75 * 0.5 + 0.002; for (const e of [-1, 0, 1]) { out.pos.push(x + c * r - s * b * e, y + up + Math.abs(e) * b * 0.45, z + s * r + c * b * e); for (let j = 0; j < 3; j++) out.col.push((l[j] + (h[j] - l[j]) * t) * (e ? 1 : 0.82)); } if (i) for (const e of [0, 1]) { const p = k0 + (i - 1) * 3 + e; out.idx.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); } }
}
const strips = () => ({ pos: [], col: [], idx: [] }), sew = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.setIndex(o.idx); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; };

// ------------------------------------------------ trees
/** One branch: a smooth curve through pts, thinning from r0 to r1. */
function branch(pts, r0, r1, seg, sides) { const c = new THREE.CatmullRomCurve3(pts), f = c.computeFrenetFrames(seg); return loft(Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg, r = r0 + (r1 - r0) * t ** 0.75; return ring(c.getPointAt(t), f.normals[i], f.binormals[i], r, r, sides); }), { caps: false }); }

/**
 * A rain tree: one fluted trunk, a handful of limbs that keep dividing, and an umbrella of separate leaf clouds.
 * H height, R spread, fork where the trunk divides, limbs how many ways, clouds how many clumps, per cards in each, petal share of them in flower.
 */
function rainTree(rnd, { H, R, fork, limbs, clouds, per, dome = 0.34, size = 1.18, petal = 0 }) {
  const wood = [], far = [], leaf = [], bloom = [], perch = strips(), crown = (r) => H - 0.5 - dome * H * (r / R) ** 2.3, lean = V3((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7), at = (y) => lean.clone().multiplyScalar(clamp01(y / fork) ** 2 * 0.6).setY(y), bark = '#6f6152';
  const trunk = (n, sides) => loft(Array.from({ length: n + 1 }, (_, i) => { const y = -0.25 + (i / n) ** 1.35 * (fork + 0.4), c = at(y), foot = Math.max(0, 1 - Math.max(y, 0) / 1.0) ** 2.2, r = 0.29 * (1 - 0.24 * clamp01(y / fork)) + foot * 0.20; return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * TAU, q = r * (1 + (0.05 + 0.34 * foot) * Math.cos(a * 5 + 0.7) + 0.05 * Math.sin(a * 3 + y * 1.7)); return V3(c.x + Math.cos(a) * q, y, c.z + Math.sin(a) * q); }); }), { caps: false });
  wood.push(trunk(11, 15)); far.push(trunk(4, 7)); const top = at(fork);
  // where the leaf clouds sit: evenly over an umbrella, the lowest at the rim
  const pads = Array.from({ length: clouds }, (_, i) => { const r = R * Math.sqrt((i + 0.6) / clouds) * (0.94 + rnd() * 0.10), a = i * 2.39996 + rnd() * 0.35; return { a: ((a % TAU) + TAU) % TAU, r, p: V3(top.x + Math.cos(a) * r, crown(r) + (rnd() - 0.5) * 0.55, top.z + Math.sin(a) * r), w: size * (0.82 + rnd() * 0.42) }; });
  for (let l = 0; l < limbs; l++) {
    const mine = pads.filter((q) => Math.floor((q.a / TAU) * limbs) === l).sort((a, b) => b.r - a.r); if (!mine.length) continue; const tip = mine[0], a = ((l + 0.5) / limbs) * TAU, ca = Math.cos(a), sa = Math.sin(a), low = 0.35 + rnd() * 0.5, path = [top.clone().add(V3(0, -0.35, 0)), top.clone().add(V3(ca * tip.r * 0.18, low, sa * tip.r * 0.18)), V3(top.x + ca * tip.r * 0.52, fork + (tip.p.y - fork) * 0.62, top.z + sa * tip.r * 0.52), tip.p.clone().add(V3(0, -0.22, 0))], curve = new THREE.CatmullRomCurve3(path), thick = 0.155 - limbs * 0.006;
    wood.push(branch(path, thick, 0.030, 9, 8)); far.push(branch(path, thick * 1.1, 0.04, 3, 4));
    mine.slice(1).forEach((q, j) => { const t = clamp01((q.r / tip.r) * 0.72) * 0.9 + 0.08, s = curve.getPointAt(t), m = s.clone().lerp(q.p, 0.52).add(V3((rnd() - 0.5) * 0.35, 0.22 + rnd() * 0.25, (rnd() - 0.5) * 0.35)); wood.push(branch([s, m, q.p.clone().add(V3(0, -0.18, 0))], 0.062 * (1 - t * 0.45), 0.014, 4, 5)); if (j < 2) far.push(branch([s, q.p], 0.05, 0.02, 1, 3)); });
    // bird's nest ferns ride on the limbs, as they do all over the city
    for (let k = 0; k < 2; k++) { const s = curve.getPointAt(0.13 + k * 0.17 + rnd() * 0.05); for (let i = 0; i < 13; i++) blade(perch, s.x, s.y + 0.08, s.z, (i / 13) * TAU + rnd() * 0.3, 0.46 + rnd() * 0.30, 0.78 + rnd() * 0.3, 0.085, '#4e5a1c', i % 3 ? '#86a03a' : '#a5b84e', 3, 0.22); }
  }
  const mid = V3(top.x, H * 0.60, top.z), up = V3(), side = V3();
  for (const { p, w } of pads) {
    for (let k = 0; k < 3; k++) { const a = rnd() * TAU; wood.push(rod(p.clone().add(V3(0, -0.2, 0)), p.clone().add(V3(Math.cos(a) * w * 0.7, 0.05 + rnd() * 0.3, Math.sin(a) * w * 0.7)), 0.013, 0.005, 3)); }
    const n = (v) => { up.copy(v).sub(p); up.set(up.x / w, up.y / (w * 0.42), up.z / w).normalize(); side.copy(v).sub(mid); side.set(side.x * 0.8, side.y * 1.3, side.z * 0.8).normalize(); return up.multiplyScalar(0.62).addScaledVector(side, 0.48).add(side.set(0, 0.16, 0)).normalize(); };
    for (let k = 0; k < per; k++) {
      const a = rnd() * TAU, e = rnd() * 2 - 1, r = Math.cbrt(0.30 + 0.70 * rnd()), f = Math.sqrt(1 - e * e), y = e * 0.42 * r, q = { p: V3(p.x + Math.cos(a) * f * r * w, p.y + y * w + 0.05, p.z + Math.sin(a) * f * r * w), q: turn(rnd, 1.25), s: 0.27 + rnd() * 0.20, k: (rnd() * 4) | 0, n };
      const deep = clamp01(0.60 + 0.85 * y - 0.28 * (1 - r)) * (0.78 + 0.22 * clamp01((p.y - H * 0.5) / (H * 0.4))), v = 0.86 + rnd() * 0.28, flower = rnd() < petal * (0.6 + e * 0.6); q.c = flower ? [1.0 * v, 1.0 * v, 1.0 * v] : [deep * v * (0.94 + rnd() * 0.18), deep * v * 1.08, deep * v * 0.74]; (flower ? bloom : leaf).push(q);
    }
  }
  const skin = (l) => { const g = paint(mergeGeometries(l.map((q) => { const m = q.index ? q.toNonIndexed() : q; m.deleteAttribute('uv'); return m; })), bark, 0.05), P = g.attributes.position, C = g.attributes.color; for (let i = 0; i < P.count; i++) { const y = P.getY(i), moss = clamp01(0.55 - y * 0.35 + 0.35 * Math.sin(P.getX(i) * 9 + y * 5)) * 0.55, k = y > fork ? 0.86 : 1; C.setXYZ(i, C.getX(i) * k * (1 - 0.42 * moss), C.getY(i) * k * (1 - 0.10 * moss), C.getZ(i) * k * (1 - 0.55 * moss)); } return g; };
  return { near: { wood: skin(wood), leaf: cards(leaf), bloom: bloom.length ? cards(bloom) : null, fern: sew(perch) }, far: { wood: skin(far), leaf: cards(thin(leaf, 4, 1.95)), bloom: bloom.length ? cards(thin(bloom, 4, 1.95)) : null }, R, H };
}

function palm(rnd, fronds = 27, J = 40) {
  const bend = (t) => V3(0.22 * Math.sin(t * 2.2), t * 7.7, 0.1 * Math.sin(t * 1.5)), wood = [], ringed = tube(Array.from({ length: 9 }, (_, i) => (i ? bend(i / 8) : V3(0, -0.2, 0))), 0.165, J, J > 20 ? 12 : 7), P = ringed.attributes.position, top = bend(1); { const c = V3(); for (let i = 0; i < P.count; i++) { const t = clamp01(P.getY(i) / 7.7); c.copy(bend(t)); const k = 1.28 - 0.42 * t + (t < 0.08 ? (0.08 - t) * 5 : 0) + 0.045 * Math.sin(P.getY(i) * 26); P.setX(i, c.x + (P.getX(i) - c.x) * k); P.setZ(i, c.z + (P.getZ(i) - c.z) * k); } ringed.computeVertexNormals(); } wood.push(paint(ringed, '#8b7c68', 0.04));
  for (let i = 0; i < 10; i++) { const a = i * 2.4; wood.push(paint(rod(top.clone().add(V3(Math.cos(a) * 0.12, -0.55, Math.sin(a) * 0.12)), top.clone().add(V3(Math.cos(a) * 0.24, 0.12, Math.sin(a) * 0.24)), 0.07, 0.03, 6), i % 2 ? '#7c6a45' : '#6a7a3a')); } for (let i = 0; i < 6; i++) { const a = i * 1.05; wood.push(paint(new THREE.SphereGeometry(0.105, 10, 8).scale(1, 1.2, 1).translate(top.x + Math.cos(a) * 0.24, top.y - 0.16 - (i % 2) * 0.12, top.z + Math.sin(a) * 0.24), i % 2 ? '#7d8a35' : '#8a6a32')); }
  const leaf = [], fat = 40 / J; for (let i = 0; i < fronds; i++) { // each frond is an arching rib hung with narrow leaflets; the oldest droop and brown
    const age = i / fronds, a = i * 2.39996, L = 2.7 + rnd() * 0.7, rise = 1.5 - age * 2.0, sag = 1.0 + age * 1.5, tw = (rnd() - 0.5) * 0.4, at = (t) => V3(top.x + Math.cos(a + tw * t) * t * L * (1 - 0.16 * t), top.y + rise * Math.sin(t * 1.8) * 0.9 - t * t * sag, top.z + Math.sin(a + tw * t) * t * L * (1 - 0.16 * t)), side = V3(-Math.sin(a), 0, Math.cos(a)), pos = [], idx = [];
    for (let j = Math.max(1, Math.round(J / 20)); j < J; j++) { const t = j / J, p = at(t), T = at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.01))).normalize(), wd = 0.74 * Math.sin(Math.min(1, t * 0.98 + 0.10) * 2.95) ** 0.7; for (const s of [-1, 1]) { const w = wd * (0.88 + rnd() * 0.24), fall = 0.24 + age * 0.55 + rnd() * 0.16, mid = p.clone().addScaledVector(side, s * w * 0.52).addScaledVector(T, w * 0.32).add(V3(0, 0.05 - 0.10 * fall, 0)), tip = p.clone().addScaledVector(side, s * w * 0.92).addScaledVector(T, w * 0.62).add(V3(0, -w * fall, 0)), k = pos.length / 3, h = T.clone().multiplyScalar(0.021 * fat); for (const q of [p.clone().sub(h), p.clone().add(h), mid.clone().sub(h), mid.clone().add(h), tip]) pos.push(q.x, q.y, q.z); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; for (let q = 0; q < n.count; q++) { const f = n.getY(q) < 0 ? -1 : 1, o = V3(pos[q * 3] - top.x, (pos[q * 3 + 1] - top.y) * 0.8 + 1.7, pos[q * 3 + 2] - top.z).normalize().multiplyScalar(1.6).add(V3(n.getX(q) * f, n.getY(q) * f, n.getZ(q) * f)).normalize(); n.setXYZ(q, o.x, o.y, o.z); } leaf.push(paint(g, age > 0.88 ? '#8a6f3a' : age > 0.7 ? '#5f6f28' : i % 3 ? '#426020' : '#547432', 0.07)); const rib = tube(Array.from({ length: 6 }, (_, q) => at(q / 5)), 0.017, J > 20 ? 10 : 4, J > 20 ? 4 : 3); leaf.push(paint(rib, age > 0.88 ? '#8a7040' : '#7f8a44')); }
  return { wood: mergeGeometries(wood), leaf: mergeGeometries(leaf) };
}

// ------------------------------------------------ low planting
/** Clipped hedge, worked out for a two-metre length and stored as a unit block. */
function hedge(rnd, bloom) {
  const S = V3(2.0, 0.74, 0.70), list = [], pink = [];
  for (let i = 0; i < 230; i++) { const f = rnd(), p = V3((rnd() - 0.5) * 1.94, 0, 0); let face; if (f < 0.44) { p.y = 0.63 + rnd() * 0.12; p.z = (rnd() - 0.5) * 0.62; face = V3((rnd() - 0.5) * 1.1, 1, (rnd() - 0.5) * 1.1); } else if (f < 0.94) { const e = rnd() < 0.5 ? 1 : -1; p.y = 0.05 + rnd() * 0.62; p.z = e * (0.29 + rnd() * 0.07); face = V3((rnd() - 0.5) * 1.2, 0.25 + rnd() * 0.5, e); } else { const e = rnd() < 0.5 ? 1 : -1; p.set(e * (0.95 + rnd() * 0.04), 0.06 + rnd() * 0.6, (rnd() - 0.5) * 0.6); face = V3(e, 0.4, (rnd() - 0.5)); }
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), face.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), rnd() * TAU)), up = face.clone(), v = (0.60 + 0.46 * clamp01(p.y / 0.74)) * (0.84 + rnd() * 0.32), flower = bloom && rnd() < 0.62; (flower ? pink : list).push({ p, q, s: 0.105 + rnd() * 0.06, k: (rnd() * 4) | 0, n: (c) => V3((c.x - p.x) * 1.2, (c.y - 0.3) * 0.9 + 0.25, c.z * 1.5).add(up).normalize(), c: flower ? [v, v, v] : [v * 0.98, v, v * 0.9] }); }
  const unit = (l) => { if (!l.length) return null; const g = cards(l); g.scale(1 / S.x, 1 / S.y, 1 / S.z); return g; }, n0 = unit(list); return [n0, unit(pink)];
}
/** Spider lilies and mondo grass: a fountain of narrow leaves. */
function tuft(rnd, lo, hi, L = 0.42, n = 20) { const o = strips(); for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd(), r = 0.05 * Math.sqrt(i / n); blade(o, Math.cos(a) * r, -0.02, Math.sin(a) * r, a, L * (0.75 + rnd() * 0.5), 0.45 + 0.55 * (i / n), 0.026 + rnd() * 0.012, lo, hi, 3, 0.18); } return sew(o); }
/** Heliconia: paddles as tall as a child, with lobster-claw flowers in among them. */
function clump(rnd, claw = '#d8322c', tip = '#f2b41c') {
  const o = strips(); for (let i = 0; i < 13; i++) { const a = i * 2.4 + rnd() * 0.6, r = 0.04 + rnd() * 0.16; blade(o, Math.cos(a) * r, -0.02, Math.sin(a) * r, a, 0.70 + rnd() * 0.62, 0.20 + rnd() * 0.32, 0.13 + rnd() * 0.06, '#35491a', i % 3 ? '#5f8230' : '#7a9a3c', 5, 0.08); }
  for (let f = 0; f < 3; f++) { const a = f * 2.1 + rnd(), x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16, h = 0.62 + rnd() * 0.30; blade(o, x, 0, z, a, h, 0.10, 0.018, '#4a5a22', '#8a3a22', 2); for (let k = 0; k < 5; k++) blade(o, x + Math.cos(a) * 0.05, h * 0.86 + k * 0.045, z + Math.sin(a) * 0.05, a + (k % 2 ? 1.5 : -1.5), 0.15 - k * 0.015, 0.75, 0.045, claw, tip, 2); } return sew(o);
}
/** A dozen fallen leaves. */
function litter(rnd) { const o = strips(), C = ['#7a5a26', '#9a7a34', '#5d3f1e', '#8a8a3a', '#a8642a']; for (let i = 0; i < 13; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 1.25, w = 0.035 + rnd() * 0.02, c = C[(rnd() * 5) | 0]; blade(o, Math.cos(a) * r, 0.006 + rnd() * 0.01, Math.sin(a) * r, rnd() * TAU, 0.075 + rnd() * 0.05, 1.0, w, c, c, 2, 0.62); } return sew(o); }

/** Rain trees where the map has trees, an avenue down the central reservation, palms along the promenade, and what grows under them. */
export function plantTrees(M, spots, free, rnd, assets, { hedges = [], beds = [], grove = [], B, bits }) {
  const group = new THREE.Group(), trunks = [], rain = [], palms = [], low = [], room = (x, z, d) => !trunks.some((t) => Math.hypot(t.x - x, t.z - z) < d);
  const plant = (list, x, z, s, r) => { list.push([x, M.height(x, z), z, s]); trunks.push({ x, z, r }); };
  for (const [x, z, s] of grove) plant(rain, x, z, s, 0.34); const own = rain.length; // these already have a bed to stand in
  for (const [x, z] of spots) if (free(x, z, 1.4) && M.at(M.road, x, z) > 1.1 && M.at(M.lift, x, z) < -STEPS * TREAD - 0.6 && room(x, z, 4)) plant(rain, x, z, Math.min(1.12, 0.55 + M.at(M.bld, x, z) * 0.075) * (0.9 + rnd() * 0.2), 0.34);
  for (const r of ROADS.slice(0, 2)) { const T = track(r.line); for (let s = 14; s < T.L; s += 15) { const a = T.at(s), o = r.w / 2 + 3.6, x = a.x - a.dz * o, z = a.z + a.dx * o; if (M.at(M.road, x, z) > 1.8 && free(x, z, 1.2) && room(x, z, 8)) plant(rain, x, z, 0.92 + rnd() * 0.16, 0.34); } }
  for (const line of contour(M, M.edge, 7.4, (x, z) => M.at(M.lift, x, z) > 0.5 && M.at(M.play, x, z) > 3)) { const T = track(line); for (let s = 5; s < T.L; s += 12.5) { const a = T.at(s); if (free(a.x, a.z, 1.5) && M.at(M.lift, a.x, a.z) > 0.6 && room(a.x, a.z, 6) && Math.hypot(a.x + 466, a.z + 352) > 7) plant(palms, a.x, a.z, 0.86 + rnd() * 0.24, 0.24); } }

  const leafMap = { map: assets.leaves, alphaTest: 0.36, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true }, std = (o) => new THREE.MeshStandardMaterial(o);
  const wood = surfaced(std({ vertexColors: true, roughness: 0.95 }), 'bark', { bump: 1.6, grime: 0.2 }), ringed = surfaced(std({ vertexColors: true, roughness: 0.95 }), 'palm', { bump: 1.2, grime: 0.2 });
  const leafy = lucent(sway(std({ ...leafMap, roughness: 0.70 }), 0.012, 3, 0.010)), frond = lucent(sway(std({ vertexColors: true, roughness: 0.52, side: THREE.DoubleSide }), 0.02), 0.55), clipped = lucent(std({ ...leafMap, roughness: 0.74 }), 0.3), herb = lucent(sway(std({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide }), 0.05, 0.05), 0.5);
  const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = V3(0, 1, 0), tint = new THREE.Color();

  // ------------------------------------------------ standing trees: full detail nearby, a lighter version beyond
  const KINDS = [{ H: 8.3, R: 5.1, fork: 2.7, limbs: 6, clouds: 40, per: 25 }, { H: 9.4, R: 4.5, fork: 3.1, limbs: 5, clouds: 36, per: 25, dome: 0.40 }, { H: 6.5, R: 3.7, fork: 2.0, limbs: 5, clouds: 27, per: 25, dome: 0.36, size: 1.02 }, { H: 6.3, R: 3.6, fork: 2.0, limbs: 5, clouds: 27, per: 26, dome: 0.30, size: 1.0, petal: 0.74 }].map((k) => rainTree(rnd, k)), stands = [];
  /** One lot of instances: the parts of a tree share their places. shade: only for a shadow map, never seen. */
  const lot = (parts, n, shade) => { const M4 = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), C = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); M4.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); const list = parts.filter(([g, , , small]) => g && !(shade && small)).map(([g, m, green]) => { const I = new THREE.InstancedMesh(g, m, 0); I.instanceMatrix = M4; if (green) I.instanceColor = C; I.count = 0; I.castShadow = shade; I.receiveShadow = !shade; I.visible = I.frustumCulled = I.matrixAutoUpdate = false; group.add(I); return I; }); return { list, fill(items) { items.forEach((o, i) => { o.m.toArray(M4.array, i * 16); C.array.set(o.c, i * 3); }); M4.needsUpdate = C.needsUpdate = true; for (const I of list) { I.count = items.length; I.visible = items.length > 0; } } }; };
  const stand = (near, far, items, reach) => { const n = items.length; if (n) stands.push({ items, reach, near: lot(near, n, false), far: lot(far, n, false), shade: [lot(near, n, true), lot(far, n, true)] }); };
  const kind = rain.map(([, , , s], i) => (s < 0.80 ? (i % 5 === 1 ? 3 : 2) : i % 9 === 4 ? 3 : i % 3 === 1 ? 1 : 0));
  KINDS.forEach((K, k) => stand([[K.near.wood, wood], [K.near.leaf, leafy, true], [K.near.bloom, leafy, 'pink'], [K.near.fern, frond, false, true]], [[K.far.wood, wood], [K.far.leaf, leafy, true], [K.far.bloom, leafy, 'pink']], rain.map(([x, y, z, s], i) => ({ x, z, i, y, s })).filter(({ i }) => kind[i] === k).map(({ x, y, z, s, i }) => { const w = k > 1 && s < 0.8 ? s * 1.22 : s; return { x, z, y: y + K.H * w * 0.55, m: new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, i * 2.4 + rnd()), V3(w, w * (0.95 + 0.1 * Math.sin(i * 7)), w)), c: [1.12 + 0.20 * Math.sin(i * 3.7), 1.28 + 0.14 * Math.sin(i * 5.1), 0.92], r: Math.max(K.R, K.H * 0.55) * w + 0.8 }; }), 52));
  // blossom shares the leaf pictures, dyed; its colour rides on the vertices so one instance colour serves both
  for (const K of KINDS) for (const g of [K.near.bloom, K.far.bloom]) if (g) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.35, c.getY(i) * 0.52, c.getZ(i) * 2.0); }
  const F = palm(rnd), Fb = palm(rnd, 19, 13); stand([[F.wood, ringed], [F.leaf, frond, true]], [[Fb.wood, ringed], [Fb.leaf, frond, true]], palms.map(([x, y, z, s], i) => ({ x, z, y: y + 4.6 * s, r: 5.4 * s, m: new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, rnd() * TAU), V3(s, s * (0.95 + 0.1 * Math.sin(i * 7)), s)), c: Array(3).fill(0.95 + 0.14 * Math.sin(i * 4.3)) })), 46);
  // Every view of the trees has its own list, nearest first: whatever that camera faces, in detail or not, and whatever each shadow map takes in.
  const at = V3(), pick = [[], []], nearest = (a, b) => a.d - b.d;
  const view = (cam, all, range = 1) => { const e = cam.matrixWorld.elements, t = 1.07 / cam.projectionMatrix.elements[0]; for (const s of stands) { pick[0].length = pick[1].length = 0; for (const o of s.items) { o.d = Math.hypot(o.x - e[12], o.z - e[14]); if (o.d > 430 * range) continue; if (!all) { at.set(o.x, o.y, o.z).applyMatrix4(cam.matrixWorldInverse); if (-at.z < -o.r - 2 || Math.abs(at.x) > Math.max(0, -at.z) * t + o.r * 1.4 + 1.5) continue; } pick[o.d < s.reach * range && !all ? 0 : 1].push(o); } s.near.fill(pick[0].sort(nearest)); s.far.fill(pick[1].sort(nearest)); } };
  /** k: which of the sun's maps is being drawn, by cam; below zero once they are done. */
  const cast = (k, cam) => { for (const s of stands) s.shade.forEach((l, i) => { if (k < 0 || i !== Math.min(k, 1)) { for (const I of l.list) I.visible = false; return; } l.fill(s.items.filter((o) => { at.set(o.x, o.y, o.z).applyMatrix4(cam.matrixWorldInverse); return Math.abs(at.x) < cam.right + o.r && Math.abs(at.y) < cam.top + o.r; })); }); };

  // ------------------------------------------------ under and around them
  const cells = [], fine = [], scatter = (geo, m, list, far, size = 34) => { const bins = new Map(); for (const p of list) { const k = `${Math.floor(p[0] / size)},${Math.floor(p[2] / size)}`; (bins.get(k) || bins.set(k, []).get(k)).push(p); } for (const l of bins.values()) { const I = new THREE.InstancedMesh(geo, m, l.length); l.forEach(([x, y, z, yaw, s, c], i) => { I.setMatrixAt(i, mat.compose(V3(x, y, z), q.setFromAxisAngle(Y, yaw), Array.isArray(s) ? V3(...s) : V3(s, s, s))); if (c) I.setColorAt(i, tint.setRGB(...c)); }); I.castShadow = I.receiveShadow = true; I.computeBoundingSphere(); I.matrixAutoUpdate = false; group.add(I); low.push(I); if (far < 100) fine.push(I); cells.push({ I, c: I.boundingSphere.center, far }); } };
  const tufts = [[], [], []], helis = [[], []], leaves = [];
  rain.forEach(([x, y, z, s], i) => {
    const paved = i >= own && (M.at(M.road, x, z) < 6 || M.at(M.bld, x, z) < 7), w = 0.86, turned = M.street(x, z), ux = turned.dx, uz = turned.dz;
    if (paved && bits) { const k = bits.at(x, y, z, Math.atan2(ux, uz)); for (const [a, b, c, d] of [[0, w, w * 2 + 0.14, 0.14], [0, -w, w * 2 + 0.14, 0.14], [w, 0, 0.14, w * 2 - 0.14], [-w, 0, 0.14, w * 2 - 0.14]]) k.box('stone', '#a79f8f', a, 0.05, b, c, 0.17, d); k.box('cloth', '#33261a', 0, 0.02, 0, w * 2 - 0.1, 0.07, w * 2 - 0.1); }
    if (i >= own) for (let k = 0; k < (paved ? 7 : 5); k++) { const a = k * 0.9 + rnd() * 0.5, r = 0.50 + rnd() * 0.24; tufts[(i + (k & 1)) % 3].push([x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, rnd() * 6, 0.62 + rnd() * 0.4]); }
    for (let k = 0; k < 4; k++) { const a = rnd() * TAU, r = 1.4 + rnd() * 3.4 * s, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (M.within(X, Z) && M.at(M.bld, X, Z) > 1 && M.at(M.lift, X, Z) < -STEPS * TREAD - 1.4 && Math.abs(M.at(M.road, X, Z)) > 1.35) leaves.push([X, M.height(X, Z) + 0.004, Z, rnd() * 6, 0.8 + rnd() * 0.5]); }
  });
  // palms stand in round stone planters along the water
  palms.forEach(([x, y, z], i) => { trunks.find((t) => t.x === x && t.z === z).r = 0.82; B.cyl('stone', '#bdb4a2', x, y, z, 0.86, 0.80, 0.40, 30); B.cyl('stone', '#d3cbba', x, y + 0.40, z, 0.88, 0.88, 0.06, 30); B.cyl('leaf', '#33261a', x, y + 0.455, z, 0.74, 0.74, 0.012, 20); for (let k = 0; k < 9; k++) { const a = k * 0.698 + rnd() * 0.3, r = 0.34 + rnd() * 0.26; tufts[(i + k) % 3].push([x + Math.cos(a) * r, y + 0.45, z + Math.sin(a) * r, rnd() * 6, 0.7 + rnd() * 0.4]); } });
  for (const [kindOf, x, y, z, s = 1] of beds) (kindOf === 'heliconia' ? helis[(rnd() * 2) | 0] : tufts[(rnd() * 3) | 0]).push([x, y, z, rnd() * 6, s * (0.85 + rnd() * 0.3)]);
  [tuft(rnd, '#28391a', '#7f9a48'), tuft(rnd, '#3a4d22', '#c3cc8a', 0.36, 22), tuft(rnd, '#2c2238', '#6b3f6d', 0.32, 18)].forEach((g, i) => scatter(g, herb, tufts[i], 42)); [clump(rnd), clump(rnd, '#e8772e', '#f7d44a')].forEach((g, i) => scatter(g, herb, helis[i], 60)); scatter(litter(rnd), herb, leaves, 30);

  // hedges: green everywhere, bougainvillea in some of the beds
  const heart = new THREE.BoxGeometry(0.93, 0.80, 0.74).translate(0, 0.40, 0), core = std({ color: '#10170a', roughness: 1 });
  for (const bloom of [0, 1]) { const L = hedges.filter((h) => (h[7] || 0) === bloom); if (!L.length) continue; const [green, pink] = hedge(rnd, bloom); for (const [g, m, c] of [[heart, core], [green, clipped, [0.98, 1.22, 0.72]], [pink, clipped, [2.5, 0.42, 1.6]]]) if (g) scatter(g, m, L.map(([x, y, z, yaw, w, h, d], i) => [x, y, z, yaw + (i % 2) * Math.PI, [w, h * (0.94 + 0.08 * Math.sin(i * 2.3)), d], c && c.map((v) => v * (0.92 + 0.16 * Math.sin(i * 1.9)))]), 170, 60); }
  return { group, trunks, low, fine, view, cast, update(eye, range = 1) { for (const { I, c, far } of cells) I.visible = Math.hypot(c.x - eye.x, c.z - eye.z) < far * range + I.boundingSphere.radius; }, canopies: [...rain.map(([x, , z, s], i) => ({ x, z, r: KINDS[kind[i]].R * s * 0.95, k: 1 })), ...palms.map(([x, , z, s]) => ({ x, z, r: 2.6 * s, k: 0.45 }))], stats: { rain: rain.length, palms: palms.length, hedges: hedges.length, tufts: tufts.reduce((s, l) => s + l.length, 0) + helis.reduce((s, l) => s + l.length, 0) } };
}
