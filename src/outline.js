// Outlines on the ground, as lists of [x, z]. Kept free of three.js, for the worker that builds the island.

/** Is a point inside an outline? */
export function inside(p, x, z) { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; }

/** Push every edge of a footprint outward. Works for either winding. */
export function outset(pts, by) {
  let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }); const p = area < 0 ? [...pts].reverse() : pts, n = p.length;
  const L = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; return { nx, nz, d: nx * a[0] + nz * a[1] + by }; });
  return p.map((a, i) => { const q = L[(i + n - 1) % n], r = L[i], det = q.nx * r.nz - q.nz * r.nx; let x, z; if (Math.abs(det) > 0.2) { x = (q.d * r.nz - r.d * q.nz) / det; z = (q.nx * r.d - r.nx * q.d) / det; } if (x === undefined || Math.hypot(x - a[0], z - a[1]) > Math.abs(by) * 2.6) { const mx = q.nx + r.nx, mz = q.nz + r.nz, m = Math.hypot(mx, mz) || 1; x = a[0] + (mx / m) * by; z = a[1] + (mz / m) * by; } return [x, z]; });
}
