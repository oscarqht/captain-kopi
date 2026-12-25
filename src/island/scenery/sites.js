import { BUONA_VISTA } from '../buonaVistaSite.js';

// The small address book is shared by the city and the island loader. Geometry
// lives in the worker. Each record names a baked outline by the rounded mean of
// its vertices and its old height. Addresses, colours and sources in the report.
const block = (street, number, levels, year, paint, x, z, height) =>
  ({ model: 'housing', street, number, levels, year, paint, at: [x, z, height] });
const avenue = (n, levels, year, ...at) => block('Holland Ave', n, levels, year, 'vista', ...at);
const drive = (n, levels, ...at) => block('Holland Dr', n, levels, 1974, 'vista', ...at);
const court = (n, levels, ...at) => block('Holland Dr', n, levels, 2010, 'court', ...at);
const shops = (n, x, z) => block('Holland Dr', n, 4, 1974, 'brick', x, z, 14);

export const SITES = [
  ...BUONA_VISTA.map((at, part) => ({ model: 'buonaVista', at, part })),
  { model: 'fusionopolis', at: [-7880, -1738, 15.6] },
  { model: 'villageMarket', at: [-7076, -3051, 9] },
  { model: 'villageSquare', at: [-7153, -3053, 17.2] },
  { model: 'shopfronts', name: 'Lorong Liput', at: [-7084, -2994, 6] },
  { model: 'shopfronts', name: 'Lorong Mambong', at: [-7113, -3137, 6] },
  { model: 'shopfronts', name: 'Village corner', at: [-7039, -3066, 6] },
  { model: 'driveMarket', at: [-7311, -2734, 9] },
  { model: 'metropolis', levels: 23, at: [-7467, -2485, 14.5] },
  { model: 'metropolis', levels: 21, at: [-7436, -2458, 18] },
  avenue(2, 22, 1974, -6981, -2856, 66),
  avenue(8, 22, 1974, -7153, -2560, 66),
  avenue(9, 22, 1973, -7104, -2657, 66),
  avenue(10, 14, 1973, -7147, -2721, 44),
  avenue(12, 22, 1974, -7109, -2875, 68),
  drive(11, 22, -7177, -2811, 68),
  drive(13, 22, -7252, -2868, 68),
  drive(20, 25, -7371, -2984, 77),
  drive(21, 25, -7357, -3036, 77),
  court('18A', 40, -7412, -3045, 122),
  court('18B', 34, -7450, -3036, 104),
  court('18C', 40, -7427, -2976, 122),
  court('18D', 40, -7345, -2925, 122),
  shops(40, -7235, -2620), shops(41, -7239, -2660), shops(42, -7294, -2694),
  shops(43, -7303, -2654), shops(45, -7296, -2774), shops(46, -7320, -2791), shops(47, -7354, -2769),
];

// These are corridors of interest, not replacement road geometry. The road
// widths, bends, side streets and driveways come from the streamed sectors.
export const WALKS = [
  { radius: 118, lanes: true, path: [[-7060, -3075], [-7080, -2995]] },
  { radius: 110, path: [[-6960, -3120], [-6990, -2970], [-7140, -2710], [-7320, -2600]] },
  { radius: 128, path: [[-7040, -2950], [-7195, -3030], [-7285, -3160], [-7315, -2950], [-7290, -2735]] },
  { radius: 105, path: [[-7410, -3100], [-7495, -3020], [-7450, -2870], [-7485, -2680]] },
  { radius: 116, path: [[-7240, -2570], [-7485, -2680], [-7640, -2740], [-7850, -2720], [-7870, -2540], [-7640, -2420]] },
  { radius: 135, path: [[-7510, -2700], [-7570, -2500], [-7640, -2420], [-7900, -2230], [-8040, -1840]] },
  { radius: 115, path: [[-7890, -2220], [-7700, -2100], [-7680, -1985], [-7760, -1840], [-7825, -1640], [-7970, -1700]] },
];

// Roads can be dressed in a sector with no custom buildings. Allow enough
// room either side of a seam for the outer verge of a clipped sidewalk.
export function sectorWalks(x, z, size) {
  return WALKS.filter(({ path, radius }) => {
    const pad = radius + 4;
    return path.slice(1).some(([u, v], i) => {
      const [a, b] = path[i];
      return Math.min(u, a) < x + size + pad && Math.max(u, a) >= x - pad &&
        Math.min(v, b) < z + size + pad && Math.max(v, b) >= z - pad;
    });
  });
}

// Only keep the chosen outlines after building the city. Ambiguous or changed
// buildings stay in the base city, independently of neighbouring addresses.
export function locateScenery(buildings, sites = SITES) {
  const wanted = new Map(sites.map(s => [s.at[0], new Map()]));
  for (const s of sites) wanted.get(s.at[0]).set(s.at[1], s);
  const matches = new Map();
  for (const b of buildings) {
    const site = wanted.get(Math.round(b.cx))?.get(Math.round(b.cz));
    if (site && !b.inner && b.h === site.at[2]) matches.set(site, matches.has(site) ? null : b);
  }
  const lots = [];
  for (const s of sites) {
    const b = matches.get(s);
    if (b) lots.push({ ...s, id: b.id, pts: b.pts });
  }
  return lots;
}
