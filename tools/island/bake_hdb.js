// Offline only. See outputs/island-flight/sources.md for the three commands.
// Everything goes into a fresh scratch folder, never into the live map.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { buildings, index, piece, read } from '../../tests/fixtures/map.js';
import { groundHeight } from '../../src/world.js';
import { works } from '../../src/island/airport.js';
import { SITES } from '../../src/island/scenery/sites.js';
import { TOA_PAYOH, YISHUN } from '../../src/island/scenery/estates.js';
import { sameRing } from '../../src/island/scenery/rings.js';
import { housing } from '../../src/island/scenery/housing.js';
import { streetPlan } from '../../src/island/scenery/streets.js';
import { clearance } from '../../src/island/scenery/geometry.js';
import { ROUTES, along } from '../../src/island/scenery/routes.js';
import { exclusions } from './clearance.js';
import { paintFor } from './paint.js';

const [, , stage, dir] = process.argv;
const load = name => JSON.parse(readFileSync(join(dir, name)));
const save = (name, text) => writeFileSync(join(dir, name), text, { flag: 'wx' });
const data = name => JSON.parse(inflateRawSync(read('public/island/' + name + '.bin')));
const rail = data('rail');
const [x0, z0, size] = index.grid;
const sector = (x, z) => [Math.floor((x - x0) / size), Math.floor((z - z0) / size)].join();

function outlines() {
  const hidden = new Set(rail.hide.concat(...index.air.map(([name]) => data('air/' + name).hide)));
  const records = [];
  function visit(list, owner) {
    for (const b of list) {
      if (b.inner || b.type === 6 || owner === 'city' && hidden.has(b.id)) continue;
      records.push({ owner, id: b.id, x: Math.round(b.cx), z: Math.round(b.cz), type: b.type,
        h: b.h, mh: b.mh, ring: b.pts, a: b.area * 8 });
    }
  }
  visit(buildings(), 'city');
  for (const [c, r] of index.sectors) visit(piece(c, r).near, 'near');
  for (const [c, r] of index.cells) visit(piece(c, r, true).near, 'far');
  save('game.json', JSON.stringify(records));
}

function build() {
  const game = load('game.json'), matches = load('matches.json');
  const reserved = new Set([...SITES, ...TOA_PAYOH, ...YISHUN].map(s => s.at.slice(0, 2).join()));
  const cells = new Map(index.cells.map(([c, r, , tag]) => [[c, r].join(), tag]));
  const folders = new Map(), book = {};
  for (const p of matches) {
    const b = game[p.game];
    if (!b) { p.status = 'unmatched'; continue; }
    p.owner = b.owner;
    p.sector = sector(b.x, b.z);
    if (!folders.has(p.sector)) folders.set(p.sector, []);
    folders.get(p.sector).push(p);
  }
  for (const [c, r, , tag] of index.sectors) {
    const key = [c, r].join(), rows = [];
    if (!folders.has(key)) continue;
    const map = piece(c, r), { x, z, near, ghosts } = map;
    const test = exclusions(map, rail), plan = streetPlan({ lines: map.lines, near: [], ghosts: [] });
    const farKey = [Math.floor(c / index.cell), Math.floor(r / index.cell)].join();
    for (const p of folders.get(key)) {
      const b = game[p.game];
      p.status = validate(p, b);
    }
    function add(p, b, paint) {
      p.paint = paint;
      const owner = b.owner === 'city' ? b.id : b.owner === 'near' ? -1 : -2;
      rows.push([b.x, b.z, Math.round(b.h * 10), b.ring.length, b.a, b.type, owner, p.n,
        p.levels, p.year, paint, +p.shop]);
    }
    function validate(p, b) {
      if (reserved.has([b.x, b.z].join())) return 'pilot';
      if (p.pin !== 'checked') return 'address';
      if (p.street === 'LOR 2 TOA PAYOH' && p.n === '147' ||
        p.street === 'TOA PAYOH CTRL' && p.n === '177') return 'lane';
      if (c >= 10 && c <= 13 && r >= 7 && r <= 9) {
        if (b.owner !== 'city' || !along(ROUTES[7], b.x, b.z)) return 'core';
        add(p, b, paintFor(p));
        return 'trim';
      }
      if (b.ring.some(([u, v]) => u <= x + 3 || u >= x + size - 3 || v <= z + 3 || v >= z + size - 3)) return 'edge';
      if (b.ring.some(q => groundHeight(...q) > 0.08)) return 'slope';
      if (p.levels < 4 || Math.abs(b.h - (p.levels * 3 + 2)) > Math.max(6, b.h * 0.12)) return 'height';
      const group = b.owner === 'near' ? near : ghosts;
      if (group.filter(q => q.h === b.h && q.mh === 0 && q.type === b.type && sameRing(q.pts, b.ring)).length !== 1)
        return 'owner';
      const paint = paintFor(p);
      const main = works(), fine = works();
      housing(main, fine, { pts: b.ring, levels: p.levels, year: p.year, number: p.n,
        commercial: p.shop, paint, district: key }, false, plan);
      const mesh = main.done(), patch = clearance(mesh);
      if (patch.x < x || patch.x + patch.w > x + size || patch.z < z || patch.z + patch.h > z + size) return 'edge';
      const conflict = test(patch);
      if (conflict) return conflict;
      add(p, b, paint);
      return 'replace';
    }
    if (rows.length) book[key] = [tag, cells.get(farKey) || '', rows.sort((a, b) => a[0] - b[0] || a[1] - b[1])];
  }
  if (matches.some(p => !p.status)) throw Error('Unmapped sector');
  const counts = {};
  for (const p of matches) counts[p.status] = 1 + (counts[p.status] || 0);
  console.log(counts, Object.keys(book).length, 'sectors');
  save('audit.json', JSON.stringify(matches));
  save('hdbLots.json', '{\n' + Object.entries(book).map(([key, val]) =>
    '  "' + key + '": ' + JSON.stringify(val)).join(',\n') + '\n}\n');
}

if (stage === 'export') outlines();
else if (stage === 'bake') build();
else throw Error('Expected export or bake, followed by the scratch directory');
