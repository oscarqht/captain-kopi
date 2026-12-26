// Interrupt exactly two map reads, inside the browser only. Exercise the
// worker's decoder, normal retry delay, eviction and a clean second visit.
const { offline } = require('./browser.cjs');
const assert = require('node:assert/strict');
const probes = require('./probes.json');
const [root, out] = process.argv.slice(2);
let fault = false, interrupted = false, release;
const hold = new Promise(r => { release = r; });

async function intercept(route, url) {
  if (!fault && url.pathname === '/island/far/2_0.bin') {
    fault = true;
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<html>Wrong file</html>' });
    return true;
  }
  if (!interrupted && url.pathname === '/island/s/11_06.bin') {
    interrupted = true;
    await hold;
    // The flight has turned away and cancelled the request.
    await route.abort('aborted').catch(() => {});
    return true;
  }
}

async function check({ page, save, metadata }) {
  await page.evaluate(() => {
    __kopi.S.manual = true;
    document.querySelector('#goFlight').click();
  });
  await page.waitForFunction(() => __kopi.island.state === 'open');
  const first = await page.evaluate(async probes => {
    const k = window.__kopi, { island, fly, camera, field, THREE } = k;
    document.querySelector('#goFree').click();
    const yi = island.sectors.find(s => s.remote), toa = island.sectors.find(s => s.c === 11 && s.r === 6);
    window.yi = yi;
    window.toa = toa;
    window.reach = async (p, condition) => {
      fly.set(...p, 0, 0, 0);
      const start = performance.now();
      while (!condition()) {
        island.supply(1 / 60, fly);
        if (performance.now() - start > 30000) throw Error('Map timeout ' + [yi.state, yi.remote.state, toa.state]);
        await new Promise(r => setTimeout(r, 10));
      }
      camera.position.copy(fly.pos);
      camera.lookAt(p[0], 0, p[2] - 80);
      camera.updateMatrixWorld();
      island.update(0, fly, camera, true);
      k.render(0);
    };
    const north = [-2780, 80, -15940];
    await reach(north, () => yi.remote.state === 'failed' && yi.state === 'ready' &&
      yi.plan.tiles.every(t => t.source === 'near' ? t.meshes : !t.meshes));
    const standins = {};
    for (const t of yi.plan.tiles) {
      const m = yi.bases.get(t.id).mesh;
      if (m.visible !== (t.source === 'far')) throw Error(t.id + ' visibility');
      if (!m.visible) continue;
      for (const n of t.blocks) {
        const [x, z, old] = probes[n];
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0));
        const roof = ray.intersectObject(m, false)[0]?.point.y;
        if (!roof || field.top(x, z) !== old) throw Error('Fallback ' + n);
        standins[n] = +roof.toFixed(2);
      }
    }
    const wait = performance.now();
    await reach(north, () => yi.remote.state === 'ready' && yi.plan.tiles.every(t => t.meshes));
    const retryMs = Math.round(performance.now() - wait);
    const hidden = [...yi.bases.values(), ...yi.remote.bases.values()].every(b => !b.mesh.visible);
    const recovered = yi.plan.tiles.flatMap(t => t.blocks).length;
    await reach([-1200, 100, -5650], () => toa.state === 'loading');
    const dropped = island.log.dropped;
    await reach(north, () => toa.state === 'idle' && island.log.dropped > dropped);
    return { standins, hidden, recovered, retryMs, dropped: island.log.dropped - dropped };
  }, probes);
  release();
  assert.ok(fault && interrupted && first.hidden && first.recovered === 14 && first.dropped > 0);
  assert.equal(Object.keys(first.standins).length, 10);
  const second = await page.evaluate(async () => {
    const { island } = __kopi;
    await reach([-1200, 90, -5810], () => toa.state === 'ready' && toa.plan.tiles.some(t => t.meshes && t.patch));
    await reach([-2780, 70, -15940], () => yi.state === 'ready' && yi.plan.tiles.every(t => t.meshes));
    return { toa: toa.state, yishun: yi.plan.tiles.flatMap(t => t.blocks).length, failed: island.log.failed };
  });
  assert.deepEqual(second, { toa: 'idle', yishun: 14, failed: 1 });
  assert.equal(metadata.warnings.filter(s => /Map cell 2,0 did not load/.test(s)).length, 1);
  save('recovery.json', JSON.stringify({ ...metadata, first, second }, null, 2) + '\n');
  console.log(first, second);
}
offline(root, out, 'touch', check, intercept, 'pilot').catch(e => { release(); console.error(e); process.exitCode = 1; });
