import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';

/** Which photographed surface is which layer. */
export const LAYER = { asphalt: 0, granite: 1, paver: 2, plaster: 3, cladding: 4, concrete: 5, planks: 6, grass: 7, palm: 8, bark: 9 };
let A = null; export const useSurfaces = (assets) => { A = assets; };
const f = (v) => Number(v).toFixed(4), vec = (a) => `vec3(${a.map((v) => f(Math.max(v, 0.004))).join(',')})`;
export const surfaceUniforms = () => ({ tCol: A.colour, tBmp: A.bump });
export const layerInfo = (n) => { const i = LAYER[n]; return { i, metres: A.layers[i].metres, mean: vec(A.layers[i].mean) }; };
export const SURFACE_GLSL = 'precision highp sampler2DArray; uniform sampler2DArray tCol,tBmp;';

/** Chains another edit onto a material's shader without losing earlier ones. */
export function extend(m, key, edit) { const was = m.onBeforeCompile, old = m.customProgramCacheKey(); m.onBeforeCompile = function (s, r) { was.call(this, s, r); edit(s); }; m.customProgramCacheKey = () => `${old}|${key}`; return m; }
const PLACE = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvSP=(modelMatrix*q).xyz; }'); };
/** Which way the model faces here. Never work this out from neighbouring pixels: rounding tilts the answer by a hair, and hundreds of metres from the map's centre a hair slides the texture by metres, another way every frame. */
export const FACING = 'normalize((vec4(vNormal,0.)*viewMatrix).xyz)';
/** Facing of the face under this pixel and the way its texture runs. Works for walls at any angle; round things count as sixteen flat sides. */
const FACE = `vec3 sN=${FACING}; if(dot(sN,cameraPosition-vSP)<0.) sN=-sN; bool sUp=abs(sN.y)>.62; vec2 sF=normalize(sN.xz+1e-6), sW=fwidth(sF); if(sW.x+sW.y>1e-4){ float a=floor(atan(sF.y,sF.x)*2.546479+.5)*.392699; sF=vec2(cos(a),sin(a)); } vec3 sT=sUp?vec3(1.,0.,0.):vec3(sF.y,0.,-sF.x), sB=sUp?vec3(0.,0.,-1.):vec3(0.,1.,0.); vec2 sUV=vec2(dot(vSP,sT),-dot(vSP,sB));`;

/** Gives a plain coloured material the grain, bumps and weathering of a photographed surface, laid out in real metres. */
export function surfaced(m, name, { bump = 1, keep = 1, grime = 1, scale = 1, blocks = null } = {}) { // blocks: joints between stones or panels, [width, height] in metres
  const L = layerInfo(name);
  return extend(m, `surf ${name} ${bump} ${keep} ${grime} ${scale} ${blocks}`, (s) => {
    Object.assign(s.uniforms, surfaceUniforms(), { uWet: U.uWet }); PLACE(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}${SURFACE_GLSL} varying vec3 vSP; uniform float uWet; vec3 sBump; float sRough;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ ${FACE} vec2 st=sUV/${f(L.metres * scale)}, gx=dFdx(st)*.6, gy=dFdy(st)*.6; float far=length(vSP-cameraPosition), close=1.-smoothstep(4.,15.,far); // sampled a little sharp, because frames are blended
        vec3 c=textureGrad(tCol,vec3(st,${L.i}.),gx,gy).rgb/${L.mean}, b=textureGrad(tBmp,vec3(st,${L.i}.),gx,gy).rgb; if(close>0.){ vec2 q=st.yx*4.7+.31; c*=mix(vec3(1.),textureGrad(tCol,vec3(q,${L.i}.),gx.yx*4.7,gy.yx*4.7).rgb/${L.mean},close*.6); b=mix(b,textureGrad(tBmp,vec3(q,${L.i}.),gx.yx*4.7,gy.yx*4.7).rgb,close*.4); }
        c=mix(vec3(1.),pow(c,vec3(1.35)),${f(keep)}); sBump=(sT*(b.x-.5)+sB*(b.y-.5))*${f(2.6 * bump)}; sRough=b.z;
        ${blocks ? `{ const vec2 K=vec2(${f(blocks[0])},${f(blocks[1])}); vec2 k=sUV/K; k.x+=.5*mod(floor(k.y),2.); vec2 e=K*.5-abs(fract(k)-.5)*K, w=fwidth(sUV); float m=min(e.x,e.y), a=max(w.x,w.y), j=(1.-smoothstep(.003,.007+a,m))*(1.-smoothstep(.02,.09,a)), t=hash21(floor(k)+3.7); c*=(.86+.28*t)*(1.-.60*j); vec2 g=fract(k)-.5; sBump+=(e.x<e.y?sT*sign(g.x):sB*sign(g.y))*(1.-smoothstep(.002,.016,m))*.55*(1.-smoothstep(.006,.03,a)); }` : ''}
        diffuseColor.rgb*=c;
        if(!sUp){ float run=vnoise(vec2(sUV.x*2.6,vSP.y*.16))*.65+vnoise(vec2(sUV.x*9.,vSP.y*.5))*.35, base=1.-smoothstep(.1,1.5,vSP.y), blot=fbm(sUV*1.7+5.); diffuseColor.rgb*=1.-${f(grime)}*(.36*smoothstep(.50,.84,run)+.40*base*(.4+.6*vnoise(sUV*5.))+.16*smoothstep(.52,.74,blot)); }
        else diffuseColor.rgb*=1.-${f(grime * 0.22)}*smoothstep(.45,.8,fbm(vSP.xz*.8)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*mix(.75,1.25,sRough),.04,1.); roughnessFactor=mix(roughnessFactor,roughnessFactor*.45,uWet*.7);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(sBump,0.)).xyz);');
  });
}

