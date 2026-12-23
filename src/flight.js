import * as THREE from 'three';
import { field, groundHeight } from './world.js';

const { clamp, lerp } = THREE.MathUtils, ease = (r, dt) => 1 - Math.exp(-r * dt);
export const FLOAT_Y = 2.45; // height of the seaplane's centre of mass when the floats are in the water

/** Assisted arcade flight: hold a bank to turn, let go to level out. Heading 0 faces north (-Z). */
export function createFlight() {
  const s = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fwd: new THREE.Vector3(0, 0, -1), heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0, throttle: 0.6, water: false, boost: 0, spin: 0, ix: 0, iy: 0, g: 1, rig: { float: FLOAT_Y } }; // rig: the current vehicle's ride height and attachment points
  const E = new THREE.Euler(0, 0, 0, 'YXZ'), trail = []; let tick = 0;
  s.set = (x, y, z, heading, speed, throttle, water = false) => { s.pos.set(x, y, z); s.heading = heading; s.pitch = s.bank = s.vy = s.spin = 0; s.speed = speed; s.throttle = throttle; s.water = water; trail.length = 0; s.apply(); };
  s.apply = () => { E.set(s.pitch, -s.heading, -s.bank - (s.spin ? (1 - Math.cos((1 - s.spin) * Math.PI)) * Math.PI * s.spinDir : 0)); s.quat.setFromEuler(E); s.fwd.set(0, 0, -1).applyEuler(E); };
  s.roll = () => { if (!s.spin && !s.water && s.speed > 30) { s.spin = 1; s.spinDir = s.ix < -0.1 ? -1 : 1; return true; } return false; };
  /** Steps the plane; returns an event name when something notable happens. */
  s.step = (dt, inp) => {
    let ev = null; s.ix = lerp(s.ix, inp.x, ease(6, dt)); s.iy = lerp(s.iy, inp.y, ease(5, dt)); s.throttle = clamp(s.throttle + inp.t * dt * 0.55, 0, 1); s.boost = lerp(s.boost, inp.boost ? 1 : 0, ease(2.5, dt));
    const ground = groundHeight(s.pos.x, s.pos.z), land = field.isLand(s.pos.x, s.pos.z);
    if (s.water) {
      const want = s.throttle * 74 + s.boost * 26; s.speed += (want - s.speed) * ease(want > s.speed ? 0.42 : 0.75, dt); s.heading += s.ix * dt * (0.75 - Math.min(0.4, s.speed * 0.006)) * Math.min(1, 0.25 + s.speed / 14); s.bank = lerp(s.bank, s.ix * 0.05, ease(4, dt)); s.pitch = lerp(s.pitch, Math.min(0.1, s.speed * 0.0022) + Math.max(0, s.iy) * 0.05, ease(3, dt)); s.vy = 0; s.pos.y = s.rig.float + Math.min(0.35, s.speed * 0.008);
      if (s.speed > 37 && s.iy > 0.12) { s.water = false; s.pos.y += 0.4; ev = 'takeoff'; }
      s.apply(); const nx = s.pos.x + Math.sin(s.heading) * s.speed * dt, nz = s.pos.z - Math.cos(s.heading) * s.speed * dt, ax = nx + Math.sin(s.heading) * 6, az = nz - Math.cos(s.heading) * 6;
      if (field.isLand(ax, az)) { if (s.speed > 24) { s.water = false; s.pos.y += 2; s.pitch = 0.32; ev = 'hop'; } else { s.speed *= Math.exp(-6 * dt); s.heading += dt * 0.5; } } else { s.pos.x = nx; s.pos.z = nz; }
    } else {
      const want = 26 + s.throttle * 66 + s.boost * 48; s.speed += (want - s.speed) * ease(0.55, dt) - Math.sin(s.pitch) * 9 * dt; s.speed = clamp(s.speed, 20, 165);
      const auth = clamp(s.speed / 45, 0.35, 1); s.bank = lerp(s.bank, s.ix * 1.12, ease(2.7 * auth, dt)); s.pitch = lerp(s.pitch, s.iy * 0.62 * auth - (s.speed < 34 ? (34 - s.speed) * 0.012 : 0), ease(2.1 * auth, dt));
      const turn = (Math.tan(s.bank) * 9.8 * 2.1) / Math.max(48, s.speed); s.heading += turn * dt; s.g = 1 / Math.max(0.4, Math.cos(s.bank)); s.apply();
      const sink = Math.max(0, 40 - s.speed) * 0.16 + Math.abs(Math.sin(s.bank)) * 1.6; s.vy = s.fwd.y * s.speed - sink; s.pos.x += s.fwd.x * s.speed * dt; s.pos.z += s.fwd.z * s.speed * dt; s.pos.y += s.vy * dt;
      if (s.spin) s.spin = Math.max(0, s.spin - dt / 1.15) || 0;
      const top = field.top(s.pos.x, s.pos.z);
      if ((top > 0 && s.pos.y < top + 0.8) || field.solids.some((f) => f(s.pos))) ev = 'crash';
      else if (!land && s.pos.y < s.rig.float + 0.1) { if (s.vy > -13 && Math.abs(s.bank) < 0.62) { s.water = true; s.spin = 0; s.pos.y = s.rig.float; ev = s.vy < -5 ? 'splash' : 'touchdown'; } else { s.pos.y = s.rig.float + 1; s.pitch = 0.3; s.bank *= 0.3; s.speed *= 0.75; ev = 'skip'; } }
      else if (land && s.pos.y < ground + 3) { s.pos.y = ground + 3.05; s.pitch = Math.max(s.pitch, 0.24); s.iy = Math.max(s.iy, 0.5); s.speed = Math.max(34, s.speed * 0.985); ev = 'bump'; }
      if (s.pos.y > 1750) { s.pos.y = 1750; s.pitch = Math.min(s.pitch, 0); }
    }
    s.apply(); if ((tick += dt) > 0.25 && !s.water && ev !== 'crash') { tick = 0; trail.push([s.pos.x, s.pos.y, s.pos.z, s.heading]); if (trail.length > 60) trail.shift(); }
    return ev;
  };
  /** Pops the plane back a few seconds, safely above everything nearby. */
  s.rescue = () => { const p = trail[Math.max(0, trail.length - 22)] || [s.pos.x, s.pos.y, s.pos.z, s.heading]; let y = Math.max(p[1], 60); for (let d = 0; d < 700; d += 5) y = Math.max(y, field.top(p[0] + Math.sin(p[3]) * d, p[2] - Math.cos(p[3]) * d) + 45, groundHeight(p[0] + Math.sin(p[3]) * d, p[2] - Math.cos(p[3]) * d) + 50); const h = p[3]; s.set(p[0], y, p[2], h, 62, Math.max(0.55, s.throttle)); };
  return s;
}

