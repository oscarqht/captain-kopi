// node outputs/island-flight/check-walls.cjs <build> <new folder> <desktop entries.json>
// node outputs/island-flight/check-walls.cjs --check <wings.json> <desktop entries.json>
// Independently check actual walls along the neutral-stick flights in verify.cjs.
// Measure box padding in aircraft coordinates, capped at 15 m. This is a lower
// bound on clearance to static building surfaces, not a distance to the ground.
const { existsSync, readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const [root, out, starts] = process.argv.slice(2);
const record = JSON.parse(readFileSync(starts));
const { entries } = record;
assert.equal(record.profile, 'desktop');
assert.equal(Object.keys(entries).length, 12);

async function checkSegment({ id, entry, body }) {
  const { THREE, STARTS, fly, island, field, camera, city, render } = window.__kopi;
  const [x, y, z, a] = STARTS.find(p => p.id === id).at;
  const [X, Y, Z] = entry.sweep.end;
  const length = Math.hypot(X - x, Z - z);
  const sin = Math.sin(a), cos = Math.cos(a);
  if (Math.abs((X - x) * cos + (Z - z) * sin) > 0.001 || Math.abs(Y - y) > 0.001)
    throw Error('Non-straight route ' + id);
  const transform = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  const world = transform.clone().invert(), tri = new THREE.Triangle();
  const splits = Math.ceil(length / 265);
  let nearest = 15, obstacle = null, meshes = 0, triangles = 0, passes = 0, draws = 0;
  for (let i = 0; i < splits; i++) {
    // Load each span from its midpoint. Extrude the vehicle along the
    // whole span so a narrow parapet cannot fall between two sample points.
    const l0 = length * i / splits, l1 = length * (i + 1) / splits;
    const centre = (l0 + l1) / 2;
    const box = new THREE.Box3(new THREE.Vector3(...body.min), new THREE.Vector3(...body.max));
    box.min.z -= l1;
    box.max.z -= l0;
    const probe = box.clone().expandByScalar(nearest);
    const region = probe.clone().applyMatrix4(world);
    const u = x + centre * sin, v = z - centre * cos;
    fly.set(u, y, v, a, 70, 0.58);
    const started = performance.now();
    for (;;) {
      island.supply(1 / 30, fly);
      const dt = performance.now() - started;
      if (dt > 300 && field.sector(u, v)?.fade === 1 && !island.chores &&
        ![...island.cells, ...island.sectors].some(s => s.state === 'loading' || s.state === 'building') &&
        !island.sectors.some(s => s.plan?.tiles.some(t =>
          !t.empty && !t.meshes && Math.hypot(t.x - u, t.z - v) < 465))) break;
      if (dt > 30000) throw Error('Map not ready at ' + [u, v]);
      await new Promise(done => setTimeout(done, 8));
    }
    camera.position.copy(fly.pos);
    camera.lookAt(u + 70 * sin, y, v - 70 * cos);
    camera.updateMatrixWorld(true);
    for (let j = 0; j < 6; j++) island.update(0, fly, camera, true);
    render(0);
    draws++;
    for (const group of [island.group, city.group]) group.traverseVisible(obj => {
      const g = obj.geometry;
      if (!obj.isMesh || obj.isInstancedMesh || !g?.index || (!g.attributes.aWall && !g.attributes.aStuff)) return;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingBox.clone().applyMatrix4(obj.matrixWorld).intersectsBox(region)) return;
      meshes++;
      const local = transform.clone().multiply(obj.matrixWorld);
      const p = g.attributes.position, index = g.index.array;
      for (let j = 0; j < index.length; j += 3) {
        const a = index[j], b = index[j + 1], c = index[j + 2];
        if (a === b || b === c || a === c) continue;
        triangles++;
        tri.a.fromBufferAttribute(p, a).applyMatrix4(local);
        tri.b.fromBufferAttribute(p, b).applyMatrix4(local);
        tri.c.fromBufferAttribute(p, c).applyMatrix4(local);
        if (Math.max(tri.a.y, tri.b.y, tri.c.y) < probe.min.y ||
            Math.min(tri.a.y, tri.b.y, tri.c.y) > probe.max.y ||
            Math.max(tri.a.x, tri.b.x, tri.c.x) < probe.min.x ||
            Math.min(tri.a.x, tri.b.x, tri.c.x) > probe.max.x) continue;
        passes++;
        if (!probe.intersectsTriangle(tri)) continue;
        // Reduce the bound to the largest observed collision-free padding.
        let lo = 0, hi = nearest;
        for (let k = 0; k < 16; k++) {
          const trial = (lo + hi) / 2;
          if (probe.copy(box).expandByScalar(trial).intersectsTriangle(tri)) hi = trial;
          else lo = trial;
        }
        nearest = lo;
        obstacle = { segment: i, along: [l0, l1], name: obj.name || 'base', vertex: tri.a.toArray() };
        probe.copy(box).expandByScalar(nearest);
      }
    });
  }
  return { length, splits, draws, meshes, triangles, passes, margin: Math.floor(nearest * 100) / 100,
    obstacle, failed: island.log.failed };
}

function check({ errors, bytes, gzip, body, reports }) {
  assert.deepEqual(errors, []);
  assert.deepEqual([bytes, gzip], [record.bytes, record.gzip]);
  assert.ok(body.max[0] - body.min[0] > 13.4);
  assert.deepEqual(Object.keys(reports).sort(), Object.keys(entries).sort());
  for (const [id, r] of Object.entries(reports)) {
    const { at, sweep } = entries[id];
    assert.ok(Math.abs(r.length - Math.hypot(at[0] - sweep.end[0], at[2] - sweep.end[2])) < 0.001, id);
    assert.equal(r.splits, Math.ceil(r.length / 265));
    assert.equal(r.draws, r.splits);
    assert.ok(r.margin > 0.8 && r.meshes && r.triangles && !r.failed, id);
    console.log(id, r.margin, r.obstacle?.name || 'clear to 15 m', r.triangles);
  }
}

async function run({ page, save, metadata }) {
  await page.evaluate(() => {
    __kopi.S.manual = true;
    document.querySelector('#goFlight').click();
    __kopi.setRide('plane');
  });
  await page.waitForFunction(() => __kopi.island.state === 'open');
  const body = await page.evaluate(() => {
    document.querySelector('#goFree').click();
    const { THREE, fleet } = window.__kopi;
    const model = fleet.ride.root;
    model.position.set(0, 0, 0);
    model.quaternion.identity();
    model.updateMatrixWorld(true);
    const actual = new THREE.Box3().setFromObject(model, true);
    return { min: actual.min.toArray(), max: actual.max.toArray() };
  });
  const reports = {};
  for (const id of ['r5', 'r6', ...Object.keys(entries).filter(v => !['r5', 'r6'].includes(v))])
    reports[id] = await page.evaluate(checkSegment, { id, entry: entries[id], body });
  const result = { ...metadata, body, reports };
  save('wings.json', JSON.stringify(result, null, 2) + '\n');
  check(result);
}

if (root === '--check') check(JSON.parse(readFileSync(out)));
else {
  assert.ok(out && !existsSync(out), 'Use a new folder');
  require('../heartlands/browser.cjs').offline(root, out, 'desktop', run)
    .catch(e => { console.error(e); process.exitCode = 1; });
}
