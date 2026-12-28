import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { snowify } from '../snow.js';
import { FINE, BROAD, SHRUB, FROND } from './sprays.js';

// The trees round Changi and inside Jewel: crowns made of sprays of leaves on real limbs, in place of the smooth balls that do for the rest of the
// island. One shape serves every tree of a kind; the graphics card moves its clumps, narrows or spreads it and leans it, so that no two look the same.
const { sin, cos, min, max, sqrt, cbrt, floor, hypot, PI } = Math, TAU = PI * 2, clamp01 = (v) => min(1, max(0, v)), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SHEET = 512, random = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

/** Paints with leaves. Red is how light a leaf is, green is where there is one. */
function painter(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, size, size); const tone = (v) => `rgb(${floor(255 * clamp01(v))},255,0)`;
  draw(g, tone, (x, y, a, l, w, v) => { // one leaf, from its stalk: a pointed oval with a paler rib
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone(v); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -w * 0.75, l * 0.7, -w * 0.6, l, 0); g.bezierCurveTo(l * 0.7, w * 0.6, l * 0.25, w * 0.75, 0, 0); g.fill();
    g.fillStyle = tone(v * 0.8); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, w * 0.75, l * 0.7, w * 0.6, l, 0); g.fill(); g.strokeStyle = tone(v * 1.25); g.lineWidth = max(0.7, w * 0.08); g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
let sheets = null;
/** leaf: four sprays to cut out (sprays.js). mat: leaves close together, to repeat over beds and the insides of bushes. */
export function leafSheets() {
  if (sheets) return sheets;
  const rnd = random(6151), half = SHEET / 2, leaf = painter(SHEET, (g, tone, blade) => {
    const spray = ([u, v], n, l, w, reach) => { const cx = u * SHEET + half / 2, cy = v * SHEET + half / 2; g.save(); g.beginPath(); g.rect(u * SHEET + 3, v * SHEET + 3, half - 6, half - 6); g.clip();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + rnd() * 0.5, r = reach * (0.7 + rnd() * 0.3); g.strokeStyle = tone(0.32); g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + cos(a + 0.25) * r * 0.5, cy + sin(a + 0.25) * r * 0.5, cx + cos(a) * r, cy + sin(a) * r); g.stroke(); }
      for (let i = 0; i < n; i++) { const q = 1 - i / n, a = rnd() * TAU, r = reach * sqrt(q) * (0.9 + rnd() * 0.12), k = 0.78 + rnd() * 0.45; blade(cx + cos(a) * r, cy + sin(a) * r, a + (rnd() - 0.5) * 1.9, l * k, w * k, 0.42 + 0.34 * rnd() + 0.2 * (1 - q)); } g.restore(); };
    spray(FINE, 190, 25, 12, 96); spray(BROAD, 92, 41, 19, 84); spray(SHRUB, 128, 35, 13, 88);
    const x = FROND[0] * SHEET + half / 2, y0 = FROND[1] * SHEET + 5, L = half - 10; g.save(); g.beginPath(); g.rect(FROND[0] * SHEET + 2, FROND[1] * SHEET + 2, half - 4, half - 4); g.clip(); // a palm's frond: v runs out along the rib
    for (let i = 0; i < 46; i++) { const t = (i + 0.5) / 46, l = 118 * sin(min(1, t * 0.93 + 0.12) * 2.95) ** 0.6; for (const s of [-1, 1]) blade(x, y0 + t * L * 0.93, PI / 2 - s * (1.18 - t * 0.62 + (rnd() - 0.5) * 0.13), l * (0.9 + rnd() * 0.16), 7.6, 0.5 + rnd() * 0.36); }
    g.strokeStyle = tone(0.95); g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + L * 0.95); g.stroke(); g.restore();
  });
  const S = 256, mat = painter(S, (g, tone, blade) => { g.fillStyle = tone(0.16); g.fillRect(0, 0, S, S); for (let i = 0; i < 620; i++) { const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = 19 + rnd() * 13, v = 0.2 + 0.62 * (i / 620) * (0.7 + rnd() * 0.5); for (const u of [-S, 0, S]) for (const w of [-S, 0, S]) if (x + u > -40 && x + u < S + 40 && y + w > -40 && y + w < S + 40) blade(x + u, y + w, a, l, l * 0.42, v); } });
  mat.wrapS = mat.wrapT = THREE.RepeatWrapping; return (sheets = { leaf, mat });
}

