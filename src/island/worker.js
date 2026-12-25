import { buffers, facades, raise, random, span, survey, POOL } from './build.js';
import { railway } from './tracks.js';
import { lay } from './roads.js';
import { airfield } from './airport.js';
import { build } from './planes.js';
import { groundHeight } from '../world.js';
import { buildBuonaVista } from './buonaVista.js';

// Fetches a piece of the map and gets it ready to draw, away from the frame loop. The files are made by tools/bake_island.py.
const PLANE = 512, ROAD = 1024, GRID = 512, MINI = 256; // pixels across a sector: its planes, its roads, its height map and its picture on the little map
const VALUE = [88, 170, 205, 236, 255, 45]; // how dark each kind of line is painted: path, service road, taxiway, runway, road, and the strip along the railway, too faint to show. As in tools/island/pack.py
const SLOW = 30000; // milliseconds after which a request is given up, to be asked again
let X0, Z0, SIZE, GUTTER, SPAN, CELL, colours; const going = new Map();

const fetched = async (url, signal) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); };
const inflate = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
const read = async (url, signal) => JSON.parse(new TextDecoder().decode(await inflate(await fetched(url, signal))));
/** A file's two halves: a picture and a body. Some servers answer a wrong address with a page, so look before use. */
const open = async (url, signal) => { const b = await fetched(url, signal), d = new DataView(b); if (b.byteLength < 12 || d.getUint32(0) !== 0x4b534731) throw new Error('not a piece of the map'); const p = d.getUint32(4, true); return [new Uint8Array(b, 12, p), await inflate(new Uint8Array(b, 12 + p, d.getUint32(8, true)))]; };

/** vectors() of tools/island/pack.py, read back. */
function parse(buf, cx, cz) {
  const d = new DataView(buf), [ns, ng, nl, nd, nt] = [0, 4, 8, 12, 16].map((o) => d.getUint32(o, true)); let o = 20;
  const bytes = (n) => { const a = new Uint8Array(buf, o, n); o += n; return a; }, words = (T, n) => { const a = new T(buf, o, n); o += n * 2; return a; };
  const rings = (len) => { let sum = 0; for (const l of len) sum += l; const X = words(Int16Array, sum), Z = words(Int16Array, sum), out = []; let k = 0; for (const l of len) { const p = new Array(l); let x = 0, z = 0; for (let i = 0; i < l; i++, k++) { x += X[k]; z += Z[k]; p[i] = [cx + x / 2, cz + z / 2]; } out.push(p); } return out; };
  const solids = (n) => { const len = bytes(n), kind = bytes(n), h = words(Uint16Array, n * 2); return rings(len).map((pts, i) => ({ pts, type: kind[i], h: h[i * 2] / 10, mh: h[i * 2 + 1] / 10 })); };
  const near = solids(ns), ghosts = solids(ng), lw = bytes(nl), lv = bytes(nl), ll = words(Uint16Array, nl), lines = rings(ll).map((pts, i) => ({ pts, w: lw[i] / 4, v: lv[i] }));
  const dw = bytes(nd); o += nd & 1; const dh = words(Uint16Array, nd * 4), dl = []; for (let i = 0; i < nd; i++) dl.push(dh[i * 4]); const decks = rings(dl).map((pts, i) => ({ pts, w: dw[i] / 4, rise: [dh[i * 4 + 1] / 10, dh[i * 4 + 2] / 10, dh[i * 4 + 3] / 10] }));
  const col = () => bytes(nt), kind = col(), speed = col(), lanes = col(), sig = [col(), col()], stop = [col(), col()], deep = col(), count = words(Uint16Array, nt); let m = 0; for (const c of count) m += c; const X = words(Int16Array, m), Z = words(Int16Array, m);
  return { near, ghosts, lines, decks, streets: { n: nt, kind, speed, lanes, sig, stop, deep, count, X, Z, H: bytes(m) } };
}

