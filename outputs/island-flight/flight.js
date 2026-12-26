import { timing, slowestWindow } from '../heartlands/flight.js';

// Rows record the END of each frame interval. Include (0, duration]
// and count boundary frames using the same millisecond clock as the CSV.
// Older captures must still be verifiable against their saved summaries.
export function flightWindows(rows, fromZero = true) {
  if (!fromZero) return { rolling10: slowestWindow(rows), rolling1: slowestWindow(rows, 1) };
  const ms = [0];
  for (const row of rows) ms.push(Math.round(row[3] * 1000));
  function slowest(seconds) {
    const span = seconds * 1000;
    let min = null, end = 0;
    for (let start = 0; ms[start] + span <= ms.at(-1); start++) {
      while (end < ms.length && ms[end] <= ms[start] + span) end++;
      const fps = (end - start - 1) / seconds;
      if (!min || fps < min.fps) min = { start: ms[start] / 1000, fps };
    }
    return min;
  }
  return { rolling10: slowest(10), rolling1: slowest(1) };
}

// One continuous cross-island route. The runner only moves the stick and
// changes the time of day. Use normal speed, traffic, cameras and physics.
export function course(fly) {
  const points = [
    [8900, -2050, 102, 'Coast'],
    [7980, -4478, 144, 'Bedok'],
    [9648, -7711, 148, 'Tampines'],
    [3771, -9748, 150, 'Hougang'],
    [4110, -11955, 155, 'Sengkang'],
    [-2611, -16131, 113, 'Yishun'],
    [-999, -9572, 145, 'AngMoKio'],
    [-1208, -5401, 150, 'ToaPayoh'],
    [-3486, -296, 188, 'TiongBahru'],
    [-5838, -1230, 220, 'Queenstown'],
    [-7639, -2630, 170, 'BuonaVista'],
    [-10380, -3494, 163, 'Clementi'],
    [-12939, -5481, 176, 'JurongEast'],
    [-12120, -7248, 162, 'BtBatok'],
    [-14018, -6514, 121, 'ChineseGarden'],
    [-16993, -6087, 125, 'BoonLay'],
    [-21330, -5980, 83, 'Tuas'],
    [-25210, -5770, 95, 'West'],
  ];
  const [x0, z0, y0] = points[0];
  const compass = ([u, v], x, z) => Math.atan2(u - x, z - v);
  fly.set(x0, y0, z0, compass(points[1], x0, z0), 88, 0.94);
  let index = 1;
  const closest = Object.fromEntries(points.map(p => [p[3], Infinity]));
  function steer(plane) {
    const { x, y, z } = plane.pos;
    const distance = ([a, b]) => Math.hypot(a - x, b - z);
    for (let j = index - 1; j <= index; j++) {
      const p = points[j];
      closest[p[3]] = Math.min(closest[p[3]], distance(p));
    }
    if (distance(points[index]) < 225) index = index % (points.length - 1) + 1;
    const target = points[index];
    const heading = compass(target, x, z) - plane.heading;
    const turn = Math.atan2(Math.sin(heading), Math.cos(heading));
    const pitch = Math.max(-0.084, Math.min(0.084, (target[2] - y) / 251));
    return { ...plane.toward(plane.heading + turn, pitch), t: 0, boost: false };
  }
  return { steer, closest, get leg() { return points[index][3]; } };
}

