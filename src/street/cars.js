import * as THREE from 'three';
import { mergeGeometries } from '../geo.js';
import { U } from '../env.js';
import { canvasTexture } from '../vehicles/common.js';
import { ROAD, ROADS, smooth, track } from './map.js';
import { nightGlow } from './kit.js';
import { buildBody, tint, wheelGeometry } from './body.js';

const { clamp, lerp } = THREE.MathUtils, ease = (r, dt) => 1 - Math.exp(-r * dt);
const WHEEL = 0.34;

/** seat: driver's hips, and how big a plush driver sits. top and grip shape the handling. */
export const MODELS = {
  hatch: { name: 'Hatchback', paint: '#9c1712', plate: 'SKP 1965 J', seat: [-0.37, 0.52, -0.22, 0.44], top: 25, power: 10.5 },
  taxi: { name: 'Taxi', paint: '#0c3f94', plate: 'SHA 8118 T', seat: [-0.38, 0.49, -0.12, 0.42], top: 24, power: 9.5, sign: 'TAXI' },
  van: { name: 'Kopi van', paint: '#e9e4d6', plate: 'GBK 88 C', seat: [-0.42, 0.86, 0.78, 0.46], top: 21, power: 8.2, panel: true },
  cabrio: { name: 'Convertible', paint: '#d08a12', plate: 'EV 7 A', seat: [-0.36, 0.44, -0.34, 0.52], top: 28, power: 12 },
};
/** Materials that mirror the street around them; index.js hands them the latest picture of it. */
export const mirrors = new Set();

let shared = null;
function parts() {
  if (shared) return shared;
  shared = {
    wheel: wheelGeometry(WHEEL - 0.005), rubber: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }), trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
    beam: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uNight; void main(){ if(uNight<.02) discard; float a=smoothstep(1.,.05,v.y)*smoothstep(0.,.10,v.y)*pow(max(0.,1.-abs(v.x-.5)*2.),.8); gl_FragColor=vec4(vec3(1.,.90,.70)*a*uNight*.20,1.); }' }),
  }; mirrors.add(shared.rubber); return shared;
}

/** Build one car facing +Z, wheels on y = 0. npc cars have dark glass and nobody visible inside. */
export function buildCar(type, paint, npc = false) {
  const d = MODELS[type], P = parts(), root = new THREE.Group(), hue = paint || d.paint, [sx0, sy0, sz0] = d.seat, { body, under, reflect, stop, shape } = buildBody(type, hue, npc, { x: sx0, y: sy0, z: sz0 }); root.add(body, under); for (const m of reflect) mirrors.add(m);
  const mesh = (g, m, p = body) => { const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; p.add(k); return k; }, { w } = shape;
  const helm = new THREE.Group(); { const rim = new THREE.Mesh(mergeGeometries([tint(new THREE.TorusGeometry(0.175, 0.015, 10, 32), '#101011'), tint(new THREE.BoxGeometry(0.32, 0.035, 0.02), '#1b1b1d'), tint(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 18).rotateX(Math.PI / 2), '#1b1b1d')]), P.trim); helm.add(rim); helm.position.set(sx0, sy0 + 0.33, sz0 + 0.47); helm.rotation.x = -0.42; body.add(helm); helm.userData.rim = rim; }
  const plate = canvasTexture(256, 64, (g) => { g.fillStyle = '#0c0d0e'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#f4f4f0'; g.font = '700 46px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(d.plate, 128, 48); }), pm = new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 }); for (const [z, r, y] of [[shape.z[1] + 0.012, 0, 0.44], [shape.z[0] - 0.012, Math.PI, type === 'van' ? 0.80 : 0.70]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.115, 0.012), pm); q.position.set(0, y, z); q.rotation.y = r; body.add(q); }
  if (d.sign) { const t = canvasTexture(256, 72, (g) => { g.fillStyle = '#fff6d8'; g.fillRect(0, 0, 256, 72); g.fillStyle = '#12305e'; g.font = '700 58px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(d.sign, 128, 56); }), m = nightGlow(new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }), 'diffuseColor.rgb*mix(.05,1.5,uNight)'); const q = mesh(new THREE.BoxGeometry(0.60, 0.15, 0.18), m); q.position.set(0, shape.roof + 0.07, -0.22); }
  if (d.panel) { const t = canvasTexture(512, 192, (g) => { g.clearRect(0, 0, 512, 192); g.fillStyle = '#8e2a1e'; g.font = '400 112px "Bowlby One", sans-serif'; g.textAlign = 'center'; g.fillText('KOPI', 256, 112); g.font = '600 38px "Barlow Semi Condensed", sans-serif'; g.fillText('strong, sweet, on time', 256, 164); }), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); for (const e of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.54), m); q.position.set(e * (w / 2 * 0.955), 1.52, -0.75); q.rotation.set(0, (e * Math.PI) / 2, 0); body.add(q); } }
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => { const hub = new THREE.Group(), m = mesh(P.wheel, P.rubber, hub); hub.position.set(sx * (w / 2 - 0.115), WHEEL, sz * shape.axle); root.add(hub); return { hub, m, front: sz > 0 }; });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.03, 8.6), P.beam); beam.renderOrder = 1; root.add(beam); const trim = body.children.filter((o) => o.isMesh && o.material.map);
  return { type, def: d, root, body, wheels, helm, seat: d.seat, roof: shape.roof, length: shape.z, brake(on) { stop.value = on ? 1 : 0; },
    /** Leave out what would not show: headlight pools by day, lettering across the square. */
    trim(eye, range = 1) {
      const d = Math.hypot(root.position.x - eye.x, root.position.z - eye.z);
      root.visible = range === 1 || d < 340 * range;
      beam.visible = U.uNight.value > 0.02;
      helm.visible = range === 1 || d < 42;
      for (const o of trim) o.visible = d < 42;
    } };
}

