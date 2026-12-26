import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceToFlight, streamEstates } from '../src/island/scenery/stream.js';

const here = { x: 0, z: 0 }, past = { x: 651, z: 0 };
const outline = [[1, 1], [1, 8], [8, 8], [8, 1]];
const base = (id, pts = outline) => new Map([[id, { mesh: { visible: true }, rings: [pts] }]]);
const tile = (source, id = source) => ({ id, source, ...here, city: source === 'city' ? [88] : [],
  original: new Uint32Array([0, 380]) });
const patch = { ground: new Uint16Array([415]) };

function rig() {
  let next = 100;
  const chores = [], jobs = new Map(), dropped = [], hidden = new Set(), dressed = new Set();
  const world = new Set(), group = { visible: true };
  const city = { hide(indices, hide = true) { for (const id of indices) hide ? hidden.add(id) : hidden.delete(id); } };
  const stream = streamEstates({ chores, dressed, group, city,
    ask(job, receive) { jobs.set(++next, { job, receive }); return next; },
    drop(id) { dropped.push(id); jobs.delete(id); },
    mount(t, meshes) { for (const m of meshes) { t.meshes.push(m); world.add(m); } },
    shed(t) { for (const m of t.meshes) assert.ok(world.delete(m)); },
  });
  const home = { id: 5, roofs: new Uint16Array(1) };
  const remote = home.remote = { id: 6, far: true, home };
  const sector = (tiles, bases) => stream.arrive(home, bases, { tiles, base: new Uint32Array([0, 90]) });
  const move = (pos = here, ahead = pos) => { stream.plan(pos, ahead); stream.pump(); };
  function reply(id, data = { patch, meshes: [{}, {}] }, error) {
    const response = jobs.get(id);
    assert.equal(response.job.owner, home.id);
    jobs.delete(id);
    response.receive(error, data);
  }
  const flush = () => { while (chores.length) chores.shift()(); };
  return { home, remote, sector, stream, move, jobs, reply, flush, world, hidden, dropped, dressed, group };
}

test('lookahead is a finite segment and the 500 / 650 m thresholds do not flap', () => {
  assert.equal(distanceToFlight({ x: 380, z: 45 }, here, { x: 400, z: 0 }), 45);
  assert.equal(distanceToFlight({ x: 403, z: 4 }, here, { x: 400, z: 0 }), 5);
  assert.equal(distanceToFlight({ x: -3, z: 4 }, here, here), 5);
  const a = rig(), t = tile('city');
  a.sector([t], new Map());
  a.move({ x: 501, z: 0 });
  assert.equal(a.jobs.size, 0);
  a.move({ x: 900, z: 0 }, { x: 500, z: 0 });
  assert.equal(a.jobs.size, 1);
  a.reply(t.request);
  assert.equal(a.home.roofs[0], 380);
  assert.equal(a.hidden.size, 0);
  a.flush();
  assert.equal(a.home.roofs[0], 90);
  assert.deepEqual(a.home.patches, [patch]);
  assert.ok(a.hidden.has(88));
  a.move({ x: 650, z: 0 });
  assert.equal(a.world.size, 2);
  a.move(past);
  assert.equal(a.world.size, 0);
  assert.equal(a.home.roofs[0], 380);
  assert.equal(a.hidden.size, 0);
  assert.deepEqual(a.home.patches, []);
  a.stream.leave(a.home);
  assert.ok(a.dropped.includes(a.home.id));
  assert.equal(a.dressed.size, 0);
});

test('both stream orders show exactly one original or replacement, including far-cell loss and retry', () => {
  for (const farFirst of [false, true]) {
    const a = rig(), local = tile('near'), distant = tile('far');
    const originals = new Map([...base('near'), ...base('far')]);
    const standIn = originals.get('far').mesh, normal = originals.get('near').mesh;
    const cell = base('far', [outline[1], outline[0], outline[3], outline[2]]), far = cell.get('far').mesh;
    if (farFirst) a.stream.arrive(a.remote, cell);
    a.sector([local, distant], originals);
    a.move();
    assert.equal(standIn.visible, !farFirst);
    assert.equal(a.jobs.size, farFirst ? 2 : 1);
    a.reply(local.request);
    a.flush();
    assert.equal(normal.visible, false);
    assert.equal(a.home.roofs[0], 380);
    if (!farFirst) {
      a.stream.arrive(a.remote, cell);
      a.move();
    }
    for (let pass = 0; pass < 3; pass++) {
      assert.equal(+standIn.visible + +far.visible, 1);
      a.reply(distant.request);
      assert.ok(far.visible);
      a.flush();
      assert.ok(!far.visible && !standIn.visible);
      assert.equal(a.home.roofs[0], 90);
      assert.equal(a.world.size, 4);
      a.stream.leave(a.remote);
      assert.ok(standIn.visible);
      assert.equal(a.world.size, 2);
      assert.equal(a.home.roofs[0], 380);
      a.stream.arrive(a.remote, cell);
      a.move();
    }
    a.reply(distant.request);
    a.flush();
    a.stream.leave(a.home);
    assert.ok(far.visible);
    assert.equal(a.world.size, 0);
    assert.equal(a.home.patches, null);
  }
});

test('a prepared hangar retains the original roof until the player enters flight', () => {
  const a = rig(), t = tile('city');
  a.group.visible = false;
  a.sector([t], new Map());
  a.move();
  a.reply(t.request);
  a.flush();
  assert.equal(a.home.roofs[0], 380);
  assert.deepEqual(a.home.patches, []);
  assert.deepEqual(a.home.replaced, [88]);
  assert.equal(a.hidden.size, 0);
  a.group.visible = true;
  a.stream.show();
  assert.equal(a.home.roofs[0], 90);
  assert.deepEqual(a.home.patches, [patch]);
  a.group.visible = false;
  a.stream.show();
  assert.equal(a.home.roofs[0], 380);
  assert.deepEqual(a.home.patches, []);
});

