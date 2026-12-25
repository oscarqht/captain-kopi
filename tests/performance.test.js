import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightDevice, flightResolution, frameWindow } from '../src/performance.js';

test('quality hints allow unknown memory and select touch or constrained devices', () => {
  const desktop = { coarse: false, cores: 8, maxTextureSize: 16384 };
  assert.equal(lightDevice(desktop), false);
  for (const hint of [{ coarse: true }, { cores: 4 }, { memory: 4 }, { maxTextureSize: 4096 }]) {
    assert.equal(lightDevice({ ...desktop, ...hint }), true);
  }
});

test('a screen change drops stale samples and a lone 250 ms stall does not force a step', () => {
  const window = frameWindow();
  for (let i = 0; i < 19; i++) assert.equal(window.sample(0.08), undefined);
  window.reset();
  window.sample(0.25);
  let ms;
  for (let i = 0; i < 100 && !ms; i++) ms = window.sample(1 / 60);
  assert.ok(ms > 16 && ms < 18);
  assert.equal(flightResolution(1)(ms), 1);
});

test('flight downscales in bounded steps and never supersamples the output', () => {
  const ratio = flightResolution(1);
  assert.equal(ratio(24), 0.8);
  assert.equal(ratio(26), 0.6);
  assert.equal(ratio(42), 0.6);
  assert.equal(flightResolution(1)(40), 0.6);
  assert.equal(flightResolution(0.5)(40), 1);
  const retina = flightResolution(1.5);
  retina(40);
  assert.ok(Math.abs(retina(40) * 1.5 - 0.6) < 1e-6);
});

test('60 Hz recovery requires sustained headroom and backs off after a failed probe', () => {
  const ratio = flightResolution(1);
  ratio(24);
  for (let i = 0; i < 7; i++) assert.equal(ratio(16.7), 0.8);
  assert.equal(ratio(20), 0.8);
  for (let i = 0; i < 7; i++) assert.equal(ratio(16.7), 0.8);
  assert.equal(ratio(16.7), 1);
  assert.equal(ratio(26), 0.8);
  for (let i = 0; i < 15; i++) assert.equal(ratio(16.7), 0.8);
  assert.equal(ratio(16.7), 1);
});
