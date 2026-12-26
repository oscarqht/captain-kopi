import { box, face, lid, turned, walls } from '../airport.js';
import { inside, outset } from '../../outline.js';
import { FINISH as M } from '../buonaVistaSite.js';
import { at, distance, edge, lettering, up } from './geometry.js';
import { accent, arcade, estates, numberPlate, stairCore } from './estateDetails.js';

// Wall, painted bays, shaded recesses and roof trim. Linear RGB, as in airport.js.
const paintwork = {
  vista: { wall: [221, 214, 187], bay: [218, 136, 91], shade: [147, 115, 91], trim: [123, 40, 23] },
  court: { wall: [207, 217, 218], bay: [138, 170, 172], shade: [72, 98, 101], trim: [61, 77, 82] },
  brick: { wall: [107, 36, 19], bay: [98, 31, 16], shade: [73, 19, 10], trim: [192, 171, 135] },
};
const cream = [220, 217, 197], asphalt = [82, 84, 80], steel = [59, 69, 72];
const cap = [M.solid, null, null, null, M.solid, M.solid];

// Use the real footprint, including all returns of the H-shaped blocks.
// A long edge makes a useful axis for a lift room, but first check that the
// roof is wide enough under it. The vertex mean can lie outside a block.
function roofRoom(S, fine, pts, edges, height, modern, wall) {
  for (const { f, len } of edges) {
    if (len < 8) break;
    const w = Math.min(5.5, len * 0.31);
    const fits = [-w, 0, w].every(u => [-2, -5, -8].every(v => inside(pts, ...at(f, u, v))));
    if (!fits) continue;
    box(S, f, -w, w, height, height + 3, -8, -2, wall);
    box(S, f, -w - 0.24, w + 0.24, height + 3, height + 3.32, -8.24, -1.76, steel);
    box(fine, f, -w + 0.5, w - 0.5, height + 0.65, height + 2.5, -2, -1.94, steel, M.grille);
    if (modern) {
      for (const u of [-1, 1]) box(fine, f, u * 1.5 - 1, u * 1.5 + 1, height + 3.32, height + 3.84, -6, -4, steel, M.grille);
    }
    return;
  }
}

