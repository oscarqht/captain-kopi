const DEAD = 0.1; // how far the stick moves before it counts

/**
 * Thumbs instead of keys, in flight and in Street Play. The left thumb has a stick. Under the right are buttons, each pressing the
 * key named in its data-key, so a thumb and a keyboard always do the same thing. Dragging anywhere else looks around (createInput).
 */
export function createTouch() {
  const zone = document.getElementById('stick'), ring = zone.firstElementChild, knob = ring.firstElementChild, held = new Map(); // held: finger to the button it is on
  const s = { on: false, x: 0, y: 0 }; let finger = null, home = null, cx = 0, cy = 0; // x right, y up, both -1..1
  const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })), px = (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;

  // ------------------------------------------------ the stick: it comes to wherever the thumb lands, and follows a thumb that wanders
  const settle = () => { cx = Math.max(cx, home.x - home.w * 0.2); cy = Math.min(cy, home.y + home.w * 0.2); ring.style.transform = px(cx - home.x, cy - home.y); };
  const aim = (e) => {
    const reach = home.w * 0.4, far = reach * 1.4; let dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy);
    if (l > far) { cx += dx * (1 - far / l); cy += dy * (1 - far / l); settle(); dx = e.clientX - cx; dy = e.clientY - cy; l = Math.hypot(dx, dy); }
    const m = Math.min(1, l / reach), k = m > DEAD ? (m - DEAD) / (1 - DEAD) / l : 0; s.x = dx * k; s.y = -dy * k; knob.style.transform = px((dx / (l || 1)) * m * reach, (dy / (l || 1)) * m * reach);
  };
  const rest = () => { finger = null; s.x = s.y = 0; zone.classList.remove('down'); ring.style.transform = knob.style.transform = ''; };
  const take = (e) => { if (finger !== null) rest(); zone.classList.add('down'); const z = zone.getBoundingClientRect(), w = ring.offsetWidth; home = { x: z.left + ring.offsetLeft + w / 2, y: z.top + ring.offsetTop + w / 2, w }; finger = e.pointerId; cx = e.clientX; cy = e.clientY; settle(); aim(e); };

  // ------------------------------------------------ buttons
  const push = (id, b) => { const code = b.dataset.key; held.set(id, { b, code }); b.classList.add('down'); send('keydown', code); };
  const lift = (id) => { const h = held.get(id); if (!h) return; held.delete(id); h.b.classList.remove('down'); if (![...held.values()].some((o) => o.code === h.code)) send('keyup', h.code); };
  /** Drop everything: the screen changed under the player's thumbs. */
  s.letGo = () => { for (const id of [...held.keys()]) lift(id); if (finger !== null) rest(); };
  s.tap = (code) => { send('keydown', code); send('keyup', code); };

  // ------------------------------------------------ on screen from the first touch, gone once a mouse or the keyboard takes over
  const show = (on) => { if (s.on === on) return; s.on = on; document.body.classList.toggle('touch', on); if (!on) s.letGo(); }; show(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { show(false); return; } show(true); const b = e.target.closest?.('[data-key]'); if (b) push(e.pointerId, b); else if (zone.contains(e.target)) take(e); }, true);
  addEventListener('pointermove', (e) => { if (e.pointerId === finger) { aim(e); return; } const h = held.get(e.pointerId); if (!h?.b.closest('.pad')) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pad [data-key]'); if (b && b !== h.b) { lift(e.pointerId); push(e.pointerId, b); } }); // a thumb can slide from one pedal to the next
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.pointerId === finger) rest(); lift(e.pointerId); });
  addEventListener('keydown', (e) => { if (e.isTrusted && /^(Key|Arrow|Space|Shift)/.test(e.code)) show(false); }, true); addEventListener('blur', () => s.letGo());
  addEventListener('touchstart', (e) => { if (e.cancelable && e.target.closest?.('#touch, #view, [data-key]')) e.preventDefault(); }, { passive: false }); // no zooming, text loupe or swiping back a page mid-game
  for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('click', () => s.tap(b.dataset.tap));
  return s;
}
