// node outputs/flight-load/measure.cjs dist result.json [default|balanced|low|full] [seconds] [width] [height] [dpr] [sky]
// Use "default" for a build without a graphics selector. Supply a new file for each run.
// Run with Node, Playwright and Chrome. No dev server or external requests.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), assert = require('node:assert/strict');
const [root, output, variant = 'default', seconds = '180', width = '1512', height = '900', dpr = '2', sky = 'clear'] = process.argv.slice(2);
const size = { width: +width, height: +height };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const mean = a => a.reduce((sum, x) => sum + x, 0) / a.length;
const round = n => Math.round(n * 100) / 100;
function gpu() {
  if (process.platform !== 'darwin') return null;
  const s = execFileSync('/usr/sbin/ioreg', ['-r', '-c', 'IOAccelerator', '-l'], { encoding: 'utf8', maxBuffer: 8388608 });
  const m = s.match(/"Device Utilization %"\s*=\s*(\d+)/);
  return m ? +m[1] : null;
}

// Keep the plane turning over downtown at a comparable height and speed on each run.
function orbit() {
  const k = window.__kopi;
  k.S.auto = fly => {
    const { x, y, z } = fly.pos, radius = Math.hypot(x, z);
    const bearing = Math.atan2(x, -z) + Math.PI / 2 + Math.max(-0.75, Math.min(0.75, (radius - 1350) / 600));
    const turn = bearing - fly.heading;
    const target = fly.heading + Math.atan2(Math.sin(turn), Math.cos(turn));
    return { ...fly.toward(target, Math.max(-0.16, Math.min(0.16, (370 - y) / 250))), t: 0, boost: false };
  };
}

async function sample(ms) {
  const k = window.__kopi, r = k.renderer.info;
  const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
  const start = await tick(), gameStart = k.S.time;
  let now = start, last = start, frame = r.render.frame, calls = 0, triangles = 0, count = 0;
  const intervals = [], main = k.post.main;
  do {
    now = await tick();
    if (r.render.frame === frame) continue;
    frame = r.render.frame; intervals.push(Math.round((now - last) * 10) / 10); last = now;
    calls += r.render.calls; triangles += r.render.triangles; count++;
  } while (now - start < ms);
  return {
    ms: now - start, simMs: (k.S.time - gameStart) * 1000, count, intervals, calls, triangles,
    position: k.fly.pos.toArray().map(Math.round), screen: document.body.dataset.screen,
    scene: [main.width, main.height, main.samples], shadow: k.env.sun.shadow.map.width,
    mirror: [k.refl.rt.width, k.refl.rt.height], ratio: k.post.ratio, buffers: r.memory.textures,
    sky: k.weather.name, requests: k.island.log.requests, failures: k.island.log.failed
  };
}
async function run(browser) {
  const system = await browser.newBrowserCDPSession();
  const context = await browser.newContext({viewport: size, screen: size, deviceScaleFactor: +dpr});
  const origin = 'https://kopi.test';
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || !/^\/(?:index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(url.pathname)) return route.abort();
    return route.fulfill({ path: root + url.pathname });
  });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const data = { size, dpr: +dpr, variant, sky, start: new Date().toISOString(), chrome: browser.version(), samples: [], errors: [] };
  page.on('pageerror', e => { console.error(e.message); data.errors.push(e.message); });
  page.on('console', m => { if (m.type() === 'error') data.errors.push(m.text().slice(0, 180)); });
  await cdp.send('Performance.enable');
  async function metrics() {
    const { processInfo } = await system.send('SystemInfo.getProcessInfo');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const m = Object.fromEntries(metrics.map(x => [x.name, x.value]));
    return { t: m.Timestamp, task: m.TaskDuration, heap: m.JSHeapUsedSize, processInfo };
  }
  await page.goto(origin + '/index.html', {waitUntil:'domcontentloaded', timeout: 90000});
  await page.waitForFunction(() => window.__kopi, null, {timeout: 120000});
  data.renderer = await page.evaluate(() => {
    const g = window.__kopi.renderer.getContext();
    return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  await pause(600); await page.click('#goFlight');
  await page.waitForFunction(() => window.__kopi.island.state === 'open');
  if (variant !== 'default') await page.selectOption('#flightPick [data-set=power]', variant);
  if (sky !== 'clear') await page.evaluate(n => window.__kopi.setSky(n, true), sky);
  await pause(2200); await page.click('#goFree');
  await page.waitForFunction(() => document.body.dataset.screen === 'play');
  await page.evaluate(orbit);
  console.log(data.renderer, variant, size, dpr, sky, 'starting flight');
  await pause(1000);
  for (let t = 0; t < +seconds; t += 15) {
    const a = await metrics(), device = [];
    const timer = setInterval(() => { const v = gpu(); if (v !== null) device.push(v); }, 1000);
    let w;
    try { w = await page.evaluate(sample, Math.min(+seconds - t, 15) * 1000); }
    finally { clearInterval(timer); }
    const b = await metrics(), duration = b.t - a.t;
    const cpu = b.processInfo.reduce((sum,p) => {
      const prev = a.processInfo.find(q => q.id === p.id);
      return prev ? sum + p.cpuTime - prev.cpuTime : sum;
    }, 0);
    Object.assign(w, { cpu: round(cpu / duration * 100), main: round((b.task - a.task) / duration * 100),
      heapMiB: round(b.heap / (1024 * 1024)), gpu: device.length ? round(mean(device)) : null, device });
    console.log([t, w.position, w.scene, round(1000*w.count/w.ms), w.cpu, w.gpu, Math.round(w.calls*1000/w.ms), Math.round(w.triangles/1000/w.ms), Math.round(w.simMs), w.failures]);
    data.samples.push(w);
    assert.equal(w.screen, 'play'); assert.equal(w.failures, 0); assert.ok(w.count > 0);
  }
  await page.keyboard.press('p');
  await page.waitForFunction(() => document.body.dataset.screen === 'pause');
  await pause(1000); data.paused = await page.evaluate(sample, 2000);
  assert.equal(data.paused.count,0);
  fs.writeFileSync(output, JSON.stringify(data) + '\n', {flag:'wx'});
  assert.deepEqual(data.errors, []);
}
(async () => {
  assert.ok(+seconds > 0 && !fs.existsSync(output));
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
