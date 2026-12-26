// node outputs/island-flight/verify.cjs <build> <new directory> [desktop|touch|webkit-touch] [original]
// Check real hangar and pause interactions, wing clearances after warm-up and
// on the first minute of neutral stick. The sweep is separate from the FPS run.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { offline } = require('../heartlands/browser.cjs');
const [root, out, profile = 'desktop', batch] = process.argv.slice(2);
assert.ok(batch === undefined || batch === 'original');
assert.ok(out && !existsSync(out), 'Use a new output folder');

async function traverse({ id, path }) {
  const k = window.__kopi, { S, field, island, fly } = k;
  const stick = { x: 0, y: 0, t: 0, boost: false };
  const seen = new Set(), overlays = new Set(), blocks = new Set(), batches = new Set();
  const counts = { stops: 0, peak: 0, patched: 0, fixed: 0, restored: 0 };
  const assert = (test, message) => { if (!test) throw Error(id + ' ' + message); };
  function bases(o, t) {
    const active = !!t.meshes;
    if (active) {
      seen.add(t.id);
      for (const block of t.blocks) blocks.add(t.id + ':' + block);
      if (t.id.startsWith('edge:')) overlays.add(t.id);
      if (t.patch) {
        assert(o.patches.includes(t.patch), 'missing patch ' + t.id);
        counts.patched++;
      }
    }
    if (t.source === 'street') return;
    assert(active === !!t.patch, 'mismatched collision ' + t.id);
    if (t.source === 'city') {
      for (const index of t.city) assert(o.replaced.includes(index) === active, 'wrong city mask ' + t.id);
      return;
    }
    const far = t.source === 'far', local = o.bases.get(t.id);
    const base = far ? o.remote.bases?.get(t.id) : local;
    if (far) {
      assert(local && local.mesh.visible === !o.remote.bases, 'bad standby ' + t.id);
      assert(!active || t.paired, 'unverified distant ring ' + t.id);
    }
    if (!base) return;
    if (!base.spans) return assert(base.mesh.visible !== active, 'bad original ' + t.id);
    assert(!!base.saved === active, 'missing index backup ' + t.id);
    const index = base.mesh.geometry.index.array;
    for (let i = 0; i < base.spans.length; i += 2) {
      const a = base.spans[i], b = a + base.spans[i + 1];
      const present = index.subarray(a, b).some(n => n);
      assert(present !== active, 'double-drawn or absent shell ' + t.id);
    }
    if (active) batches.add(t.id);
    if (!active && batches.delete(t.id)) counts.restored++;
  }
  async function settle() {
    const start = performance.now(), { x, z } = fly.pos;
    for (;;) {
      island.supply(1 / 30, fly);
      const elapsed = performance.now() - start;
      const here = field.sector(x, z);
      const close = island.sectors.filter(o => o.plan);
      const pending = close.flatMap(o => o.plan.tiles.filter(t =>
        !t.meshes && !t.empty && Math.hypot(t.x - x, t.z - z) <= 435));
      if (elapsed > 250 && here?.state === 'ready' && here.fade === 1 && !pending.length && !island.chores) {
        let active = 0;
        for (const o of close) {
          for (const t of o.plan.tiles) {
            if (t.meshes) active++;
            bases(o, t);
          }
          for (const p of o.fixed?.patches || []) {
            assert(o.patches.includes(p), 'missing pilot roof');
            counts.fixed++;
          }
        }
        counts.stops++;
        counts.peak = Math.max(counts.peak, active);
        return;
      }
      if (elapsed > 25000) throw Error('Never settled at ' + [x, z, here?.state, ...pending.map(t => t.id)]);
      await new Promise(r => setTimeout(r, 7));
    }
  }
  // 12 m span, including the aircraft centre. Sample the actual collision
  // surface, including overhangs. Call without altitude for the roof survey.
  function highest(x, z, dx, dz, y) {
    let h = 0;
    for (let d = -6; d <= 6; d++) {
      const u = x + dz * d, v = z - dx * d;
      assert(field.sector(u, v), 'no map at ' + [u, v]);
      h = Math.max(h, field.top(u, v, y));
    }
    return h;
  }
  const { at, route } = k.STARTS.find(e => e.id === id);
  fly.set(...at, 70, 0.58);
  let clearance = Infinity;
  for (let i = 0; i < 3600; i++) {
    if (!(i % 300)) await settle();
    const event = fly.step(1 / 60, stick);
    assert(!event, 'event at step ' + i + ' ' + event);
    const { x, y, z } = fly.pos;
    clearance = Math.min(clearance, y - highest(x, z, fly.fwd.x, fly.fwd.z, y));
  }
  const end = fly.pos.toArray();
  const legs = [];
  // Re-centre on each guide line for a roof survey. The plane is not
  // teleported or guided during normal gameplay or during the timed runs.
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1], [u, v] = path[i];
    const length = Math.hypot(u - x, v - z), dx = (u - x) / length, dz = (v - z) / length;
    let roof = 0;
    for (let j = 0; j <= Math.ceil(length); j++) {
      const a = x + dx * Math.min(length, j), b = z + dz * Math.min(length, j);
      if (!(j % 390)) {
        fly.set(a, 260, b, Math.atan2(dx, -dz), 70, 0.58);
        await settle();
      }
      roof = Math.max(roof, highest(a, b, dx, dz));
    }
    legs.push({ metres: Math.round(length), highest: +roof.toFixed(1), suggested: Math.ceil((roof + 15) / 5) * 5 });
  }
  // Fly each complete route, including the corners. No position changes
  // between takeoff and arrival. Give the worker time at 5 s intervals,
  // independently of the continuous wall-clock test in run.cjs.
  let circuit;
  if (legs.length) {
    fly.set(...at, 70, 0.58);
    const altitude = route.climb ? route.climb + fly.rig.float : at[1];
    assert(altitude >= Math.max(...legs.map(l => l.suggested)), 'briefing too low for the route');
    const closest = path.map(() => Infinity), wing = fly.pos.clone();
    let next = 1, margin = Infinity, i = 0;
    while (next < path.length && i < 180 * 60) {
      if (!(i % 300)) await settle();
      const [u, v] = path[next];
      const yaw = Math.atan2(u - fly.pos.x, fly.pos.z - v) - fly.heading;
      const yawGoal = fly.heading + Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const pitch = Math.min(0.16, (altitude - fly.pos.y) / 185);
      const event = fly.step(1 / 60, { ...stick, ...fly.toward(yawGoal, pitch) });
      const { x, z } = fly.pos;
      assert(!event, 'turn at step ' + i + ' ' + event);
      // Include bank and pitch in the projection of both wings.
      for (let d = -6; d <= 6; d++) {
        wing.set(d, 0, 0).applyQuaternion(fly.quat).add(fly.pos);
        margin = Math.min(margin, wing.y - field.top(wing.x, wing.z, wing.y));
      }
      path.forEach(([a, b], j) => { closest[j] = Math.min(closest[j], Math.hypot(x - a, z - b)); });
      if (closest[next] < (next === path.length - 1 ? 50 : 155)) next++;
      i++;
    }
    circuit = { altitude, hud: Math.round(altitude - fly.rig.float), seconds: +(i / 60).toFixed(1), margin: +margin.toFixed(2), closest: closest.map(Math.round) };
    assert(margin > 0.8 && next === path.length && closest.every(n => n < 180), JSON.stringify(circuit));
  }
  fly.set(...at, 70, 0.58);
  k.snap();
  S.manual = false;
  return { clearance: +clearance.toFixed(2), end, legs, circuit, seen: seen.size, overlays: overlays.size,
    blocks: blocks.size, ...counts };
}

