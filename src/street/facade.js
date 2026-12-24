import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { Buf } from '../world.js';
import { LAYER, SURFACE_GLSL, extend, layerInfo, surfaceUniforms } from './surface.js';
import { outset, slab, walls } from './kit.js';
import { inside } from './map.js';

const f = (v) => Number(v).toFixed(3), v4 = (a) => `vec4(${a.map(f).join(',')})`;
/**
 * How each kind of tower is put together, in metres. bay, floor: the size of one repeat. open: solid margins round its window (left, bottom, right, top).
 * deep: how far back the glass sits. panes, bar: divisions across it, and the height of a cross bar. fin, ledge: how far uprights and slab edges stand out.
 * skin: which photographed surface. panel: cladding panel size. glassy: how mirror-like. The shader and the solid parts both work from this table.
 */
export const STYLES = {
  curtain: { bay: 3.0, floor: 4.0, open: [0.03, 0.95, 0.03, 0.05], deep: 0.07, panes: 2, bar: 0, fin: 0.16, ledge: 0.10, skin: 'cladding', panel: [1.5, 0.95], glassy: 0.62, solid: 0.55 },
  pier: { bay: 3.6, floor: 3.9, open: [0.52, 0.95, 0.52, 0.30], deep: 0.34, panes: 2, bar: 0, fin: 0.42, ledge: 0.06, skin: 'granite', panel: [1.2, 0.65], glassy: 0.42, solid: 0 },
  ribbon: { bay: 4.5, floor: 3.8, open: [0, 1.20, 0, 0.32], deep: 0.36, panes: 3, bar: 0, fin: 0, ledge: 0.34, skin: 'cladding', panel: [1.5, 1.2], glassy: 0.48, solid: 0 },
  punched: { bay: 3.3, floor: 3.6, open: [0.72, 0.92, 0.72, 0.62], deep: 0.30, panes: 2, bar: 1.45, fin: 0.10, ledge: 0.12, skin: 'granite', panel: [0.9, 0.6], glassy: 0.32, solid: 0 },
  crate: { bay: 3.2, floor: 3.7, open: [0.10, 0.85, 0.10, 0.20], deep: 0.28, panes: 2, bar: 1.9, fin: 0.78, ledge: 0.78, skin: 'concrete', panel: [3.2, 3.7], glassy: 0.34, solid: 0 },
  blades: { bay: 2.4, floor: 4.0, open: [0.04, 0.60, 0.04, 0.12], deep: 0.20, panes: 2, bar: 0, fin: 0.46, ledge: 0.16, skin: 'cladding', panel: [1.2, 0.6], glassy: 0.50, solid: 0.35 },
  shophouse: { bay: 2.3, floor: 3.5, open: [0.52, 0.62, 0.52, 0.58], deep: 0.20, panes: 2, bar: 1.7, fin: 0, ledge: 0.20, skin: 'plaster', panel: [40, 40], glassy: 0.10, solid: 0 },
  blank: { bay: 3.0, floor: 3.8, open: [9, 9, 9, 9], deep: 0, panes: 1, bar: 0, fin: 0, ledge: 0, skin: 'cladding', panel: [1.5, 0.95], glassy: 0, solid: 0 },
};
const NAMES = Object.keys(STYLES), S = NAMES.map((n) => STYLES[n]), id = (n) => NAMES.indexOf(n);

