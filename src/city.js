import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, NOISE_GLSL } from './env.js';
import { CORE, groundHeight, field, Buf } from './world.js';
import { settle } from './overlap.js';
import { outset } from './outline.js';

import buildingData from './data/buildings.bin?inline';
import treeData from './data/trees.bin?inline';

const load = async (url) => (await fetch(url)).arrayBuffer();
let seed = 11; export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[(rnd() * a.length) | 0];
const hex = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; }; // linear bytes

// 0 glass tower, 1 HDB, 2 condo or hotel, 3 shophouse, 4 low commercial, 5 warehouse
const PAL = [
  ['#6d93a8', '#5c8a93', '#8aa3b5', '#4f7393', '#93a7a4', '#7f8c9c', '#a08f7a', '#6fa0b8'],
  ['#efe9dc', '#e9dcc6', '#f3efe8', '#dfe6e6', '#efd9c6', '#e6e2d2'],
  ['#e8e2d6', '#d9cfc0', '#cfd4d4', '#efeae0', '#c9b9a4', '#dcd8ce'],
  ['#f2d9a8', '#e9b9a0', '#bcd6c8', '#f0e6d2', '#d6c3dc', '#a9cbd9', '#f3c98d', '#e8e0cc'],
  ['#d8d0c2', '#e6e0d4', '#c4c2bb', '#cdb8a0', '#e9e6df'],
  ['#c9cdd0', '#b7c0c6', '#d6d3cb', '#9fb0ba'],
].map((l) => l.map(hex));
const TILE = ['#b4593a', '#a84f35', '#c0694a', '#9c4a36'].map(hex), FLAT = ['#8d8a84', '#a39e95', '#77777a', '#b3ada2', '#94877a'].map(hex);
export const COLOURS = { walls: PAL, tile: TILE, flat: FLAT }; // for the rest of the island, built elsewhere (island/build.js)
// Elevated stations stand here as plain blocks. Where the railway is drawn they make way for it, see hide() below. These, in the detailed middle, go without clutter on the roof, which would be left hanging: Kallang, Aljunied, Paya Lebar and Redhill.
const STATIONS = [[1428, -3093], [2716, -3643], [3841, -3829], [-4645, -679]], isStation = (x, z) => STATIONS.some(([a, b]) => Math.hypot(a - x, b - z) < 30);