// ------------------------------------------------ shapes
// aLook: how light, a tint of its own, 1 for wood, 1 for a palm. aClump: the middle of the clump it belongs to and that clump's number, below 0 for wood.
const store = () => ({ p: [], n: [], t: [], l: [], c: [], x: [] });
const put = (o, p, n, u, v, look, clump) => { o.p.push(p.x, p.y, p.z); o.n.push(n.x, n.y, n.z); o.t.push(u, v); o.l.push(...look); o.c.push(...clump); return o.p.length / 3 - 1; };
function sew(o) { const g = new THREE.BufferGeometry(); for (const [name, key, size] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 't', 2], ['aLook', 'l', 4], ['aClump', 'c', 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(o[key], size)); g.setIndex(o.x); return g; }
/** A limb through pts, from r0 thick to r1. */
function limb(o, pts, r0, r1, seg, sides, palm = 0) {
  const c = new THREE.CatmullRomCurve3(pts), f = c.computeFrenetFrames(seg), k = o.p.length / 3, n = V3();
  for (let i = 0; i <= seg; i++) { const t = i / seg, r = r0 + (r1 - r0) * t ** 0.7, p = c.getPointAt(t); for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU; n.copy(f.normals[i]).multiplyScalar(cos(a)).addScaledVector(f.binormals[i], sin(a)); put(o, p.clone().addScaledVector(n, r * (1 + (i ? 0 : 0.35))), n, j / sides, t * 6, [0.8, 0.5, 1, palm], [0, 0, 0, -1]); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = k + i * (sides + 1) + j, b = a + sides + 1; o.x.push(a, a + 1, b, a + 1, b + 1, b); }
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]], Q = new THREE.Quaternion(), E = new THREE.Euler();

