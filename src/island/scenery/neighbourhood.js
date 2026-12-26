// Street furniture, paths and façades use the same distance queue as the
// estates. Index plain input here, and only tessellate what the pilot visits.
import { HILLS, groundHeight } from '../../world.js';
import { inside } from '../../outline.js';
import { works, box, face } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { clearance, distance, edge, shrub, thinTrees } from './geometry.js';
import { random } from '../build.js';
import { bins, gap, ribbon, segment, streets, streetPlan } from './streets.js';
import { frontage } from './frontages.js';
import { centreFront } from './townCentres.js';

const SIDE = 10;
const coast = 2, park = 3;

// The RGBA planes and light positions go back to the main thread. Save one
// byte per sample, sharing this mask across the sector's small builders.
function terrain({ x, z, size, kind, gutter }) {
  const n = Math.sqrt(kind.length / 4), scale = n / (size + 2 * gutter);
  const mask = new Uint8Array(n * n);
  for (let i = 0; i < mask.length; i++) {
    const d = kind[i * 4 + 2];
    mask[i] = d < 136 ? 0 : d < 208 ? coast : kind[i * 4 + 1] > 55 ? park : 1;
  }
  return (u, v) => {
    const a = Math.floor((u - x + gutter) * scale), b = Math.floor((v - z + gutter) * scale);
    return a >= 0 && a < n && b >= 0 && b < n ? mask[a + b * n] : 0;
  };
}

// The painted road class merges trunk and local streets. Use the separate
// traffic layer to exclude motorway verges and slip roads, including bends.
function streetLines({ n, kind, count, X, Z, lanes, H, stop, deep }, x, z, visit, mark) {
  let k = 0;
  for (let i = 0; i < n; k += count[i++]) {
    const cls = kind[i] & 15;
    const total = (lanes[i] & 15) + (lanes[i] >> 4);
    let u = x * 10, v = z * 10, pts = [];
    if (cls > 1 && cls !== 5 && cls !== 6) {
      // The same centreline and 3.4 m lanes as cars. Leave roundabouts,
      // decks, tunnel approaches and the junction stop distances clear.
      if (total < 2 || kind[i] & 112 || deep[i]) continue;
      let length = 0;
      for (let j = k; j < k + count[i]; j++) {
        if (j > k) length += Math.hypot(X[j], Z[j]) / 10;
      }
      let end = length - stop[1][i] / 10;
      let t = stop[0][i] / 10 + 2;
      for (let j = k; j < k + count[i] && t + 1.6 < end; j++) {
        const a = u, b = v;
        u += X[j]; v += Z[j];
        if (j === k) continue;
        const len = Math.hypot(X[j], Z[j]) / 10;
        while (t < len) {
          if (t >= 1.6 && t + 1.6 < len && !H[j] && !H[j - 1]) {
            const dx = X[j] / (10 * len), dz = Z[j] / (10 * len);
            mark(a / 10 + dx * t, b / 10 + dz * t, dx, dz, total);
          }
          t += 9;
          if (t + 1.6 >= end) break;
        }
        t -= len;
        end -= len;
      }
      continue;
    }
    const w = total * 3.4 + 8;
    for (let j = k; j < k + count[i]; j++) {
      u += X[j]; v += Z[j];
      if (H[j] < 40) pts.push([u / 10, v / 10]);
      else {
        if (pts.length > 1) visit({ pts, w, v: 6 });
        pts = [];
      }
    }
    if (pts.length > 1) visit({ pts, w, v: 6 });
  }
}

