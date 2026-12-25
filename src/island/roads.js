import { groundHeight } from '../world.js';

// Cars on the streets: where they are, not what they look like (cars.js). Kept free of three.js. lay() runs in the worker and turns the streets of a sector, from tools/island/roads.py,
// into lines to drive along. createTraffic() puts cars on those near the plane. They keep left, hold their distance, wait at red and give way, and turn off where there is somewhere to go.
const LANE = 3.4, DIP = 36, STEEP = 0.14, STEP = 0.7, W = 6, INFO = 21; // LANE: metres. DIP, STEEP: how far before a tunnel cars start to go down, and how steeply: out of sight, not into a wall. STEP: a street that starts this much higher or lower than another ends is out of reach, as where the map joins a road on the ground to the middle of a flyover. W, INFO: numbers kept for each point and for each line
const CYCLE = 64, TICK = 0.25; // seconds: from one green to the next, and between looks at which streets are near
const DENSITY = [0.0135, 0.0125, 0.0100, 0.0080, 0.0062, 0.0090, 0.0065, 0.0024], PULL = [12, 9, 7, 5, 3, 2.2, 1.6, 0.35]; // by kind of street, from motorway to back street (CLASS in roads.py): cars to the metre of each lane, and how likely one is to be turned into
/** What drives about: metres long, wide and tall, and how it takes to hurrying. */
export const KINDS = [
  { name: 'hatch', long: 4.1, wide: 1.8, tall: 1.5, pace: 1 }, { name: 'saloon', long: 4.65, wide: 1.83, tall: 1.46, pace: 1.03 }, { name: 'taxi', long: 4.65, wide: 1.83, tall: 1.62, pace: 1.04 }, { name: 'van', long: 4.7, wide: 1.9, tall: 1.98, pace: 0.96 },
  { name: 'lorry', long: 7.6, wide: 2.3, tall: 3.1, pace: 0.85 }, { name: 'bus', long: 12, wide: 2.55, tall: 3.15, pace: 0.84 }, { name: 'decker', long: 12, wide: 2.55, tall: 4.4, pace: 0.82 }, { name: 'boxes', long: 15.6, wide: 2.5, tall: 4.05, pace: 0.8 },
];
const MIX = [[30, 31, 11, 13, 8, 2, 0.5, 4.5], [31, 31, 12, 12, 7, 2, 1.5, 3.5], [31, 30, 13, 11, 6, 3.5, 3, 2.5], [32, 29, 13, 12, 6, 4, 3, 1], [34, 29, 12, 13, 5, 4, 2.5, 0.5], [32, 31, 12, 13, 7, 2, 1, 2], [33, 31, 13, 13, 5, 2.5, 2, 0.5], [40, 34, 8, 14, 4, 0, 0, 0]].map((r) => { let s = 0; const t = r.reduce((a, b) => a + b); return r.map((v) => (s += v / t)); });

