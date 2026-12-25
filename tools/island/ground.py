"""What the ground looks like: four grey planes for every sector, the lines painted on it, and pictures of the whole region for the distance."""
import io
from common import *
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
PX2 = 512                                      # pixels across a sector's planes: how green, how far from the shore, how shaded by buildings, how bare
SPAN = SIZE + 2 * GUTTER                       # metres across a picture
WIDTH = dict(motorway=15, trunk=14, primary=13, secondary=11, tertiary=9, motorway_link=7.5, trunk_link=7.5, primary_link=7, secondary_link=7, tertiary_link=7,
             residential=7, living_street=6, unclassified=7, service=4.5, busway=7, raceway=11, road=7)   # as in bake_map.py
PATHS = dict(footway=2.5, cycleway=3, path=2.2, pedestrian=6, track=3.4)
GREEN = {"park": 120, "garden": 130, "grass": 90, "recreation_ground": 90, "village_green": 90, "cemetery": 110, "golf_course": 100, "meadow": 90, "grassland": 90, "farmland": 88, "farmyard": 84,
         "plant_nursery": 100, "orchard": 150, "pitch": 60, "track": 60, "heath": 150, "scrub": 170, "wetland": 178, "forest": 220, "wood": 225, "nature_reserve": 200, "dog_park": 90, "flowerbed": 100}
WATER = {"natural": {"water"}, "landuse": {"reservoir", "basin", "aquaculture", "salt_pond"}, "waterway": {"dock", "riverbank", "river", "canal"}}
EARTH = {"beach": 255, "sand": 255, "shoal": 255, "shingle": 255, "construction": 130, "brownfield": 130, "greenfield": 60, "landfill": 150, "quarry": 170, "heap": 170}
HARD = {"industrial", "port", "railway", "garages", "depot"}


def has(t, table): return any(t.get(k) in v for k, v in table.items())
def under(t): return t.get("tunnel") in ("yes", "building_passage", "culvert") or t.get("covered") == "yes" or t.get("location") in ("underground", "indoor") or t.get("indoor") == "yes"


def level(p):
    """Would this water lie flat? The game's hills are smooth mounds without the quarries dug into them, and a lake hanging on a slope is worse than none."""
    c = np.asarray(p.exterior.coords); y = ground(c[:, 0], c[:, 1]); return y.max() - y.min() < 3


def road_width(t):
    w = WIDTH.get(t["highway"], 0); lanes = int(number(t.get("lanes")))
    return max(w * 0.7, lanes * 3.4 + 1.5) if w and lanes else w


class Pile:
    """Shapes with a value, looked up by place."""
    def __init__(self, items): self.items = items; self.tree = shapely.STRtree([g for g, _ in items]) if items else None
    def near(self, b): return [self.items[i] for i in sorted(self.tree.query(b))] if self.items else []


