import { buffers, facades, raise, random, span, survey, POOL } from './build.js';
import { parse } from './vectors.js';
import { GRID, heights } from './roofs.js';
import { baseWalls, buildTile, matchTiles, planTiles } from './scenery/tiles.js';
import { railway } from './tracks.js';
import { lay } from './roads.js';
import { airfield } from './airport.js';
import { build } from './planes.js';
import { finder, grounds } from './changiGround.js';
import { groundHeight } from '../world.js';
import { buildScenery } from './scenery/sector.js';

// Fetches a piece of the map and gets it ready to draw, away from the frame loop. The files are made by tools/bake_island.py.
const PLANE = 512, ROAD = 1024, MINI = 256; // pixels across a sector: planes, roads and the little map
const VALUE = [88, 170, 205, 236, 255, 45]; // how dark each kind of line is painted: path, service road, taxiway, runway, road, and the strip along the railway, too faint to show. As in tools/island/pack.py
const SLOW = 30000; // milliseconds after which a request is given up, to be asked again
let X0, Z0, SIZE, GUTTER, SPAN, CELL, colours; const going = new Map();

const fetched = async (url, signal) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); };
const inflate = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
const read = async (url, signal) => JSON.parse(new TextDecoder().decode(await inflate(await fetched(url, signal))));
/** A file's two halves: a picture and a body. Some servers answer a wrong address with a page, so look before use. */
const open = async (url, signal) => { const b = await fetched(url, signal), d = new DataView(b); if (b.byteLength < 12 || d.getUint32(0) !== 0x4b534731) throw new Error('not a piece of the map'); const p = d.getUint32(4, true); return [new Uint8Array(b, 12, p), await inflate(new Uint8Array(b, 12 + p, d.getUint32(8, true)))]; };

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
  return { trees, plot: (px, pz) => { const i = plot(px, pz); return i < 0 ? -1 : kind[i + 1]; }, lamps: P.length ? { p: new Float32Array(P), c: new Float32Array(C) } : null };
}

const airports = {}; // an airport's file, for the sectors round it
/** The roads and planting of changiGround.js. Its trees join those of the sector. */
function around(air, { x, z, lines, decks, plot, top, trees, lamps, light, seed }) {
  const posts = []; if (lamps) for (let i = 0; i < lamps.p.length; i += 3) if (Math.abs(lamps.p[i + 1] - groundHeight(lamps.p[i], lamps.p[i + 2]) - 9) < 1e-3) posts.push(lamps.p[i], lamps.p[i + 2]);
  const above = finder(decks); for (const t of trees) for (const n of ['tree', 'palm']) { const a = t[n], keep = []; for (let i = 0; i < a.length; i += 16) if (!above(a[i + 12], a[i + 14], -1, -4.5)) keep.push(i); if (keep.length * 16 < a.length) { const b = new Float32Array(keep.length * 16); keep.forEach((i, j) => b.set(a.subarray(i, i + 16), j * 16)); t[n] = b; } } // none may grow through a raised road
  const out = grounds({ air, x, z, size: SIZE, lines, decks, plot, top, posts, light, seed }), more = new Map(), W = SIZE / 4;
  for (let i = 0; i < out.trees.length; i += 4) { const [px, pz, s, palm] = out.trees.slice(i, i + 4), k = Math.floor((pz - z) / W) * 4 + Math.floor((px - x) / W), t = (px * 7.3 + pz * 3.1) % 6.2832, c = Math.cos(t) * s, d = Math.sin(t) * s, set = more.get(k) || more.set(k, [[], []]).get(k); set[palm].push(c, 0, -d, 0, 0, s, 0, 0, d, 0, c, 0, px, groundHeight(px, pz) - 0.2, pz, 1); }
  for (const [k, set] of more) { const cx = x + ((k % 4) + 0.5) * W, cz = z + (Math.floor(k / 4) + 0.5) * W; let t = trees.find((q) => Math.abs(q.x - cx) < 1 && Math.abs(q.z - cz) < 1); if (!t) trees.push((t = { x: cx, z: cz, tree: new Float32Array(0), palm: new Float32Array(0) })); ['tree', 'palm'].forEach((n, j) => { if (!set[j].length) return; const a = new Float32Array(t[n].length + set[j].length); a.set(t[n]); a.set(set[j], t[n].length); t[n] = a; }); }
  return out.cells;
}

