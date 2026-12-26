import { box, face } from '../airport.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { random } from '../build.js';
import { entrance } from './mall.js';
import { at, frame, lettering, shrub, up } from './geometry.js';

// Estimated daylight colours, in the same linear byte space as housing.js.
// Paint and roof treatment are selected by estate, not by storey count.
export const estates = {
  // Island-wide families. The named pilot colours below keep their own
  // details, including the two local markets and the numbered stair cores.
  claret:    { wall: [222, 223, 201], bay: [150, 189, 203], shade: [89, 119, 136], trim: [96, 23, 20] },
  porcelain: { wall: [231, 227, 207], bay: [183, 203, 215], shade: [97, 135, 166], trim: [30, 83, 144] },
  shell:     { wall: [226, 218, 197], bay: [201, 165, 151], shade: [139, 105, 98], trim: [108, 54, 42] },
  reed:      { wall: [230, 235, 225], bay: [207, 219, 203], shade: [53, 76, 76], trim: [115, 156, 21] },
  apple:     { wall: [229, 231, 215], bay: [166, 199, 92], shade: [98, 131, 103], trim: [105, 79, 48] },
  hibiscus:  { wall: [231, 221, 204], bay: [124, 175, 209], shade: [79, 108, 127], trim: [160, 54, 68] },
  paprika:   { wall: [228, 228, 211], bay: [208, 207, 190], shade: [89, 97, 95], trim: [184, 37, 21] },
  buff:      { wall: [232, 224, 200], bay: [194, 122, 89], shade: [123, 89, 69], trim: [99, 47, 30] },
  sienna:    { wall: [237, 227, 199], bay: [217, 195, 150], shade: [172, 131, 90], trim: [160, 66, 51] },
  mulberry:  { wall: [232, 225, 220], bay: [191, 157, 153], shade: [98, 78, 78], trim: [111, 31, 33] },
  oxide:     { wall: [227, 221, 205], bay: [150, 53, 35], shade: [117, 66, 62], trim: [111, 24, 16] },
  vanilla:   { wall: [235, 233, 217], bay: [203, 211, 207], shade: [92, 112, 121], trim: [221, 162, 56] },
  lotus:     { wall: [231, 219, 175], bay: [213, 180, 171], shade: [135, 117, 111], trim: [129, 61, 76] },
  pearl:     { wall: [228, 222, 210], bay: [210, 210, 197], shade: [134, 132, 119], trim: [98, 94, 67] },
  harbour:   { wall: [227, 223, 208], bay: [147, 180, 197], shade: [70, 110, 141], trim: [16, 65, 114] },
  slate:     { wall: [228, 217, 193], bay: [116, 153, 177], shade: [49, 71, 83], trim: [53, 77, 109] },
  citrine:   { wall: [232, 230, 213], bay: [229, 195, 103], shade: [104, 128, 116], trim: [19, 86, 78] },
  mint:      { wall: [220, 232, 213], bay: [148, 205, 164], shade: [90, 136, 106], trim: [26, 104, 70] },
  honey:     { wall: [239, 227, 210], bay: [226, 165, 82], shade: [128, 100, 80], trim: [201, 88, 21] },
  turquoise: { wall: [232, 231, 209], bay: [225, 169, 92], shade: [89, 147, 147], trim: [20, 122, 131] },
  rose:      { wall: [233, 226, 218], bay: [219, 140, 141], shade: [141, 103, 111], trim: [187, 43, 53] },
  lemon:     { wall: [235, 231, 217], bay: [239, 211, 111], shade: [118, 123, 117], trim: [195, 151, 32] },
  lilac:     { wall: [223, 226, 221], bay: [147, 144, 210], shade: [89, 85, 111], trim: [80, 70, 145] },
  aqua:      { wall: [227, 235, 224], bay: [141, 208, 185], shade: [43, 114, 131], trim: [12, 98, 119] },
  stone:     { wall: [225, 222, 215], bay: [184, 161, 139], shade: [83, 77, 73], trim: [52, 47, 44] },
  prism:     { wall: [231, 235, 230], bay: [201, 217, 226], shade: [73, 104, 142], trim: [175, 23, 19] },
  north:   { wall: [224, 230, 221], bay: [169, 190, 206], shade: [91, 124, 155], trim: [21, 67, 119] },
  linen:   { wall: [235, 229, 211], bay: [212, 206, 186], shade: [146, 142, 122], trim: [99, 97, 80] },
  sapphire: { wall: [220, 231, 234], bay: [87, 183, 165], shade: [110, 135, 151], trim: [38, 84, 143] },
  palm:    { wall: [235, 221, 198], bay: [159, 55, 53], shade: [120, 48, 44], trim: [96, 32, 24] },
  ivory:   { wall: [235, 232, 212], bay: [204, 201, 186], shade: [114, 111, 105], trim: [144, 34, 25] },
  mist:    { wall: [228, 235, 231], bay: [205, 222, 218], shade: [105, 136, 133], trim: [36, 91, 97] },
  lagoon:  { wall: [234, 234, 222], bay: [208, 227, 224], shade: [83, 118, 116], trim: [27, 123, 157] },
  amber:   { wall: [233, 231, 225], bay: [207, 201, 185], shade: [122, 94, 73], trim: [220, 107, 19] },
  view:    { wall: [230, 230, 217], bay: [118, 191, 184], shade: [60, 113, 111], trim: [29, 74, 109] },
  orchid:  { wall: [232, 214, 185], bay: [226, 183, 78], shade: [146, 97, 99], trim: [88, 54, 72] },
  jade:    { wall: [225, 229, 220], bay: [121, 177, 178], shade: [67, 114, 120], trim: [26, 65, 71] },
  towers:  { wall: [231, 235, 225], bay: [165, 199, 212], shade: [54, 86, 109], trim: [17, 57, 95] },
  horizon: { wall: [234, 223, 214], bay: [207, 164, 152], shade: [89, 92, 100], trim: [201, 139, 40] },
  central: { wall: [234, 230, 208], bay: [92, 177, 203], shade: [15, 63, 98], trim: [242, 176, 21] },
  spring:  { wall: [218, 229, 216], bay: [81, 169, 195], shade: [63, 123, 136], trim: [25, 111, 138] },
  green:   { wall: [226, 220, 204], bay: [92, 162, 197], shade: [58, 105, 125], trim: [34, 105, 146] },
  ruby:    { wall: [230, 224, 206], bay: [169, 187, 182], shade: [88, 100, 101], trim: [181, 27, 24] },
};

