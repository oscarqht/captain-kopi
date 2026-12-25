"""Turns the downloads of fetch_island.py into the whole-island map the game loads while you fly (see docs/island-map.md).
Usage: python bake_island.py <work dir> <output dir>    (needs numpy scipy shapely pillow osmium; the output belongs in public/island)"""
import collections, hashlib, json, multiprocessing, os, shutil, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "island"))
from common import *
from airport import OURS, airports, footprints, lawns, lowered
from ground import Ground, Pile, has, WATER, satellite, webp
from decks import bridges, rise
from pack import container, sheet, squeeze, vectors
from rails import LINES, Rails, lengths
from roads import streets
from solids import buildings, outline, shipped
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

WORK, OUT = sys.argv[1], sys.argv[2]
CELL = 4                                       # sectors along the side of a far cell, which holds what is tall or large enough to be seen from a long way off
FAR = (-30720, -24580, 61440, 40960)           # the distance: 20 m to the pixel. src/data/far.webp is the same size, 4100 m further south
WIDE = (-61440, -63488, 122880, 122880)        # and the horizon, 120 m to the pixel
t0 = time.time()
def say(*a): print(f"[{time.time() - t0:5.0f}s]", *a, flush=True)


def coded(rows, scale):
    """Whole numbers, each as the step from the one before it in its column."""
    q = np.round(np.asarray(rows, float) * scale).astype(int); return np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()


