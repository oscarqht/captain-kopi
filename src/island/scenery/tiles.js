import { works } from '../airport.js';
import { facades, raise, random, survey } from '../build.js';
import { clearance } from './geometry.js';
import { housing } from './housing.js';
import { marketWalk } from './mall.js';
import { sameRing } from './rings.js';
import { streetPlan, streets } from './streets.js';

// The near file contains the flight collisions, including copies of buildings
// drawn by the city and by a different worker job. Resolve both ends against
// the same manifest. Do not disturb ambiguous, stale or buried originals.
export function matchTiles(sites, near, ghosts, remote = false) {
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
    const type = site.levels > 4 ? 1 : site.source === 'near' ? 3 : 4;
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
    const id = source + ':' + Math.floor(x / 220) + ',' + Math.floor(z / 220);
    if (!groups.has(id)) groups.set(id, { id, source, lots: [], original: [] });
    const tile = groups.get(id);
    tile.lots.push({ ...site, pts: site.pts || b.pts });
    owners.set(b, tile);
  }
  return { owners, tiles: [...groups.values()] };
}

// Draw the originals in their regular order, preserving every random choice
// made for other buildings. Only the six replaceable streamed groups get
// separate meshes. The city already knows how to hide its own index spans.
export function baseWalls(district, list, at, colours, rnd, remote = false) {
  const parts = new Map(), owners = new Map(district.owners);
  const pick = (x, z, b) => {
    const tile = owners.get(b);
    if (!tile) return at(x, z);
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
  const walls = [];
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
  return { builders, plan: { tiles, base: district.base } };
}

export function buildTile(build, id) {
  const meshes = [];
  const add = (shape, name, range = 0) => {
    const m = shape.done();
    if (m) meshes.push({ ...m, name, range });
    return m;
  };
  const patch = build(add, 'HDB ' + id);
  return { tile: true, meshes, patch };
}
