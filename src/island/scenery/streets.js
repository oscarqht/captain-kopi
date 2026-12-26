import { works, box, face } from '../airport.js';
import { cover, random } from '../build.js';
import { groundHeight } from '../../world.js';
import { inside } from '../../outline.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { at, distance, frame, mix, rod, shrub, thinTrees, up } from './geometry.js';

const paving = [148, 140, 123], clay = [121, 58, 33], granite = [185, 182, 169];
const zinc = [86, 96, 98], green = [39, 79, 23], black = [22, 27, 27];
export const segment = (a, b) => {
  const len = distance(a, b);
  return { a, b, len, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len };
};
export function gap({ a, len, dx, dz }, x, z) {
  const u = x - a[0], v = z - a[1], t = Math.min(len, Math.max(0, u * dx + v * dz));
  const h = u - t * dx, k = v - t * dz;
  return h * h + k * k;
}

// Index just the obstacles close to each sample, including the map gutter.
// This keeps driveways, junctions, tracks and the void decks clear.
export function bins() {
  const cells = new Map(), cell = n => Math.floor(n / 32);
  const key = (i, j) => i * 4096 + j;
  const add = (item, pts, pad) => {
    const x = pts.map(p => p[0]), z = pts.map(p => p[1]);
    const left = cell(Math.min(...x) - pad), right = cell(Math.max(...x) + pad);
    const top = cell(Math.min(...z) - pad), bottom = cell(Math.max(...z) + pad);
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const k = key(i, j);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(item);
    }
  };
  const empty = [];
  return { add, near: (x, z) => cells.get(key(cell(x), cell(z))) || empty };
}

// At gentle bends both ribbons use the same mitre. Stop at tight corners.
function bend(a, b) {
  const dot = a && b ? a.dx * b.dx + a.dz * b.dz : 0;
  if (dot < 0.7) return [a.dz, -a.dx];
  return [(a.dz + b.dz) / (1 + dot), -(a.dx + b.dx) / (1 + dot)];
}

// Clip a face to the home sector, carrying the paving coordinates through
// the cut. The two sector files include a gutter of the same surrounding roads.
export function ribbon(S, corners, normal, color, finish, limits, slope = false) {
  let pts = corners;
  for (const side of limits) {
    if (!pts.some(p => side(p) < 0)) continue;
    const next = [];
    let a = pts[pts.length - 1], d = side(a);
    for (const b of pts) {
      const e = side(b);
      if (d * e < 0) next.push(mix(a, b, d / (d - e)));
      if (e >= 0) next.push(b);
      a = b; d = e;
    }
    if (next.length < 3) return;
    pts = next;
  }
  // Fit the clipped points too, so two adjacent tiles meet on the same hill.
  if (slope) pts = pts.map(([x, y, z, u, v]) => [x, y + groundHeight(x, z), z, u, v]);
  // A cut a fraction of a millimetre from a vertex can round to the vertex in Float32.
  if (pts !== corners) {
    pts = pts.filter(([x, y, z], j) => {
      const p = pts[(j + 1) % pts.length];
      return Math.abs(x - p[0]) + Math.abs(y - p[1]) + Math.abs(z - p[2]) > 0.003;
    });
    if (pts.length < 3) return;
    pts = pts.map(p => p.map(Math.fround));
    if (normal[1]) {
      // At a junction a trimmed strip is no longer necessarily convex.
      const indices = cover(pts.map(p => [p[0], p[2]]));
      for (let i = 0; i < indices.length; i += 3) {
        const tri = indices.slice(i, i + 3).map(j => pts[j]);
        face(S, tri.map(p => p.slice(0, 3)), normal, color, finish, tri.map(p => p.slice(3)));
      }
      return;
    }
  }
  face(S, pts.map(p => p.slice(0, 3)), normal, color, finish, pts.map(p => p.slice(3)));
}

// The road seed puts its light one metre beyond the left edge. On a
// divided road this can be inside the opposite carriageway. Try the
// outside kerb instead, keeping the same distance along the same road.
function outsideKerb(obs, x, z) {
  const road = obs.find(({ a, len, dx, dz, half, minor }) => {
    if (minor !== false) return false;
    const u = x - a[0], v = z - a[1], t = u * dx + v * dz;
    return t >= 0 && t <= len && Math.abs(dx * v - dz * u - half - 1) < 0.003;
  });
  if (!road || !obs.some(o => !o.pts && o.dx * road.dx + o.dz * road.dz < -0.8 &&
    gap(o, x, z) < (o.half + 0.2) ** 2)) return [x, z];
  const width = 2 * road.half + 2;
  return [x + road.dz * width, z - road.dx * width];
}

