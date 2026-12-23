import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { Buf } from '../world.js';
import { LAYER, SURFACE_GLSL, layerInfo, surfaceUniforms } from './surface.js';
import { LIGHT } from './light.js';
import { AREA, CELL, CROSSINGS, DECK, KERB, ROAD, ROADS, STEPS, TREAD, segment, track } from './map.js';

const RISE = STEPS * TREAD, TOP = 16;

/** Lines where field F crosses t, as strings of [x, z] points about a metre apart. keep(x, z) picks which parts to follow. */
export function contour(M, F, t, keep = () => true, step = 1) {
  const cols = Math.floor(AREA.w / step) - 1, rows = Math.floor(AREA.h / step) - 1, v = new Float32Array((cols + 1) * (rows + 1)), key = (a) => `${a[0].toFixed(3)},${a[1].toFixed(3)}`, ends = new Map(), segs = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) v[r * (cols + 1) + c] = M.at(F, AREA.x + c * step, AREA.z + r * step) - t || 1e-6;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * (cols + 1) + c, q = [v[k], v[k + 1], v[k + cols + 2], v[k + cols + 1]], x = AREA.x + c * step, z = AREA.z + r * step, P = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]], cut = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (q[i] > 0 !== q[j] > 0) { const flip = i > 1, a = flip ? j : i, b = flip ? i : j, u = q[a] / (q[a] - q[b]); cut.push([P[a][0] + (P[b][0] - P[a][0]) * u, P[a][1] + (P[b][1] - P[a][1]) * u]); } }
    for (let i = 0; i + 1 < cut.length; i += 2) if (keep((cut[i][0] + cut[i + 1][0]) / 2, (cut[i][1] + cut[i + 1][1]) / 2)) { const s = { a: cut[i], b: cut[i + 1], used: false }; segs.push(s); for (const e of [s.a, s.b]) { const n = key(e); (ends.get(n) || ends.set(n, []).get(n)).push(s); } }
  }
  const out = [], grow = (line, tail) => { for (;;) { const p = tail ? line[line.length - 1] : line[0], n = ends.get(key(p))?.find((s) => !s.used); if (!n) return; n.used = true; const q = key(n.a) === key(p) ? n.b : n.a; if (tail) line.push(q); else line.unshift(q); } };
  for (const s of segs) if (!s.used) { s.used = true; const line = [s.a, s.b]; grow(line, true); grow(line, false); if (line.length > 2) out.push(line); }
  return out;
}