class Ground:
    def __init__(self, F, land, solid, sat, tracks=(), mown=None):
        """solid: Pile of footprints with heights. sat(x0, z0, x1, z1, w, h) gives the colour from orbit. tracks: (line, width) along the railway and across airfields, where no trees grow. mown: where the grass is short, whatever it looks like from orbit."""
        A, self.solid, self.sat = F["areas"], solid, sat
        self.land = Pile([(p, 255) for p in land]); self.mown = Pile([(p, 255) for p in flat(mown)])
        self.water = Pile([(p, 0) for _, g, t in A if has(t, WATER) and not under(t) and layer(t) >= 0 and t.get("water") not in ("fountain", "reflecting_pool") for p in flat(g) if p.area > 420 and level(p)])
        piers = [(p, 255) for _, g, t in A if t.get("man_made") in ("pier", "breakwater", "groyne") for p in flat(g)]
        closed = {i[1] for i, _, t in A if t.get("man_made") in ("pier", "breakwater", "groyne")}
        piers += [(LineString(c).buffer(max(2.6, number(t.get("width")) / 2)), 255) for i, c, t, _ in F["lines"] if t.get("man_made") in ("pier", "breakwater", "groyne") and i not in closed]
        self.piers = Pile(piers)
        kind = lambda t: t.get("leisure") if t.get("leisure") in GREEN else t.get("natural") if t.get("natural") in GREEN else t.get("landuse")
        green = [(p, GREEN[kind(t)]) for _, g, t in A if kind(t) in GREEN and not under(t) for p in flat(g)]
        self.green = Pile(sorted(green, key=lambda a: -a[0].area))
        bare = lambda t: next((EARTH[t[k]] for k in ("natural", "landuse", "man_made") if t.get(k) in EARTH), 0)
        self.earth = Pile(sorted([(p, bare(t)) for _, g, t in A if bare(t) for p in flat(g)], key=lambda a: -a[0].area))
        self.hard = Pile([(p, 255) for _, g, t in A if (t.get("landuse") in HARD or t.get("aeroway") == "apron" or t.get("amenity") == "parking" and t.get("parking") in (None, "surface")) and not under(t) for p in flat(g)])
        lines = [(g, (w, 45)) for g, w in tracks]
        for i, c, t, _ in F["roads"]:
            k = t["highway"]; w = road_width(t) or PATHS.get(k, 0)
            if not w or k == "footway" and (t.get("footway") in ("sidewalk", "crossing", "link", "access_aisle") or np.hypot(*np.diff(c, axis=0).T).sum() < 45) or under(t) or t.get("area") == "yes" or t.get("bridge", "no") != "no" and k in WIDTH and layer(t) >= 0 and not little(t): continue   # bridges are built, not painted
            lines.append((LineString(c), (w, 88 if k in PATHS else 170 if k == "service" else 255)))
        for i, c, t, _ in F["lines"]:
            if t.get("aeroway") in ("runway", "taxiway", "taxilane", "stopway") and not (len(c) > 3 and t.get("area") == "yes"):
                lines.append((LineString(c), (number(t.get("width")) or {"runway": 45, "stopway": 45}.get(t["aeroway"], 19), 236 if t["aeroway"] == "runway" else 205)))
        self.lines = Pile(sorted(lines, key=lambda a: a[1][1]))

    # ------------------------------------------------------------ drawing
    @staticmethod
    def fill(im, items, at, value=None):
        """at: metres to pixels, for arrays of points."""
        d = ImageDraw.Draw(im); T = lambda r: [tuple(p) for p in at(np.asarray(r.coords))]
        for p, v in items:
            v = v if value is None else value
            if p.interiors:                                                      # leave the holes as they were
                q = T(p.exterior); xs, ys = [a for a, _ in q], [b for _, b in q]
                x0, y0, x1, y1 = max(0, int(min(xs)) - 1), max(0, int(min(ys)) - 1), min(im.width, int(max(xs)) + 2), min(im.height, int(max(ys)) + 2)
                if x1 <= x0 or y1 <= y0: continue
                m = Image.new("1", (x1 - x0, y1 - y0), 0); k = ImageDraw.Draw(m); k.polygon([(a - x0, b - y0) for a, b in q], fill=1)
                for r in p.interiors: k.polygon([(a - x0, b - y0) for a, b in T(r)], fill=0)
                im.paste(v, (x0, y0, x1, y1), m)
            else: d.polygon(T(p.exterior), fill=v)

    def coverage(self, b, at, size, land_only=False):
        im = Image.new("L", size, 0); self.fill(im, self.land.near(b), at); self.fill(im, self.water.near(b), at); self.fill(im, self.piers.near(b), at); return im

    def sector(self, c, r):
        """((green, shore, shade, earth), [(points, width, value)] of the roads, paths and runways) of a sector."""
        x0, z0 = X0 + c * SIZE - GUTTER, Z0 + r * SIZE - GUTTER; n0, m = PX2 * 4, 40; s = SPAN / n0; n = n0 + 2 * m      # drawn four times as fine
        at = lambda p: np.column_stack([(p[:, 0] - x0) / s + m - 0.5, (p[:, 1] - z0) / s + m - 0.5]); b = box(x0 - m * s, z0 - m * s, x0 + SPAN + m * s, z0 + SPAN + m * s)
        small = lambda im: im.crop((m, m, m + n0, m + n0)).resize((PX2, PX2), Image.BOX)
        cov = self.coverage(b, at, (n, n)); wet = np.asarray(cov) < 128
        shore = ndimage.distance_transform_edt(~wet) - ndimage.distance_transform_edt(wet); shore = np.where(shore > 0, shore - 0.5, shore + 0.5) * s
        shore = np.clip(128 + np.asarray(small(Image.fromarray(shore.astype(np.float32)))) / 0.3125, 0, 255); land = np.asarray(small(cov)) / 255
        def lay(pile): im = Image.new("L", (n, n), 0); self.fill(im, pile.near(b), at); return np.asarray(small(im)).astype(np.float32)
        near = self.lines.near(b); im = Image.new("L", (n, n), 0); d = ImageDraw.Draw(im)
        for g, (w, v) in near: d.line([tuple(p) for p in at(np.asarray(g.coords))], fill=v, width=max(2, round(w / s)), joint="curve")
        road, green, earth, hard = np.asarray(small(im)).astype(np.float32), lay(self.green), lay(self.earth), lay(self.hard)
        im = Image.new("L", (n, n), 0); self.fill(im, [(p, min(255, int(60 + h * 2.2))) for p, h in self.solid.near(b)], at); feet = small(im)
        shade = np.asarray(feet.filter(ImageFilter.GaussianBlur(2.4)))
        close = np.asarray(Image.fromarray(((np.asarray(feet) > 20) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))) / 255
        # Nobody maps the verges: what has no building, road or yard on it is lawn, or wild wood where it is dark green from orbit
        lawn = np.clip((0.30 - close) * 6, 0, 1) * (hard < 9) * (road < 50) * (green < 30) * (earth < 60)
        k = np.asarray(Image.fromarray(self.sat(x0, z0, x0 + SPAN, z0 + SPAN, 128)).filter(ImageFilter.GaussianBlur(1.2)).resize((PX2, PX2), Image.BICUBIC)).astype(np.float32) / 255
        wild = np.clip((k[..., 1] - np.maximum(k[..., 0], k[..., 2])) * 22 + 0.1, 0, 1) * np.clip((0.36 - k.mean(2)) * 9, 0, 1)
        green = np.where(green < 30, np.maximum(green, lawn * (84 + 110 * wild)), green); green = np.where(lay(self.mown) > 127, np.minimum(green, 84), green)
        planes = [np.clip(q + 0.5, 0, 255).astype(np.uint8) for q in (green * (land > 0.4), shore, shade, earth * (land > 0.4))]
        lines, cut = [], box(x0 - 12, z0 - 12, x0 + SPAN + 12, z0 + SPAN + 12)
        for g, (w, v) in near:
            q = g.simplify(0.6).intersection(cut)
            lines += [(np.asarray(l.coords), w, v) for l in getattr(q, "geoms", [q]) if l.geom_type == "LineString" and len(l.coords) > 1]
        return planes, lines


