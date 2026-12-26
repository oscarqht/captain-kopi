import { restoreRoofs } from '../roofs.js';
import { sameRing } from './rings.js';

// Radius is measured from the short segment the map already scouts ahead
// of the pilot. The release margin allows time to bank across a boundary.
export function distanceToFlight({ x, z }, pos, ahead) {
  const dx = ahead.x - pos.x, dz = ahead.z - pos.z, u = x - pos.x, v = z - pos.z;
  const t = Math.max(0, Math.min(1, (dx * u + dz * v) / (dx * dx + dz * dz || 1)));
  return Math.hypot(u - t * dx, v - t * dz);
}

// The fallback copy is visible as a whole only when its remote file is
// absent. For the regular mesh upload just the changed runs of indices.
export function setBase(base, on) {
  if (!base) return;
  const { mesh, spans } = base;
  if (!spans) { mesh.visible = on; return; }
  if (on ? !base.saved : base.saved) return;
  const index = mesh.geometry.index;
  if (!on) base.saved = [];
  for (let i = 0; i < spans.length; i += 2) {
    const start = spans[i], count = spans[i + 1];
    if (on) index.array.set(base.saved[i / 2], start);
    else {
      base.saved.push(index.array.slice(start, start + count));
      index.array.fill(0, start, start + count);
    }
    index.addUpdateRange(start, count);
  }
  index.needsUpdate = true;
  if (on) base.saved = null;
}

export function streamEstates({ ask, drop, chores, city, group, dressed, mount, shed, limit = 2 }) {
  const loaded = new Set(), queue = [];
  let pending = 0;

  function original(o, tile, on) {
    if (tile.city.length && group.visible) city.hide(tile.city, !on);
    if (tile.source === 'near') setBase(o.bases.get(tile.id), on);
    if (tile.source === 'far') {
      const remote = o.remote.bases;
      const base = remote?.get(tile.id);
      // Show the local backup only while the distant cell is missing.
      const backup = o.bases.get(tile.id);
      setBase(backup, on && !remote);
      setBase(base, on);
    }
  }

  function collisions(o) {
    restoreRoofs(o.roofs, o.plan, group.visible);
    o.patches = group.visible && o.fixed ? o.fixed.patches.slice() : [];
    o.replaced = o.fixed ? o.fixed.replaced.slice() : [];
    for (const t of o.plan.tiles) if (t.patch) {
      if (group.visible) o.patches.push(t.patch);
      o.replaced.push(...t.city);
    }
  }

  function retire(o, tile) {
    if (tile.request) {
      drop(tile.request);
      tile.request = 0;
      pending--;
    }
    if (!tile.meshes) return false;
    const hadRoof = !!tile.patch;
    shed(tile);
    tile.meshes = tile.patch = null;
    original(o, tile, true);
    return hadRoof;
  }

  // Either file can arrive first. Check the full rings before authorising
  // the handover, even when all centres and heights have already matched.
  function pair(o) {
    if (!o?.plan) return;
    let changed = false;
    for (const tile of o.plan.tiles) if (tile.source === 'far') {
      const a = o.bases.get(tile.id)?.rings, b = o.remote.bases?.get(tile.id)?.rings;
      tile.paired = !!a && !!b && a.length === b.length && a.every((ring, i) => sameRing(ring, b[i]));
      if (!tile.paired && retire(o, tile)) changed = true;
      original(o, tile, !tile.meshes);
    }
    if (changed) collisions(o);
  }

  function pairHomes(o) {
    if (o.home) pair(o.home);
    for (const home of o.homes || []) if (home !== o.home) pair(home);
  }

  function arrive(o, bases, plan) {
    o.bases = bases;
    if (o.far) return pairHomes(o);
    o.plan = plan;
    loaded.add(o);
    dressed.add(o);
    collisions(o);
    pair(o);
  }

  function leave(o) {
    if (o.far) {
      o.bases = null;
      pairHomes(o);
      return;
    }
    // Drop the worker's recipes even if the reply is waiting in chores.
    drop(o.id);
    if (!loaded.delete(o)) return;
    for (const t of o.plan.tiles) retire(o, t);
    if (o.fixed) city.hide(o.fixed.replaced, false);
    o.fixed = o.plan = o.bases = null;
    dressed.delete(o);
    o.patches = o.replaced = null;
  }

  function plan(pos, ahead) {
    queue.length = 0;
    const now = performance.now();
    for (const o of loaded) {
      let changed = false;
      o.plan.tiles.forEach((tile, index) => {
        if (tile.empty) return;
        const d = distanceToFlight(tile, pos, ahead);
        if (d > 650 || tile.needsCell && o.cell && o.cell.state !== 'ready') {
          if (retire(o, tile)) changed = true;
        } else if (d <= 500 && !tile.meshes && !tile.request && !(tile.again > now)) {
          queue.push({ d, o, index, tile });
        }
      });
      // A turn can retire many blocks together. Rebuild their shared grid once.
      if (changed) collisions(o);
    }
    queue.sort((a, b) => b.d - a.d);
  }

  function pump() {
    // Include replies awaiting upload in this budget, so a slow frame cannot
    // build up an unbounded queue of typed arrays on the main thread.
    while (pending < limit && queue.length) {
      const { o, tile, index } = queue.pop();
      if (o.plan?.tiles[index] !== tile || tile.paired === false || tile.source === 'near' && !o.bases.has(tile.id)) continue;
      pending++;
      const id = tile.request = ask({ do: 'tile', owner: o.id, index, key: tile.id }, (error, out) => {
        chores.push(() => {
          if (tile.request !== id) return;
          pending--;
          tile.request = 0;
          if (!error && out?.empty && tile.source === 'street') {
            tile.empty = true; // All candidates clipped out. No need to try this recipe again.
            return;
          }
          if (error || !out?.meshes?.length || tile.source !== 'street' && !out.patch) {
            tile.again = performance.now() + 5000;
            console.warn('Keeping base scenery', tile.id, error || 'incomplete mesh');
            return;
          }
          // A single chore owns the visual and physical transition. No frame
          // can see the base hidden while its replacement is still pending.
          tile.meshes = [];
          mount(tile, out.meshes);
          tile.patch = out.patch;
          original(o, tile, false);
          if (tile.patch) collisions(o);
        });
      });
    }
  }
  // Hangar prefetch can finish while the city is still on screen.
  function show() {
    for (const o of loaded) collisions(o);
  }
  return { arrive, leave, plan, pump, show };
}
