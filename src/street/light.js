import * as THREE from 'three';
import { U, NOISE_GLSL, SKY_GLSL } from '../env.js';
import { field } from '../world.js';
import { AREA, DECK, KERB, ROAD } from './map.js';

// Light in a street arrives from everywhere: straight from the sun, from the strip of sky between the towers, off sunlit walls and
// paving, and after dark from lamps and shop windows. This keeps a picture of all of it, five metres apart and nine storeys of
// heights deep, and refreshes it a slice at a time by sending rays through a height map of the quarter.
const STEP = 5, GX = AREA.w / STEP, GZ = AREA.h / STEP, LEVELS = 9, SLICES = LEVELS * 6, RAYS = 26;
const RIM = 320, TEXEL = 2, HX = AREA.x - RIM, HZ = AREA.z - RIM, HW = AREA.w + RIM * 2, HH = AREA.h + RIM * 2;
const f = (v) => Number(v).toFixed(3);

/** Shared by every lit material in the street. */
const GLINTS = 6;
export const LIGHT = { uStreet: { value: 0 }, tBounce: { value: null }, tSunRaw: { value: null }, tLampMap: { value: null }, uFrame: { value: 0 }, uNight: U.uNight, uLampAt: { value: Array.from({ length: GLINTS }, () => new THREE.Vector4()) }, uLampHue: { value: Array.from({ length: GLINTS }, () => new THREE.Vector3()) },
  // the frame before this one, for wet ground to find its reflections in
  tPast: { value: null }, tPastFar: { value: null }, uPastVP: { value: new THREE.Matrix4() }, uPastEye: { value: new THREE.Vector3() }, uDamp: { value: 0 } };

export const BOUNCE_GLSL = /* glsl */`
  precision highp sampler3D; uniform sampler3D tBounce;
  vec4 bounceFace(vec2 uv,float l,float s){ return texture(tBounce,vec3(uv,(s*${LEVELS}.+l)/${SLICES}.)); }
  /** Light falling on a surface at p that faces n. a: how much of what it faces is open sky. */
  vec4 bounce(vec3 p,vec3 n){ vec2 uv=(p.xz-vec2(${f(AREA.x)},${f(AREA.z)}))/vec2(${f(AREA.w)},${f(AREA.h)}); float l=clamp(log2(1.+max(p.y,0.)/1.5)*1.1,0.,${LEVELS - 1}.)+.5; vec3 s=n*n;
    return bounceFace(uv,l,n.x<0.?1.:0.)*s.x+bounceFace(uv,l,n.y<0.?3.:2.)*s.y+bounceFace(uv,l,n.z<0.?5.:4.)*s.z; }`;

const lit = new WeakSet();
/** Hand a material over to the street's own light. mirrors already reflect a picture of their surroundings and keep it. In flight it behaves as before. */
export function relight(root, mirrors) { // a material that is only partly mirror says so itself, through slMirror
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !lit.has(m)) { lit.add(m); wrap(m, mirrors?.has(m)); } });
}
function wrap(m, mirror) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key}|street light ${+!!mirror}`;
  m.onBeforeCompile = function (s, r) {
    was.call(this, s, r); Object.assign(s.uniforms, LIGHT); const coated = m.isMeshPhysicalMaterial && m.clearcoat > 0, own = s.fragmentShader.includes('OWN_MIRROR'), wet = s.fragmentShader.includes('OWN_GLIMPSE'); // lamps are part of the picture already; the nearest few only add their highlights
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define STREET_SUN\n#include <common>\nuniform float uStreet; uniform vec4 uLampAt[${GLINTS}]; uniform vec3 uLampHue[${GLINTS}]; ${s.fragmentShader.includes('uniform float uNight') || /uniform float [^;]*\buNight\b/.test(s.fragmentShader) ? '' : 'uniform float uNight;'} ${BOUNCE_GLSL}`).replace('#include <lights_fragment_maps>', /* glsl */`
      vec3 slP=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz, slN=(vec4(geometryNormal,0.)*viewMatrix).xyz; bool slOn=uStreet>.5;
      #if defined( RE_Direct )
        if(slOn&&uNight>.02){ vec3 soft=reflectedLight.directDiffuse; for(int i=0;i<${GLINTS};i++){ vec3 v=uLampAt[i].xyz-slP; float d=dot(v,v); if(uLampAt[i].w<=0.||d>900.) continue; float l=sqrt(d); v/=l; directLight.direction=(viewMatrix*vec4(v,0.)).xyz; directLight.color=uLampHue[i]*uLampAt[i].w*uNight*smoothstep(-.1,.4,v.y)/(d+3.)*smoothstep(30.,15.,l); directLight.visible=true; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } reflectedLight.directDiffuse=soft; }
      #endif
      vec4 slB=vec4(0.); if(slOn) slB=max(bounce(slP+slN*1.5,slN),0.);
      #if defined( RE_IndirectDiffuse )
        if(slOn) irradiance+=slB.rgb;
        #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
          else irradiance+=getIBLIrradiance(geometryNormal);
        #endif
      #endif
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        vec3 iblRadiance=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
        #ifdef USE_CLEARCOAT
          vec3 coatRadiance=getIBLRadiance(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness);
        #endif
        ${mirror && !own ? '' : /* glsl */`if(slOn${own ? '&&slMirror<.99' : ''}){ // most of the sky a surface would mirror is hidden behind the buildings opposite
          vec3 d=(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).xyz; vec4 w=material.roughness>.64${coated ? '&&material.clearcoat<.01' : ''}?slB:max(bounce(slP+slN*1.5+d*3.,d),0.); float open=smoothstep(.04,.80,w.a); vec3 near=w.rgb*.3183; iblRadiance=mix(near,iblRadiance,${own ? 'max(open,slMirror)' : 'open'});
          #ifdef USE_CLEARCOAT
            coatRadiance=mix(near,coatRadiance,open);
          #endif
        }`}
        ${wet ? 'if(slOn&&material.roughness<.5) iblRadiance=glimpse(iblRadiance,slP,(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).xyz,material.roughness);' : ''}
        radiance+=iblRadiance;
        #ifdef USE_CLEARCOAT
          clearcoatRadiance+=coatRadiance;
        #endif
      #endif`).replace('#include <opaque_fragment>', /* glsl */`#include <opaque_fragment>
      #ifdef OPAQUE // leave a note of how much of this is ambient, for contact shading to work on
        if(slOn){ const vec3 k=vec3(.3,.6,.1); gl_FragColor.a=clamp(dot(reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular,k)/max(dot(outgoingLight,k),1e-4),0.,1.); }
      #endif`);
  }; m.needsUpdate = true;
}

