import * as THREE from 'three';

/** Shared weather state. uSnow: cover on land and buildings, uSnowP: on the vehicle, uRime: ice on its leading edges, uIce: ice along sheltered shores, uWetP: rainwater on the vehicle, uFlow: how far it has run back, uJet: thruster light under the car. */
export const SNOW = { uSnow: { value: 0 }, uSnowP: { value: 0 }, uRime: { value: 0 }, uIce: { value: 0 }, uWetP: { value: 0 }, uFlow: { value: 0 }, uJet: { value: 0 }, uSnowInv: { value: new THREE.Matrix4() } };

export const SNOW_GLSL = /* glsl */`
float snH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float snN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(snH(i),snH(i+vec2(1,0)),f.x),mix(snH(i+vec2(0,1)),snH(i+vec2(1,1)),f.x),f.y); }
// Snow settles in patches on level surfaces first, then closes up and creeps onto the slopes. up: how level, n: noise, a: amount
float snowOn(float up,float n,float a){ float e=mix(1.10,.30,a); return smoothstep(e,e+.22,up+(n-.5)*.42)*smoothstep(0.,.06,a); }
`;

/** Water on the vehicle: cloth and leather soak and darken, paint and glass carry beads, and the airstream draws streaks back along them. */
const WET_GLSL = /* glsl */`
uniform float uWetP,uFlow,uJet;
vec3 beads(vec2 p,float s,float keep){ vec2 q=p*s,i=floor(q),f=fract(q)-.5; float h=snH(i),k=snH(i+17.3); vec2 c=(vec2(h,k)-.5)*.5,d=f-c; float r=.12+.22*k*h; vec2 w=fwidth(q); float m=smoothstep(r,r*.45,length(d))*step(snH(i+41.7),keep)*(1.-smoothstep(.22,.6,max(w.x,w.y))); return vec3(d/r*m,m); }
`;
const WET_BODY = (glass, glow) => /* glsl */`
  vec3 wV=vec3(0.); float wS=0.;
  if(uWetP${glow ? '+uJet' : ''}>.001){
    mat3 wM=mat3(uSnowInv); vec3 wN=normalize(wM*(vec4(normal,0.)*viewMatrix).xyz), wP=(uSnowInv*vec4(cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz,1.)).xyz, wA=abs(wN);
    float w=uWetP*clamp(wN.y*.7+.62,.22,1.), soak=smoothstep(.42,.72,roughnessFactor); bool top=wA.y>.55, side=wA.x>wA.z; vec2 p=top?wP.xz:side?wP.zy:wP.xy;
    vec3 b=beads(p,15.,.75*w)+beads(p+3.7,31.,.6*w); vec2 run=top?vec2(p.x*21.,p.y*2.3-uFlow):side?vec2(p.y*21.,p.x*2.3-uFlow):vec2(p.x*21.,p.y*2.3+uFlow*.4); vec3 t=beads(run,1.,.34*w); b+=vec3(top?t.xy:side?t.yx:t.xy,t.z)*.8;
    wV=mat3(viewMatrix)*((top?vec3(b.x,0.,b.y):side?vec3(0.,b.y,b.x):vec3(b.xy,0.))*wM)*.5*(1.-soak); normal=normalize(normal+wV); wS=w*soak;
    diffuseColor.rgb*=1.-.46*wS; roughnessFactor=mix(roughnessFactor,mix(min(roughnessFactor,.12),.36,soak),w*.85);
    ${glass ? 'diffuseColor=mix(diffuseColor,vec4(.80,.88,.95,.55),min(1.,b.z)*.45*w);' : ''}
    ${glow ? 'vec3 j=vec3(abs(wP.x)-1.42,wP.y+1.15,abs(wP.z-.05)-1.67); totalEmissiveRadiance+=vec3(.10,.30,1.)*uJet*(diffuseColor.rgb+.04)*max(0.,.45-wN.y)/(.22+dot(j,j)*1.6);' : ''}
  }`;

const seen = new WeakSet();

/**
 * Lets snow settle on every lit material below root.
 * plane: snow and rain stick to the moving vehicle rather than the map. moving: no pattern, for things that drive or sail through it.
 * lift: real thickness in metres, added to the upper surfaces. lamps: lit lamps rise with the snow around them but stay clear.
 * skip: objects to leave alone (hot or fast-spinning parts). glow: thrusters light the underside.
 */