/** Four grey planes on one page become the four channels of one picture: shade, green, shore, bare earth. */
async function planes(picture) {
  const b = await createImageBitmap(new Blob([picture], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(PLANE * 2, PLANE * 2), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0); b.close(); const d = g.getImageData(0, 0, PLANE * 2, PLANE * 2).data, out = new Uint8Array(PLANE * PLANE * 4), W = PLANE * 8;
  for (let y = 0, i = 0; y < PLANE; y++) { let green = y * W, shade = (y + PLANE) * W; for (let x = 0; x < PLANE; x++, i += 4, green += 4, shade += 4) { out[i] = d[shade]; out[i + 1] = d[green]; out[i + 2] = d[green + PLANE * 4]; out[i + 3] = d[shade + PLANE * 4]; } } return out;
}
function paint(lines, x0, z0) {
  const c = new OffscreenCanvas(ROAD, ROAD), g = c.getContext('2d', { willReadFrequently: true }), s = ROAD / SPAN; g.fillStyle = '#000'; g.fillRect(0, 0, ROAD, ROAD); g.lineJoin = 'round'; let style = '';
  for (const { pts, w, v } of lines) { const now = `${w},${v}`; if (now !== style) { if (style) g.stroke(); style = now; g.beginPath(); g.lineCap = v === 3 ? 'butt' : 'round'; g.lineWidth = Math.max(1.5, w * s); g.strokeStyle = `rgb(${VALUE[v]},${VALUE[v]},${VALUE[v]})`; } g.moveTo((pts[0][0] - x0) * s, (pts[0][1] - z0) * s); for (let i = 1; i < pts.length; i++) g.lineTo((pts[i][0] - x0) * s, (pts[i][1] - z0) * s); }
  if (style) g.stroke(); const d = g.getImageData(0, 0, ROAD, ROAD).data, out = new Uint8Array(ROAD * ROAD); for (let i = 0; i < out.length; i++) out[i] = d[i * 4]; return out;
}
/** Roof heights in decimetres above the sea, on a five metre grid: what the plane can fly into. */
function heights(all, x, z) {
  const out = new Uint16Array(GRID * GRID), s = SIZE / GRID;
  for (const { pts, type, h } of all) {
    if (type === POOL) continue; let cx = 0, cz = 0, lo = Infinity, hi = -Infinity; for (const p of pts) { cx += p[0]; cz += p[1]; lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } const y = Math.min(65535, Math.round((groundHeight(cx / pts.length, cz / pts.length) + h) * 10));
    for (let r = Math.max(0, Math.ceil((lo - z) / s - 0.5)); r < GRID && z + (r + 0.5) * s <= hi; r++) {
      const at = z + (r + 0.5) * s, X = []; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (a[1] > at !== b[1] > at) X.push(((b[0] - a[0]) * (at - a[1])) / (b[1] - a[1]) + a[0]); } X.sort((a, b) => a - b);
      for (let i = 0; i + 1 < X.length; i += 2) for (let c = Math.max(0, Math.ceil((X[i] - x) / s - 0.5)); c < GRID && x + (c + 0.5) * s <= X[i + 1]; c++) if (y > out[r * GRID + c]) out[r * GRID + c] = y;
    }
  } return out;
}
const MINIS = [[23, 80, 120], [255, 244, 214], [122, 160, 92], [214, 200, 170]]; // water, road, green, built up: the colours of the little map
function mini(kind, road) {
  const d = new Uint8ClampedArray(MINI * MINI * 4), step = SIZE / MINI, k = PLANE / SPAN, m = ROAD / SPAN;
  for (let r = 0, i = 0; r < MINI; r++) for (let c = 0; c < MINI; c++, i += 4) { const u = c * step + GUTTER, v = r * step + GUTTER, p = (((v + step / 2) * k | 0) * PLANE + ((u + step / 2) * k | 0)) * 4, a = (v * m | 0) * ROAD + (u * m | 0); let s = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s += road[a + y * ROAD + x]; const col = MINIS[kind[p + 2] <= 128 ? 0 : s > 1500 ? 1 : kind[p + 1] > 60 ? 2 : 3]; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
  return createImageBitmap(new ImageData(d, MINI, MINI));
}

/** Trees and street lamps. The map has the woods, parks and roads; where each one stands is up to us, but always the same. */
function dress(x, z, kind, road, top, lines, all, rnd, most) {
  const k = PLANE / SPAN, m = ROAD / SPAN, plot = (px, pz) => { const u = px - x, v = pz - z; if (u < 0 || v < 0 || u >= SIZE || v >= SIZE) return -1; const i = (((v + GUTTER) * k | 0) * PLANE + ((u + GUTTER) * k | 0)) * 4; return kind[i + 2] < 136 || top[(v / SIZE * GRID | 0) * GRID + (u / SIZE * GRID | 0)] || road[((v + GUTTER) * m | 0) * ROAD + ((u + GUTTER) * m | 0)] > 40 ? -1 : i; };
  const at = [], tree = (px, pz, s) => { const i = plot(px, pz); if (i < 0) return; const coast = kind[i + 2] < 176; at.push(px, pz, s, rnd() < (coast ? 0.6 : 0.05) ? 1 : 0); }, P = [], C = [];
  const lamp = (px, pz, y, c, b) => { P.push(px, groundHeight(px, pz) + y, pz); C.push(...c, b); };
  for (const { pts, w, v } of lines) {
    if (v !== 4 || w < 6) continue; let gap = 8 + rnd() * 10, post = 20 + rnd() * 20;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      for (; gap < l; gap += 13 + rnd() * 11) for (const s of [-1, 1]) if (rnd() < 0.66) { const o = s * (w / 2 + 3.5 + rnd() * 2.5); tree(a[0] + dx * gap - dz * o, a[1] + dz * gap + dx * o, 0.75 + rnd() * 0.45); } gap -= l;
      for (; post < l; post += 44) { const px = a[0] + dx * post - dz * (w / 2 + 1), pz = a[1] + dz * post + dx * (w / 2 + 1); if (px >= x && pz >= z && px < x + SIZE && pz < z + SIZE) lamp(px, pz, 9, rnd() < 0.75 ? [1, 0.62, 0.28] : [1, 0.9, 0.72], 1.1); } post -= l; }
  }
  const step = 15; for (let v = step / 2; v < SIZE; v += step) for (let u = step / 2; u < SIZE; u += step) { const px = x + u + (rnd() - 0.5) * step, pz = z + v + (rnd() - 0.5) * step, i = plot(px, pz), r = rnd(); if (i < 0) continue; const g = kind[i + 1]; if (g > 150) { if (r < 0.86) tree(px, pz, 1.05 + rnd() * 0.85); } else if (g > 96) { if (r < 0.26) tree(px, pz, 0.8 + rnd() * 0.6); } else if (g > 50 && r < 0.085) tree(px, pz, 0.7 + rnd() * 0.5); }
  for (const b of all) if (b.type !== POOL && rnd() < 0.45) { const t = rnd(); lamp(b.cx + (rnd() - 0.5) * 60, b.cz + (rnd() - 0.5) * 60, 6 + rnd() * 9, t < 0.62 ? [1, 0.66, 0.32] : t < 0.93 ? [1, 0.9, 0.74] : [0.7, 0.88, 1], 0.5 + rnd() * rnd() * 1.8); }
  // too many: thin them out evenly
  const n = at.length / 4, keep = Math.min(1, most / n), W = SIZE / 4, bins = Array.from({ length: 32 }, () => []); for (let i = 0; i < n; i++) if (rnd() < keep) { const o = i * 4; bins[((at[o + 1] - z) / W | 0) * 8 + ((at[o] - x) / W | 0) * 2 + at[o + 3]].push(o); }
  const trees = []; for (let i = 0; i < 16; i++) { const two = [0, 1].map((p) => { const l = bins[i * 2 + p], a = new Float32Array(l.length * 16); l.forEach((o, j) => { const px = at[o], pz = at[o + 1], s = at[o + 2], t = rnd() * 6.2832, w = s * (0.9 + rnd() * 0.25), c = Math.cos(t), d = Math.sin(t), e = j * 16; a[e] = c * w; a[e + 2] = -d * w; a[e + 5] = s * (0.85 + rnd() * 0.4); a[e + 8] = d * s; a[e + 10] = c * s; a[e + 12] = px; a[e + 13] = groundHeight(px, pz) - 0.2; a[e + 14] = pz; a[e + 15] = 1; }); return a; }); if (two[0].length || two[1].length) trees.push({ x: x + ((i % 4) + 0.5) * W, z: z + ((i / 4 | 0) + 0.5) * W, tree: two[0], palm: two[1] }); }
  return { trees, lamps: P.length ? { p: new Float32Array(P), c: new Float32Array(C) } : null };
}