// One 256 m tile owns the whole stripe. Only draw where the ground map
// agrees with the traffic data. A flyover or a wide road can share the line.
function lanePaint({ paint, infill: { close, slope } }, { obstacles, included }, stats) {
  for (let i = 0; i < paint.length; i += 5) {
    const x = paint[i], z = paint[i + 1], dx = paint[i + 2], dz = paint[i + 3], lanes = paint[i + 4];
    if (!included(x, z, false)) continue;
    const nearby = obstacles.near(x, z);
    const road = nearby.find(o => o.kind === 4 && o.minor === false &&
      Math.abs(o.dx * dx + o.dz * dz) > 0.97 && gap(o, x, z) < 0.7 ** 2);
    if (!road || nearby.some(o => !o.pts && o !== road && Math.abs(o.dx * dx + o.dz * dz) < 0.8 &&
      gap(o, x, z) < (o.half + 2) ** 2)) continue;
    const p = (t, d) => {
      const u = x + dx * t + dz * d, v = z + dz * t - dx * d;
      return [u, 0.075 + (slope ? groundHeight(u, v) : 0), v];
    };
    for (let j = 1; j < lanes; j++) {
      const d = (j - lanes * 0.5) * 3.4;
      if (Math.abs(d) + 1.25 > road.half) continue;
      const pts = [p(-1.55, d - 0.095), p(1.55, d - 0.095), p(1.55, d + 0.095), p(-1.55, d + 0.095)];
      if (pts.some(([u, , v]) => gap(road, u, v) > (road.half - 0.32) ** 2 || !included(u, v, false))) continue;
      face(close, pts, [0, 1, 0], [169, 164, 147], M.solid, null, 49);
      stats.dashes = (stats.dashes || 0) + 1;
    }
  }
}

// Road textures are too coarse to keep a trunk out of a 3 m cycle lane.
// Do this once per sector, before sending the instance matrices to the GPU.
function clearPlanting({ trees, lines }, land, doors) {
  if (!trees?.length) return;
  const ways = bins();
  for (const { v, w, pts } of lines) {
    if (v || w > 6 || w <= 0) continue;
    const pad = w / 2 + 0.35;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (distance(a, b) < 0.5) continue;
      ways.add({ ...segment(a, b), r2: pad * pad, all: w === 3 || w === 6 }, [a, b], pad);
    }
  }
  thinTrees(trees, (x, z) => {
    for (const { f, span } of doors) {
      const u = x - f.x, v = z - f.z, d = u * f.dx + v * f.dz;
      const side = Math.abs(u * f.dz - v * f.dx);
      if (d >= -0.6 && ((d < 13 && side < 10) || (d < 5 && side < span))) return true;
    }
    const place = land(x, z);
    // The renderer filters the signed coast between neighbouring samples.
    // Leave a buffer so a trunk on the final land texel cannot stand in surf.
    if (place === coast && (!land(x - 3, z) || !land(x + 3, z) || !land(x, z - 3) || !land(x, z + 3))) return true;
    return ways.near(x, z).some(s => (s.all || place >= coast) && gap(s, x, z) < s.r2);
  });
}

// Edge furniture faces the path. All parts fit within its checked two-metre
// pad, and the low fixtures stay below the existing streetlight geometry.
function bench(S, f, light, seed) {
  const frame = [28, 48, 42], timber = [128, 69, 32];
  box(S, f, -1.1, 1.1, -0.08, 0.063, -0.46, 0.44, [143, 141, 126], M.paving);
  for (const side of [-0.76, 0.76]) {
    box(S, f, side - 0.04, side + 0.04, 0.06, 0.48, -0.22, 0.19, frame);
    box(S, f, side - 0.04, side + 0.04, 0.44, 0.97, -0.31, -0.23, frame);
  }
  box(S, f, -0.93, 0.93, 0.44, 0.5, -0.23, 0.25, timber);
  for (const h of [0.61, 0.79]) box(S, f, -0.93, 0.93, h, h + 0.14, -0.24, -0.16, timber);
  if (light) return;
  const rnd = random(seed);
  for (const d of [-1.5, 1.5]) shrub(S, [f.x + f.dz * d, f.z - f.dx * d], f.y, 0.44, rnd);
}

