// node outputs/island-flight/stages.cjs <build> <new directory> [desktop|touch]
// Exercise the three rollout stages, one-sector rollback, the old tour,
// and Street Mode in the actual game. No host or live maps required.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { offline } = require('../heartlands/browser.cjs');
const [root, out, profile = 'desktop'] = process.argv.slice(2);
assert.ok(out && !existsSync(out), 'Use a new output folder');

async function stages({ page, save, metadata, touch }) {
  const samples = {};
  const click = async (id, screen) => {
    await page.waitForTimeout(400);
    if (!touch && id === 'menuBtn') await page.keyboard.press('p');
    else if (touch) await page.tap('#' + id);
    else await page.click('#' + id);
    await page.waitForFunction(n => document.body.dataset.screen === n, screen);
  };
  for (const [key, query, fill, trim] of [
    ['full', '', 180, 93], ['pilot', '?scenery=pilot', 0, 0], ['routes', '?scenery=routes', 28, 93],
    ['hold', '?skipScenery=10_2&skipScenery=10_8', 179, 0],
  ]) {
    if (query) {
      await page.goto('https://kopi.test/index.html' + query, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__kopi, null, { timeout: 90000 });
    }
    await click('goFlight', 'flight-pick');
    await page.waitForFunction(() => document.querySelector('#fpStart option[value=r2]:enabled'));
    await page.selectOption('#fpStart', 'r2');
    await page.waitForFunction(() => __kopi.island.sectors.some(s => s.c === 10 && s.r === 2 &&
      s.state === 'ready' && s.plan?.tiles.some(t => t.patch && t.source === 'far')));
    await click('goFree', 'play');
    await page.waitForTimeout(1150);
    const status = await page.evaluate(() => {
      const { island } = __kopi;
      const near = island.sectors.find(s => s.c === 10 && s.r === 2);
      const at = near.plan.tiles.filter(t => t.meshes);
      return {
        fill: island.sectors.filter(s => s.estate?.fill).length,
        trim: island.sectors.reduce((n, s) => n + (s.estate?.trim?.length || 0), 0),
        sites: island.sectors.reduce((n, s) => n + (s.estate?.sites.length || 0), 0),
        street: at.filter(t => t.id.startsWith('edge:')).length,
        pilot: at.filter(t => t.source === 'far' && !t.id.includes('/')).length,
        peer: near.remote.homes?.size || 0,
        visible: island.group.visible,
        failed: island.log.failed,
      };
    });
    assert.equal(status.fill, fill);
    assert.equal(status.trim, trim);
    assert.equal(status.street > 0, key === 'full' || key === 'routes');
    assert.ok(status.pilot > 0 && status.visible);
    assert.equal(status.failed, 0);
    if (key === 'hold') assert.ok(status.peer > 0);
    console.log(key, status);
    samples[key] = status;
    await click('menuBtn', 'pause');
    await click('quit', 'title');
    if (key !== 'full') continue;

    await click('goFlight', 'flight-pick');
    await click('goTour', 'play');
    await page.waitForTimeout(800);
    assert.ok(await page.evaluate(() => __kopi.S.kind === 'tour' && document.getElementById('mapKey').hidden));
    save('tour.jpg', await page.screenshot({ type: 'jpeg', quality: 90 }));
    await click('menuBtn', 'pause');
    await click('quit', 'title');
    await click('goStreet', 'street-pick');
    await click('spFree', 'street');
    await page.waitForTimeout(900);
    assert.ok(await page.evaluate(() => {
      const { island, S } = __kopi;
      return S.mode === 'street' && !island.group.visible && !island.group.parent &&
        island.sectors.every(o => !o.plan || !o.patches.length);
    }));
    save('street.jpg', await page.screenshot({ type: 'jpeg', quality: 90 }));
  }
  assert.deepEqual([samples.pilot.sites, samples.routes.sites, samples.full.sites], [54, 4212, 5978]);
  save('stages.json', JSON.stringify({ ...metadata, samples, tour: true, street: true }, null, 2) + '\n');
}
offline(root, out, profile, stages).catch(e => { console.error(e); process.exitCode = 1; });