export async function measure(win, duration = 720, update = () => {}) {
  const k = win.__kopi, { S, renderer, fly, island, field, post } = k;
  const frame = () => new Promise(done => win.requestAnimationFrame(done));
  const doc = win.document;
  S.manual = true;
  doc.getElementById('goFlight').click();
  const init = performance.now();
  while (island.state !== 'open') {
    if (performance.now() - init > 30000) throw Error('Map unavailable');
    await frame();
  }
  const power = doc.querySelector('#flightPick [data-set="power"]');
  if (power.value !== 'balanced') {
    power.value = 'balanced';
    power.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  k.setRide('plane');
  k.setSky('clear', true);
  k.setHour('day');
  const clicked = performance.now();
  doc.getElementById('goFree').click();
  const path = course(fly), previous = S.auto;
  S.auto = path.steer;
  S.time = post.uniforms.uTime.value = 42;
  island.clock = 120;
  k.snap();
  const rows = [], stamps = [], seen = new Set(), stored = new WeakMap();
  let night = false, first, firstDraw, last, tick = -1, maxStep = 0, clearance = Infinity;
  let prev = renderer.info.render.frame, hidden = doc.hidden;
  let peakBytes = 0, peakTiles = 0, peakBlocks = 0, missing = 0;
  const point = fly.pos.clone(), hide = () => { hidden = true; };
  doc.addEventListener('visibilitychange', hide);
  S.manual = false;
  try {
    while (first === undefined || last - first < duration * 1000) {
      const now = await frame();
      if (hidden || S.mode !== 'play' || S.paused || renderer.getContext().isContextLost() ||
        last && now - last > 5000) throw Error('Flight interrupted at ' + path.leg);
      const { frame: n, calls, triangles } = renderer.info.render;
      if (prev === n) continue;
      prev = n;
      if (first === undefined) { first = last = now; firstDraw = performance.now(); point.copy(fly.pos); continue; }
      const t = (now - first) / 1000, { x, y, z } = fly.pos;
      clearance = Math.min(clearance, y - field.top(x, z, y));
      maxStep = Math.max(maxStep, point.distanceTo(fly.pos));
      point.copy(fly.pos);
      rows.push([Math.round((now - last) * 10) / 10, calls, triangles, +t.toFixed(3), path.leg, night ? 'night' : 'day']);
      last = now;
      if (tick !== Math.floor(t)) {
        tick = Math.floor(t);
        let bytes = 0, active = 0, blocks = 0, pending = 0, overdue = 0;
        for (const o of island.sectors) if (o.plan) {
          for (const tile of o.plan.tiles) {
            if (tile.request) pending++;
            if (!tile.meshes) {
              if (!tile.empty && Math.hypot(tile.x - x, tile.z - z) < 200) overdue++;
              continue;
            }
            seen.add(tile.id);
            active++;
            blocks += tile.blocks.length;
            if (!stored.has(tile.meshes)) {
              let size = tile.patch?.ground.byteLength || 0;
              for (const { geometry: g } of tile.meshes) {
                size += g.index.array.byteLength;
                for (const a of Object.values(g.attributes)) size += a.array.byteLength;
              }
              stored.set(tile.meshes, size);
            }
            bytes += stored.get(tile.meshes);
          }
        }
        if (tick > 5) missing += overdue;
        peakBytes = Math.max(bytes, peakBytes);
        peakTiles = Math.max(active, peakTiles);
        peakBlocks = Math.max(blocks, peakBlocks);
        const { geometries, textures } = renderer.info.memory;
        stamps.push([tick, Math.round(x), Math.round(y), Math.round(z), path.leg, active, blocks, pending, overdue, bytes,
          geometries, textures, post.main.width, post.main.height, island.log.bytes]);
        if (!(tick % 5)) update(tick, duration, path.leg);
      }
      if (!night && t >= duration / 2) { night = true; k.setHour('night'); }
    }
  } finally {
    doc.removeEventListener('visibilitychange', hide);
    S.auto = previous;
    k.pause(true);
  }
  const all = timing(rows), steady = timing(rows.filter(r => r[3] > 5 &&
    (r[3] < duration / 2 || r[3] > duration / 2 + 2)));
  const { rolling10, rolling1 } = flightWindows(rows);
  const perLeg = Object.fromEntries([...new Set(rows.map(r => r[4]))].map(l => [l, timing(rows.filter(r => r[4] === l))]));
  const reached = Object.entries(path.closest).every(([name, d]) => name === 'West' || d < 350);
  const summary = {
    duration, graphics: power.value, viewport: [win.innerWidth, win.innerHeight], dpr: win.devicePixelRatio,
    cores: win.navigator.hardwareConcurrency, startupMs: Math.round(firstDraw - clicked),
    windowOrigin: 0, all, steady, rolling1, rolling10, last60: timing(rows.filter(r => r[3] > duration - 60)), perLeg,
    minClearance: +clearance.toFixed(1), maxStep: +maxStep.toFixed(1), closest: path.closest, reached,
    seenTiles: seen.size, peakBytes, peakTiles, peakBlocks, missing,
    firstResolution: stamps[0].slice(12, 14), endResolution: stamps.at(-1).slice(12, 14),
    mapBytes: island.log.bytes, requests: island.log.requests, failed: island.log.failed,
    rateTargetMet: duration >= 720 && all.fps >= 30 && steady?.p95 <= 33.3 && rolling10?.fps >= 30 &&
      reached && clearance > 0.8 && maxStep < 8 && island.log.failed === 0,
  };
  return { summary, rows, stamps };
}