const tile = [137, 39, 18], brass = [198, 141, 68], fascia = [104, 63, 34];
const cool = [9, 82, 48], dark = [7, 14, 21], white = [244, 242, 222];
const lip = [M.solid, null, M.solid, M.solid, M.solid, M.solid];

// Ground-floor shops on the longer street fronts. Keep awnings and the
// supporting piers inside the depth allowed by each local service lane.
export function arcade(S, fine, lot, f, len, room, light, wall) {
  if (room < 0.38) return;
  const half = len / 2 - 0.03, low = lot.levels === 4, blue = lot.paint === 'view' || lot.paint === 'north';
  const rounded = lot.number === '747' && f.dz > 0.95 || lot.number === '748' && f.dz < -0.95;
  if (rounded && lot.street === 'Yishun Street 72' && lot.paint === 'green' && room >= 2) return entrance(S, fine, f, half, room, light);
  const band = low && lot.paint === 'green' ? fascia : blue ? [28, 78, 116] : tile;
  const h = low ? 3.46 : 3.35;
  const point = (u, v, y) => up(at(f, u, v), y);
  box(S, f, -half, half, h - 0.19, h, -0.02, room, band, lip);
  face(S, [point(-half, 0, h + 0.54), point(half, 0, h + 0.54), point(half, room, h), point(-half, room, h)],
    [f.dx * 0.54, room, f.dz * 0.54], band, blue ? M.panel : M.tiles, [[0, 0], [len, 0], [len, room], [0, room]]);
  // Close the exposed gable ends and carry the tiled apron through the
  // covered way. It is just below the kerb, clear of the road surface.
  for (const side of [-1, 1]) {
    const u = half * side;
    face(S, [point(u, 0, h), point(u, 0, h + 0.54), point(u, room, h)],
      [side * f.dz, 0, -side * f.dx], band);
  }
  if (room < 0.88) return;
  const rim = low ? [153, 84, 56] : [101, 106, 104];
  const apron = (a, b, color, finish) => face(S,
    [point(-half, a, 0.11), point(half, a, 0.11), point(half, b, 0.11), point(-half, b, 0.11)],
    [0, 1, 0], color, finish, [[0, a], [len, a], [len, b], [0, b]]);
  apron(0, room - 0.63, low ? [198, 168, 127] : [149, 140, 122], M.paving);
  apron(room - 0.63, room + 0.02, rim, M.bricks);
  box(S, f, -half, half, -0.04, 0.11, room, room + 0.02, rim, [M.solid, null, null, null, null, null]);
  const spans = Math.max(1, Math.round(len / 5.8));
  for (let i = 0; i <= spans; i++) {
    const u = (i / spans - 0.5) * (len - 0.52);
    box(fine, f, u - 0.16, u + 0.16, 0, h - 0.19, room - 0.51, room - 0.19, wall);
    if (!i) continue;
    const start = u - (len - 0.52) / spans, centre = (u + start) / 2;
    // Generic stall names, not a commercial directory. Keep the signs in
    // shade beneath the front eave and avoid blocking the walking lane.
    if (low && len >= 15 && i % 4 === 1) {
      const labels = ['KOPI', 'TEH', 'MEE', 'NASI'];
      const word = labels[(parseInt(lot.number) + ((i - 1) / 4)) % labels.length];
      const [x, z] = at(f, centre, room * 0.65);
      const sign = frame(x, z, f.dx, f.dz);
      box(fine, sign, -1.45, 1.45, h - 0.93, h - 0.2, -0.12, 0.01, i % 8 === 1 ? cool : dark);
      box(fine, sign, -1.45, 1.45, h - 0.99, h - 0.92, -0.14, 0.035, brass);
      lettering(fine, sign, word, h - 0.8, 0.03, 0.46, white, true);
    }
    if (low && len > 100 && room > 1.9 && i % 4 === 2) {
      // Fabric blinds under the terracotta eaves along the mall.
      const l = start + 0.23, r = u - 0.23;
      const cloth = [cool, [160, 57, 18], [19, 82, 153], [211, 141, 36]][(Math.floor(i / 4) + parseInt(lot.number)) % 4];
      face(fine, [point(l, 0, 3.12), point(r, 0, 3.12), point(r, room, 2.61), point(l, room, 2.61)],
        [f.dx * 0.51, room, f.dz * 0.51], cloth);
      box(fine, f, l, r, 2.45, 2.64, room - 0.08, room + 0.02, cloth);
      box(fine, f, l, r, 2.41, 2.46, room - 0.08, room + 0.025, white, [M.solid]);
    }
    if (light) continue;
    if (low && i < spans && i % 3 === 2 && room > 1.95) {
      const rnd = random(7919 * parseInt(lot.number) + 71 * i);
      box(fine, f, u - 1.65, u - 0.34, 0.11, 0.52, room - 0.6, room, fascia);
      box(fine, f, u - 1.7, u - 0.29, 0.52, 0.6, room - 0.64, room + 0.03, rim);
      for (let j = 0; j < 3; j++) shrub(fine, at(f, u - 1.45 + j * 0.44, room - 0.32), 0.57, 0.38, rnd);
    }
    box(fine, f, u - len / spans + 0.45, u - 0.44, h - 0.235, h - 0.19, room * 0.41, room * 0.49,
      [251, 211, 160], M.solid, 219);
  }
}