/** Roads, kerbs, pavements and the stepped promenade, cut exactly along the map's distance fields. */
function surface(M) {
  const P = new Buf(Float32Array, 1 << 17), N = new Buf(Int8Array, 1 << 17), I = new Buf(Uint32Array, 1 << 17); let faces = 0;
  const val = (x, z) => [x, z, M.at(M.road, x, z), M.at(M.lift, x, z), M.at(M.edge, x, z)];
  const poly = (p, y) => { if (p.length < 3) return; const k = P.length / 3; for (const q of p) { P.push(q[0], y, q[1]); N.push(0, 127, 0, 0); } for (let i = 1; i < p.length - 1; i++) I.push(k, k + i + 1, k + i); };
  /** Keep the part of a polygon where f > 0. Cut points are tagged so the riser below them can be drawn. */
  const cut = (p, f) => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b); if (fa > 0) o.push(a.slice(0, 5)); if (fa > 0 !== fb > 0) { const u = fa / (fa - fb), q = a.slice(0, 5).map((v, j) => v + (b[j] - v) * u); q.cut = true; o.push(q); } } return o; };
  const riser = (p, y0, y1) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (!a.cut || !b.cut || a.length !== 5) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-4) continue; const nx = Math.round((-dz / l) * -127), nz = Math.round((dx / l) * -127), k = P.length / 3; P.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); for (let j = 0; j < 4; j++) N.push(nx, 0, nz, 0); I.push(k, k + 1, k + 2, k, k + 2, k + 3); faces++; } };
  const cell = (x, z, s) => {
    const m = val(x + s / 2, z + s / 2), r = s * 0.75; if (m[4] < -r) return;
    const near = Math.abs(m[2]) < r || (m[3] > -RISE - r && m[3] < r) || m[4] < r;
    if (near && s > 1) { const h = s / 2; cell(x, z, h); cell(x + h, z, h); cell(x, z + h, h); cell(x + h, z + h, h); return; }
    const sq = [val(x, z), val(x + s, z), val(x + s, z + s), val(x, z + s)]; if (!near) { poly(sq, m[2] < 0 ? ROAD : m[3] > 0 ? DECK : KERB); return; }
    const all = cut(sq, (q) => q[4]); if (all.length < 3) return; riser(all, -1.4, m[2] < 0 ? ROAD : m[3] > 0 ? DECK : KERB); all.forEach((q) => delete q.cut);
    poly(cut(all, (q) => -q[2]), ROAD); const land = cut(all, (q) => q[2]); if (land.length < 3) return; riser(land, ROAD - 0.05, KERB); land.forEach((q) => delete q.cut);
    for (let i = 0; i <= STEPS; i++) { const lo = -(STEPS - i + 1) * TREAD, hi = lo + TREAD, y = KERB + (i * (DECK - KERB)) / STEPS; let p = i ? cut(land, (q) => q[3] - lo) : land; if (p.length < 3) continue; if (i) riser(p, y - (DECK - KERB) / STEPS, y); if (i < STEPS) { p.forEach((q) => delete q.cut); p = cut(p, (q) => hi - q[3]); } poly(p, y); }
  };
  for (let z = AREA.z; z < AREA.z + AREA.h - TOP + 1; z += TOP) for (let x = AREA.x; x < AREA.x + AREA.w - 1; x += TOP) cell(x, z, TOP);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.done(), 4, true)); g.setIndex(new THREE.BufferAttribute(I.done(), 1)); g.computeBoundingSphere(); g.userData.risers = faces; return g;
}

