"""Thins out Poly Haven's CC0 street furniture and plants for the game, and photographs a real tree canopy into leaf cards.
Usage: blender -b --factory-startup --python bake_props.py -- <folder of downloaded glTF models> <work dir>"""
import bpy, sys, os, json, math
import numpy as np
from mathutils import Vector, Matrix

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; os.makedirs(OUT, exist_ok=True)
# name: (model, parts to keep, triangles, turn in degrees, plant?)
PROPS = {
  'barrier': ('concrete_road_barrier_02', None, 800, 0, 0), 'hydrant': ('fire_hydrant', lambda n: 'aged' not in n and 'chain' not in n, 1500, 0, 0), 'bin': ('metal_trash_can', lambda n: n == 'metal_trash_can', 800, 0, 0),
  'cabinet': ('utility_box_02', None, 800, 0, 0), 'planter': ('planter_box_03', None, 900, 0, 0), 'table': ('outdoor_table_chair_set_01', lambda n: n.endswith('table'), 900, 0, 0), 'chair': ('outdoor_table_chair_set_01', lambda n: n.endswith('chair_01'), 1300, 0, 0),
  'bench': ('modular_street_seating', lambda n: n in ('seat', 'seat_back', 'crossbar', 'back_support_l', 'back_support_r', 'legs_double', 'legs_single'), 2600, 0, 0), 'board': ('standing_chalkboard_01', None, 800, 0, 0), 'manhole': ('water_manhole_cover', None, 420, 0, 0),
  'fern': ('fern_02', lambda n: n.endswith('_c'), 2300, 0, 1), 'calathea': ('calathea_orbifolia_01', lambda n: n.endswith('_a'), 2600, 0, 1), 'anthurium': ('anthurium_botany_01', lambda n: n.endswith('_c'), 2800, 0, 1),
  'flower': ('flower_gazania', lambda n: '_e_' in n, 1300, 0, 1), 'pachira': ('pachira_aquatica_01', lambda n: n.endswith('_d'), 5200, 0, 1),
}
def load(model): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{model}/{model}.gltf'); return [o for o in bpy.data.objects if o.type == 'MESH']
def tex(m):
    out = {}
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image: q = os.path.basename(bpy.path.abspath(n.image.filepath)); out['diffuse' if '_diff' in q else 'normal' if '_nor' in q else 'arm'] = bpy.path.abspath(n.image.filepath)
    return out
for name, (model, keep, target, turn, plant) in PROPS.items():
    obs = [o for o in load(model) if not keep or keep(o.name)]; tris = sum(sum(len(f.vertices) - 2 for f in o.data.polygons) for o in obs); parts = []
    for o in obs:
        n = sum(len(f.vertices) - 2 for f in o.data.polygons); r = min(1, target / tris)
        if r < 1 and n > 60: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True
        bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world); me.calc_loop_triangles()
        V = np.array([v.co[:] for v in me.vertices], np.float32); N = np.array([v.normal[:] for v in me.vertices], np.float32); T = np.array([t.vertices[:] for t in me.loop_triangles], int); L = np.array([t.loops[:] for t in me.loop_triangles], int); uv = np.array([u.uv[:] for u in me.uv_layers[0].data], np.float32)[L]; mi = np.array([t.material_index for t in me.loop_triangles])
        for k, m in enumerate(o.data.materials):
            s = mi == k
            if s.any(): parts.append(dict(V=V, N=N, T=T[s], uv=uv[s], **tex(m)))
    P = np.concatenate([p['V'][np.unique(p['T'])] for p in parts]); c = (P.min(0) + P.max(0)) / 2; c[2] = P[:, 2].min()
    for p in parts: p['V'] = p['V'] - c
    np.savez(f'{OUT}/{name}.npz', **{f'{i}_{a}': p[a] for i, p in enumerate(parts) for a in ('V', 'N', 'T', 'uv')}); json.dump(dict(id=name, plant=plant, size=[float(x) for x in P.max(0) - P.min(0)], parts=[{k: p.get(k) for k in ('diffuse', 'normal', 'arm')} for p in parts]), open(f'{OUT}/{name}.json', 'w')); print('PROP', name, sum(len(p['T']) for p in parts), 'tris', len(parts), 'parts', (P.max(0) - P.min(0)).round(2), flush=True)

# Leaf cards: thin slices of the crown seen square on, colour only, so the game can light them itself.
def shoot(model, frames, path, size=512):
    obs = load(model); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = size; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 16
    for m in bpy.data.materials:
        if not m.node_tree: continue
        N, K = m.node_tree.nodes, m.node_tree.links; out = next((n for n in N if n.type == 'OUTPUT_MATERIAL'), None); im = next((n for n in N if n.type == 'TEX_IMAGE' and n.image and '_diff' in n.image.filepath), None)
        if out and im: e = N.new('ShaderNodeEmission'); K.new(im.outputs['Color'], e.inputs['Color']); K.new(e.outputs[0], out.inputs['Surface'])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    for i, (at, yaw, scale, depth) in enumerate(frames):
        d = Vector((math.sin(yaw), -math.cos(yaw), .25)).normalized(); cam.data.ortho_scale = scale; cam.location = Vector(at) + d * 6; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_start = 6 - depth; cam.data.clip_end = 6 + depth; sc.render.filepath = f'{path}{i}.png'; bpy.ops.render.render(write_still=True); print('CARD', sc.render.filepath, flush=True)
shoot('island_tree_02', [((.4, 0, 1.95), .3, 1.35, .7), ((-.35, .2, 2.0), 2.2, 1.35, .7), ((.2, -.6, 2.15), 4.1, 1.35, .6), ((0, .5, 2.05), 5.4, 1.35, .7)], f'{OUT}/card_tree')