test('a mismatched remote ring preserves the original and blocks its queued handover', () => {
  const a = rig(), t = tile('far'), local = base('far');
  a.sector([t], local);
  const broken = base('far', [[2, 1], ...outline.slice(1)]);
  a.stream.arrive(a.remote, broken);
  a.move();
  assert.equal(a.jobs.size, 0);
  assert.ok(!local.get('far').mesh.visible && broken.get('far').mesh.visible);
  assert.equal(a.home.roofs[0], 380);
  a.stream.leave(a.remote);
  a.stream.arrive(a.remote, base('far'));
  a.move();
  a.reply(t.request);
  a.stream.leave(a.remote);
  a.flush();
  assert.equal(a.world.size, 0);
  assert.ok(local.get('far').mesh.visible);
});

test('delayed replies and interrupted loads cannot publish stale geometry or block the next visit', () => {
  const a = rig(), t = tile('city');
  a.sector([t], new Map());
  a.move();
  const id = t.request;
  a.reply(id);
  a.move(past);
  a.move();
  assert.notEqual(t.request, id);
  assert.ok(a.dropped.includes(id));
  a.flush();
  assert.equal(a.world.size, 0);
  const next = t.request;
  a.stream.leave(a.home);
  a.sector([tile('city')], new Map());
  a.move();
  assert.ok(a.dropped.includes(next));
  assert.equal(a.jobs.size, 1);
  const active = a.home.plan.tiles[0];
  a.reply(active.request, null, 'worker interrupted');
  const warn = console.warn;
  const warnings = [];
  try {
    console.warn = (...args) => warnings.push(args);
    a.flush();
  } finally { console.warn = warn; }
  assert.equal(warnings.length, 1);
  assert.equal(a.home.roofs[0], 380);
  assert.equal(a.hidden.size, 0);
  a.move();
  assert.equal(a.jobs.size, 0);
  active.again = 0;
  a.move();
  a.reply(active.request);
  a.flush();
  assert.equal(a.world.size, 2);
});

test('at most two requests or unconsumed results are live and a departing sector cancels its queue', () => {
  const a = rig(), tiles = [100, 200, 300, 400].map(x => ({ ...tile('street', String(x)), x }));
  a.sector(tiles, new Map());
  a.move();
  assert.deepEqual([...a.jobs.values()].map(j => j.job.index), [0, 1]);
  for (const id of a.jobs.keys()) a.reply(id, { meshes: [{}] });
  a.stream.pump();
  assert.equal(a.jobs.size, 0);
  a.stream.leave(a.home);
  a.flush();
  a.stream.pump();
  assert.equal(a.jobs.size, 0);
  assert.equal(a.world.size, 0);
});

test('one far arrival serves several owners and retiring one never disables its neighbour', () => {
  const a = rig(), b = { id: 16, roofs: new Uint16Array(1), remote: a.remote };
  a.remote.homes = new Set([a.home, b]); // includes the original Yishun client
  const x = tile('far', 'first'), y = tile('far', 'second');
  const bx = base(x.id), by = base(y.id);
  const far = new Map([...base(x.id), ...base(y.id)]);
  a.sector([x], bx);
  a.stream.arrive(b, by, { tiles: [y], base: new Uint32Array([0, 30]) });
  a.move();
  assert.equal(a.jobs.size, 0);
  a.stream.arrive(a.remote, far);
  a.move();
  assert.equal(a.jobs.size, 2);
  for (const { receive } of a.jobs.values()) receive(null, { meshes: [{}], patch });
  a.flush();
  assert.deepEqual([a.home.roofs[0], b.roofs[0]], [90, 30]);
  assert.ok(!far.get(x.id).mesh.visible && !far.get(y.id).mesh.visible);
  a.stream.leave(a.home);
  assert.ok(far.get(x.id).mesh.visible && !far.get(y.id).mesh.visible);
  a.stream.leave(a.remote);
  assert.ok(by.get(y.id).mesh.visible);
  assert.equal(b.roofs[0], 380);
  assert.equal(a.world.size, 0);
});

test('street builders wait for their shell and a fully clipped plot stays empty', () => {
  const a = rig(), t = { ...tile('street'), needsCell: true };
  a.home.cell = { state: 'loading' };
  a.sector([t], new Map());
  a.move();
  assert.equal(a.jobs.size, 0);
  a.home.cell.state = 'ready';
  a.move();
  a.reply(t.request, { empty: true, meshes: [] });
  a.flush();
  a.move();
  assert.ok(t.empty);
  assert.equal(a.jobs.size, 0);
  assert.equal(a.world.size, 0);
});

test('resident landmarks keep their collision and visibility masks when local tiles come and go', () => {
  const a = rig(), t = tile('city'), mall = { ground: new Uint16Array([330]) };
  a.home.fixed = { patches: [mall], replaced: [156] };
  a.hidden.add(156);
  a.sector([t], new Map());
  a.move();
  a.reply(t.request);
  a.flush();
  assert.deepEqual(a.home.patches, [mall, patch]);
  assert.deepEqual(a.home.replaced, [156, 88]);
  a.move(past);
  assert.deepEqual(a.home.patches, [mall]);
  assert.deepEqual(a.home.replaced, [156]);
  assert.deepEqual([...a.hidden], [156]);
  a.stream.leave(a.home);
  assert.equal(a.hidden.size, 0);
  assert.equal(a.home.fixed, null);
});
