import { buildScenery } from '../../src/island/scenery/sector.js';
import { locateScenery, sectorWalks } from '../../src/island/scenery/sites.js';
import { buildings, piece } from './map.js';

export const lots = locateScenery(buildings());

export function input(c) {
  const { x, z, size, near, ghosts, lines } = piece(c, 7);
  const home = lots.filter(({ at: [u, v] }) => u >= x && u < x + size && v >= z && v < z + size);
  return { x, z, size, near, ghosts, lines, lots: home, walks: sectorWalks(x, z, size) };
}

export function scenery(data, light = false) {
  const removed = new Set(), trees = [];
  return { ...buildScenery({ ...data, light, trees }, removed), removed, trees };
}
