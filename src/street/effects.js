import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { V3, mergeGeometries } from '../geo.js';
import { AREA, ROAD } from './map.js';
import { BOUNCE_GLSL, LIGHT } from './light.js';

const f = (v) => Number(v).toFixed(3), LAMPS = LIGHT.uLampAt.value.length, PUFFS = 180, MARKS = 340, MYNAS = 18, { lerp } = THREE.MathUtils;
const rnd = () => Math.random(), spread = (k) => (Math.random() - 0.5) * k;

/** How a speck in the air is lit: by the sun, if nothing stands in its way, by the street around it, and by the nearest lamps. */
const LIT = NOISE_GLSL + BOUNCE_GLSL + /* glsl */`
  precision highp sampler2DShadow; uniform sampler2DShadow tSunMap; uniform mat4 uSunM; uniform vec3 uSunE,uSun,uEye; uniform float uTime,uNight,uRev; uniform sampler2D tH; uniform vec4 uBox,uLampAt[${LAMPS}]; uniform vec3 uLampHue[${LAMPS}];
  float sunny(vec3 p){ vec3 s=(uSunM*vec4(p,1.)).xyz; if(abs(s.x-5./6.)>.164||abs(s.y-.5)>.49||s.z<0.||s.z>1.) return 1.; return texture(tSunMap,vec3(s.xy,s.z+uRev*.0006)); }
  float onward(vec3 p,float g){ float mu=dot(normalize(p-uEye),uSun); return .25*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5); } // most light carries on the way it was going, so look towards the sun
  vec3 around(vec3 p){ vec2 q=(p.xz-vec2(${f(AREA.x)},${f(AREA.z)}))/vec2(${f(AREA.w)},${f(AREA.h)}); float l=clamp(log2(1.+max(p.y,0.)/1.5)*1.1,0.,8.)+.5; return max(bounceFace(q,l,2.).rgb+bounceFace(q,l,3.).rgb,0.)*.159155; }
  vec3 lamps(vec3 p){ vec3 c=vec3(0.); if(uNight>.02) for(int i=0;i<${LAMPS};i++){ vec3 v=uLampAt[i].xyz-p; c+=uLampHue[i]*max(uLampAt[i].w,0.)/(dot(v,v)+2.); } return c*uNight*.05; }
  vec4 ground(vec2 p){ return texture2D(tH,(p-uBox.xy)/uBox.zw); } // roof, floor, how leafy it is overhead\n`;
/** Everything here is drawn on the finished frame, so it stays crisp; it looks up for itself what stands in front of it. */
const behind = (rev) => /* glsl */`uniform highp sampler2D tDepth; uniform mat4 uIP; uniform vec2 uRes; float sceneZ(){ vec2 q=gl_FragCoord.xy/uRes; float d=texture2D(tDepth,q).r; vec4 v=uIP*vec4(q*2.-1.,${rev ? 'max(d,1e-7)' : 'd*2.-1.'},1.); return -v.z/v.w; }`;

