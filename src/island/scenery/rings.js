// Collision outlines can start on a different corner or have reversed winding.
// Never remove a base building on a partial match or on an ambiguous match.
export function sameRing(a, b) {
  if (a.length !== b.length) return false;
  const start = b.findIndex(p => p[0] === a[0][0] && p[1] === a[0][1]);
  if (start < 0) return false;
  const aligned = d => a.every(([x, z], i) => {
    const q = b[(start + i * d + a.length) % a.length];
    return q[0] === x && q[1] === z;
  });
  return aligned(1) || aligned(-1);
}