/** A rain tree's umbrella: clouds of leaves at the ends of its limbs. per: sprays in each; size: half as wide as one spray. */
function broadleaf({ clouds, per, size, limbs, sides, seed = 41 }) {
  const o = store(), rnd = random(seed), R = 3.9, H = 7.4, fork = 3.1, top = V3(0.12, fork, -0.08), mid = V3(0, 5.3, 0), pads = [];
  for (let i = 0; i < clouds; i++) { const q = (i + 0.55) / clouds, r = R * sqrt(q) * (0.9 + rnd() * 0.14), a = i * 2.39996 + rnd() * 0.5; pads.push({ p: V3(cos(a) * r, H - 2.55 * q ** 1.25 + (rnd() - 0.5) * 0.9, sin(a) * r), w: 1.28 + rnd() * 0.5, a: ((a % TAU) + TAU) % TAU, r }); }
  limb(o, [V3(0, -0.3, 0), V3(0.1, fork * 0.5, 0.06), top], 0.46, 0.33, sides > 4 ? 4 : 1, sides);
  for (let l = 0; l < limbs; l++) { const mine = pads.filter((p) => floor((p.a / TAU) * limbs) === l).sort((a, b) => b.r - a.r); if (!mine.length) continue; const tip = mine[0].p, a = ((l + 0.5) / limbs) * TAU, bend = V3(cos(a) * tip.length() * 0.2, fork + 1.5, sin(a) * tip.length() * 0.2), path = [top.clone().add(V3(0, -0.3, 0)), bend, tip.clone().add(V3(0, -0.4, 0))]; limb(o, path, 0.2, 0.06, sides > 4 ? 5 : 2, sides > 4 ? 5 : 3); if (sides > 4) for (const m of mine.slice(1, 4)) limb(o, [bend, bend.clone().lerp(m.p, 0.55).add(V3(0, 0.3, 0)), m.p.clone().add(V3(0, -0.3, 0))], 0.1, 0.03, 2, 3); }
  const n = V3(), v = V3(), side = V3();
  pads.forEach(({ p, w }, id) => { for (let k = 0; k < per; k++) {
    const a = rnd() * TAU, e = rnd() * 2 - 1, r = cbrt(0.22 + 0.78 * rnd()), f = sqrt(1 - e * e), c = V3(p.x + cos(a) * f * r * w, p.y + e * r * w * 0.55, p.z + sin(a) * f * r * w), s = size * (0.8 + rnd() * 0.45), [u0, v0, u1, v1] = rnd() < 0.72 ? FINE : BROAD, k0 = o.p.length / 3;
    Q.setFromEuler(E.set(-PI / 2 + (rnd() - 0.5) * 2.3, rnd() * TAU, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), rnd() * TAU));
    const light = clamp01(0.62 + 0.42 * e * r + 0.12 * (r - 0.7)) * (0.72 + 0.28 * clamp01((p.y - 4.8) / 2.6)), look = [light, rnd(), 0, 0];
    CORNERS.forEach(([x, y], i) => { v.set(x * s, y * s, 0).applyQuaternion(Q).add(c); n.copy(v).sub(p); n.set(n.x / w, n.y / (w * 0.55), n.z / w).normalize(); side.copy(v).sub(mid).normalize(); n.multiplyScalar(0.62).addScaledVector(side, 0.5).add(side.set(0, 0.2, 0)).normalize(); put(o, v, n, i === 1 || i === 2 ? u1 : u0, i > 1 ? v1 : v0, look, [p.x, p.y, p.z, id]); }); o.x.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3);
  } });
  return sew(o);
}

/** A palm: a slim stem, and fronds that arch over, folded along the rib. */
function palm({ fronds, seg, fold, ring, sides, seed = 17 }) {
  const o = store(), rnd = random(seed), top = V3(0, 9.6, 0), up = V3(0, 1, 0); limb(o, [V3(0, -0.3, 0), V3(0, 4.8, 0), top.clone()], 0.27, 0.15, ring, sides, 1);
  for (let i = 0; i < fronds; i++) {
    const age = i / fronds, a = i * 2.39996 + rnd() * 0.3, L = 3.7 + rnd() * 0.75, rise = 1.35 - age * 1.9, sag = 0.9 + age * 1.7, wide = 0.92 + rnd() * 0.2, k = o.p.length / 3, look = [0.72 + 0.4 * (1 - age), rnd(), 0, 1], tw = (rnd() - 0.5) * 0.5;
    const at = (t) => V3(cos(a + tw * t) * t * L * (1 - 0.12 * t), top.y + rise * sin(t * 1.7) - t * t * sag, sin(a + tw * t) * t * L * (1 - 0.12 * t)), across = fold ? [-1, 0, 1] : [-1, 1];
    for (let j = 0; j <= seg; j++) { const t = j / seg, p = at(t), side = V3(-sin(a + tw * t), 0, cos(a + tw * t)); for (const e of across) { const q = p.clone().addScaledVector(side, e * wide * (fold ? 0.9 : 1)); q.y -= Math.abs(e) * (0.3 + age * 0.32) * (fold ? 1 : 0.4); const n = V3(p.x, (p.y - top.y) * 0.6 + 2.2, p.z).normalize().addScaledVector(side, e * 0.35).addScaledVector(up, 0.25).normalize(); put(o, q, n, FROND[0] + (0.5 + e * 0.49) * 0.5, FROND[1] + (0.012 + t * 0.976) * 0.5, look, [0, top.y, 0, i]); } }
    const m = across.length; for (let j = 0; j < seg; j++) for (let e = 0; e + 1 < m; e++) { const q = k + j * m + e; o.x.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); }
  }
  return sew(o);
}

