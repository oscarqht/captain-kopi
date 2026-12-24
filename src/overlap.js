import { inside } from './street/map.js';
import { outset } from './street/kit.js';

const STEP = 0.03, NEAR = 0.1; // metres. STEP: kept between two surfaces that would share a plane, too little to notice and plenty for the depth buffer. NEAR: how far apart two walls can be and still be meant as one
const CELL = 60, turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const beats = (p, q) => (p.y1 - q.y1 || q.y0 - p.y0 || p.area - q.area || p.id - q.id) > 0; // who stands in front: the taller, then the one that starts lower, then the larger
/** Does any edge of an outline pass the test? It gets both ends and the edge's number. */
const edge = (pts, test) => { for (let i = 0, n = pts.length; i < n; i++) if (test(pts[i], pts[i + 1 < n ? i + 1 : 0], i)) return true; return false; };

/** Where w has a wall in the plane of one of p's, facing the same way: [p's edge, from, to, how far w's wall stands in front of it at least]. From and to run from 0 to 1. */
function flush(p, w) {
  const out = [];
  edge(p, (a, b, i) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (!l) return; const along = (c) => ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / l, front = (c) => ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / l;
    edge(w, (c, d) => { const s = along(c), e = along(d), from = Math.max(0, s), to = Math.min(l, e); if (to - from < 0.05) return; const f = front(c), k = (front(d) - f) / (e - s), g = f + k * (from - s), h = f + k * (to - s), least = Math.min(g, h); if (Math.abs(k) < 0.02 && least > -NEAR && least < STEP * 2 && Math.max(g, h) > -STEP) out.push([i, from / l, to / l, least]); });
  });
  return out;
}
// Outlines are on a half-metre grid, so these sums are exact and neighbours who only share a party wall never count.
const within = (pts, c) => !edge(pts, (a, b) => !turn(a, b, c) && (c[0] - a[0]) * (c[0] - b[0]) <= 0 && (c[1] - a[1]) * (c[1] - b[1]) <= 0) && inside(pts, c[0], c[1]);
const dips = (p, q) => edge(p, (a, b) => within(q, a) || within(q, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
/** Do two outlines cover some of the same ground? */
const meet = (p, q) => dips(p, q) || dips(q, p) || edge(p, (a, b) => edge(q, (c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0));
/** Is p's outline inside w's, give or take what the map's rounding does to it? */
const swallows = (w, p) => { const o = outset(w, 0.6), core = outset(p, -0.6); return !w.some(([x, z]) => inside(core, x, z)) && !edge(p, (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let k = 0; k < n; k++) if (!inside(o, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return true; return false; }); };

/**
 * The map draws some buildings on top of others: a tower's parts again inside its outline, a podium and a tower sharing a wall, two roofs
 * at one height. Surfaces in the same place flicker, because which of them wins changes from pixel to pixel and from frame to frame.
 * This settles it once. all: { pts, y0, y1, area, foot }, where foot is how low its walls show. Each one gets
 *   inner: true if another building swallows it whole, so there is nothing of it to see;
 *   lift: how far to push its walls out and raise its roof, so that no two that meet share a plane;
 *   hid: the numbers of the edges that are entirely behind another building's wall, for leaving off what would stick out through it.
 */
export function settle(all) {
  const cells = new Map(), pairs = [];
  all.forEach((b, id) => {
    b.id = id; b.lift = 0; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of b.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } b.box = [x0, z0, x1, z1];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = i * 4096 + j, l = cells.get(k); if (!l) { cells.set(k, [b]); continue; }
      for (const q of l) {
        if (b.y0 >= q.y1 || q.y0 >= b.y1) continue; const x = Math.max(x0, q.box[0]), z = Math.max(z0, q.box[1]); if (x >= Math.min(x1, q.box[2]) || z >= Math.min(z1, q.box[3]) || Math.floor(x / CELL) !== i || Math.floor(z / CELL) !== j) continue; // the last two: a pair that spans several cells counts once
        const [p, w] = beats(b, q) ? [q, b] : [b, q], walls = flush(p.pts, w.pts), roof = w.y1 - p.y1 < STEP && meet(p.pts, w.pts); if (walls.length || roof) pairs.push({ p, w, walls, roof });
      }
      l.push(b);
    }
  });
  for (const { p, w } of pairs) if (!p.inner && p.y0 >= w.y0 - 0.05 && swallows(w.pts, p.pts)) p.inner = true;
  const links = new Map(), link = (a, b) => links.get(a)?.push(b) || links.set(a, [b]), cover = new Map();
  for (const o of pairs) { const { p, w, walls } = o; if (p.inner || w.inner) continue; link(p, o); link(w, o); if (w.y0 <= p.foot + 0.05) for (const [i, from, to] of walls) { const k = p.id * 256 + i; if (!cover.has(k)) cover.set(k, [p, i, []]); cover.get(k)[2].push([from, to]); } }
  for (const [p, i, l] of cover.values()) { let reach = 0; for (const [from, to] of l.sort((a, b) => a[0] - b[0])) if (from < reach + 1e-4) reach = Math.max(reach, to); if (reach > 1 - 1e-4) (p.hid ??= new Set()).add(i); }
  // from the back to the front: each stands clear of every wall behind it, and of every roof at its height
  const done = new Set(); for (const b of [...links.keys()].sort((p, q) => (beats(p, q) ? 1 : -1))) { const l = links.get(b), roofs = []; for (const { p, w, walls, roof } of l) { if (w === b && done.has(p)) for (const [, , , least] of walls) b.lift = Math.max(b.lift, p.lift + STEP - least); const q = w === b ? p : w; if (roof && done.has(q)) roofs.push(q.y1 + q.lift); } while (roofs.some((y) => Math.abs(b.y1 + b.lift - y) < STEP * 0.9)) b.lift += STEP; done.add(b); }
}