export function numberPlate(S, f, lot, roof, pitch, trim, width) {
  const small = lot.levels === 4, city = lot.paint === 'central';
  const high = city && !small;
  if (lot.paint === 'linen' || lot.paint === 'sapphire' || lot.paint === 'north' ||
    lot.paint === 'mist' && (lot.number === '84' || lot.number === '86')) {
    const yellow = lot.paint === 'linen';
    box(S, f, -0.84, 0.84, 2.52, 3.36, 0, 0.13, yellow ? [207, 150, 6] : [7, 24, 86]);
    lettering(S, f, lot.number, 2.7, 0.16, 0.5, yellow ? dark : white, true);
    if (lot.paint !== 'sapphire') return;
  }
  const h = Math.min(small ? 0.82 : high ? 1.28 : 2.42, (width - 1.2) / (lot.number.length * 0.91));
  const y = small ? roof - 2.1 * pitch : high ? 7.8 : roof - 3.3 * pitch;
  if (small || high) {
    const w = (lot.number.length * 0.44 + 0.38) * h;
    box(S, f, -w, w, y - 0.25, y + h + 0.25, 0, 0.13, city ? dark : cool);
    lettering(S, f, lot.number, y, 0.16, h, city ? brass : white, true);
  } else if (lot.levels >= 10 && lot.paint !== 'horizon') {
    const ink = lot.paint === 'palm' ? white : lot.paint === 'ruby' ? [126, 21, 13] : [21, 67, 80];
    for (let j = 0; j < lot.number.length; j++) lettering(S, f, lot.number[j], y - j * h * 1.18, lot.paint === 'palm' ? 0.36 : 0.08, h, ink, true);
  } else lettering(S, f, lot.number, y, 0.08, h, trim, true);
}

