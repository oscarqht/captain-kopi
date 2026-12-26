import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAPHICS, outputScale, framePacer, lightDevice, flightResolution, streetResolution, frameWindow } from '../src/performance.js';

test('dense and large screens stay within the selected output pixel budget', () => {
  for (const profile of Object.values(GRAPHICS)) {
    for (const [w, h, dpr] of [[1512, 900, 2], [3840, 2160, 1], [390, 844, 1]]) {
      const scale = outputScale(profile, w, h, dpr);
      assert.ok(w * h * scale * scale <= profile.pixels + 1);
      assert.ok(scale > 0 && scale <= Math.min(dpr, profile.dpr));
    }
  }
  assert.equal(outputScale(GRAPHICS.full, 1512, 900, 2), 1.5);
  assert.equal(outputScale(GRAPHICS.low, 1280, 720, 2), 1);
});

test('street blending keeps its resolution at the 30 fps target and reacts to slower frames', () => {
  const ratio = streetResolution(1, GRAPHICS.low.fps);
  for (let i = 0; i < 120; i++) assert.equal(ratio(1000 / 30), 1);
  assert.equal(ratio(46), 0.9);
  assert.equal(ratio(), 0.9);
  for (let i = 0; i < 5; i++) assert.equal(ratio(33.4), 0.9);
  assert.ok(ratio(33.4) > 0.9);
  for (let i = 0; i < 20; i++) ratio(65);
  assert.equal(ratio(), 0.5);
});

test('street ignores two warm-up windows and preserves the uncapped dense-display starting ratio', () => {
  for (const fps of [GRAPHICS.balanced.fps, GRAPHICS.full.fps]) {
    const ratio = streetResolution(1, fps);
    assert.equal(ratio(), 1);
    assert.equal(ratio(40), 1);
    assert.equal(ratio(40), 1);
    assert.equal(ratio(40), 0.8);
  }
  assert.equal(streetResolution(1.5, 0)(), 0.7);
});

test('game cadence respects the chosen rate on standard and high-refresh panels', () => {
  for (const hz of [30, 60, 90, 120, 144]) {
    for (const fps of [0, 20, 30, 60]) {
      const pacer = framePacer();
      let draws = 0;
      for (let i = 0; i < 10 * hz; i++) {
        if (pacer.due(5000 + 1000 * i / hz + (i % 2) * 0.1, fps)) draws++;
      }
      assert.equal(draws, 10 * Math.min(hz, fps || hz), hz + ' Hz at ' + fps + ' fps');
    }
  }
});

test('a balanced mobile flight uses all 60 display ticks even with whole-ms timestamps and jitter', () => {
  for (const offsets of [[0], [0, -1, 1, 0, 2, -1, -2, 0]]) {
    const pacer = framePacer();
    for (let i = 0; i < 3600; i++) {
      const t = 5000 + Math.round(1000 * i / 60) + offsets[i % offsets.length];
      assert.ok(pacer.due(t, 60, true), 'missed display tick ' + i);
    }
  }
});

test('mobile pacing keeps high refresh capped and does not replay a stall or change low power', () => {
  for (const hz of [30, 59.94, 60.002, 62.5, 75, 90, 119.88, 120, 144, 240]) {
    const pacer = framePacer(), ticks = Math.round(hz * 120);
    const frames = [];
    for (let i = 0; i < ticks; i++) {
      const t = 5000 + Math.round(1000 * i / hz);
      if (pacer.due(t, 60, true)) frames.push(t);
    }
    const expected = hz === 119.88 ? Math.ceil(ticks / 2) : Math.min(ticks, 7200);
    assert.equal(frames.length, expected, hz + ' Hz');
    if (hz === 119.88 || hz === 120) {
      for (let i = 1; i < frames.length; i++) assert.ok([16, 17].includes(frames[i] - frames[i - 1]));
    }
  }
  const paced = framePacer();
  assert.deepEqual([100, 116, 224, 232, 241, 249].filter(t => paced.due(t, 60, true)), [100, 116, 224, 241]);
  paced.reset();
  assert.deepEqual([250, 267, 283, 300, 317].filter(t => paced.due(t, 30, true)), [250, 283, 317]);
});

test('fractional refresh drift does not turn 30 fps into alternating long and short frames', () => {
  for (const hz of [59.94, 60.002, 119.88, 120.004]) {
    const pacer = framePacer(), stride = Math.round(hz / 30);
    for (let i = 0; i < 180 * hz; i++) {
      const timestamp = 5000 + Math.round(10000 * i / hz) / 10;
      assert.equal(pacer.due(timestamp, 30), i % stride === 0, hz + ' Hz at tick ' + i);
    }
  }
});

test('a missed display tick at 30 fps does not force a 16 ms catch-up frame', () => {
  const pacer = framePacer();
  const ticks = [100, 116.7, 150, 166.7, 183.3, 200, 216.7];
  assert.deepEqual(ticks.filter(t => pacer.due(t, 30)), [100, 150, 183.3, 216.7]);
});

test('a stall drops missed frames and a reset draws immediately on resume', () => {
  const pacer = framePacer();
  assert.ok(pacer.due(100, 30));
  assert.ok(!pacer.due(117, 30));
  assert.ok(pacer.due(555, 30));
  assert.ok(!pacer.due(571, 30));
  pacer.reset();
  assert.ok(pacer.due(572, 30));
});

test('an intentional 30 fps cap does not trigger repeated resolution drops', () => {
  const ratio = flightResolution(1, 30);
  for (let i = 0; i < 100; i++) assert.equal(ratio(1000 / 30), 1);
  assert.equal(ratio(50), 0.8);
  for (let i = 0; i < 8; i++) ratio(1000 / 30);
  assert.equal(ratio(1000 / 30), 1);
  assert.equal(flightResolution(1, 0)(25), 0.8);
});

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
