// Capture the real single-file production build and its island files without a server.
// node outputs/buona-vista/check.cjs [dist] [output directory] [shots|desktop|touch|low-touch|smoke|smoke-touch]
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');
const area = require.main === module ? 'buona-vista' : 'west-flight';
const [root = 'dist', out = 'output/playwright/' + area, mode = 'shots'] = process.argv.slice(2);
const touch = mode.endsWith('touch'), verify = mode.startsWith('smoke');
assert.ok(['shots', 'desktop', 'touch', 'low-touch', 'smoke', 'smoke-touch'].includes(mode));
const size = touch ? { width: 390, height: 844 } : mode === 'shots' ? { width: 1600, height: 900 } : { width: 1280, height: 720 };

// Metres east, up, south. Eye, target, vertical FOV. Ground cameras belong only to this script.
const views = {
  'star-flight': [[-7634, 72, -2475], [-7794, 32, -2582], 44],
  'star-ground': [[-7682, 1.65, -2506], [-7777, 37, -2577], 56],
  'atrium': [[-7721, 1.65, -2546], [-7772, 14, -2576], 60],
  'valley-flight': [[-7966, 70, -2960], [-8074, 60, -2820], 53],
  'valley-ground': [[-8025, 1.65, -2887], [-8076, 46, -2821], 76],
  'block-22': [[-8087, 1.65, -2872], [-8106, 11, -2851], 56],
  'windows': [[-8078, 34, -2883], [-8100, 31, -2848], 48],
  'block-23': [[-8024, 1.65, -2821], [-8040, 11, -2796], 56],
  'roof': [[-8010, 184, -2910], [-8076, 106, -2820], 46],
  'path-flight': [[-8108, 23, -2894], [-8101, 3, -2857], 47],
  'path-ground': [[-8094.8, 1.65, -2871.35], [-8058, -1.3, -2845.4], 61],
  'area': [[-7600, 183, -2843], [-7877, 33, -2690], 46],
  'blue-hour': [[-7678, 1.65, -2507], [-7777, 37, -2577], 56, 'night'],
};
async function load(browser, flight) {
  const context = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: touch ? 3 : 1, hasTouch: touch, isMobile: touch });
  const errors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://kopi.test' || !/^\/(index\.html|trailer-teaser\.mp4|island\/[\w./-]+)$/.test(url.pathname)) return route.abort();
    return route.fulfill({ path: root + url.pathname });
  });
  const page = await context.newPage();
  if (mode === 'low-touch') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 4 });
  }
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.error(m.text().slice(0, 500)); } });
  await page.addInitScript(() => {
    let seed = 831;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  });
  await page.goto('https://kopi.test/index.html' + (verify ? '' : '?scale=1'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__kopi, null, { timeout: 90000 });
  if (verify) return { page, errors };
  await page.evaluate(() => {
    const k = window.__kopi;
    k.S.manual = true;
    document.querySelector('#goFlight').click();
    k.setHour('day');
    k.setSky('clear', true);
  });
  await page.waitForFunction(() => window.__kopi.island.state === 'open');
  const scene = await page.evaluate(async flight => {
    const k = window.__kopi, { fly, island, renderer, S, post } = k;
    document.querySelector('#goFree').click();
    if (S.mode !== 'play') throw Error('Flight entry failed');
    document.body.classList.add('bare');
    fly.set(...(flight?.focus || [-7900, 110, -2675, -0.94]), 0, 0);
    k.fleet.ride.root.visible = false;
    S.time = post.uniforms.uTime.value = 42;
    island.clock = 120;
    const start = performance.now();
    let quiet = 0;
    while (performance.now() - start < 30000) {
      island.supply(1 / 60, fly);
      const busy = [...island.sectors, ...island.cells].some(s => ['loading', 'building'].includes(s.state));
      const here = island.sectors.find(s => s.c === 8 && s.r === 7);
      if (here?.fade === 1 && !busy && !island.chores && island.rail && island.log.requests === island.log.ms.length + 4) {
        if (!quiet) quiet = performance.now();
        if (performance.now() - quiet > 500) break;
      } else quiet = 0;
      await new Promise(resolve => setTimeout(resolve, 8));
    }
    if (!quiet || performance.now() - quiet <= 500) throw Error('Streaming did not settle ' + JSON.stringify(island.log));
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    const site = island.sectors.find(s => s.c === 8 && s.r === 7);
    const areas = flight ? island.sectors.filter(s => s.r === 7 && (s.c === 8 || s.c === 9)) : [site];
    if (areas.some(s => s.fade !== 1 || s.state !== 'ready')) throw Error('Incomplete scenery');
    const meshes = areas.flatMap(s => s.meshes.filter(m => m.userData.range !== undefined));
    const bytes = a => a.reduce((sum, attr) => sum + attr.byteLength, 0);
    const meshBytes = meshes.map(m => bytes([m.geometry.index.array, ...Object.values(m.geometry.attributes).map(a => a.array)]));
    const gridBytes = areas.flatMap(s => s.patches || []).map(p => bytes(Object.values(p).filter(ArrayBuffer.isView)));
    const pilot = k.STARTS.some(p => p.id === 'buona-vista');
    const original = meshes.filter(m => /^(Star Vista |Ghim Moh )/.test(m.name));
    if (pilot !== !!site.patches || pilot && original.length !== 9) throw Error('Pilot swap failed');
    return { gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL), hour: k.env.time, sky: k.weather.name,
      dpr: devicePixelRatio, scale: k.scale, msaa: post.main.samples, mapBytes: island.log.bytes, requests: island.log.requests,
      failed: island.log.failed, sectors: island.sectors.filter(s => s.state === 'ready').length, pilot,
      swaps: areas.map(s => s.replaced?.length || 0),
      local: { meshes: meshes.length, meshBytes, gridBytes, triangles: meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0) } };
  }, flight);
  assert.equal(scene.failed, 0);
  return { page, scene, errors };
}

