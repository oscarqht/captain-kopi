import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DepthTexture, PerspectiveCamera, WebGLRenderTarget } from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { CityShadow } from '../src/env.js';

function flightSun(maxSize = 4096) {
  const sun = new SunLight(), s = sun.shadow;
  sun.position.set(1, 2, 1);
  sun.updateMatrixWorld();
  CityShadow.attach(sun, { mapSize: 2048, maxSize });
  // Match the renderer's atlas after the street warm-up, without needing a GPU.
  s.map = new WebGLRenderTarget(4096, 2048, { depthTexture: new DepthTexture(4096, 2048) });
  s.setStreet(false);
  return sun;
}

test('reusing a city shadow preserves its depth and projection while the plane moves', () => {
  const sun = flightSun(), s = sun.shadow, camera = new PerspectiveCamera();
  const draw = (x, skip) => {
    s.focus.set(x, 300, 0);
    camera.position.copy(s.focus);
    camera.updateMatrixWorld();
    s.drawing = true;
    s.skip = skip;
    s.turn();
    s.updateMatrices(sun, camera);
    return s._matrices.map(m => m.clone());
  };
  const [near, far] = draw(0, true);
  assert.equal(s.getViewportCount(), 2);
  const [moving, cached] = draw(60, true);
  assert.equal(s.getViewportCount(), 1);
  assert.equal(s.map.scissorTest, true);
  assert.deepEqual(s.map.scissor.toArray(), [0, 0, 2048, 2048]);
  assert.ok(!moving.equals(near));
  assert.ok(cached.equals(far));
  const [, fresh] = draw(120, false);
  assert.ok(!fresh.equals(far));
  assert.equal(s.map.scissorTest, false);
});

test('switching profiles and visiting the street keeps depth and colour sizes in sync', () => {
  for (const maxSize of [2048, 4096]) {
    const s = flightSun(maxSize).shadow;
    const check = (n, count) => {
      assert.deepEqual([s.map.width, s.map.height], [n * count, n]);
      const { width, height } = s.map.depthTexture.image;
      assert.deepEqual([width, height], [n * count, n]);
      assert.equal(s.whole, true);
    };
    s.setFlightSize(1536);
    check(1536, 2);
    s.setStreet(true);
    check(Math.min(3072, maxSize), 3);
    s.streetSize = 1536;
    s.setStreet(true);
    check(1536, 3);
    s.streetSize = 4096;
    s.setStreet(true, 4096);
    check(1365, 3);
    s.setStreet(false);
    check(1536, 2);
    s.setFlightSize(4096);
    check(maxSize, 2);
  }
});

test('street keeps the fixed and middle shadow projections when only the near map refreshes', () => {
  const sun = flightSun(), s = sun.shadow, camera = new PerspectiveCamera();
  s.streetSize = 1536;
  s.setStreet(true);
  s.drawing = true;
  s.still = true;
  s.fence(false);
  s.updateMatrices(sun, camera);
  const fixed = s._matrices[2].clone();
  assert.deepEqual(s.map.scissor.toArray(), [3072, 0, 1536, 1536]);
  s.still = false;
  s.skip = true;
  s.turn();
  s.updateMatrices(sun, camera);
  assert.equal(s.getViewportCount(), 2);
  const [near, mid] = s._matrices.map(m => m.clone());
  camera.position.set(17, 2, 0);
  camera.updateMatrixWorld();
  s.turn();
  s.updateMatrices(sun, camera);
  assert.deepEqual(s.map.scissor.toArray(), [0, 0, 1536, 1536]);
  assert.ok(!near.equals(s._matrices[0]));
  assert.ok(mid.equals(s._matrices[1]));
  assert.ok(fixed.equals(s._matrices[2]));
});