/** Window glass with a furnished room behind every pane. shop: tall lit displays at street level; otherwise offices and hotel rooms with blinds. */
export function glazed(m, { shop = false } = {}) {
  return extend(m, `glazed ${shop}`, (s) => {
    Object.assign(s.uniforms, { uNight: U.uNight }); PLACE(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL} varying vec3 vSP; uniform float uNight;
      vec3 room(vec3 V,vec3 N,vec3 T,vec2 at){ vec3 d=vec3(dot(V,T),V.y,max(-dot(V,N),.02)); vec2 C=${shop ? 'vec2(5.6,3.5)' : 'vec2(3.4,3.6)'}; vec2 id=floor(at/C), q=at-id*C; float D=${shop ? '5.5' : '4.2'}, h=hash21(id+floor(N.xz*9.+.001)*3.7), k=hash21(id*1.7+4.3);
        vec3 inv=1./(abs(d)+1e-4)*sign(d+1e-6), t3=vec3(((d.x>0.?C.x:0.)-q.x)*inv.x,((d.y>0.?C.y:0.)-q.y)*inv.y,D/d.z); float t=min(t3.x,min(t3.y,t3.z)); vec3 p=vec3(q,0.)+d*t, wall=mix(vec3(.62,.56,.47),vec3(.40,.44,.47),k)*mix(.55,1.,h), c;
        float fall=1./(1.+p.z*p.z*.09);
        if(t==t3.y){ if(d.y>0.){ vec2 g=abs(fract(vec2(p.x/1.4,p.z/1.6))-.5); c=vec3(.52)+vec3(1.,.90,.74)*2.6*step(g.x,.13)*step(g.y,.36); } else c=mix(vec3(.30,.24,.18),vec3(.42,.41,.39),step(.5,k))*(.75+.25*step(.5,fract(p.x*1.25)))*.9; }
        else { vec2 u=t==t3.z?p.xy:vec2(p.z+7.,p.y); c=wall; ${shop ? `float row=floor(u.y/.46), col=floor(u.x/.34+h*5.); float r=hash21(vec2(col,row)+id*13.); bool shelf=u.y>.35&&u.y<2.35&&h>.22; if(shelf){ vec2 g=vec2(fract(u.x/.34+h*5.),fract(u.y/.46)); c=vec3(.23,.18,.14); if(g.y>.10&&g.y<.30+.55*r&&g.x>.10&&g.x<.90&&r>.16) c=mix(vec3(r,fract(r*7.3),fract(r*13.7)),vec3(.72,.66,.55),.45)*.85; } else if(u.y>2.5) c=wall*1.15;` : 'if(u.y<1.1) c*=.62; float art=step(abs(u.x-C.x*.5),.5)*step(abs(u.y-1.8),.32); c=mix(c,vec3(fract(k*9.),fract(k*5.),fract(k*3.))*.55,art);'} }
        c*=fall*${shop ? '1.15' : '.8'};
        ${shop ? '// goods standing just behind the glass\n vec2 z=q+d.xy*(.55/d.z); float who=floor(z.x/1.1), g=hash21(vec2(who,h*31.)); vec2 e=vec2(fract(z.x/1.1)-.5,z.y); float w=.20+.10*sin(e.y*5.+g*6.); if(g>.45&&z.x>.25&&z.x<C.x-.25&&e.y<.75+.85*g&&e.y>.3&&abs(e.x)*1.1<w) c=mix(vec3(g,fract(g*5.7),fract(g*11.3)),vec3(.55,.5,.44),.4)*(.45+.5*e.y/1.6); if(e.y<.32&&e.y>0.) c=vec3(.30,.26,.22);' : 'float blind=.35+1.9*fract(h*7.7); if(q.y>C.y-blind*step(.35,k)) c=mix(vec3(.72,.69,.62),vec3(.50,.48,.44),step(.5,fract(q.y*14.)))*.55;'}
        return c*mix(1.,step(.30,h),${shop ? '0.' : 'uNight'}); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ ${FACE} if(!sUp){ vec3 V=normalize(vSP-cameraPosition); float fr=pow(1.-clamp(dot(-V,sN),0.,1.),4.); totalEmissiveRadiance+=room(V,sN,sT,vec2(sUV.x,max(vSP.y-.2,0.)))*mix(${shop ? 'vec3(.30,.29,.27),vec3(1.25,1.02,.74)' : 'vec3(.12,.12,.12),vec3(.80,.60,.36)'},uNight)*(1.-fr*.85); diffuseColor.rgb*=.25; } }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 w=vSP.xz*.21+vSP.y*vec2(.17,.23); vec3 b=vec3(vnoise(w*3.)-.5,vnoise(w*3.+7.)-.5,vnoise(w*3.+13.)-.5); normal=normalize(normal+(viewMatrix*vec4(b*.022,0.)).xyz); }');
  });
}
