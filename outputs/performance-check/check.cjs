// node outputs/performance-check/check.cjs [dist] [desktop|touch|low]
// Requires Playwright and Chrome. Intercept local production files, including worker requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [root = 'dist', profile = 'desktop'] = process.argv.slice(2);
const touch = profile === 'touch', low = profile === 'low';
const size = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 };

async function check(browser) {
  const context = await browser.newContext({
    viewport: size, screen: size, deviceScaleFactor: touch ? 3 : 1, hasTouch: touch, isMobile: touch,
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://kopi.test' || !/^\/(index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(url.pathname)) return route.abort();
    return route.fulfill({ path: root + url.pathname });
  });
  const page = await context.newPage(), cdp = await context.newCDPSession(page), errors = [], samples = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
  if (low) await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 });
  await page.goto('https://kopi.test/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__kopi, null, { timeout: 90000 });
  const step = async (id, screen) => {
    await page.waitForTimeout(550);
    const button = page.locator('#' + id);
    // Desktop play locks the pointer to the canvas. The touch HUD sends key events.
    if (!touch && (id === 'menuBtn' || id === 'sMenu')) await page.keyboard.press('p');
    else if (!touch) await button.click();
    else {
      const box = await button.boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    await page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 5000 });
  };
  async function sample(label, duration = 2000) {
    await page.waitForTimeout(500);
    const row = await page.evaluate(async ms => {
      const k = window.__kopi, r = k.renderer, main = k.post.main, start = k.S.time;
      let last = r.info.render.frame, drawn = 0, calls = 0, writes = 0;
      const obs = new MutationObserver(list => { writes += list.length; });
      obs.observe(r.domElement, { attributeFilter: ['width', 'height'] });
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const t = await frame(), changes = [];
      let width = main.width, now = t, next = false;
      while (now - t < ms) {
        const prev = now; now = await frame();
        if (next) changes.at(-1).nextMs = +(now - prev).toFixed(1);
        next = main.width !== width;
        if (next) { width = main.width; changes.push({ width }); }
        if (r.info.render.frame !== last) { drawn++; calls += r.info.render.calls; last = r.info.render.frame; }
      }
      obs.disconnect();
      return {
        ms: Math.round(now - t), fps: +(drawn * 1000 / (now - t)).toFixed(1), drawn, writes, changes,
        calls: Math.round(calls / (drawn || 1)), frozen: start === k.S.time, sky: k.weather.name,
        scene: [main.width, main.height, main.samples], shadow: k.env.sun.shadow.map.width,
        reflection: [k.refl.rt.width, k.refl.rt.height], failed: k.island.log.failed,
      };
    }, duration);
    samples.push({ label, ...row });
    assert.equal(row.writes, 0);
    assert.equal(row.failed, 0);
    if (['pause', 'streetPause', 'map'].includes(label)) {
      assert.equal(row.drawn, 0); assert.ok(row.frozen);
    } else assert.ok(row.drawn > 0 && !row.frozen);
    return row;
  }
  const home = await sample('home', 3000);
  assert.ok(home.fps <= 21);
  if (touch || low) assert.ok(home.shadow <= 4096 && home.scene[2] <= 2);
  await step('goFlight', 'flight-pick');
  await page.waitForFunction(() => window.__kopi.island.state === 'open');
  await step('goFree', 'play');
  if (low) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await sample('flight', low ? 9400 : 5000);
  if (low) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await step('menuBtn', 'pause'); await sample('pause', 4000);
  await step('setTarget', 'map'); await sample('map');
  await step('atBack', 'pause');
  await step('skies2 [data-w="storm"]', 'pause');
  await step('resume', 'play');
  assert.equal((await sample('storm', 4000)).sky, 'storm');
  await step('menuBtn', 'pause'); await step('skies2 [data-w="clear"]', 'pause');
  await step('quit', 'title'); await step('goStreet', 'street-pick'); await step('spFree', 'street');
  await sample('street');
  await step('sMenu', 'street-pause'); await sample('streetPause', 4000);
  await step('stResume', 'street'); await sample('streetResume');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ profile, size, chrome: browser.version(), samples, errors }, null, 2));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