// ------------------------------------------------ paint
const HEAD = /* glsl */`
  attribute vec4 aLook,aClump; uniform float uTime,uGust; uniform vec3 uNear; varying vec4 vLook; varying vec2 vLeafUv; varying vec3 vL; varying float vH;`;
const MOVE = /* glsl */`
  { vec3 ip=instanceMatrix[3].xyz; float hA=fract(sin(dot(ip.xz,vec2(12.98,78.2)))*43758.5), hB=fract(hA*57.31), hC=fract(hA*191.7), y0=position.y; vec3 q=position;
    float a=sin(aClump.w*12.9898+hA*39.4)*437.585, k1=fract(a), k2=fract(a*7.13), k3=fract(a*23.31), wind=(1.+3.*uGust);
    if(aLook.w<.5){
      if(aClump.w>=0.){ vec3 o=(q-aClump.xyz)*(k3<.10?0.:mix(.80,1.24,k2)); q=aClump.xyz+o+vec3(k1-.5,(k2-.5)*.8,k3-.55)*1.05; }
      float ang=atan(q.z,q.x), wide=(1.+.11*sin(ang*2.+hA*6.28)+.07*sin(ang*3.+hB*6.28))*mix(.74,.97,hB); q.xz*=mix(1.,wide,smoothstep(2.4,5.4,q.y)); q.y*=mix(1.09,.93,hB); q.xz+=(vec2(hC,hA)-.5)*.13*max(q.y-1.,0.);
      q.xz+=vec2(sin(uTime*1.15+ip.x*.07+q.z*.3),cos(uTime*.95+ip.z*.06+q.x*.3))*.010*wind*max(q.y-3.,0.); if(aClump.w>=0.) q.y+=sin(uTime*2.6+aClump.w*2.1+hA*9.)*.018*wind;
    } else {
      if(aClump.w>=0.){ float t=length(q.xz)/4.4; q.xz*=k3<.09?0.:mix(.84,1.08,k2); q.y+=(k1-.6)*1.1*t*t+sin(uTime*1.7+aClump.w*1.7+hA*9.)*.09*wind*t*t; }
      q.xz+=(vec2(hB,hC)-.5)*.020*y0*y0*step(0.,y0)+vec2(sin(uTime*.9+ip.x*.07),cos(uTime*.8+ip.z*.06))*.0011*wind*y0*y0;
    }
    transformed=q; { vec2 e=ip.xz-uNear.xy; if(dot(e,e)<uNear.z) transformed=vec3(0.); } vLook=aLook; vLeafUv=uv; vL=q+ip; vH=hA; }`;
// Smaller copies of the picture lose their thin leaves; what is left counts for more the smaller the copy.
const CUT = /* glsl */`vec2 lq=texture2D(uLeaf,vLeafUv).rg; { vec2 a=dFdx(vLeafUv)*${SHEET}., b=dFdy(vLeafUv)*${SHEET}.; float lod=max(0.,.5*log2(max(max(dot(a,a),dot(b,b)),1e-6))); if(vLook.z<.5&&lq.g*(1.+.22*lod)<.5) discard; }`;

/**
 * The shapes, from near to far, and what they are drawn with. small: for a phone or tablet.
 * near: x, z and radius squared of the ring inside which trees are left out, because close() draws them there in full.
 */
