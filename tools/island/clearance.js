// Sample the same half-metre road centres and three elevated-rail lines
// as the two pilot estates. A building failing the check stays on the base map.
export function exclusions({ x, z, size, lines }, rail) {
  const mask = new Uint8Array(size * size);
  function mark(u, v, kind) {
    const a = Math.floor(u - x), b = Math.floor(v - z);
    if (a >= 0 && a < size && b >= 0 && b < size) mask[a + b * size] = kind;
  }
  for (const { pts, v } of lines) {
    if (v !== 1 && v !== 4) continue;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = pts[i - 1], dx = pts[i][0] - a, dz = pts[i][1] - b;
      const len = Math.hypot(dx, dz);
      for (let u = 0; u < len; u += 0.5) mark(a + u * dx / len, b + u * dz / len, v);
    }
  }
  for (const [, , loose, flat] of rail.tracks) {
    if (loose) continue;
    const p = [0, 0, 0, 0, 0];
    for (let i = 0; i < flat.length; i += 6) {
      const a = p[0] / 10, b = p[1] / 10;
      for (let j = 0; j < p.length; j++) p[j] += flat[i + j];
      const dx = p[0] / 10 - a, dz = p[1] / 10 - b, len = Math.hypot(dx, dz);
      if (!i || Math.min(a, a + dx) > x + size + 30 || Math.max(a, a + dx) < x - 30 ||
        Math.min(b, b + dz) > z + size + 30 || Math.max(b, b + dz) < z - 30) continue;
      for (let u = 0; u < len; u += 0.5) for (const w of [-p[3] / 100, 0, p[4] / 100])
        mark(a + (u * dx - w * dz) / len, b + (u * dz + w * dx) / len, 5);
    }
  }
  return (patch, bad) => {
    for (let i = 0; i < patch.ground.length; i++) {
      if (patch.ground[i] < 3) continue;
      const k = patch.x - x + i % patch.w + (patch.z - z + Math.floor(i / patch.w)) * size;
      if (mask[k]) {
        const reason = mask[k] === 5 ? 'rail' : 'lane';
        if (!bad) return reason;
        bad(reason, x + k % size, z + Math.floor(k / size), patch.ground[i]);
      }
    }
  };
}
