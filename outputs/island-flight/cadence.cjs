// node outputs/island-flight/cadence.cjs <build> <new folder> [webkit-touch] [seconds]
// Compare browser callbacks to actual draws on a short leg. The 12-minute
// measurement in run.cjs / phone.html runs without this extra observer.
const { offline } = require('../heartlands/browser.cjs');
const { course, flightWindows, measure } = require('./flight.js');
const { timing, slowestWindow } = require('../heartlands/flight.js');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');
const [root, out, profile = 'webkit-touch', seconds = '75'] = process.argv.slice(2);
offline(root, out, profile, async ({ page, save, metadata }) => {
  await page.addScriptTag({ content: [timing, slowestWindow, flightWindows, course, measure].join('\n') });
  const { ticks, summary } = await page.evaluate(async n => {
    const ticks = [];
    let id;
    function pulse(t) {
      const { S, renderer, post } = window.__kopi;
      if (S.mode === 'play' && !S.paused) {
        const info = renderer.info.render;
        ticks.push([t, info.frame, info.calls, info.triangles, post.main.width, performance.now() - t]);
      }
      id = requestAnimationFrame(pulse);
    }
    id = requestAnimationFrame(pulse);
    const { summary } = await measure(window, n);
    cancelAnimationFrame(id);
    return { ticks, summary };
  }, +seconds);
  const hist = {}, missed = {}, actual = {};
  const add = (counts, dt) => { const ms = Math.round(dt); counts[ms] = (counts[ms] || 0) + 1; };
  let last = ticks[0][0];
  const offered = 1000 * (ticks.length - 1) / (ticks.at(-1)[0] - last);
  for (let i = 1; i < ticks.length; i++) {
    const [t, frame] = ticks[i], [prev, prior] = ticks[i - 1];
    add(hist, t - prev);
    if (frame === prior) add(missed, t - prev);
    else {
      add(actual, t - last);
      last = t;
    }
  }
  const top = v => Object.entries(v).sort((a,b) => b[1] - a[1]).slice(0,10).map(v => v.join(':')).join(' ');
  const report = { offered, drawn:summary.all.fps, steady:summary.steady.p95, min10:summary.rolling10?.fps,
    interval:top(hist), skipped:top(missed), deltas:top(actual), res:summary.endResolution };
  save('pulses.json.gz', gzipSync(JSON.stringify(ticks)));
  save('summary.json', JSON.stringify({ ...metadata, ...report, hist, missed, actual, summary }, null, 2) + '\n');
  console.log(report);
  assert.equal(summary.failed, 0);
  assert.ok(summary.seenTiles > 0 && ticks.length >= summary.all.frames);
}).catch(error => { console.error(error); process.exitCode = 1; });
