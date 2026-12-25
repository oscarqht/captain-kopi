// When trains run. The times are made up: evenly spaced, with a stop at every station, and never two trains in one place. Kept free of three.js, for the worker.
export const KIND = { heavy: { long: 22.8, wide: 3.2, tall: 3.75, doors: 4, speed: 19.4, push: 0.9, wait: 24, every: 140, most: 210 }, light: { long: 11.8, wide: 2.8, tall: 3.5, doors: 2, speed: 11.5, push: 0.9, wait: 17, every: 110, most: 120 } }; // metres, metres a second and seconds. every: from one train to the next; most: cars that are ever drawn at once
export const HOOD = 12; // metres: how deep into a tunnel mouth a car's middle is before it goes
const TIGHT = 2.4, STEP = 12, SPARE = 4; // metres between the middles of two tracks on which cars would touch, and between the places looked at; seconds to leave between two trains

/** The point s metres along a run, as [x, z, y]. Past its ends it goes straight on, into the tunnel. */
export function point({ p, D, n, length, loop }, s, out = [0, 0, 0]) {
  if (loop) s = ((s % length) + length) % length; let a = 0, b = n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (D[m] <= s) a = m; else b = m - 1; }
  const t = (s - D[a]) / (D[a + 1] - D[a] || 1), i = a * 3; for (let j = 0; j < 3; j++) out[j] = p[i + j] + (p[i + 3 + j] - p[i + j]) * t; return out;
}

/** One train's way: [seconds, metres, speed, push] for every change of pace, and how long it takes in all. */
function course({ length, loop, open, stops, half }, { speed, push }, wait) {
  const K = [], S = stops.map(([s]) => s); let t = 0;
  const go = (from, to, still0, still1) => { const d = to - from, ends = +still0 + +still1; if (d <= 0) return; const top = Math.min(speed, ends ? Math.sqrt((2 * push * d) / ends) : speed), ramp = (top * top) / (2 * push), flat = Math.max(0, d - ends * ramp); let s = from; if (still0) { K.push(t, s, 0, push); t += top / push; s += ramp; } K.push(t, s, top, 0); t += flat / top; s += flat; if (still1) { K.push(t, s, top, -push); t += top / push; } };
  const halt = (s) => { K.push(t, s, 0, 0); t += wait; };
  if (!S.length) go(-half - HOOD - 2, length + half + HOOD + 2, false, false);
  else {
    if (!loop && !open[0]) go(-half - HOOD - 2, S[0], false, true);
    S.forEach((s, i) => { halt(s); if (i + 1 < S.length) go(s, S[i + 1], true, true); });
    if (loop) go(S[S.length - 1], length + S[0], true, true); else if (!open[1]) go(S[S.length - 1], length + half + HOOD + 2, true, false);
  }
  return { K, T: t };
}
/** Where a train is, u seconds after it set out. */
export function reach(K, u) { let a = 0, b = K.length / 4 - 1; while (a < b) { const m = (a + b + 1) >> 1; if (K[m * 4] <= u) a = m; else b = m - 1; } const i = a * 4, d = u - K[i]; return K[i + 1] + K[i + 2] * d + (K[i + 3] * d * d) / 2; }
/** When it is first, or last, at a place. */
function when(K, T, s, last) { let a = 0, b = T; for (let i = 0; i < 18; i++) { const m = (a + b) / 2, r = reach(K, m); if (last ? r <= s : r < s) a = m; else b = m; } return (a + b) / 2; }

/** Adds to each run what trains.js needs: D (metres to each point), length, kind, cars, half, K, T, gap (seconds between trains) and shift (seconds its trains are ahead of the clock). */
export function schedule(runs, lines) {
  for (const w of runs) {
    const { p } = w, n = (w.n = p.length / 3), D = (w.D = new Float32Array(n)); for (let i = 1; i < n; i++) D[i] = D[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]);
    const { cars } = lines[w.line]; w.length = D[n - 1]; w.cars = cars; w.kind = cars > 2 ? 'heavy' : 'light'; const k = KIND[w.kind]; w.half = (cars * k.long) / 2; w.gap = k.every * (w.loop || w.stops.length > 2 ? 1 : 2);
    let { K, T } = course(w, k, k.wait); if (w.loop) { const all = Math.max(1, Math.round(T / w.gap)) * w.gap; ({ K, T } = course(w, k, k.wait + (all - T) / w.stops.length)); T = all; } // a whole number of trains goes round a loop
    w.K = new Float32Array(K); w.T = T; w.shift = 0;
  }
  // which places each pair of runs shares, and so how far apart in time their trains may not be
  const grid = new Map(), key = (x, z) => (Math.floor(x / 16) + 4096) * 8192 + Math.floor(z / 16) + 4096, seen = runs.map((w) => { const l = []; for (let s = 0; s < w.length; s += STEP) if (!w.hide.some(([a, b]) => s > a + HOOD && s < b - HOOD)) l.push([s, ...point(w, s)]); return l; });
  seen.forEach((l, i) => { for (const q of l) { const k = key(q[1], q[2]); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(i, q[0]); } });
  const held = (w, s) => [when(w.K, w.T, s - w.half, false), when(w.K, w.T, s + w.half, true)], clash = runs.map(() => new Map()), e = [0, 0, 0], f = [0, 0, 0];
  seen.forEach((l, i) => { for (const [s, x, z, y] of l) { let mine = null; const near = new Map(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = grid.get(key(x + a * 16, z + b * 16)); if (c) for (let q = 0; q < c.length; q += 2) if (c[q] < i) { // the closest place on each run before this one
    const j = c[q], w = runs[j], o = c[q + 1]; point(w, o - STEP / 2, e); point(w, o + STEP / 2, f); const dx = f[0] - e[0], dz = f[1] - e[1], t = Math.min(1, Math.max(0, ((x - e[0]) * dx + (z - e[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - e[0] - dx * t, z - e[1] - dz * t); if (d < TIGHT && Math.abs(e[2] - y) < 3 && !(near.get(j)?.[0] <= d)) near.set(j, [d, o + (t - 0.5) * STEP]); } }
    for (const [j, [, o]] of near) { mine ||= held(runs[i], s); const his = held(runs[j], o), G = Math.min(runs[i].gap, runs[j].gap), bad = clash[i].get(j) || clash[i].set(j, new Uint16Array(G)).get(j); for (let v = Math.floor(mine[0] - his[1] - SPARE), end = Math.min(v + G, mine[1] - his[0] + SPARE); v <= end; v++) bad[((v % G) + G) % G]++; } // v: shift of this run less that of the other
  } });
  // one run after another takes the time furthest from any trouble with those before it
  runs.forEach((w, i) => {
    const cost = new Float64Array(w.gap); for (let v = 0; v < w.gap; v++) for (const [j, bad] of clash[i]) cost[v] += bad[(((v - runs[j].shift) % bad.length) + bad.length) % bad.length];
    let best = -1, room = -1; const least = Math.min(...cost); for (let v = 0; v < w.gap; v++) if (cost[v] === least) { let r = 0; while (r < w.gap / 2 && cost[(v + r) % w.gap] === least && cost[(v - r + w.gap) % w.gap] === least) r++; if (r > room) { room = r; best = v; } } w.shift = clash[i].size ? best : Math.round(i * 37.7) % w.gap;
  });
  return runs;
}
