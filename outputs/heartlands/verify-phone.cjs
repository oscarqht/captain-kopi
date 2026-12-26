// --check <phone export> needs only Node. The browser test uses Playwright
// to exercise the same download in Chrome, without certifying a handset.
const { gzipSync, gunzipSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { timing, slowestWindow } = require('./flight.js');
const [root, out, mode = 'full', profile = 'touch'] = process.argv.slice(2);
assert.ok(['smoke', 'full'].includes(mode));
const seconds = mode === 'full' ? 600 : 16;

async function intercept(route, url) {
  const name = url.pathname.split('/').at(-1);
  if (!['phone.html', 'flight.js'].includes(name)) return;
  const path = join(__dirname, name);
  if (mode === 'smoke' && name === 'phone.html') {
    // Shorten the test copy only. A short result must never qualify.
    const html = readFileSync(path, 'utf8').replace('measureFlight(game, 600, notify)', 'measureFlight(game, 16, notify)');
    await route.fulfill({ contentType: 'text/html', body: html });
  } else await route.fulfill({ path });
  return true;
}

// The browser page exports a single JSON file. Recompute the flight metrics
// locally without sharing its user agent, device details or full frame trace.
function checkDownload({ rows, stamps, summary: s, passed, reached, sizeOK }) {
  const half = s.duration / 2;
  assert.ok(rows.at(-1)[3] >= s.duration && rows.every((r, i) =>
    r[0] > 0 && Math.abs((r[3] - (i ? rows[i - 1][3] : 0)) * 1000 - r[0]) < 1.1));
  assert.deepEqual(s.all, timing(rows));
  assert.deepEqual(s.steady, timing(rows.filter(r => r[3] > 5 && (r[3] < half || r[3] > half + 2))));
  assert.deepEqual(s.rolling10, slowestWindow(rows));
  assert.deepEqual(s.firstResolution, stamps[0].slice(8, 10));
  assert.deepEqual(s.endResolution, stamps.at(-1).slice(8, 10));
  assert.equal(s.turns, stamps.at(-1)[10]);
  assert.ok(stamps.every((row, i) => (!i || row[0] > stamps[i - 1][0]) && row[8] > 0 && row[9] > 0));
  for (const area of ['toa', 'yishun', 'day', 'night'])
    assert.deepEqual(s.byArea[area], timing(rows.filter(r => r[4] === area || r[5] === area)));
  assert.deepEqual(s.highestBlocks, [4, 5].map(k => Math.max(...stamps.map(r => r[k]))));
  assert.equal(reached, s.seen[0] === 40 && s.seen[1] === 14);
  const bins = [];
  for (let t = 0; t + 10 <= rows.at(-1)[3]; t += 10) {
    bins.push(timing(rows.filter(r => r[3] > t && r[3] <= t + 10)));
  }
  assert.deepEqual(s.first10, bins[0]);
  assert.deepEqual(s.last10, bins.at(-1));
  assert.deepEqual(s.worst10, bins.reduce((a, b) => b.fps < a.fps ? b : a));
  const rate = s.duration >= 600 && s.all.fps >= 30 && s.steady.p95 <= 33.3 &&
    s.rolling10.fps >= 30 && bins.length >= 60 && bins.every(b => b.fps >= 30) &&
    s.byArea.toa?.fps >= 30 && s.byArea.yishun?.fps >= 30 &&
    s.minClearance > 0.8 && s.maxStep < 8 && s.turns >= 3 && s.failed === 0;
  assert.equal(rate, s.rateTargetMet);
  assert.equal(passed, sizeOK && reached && s.graphics === 'balanced' && rate);
  return { passed, reached, sizeOK, seconds: s.duration, turns: s.turns, fps: s.all.fps,
    min10: s.rolling10.fps, steadyP95ms: s.steady.p95, p99ms: s.all.p99, maxMs: s.all.max,
    min1: slowestWindow(rows, 1), first10: bins[0].fps, last10: bins.at(-1).fps,
    last60: s.duration >= 60 ? timing(rows.filter(r => r[3] > s.duration - 60)).fps : null,
    firstResolution: s.firstResolution, endResolution: s.endResolution };
}

async function test({ page, save, metadata }) {
  const capture = async name => save(name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 88 }));
  await page.goto('https://kopi.test/outputs/heartlands/phone.html');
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
  assert.equal(download.suggestedFilename(), 'heartlands-flight.json');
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
  assert.ok(summary.highestBlocks[0] > 0 && stamps.length >= seconds);
  assert.equal(reached, mode === 'full');
  assert.equal(await page.locator('h1').innerText(), passed ? '今次飛行數值達標' : '今次飛行未達標');
  await page.tap('#again');
  await page.locator('#start').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#save').isVisible(), false);
  // Retain the emulated intervals without the browser's user agent.
  delete report.device;
  save('simulation.json.gz', gzipSync(JSON.stringify({ simulated: true, ...report })));
  save('flow.json', JSON.stringify({ ...metadata, simulated: true, exportedBytes: raw.length, reached, passed, summary }, null, 2) + '\n');
  console.log('Emulated touch page', summary.duration, summary.seen, summary.all.fps, summary.rolling10, passed);
}

if (root === '--check') {
  const raw = readFileSync(out);
  const record = JSON.parse(out.endsWith('.gz') ? gunzipSync(raw) : raw);
  const metrics = checkDownload(record);
  if (record.simulated) console.log('Desktop simulation');
  console.log('Timing and coverage only. Verify the physical phone separately.', metrics);
  if (!metrics.passed) process.exitCode = 1;
} else {
  const { offline } = require('./browser.cjs');
  offline(root, out, profile, test, intercept).catch(e => { console.error(e); process.exitCode = 1; });
}
