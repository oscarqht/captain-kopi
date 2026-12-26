import * as THREE from 'three';
import { PLACES, LINES, stripes, metres } from './places.js';
import { CORE, groundHeight } from './world.js';
import { along, drawSceneryRoute } from './island/scenery/routes.js';

const { clamp } = THREE.MathUtils, $ = (id) => document.getElementById(id);
const CLOSEST = 0.22, SPAN = 9000; // pixels to the metre at most; metres across the shorter side when it opens
const INK = '#0c2350', CREAM = '#f7f1e2', GOLD = '#f3c831', RED = '#d8322c', FONT = "'Barlow Semi Condensed', system-ui, sans-serif";
const bare = (s) => s.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // for finding "St John's" by "st johns"

/**
 * The big map, on which to pick the target of a flight: every landmark and station, a list of them to search, and anywhere else for a pin. The flight waits meanwhile.
 * island, chart: the maps to draw, as on the little one. within(x, z): may one fly there? go(place): make it the target. drop(): have none. back(): close.
 */
export function createAtlas({ island, chart, fly, guide, within, route = () => null, go, drop, back }) {
  const canvas = $('atMap'), g = canvas.getContext('2d'), find = $('atFind'), list = $('atList'), view = { x: 0, z: 0, k: 0.08 }; // view: what is in the middle, and pixels to the metre
  const all = PLACES.map((p, i) => ({ p, key: ` ${bare(`${p.name} ${p.about}`)}`, id: `at${i}`, row: null })), paths = Object.values(LINES).map(({ colour, path }) => { const d = new Path2D(); for (const p of path) for (let i = 0; i < p.length; i += 2) i ? d.lineTo(p[i], p[i + 1]) : d.moveTo(p[i], p[i + 1]); return { colour, d }; });
  let overview = false; // resize a route overview until the player moves the map
  let open = false, hand = false, stale = true, next = 0, picked = null, over = null, shown = [], W = 0, H = 0; // hand: opened by a finger

  const there = (p) => !p.far || island.charted, off = (p) => Math.hypot(p.x - fly.pos.x, p.z - fly.pos.z), X = (x) => (x - view.x) * view.k + W / 2, Y = (z) => (z - view.z) * view.k + H / 2;
  /** The part of the world there is a map of: [x, z, width, depth]. */
  const extent = () => { const r = island.index?.range; if (!r) return [CORE.x, CORE.z, CORE.w, CORE.h]; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c - a, d - b]; };
  function settle() { const [x, z, w, h] = extent(); view.k = clamp(view.k, Math.min(W / w, H / h) * 0.94 || 0.02, CLOSEST); const mx = Math.min(w / 2, W / 2 / view.k), mz = Math.min(h / 2, H / 2 / view.k); view.x = clamp(view.x, x + mx, x + w - mx); view.z = clamp(view.z, z + mz, z + h - mz); stale = true; }
  /** Closer in or further out, with the point under (px, py) staying where it is. */
  function zoom(by, px = W / 2, py = H / 2) { const x = view.x + (px - W / 2) / view.k, z = view.z + (py - H / 2) / view.k; view.k *= by; settle(); view.x = x - (px - W / 2) / view.k; view.z = z - (py - H / 2) / view.k; settle(); }

  // ---------------------------------------------------------------- drawing
  const taken = [], clear = (l, t, r, b) => { for (const o of taken) if (l < o[2] && r > o[0] && t < o[3] && b > o[1]) return false; return true; };
  /** A name beside its place, on whichever side there is room. */
  function name(p, gap, must) {
    const x = X(p.x), y = Y(p.z), t = p.short || p.name, w = (p.wide ??= g.measureText(t).width); if (x < -w || x > W + w || y < -20 || y > H + 20) return;
    for (const l of [x + gap, x - gap - w]) if (must || clear(l - 3, y - 9, l + w + 3, y + 9)) { taken.push([l - 3, y - 9, l + w + 3, y + 9]); g.strokeText(t, l, y + 1); g.fillText(t, l, y + 1); return; }
  }
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); };
  const pin = (p, colour) => { const x = X(p.x), y = Y(p.z); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 9, x - 11, y - 13, x - 11, y - 22); g.arc(x, y - 22, 11, Math.PI, 0); g.bezierCurveTo(x + 11, y - 13, x + 4, y - 9, x, y); g.fillStyle = colour; g.strokeStyle = INK; g.lineWidth = 2.5; g.fill(); g.stroke(); g.beginPath(); g.arc(x, y - 22, 4, 0, 7); g.fillStyle = INK; g.fill(); };
  function draw() {
    const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    if (W !== w || H !== h) {
      W = w; H = h;
      if (overview) frame(); else settle();
    }
    stale = false;
    const { k } = view, m = 1 / k, reach = Math.hypot(W, H) / 2 / k, wide = clamp(k * 45, 1.8, 5); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = 'rgb(23,80,120)'; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-view.x, -view.z);
    island.drawMap(g); g.drawImage(chart, CORE.x, CORE.z, CORE.w, CORE.h); island.drawSectors(g, view.x, view.z, reach, ((wide + 2) * m) / 30); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = (wide + 2) * m; for (const o of paths) g.stroke(o.d); g.lineWidth = wide * m; for (const o of paths) { g.strokeStyle = o.colour; g.stroke(o.d); }
    const { target } = guide;
    const trip = !target && route();
    if (trip) drawSceneryRoute(g, trip, m, true);
    if (target) { g.strokeStyle = RED; g.lineWidth = 2.5 * m; g.setLineDash([8 * m, 6 * m]); g.beginPath(); g.moveTo(fly.pos.x, fly.pos.z); g.lineTo(target.x, target.z); g.stroke(); } g.restore();

    // signs, then names: what is picked first, then landmarks, then stations where most lines meet
    const here = all.filter(({ p }) => there(p) && X(p.x) > -20 && X(p.x) < W + 20 && Y(p.z) > -20 && Y(p.z) < H + 40).map((o) => o.p), dot = clamp(k * 70, 2.4, 5); taken.length = 0; g.lineJoin = 'round';
    for (const p of here) if (p.lines) { g.beginPath(); g.arc(X(p.x), Y(p.z), dot + (p.lines.length > 1 ? 1 : 0), 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = dot * 0.45; g.stroke(); }
    for (const p of here) if (!p.lines) { star(X(p.x), Y(p.z), 8); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = GOLD; g.fill(); taken.push([X(p.x) - 7, Y(p.z) - 7, X(p.x) + 7, Y(p.z) + 7]); }
    const first = [...new Set([over, picked, target])].filter(Boolean); g.font = `600 14px ${FONT}`; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = CREAM; g.fillStyle = INK;
    for (const p of first) name(p, p === picked || p === target ? 14 : 10, true);
    if (trip) for (const [x, z] of trip.path) {
      const stop = here.find(p => p.lines && p.x === x && p.z === z);
      if (stop && !first.includes(stop)) { name(stop, 14); first.push(stop); }
    }
    for (const p of here) if (!p.lines && !first.includes(p)) name(p, 10); if (k > 0.034) for (const n of [3, 2, 1]) for (const p of here) if (p.lines && (n === 3 ? p.lines.length >= 3 : p.lines.length === n) && !first.includes(p)) name(p, 9);
    if (target) pin(target, GOLD); if (picked && picked !== target) pin(picked, RED);
    g.save(); g.translate(X(fly.pos.x), Y(fly.pos.z)); g.rotate(fly.heading); g.beginPath(); g.moveTo(0, -13); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fillStyle = RED; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore();
  }

  // ---------------------------------------------------------------- picking
  const say = (title, about) => { $('atName').textContent = title; $('atAbout').textContent = about; };
  function pick(p, bring = '') { // bring: what to move so that it can be seen, 'row', 'map' or both
    overview = false;
    picked = p; stale = true; for (const o of all) o.row?.setAttribute('aria-selected', String(o.p === p)); const o = all.find((q) => q.p === p); if (o?.row) find.setAttribute('aria-activedescendant', o.id); else find.removeAttribute('aria-activedescendant');
    if (p) say(p.name, `${p.about}, ${metres(off(p))} away`); else say('Pick a place', 'On the map or in the list. Anywhere else gets a pin.');
    $('atGo').hidden = !p || p === guide.target; $('atClear').hidden = !guide.target; if (!p) return; if (bring.includes('row')) o?.row?.scrollIntoView({ block: 'nearest' });
    if (bring.includes('map')) { view.k = Math.max(view.k, 0.05); const x = X(p.x), y = Y(p.z), e = Math.min(90, W / 4, H / 4); if (x < e || x > W - e || y < e || y > H - e) { view.x = p.x; view.z = p.z; } settle(); }
  }
  function row(o) {
    if (o.row) return o.row; const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('b'), a = document.createElement('span'), d = document.createElement('small'); li.id = o.id; li.className = o.p.lines ? 'stop' : 'sight'; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
    if (o.p.lines) i.style.background = stripes(o.p.lines); b.textContent = o.p.name; a.textContent = o.p.about; li.append(i, b, a, d); li.onclick = () => pick(o.p, 'map'); o.dist = d; return (o.row = li);
  }
  /** The list: what fits the words in the box, a name that is just that first, then names that start with them, and the nearest first among equals. */
  function sort() {
    const words = bare(find.value).split(' ').filter(Boolean), said = words.join(' '), fit = ({ key, p }) => (bare(p.name) === said ? -1 : key.startsWith(` ${said}`) ? 0 : words.every((w) => key.includes(` ${w}`)) ? 1 : words.every((w) => key.includes(w)) ? 2 : 3);
    shown = all.filter((o) => there(o.p)).map((o) => ({ o, f: words.length ? fit(o) : 0, d: off(o.p) })).filter((q) => q.f < 3).sort((a, b) => a.f - b.f || a.d - b.d).map(({ o, d }) => { row(o); o.dist.textContent = metres(d); return o; });
    list.replaceChildren(...shown.map((o) => o.row)); list.scrollTop = 0; $('atNone').hidden = shown.length > 0;
  }
  const choose = () => { if (picked && picked !== guide.target) go(picked); };
  find.oninput = () => {
    sort();
    const search = find.value.trim();
    pick(search ? shown[0]?.p || null : guide.target, 'map');
    if (!search && route()) frame();
  };
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return; e.stopPropagation(); // letters here are letters, not the game's keys
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step && shown.length) { e.preventDefault(); const i = shown.findIndex((o) => o.p === picked); pick(shown[clamp(i + step, 0, shown.length - 1)].p, 'row map'); } else if (e.key === 'Enter') { e.preventDefault(); if (picked === guide.target && picked) back(); else choose(); }
  });
  $('atGo').onclick = choose; $('atClear').onclick = () => { drop(); pick(null); if (route()) frame(); if (!hand) find.focus({ preventScroll: true }); }; $('atBack').onclick = () => back();

  // ---------------------------------------------------------------- moving the map: drag, wheel, two fingers
  const fingers = new Map(); let moved = 0, spread = 0;
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, middle = () => { const [a, b] = [...fingers.values()]; return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])] : [...a, 0]; };
  const hit = (x, y, r) => { let best = null, least = r; for (const { p } of all) if (there(p)) { const d = Math.hypot(X(p.x) - x, Y(p.z) - y) - (p.lines ? 0 : 3); if (d < least) { least = d; best = p; } } return best; };
  canvas.addEventListener('pointerdown', (e) => { if (!fingers.size) moved = 0; fingers.set(e.pointerId, place(e)); spread = middle()[2]; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const at = place(e); if (!fingers.has(e.pointerId)) { const p = hit(...at, 14); if (p !== over) { over = p; stale = true; canvas.classList.toggle('on', !!p); } return; }
    overview = false;
    const [x, y] = middle(); fingers.set(e.pointerId, at); const [nx, ny, wide] = middle(); moved += Math.hypot(nx - x, ny - y) + Math.abs(wide - spread); view.x -= (nx - x) / view.k; view.z -= (ny - y) / view.k; if (spread && wide) zoom(wide / spread, nx, ny); else settle(); spread = wide;
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { fingers.delete(e.pointerId); if (fingers.size) { spread = middle()[2]; moved += 99; } });
  canvas.addEventListener('pointerleave', () => { if (over) { over = null; stale = true; canvas.classList.remove('on'); } }); addEventListener('resize', () => { stale = true; });
  for (const e of [canvas, list]) e.addEventListener('mousedown', (q) => { if (!hand) q.preventDefault(); }); // the box keeps the keyboard, so one can click a place and press Enter, or go on typing
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); overview = false; zoom(Math.exp(clamp(-e.deltaY * (e.deltaMode ? 24 : 1) * (e.ctrlKey ? 0.01 : 0.0022), -0.6, 0.6)), ...place(e)); }, { passive: false });
  canvas.addEventListener('click', (e) => {
    if (moved > 8) return; const [x, y] = place(e), p = hit(x, y, e.pointerType === 'mouse' ? 16 : 26); if (p) { pick(p, 'row'); return; }
    const wx = view.x + (x - W / 2) / view.k, wz = view.z + (y - H / 2) / view.k; if (within(wx, wz)) pick({ name: 'Your pin', about: 'A spot on the map', x: wx, y: groundHeight(wx, wz) + 30, z: wz, r: 250 }); else { pick(null); say('Too far out', 'The captain turns back before that.'); }
  });

  // Measure after the card and list have settled. On narrow screens the
  // selected place and actions share the available height with the map.
  function frame() {
    const { target } = guide;
    W = canvas.clientWidth; H = canvas.clientHeight;
    view.x = fly.pos.x; view.z = fly.pos.z;
    view.k = Math.min(W, H) / SPAN;
    // Include the next bends on a phone. After a detour keep the
    // map centred on the aircraft, as on any other free flight.
    const trip = !target && route();
    overview = !!trip && along(trip, fly.pos.x, fly.pos.z, 1600);
    if (overview) {
      const xs = [view.x, ...trip.path.map(p => p[0])], zs = [view.z, ...trip.path.map(p => p[1])];
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs);
      view.x = (left + right) / 2;
      view.z = (top + bottom) / 2;
      // Even when the search card leaves less than 200 px of map,
      // keep the end markers clear of the attribution at the bottom.
      const height = Math.min(H * 0.74, Math.max(H * 0.5, H - 80));
      view.k = Math.min(view.k, W * 0.69 / (right - left || 1), height / (bottom - top || 1));
    }
    if (target) { view.x = (fly.pos.x + target.x) / 2; view.z = (fly.pos.z + target.z) / 2; view.k = Math.min(view.k, (W * 0.7) / (Math.abs(fly.pos.x - target.x) || 1), (H * 0.7) / (Math.abs(fly.pos.z - target.z) || 1)); }
    settle();
  }

  return {
    get open() { return open; }, view, get picked() { return picked; },
    show(on, touch) {
      open = on; hand = touch; if (!on) { fingers.clear(); find.blur(); return; }
      find.value = ''; over = null; sort(); pick(guide.target); frame();
      if (!touch) requestAnimationFrame(() => find.focus({ preventScroll: true })); // later, or the key that opened the map would be typed in it
    },
    /** While it is open, every frame. Pieces of the island's map may still be coming in. */
    update() { const t = performance.now(); if (stale || t > next) { next = t + 600; draw(); } },
  };
}
