// Shared geography. Units are metres; +x east, +z south, origin beside Marina Bay (1.2835 N, 103.8585 E).
export const CORE = { x: -5120, z: -3840, w: 10240, h: 7680 };
export const FAR = { x: -30720, z: -20480, w: 61440, h: 40960 };

// Real hills, as smooth mounds: x, z, radius x, radius z, height. Beyond the middle of town they are the peaks OpenStreetMap
// has, kept narrow enough that the reservoirs between them lie level. tools/island/common.py reads this list too.
export const HILLS = [
  [-1390, -1230, 330, 260, 46], [-4300, 1290, 900, 380, 92], [-4950, 900, 620, 420, 58], [-5500, 560, 560, 420, 52],
  [-4560, 3190, 620, 330, 44], [-2130, -110, 250, 210, 26], [-2650, -1650, 380, 300, 14],
  [-9150, -7870, 790, 1170, 158], [-11230, -9130, 500, 930, 122], [-10380, -7560, 560, 520, 92], [-12660, -8360, 520, 480, 44],
  [-9080, -1330, 520, 420, 62], [-9010, -4430, 420, 360, 44], [-16770, -3750, 430, 360, 50], [-8560, -15300, 1080, 560, 70],
  [-22420, -7560, 760, 480, 66], [-19700, -7900, 620, 520, 62], [-20560, -6150, 520, 420, 52],
];
export function groundHeight(x, z) {
  let y = 0;
  for (const [cx, cz, rx, rz, h] of HILLS) {
    const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    if (d < 1) y += h * (1 - d) * (1 - d);
  }
  return y;
}

/** A typed array that grows as you push: keeps millions of vertices out of the JS heap. */
export class Buf {
  constructor(T, n = 1024) { this.a = new T(n); this.length = 0; }
  push(...v) { const n = this.length + v.length; if (n > this.a.length) { const b = new this.a.constructor(Math.max(n, this.a.length * 1.7 | 0)); b.set(this.a); this.a = b; } for (let i = 0; i < v.length; i++) this.a[this.length + i] = v[i]; this.length = n; }
  done() { const r = this.a.slice(0, this.length); this.a = null; return r; }
}

/** CPU copies of the land mask and a building height grid, used for collisions, landing and the minimap. */
export const field = {
  solids: [], // extra hit tests for shapes a height grid cannot describe
  land: null, lw: 0, lh: 0, farLand: null, fw: 0, fh: 0, far: FAR, // far: the rectangle farLand covers
  sector: null, // sector(x, z): the detailed piece of the island loaded there, if any. See island/index.js
  G: 5, gw: CORE.w / 5, gh: CORE.h / 5, height: new Float32Array((CORE.w / 5) * (CORE.h / 5)),
  isLand(x, z) {
    let u = (x - CORE.x) / CORE.w, v = (z - CORE.z) / CORE.h;
    if (u >= 0 && u < 1 && v >= 0 && v < 1) return this.land[((v * this.lh) | 0) * this.lw + ((u * this.lw) | 0)] > 128;
    const s = this.sector?.(x, z); if (s) return s.isLand(x, z);
    u = (x - this.far.x) / this.far.w; v = (z - this.far.z) / this.far.h;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    return this.farLand[((v * this.fh) | 0) * this.fw + ((u * this.fw) | 0)] > 128;
  },
  // A flight under an overhang only sees the floor. Rescue still asks for the highest roof.
  top(x, z, altitude) {
    const c = ((x - CORE.x) / this.G) | 0, r = ((z - CORE.z) / this.G) | 0, h = c >= 0 && r >= 0 && c < this.gw && r < this.gh ? this.height[r * this.gw + c] : 0, s = this.sector?.(x, z);
    return s ? Math.max(h, s.top(x, z, altitude)) : h;
  },
  stamp(x, z, h, rad = 0) {
    const n = Math.ceil(rad / this.G), c0 = ((x - CORE.x) / this.G) | 0, r0 = ((z - CORE.z) / this.G) | 0;
    for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) {
      if (c < 0 || r < 0 || c >= this.gw || r >= this.gh || Math.hypot(c - c0, r - r0) * this.G > rad + this.G * 0.7) continue;
      const i = r * this.gw + c; if (h > this.height[i]) this.height[i] = h;
    }
  },
};