/** From the columns of a sector's file. Returns P, for each point x, y, z, the way to the driver's right (longer in a bend, so that lanes stay as wide) and the metres from the start; and I, INFO numbers for each line, which goes one way only. */
export function lay({ n, kind, speed, lanes, sig, stop, deep, count, X, Z, H }, cx, cz) {
  const P = [], I = []; let o = 0;
  for (let i = 0; i < n; i++) {
    const cls = kind[i] & 15, there = lanes[i] & 15, back = lanes[i] >> 4, raw = []; let x = Math.round(cx * 10), z = Math.round(cz * 10); const x0 = x + X[o], z0 = z + Z[o];
    for (let j = 0; j < count[i]; j++, o++) { x += X[o]; z += Z[o]; raw.push([x / 10, z / 10, H[o] / 10]); }
    const line = [raw[0]]; for (let j = 1; j < raw.length; j++) { const a = raw[j - 1], b = raw[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.ceil(l / 30); let up = 0; for (let t = 0; t <= q; t++) up = Math.max(up, groundHeight(a[0] + ((b[0] - a[0]) * t) / q, a[1] + ((b[1] - a[1]) * t) / q)); for (let t = 1; t < q && up > 0; t++) line.push(a.map((v, c) => v + ((b[c] - v) * t) / q)); line.push(b); } // more points where it goes over a hill
    let len = 0; const D = line.map((p, j) => (j ? (len += Math.hypot(p[0] - line[j - 1][0], p[1] - line[j - 1][1])) : 0)); if (len < 1) continue;
    const down = [0, 1].map((end) => (((deep[i] >> (end * 4)) & 15) * DIP) / 15); // metres of the way down that lie behind a car at each end
    for (const end of [0, 1]) if (down[end]) { const at = end ? len - down[1] : down[0]; if (at > 0 && at < len) { const j = D.findIndex((d) => d > at), t = (at - D[j - 1]) / (D[j] - D[j - 1]); line.splice(j, 0, line[j - 1].map((v, c) => v + (line[j][c] - v) * t)); D.splice(j, 0, at); } }
    const y = line.map((p, j) => { let dip = 0; for (const end of [0, 1]) dip = Math.max(dip, down[end] - (end ? len - D[j] : D[j])); return groundHeight(p[0], p[1]) + (p[2] || 0.05) - dip * STEEP; }), m = line.length, wide = (there + back) * LANE;
    const way = (rev, k, twin) => {
      const at = (j) => (rev ? m - 1 - j : j), from = P.length / W; let v = (speed[i] * 5) / 3.6;
      for (let j = 0; j < m; j++) {
        const p = line[at(j)], a = line[at(Math.max(0, j - 1))], b = line[at(Math.min(m - 1, j + 1))], u = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, w = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1; let ax = (p[0] - a[0]) / u, az = (p[1] - a[1]) / u, bx = (b[0] - p[0]) / w, bz = (b[1] - p[1]) / w; if (!j) { ax = bx; az = bz; } if (j === m - 1) { bx = ax; bz = az; }
        const c = ax * bx + az * bz, h = Math.max(0.6, Math.sqrt(Math.max(0, (1 + c) / 2))), nx = ax + bx, nz = az + bz, l = Math.hypot(nx, nz) || 1; if (c < 0.995) v = Math.min(v, Math.sqrt((2.6 * Math.max(9, (Math.min(u, 40) + Math.min(w, 40)) / 2)) / Math.acos(Math.max(-1, c)))); P.push(p[0], y[at(j)], p[1], -nz / l / h, nx / l / h, rev ? len - D[at(j)] : D[j]);
      }
      const s0 = stop[+rev][i] / 10, s1 = stop[+!rev][i] / 10; let bx = Infinity, bz = Infinity, ex = -Infinity, ez = -Infinity; for (const p of line) { bx = Math.min(bx, p[0]); ex = Math.max(ex, p[0]); bz = Math.min(bz, p[1]); ez = Math.max(ez, p[1]); }
      I.push(from, m, cls, k, -wide / 2 + LANE / 2, Math.max(4, v), len, s0, len - s1, sig[+!rev][i], ...(rev ? [x, z, x0, z0] : [x0, z0, x, z]), twin, (kind[i] >> (rev ? 6 : 5)) & 1, (kind[i] >> (rev ? 5 : 6)) & 1, (kind[i] >> 4) & 1, (bx + ex) / 2, (bz + ez) / 2, Math.hypot(ex - bx, ez - bz) / 2);
    };
    const first = I.length / INFO; if (there) way(false, there, back ? first + 1 : -1); if (back) way(true, back, there ? first : -1);
  }
  return { P: new Float32Array(P), I: new Float64Array(I) };
}

/** What a traffic light says: 2 go, 1 clear the way, 0 wait. sig: 128, plus 64 for those who go second, plus how far along this crossing is. */
export const light = (sig, t) => { if (!sig) return 2; const u = (t + (sig & 63) + (sig & 64 ? CYCLE / 2 : 0)) % CYCLE; return u < 26 ? 2 : u < 29 ? 1 : 0; };

/** most: cars at once. reach: metres from the middle of things to where they start. */
export function createTraffic({ most = 2200, reach = 2300, rnd = Math.random } = {}) {
  const packs = new Map(), nodes = new Map(), cars = [], spare = []; let clock = 0, next = 0, share = 1, busy = 1, X = 0, Z = 0;
  const node = (kx, kz) => { const k = (kx + 1048576) * 2097152 + kz + 1048576; let q = nodes.get(k); if (!q) nodes.set(k, (q = { k, out: [], inn: [], now: [] })); return q; };

  // ---------------------------------------------------------------- places on the lines
  /** s metres along lane k: [x, y, z, dx, dz]. */
  function along(l, k, s, hint, out) {
    const { P, n } = l, o = l.off + k * LANE; let i = Math.min(hint, n - 2); while (i > 0 && P[i * W + 5] > s) i--; while (i < n - 2 && P[i * W + W + 5] <= s) i++; const a = i * W, b = a + W, t = (s - P[a + 5]) / (P[b + 5] - P[a + 5] || 1);
    out[0] = P[a] + (P[b] - P[a]) * t + (P[a + 3] + (P[b + 3] - P[a + 3]) * t) * o; out[1] = P[a + 1] + (P[b + 1] - P[a + 1]) * t; out[2] = P[a + 2] + (P[b + 2] - P[a + 2]) * t + (P[a + 4] + (P[b + 4] - P[a + 4]) * t) * o;
    const dx = P[b] - P[a], dz = P[b + 2] - P[a + 2], h = Math.hypot(dx, dz) || 1; out[3] = dx / h; out[4] = dz / h; return i;
  }
  /** On the curve from one line to the next, given as four points; beyond its ends it goes straight on. */
  function bend(c, t, out) { if (t < 0 || t > 1) { const i = t < 0 ? 0 : 6, e = t < 0 ? t * 3 : (t - 1) * 3; for (let j = 0; j < 3; j++) out[j] = c[(t < 0 ? 0 : 9) + j] + (c[i + 3 + j] - c[i + j]) * e; return; } const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; for (let j = 0; j < 3; j++) out[j] = a * c[j] + b * c[3 + j] + d * c[6 + j] + e * c[9 + j]; }
  /** Where a car's middle is, or a place some metres ahead of it. */
  function place(c, ahead, out) { const s = c.s + ahead, l = c.L; if (s < l.a && c.pl) bend(c.p, 1 + (s - l.a) / c.pl, out); else if (s > l.b && c.to) bend(c.c, (s - l.b) / c.cl, out); else c.i = along(l, c.k, s, c.i, out); return out; }

  // ---------------------------------------------------------------- cars coming, going and changing lines
  const enter = (c, l, k) => { c.L = l; c.k = k; c.i = 0; c.lead = l.tail[k]; c.back = null; if (c.lead) c.lead.back = c; else l.head[k] = c; l.tail[k] = c; };
  const leave = (c) => { const l = c.L, k = c.k; if (c.back) c.back.lead = c.lead; else l.tail[k] = c.lead; if (c.lead) c.lead.back = c.back; else l.head[k] = c.back; c.lead = c.back = null; };
  const clear = (c) => { if (c.at) { c.at.now.splice(c.at.now.indexOf(c), 1); c.at = null; } }, forget = (c) => { leave(c); clear(c); c.L = c.to = null; cars[c.n] = cars[cars.length - 1]; cars[c.n].n = c.n; cars.pop(); spare.push(c); };
  function make(l, k, s, v) {
    const c = spare.pop() || { p: new Float64Array(12), c: new Float64Array(12) }, r = rnd(), m = MIX[l.cls]; let kind = 0; while (kind < 7 && r > m[kind]) kind++; const K = KINDS[kind];
    Object.assign(c, { n: cars.length, kind, long: K.long, pace: K.pace * (0.88 + rnd() * 0.24), hue: rnd(), s, v, to: null, asked: false, go: false, at: null, pl: 0, cl: 0, vt: 99, turn: 0, was: 99, stall: 0, brake: 0, gone: 0 }); cars.push(c); enter(c, l, k); return c;
  }
  const A = [0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0], side = (l, m) => Math.atan2(l.ex * m.oz - l.ez * m.ox, l.ex * m.ox + l.ez * m.oz); // how far m turns off from l: to the right is positive
  /** Picks where a car goes after its line, as its lane allows, and draws the curve that leads there. */
  function choose(c) {
    c.asked = true; const l = c.L, n = l.lanes, k = c.k; let left = null, right = null, to = null, tk = 0, best = 0, sum = 0; const ahead = [];
    for (const m of l.end.out) { if (m === l.twin || Math.abs(m.P[1] - l.P[(l.n - 1) * W + 1]) > STEP) continue; const a = side(l, m); if (Math.abs(a) > 2.75) continue; if (a < -0.7) { if (!left || m.pull > left.pull) left = m; } else if (a > 0.7) { if (!right || m.pull > right.pull) right = m; } else { m.turn = a; ahead.push(m); } }
    if (left && k === 0 && (!ahead.length || rnd() < 0.05 + 0.03 * left.pull)) to = left; else if (right && k === n - 1 && (!ahead.length || rnd() < 0.04 + 0.025 * right.pull)) { to = right; tk = right.lanes - 1; } else if (!ahead.length && (left || right)) { to = left && (!right || k < n / 2) ? left : right; tk = to === right ? Math.max(0, right.lanes - n + k) : Math.min(k, left.lanes - 1); }
    else if (ahead.length === 1) to = ahead[0]; else if (ahead.length) { // the street forks: lanes on the left go left
      ahead.sort((a, b) => a.turn - b.turn); if (n > 1) { let m = 0; for (const q of ahead) m += q.lanes; let u = ((k + 0.2 + rnd() * 0.6) / n) * m; for (const q of ahead) { to = q; if (u < q.lanes) break; u -= q.lanes; } } else { for (const q of ahead) sum += q.pull; best = rnd() * sum; for (const q of ahead) { to = q; if ((best -= q.pull) < 0) break; } } }
    if (to && Math.abs(side(l, to)) <= 0.7) { // which lane: straight on, unless another street joins from one side
      const m = to.lanes; tk = m > n ? Math.floor(((k + rnd()) * m) / n) : Math.floor(((k + 0.5) * m) / n);
      if (ahead.length < 2) for (const q of l.end.inn) if (q !== l && q !== to.twin && Math.abs(side(q, to)) <= 0.7) tk = side(l, to) > side(q, to) ? Math.min(k, m - 1) : Math.max(0, m - n + k); // coming round to the right means coming from the left
    }
    if (!to && l.twin?.on) { to = l.twin; tk = 0; } c.to = to; c.tk = Math.min(Math.max(tk, 0), to ? to.lanes - 1 : 0); c.cl = 0; c.vt = 99; c.turn = 0; if (!to) return;
    along(l, k, l.b, 1e9, A); along(to, c.tk, to.a, 0, B); const d = Math.hypot(B[0] - A[0], B[2] - A[2]), dot = A[3] * B[3] + A[4] * B[4], h = d * (0.36 + 0.3 * Math.max(0, -dot)), q = c.c, turn = to === l.twin ? Math.PI : side(l, to);
    q[0] = A[0]; q[1] = A[1]; q[2] = A[2]; q[3] = A[0] + A[3] * h; q[4] = A[1] + (B[1] - A[1]) / 3; q[5] = A[2] + A[4] * h; q[6] = B[0] - B[3] * h; q[7] = B[1] - (B[1] - A[1]) / 3; q[8] = B[2] - B[4] * h; q[9] = B[0]; q[10] = B[1]; q[11] = B[2];
    let x = q[0], z = q[2]; for (let i = 1; i <= 8; i++) { bend(q, i / 8, A); c.cl += Math.hypot(A[0] - x, A[2] - z); x = A[0]; z = A[2]; } c.cl = Math.max(c.cl, 0.5); if (Math.abs(turn) > 0.2) c.vt = Math.max(3, Math.min(20, 1.15 * Math.sqrt((2.4 * c.cl) / Math.abs(turn)))); c.turn = Math.abs(turn) < 0.5 ? 0 : Math.sign(turn);
  }
  /** Do two ways over a junction cross? */
  const turn = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax), meet = (p, q) => turn(p[0], p[2], p[9], p[11], q[0], q[2]) * turn(p[0], p[2], p[9], p[11], q[9], q[11]) < 0 && turn(q[0], q[2], q[9], q[11], p[0], p[2]) * turn(q[0], q[2], q[9], q[11], p[9], p[11]) < 0;
  /** May the first car in its lane go over the line? dist: metres from its nose to there. */
  function may(c, dist) {
    const l = c.L, N = l.end, to = c.to, g = light(l.sig, clock); if (g === 0 && !(c.turn > 0 && light(l.sig, clock - 2) === 1)) return false; if (g === 1 && c.turn <= 0 && dist > (c.v * c.v) / 7) return false; if (!to) return true;
    const T = to.tail[c.tk]; if (T && T.v < 3 && T.s - T.long / 2 - to.a < c.long + 1.5) return false; if (c.stall > 25) return true; // room on the far side
    for (const o of N.now) if (o.over !== l && meet(c.c, o.go ? o.c : o.p)) return false; // somebody is on the way over, or about to be
    for (const m of N.inn) { if (m === l) continue; for (let k = 0; k < m.lanes; k++) { const o = m.head[k]; if (!o || !o.to || !(m.rank < l.rank || (c.turn > 0 && o.turn <= 0 && m.rank === l.rank && l.sig))) continue; const d = m.b - o.s, same = o.to === to && o.tk === c.tk; if (o.v > 1 && d < o.v * (same && !c.turn ? 1.3 : 3) + 4 && (same || meet(c.c, o.c)) && light(m.sig, clock) > 0) return false; } } // those with more right to be here
    return true;
  }
  function step(c, dt) {
    const l = c.L; if (c.to && !c.to.on) { c.to = null; c.asked = false; c.go = false; clear(c); } if (!c.asked) choose(c);
    const v0 = Math.max(2, Math.min(l.v * c.pace, 30)); let v = c.v, room = 1e9, vl = 0, top = v0; const o = c.lead; if (o) { room = o.s - c.s - (o.long + c.long) / 2; vl = o.v; } else if (c.to) { const T = c.to.tail[c.tk]; if (T && T !== c) { room = l.b - c.s + c.cl + T.s - c.to.a - (T.long + c.long) / 2; vl = T.v; } }
    if (c.s < l.a) top = Math.min(top, c.was); const dist = l.b - c.s - c.long / 2; if (c.vt < 90) top = Math.min(top, Math.sqrt(c.vt * c.vt + 4 * Math.max(0, dist)));
    if (!c.go && !o && dist < v * 3 + 14) { if (may(c, dist)) { if (dist < (v * v) / 6 + 1.5) { c.go = true; c.over = l; c.at = l.end; l.end.now.push(c); } } else if (dist + 1 < room) { room = dist + 1.2; vl = 0; } }
    const want = 2 + v * 1.05 + (v * (v - vl)) / 4.6, r = v / top; let a = 1.9 * (1 - r * r * r * (r > 1 ? 2 : 1)); if (room < 1e8) { const q = Math.max(0, want) / Math.max(room, 0.35); a -= 1.9 * q * q; } a = Math.max(-7.5, a); v = Math.max(0, v + a * dt); if (room < 0.3 && v > vl) v = Math.min(v, vl); c.v = v; c.s += v * dt; c.brake += ((a < -0.9 || v < 0.25 ? 1 : 0) - c.brake) * Math.min(1, dt * 8); c.stall = v < 0.3 && light(l.sig, clock) ? c.stall + dt : v > 2 ? 0 : c.stall;
    if (c.stall > 45 && Math.hypot(l.x - X, l.z - Z) > 700) { forget(c); return; } // a jam out of the way: nobody misses one car
    if (c.at && !c.go && c.s - c.long / 2 > l.a) clear(c);
    if (!c.to) { if (c.s > l.len) forget(c); return; }
    if (c.s >= l.b) { const to = c.to, p = c.p; leave(c); if (!c.at) { c.over = l; c.at = l.end; l.end.now.push(c); } c.s = to.a - c.cl + c.s - l.b; c.p = c.c; c.c = p; c.pl = c.cl; c.was = c.vt; c.to = null; c.asked = c.go = false; enter(c, to, c.tk); }
  }

  // ---------------------------------------------------------------- which streets are awake
  const count = (l) => (l.b - l.a) * DENSITY[l.cls] * share * busy;
  function wake(pack, i) {
    const o = i * INFO, I = pack.I, from = I[o], n = I[o + 1], P = pack.P.subarray(from * W, (from + n) * W), cls = I[o + 2], lanes = I[o + 3], e = (n - 1) * W, near = (a, step) => { let j = a, x = P[a], z = P[a + 2]; do j += step; while (j > 0 && j < e && Math.hypot(P[j] - x, P[j + 2] - z) < 9); const dx = (P[j] - x) * Math.sign(step), dz = (P[j + 2] - z) * Math.sign(step), h = Math.hypot(dx, dz) || 1; return [dx / h, dz / h]; }, [ox, oz] = near(0, W), [ex, ez] = near(e, -W);
    const l = { P, n, cls, lanes, off: I[o + 4], v: I[o + 5], len: I[o + 6], a: I[o + 7], b: I[o + 8], sig: I[o + 9], start: node(I[o + 10], I[o + 11]), end: node(I[o + 12], I[o + 13]), mate: I[o + 14], up: I[o + 15], down: I[o + 16], rank: I[o + 17] ? -1 : cls, pull: PULL[cls] * (0.6 + 0.4 * lanes), ox, oz, ex, ez, head: new Array(lanes).fill(null), tail: new Array(lanes).fill(null), twin: null, on: true, x: I[o + 18], z: I[o + 19], turn: 0 };
    pack.L[i] = l; l.start.out.push(l); l.end.inn.push(l); const t = l.mate >= 0 ? pack.L[l.mate] : null; if (t) { l.twin = t; t.twin = l; }
    for (let k = 0; k < lanes; k++) { const q = Math.min(Math.floor(count(l) + rnd()), Math.floor((l.b - l.a) / 15)), step = (l.b - l.a) / q; for (let j = q; j--; ) if (cars.length < most) make(l, k, l.a + (j + 0.2 + 0.6 * rnd()) * step, l.v * 0.8); }
  }
  function rest(pack, i) { const l = pack.L[i]; pack.L[i] = null; l.on = false; for (let k = 0; k < l.lanes; k++) while (l.tail[k]) forget(l.tail[k]); if (l.twin) l.twin.twin = null; for (const [q, a] of [[l.start, l.start.out], [l.end, l.end.inn]]) { a.splice(a.indexOf(l), 1); if (!q.out.length && !q.inn.length) nodes.delete(q.k); } }
  function look() {
    let sum = 0; for (const p of packs.values()) for (let i = 0, o = 0; i < p.L.length; i++, o += INFO) { const d = Math.hypot(p.I[o + 18] - X, p.I[o + 19] - Z) - p.I[o + 20]; if (d < reach) sum += (p.I[o + 8] - p.I[o + 7]) * p.I[o + 3] * DENSITY[p.I[o + 2]]; if (p.L[i]) { if (d > reach * 1.1) rest(p, i); } } share = Math.min(1, (most * 0.9) / (sum * busy || 1));
    for (const p of packs.values()) for (let i = 0, o = 0; i < p.L.length; i++, o += INFO) { const l = p.L[i]; if (!l) { if (Math.hypot(p.I[o + 18] - X, p.I[o + 19] - Z) - p.I[o + 20] < reach) wake(p, i); continue; }
      if (cars.length >= most || !(l.up || (Math.hypot(l.P[0] - X, l.P[2] - Z) > reach * 0.6 && !l.start.inn.some((q) => q !== l.twin)))) continue; for (let k = 0; k < l.lanes; k++) { const T = l.tail[k], s = l.up ? 1 : l.a; if (rnd() < DENSITY[l.cls] * share * busy * l.v * TICK && (!T || T.s - T.long / 2 > s + 16)) make(l, k, s, l.v * 0.8); } } // more come out of the tunnels, and in from beyond
  }
  return {
    cars, place, get clock() { return clock; }, set clock(t) { clock = t; next = 0; }, get lines() { let n = 0; for (const p of packs.values()) for (const l of p.L) if (l) n++; return n; }, packs, nodes,
    add(id, { P, I }) { if (I.length) { packs.set(id, { P, I, L: new Array(I.length / INFO).fill(null) }); next = 0; } },
    drop(id) { const p = packs.get(id); if (!p) return; p.L.forEach((l, i) => l && rest(p, i)); packs.delete(id); },
    /** x, z: the middle of what can be seen. rush: how busy the roads are at this hour. */
    update(dt, x, z, rush = 1) { X = x; Z = z; busy = rush; clock += dt; if (clock >= next || !next) { next = clock + TICK; look(); } if (dt > 0) for (let i = cars.length; i--; ) if (cars[i]) step(cars[i], dt); },
    clear() { for (const [id, p] of packs) { p.L.forEach((l, i) => l && rest(p, i)); } next = 0; },
  };
}
