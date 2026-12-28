import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';

// The rain inside Jewel. Water leaves the edge of the hole in the dome as a sheet, is pulled together as it falls, and breaks into strands and
// then drops. The pattern on it is drawn against the time each bit has been falling, so it speeds up and stretches on its way down by itself.
const { cos, sin, sqrt, exp, PI } = Math, TAU = PI * 2, G = 9.8, V0 = 1.6; // V0: how fast it goes over the edge, m/s
const LIP = 22, POOL = 0.95, FALL = (sqrt(V0 * V0 + 2 * G * (LIP - POOL)) - V0) / G; // seconds from the edge to the pool
const FEET = [2.7, 1.8, 0.9]; // how wide each layer is when it lands

/** The water as layers one inside the other. lip: 72 points round the hole, [x, z] from its middle. Each corner knows its angle, its time in the air, its layer. */
export function sheets(lip, lite = false) {
  const n = lip.length / 2, around = lite ? 48 : 96, down = lite ? 10 : 16, layers = lite ? 2 : 3, m = layers * (around + 1) * (down + 1);
  const p = new Float32Array(m * 3), flow = new Float32Array(m * 3), x = new Uint16Array(layers * around * down * 6), edge = [];
  for (let i = 0; i < n; i++) edge.push([Math.atan2(lip[i * 2 + 1], lip[i * 2]), Math.hypot(lip[i * 2], lip[i * 2 + 1])]); edge.sort((a, b) => a[0] - b[0]);
  const wide = (a) => { while (a > PI) a -= TAU; let j = edge.findIndex((e) => e[0] > a); if (j < 0) j = n; const [a0, r0] = edge[(j + n - 1) % n], [a1, r1] = edge[j % n], b0 = j ? a0 : a0 - TAU, b1 = j < n ? a1 : a1 + TAU; return r0 + (r1 - r0) * ((a - b0) / (b1 - b0 || 1)); };
  let c = 0, k = 0;
  for (let s = 0; s < layers; s++) {
    const first = c;
    for (let i = 0; i <= down; i++) for (let j = 0; j <= around; j++) {
      const t = (i / down) * FALL, a = ((j % around) / around) * TAU, r0 = wide(a) - 0.06 - s * 0.05, q = (1 - exp(-1.1 * t)) / (1 - exp(-1.1 * FALL)), r = r0 + (FEET[s] - r0) * q;
      p.set([cos(a) * r, LIP + 0.02 - V0 * t - (G / 2) * t * t, sin(a) * r], c * 3); flow.set([j / around, t, s], c * 3); c++;
    }
    for (let i = 0; i < down; i++) for (let j = 0; j < around; j++) { const a = first + i * (around + 1) + j, b = a + around + 1; x.set([a, a + 1, b, a + 1, b + 1, b], k); k += 6; }
  }
  return { p, flow, x };
}

const LIGHT = /* glsl */`uniform vec3 uSun,uLight,uCloudDark; uniform float uTime,uNight;
  vec3 show(float y){ float a=uTime*.16+y*.055; return mix(mix(vec3(.16,.42,1.),vec3(.10,.72,.86),.5+.5*sin(a)),vec3(.60,.34,.95),smoothstep(.1,1.,sin(a*.61+1.7))); } // the lamps of the evening show, slowly changing
  vec3 white(float l){ return uLight*(.035+.135*l)+uCloudDark*.40; }`;

