"""The MRT and LRT where they can be seen: tracks, viaducts, stations, tunnel mouths and the way trains take through them.
Nothing is invented: a track is drawn only where OpenStreetMap has one in the open. Heights are worked out, because the map has none."""
import collections, heapq
from common import *
from ground import WIDTH, road_width, under
from scipy.spatial import cKDTree

LINES = {"NSL": ("North South Line", 6), "EWL": ("East West Line", 6), "BPLRT": ("Bukit Panjang LRT", 2), "SKLRT": ("Sengkang LRT", 2), "PGLRT": ("Punggol LRT", 2),
         "NEL": ("North East Line", 6), "CCL": ("Circle Line", 3), "DTL": ("Downtown Line", 3), "TEL": ("Thomson-East Coast Line", 4)}   # and how many cars run together
STEP = 20                                      # metres between the points heights are worked out at
VIADUCT, BANK, GRADE = 10.0, 5.0, 0.6          # rail above ground: on a viaduct, on an embankment, on the level
SLOPE, STEEP = 0.036, 0.05                     # the most the lines climb, and sidings and depot links
DECK = 6                                       # a road bridge stands this high for every layer, as in src/city.js
LONG = 700                                     # a tunnel longer than this ends the run; a shorter one is only hidden


def kind(t):
    if under(t): return "tunnel" if t.get("location") == "underground" or t.get("tunnel") in ("yes", "culvert") and layer(t) <= 0 else "inside"   # inside: through a depot or some other building
    if t.get("bridge", "no") != "no": return "viaduct"
    if t.get("embankment") == "yes": return "bank"
    if t.get("cutting") == "yes" or layer(t) < 0: return "cut"
    return "viaduct" if layer(t) > 0 else "grade"


def plain(t): return (t.get("name:en") or t.get("name", "")).split(" - ")[0]


def lengths(p): return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.asarray(p)[:, :2], axis=0).T))])