async function shots(page, cameras = views) {
  const results = {};
  for (const [name, view] of Object.entries(cameras)) {
    const { image, ...metrics } = await page.evaluate(([eye, target, fov, hour = 'day']) => {
      const { camera, fly, island, renderer, render, env } = window.__kopi;
      if (env.time !== hour) window.__kopi.setHour(hour);
      fly.pos.set(...eye);
      camera.position.copy(fly.pos);
      camera.fov = fov;
      camera.up.set(0, 1, 0);
      camera.lookAt(...target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
      env.sun.shadow.whole = true;
      render(0);
      render(0);
      const { calls, triangles } = renderer.info.render;
      return { hour: env.time, sky: window.__kopi.weather.name, calls, triangles, image: renderer.domElement.toDataURL('image/jpeg', 0.95).split(',')[1] };
    }, view);
    writeFileSync(out + '/' + name + '.jpg', Buffer.from(image, 'base64'));
    assert.equal(metrics.hour, view[3] || 'day');
    assert.equal(metrics.sky, 'clear');
    results[name] = { view, ...metrics };
    console.log(name, metrics);
  }
  return results;
}

// Exercise the menu with real pointer/touch input before testing the streaming
// and collision boundaries in the running game with its existing test hooks.
function menu(page) {
  return async (id, screen) => {
    const el = page.locator('#' + id);
    await page.waitForTimeout(500);
    if (id === 'menuBtn' && !touch) await page.keyboard.press('p');
    else if (touch) {
      // The touch HUD acts on pointerdown and immediately hides the source button.
      await el.waitFor({ state: 'visible' });
      const box = await el.boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    else await el.click();
    await page.waitForFunction(name => document.body.dataset.screen === name, screen);
  };
}

async function smoke(page, { click }) {
  await click('goFlight', 'flight-pick');
  await page.waitForFunction(() => document.querySelector('#fpStart option[value="buona-vista"]:enabled'));
  await page.locator('#fpStart').selectOption('buona-vista');
  await page.locator('#flightPick [data-set="hour"]').selectOption('day');
  await page.locator('#flightPick [data-set="sky"]').selectOption('clear');
  await page.waitForFunction(() => window.__kopi.island.sectors.some(s => s.c === 8 && s.r === 7 && s.fade === 1 && s.patches));
  assert.equal(await page.locator('#fpFrom').innerText(), 'From Buona Vista');
  const prefetched = await page.evaluate(() => !window.__kopi.island.group.visible);
  assert.ok(prefetched);
  await click('goFree', 'play');
  await page.waitForFunction(() => window.__kopi.fly.pos.x < -7496);
  await page.screenshot({ path: out + '/' + mode + '.jpg', quality: 92 });
  await click('menuBtn', 'pause');
  const entry = await page.evaluate(() => {
    const { S, fly, island, city, env, weather } = window.__kopi;
    return { mode: S.mode, kind: S.kind, paused: S.paused, pos: fly.pos.toArray(), speed: fly.speed,
      hour: env.time, sky: weather.name, ids: city.lots.map(b => b.id), credited: !!document.querySelector('#pause .credits a'),
      map: island.state, visible: island.group.visible };
  });
  assert.ok(entry.kind === 'free' && entry.paused && entry.credited && entry.visible && entry.speed > 50);
  assert.ok(entry.pos[0] > -7950 && entry.pos[1] === 172);
  await click('resume', 'play');
  await page.waitForFunction(x => window.__kopi.fly.pos.x < x - 4, entry.pos[0]);
  const checks = await page.evaluate(async () => {
    const k = window.__kopi, { S, fly, island, field, city, camera, THREE } = k;
    S.manual = true;
    const site = island.sectors.find(s => s.c === 8 && s.r === 7);
    const models = () => site.meshes.filter(m => /^(Star Vista |Ghim Moh )/.test(m.name));
    const waitFor = async ok => {
      const t = performance.now();
      while (!ok()) {
        if (performance.now() - t > 20000) throw Error('Map did not settle at ' + fly.pos.toArray());
        island.supply(1 / 60, fly);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    };
    // Raycast the base city itself, independently of the sector and its collision grids.
    const baseRoofs = () => [[-7770, -2586], [-8125, -2859], [-8032, -2779]].map(([x, z]) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 180, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(city.group.children, false)[0]?.point.y || 0;
    });
    const swaps = [baseRoofs()];
    island.show(false);
    swaps.push(baseRoofs());
    island.show(true);
    swaps.push(baseRoofs());
    const route = k.STARTS.find(p => p.id === 'buona-vista').at;
    const stick = { x: 0, y: 0, t: 0, boost: false };
    const step = () => fly.step(1 / 60, stick);
    let min = Infinity;
    fly.set(...route, 70, 0.58);
    for (let i = 0; i < 3600; i++) {
      const event = step();
      const { x, y, z } = fly.pos;
      if (event) throw Error('No-input flight ' + i + ' ' + event + ' ' + fly.pos.toArray());
      if (!field.sector(x, z)) await waitFor(() => field.sector(x, z));
      min = Math.min(min, y - field.top(x, z, y));
    }
    const end = fly.pos.toArray();
    const probes = [[-7776,-2580,10], [-7776,-2580,24], [-7776,-2580,78], [-8125,-2859,100], [-8032,-2779,100]].map(([x,z,y]) => {
      fly.set(x, y, z, 0, 60, 0.58);
      return { x,y,z,top: field.top(x,z,y), rescue: field.top(x,z), event: step() };
    });
    // Under the hall, heading into the atrium from the drop-off.
    fly.set(-7722, 11, -2580, -Math.PI / 2, 60, 0.58);
    for (let i = 0; i < 70; i++) if (step()) throw Error('Atrium blocked at ' + fly.pos.toArray());
    const atriumEnd = fly.pos.toArray();
    fly.set(-7900, 110, -2675, -0.94, 0, 0);
    const detail = models().filter(m => m.userData.range).map(m => {
      const { mid, range } = m.userData;
      const visibility = [-10, 10, -10].map(offset => {
        camera.position.set(mid[0] + range + offset, 0, mid[1]);
        for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
        return m.visible;
      });
      return { name: m.name, range, visibility };
    });
    // Leave the sector, then return and check there is just one complete set.
    const disposed = [];
    for (const m of models()) m.geometry.addEventListener('dispose', () => disposed.push(m.name));
    fly.set(-1450, 230, 300, 0, 0, 0);
    await waitFor(() => site.state === 'idle');
    swaps.push(baseRoofs());
    if (site.patches || models().length) throw Error('Unreleased local grid or model');
    fly.set(...route, 70, 0.58);
    await waitFor(() => site.state === 'ready' && site.fade === 1);
    swaps.push(baseRoofs());
    const restored = models().map(m => m.name);
    S.manual = false;
    return { swaps, min, end, probes, atriumEnd, detail, disposed, restored, failed: island.log.failed };
  });
  console.log({ entry, ...checks });
  assert.deepEqual(checks.probes.map(p => p.event), [null, 'crash', null, 'crash', 'crash']);
  assert.ok(checks.min > 0.8 && checks.probes[0].rescue > 70);
  assert.equal(checks.detail.length, 5);
  for (const d of checks.detail) assert.deepEqual(d.visibility, [true, false, true]);
  assert.equal(checks.disposed.length, 9);
  assert.equal(new Set(checks.restored).size, 9);
  assert.equal(checks.restored.length, 9);
  assert.deepEqual(checks.disposed, checks.restored);
  assert.equal(checks.failed, 0);
  for (const [i, roofs] of checks.swaps.entries()) {
    if (i % 2 === 0) assert.deepEqual(roofs, [0, 0, 0]);
    else assert.ok(roofs[0] >= 42 && roofs[1] >= 122 && roofs[2] >= 122);
  }
  await click('menuBtn', 'pause');
  await click('quit', 'title');
  const left = await page.evaluate(() => !window.__kopi.island.group.visible);
  assert.ok(left);
  return { prefetched, entry, ...checks, left };
}

// Time an actual free flight with the HUD, aircraft, streaming and normal game loop.
// The baseline has no Buona Vista menu item, so set the same pose on both builds.
async function bench(page, flight) {
  // Use the project's low-device CPU stress setting on the touch profile,
  // only during the warm-up and the timed flight. The GPU is still the host's.
  if (mode === 'low-touch') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    assert.equal(await page.evaluate(() => navigator.hardwareConcurrency), 4);
  }
  const run = await page.evaluate(async flight => {
    const k = window.__kopi, { S, fly, field, renderer, island, post } = k;
    const entry = flight?.entry || [-7470, 172, -2370, -1.14];
    const until = 42 + (flight?.seconds || 14);
    const limit = Math.max(60000, (until - 42) * 3500);
    const start = k.STARTS.find(p => p.id === (flight?.id || 'buona-vista'));
    if (start && start.at.some((v, i) => v !== entry[i])) throw Error('Different start');
    document.body.classList.remove('bare');
    k.fleet.ride.root.visible = true;
    const reset = () => {
      fly.set(...entry, 70, 0.58);
      island.clock = 120;
      S.time = post.uniforms.uTime.value = 42;
      k.snap();
    };
    const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
    reset();
    S.manual = false;
    // One unmeasured pass brings in the adjacent map cells and compiles materials.
    const started = performance.now();
    while (S.time < until) {
      await tick();
      if (S.paused || performance.now() - started > limit) throw Error('Warm-up stalled');
    }
    reset();
    let then = await tick(), frame = renderer.info.render.frame, clearance = Infinity;
    const intervals = [], calls = [], triangles = [];
    while (S.time < until) {
      const now = await tick(), draw = renderer.info.render;
      if (S.paused || S.mode !== 'play' || now - started > 2 * limit) throw Error('Flight interrupted');
      if (draw.frame === frame) continue;
      const { x, y, z } = fly.pos;
      clearance = Math.min(clearance, y - field.top(x, z, y));
      intervals.push(Math.round((now - then) * 10) / 10);
      calls.push(draw.calls);
      triangles.push(draw.triangles);
      then = now;
      frame = draw.frame;
    }
    S.manual = true;
    return { entry, end: fly.pos.toArray(), clearance, intervals, calls, triangles, resolution: [post.main.width, post.main.height],
      gameSeconds: S.time - 42, failures: island.log.failed, mapBytesEnd: island.log.bytes, requestsEnd: island.log.requests };
  }, flight);
  const { intervals, calls, triangles, ...info } = run;
  assert.equal(info.failures, 0);
  assert.ok(info.clearance > 0.8 && (flight ? info.end[2] > -1550 : info.end[0] < -8100) && intervals.length > 100);
  const quantile = (a, q) => [...a].sort((x, y) => x - y)[Math.ceil(a.length * q) - 1];
  const ms = intervals.reduce((a, b) => a + b);
  const timings = {
    frames: intervals.length, mean: +(ms / intervals.length).toFixed(2), fps: +(1000 * intervals.length / ms).toFixed(2),
    p50: quantile(intervals, 0.5), p95: quantile(intervals, 0.95), p99: quantile(intervals, 0.99),
    over33ms: intervals.filter(t => t > 33.5).length, callsP50: quantile(calls, 0.5), trianglesP50: quantile(triangles, 0.5),
  };
  console.log({ ...info, timings });
  writeFileSync(out + '/' + mode + '.csv', 'interval_ms,calls,triangles\n' + intervals.map((v, i) => [v, calls[i], triangles[i]].join(',')).join('\n') + '\n');
  if (mode === 'low-touch') return { ...info, timings, cores: 4, cpuSlowdown: 4 };
  return { ...info, timings };
}

async function run({ flight, cameras, test = smoke } = {}) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const { page, scene, errors } = await load(browser, flight);
    const html = readFileSync(root + '/index.html');
    const summary = { node: process.version, chrome: browser.version(), size, bytes: html.length, gzip: gzipSync(html).length, ...scene };
    console.log(summary);
    if (mode === 'shots') Object.assign(summary, { seed: 831, sceneSeconds: 42, islandSeconds: 120 });
    const results = verify ? await test(page, { mode, out, touch, click: menu(page) }) :
      mode === 'shots' ? await shots(page, cameras) : await bench(page, flight);
    assert.deepEqual(errors, []);
    writeFileSync(out + '/' + mode + '.json', JSON.stringify({ ...summary, results, errors }, null, 2) + '\n');
  } finally { await browser.close(); }
}

module.exports = run;
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });
