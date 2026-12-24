import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { BOUNCE_GLSL, LIGHT } from './light.js';

const DOME = 1024, STRIPS = 32, MOVERS = 16, GLOWS = 20, REACH = 340;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

/** Finds a direction on the cloud picture: the whole sky as a disc, equal area everywhere. */
export const DOME_GLSL = 'uniform sampler2D tDome; vec4 dome(vec3 d){ return texture2D(tDome,d.xz/sqrt(1.+max(d.y,0.))*.5+.5); }';

/**
 * What the camera sees in Street Play, beyond the plain render: air you can see light in, clouds kept as a picture and repainted a
 * strip at a time, and every frame blended with the ones before it so edges, leaves and reflections settle.
 */
export function createCinema({ renderer, mk, pass, HF, V, RAY, main, full, clouds, F, TONE, far }) {
  // ------------------------------------------------ clouds
  const sky = new THREE.WebGLRenderTarget(DOME, DOME, HF), cloudMat = clouds('#define DOME\n', { blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, transparent: true }); let strip = 0, hour = null, passes = 0;
  const paintSky = (n) => { const auto = renderer.autoClear; renderer.autoClear = false; sky.scissorTest = true; for (let i = 0; i < n; i++) { const s = (strip * 13) % STRIPS, h = DOME / STRIPS; sky.scissor.set(0, s * h, DOME, h); cloudMat.blendAlpha = passes ? 0.30 : 1; cloudMat.uniforms.uTurn.value = passes % 61; pass(cloudMat, sky); if (++strip >= STRIPS) { strip = 0; passes++; } } renderer.autoClear = auto; };

  // ------------------------------------------------ air
  // Moist air near the ground. Sun reaches it only between the buildings and trees, so beams show; after dark every lamp wears a glow.
  const air = new THREE.WebGLRenderTarget(4, 4, HF), airU = { ...U, ...V, tBounce: LIGHT.tBounce, uFrame: LIGHT.uFrame, tSunMap: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSunE: { value: new THREE.Color() }, uMist: { value: 0.0014 }, uRev: { value: renderer.capabilities.reversedDepthBuffer ? 1 : -1 }, uGlowAt: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) }, uGlowHue: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) }, uGlows: { value: 0 } };
  const airMat = mk(RAY + BOUNCE_GLSL + /* glsl */`precision highp sampler2DShadow; uniform sampler2DShadow tSunMap; uniform mat4 uSunM; uniform vec3 uSunE,uSun; uniform float uMist,uFrame,uRev,uNight; uniform vec4 uGlowAt[${GLOWS}]; uniform vec3 uGlowHue[${GLOWS}]; uniform int uGlows;
    float sunny(vec3 p){ vec3 s=(uSunM*vec4(p,1.)).xyz; if(abs(s.x-5./6.)>.164||abs(s.y-.5)>.49||s.z<0.||s.z>1.) return 1.; return texture(tSunMap,vec3(s.xy,s.z+uRev*.0004)); }
    void main(){
      vec3 d=rayDir(vUv); float len=min(rayLen(vUv,texture2D(tDepth,vUv).r),${REACH}.), j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588238,vec2(.06711056,.00583715)))), mu=dot(d,uSun);
      float g=.70, hg=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5), phase=hg*.72+.0795775*.28*(1.+mu*mu)*.75; vec3 c=vec3(0.); float tr=1., t0=0.;
      for(int i=0;i<16;i++){ float a=(float(i)+1.)/16., t1=len*(a*.30+a*a*.70), dt=t1-t0, t=t0+dt*j; t0=t1; vec3 p=uEye+d*t; float s=uMist*exp(-max(p.y-1.,0.)/34.); vec2 uv=(p.xz+vec2(940.,440.))/vec2(560.,580.); float l=clamp(log2(1.+max(p.y,0.)/1.5)*1.1,0.,8.)+.5;
        vec3 around=(bounceFace(uv,l,2.).rgb+bounceFace(uv,l,3.).rgb)*.159155; float e=exp(-s*dt); c+=tr*(1.-e)*(uSunE*phase*sunny(p)+around); tr*=e; }
      if(uNight>.02) for(int i=0;i<${GLOWS};i++){ if(i>=uGlows) break; vec3 q=uEye-uGlowAt[i].xyz; float b=dot(d,q), h=sqrt(max(dot(q,q)-b*b,.012)); c+=uGlowHue[i]*uGlowAt[i].w*uNight*(uMist+.0009)*(atan((len+b)/h)-atan(b/h))/h; }
      gl_FragColor=vec4(c,tr); }`, airU);

  // ------------------------------------------------ settling
  const shots = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); let on = 0, frame = 0, cut = true;
  const vp = new THREE.Matrix4(), vpWas = new THREE.Matrix4(), T = { ...V, tCur: { value: full.texture }, tWas: { value: null }, uVP: { value: vp }, uVPWas: { value: vpWas }, uPx: { value: new THREE.Vector2() }, uPi: { value: new THREE.Vector2() }, uJ: { value: new THREE.Vector2() }, uUp: { value: 1 }, uKeep: { value: 0.9 }, uN: { value: 0 }, uAt: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, uWas: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, uTurn: { value: Array.from({ length: MOVERS }, () => new THREE.Vector4()) }, uBig: { value: Array.from({ length: MOVERS }, () => new THREE.Vector3()) } };
  const settleMat = mk(RAY + /* glsl */`uniform sampler2D tCur,tWas; uniform mat4 uVP,uVPWas; uniform vec2 uPx,uPi,uJ; uniform float uKeep,uUp; uniform int uN; uniform vec4 uAt[${MOVERS}],uWas[${MOVERS}],uTurn[${MOVERS}]; uniform vec3 uBig[${MOVERS}];
    vec3 squash(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 open(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.0015); }
    vec3 toY(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25))); } vec3 toC(vec3 y){ return vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z); }
    vec3 now(vec2 q){ return toY(squash(min(texture2D(tCur,q).rgb,vec3(400.)))); }
    vec3 before(vec2 q){ vec2 s=q/uPx, c=floor(s-.5)+.5, f=s-c, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2; vec2 a=(c-1.)*uPx, b=(c+w2/w12)*uPx, e=(c+2.)*uPx;
      vec3 r=textureLod(tWas,vec2(b.x,a.y),0.).rgb*w12.x*w0.y+textureLod(tWas,vec2(a.x,b.y),0.).rgb*w0.x*w12.y+textureLod(tWas,b,0.).rgb*w12.x*w12.y+textureLod(tWas,vec2(e.x,b.y),0.).rgb*w3.x*w12.y+textureLod(tWas,vec2(b.x,e.y),0.).rgb*w12.x*w3.y;
      return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.); }
    void main(){
      // the frame just drawn is often smaller than the picture. Take its sample nearest this pixel, and trust it more the nearer it fell; sixteen different nudges fill in the rest
      vec2 g=vUv/uPi-uJ, i0=floor(g)+.5, o0=(g-i0)*uUp, u=vUv, u0=vUv; float fit=1.; if(uUp>1.02){ u=g*uPi; u0=i0*uPi; fit=exp(-dot(o0,o0)*2.2)*(1.+1.6*(uUp-1.)); }
      vec2 at=u; float d=texture2D(tDepth,u).r; for(int i=0;i<4;i++){ vec2 q=u+(vec2(i&1,i>>1)*2.-1.)*uPi; float e=texture2D(tDepth,q).r; if(NEARER(e,d)){ d=e; at=q; } } // an edge moves with whatever is in front
      float away=min(rayLen(at,d),20000.), own=0., age=0.; vec3 w=uEye+rayDir(at)*away, p=w;
      if(away<116.) for(int i=0;i<${MOVERS};i++){ if(i>=uN) break; vec3 r=w-uAt[i].xyz; vec4 k=uTurn[i]; vec3 l=vec3(r.x*k.x-r.z*k.y,r.y,r.x*k.y+r.z*k.x); if(abs(l.x)<uBig[i].x&&abs(l.z)<uBig[i].z&&l.y>.03&&l.y<uBig[i].y){ p=uWas[i].xyz+vec3(l.x*k.z+l.z*k.w,l.y,l.z*k.z-l.x*k.w); own=1.; break; } }
      vec4 a=uVP*vec4(w,1.), b=uVPWas*vec4(p,1.); vec2 v=(a.xy/a.w-b.xy/b.w)*.5, h=vUv-v; vec3 c=now(u0), m=c, s=c*c;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) if(x!=0||y!=0){ vec3 q=now(u0+vec2(x,y)*uPi); m+=q; s+=q*q; } m/=9.; s=sqrt(max(s/9.-m*m,0.));
      // age, kept in alpha: for how many frames the same thing has stood still here. After a moment each new frame only adds itself to a longer and longer average, or window frames thinner than a pixel flicker as the nudges hit and miss them
      float k=uKeep; if(b.w<=0.||any(greaterThan(abs(h-.5),vec2(.5)))) k=0.;
      if(k>0.){ float px=length(v/uPx); if(own<.5) age=textureLod(tWas,h,0.).a*(1.-smoothstep(.02,.25,px)); float gate=mix(1.25,2.5,clamp((age-24.)/16.,0.,1.));
        vec3 o=toY(squash(before(h))), e=o-m, q=abs(e)/(s+.0012); float far=max(q.x,max(q.y,q.z)); if(far>gate) o=m+e*gate/far; age*=1.-smoothstep(4.,8.,far); // too far off to be the nudge: something changed, so start over
        k=1.-1./(1./(1.-k*mix(1.,.94,clamp(px*.25,0.,1.)))+max(age-24.,0.)); c=mix(c,o,1.-(1.-k)*fit); } else if(uUp>1.02) c=now(u);
      gl_FragColor=vec4(open(max(toC(c),0.)),min(age+1.,64.)); }`.replace('NEARER(e,d)', renderer.capabilities.reversedDepthBuffer ? 'e>d' : 'e<d'), T);
  // ------------------------------------------------ focus
  // For the portrait on the character screen: whatever lies behind whoever is standing there softens, though at night only just: the skyline is half the picture then.
  const melted = new THREE.WebGLRenderTarget(4, 4, HF), D = { ...V, tA: { value: null }, uPx: T.uPx, uFocus: { value: 4 }, uWide: { value: 12 } }, focusMat = mk(RAY + /* glsl */`uniform sampler2D tA; uniform vec2 uPx; uniform float uFocus,uWide;
    float blur(vec2 q){ return clamp((1.-uFocus/min(rayLen(q,texture2D(tDepth,q).r),3000.))*1.3-.14,-.2,1.)*uWide; } // in pixels; sharp for a little way behind the subject
    void main(){ float c=blur(vUv), w=1.; vec3 s=texture2D(tA,vUv).rgb; for(int i=0;i<44;i++){ float r=sqrt((float(i)+.5)/44.)*uWide, a=float(i)*2.3999632; vec2 q=vUv+vec2(cos(a),sin(a))*r*uPx; float b=blur(q); if(b>c) b=clamp(b,0.,max(c,0.)*2.); vec3 v=min(texture2D(tA,q).rgb,vec3(40.)); float k=smoothstep(r-1.5,r+1.5,abs(b))*(1.+.35*min(max(v.r,max(v.g,v.b)),8.)); s+=v*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, D);
  // ------------------------------------------------ the print
  // Exposure follows the eye, then opens up shaded corners and holds back bright ones the way a good camera does, before film and lens have their say.
  const G = { ...F, uLook: { value: new THREE.Vector4(1, 1, 1, 1) }, uCool: { value: new THREE.Vector3(1, 1, 1) }, uWarm: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: 0.30 }, uGlare: { value: 0.055 }, uMeter: { value: 0.16 } };
  const printMat = mk(NOISE_GLSL + TONE + /* glsl */`uniform sampler2D tA,tBloom,tRay,tEye,tNearA,tNearB; uniform vec3 uSunS,uGlow,uCool,uWarm; uniform vec2 uRes,uPx; uniform vec4 uLook; uniform float uTime,uFlash,uSpeed,uLift,uGlare,uMeter; varying vec2 vUv;
    float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); } vec3 tame(vec3 c){ return c/(1.+lum(c)); }
    float local(sampler2D t,vec2 p,float s){ vec2 o=s*uPx*.5; return lum(texture2D(t,p+o).rgb+texture2D(t,p-o).rgb+texture2D(t,p+vec2(o.x,-o.y)).rgb+texture2D(t,p+vec2(-o.x,o.y)).rgb)*.25; }
    void main(){
      vec2 q=vUv-.5; float r2=dot(q*vec2(uRes.x/uRes.y,1.),q*vec2(uRes.x/uRes.y,1.)); vec2 f=q*r2*.0032; vec3 c;
      if(uSpeed>.01){ c=vec3(0.); vec2 o=q*uSpeed*.055*smoothstep(.05,.55,r2); float j=hash21(gl_FragCoord.xy+fract(uTime)*61.); for(int i=0;i<8;i++) c+=textureLod(tA,vUv-o*(float(i)+j)/8.,0.).rgb; c/=8.; }
      else c=vec3(textureLod(tA,vUv-f,0.).r,textureLod(tA,vUv,0.).g,textureLod(tA,vUv+f,0.).b);
      { vec3 n=tame(textureLod(tA,vUv+vec2(0.,uPx.y),0.).rgb), s=tame(textureLod(tA,vUv-vec2(0.,uPx.y),0.).rgb), e=tame(textureLod(tA,vUv+vec2(uPx.x,0.),0.).rgb), w=tame(textureLod(tA,vUv-vec2(uPx.x,0.),0.).rgb), t=tame(c), lo=min(t,min(min(n,s),min(e,w))), hi=max(t,max(max(n,s),max(e,w)));
        float a=sqrt(clamp(min(lum(lo),1.-lum(hi))/max(lum(hi),1e-3),0.,1.))*-uLook.w*.2; t=clamp((t+(n+s+e+w)*a)/(1.+4.*a),lo*.6,hi*1.25+.004); c=t/max(1.-lum(t),.004); } // sharpen what settling softened, most where there is contrast to spare
      float avg=max(textureLod(tEye,vec2(.5),0.).r,.002), near=max(local(tNearA,vUv,32.)*.55+local(tNearB,vUv,64.)*.45,.0005);
      vec3 b=texture2D(tBloom,vUv).rgb*.2; c=mix(c,b,uGlare);
      if(uSunS.z>.01){ vec3 g=vec3(0.); vec2 s=uSunS.xy-.5; for(int i=0;i<4;i++){ float k=float(i); vec2 p=.5-s*(.38+.42*k)-(q)*(.10*k-.12); vec3 h=max(textureLod(tRay,clamp(p+q*(1.6-.5*k),0.,1.),0.).rgb-avg*14.,0.); g+=min(h,vec3(avg*30.))*(k<.5?vec3(1.,.7,.4):k<1.5?vec3(.5,.9,.7):k<2.5?vec3(.4,.6,1.):vec3(1.,.5,.7))*smoothstep(.7,.1,length(p-.5)); } c+=g*.010*uSunS.z; }
      c*=uMeter/avg*pow(clamp(near/avg,.04,24.),-uLift); c*=1.-.30*smoothstep(.12,1.05,r2);
      float l=lum(c); c=mix(vec3(l),c,uLook.y); c*=mix(uCool,uWarm,smoothstep(.02,.40,l)); c=aces(c*1.75*uLook.x);
      c=enc(c); vec3 k=c*c*(3.-2.*c); c=mix(c,k,uLook.z); c+=(hash21(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.014*(1.-.6*lum(c)); gl_FragColor=vec4(mix(c,vec3(1.),uFlash),1.); }`, G);
  const copyMat = mk('uniform sampler2D tA; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tA,vUv).rgb,1.); }', { tA: { value: null } });

  let W = 4, H = 4; const list = new Map(), eye = new THREE.Vector3(), eyeWas = new THREE.Vector3();
  return {
    sky, air, shots, get picture() { return shots[on]; }, uniforms: { tDome: { value: sky.texture }, tAir: { value: air.texture } },
    /** w, h: the finished picture. a, b: the frame it is built from, the same size or smaller. */
    resize(w, h, a, b) { W = a; H = b; air.setSize(Math.max(2, a >> 1), Math.max(2, b >> 1)); if (shots[0].width !== w || shots[0].height !== h) { shots.forEach((s) => s.setSize(w, h)); cut = true; } T.uPx.value.set(1 / w, 1 / h); T.uPi.value.set(1 / a, 1 / b); T.uUp.value = w / a; },
    /** Start again from this frame, after a cut to somewhere else. */
    cut() { cut = true; },
    /** Nudge the camera by part of a pixel, a different part each frame. */
    aim(camera) { camera.updateMatrixWorld(); vpWas.copy(vp); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const [x, y] = JITTER[frame % 16], e = camera.projectionMatrix.elements; T.uJ.value.set(x, y); e[8] += (x * 2) / W; e[9] += (y * 2) / H; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); LIGHT.tPast.value = shots[on].texture; LIGHT.tPastFar.value = far.texture; LIGHT.uPastVP.value.copy(vpWas); LIGHT.uPastEye.value.copy(eyeWas); eyeWas.setFromMatrixPosition(camera.matrixWorld); },
    /** Things that move by themselves: { id, x, y, z, yaw, half: [x, height, z] }, nearest first. */
    movers(items) { let n = 0; for (const o of items) { if (n >= MOVERS) break; const was = list.get(o.id) || o, k = n++; T.uAt.value[k].set(o.x, o.y, o.z, 0); T.uWas.value[k].set(was.x, was.y, was.z, 0); T.uTurn.value[k].set(Math.cos(o.yaw), Math.sin(o.yaw), Math.cos(was.yaw), Math.sin(was.yaw)); T.uBig.value[k].set(...o.half); } T.uN.value = n; list.clear(); for (const o of items) list.set(o.id, { x: o.x, y: o.y, z: o.z, yaw: o.yaw }); },
    /** The lamps whose glow shows in the air: nearest first. */
    glows(lamps, camera) { eye.setFromMatrixPosition(camera.matrixWorld); const l = lamps.map((q) => ({ q, d: Math.hypot(q[0] - eye.x, q[2] - eye.z) })).sort((a, b) => a.d - b.d).slice(0, GLOWS); l.forEach(({ q, d }, i) => { airU.uGlowAt.value[i].set(q[0], q[1] + q[4], q[2], (q[6] ?? 1) * 9 * Math.max(0, 1 - d / 150)); const c = glowHue.set(q[5] || '#ffc98c'); airU.uGlowHue.value[i].set(c.r, c.g, c.b); }); airU.uGlows.value = l.length; },
    /** Clouds and air, before the scene is put together. */
    before(sun, preset) { if (hour !== preset) { hour = preset; passes = strip = 0; paintSky(STRIPS); } else paintSky(1); airU.uMist.value = (preset.mist ?? 0.0014) * (1 + U.uOver.value); airU.tSunMap.value = sun.shadow.map.depthTexture; airU.uSunM.value.copy(sun.shadow._matrices[2]); airU.uSunE.value.copy(sun.color).multiplyScalar(sun.intensity); pass(airMat, air); },
    /** Blend the finished frame with its past. Returns the target that holds the result. */
    settle() { T.tCur.value = full.texture; T.tWas.value = shots[on].texture; T.uKeep.value = cut ? 0 : 0.91; pass(settleMat, shots[1 - on]); on = 1 - on; cut = false; frame++; return shots[on]; },
    /** Bright sun or lamps glow, everything else stays put. look: { meter, gain, colour, contrast, sharp, cool, warm, lift, glare }. */
    finish(look) { G.tEye.value = F.tEye.value; G.uLook.value.set(look.gain ?? 1, look.colour ?? 1, look.contrast ?? 0.2, look.sharp ?? 0.6); G.uCool.value.set(...(look.cool || [1, 1, 1])); G.uWarm.value.set(...(look.warm || [1, 1, 1])); G.uLift.value = look.lift ?? 0.3; G.uGlare.value = look.glare ?? 0.055; G.uMeter.value = look.meter ?? 0.16; pass(printMat, null); },
    /** The picture with everything but the given distance, in metres, out of focus. */
    focus(from, metres) { if (melted.width !== from.width || melted.height !== from.height) melted.setSize(from.width, from.height); D.tA.value = from.texture; D.uFocus.value = metres; D.uWide.value = from.height * 0.006 * (1 - 0.6 * U.uNight.value); pass(focusMat, melted); return melted; },
    copy(from, to) { copyMat.uniforms.tA.value = from.texture; pass(copyMat, to); },
  };
}
const glowHue = new THREE.Color();
