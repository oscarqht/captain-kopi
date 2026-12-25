// node outputs/west-flight/summarize.cjs [measurements directory] > summary.csv
// Read the original intervals. Pool frames within a profile and report individual runs too.
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const root = process.argv[2] || 'output/playwright/west-flight/measurements';
const csv = [['profile', 'version', 'run', 'frames', 'fps', 'mean_ms', 'p50_ms', 'p95_ms', 'p99_ms',
  'over_33.5ms', 'median_draws', 'median_triangles', 'html_bytes', 'gzip_bytes', 'map_bytes_at_end',
  'local_mesh_bytes', 'local_collision_bytes', 'local_triangles', 'local_meshes']];
const sum = values => values.reduce((a, b) => a + b, 0);
const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * q) - 1];
};

function row(profile, version, run, data, frames) {
  const ms = frames.map(f => f[0]), mean = sum(ms) / ms.length;
  const metrics = [ms.length, +(1000 / mean).toFixed(2), +mean.toFixed(2), ...[.5, .95, .99].map(q => quantile(ms, q)),
    ms.filter(v => v > 33.5).length, quantile(frames.map(f => f[1]), .5), quantile(frames.map(f => f[2]), .5)];
  if (run !== 'pooled') {
    const t = data.results.timings;
    assert.deepEqual(metrics, [t.frames, t.fps, t.mean, t.p50, t.p95, t.p99, t.over33ms, t.callsP50, t.trianglesP50]);
  }
  const local = data.local;
  csv.push([profile, version, run, ...metrics, data.bytes, data.gzip, data.results.mapBytesEnd, sum(local.meshBytes),
    sum(local.gridBytes), local.triangles, local.meshes]);
}

for (const profile of ['desktop', 'touch', 'low-touch']) {
  let reference;
  for (const version of ['before', 'after']) {
    const frames = [];
    let last;
    for (const run of [1, 2]) {
      const base = root + '/' + version + '-' + run + '/' + profile;
      const data = JSON.parse(readFileSync(base + '.json'));
      const raw = readFileSync(base + '.csv', 'utf8').trim().split('\n').slice(1).map(s => s.split(',').map(Number));
      assert.ok(raw.every(r => r.length === 3 && r.every(Number.isFinite)));
      assert.equal(data.results.failures, 0);
      assert.deepEqual(data.errors, []);
      assert.ok(data.results.gameSeconds >= 38 && data.results.gameSeconds < 38.1 && data.results.clearance > 0.8);
      reference ||= data;
      for (const key of ['node', 'chrome', 'gpu', 'size', 'dpr', 'scale', 'msaa', 'hour', 'sky']) assert.deepEqual(data[key], reference[key]);
      for (const key of ['entry', 'cpuSlowdown', 'cores']) assert.deepEqual(data.results[key], reference.results[key]);
      if (last) {
        assert.equal(data.bytes, last.bytes);
        assert.equal(data.gzip, last.gzip);
        assert.equal(data.local.triangles, last.local.triangles);
      }
      row(profile, version, run, data, raw);
      frames.push(...raw);
      last = data;
    }
    row(profile, version, 'pooled', last, frames);
  }
}
console.log(csv.map(a => a.join(',')).join('\n'));