const galleryBands = lot => lot.paint === 'ruby' || lot.paint === 'green' || lot.paint === 'spring' || lot.paint === 'amber';

// Short protrusions along the gallery side are stair cores. The pair
// of flanking returns distinguishes them from windows set into a recess.
export function stairCore(S, fine, lot, edge, ring, roof, light) {
  const { f, len, i } = edge;
  if (lot.levels !== 12 || !galleryBands(lot) || len < 2 || len > 5.6) return false;
  const back = ([x, z]) => (f.x - x) * f.dx + (f.z - z) * f.dz;
  if (Math.min(back(ring[(i + ring.length - 1) % ring.length]), back(ring[(i + 2) % ring.length])) < 3) return false;
  const { wall, shade, trim } = estates[lot.paint], w = len * 0.5 - 0.05;
  const top = roof + (len >= 4 ? 3.58 : 2.86);
  box(S, f, -w, w, roof - 0.13, top - 1.2, -2.78, 0.06, wall);
  box(S, f, -w - 0.08, w + 0.08, top - 1.2, top, -2.83, 0.1, trim);
  box(S, f, -w - 0.16, w + 0.16, top, top + 0.2, -2.91, 0.19, wall);
  box(S, f, -w * 0.53, w * 0.53, top - 0.81, top - 0.39, 0.09, 0.14, dark, M.grille);
  // The wide lift tower on the south side of 737 has its own red number.
  if (lot.paint === 'ruby' && len >= 4 && f.dz > 0.9) {
    for (let j = 0; j < lot.number.length; j++)
      lettering(S, f, lot.number[j], roof - 6.75 - j * 2.65, 0.19, 1.87, trim, true);
  }
  if (!light) {
    box(fine, f, -w, -w + 0.12, 0, roof, 0.04, 0.18, shade);
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - 2.93 * j;
      box(fine, f, -w, w, y, y + 0.08, 0.01, 0.07, shade, [M.solid]);
    }
  }
  return true;
}

// Gangsa Road's repainted galleries have triangular colour blocks on
// the parapets. Keep the openings and the rendered rail above them clear.
const panels = [[232, 167, 9], [6, 124, 94], [193, 23, 13], [7, 81, 155]];
function galleryPaint(S, f, bays, len, lot, roof, pitch) {
  const normal = [f.dx, 0, f.dz], number = parseInt(lot.number, 10);
  const width = len / bays, count = Math.max(1, Math.floor(bays / 4));
  for (let j = 1; j < lot.levels; j++) {
    if (j % 5 === 0) continue;
    const y = roof - pitch * j, start = j % 5 < 3 ? 0 : bays - count;
    for (let b = start; b < start + count; b++) {
      const u = -len / 2 + width * b, k = (number + j + b) % 4;
      const p = (t, dy) => up(at(f, u + t * width, 0.055), y + dy);
      const a = p(0.055, 0.14), c = p(0.945, 0.8);
      face(S, [a, p(0.945, 0.14), c], normal, panels[k], M.solid);
      face(S, [c, p(0.055, 0.8), a], normal, panels[(k + 1) % 4], M.solid);
    }
  }
}