/** Handling for one drivable car: quick steering, a loose tail under the handbrake, and walls that shove rather than stop. */
export function createCar(type, x, z, yaw, paint) {
  const c = { ...buildCar(type, paint), x, z, yaw, vx: 0, vz: 0, steer: 0, roll: 0, dive: 0, spin: 0, slip: 0, hit: 0, home: [x, z, yaw] };
  Object.defineProperty(c, 'speed', { get: () => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw) });
  c.place = (nx, nz, nyaw) => { c.x = nx; c.z = nz; c.yaw = nyaw; c.vx = c.vz = c.steer = c.slip = 0; };
  c.spots = () => [-1.25, 0, 1.25].map((o) => [c.x + Math.sin(c.yaw) * o, c.z + Math.cos(c.yaw) * o, o]);
  /** inp: { gas -1..1, turn -1..1 (right positive), hand }. world supplies map, solids(x, z, r) and other cars. */
  c.step = (dt, inp, world) => {
    const { M } = world, d = c.def; c.hit = 0;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let f = c.vx * fx + c.vz * fz, s = -c.vx * fz + c.vz * fx; // s: sideways, positive to the right
    const gas = inp.gas || 0; if (gas > 0) f += (f < 0 ? 24 : d.power * (1 - clamp(f / d.top, 0, 1) ** 2)) * gas * dt; else if (gas < 0) f += (f > 0.4 ? -25 : -7 * (1 - clamp(-f / 7.5, 0, 1))) * -gas * dt;
    f *= Math.exp(-dt * (gas ? 0.05 : 0.55)); if (inp.hand) f *= Math.exp(-dt * 1.3); if (!gas && Math.abs(f) < 0.12) f = 0; if (M.at(M.road, c.x, c.z) > 0.5 && Math.abs(f) > 13) f *= Math.exp(-dt * 1.1); // paving is slower than tarmac
    s *= Math.exp(-dt * (inp.hand ? 1.9 : 8.5)); c.slip = Math.abs(s);
    c.steer += (clamp(inp.turn || 0, -1, 1) - c.steer) * ease(inp.turn ? 7.5 : 10, dt); const v = Math.abs(f), reach = Math.min(1, v / 5) * lerp(2.25, 0.92, clamp((v - 5) / 20, 0, 1)) * (inp.hand ? 1.5 : 1); c.yaw -= c.steer * reach * Math.sign(f || 1) * dt;
    const gx = Math.sin(c.yaw), gz = Math.cos(c.yaw), keep = inp.hand ? 0.35 : 0.86, wx = f * fx - s * fz, wz = f * fz + s * fx; c.vx = lerp(wx, f * gx - s * gz, keep); c.vz = lerp(wz, f * gz + s * gx, keep); // momentum follows the nose
    c.x += c.vx * dt; c.z += c.vz * dt; const n = { x: 0, z: 0 };
    const push = (o, nx, nz, depth, soft = 0) => { c.x += nx * depth; c.z += nz * depth; const vn = c.vx * nx + c.vz * nz; if (vn < 0) { c.hit = Math.max(c.hit, -vn); c.vx -= nx * vn * (1.18 - soft); c.vz -= nz * vn * (1.18 - soft); } if (o) c.yaw += clamp((nx * Math.cos(c.yaw) - nz * Math.sin(c.yaw)) * o * depth * 0.55, -0.05, 0.05); };
    for (let k = 0; k < 2; k++) {
      for (const [x, z, o] of c.spots()) { const room = M.at(M.wheel, x, z) - 1.02; if (room < 0) { M.slope(M.wheel, x, z, n); push(o, n.x, n.z, Math.min(0.6, -room)); } }
      for (const [x, z, o] of c.spots()) for (const q of world.solids(x, z, 1.5)) { const dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz) || 1e-3, r = q.r + 0.94; if (l < r) push(o, dx / l, dz / l, r - l); }
      for (const other of world.cars) if (other !== c && Math.hypot(other.x - c.x, other.z - c.z) < 5) for (const [x, z, o] of c.spots()) for (const [X, Z] of other.spots()) { const dx = x - X, dz = z - Z, l = Math.hypot(dx, dz) || 1e-3; if (l < 1.86) { const vn = (c.vx * dx + c.vz * dz) / l; if (vn < 0 && other.step) { other.vx += (dx / l) * vn * 0.5; other.vz += (dz / l) * vn * 0.5; } push(o, dx / l, dz / l, (1.86 - l) * 0.6, 0.3); } } // parked cars roll away when bumped
    }
    c.roll += (clamp(c.steer * v * 0.004 + s * 0.012, -0.07, 0.07) - c.roll) * ease(7, dt); c.dive += (clamp(-gas * 0.02 * (f * gas < 0 ? 2.2 : 1), -0.05, 0.05) - c.dive) * ease(6, dt); c.brake(gas < 0 && f > 0.6 || !!inp.hand);
  };
  c.settle = (M, dt) => { const h = (o) => Math.min(0.2, M.height(c.x + Math.sin(c.yaw) * o, c.z + Math.cos(c.yaw) * o)), a = h(1.24), b = h(-1.24); c.y = c.y === undefined ? (a + b) / 2 : c.y + ((a + b) / 2 - c.y) * ease(14, dt); c.root.position.set(c.x, c.y, c.z); c.root.rotation.set(-Math.atan2(a - b, 2.48), c.yaw, 0, 'YXZ'); c.body.rotation.set(c.dive, 0, c.roll); c.spin += (c.speed / WHEEL) * dt; for (const w of c.wheels) { w.hub.rotation.y = w.front ? -c.steer * 0.5 : 0; w.m.rotation.x = c.spin; } c.helm.userData.rim.rotation.z = c.steer * 1.5; };
  return c;
}

