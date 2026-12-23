# Street Play assets

Everything in `src/data/street/` is baked from CC0 sources, so nothing needs a licence notice. Credits are given anyway.

| What | Source | Baked by |
| --- | --- | --- |
| Street furniture and plants | Poly Haven: `concrete_road_barrier_02`, `fire_hydrant`, `metal_trash_can`, `utility_box_02`, `planter_box_03`, `outdoor_table_chair_set_01`, `modular_street_seating`, `standing_chalkboard_01`, `water_manhole_cover`, `fern_02`, `calathea_orbifolia_01`, `anthurium_botany_01`, `flower_gazania`, `pachira_aquatica_01` | `tools/bake_props.py` |
| Leaf cards for trees and hedges | Poly Haven `island_tree_02`, rendered in Blender | `tools/bake_props.py` |
| Surfaces | Poly Haven: `asphalt_02`, `granite_tile_04`, `square_concrete_pavers`, `painted_plaster_wall`, `rectangular_facade_tiles`, `concrete_wall_008`, `weathered_planks`, `leafy_grass`, `palm_tree_bark`, `japanese_camphor_bark` | `tools/bake_street.py` |

Everybody on the street is plush and sewn in code, from the same pattern as the original crew: see `src/street/locals.js`, `extras.js` and `wardrobe.js`. Car bodies, buildings, palms and signs are drawn in code too.

## Rebuilding

1. Install Blender 4.2 or later. Download the Poly Haven models as 1K glTF, one folder each, and the surfaces as 1K JPG named `<id>_diff.jpg`, `_nor.jpg` (OpenGL), `_rough.jpg` and `_ao.jpg`.
2. `blender -b --factory-startup --python tools/bake_props.py -- models work/props`
3. `python tools/bake_street.py textures work/props src/data/street` (needs pillow and numpy)

`meshes.bin` is a length, a JSON header and plain arrays. `src/street/assets.js` reads it.
