// node outputs/island-flight/run.cjs <build> <new directory> desktop|low-touch [seconds]
const { offline } = require('../heartlands/browser.cjs');
const { existsSync } = require('node:fs');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');

const [root, out, profile, seconds = '720'] = process.argv.slice(2);
assert.ok(out && !existsSync(out), 'Use a new output folder');
offline(root, out, profile, async ({ page, cdp, save, metadata }) => {
  const { course, flightWindows, measure } = await import('./flight.js');
  const { timing, slowestWindow } = await import('../heartlands/flight.js');
  await page.addScriptTag({ content: [timing, slowestWindow, flightWindows, course, measure].join('\n') });
  if (profile === 'low-touch') {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    metadata.cpuSlowdown = 4;
    assert.equal(await page.evaluate(() => navigator.hardwareConcurrency), 4);
  }
  await page.exposeFunction('progress', (s, d, leg) => { if (!(s % 60)) console.log(s, '/', d, leg); });
  const { summary, rows, stamps } = await page.evaluate(n => measure(window, n, window.progress), +seconds);
  const csv = (header, rows) => gzipSync([header, ...rows.map(r => r.join(',')), ''].join('\n'));
  save('frames.csv.gz', csv('interval_ms,calls,triangles,elapsed_s,towards,hour', rows));
  save('samples.csv.gz', csv('second,x,y,z,towards,tiles,blocks,pending,late,bytes,geometries,textures,width,height,map_bytes', stamps));
  save('result.json', JSON.stringify({ ...metadata, ...summary }, null, 2) + '\n');
  console.log(summary.all, summary.rolling10, summary.minClearance, summary.peakBytes, summary.rateTargetMet);
  assert.equal(summary.failed, 0);
  if (+seconds >= 720) assert.ok(summary.reached && summary.minClearance > 0.8 && summary.maxStep < 8);
}).catch(e => { console.error(e); process.exitCode = 1; });
