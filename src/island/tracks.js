import { Shape, buffers, cover, facades, raise, random, survey } from './build.js';
import { CORE, groundHeight } from '../world.js';
import { schedule } from './timetable.js';

// Runs in the worker: tracks, stations and tunnel mouths from public/island/rail.bin (tools/island/rails.py), as arrays to draw. y is the top of the rails.
const BED = 0.4, WALL = 1.15, SLAB = 1.0, CEIL = 6, HOOD = 26; // metres: rail above the deck, the deck's kerb and thickness, a station's roof above the rails, and how far a tunnel mouth covers the track
const CONCRETE = [112, 109, 103], DECKING = [58, 56, 53], BALLAST = [46, 41, 36], GRASS = [30, 40, 15], PAVED = [128, 124, 116], BLACK = [4, 4, 5], ROOFS = [[150, 153, 151], [118, 128, 126], [152, 141, 124], [134, 146, 150]]; // linear bytes

/** coded() of tools/bake_island.py, read back: rows of numbers, each stored as the step from the one above. */
const rows = (flat, scale) => { const w = scale.length, at = new Array(w).fill(0), out = []; for (let i = 0; i < flat.length; i += w) out.push(scale.map((s, j) => (at[j] += flat[i + j]) / s)); return out; };

export function railway(json, SIZE, colours) {
  const chunks = new Map(), chunk = (x, z) => { const k = `${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`; let c = chunks.get(k); if (!c) chunks.set(k, (c = { x: (Math.floor(x / SIZE) + 0.5) * SIZE, z: (Math.floor(z / SIZE) + 0.5) * SIZE, m: new Shape([['p', Float32Array, 3], ['n8', Int8Array, 4], ['c', Uint8Array, 4], ['t', Float32Array, 2]], 512), f: facades(), piers: [] })); return c; };
  /** Four corners in order round the face, either way, and where it looks; a colour, how much it glows at night, and for tracks where each corner lies across and along the line. */
  const quad = (S, P, nx, ny, nz, col, glow = 0, t = null) => { S.need(4, 6); const [a, b, c] = P, k = S.n, l = Math.hypot(nx, ny, nz) || 1, back = nx * ((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) + ny * ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) + nz * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 0; for (let i = 0; i < 4; i++) { const v = S.n++; S.p.set(P[i], v * 3); S.n8[v * 4] = (nx / l) * 127; S.n8[v * 4 + 1] = (ny / l) * 127; S.n8[v * 4 + 2] = (nz / l) * 127; S.c.set(col, v * 4); S.c[v * 4 + 3] = glow; S.t[v * 2] = t ? t[i * 2] : 99; S.t[v * 2 + 1] = t ? t[i * 2 + 1] : 0; } if (back) { S.tri(k, k + 2, k + 1); S.tri(k, k + 3, k + 2); } else { S.tri(k, k + 1, k + 2); S.tri(k, k + 2, k + 3); } };
  /** A face given by its corners, turned to look away from a point. */
  const face = (S, P, from, col, glow, t) => { const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const out = nx * (a[0] - from[0]) + ny * (a[1] - from[1]) + nz * (a[2] - from[2]); if (out < 0) { P = [P[3], P[2], P[1], P[0]]; if (t) t = [t[6], t[7], t[4], t[5], t[2], t[3], t[0], t[1]]; nx = -nx; ny = -ny; nz = -nz; } quad(S, P, nx, ny, nz, col, glow, t); };
  /** A box standing at (x, z): u to u1 along (dx, dz), v to v1 to the right of it, y0 to y1 up. */
  const box = (S, x, z, dx, dz, u0, u1, v0, v1, y0, y1, col, glow = 0, floor = true) => { const c = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [x + dx * u - dz * v, z + dz * u + dx * v]), mid = [x + (dx * (u0 + u1)) / 2 - (dz * (v0 + v1)) / 2, (y0 + y1) / 2, z + (dz * (u0 + u1)) / 2 + (dx * (v0 + v1)) / 2]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; face(S, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], mid, col, 0); } const flat = (y, g) => c.map((p) => [p[0], y, p[1]]); face(S, flat(y1), mid, col, glow); if (floor) face(S, flat(y0), mid, col, glow); };
  const plate = (S, pts, y, up, col, glow = 0) => { const t = cover(pts); S.need(pts.length, t.length); const k = S.n; for (const p of pts) { const v = S.n++; S.p[v * 3] = p[0]; S.p[v * 3 + 1] = y; S.p[v * 3 + 2] = p[1]; S.n8[v * 4 + 1] = up ? 127 : -127; S.c.set(col, v * 4); S.c[v * 4 + 3] = glow; S.t[v * 2] = 99; } for (let i = 0; i < t.length; i += 3) up ? S.tri(k + t[i], k + t[i + 1], k + t[i + 2]) : S.tri(k + t[i], k + t[i + 2], k + t[i + 1]); };
  const rim = (S, pts, y0, y1, col) => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], s = a < 0 ? -1 : 1, nx = (q[1] - p[1]) * s, nz = -(q[0] - p[0]) * s, P = [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]]; if (Math.hypot(nx, nz) > 0.05) quad(S, P, nx, 0, nz, col); }); };

  const strip = [], core = (x, z) => x > CORE.x - 20 && x < CORE.x + CORE.w + 20 && z > CORE.z - 20 && z < CORE.z + CORE.h + 20; // strip: places along the tracks in the middle of town, for keeping its trees clear
  for (const [kind, , loose, flat] of json.tracks) {
    if (loose) continue; const P = rows(flat, [10, 10, 100, 100, 100, 1]), n = P.length; let along = 0, was = null;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / l, rz = (b[0] - a[0]) / l, [x, z, y, wl, wr, walls] = p, d = y - BED, now = { x, z, d, L: [x - rx * wl, z - rz * wl], R: [x + rx * wr, z + rz * wr], wl, wr, rx, rz, walls, s: along };
      if (was) {
        const s = Math.hypot(x - was.x, z - was.z); now.s = along += s; if (core(x, z)) for (let q = Math.ceil(s / 8), i = 0; i < q; i++) strip.push(was.x + ((x - was.x) * i) / q, was.z + ((z - was.z) * i) / q, d - SLAB); const S = chunk((x + was.x) / 2, (z + was.z) / 2).m, A = was, B = now, q = (e, y0, y1) => [[A[e][0], A.d + y0, A[e][1]], [B[e][0], B.d + y0, B[e][1]], [B[e][0], B.d + y1, B[e][1]], [A[e][0], A.d + y1, A[e][1]]];
        quad(S, [[A.L[0], A.d, A.L[1]], [A.R[0], A.d, A.R[1]], [B.R[0], B.d, B.R[1]], [B.L[0], B.d, B.L[1]]], 0, 1, 0, kind === 0 ? DECKING : BALLAST, 0, [-A.wl, A.s, A.wr, A.s, B.wr, B.s, -B.wl, B.s]);
        if (kind === 0) {
          quad(S, [[A.R[0], A.d - SLAB, A.R[1]], [A.L[0], A.d - SLAB, A.L[1]], [B.L[0], B.d - SLAB, B.L[1]], [B.R[0], B.d - SLAB, B.R[1]]], 0, -1, 0, CONCRETE);
          for (const [e, bit, k] of [['L', 1, -1], ['R', 2, 1]]) { const w = A.walls & B.walls & bit, o = q(e, -SLAB, w ? WALL : 0); if (!w && !((A.walls | B.walls) & bit)) continue; quad(S, o, rx * k, 0, rz * k, CONCRETE); if (w) quad(S, q(e, 0, WALL), -rx * k, 0, -rz * k, CONCRETE); }
        } else if (kind === 1) for (const [e, k] of [['L', -1], ['R', 1]]) { const foot = (Q) => { const h = Math.max(0, Q.d - groundHeight(Q.x, Q.z)) + 0.5; return [Q[e][0] + Q.rx * k * h * 1.6, Q.d - h, Q[e][1] + Q.rz * k * h * 1.6]; }; quad(S, [[A[e][0], A.d, A[e][1]], [B[e][0], B.d, B[e][1]], foot(B), foot(A)], rx * k, 1.6, rz * k, GRASS); }
      }
      was = now;
    }
  }
  for (const [x, z, g, y, dx, dz, w] of rows(json.piers, [10, 10, 10, 10, 100, 100, 10])) { const top = y - BED - SLAB, r = w > 7 ? 1.9 : 1.5, C = chunk(x, z).piers; if (top - g < 1.5) continue; C.push(dx * r, 0, dz * r, 0, 0, top - g + 1, 0, 0, -dz * r, 0, dx * r, 0, x, (top + g - 1) / 2, z, 1); C.push(dx * 1.8, 0, dz * 1.8, 0, 0, 1.3, 0, 0, -dz * w * 0.86, 0, dx * w * 0.86, 0, x, top - 0.65, z, 1); } // a column and the beam across it, as boxes one metre to the side

  for (const [mx, mz, y, dx, dz, w] of json.mouths) { // a little forward, so that the frame stands clear of a building over the tunnel
    const x = mx - dx * 1.5, z = mz - dz * 1.5, S = chunk(x, z).m, g = Math.min(y - 0.6, groundHeight(x, z), groundHeight(x + dx * HOOD, z + dz * HOOD)) - 1, h = y + CEIL, i = w / 2, o = i + 0.8, at = (u, v, t) => [x + dx * u - dz * v, t, z + dz * u + dx * v], c = at(HOOD / 2, 0, y + 2);
    for (const s of [-1, 1]) { face(S, [at(0, s * o, g), at(HOOD, s * o, g), at(HOOD, s * o, h + 0.9), at(0, s * o, h + 0.9)], c, CONCRETE); quad(S, s > 0 ? [at(HOOD, i, g), at(0, i, g), at(0, i, h), at(HOOD, i, h)] : [at(0, -i, g), at(HOOD, -i, g), at(HOOD, -i, h), at(0, -i, h)], dz * s, 0, -dx * s, BLACK); face(S, [at(0, s * i, g), at(0, s * o, g), at(0, s * o, h + 0.9), at(0, s * i, h + 0.9)], c, CONCRETE); }
    face(S, [at(0, -o, h + 0.9), at(HOOD, -o, h + 0.9), at(HOOD, o, h + 0.9), at(0, o, h + 0.9)], c, CONCRETE); face(S, [at(HOOD, -o, g), at(HOOD, o, g), at(HOOD, o, h + 0.9), at(HOOD, -o, h + 0.9)], c, CONCRETE); face(S, [at(0, -i, h), at(0, i, h), at(0, i, h + 0.9), at(0, -i, h + 0.9)], c, CONCRETE);
    quad(S, [at(0, i, h), at(0, -i, h), at(HOOD, -i, h), at(HOOD, i, h)], 0, -1, 0, BLACK); quad(S, [at(HOOD - 0.4, i, g), at(HOOD - 0.4, -i, g), at(HOOD - 0.4, -i, h), at(HOOD - 0.4, i, h)], -dx, 0, -dz, BLACK);
    if (core(x, z)) for (let u = 0; u <= HOOD; u += 6.5) for (const v of [-i, 0, i]) { const p = at(u, v, 0); strip.push(p[0], p[2], g); }
  }

  const stations = json.stations.map((s, n) => {
    const [x, z, y, g] = s.at, [dx, dz] = s.dir, C = chunk(x, z), S = C.m, half = s.length / 2, d = y - BED, roof = s.roof.map((f) => rows(f, [2, 2])), tone = ROOFS[(s.name.length * 7 + n) % ROOFS.length], high = d - g > 3;
    for (const p of roof) {
      if (high) { plate(S, p, d - 0.07, true, PAVED, 60); plate(S, p, d - 1.3, false, CONCRETE); rim(S, p, d - 1.3, d - 0.07, CONCRETE); }
      plate(S, p, y + CEIL, false, PAVED, 150); plate(S, p, y + CEIL + 0.9, true, tone); rim(S, p, y + CEIL, y + CEIL + 0.9, tone);
      // what is below the tracks: the ticket hall, clear of the road if there is height enough
      const mh = d - g > 7.4 ? 4.4 : 0, h = d - g - 1.3; if (!high || s.above || h - mh < 2.4) continue; let cx = 0, cz = 0; for (const q of p) { cx += q[0] / p.length; cz += q[1] / p.length; }
      const hall = { pts: p.map(([a, b]) => { const u = (a - cx) * dx + (b - cz) * dz, v = (b - cz) * dx - (a - cx) * dz; return [cx + dx * u * 0.55 - dz * v * 0.82, cz + dz * u * 0.55 + dx * v * 0.82]; }), type: 4, h, mh }; survey([hall], 0.02); hall.gy = g; hall.y0 = g + (mh || -2); hall.y1 = g + h; raise([hall], () => C.f, colours, random(n + 3));
    }
    for (const [a, b] of s.platforms) { box(S, x, z, dx, dz, -half, half, a, b, d - 0.2, y + 1.05, PAVED, 70, false); const m = (a + b) / 2; for (let u = -half + 6; u < half - 4; u += 14) box(S, x, z, dx, dz, u - 0.3, u + 0.3, m - 0.3, m + 0.3, y + 1.05, y + (roof.length ? CEIL : 4.6), CONCRETE, 0, false); if (!roof.length) box(S, x, z, dx, dz, -half * 0.9, half * 0.9, a - 0.6, b + 0.6, y + 4.6, y + 5, tone, 90); }
    if (roof.length && s.length > 100) box(S, x, z, dx, dz, -half * 0.8, half * 0.8, -2.4, 2.4, y + CEIL + 0.9, y + CEIL + 2, tone, 0, false);
    return { name: s.name, lines: s.lines, x, z, y };
  });

  const out = { lines: json.lines, hide: json.hide, strip: new Float32Array(strip), stations, chunks: [], runs: schedule(json.runs.map((r) => ({ line: r.line, loop: !!r.loop, open: r.open, hide: r.hide, stops: r.stops, p: new Float32Array(rows(r.p, [10, 10, 100]).flat()) })), json.lines) };
  for (const c of chunks.values()) out.chunks.push({ x: c.x, z: c.z, track: c.m.done(), hall: c.f.done(), piers: new Float32Array(c.piers) });
  return [out, [out.strip.buffer, ...out.runs.flatMap((r) => [r.p.buffer, r.D.buffer, r.K.buffer]), ...out.chunks.flatMap((c) => [...(c.track ? buffers(c.track) : []), ...(c.hall ? buffers(c.hall) : []), c.piers.buffer])]];
}
