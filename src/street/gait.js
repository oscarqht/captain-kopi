import * as THREE from 'three';
import { jointLegs } from '../vehicles/common.js';

const { clamp, lerp } = THREE.MathUtils, ease = (r, dt) => 1 - Math.exp(-r * dt);

/** Walking, running, jumping and sitting for anyone plush, laid over their own acting. */
export function createGait() {
  let phase = 0, go = 0, run = 0, air = 0, sit = 0, act = 0, lean = 0, beat = 0;
  return {
    /** True once for every footfall. */
    get step() { const b = Math.floor(phase / Math.PI); if (b === beat) return false; beat = b; return go > 0.35 && air < 0.3 && sit < 0.1; },
    take(c) { jointLegs(c); c.legs.visible = true; go = run = air = lean = 0; },
    /** Put every joint back the way the vehicles expect it. */
    release(c) { if (!c.legs.userData.hips) return; c.root.children[0].rotation.set(0, 0, 0); c.root.scale.setScalar(1); for (const h of c.legs.userData.hips) h.rotation.set(0, 0, 0); },
    /** s: speed in m/s, aloft, seated, steer -1..1, acting while a wave or cheer has the arms. Call after c.update. Returns how far the body bobs. */
    pose(c, t, dt, s) {
      const [hipR, hipL] = c.legs.userData.hips, [armR, armL] = c.legs.userData.arms, trunk = c.root.children[0], v = s.seated ? 0 : s.speed;
      go += (clamp(v / 1.7, 0, 1) - go) * ease(12, dt); run += (clamp((v - 3.2) / 2.6, 0, 1) - run) * ease(7, dt); air += ((s.aloft ? 1 : 0) - air) * ease(16, dt); sit += ((s.seated ? 1 : 0) - sit) * (s.seated ? 1 : ease(14, dt)); act += ((s.acting ? 1 : 0) - act) * ease(9, dt); lean += ((s.turn || 0) - lean) * ease(6, dt);
      phase += (dt * v * Math.PI * 2) / lerp(1.12, 2.15, run); const a = Math.sin(phase), swing = lerp(0.72, 1.12, run) * go * (1 - air);
      hipR.rotation.x = lerp(a * swing - air * 0.75, -1.45, sit); hipL.rotation.x = lerp(-a * swing + air * 0.35, -1.45, sit); hipR.rotation.z = hipL.rotation.z = 0;
      const pose = (arm, side, k) => { const x = lerp(k * swing * 0.92 - air * 0.6, -1.12 - side * (s.steer || 0) * 0.34, sit), z = side * lerp(0.30 + 0.03 * Math.sin(t * 1.8) + 0.10 * run + air * 0.9, -0.24, sit); arm.rotation.set(lerp(x, arm.rotation.x, act), 0, lerp(z, arm.rotation.z, act)); };
      pose(armR, -1, -a); pose(armL, 1, a);
      const bag = armR.userData.hang; if (bag) { bag.rotation.set(-armR.rotation.x, 0, -armR.rotation.z); bag.visible = sit < 0.5; } // whatever dangles from a hand hangs straight down
      trunk.rotation.set((0.05 * go + 0.17 * run) * (1 - sit) - air * 0.05, a * 0.10 * go, Math.cos(phase) * 0.045 * go * (1 - run * 0.4) + lean * 0.10 * go);
      return Math.abs(Math.cos(phase)) * (0.035 + 0.05 * run) * go * (1 - air) * (1 - sit);
    },
  };
}