const JOBS = {
  async sector({ url, c, r, most, lots }, signal) {
    const [picture, body] = await open(url, signal), x = X0 + c * SIZE, z = Z0 + r * SIZE, rnd = random(7919 * (r * 97 + c) + 13), { near, ghosts, lines, decks, streets } = parse(await body, x + SIZE / 2, z + SIZE / 2), kind = await planes(picture), road = paint(lines, x - GUTTER, z - GUTTER);
    if (signal.aborted) throw new DOMException('', 'AbortError'); survey(near, 0.02); const top = heights([...near, ...ghosts], x, z), quarter = [0, 1, 2, 3].map(facades); raise(near, (px, pz) => quarter[(px > x + SIZE / 2 ? 1 : 0) + (pz > z + SIZE / 2 ? 2 : 0)], colours, rnd);
    const walls = quarter.map((q) => q.done()).filter(Boolean), deck = span(decks), { trees, lamps } = dress(x, z, kind, road, top, lines, near, rnd, most), map = await mini(kind, road), shore = new Uint8Array(PLANE * PLANE); for (let i = 0; i < shore.length; i++) shore[i] = kind[i * 4 + 2];
    let pilot;
    if (lots) {
      // These three buildings are drawn by the base city. Only their collision
      // outlines are in this file. Leave the original tree seed undisturbed.
      const originals = lots.map(({ pts }) => ghosts.find(g => g.pts.length === pts.length &&
        pts.every(([x, z]) => g.pts.some(p => p[0] === x && p[1] === z))));
      if (originals.every(Boolean)) {
        pilot = buildBuonaVista(lots, trees);
        top.set(heights([...near, ...ghosts.filter(g => !originals.includes(g))], x, z));
      }
    }
    const extra = pilot ? [...pilot.meshes, ...pilot.patches].flatMap(buffers) : [];
    const drive = lay(streets, x + SIZE / 2, z + SIZE / 2), out = { kind, road, top, shore, walls, deck, trees, lamps, map, drive, pilot, count: near.length }; return [out, [...extra, kind.buffer, road.buffer, top.buffer, shore.buffer, map, ...walls.flatMap(buffers), ...(deck ? buffers(deck) : []), ...trees.flatMap((t) => [t.tree.buffer, t.palm.buffer]), ...(lamps ? buffers(lamps) : []), drive.P.buffer, drive.I.buffer]];
  },
  async cell({ url, c, r }, signal) {
    const [, body] = await open(url, signal), S = SIZE * CELL, x = X0 + c * S, z = Z0 + r * S, { near } = parse(await body, x + S / 2, z + S / 2), parts = Array.from({ length: 16 }, facades); survey(near, 0.01);
    raise(near, (px, pz) => parts[Math.min(3, Math.max(0, (px - x) / SIZE | 0)) + 4 * Math.min(3, Math.max(0, (pz - z) / SIZE | 0))], colours, random(104729 * (r * 31 + c) + 5)); const walls = parts.map((q) => q.done()).filter(Boolean); return [{ walls, count: near.length }, walls.flatMap(buffers)];
  },
  async rail({ url }, signal) { return railway(await read(url, signal), SIZE, colours); },
  async air({ url }, signal) { return airfield(await read(url, signal)); },
  async planes() { const out = build(); return [out, Object.values(out).flat().flatMap(buffers)]; },
};

onmessage = async ({ data: m }) => {
  if (m.do === 'start') { ({ grid: [X0, Z0, SIZE, , , GUTTER], cell: CELL, colours } = m); SPAN = SIZE + 2 * GUTTER; return; }
  if (m.do === 'drop') { going.get(m.id)?.abort(); return; }
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), SLOW), t = performance.now(); going.set(m.id, stop);
  try { const [out, move] = await JOBS[m.do](m, stop.signal); postMessage({ id: m.id, out, ms: performance.now() - t }, move); } catch (e) { postMessage({ id: m.id, error: String(e?.message || e) || 'dropped' }); } finally { clearTimeout(late); going.delete(m.id); }
};
