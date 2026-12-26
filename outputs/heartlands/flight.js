// Run from the check page or the offline Playwright runner. The normal game
// loop, adaptive scale, traffic, aircraft physics and HUD stay in control.
// Positions in metres east / up / south. The turns are flown, not teleports.
function course(fly) {
  let north = true, turns = 0;
  const heading = -0.148;
  fly.set(-1120, 143, -4610, heading, 88, 0.94);
  const steer = plane => {
    const { x, y, z } = plane.pos;
    if (north ? z < -17080 : z > -4520) { north = !north; turns++; }
    const targetZ = z + (north ? -350 : 350);
    const targetX = -1120 + (targetZ + 4610) * 0.148;
    const a = Math.atan2(targetX - x, z - targetZ) - plane.heading;
    // A 180° reversal has two equally short choices. Tiny frame-time
    // differences used to send one run into a different group of sectors.
    const turn = Math.atan2(Math.sin(a), Math.cos(a));
    const goal = plane.heading + (turn > Math.PI - 0.01 ? turn - 2 * Math.PI : turn);
    const altitude = 143 - 66 * Math.min(1, Math.max(0, (-z - 13400) / 1700));
    const pitch = Math.max(-0.12, Math.min(0.12, (altitude - y) / 155));
    return { ...plane.toward(goal, pitch), t: 0, boost: false };
  };
  return { steer, get turns() { return turns; } };
}

function timing(rows) {
  if (!rows.length) return null;
  const sorted = rows.map(r => r[0]).sort((a, b) => a - b);
  const ms = sorted.reduce((a, b) => a + b, 0);
  const q = p => sorted[Math.ceil(p * sorted.length) - 1];
  const fps = rows.length * 1000 / ms;
  return {
    frames: rows.length, seconds: +(ms / 1000).toFixed(2), fps: +fps.toFixed(2),
    p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1),
    over33: sorted.filter(v => v > 33.3).length, over50: sorted.filter(v => v > 50).length,
    avgCalls: Math.round(rows.reduce((s, r) => s + r[1], 0) / rows.length),
    avgTriangles: Math.round(rows.reduce((s, r) => s + r[2], 0) / rows.length),
  };
}

// Slide a complete ten-second window from each submitted frame, including
// windows that straddle two clock intervals and contain a turn or a stall.
function slowestWindow(rows, seconds = 10) {
  let min = null, end = 0;
  for (let start = 0; start < rows.length && rows[start][3] + seconds <= rows.at(-1)[3]; start++) {
    const t = rows[start][3];
    while (end < rows.length && rows[end][3] <= t + seconds) end++;
    const fps = (end - start - 1) / seconds;
    if (!min || fps < min.fps) min = { start: t, fps };
  }
  return min;
}

