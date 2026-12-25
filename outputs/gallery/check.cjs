// node outputs/gallery/check.cjs [dist] [desktop|portrait|landscape] [chrome|webkit|firefox]
// Requires Playwright and the browser. Serves local production files, with IndexedDB kept across a reload.
// Takes pictures in both modes, then goes through the gallery. Screenshots are written beside this file (Chrome only).
const playwright = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const [root = 'dist', profile = 'desktop', engine = 'chrome'] = process.argv.slice(2);
const touch = profile !== 'desktop', size = { desktop: { width: 1280, height: 720 }, portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } }[profile];
const done = [], ok = (text) => { done.push(text); console.log(`ok  ${text}`); };

/** Everything in view that shows something, and which pairs of them touch. Runs in the page. */
function audit({ scope, focus }) {
  const shown = (e) => { for (let n = e; n instanceof Element; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false; } return true; };
  const leaf = (e) => ['BUTTON', 'A', 'CANVAS', 'IMG', 'KBD', 'SELECT'].includes(e.tagName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  const all = [...document.querySelectorAll(scope.map((s) => `${s} *, ${s}.on`).join())].filter((e) => leaf(e) && shown(e) && !e.closest('#marks, #goal, #sPoint, #pointer') && !(e.parentElement.closest('button, a') ));
  const list = all.map((e) => { let r = e.getBoundingClientRect(); if (!/^(BUTTON|A|CANVAS|IMG|SELECT)$/.test(e.tagName)) { const g = document.createRange(); g.selectNodeContents(e); const w = g.getBoundingClientRect(); r = new DOMRect(w.left, r.top, w.width, r.height); } return { e, name: e.id ? `#${e.id}` : `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 24)}"`, r }; }).filter((x) => x.r.width && x.r.height);
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5, pairs = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (!a.e.contains(b.e) && !b.e.contains(a.e) && hit(a.r, b.r) && (!focus || [a.name, b.name].some((n) => focus.includes(n)))) pairs.push(`${a.name} x ${b.name}`); }
  const outside = list.filter((x) => (!focus || focus.includes(x.name)) && (x.r.left < -0.5 || x.r.top < -0.5 || x.r.right > innerWidth + 0.5 || x.r.bottom > innerHeight + 0.5)).map((x) => x.name);
  return { pairs, outside, rects: Object.fromEntries(list.filter((x) => focus?.includes(x.name)).map((x) => [x.name, [x.r.left, x.r.top, x.r.width, x.r.height].map(Math.round)])) };
}