let facadeMat = null;
export function facadeMaterial() {
  if (facadeMat) return facadeMat;
  const m = (facadeMat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, vertexColors: true }));
  // Reuse the static roof grid, including landmark stamps made before the first render.
  const roofs = new THREE.DataTexture(field.height, field.gw, field.gh, THREE.RedFormat, THREE.FloatType);
  roofs.needsUpdate = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uNight: U.uNight, uTime: U.uTime, tRoofs: { value: roofs }, uGroundCol: U.uGroundCol,
      uBounds: { value: new THREE.Vector4(CORE.x, CORE.z, CORE.w, CORE.h) },
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aInfo; attribute vec2 aWall; varying vec4 vInfo; varying vec2 vWall; varying vec3 vW; varying vec3 vTan;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo=aInfo; vWall=aWall; vW=position; vTan=normalMatrix*cross(vec3(0.,1.,0.),normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${NOISE_GLSL}
      varying vec4 vInfo; varying vec2 vWall; varying vec3 vW; varying vec3 vTan; uniform float uNight,uTime;
      float gR,gM; vec3 gE; vec2 gTilt;
      uniform highp sampler2D tRoofs; uniform vec4 uBounds; uniform vec3 uGroundCol;
      // Approximate which parts of the reflected sky are hidden by neighbouring blocks.
      float skyline(vec3 ray){
        float cover=0., t=11.;
        for(int i=0;i<10;i++){
          vec3 p=vW+ray*t;
          vec2 uv=(p.xz-uBounds.xy)/uBounds.zw;
          if(p.y<0.||p.y>330.||any(greaterThan(abs(uv-.5),vec2(.5)))) break;
          float roof=texture2D(tRoofs,uv).r;
          float edge=2.+.04*t;
          cover=max(cover,smoothstep(-edge,edge,roof-p.y)*(1.-smoothstep(100.,360.,t)));
          t=t*1.30+5.;
        }
        return cover;
      }
      float aastep(float e,float x,float w){ return clamp((x-e)/max(w,1e-4)+.5,0.,1.); }
      // antialiased window: 1 inside [a,b], fading to its average when smaller than a pixel
      float slot(float x,float a,float b,float w){ float f=fract(x); float s=aastep(a,f,w)*(1.-aastep(b,f,w)); return mix(s,b-a,clamp(w*1.7-.45,0.,1.)); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        float type=floor(vInfo.x+.5), sd=vInfo.y/255., tall=vInfo.z*2.; bool roof=vInfo.w>127.;
        vec3 base=diffuseColor.rgb; gR=.82; gM=0.; gE=vec3(0.); gTilt=vec2(0.);
        float v=vWall.y, u=vWall.x, dist=length(vW-cameraPosition);
        base=mix(vec3(dot(base,vec3(.3,.6,.1))),base,.74)*.80;
        float grime=.9+.16*fbm(vW.xz*.06+v*.05);
        if(roof){
          float n=vnoise(vW.xz*.5); base*=.78+.35*n*grime;
          if(type==3.){ float r=slot(vW.x*.9+vW.z*.9,.0,.55,fwidth(vW.x+vW.z)); base*=.84+.24*r; gR=.75; }
          else if(tall>14.){ float g2=hash21(floor(vW.xz/7.)); base*=.72+.45*step(.35,g2); base=mix(base,vec3(.09,.16,.05),step(.86,g2)*.7); }
          if(type==5.) base*=.88+.2*slot(vW.x*.55,.1,.9,fwidth(vW.x*.55));
        } else {
          float fh=type==0.?4.:(type==1.?2.9:3.4), bw=type==0.?1.6:(type==1.?3.2:(type==3.?2.1:2.9));
          bw*=.85+.5*fract(sd*7.3);
          vec2 g=vec2(u/bw,v/fh), w=fwidth(g); vec2 id=floor(g);
          float h=hash21(id+sd*91.7), hf=hash21(vec2(id.y,sd*53.)), far=clamp(max(w.x,w.y)*1.4-.35,0.,1.);
          float win; vec3 glass=vec3(.055,.075,.09); float lit=.34;
          float style=fract(sd*17.7);
          if(type==0.){
            float ver=slot(g.x,.05,.95,w.x), hor=slot(g.y,.0,style<.5?.72:.9,w.y);
            win=ver*hor; if(style>.8) win=slot(g.x*.5,.0,.62,w.x*.5)*hor;
            glass=base*mix(.43,.58,hf)*(.85+.3*vnoise(vec2(u*.05+sd,v*.03)));
            base=mix(base*.58,vec3(.44,.45,.46),fract(sd*5.1));
            // Blinds vary by office rather than by pane. Thin mullions fade below a pixel.
            float room=hash21(vec2(floor(id.x/3.),id.y)+sd*31.);
            float blind=step(.68,room)*smoothstep(1.-.57*hf,1.02-.57*hf,fract(g.y))*(1.-far);
            glass=mix(glass,vec3(.31,.29,.245),blind*.44);
            float seam=slot(g.x,.48,.52,w.x)*(1.-far);
            glass*=1.-.5*seam;
            gM=.78*win*(1.-.65*seam-.34*blind); gR=mix(.42,mix(.09,.17,h),win); gTilt=(vec2(h,hash21(id+3.1))-.5)*.013*win*(1.-far*.6);
            float mech=1.-smoothstep(.4,.6,abs(fract(v/ (52.+20.*sd))-.5)*20.); base*=1.-.35*mech; win*=1.-mech*.85;
            lit=.46;
          } else if(type==1.){
            float col=floor(u/(bw*4.)); float acc=step(.72,hash21(vec2(col,sd*31.)));
            vec3 ac=.40+.17*cos(6.2831*(fract(sd*3.7)+vec3(0.,.33,.6))); base=mix(base,mix(ac,base,.35),acc*.75);
            float cor=step(.5,fract(sd*11.)); // long corridor slabs or punched windows
            win=mix(slot(g.x,.16,.80,w.x)*slot(g.y,.30,.82,w.y),slot(g.y,.36,.86,w.y)*slot(g.x*.25,.04,.96,w.x*.25)*.85,cor*(1.-acc));
            base*=.86+.14*slot(g.y,.12,1.,w.y); lit=.4;
          } else if(type==2.){
            float slab=slot(g.y,.0,.16,w.y); win=slot(g.y,.24,.92,w.y)*slot(g.x,.08,.90,w.x); base=mix(base,vec3(.86,.85,.82),slab*.6);
            gM=.35*win; gTilt=(vec2(h,hf)-.5)*.02*win; lit=.36; glass=vec3(.09,.13,.15);
          } else if(type==3.){
            float up=step(3.6,v); win=slot(g.x,.22,.78,w.x)*mix(slot(v/3.6,.1,.8,fwidth(v/3.6)),slot(g.y,.2,.86,w.y),up);
            vec3 sh=.42+.3*cos(6.2831*(fract(sd*9.1)+vec3(.1,.4,.65))); glass=mix(glass,sh,up*.75*step(.35,fract(sd*4.4))); lit=.5;
          } else if(type==5.){ base*=.9+.14*slot(u*1.4,.0,.5,fwidth(u*1.4)); win=slot(g.x*.2,.2,.8,w.x*.2)*slot(v/7.,.05,.6,fwidth(v/7.)); glass=base*.45; lit=.12; }
          else { win=slot(g.x,.06,.94,w.x)*slot(g.y,.26,.84,w.y); glass=vec3(.07,.09,.10); gM=.25*win; lit=.46; }
          // street level: glazed shopfronts under a run of coloured shop signs
          float shop=type==1.||type==5.?0.:step(v,4.3)*step(0.,v)*step(9.,tall);
          if(shop>.5&&type!=3.){ float unit=floor(u/7.), su=hash21(vec2(unit,sd*19.)); vec3 sc=.5+.42*cos(6.2831*(su+vec3(0.,.33,.67))); float band=slot(v/4.3,.76,.95,fwidth(v/4.3))*slot(u/7.,.05,.95,fwidth(u/7.));
            win=slot(u/3.5,.04,.96,fwidth(u/3.5))*slot(v/4.3,.03,.70,fwidth(v/4.3)); base=mix(base*.8,sc,band*.85); lit=.93; gE+=band*sc*uNight*1.5; }
          win*=smoothstep(tall+.2,tall-1.2,v+.2);
          // panel joints, rain streaks, and the shadow a recessed frame throws on its glass
          float nearF=smoothstep(650.,120.,dist); base*=1.-nearF*.22*(1.-win)*max(1.-slot(g.y,.03,1.,w.y),0.);
          base*=1.-.16*smoothstep(.45,.9,vnoise(vec2(u*.8,v*.045+sd)))*step(.5,type);
          vec2 fr=fract(g); glass*=1.-nearF*.55*max(smoothstep(.62,.86,fr.y),smoothstep(.30,.10,fr.x)*.7)*step(.5,type);
          glass=mix(glass*(.55+.9*h),glass,far); if(type!=0.) gR=mix(.82,.14,win);
          float blind=step(.72,hash21(id+7.7))*step(.5,type)*(1.-far); glass=mix(glass,vec3(.42,.39,.34),blind*.6); gR=mix(gR,.6,blind*win);
          base=mix(base*grime,glass,win);
          float ao=smoothstep(-6.,26.,v); base*=mix(.52,1.,ao);
          float on=step(1.-lit*(.45+1.1*hf),hash21(id+sd*37.+.5)); on=mix(on,lit*.8,far);
          vec3 tint=mix(vec3(1.,.67,.34),vec3(.82,.92,1.),step(.62,mix(h,hash11(sd*77.),type==0.?.75:.2)));
          gE+=tint*on*win*(.55+.9*h*(1.-far)+.4*far)*uNight*(type==1.?.8:1.15);
          if(type==0.&&tall>120.){ float crown=smoothstep(tall-7.,tall-5.,v); vec3 cc=.5+.5*cos(6.2831*(sd*3.+vec3(0.,.33,.67))+uTime*.15); gE+=crown*mix(cc,vec3(1.,.93,.8),.45)*1.5*uNight; }
          gE+=vec3(1.,.62,.32)*exp(-v*.16)*.26*uNight;
        }
        diffuseColor.rgb=base;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+normalize(vTan+1e-5)*gTilt.x+(viewMatrix*vec4(0.,1.,0.,0.)).xyz*gTilt.y);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        if(gM>.08 && cameraPosition.y>0.){
          float nearGlass=1.-smoothstep(480.,1350.,length(cameraPosition-vW));
          if(nearGlass>0.){
            vec3 n=(vec4(normal,0.)*viewMatrix).xyz;
            vec3 ray=reflect(normalize(vW-cameraPosition),n);
            float block=skyline(ray)*nearGlass*smoothstep(.08,.48,gM);
            vec3 neighbour=uGroundCol*vec3(.74,.82,.89)*.38;
            reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,neighbour,block*.84);
          }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  };
  return m;
}

/** keep: return the footprints inside this rectangle, for Street Play. sites: stand-ins to replace when their flight sector arrives. */
export async function createBuildings(tick, detail, keep, sites = []) {
  const buf = await load(buildingData), dv = new DataView(buf), n = dv.getUint32(0, true);
  const CH = 1100, chunks = new Map(); let o = 4;
  const blank = () => ({ p: new Buf(Float32Array), n: new Buf(Int8Array), c: new Buf(Uint8Array), i: new Buf(Uint8Array), w: new Buf(Float32Array), x: new Buf(Uint32Array) });
  const chunk = (x, z) => {
    const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`; let c = chunks.get(k);
    if (!c) chunks.set(k, (c = blank())); return c;
  };
  const quad = (C, a, b, y0, y1, nx, nz, u0, u1, v0, v1, col, info) => {
    const k = C.p.length / 3;
    C.p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
    for (let i = 0; i < 4; i++) { C.n.push(nx * 127, 0, nz * 127, 0); C.c.push(col[0], col[1], col[2], 255); C.i.push(...info, 0); }
    C.w.push(u0, v0, u1, v0, u1, v1, u0, v1); C.x.push(k, k + 2, k + 1, k, k + 3, k + 2);
  };
  const top = (C, pts, y, col, info) => {
    const tri = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], -p[1])), []), k = C.p.length / 3;
    for (const p of pts) { C.p.push(p[0], y, p[1]); C.n.push(0, 127, 0, 0); C.c.push(col[0], col[1], col[2], 255); C.i.push(...info, 255); C.w.push(0, 0); }
    for (const [a, b, c] of tri) {
      const A = pts[a], B = pts[b], D = pts[c], cr = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      if (cr < 0) C.x.push(k + a, k + b, k + c); else C.x.push(k + a, k + c, k + b);
    }
  };
  const all = [];
  for (let b = 0; b < n; b++) {
    const np = dv.getUint8(o), type = dv.getUint8(o + 1), h = dv.getUint16(o + 2, true) / 10, mh = dv.getUint16(o + 4, true) / 10; o += 6;
    const pts = []; let cx = 0, cz = 0, area = 0;
    for (let i = 0; i < np; i++, o += 4) { const p = [dv.getInt16(o, true) / 2, dv.getInt16(o + 2, true) / 2]; pts.push(p); cx += p[0]; cz += p[1]; }
    cx /= np; cz /= np;
    for (let i = 0; i < np; i++) { const p = pts[i], q = pts[(i + 1) % np]; area += p[0] * q[1] - q[0] * p[1]; }
    if (area < 0) { pts.reverse(); area = -area; } // consistent winding: outward normal is (dz, -dx)
    const gy = groundHeight(cx, cz); all.push({ np, type, h, mh, pts, cx, cz, area: area / 2, gy, foot: mh > 0.5 ? gy + mh : gy, y0: mh > 0.5 ? gy + mh : gy - 6, y1: gy + h });
  }
  settle(all);
  const part = new Array(n), first = new Uint32Array(n + 1), size = new Uint32Array(n); let last = performance.now(); const spots = [], plots = [], buried = blank(); // buried: buildings that others swallow go here and are never drawn. They still use up their random numbers, so the rest of the city stays as it was
  for (const [b, block] of all.entries()) {
    const { np, type, h, mh, pts, cx, cz, area, y0, inner, hid, lift } = block, ring = lift ? outset(pts, lift) : pts, gy = block.gy + lift, y1 = gy + h; // ring: where its walls stand once it has made room for its neighbours
    const C = inner ? buried : chunk(cx, cz), sd = (rnd() * 255) | 0, col = pick(PAL[type]);
    if (rnd() < (Math.abs(cx) > 5100 ? 0.75 : 0.4)) spots.push([cx, cz]);
    const info = [type, sd, Math.min(255, h / 2)]; let u = 0; part[b] = C; first[b] = C.x.length;
    for (let i = 0; i < np; i++) {
      const a = ring[i], q = ring[(i + 1) % np], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      if (!hid?.has(i)) quad(C, a, q, y0, y1, dz / l, -dx / l, u, u + l, y0 - gy, h, col, info); u += l;
    }
    const core = cx > CORE.x && cx < -CORE.x && cz > CORE.z && cz < -CORE.z;
    if (keep && cx > keep.x - 60 && cx < keep.x + keep.w + 60 && cz > keep.z - 60 && cz < keep.z + keep.h + 60) plots.push({ pts, h, mh, type, inner, hid, lift });
    if (core) detail.dress({ pts, type, h, gy, floating: mh > 0.5, sd, cx, cz, area, col, inner: inner || isStation(cx, cz), hid, lift });
    if (core && type === 3 && np <= 8 && area < 700) { // terracotta hipped roof
      const t = pick(TILE), rise = Math.min(4, Math.sqrt(area) * 0.22);
      for (let i = 0; i < np; i++) {
        const a = ring[i], q = ring[(i + 1) % np], k = C.p.length / 3, dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1;
        C.p.push(a[0], y1, a[1], q[0], y1, q[1], cx, y1 + rise, cz);
        for (let j = 0; j < 3; j++) { C.n.push((dz / l) * 62, 110, (-dx / l) * 62, 0); C.c.push(t[0], t[1], t[2], 255); C.i.push(...info, 255); C.w.push(0, 0); }
        C.x.push(k, k + 2, k + 1);
      }
    } else {
      top(C, ring, y1, pick(FLAT), info);
      if (area > 180 && h > 16 && core) { // plant rooms and lift cores
        const s = Math.sqrt(area), m = h > 60 ? 2 : 1 + ((rnd() * 2) | 0), ex = pts[1][0] - pts[0][0], ez = pts[1][1] - pts[0][1], l = Math.hypot(ex, ez) || 1, ax = ex / l, az = ez / l;
        for (let j = 0; j < m; j++) {
          const w = s * (0.12 + rnd() * 0.16), d = s * (0.1 + rnd() * 0.12), ox = cx + (rnd() - 0.5) * s * 0.34, oz = cz + (rnd() - 0.5) * s * 0.34, t = y1 + 2.5 + rnd() * 3.5;
          const B = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [ox + ax * x - az * z, oz + az * x + ax * z]);
          const inf = [4, sd, 1];
          for (let i = 0; i < 4; i++) { const a = B[i], q = B[(i + 1) % 4], dx = q[0] - a[0], dz = q[1] - a[1], L = Math.hypot(dx, dz) || 1; quad(C, a, q, y1, t, dz / L, -dx / L, 0, L, 40, 44, [150, 146, 138], inf); }
          top(C, B, t, [120, 118, 112], inf);
        }
      }
    }
    size[b] = C.x.length - first[b];
    // collision grid: fill the footprint
    if (core) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let z = z0 + 1; z <= z1; z += field.G) for (let x = x0 + 1; x <= x1; x += field.G) {
        let inside = false;
        for (let i = 0, j = np - 1; i < np; j = i++) { const a = pts[i], q = pts[j]; if (a[1] > z !== q[1] > z && x < ((q[0] - a[0]) * (z - a[1])) / (q[1] - a[1]) + a[0]) inside = !inside; }
        if (inside) field.stamp(x, z, block.y1);
      }
    }
    if (performance.now() - last > 60) { tick(b / n); await new Promise((r) => setTimeout(r)); last = performance.now(); }
  }
  const mat = facadeMaterial(), group = new THREE.Group();
  for (const c of chunks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(c.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.n.done(), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(c.c.done(), 4, true)); g.setAttribute('aInfo', new THREE.BufferAttribute(c.i.done(), 4));
    g.setAttribute('aWall', new THREE.BufferAttribute(c.w.done(), 2)); g.setIndex(new THREE.BufferAttribute(c.x.done(), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    for (const k in c) c[k] = null; c.mesh = m;
  }
  /** Leaves some of the buildings out, by number, or puts them back. */
  const kept = new Map(), hide = (list, on = true) => {
    for (const b of list) {
      const x = part[b]?.mesh?.geometry.index; if (!x || kept.has(b) === on) continue; const a = first[b], k = size[b];
      if (on) { kept.set(b, x.array.slice(a, a + k)); x.array.fill(0, a, a + k); } else { x.array.set(kept.get(b), a); kept.delete(b); } x.addUpdateRange(a, k); x.needsUpdate = true;
    }
  };
  // Match the baked outlines, not their indices, which can change on the next map bake.
  const lots = sites.map(([x, z, h]) => all.find(b => !b.inner && b.h === h && Math.abs(b.cx - x) < 1 && Math.abs(b.cz - z) < 1));
  return { group, count: n, spots, plots, hide, lots: lots.every(Boolean) ? lots.map(({ id, pts }) => ({ id, pts })) : [] };
}

// ------------------------------------------------------------------ trees
function blob(r, sx, sy, sz, x, y, z, det) {
  const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const k = 1 + 0.16 * Math.sin(v.x * 5.1 + x) * Math.sin(v.z * 4.3 + z * 2) + 0.1 * Math.sin(v.y * 7);
    p.setXYZ(i, v.x * sx * k + x, v.y * sy * k + y, v.z * sz * k + z);
  }
  g.computeVertexNormals(); return g;
}
function paint(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); c.set(k, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
}
const round = (g, cy) => { // puffy normals so canopies shade like foliage, not facets
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - cy) * 1.6 + 1.5, p.getZ(i)).normalize(); m.fromBufferAttribute(n, i).lerp(v, 0.6).normalize(); n.setXYZ(i, m.x, m.y, m.z); }
  return g;
};
const BARK = [0.16, 0.12, 0.085], leaf = (x, y) => { const k = 0.5 + 0.5 * Math.min(1, Math.max(0, (y - 4.5) / 5)); return [k, k, k]; };
function treeGeos() {
  const trunk = (h, r0, r1, seg) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, true); g.translate(0, h / 2, 0); return paint(g, () => BARK); };
  const rain = mergeGeometries([trunk(6.2, 0.5, 0.28, 5),
    ...[[2.6, 1.5, 0.62, 1.4, -0.6, 7.6, 0.2], [2.1, 1.45, 0.7, 1.3, 2.5, 6.9, 1.6], [2, 1.4, 0.7, 1.5, -2.6, 6.8, -1.9], [1.8, 1.4, 0.75, 1.4, 1.0, 8.6, -2.3]]
      .map((a) => paint(round(blob(...a, 1), 6.6), leaf))]);
  const low = mergeGeometries([paint(round(blob(3.2, 1.45, 0.72, 1.4, 0, 7.1, 0, 0), 6.2), leaf), trunk(5, 0.45, 0.35, 3)]);
  const fr = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + (i % 2) * 0.2, pos = [], idx = [], L = 4.3, dr = i % 2 ? 1.5 : 0.6;
    for (let j = 0; j <= 4; j++) { const t = j / 4, r = t * L, y = 10.4 + Math.sin(t * 2.2) * 1.3 * (1 - t * 0.2) - t * t * dr * 2.2, w = 0.62 * Math.sin(Math.min(1, t + 0.12) * 3.0); pos.push(Math.cos(a) * r - Math.sin(a) * w, y - 0.25, Math.sin(a) * r + Math.cos(a) * w, Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * r + Math.sin(a) * w, y - 0.25, Math.sin(a) * r - Math.cos(a) * w); }
    for (let j = 0; j < 4; j++) { const k = j * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    fr.push(paint(g, () => [0.95, 1, 0.7]));
  }
  const palm = mergeGeometries([trunk(10.4, 0.28, 0.17, 5), ...fr]);
  return { rain, low, palm };
}

export async function createTrees() {
  const d = new Int16Array(await load(treeData)), N = d.length / 3, CH = 480, map = new Map(), G = treeGeos();
  for (let i = 0; i < N; i++) {
    const x = d[i * 3] / 5, z = d[i * 3 + 1] / 5, s = d[i * 3 + 2] / 1000; if (field.top(x, z) > 0) continue;
    const coast = [[14, 0], [-14, 0], [0, 14], [0, -14]].some(([a, b]) => !field.isLand(x + a, z + b)), palm = rnd() < (coast ? 0.75 : 0.05);
    const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`; let c = map.get(k); if (!c) map.set(k, (c = { x: (Math.floor(x / CH) + 0.5) * CH, z: (Math.floor(z / CH) + 0.5) * CH, t: [], p: [] }));
    (palm ? c.p : c.t).push([x, z, s]);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uSunT: U.uSun, uLightT: U.uLight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vL; varying float vH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip=instanceMatrix[3].xyz; vL=transformed+ip; vH=fract(sin(dot(ip.xz,vec2(12.98,78.2)))*43758.5);
        transformed.xz+=sin(uTime*1.3+ip.x*.07+ip.z*.05+transformed.y*.3)*.012*max(transformed.y-3.,0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec3 vL; varying float vH; uniform vec3 uSunT,uLightT;`)
      .replace('#include <color_fragment>', /* glsl */`
        float bark=step(vColor.g,.2); vec3 lf=mix(vec3(.022,.041,.013),vec3(.070,.090,.027),vH*.7+.3*vnoise(vL.xz*.3));
        lf=mix(lf,vec3(.10,.075,.028),step(.965,vH)*.7);
        float n=hash31(floor(vL*2.3)), n2=vnoise(vL.xz*1.6+vL.y*1.9); float d=smoothstep(420.,60.,length(vL-cameraPosition)); { float ndv=abs(dot(normalize(vNormal),normalize(vViewPosition))), k=hash31(floor(vL*3.7)); if(bark<.5&&d>.02&&ndv<.55&&k>ndv*1.75+.10) discard; } // ragged leafy outline
        lf*=vColor.rgb*(1.+d*(.55*n+.7*n2-.6)); diffuseColor.rgb=mix(lf*1.25,vColor.rgb,bark);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 V=normalize(cameraPosition-vL); reflectedLight.directDiffuse+=(1.-bark)*lf*uLightT*.10*pow(max(dot(-V,uSunT),0.),3.); }`);
  };
  const group = new THREE.Group(), chunks = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  for (const c of map.values()) {
    const make = (list, hi, lo) => {
      if (!list.length) return null;
      const a = new THREE.InstancedMesh(hi, mat, list.length);
      list.forEach(([x, z, s], i) => { M.compose(P.set(x, groundHeight(x, z) - 0.2, z), Q.setFromAxisAngle(Y, rnd() * 6.28), S.set(s * (0.9 + rnd() * 0.25), s * (0.85 + rnd() * 0.4), s)); a.setMatrixAt(i, M); });
      const b = new THREE.InstancedMesh(lo, mat, 0); b.instanceMatrix = a.instanceMatrix; b.count = list.length;
      const sp = new THREE.Sphere(new THREE.Vector3(c.x, 20, c.z), CH * 0.78);
      for (const m of [a, b]) { m.boundingSphere = sp; m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); }
      return [a, b];
    };
    chunks.push({ x: c.x, z: c.z, sets: [make(c.t, G.rain, G.low), make(c.p, G.palm, G.palm)].filter(Boolean) });
  }
  let near = 560, far = 5200; const gone = []; // gone: [matrices, where, what stood there] of trees that make way for the railway
  return {
    group, count: N, setRange(a, b) { near = a; far = b; }, shapes: G, mat, // shapes and mat: for the trees on the rest of the island
    /** Picks out the trees that reach into the tracks. strip: x, z and the height of the underside, over and over along them. */
    thin(strip) {
      const cells = new Map(), key = (x, z) => Math.floor(x / 20) * 4096 + Math.floor(z / 20); for (let i = 0; i < strip.length; i += 3) for (let u = -10; u <= 10; u += 20) for (let v = -10; v <= 10; v += 20) { const k = key(strip[i] + u, strip[i + 1] + v); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(i); }
      for (const c of chunks) for (const [a] of c.sets) { a.geometry.computeBoundingBox(); const { x: wide, y: tall } = a.geometry.boundingBox.max, m = a.instanceMatrix, p = m.array; for (let o = 0; o < p.length; o += 16) if (cells.get(key(p[o + 12], p[o + 14]))?.some((i) => Math.hypot(strip[i] - p[o + 12], strip[i + 1] - p[o + 14]) < 2.6 + wide * 0.8 * Math.hypot(p[o], p[o + 2]) && p[o + 13] + tall * p[o + 5] > strip[i + 2] - 0.4)) gone.push([m, o, p.slice(o, o + 15)]); }
    },
    /** Leaves those trees out, or puts them back. */
    hide(on) { for (const [m, o, was] of gone) { if (on) m.array.fill(0, o, o + 15); else m.array.set(was, o); m.needsUpdate = true; } },
    update(p) { for (const c of chunks) { const d = Math.hypot(c.x - p.x, c.z - p.z, p.y * 0.8); for (const [a, b] of c.sets) { a.visible = d < near; b.visible = !a.visible && d < far; } } },
  };
}

// ------------------------------------------------------------------ bridges, quays, traffic
export let carGeometry = null, carMaterial = null;
export function createRoads(V) {
  const deck = [], idx = [], nor = [], piers = [], lane = [];
  const strip = (L, R, y, t) => { // deck slab: top, sides, underside
    for (let i = 0; i < L.length - 1; i++) {
      const a = L[i], b = L[i + 1], c = R[i], d = R[i + 1], y0 = y[i], y1 = y[i + 1];
      const W = Math.hypot(a[0] - c[0], a[1] - c[1]), S = i * 9, q = (p, n) => { const k = deck.length / 3; deck.push(...p); lane.push(0, S, W, S, W, S + 9, 0, S + 9); for (let j = 0; j < 4; j++) nor.push(...n); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      q([a[0], y0, a[1], c[0], y0, c[1], d[0], y1, d[1], b[0], y1, b[1]], [0, 1, 0]);
      const nx = a[0] - c[0], nz = a[1] - c[1], l = Math.hypot(nx, nz) || 1;
      q([a[0], y0 + 1, a[1], b[0], y1 + 1, b[1], b[0], y1 - t, b[1], a[0], y0 - t, a[1]], [nx / l, 0, nz / l]);
      q([d[0], y1 + 1, d[1], c[0], y0 + 1, c[1], c[0], y0 - t, c[1], d[0], y1 - t, d[1]], [-nx / l, 0, -nz / l]);
      q([a[0], y0 - t, a[1], b[0], y1 - t, b[1], d[0], y1 - t, d[1], c[0], y0 - t, c[1]], [0, -1, 0]);
    }
  };
  const helix = [], spans = [];
  for (const b of V.bridges) {
    const P = []; for (let i = 0; i < b.p.length; i += 2) P.push(new THREE.Vector2(b.p[i], b.p[i + 1]));
    let len = 0; const D = [0]; for (let i = 1; i < P.length; i++) D.push((len += P[i].distanceTo(P[i - 1]))); if (len < 6) continue;
    const n = Math.max(2, Math.ceil(len / 9)), L = [], R = [], y = [], H = b.l * 6 + (b.k[0] === 'f' ? -1 : 0), ramp = Math.min(70, len * 0.48); let k = 0;
    // where decks at one height merge or cross, each sits a hair above the others, or their lane paint flickers
    const X = P.map((p) => p.x), Z = P.map((p) => p.y), x0 = Math.min(...X) - b.w / 2, x1 = Math.max(...X) + b.w / 2, z0 = Math.min(...Z) - b.w / 2, z1 = Math.max(...Z) + b.w / 2, met = new Set(spans.filter((s) => s.x0 < x1 && s.x1 > x0 && s.z0 < z1 && s.z1 > z0).map((s) => s.step)); let step = 0; while (met.has(step)) step++; spans.push({ x0, x1, z0, z1, step });
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * len; while (k < D.length - 2 && D[k + 1] < s) k++;
      const t = Math.min(1, (s - D[k]) / (D[k + 1] - D[k] || 1)), p = P[k].clone().lerp(P[k + 1], t), d = P[k + 1].clone().sub(P[k]).normalize(), w = b.w / 2;
      let e = 1; if (!b.a) e = Math.min(e, s / ramp); if (!b.b) e = Math.min(e, (len - s) / ramp); e = e * e * (3 - 2 * e);
      const Y = groundHeight(p.x, p.y) + 0.35 + step * 0.03 + H * e; L.push([p.x + d.y * w, p.y - d.x * w]); R.push([p.x - d.y * w, p.y + d.x * w]); y.push(Y);
      if (i % 4 === 2 && Y > 4) piers.push([p.x, p.y, Y - 1.1, Math.min(b.w * 0.16, 1.7)]);
      if (/helix/i.test(b.n)) helix.push(new THREE.Vector3(p.x, Y, p.y));
    }
    strip(L, R, y, 1.1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aLane', new THREE.Float32BufferAttribute(lane, 2)); g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: '#b9b4aa', roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLane; varying vec2 vLn; varying float vUp; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp=normal.y; vW=position; vLn=aLane;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying float vUp; varying vec3 vW; varying vec2 vLn; uniform float uNight;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat rd=step(.5,vUp); diffuseColor.rgb=mix(diffuseColor.rgb*(.8+.3*vnoise(vW.xz*.4+vW.y)),vec3(.085,.088,.095)*(.85+.3*vnoise(vW.xz)),rd);\n{ float lx=vLn.x/3.5, fw=fwidth(lx); float ln=(1.-smoothstep(.035,.035+fw,abs(fract(lx+.5)-.5)))*step(.4,lx)*step(fract(vLn.y/9.),.38)*(1.-smoothstep(.12,.4,fw)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62),ln*rd*.8); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uNight*rd*vec3(1.,.56,.22)*(.35+.7*smoothstep(.45,.95,vnoise(vW.xz*.045)));');
  };
  const group = new THREE.Group(), dm = new THREE.Mesh(g, mat); dm.castShadow = dm.receiveShadow = true; group.add(dm);
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.1, 1, 10), new THREE.MeshStandardMaterial({ color: '#a8a39a', roughness: 0.9 }), piers.length), M = new THREE.Matrix4();
  piers.forEach(([x, z, h, r], i) => { const b = -2; M.makeScale(r, h - b, r).setPosition(x, (h + b) / 2, z); pm.setMatrixAt(i, M); }); pm.castShadow = pm.receiveShadow = true; group.add(pm);

  // granite quay edge around the bay
  const qp = [], qn = [], qi = [];
  for (const s of V.shore) for (let i = 0; i < s.length - 2; i += 2) {
    const x0 = s[i], z0 = s[i + 1], x1 = s[i + 2], z1 = s[i + 3], dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l, k = qp.length / 3, w = 0.8, h = 1.5;
    qp.push(x0 - nx * w, -1, z0 - nz * w, x1 - nx * w, -1, z1 - nz * w, x1 - nx * w, h, z1 - nz * w, x0 - nx * w, h, z0 - nz * w, x0 + nx * w, h, z0 + nz * w, x1 + nx * w, h, z1 + nz * w, x1 + nx * w, -1, z1 + nz * w, x0 + nx * w, -1, z0 + nz * w);
    for (const n of [[-nx, 0.2, -nz], [-nx, 0.2, -nz], [-nx, 0.8, -nz], [-nx, 0.8, -nz], [nx, 0.8, nz], [nx, 0.8, nz], [nx, 0.2, nz], [nx, 0.2, nz]]) qn.push(...n);
    qi.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 5, k + 3, k + 5, k + 4, k + 4, k + 5, k + 6, k + 4, k + 6, k + 7);
  }
  const qg = new THREE.BufferGeometry(); qg.setAttribute('position', new THREE.Float32BufferAttribute(qp, 3)); qg.setAttribute('normal', new THREE.Float32BufferAttribute(qn, 3)); qg.setIndex(qi);
  const qm = new THREE.Mesh(qg, new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 0.92, side: THREE.DoubleSide })); qm.receiveShadow = true; group.add(qm);

  // cars drive the real arterial roads
  const paths = V.cars.map((c) => {
    const P = [], D = [0]; for (let i = 0; i < c.p.length; i += 2) P.push([c.p[i], c.p[i + 1]]);
    for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    return { P, D, L: D[D.length - 1], w: c.w, o: c.o };
  });
  const box = (w, h, d, x, y, z, c) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return paint(b, () => c); };
  const car = mergeGeometries([box(1.9, 0.75, 4.4, 0, 0.75, 0, [1, 1, 1]), box(1.65, 0.62, 2.3, 0, 1.4, 0.2, [0.06, 0.07, 0.08]), box(1.6, 0.18, 0.08, 0, 0.8, -2.24, [9, 8, 6]), box(1.6, 0.16, 0.08, 0, 0.85, 2.24, [5, 0.2, 0.1])]);
  const NC = 1500, cm = new THREE.InstancedMesh(car, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 }), NC);
  cm.material.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float l=step(1.3,max(vColor.r,vColor.b)); totalEmissiveRadiance+=l*vColor.rgb*mix(.05,.8,uNight); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4),l); }');
  };
  carGeometry = car; carMaterial = cm.material; cm.frustumCulled = false; cm.castShadow = true; group.add(cm);
  const cum = []; let sum = 0; for (const p of paths) cum.push((sum += p.L));
  const cars = Array.from({ length: NC }, (_, i) => {
    const r = rnd() * sum; const p = paths[cum.findIndex((c) => c >= r)]; cm.setColorAt(i, new THREE.Color(pick(['#e9e9ea', '#c9ccd0', '#1c1d20', '#2b4a8a', '#a7282b', '#f2f2f2', '#3a7bd0', '#e8c532', '#5a5f66', '#1f6b52'])));
    return { p, s: rnd() * p.L, v: 11 + rnd() * 9, k: 0, dir: p.o || rnd() < 0.5 ? 1 : -1, lane: 0.18 + 0.26 * rnd(), bus: rnd() < 0.09 };
  });
  return {
    group, helix, deck: mat, clear: null, // clear(x, z): true where these cars must stay out of sight
    update(dt, eye) {
      let n = 0;
      for (const c of cars) {
        c.s += c.v * dt * c.dir; if (c.s > c.p.L) c.s -= c.p.L; if (c.s < 0) c.s += c.p.L;
        const { P, D } = c.p; let k = c.k; if (D[k] > c.s) k = 0; while (k < D.length - 2 && D[k + 1] < c.s) k++; c.k = k;
        const a = P[k], b = P[k + 1], t = (c.s - D[k]) / (D[k + 1] - D[k] || 1), l = D[k + 1] - D[k] || 1, dx = ((b[0] - a[0]) / l) * c.dir, dz = ((b[1] - a[1]) / l) * c.dir;
        const off = c.p.o ? (c.lane - 0.31) * c.p.w * 2 : -c.lane * c.p.w; // drive on the left
        const x = a[0] + (b[0] - a[0]) * t - dz * off, z = a[1] + (b[1] - a[1]) * t + dx * off;
        if (Math.abs(x - eye.x) + Math.abs(z - eye.z) > 3600 || this.clear?.(x, z)) { M.makeScale(0, 0, 0); } else {
          const s = c.bus ? 1.35 : 1, y = c.bus ? 2.2 : 1, zz = c.bus ? 2.5 : 1, e = M.elements;
          e[0] = -dz * s; e[1] = 0; e[2] = dx * s; e[3] = 0; e[4] = 0; e[5] = y; e[6] = 0; e[7] = 0; e[8] = -dx * zz; e[9] = 0; e[10] = -dz * zz; e[11] = 0; e[12] = x; e[13] = groundHeight(x, z) + 0.05; e[14] = z; e[15] = 1;
        }
        cm.setMatrixAt(n++, M);
      }
      cm.instanceMatrix.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ ships, port cranes, bumboats
export function createHarbour() {
  const group = new THREE.Group(), B = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return paint(g, () => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }); };
  const hull = (L, W, H, c, red) => {
    const sh = new THREE.Shape(); sh.moveTo(-W / 2, L / 2); sh.lineTo(W / 2, L / 2); sh.lineTo(W / 2, -L * 0.32); sh.quadraticCurveTo(W / 2, -L * 0.44, 0, -L / 2); sh.quadraticCurveTo(-W / 2, -L * 0.44, -W / 2, -L * 0.32);
    const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false, curveSegments: 8 }); g.rotateX(Math.PI / 2); g.scale(1, 1, 1); g.translate(0, H - 2, 0);
    const a = new THREE.Color(c), b = new THREE.Color(red); return paint(g, (x, y) => (y < 0.5 ? [b.r, b.g, b.b] : [a.r, a.g, a.b]));
  };
  const COL = ['#b23a2e', '#2f6fb0', '#e0a63a', '#3d8a5f', '#d8d5cc', '#7a4b8a', '#c95f2b', '#1f4e79'];
  const cont = (L, W, y, tiers) => { const a = []; for (let z = -L * 0.38; z < L * 0.26; z += 13) for (let x = -W / 2 + 1.6; x < W / 2 - 1; x += 2.6) { const t = 1 + ((rnd() * tiers) | 0); for (let k = 0; k < t; k++) a.push(B(2.45, 2.5, 12, x, y + 1.3 + k * 2.6, z, pick(COL))); } return a; };
  const box = mergeGeometries([hull(210, 30, 14, '#23364f', '#8a2f2a'), ...cont(210, 30, 12, 5), B(26, 26, 14, 0, 25, 74, '#eeeae0'), B(30, 3, 9, 0, 36, 72, '#eeeae0'), B(7, 14, 8, 0, 40, 84, '#1d5aa8')]);
  const tank = mergeGeometries([hull(180, 28, 11, '#7b2e2a', '#5a2a28'), B(3, 1.6, 120, 0, 11, -18, '#c9c5ba'), ...[-60, -30, 0, 30].map((z) => B(22, 1, 2, 0, 11, z, '#d8b04a')), B(24, 20, 16, 0, 19, 68, '#f0ede4'), B(6, 10, 7, 0, 32, 74, '#d8902c')]);
  const boat = mergeGeometries([hull(13, 3.4, 2.6, '#5b3a22', '#a5322a'), B(3, 0.18, 8, 0, 3, 0.8, '#c0392b'), ...[-3, 0, 3].flatMap((z) => [B(0.12, 2, 0.12, -1.3, 2, z + 0.8, '#e8dcc0'), B(0.12, 2, 0.12, 1.3, 2, z + 0.8, '#e8dcc0')])]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (g, list) => { const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([x, z, a, s = 1], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(Y, a), one.clone().multiplyScalar(s)))); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m; };
  const roads = [[], []]; // vessels waiting at anchor in the Strait
  for (let i = 0, g = 0; g < 46 && i < 900; i++) {
    const x = -5200 + rnd() * 17000, z = 2600 + rnd() * 6800;
    if ([[0, 0], [170, 0], [-170, 0], [0, 170], [0, -170]].some(([a, b]) => field.isLand(x + a, z + b)) || roads.flat().some((q) => Math.hypot(q[0] - x, q[1] - z) < 560)) continue;
    roads[g++ % 2].push([x, z, 1.25 + rnd() * 0.5 + (rnd() < 0.3 ? Math.PI : 0), 0.8 + rnd() * 0.5]);
  }
  place(box, roads[0]); place(tank, roads[1]);

  // quay cranes and container stacks wherever the port islands meet deep water
  const crane = mergeGeometries([...[-9, 9].flatMap((x) => [-14, 14].map((z) => B(1.4, 44, 1.4, x, 22, z, '#d9552b'))), B(20, 2, 2, 0, 30, 14, '#d9552b'), B(20, 2, 2, 0, 30, -14, '#d9552b'), B(4, 3.4, 84, 0, 45, -20, '#e06a35'), B(9, 5, 10, 0, 48, 12, '#e9e4d8'), B(1.2, 24, 1.2, 0, 57, 0, '#d9552b')]);
  const cr = [], st = [];
  const inPort = (x, z) => (x > -3300 && x < -1500 && z > 1150 && z < 2450) || (x > -2750 && x < -1700 && z > 2000 && z < 3000);
  for (let z = 1150; z < 3000; z += 14) for (let x = -3300; x < -1500; x += 7) {
    if (!inPort(x, z) || !field.isLand(x, z)) continue;
    const S = !field.isLand(x, z + 34) && !field.isLand(x, z + 130) && field.isLand(x, z - 60), N = !field.isLand(x, z - 34) && !field.isLand(x, z - 130) && field.isLand(x, z + 60);
    if ((S || N) && field.top(x, z) < 8 && !cr.some((q) => Math.hypot(q[0] - x, q[1] - z) < 74) && cr.length < 34) cr.push([x, z, S ? Math.PI : 0]);
    else if (Math.floor((z - 1150) / 14) % 3 && Math.floor((x + 3300) / 7) % 14 > 1 && field.top(x, z) === 0 && [[30, 0], [-30, 0], [0, 45], [0, -45]].every(([a, b]) => field.isLand(x + a, z + b)) && rnd() < 0.55 && st.length < 5200) for (let k = 0, t = 1 + rnd() * 4; k < t; k++) st.push([x, z, k]);
  }
  if (cr.length) { place(crane, cr); cr.forEach(([x, z]) => field.stamp(x, z, 58, 14)); }
  const sm = new THREE.InstancedMesh(new THREE.BoxGeometry(6.1, 2.55, 12.2), new THREE.MeshStandardMaterial({ roughness: 0.7 }), Math.max(1, st.length));
  st.forEach(([x, z, k], i) => { sm.setMatrixAt(i, M.makeTranslation(x, 1.3 + k * 2.6, z)); sm.setColorAt(i, new THREE.Color(pick(COL))); }); sm.castShadow = sm.receiveShadow = true; group.add(sm);

  // bumboats circling Marina Bay
  const loop = new THREE.CatmullRomCurve3([[-420, -300], [-250, -420], [-60, -430], [20, -330], [-130, -180], [-190, 60], [-260, 170], [-400, 100], [-440, -120]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
  const bm = place(boat, Array.from({ length: 9 }, () => [0, 0, 0])); bm.frustumCulled = false;
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  return {
    group, stats: { cranes: cr.length, containers: st.length, ships: roads.flat().length },
    update(t) { for (let i = 0; i < 9; i++) { const u = (i / 9 + t * 0.0022) % 1; loop.getPointAt(u, p); loop.getTangentAt(u, d); p.y = Math.sin(t * 1.4 + i * 2) * 0.12; bm.setMatrixAt(i, M.compose(p, Q.setFromAxisAngle(Y, Math.atan2(-d.x, -d.z)), one.set(1.25, 1.25, 1.25))); } bm.instanceMatrix.needsUpdate = true; },
  };
}
