import { locateScenery, SITES } from './sites.js';

// Flight only. The manifest pins the December map revisions below. In addition
// to the original centre and height, check vertex count and exact area in
// eighths of a square metre (the baked vertices are on a half-metre grid).
// HDB Property Information, 2026-10-08. Sources and exceptions in
// outputs/heartlands/report.md. Paint is independent of completion year.
const street = (street, source = 'city') =>
  (number, levels, year, paint, x, z, h, vertices, area8, commercial = false) =>
    ({ street, source, number, levels, year, paint, at: [x, z, h], vertices, area8, commercial });
const lor1 = street('Lorong 1 Toa Payoh'), lor2 = street('Lorong 2 Toa Payoh');
const lor4 = street('Lorong 4 Toa Payoh'), central = street('Toa Payoh Central');
const near = street('Yishun Street 72', 'near'), far = street('Yishun Street 72', 'far');

// Leave 147 Lorong 2 and 177 Central at their original clearances.
export const TOA_PAYOH = [
  // LOR 1 TOA PAYOH
  lor1('98', 16, 1968, 'view', -1115, -6159, 50, 8, 6832),
  lor1('103', 10, 1967, 'view', -1137, -6256, 32, 8, 7660),
  lor1('104', 10, 1967, 'view', -1062, -6253, 32, 8, 7601),
  lor1('109', 10, 1968, 'north', -1349, -6389, 32, 58, 10033, true),
  lor1('111', 10, 1969, 'north', -1448, -6389, 32, 58, 9940, true),
  lor1('117', 10, 1967, 'view', -1475, -6247, 32, 33, 9132),
  lor1('118', 10, 1967, 'view', -1514, -6196, 32, 33, 9077),
  lor1('123', 10, 1969, 'view', -1426, -6107, 32, 53, 11158, true),
  lor1('150', 11, 1971, 'linen', -1561, -5571, 35, 12, 8929, true),
  lor1('156', 18, 1997, 'sapphire', -1477, -5426, 56, 25, 8896),
  lor1('157', 11, 1971, 'jade', -1445, -5412, 35, 133, 27096),
  lor1('158', 12, 1971, 'lagoon', -1507, -5313, 38, 8, 12328),
  lor1('159', 12, 1971, 'lagoon', -1431, -5239, 38, 8, 11840),
  lor1('160', 12, 1971, 'orchid', -1491, -5241, 38, 8, 8590, true),

  // LOR 2 TOA PAYOH
  lor2('84', 13, 1994, 'mist', -1192, -5725, 41, 18, 8456),
  lor2('86', 10, 1994, 'mist', -1203, -5779, 32, 16, 10520),
  lor2('99B', 13, 1992, 'palm', -1250, -6108, 39, 12, 6157),
  lor2('99C', 13, 1992, 'palm', -1215, -6154, 39.2, 10, 6663),
  lor2('101A', 17, 1992, 'palm', -1250, -6220, 50, 8, 6870),
  lor2('101B', 13, 1992, 'palm', -1210, -6202, 43.8, 10, 6656),
  lor2('116', 20, 1969, 'view', -1374, -6299, 62, 10, 11689, true),
  lor2('145', 40, 2005, 'towers', -1374, -5718, 122, 40, 6234),
  lor2('146', 40, 2005, 'towers', -1342, -5657, 122, 40, 6269),
  lor2('152', 40, 2005, 'towers', -1404, -5603, 122, 40, 6201),
  lor2('175', 25, 1973, 'central', -1275, -5516, 77, 20, 3202, true),

  // LOR 4 TOA PAYOH
  lor4('56', 10, 1966, 'ivory', -918, -5914, 32, 13, 7426),
  lor4('58', 10, 1966, 'ivory', -902, -5894, 32, 12, 6765),
  lor4('60', 30, 1998, 'ivory', -869, -5842, 92, 14, 7082),
  lor4('80', 13, 1994, 'mist', -1115, -5730, 41, 12, 7180),
  lor4('80A', 13, 1994, 'mist', -1037, -5724, 41, 6, 7364, true),
  lor4('80B', 13, 1994, 'mist', -959, -5727, 41, 4, 7411, true),
  lor4('82', 10, 1994, 'mist', -1118, -5787, 32, 9, 10142),
  lor4('82A', 25, 1995, 'mist', -1066, -5799, 77, 12, 3526),
  lor4('82B', 25, 1995, 'mist', -1072, -5763, 77, 16, 3840),
  lor4('95', 4, 1967, 'central', -1058, -6122, 17.2, 4, 10404, true),

  // TOA PAYOH CTRL
  central('79A', 40, 2008, 'horizon', -1227, -5663, 122, 60, 8694, true),
  central('178', 4, 1971, 'central', -1032, -5541, 17.2, 63, 14058, true),
  central('179', 25, 1973, 'central', -937, -5572, 77, 20, 3177, true),
  central('183', 4, 1971, 'central', -1078, -5508, 17.2, 90, 21793, true),
  central('185', 4, 1971, 'central', -953, -5441, 17.2, 41, 10031, true),
];

export const YISHUN = [
  // YISHUN ST 72
  far('737', 12, 1984, 'ruby', -2899, -16087, 38, 56, 13404, true),
  far('738', 12, 1984, 'spring', -2897, -16129, 38, 56, 13388),
  near('744', 4, 1983, 'spring', -2724, -16123, 14, 44, 8439, true),
  far('745', 12, 1984, 'spring', -2787, -16119, 38, 52, 11625),
  far('746', 12, 1984, 'spring', -2788, -16084, 38, 52, 11692, true),
  near('747', 4, 1983, 'green', -2780, -16004, 14, 32, 6558, true),
  near('748', 4, 1983, 'green', -2784, -15923, 14, 44, 8471, true),
  far('749', 12, 1983, 'green', -2716, -16021, 38, 56, 13423),
  far('750', 12, 1983, 'green', -2697, -15976, 38, 56, 13340, true),
  far('751', 12, 1983, 'green', -2699, -15938, 38, 56, 13308, true),
  far('752', 12, 1983, 'green', -2721, -15893, 38, 56, 13535),
  near('753', 4, 1985, 'amber', -2660, -15865, 14, 28, 5837),
  far('754', 12, 1985, 'amber', -2723, -15852, 38, 38, 9861),
  far('757', 12, 1985, 'green', -2692, -15810, 38, 22, 10935),
];

export const NORTH_WALK = { radius: 120, path: [[-1208, -5401], [-1179, -6300]] };

// The western landmarks stay sector-resident. Nearby estates have their
// own lifetime, so keep the two sets of city indices separate.
export function locateFlightSites(buildings) {
  const all = locateScenery(buildings, [...SITES, ...TOA_PAYOH]);
  return { lots: all.filter(l => !l.source), blocks: all.filter(l => l.source) };
}

export function linkEstates(sectors, cells, blocks) {
  const toa = sectors.find(s => s.c === 11 && s.r === 6);
  if (toa?.tag === 'f424bd9a') toa.estate = { sites: blocks, walks: [NORTH_WALK] };
  const yishun = sectors.find(s => s.c === 10 && s.r === 2);
  const remote = cells.find(c => c.c === 2 && c.r === 0);
  if (yishun?.tag !== 'a39c7840' || remote?.tag !== '76e5efa4') return;
  yishun.estate = { sites: YISHUN, walks: [] };
  remote.estate = { sites: YISHUN.filter(s => s.source === 'far') };
  yishun.remote = remote;
  remote.home = yishun;
}
