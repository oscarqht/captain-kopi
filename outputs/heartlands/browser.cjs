// The real, built game and only its own static map files. No local server,
// external map requests or changes to the shipped game for the test route.
const { chromium, webkit } = require('playwright');
const { readFileSync, writeFileSync, mkdirSync, existsSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');

async function offline(root, out, profile, test, intercept, scenery) {
  root = resolve(root);
  const touch = profile.endsWith('touch');
  const size = touch ? { width: 390, height: 844 } :
    profile === 'shots' ? { width: 1600, height: 900 } : { width: 1280, height: 720 };
  const useWebKit = profile === 'webkit-touch';
  const browser = useWebKit ? await webkit.launch({ headless: true }) :
    await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [], warnings = [];
  mkdirSync(out, { recursive: true });
  const save = (name, bytes) => writeFileSync(join(out, name), bytes, { flag: 'wx' });
  try {
    const context = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: touch ? 3 : 1,
      hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    // Let the browser resolve the game's local blob URLs (including the inline worker).
    await context.route(/^https?:\/\//, async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://kopi.test') return route.abort();
      if (intercept && await intercept(route, url)) return;
      if (!/^\/(index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(url.pathname)) return route.abort();
      return route.fulfill({ path: root + url.pathname });
    });
    const page = await context.newPage();
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    if (profile === 'low-touch') await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 });
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message.slice(0, 300)); });
    page.on('console', m => {
      // Playwright WebKit also reports these three native icons on an empty
      // <video controls> element. Keep them in the report without private blob URLs.
      if (useWebKit && /^Button failed to load, iconName = (invalid|pip|airplay)-placard, layoutTraits = \[MacOSLayoutTraits Inline\], src = blob:/.test(m.text())) {
        warnings.push(m.text().split(', src =')[0]);
        return;
      }
      if (m.type() === 'error') { errors.push(m.text()); console.error(m.text().slice(0, 300)); }
      if (m.type() === 'warning' && !m.text().includes('GPU stall due to ReadPixels')) warnings.push(m.text().slice(0, 300));
    });
    await page.addInitScript(() => {
      let seed = 831;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    });
    const game = new URL('https://kopi.test/index.html');
    if (profile === 'shots') game.searchParams.set('scale', '1');
    if (scenery) game.searchParams.set('scenery', scenery);
    await page.goto(game.href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__kopi, null, { timeout: 90000 });
    const gpu = await page.evaluate(() => {
      const gl = window.__kopi.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    });
    const html = readFileSync(join(root, 'index.html'));
    const metadata = { profile, size, gpu, node: process.version, [useWebKit ? 'webkit' : 'chrome']: browser.version(), bytes: html.length,
      gzip: gzipSync(html).length, seed: 831, errors, warnings };
    if (scenery) metadata.scenery = scenery;
    const result = await test({ page, cdp, out, save, metadata, touch });
    assert.deepEqual(errors, []);
    return result;
  } finally { await browser.close(); }
}

async function soak(root, out, profile, duration) {
  if (existsSync(join(out, 'result.json'))) throw Error('Choose an unused result directory');
  return offline(root, out, profile, async ({ page, cdp, save, metadata }) => {
    await page.addScriptTag({ type: 'module',
      content: readFileSync(join(__dirname, 'flight.js'), 'utf8') + '\nwindow.measureFlight = measureFlight;' });
    await page.waitForFunction(() => !!window.measureFlight);
    if (profile === 'low-touch') {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      metadata.cpuSlowdown = 4;
      assert.equal(await page.evaluate(() => navigator.hardwareConcurrency), 4);
    }
    const { summary, rows, stamps } = await page.evaluate(seconds => measureFlight(window, seconds), duration);
    const csv = (header, data) => gzipSync(header + '\n' + data.map(row => row.join(',')).join('\n') + '\n');
    save('frames.csv.gz', csv('interval_ms,calls,triangles,elapsed_s,area,hour', rows));
    save('samples.csv.gz', csv('second,x,y,z,toa,yishun,geometries,textures,width,height,turns,map_bytes', stamps));
    save('result.json', JSON.stringify({ ...metadata, ...summary }, null, 2) + '\n');
    console.log(summary.all, summary.worst10, summary.turns, summary.minClearance, summary.maxStep,
      summary.highestBlocks, summary.rateTargetMet, metadata.warnings.slice(0, 3));
    assert.equal(summary.failed, 0);
    if (duration >= 600 && await page.evaluate(() => __kopi.STARTS.some(s => s.id === 'yishun')))
      assert.deepEqual(summary.seen, [40, 14]);
    assert.ok(summary.minClearance > 0.8 && summary.maxStep < 8, 'Interrupted flight');
  }, undefined, 'pilot'); // This course counts only the 40 Toa Payoh and 14 Yishun blocks.
}

module.exports = { offline };
if (require.main === module) {
  const [root, out, profile = 'desktop', seconds = '600'] = process.argv.slice(2);
  soak(root, out, profile, +seconds).catch(e => { console.error(e); process.exitCode = 1; });
}
