import * as THREE from 'three';
import { NOISE_GLSL } from './env.js';

// Rainwater on the camera glass. Positions are in screen heights: x runs 0..aspect, y runs 0..1 upwards.
//   beads  small drops that stay put, dry out slowly and get swept up by bigger ones
//   drops  heavy drops, simulated one by one: they stick, slip, merge and leave beads behind
//   flow   a thin film pushed along by gravity and the airstream (r = depth, g = freshly wiped glass)
const LIVE = 260, STAMPS = 420, MAX_R = 0.042;
const ease = (r, dt) => 1 - Math.exp(-r * dt), rnd = (a = 1, b = 0) => b + Math.random() * (a - b);

/** Instanced teardrops: aP = x, y, radius, tail length; aD = heading x, y, strength, seed. */
function batch(max, material) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]);
  const P = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), D = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', P); g.setAttribute('aD', D); g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, material), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh); let n = 0;
  return {
    mesh, scene, reset() { n = 0; }, get count() { return n; },
    add(x, y, r, tail, dx, dy, k, s) { if (n >= max) return; P.setXYZW(n, x, y, r, tail); D.setXYZW(n, dx, dy, k, s); n++; },
    commit() { g.instanceCount = n; P.needsUpdate = D.needsUpdate = true; return n; },
  };
}