def thin(rows, scale, tolerance=0.06):
    """Drops the points a straight line through the others would not miss, weighing all columns."""
    p = np.asarray(rows, float) * scale; keep, todo = {0, len(p) - 1}, [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        d = p[b, :2] - p[a, :2]; l = np.hypot(*d); f = ((p[a:b + 1, :2] - p[a, :2]) @ d / l ** 2 if l > 0 else np.linspace(0, 1, b - a + 1)).clip(0, 1)[:, None]
        e = np.abs(p[a] + (p[b] - p[a]) * f - p[a:b + 1]).max(1); k = int(e.argmax())
        if e[k] > tolerance: keep.add(a + k); todo += [(a, a + k), (a + k, b)]
    return sorted(keep)


def sector_file(job):
    c, r = job; cx, cz = X0 + (c + 0.5) * SIZE, Z0 + (r + 0.5) * SIZE
    planes, lines = GROUND.sector(c, r); body = vectors(cx, cz, NEAR[c, r], GHOST[c, r], lines, DECKS[c, r], STREETS[c, r])
    picture = webp(sheet(*planes), 74); data = container(picture, body)
    return c, r, data, len(picture), [len(NEAR[c, r]), len(GHOST[c, r]), len(lines), len(DECKS[c, r])]


def put(name, data):
    path = f"{OUT}/{name}"; os.makedirs(os.path.dirname(path), exist_ok=True); open(path, "wb").write(data)
    return [len(data), hashlib.sha1(data).hexdigest()[:8]]


# ---------------------------------------------------------------- read everything
F = features(WORK); SG = territory(F); source = json.load(open(f"{WORK}/source.json")); shapely.prepare(SG)
land = coastline(WORK, (X0 - 3000, FAR[1] - 3000, -X0 + 3000, 24000)); home = unary_union(land).intersection(SG)
base = shipped(f"{GAME}/data/buildings.bin"); V = json.load(open(f"{GAME}/data/vectors.json")); say("read", len(F["areas"]), "areas,", len(F["roads"]), "roads,", round(home.area / 1e6), "km2 of land")

# ---------------------------------------------------------------- airports. First, as they send some roads below their taxiways
AIR, (halls, tower, jewel) = airports(F, footprints(F)); F["roads"] = lowered(F["roads"], {k: v for _, f, _ in AIR for k, v in f.dives.items()}); mown, stripes = lawns(F, [f for _, f, _ in AIR])
for name, f, d in AIR: say(name + ":", len(d["stands"]), "stands,", len(f.taken), "planes,", f.log)
built = [(p, h) for _, H, h, P, l in halls for p, h in [*((q, h) for q in H), *((q, l) for q in P)]] + [(jewel, 37), (Point(tower[:2]).buffer(9, 4), tower[2])]; within = unary_union([p for p, _ in built]); shapely.prepare(within)   # src/island/airport.js builds these

# ---------------------------------------------------------------- railway and bridges
B = bridges(F, SG, V["bridges"]); R = Rails(F); need = R.heights([(b["line"], b["half"], b["layer"]) for b in B]); rise(B, need, V["bridges"])
stuck = [(round(v, 1), [round(q) for q in B[n]["line"].centroid.coords[0]]) for n, v in need.items() if not B[n]["free"] and v > 6 * min(3, max(1, B[n]["layer"]))]
runs, (tracks, piers), mouths, stops = R.runs(), R.tracks(), R.mouths(), R.stations(F); say("railway:", len(runs), "runs,", len(tracks), "tracks,", len(stops), "stations; bridges the game has that hang too low:", stuck, "; crossings left tight:", R.low)
roofs = [p for s in stops for p in s["roof"]]; gone = [n for n, (p, h, mh, k) in enumerate(base) if R.blocked(p, h, mh) or sum(q.intersection(p).area for q in roofs) > p.area * 0.6]
swap = [n for n, (p, *_) in enumerate(base) if n not in gone and not p.is_empty and within.intersects(p) and (within.contains(p.representative_point()) or within.intersection(p).area > p.area * 0.5)]   # plain blocks the game has where the terminals go
for _, f, d in AIR: d["hide"] = [n for n in swap if f.area.buffer(400).contains(base[n][0].representative_point())]

# ---------------------------------------------------------------- buildings, sorted into sectors
new, count = buildings(F, SG, base, roofs, R.blocked); count["left to the airport"] = len(new); new = [b for b in new if b[4] not in OURS and not within.contains(b[0].representative_point())]; count["left to the airport"] -= len(new); say("buildings:", dict(count))
where = lambda p: (int((p.x - X0) // SIZE), int((p.y - Z0) // SIZE)); inside = lambda p: CORE[0] < p.x < CORE[2] and CORE[1] < p.y < CORE[3]
NEAR, GHOST, DECKS, CELLS, STREETS = (collections.defaultdict(list) for _ in range(5)); solid = [(p, h) for p, h, mh, k in base if mh < 4 and not p.is_empty]
for n, (p, h, mh, k) in enumerate(base):
    if p.is_empty or n in gone or n in swap: continue
    c = p.representative_point()
    if not inside(c): q = p if p.geom_type == "Polygon" else max(flat(p), key=lambda g: g.area); GHOST[where(c)].append((outline(q) or list(q.exterior.coords)[:-1][:250], k, h, mh))
for p, h, mh, k, i in new:
    o = outline(p)
    if not o: continue
    at = where(p.representative_point())
    if k != 6: solid.append((p, h))
    if k != 6 and (h >= 24 or p.area >= 2500): CELLS[at[0] // CELL, at[1] // CELL].append((o, k, h, mh)); GHOST[at].append((o, k, h, mh))
    else: NEAR[at].append((o, k, h, mh))
for p, h in built:
    solid.append((p, h)); x0, z0, x1, z1 = p.bounds
    for c in range(int((x0 - X0) // SIZE), int((x1 - X0) // SIZE) + 1):
        for r in range(int((z0 - Z0) // SIZE), int((z1 - Z0) // SIZE) + 1): GHOST[c, r] += [(outline(q), 4, h, 0) for q in flat(p.intersection(box(X0 + c * SIZE, Z0 + r * SIZE, X0 + (c + 1) * SIZE, Z0 + (r + 1) * SIZE))) if outline(q)]
for s in stops:
    for p in s["roof"]:
        if outline(p): GHOST[where(p.representative_point())].append((outline(p), 4, s["y"] - s["g"] + 8, s["y"] - s["g"] + 6))
for b in B:
    if b["free"]: g = b["line"].simplify(0.4); DECKS[where(g.interpolate(0.5, normalized=True))].append((list(g.coords), b["half"] * 2, b["h3"]))

drives, sums = streets(F, SG, B, V["bridges"]); say("traffic:", sums)
for s in drives: s["p"] = [s["p"][i] for i in thin(s["p"], (1, 1, 2), 0.15)]; STREETS[where(LineString([q[:2] for q in s["p"]]).interpolate(0.5, normalized=True))].append(s)

# ---------------------------------------------------------------- write
if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT); sat = satellite(WORK, 13); GROUND = Ground(F, land, Pile([(q, h) for p, h in solid for q in flat(p)]), sat, [(LineString([p[:2] for p in t["p"]]), 14) for t in tracks if len(t["p"]) > 1] + [(LineString([(x, z), (x + dx * 28, z + dz * 28)]), w + 8) for x, z, _, dx, dz, w in mouths] + stripes, mown); near_home = home.buffer(60); shapely.prepare(near_home)
jobs = [(c, r) for r in range(ROWS) for c in range(COLS) if near_home.intersects(box(X0 + c * SIZE, Z0 + r * SIZE, X0 + (c + 1) * SIZE, Z0 + (r + 1) * SIZE)) or inside(Point(X0 + (c + 0.5) * SIZE, Z0 + (r + 0.5) * SIZE))]
lost = [k for D in (NEAR, GHOST, DECKS, STREETS) for k, v in D.items() if v and k not in jobs]; assert not lost, f"sectors with something in them but no land: {lost}"
index = {"v": 1, "osm": source["snapshot"], "grid": [X0, Z0, SIZE, COLS, ROWS, GUTTER], "cell": CELL, "sectors": [], "cells": [], "files": {}}; total = collections.Counter()
with multiprocessing.get_context("fork").Pool() as pool:
    for c, r, data, pic, n in pool.imap(sector_file, jobs): index["sectors"].append([c, r, *put(f"s/{c:02d}_{r:02d}.bin", data)]); total.update(pictures=pic, sectors=len(data), near=n[0], ghosts=n[1], lines=n[2], decks=n[3])
for (c, r), v in sorted(CELLS.items()): data = container(b"", vectors(X0 + (c + 0.5) * SIZE * CELL, Z0 + (r + 0.5) * SIZE * CELL, v, [], [], [])); index["cells"].append([c, r, *put(f"far/{c}_{r}.bin", data)]); total.update(cells=len(data), tall=len(v))
say(len(index["sectors"]), "sectors,", len(index["cells"]), "far cells:", dict(total))

rail = {"lines": {k: {"name": n, "cars": q, "colour": next((r["colour"] for r in runs if r["line"] == k and r["colour"]), "#748477")} for k, (n, q) in LINES.items() if any(r["line"] == k for r in runs)}, "runs": [], "tracks": [], "hide": gone}
for r in runs:
    k = thin(r["p"], (1, 1, 2)); rail["runs"].append({"line": r["line"], "loop": int(r["loop"]), "open": [int(v) for v in r["open"]], "p": coded(r["p"][k], (10, 10, 100)), "hide": [[round(v, 1) for v in h] for h in r["hide"]], "stops": [[round(v, 1), n] for v, n in r["stops"]]})
for t in tracks: k = thin(t["p"], (1, 1, 2, 0.6, 0.6, 9)); rail["tracks"].append([{"viaduct": 0, "bank": 1, "cut": 2, "grade": 3}[t["k"]], int(t["yard"]), int(t["rails"]), coded(np.asarray(t["p"])[k], (10, 10, 100, 100, 100, 1))])
rail["piers"] = coded(piers, (10, 10, 10, 10, 100, 100, 10)); rail["mouths"] = [[round(float(v), 2) for v in m] for m in mouths]
rail["stations"] = [{"name": s["name"], "lines": s["lines"], "at": [round(s[k], 1) for k in ("x", "z", "y", "g")], "dir": [round(v, 4) for v in s["dir"]], "length": s["length"], "platforms": [[round(v, 1) for v in g] for g in s["platforms"]], "roof": [coded(outline(p), 2) for p in s["roof"] if outline(p)], **({"above": 1} if s["above"] else {})} for s in stops]
index["files"]["rail.bin"] = put("rail.bin", squeeze(json.dumps(rail, separators=(",", ":"), ensure_ascii=False).encode()))

index["air"] = []                              # airports: name, middle, how far they reach from it, file size and tag
for name, f, d in AIR: x0, z0, x1, z1 = f.area.bounds; index["air"].append([name, round((x0 + x1) / 2), round((z0 + z1) / 2), round(math.dist((x0, z0), (x1, z1)) / 2), *put(f"air/{name}.bin", squeeze(json.dumps(d, separators=(",", ":")).encode()))])

# the distance: roads, green and shore, as in src/data/far.webp but for the whole region
w, h = 3072, 2048; ss = 2; s = 20 / ss; at = lambda p: np.column_stack([(p[:, 0] - FAR[0]) / s - 0.5, (p[:, 1] - FAR[1]) / s - 0.5]); b = box(FAR[0], FAR[1], FAR[0] + FAR[2], FAR[1] + FAR[3])
cov = GROUND.coverage(b, at, (w * ss, h * ss)); wet = np.asarray(cov) < 128; d = ndimage.distance_transform_edt(~wet) - ndimage.distance_transform_edt(wet); d = np.where(d > 0, d - 0.5, d + 0.5) * s
shore = np.clip(128 + np.asarray(Image.fromarray(d.astype(np.float32)).resize((w, h), Image.BOX)) / 1.25, 0, 255); im = Image.new("L", (w * ss, h * ss), 0); D = ImageDraw.Draw(im)
for i, c, t, _ in F["roads"]:
    if t["highway"] in ("motorway", "trunk", "primary", "secondary") and t.get("tunnel") != "yes": D.line([tuple(p) for p in at(c)], fill=255, width=3 if t["highway"] in ("motorway", "trunk") else 2)
road = np.asarray(im.resize((w, h), Image.BOX)); im = Image.new("L", (w * ss, h * ss), 0); Ground.fill(im, GROUND.green.items, at); green = np.where(shore > 128, np.asarray(im.resize((w, h), Image.BOX)), 0)
index["files"]["overview.webp"] = put("overview.webp", webp(np.dstack([road, green, shore]).astype(np.uint8), 86))
index["files"]["north.webp"] = put("north.webp", webp(sat(FAR[0], FAR[1], FAR[0] + FAR[2], -20480, w, 205), 82))   # the strip the game's own picture from orbit lacks
n = 1024; s = WIDE[2] / (n * 2); at = lambda p: np.column_stack([(p[:, 0] - WIDE[0]) / s - 0.5, (p[:, 1] - WIDE[1]) / s - 0.5]); im = Image.new("L", (n * 2, n * 2), 0)
Ground.fill(im, [(p, 255) for p in coastline(WORK, (WIDE[0], WIDE[1], WIDE[0] + WIDE[2], WIDE[1] + WIDE[3]))], at)
index["files"]["horizon.webp"] = put("horizon.webp", webp(np.dstack([satellite(WORK, 11)(WIDE[0], WIDE[1], WIDE[0] + WIDE[2], WIDE[1] + WIDE[3], n), np.asarray(im.resize((n, n), Image.BOX))]), 78))
index["far"], index["wide"] = FAR, WIDE

# how far out you may fly: round everything with room to turn, gulfs filled in
rim = max(flat(home.buffer(6500).buffer(-4100).simplify(150)), key=lambda p: p.area); index["range"] = [round(v) for p in list(rim.exterior.coords)[:-1] for v in p]
index["stats"] = {"buildings": len(new), "heights estimated": count["of them with an estimated height"], "stations": len(stops)}
open(f"{OUT}/LICENSE.txt", "w").write(f"""The map in this folder is a derivative database of OpenStreetMap.

Map data (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright
Made from the Geofabrik extract {os.path.basename(source['url'])} and coastlines of the same day.
This database is made available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/
Any rights in individual contents of the database are licensed under the Database Contents License: https://opendatacommons.org/licenses/dbcl/1-0/
It can be rebuilt with tools/fetch_island.py and tools/bake_island.py from https://github.com/oscarqht/captain-kopi.

north.webp and the colours of horizon.webp: Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH
(Contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Cropped and compressed.
""")
json.dump(index, open(f"{OUT}/index.json", "w"), separators=(",", ":"))
size = sum(os.path.getsize(os.path.join(p, f)) for p, _, fs in os.walk(OUT) for f in fs); say("wrote", round(size / 1e6, 1), "MB;", {k: v[0] for k, v in index["files"].items()}, "index", os.path.getsize(f"{OUT}/index.json"))
