// node outputs/heartlands/shots.cjs <build root> <new output folder> before|after
const { offline } = require('./browser.cjs');
const cameras = require('./views.json');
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
  const enhanced = await page.evaluate(() => {
    const k = window.__kopi;
    document.querySelector('#goFree').click();
    document.body.classList.add('bare');
    k.S.time = k.post.uniforms.uTime.value = 42;
    k.island.clock = 120;
    k.fleet.ride.root.visible = false;
    return k.STARTS.some(s => s.id === 'toa-payoh');
  });
  assert.equal(enhanced, stage === 'after');
  const frames = {};
  for (const [name, view] of Object.entries(cameras)) {
    const { jpeg, ...info } = await page.evaluate(async ([eye, target, fov, hour = 'day']) => {
      const k = window.__kopi, { renderer, island, env, fly, camera } = k;
      if (env.time !== hour) k.setHour(hour);
      fly.set(...eye, Math.atan2(target[0] - eye[0], eye[2] - target[2]), 0, 0);
      const [c, r] = eye[2] < -12000 ? [10, 2] : [11, 6];
      const site = island.sectors.find(o => o.c === c && o.r === r);
      const start = performance.now();
      let quiet;
      for (;;) {
        island.supply(1 / 60, fly);
        const now = performance.now(), elapsed = now - start;
        const ready = site.fade === 1 && site.state === 'ready' && island.rail && !island.chores &&
          ![...island.cells, ...island.sectors].some(s => ['loading', 'building'].includes(s.state)) &&
          !site.plan?.tiles.some(t => t.request || (!t.meshes && Math.hypot(t.x - eye[0], t.z - eye[2]) <= 500));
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
      const blocks = site.plan?.tiles.filter(t => t.meshes).flatMap(t => t.blocks) || [];
      return { jpeg: renderer.domElement.toDataURL('image/jpeg', 0.95).split(',')[1],
        width: renderer.domElement.width, height: renderer.domElement.height, eye: camera.position.toArray(),
        target, fov: camera.fov, hour: env.time, sky: k.weather.name, time: k.S.time, clock: island.clock,
        blocks, failed: island.log.failed };
    }, view);
    assert.deepEqual([info.eye, info.target, info.fov, info.hour], [...view.slice(0, 3), view[3] || 'day']);
    assert.deepEqual([info.width, info.height, info.sky, info.time, info.clock, info.failed], [1600, 900, 'clear', 42, 120, 0]);
    assert.equal(info.blocks.length > 0, enhanced);
    const image = Buffer.from(jpeg, 'base64');
    assert.ok(image.length > 20000);
    save(name + '.jpg', image);
    frames[name] = info;
  }
  save('capture.json', JSON.stringify({ ...metadata, stage, frames }, null, 2) + '\n');
  console.log(stage, Object.keys(frames).length, metadata.errors, metadata.warnings.slice(0, 2));
}
offline(root, out, 'shots', shots, undefined, 'pilot').catch(e => { console.error(e); process.exitCode = 1; });
