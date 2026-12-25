"""Buildings, tanks and pools: which ones, how tall, and whether the game has them already."""
import collections
from common import *

POOL = 6                                       # a kind of its own: water at ground level, no walls. 0 to 5 are the kinds of src/city.js
LOW = ("house", "detached", "terrace", "semidetached_house", "bungalow", "semi", "villa")
HOME = ("apartments", "residential", "dormitory")
SHED = ("warehouse", "industrial", "hangar", "storage_tank", "data_center", "manufacture")
SMALL = ("roof", "shed", "garage", "garages", "kiosk", "hut", "service", "substation", "toilets", "guardhouse", "carport")


def chance(i, salt=0):
    """0 to 1, always the same for the same thing in the map."""
    v = (int(i) * 2654435761 + salt * 40503) & 0xFFFFFFFF; v ^= v >> 15; v = (v * 2246822519) & 0xFFFFFFFF; v ^= v >> 13
    return v / 2 ** 32


def shipped(path):
    """The buildings the game carries in src/data/buildings.bin: (polygon, height, how high it starts, kind)."""
    d, o, out = open(path, "rb").read(), 4, []
    for _ in range(struct.unpack_from("<I", d)[0]):
        n, kind, h, mh = struct.unpack_from("<BBHH", d, o); o += 6
        p = Polygon(np.frombuffer(d, "<i2", n * 2, o).reshape(-1, 2) / 2); o += n * 4
        out.append((p if p.is_valid else p.buffer(0), h / 10, mh / 10, kind))
    return out


def guess(t, a, i):
    """A height for a building nobody has measured, by what it is and how large. As in bake_map.py."""
    b, k = t.get("building", "yes"), chance(i); between = lambda lo, hi: lo + (hi - lo) * k
    if b in SMALL: return 4.5
    if b in LOW: return between(7, 11)
    if b in HOME: return between(30, 48) if a > 350 else 12
    if b in SHED: return between(9, 15)
    if b == "train_station": return 6.5
    if b in ("terminal",): return 20
    if a < 90: return 5
    if a < 420: return between(9, 14)
    return between(10, 24) if a < 1500 else between(12, 22)


def classify(t, h, a, works, i):
    b = t.get("building") or t.get("building:part") or "yes"
    if b in LOW: return 3
    if b in SHED or works and b not in ("office", "hotel", *HOME) and h < 32 and a > 500: return 5
    if b in HOME: return 1 if h > 18 else 3
    if b == "hotel": return 2 if h > 25 else 4
    if b in ("office", "commercial") and h > 35: return 0
    if h > 60: return (0, 2, 2)[int(chance(i, 1) * 3)]
    if h > 26: return (1, 2, 2, 0)[int(chance(i, 1) * 4)]
    if b in SMALL: return 4
    return 3 if a < 420 and h < 17 else 4


def outline(p):
    """One ring in whole half metres, wound like the game's own data. Courtyards are cut open with a hairline slit."""
    s = p.simplify(0.6 if p.area > 200 else 0.4)
    if s.geom_type != "Polygon" or len(s.exterior.coords) < 4: s = p
    c = list(s.exterior.coords)[:-1]
    if s.exterior.is_ccw: c = c[::-1]
    for hole in s.interiors:
        r = list(hole.coords)[:-1]
        if Polygon(r).area < 60: continue
        if not hole.is_ccw: r = r[::-1]
        _, i, j = min((math.dist(u, v), i, j) for i, u in enumerate(c) for j, v in enumerate(r)); c = c[:i + 1] + r[j:] + r[:j + 1] + c[i:]
    c = [(round(x * 2) / 2, round(z * 2) / 2) for x, z in c]
    c = [q for k, q in enumerate(c) if q != c[k - 1]]
    return c if 3 <= len(c) <= 250 else None