function paving(M, chart) {
  const n = M.W * M.H, h = THREE.DataUtils.toHalfFloat, d = new Uint16Array(n * 4); for (let k = 0; k < n; k++) { d[k * 4] = h(M.road[k]); d[k * 4 + 1] = h(M.lift[k]); d[k * 4 + 2] = h(M.shore[k]); d[k * 4 + 3] = h(M.bld[k]); }
  const t = new THREE.DataTexture(d, M.W, M.H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), L = Object.fromEntries(Object.keys(LAYER).map((n) => [n, layerInfo(n)])), use = (n, size = 1) => `ly=${L[n].i}.; ms=${(L[n].metres * size).toFixed(3)}; av=${L[n].mean};`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surfaceUniforms(), { tF: { value: t }, tC: { value: chart }, uNight: U.uNight, uWet: U.uWet, uRain: U.uRain, uTime: U.uTime }, LIGHT);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vUp=normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}${SURFACE_GLSL}
      varying vec3 vW; varying float vUp; uniform sampler2D tF,tC; uniform float uNight,uWet,uDamp,uRain,uTime; uniform sampler2D tPast,tPastFar,tLampMap; uniform mat4 uPastVP; uniform vec3 uPastEye; float gPool=0.,gR=.9,gBump=1.; vec3 gGlow=vec3(0.), gB=vec3(0.), gJ=vec3(0.), gLampE=vec3(0.);
      #define OWN_GLIMPSE
      // Standing water mirrors the street: follow the reflected ray through the frame before this one, and keep the plain sky where it finds nothing.
      vec3 glimpse(vec3 sky,vec3 P,vec3 R,float rough){ if(R.y<.02) R=normalize(vec3(R.x,.02,R.z)); float t=.12+.35*hash21(gl_FragCoord.xy+vec2(uTime*61.,uTime*37.)), st=.30, a=0.; vec2 uv=vec2(0.); bool hit=false;
        for(int i=0;i<24;i++){ vec3 q=P+R*t; vec4 c=uPastVP*vec4(q,1.); if(c.w<.05) break; uv=c.xy/c.w*.5+.5; if(any(greaterThan(abs(uv-.5),vec2(.5)))) break; float d=length(q-uPastEye)-textureLod(tPastFar,uv,0.).g; if(d>.03&&d<max(.45,st*1.7)){ hit=true; break; } a=t; st*=1.24; t+=st; }
        if(!hit) return sky; float b=t; for(int k=0;k<4;k++){ float m=(a+b)*.5; vec3 q=P+R*m; vec4 c=uPastVP*vec4(q,1.); vec2 v=c.xy/c.w*.5+.5; if(length(q-uPastEye)>textureLod(tPastFar,v,0.).g+.02){ b=m; uv=v; } else a=m; }
        vec2 e=min(uv,1.-uv); float k=smoothstep(0.,.07,min(e.x,e.y))*(1.-smoothstep(70.,130.,b)); return mix(sky,min(textureLod(tPast,uv,clamp(log2(1.+rough*rough*220.*b/(b+length(P-cameraPosition))),0.,6.)).rgb,vec3(24.)),k); }
      float band(float x,float a,float b){ float w=max(fwidth(x),.002); return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
      float joint(float x,float w){ float f=abs(fract(x)-.5), p=fwidth(x); return smoothstep(.5-w-p,.5-w*.4,f)*(1.-smoothstep(.12,.5,p)); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec2 p=vW.xz; vec4 F=texture2D(tF,(p-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)); float road=F.r, lift=F.g, shore=F.b, wall=F.a, dist=length(vW-cameraPosition), near=1.-smoothstep(18.,70.,dist), close=1.-smoothstep(5.,18.,dist);
        float n1=fbm(p*.05), n2=vnoise(p*.7), n3=vnoise(p*7.), stain=smoothstep(.55,.85,fbm(p*.33+11.)); vec3 c=vec3(1.); float ly=0., ms=2., blend=0.; vec3 av=vec3(1.); vec2 uv=p; bool wallside=vUp<.5;
        vec3 face=normalize(cross(dFdx(vW),dFdy(vW))); if(wallside) uv=vec2(dot(p,normalize(vec2(face.z,-face.x)+1e-5)),-vW.y);
        if(road<0.&&!wallside){ // tarmac: polished wheel tracks, utility patches, sealed cracks, oil down the middle of the lane and a damp gutter
          ${use('asphalt')} c=vec3(.093,.092,.092)*(.84+.30*n1+.12*n2); float patchy=smoothstep(.655,.675,vnoise(p*.115+31.)); c=mix(c,vec3(.050,.050,.053),patchy*.55); c*=1.-.45*smoothstep(.02,.0,abs(vnoise(p*.115+31.)-.665))*near;
          float crack=1.-smoothstep(.004,.016,abs(vnoise(p*.36+7.+.35*vec2(n3,n2))-.5)); c*=1.-.55*crack*near*step(.45,vnoise(p*.07+3.)); c*=1.-.28*stain; float lane=abs(fract((-road)/3.4)-.5); c*=1.-.20*smoothstep(.16,.02,abs(lane-.27))-.16*smoothstep(.12,.0,lane); c*=1.-.34*smoothstep(-.42,-.02,road);
          { float g1=hash21(floor(p*88.)), g2=hash21(floor(p*41.+7.)); c*=1.+close*((g1-.5)*.75+(g2-.5)*.45); c=mix(c,vec3(.25,.24,.225),close*step(.955,g1)*.8); } // stone chips
          float drop=smoothstep(.62,.70,vnoise(p*1.9+5.))*smoothstep(.3,.7,vnoise(p*.23+40.)); c*=1.-.40*drop*near; // oil and gum
          if(road>-.36){ vec2 gr=normalize(vec2(texture2D(tF,(p+vec2(.5,0.)-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)).r-texture2D(tF,(p-vec2(.5,0.)-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)).r,texture2D(tF,(p+vec2(0.,.5)-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)).r-texture2D(tF,(p-vec2(0.,.5)-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)).r)+1e-5); float al=dot(p,vec2(-gr.y,gr.x)), gate=step(fract(al/9.),.075); vec3 ch=vec3(.21,.205,.19)*(.8+.35*n3); ch*=1.-.55*joint(al/1.2,.006)*near; ch=mix(ch,mix(vec3(.022),vec3(.13,.125,.12),step(.42,fract(al*21.))),gate*step(.05,-road)*step(-road,.32)); c=mix(ch,c,smoothstep(-.33,-.36,road)); gJ=vec3(gr.x,0.,gr.y)*.10; } // concrete channel and its gratings
          float dy=band(-road,.42,.53)+band(-road,.68,.79); blend=dy*(.55+.40*n3)*step(.16,n3); gR=.92; float low=vnoise(p*.21)*.6+n2*.4; gPool=max(uWet*mix(.35,1.,smoothstep(.45,.62,low)),uDamp*max(smoothstep(.56,.68,low),.85*smoothstep(-1.1,-.15,road)*smoothstep(.36,.60,vnoise(p*.55+3.)))); gR=mix(gR,.52,uDamp*.75);
        } else if(wallside){ ${use('concrete')} c=vec3(.36,.345,.315)*(.80+.3*n2); c*=.80+.20*smoothstep(-1.2,.6,vW.y); if(vW.y<.45) c=mix(c,vec3(.075,.085,.060),smoothstep(.45,-.4,vW.y)*.75); gR=.8; }
        else if(lift>-${RISE.toFixed(2)}){ // granite steps with a pale nosing, then the promenade deck
          ${use('paver', 1.35)} c=mix(vec3(.285,.262,.230),vec3(.385,.355,.312),n1*.6+.4*n2);
          if(lift<0.){ float u=fract(lift/${TREAD.toFixed(2)}); c=mix(c*.86,vec3(.50,.475,.42),band(u,.02,.16)); c*=1.-.35*smoothstep(.80,1.,u); gGlow+=vec3(1.,.72,.40)*band(u,.90,.99)*.55; }
          else { float wood=step(shore,3.0); if(wood>.5){ ${use('planks')} c=vec3(.215,.140,.090)*(.80+.4*n1); float pl=shore/.145; float pk=hash11(floor(pl)); c*=.66+.62*pk; c*=1.-.80*joint(pl,.05)*near; float run=dot(p,vec2(.707))/2.4+pk*7.; c*=1.-.6*joint(run,.004)*near; vec2 nail=vec2(fract(run)*2.4-.05,fract(pl)*.145-.0725); c*=1.-.6*close*(1.-smoothstep(.004,.008,length(vec2(nail.x,abs(nail.y)-.035)))); uv=vec2(shore,dot(p,vec2(.707)))*1.; }
            else { vec2 k=p/vec2(.9,.9), e=.45-abs(fract(k)-.5)*.9; float m=min(e.x,e.y), a=fwidth(p.x)+fwidth(p.y); c*=(.86+.28*hash21(floor(k)))*(1.-.5*(1.-smoothstep(.004,.009+a,m))*near); } c=mix(c,vec3(.24,.225,.20),band(shore,3.0,3.22)); gGlow+=vec3(1.,.70,.36)*band(shore,3.05,3.17)*1.5; }
          gR=.74; gPool=max(uWet*.45*smoothstep(.5,.66,n2),uDamp*.8*smoothstep(.60,.72,vnoise(p*.3)*.6+n2*.4)); c*=1.-.24*stain;
        } else { // pavement: weathered granite setts, darker borders, a stone kerb; lawns where the map has them
          ${use('granite')} float big=hash21(floor(p/2.4)); c=mix(vec3(.262,.243,.216),vec3(.365,.340,.302),.45*big+.55*n1)*(.90+.16*n2); c*=1.-.30*stain; c*=1.-.30*(1.-smoothstep(.0,1.6,wall));
          { vec2 k=p/vec2(.60,.30); k.x+=.5*mod(floor(k.y),2.); vec2 e=(.5-abs(fract(k)-.5))*vec2(.60,.30); float m=min(e.x,e.y), a=fwidth(p.x)+fwidth(p.y), t=hash21(floor(k)+1.7), j=(1.-smoothstep(.0025,.007+a*.6,m))*(1.-smoothstep(.02,.10,a)); c*=mix(1.,(.80+.38*t)*mix(1.,.62,step(.965,t)),1.-smoothstep(.06,.3,a)); c*=1.-.62*j; vec2 g=fract(k)-.5; gJ=(e.x<e.y?vec3(sign(g.x),0.,0.):vec3(0.,0.,sign(g.y)))*(1.-smoothstep(.002,.012,m))*.45*(1.-smoothstep(.006,.03,a)); float sp=hash21(floor(p*150.)); c*=1.+close*(sp-.5)*.55; float gum=smoothstep(.030,.022,length(fract(p*1.1+hash21(floor(p*1.1)))-.5)*.9)*step(.72,hash21(floor(p*1.1)+9.)); c*=1.-.55*gum*close; }
          float edge=max(band(wall,.0,.62),band(road,.62,.98)); c=mix(c,c*vec3(.52,.51,.52),edge*.85); float kerb=1.-smoothstep(.27,.30,road); if(kerb>.5){ ${use('concrete')} c=vec3(.375,.360,.330)*(.80+.3*n2); c*=1.-.45*joint(dot(p,vec2(.6,.8))/1.1,.01)*near; } c*=1.-.55*band(road,.27,.31);
          float green=texture2D(tC,(p-vec2(-5120.,-3840.))/vec2(10240.,7680.)).g+.05*(n2-.5), lawn=smoothstep(.195,.225,green)*smoothstep(1.6,1.9,road)*smoothstep(1.2,1.5,wall), rim=band(green,.180,.203)*step(1.6,road)*step(1.2,wall); c=mix(c,vec3(.40,.38,.34),rim*.8);
          if(lawn>.5){ ${use('grass')} c=mix(vec3(.080,.112,.024),vec3(.158,.182,.046),n1*.55+n3*.45); gBump=1.6; } gR=mix(.84,.96,lawn); gPool=(1.-lawn)*max(uWet*.8*smoothstep(.44,.62,vnoise(p*.35)*.6+n2*.4),uDamp*.85*smoothstep(.60,.71,vnoise(p*.35)*.6+n2*.4)); gR=mix(gR,.50,uDamp*.7*(1.-lawn)); if(lawn>.5) gJ=vec3(0.);
        }
        // photographed grain; a second, larger reading breaks up the repeat
        vec2 dx=dFdx(wallside?uv:p)/ms*.6, dy2=dFdy(wallside?uv:p)/ms*.6; vec3 a=textureGrad(tCol,vec3(uv/ms,ly),dx,dy2).rgb/av; if(ly<.5) a=mix(a,textureGrad(tCol,vec3(uv.yx/(ms*2.7)+.37,ly),dx/2.7,dy2/2.7).rgb/av,.42); vec3 b=textureGrad(tBmp,vec3(uv/ms,ly),dx,dy2).rgb;
        if(close>0.){ vec2 q=uv.yx/ms*4.3+.17; a*=mix(vec3(1.),textureGrad(tCol,vec3(q,ly),dx.yx*4.3,dy2.yx*4.3).rgb/av,close*.55); b=mix(b,textureGrad(tBmp,vec3(q,ly),dx.yx*4.3,dy2.yx*4.3).rgb,close*.35); }
        c*=mix(vec3(1.),pow(a,vec3(1.3)),mix(1.,.55,smoothstep(8.,60.,dist))); c=mix(c,vec3(.50,.335,.030)*(.72+.35*n2)*mix(.8,1.,a.g),blend); c*=1.-max(uWet*.38,uDamp*.30); c*=1.-.35*gPool; diffuseColor.rgb=c; gR=clamp(gR*mix(.72,1.18,b.z),.05,1.); gR=mix(gR,.045,smoothstep(.15,.75,gPool)*.95);
        vec2 k=(b.xy-.5)*2.1*gBump*(1.-smoothstep(.1,.6,gPool)*.97)*(1.-smoothstep(10.,70.,dist)*.75); gJ*=1.-smoothstep(.1,.6,gPool); if(uRain>.02&&gPool>.2){ vec2 q=p*3.1, i=floor(q), o=fract(q)-.5-(vec2(hash21(i),hash21(i+5.3))-.5)*.4; float r=length(o), ph=fract(uTime*1.3+hash21(i+2.7)); gJ+=vec3(o.x,0.,o.y)/max(r,.02)*sin((r-ph*.4)*50.)*smoothstep(.09,0.,abs(r-ph*.4))*(1.-ph)*.35*uRain; } gB=gJ+(wallside?vec3(0.,-k.y,0.):ly==${L.planks.i}.?vec3(k.x*.7,0.,-k.y*.7):vec3(k.x,0.,-k.y)); if(!wallside&&uNight>.02) gLampE=texture2D(tLampMap,(p-vec2(${AREA.x}.,${AREA.z}.))/vec2(${AREA.w}.,${AREA.h}.)).rgb*uNight;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gB,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gGlow*uNight+diffuseColor.rgb*gLampE*.24;');
  };
  return m;
}

