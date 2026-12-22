import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Skin a row of closed rings (arrays of Vector3, equal length) into a smooth surface. */
export function loft(rings, { caps = true, closed = true } = {}) {
  const n = rings[0].length, m = n + (closed ? 1 : 0), pos = [], uv = [], idx = [];
  rings.forEach((r, i) => { for (let j = 0; j < m; j++) { const p = r[j % n]; pos.push(p.x, p.y, p.z); uv.push(j / (m - 1), i / (rings.length - 1)); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  const centre = (r) => r.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / n);
  if (closed) { // make the skin face outward whichever way the rings were listed
    let s = 0; const e = V3(), f = V3();
    for (let i = 0; i < rings.length - 1; i++) { const c = centre(rings[i]); for (let j = 0; j < n; j++) { const p = rings[i][j]; e.copy(rings[i][(j + 1) % n]).sub(p); f.copy(rings[i + 1][j]).sub(p); s += e.cross(f).dot(f.copy(p).sub(c)); } }
    if (s < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const N = g.attributes.normal, a = V3(), b = V3(); for (let i = 0; i < rings.length; i++) { const p = i * m, q = p + m - 1; a.fromBufferAttribute(N, p).add(b.fromBufferAttribute(N, q)).normalize(); N.setXYZ(p, a.x, a.y, a.z); N.setXYZ(q, a.x, a.y, a.z); } }
  if (!caps) return g;
  const parts = [g];
  for (const [r, inner, end] of [[rings[0], rings[1], true], [rings[rings.length - 1], rings[rings.length - 2], false]]) {
    const c = centre(r), q = Math.floor(n / 4), flip = r[0].clone().sub(c).cross(r[q].clone().sub(c)).dot(c.clone().sub(centre(inner))) < 0, P = [c.x, c.y, c.z], I = [], uvc = [0.5, 0.5];
    for (const p of r) { P.push(p.x, p.y, p.z); uvc.push(0.5, end ? 0 : 1); }
    for (let j = 0; j < n; j++) { const a = 1 + j, b = 1 + ((j + 1) % n); I.push(0, ...(flip ? [b, a] : [a, b])); }
    const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); k.setAttribute('uv', new THREE.Float32BufferAttribute(uvc, 2)); k.setIndex(I); k.computeVertexNormals(); parts.push(k);
  }
  return mergeGeometries(parts);
}
/** Superellipse ring in the plane spanned by unit vectors a and b. */
export function ring(c, a, b, ra, rb, n = 24, e = 1) {
  return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, x = Math.cos(t), y = Math.sin(t); return c.clone().addScaledVector(a, Math.sign(x) * Math.abs(x) ** e * ra).addScaledVector(b, Math.sign(y) * Math.abs(y) ** e * rb); });
}
export const tube = (pts, r, seg = 24, rad = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p))), closed), seg, r, rad, closed);
export function rod(a, b, r0, r1 = r0, seg = 6) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1); g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return g;
}
export { mergeGeometries };
