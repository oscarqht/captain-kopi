// node outputs/street-load/check.cjs dist [desktop|touch|low|webkit] [screenshot-directory]
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const [root = 'dist', device = 'desktop', images] = process.argv.slice(2);
const touch = device === 'touch', low = device === 'low';
const viewport = touch ? { width: 390, height: 844 } : { width: 1512, height: 900 };
const setting = '[data-set=streetPower]';

async function check(browser) {
  const page = await browser.newPage({
    viewport, screen: viewport, deviceScaleFactor: touch ? 3 : 2, isMobile: touch, hasTouch: touch,
  });
  const errors = [], results = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)); });
  const cdp = (low || touch) && await page.context().newCDPSession(page);
  if (low) await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 });
  const visit = async (query = '') => {
    await page.goto(pathToFileURL(root + '/index.html').href + query, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__kopi, null, { timeout: 120000 });
  };
  const wait = ms => page.waitForTimeout(ms);
  // These controls act on pointerdown. A locator tap would retry if the pause
  // overlay appears under the finger before pointerup.
  const tap = async selector => {
    const button = page.locator(selector);
    await button.waitFor({ state: 'visible' });
    const box = await button.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  const press = (key, selector) => touch ? tap(selector) : page.keyboard.press(key);
  const forward = async (on, drive = false) => {
    if (!touch) return on ? page.keyboard.down('w') : page.keyboard.up('w');
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    if (!on) return send('touchEnd');
    const pad = page.locator(drive ? '.pad.car [data-key=KeyW]' : '#stick > div');
    await pad.waitFor({ state: 'visible' });
    const box = await pad.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await send('touchStart', { x, y });
    if (!drive) await send('touchMove', { x, y: y - 0.24 * box.width });
  };
  const step = async (id, screen) => {
    await wait(550);
    if (id === 'sMenu' && !touch) await page.keyboard.press('p');
    else if (touch) await tap('#' + id);
    else await page.click('#' + id);
    await page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 10000 });
  };
  const shot = async name => {
    if (images) await page.screenshot({ path: images + '/' + device + '-' + name + '.jpg', quality: 86, scale: 'css' });
  };
  const state = () => page.evaluate(() => {
    const { renderer, S, street: s, env, scale, post, scene, island, fleet } = window.__kopi;
    const map = env.sun.shadow.map, r = s.missions.run;
    return {
      screen: document.body.dataset.screen, time: S.time, frame: renderer.info.render.frame,
      who: s.who.id, sky: window.__kopi.weather.name, hour: env.time,
      x: s.you.x, z: s.you.z, car: !!s.you.car, job: r?.id, clock: r?.clock, step: r?.step,
      choice: Array.from(document.querySelectorAll('[data-set=streetPower]'), e => e.value),
      flight: document.querySelector('[data-set=power]').value, scale, ratio: post.ratio,
      shadow: [map.width, map.height, map.depthTexture.image.width, map.depthTexture.image.height],
      attached: [s.group, island.group, fleet.ride.root].map(g => g.parent === scene),
    };
  });
  async function sample(label, paused = false) {
    await wait(450);
    const a = await state();
    const fps = await page.evaluate(async () => {
      const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
      const r = window.__kopi.renderer.info.render, start = await tick();
      let last = r.frame, count = 0, now = start;
      while (now - start < 1600) {
        now = await tick();
        if (last !== r.frame) { count++; last = r.frame; }
      }
      return count * 1000 / (now - start);
    });
    const b = await state();
    if (paused) { assert.deepEqual(b, a); assert.equal(fps, 0); }
    else { assert.ok(b.time > a.time); assert.ok(fps > 0 && fps <= 31, label + ' ' + fps); }
    results.push({ label, profile: b.choice[0], sky: b.sky, frozen: b.time === a.time, fps: +fps.toFixed(1), scale: b.scale, ratio: b.ratio, shadow: b.shadow[0] });
    return b;
  }
  const select = async (sheet, profile) => {
    await page.selectOption('#' + sheet + ' ' + setting, profile);
    await wait(430);
    const s = await state();
    assert.deepEqual(s.choice, [profile, profile]);
    const n = Math.min(maxTile, { low: 1536, balanced: 2048, full: 3072 }[profile]);
    assert.deepEqual(s.shadow, [3 * n, n, 3 * n, n]);
    if (profile === 'low') assert.ok(s.scale <= 1 && viewport.width * viewport.height * s.scale ** 2 <= 1024001);
    return s;
  };

  await visit();
  const maxTile = await page.evaluate(() => {
    const size = window.__kopi.renderer.capabilities.maxTextureSize;
    const small = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 || size < 8192;
    return Math.min(small ? 2048 : 3072, Math.floor(size / 3));
  });
  await step('goStreet', 'street-pick');
  const pick = await sample('setup');
  assert.deepEqual(pick.choice, ['balanced', 'balanced']);
  assert.deepEqual(pick.attached, [true, false, false]);
  await select('streetPick', 'low');
  await shot('setup');
  await step('spFree', 'street');
  if (low) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const start = await state();
  await forward(true);
  const walk = await sample('walk');
  await forward(false);
  assert.ok(Math.hypot(walk.x - start.x, walk.z - start.z) > 1);
  await press('Space', '.pad.foot [data-key=Space]');
  await page.waitForFunction(() => window.__kopi.street.you.aloft);
  await press('c', '#tView');
  if (low) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (device === 'desktop') {
    await page.waitForFunction(() => window.__kopi.street.light.sweeps === 14);
    const settled = await page.evaluate(async () => {
      const { street, renderer, S } = window.__kopi, render = renderer.render;
      let draws = 0;
      renderer.render = function (...args) {
        if (street.light.volume.includes(this.getRenderTarget())) draws++;
        return render.apply(this, args);
      };
      const start = S.time;
      await new Promise(resolve => setTimeout(resolve, 2000));
      renderer.render = render;
      return { draws, elapsed: S.time - start };
    });
    assert.ok(settled.elapsed > 0 && settled.draws === 0);
    await page.evaluate(() => window.__kopi.setSky('storm', true));
    await page.waitForFunction(() => window.__kopi.street.light.sweeps < 14);
    await page.waitForFunction(() => window.__kopi.street.light.sweeps === 14);
  }
  await step('sMenu', 'street-pause');
  const paused = await sample('pause', true);
  for (const profile of ['full', 'balanced', 'low']) {
    const s = await select('streetPause', profile);
    assert.equal(s.time, paused.time);
    assert.equal(s.flight, 'balanced');
    assert.ok(s.frame > paused.frame);
  }
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await wait(500);
  await page.setViewportSize(viewport);
  await page.evaluate(() => { window.__kopi.setHour('night'); window.__kopi.setSky('storm', true); });
  assert.equal((await sample('pause after changes', true)).time, paused.time);
  await shot('pause');
  await step('stLap', 'street');
  const lap = await state();
  assert.ok(lap.car && lap.job === 'lap' && lap.clock === 0);
  await forward(true, true);
  const drive = await sample('drive');
  assert.equal(drive.sky, 'storm');
  assert.equal(drive.hour, 'night');
  await forward(false);
  assert.ok(drive.clock > 0 && Math.hypot(drive.x - lap.x, drive.z - lap.z) > 1);
  await shot('drive');
  await step('sMenu', 'street-pause');
  const stopped = await state();
  await select('streetPause', 'balanced');
  assert.equal((await sample('lap paused', true)).clock, stopped.clock);
  await step('stResume', 'street');
  await wait(850);
  assert.ok((await state()).clock > stopped.clock);
  await step('sMenu', 'street-pause');
  await step('stRetry', 'street');
  assert.equal((await state()).clock, 0);
  await step('sMenu', 'street-pause');
  await step('stDrop', 'street');
  assert.equal((await state()).job, undefined);
  await press('e', '#sPrompt.on');
  assert.equal((await state()).car, false);
  await press('e', '#sPrompt.on');
  assert.equal((await state()).car, true);
  await step('sMenu', 'street-pause');
  await step('stWho', 'street-pick');
  await step('spWho button:last-child', 'street-pick');
  assert.notEqual((await state()).who, pick.who);
  await select('streetPick', 'low');
  await step('spGoDelivery', 'street');
  assert.equal((await state()).job, 'delivery');
  await forward(true);
  await page.waitForFunction(() => window.__kopi.street.missions.run.clock > 0, null, { timeout: 10000 });
  await forward(false);
  assert.equal((await state()).step, 1);
  // Expedite only the timeout. The normal result, retry and pause logic must run.
  await page.evaluate(() => { window.__kopi.street.missions.run.left = 0.1; });
  await page.waitForSelector('#stResult:visible', { timeout: 10000 });
  await sample('result', true);
  await shot('result');
  await step('stRetry', 'street');
  assert.equal((await state()).step, 0);
  await step('sMenu', 'street-pause');
  await step('stHome', 'title');
  await step('goFlight', 'flight-pick');
  assert.deepEqual((await state()).attached, [false, true, true]);
  await page.selectOption('[data-set=power]:visible', 'full');
  await step('goFree', 'play');
  await wait(750);
  assert.deepEqual((await state()).choice, ['low', 'low']);
  await visit('?scale=0.75');
  await step('goStreet', 'street-pick');
  const saved = await state();
  assert.deepEqual(saved.choice, ['low', 'low']);
  assert.equal(saved.flight, 'full');
  assert.equal(saved.scale, 0.75);
  assert.equal((await select('streetPick', 'full')).scale, 0.75);
  assert.equal((await state()).ratio, 1);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ device, browser: browser.version(), results, errors }, null, 2));
}

(async () => {
  const browser = device === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