/** Air, water, leaves, smoke and birds. scene goes over the finished frame; group stands in the street with everything else. */
export function createEffects({ renderer, M, sun, light, places, view, size, open }) {
  const scene = new THREE.Scene(), group = new THREE.Group(), rev = renderer.capabilities.reversedDepthBuffer, jet = places.merlion.group; jet.updateWorldMatrix(true, false);
  const uni = { ...view, uRes: size, uTime: U.uTime, uSun: U.uSun, uNight: U.uNight, uRain: U.uRain, uGust: U.uGust, tBounce: LIGHT.tBounce, uLampAt: LIGHT.uLampAt, uLampHue: LIGHT.uLampHue, tH: { value: light.heights.map }, uBox: { value: new THREE.Vector4(...light.heights.box) }, tSunMap: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSunE: { value: new THREE.Color() }, uRev: { value: rev ? 1 : -1 }, uPx: { value: 1 }, uJet: { value: jet.matrixWorld } };
  const mat = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: LIT + vertexShader, fragmentShader: NOISE_GLSL + behind(rev) + fragmentShader, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true, ...o });
  const put = (o, order) => { o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; }, seeds = (n, k = 4) => new Float32Array(n * k).map(rnd);

  // ------------------------------------------------ specks: dust in the light, moths round the lamps, drops off the Merlion's jet, rain hitting the ground
  const KINDS = [620, 96, 260, 320], N = KINDS.reduce((a, b) => a + b), dots = new THREE.BufferGeometry(), kind = new Float32Array(N); { let i = 0; KINDS.forEach((n, k) => { kind.fill(k, i, i + n); i += n; }); }
  dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); dots.setAttribute('aSeed', new THREE.BufferAttribute(seeds(N), 4)); dots.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  put(new THREE.Points(dots, mat(/* glsl */`attribute vec4 aSeed; attribute float aKind; uniform float uPx,uRain,uGust; uniform mat4 uJet; varying vec4 vC; varying float vZ;
    void main(){
      vec3 p=uEye, c=vec3(0.); float s=.01, a=0., body=0., t=uTime+aSeed.w*97.;
      if(aKind<.5){ vec2 B=vec2(21.), q=aSeed.xy*B+vec2(uTime*.24+sin(t*.5)*.6,uTime*.15+cos(t*.43)*.6); p.xz=uEye.xz+mod(q-uEye.xz,B)-B*.5; vec4 g=ground(p.xz); p.y=g.g+.15+6.*fract(aSeed.z+.03*sin(t*.31)+uTime*.004); float d=length(p-uEye); vec2 e=abs(p.xz-uEye.xz)/(B*.5);
        a=smoothstep(1.,.7,max(e.x,e.y))*smoothstep(.5,1.5,d)*step(g.r,p.y)*(.25+.75*pow(.5+.5*sin(t*2.3+aSeed.x*30.),3.)); s=.0045+.006*aSeed.w; c=min(uSunE*sunny(p)*onward(p,.76)*1.5,2.4)+around(p)*.12; }
      else if(aKind<1.5){ int i=int(aSeed.x*${LAMPS}.); vec4 L=uLampAt[i]; if(L.w>0.&&uNight>.2){ float r=.22+.75*aSeed.y*aSeed.y, w=2.+3.*aSeed.z; p=L.xyz+vec3(sin(t*w)*r,-.12+.30*sin(t*w*1.37+2.)*aSeed.y,cos(t*w*.83+aSeed.y*9.)*r)+.05*vec3(sin(t*21.),sin(t*27.),cos(t*24.)); a=.9*uNight; s=.011; c=uLampHue[i]*(1.6+1.2*sin(t*31.)); } else p.y=-99.; }
      else if(aKind<2.5){ float T=.55+.6*aSeed.z, k=fract(uTime/T+aSeed.w), n=floor(uTime/T+aSeed.w), h=hash11(n+aSeed.x*71.), h2=hash11(n*1.7+aSeed.y*53.), h3=hash11(n*2.3+aSeed.z*37.), y=k*T; vec3 q;
        if(aSeed.y<.5){ float b=.25+.75*h; q=vec3(1.95+b*8.6,6.42+b*1.7-b*b*8.3,0.)+vec3(3.4,(1.7-16.6*b)*.35,0.)*y+(vec3(h2,h3,h)-.5)*vec3(1.,1.4,1.9)*(.2+y*1.6)-vec3(0.,4.6*y*y,0.); } else q=vec3(10.4,.05,0.)+vec3((h2-.5)*2.6,2.+3.2*h,(h3-.5)*2.6)*y-vec3(0.,4.9*y*y,0.);
        p=(uJet*vec4(q,1.)).xyz; a=step(0.,p.y)*(1.-k)*smoothstep(95.,60.,length(p-uEye)); s=.014+.020*h3; body=.35; c=around(p)*1.7+uSunE*sunny(p)*(.10+onward(p,.6)*.5)+lamps(p); }
      else if(uRain>.02){ float k=fract(uTime*6.+aSeed.w), n=floor(uTime*6.+aSeed.w); vec2 h=vec2(hash11(n*1.31+aSeed.x*91.),hash11(n*1.73+aSeed.y*67.)); p.xz=uEye.xz+(h-.5)*24.; vec4 g=ground(p.xz); p.y=g.g+.02+.10*sin(k*3.14)*aSeed.z; a=step(g.r,.5)*(1.-.75*min(g.b,1.))*uRain*(1.-k)*.7; s=.012+.020*k; body=.25; c=around(p)*1.6+lamps(p); }
      vec4 v=viewMatrix*vec4(p,1.); vZ=-v.z; gl_Position=projectionMatrix*v; float px=s*uPx/max(vZ,.1); gl_PointSize=clamp(px*2.,1.6,16.); a*=min(1.,px*px*1.6); if(a<.002) gl_Position=vec4(2.,2.,2.,1.); vC=vec4(c*a,a*body);
    }`, /* glsl */`varying vec4 vC; varying float vZ; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||sceneZ()<vZ-.04) discard; gl_FragColor=vC*smoothstep(1.,.2,r); }`)), 3);

  // ------------------------------------------------ leaves let go of the trees, tumble down and lie still for a while
  { const n = 1100, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0.27, 0.07, 0, 0, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, -0.27, 0.07, 0], 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(n), 4)); g.instanceCount = n;
    put(new THREE.Mesh(g, mat(/* glsl */`attribute vec4 aSeed; uniform float uGust; varying vec4 vC; varying float vZ;
      mat3 turn(vec3 a){ vec3 s=sin(a),c=cos(a); return mat3(c.y*c.z,s.z,-s.y*c.z,-c.y*s.z*c.x+s.y*s.x,c.z*c.x,s.y*s.z*c.x+c.y*s.x,c.y*s.z*s.x+s.y*c.x,-c.z*s.x,-s.y*s.z*s.x+c.y*c.x); }
      void main(){
        float T=9.+7.*aSeed.z, k=fract(uTime/T+aSeed.w), n=floor(uTime/T+aSeed.w), fall=min(k/.58,1.), t=(n-aSeed.w+min(k,.58))*T; vec2 B=vec2(44.), h=fract(aSeed.xy+vec2(hash11(n*1.3+aSeed.z*17.),hash11(n*2.7+aSeed.w*31.))), q=uEye.xz+mod(h*B-uEye.xz,B)-B*.5; vec4 g=ground(q);
        float s=(.075+.050*aSeed.x)*step(.20,g.b)*step(g.r,.5)*smoothstep(0.,.03,k)*(1.-smoothstep(.93,1.,k)); if(s<.001){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 p=vec3(q.x+(sin(t*1.7+aSeed.x*40.)*.5+fall*(1.+2.5*uGust)),0.,q.y+cos(t*1.3+aSeed.y*40.)*.5); p.y=mix(g.g+5.0+1.8*aSeed.y,ground(p.xz).g+.025,fall)+.10*sin(t*3.4)*(1.-fall); float up=1.-smoothstep(.93,1.,fall);
        mat3 R=turn(vec3((t*2.3+aSeed.x*6.)*up,t*1.1+aSeed.y*6.,sin(t*2.9)*1.1*up)); vec3 w=p+R*position*s, N=R*vec3(sign(position.x+.001)*-.25,1.,0.); N=normalize(N); float d=dot(N,uSun), thru=pow(max(dot(normalize(w-uEye),uSun),0.),3.), hue=fract(aSeed.x*7.3+aSeed.w);
        vec3 col=hue<.34?vec3(.34,.33,.05):hue<.60?vec3(.42,.24,.05):hue<.82?vec3(.17,.26,.04):vec3(.30,.13,.04); vec3 c=col*(around(w)*3.+uSunE*sunny(w)*(abs(d)*.32+thru*.55)+lamps(w)*3.);
        vec4 v=viewMatrix*vec4(w,1.); vZ=-v.z; gl_Position=projectionMatrix*v; float a=smoothstep(21.5,17.,length(w.xz-uEye.xz))*smoothstep(.3,.7,vZ); vC=vec4(c*a,a);
      }`, /* glsl */`varying vec4 vC; varying float vZ; void main(){ if(sceneZ()<vZ-.03) discard; gl_FragColor=vC; }`)), 1); }

  // ------------------------------------------------ a flock turning over the bay off the Merlion and another along the quay
  { const n = 46, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.55, 0.09, 0, -0.1, -0.09, 0, -0.1, 0.09, 0, -0.1, 0, 0, -0.62, -0.09, 0, -0.1, 0, 0, 0.24, 0.52, 0, 0.12, 0, 0, -0.14, 0.52, 0, 0.12, 1.05, 0, -0.22, 0, 0, -0.14, 0, 0, 0.24, 0, 0, -0.14, -0.52, 0, 0.12, -0.52, 0, 0.12, 0, 0, -0.14, -1.05, 0, -0.22], 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(n), 4)); g.instanceCount = n;
    put(new THREE.Mesh(g, mat(/* glsl */`attribute vec4 aSeed; varying vec4 vC; varying float vZ;
      void main(){
        bool bay=aSeed.x<.55; float w=(bay?.11:-.085)*(.92+.16*aSeed.y), a=uTime*w+aSeed.w*2.3, R=(bay?40.:36.)+16.*aSeed.z+7.*sin(uTime*.17+aSeed.w*9.); vec3 o=bay?vec3(-404.,20.,-380.):vec3(-548.,26.,-118.), p=o+vec3(cos(a)*R,7.*sin(uTime*.23+aSeed.y*12.)+9.*aSeed.z,sin(a)*R*.78), F=normalize(vec3(-sin(a),.06*cos(uTime*.23+aSeed.y*12.),cos(a)*.78)*sign(w)), S=normalize(cross(vec3(0.,1.,0.),F)), Y=normalize(cross(F,S)+S*sign(w)*-.35); S=normalize(cross(Y,F));
        float beat=smoothstep(-.35,.45,sin(uTime*.7+aSeed.w*25.)), flap=sin(uTime*(10.+4.*aSeed.y)+aSeed.w*40.)*beat*.75+.16; vec3 q=position*(.52+.14*aSeed.z); q.y+=abs(q.x)*flap; vec3 P=p+S*q.x+Y*q.y+F*q.z; vec4 v=viewMatrix*vec4(P,1.); vZ=-v.z; gl_Position=projectionMatrix*v; float d=length(P-uEye), k=exp(-d*.0016)*(1.-smoothstep(.75,.95,uNight)); vC=vec4((around(P)*.16+uSunE*sunny(P)*.012)*k,k);
      }`, /* glsl */`varying vec4 vC; varying float vZ; void main(){ if(sceneZ()<vZ-.5) discard; gl_FragColor=vC; }`)), 0); }

  // ------------------------------------------------ puffs: steam, spray, mist and tyre smoke, all from one pool
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.instanceCount = PUFFS;
  const slot = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }, aAt = slot(4), aGo = slot(4), aLook = slot(4); aAt.array.fill(-1e6); quad.setAttribute('aAt', aAt); quad.setAttribute('aGo', aGo); quad.setAttribute('aLook', aLook); let next = 0, fresh = false;
  put(new THREE.Mesh(quad, mat(/* glsl */`attribute vec4 aAt,aGo,aLook; uniform float uGust; varying vec4 vC; varying vec3 vQ; varying vec2 vUv; varying float vZ;
    void main(){
      float age=uTime-aAt.w, life=aGo.w, k=age/life; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } float s=mix(aLook.x,aLook.y,sqrt(k)), slow=(1.-exp(-age*1.6))/1.6; vec3 p=aAt.xyz+aGo.xyz*slow+vec3(.22,.10,.14)*age*age*(.4+2.*uGust);
      float turn=aAt.x*7.+age*.35; vec2 q=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xy; vec3 P=p+(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*q.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*q.y)*s; vec4 v=viewMatrix*vec4(P,1.); vZ=-v.z; gl_Position=projectionMatrix*v; vUv=position.xy; vQ=vec3(fract(aAt.w*7.31+aAt.x),age,s);
      vC=vec4((around(p)*2.4+uSunE*sunny(p)*(.07+onward(p,.55)*.55)+lamps(p)*2.6)*aLook.w,aLook.z*smoothstep(0.,.12,k)*pow(1.-k,1.35));
    }`, /* glsl */`varying vec4 vC; varying vec3 vQ; varying vec2 vUv; varying float vZ; void main(){ float r=length(vUv); if(r>1.) discard; float n=fbm(vUv*1.5+vQ.x*31.+vec2(0.,-vQ.y*.5)); float a=vC.a*smoothstep(1.,.15,r+(n-.5)*1.1)*clamp((sceneZ()-vZ)/(vQ.z*.7)+.15,0.,1.)*smoothstep(.2,.9,vZ); gl_FragColor=vec4(vC.rgb*(.72+.56*n)*a,a); }`)), 2);
  /** at and go: where from, and how fast. from, to: size at birth and at the end. thick: how solid. tint: how pale. */
  const puff = (at, go, life, from, to, thick, tint = 1) => { const i = next; next = (next + 1) % PUFFS; aAt.array.set([...at, U.uTime.value], i * 4); aGo.array.set([...go, life], i * 4); aLook.array.set([from, to, thick, tint], i * 4); fresh = true; };

  // ------------------------------------------------ rubber left on the road
  const strip = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: U.uTime }, vertexShader: 'attribute float aBorn; uniform float uTime; varying float vA; varying vec2 v; void main(){ v=uv; vA=1.-smoothstep(12.,40.,uTime-aBorn); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying float vA; varying vec2 v; void main(){ float e=smoothstep(0.,.22,v.x)*smoothstep(1.,.78,v.x), rib=.72+.28*step(.5,fract(v.x*4.)); gl_FragColor=vec4(vec3(.012),vA*e*rib*.62); }' }), MARKS); strip.geometry.setAttribute('aBorn', new THREE.InstancedBufferAttribute(new Float32Array(MARKS).fill(-1e6), 1)); strip.count = 0; strip.frustumCulled = false; strip.renderOrder = 1; group.add(strip);
  const born = strip.geometry.attributes.aBorn, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = V3(0, 1, 0), last = [null, null]; let mark = 0;
  const scuff = (a, b) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > 1.6) return; const i = mark++ % MARKS; strip.setMatrixAt(i, m4.compose(V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.018, (a[2] + b[2]) / 2), q4.setFromAxisAngle(Y, Math.atan2(b[0] - a[0], b[2] - a[2])), V3(0.19, 1, l + 0.05))); born.array[i] = U.uTime.value; strip.count = Math.min(MARKS, mark); strip.instanceMatrix.needsUpdate = born.needsUpdate = true; };

  // ------------------------------------------------ mynas: peck about in small groups, and are off the moment anybody comes close
  const bird = (() => { const parts = [], dye = (g, hex, spread3) => { const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = q.attributes.position.count; q.deleteAttribute('uv'); q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3)); q.setAttribute('aWing', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => (spread3 ? spread3(q.attributes.position.getX(i), q.attributes.position.getZ(i)) : [0, 0, 0])).flat(), 3)); parts.push(q); };
    dye(new THREE.SphereGeometry(1, 12, 9).scale(0.043, 0.046, 0.082).rotateX(-0.42).translate(0, 0.108, 0), '#1c1a1b'); dye(new THREE.SphereGeometry(0.033, 10, 8).translate(0, 0.168, 0.062), '#121112'); dye(new THREE.ConeGeometry(0.010, 0.036, 6).rotateX(Math.PI / 2).translate(0, 0.166, 0.106), '#e8a51e'); dye(new THREE.BoxGeometry(0.036, 0.007, 0.088).rotateX(0.35).translate(0, 0.082, -0.110), '#161415'); dye(new THREE.BoxGeometry(0.030, 0.006, 0.018).rotateX(0.35).translate(0, 0.066, -0.152), '#e9e6de');
    for (const s of [-1, 1]) { dye(new THREE.SphereGeometry(0.006, 6, 5).translate(s * 0.026, 0.176, 0.080), '#f2c230'); dye(new THREE.CylinderGeometry(0.004, 0.004, 0.066, 5).translate(s * 0.018, 0.033, 0), '#e0a01c'); dye(new THREE.BoxGeometry(0.012, 0.004, 0.036).translate(s * 0.018, 0.002, 0.010), '#e0a01c'); const w = new THREE.SphereGeometry(1, 9, 6).scale(0.014, 0.032, 0.074).rotateX(-0.42).translate(s * 0.040, 0.110, -0.010); dye(w, '#242021', (x, z) => { const k = (z + 0.075) / 0.15; return [s * (0.03 + 0.17 * k), 0.012, 0.03 - 0.05 * k]; }); dye(new THREE.SphereGeometry(1, 7, 5).scale(0.008, 0.014, 0.030).rotateX(-0.42).translate(s * 0.050, 0.098, -0.022), '#eeeae0', (x, z) => [s * 0.10, 0.016, 0.02]); } return mergeGeometries(parts); })();
  const look = new THREE.InstancedBufferAttribute(new Float32Array(MYNAS * 2), 2); bird.setAttribute('aFly', look); const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }); coat.customProgramCacheKey = () => 'myna'; coat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWing; attribute vec2 aFly;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=aWing*aFly.x; transformed.y+=length(aWing.xz)*sin(aFly.y)*.85*aFly.x;'); };
  const mynas = new THREE.InstancedMesh(bird, coat, MYNAS); mynas.castShadow = mynas.receiveShadow = true; mynas.frustumCulled = false; group.add(mynas);
  const haunts = [[-783, -72], [-474, -334], [-560, -300], [-776, 14], [-497, -226], [-790, -128]].map(([x, z]) => M.clear(M.foot, x, z, 2.2, (a, b) => open(a, b, 1.6)) || { x, z }), flocks = [0, 1, 2].map((i) => ({ at: i, calm: 0 }));
  const perch = (h) => { for (let i = 0; i < 12; i++) { const a = rnd() * 6.283, r = 0.5 + 2.2 * rnd(), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (open(x, z, 0.3)) return [x, z]; } return [h.x, h.z]; }, folk = Array.from({ length: MYNAS }, (_, i) => { const [x, z] = perch(haunts[i % 3]); return { flock: flocks[i % 3], x, z, y: M.height(x, z), yaw: rnd() * 6.3, wait: rnd() * 2, dip: 0, air: null, beat: rnd() * 9 }; }), tilt = new THREE.Euler(0, 0, 0, 'YXZ');
  const birds = (dt, t, threats) => {
    for (const k of flocks) { k.calm -= dt; const h = haunts[k.at], scare = k.calm < 0 && threats.find((q) => folk.some((b) => b.flock === k && !b.air && Math.hypot(b.x - q.x, b.z - q.z) < q.r)); if (!scare) continue; const free = haunts.map((_, i) => i).filter((i) => !flocks.some((o) => o.at === i) && threats.every((q) => Math.hypot(haunts[i].x - q.x, haunts[i].z - q.z) > 24)); if (!free.length) continue; k.at = free.sort((a, b) => Math.hypot(haunts[a].x - h.x, haunts[a].z - h.z) - Math.hypot(haunts[b].x - h.x, haunts[b].z - h.z))[0]; k.calm = 7;
      for (const b of folk) if (b.flock === k) { const [x, z] = perch(haunts[k.at]), d = Math.hypot(x - b.x, z - b.z); b.air = { x0: b.x, y0: b.y, z0: b.z, x1: x, y1: M.height(x, z), z1: z, late: rnd() * 0.35, k: 0, T: 1.2 + d / 9.5, up: 5 + rnd() * 3 + d * 0.05, side: spread(7) }; } }
    folk.forEach((b, i) => {
      const a = b.air; let lift = 0, pitch = 0, open2 = 0; if (a) { if ((a.late -= dt) <= 0) { a.k += dt / a.T; const k = Math.min(1, a.k), e = k * k * (3 - 2 * k), bow = Math.sin(Math.PI * Math.min(1, k * 1.02)), dx = a.x1 - a.x0, dz = a.z1 - a.z0, l = Math.hypot(dx, dz) || 1, x = a.x0 + dx * e + (dz / l) * a.side * bow, z = a.z0 + dz * e - (dx / l) * a.side * bow; if (Math.hypot(x - b.x, z - b.z) > 1e-4) b.yaw = Math.atan2(x - b.x, z - b.z); const y = lerp(a.y0, a.y1, e) + a.up * Math.pow(bow, 0.8); pitch = -Math.max(-0.6, Math.min(0.6, (y - b.y) * 6)); b.x = x; b.z = z; b.y = y; open2 = Math.min(1, k * 12, (1 - k) * 9); b.beat += dt * (k < 0.35 ? 34 : 24); if (a.k >= 1) { b.air = null; b.y = a.y1; b.wait = rnd(); } } }
      else if ((b.wait -= dt) < 0) { b.wait = 0.35 + rnd() * 1.7; if (rnd() < 0.55) b.dip = 0.42; else { const h = haunts[b.flock.at], w = Math.hypot(b.x - h.x, b.z - h.z) > 2.6 ? Math.atan2(h.x - b.x, h.z - b.z) + spread(0.8) : b.yaw + spread(2.6), x = b.x + Math.sin(w) * 0.24, z = b.z + Math.cos(w) * 0.24; b.yaw = w; if (open(x, z, 0.12)) b.hop = { x0: b.x, z0: b.z, x, z, k: 0 }; } }
      if (b.dip > 0) { b.dip -= dt; pitch = 0.95 * Math.sin(Math.PI * Math.min(1, b.dip / 0.42)); } if (b.hop) { const h = b.hop; h.k = Math.min(1, h.k + dt * 6.5); b.x = lerp(h.x0, h.x, h.k); b.z = lerp(h.z0, h.z, h.k); lift = 0.05 * Math.sin(Math.PI * h.k); if (h.k >= 1) { b.hop = null; b.y = M.height(b.x, b.z); } }
      mynas.setMatrixAt(i, m4.compose(V3(b.x, b.y + lift, b.z), q4.setFromEuler(tilt.set(pitch, b.yaw, 0)), V3(1.12, 1.12, 1.12))); look.setXY(i, open2, b.beat);
    }); mynas.instanceMatrix.needsUpdate = look.needsUpdate = true;
  };

  // ------------------------------------------------ what gives off steam, and when
  const { cart } = places, pots = [[cart.x - 0.7, 1.66, cart.z - 0.2], [cart.x - 0.35, 1.66, cart.z - 0.2], [cart.x + 0.05, 1.66, cart.z - 0.2]].map(([x, y, z]) => [x, M.height(x, z + 2) + y, z]), stalls = (places.stood.kiosk || []).map(([x, z, a, b]) => [x + a * 0.5 + b * 0.5, M.height(x, z) + 1.45, z + b * 0.5 - a * 0.5]), splash = V3(10.4, 0.15, 0).applyMatrix4(jet.matrixWorld);
  let steam = 0, mist = 0, tyre = 0;
  return {
    scene, group, puff, birds: folk,
    /** cars: whatever the player drives, if anything. threats: { x, z, r } that send birds up. */
    update(dt, t, { eye, camera, car, hand, threats }) {
      const s = sun.shadow; uni.tSunMap.value = s.map.depthTexture; uni.uSunM.value.copy(s._matrices[2]); uni.uSunE.value.copy(sun.color).multiplyScalar(sun.intensity); uni.uPx.value = camera.projectionMatrix.elements[5] * size.value.y * 0.5; const close = ([x, , z], r) => Math.hypot(x - eye.x, z - eye.z) < r;
      if ((steam -= dt) < 0) { steam = 0.16; const p = pots[(rnd() * 3) | 0]; if (close(p, 34)) puff([p[0] + spread(0.08), p[1], p[2] + spread(0.08)], [spread(0.12), 0.55 + rnd() * 0.25, spread(0.12)], 2.2 + rnd(), 0.05, 0.34 + rnd() * 0.16, 0.20); for (const k of stalls) if (rnd() < 0.55 && close(k, 34)) puff([k[0] + spread(0.5), k[1], k[2] + spread(0.5)], [spread(0.14), 0.6 + rnd() * 0.3, spread(0.14)], 2.4 + rnd(), 0.07, 0.42 + rnd() * 0.2, 0.15); }
      if ((mist -= dt) < 0) { mist = 0.10; if (close([splash.x, 0, splash.z], 85)) puff([splash.x + spread(1.8), 0.25 + rnd() * 0.5, splash.z + spread(1.8)], [spread(1.2), 0.9 + rnd() * 0.9, spread(1.2)], 2.2 + rnd() * 1.4, 0.35, 1.5 + rnd() * 1.1, 0.12); }
      if (car) { const v = Math.abs(car.speed), skid = car.slip > 2.3 || (hand && v > 4.5), off = M.at(M.road, car.x, car.z) > 0.5, damp = Math.max(LIGHT.uDamp.value, U.uWet.value) > 0.5, sn = Math.sin(car.yaw), cs = Math.cos(car.yaw), at = [2, 3].map((i) => { const h = car.wheels[i].hub.position; return [car.x + cs * h.x + sn * h.z, Math.max(ROAD, car.y || 0), car.z - sn * h.x + cs * h.z]; });
        at.forEach((p, i) => { if (skid && !damp && !off) { if (!last[i]) last[i] = p; else if (Math.hypot(p[0] - last[i][0], p[2] - last[i][2]) > 0.28) { scuff(last[i], p); last[i] = p; } } else last[i] = null; });
        if ((tyre -= dt) < 0 && v > 3.5) { tyre = 0.035; const p = at[(rnd() * 2) | 0], back = [-sn * v * 0.16 + spread(0.7), 0.35 + rnd() * 0.4, -cs * v * 0.16 + spread(0.7)]; if (damp ? v > 6 : skid) puff([p[0], p[1] + 0.12, p[2]], back, damp ? 0.55 + rnd() * 0.3 : 1.2 + rnd() * 0.8, damp ? 0.14 : 0.18, damp ? 0.75 : 1.25 + rnd() * 0.5, damp ? Math.min(0.13, v * 0.007) : 0.24, damp ? 0.9 : 0.8); else if (off && v > 5) puff([p[0], p[1] + 0.08, p[2]], back, 0.9, 0.12, 0.8, 0.10, 0.6); } }
      else last[0] = last[1] = null;
      birds(dt, t, threats); mynas.visible = U.uNight.value < 0.9 && U.uRain.value < 0.4; if (fresh) { aAt.needsUpdate = aGo.needsUpdate = aLook.needsUpdate = true; fresh = false; }
    },
    /** Nothing left over from the last visit. */
    clear() { aAt.array.fill(-1e6); aAt.needsUpdate = true; mark = 0; strip.count = 0; last[0] = last[1] = null; },
  };
}
