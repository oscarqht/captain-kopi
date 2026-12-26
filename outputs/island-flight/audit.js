// node outputs/island-flight/audit.js <new directory> [light]
// Exhaustive offline pass over the actual game sectors, not a synthetic city.
// Pillow decodes the packed map planes in a single process, without a server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { buildings, index, piece, read } from '../../tests/fixtures/map.js';
import { exclusions } from '../../tools/island/clearance.js';
import { buffers } from '../../src/island/build.js';
import { heights } from '../../src/island/roofs.js';
import { linkEstates, locateFlightSites } from '../../src/island/scenery/estates.js';
import { linkDistricts, districtLots } from '../../src/island/scenery/districts.js';
import { matchTiles, planTiles, buildTile } from '../../src/island/scenery/tiles.js';
import { onRoute, along, ROUTES } from '../../src/island/scenery/routes.js';
import { sectorWalks } from '../../src/island/scenery/sites.js';
import { sameRing } from '../../src/island/scenery/rings.js';
import { CORE } from '../../src/world.js';

const [, , folder, mode] = process.argv;
const light = mode === 'light', save = (name, data) => writeFileSync(join(folder, name), data, { flag: 'wx' });
mkdirSync(folder);
const [x0, z0, size, , , gutter] = index.grid;
const all = buildings(), { blocks, lots } = locateFlightSites(all);
const rail = JSON.parse(inflateRawSync(read('public/island/rail.bin')));
const cells = index.cells.map(([c, r, , tag]) => ({ c, r, tag }));
const sectors = index.sectors.map(([c, r, , tag]) => {
  const x = x0 + c * size, z = z0 + r * size;
  const core = x >= CORE.x && z >= CORE.z && x + size <= CORE.x + CORE.w && z + size <= CORE.z + CORE.h;
  return { c, r, tag, core };
});
linkEstates(sectors, cells, blocks);
linkDistricts(sectors, cells, districtLots(all), index.cell);
const routes = ROUTES.map(({ id, name }) => ({ id, name, city: 0, near: 0, far: 0, trim: 0, pilot: 0 }));
const rows = [], errors = [], maxima = [], triangles = new Set();
const fields = ['replace', 'trim', 'pilot', 'houses', 'residential', 'shops', 'commercial', 'office',
  'industrial', 'tanks', 'wraps', 'waterEdge', 'centres', 'paths', 'cycle', 'seats', 'bollards', 'paving', 'dashes', 'active', 'empty',
  'triangles', 'bytes', 'maxTile', 'degenerate'];
const check = (condition, id, description) => { if (!condition) errors.push({ id, description }); };
const decoder = spawn('python3', ['-c', `
import io, json, struct, sys
from PIL import Image
for c,r,*_ in json.load(open('public/island/index.json'))['sectors']:
    with open(f'public/island/s/{c:02d}_{r:02d}.bin','rb') as f:
        n = struct.unpack('<I', f.read(12)[4:8])[0]
        data = Image.open(io.BytesIO(f.read(n))).getchannel(0).tobytes()
        assert len(data) == 1024*1024
        sys.stdout.buffer.write(data[:512*1024])
`], { stdio: ['ignore', 'pipe', 'inherit'] });
const done = new Promise(resolve => decoder.on('exit', resolve));

// Count land samples touching water at the native mask resolution. Exclude
// the duplicated gutter and the preserved core. This includes rivers,
// basins and lakes, and is a sample count, never a coastline length.
function waterEdge(planes) {
  const pad = Math.ceil(512 * gutter / (size + 2 * gutter) - 0.5);
  let n = 0;
  for (let j = pad; j < 512 - pad; j++) for (let i = pad; i < 512 - pad; i++) {
    const k = j * 1024 + 512 + i;
    if (planes[k] > 128 && (planes[k - 1] <= 128 || planes[k + 1] <= 128 ||
        planes[k - 1024] <= 128 || planes[k + 1024] <= 128)) n++;
  }
  return n;
}