class Rails:
    def __init__(self, F):
        self.F = F; self.routes = [r for r in F["routes"] if r["tags"].get("ref") in LINES]
        ways = {i: (c, t, n) for i, c, t, n in F["lines"] if t.get("railway") in ("subway", "light_rail", "monorail")}
        at = collections.defaultdict(set)
        for i, (_, _, n) in ways.items():
            for k in n: at[k].add(i)
        # whatever the routes run on, and the sidings and depots joined to that. Sentosa's monorail and the airport's Skytrain are not part of it
        seen = {w for r in self.routes for w in r["ways"] if w in ways}; todo = list(seen); self.main = set(seen)
        while todo:
            for k in ways[todo.pop()][2]:
                for j in at[k] - seen: seen.add(j); todo.append(j)
        self.ways, self.pos, self.near, self.way = {}, {}, collections.defaultdict(list), {}
        for i in sorted(seen):
            c, t, n = ways[i]
            if t.get("service") == "disused": continue
            ids = [n[0]]; self.pos[n[0]] = tuple(c[0])
            for a, b, p, q in zip(n, n[1:], c, c[1:]):               # more points on long straights
                l = math.dist(p, q); m = max(1, math.ceil(l / STEP)); last = a
                for k in range(1, m + 1):
                    key = b if k == m else (i, a, b, k); self.pos[key] = tuple(np.asarray(p) + (np.asarray(q) - p) * k / m)
                    self.near[last].append((key, l / m)); self.near[key].append((last, l / m)); last = key; ids.append(key)
            self.ways[i] = (ids, t, kind(t)); 
            for k in ids: self.way.setdefault(k, []).append(i)

    def cones(self, seeds, slope, on, sign):
        """Dijkstra from heights that are given: the highest (sign 1, falling away from the seeds) or lowest (sign -1, rising) that a track of this slope can have at every node of `on`."""
        y = dict(seeds); q = [(-sign * v, n, k) for n, (k, v) in enumerate(seeds.items())]; heapq.heapify(q); n = len(q); done = set()
        while q:
            _, _, k = heapq.heappop(q)
            if k in done: continue
            done.add(k)
            for m, d in self.near[k]:
                w = y[k] - sign * slope * d
                if m in on and m not in done and (m not in y or sign * (w - y[m]) > 1e-6): y[m] = w; n += 1; heapq.heappush(q, (-sign * w, n, m))
        return y

    def nearest(self, seeds, on):
        """{node: (metres by rail to the nearest seed, its height)}"""
        q = [(0.0, n, k, v) for n, (k, v) in enumerate(seeds.items())]; heapq.heapify(q); n = len(q); best = {}
        while q:
            d, _, k, v = heapq.heappop(q)
            if k in best: continue
            best[k] = (d, v)
            for m, l in self.near[k]:
                if m in on and m not in best: n += 1; heapq.heappush(q, (d + l, n, m, v))
        return best

    def round_off(self, y, on, fixed):
        """Averages with the points beside it, to take the corners out of the ramps."""
        for _ in range(14):
            new = dict(y)
            for k in on:
                N = [(y[m], 1 / max(d, 1)) for m, d in self.near[k] if m in y]
                if k not in fixed and N: new[k] = y[k] * 0.5 + 0.5 * sum(v * w for v, w in N) / sum(w for _, w in N)
            y = new
        return y

    def heights(self, bridges):
        """bridges: road bridges as (line, half width, layer). Returns how high each has to stand to clear the trains.
        The lines the trains run on come first; sidings and depot links then find their way between those and the ground."""
        tree = shapely.STRtree([b[0].buffer(b[1] + 1.8) for b in bridges]); K = list(self.pos); P = np.array([self.pos[k] for k in K]); G = dict(zip(K, ground(P[:, 0], P[:, 1])))
        main = {k for w in self.main if w in self.ways for k in self.ways[w][0]}; side = set(K) - main; mine = {k: [w for w in self.way[k] if k in side or w in self.main] for k in K}
        kinds = {k: {self.ways[w][2] for w in mine[k]} for k in K}; lay = {k: max(layer(self.ways[w][1]) for w in mine[k]) for k in K}
        want, fixed, under_line = {}, {}, {}                                         # under_line: the most a siding may stand where a line passes over it
        for k in K:
            if kinds[k] & {"tunnel", "cut", "grade"}: fixed[k] = G[k] + GRADE                # and so is a tunnel mouth
            want[k] = G[k] + (BANK if kinds[k] == {"bank"} else VIADUCT)
        hit = collections.defaultdict(list)
        for n, j in zip(*tree.query(shapely.points(P))): hit[K[n]].append(j)
        for k, js in hit.items():
            for j in js:
                b = bridges[j]
                if k not in fixed and (b[2] < lay[k] or b[2] == lay[k] and any(LineString([self.pos[k], self.pos[m]]).crosses(b[0]) for m, _ in self.near[k])): want[k] = max(want[k], G[k] + DECK * min(3, b[2]) + 6.6)

        def solve():
            y = self.cones({k: want[k] for k in main}, SLOPE, main, 1)                       # lift the low parts beside a high one, then come down to the ground where it must
            low = self.cones({k: v for k, v in fixed.items() if k in main}, SLOPE, main, -1)
            y = self.round_off({k: fixed.get(k, min(v, low.get(k, v))) for k, v in y.items()}, main, fixed)
            up = self.cones({k: want[k] for k in side}, STEEP, side, 1); down = {**{b: max(G[b] + GRADE, y[a] - 7.0) for b, a in under_line.items()}, **{k: v for k, v in fixed.items() if k in side}}
            low, least, most = self.cones(down, STEEP, side, -1), self.cones(y, STEEP, side, 1), self.cones(y, STEEP, side, -1); g, m = self.nearest(down, side), self.nearest(y, side)
            for k in side:
                v = min(max(up[k], least.get(k, -99)), most.get(k, 999))
                if k in low and v > low[k]:
                    v = low[k]
                    if k in m and least[k] > v: (a, p), (b, q) = g[k], m[k]; v = (p * b + q * a) / ((a + b) or 1)   # too short a link for that: straight from one to the other
                y[k] = fixed.get(k, v)
            return self.round_off(y, side, fixed)

        # rail over rail, crossing or one above the other all along
        vis = [(i, LineString([self.pos[k] for k in w[0]])) for i, w in self.ways.items() if w[2] not in ("tunnel", "inside")]; rt = shapely.STRtree([g for _, g in vis]); over = []
        close = lambda i, p: min(self.ways[i][0], key=lambda k: math.dist(self.pos[k], (p.x, p.y)))
        def far(a, b, reach=230):                                                    # by rail: two tracks that part here cannot be a whole storey apart
            q, seen = [(0, 0, a)], set()
            while q:
                d, _, k = heapq.heappop(q)
                if k == b: return False
                if k in seen: continue
                seen.add(k)
                for n, (m, l) in enumerate(self.near[k]):
                    if d + l < reach and m not in seen: heapq.heappush(q, (d + l, len(seen) * 8 + n, m))
            return True
        stack = collections.Counter()
        for a, (i, g) in enumerate(vis):
            for b in rt.query(g, "crosses"):
                j, h = vis[b]
                if layer(self.ways[i][1]) <= layer(self.ways[j][1]): continue
                x = g.intersection(h)
                for p in getattr(x, "geoms", [x]):
                    p = p.representative_point(); u, v = close(i, p), close(j, p)
                    if far(u, v): over.append((u, v))
            stack.update((i, vis[b][0]) for k in self.ways[i][0] for b in rt.query(Point(self.pos[k]), "dwithin", 3.0) if layer(self.ways[i][1]) > layer(self.ways[vis[b][0]][1]))   # two tracks cannot be this close side by side
        line = dict(vis); stack = set(stack) | {(n, j) for (i, j), c in stack.items() if c > 2 and i in self.main and j in self.main for k in (self.ways[i][0][0], self.ways[i][0][-1]) for n in self.way[k] if n in line and layer(self.ways[n][1]) == layer(self.ways[i][1])}   # and the next stretch of a line goes with them
        for i, j in sorted(stack):
            for k in self.ways[i][0]:
                p = Point(self.pos[k]); v = close(j, p)
                if line[j].distance(p) < 6 and (k, v) not in over and far(k, v): over.append((k, v))
        y = solve(); flat0 = dict(y)
        for turn in range(6):
            for a, b in over:                                                        # what is on a line stays, what is not gives way
                if a in main and b in side:
                    if b not in fixed and (b not in under_line or y[a] < y[under_line[b]]): under_line[b] = a
                elif a not in fixed: want[a] = max(want[a], (flat0 if a in main else y)[b] + 7.0) + (max(0, y[b] + 6.0 - y[a]) if turn else 0)
            y = solve()
            if turn and all(y[a] >= y[b] + 5.6 for a, b in over): break
        self.y, self.g = y, G; need = {}
        for k, js in hit.items():
            if kinds[k] <= {"tunnel", "inside"}: continue
            for j in js:
                if bridges[j][2] > lay[k]: need[j] = max(need.get(j, 0), y[k] - G[k] + 6.2)
        self.low = [(round(float(y[a] - y[b]), 1), self.way[a], self.way[b], [round(float(v)) for v in self.pos[a]]) for a, b in over if y[a] < y[b] + 5.6]
        return need

    # ------------------------------------------------------------ what trains run on
    def runs(self):
        """[{line, to, loop, p: [[x, z, y]], hide: [[from, to]], stops: [[at, name]], open: [start, end]}]: every stretch in the open, in the direction of travel."""
        out = []
        for r in self.routes:
            chain, kinds, last = [], [], None
            ways = [w for w in r["ways"] if w in self.ways]
            for n, w in enumerate(ways):
                ids = self.ways[w][0]
                if last is None: nxt = self.ways[ways[n + 1]][0] if n + 1 < len(ways) else ids; flip = ids[-1] not in (nxt[0], nxt[-1]) and ids[0] in (nxt[0], nxt[-1])
                else:
                    flip = ids[-1] == last
                    if not flip and ids[0] != last: raise SystemExit(f"{r['tags'].get('name')} has a gap before way {w}")
                ids = ids[::-1] if flip else ids; hidden = self.ways[w][2] in ("tunnel", "inside"); last = ids[-1]
                chain += ids if not chain else ids[1:]; kinds += [hidden] * (len(ids) - 1)
            if all(kinds): continue
            P = np.array([[*self.pos[k], self.y[k]] for k in chain]); s = lengths(P); loop = chain[0] == chain[-1]
            stops = []
            for n in r["nodes"]:
                if n not in self.F["stops"]: continue
                p, t = self.F["stops"][n]; i = chain.index(n) if n in chain else int(np.argmin(np.hypot(P[:, 0] - p[0], P[:, 1] - p[1])))
                if math.dist(P[i, :2], p) < 25 and (not stops or stops[-1][0] < s[i]): stops.append([float(s[i]), plain(t)])
            # cut at long tunnels
            spans, i = [], 0
            while i < len(kinds):
                j = i
                while j < len(kinds) and kinds[j] == kinds[i]: j += 1
                spans.append([kinds[i], i, j]); i = j
            part = []
            def close_run():
                if not part: return
                a, b = part[0][1], part[-1][2]; s0 = s[a]; q = P[a:b + 1]
                out.append({"line": r["tags"]["ref"], "name": r["tags"].get("name", ""), "loop": bool(loop and a == 0 and b == len(chain) - 1), "p": q, "hide": [[s[u] - s0, s[v] - s0] for h, u, v in part if h],
                            "stops": [[v - s0, n] for v, n in stops if s0 - 1 <= v <= s[b] + 1], "open": [a == 0, b == len(chain) - 1], "colour": r["tags"].get("colour", "")}); part.clear()
            for sp in spans:
                if sp[0] and (not part or s[sp[2]] - s[sp[1]] > LONG or sp is spans[-1]): close_run()
                else: part.append(sp)
            close_run()
        return out

    # ------------------------------------------------------------ what is built
    def tracks(self):
        """Every track in the open: {p: [[x, z, y, left, right, walls]], k: kind}. left and right are the deck's half widths: it meets its neighbour halfway and has a wall only where it ends."""
        W = [(i, w) for i, w in self.ways.items() if w[2] not in ("tunnel", "inside")]; pts, tan, own = [], [], []
        for n, (i, (ids, t, k)) in enumerate(W):
            p = np.array([self.pos[a] for a in ids]); d = np.gradient(p, axis=0) if len(p) > 1 else np.zeros_like(p); d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
            pts.append(p); tan.append(d); own.append(np.full(len(p), n))
        P, D, O = np.concatenate(pts), np.concatenate(tan), np.concatenate(own); Y = np.array([self.y[a] for _, (ids, _, _) in W for a in ids]); up = Y - np.array([self.g[a] for _, (ids, _, _) in W for a in ids]) > 2.2
        idle = np.array([w[1].get("service") == "crossover" for _, w in W])[O]
        tree = cKDTree(P); out, piers, j = [], [], 0
        for n, (i, (ids, t, k)) in enumerate(W):
            row, run = [], 9.0
            for a in range(len(ids)):
                p, d, y = P[j], D[j], Y[j]; sides = [None, None]; beside = []
                if up[j] and not idle[j]:
                    q = np.array([m for m in tree.query_ball_point(p, 24) if O[m] != n and up[m] and not idle[m] and abs(Y[m] - y) < 1.4 and abs(D[m] @ d) > 0.94], int)
                    if len(q):
                        r = P[q] - p; along, across = r @ d, r @ np.array([-d[1], d[0]])       # across: + is to the right of travel
                        for m, u, v in zip(q, along, across):
                            if abs(u) < 11 and abs(v) > 0.4: beside.append(v - u * (D[m] @ np.array([-d[1], d[0]])) * np.sign(D[m] @ d))
                        for s, sg in ((0, -1), (1, 1)):
                            c = [abs(v) for v in beside if v * sg > 0.4]
                            if c and min(c) < 6.4: sides[s] = min(c) / 2
                wl, wr = (2.6 if v is None else max(0.9, v) for v in sides); walls = (sides[0] is None) + 2 * (sides[1] is None)
                row.append([p[0], p[1], y, wl, wr, walls if up[j] and not idle[j] else 0])
                if a: run += math.dist(P[j - 1], p)
                if up[j] and not idle[j] and sides[0] is None and run > 30 and y - self.g[ids[a]] > 3:   # the leftmost track carries the columns for all beside it
                    reach = 0.0
                    for v in sorted(v for v in beside if v > 0.4):
                        if v - reach > 6.4: break
                        reach = v
                    mid = reach / 2; piers.append([p[0] - d[1] * mid, p[1] + d[0] * mid, self.g[ids[a]], y, d[0], d[1], reach + 5.2]); run = 0
                j += 1
            out.append({"id": i, "p": row, "k": k, "yard": t.get("service") in ("yard", "siding", "spur"), "rails": bool(idle[j - 1])})
        return out, piers

    def mouths(self):
        """Where tracks go underground: [x, z, y, direction into the tunnel, width]. Mouths side by side are one."""
        M = []
        for k, ws in self.way.items():
            ks = {self.ways[w][2] for w in ws}
            if "tunnel" not in ks or not ks - {"tunnel", "inside"}: continue
            for w in ws:
                ids, t, kd = self.ways[w]
                if kd != "tunnel" or len(ids) < 2: continue
                q = ids[1] if ids[0] == k else ids[-2]; a, b = self.pos[k], self.pos[q]; l = math.dist(a, b) or 1; M.append([a[0], a[1], self.y[k], (b[0] - a[0]) / l, (b[1] - a[1]) / l, 0.0])
        out = []
        while M:
            g = [M.pop(0)]; x, z, y, dx, dz, _ = g[0]
            for m in list(M):
                u, v = (m[0] - x) * dx + (m[1] - z) * dz, (m[1] - z) * dx - (m[0] - x) * dz
                if abs(u) < 14 and abs(v) < 16 and m[3] * dx + m[4] * dz > 0.9: g.append(m); M.remove(m)
            v = [(m[1] - z) * dx - (m[0] - x) * dz for m in g]; u = max((m[0] - x) * dx + (m[1] - z) * dz for m in g); c = (min(v) + max(v)) / 2
            out.append([x + dx * u - dz * c, z + dz * u + dx * c, min(m[2] for m in g), dx, dz, max(v) - min(v) + 7.0])
        return out

    def corridor(self):
        """The lines themselves, sidings left out, as (area, rail height) for asking what stands in their way."""
        L = [(LineString([self.pos[k] for k in ids]).buffer(1.6), float(np.mean([self.y[k] - self.g[k] for k in ids]))) for ids, t, k in self.ways.values() if k not in ("tunnel", "inside") and not t.get("service")]
        return shapely.STRtree([g for g, _ in L]), L

    def blocked(self, p, h, mh):
        """Would a building with this outline, height and start have trains running through it?"""
        if not hasattr(self, "_way"): self._way = self.corridor()
        tree, L = self._way
        return sum(L[j][0].intersection(p).area for j in tree.query(p, "intersects") if mh < L[j][1] + 4 and h > L[j][1] - 1.5) > 60

    def stations(self, F):
        """Stops in the open: {name, lines, x, z, y, g, dir, length, roof: [outlines], platforms: [[from, to]], above}, the platforms in metres to the right of the way it faces. above: it stands over another platform. The roof is the building OpenStreetMap has around the stop."""
        S = {}
        for r in self.routes:
            for n in r["nodes"]:
                if n not in F["stops"] or n not in self.pos or all(self.ways[w][2] in ("tunnel", "inside") for w in self.way[n]): continue
                p, t = F["stops"][n]; ids = self.ways[self.way[n][0]][0]; i = ids.index(n); a, b = self.pos[ids[max(0, i - 1)]], self.pos[ids[min(len(ids) - 1, i + 1)]]; l = math.dist(a, b) or 1
                S.setdefault((plain(t), LINES[r["tags"]["ref"]][1] > 2), []).append((p, self.y[n], self.g[n], ((b[0] - a[0]) / l, (b[1] - a[1]) / l), r["tags"]["ref"]))
        B = [(p, t) for _, g, t in F["areas"] if "building" in t and layer(t) >= -1 and t.get("location") != "underground" for p in flat(g) if 120 < p.area < 16000]
        tree = shapely.STRtree([p for p, _ in B]); out = []
        K = [k for w in self.ways.values() if w[2] not in ("tunnel", "inside") and w[1].get("service") != "crossover" for k in w[0]]; T = np.array([[*self.pos[k], self.y[k]] for k in K])
        levels = []                                                                  # Gul Circle has one platform above the other
        for (name, heavy), v in S.items():
            v = sorted(v, key=lambda q: -q[1]); cut = [0] + [n for n in range(1, len(v)) if v[n - 1][1] - v[n][1] > 4] + [len(v)]; levels += [(name, heavy, v[a:b], a > 0, b < len(v)) for a, b in zip(cut, cut[1:])]
        for name, heavy, v, below, above in levels:
            c = np.mean([p for p, *_ in v], axis=0); d = np.array(v[0][3]); L = 140 if heavy else 36
            # tracks at the stop, from left to right; platforms go where there is room between them, or else outside
            r = T[:, :2] - c; u, w = r @ d, r @ np.array([-d[1], d[0]]); level = np.mean([y for _, y, *_ in v]); reach = max(abs((p - c) @ np.array([-d[1], d[0]])) for p, *_ in v) + 1
            at = []
            for q in sorted(w[(abs(u) < 14) & (abs(w) < reach) & (abs(T[:, 2] - level) < 2)]):
                if not at or q - at[-1] > 1.6: at.append(float(q))
            gaps = [[a + 1.75, b - 1.75] for a, b in zip(at, at[1:]) if b - a > 6.4]
            if not gaps and at: gaps = [[at[0] - 6.2, at[0] - 1.75], [at[-1] + 1.75, at[-1] + 6.2]]
            roof = {int(j) for p, *_ in v for j in tree.query(Point(p).buffer(5), "intersects")}
            named = {j for j in roof if B[j][1]["building"] in ("train_station", "transportation") or B[j][1].get("public_transport") == "station" or B[j][0].area < 1600}
            roof = unary_union([B[j][0].buffer(0.6) for j in sorted(named or roof)]).buffer(-0.6)
            out.append({"name": name, "lines": sorted({l for *_, l in v}), "x": float(c[0]), "z": float(c[1]), "y": float(np.mean([y for _, y, *_ in v])), "g": float(np.mean([g for _, _, g, *_ in v])), "dir": [float(d[0]), float(d[1])], "length": L,
                        "roof": [] if below else [p for p in flat(roof) if p.area > 120], "platforms": gaps, "above": above})
        return out
