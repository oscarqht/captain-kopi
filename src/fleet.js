import * as THREE from 'three';
import { createPlane } from './plane.js';
import { createRoadster } from './vehicles/roadster.js';
import { createCarpet } from './vehicles/carpet.js';
import { createBanana } from './vehicles/banana.js';
import { seatRider, poseArms } from './vehicles/common.js';
import { snowify } from './snow.js';
import { V3 } from './geo.js';

const VAPOUR = [1.15, 1.15, 1.15];

/**
 * Everything the game needs to know about each vehicle beyond its looks.
 * float: height of the centre of mass on the water. tips: where the trails start. smoke: where airshow smoke leaves. wake: half the width of the wake, 0 for none.
 * grip: how much snow it can hold. shed: points that drip or shed powder snow. snow: options for snowify.
 * card: how it poses for its button on the flight page. turn: how far from head on. from: how far off the camera stands, how high above it, and the height it looks at.
 * middle: where the middle of it is, whoever flies it included, when it is moored in the bay: metres to the right of its centre of mass.
 */
export const FLEET = [
  { id: 'plane', name: 'Floatplane', by: 'seaplane', make: () => { const p = createPlane(); return { ...p, id: 'plane', hot: [p.prop], seat: { parent: p.cockpit, position: V3(0, -0.74, 0.06), legs: 'hide' } }; },
    card: { turn: -0.8, from: [16.6, 7.5, -0.3] }, middle: -0.2, rig: { float: 2.45, tips: [6.6, -0.05, -0.3], smoke: [0, -0.5, 6.4], wake: 1.95 }, grip: 1, trail: VAPOUR, snow: { lift: 0.075 }, shed: [[-5, 0.8, 0.6], [5, 0.8, 0.6], [-1.95, -2.3, 2.4], [1.95, -2.3, 2.4]],
    hello: 'Good old girl. Floats down, scarf on.', land: ['Smooth as kaya on toast.', 'Floats down. Textbook!', 'Now this is how a sailor lands.'], bump: ['Oi! We are a boat, not a bus.', "Up, up! Floats don't like tarmac."] },
  { id: 'roadster', name: 'Hover Roadster', by: 'flying car', make: createRoadster,
    card: { turn: -0.9, from: [13.6, 6.5, -0.2] }, middle: 1.1, rig: { float: 2.3, tips: [1.05, 0.12, 4.75], smoke: [0, -0.2, 5.4], wake: 0 }, grip: 0.8, trail: [2.6, 0.16, 0.1], snow: { lift: 0.05, lamps: true, glow: true }, shed: [[-0.8, 0.55, 4.5], [0.8, 0.55, 4.5]],
    hello: 'No roof, no road, no ERP. I like it!', land: ['Parked! On the sea. Is there a coupon for that?', 'Hovering nicely. Mind the paint.', 'Smooth as kaya on toast.'], bump: ['Up, up! Roads are for the other cars.', 'Oi! That was nearly a speed hump.'] },
  { id: 'carpet', name: 'Magic Carpet', by: 'magic carpet', make: createCarpet,
    card: { turn: -0.8, from: [10.6, 5.8, -0.1] }, middle: 0.6, rig: { float: 1.45, tips: [1.65, 0, 2.5], smoke: [0, -0.1, 3.2], wake: 0 }, grip: 0.5, trail: VAPOUR, snow: { lift: 0.03 }, shed: [[-1.6, -0.15, 2.6], [1.6, -0.15, 2.6], [0, -0.15, 2.9]],
    hello: 'Hand-knotted. No seat belt. Do not wipe your feet.', land: ['Softest landing in the Straits.', 'Careful, dry-clean only!', 'Smooth as kaya on toast.'], bump: ['Mind the pile! This is an antique.', 'Up, up! Nobody vacuums out here.'] },
  { id: 'banana', name: 'Flying Banana', by: 'banana', make: createBanana,
    card: { turn: -1.1, from: [11.2, 5, 0.5] }, middle: 0.3, rig: { float: 1.2, tips: [0.9, 0.5, 3.2], smoke: [0, 0.4, 3.6], wake: 0.6 }, grip: 0.65, trail: VAPOUR, snow: { lift: 0.04, lamps: true }, shed: [[-0.6, 0, 2.6], [0.6, 0, 2.6], [0, -0.3, 0.4]],
    hello: 'Potassium power! Nobody take a bite.', land: ['Ripe on time.', 'It floats! I had my doubts.', 'Smooth as kaya on toast.'], bump: ['Careful, it bruises!', 'Up, up! Somebody will slip on us.'] },
];

