import * as THREE from 'three';
import { U, NOISE_GLSL } from '../env.js';
import { snowify } from '../snow.js';
import { HOOD, KIND, point, reach } from './timetable.js';

const SEEN = 4600; // metres: how far off trains are still drawn

/** A car as an extruded outline with its front at +z, standing on the rails at y = 0. Windows, doors and the line's colour are drawn on by the shader. */
function carShape({ long, wide, tall }) {
  const w = wide / 2, h = tall, side = [[-w * 0.94, 0.85], [-w, 1.25], [-w, h - 0.85], [-w * 0.8, h - 0.22], [-w * 0.35, h], [w * 0.35, h], [w * 0.8, h - 0.22], [w, h - 0.85], [w, 1.25], [w * 0.94, 0.85]], P = [], N = [], z = long / 2 - 0.12, quad = (a, b, c, d) => { const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = new THREE.Vector3(...d).sub(new THREE.Vector3(...a)), n = u.cross(v).normalize(); for (const q of [a, b, c, a, c, d]) { P.push(...q); N.push(n.x, n.y, n.z); } };
  side.forEach((a, i) => { const b = side[(i + 1) % side.length]; quad([a[0], a[1], -z], [a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], -z]); });
  for (const s of [-1, 1]) for (let i = 1; i < side.length - 1; i++) { const T = [side[0], side[i], side[i + 1]].map(([x, y]) => [x, y, z * s]); if (s > 0) T.reverse(); for (const q of T) { P.push(...q); N.push(0, 0, s); } }
  for (const [x0, x1, y0, y1, z0, z1] of [[-w * 0.8, w * 0.8, 0.35, 0.85, -z * 0.94, z * 0.94], [-w * 0.72, w * 0.72, 0, 0.6, -z * 0.82, -z * 0.56], [-w * 0.72, w * 0.72, 0, 0.6, z * 0.56, z * 0.82]]) { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed(); P.push(...b.attributes.position.array); N.push(...b.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
function carPaint({ long, wide, tall, doors }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.25 }), f = (v) => v.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEnd; varying vec3 vP,vNo; varying float vEnd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vNo=normal; vEnd=aEnd;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nvarying vec3 vP,vNo; varying float vEnd; uniform float uNight; vec3 gLamp; float gGlass;`)
      .replace('#include <color_fragment>', /* glsl */`
        { vec3 line=vColor.rgb, body=vec3(.62,.64,.65); gLamp=vec3(0.); gGlass=0.; float w=fwidth(vP.z)+fwidth(vP.y), soft=max(w,.02), inside=step(.8,vP.y);
          float band=smoothstep(1.02-soft,1.02+soft,vP.y)*(1.-smoothstep(1.42-soft,1.42+soft,vP.y));
          if(abs(vNo.x)>.6){ // sides: a long window between each pair of doors, and two small ones in the doors
            float bay=${f(long / doors)}, q=abs(fract(vP.z/bay+.5)-.5)*bay, door=1.-smoothstep(.72-soft,.72+soft,q), sill=mix(1.78,1.5,door);
            float pane=smoothstep(sill-soft,sill+soft,vP.y)*(1.-smoothstep(${f(tall - 1.0)}-soft,${f(tall - 1.0)}+soft,vP.y))*max(smoothstep(1.08-soft,1.08+soft,q),smoothstep(.05,.05+soft,q)*(1.-smoothstep(.56-soft,.56+soft,q)));
            body=mix(body,line,band); body=mix(body,vec3(.50,.52,.53),door*.45); gGlass=pane*inside; }
          else if(abs(vNo.z)>.6){ float cab=inside*(vEnd<.5?0.:vEnd<1.5?step(0.,vNo.z):step(vNo.z,0.)), pane=smoothstep(1.75-soft,1.75+soft,vP.y)*(1.-smoothstep(${f(tall - 0.65)}-soft,${f(tall - 0.65)}+soft,vP.y))*(1.-smoothstep(${f(wide * 0.38)},${f(wide * 0.38)}+soft,abs(vP.x)));
            body=mix(vec3(.05),mix(line,vec3(.62,.64,.65),step(1.6,vP.y)),cab); gGlass=pane*cab; float lamp=(1.-smoothstep(.10,.17,length(vec2(abs(vP.x)-${f(wide * 0.33)},vP.y-1.25))))*cab; gLamp=lamp*(vEnd<1.5?vec3(6.,5.6,4.6):vec3(4.5,.15,.08)); }
          else if(vNo.y>.4){ body=vec3(.36,.37,.38)*(1.-.35*step(.62,fract(vP.z/${f(long / 3)}))*step(abs(vP.x),${f(wide * 0.3)})); }
          if(inside<.5) body=vec3(.045,.045,.05); body=mix(body,vec3(.035,.045,.055),gGlass); diffuseColor.rgb=body; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.08,gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gLamp*mix(.35,1.,uNight)+vec3(1.,.93,.78)*gGlass*step(.6,abs(vNo.x))*mix(.05,1.5,uNight);');
  }; return m;
}

