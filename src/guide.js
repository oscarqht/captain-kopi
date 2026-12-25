import * as THREE from 'three';
import './guide.css';
import { PLACES, stripes, metres } from './places.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils, $ = (id) => document.getElementById(id);
const REACH = { sight: [2000, 3000], station: [1200, 1800] }; // metres within which a place is named, low down and from high up: only what is near, or the sky fills with names
const NAMES = [6, 4], SIGNS = [6, 4]; // names at once, and places with no room for theirs that keep just the sign: on a computer, on a phone
const PACE = 0.1, TAIL = 4, ROOM = 5, EDGE = 14; // seconds between two choices of names; pixels: the point under a name, the space kept round it, and the space beside the marker of the target at the edge of the screen

/**
 * Tells whoever flies what is around: names over the landmarks and stations nearby, and one gold marker for the target, the place somebody chose to
 * fly to. That one never leaves the screen: while the target is out of view it waits at the edge, on the side to turn to.
 * open(): is there a map of the whole island? tap(place): a finger on a name.
 */
export function createGuide({ camera, fly, open, tap }) {
  const layer = $('marks'), goal = $('goal'), [tag, arrow] = goal.children, [title, far] = tag.children, v = new THREE.Vector3();
  const marks = PLACES.map((p) => ({ p, el: null, mode: 0, age: 0, fade: 0, x: 0, y: 0, room: 0, slide: 0, want: 0 })), near = [], taken = [], display = [], words = []; // mode: 0 not shown, 1 its sign alone, 2 with its name. room: how many times running there was some for it. slide, want: how far to the side of its place the name is, and is going to be
  const furniture = document.querySelectorAll('#task, #stamps, #menuBtn, #gauges, #porthole, #map, #mapNote, #mapKey, #tView, #stick > div, .pad.fly'), speech = $('speech'), arrows = [$('pointer'), goal]; // what names must not cover
  let target = null, away = false, side = 1, level = 0, half = 0, tall = 0, wait = 0; // away: it has been out of reach, so coming within reach is an arrival. side, level: where its marker waits, -1 left or 1 right, and how far down. half, tall: its size

  /** Where a place is on the screen: x and y in pixels, z in metres before the camera. False if it is behind. */
  const see = (x, y, z) => { v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const e = camera.projectionMatrix.elements, d = -v.z; v.set(((v.x * e[0]) / d / 2 + 0.5) * innerWidth, (0.5 - (v.y * e[5]) / d / 2) * innerHeight, d); return d > 1; };
  const put = (e, x, y, by) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${by})`; };
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };

  // ---------------------------------------------------------------- names over what is around
  function make(m) {
    const e = document.createElement('div'), sign = document.createElement('i'), name = document.createElement('b'), d = document.createElement('small'); e.className = `mk ${m.p.lines ? 'stop' : 'sight'}`;
    if (m.p.lines) sign.style.background = stripes(m.p.lines); name.textContent = m.p.name; d.textContent = '8.8 km'; e.append(sign, name, d); layer.append(e); m.el = e; m.d = d; m.w = e.offsetWidth; m.h = e.offsetHeight;
  }
  const aside = (m, by) => clamp(m.x + by, 4 + m.w / 2, innerWidth - 4 - m.w / 2); // the middle of a name, which stops at the side of the screen. Its point stays on the place
  function show(m, mode) { if (m.mode === mode) return; m.mode = mode; m.age = 0; m.slide = m.want; m.el.classList.toggle('on', mode > 0); if (mode) m.el.classList.toggle('sign', mode === 1); else m.fade = 0.3; }
  const free = (l, t, r, b) => { for (const o of taken) if (l < o[2] && r > o[0] && t < o[3] && b > o[1]) return false; return true; };

  /** A few times a second: which places get their name on the screen. The nearest first, landmarks from twice as far, and none on top of another or of the display. most: 1, or less for a clearer view. */
  function choose(most) {
    const W = innerWidth, H = innerHeight, small = +(Math.min(W, H) < 500), high = smoothstep(fly.pos.y, 250, 1400); near.length = taken.length = display.length = words.length = 0;
    const box = (e, to) => { const r = e.getBoundingClientRect(); if (r.width) to.push([r.left, r.top, r.right, r.bottom]); }; for (const e of furniture) box(e, display); if (speech.classList.contains('on')) box(speech, words); taken.push(...display, ...words); for (const e of arrows) box(e, taken);
    for (const m of marks) {
      const { p } = m, reach = REACH[p.lines ? 'station' : 'sight'], d = Math.hypot(p.x - fly.pos.x, p.z - fly.pos.z); m.next = 0;
      if (p === target || (p.far && !open()) || d > lerp(...reach, high) * (m.mode ? 1.06 : 1) || !see(p.x, p.y, p.z) || v.x < 8 || v.x > W - 8 || v.y < 40 || v.y > H) continue;
      if (!m.el) make(m); m.x = v.x; m.y = v.y; m.off = d; m.rank = (d / (p.lines ? 1 : 2)) * (m.mode < 2 ? 1 : (m.age += PACE) < 1 ? 0.3 : 0.8); near.push(m); // names already up have the advantage, new ones above all, or neighbours would take turns
    }
    near.sort((a, b) => a.rank - b.rank); let names = 0, signs = 0;
    for (const m of near) {
      const g = m.mode === 2 ? ROOM - 4 : ROOM, w = m.w / 2, s = m.h / 2, t = m.y - TAIL - m.h;
      let room = 0; if (names < NAMES[small] * most) for (const [by, gap] of m.mode === 2 && m.want ? [[0, 24], [m.want, g], [-m.want, g]] : [[0, g], [s - w, g], [w - s, g]]) { // with its place under the middle, or else to one side, until there is plenty of room again
        const x = aside(m, by); if (Math.abs(m.x - x) > w - s + 1 || !free(x - w - gap, t - gap, x + w + gap, m.y + gap)) continue;
        room = m.room + 1; if (m.mode === 2 || room > 2) { m.want = by; m.next = 2; names++; taken.push([x - w, t, x + w, m.y]); text(m.d, metres(m.off)); } break; // a gap that is about to close is not worth a name
      }
      m.room = room;
      if (!m.next && signs < SIGNS[small] * most && free(m.x - s, t, m.x + s, m.y)) { m.next = 1; signs++; taken.push([m.x - s, t, m.x + s, m.y]); }
    }
    for (const m of marks) if (m.el) show(m, m.next);
  }

  // ---------------------------------------------------------------- the target
  /** place: one of PLACES or a pin of the player's own, { name, x, y, z, r }. Null for none. */
  function set(place) { target = place; wait = 0; if (!place) return; text(title, place.name); half = 0; away = Math.hypot(place.x - fly.pos.x, place.z - fly.pos.z) > place.r; }
  /** The largest stretch these parts of the display leave free between two sides of the screen: where it begins and ends, going down. On a phone that can be between any two of them. */
  const gap = (l, r, parts) => {
    const foot = innerHeight * 0.74, best = [50, 50]; let t = 50; for (const [, top, , low] of [...parts.filter((o) => o[0] < r && o[2] > l).sort((a, b) => a[1] - b[1]), [0, foot + 8, 0, foot + 8]]) { const b = Math.min(foot, top - 8); if (b - t > best[1] - best[0]) { best[0] = t; best[1] = b; } t = Math.max(t, low + 8); } return best;
  };
  const room = (l, r) => { const g = gap(l, r, [...display, ...words]); return g[1] - g[0] < 36 ? gap(l, r, display) : g; }; // where the smallest phones have none to spare, it covers what somebody says for a moment, not the buttons
  function lead(dt) {
    const { x, y, z } = target, W = innerWidth, was = goal.dataset.at, dist = metres(Math.hypot(x - fly.pos.x, z - fly.pos.z)); if (far.textContent !== dist || !half) { far.textContent = dist; half = tag.offsetWidth / 2; tall = tag.offsetHeight + arrow.getBoundingClientRect().height + 4; }
    const front = see(x, y, z), l = EDGE + half; let X = v.x, Y = v.y, at = 'here'; // the arrow stands on the place
    if (front && X > l && X < W - l) {
      const [t, b] = room(X - half, X + half); if (Y > b) { at = 'down'; Y = b; }
      else if (Y - t < tall + (was === 'up' ? 10 : 0) && b - Y > Y - t) { at = 'up'; Y = Math.max(t, Math.min(Y, b + 6 - tall)); } else Y = Math.max(Y, Math.min(b, t + tall - 6)); // with more room below the place than above, from there
    }
    else {
      // Out of view: at the side that is the shorter way round, as high up as it will be once the plane has turned
      v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const d = Math.hypot(v.x, v.z), e = camera.projectionMatrix.elements; if (v.z < 0 || Math.abs(v.x) > d * 0.12) side = v.x < 0 ? -1 : 1; // right behind, it stays where it was
      const wide = EDGE + half * 2 + 40, [t, b] = side < 0 ? room(0, wide) : room(W - wide, W); at = side < 0 ? 'left' : 'right'; X = side < 0 ? EDGE : W - EDGE; Y = clamp((0.5 - (v.y * e[5]) / d / 2) * innerHeight - 40, t + 18, Math.max(t + 18, b - 18)); if (was === at) Y = lerp(level, Y, 1 - Math.exp(-dt * 10));
    }
    level = Y; if (was !== at) goal.dataset.at = at; put(goal, X, Y, at === 'left' ? '0,-50%' : at === 'right' ? '-100%,-50%' : at === 'up' ? '-50%,0' : '-50%,-100%');
  }

  layer.addEventListener('click', (e) => { const m = marks.find((o) => o.el?.contains(e.target)); if (m) tap(m.p); });
  // On a touch screen the stick has the lower left to itself, names and all. A tap there that neither lasts nor moves steers nothing, so it is for the name under it
  const zone = $('stick'); let touch = null; zone.addEventListener('pointerdown', (e) => { touch = e.target === zone ? e : null; }); // not on the ring, which no name covers
  zone.addEventListener('pointerup', ({ pointerId, clientX: x, clientY: y, timeStamp }) => {
    if (touch?.pointerId !== pointerId || timeStamp - touch.timeStamp > 300 || Math.hypot(x - touch.clientX, y - touch.clientY) > 10) return;
    let best = null, least = 14; for (const m of marks) if (m.mode) { const r = m.el.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < least) { least = d; best = m; } } if (best) tap(best.p);
  });
  addEventListener('resize', () => { for (const m of marks) { m.el?.remove(); m.el = m.at = null; m.mode = m.fade = 0; } half = wait = 0; }); // the names may come out at another size
  return {
    set, get target() { return target; }, marks,
    /** Every frame of a flight. leading: whether the target counts; the rounds have a marker of their own. */
    update(dt, leading) {
      camera.updateMatrixWorld(); camera.updateProjectionMatrix(); // the frame is about to be drawn from here: a name must not trail behind its place
      const on = leading && !!target; if (goal.hidden === on) goal.hidden = !on; if (on) lead(dt); if ((wait -= dt) <= 0) { wait = PACE; choose(leading ? 1 : 0.5); }
      for (const m of marks) if (m.mode || m.fade > 0) { if (!m.mode) m.fade -= dt; if (see(m.p.x, m.p.y, m.p.z)) { m.x = v.x; m.y = v.y; } else m.y = -99; m.slide = lerp(m.slide, m.want, 1 - Math.exp(-dt * 9)); const x = m.mode === 1 ? m.x : aside(m, m.slide), at = `${Math.round(m.x - x)}px`; if (m.at !== at) m.el.style.setProperty('--at', (m.at = at)); put(m.el, x, m.y - TAIL, '-50%,-100%'); }
    },
    /** The target, once: when the plane gets there. It is one no more after that. */
    arrived() { if (!target) return null; const d = Math.hypot(target.x - fly.pos.x, target.z - fly.pos.z); if (!away) { away = d > target.r * 1.5; return null; } if (d > target.r) return null; const p = target; set(null); return p; },
    /** What the plane is heading for, of the places with a sign on the screen. */
    ahead() { const { pos, fwd } = fly, c = see(pos.x + fwd.x * 4000, pos.y + fwd.y * 4000, pos.z + fwd.z * 4000) ? [v.x, v.y] : [innerWidth / 2, innerHeight / 2]; let best = null, least = Infinity; for (const m of marks) if (m.mode) { const d = Math.hypot(m.x - c[0], m.y - 20 - c[1]); if (d < least) { least = d; best = m.p; } } return best; },
    /** On the little map, which g draws in metres: the stations, the landmarks without a postcard and the way to the target. r: how far it shows. unit: how much larger marks have to be as it zooms out. */
    drawMap(g, r, unit, leading) {
      const { x, z } = fly.pos, dot = (p, size) => { if (Math.hypot(p.x - x, p.z - z) > r + 60 * unit || (p.far && !open())) return; g.beginPath(); g.arc(p.x, p.z, size * unit, 0, 7); g.fill(); g.stroke(); }; g.strokeStyle = '#0c2350';
      g.fillStyle = '#fff'; g.lineWidth = 9 * unit; for (const p of PLACES) if (p.lines) dot(p, 26); g.fillStyle = '#f3c831'; g.lineWidth = 12 * unit; for (const p of PLACES) if (!p.lines && !p.card) dot(p, 40);
      if (!leading || !target) return; const dx = target.x - x, dz = target.z - z, k = Math.min(1, (r - 150 * unit) / Math.hypot(dx, dz)), X = x + dx * k, Z = z + dz * k; // beyond its edge, a mark on the rim
      g.strokeStyle = '#d8322c'; g.lineWidth = 20 * unit; g.setLineDash([60 * unit, 45 * unit]); g.beginPath(); g.moveTo(x, z); g.lineTo(X, Z); g.stroke(); g.setLineDash([]); g.fillStyle = '#f3c831'; g.strokeStyle = '#0c2350'; g.lineWidth = 20 * unit; g.beginPath(); g.arc(X, Z, 84 * unit, 0, 7); g.fill(); g.stroke();
    },
  };
}
