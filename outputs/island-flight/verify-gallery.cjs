// node outputs/island-flight/verify-gallery.cjs <completed gallery> <new verification folder> [webkit]
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');
const [, , root, out, engine = 'chrome'] = process.argv;
const local = file => pathToFileURL(resolve(root, file)).href;
const read = file => JSON.parse(readFileSync(join(root, file)));
const cameras = JSON.parse(readFileSync(join(__dirname, 'views.json')));
const before = read('before/capture.json'), after = read('after/capture.json');
assert.equal(before.stage, 'before');
assert.equal(after.stage, 'after');
assert.equal(before.seed, after.seed);
assert.equal(before.chrome, after.chrome);
assert.equal(before.gpu, after.gpu);
for (const run of [before, after]) {
  assert.deepEqual(run.errors, []);
  assert.deepEqual(Object.keys(run.frames), Object.keys(cameras));
  for (const [key, [eye, target, fov, hour = 'day']] of Object.entries(cameras)) {
    const s = run.frames[key];
    assert.ok(s.clearance > 0 && s.calls > 0 && s.triangles > 0, key);
    assert.deepEqual([s.eye, s.target, s.fov, s.hour, s.sky, s.time, s.clock, s.width, s.height, s.failed],
      [eye, target, fov, hour, 'clear', 42, 120, 1600, 900, 0]);
    const jpg = readFileSync(join(root, run.stage, key + '.jpg'));
    assert.ok(jpg.length > 20000 && jpg.readUInt16BE(0) === 0xffd8 && jpg.readUInt16BE(jpg.length - 2) === 0xffd9);
  }
}
for (const key of Object.keys(cameras)) {
  assert.ok(!readFileSync(join(root, 'before', key + '.jpg')).equals(readFileSync(join(root, 'after', key + '.jpg'))), key);
}
mkdirSync(out);
async function check() {
  const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel:'chrome' });
  const results = [], errors = [];
  try {
    for (const [width, height] of [[1440, 940], [390, 844], [320, 690]]) {
      const touch = width < 500;
      const ctx = await browser.newContext({ viewport:{width,height}, isMobile:touch, hasTouch:touch });
      await ctx.route(/^https?:/, route => { errors.push(route.request().url()); return route.abort(); });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
      const act = selector => touch ? page.tap(selector) : page.click(selector);
      const text = selector => page.innerText(selector);
      const noOverflow = async () => assert.ok(await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 1), page.url() + ' ' + width);
      const snap = async file => writeFileSync(join(out, file + '-' + width + '.jpg'),
        await page.screenshot({ type:'jpeg', quality:90, fullPage:true }), {flag:'wx'});
      await page.goto(local('compare.html'));
      const names = await page.evaluate(() => views.map(v => v.key));
      assert.deepEqual(names, Object.keys(cameras));
      assert.equal(await page.locator('#route option').count(), 12);
      assert.equal(await page.locator('#flightMap rect').count(), 192);
      if (!touch) {
        await page.evaluate(async () => {
          for (let i = 0; i < views.length; i++) {
            show(i, 'split');
            const imgs = ['old','fresh'].map(k => document.getElementById(k));
            await Promise.all(imgs.map(img => img.decode()));
            if (imgs.some(img => img.naturalWidth !== 1600 || img.naturalHeight !== 900) ||
              !imgs[1].src.endsWith('/' + views[i].key + '.jpg')) throw Error('Missing ' + views[i].key);
          }
          show(0, 'split');
        });
      }
      await noOverflow();
      await page.selectOption('#route', '3');
      await act('#rail button:nth-child(2)');
      assert.match(page.url(), /#punggol-272c$/);
      assert.match(await text('#note'), /PUNGGOL WALK/);
      const r = await page.locator('#reveal').boundingBox();
      if (touch) await page.touchscreen.tap(r.x + r.width * 0.65, r.y + r.height / 2);
      else {
        await page.mouse.move(r.x + r.width * 0.4, r.y + r.height / 2);
        await page.mouse.down();
        await page.mouse.move(r.x + r.width * 0.65, r.y + r.height / 2, {steps:8});
        await page.mouse.up();
      }
      const cut = +await page.inputValue('#reveal');
      assert.ok(cut > 58 && cut < 75, 'split handle at ' + cut);
      await page.evaluate(() => { document.activeElement.blur(); scrollTo(0,0); });
      if (width !== 320) await snap('compare');
      await act('[data-mode="before"]');
      assert.ok(await page.isHidden('#fresh') && await page.isVisible('#old'));
      await act('[data-mode="after"]');
      assert.ok(await page.isHidden('#old') && await page.isVisible('#fresh'));
      await act('[data-mode="flight"]');
      const played = new Set();
      for (let i = 0; i < 12; i++) {
        const img = await page.locator('#play').evaluate(async el => {
          await el.decode();
          return el.naturalWidth >= 1000 && el.src.split('/').pop();
        });
        assert.ok(img && await page.isVisible('#play'));
        played.add(img);
        await noOverflow();
        await act('#next');
      }
      assert.equal(played.size, 12);
      await page.selectOption('#route', '11');
      await act('[data-mode="split"]');
      await act('#next');
      assert.match(page.url(), /#cycleway$/);
      if (!touch) {
        await page.keyboard.press('ArrowLeft');
        assert.match(page.url(), /#east-coast$/);
      }
      await act('a[href="coverage.html"]');
      await page.waitForSelector('#selector option:nth-child(2)', {state:'attached'});
      await noOverflow();
      assert.equal(await page.locator('#selector option').count(), 193);
      const register = await page.evaluate(() => ({ blocks: all.length, streets: registry.streets.length,
        streetPaint: all.filter(p => p.street).length, palettes: new Set(all.map(p => p.i)).size,
        missing: Object.keys(samples).filter(k => !all.some(p => p.name === k)) }));
      assert.equal(register.blocks, 6017);
      assert.equal(register.streets, 468);
      assert.equal(register.streetPaint, 1469);
      assert.equal(register.palettes, 26);
      assert.deepEqual(register.missing, []);
      const themes = await page.locator('#layer option').evaluateAll(nodes => nodes.map(n => n.value));
      assert.equal(themes.length, 10);
      for (const theme of [...themes.slice(1), 'batch']) {
        await page.selectOption('#layer', theme);
        await page.waitForFunction(key => location.hash === '#' + key, theme);
        const v = await page.evaluate(() => ({
          fills: new Set([...document.querySelectorAll('#plots rect')].map(q => q.getAttribute('fill'))).size,
          key: document.querySelector('#example').hash.slice(1),
          count: document.querySelector('#hover').textContent,
          valid: !valueFor || total > 0 && grid.every(cell => Number.isInteger(valueFor(cell))),
        }));
        assert.ok(v.fills >= 3 && v.valid && names.includes(v.key), theme);
        assert.equal(await page.isHidden('#scale'), theme === 'batch');
        if (theme === 'housing') assert.match(v.count, /6,017/);
        if (theme === 'industry') assert.match(v.count, /4,921/);
        if (theme === 'tanks') assert.match(v.count, /1,534/);
        await noOverflow();
        if (theme === 'industry' && width !== 320) await snap('industry');
      }
      await page.selectOption('#layer', 'tanks');
      await page.selectOption('#selector', '09_12');
      assert.match(await text('#hover'), /[1-9]\d* 個輪廓/);
      await page.selectOption('#layer', 'batch');
      await act('#all');
      await page.fill('#search', 'Block 111 Gangsa Road');
      assert.match(await text('#palette'), /街道色板/);
      assert.equal(await page.getAttribute('#sample', 'href'), 'compare.html#gangsa-111');
      await page.fill('#search', '311B Clementi Ave 4');
      assert.match(await text('#palette'), /市鎮色板/);
      await page.fill('#search', 'Block 70 Redhill Close');
      assert.equal(await text('#name'), '70 REDHILL CL');
      assert.match(await text('#tier'), /只加外牆/);
      await page.fill('#search', 'ZZZ fictitious');
      assert.ok(await page.isVisible('#empty') && await page.isHidden('#block'));
      await page.selectOption('#selector', '07_09');
      assert.match(await text('#zHint'), /保留/);
      await act('#all');
      await act('#next');
      assert.match(await text('#total'), /8–14/);
      await act('#prev');
      await act('#mesh [data-id="10_08"]');
      assert.equal(await page.inputValue('#selector'), '10_08');
      assert.match(await text('#total'), /93 /);
      await act('.quick button:first-child');
      assert.equal(await text('#name'), '272C PUNGGOL WALK');
      await noOverflow();
      await page.evaluate(() => scrollTo(0,0));
      if (width !== 320) await snap('coverage');
      await act('#sample');
      await page.waitForURL(/compare\.html#punggol-272c$/);
      assert.match(await text('#title'), /272C/);
      await noOverflow();
      results.push({ width, height, cut, pairs:names.length, played:played.size, layers:themes.length, ...register });
      await ctx.close();
    }
    assert.deepEqual(errors, []);
    writeFileSync(join(out,'review.json'), JSON.stringify({engine, version:browser.version(), results, errors},null,2) + '\n', {flag:'wx'});
    console.log(engine, results);
  } finally { await browser.close(); }
}
check().catch(e => { console.error(e); process.exitCode = 1; });
