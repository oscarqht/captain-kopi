// Centre of the outline vertices (not a postal pin) and original height in buildings.bin.
// Keep this order in sync with the worker. The whole site falls within 08_07.
export const BUONA_VISTA = [[-7770, -2586, 42], [-8111, -2848, 122], [-8044, -2795, 122]];

export const FINISH = {
  solid: 0, panel: 1, shop: 2, curtain: 3, flats: 4, corridor: 5,
  grille: 6, paving: 7, bricks: 8, grass: 9, stone: 10, vent: 11,
  brickwork: 12, office: 13, tiles: 14, walkup: 15, gallery: 16,
  home: 17, veranda: 18, stall: 19, deck: 20, mall: 21,
  sheet: 22, solar: 23, shutter: 24, shophouse: 25, cycle: 26, drum: 27, cap: 28,
};

// The small one-metre patches are resident only with their flight sector.
// Heights are in decimetres. Never make the underside of the hall a solid wall.
export function siteHeight(patches, x, z, altitude = Infinity) {
  // The bounding rectangles of neighbouring wings can overlap. Check the
  // occupied pixels in all of them, including gaps under a sky bridge.
  let high = 0;
  for (const patch of patches) {
    const u = Math.floor(x - patch.x), v = Math.floor(z - patch.z);
    if (u < 0 || v < 0 || u >= patch.w || v >= patch.h) continue;
    const i = u + v * patch.w;
    high = Math.max(high, patch.ground[i]);
    if (patch.ceiling && altitude + 0.8 >= patch.ceiling[i] / 10) high = Math.max(high, patch.roof[i]);
  }
  return high / 10;
}