/** The falling water. mask: only marks the depth where it is thick, so that the glass behind does not show through it. */
function water(mask) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: mask, colorWrite: !mask, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uSun: U.uSun, uLight: U.uLight, uCloudDark: U.uCloudDark, uTime: U.uTime, uNight: U.uNight },
    vertexShader: 'attribute vec3 aFlow; varying vec3 vFlow,vP; void main(){ vFlow=aFlow; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: /* glsl */`${NOISE_GLSL} ${LIGHT}
      varying vec3 vFlow,vP;
      float loop(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=mod(i.x,n),b=mod(i.x+1.,n); return mix(mix(hash21(vec2(a,i.y)),hash21(vec2(b,i.y)),f.x),mix(hash21(vec2(a,i.y+1.)),hash21(vec2(b,i.y+1.)),f.x),f.y); } // comes round to itself after n
      float thread(float a,float q,float n,float rate,float da,float dq){ float w=max(da*n,dq*rate); return mix(loop(vec2(a*n,q*rate),n),.5,smoothstep(.35,1.1,w)); } // no finer than the picture can show
      void main(){
        float a=vFlow.x, t=vFlow.y, s=floor(vFlow.z+.5), q=mod(t-uTime,512.)+s*37., age=smoothstep(.12,1.25,t);
        vec3 V=cameraPosition-vP; float far=length(V); V/=far; vec3 N=vec3(cos(vFlow.x*6.283185),0.,sin(vFlow.x*6.283185)); float across=abs(dot(N,V));
        float da=min(fwidth(a),fwidth(fract(a+.5))), dq=fwidth(t); a+=s*.137+.0035*sin(t*5.+a*37.6991)*age; // strands wander a little
        float body=thread(a,q,11.,2.6,da,dq), big=thread(a,q,46.,3.6,da,dq), mid=thread(a,q,130.,7.5,da,dq), fine=thread(a,q,340.,17.,da,dq);
        float d=big*.40+mid*.35+fine*.25, thick=d*.70+body*.44;
        float sheet=.60+.26*smoothstep(.35,.75,big*.55+mid*.45), rope=smoothstep(.47,.79,thick)*.84+.02;
        float k=mix(sheet,rope,age); k*=1.-.22*smoothstep(1.2,1.9,t); k*=s<.5?1.:.66;
        k=1.-pow(1.-min(k,.97),1./max(across,.38)); // more water in the way where the sheet is seen edge on
        k*=smoothstep(.95,2.1,vP.y); // lost in its own spray at the foot
        ${mask ? 'if(k<.52) discard; gl_FragColor=vec4(0.);' : /* glsl */`if(k<.004) discard;
        float sun=.5+.5*dot(N*sign(dot(N,V)),uSun), through=pow(max(dot(-V,uSun),0.),5.); vec3 c=white(sun*sun*.75+through*1.3);
        c*=mix(vec3(.30,.46,.52),vec3(1.18,1.21,1.23),smoothstep(.36,.84,mix(big*.5+mid*.5,thick,age))); c*=.62+.72*fine; // thin water lets the green behind it through, thick water is white
        c+=show(vP.y)*uNight*(.16+.62*smoothstep(.35,.85,thick))*(.55+.45*smoothstep(22.,3.,vP.y));
        gl_FragColor=vec4(c*k,k);`} }`,
  });
}

/** Spray at the foot, drops thrown up from the pool, and the fine mist that hangs round the fall. All of it follows from the time alone. */
function spray(lite) {
  const N = lite ? [9, 36, 6] : [22, 150, 14], all = N[0] + N[1] + N[2], g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(2, 2), seed = new Float32Array(all * 4); g.index = base.index; g.setAttribute('position', base.attributes.position);
  let i = 0; N.forEach((n, kind) => { for (let j = 0; j < n; j++, i++) seed.set([(j * 0.618034 + kind * 0.31) % 1, (j * 0.754878 + 0.17) % 1, (j * 0.569840 + 0.43) % 1, kind], i * 4); }); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = all;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uSun: U.uSun, uLight: U.uLight, uCloudDark: U.uCloudDark, uTime: U.uTime, uNight: U.uNight },
    vertexShader: /* glsl */`attribute vec4 aSeed; varying vec2 v; varying vec4 vS; varying vec3 vP; uniform float uTime;
      void main(){ v=position.xy; float life=aSeed.w<.5?3.4+2.2*aSeed.y:aSeed.w<1.5?.55+.40*aSeed.y:9.+5.*aSeed.y, f=uTime/life+aSeed.z, n=mod(floor(f),64.), t=fract(f), a=6.28318*fract(aSeed.x+n*.381966), r, size; vec3 c;
        if(aSeed.w<.5){ r=1.4+1.8*aSeed.y+3.4*sqrt(t); c=vec3(cos(a)*r,1.5+(.8+2.6*aSeed.z)*t,sin(a)*r); size=1.1+2.7*sqrt(t); }
        else if(aSeed.w<1.5){ float s=t*life, up=life*4.9; r=.6+2.5*fract(aSeed.z+n*.2718)+s*(.8+2.*aSeed.y); c=vec3(cos(a)*r,1.+up*s-4.9*s*s,sin(a)*r); size=.022+.030*aSeed.y; }
        else { r=2.8+2.6*aSeed.y+1.4*t; c=vec3(cos(a+t*.5)*r,17.*aSeed.z+3.5-3.*t,sin(a+t*.5)*r); size=2.4+1.8*aSeed.y; }
        vec4 m=viewMatrix*modelMatrix*vec4(c,1.); float px=-m.z*projectionMatrix[1][1]; vS=vec4(t,aSeed.w,aSeed.x,1.); if(aSeed.w>.5&&aSeed.w<1.5){ float least=max(size,-m.z/projectionMatrix[1][1]*.0011); vS.w=size/least; size=least; }
        m.xy+=v*size; vP=(modelMatrix*vec4(c,1.)).xyz+vec3(0.,v.y*size,0.); vS.w*=smoothstep(1.5,7.,-m.z); gl_Position=projectionMatrix*m; }`,
    fragmentShader: /* glsl */`${NOISE_GLSL} ${LIGHT} varying vec2 v; varying vec4 vS; varying vec3 vP;
      void main(){ float r=length(v), t=vS.x, k; if(r>1.) discard; bool drop=vS.y>.5&&vS.y<1.5;
        if(drop) k=(1.-r*r)*.75*smoothstep(0.,.08,t)*(1.-smoothstep(.75,1.,t));
        else { float n=vnoise(v*1.7+vS.z*41.+t*.6)*.6+vnoise(v*3.9+vS.z*17.-t*.8)*.4; k=pow(1.-r,1.5)*smoothstep(.12,.85,n+.25*(1.-r))*smoothstep(0.,.18,t)*pow(1.-t,1.2)*(vS.y<.5?.42:.13)*smoothstep(.95,2.3,vP.y); }
        k*=vS.w; if(k<.002) discard; vec3 c=white(.45+.8*pow(max(dot(normalize(vP-cameraPosition),uSun),0.),4.))*(drop?1.15:1.)+show(vP.y)*uNight*(drop?.6:.34); gl_FragColor=vec4(c*k,k); }`,
  }));
  m.frustumCulled = false; return m;
}

/** jewel: from airfield() in airport.js. near(d): call with the distance to the lens; the spray is only there from close by. */
export function createRain(jewel, small) {
  const o = sheets(jewel.lip, small), g = new THREE.BufferGeometry(), group = new THREE.Group(), mist = spray(small); group.name = 'rain';
  g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('aFlow', new THREE.BufferAttribute(o.flow, 3)); g.setIndex(new THREE.BufferAttribute(o.x, 1)); g.computeBoundingSphere();
  const parts = [new THREE.Mesh(g, water(false)), new THREE.Mesh(g, water(true)), mist]; parts.forEach((m, i) => { m.renderOrder = 0.96 + i * 0.01; m.matrixAutoUpdate = false; group.add(m); }); // before the glass of the dome, which is 1
  group.position.set(jewel.x, 0, jewel.z); group.updateMatrix(); group.matrixAutoUpdate = false;
  return { group, near(d) { group.visible = d < (small ? 1800 : 3600); mist.visible = d < (small ? 260 : 520); }, dispose() { for (const m of parts) m.material.dispose(); } };
}