function take(s, planes) {
  const { c, r, core, estate } = s;
  const row = { sector: c + '_' + r, batch: core ? 'core' : onRoute(c, r) ? '3C' : '3D' };
  if (estate?.trim.length) row.batch = '3C-trim';
  for (const key of fields) row[key] = 0;
  rows.push(row);
  if (!core) row.waterEdge = waterEdge(planes);
  if (!estate) return;
  const input = piece(c, r), { x, z, near, ghosts } = input;
  const kind = new Uint8Array(512 * 512 * 4);
  for (let i = 0, p = 0; i < 512; i++) for (let j = 0; j < 512; j++, p += 4) {
    kind[p + 1] = planes[i * 1024 + j];
    kind[p + 2] = planes[i * 1024 + j + 512];
  }
  const removed = new Set(ghosts.filter(g => lots.some(l => l.at[2] === g.h && sameRing(l.pts, g.pts))));
  const district = matchTiles(estate.sites, near, ghosts);
  check(district.owners.size === estate.sites.length, row.sector, 'base mismatch');
  heights([...near, ...ghosts.filter(b => !removed.has(b))], x, z, size, district);
  const { builders, plan } = planTiles(district, { ...input, ...estate, removed, trees: [],
    reservedWalks: sectorWalks(x, z, size), light, kind, gutter });
  for (const s of [...estate.sites, ...estate.trim]) {
    const category = !s.district ? 'pilot' : core ? 'trim' : 'replace';
    if (category !== 'trim') row[category]++;
    ROUTES.forEach((route, i) => {
      if (along(route, s.at[0], s.at[1])) routes[i][category === 'replace' ? s.source : category]++;
    });
  }
  const blocked = exclusions(input, rail);
  for (const [index, t] of plan.tiles.entries()) {
    const stats = {}, out = buildTile(builders[index], t.id, stats);
    for (const [k, n] of Object.entries(stats)) {
      assert.ok(fields.includes(k) && Number.isInteger(n), k);
      row[k] += n;
    }
    if (out.empty) { row.empty++; continue; }
    row.active++;
    let bytes = 0;
    for (const m of out.meshes) {
      row.triangles += m.x.length / 3;
      bytes += buffers(m).reduce((n, a) => n + a.byteLength, 0);
      check(m.p.every(Number.isFinite) && m.t.every(Number.isFinite) &&
        m.x.every(i => i < m.p.length / 3), t.id, 'invalid geometry');
      for (let i = 0; i < m.x.length; i += 3) {
        const a = m.x[i] * 3, b = m.x[i + 1] * 3, c = m.x[i + 2] * 3, p = m.p;
        const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
        const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
        if (dy * w === dz * v && dx * w === dz * u && dx * v === dy * u) {
          row.degenerate++;
          if (triangles.size < 15) triangles.add([m.name, m.w[m.x[i] * 4], ...p.slice(a, a + 3)].join());
        }
      }
    }
    if (out.patch) {
      const q = out.patch;
      bytes += buffers(q).reduce((n, a) => n + a.byteLength, 0);
      check(q.x >= x && q.x + q.w <= x + size && q.z >= z && q.z + q.h <= z + size, t.id, 'crosses seam');
      let samples = 0;
      blocked(q, (reason, u, v, height) => {
        if (++samples <= 2) errors.push({ id: t.id, reason, u, v, height });
      });
    }
    row.bytes += bytes;
    if (bytes > row.maxTile) row.maxTile = bytes;
    if (bytes > 500000) maxima.push([bytes, t.id]);
  }
  row.tanks += row.wraps; // seam treatments are wall paint only
  row.industrial += row.tanks; // subset of the industrial total
  check(estate.trim.length === row.trim, row.sector, 'missing core detail');
}

let data = Buffer.alloc(0);
const bytes = 512 * 1024;
for await (const chunk of decoder.stdout) {
  data = Buffer.concat([data, chunk]);
  if (data.length < bytes) continue;
  take(sectors[rows.length], data);
  data = data.subarray(bytes);
  if (!(rows.length % 25)) console.log(rows.length, errors.length);
}
assert.equal(await done, 0);
assert.equal(rows.length, sectors.length);
const totals = Object.fromEntries(fields.map(k => [k, k === 'maxTile' ? Math.max(...rows.map(r => r[k])) :
  rows.reduce((n, r) => n + r[k], 0)]));
const table = [Object.keys(rows[0]), ...rows.map(r => Object.values(r))];
save('coverage.csv', table.map(r => r.join(',')).join('\n') + '\n');
save('audit.json', JSON.stringify({ light, totals, routes, errors, degenerate: [...triangles],
  heaviest: maxima.sort((a, b) => b[0] - a[0]).slice(0, 10) }, null, 2) + '\n');
console.log(totals, errors.length, errors.slice(0, 3), [...triangles].slice(0, 2));
assert.equal(totals.centres, ROUTES.length);
assert.ok(totals.seats > 0 && totals.cycle > 0 && totals.bollards > 0 && totals.dashes > 0);
assert.equal(totals.degenerate, 0);
assert.equal(errors.length, 0);