export function createLens(renderer, mk, pass) {
  const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const beads = new THREE.WebGLRenderTarget(4, 4, HF), drops = new THREE.WebGLRenderTarget(4, 4, HF), flow = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, HF)); let cur = 0;
  const uAsp = { value: 1 };

  const vertexShader = `attribute vec4 aP,aD; uniform float uAsp; varying vec2 v; varying vec4 vD; varying float vR;
    void main(){ v=position.xy; vD=aD; vR=aP.z; vec2 e=aD.xy, s=vec2(e.y,-e.x); vec2 p=aP.xy+s*v.x*aP.z+e*v.y*aP.z*(v.y<0.?aP.w:1.); gl_Position=vec4(p.x/uAsp*2.-1.,p.y*2.-1.,0.,1.); }`;
  const SHAPE = `varying vec2 v; varying vec4 vD; varying float vR;
    vec3 shape(){ vec2 q=v; if(q.y<0.) q.x/=mix(1.,.42,-q.y); float a=atan(q.y,q.x); q*=1.+.10*sin(a*2.+vD.w*40.)+.06*sin(a*3.+vD.w*90.); float h=max(0.,1.-dot(q,q)); vec2 e=vD.xy; return vec3(vec2(e.y,-e.x)*q.x+e*q.y,h); }`;
  const sprite = (body, blend) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: `${SHAPE} void main(){ vec3 s=shape(); if(s.z<=0.) discard; ${body} }`, uniforms: { uAsp }, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, ...blend });
  const OVER = { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, WIPE = { blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, ADD = { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const water = 'float h=s.z*min(vD.z,1.); gl_FragColor=vec4(s.xy*h,vR*h,h);';
  const live = batch(LIVE, sprite(water, OVER)), stamp = batch(STAMPS, sprite(water, OVER)), wipe = batch(STAMPS, sprite('gl_FragColor=vec4(0.,0.,0.,smoothstep(0.,.45,s.z));', WIPE));
  const liveMat = live.mesh.material, wakeMat = sprite('gl_FragColor=vec4(s.z*.10,s.z*.32,0.,0.)*clamp(vD.z-1.,0.,1.);', ADD);

  const dry = mk('uniform float uK; void main(){ gl_FragColor=vec4(uK); }', { uK: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor });
  const flowMat = mk(NOISE_GLSL + /* glsl */`uniform sampler2D tA; uniform vec2 uG,uF; uniform float uAsp,uAir,uDt,uT,uSheet,uSlap; varying vec2 vUv;
    void main(){ vec2 A=vec2(uAsp,1.), p=vUv*A; vec4 c=texture2D(tA,vUv);
      vec2 f=uG*.42+clamp((p-uF)*uAir,-1.6,1.6); vec2 vel=f*(.16+1.15*min(c.r,1.1)); vel+=vec2(-f.y,f.x)*(vnoise(p*6.+uT*.3)-.5)*.35;
      vec4 q=texture2D(tA,(p-vel*uDt)/A);
      float gust=.35+1.3*vnoise(vec2(uT*.55,3.)), blob=smoothstep(.60,.92,vnoise(p*8.+vec2(uT*.8,-uT*.5))*.65+vnoise(p*19.-uT*.7)*.35);
      q.r=q.r*exp(-uDt*(.75+.5*(1.-uSheet)))+blob*gust*uSheet*uDt*3.4+uSlap*smoothstep(.42,.75,vnoise(p*3.2+uT))*uDt*9.;
      q.g*=exp(-uDt*.5); gl_FragColor=vec4(min(q.rg,vec2(1.4,1.)),0.,1.); }`, { tA: { value: null }, uG: { value: new THREE.Vector2(0, -1) }, uF: { value: new THREE.Vector2() }, uAsp, uAir: { value: 0 }, uDt: { value: 0 }, uT: { value: 0 }, uSheet: { value: 0 }, uSlap: { value: 0 } });

  // What the camera sees through that water: every layer bends the picture by the slope of its surface.
  const L = { tA: { value: null }, tS1: { value: null }, tS2: { value: null }, tBeads: { value: beads.texture }, tDrops: { value: drops.texture }, tFlow: { value: flow[0].texture }, uAsp, uMist: { value: 0 }, uE: { value: 0.004 }, uSpec: { value: new THREE.Color() } };
  const lensMat = mk(/* glsl */`uniform sampler2D tA,tS1,tS2,tBeads,tDrops,tFlow; uniform float uAsp,uMist,uE; uniform vec3 uSpec; varying vec2 vUv;
    vec3 view(vec2 p,float b){ return b<1.?mix(texture2D(tA,p).rgb,texture2D(tS1,p).rgb,b):mix(texture2D(tS1,p).rgb,texture2D(tS2,p).rgb,min(b-1.,1.)); }
    float film(vec2 p){ float h=texture2D(tFlow,p).r; return smoothstep(.10,.62,h)*.75+min(h,1.)*.25; }
    // a drop is a tiny wide-angle lens: it shows the world upside down, squeezed toward its rim
    vec2 bend(vec2 n,float k){ return -n*k*(.45+.95*dot(n,n)); }
    void main(){
      vec2 A=vec2(uAsp,1.), ex=vec2(uE/uAsp,0.), ey=vec2(0.,uE); vec4 b=texture2D(tBeads,vUv), d=texture2D(tDrops,vUv); vec2 fl=texture2D(tFlow,vUv).rg;
      float h=film(vUv); vec2 g=vec2(film(vUv+ex)-film(vUv-ex),film(vUv+ey)-film(vUv-ey));
      vec2 off=-g*.21; float blur=uMist*(1.-.8*clamp(fl.g*1.6,0.,1.))+h*.55;
      float ab=smoothstep(.30,.40,b.a), ad=smoothstep(.30,.38,d.a); vec2 nb=b.xy/max(b.a,.001), nd=d.xy/max(d.a,.001); float sb=b.z/max(b.a,.001), sd=d.z/max(d.a,.001);
      off=mix(off,bend(nb,.05+4.5*sb),ab); off=mix(off,bend(nd,.09+3.8*sd),ad); blur=mix(blur,.35,max(ab,ad));
      vec2 o=off/A; vec3 c;
      if(dot(off,off)>4e-6){ c.r=view(vUv+o*.965,blur).r; c.g=view(vUv+o,blur).g; c.b=view(vUv+o*1.035,blur).b; } else c=view(vUv,blur);
      c*=1.+clamp(g.y*1.5,-.3,.4)*(1.-max(ab,ad));                           // the film catches light along its upper edges
      float halo=max(smoothstep(.06,.30,b.a)*(1.-ab),smoothstep(.06,.30,d.a)*(1.-ad)); c*=1.-.16*halo;
      vec2 n=mix(nb,nd,ad); float w=max(ab,ad), rim=smoothstep(.50,.86,length(n)); c*=1.-w*rim*.50;
      c+=uSpec*w*(smoothstep(.20,.06,length(n-vec2(-.30,.44)))*.55+rim*max(-n.y,0.)*.16);
      gl_FragColor=vec4(c,1.); }`, L);

  // ---------------------------------------------------------------- the drops themselves
  let D = [], asp = 1, idle = 99, dryK = 1, beadAcc = 0, dropAcc = 0, slapT = 5, slap = 0, T = 0; const clear = new THREE.Color();
  const into = (rt, fn) => { const a = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.getClearColor(clear); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.autoClear = false; fn(); renderer.autoClear = ac; renderer.setClearColor(clear, a); };
  const nil = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), wash = () => { D = []; for (const t of [beads, drops, ...flow]) into(t, () => renderer.clear()); };

  function simulate(dt, w) {
    const air = w.air, F = (x, y) => [w.gx + Math.max(-1.7, Math.min(1.7, (x - w.fx) * air * 2.4)), w.gy + Math.max(-1.7, Math.min(1.7, (y - w.fy) * air * 2.4))];
    stamp.reset(); wipe.reset(); live.reset();
    // new water arriving: a mist of beads and a few drops big enough to run
    beadAcc += dt * w.rain * (110 + 420 * w.rain); for (; beadAcc > 1; beadAcc--) { const r = 0.0028 + 0.0082 * Math.random() ** 2.6; stamp.add(rnd(asp), rnd(), r, 1, 0, 1, rnd(1, 0.8), Math.random()); }
    dropAcc += dt * w.rain * (9 + 34 * w.rain * w.rain); for (; dropAcc > 1; dropAcc--) if (D.length < LIVE) D.push({ x: rnd(asp), y: rnd(1.04), r: 0.0095 + 0.0135 * Math.random() ** 1.8 * (0.6 + 0.6 * w.rain), vx: 0, vy: 0, age: 0, go: 0, next: rnd(0.5), left: 0, gap: 0.03, dx: 0, dy: -1, s: Math.random() });
    for (const d of D) {
      d.age += dt; if ((d.next -= dt) < 0) { d.next = rnd(1.1, 0.15); d.go = Math.random() < 0.3 ? 0.08 : rnd(1.5, 0.5); }
      const [ax, ay] = F(d.x, d.y), f = Math.hypot(ax, ay), size = d.r / 0.017, grip = f * size > 0.62 ? 1 : 0;
      const sp = grip * d.go * f * Math.min(2.4, size ** 1.5) * 0.36, k = ease(sp ? 5 : 9, dt), wob = Math.sin(d.left * 70 + d.s * 50) * 0.22;
      d.vx += ((ax / (f || 1) - (ay / (f || 1)) * wob) * sp - d.vx) * k; d.vy += ((ay / (f || 1) + (ax / (f || 1)) * wob) * sp - d.vy) * k;
      const v = Math.hypot(d.vx, d.vy), step = v * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.v = v;
      if (v > 0.012) {
        const e = ease(10, dt); d.dx += (d.vx / v - d.dx) * e; d.dy += (d.vy / v - d.dy) * e; const l = Math.hypot(d.dx, d.dy) || 1; d.dx /= l; d.dy /= l;
        wipe.add(d.x, d.y, d.r * 1.02, 1 + step / d.r, d.dx, d.dy, 1, d.s); d.left += step; d.gap -= step; d.r += step * d.r * 0.10 * w.rain;
        if (d.gap < 0) { const b = d.r * rnd(0.40, 0.16); d.gap = d.r * rnd(4.2, 1.3); stamp.add(d.x - d.dx * d.r * 1.7 + rnd(1, -1) * d.r * 0.22, d.y - d.dy * d.r * 1.7, b, rnd(1.7, 1), d.dx, d.dy, 1, Math.random()); d.r = Math.cbrt(Math.max(1e-9, d.r ** 3 - b ** 3 * 1.5)); }
      }
      if (w.rain < 0.02) d.r *= Math.exp(-dt * 0.07);
    }
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { const a = D[i], b = D[j], q = (a.r + b.r) * 0.74, dx = a.x - b.x, dy = a.y - b.y; if (!a.r || !b.r || dx * dx + dy * dy > q * q) continue; const [m, n] = a.r > b.r ? [a, b] : [b, a]; const t = n.r ** 3 / (m.r ** 3 + n.r ** 3); m.x += (n.x - m.x) * t; m.y += (n.y - m.y) * t; m.r = Math.min(MAX_R, Math.cbrt(m.r ** 3 + n.r ** 3)); m.go = Math.max(m.go, 1.1); m.next = 0.6; n.r = 0; }
    D = D.filter((d) => { if (d.r && d.r < 0.0062) { stamp.add(d.x, d.y, d.r, 1, d.dx, d.dy, 1, d.s); return false; } return d.r && d.x > -0.09 && d.x < asp + 0.09 && d.y > -0.09 && d.y < 1.09; });
    // strength above 1 marks a drop on the move, which also wets the film behind it
    for (const d of D) { const pop = d.age < 0.16 ? 1.32 - 2 * d.age : 1; live.add(d.x, d.y, d.r * 1.12 * pop, 1 + Math.min(2.6, d.v * 5.5), d.dx, d.dy, d.v > 0.03 ? 2 : 1, d.s); }
    [stamp, wipe, live].forEach((b) => b.commit());
  }

  const lens = {
    L, beads, drops, flow, wash, get active() { return idle < 26; }, get count() { return D.length; },
    resize(w, h) { const H = Math.round(Math.min(1080, Math.max(420, h * Math.min(devicePixelRatio || 1, 1.5) * 0.85))), a = w / h, W = Math.round(H * a); if (beads.width === W && beads.height === H) return; const k = a / asp; D.forEach((d) => (d.x *= k)); asp = uAsp.value = a; beads.setSize(W, H); drops.setSize(W, H); flow.forEach((f) => f.setSize(W >> 1, H >> 1)); L.uE.value = 2.4 / (H >> 1); const keep = D; wash(); D = keep; },
    /** w: rain and sheet 0..1, gx gy gravity on the glass, fx fy the point we fly toward, air airstream 0..1, spec glint colour */
    update(dt, w) {
      if (w.rain > 0.01) idle = 0; else if (idle < 99 && (idle += dt) >= 26 && idle - dt < 26) wash(); if (!lens.active) return false;
      if (dt > 0) {
        T += dt; simulate(dt, w); if (w.sheet > 0.6 && (slapT -= dt) < 0) { slapT = rnd(8, 3.5); slap = 1; } slap = Math.max(0, slap - dt * 3.2);
        const f = flowMat.uniforms; f.tA.value = flow[cur].texture; f.uG.value.set(w.gx, w.gy); f.uF.value.set(w.fx, w.fy); f.uAir.value = w.air * 1.15; f.uDt.value = Math.min(dt, 0.05); f.uT.value = T % 900; f.uSheet.value = w.sheet; f.uSlap.value = slap; cur ^= 1; pass(flowMat, flow[cur]);
        live.mesh.material = wakeMat; into(flow[cur], () => renderer.render(live.scene, nil)); live.mesh.material = liveMat;
        // Dry in visible steps: tiny multiplications would vanish in half-float rounding.
        dryK *= Math.exp(-dt * (w.rain > 0.02 ? 0.045 : 0.14)); if (dryK < 0.985) { dry.uniforms.uK.value = dryK; dryK = 1; const ac = renderer.autoClear; renderer.autoClear = false; pass(dry, beads); renderer.autoClear = ac; }
        into(beads, () => { if (wipe.count) renderer.render(wipe.scene, nil); if (stamp.count) renderer.render(stamp.scene, nil); });
        into(drops, () => { renderer.clear(); renderer.render(live.scene, nil); });
      }
      L.tFlow.value = flow[cur].texture; L.uMist.value += (w.mist - L.uMist.value) * (dt ? ease(1.2, dt) : 0); L.uSpec.value.copy(w.spec); return true;
    },
    draw(src, s1, s2, dst) { L.tA.value = src.texture; L.tS1.value = s1.texture; L.tS2.value = s2.texture; pass(lensMat, dst); },
  };
  return lens;
}
