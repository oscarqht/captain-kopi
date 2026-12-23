import * as THREE from 'three';
import { U } from './env.js';
import { SNOW } from './snow.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a);

// Four strengths of weather on one dial (0 clear, 1 light rain, 2 heavy rain, 3 storm); changes always pass through the ones between.
// over: grey sky, cover: cloud deck, gloom: darkness, haze: extinction per metre, wind: m/s, lamps: city lights, sheet: water running over the lens
const STEPS = [
  { rain: 0, over: 0, cover: 0, gloom: 0, haze: 0, wind: 0, lamps: 0, sheet: 0, mist: 0, gust: 0, storm: 0 },
  { rain: 0.26, over: 0.74, cover: 0.78, gloom: 0.10, haze: 1.1e-4, wind: 2.5, lamps: 0, sheet: 0, mist: 0.10, gust: 0.12, storm: 0 },
  { rain: 0.66, over: 0.95, cover: 1, gloom: 0.52, haze: 3.6e-4, wind: 7, lamps: 0.30, sheet: 0.42, mist: 0.42, gust: 0.45, storm: 0 },
  { rain: 1, over: 1, cover: 1, gloom: 1, haze: 5.6e-4, wind: 16, lamps: 0.62, sheet: 1, mist: 0.62, gust: 1, storm: 1 },
];
// Snow is a dial of its own, laid over the one above. The air cools quickly to freezing, then keeps getting colder while it snows.
const SNOWY = { rain: 0, over: 0.97, cover: 1, gloom: 0.12, haze: 3.4e-4, wind: 4.5, lamps: 0.24, sheet: 0, mist: 0.05, gust: 0.10, storm: 0 };
const WARM = { day: 31, golden: 29, dusk: 28, night: 26 }, COLDEST = { day: -14, golden: -14, dusk: -16, night: -18 }; // sea level, Celsius
export const WEATHERS = { clear: 'Clear', light: 'Light rain', heavy: 'Heavy rain', storm: 'Storm', snow: 'Snow', front: 'Passing storm' };
export const WEATHER_ORDER = Object.keys(WEATHERS);
const LEVEL = { clear: 0, light: 1, heavy: 2, storm: 3, snow: 0 };
const FRONT = [[0, 0.5], [10, 1], [35, 1], [55, 2], [85, 2], [105, 3], [175, 3], [195, 2], [215, 1], [240, 0], [285, 0], [300, 0.5]]; // seconds, level

