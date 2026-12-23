import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, mergeGeometries } from '../geo.js';
import { felt } from '../captain.js';
import { add, ball, brows, lock, locks, mane, on, onFace, patch, plush, smile, velour, cuffs, TORSO } from '../characters.js';
import { apron, backpack, bob, bucket, bun, camera, cap, collar, crop, curls, glasses, long, neckline, satchel, shirt, skirt, tape, tudung, turban } from './wardrobe.js';
import { createGait } from './gait.js';

// Passers-by: the same plush pattern as the crew, but merged into one light mesh each and dyed to order, so thirty-odd of them can be out at once.
// Every pattern is sewn once in marker colours; dress() swaps those for somebody's own skin, hair and clothes.
const DYE = { tone: '#ff0001', ear: '#ff0002', nose: '#ff0003', cheek: '#ff0004', hair: '#ff0005', brow: '#ff0006', top: '#ff0007', trim: '#ff0008', legs: '#ff0009', shoes: '#ff000a', extra: '#ff000b' }, NAMES = Object.keys(DYE), D = DYE;

const base = (o = {}) => plush({ tone: D.tone, ear: D.ear, trousers: D.legs, shoes: D.shoes, sole: '#f7f5ef', welt: '#f7f5ef', sleeve: D.top, ...o });
function face(o, { w = 0.12, depth = 0.105, teeth = false, brow = 0.026, y = -0.175 } = {}) {
  smile(o.head, y, w, depth, teeth); add(o.head, ball(0.056, 0.047, 0.046, 0, -0.05, 0.55, 18), velour(D.nose)); brows(o.head, [[0.11, 0.21], [0.20, 0.245], [0.30, 0.22]], brow, D.brow);
  for (const s of [-1, 1]) add(o.head, patch((a) => [s * 0.335 + Math.cos(a) * 0.085, -0.055 + Math.sin(a) * 0.062], 0.008, 0.002), velour(D.cheek));
}
const beard = (head, puff = 0.07) => { mane(head, D.hair, (x, y) => Math.max(Math.abs(x) - 0.475 + 0.12 * Math.max(0, -y), -0.375 + 0.35 * x * x - y, y - 0.30), { puff, low: 0.06 }); locks(head, [-1, 1].map((s) => lock([onFace(s * 0.01, -0.112, 0.045), onFace(s * 0.09, -0.125, 0.05), onFace(s * 0.21, -0.15, 0.03)], 0.046, { tip: 0.3, root: 0.8, flat: 0.8 })), D.hair); };

