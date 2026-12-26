import { groundHeight } from '../world.js';
import { POOL } from './build.js';

export const GRID = 512;

// The sector's original 5 m scan conversion. Record contributions separately
// only for replaceable blocks. A cell can contain other buildings as well.
export function heights(all, x, z, size, district) {
  const out = new Uint16Array(GRID * GRID), s = size / GRID;
  for (const b of all) {
    const { pts, type, h } = b;
    if (type === POOL) continue;
    const tile = district?.owners.get(b);
    let cx = 0, cz = 0, lo = Infinity, hi = -Infinity;
    for (const p of pts) {
      cx += p[0]; cz += p[1]; lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]);
    }
    const y = Math.min(65535, Math.round((groundHeight(cx / pts.length, cz / pts.length) + h) * 10));
    for (let r = Math.max(0, Math.ceil((lo - z) / s - 0.5)); r < GRID && z + (r + 0.5) * s <= hi; r++) {
      const at = z + (r + 0.5) * s, X = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if (a[1] > at !== b[1] > at) X.push(((b[0] - a[0]) * (at - a[1])) / (b[1] - a[1]) + a[0]);
      }
      X.sort((a, b) => a - b);
      for (let i = 0; i + 1 < X.length; i += 2) {
        for (let c = Math.max(0, Math.ceil((X[i] - x) / s - 0.5)); c < GRID && x + (c + 0.5) * s <= X[i + 1]; c++) {
          const k = r * GRID + c;
          if (tile) tile.original.push(k, y);
          else if (y > out[k]) out[k] = y;
        }
      }
    }
  }
  if (district) {
    const base = [];
    for (const tile of district.tiles) {
      const a = tile.original = new Uint32Array(tile.original);
      for (let i = 0; i < a.length; i += 2) base.push(a[i], out[a[i]]);
    }
    district.base = new Uint32Array(base);
    restoreRoofs(out, district);
  }
  return out;
}

// Restore just the affected cells, then overlay each original still on screen.
// Detailed meshes have their own one-metre collision patches.
export function restoreRoofs(roofs, { base, tiles }, active = true) {
  for (let i = 0; i < base.length; i += 2) roofs[base[i]] = base[i + 1];
  for (const { original, meshes } of tiles) {
    if (!original || active && meshes) continue;
    for (let i = 0; i < original.length; i += 2) {
      const k = original[i];
      if (roofs[k] < original[i + 1]) roofs[k] = original[i + 1];
    }
  }
}