export function createGreenery(small = false) {
  const { leaf } = leafSheets(), uLeaf = { value: leaf }, near = { value: new THREE.Vector3() }, none = { value: new THREE.Vector3() };
  const dress = (s, uNear) => { Object.assign(s.uniforms, { uLeaf, uNear, uTime: U.uTime, uGust: U.uGust }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}`); };
  const FRAG = 'uniform sampler2D uLeaf; varying vec4 vLook; varying vec2 vLeafUv; varying vec3 vL; varying float vH;';
  const paints = (uNear) => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); mat.customProgramCacheKey = () => 'greenery'; depth.customProgramCacheKey = () => 'greenery depth';
    depth.onBeforeCompile = (s) => { dress(s, uNear); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`).replace('#include <map_fragment>', CUT); };
    mat.onBeforeCompile = (s) => {
      dress(s, uNear); Object.assign(s.uniforms, { uSunT: U.uSun, uLightT: U.uLight });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\n${FRAG} uniform vec3 uSunT,uLightT;`)
        .replace('#include <color_fragment>', /* glsl */`${CUT}
          vec3 lf=mix(vec3(.022,.041,.013),vec3(.070,.090,.027),vH*.6+.25*vnoise(vL.xz*.3)+.15*vLook.y); lf=mix(lf,vec3(.085,.080,.022),step(.93,vLook.y)*.45); lf=mix(lf,lf*vec3(1.05,1.12,.80),vLook.w);
          lf*=vec3(.93,1.04,.90)*vLook.x*1.12*(.42+1.02*lq.r)*(.86+.28*vLook.y); vec3 wood=mix(mix(vec3(.105,.082,.060),vec3(.175,.150,.120),vnoise(vec2(vLeafUv.x*17.,vLeafUv.y*2.3)+vH*9.)),vec3(.17,.15,.125)*(.72+.28*step(.22,fract(vLeafUv.y*4.))),vLook.w);
          diffuseColor.rgb=mix(lf*1.25,wood,vLook.z);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;') // a spray is lit as part of its clump, whichever side of it one sees
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 V=normalize(cameraPosition-vL); float back=max(dot(-V,uSunT),0.), turned=.5-.5*dot(normalize((vec4(normal,0.)*viewMatrix).xyz),uSunT); reflectedLight.directDiffuse+=(1.-vLook.z)*lf*vec3(1.15,1.2,.55)*uLightT*(.030*turned+.11*back*back*back); }`);
    };
    snowify({ isMesh: true, material: mat, children: [] }, { amount: 0.86 }); return { mat, depth };
  };
  const far = paints(near), full = paints(none);
  const rough = broadleaf({ clouds: 26, per: 4, size: 1.02, limbs: 5, sides: 4 }), feather = palm({ fronds: 17, seg: 3, fold: false, ring: 2, sides: 4 });
  const tree = small ? rough : broadleaf({ clouds: 34, per: 13, size: 0.62, limbs: 6, sides: 7 }), fan = small ? feather : palm({ fronds: 25, seg: 5, fold: true, ring: 7, sides: 8 });
  /** Trees round the camera, picked out of the lots they stand in. */
  const most = [420, 420], group = new THREE.Group(), lots = [tree, fan].map((g, i) => { const m = new THREE.InstancedMesh(g, full.mat, most[i]); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = full.depth; m.count = 0; m.visible = m.frustumCulled = m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; group.add(m); return m; }); group.matrixAutoUpdate = false;
  /** sets: lots of matrices, trees and palms apart; each has the middle of the square it covers and how far that reaches. */
  function close(eye, sets, reach = 230) {
    const n = [0, 0], r = sqrt(max(0, reach * reach - (eye.y * 0.8) ** 2)); near.value.set(eye.x, eye.z, r * r);
    if (r) for (const { x, z, wide, at } of sets) if (hypot(x - eye.x, z - eye.z) < r + wide) at.forEach((a, k) => { for (let i = 0; a && i < a.length; i += 16) { const dx = a[i + 12] - eye.x, dz = a[i + 14] - eye.z; if (dx * dx + dz * dz < r * r && n[k] < most[k]) lots[k].instanceMatrix.array.set(a.subarray(i, i + 16), n[k]++ * 16); } });
    if (n[0] === most[0] || n[1] === most[1]) if (reach > 40) return close(eye, sets, reach * 0.8); // a thick wood: draw the ring in
    lots.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if (n[k]) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n[k] * 16); m.instanceMatrix.needsUpdate = true; } });
  }
  return { ...far, full, group, close, tree: [tree, rough], palm: [fan, feather] };
}
