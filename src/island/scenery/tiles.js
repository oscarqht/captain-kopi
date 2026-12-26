import { works } from '../airport.js';
import { facades, raise, random, survey } from '../build.js';
import { clearance } from './geometry.js';
import { housing } from './housing.js';
import { marketWalk } from './mall.js';
import { neighbourhood } from './neighbourhood.js';
import { sameRing } from './rings.js';
import { streetPlan, streets } from './streets.js';

// The near file contains the flight collisions, including copies of buildings
// drawn by the city and by a different worker job. Resolve both ends against
// the same manifest. Do not disturb ambiguous, stale or buried originals.
export function matchTiles(sites, near, ghosts, remote = false) {
  if (!sites.length) return { owners: new Map(), tiles: [] };
  const find = new Map(sites.map(s => [s.at.slice(0, 2).join(), s]));
  const matches = new Map();
  function visit(b, copy) {
    let { cx, cz, area } = b;
    if (copy) {
      cx = cz = area = 0;
      const p = b.pts;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], q = p[(i + 1) % p.length];
        cx += a[0]; cz += a[1]; area += a[0] * q[1] - a[1] * q[0];
      }
      cx /= p.length; cz /= p.length; area = Math.abs(area) / 2;
    }
    const site = find.get([Math.round(cx), Math.round(cz)].join());
    if (!site || b.h !== site.at[2]) return;
    const type = site.type ?? (site.levels > 4 ? 1 : site.source === 'near' ? 3 : 4);
    const valid = copy === (!remote && site.source !== 'near') && !matches.has(site) &&
      !b.inner && b.mh === 0 && b.type === type && b.pts.length === site.vertices && area * 8 === site.area8 &&
      (site.source !== 'city' || sameRing(site.pts, b.pts));
    matches.set(site, valid ? b : null);
  }
  for (const b of near) visit(b, false);
  for (const b of ghosts) visit(b, true);
  const owners = new Map(), groups = new Map();
  for (const site of sites) {
    const b = matches.get(site);
    if (!b) continue;
    const [x, z] = site.at, source = site.source;
    // A 220 m group can straddle two near owners sharing one far cell.
    const id = source + ':' + (site.district ? site.district + '/' : '') + Math.floor(x / 220) + ',' + Math.floor(z / 220);
    if (!groups.has(id)) groups.set(id, { id, source, lots: [], original: [] });
    const tile = groups.get(id);
    tile.lots.push({ ...site, pts: site.pts || b.pts });
    owners.set(b, tile);
  }
  return { owners, tiles: [...groups.values()] };
}

// Draw the originals in regular order, preserving every random choice.
// Large districts share one buffer per owner and source. Record the index
// spans while raising each block so a swap never costs a far draw per tile.
export function baseWalls(district, list, at, colours, rnd, remote = false) {
  const parts = new Map(), owners = new Map(district.owners), batches = new Map();
  let last;
  function finishSpan() {
    if (last) {
      const { spans, shape, start } = last;
      if (shape.k > start) spans.push(start, shape.k - start);
      last = null;
    }
  }
  const pick = (x, z, b) => {
    finishSpan();
    const tile = owners.get(b);
    if (!tile) return at(x, z);
    const key = tile.lots[0].district;
    if (key) {
      const bucket = tile.source + key;
      if (!batches.has(bucket)) batches.set(bucket, { shape: facades(), slots: new Map() });
      const { shape, slots } = batches.get(bucket);
      if (!slots.has(tile.id)) slots.set(tile.id, { rings: tile.lots.map(l => l.pts), spans: [] });
      last = { spans: slots.get(tile.id).spans, shape, start: shape.k };
      return shape;
    }
    if (!parts.has(tile)) parts.set(tile, facades());
    return parts.get(tile);
  };
  raise(list, pick, colours, rnd);
  if (!remote) {
    // A slow or failed far request must not leave a collision with no building.
    // Use the local copies only until the distant cell has arrived.
    const standins = [];
    for (const [b, t] of district.owners) if (t.source === 'far') {
      const copy = { ...b, pts: b.pts.slice() };
      standins.push(copy);
      owners.set(copy, t);
    }
    if (standins.length) raise(survey(standins, 0.01), pick, colours, random(1931));
  }
  finishSpan();
  const walls = [];
  for (const [bucket, { shape, slots }] of batches) {
    const wall = shape.done();
    if (wall) walls.push({ ...wall, slots, backup: !remote && bucket.startsWith('far') });
  }
  for (const [tile, shape] of parts) {
    const wall = shape.done();
    if (wall) walls.push({ ...wall, slot: tile.id, rings: tile.lots.map(l => l.pts) });
  }
  return walls;
}

function homes(lots, lines, light) {
  const x = [], z = [];
  for (const lot of lots) for (const p of lot.pts) { x.push(p[0]); z.push(p[1]); }
  const left = Math.min(...x), right = Math.max(...x), top = Math.min(...z), bottom = Math.max(...z);
  // A short list of roads suffices for the awning checks. Do not retain a
  // whole sector's obstacle grid or the transferred trees and textures.
  const roads = lines.filter(({ pts, v }) => v && pts.some(([u, w], i) => {
    if (!i) return false;
    const [a, b] = pts[i - 1];
    return Math.min(a, u) <= right + 5 && Math.max(a, u) >= left - 5 &&
      Math.min(b, w) <= bottom + 5 && Math.max(b, w) >= top - 5;
  }));
  const build = (add, name) => {
    const plan = streetPlan({ lines: roads, near: [], ghosts: [] });
    const main = works(), fine = works();
    for (const lot of lots) housing(main, fine, lot, light, plan);
    marketWalk(main, fine, lots, light);
    const patch = clearance(add(main, name));
    add(fine, name + ' details', 410);
    return patch;
  };
  return { x: (left + right) / 2, z: (top + bottom) / 2, build };
}

export function planTiles(district, input) {
  const builders = [], tiles = [];
  for (const { lots, source, id, original } of district.tiles) {
    const { x, z, build } = homes(lots, input.lines, input.light);
    builders.push(build);
    tiles.push({ id, x, z, source, original, blocks: lots.map(l => l.number),
      city: source === 'city' ? lots.map(l => l.id) : [] });
  }
  if (input.walks.length) streets(input, streetPlan(input), null, (key, build) => {
    const [x, z] = key.split(',').map(n => (+n + 0.5) * 270);
    builders.push(build);
    tiles.push({ id: 'street:' + key, x, z, source: 'street', blocks: [], city: [] });
  });
  if (input.fill || input.trim?.length) neighbourhood(district, input, (tile, build) => {
    builders.push(build);
    tiles.push(tile);
  });
  return { builders, plan: { tiles, base: district.base } };
}

export function buildTile(build, id, stats = {}) {
  const meshes = [];
  const add = (shape, name, range = 0) => {
    const m = shape.done();
    if (m) meshes.push({ ...m, name, range });
    return m;
  };
  const patch = build(add, 'HDB ' + id, stats);
  return { tile: true, meshes, patch, empty: !meshes.length && !!id?.startsWith('edge:') };
}