def little(t):
    """A bridge too slight to build in three dimensions: a drain under a driveway."""
    return t["highway"] == "service" or t["highway"] in PATHS


def webp(a, quality):
    f = io.BytesIO(); Image.fromarray(a).save(f, "WEBP", quality=quality, method=6); return f.getvalue()


def satellite(work, z):
    """Colour from orbit at zoom z, as a function of a rectangle in the game's frame."""
    names = [f[:-4].split("_") for f in os.listdir(f"{work}/sat") if f.startswith(f"{z}_") and f.endswith(".jpg")]
    X, Y = [int(n[1]) for n in names], [int(n[2]) for n in names]; x0, y0, n = min(X), min(Y), 2 ** z
    sheet = Image.new("RGB", ((max(X) - x0 + 1) * 256, (max(Y) - y0 + 1) * 256))
    for x, y in zip(X, Y): sheet.paste(Image.open(f"{work}/sat/{z}_{x}_{y}.jpg").convert("RGB"), ((x - x0) * 256, (y - y0) * 256))
    def at(x, z_): lat = LAT - z_ / KZ; return ((LON + x / KX + 180) / 360 * n - x0) * 256, ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - y0) * 256
    def cut(xa, za, xb, zb, w, h=None):
        h = h or w; a, b = at(xa, za), at(xb, zb)
        assert a[0] >= 0 and a[1] >= 0 and b[0] <= sheet.width and b[1] <= sheet.height, "satellite pictures do not reach that far"
        return np.asarray(sheet.transform((w, h), Image.AFFINE, ((b[0] - a[0]) / w, 0, a[0], 0, (b[1] - a[1]) / h, a[1]), Image.BICUBIC))
    return cut
