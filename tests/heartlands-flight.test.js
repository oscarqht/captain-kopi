import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlight } from '../src/flight.js';
import { field } from '../src/world.js';
import { course, slowestWindow } from '../outputs/heartlands/flight.js';

test('the comparison flight banks the same way at all three reversals across frame rates', t => {
  // Terrain is covered separately by the built-game probes. Here isolate the
  // steering from map availability, retaining the real input and flight physics.
  t.mock.method(field, 'isLand', () => true);
  for (const hz of [20, 30, 45, 60, 90, 120]) {
    const plane = createFlight(), path = course(plane);
    const banks = [];
    let turnAt = 0;
    for (let i = 0; i < 600 * hz; i++) {
      const before = path.turns, stick = path.steer(plane);
      if (before !== path.turns) turnAt = i + 4 * hz;
      assert.equal(plane.step(1 / hz, stick), null);
      if (i === turnAt && path.turns) banks.push(Math.sign(plane.bank));
    }
    assert.deepEqual(banks, [-1, -1, -1], hz + ' Hz');
  }
});

test('a frame stall spanning two fixed windows is counted in the sliding minimum', () => {
  const rows = Array.from({ length: 21 * 40 + 1 }, (_, i) => [25, 0, 0, i / 40])
    .filter(r => r[3] <= 8.5 || r[3] > 11.5);
  const fixed = start => rows.filter(r => r[3] > start && r[3] <= start + 10).length / 10;
  assert.equal(fixed(0), 34);
  assert.equal(fixed(10), 34);
  assert.equal(slowestWindow(rows).fps, 28);
  assert.equal(slowestWindow(rows, 1).fps, 0);
});
