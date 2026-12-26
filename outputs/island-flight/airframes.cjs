// node outputs/island-flight/airframes.cjs <build> <new folder> desktop|touch
// Supplement the 12 m centreline probes with a conservative box around
// each complete vehicle. Controlled physics steps, independent of timing.
const { readFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const [root, out, profile] = process.argv.slice(2);

async function survey({ ride, hills }) {
  const { THREE, fly, fleet, setRide, STARTS, island, field } = window.__kopi;
  setRide(ride);
  fleet.seat();
  const model = fleet.ride.root;
  model.position.set(0, 0, 0);
  model.quaternion.identity();
  model.updateMatrixWorld(true);
  const body = new THREE.Box3().setFromObject(model, true);
  const pose = new THREE.Matrix4(), unit = new THREE.Vector3(1, 1, 1);
  const box = new THREE.Box3(), swept = new THREE.Box3(), aligned = new THREE.Box3();
  const axes = new THREE.Matrix4(), padding = new THREE.Vector3(1, 0, 1);
  // Enclose every pose in both the map axes and the axes of the first
  // heading of this three-step sweep. Keep the same axes throughout a turn.
  function samplePose(reset = false) {
    if (reset) {
      axes.makeRotationY(fly.heading);
      swept.makeEmpty();
      aligned.makeEmpty();
    }
    pose.compose(fly.pos, fly.quat, unit);
    swept.union(box.copy(body).applyMatrix4(pose));
    aligned.union(box.copy(body).applyMatrix4(pose.premultiply(axes)));
  }

  async function ready() {
    const start = performance.now(), { x, z } = fly.pos;
    for (;;) {
      island.supply(1 / 30, fly);
      const elapsed = performance.now() - start;
      const here = field.sector(x, z);
      if (elapsed > 230 && here?.state === 'ready' && here.fade === 1 && !island.chores &&
        !island.sectors.some(s => s.plan?.tiles.some(t =>
          !t.empty && !t.meshes && Math.hypot(t.x - x, t.z - z) < 440))) return;
      if (elapsed > 30000) throw Error('Map did not settle at ' + [x, z]);
      await new Promise(resolve => setTimeout(resolve, 8));
    }
  }

  function clearance(record) {
    // The corners of a map-aligned box can reach well beyond a diagonal
    // wing. Require a separating axis for the ENTIRE metre cell, with an
    // extra metre around the swept vehicle in both coordinate systems.
    const { min, max } = swept.expandByVector(padding);
    const c = axes.elements[0], s = axes.elements[8];
    const half = 0.5 * (Math.abs(c) + Math.abs(s));
    let top = 0;
    for (const x of [min.x, max.x]) for (const z of [min.z, max.z])
      if (!field.sector(x, z)) throw Error('Missing sector ' + [x, z]);
    for (let z = Math.floor(min.z); z <= max.z; z++) {
      for (let x = Math.floor(min.x); x <= max.x; x++) {
        const h = field.top(x + 0.5, z + 0.5);
        if (h <= top && min.y - h > 0.8) continue;
        const u = (x + 0.5) * c + (z + 0.5) * s;
        const v = (z + 0.5) * c - (x + 0.5) * s;
        const separation = Math.max(aligned.min.x - u, u - aligned.max.x,
          aligned.min.z - v, v - aligned.max.z) - half;
        if (min.y - h <= 0.8 && separation < record.side) {
          record.side = separation;
          record.cell = [x, z, h];
        }
        if (separation <= 1) top = Math.max(top, h);
      }
    }
    // Upper bound on world.js groundHeight over the whole rectangle.
    let terrain = 0;
    for (const [x, z, rx, rz, h] of hills) {
      const d = (Math.max(0, min.x - x, x - max.x) / rx) ** 2 + (Math.max(0, min.z - z, z - max.z) / rz) ** 2;
      if (d < 1) terrain += h * (1 - d) ** 2;
    }
    return min.y - Math.max(top, terrain);
  }

  async function run({ id, at, route }, guided) {
    fly.set(...at, 70, 0.58);
    fly.ix = fly.iy = 0;
    const altitude = route?.climb ? route.climb + fly.rig.float : at[1];
    const path = guided && route.path;
    let next = 1, margin = Infinity, seconds, i = 0;
    const record = { side: Infinity };
    samplePose(true);
    while (guided ? next < path.length : i < 3600) {
      if (i >= 10800) throw Error('Missed turn on ' + id);
      if (i % 240 === 0) await ready();
      const command = { x: 0, y: 0, t: 0, boost: false };
      if (guided) {
        const [x, z] = path[next];
        const yaw = Math.atan2(x - fly.pos.x, fly.pos.z - z) - fly.heading;
        const aim = fly.heading + Math.atan2(Math.sin(yaw), Math.cos(yaw));
        Object.assign(command, fly.toward(aim, Math.min(0.16, (altitude - fly.pos.y) / 185)));
      }
      const event = fly.step(1 / 60, command);
      if (event) throw Error([ride, id, i, event].join(' '));
      i++;
      samplePose();
      if (guided && Math.hypot(fly.pos.x - path[next][0], fly.pos.z - path[next][1]) <
        (next === path.length - 1 ? 50 : 155)) next++;
      if (i % 3 === 0 || guided && next === path.length) {
        const gap = clearance(record);
        if (gap < margin) { margin = gap; seconds = i / 60; }
        samplePose(true);
      }
    }
    return { margin: +margin.toFixed(2), atSecond: +seconds.toFixed(2), steps: i,
      side: record.cell ? Math.floor(record.side * 100) / 100 : null, cell: record.cell || null };
  }

  const neutral = {}, guided = {};
  for (const start of STARTS) if (start.route || ['tuas','marine-drive','macpherson','seafront'].includes(start.id)) {
    neutral[start.id] = await run(start, false);
    if (start.route) guided[start.id] = await run(start, true);
  }
  return { min: body.min.toArray(), max: body.max.toArray(), neutral, guided, failed: island.log.failed };
}

function check({ vehicles, errors }) {
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(vehicles).sort(), ['banana', 'carpet', 'plane', 'roadster']);
  for (const [name, v] of Object.entries(vehicles)) {
    assert.equal(v.failed, 0);
    assert.ok(v.max.every((n, i) => n > v.min[i]));
    if (name === 'plane') assert.ok(v.max[0] - v.min[0] >= 13.39);
    for (const [mode, trials] of Object.entries({ neutral: v.neutral, guided: v.guided })) {
      const list = Object.values(trials);
      assert.equal(list.length, mode === 'neutral' ? 12 : 8);
      for (const [id, t] of Object.entries(trials)) {
        const label = [name, mode, id].join(' ');
        assert.ok(t.margin > 0.8 && t.atSecond > 0 && t.atSecond <= t.steps / 60 + 0.01, label);
        assert.ok(t.side === null ? t.cell === null : t.side >= 1 && t.cell?.length === 3, label);
        assert.ok(mode === 'neutral' ? t.steps === 3600 : t.steps > 0 && t.steps < 10800, label);
      }
      console.log(name, mode, 'lowest margin', Math.min(...list.map(t => t.margin)));
    }
  }
}

async function main() {
  if (root === '--check') return check(JSON.parse(readFileSync(out)));
  assert.ok(out && !existsSync(out) && ['desktop', 'touch'].includes(profile));
  const { HILLS } = await import('../../src/world.js');
  const { offline } = require('../heartlands/browser.cjs');
  await offline(root, out, profile, async ({ page, save, metadata }) => {
    await page.evaluate(() => {
      window.__kopi.S.manual = true;
      document.querySelector('#goFlight').click();
    });
    await page.waitForFunction(() => __kopi.island.state === 'open');
    const ids = await page.evaluate(() => {
      document.querySelector('#goFree').click();
      return __kopi.FLEET.map(d => d.id);
    });
    const vehicles = {};
    for (const ride of ids) {
      vehicles[ride] = await page.evaluate(survey, { ride, hills: HILLS });
      console.log(ride, vehicles[ride].min, vehicles[ride].max);
    }
    const report = { ...metadata, vehicles };
    save('airframes.json', JSON.stringify(report, null, 2) + '\n');
    check(report);
  });
}
main().catch(e => { console.error(e); process.exitCode = 1; });
