"""Road bridges and flyovers, as src/city.js builds them: a line, a width and how high each end and the middle stand."""
import collections
from common import *
from ground import WIDTH, little, road_width, under
from roads import deck

STOREY = 6                                     # metres of height for each layer in the map
STEEP = 0.35                                   # slope no ramp goes over, unless the railway below needs the room


def bridges(F, SG, shipped):
    """[{line, half, layer, ends, free}] of every road bridge in Singapore. free: not built by the game already."""
    old = shapely.STRtree([LineString(np.reshape(b["p"], (-1, 2))) for b in shipped]); out = []
    for i, c, t, n in F["roads"]:
        if t.get("bridge", "no") == "no" or t["highway"] not in WIDTH or little(t) or layer(t) < 0 or under(t): continue
        g = LineString(c)
        if g.length < 6 or not SG.contains(g.interpolate(0.5, normalized=True)): continue
        m = [g.interpolate(f, normalized=True) for f in (0.2, 0.5, 0.8)]; near = old.query_nearest(m[1], max_distance=3)
        there = any(all(old.geometries[j].distance(p) < 3 for p in m) for j in np.atleast_1d(near).ravel())
        out.append({"id": i, "line": g, "half": road_width(t) / 2, "layer": layer(t), "ends": (n[0], n[-1]), "free": not there})
    return out


def rise(B, need, shipped):
    """Sets h = [start, middle, end], in metres above ground. need: {number in B: how high it has to be to clear the railway}. Bridges that follow on from one another meet at one height, and those that follow on from one the game has already meet it where that one ends."""
    top, at = [], collections.defaultdict(list)
    for b in B:
        for e in b["ends"]: at[e].append(b)
    for n, b in enumerate(B):
        h = STOREY * min(3, max(1, b["layer"])); alone = all(len(at[e]) < 2 for e in b["ends"])
        if alone: h = min(h, 0.055 * b["line"].length + 0.6)          # a hop over a canal is no flyover
        b["h"] = max(h, need.get(n, 0))
    H = {e: 0.0 if len(l) < 2 else sum(q["h"] for q in l) / len(l) for e, l in at.items()}; todo = True; held = {}
    old = [{**b, "g": LineString(np.reshape(b["p"], (-1, 2)))} for b in shipped]
    for b in B:
        if not b["free"] and any(q["free"] for e in b["ends"] for q in at[e]):
            h = deck(b, old)
            for e, s in zip(b["ends"], (0, b["line"].length)): held[e] = max(0.0, h(s) - 0.35)
    H.update(held)
    while todo:                                                       # a flyover often ends in a short piece: then the way down starts further back
        todo = False
        for n, b in enumerate(B):
            if not b["free"]: continue
            room = STEEP * min(70, b["line"].length * 0.48) / 1.5; h = max(min(b["h"], *(H[e] + room for e in b["ends"])), need.get(n, 0))   # 70 and 0.48: how long a ramp is, as in src/city.js; 1.5: how much steeper it is halfway than on the whole
            if h < b["h"] - 0.05: b["h"] = h; todo = True
            for e in b["ends"]:
                if e not in held and H[e] > h + room + 0.05: H[e] = h + room; todo = True
    for b in B: b["h3"] = [H[b["ends"][0]], b["h"], H[b["ends"][1]]]
    return B