async function measureFlight(win, duration = 600, notify = () => {}) {
  const k = win.__kopi, { renderer, S, fly, field, island, post } = k;
  const frame = () => new Promise(resolve => win.requestAnimationFrame(resolve));
  const doc = win.document;
  S.manual = true;
  doc.querySelector('#goFlight').click();
  const started = performance.now();
  while (island.state !== 'open') {
    if (performance.now() - started > 30000) throw Error('Map unavailable');
    await frame();
  }
  const selector = doc.querySelector('#flightPick [data-set="power"]');
  if (selector.value !== 'balanced') {
    selector.value = 'balanced';
    selector.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  k.setRide('plane');
  k.setSky('clear', true);
  k.setHour('day');
  const click = performance.now();
  doc.querySelector('#goFree').click();
  const path = course(fly), original = S.auto;
  const stamps = [], rows = [], closest = { toa: Infinity, yishun: Infinity };
  const seen = [new Set(), new Set()];
  const stored = new WeakMap();
  let peakBytes = 0, peakTiles = 0;
  S.auto = path.steer;
  S.time = post.uniforms.uTime.value = 42;
  island.clock = 120;
  k.snap();
  let night = false, first, firstDraw, then, lastStamp = -1, low = Infinity, highestBlocks = [0, 0];
  let prev = renderer.info.render.frame, lastPos = fly.pos.clone(), maxStep = 0;
  let hidden = doc.hidden;
  const hide = () => { hidden = true; };
  doc.addEventListener('visibilitychange', hide);
  S.manual = false;
  try {
    while (first === undefined || then - first < duration * 1000) {
      const now = await frame();
      if (first !== undefined && now - then > 5000) throw Error('No rendered frame for 5 seconds');
      if (hidden || S.mode !== 'play' || S.paused) throw Error('Flight interrupted');
      if (renderer.getContext().isContextLost()) throw Error('WebGL context lost');
      const { frame: n, calls, triangles } = renderer.info.render;
      if (n === prev) continue;
      prev = n;
      if (first === undefined) { first = then = now; firstDraw = performance.now(); continue; }
      const elapsed = (now - first) / 1000;
      const { x, y, z } = fly.pos;
      maxStep = Math.max(maxStep, lastPos.distanceTo(fly.pos));
      lastPos.copy(fly.pos);
      const a = Math.hypot(x + 1200, z + 5800), b = Math.hypot(x + 2780, z + 15960);
      closest.toa = Math.min(a, closest.toa);
      closest.yishun = Math.min(b, closest.yishun);
      const gap = y - field.top(x, z, y);
      low = Math.min(low, gap);
      const area = a < 850 ? 'toa' : b < 680 ? 'yishun' : 'transit';
      rows.push([Math.round((now - then) * 10) / 10, calls, triangles, +elapsed.toFixed(3), area, night ? 'night' : 'day']);
      then = now;
      if (Math.floor(elapsed) !== lastStamp) {
        lastStamp = Math.floor(elapsed);
        const counts = [0, 0];
        let bytes = 0, active = 0;
        for (const o of island.sectors) if (o.plan) {
          const region = o.c === 11 ? 0 : 1;
          for (const tile of o.plan.tiles) if (tile.meshes) {
            counts[region] += tile.blocks.length;
            for (const block of tile.blocks) seen[region].add(block);
            active++;
            // Count each resident array once, including street detail currently
            // culled by distance. A weak key cannot pin evicted geometry.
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
        peakBytes = Math.max(bytes, peakBytes);
        peakTiles = Math.max(active, peakTiles);
        highestBlocks = counts.map((v, j) => Math.max(v, highestBlocks[j]));
        const { geometries, textures } = renderer.info.memory;
        stamps.push([lastStamp, Math.round(x), Math.round(y), Math.round(z), ...counts, geometries, textures,
          post.main.width, post.main.height, path.turns, island.log.bytes]);
        if (lastStamp % 5 === 0) notify(lastStamp, duration, area);
      }
      if (!night && elapsed >= duration / 2) {
        night = true;
        k.setHour('night');
      }
    }
  } finally {
    doc.removeEventListener('visibilitychange', hide);
    S.auto = original;
    k.pause(true);
  }
  const end = (then - first) / 1000;
  const slices = [];
  for (let t = 0; t + 10 <= end; t += 10) slices.push(timing(rows.filter(r => r[3] > t && r[3] <= t + 10)));
  const steady = timing(rows.filter(r => r[3] > 5 && (r[3] < duration / 2 || r[3] > duration / 2 + 2)));
  const all = timing(rows), rolling10 = slowestWindow(rows);
  const phases = [0, 1, 2, 3].map(i => timing(rows.filter(r => r[3] > duration * i / 4 && r[3] <= duration * (i + 1) / 4)));
  const byArea = Object.fromEntries(['toa', 'yishun', 'transit', 'day', 'night'].map(key =>
    [key, timing(rows.filter(r => r[4] === key || r[5] === key))]));
  const summary = {
    duration, graphics: selector.value, viewport: [win.innerWidth, win.innerHeight], dpr: win.devicePixelRatio,
    cores: win.navigator.hardwareConcurrency, startupMs: Math.round(firstDraw - click),
    all, steady, byArea, phases, rolling10, first10: slices[0], last10: slices.at(-1),
    worst10: slices.reduce((a, b) => !a || b.fps < a.fps ? b : a, null),
    turns: path.turns, minClearance: +low.toFixed(1), maxStep: +maxStep.toFixed(1),
    closest, highestBlocks, seen: seen.map(set => set.size), peakBytes, peakTiles,
    firstResolution: stamps[0].slice(8, 10), endResolution: stamps.at(-1).slice(8, 10),
    mapBytes: island.log.bytes, requests: island.log.requests, failed: island.log.failed,
    rateTargetMet: duration >= 600 && all.fps >= 30 && steady?.p95 <= 33.3 &&
      slices.length >= 60 && rolling10?.fps >= 30 && slices.every(s => s.fps >= 30) && ['toa', 'yishun'].every(key => byArea[key]?.fps >= 30) &&
      low > 0.8 && maxStep < 8 && path.turns >= 3 && island.log.failed === 0,
  };
  return { summary, rows, stamps };
}
export { course, timing, slowestWindow, measureFlight };
