// node outputs/gallery/hitch.cjs [dist]
// How much taking a picture holds up the game: the longest gap between frames in the 0.9 s after each of eight presses, in ms, against as many without.
const { chromium } = require('playwright');
const root = process.argv[2] || 'dist';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [width, height, deviceScaleFactor] of [[1280, 720, 1], [1920, 1080, 2]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
    await context.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin === 'https://kopi.test' && /^\/(index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(u.pathname) ? r.fulfill({ path: root + u.pathname }) : r.abort(); });
    const page = await context.newPage(); await page.goto('https://kopi.test/index.html'); await page.waitForFunction(() => window.__kopi, null, { timeout: 120000 }); await page.waitForTimeout(600);
    for (const mode of ['flight', 'street']) {
      await page.evaluate((m) => { const k = window.__kopi; if (m === 'flight') k.start('free'); else { k.pause(true); k.title(); k.street.open(); k.street.begin('free'); } }, mode); await page.waitForTimeout(4000);
      const r = await page.evaluate(async () => {
        const gaps = async (press) => { const worst = []; for (let n = 0; n < 8; n++) { let last = await new Promise(requestAnimationFrame), top = 0; const from = last; if (press) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); while (last - from < 900) { const t = await new Promise(requestAnimationFrame); top = Math.max(top, t - last); last = t; } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })); worst.push(+top.toFixed(1)); } return worst.sort((a, b) => a - b); };
        const without = await gaps(false), withK = await gaps(true);
        const c = window.__kopi.renderer.domElement; return { canvas: `${c.width}x${c.height}`, longestGapWithout: without, longestGapWith: withK };
      });
      console.log(mode, JSON.stringify(r));
    }
    await context.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
