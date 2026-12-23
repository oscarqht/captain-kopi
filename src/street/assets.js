import * as THREE from 'three';

const FILES = import.meta.glob('../data/street/*', { query: '?inline', import: 'default', eager: true }), url = (n) => FILES[`../data/street/${n}`];
const picture = async (n) => { const i = new Image(); i.src = url(n); await i.decode(); return i; };
const texture = async (n, srgb = true) => { const t = new THREE.Texture(await picture(n)); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
/** A tall strip of square pictures becomes one layered texture. */
const layers = async (n, srgb) => {
  const i = await picture(n), s = i.width, k = Math.round(i.height / s), c = document.createElement('canvas'); c.width = s; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, s, i.height).data.buffer), s, s, k); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
};

/** Photographed surfaces and props for Street Play. tools/bake_street.py makes the files; see docs/street-assets.md for sources. */
export async function loadStreetAssets() {
  const raw = atob(url('meshes.bin').split(',')[1]), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const size = new DataView(bytes.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))), base = 4 + size, mesh = {};
  for (const h of head.meshes) {
    const n = h.count, at = (T, o, len) => new T(bytes.buffer.slice(base + o, base + o + len * T.BYTES_PER_ELEMENT)), g = new THREE.BufferGeometry(), q = at(Int16Array, h.pos, n * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = (q[i * 4 + k] / 32767) * h.span;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const nb = new THREE.InterleavedBuffer(at(Int8Array, h.nor, n * 4), 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true));
    g.setAttribute('uv', new THREE.BufferAttribute(at(Uint16Array, h.uv, n * 2), 2, true)); g.setAttribute('tint', new THREE.BufferAttribute(at(Uint8Array, h.tint, n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, h.index, h.tris * 3), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); mesh[h.id] = { ...h, geometry: g };
  }
  const [colour, bump, leaves, props, propsBump] = await Promise.all([layers('surface.webp', true), layers('bump.jpg', false), texture('leaves.webp'), texture('props.webp'), texture('props-bump.jpg', false)]);
  return { mesh, leaves, props, propsBump, colour: { value: colour }, bump: { value: bump }, layers: head.layers };
}
