import book from '../../data/hdbLots.json' with { type: 'json' };
import { onRoute } from './routes.js';

// See tools/island/bake_hdb.js. Only retain rings actually used in Flight
// Mode. A rebake of the embedded city can change the index of any building.
export function districtLots(buildings) {
  const lots = new Map();
  for (const [district, [, , rows]] of Object.entries(book)) {
    const sites = [];
    for (const [x, z, h10, vertices, area8, type, id, number, levels, year, paint, shops] of rows) {
      const source = id === -1 ? 'near' : id === -2 ? 'far' : 'city';
      const lot = { at: [x, z, h10 / 10], source, district, type, vertices, area8,
        number, levels, year, paint, commercial: !!shops };
      if (source === 'city') {
        const b = buildings[id];
        if (!b || b.inner || b.mh || b.type !== type || b.h !== lot.at[2] || b.pts.length !== vertices ||
          b.area * 8 !== area8 || Math.round(b.cx) !== x || Math.round(b.cz) !== z) continue;
        lot.pts = b.pts;
        lot.id = id;
      }
      sites.push(lot);
    }
    lots.set(district, sites);
  }
  return lots;
}

// Stage switches are for comparing the same flight against the pilots or
// the corridor batch. The complete island is the normal Flight Mode setting.
export function linkDistricts(sectors, cells, lots, cellSize, stage, skip = new Set()) {
  if (stage === 'pilot') return;
  for (const s of sectors) {
    const key = [s.c, s.r].join(), entry = book[key];
    if (skip.has(s.c + '_' + s.r)) continue;
    if (s.core ? !entry : stage === 'routes' && !onRoute(s.c, s.r)) continue;
    const estate = s.estate = { sites: s.estate?.sites.slice() || [], walks: s.estate?.walks || [],
      fill: !s.core, trim: [] };
    s.cell = cells.find(o => o.c === Math.floor(s.c / cellSize) && o.r === Math.floor(s.r / cellSize));
    if (!entry || entry[0] !== s.tag) continue;
    const sites = lots.get(key);
    if (s.core) { estate.trim = sites; continue; }
    const remote = s.cell;
    for (const site of sites) {
      if (site.source === 'far') {
        if (!remote || remote.tag !== entry[1]) continue;
        s.remote = remote;
        (remote.homes ||= new Set()).add(s);
        (remote.estate ||= { sites: [] }).sites.push(site);
      }
      estate.sites.push(site);
    }
  }
}
