import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { V3, mergeGeometries } from '../geo.js';
import { extend } from './surface.js';

const { clamp, lerp } = THREE.MathUtils, ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth curve through [z, y] points, without overshoot. */
const curve = (p) => (z) => { if (z <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (z <= p[i][0]) { const s = (j) => (j < 1 || j >= p.length ? 0 : (p[j][1] - p[j - 1][1]) / (p[j][0] - p[j - 1][0])), m = (j) => { const a = s(j), b = s(j + 1); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); }, h = p[i][0] - p[i - 1][0], t = (z - p[i - 1][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[i - 1][1] + (t3 - 2 * t2 + t) * h * m(i - 1) + (3 * t2 - 2 * t3) * p[i][1] + (t3 - t2) * h * m(i); } return p[p.length - 1][1]; };

/**
 * Body shapes, nose to +z, in metres. top: the car's outline seen from the side. belt: bottom of the windows. inset, tumble: how far the cabin leans in.
 * doors: front edge, middle pillar, back edge. lamp, tail: height of the lights. cabin: back and front limits of the side glass.
 */
export const SHAPES = {
  hatch: { w: 1.80, z: [-2.04, 2.06], axle: 1.29, floor: 0.17, roof: 1.49, belt: [[-2.04, 0.99], [0, 0.95], [1.1, 0.90], [2.06, 0.80]], top: [[-2.04, 0.96], [-1.92, 1.12], [-1.55, 1.38], [-1.15, 1.465], [-0.3, 1.49], [0.22, 1.445], [0.55, 1.29], [1.0, 1.005], [1.2, 0.955], [1.7, 0.86], [2.06, 0.72]], inset: 0.90, tumble: 0.20, doors: [0.98, 0.0, -0.92], cabin: [-1.42, 1.2], lamp: 0.665, tail: 0.86 },
  taxi: { w: 1.83, z: [-2.36, 2.30], axle: 1.38, floor: 0.17, roof: 1.46, belt: [[-2.36, 0.98], [0, 0.94], [1.2, 0.89], [2.3, 0.78]], top: [[-2.36, 0.95], [-2.2, 1.01], [-1.75, 1.045], [-1.52, 1.08], [-0.98, 1.36], [-0.5, 1.45], [0.05, 1.46], [0.36, 1.405], [0.7, 1.24], [1.12, 0.985], [1.32, 0.94], [1.9, 0.85], [2.3, 0.70]], inset: 0.90, tumble: 0.21, doors: [1.08, 0.08, -0.86], cabin: [-1.36, 1.3], lamp: 0.64, tail: 0.84 },
  van: { w: 1.88, z: [-2.36, 2.26], axle: 1.36, floor: 0.20, roof: 1.98, belt: [[-2.36, 1.14], [1.2, 1.12], [1.9, 1.02], [2.26, 0.92]], top: [[-2.36, 1.90], [-2.2, 1.955], [0, 1.98], [0.9, 1.955], [1.18, 1.86], [1.55, 1.50], [1.88, 1.15], [2.04, 1.04], [2.26, 0.92]], inset: 0.96, tumble: 0.09, doors: [1.72, 0.62, 0.60], cabin: [0.66, 1.95], lamp: 0.72, tail: 0.98 },
  cabrio: { w: 1.80, z: [-2.04, 2.06], axle: 1.26, floor: 0.15, roof: 1.27, belt: [[-2.04, 0.86], [-0.9, 0.91], [0.8, 0.88], [2.06, 0.70]], top: [[-2.04, 0.82], [-1.86, 0.90], [-1.2, 0.95], [-0.95, 0.94], [0.78, 0.93], [1.05, 0.92], [1.6, 0.82], [2.06, 0.64]], inset: 0.93, tumble: 0.1, doors: [0.80, -0.48, -0.5], cabin: null, well: [-1.02, 0.74, 0.66], lamp: 0.63, tail: 0.76 },
};

const cache = {};
function shell(type) {
  if (cache[type]) return cache[type]; const d = SHAPES[type], top = curve(d.top), belt = curve(d.belt), [zr, zf] = d.z, st = [], N = 66, R = 0.13;
  for (let i = 0; i <= 7; i++) { const a = (i / 7) * Math.PI / 2; st.push([zr + R * (1 - Math.cos(a)), R * (1 - Math.sin(a))]); }
  for (let i = 1; i < N; i++) st.push([lerp(zr + R, zf - R, i / N), 0]); for (let i = 0; i <= 7; i++) { const a = (i / 7) * Math.PI / 2; st.push([zf - R * (1 - Math.sin(a)), R * (1 - Math.cos(a))]); }
  const half = 24, pos = [], info = [], idx = [], m = half * 2;
  for (const [z, cut] of st) {
    const e = Math.max(0, Math.abs(z) - 1.15) / (Math.max(-zr, zf) - 1.15), hw = (d.w / 2) * (1 - 0.13 * e ** 3) - cut, y0 = d.floor + cut * 0.9 + 0.05 * e ** 4, t = top(z) - cut * 0.75, b = Math.min(belt(z) - cut * 0.7, t - 0.022), c = clamp((t - b) / 0.32, 0, 1), xb = hw * lerp(0.915, d.inset, c), P = [];
    P.push([0, y0], [hw * 0.55, y0], [hw * 0.86, y0 + 0.012], [hw * 0.955, y0 + 0.06], [hw * 0.982, y0 + 0.15], [hw * 0.996, y0 + 0.27], [hw, lerp(y0, b, 0.56)], [hw * 0.996, lerp(y0, b, 0.70)], [hw * 0.984, lerp(y0, b, 0.84)], [hw * 0.966, b - 0.05], [hw * 0.948, b - 0.016], [xb, b]);
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI / 2, y = b + (t - b) * Math.sin(a) ** lerp(0.9, 0.42, c), k = (y - b) / (t - b); P.push([xb * (1 - d.tumble * c * k) * Math.max(0, Math.cos(a)) ** lerp(0.8, 0.36, c), y + 0.035 * (1 - c) * Math.sin(a) * 0]); }
    const full = [...P, ...P.slice(1, -1).reverse().map(([x, y]) => [-x, y])]; for (const [x, y] of full) { pos.push(x, y, z); info.push(b, t); }
  }
  const k = (half - 1) * 2, rings = st.length; for (let i = 0; i < rings - 1; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + ((j + 1) % k); idx.push(a, a + k, b, b, a + k, b + k); }
  for (const [r, flip] of [[0, true], [rings - 1, false]]) { const c = pos.length / 3; let y = 0; for (let j = 0; j < k; j++) y += pos[(r * k + j) * 3 + 1] / k; pos.push(0, y, st[r][0]); info.push(info[r * k * 2], info[r * k * 2 + 1]); for (let j = 0; j < k; j++) { const a = r * k + j, b = r * k + ((j + 1) % k); if (flip) idx.push(c, a, b); else idx.push(c, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRim', new THREE.Float32BufferAttribute(info, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  // the winding must face outward
  const n = g.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getX(i) * pos[i * 3] + n.getZ(i) * pos[i * 3 + 2] * 0.2; if (s < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
  return (cache[type] = g);
}

const F = (v) => (v < 0 ? `(${Number(v).toFixed(4)})` : Number(v).toFixed(4));
/** What each point of the shell is: glass(g > 0), its rubber edge, a lamp, the grille, a seam, or paint. */
const PARTS = (d) => `
  float gHW=${F(d.w / 2)};
  float pane(vec3 p,vec3 n){ float b=vRim.x,t=vRim.y,g=-1.; ${d.cabin ? `
    if(abs(n.x)>.42){ g=min(p.y-b-.030,t-.085-p.y); g=min(g,p.z-${F(d.cabin[0])}-(p.y-b)*.42); g=min(g,${F(d.cabin[1])}-p.z); g=min(g,abs(p.z-${F(d.doors[1])})-.040); ${d.doors[2] < d.doors[1] - 0.2 ? `g=min(g,abs(p.z-${F(d.doors[2])})-.022);` : ''} }
    else if(abs(n.z)>.26&&p.y>b+.02){ g=min(${F(d.roof - 0.055)}-p.y,gHW*${F(d.inset)}-.115-(p.y-b)*.27-abs(p.x)); g=min(g,p.y-b-.050); }` : ''} return g; }
  float box(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  float headlamp(vec3 p){ float e=smoothstep(.30,.86,abs(p.x)/gHW); return max(max(${F(d.z[1] - 0.52)}-p.z+.0,abs(p.y-${F(d.lamp)}-.030*e+.10*(${F(d.z[1])}-p.z))-mix(.030,.074,e)),${F(d.w / 2 * 0.50)}-abs(p.x)); }
  float taillamp(vec3 p){ return max(max(p.z-${F(d.z[0] + 0.34)},abs(p.y-${F(d.tail)})-${type(d)}),${F(d.w / 2 * (d.roof > 1.8 ? 0.80 : 0.52))}-abs(p.x)); }
  float line(float x,float w){ float a=fwidth(x)+.0006; return 1.-smoothstep(w,w+a,abs(x)); }
  float seams(vec3 p,vec3 n){ float b=vRim.x, s=0.; bool side=abs(n.x)>.55; if(side&&p.y<b+.02&&p.y>.30){ s=max(line(p.z-${F(d.doors[0])}+(p.y-.6)*.10,.003),line(p.z-${F(d.doors[1])},.003)); ${d.doors[2] < d.doors[1] - 0.2 ? `s=max(s,line(p.z-${F(d.doors[2])}-max(0.,.62-p.y)*.55,.003));` : ''} } if(side&&p.z<${F(d.doors[0])}&&p.z>${F(Math.min(d.doors[1], d.doors[2]))}) s=max(s,line(p.y-.305,.003));
    if(n.y>.5&&p.z>1.02){ s=max(s,line(abs(p.x)-gHW*.80,.003)*step(p.z,${F(d.z[1] - 0.22)})); } if(p.z>${F(d.z[1] - 0.46)}&&p.y<${F(d.lamp - 0.07)}&&side) s=max(s,line(p.z-${F(d.z[1] - 0.44)},.003)); if(p.z<${F(d.z[0] + 0.42)}&&p.y<.62) s=max(s,max(side?line(p.z-${F(d.z[0] + 0.40)},.003):0.,line(p.y-.60,.003))); if(p.z<${F(d.z[0] + 0.3)}&&p.y>.60&&n.z<-.4) s=max(s,line(abs(p.x)-gHW*.74,.003)*step(p.y,b)); return s; }`;
function type(d) { return d.roof > 1.8 ? '.17' : '.060'; }
const HEAD = (d) => `#include <common>\n${NOISE_GLSL} varying vec3 vO,vNo; varying vec2 vRim; uniform float uNight,uStop; float gRough,gMetal,gCoat; vec3 gLight; ${PARTS(d)}
  bool cut(vec3 p){ vec2 a=vec2(abs(p.z)-${F(d.axle)},p.y-.335); if(abs(p.x)>gHW-.42&&dot(a,a)<.1521&&p.y<.80) return true; ${d.well ? `if(p.z>${F(d.well[0])}&&p.z<${F(d.well[1])}&&p.y>vRim.x-.004&&box(p.xz,vec2(0.,${F((d.well[0] + d.well[1]) / 2)}),vec2(${F(d.well[2])},${F((d.well[1] - d.well[0]) / 2)}),.16)<0.) return true;` : ''} return false; }`;
const VERT = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRim; varying vec3 vO,vNo; varying vec2 vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vNo=normal; vRim=aRim;'); };

/** Paint, trim and lamps in one go. solid: dark opaque windows, for cars nobody can get into. */
function paintwork(type, paint, solid) {
  const d = SHAPES[type], stop = { value: 0 }, c = new THREE.Color(paint), pale = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.08, m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
  extend(m, `body ${type} ${solid}`, (s) => {
    Object.assign(s.uniforms, { uNight: U.uNight, uStop: stop }); VERT(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD(d)).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p=vO,n=normalize(vNo); if(cut(p)) discard; float g=pane(p,n); gRough=.36; gMetal=${pale ? '.18' : '.30'}; gCoat=1.; gLight=vec3(0.); float w=fwidth(g)+.0004;
      if(!gl_FrontFacing){ if(g>0.) discard; diffuseColor.rgb=vec3(.030,.029,.028); gRough=.9; gMetal=0.; gCoat=0.; }
      else {
        float lamp=headlamp(p), tail=taillamp(p), nose=smoothstep(${F(d.z[1] - 0.10)},${F(d.z[1] - 0.05)},p.z), back=1.-smoothstep(${F(d.z[0] + 0.05)},${F(d.z[0] + 0.10)},p.z), dirt=(1.-smoothstep(.20,.62,p.y))*(.35+.65*fbm(p.zy*7.+p.x));
        float grille=max(-box(p.xy,vec2(0.,${F(d.lamp - 0.045)}),vec2(gHW*.47,.055),.03),-box(p.xy,vec2(0.,.315),vec2(gHW*.66,.060),.03));
        diffuseColor.rgb*=1.-.42*seams(p,n)*step(g,0.); diffuseColor.rgb*=1.+.10*(hash21(floor(p.zy*900.)+floor(p.x*900.))-.5)*gMetal*2.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.112,.092),dirt*.42); gCoat=1.-dirt*.75; gRough=mix(gRough,.75,dirt*.8);
        if(p.y<.245||(abs(n.x)>.4&&length(vec2(abs(p.z)-${F(d.axle)},p.y-.335))<.420&&p.y<.80)){ diffuseColor.rgb=vec3(.022); gRough=.72; gMetal=0.; gCoat=0.; }
        if(nose>.5&&grille>0.&&n.z>.3){ float slat=step(.42,fract(p.y*42.)); diffuseColor.rgb=mix(vec3(.006),vec3(.050),slat); gRough=.42; gMetal=.4; gCoat=.2; if(grille<.007&&p.y>.45){ diffuseColor.rgb=vec3(.72); gMetal=1.; gRough=.16; } }
        if(back>.5&&n.z<-.3&&p.y<.36){ diffuseColor.rgb=vec3(.024); gRough=.6; gMetal=0.; gCoat=0.; }
        ${d.cabin ? `if(abs(n.x)>.5&&g<-.02){ for(int i=0;i<2;i++){ float z=(i==0?${F(d.doors[1] + 0.19)}:${F(d.doors[2] + 0.19)}); if(box(p.zy,vec2(z,vRim.x-.115),vec2(.085,.0135),.012)<0.${d.doors[2] < d.doors[1] - 0.2 ? '' : '&&i==0'}){ diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),.35); gMetal=.6; gRough=.25; } } }` : ''}
        if(g>-.020-w&&g<=0.){ diffuseColor.rgb=vec3(.010); gRough=.45; gMetal=0.; gCoat=.3; }
        if(lamp<0.){ vec2 q=vec2(abs(p.x)-gHW*.73,p.y-${F(d.lamp - 0.004)}); float r=length(q*vec2(1.,1.15)), eye=1.-smoothstep(.044,.050,r), ring=smoothstep(.044,.050,r)*(1.-smoothstep(.056,.062,r)), run=1.-smoothstep(.006,.011,abs(-lamp-.012)); diffuseColor.rgb=mix(vec3(.10,.105,.11),vec3(.55,.57,.60),ring+.30*step(.5,fract(p.x*60.))*step(r,.13)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.88),eye*.7); gRough=.10; gMetal=.35; gCoat=1.; gLight=vec3(1.,.96,.88)*(eye*mix(.10,9.,uNight)+run*mix(.55,2.2,uNight)); if(lamp>-.006){ diffuseColor.rgb=vec3(.02); gLight=vec3(0.); } }
        if(tail<0.){ float cell=.75+.25*step(.5,fract(p.x*36.))*step(.5,fract(p.y*36.)); bool white=abs(p.y-${F(d.tail)}+.036)<.017&&abs(p.x)<gHW*.74; diffuseColor.rgb=white?vec3(.62,.60,.58):vec3(.38,.012,.010)*cell; gRough=.12; gMetal=0.; gCoat=1.; gLight=white?vec3(0.):vec3(1.,.035,.02)*(mix(.05,.95,uNight)+uStop*2.4)*cell; if(tail>-.005){ diffuseColor.rgb=vec3(.02); gLight=vec3(0.); } }
        if(g>0.){ ${solid ? 'diffuseColor.rgb=vec3(.010,.013,.014)+vec3(.020)*smoothstep(.02,.30,vRim.y-p.y); gRough=.035; gMetal=0.; gCoat=1.;' : 'discard;'} }
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=gCoat;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gLight;');
  }); return { m, stop };
}
const panes = {};
/** See-through windows, for cars you can sit in. */
function windows(type) { const d = SHAPES[type]; return (panes[type] ??= extend(new THREE.MeshPhysicalMaterial({ color: '#0c1412', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02 }), `panes ${type}`, (s) => { Object.assign(s.uniforms, { uNight: U.uNight, uStop: { value: 0 } }); VERT(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD(d)).replace('#include <color_fragment>', '#include <color_fragment>\nif(pane(vO,normalize(vNo))<=0.||cut(vO)) discard; if(vO.z>.4&&vO.y>vRim.y-.16) diffuseColor.a=min(1.,diffuseColor.a+.25);'); })); }

const flat = (g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
export const tint = (g, hex) => { const c = new THREE.Color(hex), q = flat(g), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
const block = (w, h, d, x, y, z, hex, r = 0) => tint(r ? new THREE.CapsuleGeometry(1, 0.6, 6, 14).scale(w / 2, h / 2.6, d / 2).translate(x, y, z) : new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

/** Tyre with a real sidewall, a ten-spoke alloy and a brake disc behind it. */
export function wheelGeometry(R = 0.335) {
  const lathe = (p, seg = 40) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateZ(Math.PI / 2), parts = [];
  parts.push(tint(lathe([[0.215, -0.085], [0.235, -0.098], [0.285, -0.104], [0.318, -0.092], [R, -0.070], [R + 0.001, 0], [R, 0.070], [0.318, 0.092], [0.285, 0.104], [0.235, 0.098], [0.215, 0.085]]), '#0b0b0c'));
  parts.push(tint(lathe([[0.222, -0.092], [0.226, -0.080], [0.205, -0.066], [0.200, 0.066], [0.226, 0.080], [0.222, 0.092]]), '#9fa4a8'), tint(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 28).rotateZ(Math.PI / 2), '#4c4a48'), tint(new THREE.CylinderGeometry(0.196, 0.196, 0.01, 28).rotateZ(Math.PI / 2), '#060606'));
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) for (const o of [-0.11, 0.11]) { const a = (i / 5) * Math.PI * 2 + o; parts.push(tint(new THREE.BoxGeometry(0.022, 0.175, 0.024).translate(s * 0.066, 0.122, 0).rotateX(a), '#b4b9bd')); } parts.push(tint(new THREE.CylinderGeometry(0.048, 0.052, 0.03, 18).rotateZ(Math.PI / 2).translate(s * 0.064, 0, 0), '#b4b9bd')); }
  return mergeGeometries(parts);
}

/** Dashboard, seats, wheel arches and mirrors. */
function fittings(type, paint, driver) {
  const d = SHAPES[type], hw = d.w / 2, dark = '#121213', seat = type === 'cabrio' ? '#5b3420' : '#2a2a2c', g = [], b = curve(d.belt)(0.6), H = driver.y;
  for (const z of [d.axle, -d.axle]) for (const s of [-1, 1]) { const a = new THREE.CylinderGeometry(0.392, 0.392, 0.36, 24, 1, true, -Math.PI / 2, Math.PI); a.rotateZ(Math.PI / 2); a.rotateX(0); a.translate(s * (hw - 0.21), 0.335, z); const p = a.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.18) p.setY(i, 0.18); a.computeVertexNormals(); g.push(tint(a, '#050505')); }
  g.push(block(d.w - 0.18, 0.06, 2.7, 0, 0.24, -0.2, dark), block(d.w - 0.30, 0.17, 0.40, 0, b - 0.12, driver.z + 0.92, '#19191a', 1), block(0.20, 0.20, 0.9, 0, 0.36, driver.z + 0.28, dark));
  const chairs = type === 'van' ? [[driver.x, driver.z], [-driver.x, driver.z]] : type === 'cabrio' ? [[driver.x, driver.z], [-driver.x, driver.z]] : [[driver.x, driver.z], [-driver.x, driver.z], [driver.x, driver.z - 0.92], [-driver.x, driver.z - 0.92]];
  for (const [x, z] of chairs) { g.push(block(0.50, 0.17, 0.52, x, H - 0.15, z + 0.10, seat, 1)); const back = new THREE.CapsuleGeometry(1, 0.7, 6, 14).scale(0.245, 0.235, 0.075).rotateX(-0.30).translate(x, H + 0.20, z - 0.24); g.push(tint(back, seat)); g.push(tint(new THREE.CapsuleGeometry(1, 0.5, 5, 12).scale(0.12, 0.065, 0.05).rotateX(-0.25).translate(x, H + 0.62, z - 0.37), seat)); }
  if (d.cabin) for (const s of [-1, 1]) g.push(tint(new THREE.SphereGeometry(1, 18, 12).scale(0.095, 0.068, 0.055).translate(s * (hw + 0.075), b + 0.085, d.doors[0] - 0.16), paint), block(0.07, 0.022, 0.05, s * (hw + 0.005), b + 0.045, d.doors[0] - 0.14, dark), tint(new THREE.CircleGeometry(1, 18).scale(0.075, 0.050, 1).rotateY(Math.PI).translate(s * (hw + 0.078), b + 0.086, d.doors[0] - 0.217), '#aeb8bd'));
  else for (const s of [-1, 1]) g.push(tint(new THREE.SphereGeometry(1, 18, 12).scale(0.085, 0.06, 0.05).translate(s * (hw + 0.05), b + 0.09, 0.62), paint));
  for (const s of [-0.5, 0.5]) g.push(tint(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 14).rotateX(Math.PI / 2).translate(s, d.floor + 0.075, d.z[0] + 0.02), '#8a8f92'));
  return mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
}
const shade = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ vec2 q=max(abs(v)-vec2(.62,.80),0.)/vec2(.38,.20); float a=1.-smoothstep(0.,1.,length(q)); gl_FragColor=vec4(0.,0.,0.,a*a*.80); }' });

