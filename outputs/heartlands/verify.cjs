// Production entry, streaming and collisions. The probes are interior 5 m
// cell centres selected independently of the generated roof geometry.
const assert = require('node:assert/strict');
const { offline } = require('./browser.cjs');
const probes = require('./probes.json');
const [root, out, profile = 'desktop'] = process.argv.slice(2);
const delay = profile === 'desktop';
let release, held = false;
const hold = new Promise(resolve => { release = resolve; });

async function intercept(route, url) {
  if (delay && !held && url.pathname === '/island/far/2_0.bin') {
    held = true;
    await hold;
  }
}

async function verify({ page, save, metadata, touch }) {
  const click = async (id, screen) => {
    await page.waitForTimeout(450);
    const button = page.locator('#' + id);
    if (id === 'menuBtn' && !touch) await page.keyboard.press('p');
    else if (touch) {
      await button.waitFor({ state: 'visible' });
      const b = await button.boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    } else await button.click();
    await page.waitForFunction(s => document.body.dataset.screen === s, screen);
  };
  const entries = {};
  const starts = delay ? ['yishun', 'toa-payoh'] : ['toa-payoh', 'yishun'];
  for (const id of starts) {
    const yi = id === 'yishun';
    await click('goFlight', 'flight-pick');
    await page.waitForFunction(id => document.querySelector('#fpStart option[value="' + id + '"]:enabled'), id);
    await page.locator('#fpStart').selectOption(id);
    for (const [key, value] of [['hour', 'day'], ['sky', 'clear'], ['power', 'balanced']])
      await page.locator('#flightPick [data-set=' + key + ']').selectOption(value);
    assert.equal(await page.locator('#fpFrom').innerText(), 'From ' + (yi ? 'Yishun St 72' : 'Toa Payoh'));
    await page.waitForFunction(yi => {
      const o = window.__kopi.island.sectors.find(o => o.plan && o.c === (yi ? 10 : 11));
      return o?.state === 'ready' && o.fade === 1 && o.plan.tiles.some(t => t.meshes && t.patch);
    }, yi);
    if (yi && !delay) {
      const farReady = await page.evaluate(() => __kopi.island.sectors.find(o => o.remote).remote.state === 'ready');
      assert.ok(farReady);
    }
    if (yi && delay) {
      await page.waitForFunction(() => {
        const o = __kopi.island.sectors.find(o => o.remote);
        return o.remote.state === 'loading' && o.plan.tiles.every(t => t.source === 'near' ? t.meshes : !t.meshes);
      });
      const backups = await page.evaluate(() => {
        const o = __kopi.island.sectors.find(o => o.remote);
        return o.plan.tiles.filter(t => o.bases.get(t.id).mesh.visible).flatMap(t => t.blocks);
      });
      assert.ok(held && backups.length === 10);
      entries.backups = backups;
      release();
    }
    await page.waitForFunction(yi => {
      const o = __kopi.island.sectors.find(o => o.plan && o.c === (yi ? 10 : 11));
      return !o.patches.length && !__kopi.island.group.visible &&
        (yi ? o.plan.tiles.every(t => t.meshes) : o.plan.tiles.some(t => t.meshes && t.source === 'street'));
    }, yi);
    await click('goFree', 'play');
    await page.waitForFunction(yi => yi ? __kopi.fly.pos.z > -16430 : __kopi.fly.pos.z < -5190, yi);
    await page.waitForTimeout(1250); // let the hangar controls finish fading out
    save(id + '.jpg', await page.screenshot({ type: 'jpeg', quality: 91 }));
    await click('menuBtn', 'pause');
    const state = await page.evaluate(() => {
      const { S, fly, island, env, weather } = __kopi;
      return { pos: fly.pos.toArray(), speed: fly.speed, kind: S.kind, paused: S.paused, visible: island.group.visible,
        hour: env.time, sky: weather.name, active: island.sectors.filter(s => s.plan).flatMap(s => s.patches).length };
    });
    assert.ok(state.paused && state.visible && state.kind === 'free' && state.speed > 50 && state.active);
    assert.ok(state.sky === 'clear' && state.hour === 'day' && state.pos[1] === (yi ? 72 : 105));
    for (const mode of [touch ? 'low' : 'full', 'balanced']) await page.locator('#pause [data-set=power]').selectOption(mode);
    await click('resume', 'play');
    await page.waitForFunction(z => Math.abs(__kopi.fly.pos.z - z) > 4, state.pos[2]);
    const minute = await page.evaluate(async id => {
      const k = window.__kopi, { S, fly, field, island } = k;
      S.manual = true;
      const stick = { x: 0, y: 0, t: 0, boost: false };
      let clearance = Infinity;
      fly.set(...k.STARTS.find(e => e.id === id).at, 70, 0.58);
      const t0 = performance.now();
      for (let i = 0; i < 3600; i++) {
        const event = fly.step(1 / 60, stick);
        if (event) throw Error(id + ' interrupted at step ' + i + ' ' + event);
        const { x, y, z } = fly.pos;
        if (i % 15 === 0) island.supply(1 / 60, fly);
        for (let d = -6; d <= 6; d++) {
          const u = x + fly.fwd.z * d, v = z - fly.fwd.x * d;
          while (!field.sector(u, v)) {
            if (performance.now() - t0 > 30000) throw Error('Missing map ' + [u, v]);
            island.supply(1 / 60, fly);
            await new Promise(r => setTimeout(r, 8));
          }
          clearance = Math.min(clearance, y - field.top(u, v, y));
        }
      }
      S.manual = false;
      k.snap();
      return { end: fly.pos.toArray(), clearance };
    }, id);
    assert.ok(minute.clearance > 0.8);
    entries[id] = { state, minute };
    console.log(id, minute);
    if (id === starts[0]) {
      await click('menuBtn', 'pause');
      await click('quit', 'title');
      await page.waitForFunction(() => !__kopi.island.group.visible && !__kopi.island.sectors.some(s => s.plan && s.patches.length));
    }
  }
  const checks = await page.evaluate(async probes => {
    const k = window.__kopi, { S, fly, field, island, city, camera, THREE, renderer } = k;
    S.manual = true;
    const toa = island.sectors.find(o => o.c === 11 && o.r === 6), yi = island.sectors.find(o => o.remote);
    const check = (v, reason) => { if (!v) throw Error(reason); };
    async function move(x, y, z, speed, ok) {
      fly.set(x, y, z, 0, speed, 0.58);
      const start = performance.now();
      for (;;) {
        island.supply(1 / 60, fly);
        const elapsed = performance.now() - start;
        if (elapsed > 450 && !island.chores && ok()) break;
        if (elapsed > 30000) throw Error('Not ready ' + [x, z, toa.state, yi.state, yi.remote.state,
          ...[toa, yi].map(o => o.plan?.tiles.filter(t => t.meshes).length)]);
        await new Promise(r => setTimeout(r, 9));
      }
      camera.position.set(x, y, z);
      camera.lookAt(x, 0, z - 180);
      camera.updateMatrixWorld();
      for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
      k.render(0);
    }
    const ray = new THREE.Raycaster();
    const hit = (meshes, x, z) => {
      ray.set(new THREE.Vector3(x, 250, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(meshes, false)[0]?.point.y || 0;
    };
    let watched = [], disposed = 0, tracked = 0;
    const audit = (o, expected) => {
      const active = o.plan.tiles.filter(t => t.meshes), blocks = active.flatMap(t => t.blocks);
      const walls = o === toa ? city.group.children :
        [...o.meshes, ...o.remote.meshes].filter(m => m.visible && m.geometry.attributes.aInfo);
      check(new Set(blocks).size === expected && blocks.length === expected, 'Block count ' + blocks);
      check(watched.every(m => !m.parent) && disposed === tracked, 'Retained mesh ' + [disposed, tracked]);
      watched = active.flatMap(t => t.meshes);
      const housing = watched.filter(m => m.name.startsWith('HDB '));
      check(housing.length === island.group.children.filter(m => m.name.startsWith('HDB ')).length, 'Duplicate meshes');
      let bytes = 0, triangles = 0;
      const lights = [], matched = new Set();
      const sprites = o.meshes.find(m => m.userData.lamps)?.geometry.attributes.position;
      for (const tile of active) {
        bytes += tile.patch?.ground.byteLength || 0;
        for (const { name, geometry: g } of tile.meshes) {
          triangles += g.index.count / 3;
          bytes += g.index.array.byteLength;
          for (const a of Object.values(g.attributes)) bytes += a.array.byteLength;
          if (!name.startsWith('Kerbside ')) continue;
          const p = g.attributes.position, tone = g.attributes.aTone.array;
          for (let i = 0; i < p.count; i++) if (tone[i * 4 + 3] === 245) {
            // Average the five faces. Each engine rasterises its own road mask,
            // so check against that engine's glints on every visit.
            let x = 0, z = 0;
            for (let j = i; j < i + 20; j++) { x += p.getX(j); z += p.getZ(j); }
            const nearby = [];
            for (let j = 0; j < sprites.count; j++) if (sprites.getY(j) === 9 &&
              Math.hypot(sprites.getX(j) - x / 20, sprites.getZ(j) - z / 20) < 0.25) nearby.push(j);
            check(nearby.length === 1 && !matched.has(nearby[0]), 'Missing or shared street light');
            matched.add(nearby[0]);
            lights.push([+p.getX(i).toFixed(1), +p.getZ(i).toFixed(1)]);
            i += 19;
          }
        }
      }
      if (o === toa) check(lights.length > 0, 'Missing street lights');
      for (const m of watched) {
        tracked++;
        m.geometry.addEventListener('dispose', () => disposed++);
      }
      const roofs = {};
      for (const number of blocks) {
        const [x, z, old] = probes[number], top = field.top(x, z);
        const base = hit(walls, x, z), now = hit(watched.filter(m => !m.userData.range), x, z);
        check(base < 1 && now > 5 && Math.abs(now - top) < 0.08, 'Roof ' + number + ' ' + [old, base, top, now]);
        roofs[number] = top;
      }
      if (o === toa) for (const number of ['147', '177']) {
        const [x, z, old] = probes[number];
        check(hit(walls, x, z) > 5 && field.top(x, z) === old, 'Protected block ' + number);
      }
      island.show(false);
      for (const number of blocks) {
        const [x, z, old] = probes[number];
        check(!o.patches.length && o.top(x, z) === old, 'Base collision ' + number + ' ' + [o.top(x, z), old]);
        if (o === toa) check(hit(walls, x, z) > 5, 'Hidden city ' + number);
      }
      island.show(true);
      for (const number of blocks) {
        const [x, z] = probes[number];
        check(field.top(x, z) === roofs[number], 'Wrong collision on resume ' + number);
      }
      return { count: active.length, meshes: watched.length, bytes, triangles, lights, roofs, ...renderer.info.memory };
    };
    const cycles = [];
    for (let i = 0; i < 3; i++) {
      const loaded = o => o.state === 'ready' && o.fade === 1 && o.plan?.tiles.every(t => t.meshes);
      await move(-1200, 100, -5390, 90, () => loaded(toa) && yi.state === 'idle');
      const a = audit(toa, 40);
      await move(-2780, 70, -15950, 0, () => loaded(yi) && toa.state === 'idle');
      const b = audit(yi, 14);
      cycles.push({ toa: a, yishun: b });
    }
    await move(19000, 210, 3200, 0, () => yi.state === 'idle' && yi.remote.state === 'idle');
    check(watched.every(m => !m.parent) && disposed === tracked && !yi.remote.bases && !yi.plan && !toa.plan, 'Incomplete eviction');
    // Revisit a near and a far owner in the same live sector. Check both
    // halves of the release margin and the independent visual/collision state.
    const boundaries = [];
    for (const [source, number] of [['near', '747'], ['far', '737']]) {
      await move(-2780, 70, -15950, 0, () => yi.plan?.tiles.every(t => t.meshes));
      const tile = yi.plan.tiles.find(t => t.blocks.includes(number));
      check(tile.source === source, 'Wrong owner ' + number);
      const [x, z, old] = probes[number];
      for (const [d, on] of [[495, true], [615, true], [660, false], [540, false], [490, true]]) {
        await move(tile.x + d, 80, tile.z, 0, () => !!tile.meshes === on);
        const owner = source === 'near' ? yi : yi.remote;
        const base = owner.bases.get(tile.id).mesh;
        const visible = on ? tile.meshes.filter(m => !m.userData.range) : [base];
        const top = field.top(x, z), roof = hit(visible, x, z);
        check(base.visible !== on && (source !== 'far' || !yi.bases.get(tile.id).mesh.visible), 'Two shells ' + number);
        check(roof > 5 && (on ? Math.abs(roof - top) < 0.08 : old === top), 'Stale roof ' + number + ' ' + [top, roof]);
        boundaries.push({ number, d, on, top, roof: +roof.toFixed(2) });
      }
    }
    return { cycles, tracked, disposed, boundaries, failed: island.log.failed };
  }, probes);
  assert.equal(checks.failed, 0);
  await page.evaluate(() => { __kopi.S.manual = false; __kopi.snap(); });
  await click('menuBtn', 'pause');
  await click('quit', 'title');
  await page.waitForFunction(() => !__kopi.island.group.visible);
  save('checks.json', JSON.stringify({ ...metadata, entries, ...checks }, null, 2) + '\n');
  console.log('Released', checks.disposed, 'geometries.', metadata.warnings.slice(0, 2));
}
// This check deliberately delays the pilots’ single remote cell. The shared
// cells and the original starts on the full map are checked in island-flight.
offline(root, out, profile, verify, intercept, 'pilot').catch(e => { release(); console.error(e); process.exitCode = 1; });