/** Everyday traffic circling the quarter. It keeps left, stops at red, and never drives into you. */
export function createTraffic(M, scene, crossings, signal, rnd) {
  const R = (i) => ROADS[i].p, rev = (p) => [...p].reverse(), quay = [...R(0).slice(4), ...R(1).slice(1, 7)], back = [...R(2), ...R(3).slice(1, 12)];
  const shift = (p, o) => p.map((a, i) => { const q = p[Math.max(0, i - 1)], r = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [a[0] - ((r[1] - q[1]) / l) * o, a[1] + ((r[0] - q[0]) / l) * o]; });
  const loops = [ // positive offsets are to the driver's right
    [...shift(quay, 4.5), ...shift([[-688, 95], [-702, 90], [-714, 86]], 0), ...shift(back, 4.5), [-524, -319]], // outer lane, so there is always one free to overtake in
    [...shift(quay, -1.7), ...shift([[-690, 96], [-702, 92], [-718, 88], ...R(5).slice(2)], -2.0), ...shift(R(6).slice(1), -2.0), ...shift(R(7).slice(1), -2.0), ...shift(R(8).slice(1, 7), -2.0), ...shift(rev(R(9)).slice(1), -2.0), ...shift(rev(R(10)).slice(1), -2.0), ...shift(rev(R(11)).slice(1, 6), -2.0), [-592, -185], ...shift(R(3).slice(5, 12), -1.7), [-524, -321]],
  ].map((p) => { const T = track(smooth(p, 3, true), true); T.stops = []; for (const c of crossings) if (c.w > 10) for (let s = 0, was = 0; s < T.L; s += 0.5) { const a = T.at(s), to = (c.x - a.x) * a.dx + (c.z - a.z) * a.dz, off = Math.abs((c.x - a.x) * a.dz - (c.z - a.z) * a.dx); if (off < c.w / 2 && was > 5.4 && to <= 5.4 && to > 4) T.stops.push(s); was = off < c.w / 2 ? to : 0; } return T; });
  const kinds = [['hatch', '#e9e9ea'], ['taxi', null], ['hatch', '#2b4a8a'], ['van', '#dfe6e6'], ['hatch', '#5a5f66'], ['taxi', '#e0a21c'], ['hatch', '#1f6b52'], ['taxi', null], ['hatch', '#c9ccd0'], ['van', '#c9d9c4'], ['hatch', '#7a2430'], ['taxi', null]];
  const list = kinds.map(([type, paint], i) => { const T = loops[i % 2], c = { ...buildCar(type, paint, true), T, s: ((i >> 1) / 6) * T.L + rnd() * 12, v: 6, cruise: 7.5 + rnd() * 2.6, spin: 0, x: 0, z: 0, yaw: 0, held: 0 }; c.spots = () => [-1.25, 0, 1.25].map((o) => [c.x + Math.sin(c.yaw) * o, c.z + Math.cos(c.yaw) * o, o]); scene.add(c.root); return c; });
  return {
    list, loops,
    update(dt, t, blocks) { // blocks: [{ x, z, r }] things to stop for
      for (const c of list) {
        let want = c.cruise; const a = c.T.at(c.s), b = c.T.at(c.s + 7), bend = Math.abs(a.dx * b.dz - a.dz * b.dx); want *= 1 - 0.52 * clamp(bend * 1.4, 0, 1);
        for (const s of c.T.stops) { const gap = ((s - c.s) % c.T.L + c.T.L) % c.T.L; if (signal.state !== 2 && gap < 26 && (gap > 2.5 || c.v < 1)) want = Math.min(want, Math.max(0, gap - 2.4) * 0.8); }
        const see = (x, z, r) => { const dx = x - c.x, dz = z - c.z, ahead = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), side = Math.abs(-dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)); if (ahead > 0 && ahead < 19 + r && side < 1.25 + r) want = Math.min(want, Math.max(0, ahead - r - 3.6) * 0.9); };
        for (const q of blocks) see(q.x, q.z, q.r); for (const q of list) if (q !== c && (q.T !== c.T || ((q.s - c.s) % c.T.L + c.T.L) % c.T.L < c.T.L / 2)) see(q.x, q.z, 1.5);
        c.held = c.v < 0.3 ? c.held + dt : 0; if (c.held > 14 && signal.state === 2 && !blocks.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 12)) want = Math.max(want, 2.5); // two cars waiting for each other: one goes
        c.v += clamp(want - c.v, -11 * dt, 3.2 * dt); if (c.v < 0.02) c.v = 0; c.s = (c.s + c.v * dt) % c.T.L; const p = c.T.at(c.s), n = c.T.at(c.s + 1.4), yaw = Math.atan2(n.x - p.x, n.z - p.z); c.x = p.x; c.z = p.z; c.yaw = c.ready ? c.yaw + Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * ease(9, dt) : yaw; c.ready = true;
        c.brake(want < c.v - 0.4 || c.v < 0.2); c.root.position.set(c.x, ROAD, c.z); c.root.rotation.y = c.yaw; c.spin += (c.v / WHEEL) * dt; for (const w of c.wheels) w.m.rotation.x = c.spin;
      }
    },
  };
}