// Centre the light on the same point sprite already used by the night map.
function lamppost(S, f) {
  const p = (v, y) => up(at(f, 0, v), f.y + y);
  rod(S, p(0.48, 0), p(0.48, 8.48), 0.105, zinc, 5, 0.059);
  rod(S, p(0.48, 8.45), p(-0.04, 9.08), 0.061, zinc, 5);
  box(S, f, -0.16, 0.16, 9.02, 9.15, -0.52, 0.23, zinc);
  box(S, f, -0.14, 0.14, 8.98, 9.025, -0.47, 0.13, [251, 194, 125], M.solid, 245);
}

export function streetPlan({ lines, near, ghosts, walks = [], infill }) {
  const areas = walks.flatMap(({ path, radius, lanes }) => path.slice(1).map((b, i) =>
    ({ ...segment(path[i], b), r2: radius * radius, lanes })));
  // Supplement the precise pilot walks, which already have their own
  // fixtures and tree thinning. Do not lay a second strip over them.
  const included = (u, v, minor) => {
    const pilot = areas.some(a => (!minor || a.lanes) && gap(a, u, v) < a.r2);
    return infill ? !pilot && !minor && infill.land(u, v) : pilot;
  };
  const obstacles = bins(), todo = [];
  for (const b of [...near, ...ghosts]) obstacles.add(b, b.pts, 6);
  for (const { pts, w, v } of lines) {
    if (v === 0) continue; // Leave mapped footpaths open between the new sidewalks.
    const spans = [];
    for (let i = 1; i < pts.length; i++) {
      if (distance(pts[i - 1], pts[i]) < 0.1) continue;
      const s = { ...segment(pts[i - 1], pts[i]), half: w / 2, kind: v };
      if (!infill || infill.extent(s.a, s.b, s.half + 22)) obstacles.add(s, [s.a, s.b], s.half + 21);
      spans.push(s);
    }
    if (infill ? (v !== 4 || w < 6 || w > 13.5) : (v !== 4 && v !== 1)) continue;
    spans.forEach((s, i) => {
      if (s.len < 1 || (infill ? !infill.nearby(s.a, s.b, s.half + 5) :
        !areas.some(a => gap(a, ...s.a) <= (Math.sqrt(a.r2) + s.len + 8) ** 2))) return;
      s.left = bend(s, spans[i - 1]); s.right = bend(s, spans[i + 1]);
      s.minor = v === 1 || w < 6;
      todo.push(s);
    });
  }
  // Awnings can project over footpaths. Keep them back from service lanes,
  // accounting for the one-metre sampling grid used for flight collisions.
  const shadeDepth = (f, lo, hi, depth) => {
    const steps = Math.ceil((hi - lo) * 2);
    for (let j = 0; j <= steps; j++) {
      const [u, v] = at(f, lo + (hi - lo) * j / steps, 0);
      for (const o of obstacles.near(u, v)) {
        if (!o.pts) depth = Math.min(depth, Math.sqrt(gap(o, u, v)) - 0.86);
      }
    }
    return Math.max(0.29, depth);
  };
  return { included, obstacles, todo, shadeDepth };
}

// For streamed estates record the clipped runs and fixtures once. Each small
// tile can then be drawn repeatedly without keeping its vertex buffers alive.
function streetBuilder({ base, close }, id) {
  return add => {
    for (const [items, label, range] of [[base, 'Paving ', 690], [close, 'Kerbside ', 360]]) {
      const shape = works();
      for (const draw of items) draw(shape);
      add(shape, label + id, range);
    }
  };
}

