// node outputs/island-flight/shots.cjs <build root> <new output folder> before|after [cameras.json]
const { offline } = require('../heartlands/browser.cjs');
const cameras = JSON.parse(require('node:fs').readFileSync(process.argv[5] || __dirname + '/views.json'));
const assert = require('node:assert/strict');
const [root, out, stage] = process.argv.slice(2);
assert.ok(stage === 'before' || stage === 'after');

async function shots({ page, save, metadata }) {
  await page.evaluate(() => {
    const k = window.__kopi;
    k.S.manual = true;
    document.querySelector('#goFlight').click();
    k.setHour('day');
    k.setSky('clear', true);
    k.setRide('plane');
  });
  await page.waitForFunction(() => __kopi.island.state === 'open');
  await page.evaluate(() => {
    const k = window.__kopi;
    document.querySelector('#goFree').click();
    document.body.classList.add('bare');
    k.S.time = k.post.uniforms.uTime.value = 42;
    k.island.clock = 120;
    k.fleet.ride.root.visible = false;
  });
  const frames = {};
  for (const [name, view] of Object.entries(cameras)) {
    const { jpeg, ...info } = await page.evaluate(async ([eye, target, fov, hour = 'day']) => {
      const k = window.__kopi, { renderer, island, env, fly, camera } = k;
      if (env.time !== hour) k.setHour(hour);
      fly.set(...eye, Math.atan2(target[0] - eye[0], eye[2] - target[2]), 0, 0);
      const [x, z, size] = island.index.grid;
      const c = Math.floor((eye[0] - x) / size), r = Math.floor((eye[2] - z) / size);
      const site = island.sectors.find(o => o.c === c && o.r === r);
      const start = performance.now();
      let quiet;
      for (;;) {
        island.supply(1 / 60, fly);
        const now = performance.now(), elapsed = now - start;
        const ready = site.fade === 1 && site.state === 'ready' && island.rail && !island.chores &&
          ![...island.cells, ...island.sectors].some(s => ['loading', 'building'].includes(s.state)) &&
          !island.sectors.some(s => s.plan?.tiles.some(t => t.request ||
            (!t.meshes && !t.empty && Math.hypot(t.x - eye[0], t.z - eye[2]) <= (t.load || 500))));
        if (!ready || elapsed < 245) quiet = null;
        else {
          quiet ??= now;
          if (now - quiet > 270) break;
        }
        if (elapsed > 45000) throw Error('Camera did not settle ' + eye);
        await new Promise(resolve => setTimeout(resolve, 9));
      }
      camera.position.copy(fly.pos);
      camera.fov = fov;
      camera.up.set(0, 1, 0);
      camera.lookAt(...target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
      env.sun.shadow.whole = true;
      k.render(0);
      k.render(0);
      const active = island.sectors.flatMap(s => s.plan?.tiles.filter(t => t.meshes) || []);
      const blocks = active.reduce((n, t) => n + t.blocks.length, 0);
      return { jpeg: renderer.domElement.toDataURL('image/jpeg', 0.91).split(',')[1],
        width: renderer.domElement.width, height: renderer.domElement.height, eye: camera.position.toArray(),
        target, fov: camera.fov, hour: env.time, sky: k.weather.name, time: k.S.time, clock: island.clock,
        blocks, tiles: active.length, clearance: eye[1] - k.field.top(eye[0], eye[2], eye[1]),
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, failed: island.log.failed };
    }, view);
    assert.deepEqual([info.eye, info.target, info.fov, info.hour], [...view.slice(0, 3), view[3] || 'day']);
    assert.deepEqual([info.width, info.height, info.sky, info.time, info.clock, info.failed], [1600, 900, 'clear', 42, 120, 0]);
    console.log(name, info.blocks, info.tiles, info.clearance.toFixed(1), info.calls, info.triangles);
    const image = Buffer.from(jpeg, 'base64');
    assert.ok(image.length > 20000);
    save(name + '.jpg', image);
    frames[name] = info;
  }
  save('capture.json', JSON.stringify({ ...metadata, stage, frames }, null, 2) + '\n');
  console.log(stage, Object.keys(frames).length, metadata.errors, metadata.warnings.slice(0, 2));
}
offline(root, out, 'shots', shots).catch(e => { console.error(e); process.exitCode = 1; });