const PATTERNS = {
  tee() { const o = base({ bare: -0.3 }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); face(o, { teeth: true, w: 0.14 }); crop(o.head, D.hair); return o; },
  office() { // collar, tie and a pass on a lanyard
    const o = base(); shirt(o.body, D.top, D.legs, D.legs); collar(o.body, D.top, { drop: 0.17, open: 0.12 }); add(o.body, lock([on(TORSO, 0, 1.27, 0.03), on(TORSO, 0, 1.0, 0.035), on(TORSO, 0, 0.76, 0.03)], 0.07, { tip: 0.9, root: 0.55, flat: 0.3, up: V3(0, 0, 1) }), felt(D.trim)); face(o); crop(o.head, D.hair, { part: -1 }); glasses(o.head, '#2b2e38', { square: true }); satchel(o.body, D.extra, '#3a2a22', 1); return o; },
  student() { const o = base({ bare: -0.3, socks: '#f7f5ef' }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); face(o, { teeth: true, w: 0.13 }); crop(o.head, D.hair); cap(o.head, D.extra, D.trim); backpack(o.body, D.extra, D.trim); return o; },
  bob() { const o = base({ bare: -0.3, socks: 'none' }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); skirt(o.body, D.legs, { y1: 0.40, trim: D.trim }); face(o); bob(o.head, D.hair); satchel(o.body, D.extra, D.trim, -1); return o; },
  sundress() { const o = base({ bare: -0.2, socks: 'none', trousers: D.top }); shirt(o.body, D.top, D.top); skirt(o.body, D.top, { y0: 0.92, y1: 0.34, flare: 0.17, folds: 16, trim: D.trim }); neckline(o.body, D.trim); face(o, { w: 0.13 }); long(o.head, D.hair); return o; },
  tudung() { const o = base(); shirt(o.body, D.top, D.legs); skirt(o.body, D.top, { y0: 0.86, y1: 0.34, flare: 0.11, folds: 9, trim: D.trim }); cuffs(o.arms, [[-0.61, 0.2], [-0.6, 0.22], [-0.52, 0.224], [-0.5, 0.2]], D.trim, []); face(o); tudung(o.body, o.head, D.extra, D.trim); return o; },
  bun() { const o = base({ bare: -0.3 }); shirt(o.body, D.top, D.legs); collar(o.body, D.trim, { drop: 0.14 }); face(o, { w: 0.115 }); bun(o.head, D.hair); glasses(o.head, D.extra); return o; },
  buns() { const o = base({ bare: 0, socks: '#f7f5ef' }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); face(o, { teeth: true, w: 0.14 }); bun(o.head, D.hair, 2); backpack(o.body, D.extra, D.trim); return o; },
  tourist() { const o = base({ bare: -0.32, socks: '#f7f5ef' }); shirt(o.body, D.top, D.legs); collar(o.body, D.trim, { drop: 0.2, open: 0.16 }); face(o, { teeth: true, w: 0.14, y: -0.215 }); beard(o.head); bucket(o.head, D.extra, D.trim); camera(o.body, 0.92, 0.60); return o; },
  turban() { const o = base(); shirt(o.body, D.top, D.legs); collar(o.body, D.top, { drop: 0.17, open: 0.12 }); face(o, { y: -0.215, brow: 0.034 }); beard(o.head, 0.12); turban(o.head, D.extra); return o; },
  curls() { const o = base({ bare: -0.3 }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); face(o, { teeth: true, w: 0.15, depth: 0.13 }); curls(o.head, D.hair); add(o.body, tape([[0.56, 0.68, 0.1], [0.40, 0.86, 0.45], [0.05, 1.08, 0.485], [-0.30, 1.35, 0.28], [-0.34, 1.42, 0.02], [-0.22, 1.36, -0.30], [0.2, 1.0, -0.47], [0.52, 0.72, -0.18]], 0.032, 0.012, 70), felt(D.extra)); return o; },
  auntie() { const o = base({ bare: -0.32 }); shirt(o.body, D.top, D.legs); neckline(o.body, D.trim); apron(o.body, D.extra, D.trim); face(o, { w: 0.13 }); curls(o.head, D.hair, { size: 0.9 }); glasses(o.head, '#8a5a2c'); return o; },
};

