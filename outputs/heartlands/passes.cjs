// Inspect residency on each flyby, even when a later pass caught up. Run on
// the verification folder or on a single phone export. Never print device data.
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const file = process.argv[2];
const read = path => path.endsWith('.gz') ? gunzipSync(readFileSync(path)) : readFileSync(path);
const samples = path => JSON.parse(read(path)).stamps;
const table = ['run,area,pass,entry_s,exit_s,nearest_s,nearest_m,blocks_at_nearest,first_full_s,last_full_s,full_samples,render_width_at_nearest'];

function audit(name, stamps) {
  const report = msg => { process.exitCode = 1; console.error(name, msg); };
  if (stamps.length !== 601 || stamps.some(([t], i) => t !== i)) report('Missing one-second samples');
  if (stamps.some(row => row[4] && row[5])) report('Both districts still resident');
  // Same centres and radii as the per-frame timing. Positions in the
  // export are rounded to whole metres and sampled once per second.
  for (const [area, x, z, radius, col, goal] of [
    ['toa', -1200, -5800, 850, 4, 40], ['yishun', -2780, -15960, 680, 5, 14],
  ]) {
    const passes = [];
    let pass;
    for (const row of stamps) {
      const d = Math.hypot(row[1] - x, row[3] - z);
      if (d >= radius) { pass = null; continue; }
      if (!pass) passes.push(pass = []);
      pass.push({ t: row[0], d, count: row[col], width: row[8] });
    }
    if (passes.length !== 4) report(area + ' expected four visits');
    passes.forEach((rows, i) => {
      const near = rows.reduce((a, b) => a.d < b.d ? a : b);
      const full = rows.filter(r => r.count === goal);
      if (near.count !== goal) report(area + ' missing blocks at second ' + near.t);
      table.push([name, area, i + 1, rows[0].t, rows.at(-1).t, near.t, near.d.toFixed(1),
        near.count, full[0]?.t, full.at(-1)?.t, full.length, near.width].join(','));
    });
  }
}

if (statSync(file).isDirectory()) {
  for (const run of ['after-desktop', 'after-low-touch']) {
    const lines = read(join(file, run, 'samples.csv.gz')).toString().trim().split('\n');
    audit(run, lines.slice(1).map(row => row.split(',').map(Number)));
  }
  for (const run of ['phone-simulation', 'webkit-simulation'])
    audit(run, samples(join(file, run, 'simulation.json.gz')));
} else audit('export', samples(file));
console.log(table.join('\n'));