async function verify({ page, save, metadata, touch }) {
  const { ROUTES } = await import('../../src/island/scenery/routes.js');
  const click = async (id, screen) => {
    await page.waitForTimeout(460);
    const button = page.locator('#' + id);
    if (!touch && id === 'menuBtn') await page.keyboard.press('p');
    else if (!touch && id === 'mapKey') await page.keyboard.press('n');
    else if (touch && await button.getAttribute('data-key')) {
      // The touch controls switch screens on pointerdown. A locator.tap()
      // retries when the next panel covers the button before pointerup.
      const [x, y] = await button.evaluate(b => {
        const box = b.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
        if (!b.contains(document.elementFromPoint(x, y))) throw Error('Covered ' + b.id);
        return [x, y];
      });
      await page.touchscreen.tap(x, y);
    } else if (touch) await button.tap();
    else await button.click();
    await page.waitForFunction(s => document.body.dataset.screen === s, screen);
  };
  // Check the actual paint on each canvas. A hand-picked target takes
  // precedence, and clearing it should bring back the route.
  const routePixels = async canvas => page.locator('#' + canvas).evaluate(c => {
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i] === 255 && data[i + 1] === 206 && data[i + 2] === 55) count++;
    return count;
  });
  // An oversized canvas can contain all stops but draw them behind the
  // buttons. Check the displayed bounds and the controls, including WebKit.
  const checkMap = path => page.evaluate(path => {
    const { x, z, k } = __kopi.atlas.view;
    const box = id => document.getElementById(id).getBoundingClientRect();
    const m = box('atMap'), c = box('atCredit');
    const separate = t => m.left >= t.right - 1 || m.bottom <= t.top + 1 || m.top >= t.bottom - 1;
    if (m.left < -1 || m.top < -1 || m.right > innerWidth + 1 || m.bottom > innerHeight + 1 ||
        ![box('atPanel'), box('atCard')].every(separate) || c.right > m.right + 1 || c.bottom > m.bottom + 1)
      throw Error('Map outside the visible area');
    const stops = path.filter(([u, v]) => {
      const dx = (u - x) * k, dy = (v - z) * k;
      return Math.abs(dx) < m.width / 2 - 12 && Math.abs(dy) < m.height / 2 - 12 &&
        (m.x + m.width / 2 + dx < c.left - 12 || m.y + m.height / 2 + dy < c.top - 12);
    }).length;
    return { stops, bounds: [m.x, m.y, m.width, m.height].map(Math.round) };
  }, path);
  const entries = {};
  const routes = ROUTES.map(({ id, path }) => [id.toLowerCase(), path]);
  // The old entry points must also work with all neighbouring districts enabled.
  const starts = batch === 'original' ?
    ['holland-village', 'buona-vista', 'one-north', 'toa-payoh', 'yishun'].map(id => [id, []]) :
    [...routes, ['tuas', []], ['marine-drive', []], ['macpherson', []], ['seafront', []]];
  for (const [id, path] of starts) {
    await click('goFlight', 'flight-pick');
    await page.waitForFunction(id => document.querySelector('#fpStart option[value="' + id + '"]:enabled'), id);
    await page.locator('#fpStart').selectOption(id);
    for (const [key, value] of [['hour', 'day'], ['sky', 'clear'], ['power', 'balanced']])
      await page.locator('#flightPick [data-set=' + key + ']').selectOption(value);
    const { at, name } = await page.evaluate(id => __kopi.STARTS.find(e => e.id === id), id);
    assert.equal(await page.locator('#fpFrom').innerText(), 'From ' + name);
    const note = await page.locator('#fpFree').innerText();
    if (path.length) assert.equal(note, 'To ' + ROUTES.find(r => r.id.toLowerCase() === id).name.split(' → ').at(-1));
    else assert.match(note, /postcards$/);
    await page.waitForFunction(([x, , z]) => {
      const { island } = __kopi;
      const o = island.sectors.find(o => o.x <= x && o.z <= z && x < o.x + island.index.grid[2] && z < o.z + island.index.grid[2]);
      const busy = island.sectors.some(o => o.plan?.tiles.some(t =>
        !t.meshes && !t.empty && Math.hypot(t.x - x, t.z - z) < 450));
      return !island.group.visible && o?.state === 'ready' && o.fade === 1 && !busy && !island.chores;
    }, at);
    await click('goFree', 'play');
    await page.waitForFunction(([x, , z]) => {
      const p = __kopi.fly.pos;
      return Math.hypot(p.x - x, p.z - z) > 75;
    }, at);
    save(id + '.jpg', await page.screenshot({ type: 'jpeg', quality: 91 }));
    const guide = { note, mini: await routePixels('map') };
    assert.equal(guide.mini > 30, !!path.length, id + ' minimap ' + guide.mini);
    if (path.length) {
      await click('mapKey', 'map');
      await page.waitForTimeout(450);
      guide.atlas = await routePixels('atMap');
      assert.ok(guide.atlas > 30);
      Object.assign(guide, await checkMap(path));
      assert.equal(guide.stops, path.length, id + ' cropped route');
      if (id === 'r7' && touch) {
        guide.rotated = [];
        for (const [width, height] of [[844, 390], [320, 568], [390, 844]]) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(700);
          const layout = await checkMap(path);
          assert.equal(layout.stops, path.length, id + ' cropped on rotation');
          guide.rotated.push(layout);
        }
      }
      if (id !== 'r4') await click('atBack', 'play');
    }
    if (id === 'r4') {
      save('map.jpg', await page.screenshot({ type: 'jpeg', quality: 93 }));
      await page.locator('#atFind').fill('Tuas');
      await page.locator('#atFind').fill('');
      assert.equal((await checkMap(path)).stops, path.length, id + ' cropped after search');
      await page.locator('#atFind').fill('Punggol');
      const choice = page.locator('#atList li').filter({ hasText: 'Punggol' }).first();
      if (touch) await choice.tap();
      else await choice.click();
      guide.picked = (await checkMap([])).bounds;
      await click('atGo', 'play');
      await page.waitForTimeout(400);
      assert.ok(await page.evaluate(() => !!__kopi.guide.target));
      guide.custom = await routePixels('map');
      assert.ok(guide.custom < 30);
      await click('mapKey', 'map');
      await click('atClear', 'map');
      await page.waitForTimeout(320);
      guide.restored = await routePixels('atMap');
      assert.ok(guide.restored > 30);
      assert.equal((await checkMap(path)).stops, path.length, id + ' cropped after Clear target');
      await click('atBack', 'play');
    }
    await click('menuBtn', 'pause');
    const state = await page.evaluate(() => {
      const { fly, island, S, env } = __kopi;
      return { pos: fly.pos.toArray(), speed: fly.speed, kind: S.kind, hour: env.time,
        paused: S.paused, visible: island.group.visible };
    });
    assert.ok(state.paused && state.visible && state.kind === 'free' && state.hour === 'day');
    assert.ok(state.speed > 50 && Math.abs(state.pos[1] - at[1]) < 1);
    await click('resume', 'play');
    await page.waitForFunction(z => Math.abs(__kopi.fly.pos.z - z) > 1, state.pos[2]);
    await page.evaluate(() => { __kopi.S.manual = true; });
    const sweep = await page.evaluate(traverse, { id, path: touch ? [] : path });
    console.log(id, sweep.clearance, sweep.overlays, sweep.blocks, sweep.legs.map(l => l.suggested));
    assert.ok(sweep.clearance > 0.8 && sweep.overlays > 0, id);
    entries[id] = { name, at, guide, state, sweep };
    await click('menuBtn', 'pause');
    await click('quit', 'title');
    await page.waitForFunction(() => !__kopi.island.group.visible &&
      !__kopi.island.sectors.some(s => s.plan && s.patches.length));
  }
  const log = await page.evaluate(() => __kopi.island.log);
  assert.equal(log.failed, 0);
  save('entries.json', JSON.stringify({ ...metadata, entries, log }, null, 2) + '\n');
  console.log(log, metadata.errors, metadata.warnings.slice(0, 4));
}
offline(root, out, profile, verify).catch(e => { console.error(e); process.exitCode = 1; });