/** Trains on every line in the open. They keep to a made-up timetable: evenly spaced, stopping at each station, and out of sight in the tunnels. */
export function createTrains({ runs, lines }) {
  const group = new THREE.Group(), colour = {}; for (const [k, l] of Object.entries(lines)) colour[k] = new THREE.Color(l.colour);
  const fleets = Object.fromEntries(Object.entries(KIND).map(([name, k]) => { const g = carShape(k), end = new THREE.InstancedBufferAttribute(new Float32Array(k.most), 1); end.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aEnd', end); const m = new THREE.InstancedMesh(g, carPaint(k), k.most); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(k.most * 3), 3).setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); return [name, { ...k, mesh: m, end, n: 0 }]; }));
  snowify(group, { moving: true, amount: 0.5 });
  const ways = runs.map((r) => { const { n, p } = r; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let j = 0; j < n; j++) { x0 = Math.min(x0, p[j * 3]); x1 = Math.max(x1, p[j * 3]); z0 = Math.min(z0, p[j * 3 + 1]); z1 = Math.max(z1, p[j * 3 + 1]); } return { ...r, box: [x0, z0, x1, z1] }; });
  const P = [0, 0, 0], Q = [0, 0, 0];
  let clock = 1000; const about = []; // about: where trains near enough to see are now, for the little map
  return {
    group, ways, about, get clock() { return clock; }, set clock(t) { clock = t; },
    update(dt, eye) {
      clock += dt; about.length = 0; for (const f of Object.values(fleets)) f.n = 0;
      for (const w of ways) {
        const [x0, z0, x1, z1] = w.box; if (eye.x < x0 - SEEN || eye.x > x1 + SEEN || eye.z < z0 - SEEN || eye.z > z1 + SEEN) continue; const f = fleets[w.kind], { T } = w;
        for (let u = (clock + w.shift) % w.gap; u < T - 1e-6; u += w.gap) {
          const s = reach(w.K, u); point(w, Math.min(Math.max(s, 0), w.loop ? Infinity : w.length), P); if (Math.hypot(P[0] - eye.x, P[1] - eye.z, (P[2] - eye.y) * 0.7) > SEEN) continue; let shown = 0;
          for (let c = 0; c < w.cars && f.n < f.most; c++) {
            const at = s + w.half - (c + 0.5) * f.long; if (!w.loop && (at < -HOOD || at > w.length + HOOD)) continue; if (w.hide.some(([a, b]) => at > a + HOOD && at < b - HOOD)) continue;
            point(w, at + f.long * 0.34, P); point(w, at - f.long * 0.34, Q); let dx = P[0] - Q[0], dz = P[1] - Q[1], dy = P[2] - Q[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const h = Math.hypot(dx, dz) || 1, rx = dz / h, rz = -dx / h, i = f.n++, e = f.mesh.instanceMatrix.array, o = i * 16;
            e[o] = rx; e[o + 1] = 0; e[o + 2] = rz; e[o + 3] = 0; e[o + 4] = dy * rz; e[o + 5] = dz * rx - dx * rz; e[o + 6] = -dy * rx; e[o + 7] = 0; e[o + 8] = dx; e[o + 9] = dy; e[o + 10] = dz; e[o + 11] = 0; e[o + 12] = (P[0] + Q[0]) / 2; e[o + 13] = (P[2] + Q[2]) / 2; e[o + 14] = (P[1] + Q[1]) / 2; e[o + 15] = 1;
            const k = colour[w.line]; f.mesh.instanceColor.array.set([k.r, k.g, k.b], i * 3); f.end.array[i] = c === 0 ? 1 : c === w.cars - 1 ? 2 : 0; shown++;
          }
          if (shown) { point(w, s, P); about.push({ line: w.line, run: w, s, x: P[0], y: P[2], z: P[1], cars: shown }); }
        }
      }
      for (const { mesh, end, n } of Object.values(fleets)) { mesh.count = n; mesh.visible = n > 0; if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = end.needsUpdate = true; }
    },
  };
}
