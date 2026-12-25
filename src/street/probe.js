import * as THREE from 'three';

const STEP = 26; // metres before the picture is taken again

/** A picture of the street from where the player is, so paint, chrome and shop windows mirror real surroundings. Taken one face per frame. */
export function createProbe(renderer, scene, mirrors) {
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }), rig = new THREE.CubeCamera(0.5, 5000, rt), pm = new THREE.PMREMGenerator(renderer), at = new THREE.Vector3(1e9, 0, 0), next = new THREE.Vector3(); let face = 6, out = null, hour = -1, hue = -1;
  const shoot = (i, hide) => {
    if (rig.coordinateSystem !== renderer.coordinateSystem) { rig.coordinateSystem = renderer.coordinateSystem; rig.updateCoordinateSystem(); }
    const was = hide.map((o) => o.visible), target = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, cam = rig.children[i]; hide.forEach((o) => { o.visible = false; }); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt, i); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(target); renderer.shadowMap.autoUpdate = shadows; hide.forEach((o, k) => { o.visible = was[k]; });
  };
  const develop = () => { const target = renderer.getRenderTarget(), fresh = pm.fromCubemap(rt.texture); renderer.setRenderTarget(target); for (const m of mirrors) { if (!m.envMap) m.needsUpdate = true; m.envMap = fresh.texture; m.envMapIntensity = 1; } out?.dispose(); out = fresh; };
  return {
    get ready() { return !!out; },
    update(x, y, z, prepare, now) {
      if (face > 5) { const env = scene.environment?.uuid; if (!now && Math.hypot(at.x - x, at.z - z) < STEP && hour === env && hue === scene.environmentIntensity) return; hour = env; hue = scene.environmentIntensity; at.set(x, y, z); next.set(x, y, z); rig.position.copy(next); rig.updateMatrixWorld(true); face = 0; }
      const hide = prepare(); // only build the all-direction tree list when a face will be drawn
      do shoot(face++, hide); while (now && face < 6); if (face > 5) develop();
    },
  };
}