export function streets({ lamps, trees, x, z, size, light, infill }, { included, obstacles, todo }, add, defer) {
  if (!todo.length) return 0;
  const bounds = [p => p[0] - x, p => x + size - p[0], p => p[2] - z, p => z + size - p[2]];
  // Unlike the continuous paving, discrete fixtures are owned whole by one sector.
  const own = (u, v, r = 0) => u >= x + r && u < x + size - r && v >= z + r && v < z + size - r;
  const lights = bins(), planted = bins(), covered = bins(), tiles = new Map(), used = new Set();
  const emit = (layer, fn, ...args) => {
    if (defer) layer.push(shape => fn(shape, ...args));
    else fn(layer, ...args);
  };
  const slope = !!infill?.slope;
  const sit = (u, v, nx, nz) => {
    const f = frame(u, v, nx, nz);
    if (slope) f.y = groundHeight(u, v);
    return f;
  };
  const tile = (u, v) => {
    if (infill) return infill;
    const key = Math.floor(u / 270) + ',' + Math.floor(v / 270);
    if (!tiles.has(key)) tiles.set(key, defer ? { base: [], close: [] } : { base: works(), close: works() });
    return tiles.get(key);
  };
  if (lamps) for (let i = 0; i < lamps.p.length; i += 3) {
    const [u, h, v] = lamps.p.subarray(i, i + 3);
    if (Math.abs(h - 9 - (slope ? groundHeight(u, v) : 0)) > 0.001 || !included(u, v, false)) continue;
    const [a, b] = defer ? outsideKerb(obstacles.near(u, v), u, v) : [u, v];
    if (included(a, b, false)) lights.add({ u: a, v: b, i }, [[a, b]], 30);
  }

  const clear = (obs, s, u, v, outer) => {
    for (const other of obs) {
      // The crossing pavement is clipped at the bisector below. Its outer
      // corner may extend beyond the near kerb before that cut.
      if (other === s || (outer && other.minor !== undefined)) continue;
      if (other.pts ? inside(other.pts, u, v) : gap(other, u, v) < (other.half + 0.2) ** 2) return false;
    }
    return true;
  };
  const rnd = random(2157);
  const plant = (layer, p, size) => {
    if (!defer) return shrub(layer, p, 0.16 + (slope ? groundHeight(...p) : 0), size, rnd);
    const seed = Math.floor(rnd() * 2147483646);
    layer.push(shape => shrub(shape, p, 0.16, size, random(seed)));
  };
  for (const s of todo) for (const side of [-1, 1]) {
    const { a, dx, dz, len, half, left, right, minor } = s;
    const width = minor ? 1.86 : half < 5 ? 2.84 : 3.67, verge = minor ? 0 : width > 3 ? 1.25 : 0.81;
    const offset = half + 0.32, count = Math.ceil(len / 3), step = len / count;
    const nx = side * dz, nz = -side * dx;
    // Keep longitudinal UVs in metres so the joints continue across each run.
    const point = (t, d, y = 0.16) => {
      const r = t / len, k = (offset + d) * side;
      return [a[0] + dx * t + (left[0] + (right[0] - left[0]) * r) * k, y,
        a[1] + dz * t + (left[1] + (right[1] - left[1]) * r) * k, t, d];
    };
    const end = point(len, width), start = point(0, width);
    if ((end[0] - start[0]) * dx + (end[2] - start[2]) * dz < 0.65) continue;
    const allowed = (t) => {
      const [u, , v] = point(t, 0);
      if (!included(u, v, minor)) return false;
      const obs = obstacles.near(u, v);
      if (!clear(obs, s, u, v, false)) return false;
      const [p, , q] = point(t, width);
      return (!infill || infill.land(p, q)) && clear(obstacles.near(p, q), s, p, q, true);
    };
    // Refine only the ends. Stopping at the last three-metre sample would
    // leave a wedge of road showing through every acute junction.
    const endAt = (lo, hi) => {
      if (allowed(hi)) return lo;
      for (let n = 0; n < 8; n++) {
        const m = (lo + hi) / 2;
        if (allowed(m)) lo = m;
        else hi = m;
      }
      return lo;
    };
    let first = -1, last = allowed(0);
    for (let j = 1; j <= count; j++) {
      const ok = allowed(j * step), open = last && ok && allowed((j - 0.5) * step);
      last = ok;
      if (open && first < 0) first = j - 1;
      if (first < 0 || (open && j !== count && (j - first) * step < (slope ? 6 : 18))) continue;
      const lo = first ? endAt(first * step, (first - 1) * step) : 0;
      const hi = open ? j * step : endAt((j - 1) * step, j * step);
      first = -1;
      const [u, , v] = point((lo + hi) * 0.5, width / 2);
      const { base, close } = tile(u, v);
      const before = infill && base.k;
      // Split a corner between competing sidewalks at the line equidistant
      // from the two kerbs. Otherwise the two tops would fight for depth.
      const limits = bounds.slice();
      for (const o of obstacles.near(u, v)) {
        if (o === s || o.pts || o.minor === undefined || gap(o, u, v) > (o.half + width * 2 + (hi - lo) / 2) ** 2) continue;
        if ((s.a === o.b || s.b === o.a) && Math.abs(s.dx * o.dx + s.dz * o.dz) > 0.7) continue;
        limits.push(p => Math.sqrt(gap(o, p[0], p[2])) - o.half - p[4] - 0.32);
      }
      const strip = (a, b, color, finish) =>
        emit(base, ribbon, [point(lo, a), point(hi, a), point(hi, b), point(lo, b)], [0, 1, 0], color, finish, limits, slope);
      const rim = (d, side) => emit(base, ribbon, [point(lo, d, -0.04), point(hi, d, -0.04), point(hi, d), point(lo, d)],
        [nx * side, 0, nz * side], granite, M.solid, limits, slope);
      strip(0, 0.23, granite, M.stone);
      strip(0.23, width - verge, minor ? clay : paving, minor ? M.bricks : M.paving);
      if (verge) strip(width - verge, width, green, M.grass);
      if (infill && base.k !== before) infill.paving = (infill.paving || 0) + 1;
      rim(0, -1); rim(width, 1);
      const cap = (t, sign) => emit(base, ribbon,
        [point(t, 0, -0.04), point(t, width, -0.04), point(t, width), point(t, 0)],
        [dx * sign, 0, dz * sign], granite, M.solid, limits, slope);
      if (lo > 0 && !allowed(lo - 0.02)) cap(lo, -1);
      if (!open) cap(hi, 1);
      const A = point(lo, width / 2), B = point(hi, width / 2);
      const line = segment([A[0], A[2]], [B[0], B[2]]);
      if (!infill) covered.add({ ...line, r: width / 2 }, [line.a, line.b], width);
      if (!minor) {
        for (const l of lights.near(u, v)) {
          if (used.has(l) || gap(line, l.u, l.v) > (width * 0.48) ** 2) continue;
          const px = l.u + nx * 0.48, pz = l.v + nz * 0.48;
          if (!own(l.u, l.v, 0.65) || limits.some(plane => plane([px, 0, pz, 0, 1.16]) < 0)) continue;
          if ((defer || infill) && !clear(obstacles.near(px, pz), s, px, pz, false)) continue;
          if (defer) {
            // Only move the sprite if its post made it past the junction cuts.
            lamps.p[l.i] = l.u;
            lamps.p[l.i + 2] = l.v;
          }
          emit(close, lamppost, sit(l.u, l.v, nx, nz));
          used.add(l);
        }
      }
      if (hi - lo < 4 || !own(u, v) || limits.some(plane => plane(point(lo + 1.6, 0.6)) < 0)) continue;
      const [gx, , gz] = point(lo + 1.6, 0.49);
      if (!light && own(gx, gz, 0.53)) emit(close, box, sit(gx, gz, nx, nz), -0.48, 0.48, 0.16, 0.18, -0.2, 0.2, black, M.grille);
      if (!verge || infill && light && (Math.floor(Math.abs(u + v)) % 3 || hi - lo < 9)) continue;
      const [px, , pz] = point((lo + hi) * 0.5, width - verge * 0.5);
      if (own(px, pz, 1.5) && !planted.near(px, pz).some(p => distance(p, [px, pz]) < 8)) {
        if (limits.some(plane => plane([px, 0, pz, 0, width]) < 0)) continue;
        const r = 0.42 + rnd() * 0.22;
        plant(close, [px, pz], r);
        if (!light && rnd() < 0.37) for (const t of [-0.78, 0.78]) plant(close, [px + dx * t, pz + dz * t], r * 0.87);
        planted.add([px, pz], [[px, pz]], 8);
      }
    }
  }
  // The island's seeded rain trees can land in a new walking lane. Retain
  // those in the planted strip and all the ones outside the dressed streets.
  thinTrees(trees, (u, v) => covered.near(u, v).some(s => gap(s, u, v) < (s.r - 0.3) ** 2));
  for (const [id, pair] of tiles) {
    if (defer) defer(id, streetBuilder(pair, id));
    else {
      add(pair.base, 'Paving ' + id, 690);
      add(pair.close, 'Kerbside ' + id, 360);
    }
  }
  return used.size;
}
