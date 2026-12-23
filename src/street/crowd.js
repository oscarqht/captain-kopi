import * as THREE from 'three';
import { createExtra } from './extras.js';
import { ROADS, track } from './map.js';
import { contour } from './ground.js';

/** Passers-by who stroll the promenade and pavements and hop clear of cars. posts are people who stay put. */
export function createCrowd(M, posts, rnd, free, count = 30) {
  const N = count + posts.length, group = new THREE.Group();
  // pavements beside the streets, plus the promenade
  const paths = [], split = (pts) => { let run = []; const end = () => { if (run.length > 12) paths.push(track(run)); run = []; }; for (const p of pts) (free(p[0], p[1], 0.8) && M.at(M.road, p[0], p[1]) > 1.2 ? run.push(p) : end()); end(); };
  for (const r of ROADS) for (const side of [-1, 1]) { const T = track(r.line), p = []; for (let s = 0; s < T.L; s += 2) { const a = T.at(s), o = side * (r.w / 2 + 3.1); p.push([a.x - a.dz * o, a.z + a.dx * o]); } split(p); }
  for (const l of contour(M, M.edge, 4.4, (x, z) => M.at(M.lift, x, z) > 0.4)) split(l); split(Array.from({ length: 60 }, (_, i) => [-793 + i * 0.05, -146 + i * 2.1]));
  const total = paths.reduce((s, p) => s + p.L, 0), folk = [];
  for (let i = 0; i < N; i++) {
    const post = posts[i - count]; let f; if (post) f = { x: post.x, z: post.z, yaw: post.yaw || 0, post, v: 0 }; else { let r = rnd() * total, T = paths[0]; for (const p of paths) { if (r < p.L) { T = p; break; } r -= p.L; } f = { T, s: r, dir: rnd() < 0.5 ? 1 : -1, x: 0, z: 0, yaw: 0, v: 1.0 + rnd() * 0.5 }; }
    Object.assign(f, { ox: 0, oz: 0, hop: 0, cheer: 0 }); f.man = createExtra(i, rnd, post ? { kind: post.kind, top: post.top } : {}); f.man.root.scale.setScalar((rnd() < 0.14 ? 0.44 : 0.545) + rnd() * 0.06); group.add(f.man.root); folk.push(f); // one in seven is a child
  }
  let shouts = 0, frame = 0;
  return {
    group, folk, paths, get shouts() { const n = shouts; shouts = 0; return n; }, cheer(k) { const f = folk[count + k]; if (f) f.cheer = 2.6; },
    update(dt, t, you, car, eye) {
      folk.forEach((f, i) => {
        let v = f.v; if (f.T) { const near = Math.hypot(you.x - f.x, you.z - f.z); if (near < 1.3) v = 0; f.s += f.dir * v * dt; if (f.s < 0.5 || f.s > f.T.L - 0.5) { f.dir *= -1; f.s = THREE.MathUtils.clamp(f.s, 0.5, f.T.L - 0.5); } const a = f.T.at(f.s), yaw = near < 1.3 ? Math.atan2(you.x - f.x, you.z - f.z) : Math.atan2(a.dx * f.dir, a.dz * f.dir), side = 0.45 * f.dir; f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * (1 - Math.exp(-7 * dt)); f.x = a.x - a.dz * side + f.ox; f.z = a.z + a.dx * side + f.oz; }
        else if (Math.hypot(you.x - f.x, you.z - f.z) < 14) { const yaw = Math.atan2(you.x - f.x, you.z - f.z); f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * (1 - Math.exp(-4 * dt)); }
        if (car && f.T) { const dx = f.x - car.x, dz = f.z - car.z, d = Math.hypot(dx, dz); if (d < 2.5 + Math.abs(car.speed) * 0.16 && Math.abs(car.speed) > 1.5) { const side = Math.sign(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)) || 1; f.ox += side * Math.cos(car.yaw) * 7 * dt; f.oz -= side * Math.sin(car.yaw) * 7 * dt; if (f.hop <= 0) { f.hop = 1; shouts++; } } } f.ox *= Math.exp(-0.5 * dt); f.oz *= Math.exp(-0.5 * dt);
        f.hop = Math.max(0, f.hop - dt * 1.9); f.cheer = Math.max(0, f.cheer - dt); const far = eye ? Math.hypot(eye.x - f.x, eye.z - f.z) : 0, m = f.man; m.root.visible = far < 135; if (!m.root.visible) return;
        if (f.cheer > 0) m.say('cheer', t, 0.2); else if (f.post && Math.sin(t * 0.7 + i) > 0.35 && Math.hypot(you.x - f.x, you.z - f.z) < 40) m.say('wave', t, 0.2); m.root.position.set(f.x, M.height(f.x, f.z) + Math.sin(f.hop * Math.PI) * 0.34 + (f.cheer > 0 ? Math.abs(Math.sin(t * 7)) * 0.12 : 0) + (f.bob || 0), f.z); m.root.rotation.y = f.yaw;
        f.wait = (f.wait || 0) + dt; if (far > 45 && (i + frame) % 2) return; f.bob = m.pose(t, Math.min(0.1, f.wait), { speed: f.hop > 0 ? 0 : v, aloft: f.hop > 0.1 }); f.wait = 0;
      }); frame++;
    },
  };
}
