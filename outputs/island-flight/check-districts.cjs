// node outputs/island-flight/check-districts.cjs <build> <new directory> <desktop|touch> <audit coverage.csv>
// node outputs/island-flight/check-districts.cjs --check <resident.json> <audit coverage.csv>
// A residency check, separate from the timed flights. Visit every sector
// through the production map worker, including the water and preserved core.
const { existsSync, readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const [root, out, profile, audit] = process.argv.slice(2);
const [header, ...table] = readFileSync(root === '--check' ? profile : audit, 'utf8').trimEnd().split('\n').map(row => row.split(','));

async function inspect() {
  const k = window.__kopi, { island, fly, camera, field, renderer } = k;
  document.querySelector('#goFree').click();
  const gl = renderer.getContext(), ids = new Set(), rows = [];
  const sectors = island.sectors.sort((a, b) => a.r - b.r || (a.c - b.c) * (a.r % 2 ? -1 : 1));
  const side = island.index.grid[2];
  for (const s of sectors) {
    const sector = s.c + '_' + s.r;
    const result = { sector, stops: 0, active: 0, empty: 0, blocks: 0, patches: 0, triangles: 0 };
    const visited = new Set();
    function ensure(ok, reason) { if (!ok) throw Error(sector + ' ' + reason); }

    async function visit(x, z, dir) {
      // The normal 1,100 m look-ahead at boost speed, with a small guard
      // inside the 500 m prefetch radius. No test clock or forced uploads.
      const nearby = t => Math.hypot(t.x - x - dir * Math.max(0, Math.min(1100, (t.x - x) * dir)), t.z - z) < 485;
      fly.set(x, 166, z, dir * Math.PI / 2, 140, 1);
      const start = performance.now();
      for (;;) {
        island.supply(1 / 30, fly);
        const pending = s.plan?.tiles.filter(t => nearby(t) && !t.empty && !t.meshes) || [];
        if (s.state === 'ready' && !pending.length && s.fade === 1) break;
        ensure(performance.now() - start < 30000, 'waiting for ' + [s.state, ...pending.map(t => t.id)]);
        await new Promise(resolve => setTimeout(resolve, 8));
      }
      ensure(!!s.plan === !!s.estate, 'missing recipe');
      ensure(field.sector(s.x + side / 2, s.z + side / 2) === s, 'sector not resident');
      camera.position.copy(fly.pos);
      camera.lookAt(x + dir * 155, 0, z);
      camera.updateMatrixWorld();
      for (let i = 0; i < 6; i++) island.update(0, fly, camera, true);
      k.render(0);
      ensure(!gl.isContextLost() && gl.getError() === gl.NO_ERROR && renderer.info.render.calls, 'render failed');
      result.stops++;
      for (const t of s.plan?.tiles || []) {
        if (visited.has(t.id) || !t.empty && !t.meshes) continue;
        ensure(!ids.has(t.id), 'duplicate ' + t.id);
        visited.add(t.id);
        ids.add(t.id);
        if (t.empty) { result.empty++; continue; }
        result.active++;
        result.blocks += t.blocks.length;
        if (t.patch) {
          ensure(s.patches.includes(t.patch), 'lost roof ' + t.id);
          result.patches++;
        }
        ensure(!t.blocks.length || t.patch, 'no collision ' + t.id);
        ensure(t.source !== 'far' || t.paired, 'unpaired ' + t.id);
        for (const m of t.meshes) {
          ensure(m.parent === island.group && m.geometry.index.count, 'unmounted ' + t.id);
          result.triangles += m.geometry.index.count / 3;
        }
      }
    }

    // Six parallel passes cover the 10 x 10 street bins. Estate tiles have
    // irregular centres, so also check all remaining points individually.
    for (const v of [0.5, 0.15, 0.85]) for (const dir of [1, -1]) {
      if (result.stops && visited.size === (s.plan?.tiles.length || 0)) break;
      await visit(s.x + side * (dir === 1 ? 0.15 : 0.85), s.z + side * v, dir);
    }
    for (const t of s.plan?.tiles || []) if (!visited.has(t.id)) await visit(t.x, t.z, 1);
    ensure(visited.size === (s.plan?.tiles.length || 0), 'incomplete');
    rows.push(result);
  }
  return { rows, failed: island.log.failed, requests: island.log.requests };
}

function verify(report) {
  const { rows, totals, errors, failed } = report;
  assert.deepEqual(errors, []);
  assert.equal(failed, 0);
  assert.equal(rows.length, table.length);
  assert.equal(new Set(rows.map(r => r.sector)).size, rows.length);
  let extra = 0;
  for (const row of table) {
    const expected = key => +row[header.indexOf(key)];
    const r = rows.find(r => r.sector === row[0]);
    assert.equal(r.active, expected('active'), row[0]);
    assert.equal(r.empty, expected('empty'), row[0]);
    assert.equal(r.blocks, expected('replace') + expected('pilot'), row[0]);
    // Only the live worker supplies lamp positions. streets.js draws
    // two five-sided rods and two open-bottom boxes per attached post.
    const added = r.triangles - expected('triangles');
    assert.ok(added >= 0 && added % 40 === 0, row[0] + ' geometry');
    extra += added;
  }
  assert.deepEqual(totals, sum(rows));
  console.log(rows.length, totals, 'additional lamp triangles', extra);
}
const sum = rows => Object.fromEntries(Object.keys(rows[0]).slice(1).map(key =>
  [key, rows.reduce((n, r) => n + r[key], 0)]));

if (root === '--check') {
  verify(JSON.parse(readFileSync(out, 'utf8')));
} else {
  assert.ok(out && !existsSync(out) && ['desktop', 'touch'].includes(profile));
  const { offline } = require('../heartlands/browser.cjs');
  offline(root, out, profile, async ({ page, metadata, save }) => {
    await page.evaluate(() => {
      window.__kopi.S.manual = true;
      document.querySelector('#goFlight').click();
    });
    await page.waitForFunction(() => __kopi.island.state === 'open');
    const result = await page.evaluate(inspect);
    const report = { ...metadata, totals: sum(result.rows), ...result };
    save('resident.json', JSON.stringify(report, null, 2) + '\n');
    verify(report);
  }).catch(e => { console.error(e); process.exitCode = 1; });
}