// The high bands and full-height strips on the older slabs.
export function accent(S, lot, f, len, roof, pitch, gable, open, palette, bays) {
  const { wall, trim, shade } = palette, half = len * 0.5;
  if (lot.district) {
    // A coloured return or a run of spandrels, leaving the gallery open.
    // Keep the glass and every floor boundary on the main shell.
    if (len < 4) return;
    if (gable) {
      const band = Math.min(1.15, len * 0.19);
      box(S, f, -half + 0.09, -half + band, 0, roof + 0.78, 0.01, 0.33, trim);
      box(S, f, half - band, half - 0.09, 0, roof + 0.78, 0.01, 0.33, trim);
    } else if (len > 6.5) {
      box(S, f, -half, half, roof - 0.17, roof + 0.22, 0, 0.37, trim, lip);
      if (lot.paint === 'prism' && open) {
        galleryPaint(S, f, bays, len, lot, roof, pitch);
      } else if (open || lot.paint === 'reed' || lot.paint === 'harbour') {
        const color = lot.paint === 'reed' ? wall : trim;
        const spacing = lot.levels > 20 ? 4 : 3;
        for (let j = spacing; j < lot.levels; j += spacing) {
          const y = roof - pitch * j;
          box(S, f, -half, half, y - 0.16, y + 0.27, 0.02, 0.34, color, lip);
        }
      } else if (lot.year >= 1990 && bays >= 3) {
        const u = Math.floor(bays / 2) * len / bays - half;
        box(S, f, u - 0.3, u + 0.3, 0, roof + 0.2, 0.04, 0.47, trim);
      }
    }
    return;
  }
  // Twin louvred screens between the white piers above the 84 plaque.
  if (lot.paint === 'mist' && lot.number === '84' && gable) {
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - pitch * j;
      for (const edge of [-half + 1, 0.22])
        box(S, f, edge, edge + half - 1.22, y + 0.16, y + pitch - 0.16, 0.02, 0.16, shade, M.grille);
    }
  }
  // On 86 the vermilion stripes stop above the open white columns.
  // Align each pier to a window joint, including the returns of the wings.
  if (lot.paint === 'mist' && lot.number === '86' && !gable && bays >= 2) {
    const lobby = roof - (lot.levels - 1) * pitch;
    for (let i = 1; i < bays; i += 2) {
      const u = i * len / bays - half;
      box(S, f, u - 0.23, u + 0.23, 0, roof, 0, 0.33, wall);
      box(S, f, u - 0.14, u + 0.14, lobby, roof - 0.37, 0.33, 0.36, [118, 22, 14], [M.solid]);
    }
  }
  // Sapphire has cool white piers with mint panels and blue lintels.
  // Follow the window grid so the two finishes never cover a pane.
  if (lot.paint === 'sapphire' && !gable && !open && bays >= 2) {
    const step = len / bays;
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - pitch * j;
      for (let k = 0; k < bays; k++) {
        const u = k * step - half, mint = k % 3 === 1;
        box(S, f, u + 0.22, u + step - 0.22, y + 0.02, y + 0.53, 0.01, 0.13,
          mint ? palette.bay : trim, [M.solid]);
      }
    }
  }
  if (lot.paint === 'lagoon' && len > 5.5 && !gable) {
    const w = Math.min(3.5, len * 0.65);
    for (const j of [2, 5, 7, 8, 10]) {
      const y = roof - pitch * j;
      const u = j % 2 ? -half + 0.31 : half - 0.31 - w;
      box(S, f, u, u + w, y + 0.14, y + 0.61, 0.04, 0.15, j % 3 ? trim : [219, 176, 39], [M.solid]);
    }
  }
  if (lot.paint === 'palm' && gable) {
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - pitch * j;
      box(S, f, -half + 0.035, half - 0.035, y, y + 0.105, 0.02, 0.34, wall, lip);
    }
  }
  if (lot.paint === 'ivory' && len > 11) {
    // One line of colour through a predominantly white elevation.
    const u = len * 0.18;
    box(S, f, u, u + 0.47, 4.05, roof, 0.01, 0.25, trim, lip);
    if (lot.levels > 20) box(S, f, -half, half, 6.84, 7.32, 0, 0.33, trim, lip);
  }
  if (lot.paint === 'amber' && lot.levels === 4 && len >= 5) {
    const band = open ? [174, 35, 28] : [211, 101, 15];
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - pitch * j;
      box(S, f, -half, half, y + 0.08, y + 0.76, 0.04, 0.15, band, lip);
    }
  } else if (lot.paint === 'amber' && open && len > 8) {
    for (let j = 1; j < lot.levels; j++) {
      const y = roof - pitch * j;
      box(S, f, -half + 0.05, Math.min(half, 8.2 - half), y + 0.15, y + 0.81,
        0.03, 0.21, [shade, trim, [194, 62, 9]][j % 3], lip);
    }
  } else if (galleryBands(lot)) {
    if (gable) {
      box(S, f, -half + 0.24, half - 0.24, roof - 1.45, roof + 1.8, 0.02, 0.32, trim, M.panel);
      box(S, f, -half, half, roof + 1.8, roof + 2.09, -0.48, 0.51, wall);
    } else if (open && len >= 8) {
      for (const row of [1, 2]) {
        const y = roof - pitch * row;
        box(S, f, -half, half, y + 0.13, y + 0.79, 0.04, 0.28, trim, lip);
      }
    }
  }
  if (lot.paint === 'orchid' && gable) {
    box(S, f, -half + 0.83, -half + 1.7, 0, roof + 0.85, 0.03, 0.16, palette.bay);
  }
  if (lot.paint === 'central' && lot.levels > 4 && len >= 7) {
    for (const u of [0.31 - half, half - 0.31]) box(S, f, u - 0.16, u + 0.16, 0, roof, 0.24, 0.47, trim);
  }
  if (lot.paint === 'horizon' && len > 5) {
    const u = half - 0.35;
    box(S, f, u - 0.26, u + 0.26, 0, roof + 1.08, 0.45, 0.73, shade, M.panel);
  }
}
