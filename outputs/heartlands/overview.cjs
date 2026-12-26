// Compare the two products of the regional overview to the original pixels.
// Count main-thread readbacks only during game loading, before the test reads its own canvases.
const { offline } = require('./browser.cjs');
const assert = require('node:assert/strict');
const [build, out, profile = 'touch'] = process.argv.slice(2);

offline(build, out, profile, async ({ page, save, metadata }) => {
  await page.evaluate(() => {
    const { S, field, island } = __kopi;
    S.manual = true;
    window.readbacks = 0;
    for (const { prototype: proto } of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {
      const read = proto.getImageData;
      proto.getImageData = function (...args) {
        if (args[2] === field.fw && args[3] === field.fh) window.readbacks++;
        return read.apply(this, args);
      };
    }
    island.start();
  });
  await page.waitForFunction(() => {
    const { island, field } = __kopi;
    return island.state === 'open' && field.far.z === island.index.far[1];
  });
  const result = await page.evaluate(async () => {
    const { field, island } = __kopi;
    const { fw: w, fh: h } = field;
    const readbacks = window.readbacks;
    const [x, z, width, height] = island.index.far;
    const original = await fetch('/island/overview.webp');
    const bitmap = await createImageBitmap(await original.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    g.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const raw = g.getImageData(0, 0, w, h).data;
    g.clearRect(0, 0, w, h);
    g.scale(w / width, h / height);
    g.translate(-x, -z);
    island.drawMap(g);
    const map = g.getImageData(0, 0, w, h).data;
    const colours = [[23, 80, 120], [255, 244, 214], [122, 160, 92], [214, 200, 170]];
    let badShore = 0, badMap = 0;
    for (let p = 0, i = 0; p < raw.length; p += 4, i++) {
      if (raw[p + 2] !== field.farLand[i]) badShore++;
      const rgb = colours[raw[p + 2] <= 128 ? 0 : raw[p] > 90 ? 1 : raw[p + 1] > 60 ? 2 : 3];
      if (map[p] !== rgb[0] || map[p + 1] !== rgb[1] || map[p + 2] !== rgb[2] || map[p + 3] !== 255) badMap++;
    }
    return { readbacks, pixels: w * h, badShore, badMap, failed: island.log.failed };
  });
  console.log(result);
  save('overview.json', JSON.stringify({ ...metadata, ...result }, null, 2) + '\n');
  assert.deepEqual(result, { readbacks: 0, pixels: 1536 * 1024, badShore: 0, badMap: 0, failed: 0 });
}).catch(e => { console.error(e); process.exitCode = 1; });
