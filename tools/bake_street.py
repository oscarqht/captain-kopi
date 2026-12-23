"""Packs the Street Play assets: surfaces and props, into src/data/street.
Every source is CC0: textures and models from Poly Haven. Needs pillow and numpy.
Usage: python bake_street.py <surface textures> <props work dir> <output dir>"""
import sys, os, json, glob, io, struct
import numpy as np
from PIL import Image, ImageFilter
TEX, PROPS, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(5)
rgb = lambda p, s: np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
grey = lambda p, s: np.asarray(Image.open(p).convert('L').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
img = lambda a: Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8))
tolin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
size = lambda f: f'{os.path.basename(f)} {os.path.getsize(f) // 1024}K'

# ------------------------------------------------ surfaces: colour in one strip, bumps and roughness in another
LAYERS = [('asphalt_02', 3.0), ('granite_tile_04', 2.0), ('square_concrete_pavers', 1.8), ('painted_plaster_wall', 2.0), ('rectangular_facade_tiles', 2.0), ('concrete_wall_008', 2.4), ('weathered_planks', 2.0), ('leafy_grass', 2.0), ('palm_tree_bark', 1.3), ('japanese_camphor_bark', 1.8)]
S, B, info = 768, 512, []; colour = Image.new('RGB', (S, S * len(LAYERS))); bump = Image.new('RGB', (B, B * len(LAYERS)))
for i, (n, metres) in enumerate(LAYERS):
    a = rgb(f'{TEX}/{n}_diff.jpg', S) * (.55 + .45 * grey(f'{TEX}/{n}_ao.jpg', S)[..., None]); colour.paste(img(a), (0, S * i)); k = rgb(f'{TEX}/{n}_nor.jpg', B); bump.paste(img(np.dstack([k[..., 0], k[..., 1], grey(f'{TEX}/{n}_rough.jpg', B)])), (0, B * i)); info.append(dict(name=n, metres=metres, mean=[round(float(x), 4) for x in tolin(a).mean((0, 1))]))
colour.save(f'{OUT}/surface.webp', quality=74, method=4); bump.save(f'{OUT}/bump.jpg', quality=80, subsampling=0)