// Block letters for the tarmac, as strokes on a grid one wide and two tall.
const LETTERS = { S: [[1, 2, 0, 2], [0, 2, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], L: [[0, 2, 0, 0], [0, 0, 1, 0]], O: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0]], W: [[0, 2, 0.22, 0], [0.22, 0, 0.5, 1.3], [0.5, 1.3, 0.78, 0], [0.78, 0, 1, 2]], B: [[0, 0, 0, 2], [0, 2, 0.85, 2], [0.85, 2, 0.85, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], U: [[0, 2, 0, 0], [0, 0, 1, 0], [1, 0, 1, 2]], K: [[0, 0, 0, 2], [0, 0.9, 1, 2], [0.3, 1.15, 1, 0]], 4: [[0.75, 0, 0.75, 2], [0.75, 2, 0, 0.7], [0, 0.7, 1, 0.7]], 0: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 0], [1, 0, 0, 0]] };
/** White paint: lane lines, arrows, stop lines, crossings, warnings and studs. */
function markings(M) {
  const P = [], I = [], y = ROAD + 0.014;
  const quad = (x, z, dx, dz, l, w) => { const k = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push(x + dx * l * 0.5 * a - dz * w * 0.5 * b, y, z + dz * l * 0.5 * a + dx * w * 0.5 * b); I.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  const busy = (x, z, self) => CROSSINGS.some((c) => Math.hypot(c.x - x, c.z - z) < c.w * 0.5 + 6 && Math.abs((x - c.x) * c.dx + (z - c.z) * c.dz) < 5.4) || ROADS.some((r) => r !== self && r.line.some((a, i) => i && segment(x, z, r.line[i - 1], a).d < r.w / 2 + 0.6));
  for (const r of ROADS) {
    const T = track(r.line), lanes = Math.max(2, Math.round(r.w / 3.4));
    for (let k = 1; k < lanes; k++) { const o = (k / lanes - 0.5) * r.w; for (let s = 3; s < T.L - 2; s += 5.5) { const a = T.at(s), x = a.x - a.dz * o, z = a.z + a.dx * o; if (!busy(x, z, r)) quad(x, z, a.dx, a.dz, 2.4, 0.13); } }
    if (r.w > 12) for (let s = 34; s < T.L - 20; s += 62) for (let k = 0; k < lanes; k++) { const a = T.at(s), o = ((k + 0.5) / lanes - 0.5) * r.w, x = a.x - a.dz * o, z = a.z + a.dx * o; if (busy(x, z, r)) continue; quad(x, z, a.dx, a.dz, 2.4, 0.16); const n = P.length / 3; P.push(x + a.dx * 2.5, y, z + a.dz * 2.5, x + a.dx * 1.1 - a.dz * 0.42, y, z + a.dz * 1.1 + a.dx * 0.42, x + a.dx * 1.1 + a.dz * 0.42, y, z + a.dz * 1.1 - a.dx * 0.42); I.push(n, n + 1, n + 2, n, n + 2, n + 1); }
  }
  /** A word read by drivers heading along d, its foot at (x, z). Letters are stretched, as they are on real roads. */
  const word = (text, x, z, dx, dz, w = 0.62, tall = 1.25) => { const gap = w * 1.42, off = ((text.length - 1) * gap + w) / 2; [...text].forEach((ch, i) => { for (const [x0, y0, x1, y1] of LETTERS[ch]) { const p = (u, v) => { const a = i * gap + u * w - off, b = v * tall; return [x + dx * b - dz * a, z + dz * b + dx * a]; }, [ax, az] = p(x0, y0), [bx, bz] = p(x1, y1), l = Math.hypot(bx - ax, bz - az) || 1; quad((ax + bx) / 2, (az + bz) / 2, (bx - ax) / l, (bz - az) / l, l + 0.13, x0 === x1 ? 0.15 : 0.19); } }); };
  for (const [ri, s, k, text] of [[0, 72, 1, 'SLOW'], [0, 250, 2, 'SLOW'], [1, 120, 1, 'SLOW'], [3, 60, 2, 'SLOW'], [3, 262, 1, 'SLOW'], [2, 30, 1, 'SLOW'], [0, 164, 0, 'BUS'], [2, 70, 0, 'BUS'], [3, 150, 0, 'BUS'], [10, 40, 0, '40'], [6, 46, 0, 'SLOW'], [8, 70, 0, 'SLOW'], [9, 46, 0, '40']]) { const r = ROADS[ri], T = track(r.line), a = T.at(Math.min(s, T.L - 12)), lanes = Math.max(2, Math.round(r.w / 3.4)), o = ((k + 0.5) / lanes - 0.5) * r.w, x = a.x - a.dz * o, z = a.z + a.dx * o; if (!busy(x, z, r) && !busy(x + a.dx * 2.5, z + a.dz * 2.5, r)) word(text, x, z, a.dx, a.dz, text.length > 3 ? 0.46 : 0.56); }
  // zigzags warn of a crossing ahead; small studs mark the lanes
  for (const c of CROSSINGS) { const nx = -c.dz, nz = c.dx; for (const side of [-1, 1]) for (const dir of c.w > 10 ? [-1] : [-1, 1]) for (let i = 0; i < 6; i++) { const e = dir * (5.0 + i * 1.7), o = side * (c.w / 2 - 0.55), f = (i % 2 ? 1 : -1) * 0.16, x = c.x + c.dx * (e + dir * 0.85) + nx * o, z = c.z + c.dz * (e + dir * 0.85) + nz * o, l = Math.hypot(1.7, 0.64); quad(x, z, (c.dx * 1.7 * dir + nx * f * 4) / l, (c.dz * 1.7 * dir + nz * f * 4) / l, l, 0.11); } }
  for (const c of CROSSINGS) {
    const nx = -c.dz, nz = c.dx, half = c.w / 2 - 0.5;
    if (c.w > 10) for (const e of [-1.7, 1.7]) for (let t = -half; t < half; t += 0.95) quad(c.x + c.dx * e + nx * (t + 0.25), c.z + c.dz * e + nz * (t + 0.25), nx, nz, 0.5, 0.24); // signalled: two dotted lines
    else for (let t = -half + 0.2; t < half; t += 1.0) quad(c.x + nx * (t + 0.25), c.z + nz * (t + 0.25), c.dx, c.dz, 3.0, 0.5); // zebra
    for (const e of c.w > 10 ? [-3.3] : [-2.9, 2.9]) quad(c.x + c.dx * e, c.z + c.dz * e, nx, nz, half * 2, 0.3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  const m = new THREE.MeshStandardMaterial({ color: '#b9b6aa', roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec3 vW;`).replace('#include <color_fragment>', '#include <color_fragment>\n{ float w=vnoise(vW.xz*9.)*.6+vnoise(vW.xz*31.)*.4; float grit=vnoise(vW.xz*70.); diffuseColor.rgb*=.66+.36*w; if(w*.62+grit*.38<.27) discard; diffuseColor.rgb*=1.-.30*smoothstep(.5,.8,fbm(vW.xz*.6)); }'); };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

/** Everything underfoot. chart is the city map texture, used for lawns. */
export function createStreetGround(M, chart) {
  const group = new THREE.Group(), top = new THREE.Mesh(surface(M), paving(M, chart)); top.receiveShadow = true; group.add(top, markings(M));
  group.traverse((o) => { o.matrixAutoUpdate = false; });
  return { group, stats: { triangles: top.geometry.index.count / 3, risers: top.geometry.userData.risers } };
}
