// node outputs/island-flight/departures.cjs <build> <new folder> [low-touch|webkit-touch] [one start]
// node outputs/island-flight/departures.cjs --check <folder>
// Run the actual starts with their yellow guides in the normal frame loop.
// Use pilot input only. No preloading waits, artificial time or position resets.
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { gzipSync, gunzipSync } = require('node:zlib');
const { timing } = require('../heartlands/flight.js');
const { flightWindows } = require('./flight.js');
const [root, out, profile = 'low-touch', only] = process.argv.slice(2);
function cadence({ rows, stamps }, fromZero = true) {
  const all = timing(rows), steady = timing(rows.filter(f => f[3] > 5));
  const { rolling10: min10, rolling1: min1 } = flightWindows(rows, fromZero);
  return { all, steady, min10, min1, finalSize: stamps.at(-1).slice(7) };
}

function verify(ids, report, data) {
  const { results } = report;
  assert.deepEqual(report.errors, []);
  assert.deepEqual(Object.keys(data), ids);
  assert.deepEqual(Object.keys(results), ids);
  assert.equal(report.cpuSlowdown || 1, report.profile === 'low-touch' ? 4 : 1);
  for (const id of ids) {
    const r = results[id], { rows, stamps } = data[id];
    assert.ok(r.clearance > 0.8 && r.maxStep < 8 && !r.failed, id);
    assert.ok(r.closest.every(m => m < 180) && (r.closest.at(-1) ?? 0) <= 50, id);
    assert.ok(rows.every(([dt, calls, triangles]) => dt > 0 && calls > 0 && triangles > 0), id);
    assert.ok(stamps.length >= 50 && stamps.some(f => f[4] > 0) && r.all.seconds > 50, id);
    assert.ok(rows.every((f, i) => Math.abs((f[3] - (i ? rows[i - 1][3] : 0)) * 1000 - f[0]) < 1.1), id);
    const recorded = cadence(data[id], report.windowOrigin === 0);
    for (const [key, value] of Object.entries(recorded)) assert.deepEqual(r[key], value, id + ' ' + key);
    const flying = stamps.filter(f => f[0] > 5);
    assert.equal(r.missing, flying.reduce((n, f) => n + f[5], 0));
    assert.equal(r.unready, flying.filter(f => !f[6]).length);
  }
}

async function flyRoute(id) {
  const { fly, field, renderer, island, S, post, STARTS, pause } = window.__kopi;
  const { at, route } = STARTS.find(s => s.id === id), path = route?.path || [];
  const closest = path.map(() => Infinity), previous = S.auto, rows = [], stamps = [];
  const started = performance.now();
  document.querySelector('#goFree').click();
  if (fly.pos.distanceTo(fly.pos.clone().set(...at)) > 0.1) throw Error('Departure changed');
  const altitude = route?.climb ? route.climb + fly.rig.float : at[1];
  const wing = fly.pos.clone(), point = fly.pos.clone();
  let next = 1, clearance = Infinity, maxStep = 0, missing = 0, unready = 0;
  let last, first, startDelay, tick = -1, drawn = renderer.info.render.frame;
  S.auto = () => {
    const stick = { x: 0, y: 0, t: 0, boost: false };
    if (!path.length || next === path.length) return stick;
    const [u, v] = path[next];
    const yaw = Math.atan2(u - fly.pos.x, fly.pos.z - v) - fly.heading;
    const aim = fly.heading + Math.atan2(Math.sin(yaw), Math.cos(yaw));
    return { ...stick, ...fly.toward(aim, Math.min(0.16, (altitude - fly.pos.y) / 185)) };
  };
  try {
    for (;;) {
      const now = await new Promise(resolve => requestAnimationFrame(resolve));
      if (document.hidden || S.mode !== 'play' || S.kind !== 'free' || S.paused ||
          renderer.getContext().isContextLost() || performance.now() - started > 180000)
        throw Error('Interrupted ' + id);
      const { frame, calls, triangles } = renderer.info.render;
      if (frame === drawn) continue;
      drawn = frame;
      const { x, y, z } = fly.pos;
      maxStep = Math.max(maxStep, point.distanceTo(fly.pos));
      point.copy(fly.pos);
      for (let d = -6; d <= 6; d++) {
        wing.set(d, 0, 0).applyQuaternion(fly.quat).add(fly.pos);
        clearance = Math.min(clearance, wing.y - field.top(wing.x, wing.z, wing.y));
      }
      path.forEach(([a,b], i) => { closest[i] = Math.min(closest[i], Math.hypot(x - a, z - b)); });
      if (closest[next] < (next === path.length - 1 ? 50 : 155)) next++;
      if (first === undefined) {
        last = first = now;
        startDelay = Math.round(performance.now() - started);
        continue;
      }
      const t = (now - first) / 1000;
      rows.push([+(now - last).toFixed(2), calls, triangles, +t.toFixed(3)]);
      last = now;
      if (Math.floor(t) !== tick) {
        tick = Math.floor(t);
        let late = 0, tiles = 0;
        for (const s of island.sectors) for (const tile of s.plan?.tiles || []) {
          if (tile.meshes) tiles++;
          else if (!tile.empty && Math.hypot(tile.x - x, tile.z - z) < 200) late++;
        }
        const ready = field.sector(x, z)?.state === 'ready';
        if (tick > 5) { missing += late; if (!ready) unready++; }
        stamps.push([tick, Math.round(x), Math.round(y), Math.round(z), tiles, late, +ready,
          post.main.width, post.main.height]);
      }
      if (path.length ? next === path.length : t >= 60) break;
    }
  } finally {
    S.auto = previous;
    pause(true);
  }
  return { rows, stamps, startDelay, maxStep: +maxStep.toFixed(2), clearance: +clearance.toFixed(2),
    closest: closest.map(Math.round), missing, unready, failed: island.log.failed };
}

