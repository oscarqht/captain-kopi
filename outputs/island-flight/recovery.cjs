// Corrupt just the first shared distant map cell, hold a near-sector
// response through an eviction, then visit five areas in three cycles.
const assert = require('node:assert/strict');
const { offline } = require('../heartlands/browser.cjs');
const [root, out, profile = 'desktop'] = process.argv.slice(2);
let fault = false, held = false, release;
const delay = new Promise(r => { release = r; });
async function intercept(route, url) {
  if (!fault && url.pathname === '/island/far/2_0.bin') {
    fault = true;
    await route.fulfill({ contentType: 'text/html', body: '<html>Wrong payload</html>' });
    return true;
  }
  if (!held && url.pathname === '/island/s/02_06.bin') {
    held = true;
    await delay;
    await route.abort('aborted').catch(() => {});
    return true;
  }
}

async function verify({ page, metadata, save }) {
  await page.evaluate(() => {
    __kopi.S.manual = true;
    document.querySelector('#goFlight').click();
  });
  await page.waitForFunction(() => __kopi.island.state === 'open');
  const fallback = await page.evaluate(async () => {
    const k = __kopi, { island, fly, camera, field } = k;
    document.querySelector('#goFree').click();
    const north = island.sectors.find(s => s.c === 10 && s.r === 2);
    const west = island.sectors.find(s => s.c === 2 && s.r === 6);
    window.visit = async (x, z, done) => {
      fly.set(x, 95, z, 0, 0, 0);
      const start = performance.now();
      for (;;) {
        island.supply(1 / 30, fly);
        const near = island.sectors.flatMap(s => s.plan?.tiles.filter(t =>
          !t.empty && Math.hypot(x - t.x, z - t.z) <= 500) || []);
        const elapsed = performance.now() - start;
        if (done ? done() : elapsed > 570 && !island.chores && field.sector(x, z)?.fade === 1 &&
            near.length && near.every(t => t.meshes)) {
          camera.position.copy(fly.pos);
          camera.lookAt(x, 10, z - 99);
          camera.updateMatrixWorld();
          for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
          k.render(0);
          return near;
        }
        if (elapsed > 30000) throw Error('Visit timeout ' + [x, z, north.state, north.remote.state, west.state]);
        await new Promise(r => setTimeout(r, 9));
      }
    };
    const at = [-2780, -15940];
    await visit(...at, () => north.remote.state === 'failed' && north.state === 'ready');
    const backups = north.plan.tiles.filter(t => t.source === 'far');
    let samples = 0;
    for (const tile of backups) {
      if (tile.meshes || tile.patch || !north.bases.get(tile.id).mesh.visible) throw Error('No backup ' + tile.id);
      for (let i = 0; i < tile.original.length; i += 2) {
        if (north.roofs[tile.original[i]] < tile.original[i + 1]) throw Error('Lost original roof');
        samples++;
      }
    }
    const start = performance.now();
    await visit(...at, () => north.remote.state === 'ready');
    const restored = (await visit(...at)).filter(t => t.source === 'far');
    for (const t of backups) if (north.bases.get(t.id).mesh.visible) throw Error('Duplicate ' + t.id);
    const retry = Math.round(performance.now() - start);
    // Capture the count now. Eviction below clears the same tile objects.
    const paired = restored.filter(t => t.patch && t.paired).length;
    if (!paired || paired !== restored.length) throw Error('Partial recovery ' + [paired, restored.length]);
    const dropped = island.log.dropped;
    await visit(-23503, -5824, () => west.state === 'loading');
    await visit(...at, () => west.state === 'idle' && island.log.dropped > dropped);
    return { homes: north.remote.homes.size, backups: backups.length, pilot: backups.filter(t => !t.id.includes('/')).length,
      samples, retry, paired, dropped: island.log.dropped - dropped };
  });
  release();
  console.log('After retry', fallback);
  assert.ok(fault && held && fallback.homes > 1 && fallback.pilot > 0 && fallback.backups > fallback.pilot);
  assert.ok(fallback.samples && fallback.paired > 0 && fallback.dropped > 0);
  const tours = await page.evaluate(async () => {
    const { island, renderer } = __kopi;
    const data = [], watched = new Set();
    let previous = [], tracked = 0, disposed = 0;
    for (let i = 0; i < 3; i++) {
      const row = [];
      for (const [x, z] of [[-23503, -5824], [9594, -7623], [-7639, -2630], [-2780, -15940], [7727, -2285]]) {
        const active = await window.visit(x, z);
        for (const m of previous) if (m.parent || watched.has(m)) throw Error('Did not retire ' + m.name);
        const keys = new Set(active.map(t => t.id));
        if (keys.size !== active.length) throw Error('Duplicate tile');
        previous = active.flatMap(t => t.meshes);
        for (const m of previous) {
          watched.add(m);
          tracked++;
          m.geometry.addEventListener('dispose', () => { if (watched.delete(m)) disposed++; });
        }
        const indices = previous.reduce((n, m) => n + m.geometry.index.count, 0);
        row.push({ x, z, tiles: active.length, meshes: previous.length, triangles: indices / 3,
          blocks: active.reduce((n, t) => n + t.blocks.length, 0), memory: { ...renderer.info.memory } });
      }
      data.push(row);
    }
    await window.visit(-23503, -5824);
    return { data, tracked, disposed, attached: previous.filter(m => m.parent).length, log: island.log };
  });
  save('recovery.json', JSON.stringify({ ...metadata, fallback, ...tours }, null, 2) + '\n');
  console.log(fallback, tours.tracked, tours.disposed, tours.log.failed);
  assert.equal(tours.log.failed, 1);
  assert.equal(tours.tracked, tours.disposed);
  assert.equal(tours.attached, 0);
  const counts = tours.data.map(row => row.map(({ memory, ...counts }) => counts));
  assert.deepEqual(counts[0], counts[1]);
  assert.deepEqual(counts[1], counts[2]);
  assert.equal(metadata.warnings.filter(m => /Map cell 2,0 did not load/.test(m)).length, 1);
}
offline(root, out, profile, verify, intercept).catch(e => { release(); console.error(e); process.exitCode = 1; });
