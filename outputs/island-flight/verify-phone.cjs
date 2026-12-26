// --check <phone export> needs only Node. The browser test uses Playwright
// to exercise the same download in Chrome, without certifying a handset.
const { gzipSync, gunzipSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { timing } = require('../heartlands/flight.js');
const { flightWindows } = require('./flight.js');
const [root, out, mode = 'full', profile = 'touch'] = process.argv.slice(2);
if (require.main === module) assert.ok(['smoke', 'full'].includes(mode));
const seconds = mode === 'full' ? 720 : 16;

async function intercept(route, url) {
  const name = url.pathname.split('/').at(-1);
  if (!['phone.html', 'flight.js'].includes(name)) return;
  const path = url.pathname === '/outputs/heartlands/flight.js' ?
    join(__dirname, '../heartlands/flight.js') : join(__dirname, name);
  if (mode === 'smoke' && name === 'phone.html') {
    // Shorten the test copy only. A short result must never qualify.
    const html = readFileSync(path, 'utf8').replace('measure(game, 720, notify)', 'measure(game, 16, notify)');
    await route.fulfill({ contentType: 'text/html', body: html });
  } else await route.fulfill({ path });
  return true;
}

// The browser page exports a single JSON file. Recompute the flight metrics
// locally without sharing its user agent, device details or full frame trace.
function checkTiming(rows, stamps, s) {
  const half = s.duration / 2;
  assert.ok(rows.at(-1)[3] >= s.duration && rows.every((r, i) =>
    r[0] > 0 && Math.abs((r[3] - (i ? rows[i - 1][3] : 0)) * 1000 - r[0]) < 1.1));
  assert.deepEqual(s.all, timing(rows));
  assert.deepEqual(s.steady, timing(rows.filter(r => r[3] > 5 && (r[3] < half || r[3] > half + 2))));
  const recorded = flightWindows(rows, s.windowOrigin === 0);
  assert.deepEqual(s.rolling10, recorded.rolling10);
  assert.deepEqual(s.rolling1, recorded.rolling1);
  assert.deepEqual(s.last60, timing(rows.filter(r => r[3] > s.duration - 60)));
  assert.deepEqual(s.firstResolution, stamps[0].slice(12, 14));
  assert.deepEqual(s.endResolution, stamps.at(-1).slice(12, 14));
  assert.ok(stamps.every((r, i) => (!i || r[0] > stamps[i - 1][0]) && r[12] > 0 && r[13] > 0));
  assert.equal(s.peakTiles, Math.max(...stamps.map(r => r[5])));
  assert.equal(s.peakBlocks, Math.max(...stamps.map(r => r[6])));
  assert.equal(s.missing, stamps.reduce((n, r) => n + (r[0] > 5 ? r[8] : 0), 0));
  assert.equal(s.peakBytes, Math.max(...stamps.map(r => r[9])));
  for (const leg of new Set(rows.map(r => r[4])))
    assert.deepEqual(s.perLeg[leg], timing(rows.filter(r => r[4] === leg)));
  assert.equal(s.reached, Object.keys(s.closest).length === 18 &&
    Object.entries(s.closest).every(([name, d]) => name === 'West' || Number.isFinite(d) && d < 350));
  const rate = rolling10 => s.duration >= 720 && s.all.fps >= 30 && s.steady.p95 <= 33.3 &&
    rolling10.fps >= 30 && s.reached && s.minClearance > 0.8 && s.maxStep < 8 && s.failed === 0;
  assert.equal(rate(recorded.rolling10), s.rateTargetMet);
  const windows = s.windowOrigin === 0 ? recorded : flightWindows(rows);
  return { ...windows, rateTargetMet: rate(windows.rolling10) };
}

function checkDownload({ rows, stamps, summary: s, passed, reached, sizeOK }) {
  const result = checkTiming(rows, stamps, s);
  assert.equal(reached, s.reached && s.peakBlocks > 0 && s.seenTiles > 0);
  assert.equal(passed, sizeOK && reached && s.graphics === 'balanced' && s.rateTargetMet);
  return { passed: sizeOK && reached && s.graphics === 'balanced' && result.rateTargetMet,
    windows: result, reached, sizeOK, seconds: s.duration, peakBlocks: s.peakBlocks, fps: s.all.fps,
    min10: result.rolling10.fps, steadyP95ms: s.steady.p95, p99ms: s.all.p99, maxMs: s.all.max,
    min1: result.rolling1, late: s.missing,
    last60: s.duration >= 60 ? s.last60.fps : null,
    firstResolution: s.firstResolution, endResolution: s.endResolution };
}

async function test({ page, save, metadata }) {
  const capture = async name => save(name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 88 }));
  await page.goto('https://kopi.test/outputs/island-flight/phone.html');
  await capture('intro');
  await page.tap('#start');
  await page.waitForFunction(() => !document.querySelector('#again').hidden || document.querySelector('progress').value >= 5,
    null, { timeout: 100000 });
  await capture('run');
  await page.locator('#again').waitFor({ state: 'visible', timeout: 100000 + seconds * 1000 });
  assert.ok(await page.locator('#save').isVisible(), await page.locator('main').innerText());
  assert.equal(await page.locator('iframe').count(), 0);
  await capture('finished');
  const [download] = await Promise.all([page.waitForEvent('download'), page.tap('#save')]);
  assert.equal(download.suggestedFilename(), 'island-flight.json');
  const raw = readFileSync(await download.path());
  const report = JSON.parse(raw);
  const { stamps, summary, passed, reached, sizeOK } = report;
  const metrics = checkDownload(report);
  const note = await page.locator('#note').innerText();
  const stats = await page.locator('#stats').innerText();
  assert.ok(note.includes('最慢 1 秒 ' + metrics.min1.fps + ' FPS'));
  assert.ok(stats.includes(metrics.endResolution.join(' × ')));
  if (metrics.last60) assert.ok(stats.includes('最後一分鐘 ' + metrics.last60 + ' FPS'));
  assert.equal(seconds, summary.duration);
  assert.equal(summary.failed, 0);
  assert.equal(sizeOK, true);
  assert.ok(summary.peakTiles > 0 && stamps.length >= seconds - 2);
  assert.equal(reached, mode === 'full');
  assert.equal(await page.locator('h1').innerText(), passed ? '今次飛行數值達標' : '今次飛行未達標');
  await page.tap('#again');
  await page.locator('#start').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#save').isVisible(), false);
  // Retain the emulated intervals without the browser's user agent.
  delete report.device;
  save('simulation.json.gz', gzipSync(JSON.stringify({ simulated: true, ...report })));
  save('flow.json', JSON.stringify({ ...metadata, simulated: true, exportedBytes: raw.length, reached, passed, summary }, null, 2) + '\n');
  console.log('Emulated touch page', summary.duration, summary.seenTiles, summary.all.fps, summary.rolling10, passed);
}

if (require.main !== module) {
  module.exports = { checkTiming, checkDownload };
} else if (root === '--check') {
  const raw = readFileSync(out);
  const record = JSON.parse(out.endsWith('.gz') ? gunzipSync(raw) : raw);
  const metrics = checkDownload(record);
  if (record.simulated) console.log('Desktop simulation');
  console.log('Timing and coverage only. Verify the physical phone separately.', metrics);
  if (!metrics.passed) process.exitCode = 1;
} else {
  const { offline } = require('../heartlands/browser.cjs');
  offline(root, out, profile, test, intercept).catch(e => { console.error(e); process.exitCode = 1; });
}