async function run({ page, cdp, save, metadata }, ids) {
  if (profile === 'low-touch') {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    metadata.cpuSlowdown = 4;
    assert.equal(await page.evaluate(() => navigator.hardwareConcurrency), 4);
  }
  // The selection persists across flights, so an enabled option alone
  // cannot tell us whether the new panel is on screen after the fade.
  const panel = (screen, id) => page.waitForFunction(([key, name]) =>
    document.body.dataset.screen === key && getComputedStyle(document.getElementById(name)).opacity === '1',
    [screen, id]);
  const results = {}, data = {};
  for (const id of ids) {
    await panel('title', 'title');
    await page.tap('#goFlight');
    await panel('flight-pick', 'flightPick');
    await page.waitForFunction(key => document.querySelector('#fpStart option[value="' + key + '"]:enabled'), id);
    await page.selectOption('#fpStart', id);
    for (const [key,value] of [['hour','day'], ['sky','clear'], ['power','balanced']])
      await page.selectOption('#flightPick [data-set=' + key + ']', value);
    await page.evaluate(() => __kopi.setRide('plane'));
    const { rows, stamps, ...r } = await page.evaluate(flyRoute, id);
    data[id] = { rows, stamps };
    results[id] = { ...r, ...cadence(data[id]) };
    const { all, steady, min10 } = results[id];
    console.log(id, all.fps, steady.p95, min10.fps, r.clearance, r.missing, r.unready);
    await panel('pause', 'pause');
    await page.tap('#quit');
    await page.waitForFunction(() => document.body.dataset.screen === 'title');
  }
  save('samples.json.gz', gzipSync(JSON.stringify(data)));
  const report = { ...metadata, windowOrigin: 0, results };
  save('departures.json', JSON.stringify(report, null, 2) + '\n');
  verify(ids, report, data);
}

async function main() {
  const { ROUTES } = await import('../../src/island/scenery/routes.js');
  const ids = [...ROUTES.map(r => r.id.toLowerCase()), 'tuas', 'marine-drive', 'macpherson', 'seafront'];
  if (root === '--check') {
    const report = JSON.parse(readFileSync(join(out, 'departures.json')));
    const data = JSON.parse(gunzipSync(readFileSync(join(out, 'samples.json.gz'))));
    verify(ids, report, data);
    // The original trace stays intact. Also include the very first
    // flight interval when reviewing older captures.
    console.table(ids.map(id => {
      const { all, steady, min10, min1 } = cadence(data[id]);
      return { id, fps: all.fps, min10: min10.fps, min1: min1.fps, p95: steady.p95,
        max: all.max, start: report.results[id].startDelay };
    }));
    console.log(report.profile, ids.length, 'departures verified');
    return;
  }
  assert.ok(out && !existsSync(out) && ['low-touch', 'webkit-touch'].includes(profile));
  if (only) assert.ok(ids.includes(only));
  const { offline } = require('../heartlands/browser.cjs');
  await offline(root, out, profile, ctx => run(ctx, only ? [only] : ids));
}

main().catch(e => { console.error(e); process.exitCode = 1; });