/** Holds the vehicle in use. Models picked during loading are cached for later swaps. */
export function createFleet(scene, captain, { fly, fx, smoke, weather, uJet }) {
  const made = {}, at = V3(), inv = new THREE.Matrix4(), wet = new THREE.Color(); let ride = null, def = null, shedT = 0;
  const build = (d) => {
    const v = d.make(); const glow = v.root.getObjectByName('wash'); if (glow) glow.removeFromParent(); // the wet and snow shader lights the underside instead, without another lamp on every surface in the city
    snowify(v.root, { plane: true, skip: v.hot || [], ...d.snow });
    v.update(0, 0.016, 0, 0); v.root.updateMatrixWorld(true); inv.copy(v.root.matrixWorld).invert();
    v.base = v.seat.parent.localToWorld(v.seat.position.clone()).applyMatrix4(inv); // where the captain sits, in vehicle space: the cameras are placed around it
    return v;
  };
  return {
    get ride() { return ride; }, get def() { return def; }, get id() { return def.id; }, get base() { return ride.base; },
    pick(id) {
      const d = FLEET.find((r) => r.id === id) || FLEET[0]; if (d === def) return false;
      captain.root.removeFromParent(); if (ride) scene.remove(ride.root); def = d; ride = made[d.id] ??= build(d); scene.add(ride.root);
      fly.rig = d.rig; weather.grip = d.grip; fx.trail(d.trail); smoke.clear(); return true;
    },
    /** Change who flies. Call seat or wait afterwards to put them in place. */
    board(rider) { captain.root.removeFromParent(); captain = rider; },
    seat() { seatRider(ride, captain); },
    /** Waiting in the bay: the captain stands on the plane's float, and sits ready in everything else. */
    wait() { this.seat(); if (def.id !== 'plane') return; ride.root.add(captain.root); captain.root.position.set(2.5, -0.2, -0.85); captain.legs.visible = true; },
    /** Call after captain.update. arms: how far the vehicle's own arm pose applies, 0..1. */
    arms(t, w) { if (ride.seat.arms) poseArms(captain, ride.seat.arms, t, fly.ix, w); },
    update(t, dt, thr, moving, overWater) {
      const w = weather.onVehicle, car = def.id === 'roadster'; ride.update(t, dt, def.id === 'plane' ? thr : Math.min(1.15, thr), fly.ix, Math.max(w.snow, w.wet * 0.7)); uJet.value = car ? 0.45 + 0.75 * thr : 0;
      const low = overWater && fly.pos.y < 9; if (car && low && Math.random() < dt * 30) fx.wash(fly.pos, 1 - fly.pos.y / 12);
      if ((shedT += dt) < 0.045) return; shedT = 0; wet.copy(weather.glass.lit); const pts = def.shed, p = pts[(Math.random() * pts.length) | 0];
      if (car && Math.random() < Math.max(w.rain, w.falling * 0.6)) for (const j of ride.hot) if (Math.random() < 0.6) { const q = j.position; at.set(q.x, q.y - 0.9, q.z); fx.shed('steam', at.toArray(), fly, wet); } // drops and flakes flash to steam in the thrusters
      if (w.wet > 0.25 && Math.random() < w.wet * (moving ? 0.8 : 0.35)) fx.shed('drip', p, fly, wet);
      if (moving && w.snow > 0.15 && Math.random() < w.snow * Math.min(1, fly.speed / 80)) fx.shed('snow', p, fly, wet);
    },
  };
}
