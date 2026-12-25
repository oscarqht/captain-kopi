// node outputs/street-load/measure.cjs dist walk.json [default|balanced|low|full] [seconds]
// "default" leaves the selector alone, including on builds without a Street selector.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadavg } = require('node:os');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const [root, output, profile = 'default', seconds = '180'] = process.argv.slice(2);
const viewport = { width: 1512, height: 900 }, deviceScaleFactor = 2;

// Walk the same stretch of the Merlion promenade in both directions. Allow a
// second to turn between legs. Leave movement, collisions and timing to the game.
function walk() {
  const { street, S } = window.__kopi, start = S.time;
  function steer() {
    if (street.paused) return;
    const phase = (S.time - start) % 30, turn = Math.max(0, phase % 15 - 14);
    street.cam.yaw = Math.PI * (16 / 180 + (phase < 15 ? turn : 1 - turn));
    street.cam.rest = 0;
    if (turn) street.keys.delete('KeyW');
    else street.keys.add('KeyW');
    requestAnimationFrame(steer);
  }
  steer();
}

async function sample(ms) {
  const k = window.__kopi, r = k.renderer.info, main = k.post.main;
  const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
  const start = await tick(), before = k.S.time, intervals = [];
  let now = start, last, frame = r.render.frame, count = 0, calls = 0, triangles = 0;
  do {
    now = await tick();
    if (r.render.frame === frame) continue;
    frame = r.render.frame;
    if (last !== undefined) intervals.push(Math.round((now - last) * 10) / 10);
    last = now;
    count++;
    calls += r.render.calls;
    triangles += r.render.triangles;
  } while (now - start < ms);
  const { x, z } = k.street.you;
  return {
    ms: now - start, simMs: (k.S.time - before) * 1000, count, calls, triangles, intervals,
    screen: document.body.dataset.screen, position: [Math.round(x), Math.round(z)],
    scene: [main.width, main.height, main.samples], ratio: k.post.ratio,
    canvas: [k.renderer.domElement.width, k.renderer.domElement.height],
    shadow: k.env.sun.shadow.map.width, mirror: [k.refl.rt.width, k.refl.rt.height], textures: r.memory.textures,
  };
}

// Collect machine-wide load and paging outside the timed browser samples.
function swapouts() {
  if (process.platform !== 'darwin') return;
  const stats = execFileSync('vm_stat', { encoding: 'utf8' });
  return Number(stats.match(/Swapouts:\s+(\d+)/)?.[1]);
}

async function run(browser) {
  const cdp = await browser.newBrowserCDPSession();
  const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  const data = { profile, viewport, deviceScaleFactor, chrome: browser.version(), samples: [], errors: [] };
  page.on('pageerror', e => data.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') data.errors.push(m.text().slice(0, 240)); });
  await page.goto(pathToFileURL(root + '/index.html').href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__kopi, null, { timeout: 120000 });
  data.renderer = await page.evaluate(() => {
    const gl = window.__kopi.renderer.getContext();
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  await page.waitForTimeout(600);
  await page.click('#goStreet');
  if (profile !== 'default') await page.selectOption('#streetPick [data-set=streetPower]', profile);
  await page.waitForTimeout(1500);
  await page.click('#spFree');
  await page.waitForFunction(() => document.body.dataset.screen === 'street');
  await page.waitForTimeout(1000);
  await page.evaluate(walk);
  console.log(data.renderer, profile);
  let pages = swapouts();
  for (let t = 0; t < +seconds; t += 15) {
    const a = await cpu(), start = performance.now();
    const w = await page.evaluate(sample, Math.min(15, +seconds - t) * 1000);
    const b = await cpu(), elapsed = performance.now() - start;
    const used = b.reduce((sum, p) => {
      const prev = a.find(q => q.id === p.id);
      return prev ? sum + p.cpuTime - prev.cpuTime : sum;
    }, 0);
    w.cpu = used * 100000 / elapsed; // one fully occupied CPU core is 100%
    const after = swapouts();
    w.load = loadavg()[0];
    if (Number.isFinite(after)) w.swapouts = after - pages;
    pages = after;
    data.samples.push(w);
    console.log(t, w.position, w.scene, (w.count * 1000 / w.ms).toFixed(2), w.cpu.toFixed(1), Math.round(w.calls * 1000 / w.ms));
    assert.equal(w.screen, 'street');
    assert.ok(w.count && w.simMs > 0);
  }
  await page.keyboard.press('p');
  await page.waitForFunction(() => document.body.dataset.screen === 'street-pause');
  await page.waitForTimeout(800);
  data.paused = await page.evaluate(sample, 2000);
  assert.equal(data.paused.count, 0);
  assert.equal(data.paused.simMs, 0);
  assert.deepEqual(data.errors, []);
  fs.writeFileSync(output, JSON.stringify(data) + '\n', { flag: 'wx' });
}

(async () => {
  assert.ok(+seconds > 0 && !fs.existsSync(output));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