/** Stone, glass and frames with real depth: every window is set back, shows its reveals from the side, and is crossed by its own shadows. */
export function reliefMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const table = (k, n) => `const vec4 ${k}[${S.length}]=vec4[${S.length}](${S.map((s) => v4(n(s))).join(',')});`;
  return extend(m, 'relief', (s) => {
    Object.assign(s.uniforms, surfaceUniforms(), { uNight: U.uNight, uWet: U.uWet, uSun: U.uSun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCell,aFace; attribute vec3 aTone; varying vec4 vCell,vFace; varying vec3 vTone,vSP,vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell=aCell; vFace=aFace; vTone=aTone; vSP=position; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      ${NOISE_GLSL}${SURFACE_GLSL} varying vec4 vCell,vFace; varying vec3 vTone,vSP,vWN; uniform float uNight,uWet; uniform vec3 uSun; float gR=.8,gM=0.,gSun=1.,gAO=1.; vec3 gE=vec3(0.),gN,gB=vec3(0.);
      #define OWN_MIRROR
      float slMirror=0.;
      ${table('OP', (s) => s.open)} ${table('DP', (s) => [s.deep, s.panes, s.bar, s.glassy])} ${table('PR', (s) => [s.fin, s.ledge, s.panel[0], s.panel[1]])} ${table('SK', (s) => { const l = layerInfo(s.skin); return [l.i, l.metres, s.solid, 0]; })}
      const vec3 MEAN[${Object.keys(LAYER).length}]=vec3[${Object.keys(LAYER).length}](${Object.keys(LAYER).map((n) => layerInfo(n).mean).join(',')});
      // The room behind a pane: a lit ceiling, a back wall, desks in the half-light, and a blind pulled part of the way down.
      vec3 room(vec3 v,vec2 q,vec2 C,vec2 k,float seed){
        float h=hash21(k+seed*31.7), g=hash21(k*1.7+seed*11.3+4.3), t=hash21(k+9.1), deep=4.+3.*g; vec3 d=vec3(v.xy,max(-v.z,.04)), inv=1./max(abs(d),1e-4), e=vec3((d.x>0.?C.x-q.x:q.x)*inv.x,(d.y>0.?C.y-q.y:q.y)*inv.y,deep*inv.z); float l=min(e.x,min(e.y,e.z)); vec3 p=vec3(q,0.)+d*l, wall=mix(vec3(.60,.55,.47),vec3(.42,.46,.49),t)*mix(.6,1.,h), c;
        float on=step(.42,h+.32*uNight*(g-.35)), fall=1./(1.+p.z*p.z*.06);
        if(l==e.y){ if(d.y>0.){ vec2 u=abs(fract(vec2(p.x/1.5,p.z/1.8))-.5); c=vec3(.50)+mix(vec3(1.,.86,.66),vec3(.86,.94,1.),step(.6,g))*3.2*step(u.x,.10)*step(u.y,.36)*on; } else c=mix(vec3(.20,.17,.14),vec3(.27,.28,.29),step(.5,g))*(.8+.2*step(.5,fract(p.x*1.4))); }
        else { vec2 u=l==e.z?p.xy:vec2(p.z+3.,p.y); c=wall; if(u.y<1.05){ float desk=hash21(floor(vec2(u.x/1.3,l==e.z?1.:2.))+k); c=mix(c*.45,vec3(.16,.12,.09),step(.35,desk)); if(u.y>.72&&desk>.55) c=mix(c,vec3(.35,.55,.75)*1.4*on,step(abs(fract(u.x/1.3)-.5),.18)); } else if(l==e.z){ float art=hash21(floor(vec2(u.x/2.2,7.))+k); if(art>.6&&abs(fract(u.x/2.2)-.5)<.24&&abs(u.y-1.75)<.36) c=vec3(fract(art*9.),fract(art*17.),fract(art*31.))*.5+.1; } }
        c*=fall*mix(.10,1.,on); return c; }`)
      .replace('#include <color_fragment>', /* glsl */`{
        vec3 N=normalize(vWN), T=vec3(-N.z,0.,N.x), V=normalize(vSP-cameraPosition), v=vec3(dot(V,T),V.y,min(dot(V,N),-.03)); float dist=length(vSP-cameraPosition), seed=vFace.y;
        int st=int(vFace.x+.5); vec2 g=vCell.xy, C=vCell.zw, k=floor(g), p=fract(g)*C, w=fwidth(g); float far=smoothstep(.16,.60,max(w.x,w.y)), near=1.-smoothstep(40.,150.,dist);
        vec4 op=OP[st], dp=DP[st], pr=PR[st], sk=SK[st]; float h=hash21(k+seed*57.3), hf=hash21(vec2(k.y,seed*53.1)); vec3 tone=vTone;
        float x0=op.x, x1=C.x-op.z, y0=op.y, y1=C.y-op.w; if(st!=0&&st!=5){ if(k.x<.5) x0=max(x0,.55); if(k.x>vFace.w-1.5) x1=min(x1,C.x-.55); }
        bool plant=vFace.z>14.&&fract((k.y+floor(seed*7.))/17.)<.058; // a storey of louvres every so often, where the machinery lives
        vec3 S=vec3(dot(uSun,T),uSun.y,dot(uSun,N)); float sz=max(S.z,.02); vec3 n=N; vec2 q=p; float d=0.; int kind=0;
        if(p.x>x0&&p.x<x1&&p.y>y0&&p.y<y1&&!plant){ vec2 r=v.xy/-v.z, a=p+r*dp.x; if(a.x>x0&&a.x<x1&&a.y>y0&&a.y<y1){ kind=2; q=a; d=dp.x; } else { vec2 e=vec2(r.x>0.?(x1-p.x)/max(r.x,1e-4):(x0-p.x)/min(r.x,-1e-4),r.y>0.?(y1-p.y)/max(r.y,1e-4):(y0-p.y)/min(r.y,-1e-4)); d=min(e.x,e.y); q=p+r*d; kind=1; n=e.x<e.y?(r.x>0.?-T:T):vec3(0.,r.y>0.?-1.:1.,0.); } }
        // shadows the wall throws on itself: into the recess, under each slab edge and beside each upright
        float soft=.012+d*.03+dist*.0006; vec2 e=q+S.xy*(d/sz); if(d>0.) gSun*=smoothstep(x0-soft,x0+soft,e.x)*(1.-smoothstep(x1-soft,x1+soft,e.x))*smoothstep(y0-soft,y0+soft,e.y)*(1.-smoothstep(y1-soft,y1+soft,e.y));
        if(pr.y>.02&&S.y>0.) gSun*=smoothstep(-.05,.05+dist*.0008,(C.y-q.y)*sz/max(S.y,.02)-d-pr.y); if(pr.x>.02) gSun*=smoothstep(-.05,.05+dist*.0008,(S.x>0.?C.x-q.x:q.x)*sz/max(abs(S.x),.02)-d-pr.x);
        float rim=min(min(q.x-x0,x1-q.x),min(q.y-y0,y1-q.y)); if(d>0.) gAO=mix(1.,.35+.65*smoothstep(0.,.55,kind==2?rim:dp.x-d),clamp(dp.x*2.6,0.,.85)); gAO*=1.-.45*smoothstep(.9,0.,C.y-q.y)*step(.3,pr.y)*(1.-far);
        vec2 at=vec2(k.x*C.x+q.x,k.y*C.y+q.y); vec3 clad; { vec2 u=n==N||d<=0.?at:vec2(at.x+at.y,d*3.), gx=dFdx(vCell.xy*C)/sk.y, gy=dFdy(vCell.xy*C)/sk.y; vec3 c=textureGrad(tCol,vec3(u/sk.y,sk.x),gx,gy).rgb/MEAN[int(sk.x)], b=textureGrad(tBmp,vec3(u/sk.y,sk.x),gx,gy).rgb; vec2 pp=u/pr.zw, pw=fwidth(vCell.xy*C)/pr.zw, pf=abs(fract(pp)-.5); vec2 gap=vec2(.012,.012)/pr.zw; float seam=max(smoothstep(.5-gap.x-pw.x,.5-gap.x*.4,pf.x),smoothstep(.5-gap.y-pw.y,.5-gap.y*.4,pf.y))*(1.-smoothstep(.10,.45,max(pw.x,pw.y))), pt=hash21(floor(pp)+seed*13.);
          clad=tone*mix(vec3(1.),c,.72)*(.90+.20*pt*(1.-far)); clad*=1.-.62*seam; gR=mix(.42,.86,b.z); gB=(T*(b.x-.5)+vec3(0.,b.y-.5,0.))*1.1*(1.-far); }
        float run=vnoise(vec2(at.x*2.3,at.y*.13+seed*9.))*.6+vnoise(vec2(at.x*7.,at.y*.4))*.4, under=st==3||st==6?smoothstep(y0,y0-.9,q.y)*step(x0-.1,q.x)*step(q.x,x1+.1):0.; clad*=1.-.30*smoothstep(.50,.85,run)-.22*under*smoothstep(.35,.8,run); clad*=1.-.10*smoothstep(1.,0.,vFace.z-g.y);
        vec3 base=clad;
        if(plant){ float b=fract(at.y/.26); base=tone*.42*mix(.25,1.,smoothstep(.0,.55,b)); n=normalize(N+vec3(0.,.8,0.)*mix(.8,-.2,b)*(1.-far)); gR=.5; gM=.4; gAO*=.7; }
        else if(kind==1){ base=clad*.92; gB*=.5; }
        else if(kind==2){
          float nx=max(1.,dp.y), pw=(x1-x0)/nx, fx=fract((q.x-x0)/pw), bx=min(fx,1.-fx)*pw, by=min(q.y-y0,y1-q.y), bar=dp.z>0.?abs(q.y-y0-dp.z):9., fr=min(min(bx,by),bar), fw=st==0||st==5?.030:.050, aa=fwidth(vSP.x+vSP.z)*.5+fwidth(vSP.y)*.5; float frame=1.-smoothstep(fw,fw+aa+.004,fr);
          vec2 pane=vec2(k.x*nx+floor((q.x-x0)/pw),k.y*2.+step(dp.z,q.y-y0)); float ph=hash21(pane+seed*91.);
          vec3 tint=st==1||st==3?vec3(.16,.19,.21):mix(vec3(.20,.29,.33),vec3(.27,.28,.25),step(.62,fract(seed*5.3)));
          // every pane hangs a hair out of true, so a wall of glass breaks its reflection into tiles
          vec2 off=(vec2(ph,fract(ph*17.3))-.5)*.020+(vec2(vnoise(at*.33+seed),vnoise(at*.33+9.))-.5)*.012; gB=(T*off.x+vec3(0.,off.y,0.))*(1.-far*.6); n=N; gR=.045+.05*ph; gM=dp.w*.85; slMirror=1.;
          vec2 rk=vec2(floor((k.x+floor(hf*3.))/2.),k.y); vec2 RC=vec2(C.x*2.,C.y), rq=vec2(mod(k.x+floor(hf*3.),2.)*C.x+q.x,q.y); float drop=hash21(k*1.9+seed*23.), blind=step(1.-smoothstep(.30,1.,drop)*.85,(q.y-y0)/(y1-y0)), lamp=mix(.14,1.15,uNight);
          vec3 in3=room(vec3(v.xy,v.z),rq,RC,rk,seed)*lamp; in3=mix(in3,mix(vec3(.50,.47,.41),vec3(.36,.38,.39),step(.5,ph))*(.78+.22*step(.5,fract(at.y*11.)))*mix(.30,.42*step(.5,hash21(rk+seed*31.7)+.1),uNight),blind*.92);
          float fres=pow(1.-clamp(-v.z,0.,1.),4.); base=tint; gE=in3*(1.-fres*.9)*mix(vec3(.80,.86,.86),vec3(1.),step(.5,float(st==3||st==6)))*(1.-dp.w*.55);
          if(sk.z>0.&&q.y-y0<sk.z){ base=tint*.55+tone*.10; gE*=0.; gR=.10; } // shadow box behind the slab edge
          if(frame>0.){ base=mix(base,st==6?tone*.5+.35:vec3(.23,.24,.25),frame); gE*=1.-frame; gR=mix(gR,.42,frame); gM=mix(gM,.55,frame); gB*=1.-frame; slMirror*=1.-frame; }
          if(st==6&&h>.35){ float lv=fract(q.y/.075); bool shut=h>.62||abs(q.x-C.x*.5)>(x1-x0)*.27; if(shut&&fr>.03){ vec3 pc=.30+.26*cos(6.2831*(fract(seed*9.7)+vec3(.0,.33,.62))); base=pc*(.55+.45*smoothstep(.0,.6,lv)); n=normalize(N+vec3(0.,mix(.9,-.3,lv),0.)*(1.-far)); gE*=0.; gR=.62; gM=0.; slMirror=0.; } } // timber shutters
        } else if(st==0||st==5){ vec3 tint=mix(vec3(.20,.29,.33),vec3(.27,.28,.25),step(.62,fract(seed*5.3))); if(p.y<=y0){ base=mix(tint*.42+tone*.12,clad,.30); gR=.14; gM=dp.w*.7; slMirror=.8; gB=(T*(hash21(k*3.1+seed)-.5)+vec3(0.,hash21(k*5.7+seed)-.5,0.))*.016; } }
        if(far>0.){ float cover=plant?0.:max(0.,x1-x0)*max(0.,y1-y0)/(C.x*C.y); vec3 gl=st==1||st==3?vec3(.13,.16,.18):vec3(.19,.26,.29); float on=step(.45,hash21(vec2(floor(k.x*.5),k.y)+seed*31.7)); base=mix(base,mix(clad,gl,cover),far); gR=mix(gR,mix(.7,.14,cover),far); gM=mix(gM,dp.w*.8*cover,far); slMirror=mix(slMirror,cover,far); gE=mix(gE,vec3(.42,.36,.28)*on*cover*mix(.06,.55,uNight),far); n=normalize(mix(n,N,far)); gAO=mix(gAO,.86,far); gSun=mix(gSun,mix(1.,.62,cover),far*.8); }
        if(vFace.z>30.&&uNight>.02){ float top=vFace.z-g.y; vec3 cc=.5+.5*cos(6.2831*(seed*3.+vec3(0.,.33,.67))); gE+=mix(cc,vec3(1.,.92,.78),.55)*smoothstep(2.6,1.9,top)*uNight*.75*(kind==2?1.:.35); }
        diffuseColor.rgb=base*(1.-uWet*.22*float(kind!=2)); gN=n; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(normalize(gN+gB),0.)).xyz);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getSunShadow( sunShadowMap', 'gSun*getSunShadow( sunShadowMap'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=mix(1.,gAO,.6);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  });
}

const WHO = [ // the towers people know, by a point inside each: how they are built and what they are faced with
  [-717, 45, 'curtain', '#b9c4c6'], [-827, -136, 'ribbon', '#c3c7c8'], [-845, 56, 'pier', '#9a958c'], [-660, -268, 'pier', '#d5d2c8'], [-695, -249, 'punched', '#c2b69f'], [-733, -225, 'pier', '#a8a59d'], [-721, -134, 'curtain', '#a9b8b2'], [-732, -76, 'ribbon', '#c9c4b6'], [-626, 70, 'curtain', '#cdd3d3'], [-663, -64, 'blades', '#b5b8b8'], [-645, -130, 'pier', '#c6bba6'], [-938, -41, 'blades', '#dcdcd4'], [-875, -141, 'pier', '#b09a7e'], [-865, -130, 'ribbon', '#b7a68c'], [-827, -118, 'ribbon', '#c3c7c8'], [-880, -70, 'crate', '#cfc9bb'], [-855, 31, 'pier', '#a39e95'], [-922, -219, 'punched', '#c9c5bb'], [-814, -214, 'punched', '#c5c0b4'], [-689, -178, 'crate', '#c4bda9'], [-886, 4, 'blades', '#aab2b2'], [-818, 8, 'punched', '#b8a88c'], [-743, 45, 'curtain', '#b9c4c6'], [-682, -237, 'ribbon', '#cbbfa7'], [-697, -77, 'crate', '#d2cbbb'], [-647, 131, 'curtain', '#c0c8c9'], [-852, -45, 'crate', '#bdb5a4'], [-816, -213, 'punched', '#c5c0b4'],
];
const BY_TYPE = [['curtain', 'blades', 'pier', 'ribbon'], ['crate'], ['crate', 'punched'], ['shophouse'], ['punched', 'pier', 'ribbon', 'crate'], ['blank']], STONE = ['#c9c0ae', '#b7ad9a', '#d3cdbf', '#a7a49b', '#c4b190', '#dcd8cc'], PLASTER = ['#e6d3a6', '#d9b39c', '#b7cfc2', '#e8dfc9', '#cfc0d6', '#a9c6d3', '#e3bd86', '#ddd6c2'];

/** Boxes by the thousand, one draw per block and material: fins, slab edges, rails, brackets. */
export function createBeams(mats, chunk = 75) {
  const bins = new Map(), c = new THREE.Color(); let total = 0;
  return {
    /** Same arguments as the batch's box. */
    box(mat, hex, x, y, z, w, h, d, ux = 1, uz = 0) { const k = `${mat}|${Math.floor(x / chunk)}|${Math.floor(z / chunk)}`; let b = bins.get(k); if (!b) bins.set(k, (b = { mat, m: new Buf(Float32Array), c: new Buf(Float32Array) })); b.m.push(ux * w, 0, uz * w, 0, 0, h, 0, 0, -uz * d, 0, ux * d, 0, x, y, z, 1); c.set(hex); b.c.push(c.r, c.g, c.b); total++; },
    build(group, far = 115) { // further off, the wall's own shading stands in for them
      const unit = new THREE.BoxGeometry(1, 1, 1); unit.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3)); const list = [];
      for (const b of bins.values()) { const n = b.c.length / 3, I = new THREE.InstancedMesh(unit, mats[b.mat], 0); I.instanceMatrix = new THREE.InstancedBufferAttribute(b.m.done(), 16); I.instanceColor = new THREE.InstancedBufferAttribute(b.c.done(), 3); I.count = n; I.computeBoundingSphere(); I.castShadow = I.receiveShadow = true; I.matrixAutoUpdate = false; group.add(I); list.push({ I, c: I.boundingSphere.center, r: I.boundingSphere.radius }); }
      bins.clear(); return { count: total, meshes: list.map((o) => o.I), update(eye) { for (const o of list) o.I.visible = Math.hypot(o.c.x - eye.x, o.c.z - eye.z) - o.r < far; } };
    },
  };
}

/** Rebuilds every tower in the quarter from its map outline. fronts: which walls already have a shopfront, and how high it goes. */
export function raiseTowers({ plots, group, mats, B, beams, signs, rnd, relief }) {
  const P = new Buf(Float32Array), N = new Buf(Float32Array), Cb = new Buf(Float32Array), F = new Buf(Float32Array), T = new Buf(Float32Array), I = new Buf(Uint32Array), hue = new THREE.Color(), box = (p) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of p.pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return { a, b, c, d }; };
  for (const p of plots) { p.box ??= box(p); const cx = (p.box.a + p.box.b) / 2, cz = (p.box.c + p.box.d) / 2, known = WHO.map((w) => [w, Math.hypot(w[0] - cx, w[1] - cz)]).sort((a, b) => a[1] - b[1])[0], mine = p.h > 40 && known[1] < 26 ? known[0] : null; p.style = mine ? mine[2] : p.h > 60 && p.type === 0 ? BY_TYPE[0][(rnd() * 4) | 0] : BY_TYPE[p.type][(rnd() * BY_TYPE[p.type].length) | 0]; p.tone = mine ? mine[3] : p.type === 3 ? PLASTER[(rnd() * PLASTER.length) | 0] : STONE[(rnd() * STONE.length) | 0]; p.seed = mine ? (known[0][0] * 0.137 + known[0][1] * 0.071) % 1 : rnd(); if (p.seed < 0) p.seed += 1; }
  const covered = (p, x, z) => { let top = 0; for (const q of plots) { if (q === p || q.h <= top || x < q.box.a || x > q.box.b || z < q.box.c || z > q.box.d || q.mh > 3 && q.mh > p.mh + 1) continue; if (inside(q.pts, x, z)) top = q.h; } return top; };
  let quads = 0;
  for (const p of plots) {
    if (p.inner) continue; // another building swallows it, see overlap.js
    const pts = p.lift ? outset(p.pts, p.lift) : p.pts, lid = outset(pts, -0.01); // lid: floors and roofs stop just short of the walls, or their edges flicker through them
    const s0 = STYLES[p.style], W = walls(pts), roof = p.h + p.lift; hue.set(p.tone); const area = W.reduce((s, w) => s + (w.a[0] * w.b[1] - w.b[0] * w.a[1]), 0) / 2, tall = p.h - (p.mh > 3 ? p.mh : 0);
    W.forEach((w, i) => {
      if (w.l < 0.5 || p.hid?.has(i)) return; const front = p.fronts?.find((q) => q.i === i), hid = Math.min(...[0.2, 0.5, 0.8].map((t) => covered(p, w.a[0] + (w.b[0] - w.a[0]) * t + w.nx * 0.4, w.a[1] + (w.b[1] - w.a[1]) * t + w.nz * 0.4))), y0 = Math.max(p.mh > 3 ? p.mh : -0.6, front ? front.y : -1, hid ? hid - 0.05 : -1); if (y0 > roof - 0.8) return;
      const solid = w.l < 1.9 || p.style === 'blank', s = solid ? STYLES.blank : s0, n = Math.max(1, Math.round(w.l / s.bay)), nf = Math.max(1, Math.round((roof - y0) / s.floor)), bw = w.l / n, fh = (roof - y0) / nf, k = P.length / 3, st = id(solid ? 'blank' : p.style); quads++;
      for (const [q, y, u, v] of [[w.a, y0, 0, 0], [w.b, y0, n, 0], [w.b, roof, n, nf], [w.a, roof, 0, nf]]) { P.push(q[0], y, q[1]); N.push(w.nx, 0, w.nz); Cb.push(u, v, bw, fh); F.push(st, p.seed, nf, n); T.push(hue.r, hue.g, hue.b); } I.push(k, k + 2, k + 1, k, k + 3, k + 2);
      if (solid) return;
      // the parts that stand proud of the wall are solid
      const put = (mat, c, u, y, out, a, h, d) => beams.box(mat, c, w.x + w.ux * u + w.nx * out, y, w.z + w.uz * u + w.nz * out, a, h, d, w.ux, w.uz), mid = (y0 + roof) / 2, H = roof - y0, metal = p.style === 'curtain' || p.style === 'blades', c = p.tone;
      if (p.style === 'curtain') { for (let j = 0; j <= n * 2; j++) put('metal', '#9ca3a6', (j / (n * 2) - 0.5) * w.l, mid, 0.07, 0.055, H, 0.16); for (let j = 0; j <= nf; j++) put('metal', '#8b9295', 0, y0 + j * fh, 0.05, w.l, 0.07, 0.12); if (p.h > 90) for (let j = 1; j < nf; j++) put('metal', '#b4babc', 0, y0 + j * fh + 0.98, 0.20, w.l, 0.05, 0.40); }
      else if (p.style === 'blades') { const m = Math.max(1, Math.round(w.l / 1.2)); for (let j = 0; j <= m; j++) put('metal', c, (j / m - 0.5) * w.l, mid, 0.23, 0.075, H, 0.46); for (let j = 0; j <= nf; j += 1) put('metal', '#878e91', 0, y0 + j * fh, 0.08, w.l, 0.16, 0.16); }
      else if (p.style === 'pier') { for (let j = 0; j <= n; j++) { const u = (j / n - 0.5) * w.l; put('clad', c, u, mid, 0.17, 0.78, H, 0.42); put('clad', c, u, mid, 0.40, 0.34, H, 0.08); } for (let j = 9; j < nf; j += 9) put('stone', c, 0, y0 + j * fh, 0.30, w.l + 0.4, 0.50, 0.66); }
      else if (p.style === 'ribbon') { for (let j = 0; j < nf; j++) { put('clad', c, 0, y0 + j * fh + 0.60, 0.16, w.l + 0.3, 1.14, 0.34); if (H < 90) put('metal', '#7d8386', 0, y0 + j * fh + 1.20, 0.28, w.l + 0.3, 0.05, 0.24); } }
      else if (p.style === 'crate') { for (let j = 0; j <= n; j++) put('conc', c, (j / n - 0.5) * w.l, mid, 0.38, 0.15, H, 0.78); for (let j = 0; j <= nf; j++) put('conc', c, 0, y0 + j * fh, 0.38, w.l + 0.15, 0.20, 0.80); if (H < 80) for (let j = 0; j < nf; j++) put('metal', '#6f7679', 0, y0 + j * fh + 1.0, 0.70, w.l, 0.045, 0.045); }
      else if (p.style === 'punched') { for (let j = 0; j < Math.min(nf, 14); j++) for (let q = 0; q < n; q++) { const u = ((q + 0.5) / n - 0.5) * w.l, a = bw - s.open[0] * 2 + 0.24; put('stone', c, u, y0 + j * fh + s.open[1] - 0.06, 0.10, a, 0.12, 0.30); put('stone', c, u, y0 + (j + 1) * fh - s.open[3] + 0.11, 0.05, a, 0.22, 0.14); } for (let j = 4; j <= nf; j += 5) put('stone', c, 0, y0 + j * fh, 0.12, w.l + 0.3, 0.34, 0.34); }
      else if (p.style === 'shophouse') { const m = Math.max(1, Math.round(n / 2)); for (let j = 0; j <= m; j++) { const u = (j / m - 0.5) * w.l; put('stone', c, u, mid, 0.08, 0.36, H, 0.20); put('stone', '#efe9da', u, roof - 0.5, 0.14, 0.50, 0.24, 0.32); } for (let j = 0; j <= nf; j++) { put('stone', '#efe9da', 0, y0 + j * fh - 0.06, 0.13, w.l + 0.1, 0.16, 0.34); put('stone', '#efe9da', 0, y0 + j * fh - 0.22, 0.08, w.l + 0.06, 0.12, 0.22); } }
      // parapet and coping
      if (roof > 7) { put(metal ? 'metal' : 'stone', c, 0, roof + 0.45, -0.12, w.l + 0.16, 1.1, 0.34); put('metal', '#83898b', 0, roof + 1.03, -0.12, w.l + 0.24, 0.07, 0.46); }
    });
    if (Math.abs(area) < 4) continue; if (p.mh > 3) B.add('conc', '#8b867a', slab(lid, p.mh, 0.12));
    if (p.type === 3 && p.pts.length <= 10 && Math.abs(area) < 700) { // clay tiles over the shophouses
      const eave = outset(p.pts, 0.55), rise = Math.min(3.6, Math.sqrt(Math.abs(area)) * 0.24), cx = p.pts.reduce((s, q) => s + q[0], 0) / p.pts.length, cz = p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length, pos = []; eave.forEach((a, i) => { const b = eave[(i + 1) % eave.length]; pos.push(a[0], roof - 0.1, a[1], cx, roof + rise, cz, b[0], roof - 0.1, b[1]); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); { const m = g.attributes.normal; let up = 0; for (let i = 0; i < m.count; i++) up += m.getY(i); if (up < 0) { for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + k]; pos[i + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); } } B.add('tile', ['#a4512f', '#94472b', '#b0603c'][(rnd() * 3) | 0], g); continue;
    }
    B.add('conc', '#8d897f', slab(lid, roof - 0.25, 0.25));
    // what every Singapore roof collects: cooling towers, tanks, ducts, a mast
    if (Math.abs(area) > 180 && roof > 9) { const r = Math.sqrt(Math.abs(area)), long = [...W].sort((a, b) => b.l - a.l)[0], cx = (p.box.a + p.box.b) / 2, cz = (p.box.c + p.box.d) / 2, at = (u, v) => [cx + long.ux * u + long.nx * v, cz + long.uz * u + long.nz * v], put = (mat, c, u, v, y, a, h, d) => { const [x, z] = at(u, v); if (inside(p.pts, x, z)) beams.box(mat, c, x, roof + y + h / 2, z, a, h, d, long.ux, long.uz); };
      put('conc', p.tone, r * 0.05, -r * 0.05, 0, r * 0.30, 4.2, r * 0.22); put('metal', '#a3a9ab', r * 0.05, -r * 0.05, 4.2, r * 0.31, 0.2, r * 0.23); for (let j = 0; j < Math.min(8, r / 4); j++) { const u = -r * 0.34 + j * 2.7, v = r * 0.24; put('metal', '#b9bdbd', u, v, 0.3, 2.1, 1.9, 2.0); put('metal', '#5b6163', u, v, 2.2, 1.6, 0.25, 1.6); } put('metal', '#9da3a5', 0, r * 0.12, 0.5, r * 0.6, 0.5, 0.6); put('conc', '#c2bdb0', -r * 0.26, -r * 0.24, 0, 3.6, 2.6, 3.0);
      if (roof > 90) { const [x, z] = at(r * 0.05, -r * 0.05); B.cyl('metal', '#c4c8c9', x, roof + 4.3, z, 0.16, 0.05, 10 + p.seed * 14, 8); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.done(), 3)); g.setAttribute('aCell', new THREE.BufferAttribute(Cb.done(), 4)); g.setAttribute('aFace', new THREE.BufferAttribute(F.done(), 4)); g.setAttribute('aTone', new THREE.BufferAttribute(T.done(), 3)); g.setIndex(new THREE.BufferAttribute(I.done(), 1)); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, relief); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh); return { quads, mesh };
}