// tone, ear, nose, cheek, and the hair colours that go with them
const SKINS = [['#fbd6b8', '#eda689', '#f3967c', '#f28f82', ['#241a17', '#2d1e17', '#1b1820']], ['#fcc8a9', '#ec9c80', '#f0937f', '#ee7f78', ['#8a5a2c', '#d9a24a', '#3b2519', '#b9562c']], ['#f0bd92', '#da8f6b', '#e59272', '#e87f6c', ['#1b1820', '#2d1e17', '#3b2519']], ['#d9a271', '#b9774c', '#c97a52', '#d97a5c', ['#1c1412', '#2a1b14']], ['#b57a4e', '#93583a', '#a2603c', '#b95c46', ['#1a1210', '#241712']], ['#8a573a', '#6b3d28', '#71402b', '#a04a3c', ['#17100e', '#20130f']], ['#6f452f', '#54301f', '#5a3423', '#8a3f35', ['#120c0b', '#1a100d']]];
const TOPS = ['#e5463f', '#2773bf', '#f3c831', '#f7f5ef', '#3fa79a', '#ee78c4', '#7b5fc4', '#f7a823', '#4f9a5c', '#9fc4ea', '#e8dcc2'], TRIMS = ['#f7f5ef', '#0c2350', '#f3c831', '#e5463f', '#b3daf8'], LEGS = ['#22304a', '#4b6fa8', '#b39a6d', '#4a3a8c', '#5d6470', '#7a4a2f', '#2f6b63'], SHOES = ['#e5463f', '#f7f5ef', '#22304a', '#f3c831', '#7a4526', '#3fa79a'], GREY = ['#d9d5cc', '#b9b4ab'];
/** Who tends to wear what. Everyone else draws from the whole list. */
const LOOKS = { office: { top: ['#f7f5ef', '#b3daf8', '#e8dcc2', '#f3c9d2'], legs: ['#22304a', '#3b4250', '#5d5348'], trim: ['#a81f2a', '#2773bf', '#4f9a5c', '#7b5fc4'], shoes: ['#2b1d16', '#1a1c26'], extra: ['#7a4526', '#2b2e38'] }, turban: { skin: [3, 4], extra: ['#e5463f', '#0a63dd', '#f7a823', '#7b5fc4', '#f7f5ef'] }, tudung: { skin: [2, 3, 3, 4], extra: ['#e08aa0', '#9fc4ea', '#e8dcc2', '#7fb59a', '#c9a0dc'] }, curls: { skin: [4, 5, 6, 6] }, auntie: { grey: 0.6 }, tourist: { skin: [0, 1, 1, 3, 5], extra: ['#e8dcc2', '#f7f5ef', '#9fc4ea'] } };

const patterns = {}, V = V3(), order = ['tee', 'bob', 'office', 'tudung', 'student', 'turban', 'sundress', 'curls', 'bun', 'tourist', 'buns', 'auntie'];
/** Merge a finished plush into one mesh: a bone per joint, a dye per point, and only as many triangles as its curves need. */
function sew(make) {
  const o = make(), [hipR, hipL] = o.legs.userData.hips, joints = [o.body, o.head, o.arms[1], o.arms[0], hipR, hipL], parts = [], lookup = new Map(NAMES.map((n, i) => [new THREE.Color(D[n]).getHex(), i])); o.root.updateMatrixWorld(true);
  const walk = (node, bone) => {
    const own = joints.indexOf(node); if (own >= 0) bone = own; if (node.isInstancedMesh) return; // pile and stitches are too fine to see at this distance
    if (node.isMesh) {
      let g = node.geometry.clone().applyMatrix4(node.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g = mergeVertices(g);
      const p = new Float32Array(g.attributes.position.array), idx = new Uint32Array(g.index.array), scale = MeshoptSimplifier.getScale(p, 3), [slim] = MeshoptSimplifier.simplify(idx, p, 3, 0, Math.min(1, 0.0075 / scale)); if (!slim.length) return;
      const [remap, n] = MeshoptSimplifier.compactMesh(slim), out = new THREE.BufferGeometry(), old = p.length / 3; for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const from = g.attributes[k], to = new Float32Array(n * s); for (let i = 0; i < old; i++) if (remap[i] < n) for (let c = 0; c < s; c++) to[remap[i] * s + c] = from.getComponent(i, c); out.setAttribute(k, new THREE.BufferAttribute(to, s)); }
      const dye = lookup.get(node.material.color.getHex()) ?? (node.material.map ? 0 : -1), c = node.material.color; out.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : bone)), 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
      out.setAttribute('dye', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => [dye, c.r, c.g, c.b][i % 4]), 4)); out.setIndex([...slim]); parts.push(out);
    } node.children.forEach((k) => walk(k, bone));
  }; walk(o.root, 0);
  const geometry = mergeGeometries(parts); return { geometry, at: joints.map((j) => j.getWorldPosition(V3())) };
}

