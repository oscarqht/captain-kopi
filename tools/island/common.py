"""Shared by the island bake: the map frame, the raw features and how they are read. See docs/island-map.md."""
import json, math, os, pickle, re, struct, sys
import numpy as np
import shapely
from shapely import wkb
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

# The same frame as the rest of the game (src/world.js, tools/bake_map.py): metres, x east, z south, origin beside Marina Bay.
LAT, LON = 1.2835, 103.8585
KX, KZ = 111319.5 * math.cos(math.radians(LAT)), 110574
CORE = (-5120, -3840, 5120, 3840)              # the hand-dressed middle, already in the game
X0, Z0, SIZE, COLS, ROWS = -30720, -21760, 2560, 24, 17   # the sectors; CORE is exactly 4 by 3 of them
GUTTER = 40                                    # how far a sector's picture reaches past its edges, so neighbours filter alike
GAME = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src"))
HILLS = json.loads("[" + re.search(r"const HILLS = \[(.*?)\n\];", open(f"{GAME}/world.js").read(), re.S).group(1).strip().rstrip(",") + "]")


def project(lonlat):
    a = np.asarray(lonlat, float)
    return np.column_stack([(a[:, 0] - LON) * KX, -(a[:, 1] - LAT) * KZ])


def ground(x, z):
    """groundHeight() of src/world.js, for arrays."""
    x, z = np.asarray(x, float), np.asarray(z, float); y = np.zeros(np.broadcast(x, z).shape)
    for cx, cz, rx, rz, h in HILLS:
        d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2
        y = y + np.where(d < 1, h * (1 - d) ** 2, 0)
    return y


def flat(g):
    """The polygons in any geometry."""
    if g is None or g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    return [p for q in getattr(g, "geoms", []) for p in flat(q)]


def number(s):
    m = re.match(r"\s*([\d.]+)", str(s or ""))
    try: return float(m.group(1)) if m else 0.0
    except ValueError: return 0.0


def layer(t):
    try: return int(float(str(t.get("layer", "0")).split(";")[0]))
    except ValueError: return 0


POLY_KEYS = ("building", "building:part", "natural", "landuse", "leisure", "waterway", "aeroway", "man_made", "amenity", "railway", "public_transport", "highway", "area:highway")


def features(work):
    """Everything of use in region.osm.pbf, in the game's frame: areas, roads, rails, rail relations and stops, traffic lights and marks at airports. Kept beside the download."""
    src, keep = f"{work}/region.osm.pbf", f"{work}/features.pkl"
    if os.path.exists(keep) and os.path.getmtime(keep) > os.path.getmtime(src):
        F = pickle.load(open(keep, "rb"))
        if "signals" in F: return F                                                 # else it was kept by an older version of this file
    import osmium
    F = {"areas": [], "roads": [], "lines": [], "routes": [], "stops": {}, "edge": [], "signals": set(), "aero": []}
    fab, KF = osmium.geom.WKBFactory(), osmium.filter.KeyFilter
    edge = set()
    for o in osmium.FileProcessor(src, osmium.osm.RELATION):
        t = o.tags
        if o.id == 536780: edge = {m.ref for m in o.members if m.type == "w"}   # the boundary of Singapore
        if t.get("type") == "route" and t.get("route") in ("subway", "light_rail", "monorail"):
            F["routes"].append({"id": o.id, "tags": dict(t), "ways": [m.ref for m in o.members if m.type == "w"], "nodes": [m.ref for m in o.members if m.type == "n"]})
    stops = {n for r in F["routes"] for n in r["nodes"]}
    for o in osmium.FileProcessor(src, osmium.osm.NODE):
        here = lambda: tuple(project([(o.location.lon, o.location.lat)])[0])
        if o.id in stops: F["stops"][o.id] = (here(), dict(o.tags))
        if o.tags.get("highway") == "traffic_signals": F["signals"].add(o.id)
        if "aeroway" in o.tags: F["aero"].append((o.id, here(), dict(o.tags)))
    keys = KF(*POLY_KEYS, "boundary")
    for o in osmium.FileProcessor(src).with_areas(KF(*POLY_KEYS)):
        if o.is_area():
            t = dict(o.tags)
            if not any(k in t for k in POLY_KEYS): continue
            try: g = wkb.loads(fab.create_multipolygon(o), hex=True)
            except RuntimeError: continue                                       # a ring that does not close
            g = shapely.transform(g, project)
            if not g.is_valid: g = shapely.make_valid(g)
            F["areas"].append((("w" if o.from_way() else "r", o.orig_id()), g, t))
        elif o.is_way():
            t = o.tags; road, line = "highway" in t, "railway" in t or "aeroway" in t or "man_made" in t or "waterway" in t
            if not (road or line or o.id in edge): continue
            c = [(n.lon, n.lat) for n in o.nodes if n.location.valid()]
            if len(c) < 2: continue
            item = (o.id, project(c), dict(t), [n.ref for n in o.nodes if n.location.valid()])
            if o.id in edge: F["edge"].append(item[1])
            if road: F["roads"].append(item)
            if line: F["lines"].append(item)
    pickle.dump(F, open(keep, "wb"), protocol=5)
    return F


def territory(F):
    """Singapore's boundary, sea included, without distant Pedra Branca."""
    faces = [p for p in polygonize(unary_union([LineString(c) for c in F["edge"]])) if p.contains(Point(project([(103.82, 1.36)])[0]))]
    assert len(faces) == 1, "The boundary of Singapore does not close"
    return faces[0]


def coastline(work, frame):
    """Land inside a box (x0, z0, x1, z1), from coastlines alone: OpenStreetMap draws them with the land on their left."""
    lines = [project([(p["lon"], p["lat"]) for p in e["geometry"] if p]) for e in json.load(open(f"{work}/coast.json"))["elements"]]
    b = box(*frame)
    clipped = [g for c in lines if len(c) > 1 for g in [LineString(c).intersection(b)] if not g.is_empty]
    faces = list(polygonize(unary_union(clipped + [b.exterior]))); tree = shapely.STRtree(faces)
    mid, left = [], []
    for c in lines:
        a, d = c[:-1], np.diff(c, axis=0); l = np.hypot(d[:, 0], d[:, 1]); ok = l > 4
        mid.append((a + d / 2)[ok]); left.append(np.column_stack([d[:, 1], -d[:, 0]])[ok] / l[ok, None])
    mid, left = np.concatenate(mid), np.concatenate(left); vote = np.zeros(len(faces))
    for side in (1, -1):
        i, f = tree.query(shapely.points(mid + left * side * 1.0), predicate="within"); np.add.at(vote, f, side)
    return [p for p, v in zip(faces, vote) if v > 0]
