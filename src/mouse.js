import { MathUtils } from 'three';

const { clamp } = MathUtils, WILD = 250, LINGER = 1.5; // WILD: more pixels than a hand can do between two events. LINGER: seconds a loose cursor goes on turning at the side of the view

/**
 * The mouse points the way: the plane, or whoever is walking, turns to face it. While somebody is playing, the browser puts the cursor
 * away and passes on every movement (pointer lock), so there is no edge to run into. A page the game is embedded in may
 * forbid that. Then the cursor stays, loose, and steers from where it is. With a button held the mouse looks around instead (glance).
 */
export function createMouse(canvas, touch, glance) {
  let live = false, ready = false, leaving = false, dx = 0, dy = 0, far = 0, at = null; // live: somebody is playing. leaving: we gave the cursor back ourselves. at: a loose cursor, while it is over the view
  const s = {
    held: false, still: 9, x: 0, y: 0, // held: the cursor is put away. still: seconds since the mouse last steered. x, y: a loose cursor, 0 in the middle of the view and 1 at its nearer edges
    get on() { return ready && (s.held || !!at); }, // steering
    lost() {}, // the player took the cursor back, with Esc or by leaving the window
  };
  const ask = (again) => { if (live && !s.held && !touch.on) canvas.requestPointerLock?.()?.catch(() => { if (again) setTimeout(ask, 1300); }); }; // browsers refuse for about a second after Esc
  const letGo = () => { leaving = true; document.exitPointerLock(); };
  /** Leave the steering alone until the mouse moves again. */
  s.rest = () => { ready = false; at = null; dx = dy = far = 0; s.still = 9; };
  /** For every change of screen: on while somebody plays, off for the menus, which need the cursor. */
  s.play = (on) => { live = on; s.rest(); if (on) ask(true); else if (s.held) letGo(); };
  /** How far it has steered since the last call, in pixels. The sides of the view make up for the room a loose cursor does not have. */
  s.take = (dt) => { s.still += dt; const side = at && s.still < LINGER ? (at.x / innerWidth) * 2 - 1 : 0, d = { x: dx + Math.sign(side) * clamp(Math.abs(side) * 5 - 4, 0, 1) * 1000 * dt, y: dy }; dx = dy = 0; return d; };

  document.addEventListener('pointerlockchange', () => {
    const ours = leaving; leaving = false; s.held = document.pointerLockElement === canvas; s.rest();
    if (s.held) { if (!live) letGo(); } else if (live) { if (ours) ask(true); else s.lost(); }
  });
  addEventListener('mousemove', (e) => {
    if (!live || touch.on) return;
    if (s.held) { const x = clamp(e.movementX, -WILD, WILD), y = clamp(e.movementY, -WILD, WILD); if (e.buttons) { glance(x, y); return; } dx += x; dy += y; ready = true; }
    else {
      const was = at; at = e.target === canvas && !e.buttons ? { x: e.clientX, y: e.clientY } : null; if (!at) return; if (was) { dx += at.x - was.x; dy += at.y - was.y; far += Math.hypot(at.x - was.x, at.y - was.y); }
      const r = Math.min(innerWidth, innerHeight) / 2; s.x = (at.x - innerWidth / 2) / r; s.y = (at.y - innerHeight / 2) / r; ready ||= Math.hypot(s.x, s.y) < 0.5 || far > 250; // it sets out from the button that began the flight, so wait until it gets near the middle or plainly means it
    }
    s.still = 0;
  });
  addEventListener('mouseout', (e) => { if (!e.relatedTarget) at = null; }); // out of the window
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') ask(); });
  canvas.addEventListener('contextmenu', (e) => { if (live) e.preventDefault(); }); // the right button looks around as well
  return s;
}
