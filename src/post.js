import * as THREE from 'three';
import { U, SKY_GLSL, NOISE_GLSL } from './env.js';
import { createLens } from './lens.js';
import { DOME_GLSL, createCinema } from './street/cinema.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** 64^3 tileable cloud noise: R = billowy Perlin-Worley shape, G = finer Worley erosion. */
function cloudNoise(n = 64) {
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const worley = (f) => {
    const P = new Float32Array(f * f * f * 3).map(() => r()), out = new Float32Array(n * n * n);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = (x / n) * f, Y = (y / n) * f, Z = (z / n) * f, cx = X | 0, cy = Y | 0, cz = Z | 0; let m = 9;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const k = ((((cz + a + f) % f) * f + ((cy + b + f) % f)) * f + ((cx + c + f) % f)) * 3, dx = cx + c + P[k] - X, dy = cy + b + P[k + 1] - Y, dz = cz + a + P[k + 2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
      } out[i] = 1 - Math.min(1, Math.sqrt(m));
    } return out;
  };
  const value = (f) => {
    const P = new Float32Array(f * f * f).map(() => r()), out = new Float32Array(n * n * n), e = (t) => t * t * (3 - 2 * t), g = (x, y, z) => P[((z % f) * f + (y % f)) * f + (x % f)];
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = (x / n) * f, Y = (y / n) * f, Z = (z / n) * f, a = X | 0, b = Y | 0, c = Z | 0, u = e(X - a), v = e(Y - b), w = e(Z - c), L = (p, q, t) => p + (q - p) * t;
      out[i] = L(L(L(g(a, b, c), g(a + 1, b, c), u), L(g(a, b + 1, c), g(a + 1, b + 1, c), u), v), L(L(g(a, b, c + 1), g(a + 1, b, c + 1), u), L(g(a, b + 1, c + 1), g(a + 1, b + 1, c + 1), u), v), w);
    } return out;
  };
  const w4 = worley(4), w8 = worley(8), w16 = worley(16), v4 = value(4), v8 = value(8), d = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) { const pn = v4[i] * 0.65 + v8[i] * 0.35, w = w4[i] * 0.6 + w8[i] * 0.4; d[i * 4] = 255 * Math.min(1, Math.max(0, pn * 0.45 + w * 0.62)); d[i * 4 + 1] = 255 * (w8[i] * 0.55 + w16[i] * 0.45); d[i * 4 + 2] = 255 * pn; d[i * 4 + 3] = 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

export function createPost(renderer, light = false) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry(), scene = new THREE.Scene();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
  const pass = (mat, rt) => { quad.material = mat; renderer.setRenderTarget(rt); renderer.render(scene, cam); };
  const mk = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rev = renderer.capabilities.reversedDepthBuffer ? 1 : 0;

  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
  const cloud = new THREE.WebGLRenderTarget(4, 4, HF), full = new THREE.WebGLRenderTarget(4, 4, HF), mips = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, HF)), ups = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, HF));
  const V = { tDepth: { value: main.depthTexture }, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uCloudOn: { value: 1 }, uFrame: { value: 0 } };
  const RAY = /* glsl */`
    uniform highp sampler2D tDepth; uniform mat4 uIP,uCW; uniform vec3 uEye; varying vec2 vUv;
    vec3 rayDir(vec2 uv){ vec4 v=uIP*vec4(uv*2.-1.,${rev ? '1.' : '-1.'},1.); return normalize((uCW*vec4(v.xyz/v.w,0.)).xyz); }
    float rayLen(vec2 uv,float d){ if(${rev ? 'd<=1e-7' : 'd>=.9999999'}) return 1e6; vec4 v=uIP*vec4(uv*2.-1.,${rev ? 'd' : 'd*2.-1.'},1.); return length(v.xyz/v.w); }`;

  const noise3 = cloudNoise(), aoA = new THREE.WebGLRenderTarget(4, 4, HF), aoB = new THREE.WebGLRenderTarget(4, 4, HF), eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...HF, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); let eye = 0, lastPreset = null;
  // screen-space ambient occlusion: creases, street canyons, tree bases, the cockpit rim
  const VP = `vec3 vp(vec2 uv,float d){ vec4 v=uIP*vec4(uv*2.-1.,${rev ? 'd' : 'd*2.-1.'},1.); return v.xyz/v.w; }`;
  const aoMat = mk(RAY + VP + /* glsl */`uniform vec2 uT,uJit; uniform float uProj; uniform vec3 uWide;
    void main(){ float d0=texture2D(tDepth,vUv).r; if(${rev ? 'd0<=1e-7' : 'd0>=.9999999'}){ gl_FragColor=vec4(1.,65504.,0.,1.); return; }
      vec3 p=vp(vUv,d0); float z=-p.z; if(z>7000.){ gl_FragColor=vec4(1.,min(length(p),65504.),0.,1.); return; }
      vec3 l=p-vp(vUv-vec2(uT.x,0.),texture2D(tDepth,vUv-vec2(uT.x,0.)).r),r=vp(vUv+vec2(uT.x,0.),texture2D(tDepth,vUv+vec2(uT.x,0.)).r)-p,b=p-vp(vUv-vec2(0.,uT.y),texture2D(tDepth,vUv-vec2(0.,uT.y)).r),t=vp(vUv+vec2(0.,uT.y),texture2D(tDepth,vUv+vec2(0.,uT.y)).r)-p;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      float R=clamp(z*uWide.x,uWide.y,uWide.z), px=clamp(R*uProj/z,3./900.,.11), a0=fract(52.9829189*fract(dot(gl_FragCoord.xy+uJit,vec2(.06711056,.00583715))))*6.2831, o=0.;
      for(int i=0;i<12;i++){ float f=(float(i)+.5)/12.,a=a0+float(i)*2.399963; vec2 q=vUv+vec2(cos(a),sin(a)*uT.y/uT.x)*px*sqrt(f)*vec2(1.,1.); vec3 v=vp(q,texture2D(tDepth,q).r)-p; float m=dot(v,v); o+=max(dot(v,n)-.012*z*.12-.02,0.)/sqrt(m+1e-4)*max(0.,1.-m/(R*R*2.2)); }
      float ao=clamp(1.-o/12.*2.7,0.,1.); gl_FragColor=vec4(mix(ao*ao*.4+ao*.6,1.,smoothstep(4000.,7000.,z)),length(p),0.,1.); }`, { ...V, uT: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uWide: { value: new THREE.Vector3(0.05, 0.55, 26) }, uProj: { value: 1 } });
  const aoBlur = mk('uniform sampler2D tA; uniform vec2 uT; varying vec2 vUv; void main(){ vec2 c=texture2D(tA,vUv).rg; float s=0.,w=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 q=texture2D(tA,vUv+(vec2(x,y)-.5)*uT).rg; float e=exp(-abs(q.g-c.g)/(c.g*.02+.25)); s+=q.r*e; w+=e; } gl_FragColor=vec4(s/max(w,1e-4),c.g,0.,1.); }', { tA: { value: aoA.texture }, uT: { value: new THREE.Vector2() } });
  // the camera's eye: slowly adapts to the average brightness in view
  const eyeMat = mk('uniform sampler2D tA,tB; uniform float uK; varying vec2 vUv; void main(){ float s=0.,w=0.; for(int y=0;y<8;y++) for(int x=0;x<12;x++){ vec2 p=(vec2(x,y)+.5)/vec2(12.,8.); float g=1.-.6*length(p-vec2(.5,.45)); vec3 c=texture2D(tA,p).rgb; s+=log(clamp(dot(c,vec3(.2126,.7152,.0722)),.004,3.5))*g; w+=g; } gl_FragColor=vec4(mix(texture2D(tB,vec2(.5)).r,exp(s/w),uK),0.,0.,1.); }', { tA: { value: full.texture }, tB: { value: null }, uK: { value: 1 } });

  const TONE = /* glsl */`
    vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
    vec3 grade(vec3 c){ c=aces(c*1.55); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.05); c=mix(c,c*c*(3.-2.*c),.12); return clamp(c,0.,1.); }
    vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); }`;
  const F = { tA: { value: full.texture }, tBloom: { value: ups[0].texture }, tRay: { value: mips[2].texture }, uShade: { value: new THREE.Vector3() }, uSunS: { value: new THREE.Vector3() }, uExp: { value: 1 }, uBloom: { value: 0.3 }, uTime: U.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uFlash: { value: 0 }, uSpeed: { value: 0 }, uFilm: { value: 0 }, uGlow: U.uGlow, tEye: { value: null }, uKey: { value: 0.2 }, uPx: { value: new THREE.Vector2() }, tNearA: { value: mips[4].texture }, tNearB: { value: mips[5].texture } };
  const CLOUDS = `precision highp sampler3D; uniform sampler3D tN; uniform float uTime,uCover,uTurn; uniform vec3 uCloudLit,uCloudDark,uHaze;` + SKY_GLSL + RAY + /* glsl */`
    const float B=880.,T=1560.;
    float dens(vec3 p,bool fine){
      float h=(p.y-B)/(T-B); if(h<0.||h>1.) return 0.; p.x+=uTime*5.;
      float cov=texture(tN,vec3(p.xz/11500.,.37)).b*.62+texture(tN,vec3(p.zx/4700.,.71)).b*.38; cov=smoothstep(.36-.36*uCover,.67-.34*uCover,cov);
      if(cov<.01) return 0.;
      float prof=smoothstep(0.,.10,h)*(1.-smoothstep(.25,1.,h/(.35+.75*cov)));
      float s=texture(tN,p/vec3(2300.,1500.,2300.)).r+.13*uCover; s=clamp((s*prof-(1.-cov*.70))/(cov*.70+.02),0.,1.);
      if(fine&&s>0.) s=clamp(s-(1.-texture(tN,p/520.).g)*.30*(1.-s*.7),0.,1.);
      return s;
    }
    void main(){
      #ifdef DOME
        vec2 o=vUv*2.-1.; float r2=dot(o,o); if(r2>1.03){ gl_FragColor=vec4(0.); return; } r2=min(r2,.9985); vec3 d=normalize(vec3(o*sqrt(2.-r2),1.-r2).xzy); float len=1e6;
      #else
        vec3 d=rayDir(vUv); float len=rayLen(vUv,texture2D(tDepth,vUv).r);
      #endif
      float a=(B-uEye.y)/d.y,b=(T-uEye.y)/d.y; float t0=max(min(a,b),0.),t1=min(max(a,b),min(len,30000.));
      if(uEye.y>B&&uEye.y<T) t0=0.;
      if(t1<=t0||abs(d.y)<.004&&(uEye.y<B||uEye.y>T)){ gl_FragColor=vec4(0.); return; }
      t1=min(t1,t0+7000.);
      const int N=34; float st=(t1-t0)/float(N); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uTurn*5.588238,vec2(.06711056,.00583715))));
      float mu=dot(d,uSun), ph=.62+1.9*pow(max(mu,0.),10.)+.35*pow(max(mu,0.),2.); vec3 col=vec3(0.); float tr=1.,dist=0.,wt=0.;
      for(int i=0;i<N;i++){
        float t=t0+(float(i)+j)*st; vec3 p=uEye+d*t; float s=dens(p,true);
        if(s>.003){
          float l=0.; if(uOver<.9) for(int k=1;k<=3;k++) l+=dens(p+uSun*70.*float(k)*float(k)*.7,false);
          float h=(p.y-B)/(T-B), sh=exp(-l*1.55), pw=1.-exp(-s*7.);
          vec3 c=uCloudLit*sh*ph*mix(.55,1.,pw)+uCloudDark*(.42+.75*h)+vec3(.70,.82,1.)*uBolt*(.25+2.6*pow(max(dot(d,uBoltDir),0.),9.))*(1.-.5*h);
          float al=1.-exp(-s*st*.0165); col+=tr*al*c; dist+=tr*al*t; wt+=tr*al; tr*=1.-al; if(tr<.02) break;
        }
      }
      if(wt>0.){ dist/=wt; vec3 f=1.-exp(-dist*uHaze*.55); col=mix(col,skyBase(normalize(vec3(d.x,max(d.y,.03),d.z)))*(1.-tr),f); float fade=1.-smoothstep(15000.,30000.,dist); col*=fade; tr=mix(1.,tr,fade); }
      gl_FragColor=vec4(col,1.-tr);
    }`;
  const clouds = (head = '', o = {}) => mk(head + CLOUDS, { ...U, ...V, tN: { value: noise3 }, uTurn: { value: 0 } }, o), cloudMat = clouds(), cine = createCinema({ renderer, mk, pass, HF, V, RAY, main, full, clouds, F, TONE, far: aoB });

  /** Puts the picture together: contact shading, haze and clouds. Street Play has its own clouds and lit air. */
  const resolve = (street) => mk(`precision highp sampler3D; ${street ? `${DOME_GLSL} uniform sampler2D tAir;` : ''} uniform sampler3D tN; uniform sampler2D tScene,tCloud,tAO; uniform float uCloudOn,uTime,uCover,uRain; uniform vec2 uCT; uniform vec3 uHaze;` + SKY_GLSL + RAY + /* glsl */`
    vec3 sane(vec3 v){ return any(equal(floatBitsToUint(v)&0x7f800000u,uvec3(0x7f800000u)))?vec3(0.):v; } // one broken pixel must never reach the frames that follow
    void main(){
      vec3 c=clamp(sane(texture2D(tScene,vUv).rgb),0.,200.); float dp=texture2D(tDepth,vUv).r, len=rayLen(vUv,dp); vec3 d=rayDir(vUv);
      if(len<9e5){
        vec3 wp=uEye+d*len;
        // contact shading, weaker where the pixel is already bright with direct sun
        float ao=0.,aw=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=vUv+vec2(x,y)*uCT; vec2 s=texture2D(tAO,q).rg; float e=exp(-abs(s.g-len)/(len*.03+.4))+1e-4; ao+=s.r*e; aw+=e; } ao/=aw;
        ${street ? 'c*=mix(1.,ao,clamp(texture2D(tScene,vUv).a,0.,1.)); // only the light that comes from all around' : 'float lum=dot(c,vec3(.3,.6,.1)); c*=mix(ao,1.,clamp(lum*.55-.12,0.,.55));'}
        // drifting cloud shadows
        if(uSun.y>.12&&uMoon<.5){ vec3 cp=wp+uSun*((1000.-wp.y)/uSun.y); cp.x+=uTime*5.; float cv=texture(tN,vec3(cp.xz/11500.,.37)).b*.62+texture(tN,vec3(cp.zx/4700.,.71)).b*.38; c*=1.-.42*(1.-uCover)*smoothstep(.50,.70,cv)*smoothstep(.12,.3,uSun.y)*smoothstep(35.,180.,len); }
        // aerial perspective: blue is lost first, and the light scattered in is the colour of the sky behind it
        const float k=.0010; float dy=d.y*k; float od=exp(-max(uEye.y,0.)*k)*(abs(dy)>1e-6?(1.-exp(-dy*len))/dy:len);
        od*=.78+.75*texture(tN,vec3((uEye.xz+wp.xz)*.5/6100.,.21+uTime*.0004)).b*smoothstep(500.,3000.,len);
        // rain falls in drifting curtains, not as an even fog
        if(uRain>0.) od*=mix(1.,.45+1.25*smoothstep(.34,.66,texture(tN,vec3((uEye.xz*.35+wp.xz*.65)/1900.+vec2(uTime*.006,uTime*.002),.63)).b),uRain*smoothstep(150.,900.,len));
        vec3 T=exp(-max(od,0.)*uHaze), fc=skyBase(normalize(vec3(d.x,max(d.y,.0)+.012,d.z)));
        // Keep the sun's forward scattering in distant haze, not on nearby silhouettes.
        float peak=max(fc.r,max(fc.g,fc.b));
        vec3 localAir=fc*(1.04/(1.+1.74*peak));
        // A low layer of humidity is most visible when looking down through it.
        float layer=smoothstep(180.,790.,uEye.y)*smoothstep(.03,.4,-d.y);
        localAir+=layer*min(fc,vec3(.65))*.58;
        fc=mix(localAir,fc,smoothstep(2500.,19000.,od));
        c=c*T+fc*(1.-T); }
      ${street ? `if(len>9e5&&d.y>0.){ vec4 s=dome(d); s.rgb+=s.a*vec3(.70,.82,1.)*uBolt*(.25+2.*pow(max(dot(d,uBoltDir),0.),9.)); c=c*(1.-s.a)+s.rgb; }
      { vec4 s=vec4(0.); float w=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=vUv+vec2(x,y)*uCT; float l2=rayLen(q,texture2D(tDepth,q).r), e=exp(-abs(log(len+1.)-log(l2+1.))*4.)*(x==0&&y==0?2.:1.)+1e-4; s+=texture2D(tAir,q)*e; w+=e; } s/=w; c=c*s.a+s.rgb; }` : ''}
      if(uCloudOn>.5${street ? '&&false' : ''}){ // depth-aware upsample keeps clouds from bleeding over the plane
        vec4 s=vec4(0.); float w=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=vUv+vec2(x,y)*uCT; float l2=rayLen(q,texture2D(tDepth,q).r); float e=exp(-abs(log(len+1.)-log(l2+1.))*3.)*(x==0&&y==0?2.:1.)+1e-4; s+=texture2D(tCloud,q)*e; w+=e; } s/=w;
        if(len<700.&&uEye.y<800.) s=vec4(0.);
        c=c*(1.-s.a)+s.rgb; }
      if(uRain>0.&&len>1500.&&uEye.y<1100.){ // slanting shafts of rain under the far cloud
        float az=atan(d.z,d.x)*.95493+d.y*.55, sh=texture(tN,vec3(az,.37,uTime*.0011)).b*.6+texture(tN,vec3(az*3.,.71,uTime*.0023)).b*.4;
        c*=1.-.42*uRain*smoothstep(.46,.68,sh)*smoothstep(-.03,.03,d.y)*smoothstep(.34,.06,d.y)*smoothstep(1500.,5000.,len); }
      gl_FragColor=vec4(sane(c),1.);
    }`, { ...U, ...V, tScene: { value: main.texture }, tCloud: { value: cloud.texture }, tAO: { value: aoB.texture }, tN: { value: noise3 }, uCT: { value: new THREE.Vector2() }, ...(street ? cine.uniforms : {}) }), resolveMat = resolve(false), resolveStreet = resolve(true);

  const downMat = mk(/* glsl */`uniform sampler2D tA; uniform vec2 uT; uniform float uFirst; varying vec2 vUv;
    vec3 g(vec2 o){ vec3 c=texture2D(tA,vUv+o*uT).rgb; if(uFirst>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uFirst,0.)/max(l,1e-3); c/=1.+l*.06; } return c; }
    void main(){ vec3 c=g(vec2(0))*.25; c+=(g(vec2(1,1))+g(vec2(-1,1))+g(vec2(1,-1))+g(vec2(-1,-1)))*.125; c+=(g(vec2(2,0))+g(vec2(-2,0))+g(vec2(0,2))+g(vec2(0,-2)))*.0625; gl_FragColor=vec4(c,1.); }`, { tA: { value: null }, uT: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  const upMat = mk(/* glsl */`uniform sampler2D tA,tB; uniform vec2 uT; varying vec2 vUv;
    void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture2D(tA,vUv+vec2(x,y)*uT).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(texture2D(tB,vUv).rgb+c/16.*.92,1.); }`, { tA: { value: null }, tB: { value: null }, uT: { value: new THREE.Vector2() } });

  const finalMat = mk(NOISE_GLSL + TONE + /* glsl */`uniform sampler2D tA,tBloom,tRay,tEye; uniform vec3 uSunS,uGlow,uShade; uniform vec2 uRes,uPx; uniform float uKey; uniform float uExp,uBloom,uTime,uFlash,uSpeed,uFilm; varying vec2 vUv;
    void main(){ vec2 q=vUv-.5; float r2=dot(q*vec2(uRes.x/uRes.y,1.),q*vec2(uRes.x/uRes.y,1.));
      vec3 c; if(uSpeed>.01){ c=vec3(0.); vec2 o=q*uSpeed*.05*smoothstep(.06,.55,r2); for(int i=0;i<6;i++) c+=texture2D(tA,vUv-o*float(i)/5.).rgb; c/=6.; } else c=texture2D(tA,vUv).rgb;
      { vec3 m=(texture2D(tA,vUv+vec2(uPx.x,0.)).rgb+texture2D(tA,vUv-vec2(uPx.x,0.)).rgb+texture2D(tA,vUv+vec2(0.,uPx.y)).rgb+texture2D(tA,vUv-vec2(0.,uPx.y)).rgb)*.25; c=clamp(c+(c-m)*mix(.45,.10,uFilm),c*.72,c*1.32+.02); } // lens sharpness
      c+=texture2D(tBloom,vUv).rgb*uBloom;
      if(uSunS.z>.01){
        // Gather only bright sources, not the wide halo that was already added by bloom.
        vec2 st=(uSunS.xy-vUv)/12., p=vUv+st*hash21(gl_FragCoord.xy);
        vec3 g=vec3(0.); float w=1.;
        for(int i=0;i<12;i++){
          g+=min(texture2D(tRay,p).rgb,vec3(3.))*w; w*=.87; p+=st;
        }
        c+=g*.011*uSunS.z*uGlow;
      }
      float ad=clamp(pow(uKey/max(texture2D(tEye,vec2(.5)).r,.01),.48),.52,1.48);
      c*=uExp*ad*(1.-.24*smoothstep(.15,1.1,r2));
      float lum=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(lum),c,mix(mix(.70,.96,smoothstep(.04,.52,lum)),1.06,uFilm));
      c*=mix(uShade,vec3(1.),smoothstep(.04,.55,lum));
      // A gentle film toe preserves detail in the shaded sides of towers.
      c=enc(grade(c)+vec3(.0032,.0040,.0048)*(1.-smoothstep(.0,.24,lum))); if(uFilm>0.){ // Street Play: printed on contrastier stock, with solid blacks, warm lights and cool shade
        vec3 k=max(c-.026,0.)/.974; k=mix(k,k*k*(3.-2.*k),.40); float kl=dot(k,vec3(.2126,.7152,.0722)); k*=mix(vec3(.95,1.,1.045),vec3(1.02,1.,.965),smoothstep(.10,.70,kl)); k=mix(vec3(kl),k,1.02)*(1.-.20*smoothstep(.10,.85,r2)); c=mix(c,k,uFilm); }
      c+=(hash21(gl_FragCoord.xy+fract(uTime)*91.)-.5)*mix(.009,.011,uFilm);
      gl_FragColor=vec4(mix(c,vec3(1.),uFlash),1.);
    }`, F);

  // rain on the camera glass, refracting the finished picture before bloom and exposure
  const lens = createLens(renderer, mk, pass), wetView = new THREE.WebGLRenderTarget(4, 4, HF), soft = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, HF)), NEUTRAL = new THREE.Vector3(0.90, 0.97, 1.08), PAVED = new THREE.Vector3(1.10, 1, 0.88); let weather = null;

  // the captain's porthole
  const port = new THREE.WebGLRenderTarget(384, 384, { type: THREE.HalfFloatType, samples: 4 });
  const portMat = mk(TONE + /* glsl */`uniform sampler2D tA,tBeads,tDrops; uniform float uExp,uLens; varying vec2 vUv; void main(){ float r=length(vUv-.5)*2.; float a=1.-smoothstep(.985,1.,r); if(a<=0.) discard;
    // the porthole glass gets wet too: it borrows a patch of the lens water
    vec2 o=vec2(0.); if(uLens>.5){ vec2 p=vUv*vec2(.30,.42)+vec2(.36,.30); vec4 b=texture2D(tBeads,p),d=texture2D(tDrops,p); o=mix(-b.xy/max(b.a,.001)*.07*smoothstep(.3,.42,b.a),-d.xy/max(d.a,.001)*.16,smoothstep(.3,.40,d.a)); }
    vec3 c=texture2D(tA,vUv+o).rgb*(1.-.35*smoothstep(.02,.16,length(o))); c=enc(grade(c*uExp*(1.-.3*smoothstep(.6,1.,r)))); gl_FragColor=vec4(c,a); }`, { tA: { value: port.texture }, uExp: F.uExp, uLens: { value: 0 }, tBeads: lens.L.tBeads, tDrops: lens.L.tDrops }, { transparent: true });

  let W = 1, H = 1, ratio = 1; const over = new THREE.WebGLRenderTarget(4, 4, HF);
  /** Everything up to the finished frame is drawn at this part of the picture's size. */
  const fit = () => { const a = Math.max(2, Math.round(W * ratio)), b = Math.max(2, Math.round(H * ratio)), cw = Math.max(2, a >> 1), ch = Math.max(2, b >> 1); main.setSize(a, b); full.setSize(a, b); cloud.setSize(cw, ch); aoA.setSize(cw, ch); aoB.setSize(cw, ch); aoMat.uniforms.uT.value.set(1 / a, 1 / b); aoBlur.uniforms.uT.value.set(1 / cw, 1 / ch); for (const m of [resolveMat, resolveStreet]) m.uniforms.uCT.value.set(1 / cw, 1 / ch); cine.resize(W, H, a, b); };
  const sunV = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    film: 0, // 1 grades the picture for Street Play
    focus: 0, // metres to the subject of a portrait; 0 keeps everything sharp
    loose: null, // what floats in the street's air: drawn over the finished frame, so blending with earlier ones cannot smear it
    /** On foot, blending frames does most of the smoothing, so two samples a pixel do the work of four. */
    set samples(n) { if (main.samples !== n) { main.samples = n; main.dispose(); } },
    /** Both modes scale the scene independently of the output. Only Street Play blends earlier frames. */
    get ratio() { return ratio; }, set ratio(r) { if (r !== ratio) { ratio = r; fit(); } },
    warm: 0, // how far shadows lean to the colour of paving rather than sky: Street Play is lit by its surroundings
    main, port, uniforms: F, view: V, full, lens, cinema: cine, setWeather(w) { weather = w; },
    resize(w, h, reduced = light) {
      W = Math.max(2, w | 0); H = Math.max(2, h | 0);
      // Keep the glass simulation and refraction buffers stable across resolution steps.
      const k = reduced ? 0.75 : 1, rw = Math.max(2, Math.round(W * k)), rh = Math.max(2, Math.round(H * k));
      wetView.setSize(rw, rh);
      soft.forEach((m, i) => m.setSize(Math.max(2, rw >> (i + 1)), Math.max(2, rh >> (i + 1))));
      // W and H already include the pixel ratio and the selected output cap.
      lens.resize(rw, rh); F.uRes.value.set(W, H); fit();
      mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); ups.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    },
    render(camera, preset, dt = 1) {
      V.uIP.value.copy(camera.projectionMatrixInverse); V.uCW.value.copy(camera.matrixWorld); V.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      const street = this.film > 0, turn = street ? (V.uFrame.value = (V.uFrame.value + 1) % 64) * 5.588238 : 0; aoMat.uniforms.uJit.value.set(turn, turn); aoMat.uniforms.uWide.value.set(...(street ? [0.05, 0.9, 7] : [0.05, 0.55, 26]));
      aoMat.uniforms.uProj.value = camera.projectionMatrix.elements[0] * 0.5; pass(aoMat, aoA); pass(aoBlur, aoB); let pic = full, top = full;
      if (street) { cine.before(this.sun, preset); pass(resolveStreet, full); pic = cine.settle(); if (weather?.visible || this.loose) { if (over.width !== W || over.height !== H) over.setSize(W, H); cine.copy(pic, over); pic = top = over; } }
      else { if (V.uCloudOn.value) pass(cloudMat, cloud); pass(resolveMat, full); } eyeMat.uniforms.tA.value = pic.texture;
      if (weather?.visible) { weather.resize(top.width, top.height); const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(top); renderer.render(weather.scene, camera); renderer.autoClear = ac; }
      if (street && this.loose) { const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(top); renderer.render(this.loose, camera); renderer.autoClear = ac; }
      // Meter a new time of day immediately, then adapt at the same rate at any FPS.
      eyeMat.uniforms.tB.value = eyes[eye].texture;
      eyeMat.uniforms.uK.value = lastPreset !== preset || dt >= 1 ? 1 : 1 - Math.exp(-dt * 2.1);
      lastPreset = preset; eye ^= 1; pass(eyeMat, eyes[eye]);
      F.tEye.value = eyes[eye].texture; F.uKey.value = preset.key; F.uShade.value.set(...preset.shade).lerp(NEUTRAL, U.uOver.value).lerp(PAVED, this.warm); F.uKey.value *= 1 - 0.20 * (weather?.state.gloom || 0) * U.uOver.value;
      if (street && this.focus) pic = cine.focus(pic, this.focus);
      let shot = pic; const wet = weather && lens.update(weather.frozen ? 0 : Math.min(dt, 0.05), weather.glass);
      if (wet) { let s = pic; downMat.uniforms.uFirst.value = 0; for (const m of soft) { downMat.uniforms.tA.value = s.texture; downMat.uniforms.uT.value.set(1 / s.width, 1 / s.height); pass(downMat, m); s = m; } lens.draw(pic, soft[0], soft[2], wetView); shot = wetView; F.uSpeed.value *= 0.25; }
      F.tA.value = shot.texture; F.uPx.value.set(1 / shot.width, 1 / shot.height); portMat.uniforms.uLens.value = wet ? 1 : 0;
      let src = shot; mips.forEach((m, i) => { downMat.uniforms.tA.value = src.texture; downMat.uniforms.uT.value.set(1 / src.width, 1 / src.height); downMat.uniforms.uFirst.value = i || street ? 0 : preset.moon ? 0.5 : preset.night ? 0.8 : 1.5; pass(downMat, m); src = m; });
      let up = mips[5]; for (let i = 4; i >= 0; i--) { upMat.uniforms.tA.value = up.texture; upMat.uniforms.tB.value = mips[i].texture; upMat.uniforms.uT.value.set(1 / up.width, 1 / up.height); pass(upMat, ups[i]); up = ups[i]; }
      camera.getWorldDirection(fwd); sunV.copy(U.uSun.value).multiplyScalar(1000).add(V.uEye.value).project(camera); const vis = Math.max(0, fwd.dot(U.uSun.value));
      const edge = Math.max(Math.abs(sunV.x), Math.abs(sunV.y));
      const rays = preset.moon || !vis ? 0 : 1 - THREE.MathUtils.smoothstep(edge, 0.82, 1.04);
      F.uSunS.value.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5, rays);
      F.uFilm.value = this.film; F.uExp.value = preset.exposure; F.uBloom.value = preset.moon ? 0.14 : preset.night ? 0.068 : 0.08;
      if (street) cine.finish(preset.look || {}); else pass(finalMat, null);
    },
    drawPort(x, y, s) { const v = renderer.getViewport(new THREE.Vector4()); renderer.setViewport(x, y, s, s); const a = renderer.autoClear; renderer.autoClear = false; pass(portMat, null); renderer.autoClear = a; renderer.setViewport(v); },
  };
}
