import data from './data/stations.json';
import { SIGHTS } from './landmarks.js';
import { CORE, groundHeight } from './world.js';

/**
 * Landmarks besides the ones with a postcard (SIGHTS): name, x and z in the frame of world.js, and how many metres above the ground the name hangs, clear of what stands there.
 * Each stands where OpenStreetMap has it: a building or a statue on the spot, a park, a lake or an island in the middle.
 */
const LANDMARKS = [
  // town and the Southern Ridges
  ['Botanic Gardens', -4733, -3382, 25], ['ION Orchard', -2948, -2265, 226], ['The Istana', -1725, -2611, 30], ['Fort Canning', -1326, -1203, 30], ['National Gallery', -782, -747, 45], ['Raffles Hotel', -429, -1236, 30],
  ['Sultan Mosque', 55, -2070, 38], ['Little India', -533, -2647, 30], ['Tooth Relic Temple', -1588, 222, 34], ['Clarke Quay', -1549, -674, 25], ['Marina Barrage', 1560, 234, 25], ['Henderson Waves', -4795, 824, 30], ['Haw Par Villa', -8470, -90, 25],
  // Sentosa and the islands in the south
  ['VivoCity', -3956, 2115, 38], ['Universal Studios', -3948, 3237, 38], ['Fort Siloso', -5549, 2709, 27], ['Palawan Beach', -4079, 3836, 20], ['Sentosa Cove', -1991, 3913, 30],
  ["St John's Island", -1157, 7103, 30], ['Kusu Island', 232, 6635, 25], ["Sisters' Islands", -2635, 7681, 25], ['Pulau Bukom', -10056, 5609, 30], ['Pulau Semakau', -9940, 9050, 30], ['Raffles Lighthouse', -13100, 13650, 35],
  // the west
  ['NUS campus', -9111, -1362, 30], ['Pandan Reservoir', -12932, -3196, 20], ['Science Centre', -13634, -5441, 30], ['Jurong Lake Gardens', -14551, -5766, 25], ['Jurong Hill', -16765, -3751, 30], ['Jurong Island', -18561, 1939, 40],
  ['NTU campus', -19440, -7180, 35], ['Tuas Second Link', -25712, -7903, 35], ['Tuas Port', -25289, 5462, 40], ['Little Guilin', -11569, -8033, 25], ['Bukit Timah Hill', -9140, -7872, 20],
  // the north
  ['Singapore Zoo', -7121, -13309, 30], ['Night Safari', -7857, -13093, 30], ['Bird Paradise', -8614, -13500, 30], ['Kranji War Memorial', -11187, -14949, 25], ['Kranji Reservoir', -14188, -14473, 20], ['Sungei Buloh Wetlands', -14764, -17938, 20],
  ['Woodlands Checkpoint', -10008, -17958, 30], ['Sembawang Park', -2456, -19671, 20], ['Seletar Airport', 1206, -14333, 32], ['Lower Seletar Reservoir', -709, -14126, 20], ['Upper Peirce Reservoir', -6075, -9387, 20], ['MacRitchie Reservoir', -3796, -6802, 20],
  ['TreeTop Walk', -5242, -8575, 35], ['Bishan-Ang Mo Kio Park', -1195, -8584, 20], ['Dragon Playground', -464, -5362, 25],
  // the east
  ['Punggol Waterway', 5449, -13923, 34], ['Coney Island', 7133, -13856, 25], ['Pulau Ubin', 11313, -14378, 30], ['Chek Jawa', 14720, -13843, 25], ['Pulau Tekong', 21634, -14315, 30], ['Changi Airport', 14561, -8367, 85], ['Jewel Changi', 14607, -8483, 45],
  ['Changi Village', 14367, -11683, 25], ['Pasir Ris Park', 10128, -10850, 25], ['Our Tampines Hub', 9116, -7701, 30], ['Singapore Expo', 11303, -5706, 30], ['Bedok Reservoir', 7500, -6499, 20], ['East Coast Park', 7245, -2307, 20], ['Geylang Serai Market', 4420, -3674, 25],
];

/** The MRT and LRT by the code of each line: name, colour, and path, the way it takes as x, z, x, z and so on, tunnels included. From tools/bake_stations.py, like the stations. */
export const LINES = data.lines;
const LRT = /LRT$/, list = (a) => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** What calls at a station, in words: "North South and East West lines". */
const calls = (lines) => { const mrt = lines.filter((k) => !LRT.test(k)).map((k) => LINES[k].name.replace(/ Line$/, '')), lrt = lines.filter((k) => LRT.test(k)).map((k) => LINES[k].name); return [...(mrt.length ? [`${list(mrt)} ${mrt.length > 1 ? 'lines' : 'Line'}`] : []), ...lrt].join(', '); };

/**
 * Every place with a name. name: as shown. short: a station's, on a map that shows what it is anyway. about: what it is. y: where the name hangs. r: how near counts as being there. card: its postcard. lines: what calls at a station, by code.
 * far: beyond the middle of town, so only there with the map of the island (island/index.js).
 */
export const PLACES = [
  ...SIGHTS.map(({ id, name, x, y, z, r }) => ({ name, about: 'Landmark', x, y, z, r: Math.max(250, r), card: id })),
  ...LANDMARKS.map(([name, x, z, up]) => ({ name, about: 'Landmark', x, y: groundHeight(x, z) + up, z, r: 300 })),
  ...data.stations.map(([name, codes, x, z]) => { const lines = codes.split(' '); return { name: `${name} ${lines.every((k) => LRT.test(k)) ? 'LRT' : 'MRT'}`, short: name, about: calls(lines), x, y: groundHeight(x, z) + 20, z, r: 250, lines }; }),
];
for (const p of PLACES) p.far = p.x < CORE.x || p.x > CORE.x + CORE.w || p.z < CORE.z || p.z > CORE.z + CORE.h;

/** The colours of a station's lines side by side, for the middle of its sign. The LRT's three lines share one. */
export const stripes = (lines) => { const c = [...new Set(lines.map((k) => LINES[k].colour))]; return c.length > 1 ? `linear-gradient(90deg,${c.map((v, i) => `${v} ${(100 * i) / c.length}% ${(100 * (i + 1)) / c.length}%`).join(',')})` : c[0]; };
/** A distance the way it is written everywhere in flight. */
export const metres = (d) => (d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);
