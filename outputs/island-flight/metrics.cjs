// Recheck the saved 12-minute captures without running WebGL.
// node outputs/island-flight/metrics.cjs output/playwright/island-flight/verification [--check]
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const { checkTiming, checkDownload } = require('./verify-phone.cjs');
const { timing } = require('../heartlands/flight.js');
const folder = process.argv[2], check = process.argv.includes('--check');
const builds = new Map(), baselines = new Map(), runs = [], sections = [];
const csv = path => gunzipSync(readFileSync(path)).toString().trim().split('\n').slice(1)
  .map(row => row.split(',').map(x => Number.isFinite(+x) ? +x : x));

const profiles = ['desktop', 'low-touch', 'touch', 'webkit-touch'];
for (const key of profiles.flatMap(p => ['before-' + p, 'after-' + p])) {
  const path = name => join(folder, key, name);
  const phase = key.split('-')[0], profile = key.slice(phase.length + 1);
  const simulated = profile === 'touch' || profile === 'webkit-touch';
  const meta = JSON.parse(readFileSync(path(simulated ? 'flow.json' : 'result.json')));
  const s = simulated ? meta.summary : meta;
  let rows, stamps, windows;
  if (simulated) {
    const exported = JSON.parse(gunzipSync(readFileSync(path('simulation.json.gz'))));
    assert.ok(exported.simulated && meta.simulated && exported.sizeOK);
    assert.deepEqual(s, exported.summary);
    assert.equal(exported.passed, meta.passed);
    windows = checkDownload(exported).windows;
    ({ rows, stamps } = exported);
  } else {
    rows = csv(path('frames.csv.gz'));
    stamps = csv(path('samples.csv.gz'));
    windows = checkTiming(rows, stamps, s);
  }
  const settings = [meta.seed, meta.chrome || meta.webkit, meta.gpu, meta.size, s.dpr, s.cores];
  if (phase === 'before') baselines.set(profile, settings);
  else assert.deepEqual(settings, baselines.get(profile));
  const build = [meta.bytes, meta.gzip];
  if (builds.has(phase)) assert.deepEqual(build, builds.get(phase));
  else builds.set(phase, build);
  assert.deepEqual(meta.errors, []);
  assert.equal(meta.profile, profile);
  assert.equal(meta.cpuSlowdown || 1, profile === 'low-touch' ? 4 : 1);
  if (profile === 'low-touch') assert.equal(s.cores, 4);
  assert.equal(s.duration, 720);
  assert.equal(s.graphics, 'balanced');
  assert.equal(s.failed, 0);
  assert.ok(s.reached && s.minClearance > 0.8 && s.maxStep < 8 && s.seenTiles > 0);
  assert.ok(stamps.length >= 718 && rows.every(r => r[1] > 0 && r[2] > 0));
  assert.ok(stamps.at(-1)[14] <= s.mapBytes);
  if (phase === 'after') assert.ok(s.peakBlocks > 54);
  const widths = stamps.map(r => r[12]);
  runs.push([key, s.all.frames, s.all.fps, s.steady.p95, s.all.p99, s.all.max, s.all.over50,
    windows.rolling10.fps, windows.rolling10.start, windows.rolling1.fps, windows.rolling1.start, s.last60.fps, s.all.avgCalls,
    s.all.avgTriangles, s.seenTiles, s.peakTiles, s.peakBlocks, s.peakBytes, s.missing, s.minClearance,
    s.maxStep, s.failed, s.startupMs, s.mapBytes, ...build, Math.min(...widths),
    Math.round(widths.reduce((a,b) => a+b,0) / widths.length), ...s.endResolution, windows.rateTargetMet]);
  for (const [leg, frames] of [
    ['day', rows.filter(r => r[5] === 'day')], ['night', rows.filter(r => r[5] === 'night')],
    ...Object.keys(s.perLeg).map(name => [name, rows.filter(r => r[4] === name)]),
  ]) {
    const o = timing(frames);
    assert.ok(o && o.fps > 0);
    sections.push([key, leg, o.seconds, o.frames, o.fps, o.p50, o.p95, o.p99, o.max, o.over50, o.avgCalls, o.avgTriangles]);
  }
}
function save(file, header, lines) {
  const path = join(folder, file + '.csv');
  const value = [header, ...lines.map(r => r.join(','))].join('\n') + '\n';
  if (check) assert.equal(readFileSync(path, 'utf8'), value);
  else writeFileSync(path, value, { flag:'wx' });
}
save('summary', 'run,frames,fps,steady_p95_ms,p99_ms,max_ms,over50,min10_fps,min10_start_s,min1_fps,min1_start_s,last60_fps,calls,triangles,tiles_seen,peak_tiles,peak_blocks,peak_detail_bytes,late_samples,min_gap_m,max_step_m,failed,startup_ms,map_bytes,html_bytes,html_gzip,min_width,mean_width,end_width,end_height,timing_target', runs);
save('segments', 'run,towards_or_time,seconds,frames,fps,p50_ms,p95_ms,p99_ms,max_ms,over50,calls,triangles', sections);
console.table(runs.map(([run, frames, fps, p95, p99, max, , min10, , min1]) => ({ run, frames, fps, min10, min1, p95, p99, max })));
