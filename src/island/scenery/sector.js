import { works } from '../airport.js';
import { buildBuonaVista } from '../buonaVista.js';
import { clearance } from './geometry.js';
import { housing } from './housing.js';
import { fusionopolis, metropolis } from './offices.js';
import { streetPlan, streets } from './streets.js';
import { driveMarket, shopfronts, villageMarket, villageSquare } from './village.js';

// Builders share one material. Group small neighbours into a single draw per
// level of detail while keeping a separate, persistent collision surface.
const builders = {
  housing, metropolis, driveMarket, shopfronts, villageMarket, villageSquare,
};
const labels = {
  metropolis: 'The Metropolis',
  driveMarket: 'Holland Drive Market', shopfronts: 'Village shophouses',
  villageMarket: 'Holland Village Market', villageSquare: 'One Holland Village',
};

// Collision outlines can start on a different corner or have reversed winding.
// Never remove a base building on a partial match or on an ambiguous match.
function sameRing(a, b) {
  if (a.length !== b.length) return false;
  const start = b.findIndex(p => p[0] === a[0][0] && p[1] === a[0][1]);
  if (start < 0) return false;
  const aligned = d => a.every(([x, z], i) => {
    const q = b[(start + i * d + a.length) % a.length];
    return q[0] === x && q[1] === z;
  });
  return aligned(1) || aligned(-1);
}

/** One worker job. removed contains only the ghost records for successful swaps. */
export function buildScenery(input, removed) {
  const { lots, ghosts, trees, light } = input;
  const plan = streetPlan(input), context = { trees, shadeDepth: plan.shadeDepth };
  const meshes = [], patches = [], replaced = [], vista = [], groups = new Map();
  const add = (shape, name, range = 0) => {
    const mesh = shape.done();
    if (mesh) meshes.push({ ...mesh, name, range });
    return mesh;
  };
  for (const lot of lots) {
    const found = ghosts.filter(g => g.h === lot.at[2] && sameRing(lot.pts, g.pts));
    if (found.length !== 1 || removed.has(found[0])) continue;
    if (lot.model === 'buonaVista') {
      vista[lot.part] = lot;
    } else if (lot.model === 'fusionopolis') {
      fusionopolis(lot, light, add, patches);
    } else if (builders[lot.model]) {
      const [x, z] = lot.at;
      const name = labels[lot.model] || 'HDB ' + Math.floor(x / 220) + ',' + Math.floor(z / 220);
      if (!groups.has(name)) groups.set(name, { main: works(), fine: works() });
      const { main, fine } = groups.get(name);
      builders[lot.model](main, fine, lot, light, context);
    } else continue;
    replaced.push(lot.id);
    removed.add(found[0]);
  }
  if (vista.length) {
    const local = buildBuonaVista(vista, trees);
    meshes.push(...local.meshes);
    patches.push(...local.patches);
  }
  for (const [name, { main, fine }] of groups) {
    patches.push(clearance(add(main, name)));
    add(fine, name + ' details', 410);
  }
  streets(input, plan, add);
  return { meshes, patches, replaced };
}