// The baked path widths retain cycleways (3 m), pedestrian streets (6 m)
// and ordinary paths. Follow their actual lines and leave all crossings open.
function paths({ lines, x, z, size, infill, light }, { obstacles, included }, stats) {
  const { base, close, land, nearby, slope } = infill;
  const limits = [p => p[0] - x, p => x + size - p[0], p => p[2] - z, p => z + size - p[2]];
  const clear = (u, v, radius) => included(u, v, false) && !obstacles.near(u, v).some(o =>
    o.pts ? inside(o.pts, u, v) : gap(o, u, v) < (o.half + radius + 0.35) ** 2);
  const walking = bins(), fixtures = bins();
  for (const { v, w, pts } of lines) if (!v) for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (nearby(a, b, w + 5) && distance(a, b) > 0.01)
      walking.add({ ...segment(a, b), foot: w / 2 }, [a, b], w / 2 + 5);
  }
  let runs = 0, cycle = 0, seats = 0, bollards = 0;
  for (const { v, w, pts } of lines) {
    if (v || w > 6 || w <= 0) continue;
    const bike = w === 3, plaza = w === 6, r = w / 2;
    let along = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const length = distance(a, b), before = along;
      along += length;
      if (!nearby(a, b, r + 3)) continue;
      if (length < 0.5) continue;
      const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
      const pos = (t, d) => [a[0] + dx * t + dz * d, a[1] + dz * t - dx * d];
      const p = (t, d, y) => {
        const [u, v] = pos(t, d);
        return [u, y, v, before + t, d + r];
      };
      const count = Math.ceil(length / (slope ? 5 : 10)), step = length / count;
      for (let j = 0; j < count; j++) {
        const t = step * j, end = t + step, mid = t + step / 2;
        const [u, v] = pos(mid, 0), place = land(u, v);
        if (!place || (!bike && !plaza && place < coast) || !nearby([u, v], [u, v], step + r)) continue;
        if (!clear(u, v, r) || !clear(...pos(t, 0), r) || !clear(...pos(end, 0), r) ||
          !land(...pos(mid, r)) || !land(...pos(mid, -r)) || !land(...pos(t, r)) ||
          !land(...pos(t, -r)) || !land(...pos(end, r)) || !land(...pos(end, -r))) continue;
        const strip = (lo, hi, color, finish, y) => ribbon(base,
          [p(t, lo, y), p(end, lo, y), p(end, hi, y), p(t, hi, y)], [0, 1, 0], color, finish, limits, slope);
        const countBefore = base.k;
        const height = bike ? 0.113 : plaza ? 0.098 : 0.076;
        strip(-r, r, bike ? [135, 44, 25] : plaza ? [159, 130, 90] : [153, 146, 124],
          bike ? M.cycle : plaza ? M.bricks : M.paving, height);
        if (bike) {
          strip(-r, -r + 0.12, [221, 207, 164], M.solid, height + 0.018);
          strip(r - 0.12, r, [221, 207, 164], M.solid, height + 0.018);
        }
        if (base.k === countBefore) continue;
        runs++;
        if (bike) cycle++;
        if (place < coast || step < 5 || plaza) continue;
        const seat = !slope && (j + i * 5) % (light ? 11 : 7) === 1;
        if (!seat && (place !== coast || bike || j % (light ? 5 : 3))) continue;
        const d = r + (seat ? 1.26 : 0.57);
        const [px, pz] = pos(mid, d);
        if (px < x || px >= x + size || pz < z || pz >= z + size || !land(px, pz) || !clear(px, pz, seat ? 2 : 0.4)) continue;
        const free = (u, v, radius) => land(u, v) && clear(u, v, radius) &&
          !walking.near(u, v).some(o => gap(o, u, v) < (o.foot + radius) ** 2);
        if (!free(px, pz, seat ? 0.64 : 0.25) || fixtures.near(px, pz).some(p => distance(p, [px, pz]) < 7)) continue;
        const f = edge(pos(end, d), pos(t, d));
        if (seat) {
          if (!free(...pos(mid - 1.5, d), 0.64) || !free(...pos(mid + 1.5, d), 0.64)) continue;
          seats++;
          bench(close, f, light, 1 + Math.floor(Math.abs(px * 1103 + pz * 7919)));
          fixtures.add([px, pz], [[px, pz]], 7);
          continue;
        }
        fixtures.add([px, pz], [[px, pz]], 7);
        bollards++;
        if (slope) f.y = groundHeight(f.x, f.z);
        box(close, f, -0.12, 0.12, -0.1, 0.8, -0.12, 0.12, [34, 42, 43]);
        box(close, f, -0.13, 0.13, 0.69, 0.75, -0.13, 0.13, [248, 196, 121], M.solid, 212);
      }
    }
  }
  for (const [key, n] of Object.entries({ paths: runs, cycle, seats, bollards }))
    stats[key] = (stats[key] || 0) + n;
}

