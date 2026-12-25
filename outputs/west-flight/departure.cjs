// node outputs/west-flight/departure.cjs dist <fresh directory> smoke[-touch] [holland-village|one-north] [--stress] [--pilot]
// Start straight from the menu with normal resolution scaling. No pre-flight wait for maps or shaders.
const assert = require('node:assert/strict');
const run = require('../buona-vista/check.cjs');
const id = process.argv[5] || 'holland-village', stress = process.argv.includes('--stress');
const pilot = process.argv.includes('--pilot');
assert.ok(['smoke', 'smoke-touch'].includes(process.argv[4]) && ['holland-village', 'one-north'].includes(id));

async function test(page, { click }) {
  await click('goFlight', 'flight-pick');
  const option = pilot ? 'buona-vista' : id;
  await page.waitForFunction(id => document.querySelector('#fpStart option[value="' + id + '"]:enabled'), option);
  await page.locator('#flightPick [data-set="hour"]').selectOption('day');
  await page.locator('#flightPick [data-set="sky"]').selectOption('clear');
  if (stress) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  if (pilot) {
    // The old version has no westbound or eastbound option. Move only its
    // existing menu start to the same pose, so hangar streaming starts there.
    const { STARTS } = await import('../../src/starts.js');
    assert.equal(await page.locator('#fpStart option[value="' + id + '"]').count(), 0);
    await page.evaluate(at => { window.__kopi.STARTS.find(p => p.id === 'buona-vista').at = at; },
      STARTS.find(p => p.id === id).at);
  }
  await page.locator('#fpStart').selectOption(option);
  await page.evaluate(pilot => {
    const button = document.getElementById('goFree');
    // Measure the synchronous activation separately. The first RAF timestamp
    // can be from before the click, even though the game has already drawn.
    const audio = window.__kopi.audio, boot = audio.start;
    let start, audioMs;
    button.addEventListener('click', () => {
      start = performance.now();
      audio.start = function (...args) {
        const time = performance.now();
        try { return boot.apply(this, args); } finally {
          audioMs = Math.round(performance.now() - time);
          audio.start = boot;
        }
      };
    }, { capture: true, once: true });
    button.addEventListener('click', () => {
      const handlerMs = Math.round(performance.now() - start);
      const { renderer, island, S, fly, post } = window.__kopi;
      const sites = island.sectors.filter(s => s.r === 7 && (s.c === 8 || s.c === 9));
      const status = () => sites.map(s => s.replaced?.length ?? (pilot && s.patches ? 3 : 0));
      const initial = status(), initialTime = S.time;
      let frame = renderer.info.render.frame, last, readyMs, firstMs;
      const intervals = [], sizes = new Set();
      window.departure = new Promise(resolve => {
        const sample = () => {
          if (frame !== renderer.info.render.frame && S.mode === 'play') {
            frame = renderer.info.render.frame;
            const now = performance.now();
            if (last !== undefined) intervals.push(now - last);
            else firstMs = Math.round(now - start);
            last = now;
            sizes.add(post.main.width + 'x' + post.main.height);
            if (readyMs === undefined && sites.length === 2 && sites.every(s => s.state === 'ready' && s.fade === 1)) {
              readyMs = Math.round(performance.now() - start);
            }
          }
          const seconds = S.time - initialTime;
          if (seconds < 38 && performance.now() - start < 125000) return requestAnimationFrame(sample);
          const slowestInterval = intervals.indexOf(Math.max(...intervals)) + 1;
          intervals.sort((a, b) => a - b);
          const q = x => +intervals[Math.ceil(x * intervals.length) - 1]?.toFixed(1);
          resolve({ initial, audioMs, handlerMs, firstMs, readyMs, slowestInterval, end: status(), failed: island.log.failed,
            settings: document.querySelector('[data-set="power"]').value, sizes: [...sizes],
            seconds, position: fly.pos.toArray(), frames: intervals.length,
            fps: +(1000 * intervals.length / intervals.reduce((s, n) => s + n, 0)).toFixed(2),
            p95: q(.95), p99: q(.99), max: q(1), over50ms: intervals.filter(n => n > 50.5).length });
        };
        requestAnimationFrame(sample);
      });
    }, { once: true });
  }, pilot);
  await click('goFree', 'play');
  const result = await page.evaluate(() => window.departure);
  assert.deepEqual(result.end, pilot ? [3, 0] : [4, 28]);
  assert.ok(result.readyMs >= 0 && result.failed === 0 && result.seconds >= 38);
  assert.ok(result.audioMs >= 0 && result.audioMs <= result.handlerMs && result.handlerMs <= result.firstMs);
  assert.equal(result.settings, 'balanced');
  assert.ok(id === 'one-north' ? result.position[2] < -3500 : result.position[2] > -1500);
  return { id, stress, pilot, ...result };
}

run({ test }).catch(e => { console.error(e); process.exitCode = 1; });
