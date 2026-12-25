// node outputs/west-flight/gallery-check.cjs [comparison directory] [--sheet]
// Read both sets of raw captures, then exercise the offline viewer at desktop and mobile sizes.
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const cameras = require('./views.json');
const dir = resolve(process.argv[2] || 'output/playwright/west-flight');
const target = pathToFileURL(dir + '/compare.html').href;
const summary = version => JSON.parse(readFileSync(dir + '/' + version + '/shots.json'));
const ids = Object.keys(cameras);
const old = summary('before'), next = summary('after');
for (const data of [old, next]) {
  assert.deepEqual(data.errors, []);
  assert.deepEqual(data.size, { width: 1600, height: 900 });
  assert.deepEqual(Object.keys(data.results), ids);
  for (const [name, view] of Object.entries(cameras)) {
    assert.deepEqual(data.results[name].view, view);
    assert.equal(data.results[name].hour, view[3] || 'day');
    assert.equal(data.results[name].sky, 'clear');
  }
}
for (const key of ['gpu', 'chrome', 'dpr', 'scale', 'msaa', 'seed', 'sceneSeconds', 'islandSeconds', 'mapBytes']) {
  assert.equal(old[key], next[key], key);
}
assert.deepEqual(next.swaps, [4, 28]);
for (const id of ids) {
  const bytes = version => readFileSync(dir + '/' + version + '/' + id + '.jpg');
  assert.ok(!bytes('before').equals(bytes('after')), id);
}

async function check(browser, width, height) {
  const mobile = width < 600, errors = [];
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const tap = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow at ' + width);
  const decoded = () => page.evaluate(async () => {
    const images = Array.from(document.images);
    await Promise.all(images.map(i => i.decode()));
    return images.every(i => i.naturalWidth === 1600 && i.naturalHeight === 900);
  });
  await page.goto(target + '#west');
  assert.equal(await page.locator('#choice').inputValue(), 'west');
  await tap('#next');
  assert.equal(await page.locator('#choice').inputValue(), 'pod');
  await tap('#prev');
  const vertical = await page.locator('#choice').isVisible();
  const scenes = await page.locator('#choice option').evaluateAll(items => items.map(o => o.value));
  assert.deepEqual(scenes, ids);
  const range = page.locator('#dividerInput');
  const rect = await range.boundingBox();
  if (mobile) await page.touchscreen.tap(rect.x + rect.width * 0.73, rect.y + rect.height / 2);
  else {
    await page.mouse.move(rect.x + rect.width * 0.34, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width * 0.73, rect.y + rect.height / 2);
    await page.mouse.up();
  }
  assert.ok(Math.abs(Number(await range.inputValue()) - 73) <= 1);
  const previous = Number(await range.inputValue());
  await range.press('ArrowLeft');
  assert.equal(Number(await range.inputValue()), previous - 1);
  for (const id of ids) {
    if (vertical) await page.selectOption('#choice', id);
    else {
      const index = ids.indexOf(id), button = page.locator('.items button').nth(index);
      if (!await button.isVisible()) await page.locator('#list .name').nth(Math.floor(index / 5)).click();
      await button.click();
    }
    assert.equal(await page.locator('#choice').inputValue(), id);
    assert.equal(await page.locator('#a').getAttribute('href'), 'before/' + id + '.jpg');
    assert.equal(await page.locator('#b').getAttribute('href'), 'after/' + id + '.jpg');
    assert.ok(await decoded(), id);
    await fits();
  }
  for (const mode of ['both', 'before', 'after', 'wipe']) {
    await tap('[data-set="' + mode + '"]');
    assert.equal(await page.locator('#stage').getAttribute('data-mode'), mode);
    assert.equal(await range.isVisible(), mode === 'wipe');
    assert.equal(await page.locator('#old').isVisible(), mode !== 'after');
    assert.equal(await page.locator('#new').isVisible(), mode !== 'before');
    await fits();
  }
  await tap('#jump');
  await page.locator('#overview').waitFor();
  assert.equal(await page.locator('.pair').count(), 4);
  assert.ok(await page.evaluate(async () => {
    const images = Array.from(document.querySelectorAll('.pair img'));
    await Promise.all(images.map(i => i.decode()));
    return images.length === 8 && images.every(i => i.naturalWidth === 1600);
  }));
  await fits();
  if (width === 1440 && process.argv.includes('--sheet')) {
    const path = dir + '/comparison.jpg';
    assert.ok(!existsSync(path), 'Use a fresh output directory for the comparison sheet');
    await page.screenshot({ path, fullPage: true, quality: 94 });
  }
  await page.locator('.pair').last().click();
  await page.locator('#viewer').waitFor();
  assert.equal(await page.locator('#choice').inputValue(), 'west');
  assert.deepEqual(errors, []);
  await page.close();
  return { width, height, touch: mobile, scenes: ids.length, errors };
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const results = [];
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1110, 700], [1280, 720], [1440, 900]]) {
      results.push(await check(browser, w, h));
    }
    console.log(JSON.stringify({ chrome: browser.version(), results }, null, 2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
