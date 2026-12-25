import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { survey } from '../../src/island/build.js';
import { parse } from '../../src/island/vectors.js';
import { buildScenery } from '../../src/island/scenery/sector.js';
import { locateScenery, sectorWalks } from '../../src/island/scenery/sites.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url));
const [x0, z0, size] = JSON.parse(read('public/island/index.json')).grid;

// Preserve city.js ordering, including buildings hidden inside other footprints.
function buildings() {
  const b = read('src/data/buildings.bin');
  let offset = 4;
  const list = Array.from({ length: b.readUInt32LE(0) }, () => {
    const count = b[offset], type = b[offset + 1];
    const h = b.readUInt16LE(offset + 2) / 10, mh = b.readUInt16LE(offset + 4) / 10;
    offset += 6;
    const pts = Array.from({ length: count }, () => {
      offset += 4;
      return [b.readInt16LE(offset - 4) / 2, b.readInt16LE(offset - 2) / 2];
    });
    return { pts, type, h, mh };
  });
  return survey(list, 0);
}
export const lots = locateScenery(buildings());

export function input(c) {
  const x = x0 + c * size, z = z0 + 7 * size;
  const body = read('public/island/s/0' + c + '_07.bin');
  const bin = inflateRawSync(body.subarray(12 + body.readUInt32LE(4)));
  const data = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const { near, ghosts, lines } = parse(data, x + size / 2, z + size / 2);
  survey(near, 0.02);
  const home = lots.filter(({ at: [u, v] }) => u >= x && u < x + size && v >= z && v < z + size);
  return { x, z, size, near, ghosts, lines, lots: home, walks: sectorWalks(x, z, size) };
}

export function scenery(data, light = false) {
  const removed = new Set(), trees = [];
  return { ...buildScenery({ ...data, light, trees }, removed), removed, trees };
}