def buildings(F, SG, base, stations, blocked):
    """[(polygon, height, start, kind, id)] of everything in Singapore the game does not have, and counts of what was done.
    stations: footprints of the stations rails.py builds. blocked(polygon, height, start): would trains run through it?"""
    shapely.prepare(SG); say = collections.Counter()
    works = shapely.STRtree(W := [p for _, g, t in F["areas"] if t.get("landuse") in ("industrial", "port") for p in flat(g)])
    raw = []
    for (typ, i), g, t in F["areas"]:
        b, part = t.get("building"), t.get("building:part"); tank = t.get("man_made") in ("storage_tank", "gasometer", "silo")
        pool = t.get("leisure") == "swimming_pool"; hall = t.get("aeroway") in ("terminal", "hangar") and not b
        if not (b or part or tank or pool or hall) or b in ("no", "bridge", "ruins") or part == "no": continue
        if t.get("location") in ("underground", "indoor") or str(t.get("layer", "")).startswith("-") or not SG.contains(g.representative_point()): continue
        if hall: t = {**t, "building": t["aeroway"]}
        for p in flat(g):
            if p.area < (60 if b == "roof" else 26 if pool else 14): continue
            levels = number(t.get("building:levels"))
            h = number(t.get("height")) or (levels * (3.0 if b in HOME else 3.8) + 2 if levels else 0); mh = number(t.get("min_height")) or number(t.get("building:min_level")) * 3.6
            known = h > 0
            if tank: d = math.sqrt(p.area * 4 / math.pi); h = h or min(20, max(4, d * 0.42)); kind = 5
            elif pool: h, mh, kind, known = 0.4, 0, POOL, True
            else: kind = None
            raw.append([p, h, mh, kind, t, i, bool(part) and not b, known])
    say["mapped"] = len(raw)
    # An outline whose parts are mapped gives way to them
    P = [r for r in raw if r[6]]; parts = shapely.STRtree([r[0].representative_point() for r in P]); out = []
    mine = shapely.STRtree([b[0] for b in base]); st = shapely.STRtree(stations) if stations else None
    for p, h, mh, kind, t, i, part, known in raw:
        a = p.area; c = p.representative_point()
        if st is not None and kind is None and sum(stations[j].intersection(p).area for j in st.query(p)) > a * 0.5: say["left to the railway"] += 1; continue
        if not part and kind is None:
            k = [P[j] for j in parts.query(p, "contains")]
            if sum(q[0].area for q in k if q[2] < 3) > a * 0.45: say["outlines replaced by their parts"] += 1; continue
            if k and not h: h = min(20, min([q[1] for q in k if q[1] > 0] or [12]))
        if kind != POOL:
            h = h or guess(t, a, i)
            if part and not known: h = max(h, mh + 6)
            if h > 300: h = 60
            if h - mh < 1: continue
            if kind is None: kind = classify(t, h, a, len(works.query(c, "within")) > 0, i)
        if kind != POOL and blocked(p, h, mh): say["on the tracks"] += 1; continue                          # stations still being built, mostly
        if sum(base[j][0].intersection(p).area for j in mine.query(p)) > a * 0.35: say["in the game already"] += 1; continue
        x, z = c.x, c.y
        if CORE[0] < x < CORE[2] and CORE[1] < z < CORE[3]: say["inside the detailed middle"] += 1; continue   # left as it was dressed by hand
        out.append((p, h, mh, kind, i)); say["of them with an estimated height"] += not known
    # The same block is often mapped twice, and a part that starts in mid-air with nothing under it is a slip
    tree, dead = shapely.STRtree([b[0] for b in out]), set()
    for i, (p, h, mh, kind, _) in enumerate(out):
        if i in dead: continue
        for j in tree.query(p):
            if j <= i or j in dead or abs(out[j][2] - mh) > 1: continue
            q = out[j][0]
            if p.intersection(q).area > 0.8 * max(p.area, q.area):
                if h >= out[j][1]: dead.add(j)
                else: dead.add(i); break
    for i, (p, h, mh, kind, k) in enumerate(out):
        if mh >= 4 and i not in dead and not any(j != i and j not in dead and out[j][2] < mh and out[j][1] >= mh - 3 and out[j][0].intersects(p) for j in tree.query(p)):
            if h - mh < 12: dead.add(i)
            else: out[i] = (p, h, 0, kind, k)
    say["doubles and strays dropped"] = len(dead); out = [b for i, b in enumerate(out) if i not in dead]
    say["kept"] = len(out); return out, say