/** Assemble the painted shell, glass, cabin and the soft darkness underneath. */
export function buildBody(type, paint, solid, driver) {
  const d = SHAPES[type], body = new THREE.Group(), { m, stop } = paintwork(type, paint, solid), add = (g, mat, cast = true) => { const k = new THREE.Mesh(g, mat); k.castShadow = cast; k.receiveShadow = true; body.add(k); return k; };
  add(shell(type), m); const reflect = [m]; if (!solid && d.cabin) { const w = windows(type), k = add(shell(type), w, false); k.renderOrder = 2; reflect.push(w); }
  add(fittings(type, paint, driver), (buildBody.trim ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide }))); reflect.push(buildBody.trim);
  if (!d.cabin) { const W = d.w - 0.36, g = new THREE.PlaneGeometry(W, 0.50, 10, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.10 * (p.getX(i) / (W / 2)) ** 2); g.rotateX(-0.62); g.translate(0, 1.10, 0.66); g.computeVertexNormals(); const glass = (buildBody.screen ??= new THREE.MeshPhysicalMaterial({ color: '#101a18', roughness: 0.03, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 })); add(g, glass, false).renderOrder = 2; reflect.push(glass); }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(d.w * 1.30, (d.z[1] - d.z[0]) * 1.10).rotateX(-Math.PI / 2).translate(0, 0.022, (d.z[0] + d.z[1]) / 2), shade); under.renderOrder = 1;
  return { body, under, reflect, stop, shape: d };
}