function builder(cell, land, id) {
  const { x, z, size, lots, poles } = cell;
  const nearby = (a, b, pad) => Math.max(a[0], b[0]) >= x - pad && Math.min(a[0], b[0]) <= x + size + pad &&
    Math.max(a[1], b[1]) >= z - pad && Math.min(a[1], b[1]) <= z + size + pad;
  // One builder owns each whole building. A long shed or a market can
  // reach past the street tile, where its loading doors still need to
  // check obstacles indexed by a neighbour. Keep the road cuts local.
  const extent = (a, b, pad) => nearby(a, b, pad + (cell.extra || 0));
  const slope = HILLS.some(([u, v, w, h]) =>
    u + w > x - 20 && u - w < x + size + 20 && v + h > z - 20 && v - h < z + size + 20);
  if (poles.length) cell.lamps = { p: Float32Array.from(poles) };
  delete cell.poles;
  return (add, name, stats) => {
    const infill = { nearby, extent, land, slope, base: works(), close: works(), roofs: works() };
    const input = { ...cell, infill };
    if (cell.adjacent) {
      const neighbours = [cell, ...cell.adjacent];
      input.lines = [...new Set(neighbours.flatMap(c => c.lines))];
      input.near = [...new Set(neighbours.flatMap(c => c.near))];
    }
    const plan = streetPlan(input);
    if (cell.fill) {
      if (cell.road) {
        streets(input, plan);
        if (cell.paint) lanePaint(input, plan, stats);
        stats.paving = infill.paving || 0;
      }
      if (cell.path) paths(input, plan, stats);
    }
    for (const lot of lots) {
      const kind = frontage(lot, infill, plan, cell.light);
      if (kind) stats[kind] = (stats[kind] || 0) + 1;
    }
    add(infill.base, 'Streets ' + id, 725);
    add(infill.close, 'Frontages ' + id, 443);
    const roof = add(infill.roofs, 'Rooflines ' + id);
    if (roof) return clearance(roof);
  };
}