// Only resident sectors hold builders. A dropped request id can
// never match the next visit to the same sector.
const builders = new Map();
const JOBS = {
  // Read the 40 m overview once for both the land test and the cockpit map.
  // Keep the full-resolution bitmap untouched for the terrain shader.
  async overview({ whole, w, h }) {
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    g.drawImage(whole, 0, 0, w, h);
    const image = g.getImageData(0, 0, w, h), p = image.data, shore = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < p.length; i += 4, j++) {
      shore[j] = p[i + 2];
      const col = MINIS[shore[j] <= 128 ? 0 : p[i] > 90 ? 1 : p[i + 1] > 60 ? 2 : 3];
      p[i] = col[0]; p[i + 1] = col[1]; p[i + 2] = col[2]; p[i + 3] = 255;
    }
    const map = await createImageBitmap(image);
    return [{ whole, map, shore }, [whole, map, shore.buffer]];
  },
  async tile({ owner, index, key }) {
    const build = builders.get(owner)?.[index];
    if (!build) throw Error('Retired scenery tile');
    const out = buildTile(build, key);
    return [out, [...out.meshes.flatMap(buffers), ...(out.patch ? buffers(out.patch) : [])]];
  },
  async sector({ id, url, c, r, most, lots, walks, light, estate, air }, signal) {
    const [picture, body] = await open(url, signal), x = X0 + c * SIZE, z = Z0 + r * SIZE, rnd = random(7919 * (r * 97 + c) + 13), { near, ghosts, lines, decks, streets } = parse(await body, x + SIZE / 2, z + SIZE / 2), kind = await planes(picture), road = paint(lines, x - GUTTER, z - GUTTER);
    if (signal.aborted) throw new DOMException('', 'AbortError');
    survey(near, 0.02);
    const district = estate && matchTiles(estate.sites, near, ghosts);
    const top = heights([...near, ...ghosts], x, z, SIZE, lots ? null : district);
    const quarter = [0, 1, 2, 3].map(facades);
    const at = (px, pz) => quarter[(px > x + SIZE / 2 ? 1 : 0) + (pz > z + SIZE / 2 ? 2 : 0)];
    const originals = district ? baseWalls(district, near, at, colours, rnd) : [];
    if (!district) raise(near, at, colours, rnd);
    const walls = quarter.map((q) => q.done()).filter(Boolean), deck = span(decks), { trees, lamps, plot } = dress(x, z, kind, road, top, lines, near, rnd, most), map = await mini(kind, road), shore = new Uint8Array(PLANE * PLANE); for (let i = 0; i < shore.length; i++) shore[i] = kind[i * 4 + 2];
    if (signal.aborted) { map.close(); throw new DOMException('', 'AbortError'); }
    walls.push(...originals);
    let scenery, removed;
    if (lots) {
      // Dress the original map first to preserve its tree and traffic seeds.
      // Only discard collision copies whose replacements are ready to draw.
      removed = new Set();
      scenery = buildScenery({ x, z, size: SIZE, lots, walks, near, ghosts, lines, trees, lamps, light }, removed);
      if (removed.size || district)
        top.set(heights([...near, ...ghosts.filter(g => !removed.has(g))], x, z, SIZE, district));
    }
    const extra = scenery ? [...scenery.meshes, ...scenery.patches].flatMap(buffers) : [];
    const field = air ? around(await (airports[air] ||= read(air).catch((e) => { delete airports[air]; throw e; })), { x, z, lines, decks, plot, top, trees, lamps, light, seed: r * 97 + c }) : null; if (field) extra.push(...field.flatMap((q) => [q.works, q.greens, q.marks].filter(Boolean).flatMap(buffers)));
    const drive = lay(streets, x + SIZE / 2, z + SIZE / 2);
    const out = { kind, road, top, shore, walls, deck, trees, lamps, map, drive, scenery, field, count: near.length };
    if (district) {
      const detail = planTiles(district, { x, z, size: SIZE, near, ghosts, lines, trees, lamps, light,
        walks: estate.walks, fill: estate.fill, trim: estate.trim, reservedWalks: walks, removed,
        kind, gutter: GUTTER, traffic: streets });
      out.plan = detail.plan;
      extra.push(out.plan.base.buffer, ...out.plan.tiles.flatMap(buffers));
      builders.set(id, detail.builders);
    }
    return [out, [...extra, kind.buffer, road.buffer, top.buffer, shore.buffer, map, ...walls.flatMap(buffers), ...(deck ? buffers(deck) : []), ...trees.flatMap((t) => [t.tree.buffer, t.palm.buffer]), ...(lamps ? buffers(lamps) : []), drive.P.buffer, drive.I.buffer]];
  },
  async cell({ url, c, r, estate }, signal) {
    const [, body] = await open(url, signal), S = SIZE * CELL, x = X0 + c * S, z = Z0 + r * S, { near } = parse(await body, x + S / 2, z + S / 2), parts = Array.from({ length: 16 }, facades); survey(near, 0.01);
    const at = (px, pz) => parts[Math.min(3, Math.max(0, (px - x) / SIZE | 0)) + 4 * Math.min(3, Math.max(0, (pz - z) / SIZE | 0))];
    const rnd = random(104729 * (r * 31 + c) + 5);
    const originals = estate ? baseWalls(matchTiles(estate.sites, near, [], true), near, at, colours, rnd, true) : [];
    if (!estate) raise(near, at, colours, rnd);
    const walls = parts.map(q => q.done()).filter(Boolean).concat(originals);
    return [{ walls, count: near.length }, walls.flatMap(buffers)];
  },
  async rail({ url }, signal) { return railway(await read(url, signal), SIZE, colours); },
  async air({ url, light }, signal) { return airfield(await read(url, signal), { lite: light }); },
  async planes() { const out = build(); return [out, Object.values(out).flat().flatMap(buffers)]; },
};

onmessage = async ({ data: m }) => {
  if (m.do === 'start') { ({ grid: [X0, Z0, SIZE, , , GUTTER], cell: CELL, colours } = m); SPAN = SIZE + 2 * GUTTER; return; }
  if (m.do === 'drop') { going.get(m.id)?.abort(); builders.delete(m.id); return; }
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), SLOW), t = performance.now(); going.set(m.id, stop);
  try { const [out, move] = await JOBS[m.do](m, stop.signal); postMessage({ id: m.id, out, ms: performance.now() - t }, move); } catch (e) { builders.delete(m.id); postMessage({ id: m.id, error: String(e?.message || e) || 'dropped' }); } finally { clearTimeout(late); going.delete(m.id); }
};
