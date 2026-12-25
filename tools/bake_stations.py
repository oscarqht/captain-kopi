"""Where every MRT and LRT station is and the way each line takes, tunnels included, for the names over the flight and its map (see docs/island-map.md).
Usage: python bake_stations.py <work dir> <output file>    (after fetch_island.py, with what bake_island.py needs; the output belongs in src/data/stations.json)"""
import collections, json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "island"))
from common import *
from rails import LINES, kind, plain
from shapely.ops import linemerge

NEAR = 60                                      # metres within which two tracks are one line on the map
ORDER = ("NSL", "EWL", "NEL", "CCL", "DTL", "TEL", "BPLRT", "SKLRT", "PGLRT")   # by age, the MRT first
assert set(ORDER) == set(LINES)
F = features(sys.argv[1]); routes = [r for r in F["routes"] if r["tags"].get("ref") in LINES]
ways = {i: (c, t, n) for i, c, t, n in F["lines"] if t.get("railway") in ("subway", "light_rail", "monorail")}
outside = {k for _, t, n in ways.values() if kind(t) not in ("tunnel", "inside") for k in n}

# stations: one for each name, where its trains stop. If some of them do so in the open, there, as that is the station one sees
stops = collections.defaultdict(lambda: collections.defaultdict(dict))
for r in routes:
    for n in r["nodes"]: p, t = F["stops"][n]; stops[plain(t)][r["tags"]["ref"]][n] = p
stations = []
for name, lines in sorted(stops.items()):
    seen = [[p for n, p in v.items() if n in outside] for v in lines.values()]; at = [np.mean(v, axis=0) for v in (seen if any(seen) else [list(v.values()) for v in lines.values()]) if len(v)]
    x, z = np.mean(at, axis=0); stations.append([name, " ".join(k for k in ORDER if k in lines), round(x), round(z)])

# lines: the longest route of each, then what the others add to it
out = {}
for k in ORDER:
    mine = sorted((r for r in routes if r["tags"]["ref"] == k), key=lambda r: (-len(r["nodes"]), r["id"])); had, path = LineString(), []
    for r in mine:
        g = unary_union([LineString(ways[w][0]) for w in r["ways"] if w in ways]).difference(had.buffer(NEAR)); g = linemerge(g) if g.geom_type != "LineString" else g; new = []
        for q in getattr(g, "geoms", [g]):
            if q.length < NEAR * 5: continue
            c = list(q.simplify(8).coords); ends = [] if had.is_empty else [had.interpolate(had.project(Point(p))) for p in (c[0], c[-1])]
            for p, i in zip(ends, (0, len(c) + 1)):                                  # a branch starts on the line it leaves
                if p.distance(Point(c[0] if i == 0 else c[-1])) < NEAR * 2: c.insert(i, p.coords[0])
            path.append([round(v) for p in c for v in p]); new.append(q)
        had = unary_union([had, *new])
    out[k] = {"name": LINES[k][0], "colour": next(r["tags"]["colour"] for r in mine if "colour" in r["tags"]).lower(), "path": path}

text = json.dumps({"osm": json.load(open(f"{sys.argv[1]}/source.json"))["snapshot"], "lines": out, "stations": stations}, separators=(",", ":"), ensure_ascii=False)
open(sys.argv[2], "w").write(text.replace(',"stations":[[', ',\n"stations":[\n[').replace('],["', '],\n["').replace('},"', '},\n"') + "\n")
print(len(stations), "stations;", {k: [len(v["path"]), sum(len(p) // 2 for p in v["path"]), f"{sum(LineString(np.reshape(p, (-1, 2))).length for p in v['path']) / 1000:.1f} km"] for k, v in out.items()}, os.path.getsize(sys.argv[2]), "bytes")