let cotton = null;
/** One felt for everybody. The sheen takes the colour under it, and a fine fleck stands in for the pile. */
function material() {
  if (cotton) return cotton; cotton = felt('#ffffff', { vertexColors: true, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.35, 0.35) });
  cotton.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPile;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPile=position*58.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPile; float fleck(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float w=length(fwidth(vPile)); diffuseColor.rgb*=1.+(fleck(floor(vPile))-.5)*.20*(1.-smoothstep(.5,1.6,w)); }')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor=mix(vColor.rgb,vec3(1.),.22)*.32;');
  }; cotton.customProgramCacheKey = () => 'plush crowd'; return cotton;
}

/** Load the mesh slimmer. Call once before createExtra. */
export const readyExtras = () => MeshoptSimplifier.ready;
/** How many different patterns there are; createExtra(i) walks through them. */
export const PATTERN_COUNT = order.length;

/** A passer-by. i picks the pattern, rnd the skin, hair and colours. look fixes any of them. Faces +z, feet at the origin, in plush units. */
export function createExtra(i, rnd, look = {}) {
  const kind = look.kind || order[i % order.length], L = LOOKS[kind] || {}, pick = (a) => a[(rnd() * a.length) | 0], P = (patterns[kind] ??= sew(PATTERNS[kind])), skin = SKINS[L.skin ? pick(L.skin) : (rnd() * SKINS.length) | 0], other = (list, ...not) => pick(list.filter((c) => !not.includes(c)));
  const hair = rnd() < (L.grey ?? 0.08) ? pick(GREY) : pick(skin[4]), top = look.top || pick(L.top || TOPS), trim = pick(L.trim || TRIMS.filter((c) => c !== top)), legs = pick(L.legs || LEGS), shoes = pick(L.shoes || SHOES), extra = other(L.extra || TOPS, top, trim), dyes = NAMES.map((n) => new THREE.Color({ tone: skin[0], ear: skin[1], nose: skin[2], cheek: skin[3], hair, brow: hair, top, trim, legs, shoes, extra }[n]));
  const g = new THREE.BufferGeometry(), from = P.geometry.attributes, n = from.position.count, c = new Float32Array(n * 3); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, from[k]); g.setIndex(P.geometry.index);
  for (let v = 0; v < n; v++) { const d = from.dye.getX(v), q = dyes[d]; c.set(d < 0 ? [from.dye.getY(v), from.dye.getZ(v), from.dye.getW(v)] : [q.r, q.g, q.b], v * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));

  // the joints line up with the crew's, so one gait serves everybody
  const root = new THREE.Group(), bones = P.at.map(() => new THREE.Bone()), [trunk, head, armR, armL, hipR, hipL] = bones; root.add(trunk); bones.forEach((b, k) => { b.position.copy(P.at[k]); if (k) trunk.add(b); });
  const mesh = new THREE.SkinnedMesh(g, material()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(V.set(0, 1.45, 0).clone(), 2.3); root.add(mesh); mesh.bind(new THREE.Skeleton(bones, P.at.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))), new THREE.Matrix4());
  const gait = createGait(), doll = { root, head, legs: { visible: true, userData: { hips: [hipR, hipL], arms: [armR, armL] } } }; let mood = '', until = 0, nod = rnd() * 9;
  return { root, mesh, kind, say(m, t, secs) { mood = m; until = t + secs; },
    /** Returns how far the body bobs, like createGait. */
    pose(t, dt, s) {
      const acting = until > t, k = 1 - Math.exp(-dt * 9), to = (a, x, z) => { a.rotation.x += (x - a.rotation.x) * k; a.rotation.z += (z - a.rotation.z) * k; }; nod += dt;
      if (acting) { if (mood === 'cheer') { const w = Math.sin(t * 13) * 0.25; to(armL, 0, 2.3 + w); to(armR, 0, -2.3 + w); } else { to(armL, 0, 2.1 + Math.sin(t * 7) * 0.35); to(armR, 0, -0.42); } }
      head.rotation.set(Math.sin(nod * 1.1) * 0.03, Math.sin(nod * 0.37) * 0.22, Math.sin(nod * 0.8) * 0.025); return gait.pose(doll, t, dt, { ...s, acting });
    } };
}
