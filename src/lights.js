import * as THREE from 'three';
import { U } from './env.js';
import { groundHeight } from './world.js';

/** Thousands of tiny lamps: what a city looks like from the air once the sun is low. */
export function createCityLights(lamps, spots) {
  const n = lamps.length + spots.length, P = new Float32Array(n * 3), C = new Float32Array(n * 4); let k = 0, s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const put = (x, y, z, c, b) => { P.set([x, y, z], k * 3); C.set([c[0], c[1], c[2], b], k * 4); k++; };
  for (const [x, z] of lamps) put(x, groundHeight(x, z) + 9, z, r() < 0.75 ? [1, 0.62, 0.28] : [1, 0.9, 0.72], 1.1);
  for (const [x, z] of spots) { const t = r(); put(x + (r() - 0.5) * 60, groundHeight(x, z) + 6 + r() * 9, z + (r() - 0.5) * 60, t < 0.62 ? [1, 0.66, 0.32] : t < 0.93 ? [1, 0.9, 0.74] : [0.7, 0.88, 1], 0.5 + r() * r() * 1.8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight, uTime: U.uTime, uPR: { value: 1 } },
    vertexShader: 'attribute vec4 aC; varying vec4 vC; uniform float uPR,uTime; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; float d=-m.z,s=5200./max(d,1.)*uPR; vC=aC; vC.a*=min(1.,s*s*.55+.12)*(.86+.14*sin(uTime*(3.+fract(position.x)*5.)+position.z))*smoothstep(25.,160.,d); gl_PointSize=clamp(s,1.7*uPR,7.*uPR); }',
    fragmentShader: 'varying vec4 vC; uniform float uNight; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); gl_FragColor=vec4(vC.rgb*vC.a*a*a*13.*uNight,1.); }',
  }));
  m.frustumCulled = false; m.renderOrder = 2; return { mesh: m, material: m.material, update(pr) { m.visible = U.uNight.value > 0; m.material.uniforms.uPR.value = pr; } }; // material: also lights the rest of the island
}

/** Up to N lit puffs of smoke. A holds x, y, z and size of each, B its age from 0 to 1 and a number of its own. */
export function createPuffs(N) {
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(2, 2); g.index = base.index; g.setAttribute('position', base.attributes.position);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); g.setAttribute('aP', A); g.setAttribute('aQ', B); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSun: U.uSun, uLight: U.uLight, uCloudDark: U.uCloudDark },
    vertexShader: 'attribute vec4 aP; attribute vec2 aQ; varying vec2 v; varying vec2 q; varying float vZ; void main(){ v=position.xy; q=aQ; vec4 m=viewMatrix*vec4(aP.xyz,1.); float c=cos(aQ.y*6.28),s=sin(aQ.y*6.28); m.xy+=v*aP.w; vZ=-m.z; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec2 v,q; varying float vZ; uniform vec3 uSun,uLight,uCloudDark;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main(){ vec2 p=v*1.9+q.y*37.; float f=n(p)*.5+n(p*2.1+5.)*.3+n(p*4.3+9.)*.2; float r=length(v)+(.5-f)*.75; float a=smoothstep(.92,.30,r); if(a<.01) discard;
        vec3 N=normalize(vec3(v+(f-.5)*.9,sqrt(max(.05,1.-dot(v,v))))); vec3 S=normalize((viewMatrix*vec4(uSun,0.)).xyz); float l=clamp(dot(N,S)*.5+.5,0.,1.); float rim=pow(max(-S.z,0.),3.)*(1.-a)*1.4;
        vec3 c=uLight*(.06+.27*l*l*(.55+.75*f)+rim*.25)+uCloudDark*(.55+.35*N.y); a*=(1.-q.x)*(1.-q.x)*.72*smoothstep(4.,16.,vZ); gl_FragColor=vec4(c*a,a); }`,
  })); m.frustumCulled = false; m.renderOrder = 4; return { mesh: m, A, B, show(n) { g.instanceCount = n; m.visible = n > 0; A.needsUpdate = B.needsUpdate = true; } };
}

/** Airshow smoke: overlapping lit puffs that swell and drift behind the vehicle. */
export function createSmoke() {
  const N = 260, Q = [], { mesh: m, A, B, show } = createPuffs(N); let acc = 0; const p = new THREE.Vector3(), last = new THREE.Vector3();
  return {
    mesh: m, clear() { Q.length = 0; },
    update(dt, fly, on) {
      p.set(...fly.rig.smoke).applyQuaternion(fly.quat).add(fly.pos); if (last.distanceTo(p) > 40) Q.length = 0;
      if (on) { acc += dt * fly.speed; const step = 3.1; while (acc > step) { acc -= step; const k = acc / Math.max(1, fly.speed); Q.push({ x: p.x - fly.fwd.x * acc, y: p.y - fly.fwd.y * acc, z: p.z - fly.fwd.z * acc, t: k, s: Math.random(), vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.3) * 1.2, vz: (Math.random() - 0.5) * 1.6 }); if (Q.length > N) Q.shift(); } } last.copy(p);
      let n = 0; for (let i = 0; i < Q.length; i++) { const q = Q[i]; q.t += dt; if (q.t > 6.5) continue; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; A.setXYZW(n, q.x, q.y, q.z, 0.55 + 4.6 * Math.pow(q.t / 6.5, 0.62) * (0.75 + q.s * 0.5)); B.setXY(n, q.t / 6.5, q.s); n++; } while (Q.length && Q[0].t > 6.5) Q.shift();
      show(n);
    },
  };
}
