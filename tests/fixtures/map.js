import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { survey } from '../../src/island/build.js';
import { parse } from '../../src/island/vectors.js';

export const read = path => readFileSync(new URL('../../' + path, import.meta.url));
export const index = JSON.parse(read('public/island/index.json'));

// Preserve city.js ordering, including buildings hidden inside other footprints.
export function buildings() {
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

export function piece(c, r, far = false) {
  const [x0, z0, width] = index.grid, size = width * (far ? index.cell : 1);
  const x = x0 + c * size, z = z0 + r * size;
  const pad = n => String(n).padStart(2, '0');
  const key = far ? 'far/' + c + '_' + r : 's/' + pad(c) + '_' + pad(r);
  const body = read('public/island/' + key + '.bin');
  const bin = inflateRawSync(body.subarray(12 + body.readUInt32LE(4)));
  const data = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const { near, ghosts, lines, streets } = parse(data, x + size / 2, z + size / 2);
  survey(near, far ? 0.01 : 0.02);
  return { x, z, size, near, ghosts, lines, traffic: streets };
}
