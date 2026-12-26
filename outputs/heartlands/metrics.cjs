// Recalculate actual intervals from four production captures. No browser needed.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { readFileSync, writeFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const { timing, slowestWindow } = require('./flight.js');
const folder = process.argv[2];
const keys = ['before-desktop', 'after-desktop', 'before-low-touch', 'after-low-touch'];
const samples = [], results = [], builds = new Map();
const check = process.argv.includes('--check');
const csv = name => gunzipSync(readFileSync(name)).toString().trim().split('\n').slice(1)
  .map(line => line.split(',').map(x => Number.isFinite(+x) ? +x : x));

for (const key of keys) {
  const path = name => join(folder, key, name);
  const data = JSON.parse(readFileSync(path('result.json')));
  const frames = csv(path('frames.csv.gz')), history = csv(path('samples.csv.gz'));
  assert.deepEqual(data.errors, []);
  const phase = key.split('-')[0], profile = key.slice(phase.length + 1);
  assert.equal(data.profile, profile);
  assert.equal(data.cpuSlowdown || 1, profile === 'low-touch' ? 4 : 1);
  if (profile === 'low-touch') assert.equal(data.cores, 4);
  const build = [data.bytes, data.gzip];
  if (builds.has(phase)) assert.deepEqual(build, builds.get(phase));
  else builds.set(phase, build);
  assert.equal(data.duration, 600);
  assert.equal(data.failed, 0);
  assert.equal(data.graphics, 'balanced');
  assert.equal(data.turns, 3);
  assert.ok(data.minClearance > 0.8 && data.maxStep < 8);
  assert.ok(frames.at(-1)[3] >= 600 && history.length >= 600);
  assert.deepEqual(history[0].slice(8, 10), data.firstResolution);
  assert.deepEqual(history.at(-1).slice(8, 10), data.endResolution);
  assert.equal(history.at(-1)[10], data.turns);
  assert.ok(history.at(-1)[11] <= data.mapBytes);
  assert.deepEqual([4, 5].map(c => Math.max(...history.map(r => r[c]))), data.highestBlocks);
  assert.deepEqual(timing(frames), data.all);
  assert.deepEqual(timing(frames.filter(r => r[3] > 5 && (r[3] < 300 || r[3] > 302))), data.steady);
  if (key.startsWith('after')) assert.deepEqual(data.seen, [40, 14]);
  const windows = { full: frames };
  for (let i = 0; i < 60; i++) windows['bin-' + i * 10] = frames.filter(r => r[3] > i * 10 && r[3] <= (i + 1) * 10);
  const visits = { toa: 0, yishun: 0 };
  let last, part;
  for (const row of frames) {
    const area = row[4];
    if (area !== last && area in visits) {
      part = area + '-' + (++visits[area]);
      windows[part] = [];
    }
    if (area in visits) windows[part].push(row);
    last = area;
  }
  assert.deepEqual(visits, { toa: 4, yishun: 4 });
  const turns = history.filter((r, i) => i && r[10] !== history[i - 1][10]);
  assert.equal(turns.length, 3);
  // Four seconds into each left bank, northbound flights have moved west,
  // southbound flights east. Don't compare traces that took opposite arcs.
  turns.forEach((stamp, i) => {
    const after = history.find(r => r[0] === stamp[0] + 4);
    assert.ok(after && (after[1] - stamp[1]) * (i === 1 ? 1 : -1) > 150, key + ' turn ' + (i + 1));
    windows['turn-' + (i + 1)] = frames.filter(r => r[3] > stamp[0] - 1 && r[3] <= stamp[0] + 9);
  });
  for (const [name, rows] of Object.entries(windows)) {
    const r = timing(rows);
    samples.push([key, name, rows[0][3], rows.at(-1)[3], r.frames, r.fps, r.p50, r.p95, r.p99, r.max, r.over33, r.over50, r.avgCalls, r.avgTriangles]);
  }
  const roll = slowestWindow(frames), second = slowestWindow(frames, 1);
  const finalMinute = timing(frames.filter(r => r[3] > 540));
  const widths = history.filter(r => r[0] < 600).map(r => r[8]);
  const meanWidth = Math.round(widths.reduce((a, b) => a + b, 0) / widths.length);
  // Use the full set of intervals to validate the gate, including first entry.
  const rate = data.all.fps >= 30 && data.steady.p95 <= 33.3 && roll.fps >= 30 &&
    Object.entries(windows).every(([key, rows]) => !key.startsWith('bin-') || timing(rows).fps >= 30) &&
    ['toa', 'yishun'].every(area => timing(frames.filter(r => r[4] === area)).fps >= 30);
  assert.equal(rate, data.rateTargetMet);
  if (data.rolling10) assert.deepEqual(roll, data.rolling10);
  const worst = frames.reduce((a, b) => a[0] > b[0] ? a : b);
  results.push([key, data.startupMs, data.all.frames, data.all.fps, data.steady.p95, data.all.p99, data.all.max, worst[3],
    roll.fps, roll.start, data.first10.fps, data.last10.fps, data.all.over50, data.mapBytes, data.peakBytes || 0,
    data.gzip, data.minClearance, data.rateTargetMet, second.fps, second.start, finalMinute.fps,
    Math.min(...widths), meanWidth, data.endResolution[0], data.endResolution[1]]);
}
function save(name, header, rows) {
  const path = join(folder, name + '.csv');
  const body = [header, ...rows.map(r => r.join(','))].join('\n') + '\n';
  if (check) assert.equal(readFileSync(path, 'utf8'), body);
  else writeFileSync(path, body, { flag: 'wx' });
}
save('summary', 'run,startup_ms,frames,fps,steady_p95_ms,p99_ms,max_ms,time_of_max_s,rolling10_min_fps,rolling10_start_s,first10_fps,last10_fps,over50,map_bytes,sampled_resident_detail_bytes,gzip_bytes,min_gap_m,timing_target,rolling1_min_fps,rolling1_start_s,last60_fps,min_width_px,mean_width_px,end_width_px,end_height_px', results);
save('segments', 'run,window,start_s,end_s,frames,fps,p50_ms,p95_ms,p99_ms,max_ms,over33_3,over50,avg_calls,avg_triangles', samples);
console.table(results.map(([run, , frames, fps, p95, p99, max, , min10]) => ({ run, frames, fps, min10, p95, p99, max })));