export function createWeather(env, depth, reversed) {
  const scene = new THREE.Scene(), res = { value: new THREE.Vector2(1, 1) }, tDepth = { value: depth };
  const HID = `float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r; if(${reversed ? 'z>gl_FragCoord.z' : 'z<gl_FragCoord.z'}) discard;`;
  // Widens a segment to a soft line at least a pixel or so wide; both ends are clipped in front of the camera.
  const LINE = /* glsl */`uniform vec2 uRes; varying vec2 v; varying float vA;
    void line(vec3 a,vec3 b,float w,float minPx){ const float N=-.7; vA=1.; if(a.z>N&&b.z>N){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; } if(a.z>N) a=mix(b,a,(N-b.z)/(a.z-b.z)); if(b.z>N) b=mix(a,b,(N-a.z)/(b.z-a.z));
      vec4 A=projectionMatrix*vec4(a,1.),B=projectionMatrix*vec4(b,1.); vec2 h=uRes*.5, d=(B.xy/B.w-A.xy/A.w)*h; float l=length(d); d=l>.01?d/l:vec2(0.,1.); vec4 P=position.y<.5?A:B; float px=w*projectionMatrix[1][1]*h.y/P.w, W=max(px,minPx); vA=min(1.,px/minPx+.12);
      P.xy+=(vec2(d.y,-d.x)*position.x*W+d*(position.y*2.-1.)*W)/h*P.w; gl_Position=P; v=position.xy; }`;
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };
  const OVER = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

  // ---------------------------------------------------------------- falling rain
  // Drops live in two boxes that wrap around the camera. Each is drawn along its path relative to the moving camera, so speed turns rain into streaks.
  const N = 11000, seeds = new Float32Array(N * 4).map(() => Math.random()), rg = quad(); rg.setAttribute('aS', new THREE.InstancedBufferAttribute(seeds, 4)); rg.instanceCount = 0;
  const R = { uRes: res, tDepth, uOff: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uA: { value: 1 } };
  const rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({
    ...OVER, uniforms: R,
    vertexShader: `attribute vec4 aS; uniform vec3 uOff,uRel,uFwd; varying float vF; ${LINE}
      void main(){ bool far=aS.w>.52; float L=far?144.:36.; vec3 c=uFwd*L*.42, p=(fract(aS.xyz+(uOff-c)/L)-.5)*L; float e=max(abs(p.x),max(abs(p.y),abs(p.z)))/L; p+=c;
        float s=length(uRel), T=max(.017,.42/max(s,1.)); mat3 V=mat3(viewMatrix); vec3 a=V*p,b=V*(p-uRel*T*(far?1.5:1.)*(.7+.6*fract(aS.w*37.)));
        vF=smoothstep(.5,.40,e)*smoothstep(1.,3.5,-a.z)*(far?.62:1.); line(a,b,far?.013:.0062,far?.95:1.15); }`,
    fragmentShader: `varying vec2 v; varying float vA,vF; uniform vec2 uRes; uniform sampler2D tDepth; uniform vec3 uCol; uniform float uA;
      void main(){ ${HID} float a=(1.-v.x*v.x)*smoothstep(0.,.25,v.y)*smoothstep(1.,.55,v.y)*vA*vF*uA; gl_FragColor=vec4(uCol*a,a*.75); }`,
  })); rain.frustumCulled = false; rain.renderOrder = 2; rain.visible = false; scene.add(rain);

  // ---------------------------------------------------------------- falling snow
  // Same wrapping boxes, but slow, fluttering flakes that only smear into short streaks at flying speed.
  const NS = 13000, sg = quad(); sg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(NS * 4).map(() => Math.random()), 4)); sg.instanceCount = 0;
  const F = { uRes: res, tDepth, uT: { value: 0 }, uOff: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uFwd: R.uFwd, uCol: { value: new THREE.Color() } };
  const snow = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    ...OVER, uniforms: F,
    vertexShader: `attribute vec4 aS; uniform vec3 uOff,uRel,uFwd; uniform float uT; varying float vF; ${LINE}
      void main(){ float L=aS.w<.42?24.:aS.w<.78?72.:144., k=fract(aS.w*91.7); vec3 c=uFwd*L*.42, fl=vec3(sin(uT*(1.1+k)+k*40.),.35*sin(uT*.9+k*70.),cos(uT*(1.4-.5*k)+k*25.))*(.22+.35*k);
        vec3 p=(fract(aS.xyz+(uOff+fl-c)/L)-.5)*L; float e=max(abs(p.x),max(abs(p.y),abs(p.z)))/L; p+=c; mat3 V=mat3(viewMatrix); vec3 a=V*p,b=V*(p-uRel*.0075);
        vF=smoothstep(.5,.38,e)*smoothstep(.9,3.,-a.z)*(.65+.35*k); line(a,b,(L<30.?.012:.021)*(.7+.8*k),1.15); }`,
    fragmentShader: `varying vec2 v; varying float vA,vF; uniform vec2 uRes; uniform sampler2D tDepth; uniform vec3 uCol;
      void main(){ ${HID} float y=2.*v.y-1., a=smoothstep(1.,.12,v.x*v.x+y*y)*vA*vF*.92; gl_FragColor=vec4(uCol*a,a); }`,
  })); snow.frustumCulled = false; snow.renderOrder = 2; snow.visible = false; scene.add(snow);

  // ---------------------------------------------------------------- lightning
  const SEG = 220, bg = quad(), bA = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4), bB = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4); bg.setAttribute('aA', bA); bg.setAttribute('aB', bB); bg.instanceCount = 0;
  const B = { uRes: res, tDepth, uE: { value: 0 } };
  const bolt = new THREE.Mesh(bg, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: B,
    vertexShader: `attribute vec4 aA,aB; varying float vK; ${LINE} void main(){ vK=aB.w; line((viewMatrix*vec4(aA.xyz,1.)).xyz,(viewMatrix*vec4(aB.xyz,1.)).xyz,aA.w,1.7); }`,
    fragmentShader: `varying vec2 v; varying float vA,vK; uniform vec2 uRes; uniform sampler2D tDepth; uniform float uE; void main(){ ${HID} float a=1.-abs(v.x); gl_FragColor=vec4(vec3(.72,.82,1.)*a*a*uE*vK*(.35+.65*vA),0.); }`,
  })); bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
  const fork = (x, z) => {
    let n = 0; const walk = (px, py, pz, floor, w, k, depthLeft) => { let dx = rnd(-0.4, 0.4), dz = rnd(-0.4, 0.4); while (py > floor && n < SEG) { const s = rnd(14, 34); dx = clamp(dx * 0.72 + rnd(-0.75, 0.75), -1.4, 1.4); dz = clamp(dz * 0.72 + rnd(-0.75, 0.75), -1.4, 1.4); const X = px + dx * s, Y = py - s, Z = pz + dz * s; bA.setXYZW(n, px, py, pz, w); bB.setXYZW(n, X, Y, Z, k * smoothstep(py, 1010, 860)); n++; px = X; py = Y; pz = Z; if (depthLeft && Math.random() < 0.13) walk(px, py, pz, Math.max(20, py - rnd(120, 420)), w * 0.45, k * 0.38, depthLeft - 1); } };
    walk(x, 1000, z, 2, 1.5, 1, 2); bg.instanceCount = n; bA.needsUpdate = bB.needsUpdate = true;
  };

  // ---------------------------------------------------------------- state
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), P = { ...STEPS[0] }, wind = new THREE.Vector3(), vel = new THREE.Vector3(), rel = new THREE.Vector3(), last = new THREE.Vector3(), off = new THREE.Vector3(), tmp = new THREE.Vector3(), inv = new THREE.Quaternion(), dir = new THREE.Vector3();
  let name = 'clear', level = 0, frontT = 0, wet = 0, flash = null, nextFlash = 3, seen = false, snowL = 0, seaT = 29, temp = 29, pack = 0, onPlane = 0, frost = 0, wetP = 0, grip = 1; const thunder = [];
  const offS = new THREE.Vector3();
  const glass = { snow: 0, melt: 0, frost: 0, thaw: 1, lit: new THREE.Color(), rain: 0, sheet: 0, mist: 0, gx: 0, gy: -1, fx: 0, fy: 0.5, air: 0, spec: new THREE.Color() };
  const front = (t) => { t %= 300; let i = 0; while (FRONT[i + 1][0] < t) i++; const [a, x] = FRONT[i], [b, y] = FRONT[i + 1]; return lerp(x, y, (t - a) / (b - a)); };
  const strike = (camera, power = 1) => {
    camera.getWorldDirection(dir); const hit = Math.random() < 0.72, a = Math.atan2(dir.x, -dir.z) + (Math.random() < 0.8 ? rnd(-0.55, 0.55) : rnd(-3.1, 3.1)), d = rnd(1300, 4600), x = camera.position.x + Math.sin(a) * d, z = camera.position.z - Math.cos(a) * d;
    if (hit) fork(x, z); U.uBoltDir.value.set(Math.sin(a), 0.16, -Math.cos(a)).normalize(); flash = { t: 0, hit, power: power * (hit ? 1 : 0.55) * lerp(1.15, 0.6, (d - 1300) / 3300) }; thunder.push({ in: d / 520, d }); return d;
  };
  // Two strokes at most, well under the three flashes a second that can trouble sensitive players; a single soft swell for reduced motion.
  const glow = (t) => (calm.matches ? 0.35 * Math.exp(-((t - 0.25) ** 2) / 0.02) : t < 0.42 ? Math.exp(-t * 9) : 0.8 * Math.exp(-(t - 0.42) * 6));

  return {
    scene, glass, state: P, strike, get name() { return name; }, get level() { return level; }, get wet() { return wet; }, get temp() { return temp; }, get snow() { return glass.snow; }, get visible() { return rain.visible || snow.visible || bolt.visible; },
    set(n, now) { name = n; if (n === 'front') frontT = now ? 0 : level > 0.4 ? 35 : 0; if (now) { level = n === 'front' ? 0.5 : LEVEL[n]; wet = level ? 1 : 0; if (n === 'snow') this.settle(-4, 0.6); else { snowL = pack = onPlane = frost = 0; wetP = LEVEL[n] ? 1 : 0; seaT = WARM[env.time]; } } },
    /** Jump to settled snow at a sea-level temperature: cover 0..1 on the city and the plane. */
    settle(t, cover) { snowL = 1; seaT = temp = t; pack = onPlane = cover; frost = 1 - smoothstep(t, -13, -1.5); },
    /** A barrel roll throws off most of the snow and water lying on the vehicle. */
    shake() { onPlane *= 0.35; wetP *= 0.5; },
    /** How much snow a vehicle can hold, 0..1: a flapping rug keeps less than a wing. */
    set grip(v) { grip = v; }, get onVehicle() { return { snow: onPlane, wet: wetP, falling: glass.snow, rain: glass.rain }; },
    resize(w, h) { res.value.set(w, h); },
    /** freeze stops the rain in mid-air (paused) while the sky keeps changing. Returns thunder that has just reached the plane. */
    update(dt, camera, speed, freeze) {
      if (name === 'front' && !freeze) frontT += dt; const target = name === 'front' ? front(frontT) : LEVEL[name]; level += clamp(target - level, -0.42 * dt, 0.42 * dt);
      const i = Math.min(2, Math.floor(level)), f = level - i; for (const k in P) P[k] = lerp(STEPS[i][k], STEPS[i + 1][k], f);
      const snowing = name === 'snow'; snowL = clamp(snowL + (snowing ? 0.16 : -0.22) * dt, 0, 1); for (const k in P) P[k] = Math.max(P[k], SNOWY[k] * snowL);
      wet = clamp(wet + (P.rain > 0.05 ? 0.16 * (0.3 + P.rain) : -0.035) * dt, 0, 1);
      // Climb through the deck and you come out above the weather.
      const y = camera.position.y, under = 1 - smoothstep(y, 980, 1420), sky = 1 - smoothstep(y, 1330, 1620), rainNow = P.rain * under;

      // Air temperature (6.5 degrees colder per kilometre up), then what settles, freezes and melts.
      const sd = freeze ? 0 : dt, goal = snowing ? COLDEST[env.time] : WARM[env.time]; seaT += clamp(goal - seaT, -(seaT > 1 ? 3.2 : 0.13) * sd, 1.5 * sd); temp = seaT - Math.max(0, y) * 0.0065;
      const falling = snowL * (1 - smoothstep(seaT, 1, 5)), flakes = falling * under, cap = grip * (1 - 0.38 * smoothstep(speed ?? 0, 60, 160));
      pack = clamp(pack + (seaT < 1.5 ? falling / 80 : -1 / 26) * sd, 0, 1);
      onPlane = clamp(onPlane + (temp > 2 ? -1 / 14 : onPlane > cap ? -1 / 16 : flakes / 60) * sd, 0, 1);
      wetP = clamp(wetP + (rainNow > 0.02 && temp > 0 ? 0.05 + 0.3 * rainNow : temp > 0.5 && onPlane > 0.02 ? 0.09 : -(0.03 + 0.0004 * (speed ?? 0))) * sd, 0, 1); // rain and meltwater, blown dry in flight
      frost += clamp((1 - smoothstep(temp, -13, -1.5)) - frost, -sd / 9, sd / 20);
      SNOW.uSnow.value = pack; SNOW.uSnowP.value = onPlane; SNOW.uWetP.value = wetP; SNOW.uFlow.value = (SNOW.uFlow.value + sd * (0.25 + (speed ?? 0) * 0.05)) % 1000; SNOW.uRime.value = frost; SNOW.uIce.value = Math.min(pack * 1.5, 1 - smoothstep(seaT, -12, -3));

      // lightning
      if (P.storm > 0.55 && !freeze && (nextFlash -= dt) < 0) { strike(camera); nextFlash = rnd(4.5, 12); }
      let e = 0; if (flash) { if (!freeze) flash.t += dt; e = glow(flash.t) * flash.power; if (flash.t > 1.5) flash = null; } const lit = U.uOverCol.value; U.uBolt.value = e * (0.30 + 0.9 * lit.g); bolt.visible = !!flash?.hit && e > 0.02; B.uE.value = e * 46;
      env.setWeather({ over: P.over * sky, gloom: P.gloom * sky, cover: P.cover, haze: P.haze * lerp(0.08, 1, under), lamps: P.lamps, bolt: e * 1.5 }); U.uRain.value = rainNow; U.uWet.value = wet; U.uGust.value = P.gust;
      const boom = []; if (!freeze) for (let k = thunder.length; k--;) if ((thunder[k].in -= dt) < 0) boom.push(thunder.splice(k, 1)[0]);

      // rain relative to the camera
      const t = U.uTime.value; wind.set(P.wind * (0.8 + 0.35 * Math.sin(t * 0.37)), -9.4, P.wind * 0.45 * Math.sin(t * 0.21 + 1)); if (dt > 0) { tmp.copy(camera.position).sub(last).divideScalar(dt); if (seen && tmp.length() < 260) vel.lerp(tmp, 1 - Math.exp(-dt * 14)); last.copy(camera.position); seen = true; } if (freeze) vel.multiplyScalar(0.9);
      rel.copy(wind).sub(vel); if (!freeze) off.addScaledVector(wind, dt); for (const k of ['x', 'y', 'z']) off[k] %= 144;
      for (const k of ['x', 'y', 'z']) R.uOff.value[k] = (off[k] - camera.position[k]) % 144; R.uRel.value.copy(rel); camera.getWorldDirection(R.uFwd.value);
      rain.visible = rainNow > 0.01; rg.instanceCount = Math.round(N * clamp(rainNow * (0.30 + 0.70 * rainNow), 0, 1)); R.uA.value = 0.30 + 0.24 * rainNow; R.uCol.value.copy(lit).multiplyScalar(1.45); R.uCol.value.r += 0.035 * U.uNight.value + e * 0.5; R.uCol.value.g += 0.030 * U.uNight.value + e * 0.6; R.uCol.value.b += 0.026 * U.uNight.value + e * 0.7;

      // snow drifts on the same wind but sinks slowly
      if (!freeze) { offS.x += wind.x * dt; offS.y -= 1.7 * dt; offS.z += wind.z * dt; F.uT.value += dt; } for (const k of ['x', 'y', 'z']) { offS[k] %= 144; F.uOff.value[k] = (offS[k] - camera.position[k]) % 144; }
      F.uRel.value.set(wind.x, -1.7, wind.z).sub(vel); snow.visible = flakes > 0.01; sg.instanceCount = Math.round(NS * clamp(flakes, 0, 1)); F.uCol.value.copy(lit).multiplyScalar(1.75); F.uCol.value.r += 0.05 * U.uNight.value; F.uCol.value.g += 0.045 * U.uNight.value; F.uCol.value.b += 0.04 * U.uNight.value;
      glass.snow = flakes; glass.melt = 0.30 * flakes * smoothstep(temp, -4, 0.5); glass.frost = frost; glass.thaw = smoothstep(temp, -0.5, 5); glass.lit.copy(lit).multiplyScalar(1.35).addScalar(0.012 * U.uNight.value);

      // the same wind and gravity, seen from the lens: where water runs, and the point the airstream spreads out from
      inv.copy(camera.quaternion).invert(); tmp.set(0, -1, 0).applyQuaternion(inv); glass.gx = tmp.x; glass.gy = tmp.y; tmp.copy(vel).applyQuaternion(inv); const sp = vel.length(), tan = Math.tan((camera.fov * Math.PI) / 360) * 2, zf = Math.max(0.12 * sp, -tmp.z, 0.5);
      glass.air = clamp(((speed ?? sp) / 105) ** 1.6, 0, 1.5); glass.fx = camera.aspect / 2 + clamp(tmp.x / zf / tan, -3, 3); glass.fy = 0.5 + clamp(tmp.y / zf / tan, -3, 3);
      glass.rain = rainNow; glass.sheet = P.sheet * under; glass.mist = P.mist * under; glass.spec.copy(lit).multiplyScalar(1.5).addScalar(0.02 + e); return boom;
    },
  };
}
