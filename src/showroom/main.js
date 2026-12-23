import '@fontsource/bowlby-one/400.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { U } from '../env.js';
import { CREW } from '../crew.js';

const $ = (s) => document.querySelector(s), stage = $('#stage'), { clamp, degToRad, euclideanModulo } = THREE.MathUtils;
const CAST = CREW.map((c, i) => ({ id: c.id, name: c.name, make: c.make, beat: i * 3.1 })); // beat: so they do not all move in step

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, alpha: true });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setScissorTest(true);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
const key = new THREE.DirectionalLight('#fff3df', 2.1); key.position.set(-3, 6, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 3, bottom: -2.4, near: 1, far: 16 }); key.target.position.y = 1.4;
const rim = new THREE.DirectionalLight('#cfe6ff', 1.1); rim.position.set(4, 4, -5); scene.add(key, key.target, rim);
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.24, 0.1, 96), new THREE.MeshStandardMaterial({ color: '#f1ead9', roughness: 0.9 })); plinth.position.y = -0.052; plinth.receiveShadow = true; scene.add(plinth);

// Each character is drawn alone on the same plinth, by the same camera, under the same lights. Only the patch of screen differs.
for (const c of CAST) {
  c.doll = c.make(); c.turn = new THREE.Group(); c.turn.add(c.doll.root); c.turn.visible = false; scene.add(c.turn);
  c.el = document.createElement('figure'); c.el.innerHTML = `<div class="box"></div><figcaption><button>${c.name}</button></figcaption>`; c.box = c.el.firstChild; c.pick = c.el.querySelector('button'); c.pick.onclick = () => choose(c.id); stage.append(c.el);
}

const camera = new THREE.PerspectiveCamera(22, 1, 0.5, 60), view = { yaw: 0, toYaw: 0, tilt: 5, toTilt: 5, zoom: 1, toZoom: 1 };
let shown = CAST, still = false;
function choose(id) {
  const one = CAST.find((c) => c.id === id); shown = one ? [one] : CAST; view.toZoom = 1;
  for (const c of CAST) c.el.hidden = !shown.includes(c); stage.classList.toggle('one', !!one); $('#all').hidden = !one;
  $('#hint').textContent = one ? 'Drag to turn. Scroll or pinch to zoom.' : 'Drag to turn all four together. Pick a name for a closer look.';
  history.replaceState(null, '', one ? `#${id}` : location.pathname + location.search);
}
function hold(on) { still = on; $('#still').setAttribute('aria-pressed', on); }
const face = (deg) => { const d = euclideanModulo(deg - view.toYaw + 180, 360) - 180; view.toYaw += d; };

const touches = new Map(); let pinch = 0;
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; stage.setPointerCapture(e.pointerId); touches.set(e.pointerId, e); pinch = 0; });
stage.addEventListener('pointermove', (e) => {
  const was = touches.get(e.pointerId); if (!was) return; touches.set(e.pointerId, e);
  if (touches.size > 1) { const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) zoom(d / pinch); pinch = d; return; }
  view.toYaw += (e.clientX - was.clientX) * 0.5; view.toTilt = clamp(view.toTilt + (e.clientY - was.clientY) * 0.2, -4, 38);
});
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => { touches.delete(e.pointerId); pinch = 0; });
const zoom = (k) => { if (shown.length === 1) view.toZoom = clamp(view.toZoom * k, 1, 2.6); };
stage.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') view.toYaw -= 15; else if (e.key === 'ArrowRight') view.toYaw += 15; else if (e.key === 'Escape') choose(); else if (CAST[e.key - 1]) choose(CAST[e.key - 1].id); else return; e.preventDefault();
});
for (const b of document.querySelectorAll('[data-yaw]')) b.onclick = () => { face(+b.dataset.yaw); view.toTilt = 5; };
$('#still').onclick = () => hold(!still); $('#all').onclick = () => { const was = shown[0]; choose(); was.pick.focus(); };
addEventListener('hashchange', () => choose(location.hash.slice(1)));

let last = performance.now(), time = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const k = 1 - Math.exp(-dt * 12);
  view.yaw += (view.toYaw - view.yaw) * k; view.tilt += (view.toTilt - view.tilt) * k; view.zoom += (view.toZoom - view.zoom) * k;
  stage.setAttribute('aria-valuenow', Math.round(euclideanModulo(view.toYaw, 360)) % 360);
  if (!still) { time += dt; U.uTime.value = time; for (const c of CAST) c.doll.update(time + c.beat, dt, { stand: true }); }
  else for (const c of CAST) { c.doll.update(9, dt, { stand: true }); c.doll.head.rotation.set(0, 0, 0); } // arms down, facing front, still blinking

  const pr = Math.min(devicePixelRatio, 2); if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
  const size = renderer.getSize(new THREE.Vector2()); if (size.x !== innerWidth || size.y !== innerHeight) renderer.setSize(innerWidth, innerHeight, false);
  renderer.setScissor(0, 0, innerWidth, innerHeight); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.clear();
  for (const c of shown) {
    const r = c.box.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    const f = Math.tan(degToRad(camera.fov / 2)), d = 1 + Math.max(1.98 / f, 1.36 / (f * camera.aspect)) / view.zoom, a = degToRad(view.tilt), y = THREE.MathUtils.lerp(1.66, 2.0, clamp(view.zoom - 1, 0, 1));
    camera.position.set(0, y + Math.sin(a) * d, Math.cos(a) * d); camera.lookAt(0, y, 0);
    renderer.setViewport(r.left, innerHeight - r.bottom, r.width, r.height); renderer.setScissor(r.left, innerHeight - r.bottom, r.width, r.height);
    c.turn.rotation.y = degToRad(view.yaw); c.turn.visible = true; renderer.render(scene, camera); c.turn.visible = false;
  }
  requestAnimationFrame(frame);
}
choose(location.hash.slice(1)); if (matchMedia('(prefers-reduced-motion: reduce)').matches) hold(true);
requestAnimationFrame(frame);