export function housing(S, fine, lot, light, { shadeDepth }) {
  const { year, levels, paint, number } = lot, pts = turned(lot.pts);
  const estate = estates[paint], shopRow = estate && levels === 4;
  const { wall, bay, shade, trim } = estate || paintwork[paint];
  const modern = year >= 2000, brick = paint === 'brick';
  const lobby = brick || shopRow ? 4.3 : modern ? 4.45 : 4.05;
  const pitch = brick || shopRow ? 3.15 : modern ? 2.95 : 2.93, roof = lobby + pitch * (levels - 1);
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    return { a, b, len: distance(a, b), f: edge(a, b), i };
  }).sort((a, b) => b.len - a.len);
  // Prefer a long, unbroken side for the common gallery. Put the block number
  // on a short return and keep the opposite facade for the living rooms.
  const axis = edges[0].f;
  const across = f => axis.dx * f.dx + axis.dz * f.dz;
  const end = edges.find(e => Math.abs(across(e.f)) < 0.34 && e.len > 5 && e.len < 18) ||
    (estate && edges.find(e => Math.abs(across(e.f)) < 0.65 && e.len > 4.5));
  const gallery = modern ? edges.find(e => e.len < 15 && e.len > 6 && e !== end) : edges[0];
  const seed = (parseInt(number) * 7 + year) % 154;
  for (const side of edges) {
    const { a, b, len, f, i } = side;
    if (len < 0.1) continue;
    // The numbered return at 86 carries windows right across the upper floors.
    const plaque = end?.i === i && paint === 'mist' && number === '86';
    const half = len / 2, gable = end?.i === i && !plaque, main = edges[0].i === i;
    const stair = estate && !gable && stairCore(S, fine, lot, side, pts, roof, light);
    const shop = lot.commercial && len > 5 && (shopRow || main || len >= 13 && across(f) > 0.85);
    const room = shop ? shadeDepth(f, -half, half, shopRow ? 2.45 : 1.8) : brick ? shadeDepth(f, -half, half, 1.2) : 1.2;
    const open = gallery?.i === i || (!gable && !main && len > 6 &&
      (len < 11 && across(f) > 0.62 || estate && !modern && across(f) > 0.9));
    const bays = Math.max(1, Math.round(len / (open ? 3.1 : modern ? 4.1 : 3.55)));
    const facade = (lo, hi, color, finish, u = len, v = hi - lo, glow = 0) =>
      face(S, [up(b, lo), up(a, lo), up(a, hi), up(b, hi)], [f.dx, 0, f.dz], color, finish,
        [[0, 0], [u, 0], [u, v], [0, v]], glow, seed + i);
    if (shop) {
      facade(0, lobby, wall, M.stall, Math.max(1, Math.round(len / 5.8)));
      arcade(S, fine, lot, f, len, room, light, wall);
    } else if (brick && len > 4.5) {
      facade(0, lobby, [15, 36, 39], M.shop, len, 4.65, 165);
      if (room > 0.3) box(S, f, -half, half, lobby - 0.22, lobby, -0.03, room, trim, cap);
    } else if (estate && len > 4) {
      facade(0, lobby, wall, M.deck, Math.round(len / 4.5), lobby);
    } else facade(0, lobby, shade, len > 4 ? M.vent : M.solid);

    if (plaque) {
      box(S, f, -0.98, 0.98, 0, lobby, 0, 0.08, wall);
      numberPlate(S, f, lot, roof, pitch, trim, len);
    }
    if (estate && !stair) accent(S, lot, f, len, roof, pitch, gable, open, estate, bays);
    if (stair) {
      facade(lobby, roof, wall, M.solid);
      continue;
    }
    if (gable || (len < 2.9 && !open)) {
      const panel = paint === 'palm' ? bay : gable || i % 4 ? wall : shade;
      facade(lobby, roof, panel, brick ? M.brickwork : M.panel);
      if (gable) {
        if (!brick) {
          for (const u of [-half + 0.46, half - 0.46]) {
            box(S, f, u - 0.36, u + 0.36, lobby, roof, -0.04, 0.28, bay);
            if (!light) box(fine, f, u - 0.1, u + 0.1, 0, roof, 0.29, 0.49, shade);
          }
        }
        if (estate) {
          numberPlate(S, f, lot, roof, pitch, trim, len);
          continue;
        }
        const h = Math.min(3.45, (len - 1) / (String(number).length * 0.89), brick ? 1.23 : 4);
        const y = brick ? roof - 2.65 : roof - 2.75 * pitch;
        if (brick) box(S, f, -2, 2, y - 0.42, y + h + 0.4, 0, 0.11, [9, 15, 26]);
        lettering(S, f, String(number), y, brick ? 0.14 : 0.1, h, brick ? [247, 160, 8] : trim, true);
      }
      continue;
    }
    const pale = paint === 'sapphire' || open && (year < 1980 || paint === 'amber');
    const color = estate ? (pale ? wall : len < 4.5 ? shade : bay) :
      open ? wall : (modern || brick || i % 3 ? bay : wall);
    const finish = estate ? (open ? M.veranda : M.home) :
      brick ? (open ? M.gallery : M.walkup) : (open ? M.corridor : M.flats);
    facade(lobby, roof, color, finish, bays, levels - 1);
    if (len < 5) continue;
    const count = brick || open ? 1 : Math.max(1, Math.round(len / (modern ? 7.8 : 10.5)));
    for (let j = 0; j <= count; j++) {
      const u = (j / count - 0.5) * (len - 0.38);
      box(S, f, u - 0.18, u + 0.18, 0, roof + 0.3, -0.08, modern ? 0.42 : 0.23, brick ? trim : wall);
    }
    // Reinforce the bands at close range only. Windows remain on the base shell.
    if (len >= 8 && room > 0.3 && (!light || main || open)) {
      for (let k = 0; k < levels - 1; k++) {
        const y = lobby + pitch * k + (open ? 0 : 0.54);
        box(fine, f, -half + 0.12, half - 0.12, y, y + 0.13, 0, Math.min(room, open ? 0.62 : 0.44), brick ? trim : cream, cap);
      }
      if (modern) {
        for (const u of [-half + 0.6, half - 0.6])
          box(fine, f, u - 0.08, u + 0.08, 0, roof, 0.13, 0.4, steel);
      }
    }
    if (main && !shop) {
      box(S, f, -3.1, 3.1, 0, lobby - 0.3, 0, 0.35, [13, 22, 25], M.shop, 84);
      const depth = Math.max(0.41, shadeDepth(f, -3.5, 3.5, 2.15));
      box(S, f, -3.5, 3.5, lobby - 0.73, lobby - 0.24, 0.34, depth, brick ? shade : trim);
      if (depth > 1) for (const side of [-2.94, 2.94])
        box(fine, f, side - 0.14, side + 0.14, 0, lobby - 0.73, depth - 0.47, depth - 0.19, wall);
      lettering(fine, f, String(number), lobby - 0.68, depth + 0.02, 0.37, cream, true);
    }
  }
  lid(S, pts, roof, true, asphalt, M.stone);
  walls(S, pts, roof, roof + 0.86, wall, brick ? M.brickwork : M.solid);
  walls(S, [...pts].reverse(), roof, roof + 0.86, shade, M.solid);
  if (modern) {
    // A raised, slatted crown on the taller, more recent blocks.
    for (const { f, len } of edges.slice(0, 2)) {
      box(S, f, -len / 2, len / 2, roof + 0.86, roof + 2.76, -0.12, 0.19, trim, M.grille);
      box(S, f, -len / 2, len / 2, roof + 2.76, roof + 3, -0.4, 0.48, wall);
    }
  } else if (estate) {
    walls(S, pts, roof + 0.86, roof + 1.18, trim, M.solid);
    lid(S, pts, roof + 1.18, true, [142, 143, 134], M.stone);
  } else {
    // Triangulate at the precision used by the GPU, including narrow notches.
    const lip = outset(pts, brick ? 0.09 : 0.39).map(p => p.map(Math.fround));
    walls(S, lip, roof + 0.86, roof + 1.21, brick ? shade : trim, M.solid);
    lid(S, lip, roof + 1.21, true, brick ? shade : [141, 65, 42], M.panel);
  }
  if (!brick) roofRoom(S, fine, pts, edges, roof, modern, wall);
  return roof;
}