/** lamps: [x, ground, z, reach, height, colour?]. trees: { x, z, r } canopies. still(): run a callback with everything that moves hidden. */
export function createStreetLight({ renderer, scene, env, M, lamps, trees, still }) {
  // ------------------------------------------------ what stands where: roof, floor, foliage, paving
  const nx = HW / TEXEL, nz = HH / TEXEL, H = new Uint16Array(nx * nz * 4), half = THREE.DataUtils.toHalfFloat, leaf = new Float32Array(nx * nz);
  for (const t of trees) { const R = t.r + 1; for (let z = Math.floor((t.z - R - HZ) / TEXEL); z <= (t.z + R - HZ) / TEXEL; z++) for (let x = Math.floor((t.x - R - HX) / TEXEL); x <= (t.x + R - HX) / TEXEL; x++) { if (x < 0 || z < 0 || x >= nx || z >= nz) continue; const d = Math.hypot(HX + (x + 0.5) * TEXEL - t.x, HZ + (z + 0.5) * TEXEL - t.z), k = z * nx + x; leaf[k] = Math.min(1.4, leaf[k] + Math.max(0, 1 - (d / R) ** 2) * (t.k ?? 1)); } }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const X = HX + (x + 0.5) * TEXEL, Z = HZ + (z + 0.5) * TEXEL, k = (z * nx + x) * 4, near = M.within(X, Z); let roof = 0, floor = 0, cover = 0.24;
    if (near) { for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) if (M.at(M.bld, X + a, Z + b) < 0) roof = Math.max(roof, M.at(M.roof, X + a, Z + b)); const dry = M.at(M.shore, X, Z) > 0 || M.at(M.lift, X, Z) > 0; floor = !dry ? 0 : M.at(M.lift, X, Z) > 0 ? DECK : M.at(M.road, X, Z) < 0 ? ROAD : KERB; cover = !dry ? 0 : M.at(M.road, X, Z) < 0 ? 0.095 : 0.29; }
    else { roof = field.top(X, Z); if (!field.isLand(X, Z)) cover = 0; }
    H[k] = half(roof); H[k + 1] = half(floor); H[k + 2] = half(leaf[z * nx + x]); H[k + 3] = half(cover);
  }
  const tH = new THREE.DataTexture(H, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); tH.minFilter = tH.magFilter = THREE.NearestFilter; tH.needsUpdate = true;

  // ------------------------------------------------ pools of lamplight on the ground, worked out once
  const W = AREA.w, D = AREA.h, pool = new Float32Array(W * D * 3), N = lamps.length, L = new Float32Array(Math.max(1, N) * 8), hue = new THREE.Color();
  lamps.forEach(([x, y, z, reach, h, c = '#ffc98c', power = 1], i) => {
    hue.set(c); L.set([x, y + h, z, reach], i * 8); L.set([hue.r, hue.g, hue.b, power], i * 8 + 4); const R = reach * 2.6;
    for (let b = Math.max(0, Math.floor(z - R - AREA.z)); b < Math.min(D, z + R - AREA.z); b++) for (let a = Math.max(0, Math.floor(x - R - AREA.x)); a < Math.min(W, x + R - AREA.x); a++) { const d = Math.hypot(AREA.x + a + 0.5 - x, AREA.z + b + 0.5 - z) / reach, e = (power * 2.6 * Math.max(0, 1 - (d / 2.6) ** 2) ** 2) / (1 + d * d * 1.6) ** 1.5, k = (b * W + a) * 3; pool[k] += hue.r * e; pool[k + 1] += hue.g * e; pool[k + 2] += hue.b * e; }
  });
  const P = new Uint16Array(W * D * 4); for (let i = 0; i < W * D; i++) { for (let c = 0; c < 3; c++) P[i * 4 + c] = half(pool[i * 3 + c]); P[i * 4 + 3] = half(1); }
  const tP = new THREE.DataTexture(P, W, D, THREE.RGBAFormat, THREE.HalfFloatType); tP.minFilter = tP.magFilter = THREE.LinearFilter; tP.needsUpdate = true; LIGHT.tLampMap.value = tP;
  const tL = new THREE.DataTexture(L, 2, Math.max(1, N), THREE.RGBAFormat, THREE.FloatType); tL.minFilter = tL.magFilter = THREE.NearestFilter; tL.needsUpdate = true;

  // ------------------------------------------------ the picture itself: one is read while the next is drawn
  const vol = [0, 1].map(() => { const t = new THREE.WebGL3DRenderTarget(GX, GZ, SLICES, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; return t; });
  const sun = env.sun, u = { ...U, tH: { value: tH }, tBounce: { value: vol[0].texture }, tSunMap: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSunE: { value: new THREE.Color() }, tLamps: { value: tL }, tLampMap: LIGHT.tLampMap, uLevel: { value: 0 }, uFace: { value: 0 }, uSeed: { value: 0 }, uBlend: { value: 1 }, uRev: { value: renderer.capabilities.reversedDepthBuffer ? 1 : -1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: /* glsl */`
    ${NOISE_GLSL}${SKY_GLSL}${BOUNCE_GLSL} precision highp sampler2DShadow;
    uniform sampler2D tH,tLamps,tLampMap; uniform sampler2DShadow tSunMap; uniform mat4 uSunM; uniform vec3 uSunE; uniform float uLevel,uFace,uSeed,uBlend,uRev;
    vec4 H(vec2 p){ return texture2D(tH,(p-vec2(${f(HX)},${f(HZ)}))/vec2(${f(HW)},${f(HH)})); }
    float sunny(vec3 p){ vec3 s=(uSunM*vec4(p,1.)).xyz; if(abs(s.x-5./6.)>.164||abs(s.y-.5)>.49||s.z<0.||s.z>1.) return 1.; return texture(tSunMap,vec3(s.xy,s.z+uRev*.0006)); }
    vec3 arriving(vec3 p,vec3 n){ float c=dot(n,uSun); vec3 e=max(bounce(p+n*1.4,n).rgb,0.); if(c>.01) e+=uSunE*c*sunny(p+n*1.1); return e; }
    vec3 ground(vec3 p,float cover,vec3 d){ if(cover<.02) return skyBase(vec3(d.x,abs(d.y),d.z))*(.03+.75*pow(1.-clamp(abs(d.y),0.,1.),5.))+uSunE*.004; vec3 e=arriving(p,vec3(0.,1.,0.)); vec2 q=(p.xz-vec2(${f(AREA.x)},${f(AREA.z)}))/vec2(${f(AREA.w)},${f(AREA.h)}); if(all(lessThan(abs(q-.5),vec2(.5)))) e+=texture2D(tLampMap,q).rgb*uNight; return e*cover*vec3(1.,.95,.87)*.3183; }
    // shop windows and lit offices after dark; stone and glass by day
    vec3 wall(vec3 p,vec3 n,float roof){ vec2 b=floor(vec2(dot(p.xz,vec2(n.z,-n.x))/7.,p.y/4.)); float k=hash21(b+floor(roof)); vec3 c=mix(vec3(.38,.35,.30),vec3(.15,.17,.18),step(60.,roof)*step(8.,p.y)); vec3 glow=p.y<4.8?mix(vec3(1.,.70,.40),vec3(.80,.88,1.),step(.72,k))*(.25+.95*k):vec3(1.,.74,.46)*.20*step(.55,k); return arriving(p,n)*c*.3183+glow*uNight; }
    vec3 lampsAt(vec3 p,vec3 n){ vec3 e=vec3(0.); if(uNight<.02) return e; for(int i=0;i<${N};i++){ vec4 a=texelFetch(tLamps,ivec2(0,i),0); vec3 v=a.xyz-p; float d=dot(v,v); if(d>900.) continue; vec4 c=texelFetch(tLamps,ivec2(1,i),0); float l=sqrt(d); v/=l; e+=c.rgb*c.a*a.w*a.w*1.35*max(dot(v,n),0.)*smoothstep(-.15,.35,v.y)/(d+4.)*smoothstep(30.,18.,l); } return e*uNight; }
    void main(){
      vec2 cell=floor(gl_FragCoord.xy); vec3 p=vec3(${f(AREA.x)}+(cell.x+.5)*${STEP}.,(exp2(uLevel/1.1)-1.)*1.5,${f(AREA.z)}+(cell.y+.5)*${STEP}.); vec4 h=H(p.xz); p.y=max(p.y,h.g+.4);
      if(h.r>p.y){ float best=99.; vec3 q=p; for(int i=0;i<24;i++){ float r=i<8?2.6:i<16?5.4:8.6; if(r>=best) break; float a=float(i)*.7853982+(i>15?.39:0.); vec2 o=vec2(cos(a),sin(a))*r; vec4 g=H(p.xz+o); if(g.r<p.y){ best=r; q=vec3(p.x+o.x,max(p.y,g.g+.4),p.z+o.y); } } if(best>90.){ gl_FragColor=vec4(0.); return; } p=q; } // inside a wall: look from just outside it
      vec3 n=uFace<.5?vec3(1,0,0):uFace<1.5?vec3(-1,0,0):uFace<2.5?vec3(0,1,0):uFace<3.5?vec3(0,-1,0):uFace<4.5?vec3(0,0,1):vec3(0,0,-1), T=abs(n.y)>.5?vec3(1,0,0):vec3(0,1,0), B=cross(n,T); vec4 sum=vec4(0.);
      float rot=hash21(cell+uSeed*17.31+uLevel*3.7)*6.2831853, off=hash21(cell*1.71+uSeed*7.13+uFace*5.1);
      for(int i=0;i<${RAYS};i++){
        float w=(float(i)+off)/${RAYS}., a=float(i)*2.399963+rot, r=sqrt(w); vec3 d=T*(r*cos(a))+B*(r*sin(a))+n*sqrt(max(1.-w,0.)), L=vec3(0.), last=p; float st=1.5, t=.5+st*hash21(cell+float(i)*3.17+uSeed*1.9), tr=1.; bool hit=false;
        for(int k=0;k<21;k++){
          vec3 q=p+d*t; vec4 g=H(q.xz);
          if(q.y<g.g){ vec3 e=p+d*min(t,max(p.y-g.g,0.)/max(-d.y,.001)); L+=tr*ground(vec3(e.x,g.g+.05,e.z),g.a,d); hit=true; break; }
          if(q.y<g.r){ vec3 m; if(d.y<0.&&last.y>g.r) m=vec3(0.,1.,0.); else { vec2 s=vec2(H(q.xz-vec2(2.2,0.)).r-H(q.xz+vec2(2.2,0.)).r,H(q.xz-vec2(0.,2.2)).r-H(q.xz+vec2(0.,2.2)).r)*-1.; m=dot(s,s)>4.?normalize(vec3(-s.x,0.,-s.y)):normalize(vec3(-d.x,0.,-d.z)+1e-5); if(dot(m,d)>0.) m=normalize(vec3(-d.x,0.,-d.z)+1e-5); } L+=tr*wall(last,m,g.r); hit=true; break; }
          if(g.b>0.&&q.y>3.&&q.y<10.){ float ab=1.-exp(-g.b*st*.30); L+=tr*ab*vec3(.050,.075,.022)*(uSunE*.30*max(uSun.y+.25,0.)+max(bounce(q,vec3(0.,1.,0.)).rgb,0.))*.3183; tr*=1.-ab; } // canopies soak up light and give a little back, greener
          last=q; t+=st; st=min(st*1.24,24.); if(q.y>290.) break;
        }
        if(!hit){ L+=tr*skyBase(d); sum.a+=tr; } sum.rgb+=min(L,vec3(60.));
      }
      sum/=${RAYS}.; sum.rgb=sum.rgb*3.14159265+lampsAt(p,n); vec4 old=texelFetch(tBounce,ivec3(cell,int(uFace*${LEVELS}.+uLevel+.5)),0); if(any(equal(floatBitsToUint(sum)&0x7f800000u,uvec4(0x7f800000u)))) sum=vec4(0.); if(any(equal(floatBitsToUint(old)&0x7f800000u,uvec4(0x7f800000u)))) old=sum; gl_FragColor=mix(old,sum,uBlend);
    }` });
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new THREE.Mesh(tri, mat), stage = new THREE.Scene(), cam = new THREE.OrthographicCamera(); quad.frustumCulled = false; stage.add(quad);

  // ------------------------------------------------ keeping it fresh
  let read = 0, slice = 0, sweeps = 0, seed = 1, mood = 0; const speck = new THREE.WebGLRenderTarget(1, 1), up = new THREE.PerspectiveCamera(1, 1, 0.1, 0.3); up.position.y = 2500; up.lookAt(0, 9000, 1); up.updateMatrixWorld();
  const draw = (n) => {
    const target = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; u.tSunMap.value = sun.shadow.map.depthTexture; u.uSunM.value.copy(sun.shadow._matrices[2]); u.uSunE.value.copy(sun.color).multiplyScalar(sun.intensity);
    for (let i = 0; i < n; i++) { u.uLevel.value = slice % LEVELS; u.uFace.value = Math.floor(slice / LEVELS); u.uSeed.value = seed % 97; u.uBlend.value = sweeps ? Math.max(sweeps < 14 ? 0.16 : 0.07, 1 / (sweeps + 1)) : 1; u.tBounce.value = vol[read].texture; renderer.setRenderTarget(vol[1 - read], slice); renderer.render(stage, cam); if (++slice >= SLICES) { slice = 0; seed++; sweeps++; read = 1 - read; LIGHT.tBounce.value = vol[read].texture; } }
    renderer.setRenderTarget(target); renderer.autoClear = auto;
  };
  /** Take the fixed shadow picture again, then the light it leads to. For a new hour, or when the street opens. */
  const retake = (sweep = 2) => { const s = sun.shadow, target = renderer.getRenderTarget(); still(() => { s.still = true; s.fence(false); const was = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = true; renderer.setRenderTarget(speck); renderer.render(scene, up); renderer.shadowMap.autoUpdate = was; s.still = false; s.fence(false); }); renderer.setRenderTarget(target); LIGHT.tSunRaw.value = s.map.texture; slice = sweeps = 0; draw(SLICES * sweep); };
  return {
    volume: vol, heights: { map: tH, box: [HX, HZ, HW, HH] }, get sweeps() { return sweeps; }, retake,
    open() { sun.shadow.setStreet(true, renderer.capabilities.maxTextureSize); LIGHT.uStreet.value = 1; retake(); },
    close() { sun.shadow.setStreet(false); LIGHT.uStreet.value = 0; },
    /** Keep settled light until the weather changes. Full detail keeps refining it. */
    update(eye, refine) {
      LIGHT.uFrame.value = (LIGHT.uFrame.value + 1) % 64;
      LIGHT.uDamp.value = env.preset.damp || 0;
      const now = U.uOver.value * 4 + Math.log2(1 + sun.intensity) + U.uZen.value.g;
      if (Math.abs(now - mood) > 0.05) { mood = now; sweeps = Math.min(sweeps, 5); }
      if (sweeps < 14) draw(3);
      else if (refine && LIGHT.uFrame.value % 2) draw(1);
      if (U.uNight.value < 0.02 || LIGHT.uFrame.value % 8 !== 1) return;
      const l = lamps.map((q) => ({ q, d: Math.hypot(q[0] - eye.x, q[2] - eye.z) })).sort((a, b) => a.d - b.d); for (let i = 0; i < GLINTS; i++) { const n = l[i], v = LIGHT.uLampAt.value[i]; if (!n) { v.w = 0; continue; } v.set(n.q[0], n.q[1] + n.q[4], n.q[2], (n.q[6] ?? 1) * n.q[3] ** 2 * 1.35 * Math.max(0, 1 - n.d / 70)); hue.set(n.q[5] || '#ffc98c'); LIGHT.uLampHue.value[i].set(hue.r, hue.g, hue.b); }
    },
    /** Read back the light on a surface at p facing n, for checks. */
    sample(x, y, z) { const l = Math.round(Math.min(8, Math.log2(1 + y / 1.5) * 1.1)), a = Math.floor((x - AREA.x) / STEP), b = Math.floor((z - AREA.z) / STEP), px = new Uint16Array(4), out = {}; for (let s = 0; s < 6; s++) { renderer.setRenderTarget(vol[read], s * LEVELS + l); const gl = renderer.getContext(), v = new Float32Array(4); gl.readPixels(a, b, 1, 1, gl.RGBA, gl.FLOAT, v); out[['+x', '-x', 'up', 'down', '+z', '-z'][s]] = [...v].map((q) => +q.toFixed(3)); } renderer.setRenderTarget(null); return out; },
  };
}