export function neighbourhood(district, input, register) {
  const { x, z, size, near, ghosts, traffic, removed, trim, lamps, light, fill } = input;
  const step = size / SIDE, cells = new Map(), walk = input.walks.concat(input.reservedWalks || []);
  const land = fill ? terrain(input) : () => 1;
  const col = u => Math.floor((u - x) / step), row = v => Math.floor((v - z) / step);
  function cell(i, j) {
    const key = j * SIDE + i;
    if (!cells.has(key)) cells.set(key, { x: x + step * i, z: z + step * j, size: step, light, fill,
      near: [], ghosts: [], trees: [], poles: [], lots: [], lines: [], walks: walk });
    return cells.get(key);
  }
  function visit(pts, pad, put) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [u, v] of pts) {
      left = Math.min(left, u); right = Math.max(right, u);
      top = Math.min(top, v); bottom = Math.max(bottom, v);
    }
    for (let j = Math.max(0, row(top - pad)); j <= Math.min(SIDE - 1, row(bottom + pad)); j++)
      for (let i = Math.max(0, col(left - pad)); i <= Math.min(SIDE - 1, col(right + pad)); i++) put(cell(i, j));
  }
  if (fill) {
    const doors = [];
    const roads = l => visit(l.pts, l.w / 2 + 24, c => {
      c.lines.push(l);
      if (l.v === 4 && l.w >= 6 && l.w <= 13.5) c.road = true;
      if (!l.v) c.path = true;
    });
    for (const l of input.lines) roads(l);
    if (traffic) streetLines(traffic, x + size / 2, z + size / 2, roads, (u, v, dx, dz, lanes) => {
      const c = col(u), r = row(v);
      if (c < 0 || r < 0 || c >= SIDE || r >= SIDE) return;
      const area = cells.get(r * SIDE + c);
      if (area?.road) (area.paint ||= []).push(u, v, dx, dz, lanes);
    });
    if (lamps) for (let i = 0; i < lamps.p.length; i += 3) {
      const u = lamps.p[i], v = lamps.p[i + 2];
      if (col(u) >= 0 && col(u) < SIDE && row(v) >= 0 && row(v) < SIDE)
        cell(col(u), row(v)).poles.push(u, lamps.p[i + 1], v);
    }
    // Keep obstacle copies, even for lots drawn by the hand-built pilots.
    // At a sector seam allow only paint on an existing cylindrical wall.
    // No attached structure or collision patch may straddle the boundary.
    for (const list of [near, ghosts]) for (const b of list) {
      const { pts, type, h } = b;
      visit(pts, 9, c => c.near.push(b));
      if (b.mh || b.inner || h < 4.8 || type === 6 || type === 1 || district.owners.has(b) || removed?.has(b)) continue;
      let u = 0, v = 0, area = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], q = pts[(i + 1) % pts.length];
        u += a[0]; v += a[1]; area += a[0] * q[1] - a[1] * q[0];
      }
      u /= pts.length; v /= pts.length; area = Math.abs(area / 2);
      const seam = pts.some(([a, b]) => a < x + 4 || b < z + 4 || a > x + size - 4 || b > z + size - 4);
      if (seam && (type !== 5 || pts.length < 12 || u < x || v < z || u >= x + size || v >= z + size)) continue;
      if (area < 45 ||
        (Math.round(u) === -1095 && Math.round(v) === -5566) ||
        (u > 12100 && u < 18100 && v > -10100 && v < -4850) ||
        (u > 300 && u < 1900 && v > -16150 && v < -13500)) continue;
      const c = cell(col(u), row(v));
      if (list === ghosts && (h >= 24 || area >= 2500)) c.needsCell = true;
      const lot = { b, u, v, area, seam, ghost: list === ghosts };
      if (lot.ghost && type === 4) {
        lot.centre = centreFront(lot);
        if (lot.centre) doors.push(lot.centre);
      }
      c.lots.push(lot);
      let reach = 0;
      for (const [a, b] of pts) reach = Math.max(reach, c.x - a, c.z - b, a - c.x - step, b - c.z - step);
      if (reach > 0) {
        c.extra = Math.max(c.extra || 0, reach);
        visit(pts, 4, q => { if (q !== c) (c.adjacent ||= new Set()).add(q); });
      }
    }
    clearPlanting(input, land, doors);
  }
  for (const t of trim || []) {
    const [u, v, h] = t.at;
    cell(col(u), row(v)).lots.push({ b: { pts: t.pts, h }, u, v, trim: t });
  }
  for (const c of cells.values()) {
    if (!c.road && !c.path && !c.lots.length) continue;
    const id = 'edge:' + c.x + ',' + c.z;
    register({ id, source: 'street', x: c.x + step / 2, z: c.z + step / 2,
      needsCell: !!c.needsCell, blocks: [], city: [] }, builder(c, land, id));
  }
}