export function createInput(canvas) {
  const k = new Set(), press = new Map(), look = { x: 0, y: 0, drag: false, idle: 9 }, st = { x: 0, y: 0, id: null }, pad = { x: 0, y: 0, t: 0, b: false }, hold = { up: false, down: false }; let was = [];
  const used = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyE', 'KeyQ']);
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('select')) return; if (used.has(e.code) && !/^(BUTTON|INPUT)$/.test(e.target.tagName)) e.preventDefault(); if (!e.repeat) { k.add(e.code); press.get(e.code)?.(); } });
  addEventListener('keyup', (e) => k.delete(e.code)); addEventListener('blur', () => k.clear());
  let px = 0, py = 0; canvas.addEventListener('pointerdown', (e) => { look.drag = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', (e) => { if (!look.drag) return; look.x -= (e.clientX - px) * 0.005; look.y = clamp(look.y + (e.clientY - py) * 0.004, -0.9, 1.1); px = e.clientX; py = e.clientY; look.idle = 0; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (look.drag = false));
  const el = document.getElementById('stick'), kn = el.firstElementChild, mv = (e) => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.max(1, Math.hypot(x, y)); st.x = x / l; st.y = y / l; kn.style.transform = `translate(${st.x * 44}px,${st.y * 44}px)`; };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); st.id = e.pointerId; mv(e); }); el.addEventListener('pointermove', (e) => st.id === e.pointerId && mv(e)); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { st.id = null; st.x = st.y = 0; kn.style.transform = ''; });
  for (const [id, n] of [['tUp', 'up'], ['tDown', 'down']]) { const b = document.getElementById(id); b.addEventListener('pointerdown', () => (hold[n] = true)); for (const q of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(q, () => (hold[n] = false)); }
  const has = (...a) => (a.some((c) => k.has(c)) ? 1 : 0), dz = (v) => (Math.abs(v) < 0.14 ? 0 : v);
  return {
    look, on: (c, f) => press.set(c, f), invert: false,
    read(dt) {
      const g = [...(navigator.getGamepads?.() || [])].find(Boolean); if (g) { pad.x = dz(g.axes[0] || 0); pad.y = dz(g.axes[1] || 0); pad.t = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0); pad.b = g.buttons[0]?.pressed; look.x -= dz(g.axes[2] || 0) * dt * 2; if (dz(g.axes[2] || 0)) look.idle = 0; const now = g.buttons.map((b) => b.pressed); for (const [i, c] of [[1, 'Space'], [3, 'KeyC'], [9, 'Escape']]) if (now[i] && !was[i]) press.get(c)?.(); was = now; } else { pad.x = pad.y = pad.t = 0; pad.b = false; }
      look.idle += dt; if (!look.drag && look.idle > 1.3) { const e = ease(3, dt); look.x -= look.x * e; look.y -= look.y * e; }
      const up = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - st.y - pad.y;
      return { x: clamp(has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + st.x + pad.x, -1, 1), y: clamp(this.invert ? -up : up, -1, 1), t: clamp(has('KeyE') - has('KeyQ') + (hold.up ? 1 : 0) - (hold.down ? 1 : 0) + pad.t, -1, 1), boost: !!(has('ShiftLeft', 'ShiftRight') || pad.b) };
    },
  };
}