async function check(browser, profileDir) {
  const options = { viewport: size, screen: size, deviceScaleFactor: touch ? 3 : 1, hasTouch: touch, acceptDownloads: true, ...(engine === 'firefox' ? {} : { isMobile: touch }) };
  const context = browser ? await browser.newContext(options) : await playwright.chromium.launchPersistentContext(profileDir, { channel: 'chrome', headless: true, ...options });
  await context.route((url) => url.protocol !== 'blob:', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://kopi.test' || !/^\/(index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(url.pathname)) return route.abort();
    return route.fulfill({ path: root + url.pathname });
  });
  const page = await context.newPage(), errors = []; page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/^Button failed to load, iconName/.test(m.text())) errors.push(m.text().slice(0, 240)); }); // those are WebKit's, about the icons of its own video player (the trailer's)
  const load = async () => { await page.goto('https://kopi.test/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__kopi, null, { timeout: 120000 }); };
  const shot = async (name) => { if (engine === 'chrome') await page.screenshot({ path: path.join(__dirname, `${profile}-${name}.png`) }); };
  const press = async (sel) => {
    await page.waitForTimeout(550); if (/^#(menuBtn|sMenu|tPhoto)$/.test(sel)) { const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } // these act as the finger lands, and may be gone before it lifts
    else if (touch) await page.locator(sel).tap(); else await page.locator(sel).click();
  };
  const screen = (n) => page.waitForFunction((s) => document.body.dataset.screen === s, n);
  const go = async (sel, n) => { await press(sel); await screen(n); };
  const count = () => page.evaluate(() => new Promise((resolve) => { const r = indexedDB.open('kopi.gallery', 1); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = () => resolve(0); r.onsuccess = () => { const q = r.result.transaction('pictures').objectStore('pictures').count(); q.onsuccess = () => { r.result.close(); resolve(q.result); }; }; }));
  const looks = async (what, scope, focus) => { const a = await page.evaluate(audit, { scope, focus }); assert.deepEqual([a.pairs, a.outside], [[], []], what); return a.rects; };
  const pause = async (n) => { if (touch) await press(n === 'pause' ? '#menuBtn' : '#sMenu'); else await page.keyboard.press('p'); await screen(n); await page.waitForTimeout(600); };
  /** Take one with the key or the button, holding it down, and compare the file with the canvas before and after the porthole. */
  const take = async (mode) => {
    const before = await count();
    await page.evaluate(() => {
      const k = window.__kopi, grab = () => { const c = document.createElement('canvas'), v = k.renderer.domElement; c.width = v.width; c.height = v.height; const g = c.getContext('2d', { alpha: false, willReadFrequently: true }); g.drawImage(v, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
      const t = window.__t = { long: 0 }, copy = window.createImageBitmap, port = k.post.drawPort; let mine = false;
      window.createImageBitmap = (...a) => { const made = copy(...a); if (a[0] === k.renderer.domElement) { t.asked = (t.asked || 0) + 1; t.clean = grab(); mine = true; } return made; };
      k.post.drawPort = function (...a) { port.apply(this, a); if (mine) { mine = false; t.after = grab(); } };
      t.undo = () => { window.createImageBitmap = copy; k.post.drawPort = port; };
    });
    if (touch) { const b = await page.locator('#tPhoto').boundingBox(); assert.ok(b.width >= 44 && b.height >= 44); await press('#tPhoto'); }
    else { await page.keyboard.down('k'); for (let i = 0; i < 6; i++) { await page.keyboard.down('k'); await page.waitForTimeout(40); } }
    await page.waitForFunction(() => document.getElementById('note').classList.contains('on')); const said = await page.locator('#note').textContent(); assert.equal(said, 'Saved to gallery'); await page.waitForTimeout(220); assert.ok((await looks('note', ['#hud', '#street', '#touch', '#note'], ['#note']))['#note'], 'the note is up, and covers nothing');
    if (!touch) { await page.waitForTimeout(400); await page.keyboard.up('k'); }
    assert.equal(await count(), before + 1, 'one press, one picture'); assert.equal(await page.evaluate(() => document.body.dataset.screen), mode === 'flight' ? 'play' : 'street');
    const r = await page.evaluate(async () => {
      const t = window.__t; t.undo();
      const db = await new Promise((res) => { const r = indexedDB.open('kopi.gallery', 1); r.onsuccess = () => res(r.result); }), tx = db.transaction(['pictures', 'files']), get = (q) => new Promise((res) => { q.onsuccess = () => res(q.result); });
      const all = await get(tx.objectStore('pictures').getAll()), about = all.at(-1), file = await get(db.transaction('files').objectStore('files').get(about.id)); db.close();
      const bytes = new Uint8Array(file), bmp = await createImageBitmap(new Blob([file])), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); const got = g.getImageData(0, 0, c.width, c.height).data;
      const apart = (a) => { let worst = 0, n = 0; for (let i = 0; i < got.length; i += 4) { const d = Math.max(Math.abs(got[i] - a[i]), Math.abs(got[i + 1] - a[i + 1]), Math.abs(got[i + 2] - a[i + 2])); if (d > 12) n++; worst = Math.max(worst, d); } return { worst, share: n / (got.length / 4) }; };
      let sum = 0, sq = 0, clear = 0; for (let i = 0; i < got.length; i += 4) { sum += got[i + 1]; sq += got[i + 1] ** 2; if (got[i + 3] < 255) clear++; } const n = got.length / 4;
      const v = window.__kopi.renderer.domElement;
      return { asked: t.asked, png: [...bytes.subarray(0, 4)].join(), bytes: bytes.length, w: bmp.width, h: bmp.height, canvas: [v.width, v.height], about: { mode: about.mode, w: about.w, h: about.h, thumb: about.thumb.byteLength }, clean: apart(t.clean.data), port: t.after && apart(t.after.data), spread: Math.sqrt(sq / n - (sum / n) ** 2), clear };
    });
    assert.equal(r.asked, 1); assert.equal(r.png, '137,80,78,71'); assert.ok(r.about.thumb > 1000); assert.deepEqual([r.w, r.h], r.canvas); assert.equal(r.about.mode, mode); assert.equal(r.clear, 0, 'opaque'); assert.ok(r.spread > 12, `not blank: ${r.spread}`);
    assert.ok(r.clean.share < 0.001, `the picture is the view: ${JSON.stringify(r.clean)}`); if (mode === 'flight' && !touch) assert.ok(r.port.share > 0.002, 'and not the porthole drawn on it afterwards'); if (touch) assert.ok(!r.port, 'a phone draws no porthole');
    ok(`${mode}: one ${r.w} x ${r.h} PNG (${(r.bytes / 1e6).toFixed(1)} MB) of the bare view, spread ${r.spread.toFixed(0)}, ${(r.clean.share * 100).toFixed(3)}% of pixels off${r.port ? `, porthole left out (${(r.port.share * 100).toFixed(1)}% differ with it)` : ''}`);
  };

  await load(); await page.waitForTimeout(700);
  console.log('   ', JSON.stringify(await looks('home', ['#title'], ['#goGallery']))); await shot('home');
  if (!touch) { await page.keyboard.press('k'); await page.waitForTimeout(400); assert.equal(await count(), 0); ok('K does nothing on the home screen'); }
  await press('#goGallery'); await page.waitForFunction(() => !document.getElementById('gaNone').hidden); await looks('empty', ['#gallery']); await shot('empty'); ok('empty gallery');
  await press('#gaClose'); await page.waitForFunction(() => !document.getElementById('gallery').open); await screen('title');

  await go('#goFlight', 'flight-pick'); if (!touch) { await page.keyboard.press('k'); await page.waitForTimeout(400); assert.equal(await count(), 0); ok('K does nothing on the flight page'); }
  await go('#goFree', 'play'); await page.waitForTimeout(1500);
  if (!touch) assert.equal(await page.locator('#tPhoto').isVisible(), false); else { for (const id of ['stamps', 'gauges', 'porthole', 'speech']) assert.equal(await page.locator(`#${id}`).isVisible(), false); for (const id of ['task', 'map', 'mapKey']) assert.ok(await page.locator(`#${id}`).isVisible()); const row = await page.evaluate(() => ['tPhoto', 'tView', 'menuBtn'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.right, r.top, r.height]; })); assert.ok(row[0][1] < row[1][0] && row[1][1] < row[2][0] && row.every((r) => r[2] === row[0][2] && r[3] === 44), JSON.stringify(row)); ok('camera, View and pause in one row, without the counter, gauges, porthole and speech'); console.log('   ', JSON.stringify(await looks('flight buttons', ['#hud', '#touch'], ['#tPhoto']))); ok('photo button overlaps nothing in flight'); }
  const flying = page.evaluate(() => new Promise((r) => { const a = window.__kopi.S.time; setTimeout(() => r(window.__kopi.S.time - a), 1500); })); flying.catch(() => {}); await take('flight'); assert.ok(await flying > 0.5); ok('the flight goes on');
  await shot('flight-saved');
  if (!touch) { // nothing in the big map, also not while typing there
    await page.keyboard.press('n'); await screen('map'); await page.waitForTimeout(500); const n = await count(); await page.locator('#atFind').click(); await page.keyboard.type('kk'); assert.equal(await page.locator('#atFind').inputValue(), 'kk'); await page.locator('#atMap').focus().catch(() => {}); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('k'); await page.waitForTimeout(400);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.evaluate(() => document.body.dataset.screen) === 'map') await page.keyboard.press('Escape'); await screen('play'); await page.waitForTimeout(500); assert.equal(await count(), n); ok('K does nothing in the big map or its search');
    await page.keyboard.press('h'); assert.ok(await page.evaluate(() => document.body.classList.contains('bare'))); await page.keyboard.press('h'); ok('H still hides the display');
  }
  await pause('pause'); if (!touch) { const n = await count(); await page.keyboard.press('k'); await page.waitForTimeout(400); assert.equal(await count(), n); ok('K does nothing while paused'); }
  { const a = await page.evaluate(audit, { scope: ['#pause'] }); assert.deepEqual(a.pairs, []); if (a.outside.length) assert.ok(await page.evaluate(() => { const p = document.getElementById('pause'); return p.scrollHeight > p.clientHeight; }), 'what does not fit can be scrolled to'); } await shot('pause');
  const time = () => page.evaluate(() => window.__kopi.fly.pos.toArray().concat(window.__kopi.S.paused, document.body.dataset.screen)), held = await time();
  await press('#pause [data-gallery]'); await page.waitForFunction(() => document.querySelectorAll('#gaGrid li').length === 1); await looks('list', ['#gallery']);
  await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('gallery').open); assert.deepEqual(await time(), held); assert.ok(await page.evaluate(() => document.activeElement.matches('#pause [data-gallery]'))); ok('Esc closes the gallery and the flight stays paused');
  if (touch) await page.evaluate(() => document.body.classList.contains('touch') || dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })));
  await go('#quit', 'title'); await go('#goStreet', 'street-pick'); await go('#spFree', 'street'); await page.waitForTimeout(1500);
  if (touch) { console.log('   ', JSON.stringify(await looks('street buttons', ['#street', '#touch'], ['#tPhoto']))); ok('photo button overlaps nothing on foot'); }
  await take('street'); await shot('street-saved');
  if (touch) { await page.evaluate(() => { const s = window.__kopi.street; s.enter(s.cars[1]); }); await page.waitForTimeout(500); await looks('car buttons', ['#street', '#touch'], ['#tPhoto', '#sSpeed']); ok('nor in a car'); }
  await pause('street-pause'); await shot('street-pause'); await press('#streetPause [data-gallery]'); await page.waitForFunction(() => document.querySelectorAll('#gaGrid li').length === 2); await page.waitForTimeout(400); await looks('list', ['#gallery']); await shot('list');
  assert.match(await page.locator('#gaGrid li').first().textContent(), /^Street Mode/); ok('newest first');

  await press('#gaClose'); await page.waitForFunction(() => !document.getElementById('gallery').open); assert.equal(await page.evaluate(() => window.__kopi.street.paused && document.body.dataset.screen), 'street-pause'); ok('closing returns to the paused street');
  await load(); await press('#goGallery'); await page.waitForFunction(() => document.querySelectorAll('#gaGrid li').length === 2); ok('both are there after a reload');
  if (touch) await press('#gaGrid li:nth-child(2) button'); else { await page.waitForTimeout(500); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); }
  const opened = () => page.waitForFunction(() => { const i = document.querySelector('#gaView img'); return i.src && i.complete && i.naturalWidth; }); await opened(); await page.waitForTimeout(300);
  assert.match(await page.locator('#gaAbout').textContent(), /^Flight Mode/); const full = await page.evaluate(() => { const i = document.querySelector('#gaView img'); return [i.naturalWidth, i.naturalHeight, ...[i.clientWidth, i.clientHeight].map(Math.round)]; }); await looks('view', ['#gallery']); await shot('view'); ok(`opens the ${full[0]} x ${full[1]} original in ${full[2]} x ${full[3]}`);
  const [file] = await Promise.all([page.waitForEvent('download'), press('#gaSave')]), saved = path.join(engine === 'chrome' ? __dirname : os.tmpdir(), `${profile}-sample.png`); await file.saveAs(saved);
  const bytes = fs.readFileSync(saved); assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], full.slice(0, 2)); assert.match(file.suggestedFilename(), /^gta-singapore-flight-\d{4}-\d\d-\d\d-\d{6}\.png$/); ok(`downloads ${file.suggestedFilename()}, a valid PNG`);

  await press('#gaDelete'); await page.waitForTimeout(200); await looks('ask', ['#gallery']); await shot('delete'); assert.ok(await page.evaluate(() => document.activeElement.id === 'gaKeep'));
  await page.keyboard.press('Escape'); assert.equal(await count(), 2); assert.ok(await page.locator('#gaBar').isVisible()); ok('delete asks first, and Esc keeps the picture');
  await press('#gaDelete'); await press('#gaSure'); await page.waitForFunction(() => /^Street/.test(document.getElementById('gaAbout').textContent)); assert.equal(await count(), 1); await opened(); ok('deletes one and moves on to the next');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('gallery').open); await screen('title'); ok('Esc goes back to the list, then home');
  await press('#goGallery'); await press('#gaGrid li button'); await opened(); await press('#gaDelete'); await press('#gaSure'); await page.waitForFunction(() => !document.getElementById('gaNone').hidden && document.getElementById('gaView').hidden); assert.equal(await count(), 0); ok('deleting the last one leaves the empty gallery'); await press('#gaClose');

  // storage that is full, then storage that is not there at all
  await go('#goFlight', 'flight-pick'); await go('#goFree', 'play'); await page.waitForTimeout(700);
  const fails = async (name, text) => { await page.waitForFunction(() => !document.getElementById('note').classList.contains('on')); if (touch) await press('#tPhoto'); else await page.keyboard.press('k'); await page.waitForFunction(() => document.getElementById('note').classList.contains('bad') && document.getElementById('note').classList.contains('on')); assert.equal(await page.locator('#note').textContent(), text); await page.waitForTimeout(250); await shot(name); await page.waitForTimeout(5300); };
  if (engine === 'chrome') {
    const cdp = await context.newCDPSession(page), origin = 'https://kopi.test'; await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1000 });
    await fails('full', 'Not saved: storage is full. Delete some pictures from the gallery first.'); await cdp.send('Storage.overrideQuotaForOrigin', { origin }); assert.equal(await count(), 0); ok('says when storage is full, and lists nothing for it');
  }
  assert.deepEqual(errors, []);
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); }; }); await load();
  await press('#goGallery'); await page.waitForFunction(() => /not letting the game keep pictures/.test(document.getElementById('gaSay').textContent)); await looks('blocked', ['#gallery']); await press('#gaClose');
  await go('#goFlight', 'flight-pick'); await go('#goFree', 'play'); await page.waitForTimeout(700); await fails('blocked', 'Not saved: this browser would not store the picture.'); ok('says when the browser allows no storage, in the gallery and in play');
  console.log(JSON.stringify({ profile, engine, version: context.browser()?.version(), size, checks: done.length, errors: errors.length }));
  await context.close();
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kopi-gallery-'));
  const browser = engine === 'chrome' ? null : await playwright[engine].launch();
  try { await check(browser, dir); } finally { await browser?.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