export function snowify(root, { plane = false, moving = false, amount = 1, lift = 0, skip = [], lamps = false, glow = false } = {}) {
  const visit = (o) => {
    if (skip.includes(o)) return;
    if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !seen.has(m)) { if (m.emissiveIntensity > 2) { if (lamps) raise(m); } else if (!m.transparent) wrap(m, false); else if (plane) wrap(m, true); }
    o.children.forEach(visit);
  };
  const up = `#include <begin_vertex>\ntransformed.y+=uSnowP*${lift.toFixed(3)}*smoothstep(.35,.92,normal.y)*(.65+.7*snN(position.xz*2.3));`;
  const raise = (m) => { seen.add(m); m.customProgramCacheKey = () => `raise${lift}`; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, SNOW); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uSnowP; ${SNOW_GLSL}`).replace('#include <begin_vertex>', up); }; m.needsUpdate = true; };
  const wrap = (m, glass) => {
    seen.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => `${key}|snow${+plane}${+moving}${+glass}${+glow}${amount}/${lift}`;
    m.onBeforeCompile = function (s, r) {
      before.call(this, s, r); Object.assign(s.uniforms, SNOW);
      const head = `#include <common>\nuniform float uSnow,uSnowP,uRime; uniform mat4 uSnowInv; ${SNOW_GLSL}`, wet = plane ? WET_GLSL : '';
      if (lift && !glass) s.vertexShader = s.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', up);
      const at = 'vec3 sN=(vec4(normal,0.)*viewMatrix).xyz, sP=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;';
      const cover = glass
        ? `sP=(uSnowInv*vec4(sP,1.)).xyz; float g=snN(sP.xy*9.)*.6+snN(sP.xy*31.)*.4; sC=uRime*smoothstep(.75,.25,g+.35-uRime*.45); diffuseColor=mix(diffuseColor,vec4(.84,.90,.96,.80),sC);`
        : plane
          ? `sN=mat3(uSnowInv)*sN; sP=(uSnowInv*vec4(sP,1.)).xyz; float n=snN(sP.xz*2.6)*.6+snN(sP.xz*9.+sP.y*5.)*.4; sC=snowOn(sN.y,n,uSnowP*${amount.toFixed(2)}); sC=max(sC,.8*snowOn(-sN.z,snN(sP.xy*7.),uRime*.62*${amount.toFixed(2)}));`
          : `float n=${moving ? '.5' : 'snN(sP.xz*.16)*.45+snN(sP.xz*.9)*.55'}; sC=snowOn(sN.y,n,uSnow*${amount.toFixed(2)});
             ${moving ? '' : 'float wl=max(dot(sN.xz,vec2(-.80,-.60)),0.)*(1.-abs(sN.y)); sC=max(sC,uSnow*uSnow*.62*wl*smoothstep(.42,.80,snN(vec2(sP.x-sP.z,sP.y*.55)*.23)*.6+snN(vec2(sP.x-sP.z,sP.y)*1.1)*.4));'} // wind-blown snow on the walls`;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', head + wet)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nSNOW_HERE').replace(/SNOW_HERE([^]*?)(?=#include <clearcoat_normal_fragment_begin>)/, (_, rest) => `${rest}
          ${plane ? WET_BODY(glass, glow) : ''}
          float sC=0.; if(uSnow+uSnowP+uRime>.001){ ${at} ${cover}
            ${glass ? '' : `float tone=${moving ? '.95' : plane ? '.88+.16*snN(sP.xz*17.)' : '.86+.14*snN(sP.xz*.5)'}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92)*tone,sC*.97);`}
            roughnessFactor=mix(roughnessFactor,.80,sC); metalnessFactor*=1.-sC; }\n`)
        .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
          ${plane ? '#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(clearcoatNormal+wV*(1.-sC));\n#endif' : ''}`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
          material.clearcoat*=1.-sC;
          #endif
          #ifdef USE_SHEEN
          material.sheenColor*=(1.-sC)${plane ? '*(1.-.75*wS)' : ''};
          #endif`);
    };
    m.needsUpdate = true;
  };
  visit(root);
}
