// node outputs/west-flight/check.cjs [dist] [directory] [shots|desktop|touch|low-touch|smoke|smoke-touch]
// Share the production-page capture, clock, lighting and frame sampling with the original pilot.
const assert = require('node:assert/strict');
const run = require('../buona-vista/check.cjs');
const cameras = require('./views.json');
const flight = {
  focus: [-7460, 110, -2515, -0.94],
  id: 'holland-village', entry: [-7017, 116, -3517, -2.596], seconds: 38,
};

async function test(page, { mode, out, touch, click }) {
  const starts = [];
  for (const id of ['one-north', 'holland-village']) {
    await click('goFlight', 'flight-pick');
    await page.waitForFunction(id => document.querySelector('#fpStart option[value="' + id + '"]:enabled'), id);
    await page.locator('#fpStart').selectOption(id);
    await page.locator('#flightPick [data-set="hour"]').selectOption('day');
    await page.locator('#flightPick [data-set="sky"]').selectOption('clear');
    await page.waitForFunction(() => window.__kopi.island.sectors.filter(s => s.patches && s.state === 'ready' && s.fade === 1).length === 2);
    assert.equal(await page.locator('#fpFrom').innerText(), 'From ' + (id === 'one-north' ? id : 'Holland Village'));
    assert.equal(await page.evaluate(() => window.__kopi.island.group.visible), false);
    await click('goFree', 'play');
    await page.waitForFunction(id => {
      const { fly, STARTS } = window.__kopi;
      return Math.abs(fly.pos.x - STARTS.find(s => s.id === id).at[0]) > 14;
    }, id);
    await page.screenshot({ path: out + '/' + mode + '-' + id + '.jpg', quality: 93 });
    await click('menuBtn', 'pause');
    const entry = await page.evaluate(() => {
      const { S, fly, island, env, weather, post } = window.__kopi;
      return { at: fly.pos.toArray(), heading: fly.heading, speed: fly.speed, ready: island.group.visible && S.paused &&
        S.kind === 'free' && env.time === 'day' && weather.name === 'clear', resolution: [post.main.width, post.main.height] };
    });
    assert.ok(entry.ready && entry.speed > 50);
    await click('resume', 'play');
    await page.waitForFunction(x => Math.abs(window.__kopi.fly.pos.x - x) > 4, entry.at[0]);
    // Exercise the actual simulation and stream ahead as the aircraft crosses sectors.
    const path = await page.evaluate(async id => {
      const { S, STARTS, fly, field, island } = window.__kopi;
      S.manual = true;
      const start = STARTS.find(s => s.id === id);
      fly.set(...start.at, 70, 0.58);
      const stick = { x: 0, y: 0, t: 0, boost: false }, trail = [];
      let clear = Infinity, lateralClearance = Infinity;
      for (let i = 0; i < 3600; i++) {
        const limit = performance.now() + 20000;
        while (!field.sector(fly.pos.x + fly.fwd.x * 3, fly.pos.z + fly.fwd.z * 3)) {
          if (performance.now() > limit) throw Error('Missing map at ' + fly.pos.toArray());
          island.supply(1 / 60, fly);
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        const event = fly.step(1 / 60, stick), { x, y, z } = fly.pos;
        if (event) throw Error([id, event, i, x, y, z].join(' '));
        clear = Math.min(clear, y - field.top(x, z, y));
        // Additional probes across a 12 m strip. The game uses the centre.
        for (let d = -6; d <= 6; d += 2) {
          const u = x + d * fly.fwd.z, v = z - d * fly.fwd.x;
          lateralClearance = Math.min(lateralClearance, y - field.top(u, v, y));
        }
        if (i % 300 === 299) trail.push([Math.round(x), Math.round(z)]);
      }
      fly.set(...start.at, 70, 0.58);
      S.manual = false;
      return { from: start.at, trail, clear, lateralClearance };
    }, id);
    assert.ok(path.clear > 0.8 && path.lateralClearance > 0.8, JSON.stringify(path));
    assert.equal(entry.at[1], path.from[1]);
    starts.push({ id, entry, path });
    if (id === 'one-north') {
      await click('menuBtn', 'pause');
      await click('quit', 'title');
      assert.equal(await page.evaluate(() => window.__kopi.island.group.visible), false);
    }
  }

  const checks = await page.evaluate(async touch => {
    const { S, STARTS, city, island, fly, field, camera, THREE } = window.__kopi;
    S.manual = true;
    const sites = [8, 9].map(c => island.sectors.find(s => s.c === c && s.r === 7));
    const wait = async ok => {
      const end = performance.now() + 20000;
      while (!ok()) {
        if (performance.now() > end) throw Error('Streaming stalled ' + sites.map(s => s.state));
        island.supply(1 / 60, fly);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    };
    const ready = () => sites.every(s => s.state === 'ready' && s.fade === 1);
    const models = s => s.meshes.filter(m => m.userData.range !== undefined);
    const start = STARTS.find(p => p.id === 'holland-village').at;
    fly.set(...start, 70, 0.58);
    await wait(ready);
    const counts = sites.map(s => s.replaced.length);
    const ids = sites.flatMap(s => s.replaced);
    const streets = sites.map(s => {
      let area = 0, caps = 0;
      for (const m of models(s)) {
        const p = m.geometry.attributes.position.array, idx = m.geometry.index.array;
        if (m.name.startsWith('Kerbside ')) {
          // A post has one upward facing quad at 9.15 m.
          const n = m.geometry.attributes.normal.array;
          for (let i = 0; i < p.length / 3; i++) if (p[3 * i + 1] > 9.14 && n[i * 4 + 1] > 120) caps++;
        }
        if (!m.name.startsWith('Paving ')) continue;
        for (let i = 0; i < idx.length; i += 3) {
          const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2];
          area += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2;
        }
      }
      return { c: s.c, r: s.r, areaM2: Math.round(area), lampPosts: caps / 4 };
    });
    if (new Set(ids).size !== city.lots.length) throw Error('Incomplete or duplicated site replacement');
    const samples = [[-7770,-2586],[-7894,-1760],[-7078,-3050],[-7315,-2722],[-7413,-3047],[-7486,-2515]];
    const base = () => samples.map(([x, z]) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 250, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(city.group.children, false)[0]?.point.y || 0;
    });
    const swaps = [base()];
    island.show(false);
    swaps.push(base());
    island.show(true);
    swaps.push(base());
    // Probe the low atrium, the suspended pod, then a vertical slice through a bridge.
    const world = (u,v) => [-7892 + Math.cos(-2.075)*u + Math.sin(-2.075)*v, -1740 - Math.sin(-2.075)*u + Math.cos(-2.075)*v];
    const probes = [[[-7776, -2580], 11], [[-7776, -2580], 24], [world(-5, 28), 15], [world(-5, 28), 28],
      [world(-5, 17), 50], [world(-5, 17), 66], [[-7413, -3047], 88], [[-7078, -3050], 20]].map(([[x, z], y]) => {
        fly.set(x, y, z, 0, 60, 0.58);
        return { x, y, z, height: field.top(x, z, y), highest: field.top(x, z),
          event: fly.step(1/60, { x: 0, y: 0, t: 0, boost: false }) };
      });
    // Cross both detail thresholds, pause on each side of the dead band, then approach again.
    fly.set(...start, 70, 0.58);
    const detail = [];
    for (const name of ['Holland Village Market details', 'Fusionopolis details', 'Star Vista details', 'HDB ', 'Paving ', 'Kerbside ']) {
      const m = sites.flatMap(models).find(m => m.userData.range && m.name.startsWith(name));
      const { mid, range } = m.userData;
      const visibility = [-20, 2, 20, -2, -20].map(offset => {
        camera.position.set(mid[0] + range + offset, 0, mid[1]);
        for (let i = 0; i < 7; i++) island.update(0, fly, camera, true);
        return m.visible;
      });
      detail.push({ name: m.name, range, visibility });
    }
    const disposed = [[], []];
    const names = s => models(s).map(m => m.name).sort();
    const before = sites.map(names);
    for (const [i, s] of sites.entries()) {
      for (const m of models(s)) m.geometry.addEventListener('dispose', () => disposed[i].push(m.name));
    }
    // First drop just 08_07, then both. The east-side buildings must stay hidden until their own release.
    fly.set(touch ? -4080 : -2470, 210, -2500, 0, 0, 0);
    await wait(() => sites[0].state === 'idle' && sites[1].state === 'ready');
    swaps.push(base());
    fly.set(550, 225, 100, 0, 0, 0);
    await wait(() => sites.every(s => s.state === 'idle'));
    if (sites.some(s => s.patches || s.replaced || models(s).length)) throw Error('Sector resources not released');
    swaps.push(base());
    fly.set(...start, 70, 0.58);
    await wait(ready);
    swaps.push(base());
    const after = sites.map(names);
    for (let i = 0; i < 2; i++) {
      if (new Set(after[i]).size !== after[i].length || JSON.stringify(before[i]) !== JSON.stringify(after[i]) ||
        JSON.stringify(before[i]) !== JSON.stringify(disposed[i].sort())) throw Error('Bad reload ' + i);
    }
    S.manual = false;
    return { counts, streets, swaps, probes, detail, disposed: disposed.map(a => a.length), loaded: after.map(a => a.length), failed: island.log.failed };
  }, touch);
  assert.deepEqual(checks.counts, [4, 28]);
  for (const s of checks.streets) assert.ok(s.areaM2 > 0 && Number.isInteger(s.lampPosts) && s.lampPosts > 0, JSON.stringify(s));
  assert.equal(checks.failed, 0);
  assert.deepEqual(checks.probes.map(p => p.event), [null, 'crash', null, 'crash', null, 'crash', 'crash', null]);
  for (const d of checks.detail) assert.deepEqual(d.visibility, [true, true, false, false, true]);
  const [on, off, again, partial, released, back] = checks.swaps;
  assert.ok(off.every(y => y > 0));
  assert.ok(on.every(y => y === 0));
  assert.deepEqual(again, on);
  assert.deepEqual(partial, [...off.slice(0, 2), ...on.slice(2)]);
  assert.deepEqual(released, off);
  assert.deepEqual(back, on);
  await click('menuBtn', 'pause');
  await click('quit', 'title');
  assert.equal(await page.evaluate(() => window.__kopi.island.group.visible), false);
  return { starts, ...checks };
}

run({ flight, cameras, test }).catch(e => { console.error(e); process.exitCode = 1; });
