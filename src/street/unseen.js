import * as THREE from 'three';
import { CORE, field } from '../world.js';

const RAYS = 720, RINGS = [60, 90, 135, 200, 300, 450, 680, 1020, 1540], SECTORS = 48, CELL = 25, NEAR = 56, FAINT = [2200, 0.013]; // FAINT: beyond this many metres, a rise of less than this is a few pixels of haze

/**
 * The towers hide most of the island from these streets. Look outward from every place somebody can stand, note how high the skyline
 * is in each direction, and remember which parts of the far city rise above it from there. places: [x, z, eye height]. keep: [x, z, radius],
 * where nothing is ever left out. look(x, z) then draws only what can be seen from about there; look(null) draws everything.
 */
export function createOutlook(roots, places, keep) {
  const { G, gw, gh, height } = field, X0 = CORE.x, Z0 = CORE.z, span = 1700, cx0 = Math.floor((keep[0] - span - X0) / G), cz0 = Math.floor((keep[1] - span - Z0) / G), n = Math.ceil((span * 2) / G), cover = new Float32Array(n * n), K = RINGS.length, N = places.length;
  // a cell only counts as cover if its neighbours stand as tall, so nothing glimpsed past a corner is lost
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const x = cx0 + c, y = cz0 + r; if (x < 1 || y < 1 || x >= gw - 1 || y >= gh - 1) continue; let m = height[y * gw + x]; for (let j = -1; j < 2 && m > 0; j++) for (let i = -1; i < 2; i++) m = Math.min(m, height[(y + j) * gw + x + i]); cover[r * n + c] = m; }
  const sky = new Float32Array(N * RAYS * K); places.forEach(([x, z, eye], p) => { for (let a = 0; a < RAYS; a++) { const dx = Math.cos((a / RAYS) * Math.PI * 2), dz = Math.sin((a / RAYS) * Math.PI * 2); let top = -1, k = 0; for (let t = 8; k < K; t += Math.max(4, t * 0.022)) { while (k < K && t > RINGS[k]) sky[(p * RAYS + a) * K + k++] = top; const c = Math.floor((x + dx * t - X0) / G) - cx0, r = Math.floor((z + dz * t - Z0) / G) - cz0; if (c < 0 || r < 0 || c >= n || r >= n) continue; const h = cover[r * n + c]; if (h > eye) top = Math.max(top, (h - eye) / t); } } });
  const least = new Float32Array(N * SECTORS * K).fill(1e9), wide = RAYS / SECTORS; for (let p = 0; p < N; p++) for (let a = 0; a < RAYS; a++) for (let k = 0; k < K; k++) { const i = (p * SECTORS + Math.floor(a / wide)) * K + k; least[i] = Math.min(least[i], sky[(p * RAYS + a) * K + k]); }
  /** A quick no for a whole neighbourhood at once: x, z, its radius and its tallest top. */
  const buried = (p, x, z, r, top) => { const [px, pz, eye] = places[p], dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), clear = d - r; if (clear < RINGS[0]) return false; let k = 0; while (k + 1 < K && RINGS[k + 1] <= clear) k++; const rise = (top - eye) / clear, at = (Math.atan2(dz, dx) / (Math.PI * 2)) * SECTORS, half = (Math.asin(r / d) / (Math.PI * 2)) * SECTORS; for (let a = Math.floor(at - half); a <= at + half; a++) if (rise > least[(p * SECTORS + (((a % SECTORS) + SECTORS) % SECTORS)) * K + k]) return false; return true; };
  /** Does something this tall, within r metres of (x, z), rise above the skyline from place p? */
  const rises = (p, x, z, top, r) => {
    const [px, pz, eye] = places[p], dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), clear = d - r; if (clear < RINGS[0]) return true; let k = 0; while (k + 1 < K && RINGS[k + 1] <= clear) k++;
    const rise = (top - eye) / clear; if (d > FAINT[0] && rise < FAINT[1]) return false; const at = (Math.atan2(dz, dx) / (Math.PI * 2)) * RAYS, half = (r / d / (Math.PI * 2)) * RAYS + 1; for (let a = Math.floor(at - half); a <= at + half; a++) if (rise > sky[(p * RAYS + (((a % RAYS) + RAYS) % RAYS)) * K + k]) return true; return false;
  };

  const v = new THREE.Vector3(), box = new THREE.Box3();
  /** A mesh as a list of columns, x, z, top, one for every 25 metres or so; and how far each one reaches. */
  const columns = (o) => {
    const out = [], bins = new Map(), add = (x, z, y) => { const k = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL), i = bins.get(k); if (i === undefined) { bins.set(k, out.length); out.push(x, z, y); } else if (y > out[i + 2]) out[i + 2] = y; }, g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    if (o.isInstancedMesh) { const e = o.instanceMatrix.array, size = Math.max(g.boundingBox.max.y, 0), wide = Math.max(g.boundingBox.max.x, g.boundingBox.max.z); for (let k = 0; k < o.instanceMatrix.count * 16; k += 16) add(e[k + 12], e[k + 14], e[k + 13] + size * Math.hypot(e[k + 4], e[k + 5], e[k + 6])); return [out, wide + CELL]; }
    box.copy(g.boundingBox).applyMatrix4(o.matrixWorld); const P = g.attributes.position; if (P.count > 6000 && box.min.x > X0 && box.max.x < X0 + gw * G && box.min.z > Z0 && box.max.z < Z0 + gh * G) { // big blocks of buildings: the height map already knows. Masts and tanks stand a little above it
      const c0 = Math.floor((box.min.x - X0) / G), c1 = Math.ceil((box.max.x - X0) / G), r0 = Math.floor((box.min.z - Z0) / G), r1 = Math.ceil((box.max.z - Z0) / G); for (let r = r0; r < r1; r += 5) for (let c = c0; c < c1; c += 5) { let h = 0; for (let j = r; j < Math.min(r + 5, r1); j++) for (let i = c; i < Math.min(c + 5, c1); i++) h = Math.max(h, height[j * gw + i]); if (h > 0) out.push(X0 + (c + 2.5) * G, Z0 + (r + 2.5) * G, Math.min(h + 12, box.max.y)); } return [out, CELL]; }
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); add(v.x, v.z, v.y); } return [out, CELL];
  };
  const done = new Map(); // near and far versions of the same trees stand in the same places
  /** From which places it can be seen, or null for something always drawn. */
  const views = (o) => { if (!o.isMesh || o.children.length || !o.geometry.attributes.position) return null; const k = o.isInstancedMesh && o.instanceMatrix; if (!k) return search(o); if (!done.has(k)) done.set(k, search(o)); return done.get(k); };
  const search = (o) => {
    const [C, r] = columns(o); if (!C.length) return null; for (let i = 0; i < C.length; i += 3) if (Math.hypot(C[i] - keep[0], C[i + 1] - keep[1]) < keep[2]) return null;
    const from = new Uint8Array(N); let hint = 0, top = -1e9; const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < C.length; i += 3) { lo[0] = Math.min(lo[0], C[i]); hi[0] = Math.max(hi[0], C[i]); lo[1] = Math.min(lo[1], C[i + 1]); hi[1] = Math.max(hi[1], C[i + 1]); top = Math.max(top, C[i + 2]); } const mx = (lo[0] + hi[0]) / 2, mz = (lo[1] + hi[1]) / 2, R = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + r;
    for (let p = 0; p < N; p++) { if (buried(p, mx, mz, R, top)) continue; if (rises(p, C[hint], C[hint + 1], C[hint + 2], r)) { from[p] = 1; continue; } for (let i = 0; i < C.length; i += 3) if (rises(p, C[i], C[i + 1], C[i + 2], r)) { from[p] = 1; hint = i; break; } } return from;
  };
  const groups = []; for (const root of roots) root.traverse((p) => { if (!p.children.length) return; const from = p.children.map(views); if (from.some((f) => f && f.includes(0))) groups.push({ parent: p, all: p.children, from }); });
  let was = null; const here = [];
  return {
    groups, look(x, z) {
      if (x === null) { was = null; for (const g of groups) g.parent.children = g.all; return; } if (was && Math.hypot(x - was[0], z - was[1]) < 6) return; was = [x, z]; here.length = 0; places.forEach(([a, b], i) => { if (Math.hypot(a - x, b - z) < NEAR) here.push(i); });
      if (!here.length) { was = null; for (const g of groups) g.parent.children = g.all; return; } for (const { parent, all, from } of groups) parent.children = all.filter((_, i) => !from[i] || here.some((p) => from[i][p]));
    },
  };
}