# ------------------------------------------------ leaf cards: ragged edges, colour bled outward so mipmaps stay green
cards = Image.new('RGBA', (1024, 1024)); yy, xx = np.mgrid[0:512, 0:512] / 255.5 - 1
for i, f in enumerate(sorted(glob.glob(f'{PROPS}/card_tree?.png'))[:4]):
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255; ang = np.arctan2(yy, xx); edge = .82 + .10 * np.sin(ang * 5 + i) + .07 * np.sin(ang * 11 + i * 2) + .05 * np.sin(ang * 23); blot = np.asarray(Image.fromarray((rng.random((40, 40)) * 255).astype(np.uint8)).resize((512, 512), Image.BICUBIC)) / 255; a[..., 3] *= (np.hypot(xx, yy) < edge - .16 * blot)
    c = img(a[..., :3] * (a[..., 3:] > .5)); m = img((a[..., 3] > .5).astype(np.float32))
    for r in (3, 7, 15, 31): cb = np.asarray(c.filter(ImageFilter.BoxBlur(r))).astype(np.float32); mb = np.asarray(m.filter(ImageFilter.BoxBlur(r))).astype(np.float32)[..., None]; h = np.asarray(m)[..., None] > 127; fillc = np.where(mb > 2, cb / np.maximum(mb, 1) * 255, np.asarray(c)); c = Image.fromarray(np.where(h, np.asarray(c), np.clip(fillc, 0, 255)).astype(np.uint8)); m = img(np.maximum(np.asarray(m) / 255., (mb[..., 0] > 2).astype(np.float32)))
    cards.paste(Image.fromarray(np.dstack([np.asarray(c), (a[..., 3] * 255).astype(np.uint8)])), (512 * (i % 2), 512 * (i // 2)))
cards.save(f'{OUT}/leaves.webp', quality=72, method=4, exact=True)

# ------------------------------------------------ meshes: shared binary layout, little endian, one header then plain arrays
blobs, heads = [], []
def put(a): b = a.tobytes(); b += b'\0' * (-len(b) % 4); at = sum(len(x) for x in blobs); blobs.append(b); return at
def pack(head, V, N, uv, tint, part):
    """Corner data in, shared vertices out."""
    span = float(np.abs(V).max()) * 1.001; q = [np.round(V / span * 32767).astype(np.int16), np.zeros((len(V), 1), np.int16), np.round(N * 127).astype(np.int8), part.astype(np.int8)[:, None], np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), np.round(np.sqrt(np.clip(tint, 0, 4) / 4) * 255).astype(np.uint8), np.full((len(V), 1), 255, np.uint8)]
    key = np.concatenate([a.view(np.uint8).reshape(len(V), -1) if a.flags.c_contiguous else np.ascontiguousarray(a).view(np.uint8).reshape(len(V), -1) for a in q], 1); _, first, inv = np.unique(key.view([('', key.dtype)] * key.shape[1]).ravel(), return_index=True, return_inverse=True)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]; idx = rank[inv.ravel()]; assert len(first) < 65536
    head.update(span=span, count=len(first), tris=len(idx) // 3, pos=put(np.concatenate(q[:2], 1)[first]), nor=put(np.concatenate(q[2:4], 1)[first]), uv=put(q[4][first]), tint=put(np.concatenate(q[5:7], 1)[first]), index=put(idx.astype(np.uint16)))
    heads.append(head)
turn = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1) # Blender's z-up to the game's y-up, facing +z

# ------------------------------------------------ props share one sheet
names = [os.path.basename(f)[:-5] for f in sorted(glob.glob(f'{PROPS}/*.json'))]; cells, sheet, shade = {}, Image.new('RGB', (2048, 2048), (128, 128, 128)), Image.new('RGB', (1024, 1024), (128, 128, 200))
for n in names:
    d = json.load(open(f'{PROPS}/{n}.json')); z = np.load(f'{PROPS}/{n}.npz'); V, N, U = [], [], []
    for i, p in enumerate(d['parts']):
        if p['diffuse'] not in cells:
            c = len(cells); assert c < 25, 'prop sheet is full'; w = 409; x, y = (c % 5) * w, (c // 5) * w; cells[p['diffuse']] = (x, y); arm = rgb(p['arm'], w) if p.get('arm') else np.dstack([np.ones((w, w)), np.full((w, w), .7), np.zeros((w, w))]); sheet.paste(img(rgb(p['diffuse'], w) * (.5 + .5 * arm[..., :1])), (x, y)); h = w // 2; k = rgb(p['normal'], h) if p.get('normal') else np.full((h, h, 3), .5); shade.paste(img(np.dstack([k[..., 0], k[..., 1], np.asarray(img(arm[..., 1]).resize((h, h))) / 255.])), (x // 2, y // 2))
        x, y = cells[p['diffuse']]; T = z[f'{i}_T']; uv = np.clip(z[f'{i}_uv'].reshape(-1, 2) % 1.0000001, .004, .996); U.append(np.stack([(x + uv[:, 0] * 409) / 2048, (y + (1 - uv[:, 1]) * 409) / 2048], 1)); V.append(turn(z[f'{i}_V'][T].reshape(-1, 3))); N.append(turn(z[f'{i}_N'][T].reshape(-1, 3)))
    V, N, U = map(np.concatenate, (V, N, U)); pack(dict(id=n, kind='prop', plant=d['plant'], size=[d['size'][0], d['size'][2], d['size'][1]]), V, N, U, np.ones((len(V), 3)), np.zeros(len(V)))
sheet.save(f'{OUT}/props.webp', quality=76, method=4); shade.save(f'{OUT}/props-bump.jpg', quality=80, subsampling=0)
h = json.dumps(dict(meshes=heads, layers=info), separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(f'{OUT}/meshes.bin', 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs)); fs = sorted(glob.glob(f'{OUT}/*')); print('\n'.join(size(f) for f in fs), f'\ntotal {sum(os.path.getsize(f) for f in fs) / 1e6:.1f} MB')
for x in heads: print(x['id'], x['count'], 'verts', x['tris'], 'tris')
