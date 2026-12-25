"""Airports: what is paved and painted, who is parked where, and planes that come and go to a timetable made so that no two ever touch.
The map has the runways, taxiways, stands, jet bridges and terminals. Which plane stands where, and when it moves, is made up."""
import collections, heapq
import shapely.ops
from common import *
from ground import number, road_width, under
from roads import drives
from scipy import ndimage

PLANES = json.load(open(f"{GAME}/island/planes.json"))
AIRLINES = {"flag": 0, "lion": 1, "orchid": 2, "durian": 3, "kaya": 4, "pandan": 5, "laksa": 6, "kacang": 7, "sampan": 8, "bumboat": 9, "private": 10, "club": 11}   # made up; painted in src/island/livery.js
# lands, leaves: the end of the runway that is used, as in the usual north wind. every: seconds from one landing, and one take-off, to the next. cycle: seconds until it all happens again
FIELDS = [{"name": "changi", "id": 174037464, "lands": "02L", "leaves": "02C", "cycle": 1800, "every": 90, "apart": 45, "military": (293105339, 917523723)},
          {"name": "seletar", "id": 381760619, "lands": "03", "leaves": "03", "cycle": 1200, "every": 300, "apart": 130, "military": ()}]
# Built by hand in src/island/terminal.js, from these outlines: number in the map, how high the hall and its piers are
TERMINALS = {"T1": ((26561741, 744653030), 24, 13.5), "T2": ((173010412,), 25, 13.5), "T3": ((173010413,), 29, 14), "T4": ((409015814, 937078222), 22, 12)}
TOWER, JEWEL, UNFINISHED = 173010406, 744520551, (683354842, 683354843, 1463148237)   # Terminal 5 is still a building site
OURS = {i for t in TERMINALS.values() for i in t[0]} | {TOWER, JEWEL, *UNFINISHED}
STEP = 2.0                                     # metres between the points paths are worked out on
G = 9.81


class Dice:
    """The same throws every time."""
    def __init__(self, seed): self.s = seed
    def __call__(self): self.s = self.s * 16807 % 2147483647; return self.s / 2147483647
    def pick(self, a): return a[int(self() * len(a))]
    def shuffled(self, a): return sorted(a, key=lambda _: self())


# ---------------------------------------------------------------- the ground a plane covers
def plan(kind):
    """Outline from above as (x to the left, z ahead) of the main wheels: body, wings and tail."""
    p = PLANES[kind]; r = p["r"][0]; tail = p["nose"] - p["long"]; parts = [box(-r, tail, r, p["nose"])]
    for w, half in ((p["wing"], p["span"] / 2), (p["tail"], p["tail"]["span"] / 2)):
        s = math.tan(math.radians(w["sweep"])); c = w["chord"]; z = w["z"]; tip = z - (half - r) * s
        for d in (1, -1): parts.append(Polygon([(0, z), (d * r, z), (d * half, tip), (d * half, tip - c[-1]), (d * (r + (half - r) * 0.36), z - (half - r) * 0.36 * s - c[-2 if len(c) > 2 else 0]), (d * r, z - c[0]), (0, z - c[0])]))
    return unary_union([q.buffer(0) for q in parts])


SHAPE = {k: plan(k) for k in PLANES}


def put(kind, at, f, grow=0):
    """That outline, for a plane with its main wheels at a place, heading along f."""
    g = SHAPE[kind].buffer(grow) if grow else SHAPE[kind]; return shapely.transform(g, lambda a: np.column_stack([at[0] + f[0] * a[:, 1] + f[1] * a[:, 0], at[1] + f[1] * a[:, 1] - f[0] * a[:, 0]]))


def dots(kind):
    """The same as circles (x, z, radius), quick to measure between."""
    p = PLANES[kind]; r = p["r"][0]; tail = p["nose"] - p["long"]; n = max(4, round(p["long"] / 6)); D = [(0, tail + (i + 0.5) * p["long"] / n, max(r, p["long"] / n / 2)) for i in range(n)]
    for w, half in ((p["wing"], p["span"] / 2), (p["tail"], p["tail"]["span"] / 2)):
        s = math.tan(math.radians(w["sweep"])); m = max(1, round(half / 6))
        for i in range(m):
            x = r + (half - r) * (i + 0.6) / m; c = np.interp(x / half, [0, 0.36, 1], w["chord"] if len(w["chord"]) == 3 else [w["chord"][0], sum(w["chord"]) / 2, w["chord"][1]]); D += [(d * x, w["z"] - (x - r) * s - c / 2, max(c / 2, 2)) for d in (1, -1)]
    return np.array(D)


DOTS = {k: dots(k) for k in PLANES}


# ---------------------------------------------------------------- lines to follow
def smooth(points, sigma=13.0, step=STEP):
    """A line without corners, as a nose wheel would follow it, on points an even step apart. Its ends stay where they are."""
    p = np.asarray(points, float); d = np.r_[0, np.hypot(*np.diff(p, axis=0).T).cumsum()]; keep = np.r_[True, np.diff(d) > 1e-6]; p, d = p[keep], d[keep]; n = max(2, int(round(d[-1] / step)) + 1); s = np.linspace(0, d[-1], n)
    q = np.column_stack([np.interp(s, d, p[:, i]) for i in (0, 1)]); m = min(n - 1, int(4 * sigma / step)); ends = [2 * q[0] - q[m:0:-1], q, 2 * q[-1] - q[-2:-m - 2:-1]]
    f = np.vstack(ends); f = np.column_stack([ndimage.gaussian_filter1d(f[:, i], sigma / step) for i in (0, 1)])[m:m + n]; f[0], f[-1] = q[0], q[-1]; return f


def measure(p): return np.r_[0, np.hypot(*np.diff(p, axis=0).T).cumsum()]


def bend(p, d):
    """How sharply a line turns at each of its points: one over the radius."""
    a = np.unwrap(np.arctan2(*np.gradient(p, axis=0).T)); return np.abs(ndimage.gaussian_filter1d(np.gradient(a, d), 2))


def pace(p, d, base):
    """How fast to take the turns of a line: neither leaning much nor swinging round quickly. base: metres from the main wheels to the nose wheel, which follows the line."""
    k = np.maximum(bend(p, d), 1e-5); b = p - np.column_stack([np.interp(d - base, d, p[:, i]) for i in (0, 1)]); a = np.unwrap(np.arctan2(b[:, 1], b[:, 0])); swing = np.abs(np.gradient(a, d)); swing[d < base + 4] = 0
    return np.minimum(np.minimum(np.sqrt(0.55 / k), 0.075 / k), 0.11 / np.maximum(ndimage.maximum_filter1d(swing, 5), 1e-5))


def ride(d, top, v0, v1, up=0.45, down=0.55):
    """Speed at each point, no more than top there, with gentle changes; then the time at each point."""
    v = np.minimum(top, 99.0).copy(); v[0] = min(v[0], v0); v[-1] = min(v[-1], v1); g = np.diff(d); U = np.broadcast_to(up, v.shape); D = np.broadcast_to(down, v.shape)
    for i in range(1, len(v)): v[i] = min(v[i], math.sqrt(v[i - 1] ** 2 + 2 * U[i - 1] * g[i - 1]))
    for i in range(len(v) - 2, -1, -1): v[i] = min(v[i], math.sqrt(v[i + 1] ** 2 + 2 * D[i] * g[i]))
    t = np.r_[0, np.cumsum(2 * g / np.maximum(v[1:] + v[:-1], 0.3))]; return v, t


def portion(d, v, a, b):
    """The stretch of a line from a to b metres along: points on it, both ends among them, and the top speed at each."""
    s = np.r_[a, d[(d > a + 0.01) & (d < b - 0.01)], b]; return s, np.interp(s, d, v)


def glide(K, u):
    """Metres along at some seconds, from knots [seconds, metres, speed], easing from each speed to the next. src/island/airliners.js does the same."""
    K = np.asarray(K, float); i = np.clip(np.searchsorted(K[:, 0], u, "right") - 1, 0, len(K) - 2); T = np.maximum(K[i + 1, 0] - K[i, 0], 1e-6); q = np.clip((u - K[i, 0]) / T, 0, 1)
    return K[i, 1] * (1 + 2 * q) * (1 - q) ** 2 + K[i + 1, 1] * q * q * (3 - 2 * q) + T * (K[i, 2] * q * (1 - q) ** 2 - K[i + 1, 2] * q * q * (1 - q))


def knots(t, d, v, tolerance=0.2):
    """As few knots for glide() as give the same motion."""
    n = len(t); keep = [0]; i = 0; rows = lambda I: [[t[k], d[k], v[k]] for k in I]
    fits = lambda a, b: np.abs(glide(rows([a, b]), t[a:b + 1]) - d[a:b + 1]).max() < tolerance
    while i < n - 1:
        lo, hi = i + 1, min(n - 1, i + 2)
        while hi < n - 1 and fits(i, hi): lo, hi = hi, min(n - 1, i + (hi - i) * 2)
        if fits(i, hi): lo = hi
        while hi - lo > 1: m = (lo + hi) // 2; lo, hi = (m, hi) if fits(i, m) else (lo, m)
        keep.append(lo); i = lo
    return [[round(float(t[k]), 2), round(float(d[k]), 2), round(float(v[k]), 2)] for k in keep]


class Field:
    def __init__(self, F, cfg, solids):
        """solids: Pile-like STRtree query of buildings that stand in the way."""
        self.cfg = cfg; self.dice = Dice(7 + cfg["id"] % 1000); A = {i[1]: g for i, g, t in F["areas"] if t.get("aeroway") == "aerodrome"}; self.area = max(flat(A[cfg["id"]]), key=lambda p: p.area); shapely.prepare(self.area); near = self.area.buffer(250); shapely.prepare(near)
        no = unary_union([A[i] for i in cfg["military"]]) if cfg["military"] else Polygon(); shapely.prepare(no); self.at, self.near, self.kind = {}, collections.defaultdict(list), {}; self.ways = collections.defaultdict(list)
        for i, c, t, n in F["lines"]:
            k = t.get("aeroway")
            if k not in ("runway", "taxiway", "taxilane", "parking_position", "stopway", "jet_bridge") or not near.contains(Point(c[len(c) // 2])): continue
            self.ways[k].append((i, c, t, n, no.contains(Point(c[len(c) // 2]))))
        for k in ("runway", "taxiway", "taxilane", "parking_position"):
            taxi = set(self.near) if k == "parking_position" else ()
            for i, c, t, n, army in self.ways[k]:
                if army and k != "runway": continue
                for q, p in zip(n, c): self.at[q] = np.array(p, float)
                link = "taxilane" if n[0] in taxi and n[-1] in taxi else k                # a curve painted from one stand's line to the taxiway
                for a, b in zip(n, n[1:]):
                    l = math.dist(self.at[a], self.at[b])
                    if l > 0: self.near[a].append((b, l, link)); self.near[b].append((a, l, link))
        self.spots(F, near, no); self.solid = solids; self.runway = {}
        for i, c, t, n, _ in self.ways["runway"]:
            r = t.get("ref", "").replace(" ", "").split("/")
            if len(r) != 2 or r[0].startswith("H"): continue
            c, n = (c, n) if (c[-1] - c[0])[1] < 0 else (c[::-1], n[::-1]); lo = min(r, key=lambda q: int(re.match(r"\d+", q).group()))   # the lower number points north here
            self.runway[lo] = {"a": c[0], "b": c[-1], "n": n, "width": number(t.get("width")) or 45, "names": [lo, r[1 - r.index(lo)]]}
        self.stands()

    def spots(self, F, near, no):
        """Some stands are mapped as mere points. A plane there is taken to have turned in from the nearest taxiway."""
        edges = [(a, b, k) for a, l in self.near.items() for b, _, k in l if a < b and k in ("taxiway", "taxilane")]; lines = [LineString([self.at[a], self.at[b]]) for a, b, _ in edges]; tree = shapely.STRtree(lines); drawn = [LineString(c) for _, c, *_ in self.ways["parking_position"]]; cut = collections.defaultdict(list)
        for i, p, t in sorted(F["aero"], key=lambda a: a[0]):
            q = Point(p)
            if t["aeroway"] != "parking_position" or not near.contains(q) or no.contains(q) or any(l.distance(q) < 15 for l in drawn): continue
            j = int(tree.nearest(q)); d = lines[j].distance(q)
            if 7 < d < 70: cut[j].append((lines[j].project(q), i, np.array(p, float), t.get("ref", "")))
        for j, l in sorted(cut.items()):
            a, b, k = edges[j]; chain = [a]
            for x in (a, b): self.near[x] = [e for e in self.near[x] if e[0] != (b if x == a else a)]
            for x, i, p, ref in sorted(l, key=lambda e: e[0]):
                q = np.array(lines[j].interpolate(x).coords[0]); f = (p - q) / np.hypot(*(p - q)); end = p + f * 4; self.at[-i * 2], self.at[-i * 2 - 1] = q, end; w = math.dist(q, end); chain.append(-i * 2); self.near[-i * 2].append((-i * 2 - 1, w, "parking_position")); self.near[-i * 2 - 1].append((-i * 2, w, "parking_position"))
                self.ways["parking_position"].append((i, np.array([q, end]), {"ref": ref}, [-i * 2, -i * 2 - 1], False))
            for x, y in zip(chain, chain[1:] + [b]): w = max(math.dist(self.at[x], self.at[y]), 0.01); self.near[x].append((y, w, k)); self.near[y].append((x, w, k))

    def stands(self):
        """Every mapped stand: where the nose stops and which way it points."""
        taxi = {q for q, l in self.near.items() if any(k != "parking_position" for *_, k in l)}; out = []
        for i, c, t, n, mine in self.ways["parking_position"]:
            if mine: continue
            free = [e for e in (0, -1) if n[e] not in taxi and len(self.near[n[e]]) == 1]
            if len(free) != 1 or LineString(c).length < 14: continue
            if free[0] == 0: c, n = c[::-1], n[::-1]
            f = c[-1] - c[-2]; f = f / np.hypot(*f); ray = LineString([c[-1] - f * 3, c[-1] + f * 40]); wall = min([ray.intersection(g).distance(Point(c[-1])) for g in self.solid(ray) if g.intersects(ray)] or [99]); back = max(0.0, 13 - wall)
            out.append({"ref": t.get("ref", ""), "n": n, "nose": c[-1] - f * back, "f": f, "line": LineString(c), "id": i})
        self.stand = sorted(out, key=lambda s: (s["ref"], s["id"]))

    # ------------------------------------------------------------ who stands where
    def fill(self, choose, share):
        """choose(stand): kinds of plane that may use it, best first. share(stand): how likely it is taken."""
        lanes = [LineString(c) for k in ("taxiway", "taxilane") for i, c, t, n, m in self.ways[k]]; self.lanes = shapely.STRtree(lanes); taken, tree = [], []
        for s in self.dice.shuffled(self.stand):
            s["kind"] = None
            if self.dice() > share(s): continue                                     # some stands are always free
            for kind in choose(s):
                at = s["nose"] - s["f"] * PLANES[kind]["nose"]; body = put(kind, at, s["f"], 2.5)
                if any(g.intersects(body) for g in self.solid(body)) or any(q.intersects(body) for q in tree): continue
                tip = Point(at - s["f"] * (PLANES[kind]["long"] - PLANES[kind]["nose"])); room = min([lanes[j].distance(tip) for j in self.lanes.query(tip.buffer(60)) if not lanes[j].intersects(s["line"].buffer(1)) or lanes[j].distance(tip) > 1] or [60])
                if room < (13 if kind in ("light", "biz", "prop") else 24) or any(lanes[j].distance(body) < 10 for j in self.lanes.query(body.buffer(10))): continue
                s["kind"], s["at"] = kind, at; taken.append(s); tree.append(body); break
        self.taken = taken; return taken

    # ------------------------------------------------------------ the way there
    def way(self, starts, goals, stand=None):
        """Shortest way to any of goals, without sharp turns or crossing a runway, as its cost and a list of nodes. starts: [(node, the next one, cost so far)]."""
        best = {(a, b): c for a, b, c in starts}; came = {}; heap = [(c, i, (a, b)) for i, (a, b, c) in enumerate(starts)]; heapq.heapify(heap); tick = len(heap); own = set(stand["n"]) if stand else set()
        while heap:
            c, _, e = heapq.heappop(heap)
            if c > best[e]: continue
            a, b = e
            if b in goals:
                out = [b, a]
                while e in came: e = came[e]; out.append(e[0])
                return c, out[::-1]
            d = self.at[b] - self.at[a]; d = d / max(np.hypot(*d), 1e-9)
            if any(k == "runway" for *_, k in self.near[b]): continue
            for n, l, k in self.near[b]:
                if n == a or k == "runway" or k == "parking_position" and not (n in own and b in own): continue
                f = (self.at[n] - self.at[b]) / l; turn = math.degrees(math.acos(max(-1, min(1, float(d @ f)))))
                if turn > 112: continue
                w = c + l * (2.5 if k == "parking_position" else 1.25 if k == "taxilane" else 1) + 70 * (turn / 90) ** 2
                if w < best.get((b, n), 1e18): best[b, n] = w; came[b, n] = e; heapq.heappush(heap, (w, tick, (b, n))); tick += 1
        return None

    def inbound(self, s, kind):
        """Path of an arrival, from far out to its stand."""
        r = self.runway[self.cfg["lands"]]; f = r["b"] - r["a"]; L = np.hypot(*f); f = f / L; p = PLANES[kind]; exits = {}; down = 420 if L > 3000 else 260; v = p["speed"]
        need = down + v * 2 + v * v / (2 * (1.75 if v > 50 else 1.3))
        for q in r["n"]:
            d = float((self.at[q] - r["a"]) @ f)
            if d < need - 60 or d > L - 60: continue
            for n, l, k in self.near[q]:
                if k == "runway" or float((self.at[n] - self.at[q]) @ f) / l < -0.3: continue
                exits[q, n] = (d, d * 0.6 + 150 * (1 - float((self.at[n] - self.at[q]) @ f) / l))
        best = self.way([(q, n, c) for (q, n), (_, c) in exits.items()], {s["n"][-1]}, s)
        if not best: return None
        best = (*best, exits[best[1][0], best[1][1]][0])
        out = 19000 if L > 3000 else 15000; end = s["nose"] - s["f"] * (p["nose"] - p["base"]); pts = [self.at[q] for q in best[1][:-1]]
        g = smooth([r["a"] + f * (best[2] - 420), *pts, end], sg := 9 if kind in ("light", "biz", "prop") else 17); d = measure(g); off = 420 - 3.3 * sg; lead = r["a"] - f * out; start = float((g[0] - lead) @ f)
        # the path is where the nose wheel goes; the main wheels follow a wheel base behind
        top = np.where(d < off, 99, np.minimum(pace(g, d, p["base"]), 12.5)); top = np.where(d > d[-1] - 95, np.minimum(top, 4.2), top); top = np.where(d > d[-1] - 22, 1.6, top); vv, tt = ride(d, top, 99, 0.4, 0.45, np.where(d < off, 9, 0.6))
        far, i = out + down, int(np.searchsorted(d, off)); leave = float(vv[i]); reach = start + d[i] - far; s0 = v * 2.2; brake = (v * v - leave * leave) / (2 * (reach - s0))     # on the runway: hold the speed for a moment, then brake evenly down to the turn-off
        fast = v * 1.32; t1 = (far - 7000) / ((fast + v) / 2); t2 = t1 + 7000 / v; t0 = t2 + 2.2 + (v - leave) / brake; run = [[0, 0, fast], [t1, far - 7000, v], [t2, far, v], [t2 + 2.2, far + s0, v]] + [[t0 + q[0], start + q[1], q[2]] for q in knots(tt[i:] - tt[i], d[i:], vv[i:])]
        line = np.vstack([[lead], g]); m = lambda x: far + x; tan = math.tan(math.radians(3)); pitch = 2.6; assert brake < 2.4, (kind, brake)
        Y = [[0, far * tan, pitch], [m(-420), 420 * tan + 1, pitch], [m(-260), 260 * tan - 0.4, 3.0], [m(-150), 5.6, 3.9], [m(-70), 1.9, 5.0], [m(0), 0, 5.6], [m(v * 1.6), 0, 4.6], [m(v * 4.2), 0, 0]] if v > 40 else [[0, far * tan, 0], [m(-200), 200 * tan + 1, 1], [m(-90), 3.6, 3], [m(0), 0, 6], [m(70), 0, 4], [m(130), 0, 0]]
        return {"way": line, "K": run, "Y": Y, "down": t2, "off": t0, "stop": run[-1][0], "nodes": best[1], "back": None}

    def outbound(self, s, kind, wait=0.0):
        """Path of a departure: pushed back from its stand, round to the runway, and away."""
        r = self.runway[self.cfg["leaves"]]; f = r["b"] - r["a"]; L = np.hypot(*f); f = f / L; p = PLANES[kind]; T = s["n"][0]; base = p["base"]; small = kind in ("light", "biz", "prop"); pushes = {}
        goals = [q for q in r["n"] if float((self.at[q] - r["a"]) @ f) < (130 if L > 3000 else 90)]
        for n, l, k in self.near[T]:
            if k == "parking_position": continue
            a = (self.at[n] - self.at[T]) / l; push = [T]; got = 0; d = -a; prev = n; here = T; need = base + (52 if not small else 26)   # out along the taxiway the other way, tail first
            while got < need:
                nx = [(float((self.at[m] - self.at[here]) @ d) / q, m, q) for m, q, kk in self.near[here] if m != prev and kk not in ("parking_position", "runway")]
                if not nx or max(nx)[0] < 0.8: break
                c, m, q = max(nx); d = (self.at[m] - self.at[here]) / q; prev, here = here, m; push.append(m); got += q
            if got < need: continue
            pushes[n] = (push, got, need)
        best = self.way([(T, n, 0.0) for n in pushes], set(goals))
        if not best: return None
        route = best[1]; push, got, need = pushes[route[1]]; pts = [self.at[q] for q in push]; cut = got - need; e = pts[-1] - pts[-2]; pts[-1] = pts[-1] - e / np.hypot(*e) * min(cut, np.hypot(*e) - 0.5) if cut > 0 else pts[-1]
        nose = s["nose"] - s["f"] * (p["nose"] - base); mid = [q for q in s["n"][1:-1]]; B = smooth([nose, *[self.at[q] for q in reversed(mid) if float((self.at[q] - nose) @ s["f"]) < -4], *pts], 11 if not small else 8); b = measure(B)
        sb, top = portion(b, np.full(len(b), 1.55 if not small else 1.3), 0.0, b[-1] - base); vb, tb = ride(sb, top, 0.05, 0.05, 0.12, 0.16)
        back = [[q[0], q[1] + base, q[2]] for q in knots(tb, sb, vb)]; pushed = back[-1][0]; ready = pushed + (38 if not small else 16)
        # forward: the nose wheel starts a wheel base ahead of where the main wheels were left
        end = self.at[route[-1]]; along = float((end - r["a"]) @ f); fwd = [B[-1], *[self.at[q] for q in reversed(push[:-1]) if math.dist(self.at[q], B[-1]) > 8], *[self.at[q] for q in route[1:]], r["a"] + f * (along + 170)]; g = smooth(fwd, 9 if small else 13); d = measure(g); hold = self.hold(g, d, r, f)
        top = np.minimum(pace(g, d, base), np.where(d > hold, 6.5, 12.5)); rest = float(d[-1]) - 45; (s1, p1), (s2, p2) = portion(d, top, base, hold), portion(d, top, hold, rest)
        v1, t1 = ride(s1, p1, 0.05, 0.05); K = [[ready + q[0], q[1], q[2]] for q in knots(t1, s1, v1)]; held = K[-1][0]; go = held + 6 + wait; v2, t2 = ride(s2, p2, 0.05, 0.05); K2 = [[go + q[0], q[1], q[2]] for q in knots(t2, s2, v2)]; lined = K2[-1][0]; roll = lined + 5
        vr = p["speed"] * 1.10; a = 2.05 if vr > 60 else 1.75 if vr > 45 else 1.5; run = vr * vr / (2 * a); lift = rest + run + vr * 2.6; tr = roll + vr / a; fast = vr * 1.32; far = 21000 if L > 3000 else 16000; ta = 30.0; sa = rest + run + (vr + fast) / 2 * ta; te = tr + ta + (far - sa) / fast
        K = K + K2 + [[roll, rest, 0], [tr, rest + run, vr], [tr + ta, sa, fast], [te, far, fast]]; m = lambda x: lift + x; c = 0.155 if vr > 50 else 0.09; c2 = 0.105 if vr > 50 else 0.08
        Y = [[0, 0, 0], [rest + run - vr * 0.4, 0, 0], [m(0), 0, 9], [m(vr * 1.4), vr * 1.4 * 0.07, 11.5], [m(vr * 4), vr * 4 * 0.12, 13], [m(2600), 2600 * c, 12], [m(3600), 2600 * c + 1000 * c2, 8], [far, 2600 * c + (far - lift - 2600) * c2, 7.5]] if vr > 45 else [[0, 0, 0], [rest + run - 20, 0, 0], [m(0), 0, 6], [m(120), 7, 7.5], [far, 7 + (far - lift - 120) * c, 6]]
        # away: straight on over the end of the runway, then a wide turn
        turn = self.dice.pick([-62, -38, 34, 58]) if L > 3000 else self.dice.pick([-50, 40]); R = 4300 if vr > 60 else 2600 if vr > 45 else 900; o = g[-1]; went = float(d[-1]); first = L - along + (3400 if vr > 60 else 1500 if vr > 45 else 500); air = [o + f * first * q for q in (0.5, 1)]; h = math.atan2(f[1], f[0]); c0 = air[-1]; sg = 1 if turn > 0 else -1; n = 60; ctr = c0 + sg * R * np.array([-math.sin(h), math.cos(h)])
        for i in range(1, n + 1): q = h + math.radians(turn) * i / n; air.append(ctr - sg * R * np.array([-math.sin(q), math.cos(q)]))
        q = h + math.radians(turn); air.append(air[-1] + np.array([math.cos(q), math.sin(q)]) * max(1000.0, far - went - first - R * abs(math.radians(turn)) + 500))
        return {"back": B, "Kb": back, "way": np.vstack([g, air]), "K": K, "Y": Y, "pushed": pushed, "ready": ready, "held": held, "go": go, "roll": roll, "lift": tr + 2.6, "end": te, "nodes": route, "wait": wait}

    def hold(self, g, d, r, f):
        """How far along a path its nose stops short of the runway."""
        off = np.abs((g - r["a"]) @ np.array([-f[1], f[0]])); clear = np.nonzero(off > r["width"] / 2 + (62 if r["width"] > 50 else 34))[0]; return float(d[min(len(d) - 1, (clear[-1] if len(clear) else 0) + 1)])

    # ------------------------------------------------------------ who moves when
    def trace(self, m, u):
        """Main wheels and heading of a moving plane u seconds after it set out, on the ground: arrays (n, 2), (n, 2). m: what inbound() or outbound() made."""
        base = PLANES[m["kind"]]["base"]; u = np.asarray(u, float); P, H = np.zeros((len(u), 2)), np.zeros((len(u), 2))
        def on(line, K, u, back):
            d = measure(line); x = glide(K, u)
            a = np.column_stack([np.interp(x, d, line[:, j]) for j in (0, 1)]); b = np.column_stack([np.interp(x - base, d, line[:, j]) for j in (0, 1)]); return (a, b) if back else (b, a)
        if m["back"] is None: g, n = on(m["way"], m["K"], u, False)
        else:
            w = u < m["pushed"] + 1; g, n = np.zeros((len(u), 2)), np.zeros((len(u), 2))
            if w.any(): g[w], n[w] = on(m["back"], m["Kb"], u[w], True)
            if (~w).any(): g[~w], n[~w] = on(m["way"], m["K"], np.maximum(u[~w], m["ready"]), False)
        h = n - g; return g, h / np.maximum(np.hypot(*h.T), 1e-6)[:, None]

    def circles(self, m, u, at=None):
        g, h = at or self.trace(m, u); D = DOTS[m["kind"]]; return np.stack([g[:, None, 0] + h[:, None, 0] * D[None, :, 1] + h[:, None, 1] * D[None, :, 0], g[:, None, 1] + h[:, None, 1] * D[None, :, 1] - h[:, None, 0] * D[None, :, 0]], -1)

    @staticmethod
    def gap(a, ra, b, rb):
        """Least room between two sets of circles at each moment."""
        d = np.hypot(a[:, :, None, 0] - b[:, None, :, 0], a[:, :, None, 1] - b[:, None, :, 1]) - ra[None, :, None] - rb[None, None, :]; return d.min((1, 2))

    def timetable(self, tries=900):
        """Gives as many slots as it can to planes that land, stay a while and leave again, each cycle alike. Whoever would come near another, moving or parked, does not get the slot."""
        cfg, C = self.cfg, self.cfg["cycle"]; slots = list(range(0, C, cfg["every"])); parked = {id(s): (put(s["kind"], s["at"], s["f"], 3.5), s) for s in self.taken}; tree = shapely.STRtree([g for g, _ in parked.values()]); who = [s for _, s in parked.values()]; self.moves = []; came, left = set(), set(); log = collections.Counter()
        def ground(m):
            """The part of a move spent on the ground, second by second: worked out once, and shifted for those who only wait longer."""
            if "sec" not in m: m["sec"] = np.arange(math.floor(m["down"]) - 4, math.ceil(m["stop"]) + 1) if m["back"] is None else np.arange(0, math.ceil(m["lift"])); m["gh"] = self.trace(m, m["sec"]); m["rings"] = self.circles(m, m["sec"], m["gh"])
            return m["sec"]
        def clear(s, m):
            """Everybody parked who would be touched, and from when to when: {who: (first, last second)}. Looked at every few metres, so that no wing slips past between two looks."""
            u = np.arange(ground(m)[0], m["sec"][-1], 0.1); g, h = self.trace(m, u); hit = {}; last = None
            for v, a, f in zip(u.tolist(), g, h):
                if last is not None and np.hypot(*(a - last[0])) < 1.5 and f @ last[1] > 0.9995: continue
                last = a, f
                for j in tree.query(put(m["kind"], a, f), "intersects"):
                    if who[j] is not s: hit[int(j)] = (min(v, hit.get(int(j), (v,))[0]), v)
            return {j: (a - 1.5, b + 1.5) for j, (a, b) in hit.items()}
        def during(span, t0, turn):
            """Does any of a stretch of a move that sets out at t0 fall into the time a stand is taken?"""
            a, b = turn; stay = (b - a) % C; first = (t0 + span[0] - a) % C; return first <= stay or first + span[1] - span[0] >= C
        def meets(m, t0, others):
            """Does a move that sets out at t0 come too near any of the others?"""
            u, ga, a, ra = ground(m), m["gh"][0], m["rings"], DOTS[m["kind"]][:, 2]
            for o in others:
                k = ground(o); v = (t0 + u - o["t"]) % C - k[0]; w = (v >= 0) & (v < len(k))
                if w.any():
                    j = v[w]; far = np.hypot(*(ga[w] - o["gh"][0][j]).T); near = far < 200
                    if near.any() and (self.gap(a[w][near], ra, o["rings"][j[near]], DOTS[o["kind"]][:, 2]).min() < 9 or (far[near] < (PLANES[m["kind"]]["long"] + PLANES[o["kind"]]["long"]) / 2 + 22).any()): return True
            return False
        def stays(m, t0, turns):
            """Does it touch a plane on a stand during the time that one is there?"""
            return any(id(who[j]) not in turns or during(span, t0, turns[id(who[j])]) for j, span in m["hit"].items())
        pool = [s for s in self.dice.shuffled(self.taken) if s.get("moves", True)]; turns = {}
        for s in pool:
            if len(came) == len(slots): break
            i = self.inbound(s, s["kind"])
            if not i: log["no way in"] += 1; continue
            i["kind"] = s["kind"]; i["hit"] = clear(s, i); o = self.outbound(s, s["kind"])
            if not o: log["no way out"] += 1; continue
            o["kind"] = s["kind"]; o["hit"] = clear(s, o)
            if any(who[j] not in pool for j in [*i["hit"], *o["hit"]]) or len(i["hit"]) + len(o["hit"]) > 2: log["others in the way"] += 1; continue
            done, held = False, {w: self.later(o, w) for w in (4, 14, 26, 40, 56, 75, 96)}
            for a in self.dice.shuffled([q for q in slots if q not in came]):
                t = round(a - i["down"]) % C; stop = (t + i["stop"]) % C
                if stays(i, t, turns) or meets(i, t, self.moves): log["met on the way in"] += 1; continue
                for b in self.dice.shuffled([q for q in slots if q not in left]):
                    leave = (b + cfg["apart"]) % C                                       # when it starts to roll
                    for wait, m in held.items():
                        t2 = round(leave - o["roll"] - wait) % C; dwell = (t2 - stop) % C; away = (t - t2) % C
                        if dwell < 260 or dwell + i["stop"] - i["down"] + o["lift"] + wait > C - 60 or dwell > C * 0.62: continue
                        others = self.moves + [{**i, "t": t}]
                        if stays(m, t2, turns) or meets(m, t2, others): log["met on the way out"] += 1; continue
                        taken = (stop, (t2 + o["pushed"]) % C)
                        if any(who[j] is s and during(span, q["t"], taken) for q in self.moves for j, span in q["hit"].items()): continue   # does anybody pass too close to this stand while it is taken?
                        self.moves += [{**i, "t": t, "stand": s}, {**m, "t": t2, "stand": s}]; turns[id(s)] = taken; came.add(a); left.add(b); s["turn"] = [round(stop, 1), round(t2, 1)]; done = True; break
                    if done: break
                if done: break
            log["placed" if done else "no slot"] += 1
        for s in list(self.taken):                                                      # whoever is still in the way of somebody has to go
            if id(s) not in turns and any(who[j] is s for m in self.moves for j in m["hit"]): self.taken.remove(s); log["moved out"] += 1
        self.log = dict(log, slots=len(slots), landings=len(came), **{"take-offs": len(left)}); return self.moves

    @staticmethod
    def later(o, wait):
        """The same departure, held at the runway for longer."""
        m = {k: v for k, v in o.items() if k not in ("sec", "gh", "rings")}; K = []
        for t, x, v in o["K"]: K.append([t + (wait if t > o["held"] + 1e-6 else 0), x, v])
        m["K"] = K
        for k in ("go", "roll", "lift", "end"): m[k] = o[k] + wait
        m["hit"] = {j: (a + wait * (a > o["held"]), b + wait * (b > o["held"])) for j, (a, b) in o["hit"].items()}
        m["wait"] = wait; return m

    # ------------------------------------------------------------ who flies what
    def rules(self):
        """(kinds a stand may get, best first; how likely it is taken)"""
        d = self.dice
        def changi(s):
            r, q = s["ref"], d()
            if r[:1].isalpha(): return ["super", "wide", "long", "narrow"] if q < 0.13 else ["wide", "long", "narrow"] if q < 0.42 else ["long", "wide", "narrow"] if q < 0.6 else ["narrow"]
            if r[:1] in "56": return ["jumbo", "long", "narrow"] if q < 0.45 else ["long", "wide", "narrow"] if q < 0.8 else ["wide", "narrow"]
            return ["wide", "long", "narrow"] if q < 0.45 else ["narrow"]
        def seletar(s): q = d(); return ["prop", "biz", "light"] if s["ref"][:1] in "CD" and q < 0.35 else ["biz", "light"] if s["ref"][:1] in "CD" or s["ref"][:2] in ("B5", "B6") and q < 0.45 else ["light"]
        return (changi, lambda s: 0.86 if s["ref"][:1].isalpha() else 0.5) if self.cfg["name"] == "changi" else (seletar, lambda s: 0.95)

    def airline(self, s):
        A, k, r, q = AIRLINES, s["kind"], s["ref"], self.dice()
        if k == "light": return A["club"]
        if k == "biz": return A["private"]
        if k == "prop": return A["durian"] if q < 0.5 else A["pandan"]
        if k == "jumbo" or r[:1] in "56" and q < 0.8: return A["sampan"] if q < 0.45 else A["bumboat"]
        if r[:1] == "G" or k == "narrow" and r[:1] in "CD": return self.dice.pick([A["durian"], A["durian"], A["laksa"], A["laksa"], A["kacang"], A["kaya"]])
        if k == "super" or r[:1] in "ABEF" and q < 0.62: return A["flag"]
        return self.dice.pick([A["lion"], A["orchid"], A["kaya"], A["pandan"], A["kacang"], A["lion"], A["orchid"]])

    def bridges(self):
        """Jet bridges: the fixed part from the terminal, and the door of the plane they reach out to."""
        out = []; count = collections.Counter()
        for i, c, t, n, _ in sorted(self.ways["jet_bridge"], key=lambda w: w[0]):
            best = None
            for s in self.stand:
                f = s["f"]; left = np.array([f[1], -f[0]])
                for e in (c, c[::-1]):
                    a, l = float((e[-1] - s["nose"]) @ f), float((e[-1] - s["nose"]) @ left)
                    if 5 < l < 44 and -42 < a < 26 and float((e[0] - e[-1]) @ f) > -6 and (best is None or l + abs(a) * 0.5 < best[0]): best = (l + abs(a) * 0.5, s, e)
            if not best: out.append((LineString(c if self.wall(c[0]) < self.wall(c[-1]) else c[::-1]), None, 0)); continue
            out.append((LineString(best[2]), best[1], 0))
        done = []
        for s in self.stand:                                                             # two at one stand: the one further ahead takes the front door
            mine = sorted((b for b in out if b[1] is s), key=lambda b: -float((np.array(b[0].coords[-1]) - s["nose"]) @ s["f"]))
            for j, (g, _, _) in enumerate(mine):
                k = s["kind"]
                if k and j < min(2, len(PLANES[k]["doors"]) - 1):
                    z, y = PLANES[k]["doors"][j][:2]; left = np.array([s["f"][1], -s["f"][0]]); door = s["at"] + s["f"] * z + left * PLANES[k]["r"][0]; L = g.length
                    while L > 4 and math.dist(g.interpolate(L).coords[0], door) < 11: L -= 1
                    g = shapely.ops.substring(g, 0, L); far = math.dist(g.coords[-1], door)
                    if far < 46: done.append((g, s, j)); continue
                done.append((g, None, 0))
        return done + [b for b in out if b[1] is None]

    def wall(self, p): q = Point(p); return min([g.distance(q) for g in self.solid(q.buffer(60))] or [99])


def terminals(F):
    """Terminal buildings, each split into its hall and the narrower piers: [(name, [polygons], height, [polygons], height)], the tower as (x, z, height) and Jewel's outline."""
    G = {i[1]: (g, t) for i, g, t in F["areas"] if i[0] == "w"}; out = []
    for name, (ids, high, low) in TERMINALS.items():
        g = unary_union([G[i][0] for i in ids]).buffer(0); hall = unary_union([p for p in flat(g.buffer(-30).buffer(30, join_style="mitre", mitre_limit=2).intersection(g)) if p.area > 9000]); piers = [p for p in flat(g.difference(hall)) if p.area > 300]
        clean = lambda P: [q for p in P for q in [Polygon(p.exterior).buffer(0.4, join_style="mitre").simplify(0.7)] if q.geom_type == "Polygon"]
        out.append((name, clean(flat(hall)), high, clean(piers), low))
    c = G[TOWER][0].centroid; return out, (c.x, c.y, number(G[TOWER][1].get("height")) or 78), max(flat(G[JEWEL][0]), key=lambda p: p.area).simplify(0.8)


def crossings(F, f):
    """Public roads about a field, as (place in F["roads"], line, half the width, the ground it shares with taxiways that cross it on a bridge)."""
    near = f.area.buffer(300); shapely.prepare(near); over = [(LineString(c), layer(t)) for k in ("taxiway", "taxilane") for _, c, t, *_ in f.ways[k] if t.get("bridge", "no") != "no"]; out = []
    for n, (_, c, t, _) in enumerate(F["roads"]):
        if drives(t) is not None and not under(t) and near.contains(Point(c[len(c) // 2])): g = LineString(c); out.append((n, g, road_width(t) / 2, unary_union([l.buffer(20) for l, up in over if up > layer(t) and l.crosses(g)])))
    return out


def pavement(f, roads, halls, grass, tile=1280):
    """[(kind, polygon)] of what is paved, in tiles, and where its edges have blue lamps. 0 concrete aprons, 1 asphalt taxiways. Roads on the level are left out of it; those that dive below are noted in f.dives, as {place in F["roads"]: [(from, to) in metres]}."""
    small = f.cfg["name"] != "changi"; lines = [LineString(c) for k in ("taxiway", "taxilane") for _, c, *_ in f.ways[k]]; strips = [LineString([r["a"], r["b"]]).buffer(r["width"] / 2 + 3.5, cap_style="flat") for r in f.runway.values()]
    apron = unary_union([p.buffer(0) for p in f.aprons] + [s["line"].buffer(9 if small else 19) for s in f.stand]).buffer(1.5, join_style="mitre").buffer(-1.5, join_style="mitre"); taxi = unary_union([l.buffer(8.5 if small else 15) for l in lines]); run = unary_union(strips)
    wide = 14 if small else 34; about = unary_union([s["line"].buffer(28 if small else 72) for s in f.stand]); shapely.prepare(about); gaps = unary_union([apron, taxi, *(h for h in halls if about.intersects(h))]).buffer(wide).buffer(-wide).intersection(about)   # nobody mapped the concrete between two stands, or up to the terminal's wall
    apron = apron.union(gaps.difference(unary_union([g for g in grass if about.intersects(g)]))); every = f.paved = unary_union([apron, taxi, run]); level = unary_union([g.difference(over).buffer(h + 1.5, cap_style="flat") for _, g, h, over in roads if g.intersects(every)]); taxi = taxi.difference(apron).difference(run).difference(level); apron = apron.difference(run).difference(level); out = []; f.dives, f.mouths = {}, []
    for n, g, h, over in roads:
        below = g.intersection(over.intersection(every)); below = shapely.ops.linemerge(below) if below.geom_type == "MultiLineString" else below
        for q in [q for q in getattr(below, "geoms", [below]) if q.length > 6]:
            a, b = sorted(g.project(Point(e)) for e in (q.coords[0], q.coords[-1])); f.dives.setdefault(n, []).append((a, b))
            for s, d in ((a, 1), (b, -1)): p, e = np.array(g.interpolate(s).coords[0]), np.array(g.interpolate(s + d * 4).coords[0]); f.mouths.append((p, (e - p) / np.hypot(*(e - p)), h))
    for kind, g in ((0, apron), (1, taxi)):
        g = g.simplify(0.25); x0, z0, x1, z1 = g.bounds
        for i in range(math.floor(x0 / tile), math.floor(x1 / tile) + 1):
            for j in range(math.floor(z0 / tile), math.floor(z1 / tile) + 1): out += [(kind, p) for p in flat(g.intersection(box(i * tile, j * tile, (i + 1) * tile, (j + 1) * tile))) if p.area > 6]
    lamps = []; away = unary_union([l.buffer(3) for l in lines] + [r.buffer(9) for r in strips])
    for p in flat(taxi.union(apron.buffer(0.5)).simplify(0.6)):
        for ring in [p.exterior, *p.interiors]:
            if ring.length < 90: continue
            for k in range(int(ring.length / 38)):
                q = ring.interpolate((k + 0.5) * 38)
                if not away.contains(q) and any(l.distance(q) < 26 for l in lines): lamps.append((q.x, q.y))
    return out, lamps


def footprints(F):
    """near(polygon): what stands about the airfields and may be in a plane's way."""
    zone = unary_union([g.buffer(400) for i, g, t in F["areas"] if i[1] in {c["id"] for c in FIELDS}]); shapely.prepare(zone); all = []
    for _, g, t in F["areas"]:
        b = t.get("building") or t.get("building:part")
        if (b not in (None, "no", "construction") or t.get("aeroway") in ("terminal", "hangar") and b != "construction") and layer(t) >= 0 and t.get("location") != "underground" and zone.contains(g.representative_point()): all += [p for p in flat(g) if p.area > 14]
    tree = shapely.STRtree(all); return lambda g: [all[j] for j in tree.query(g)]


def lowered(roads, dives):
    """The same roads, with a tunnel wherever one dives."""
    out, new = [], -10 ** 12
    for k, (i, c, t, n) in enumerate(roads):
        if k not in dives: out.append((i, c, t, n)); continue
        d = measure(np.asarray(c)); cuts = sorted(v for s in dives[k] for v in s); marks = [(float(s), tuple(p), q) for s, p, q in zip(d, c, n)]
        for s in cuts: new -= 1; marks.append((s, tuple(LineString(c).interpolate(s).coords[0]), new))
        marks.sort(key=lambda m: m[0]); ends = [-1.0, *cuts, float(d[-1]) + 1]
        for j, (a, b) in enumerate(zip(ends, ends[1:])):
            m = [q for q in marks if a <= q[0] <= b]
            if len(m) > 1 and m[-1][0] - m[0][0] > 0.5: out.append((i, np.array([p for _, p, _ in m]), {**t, "tunnel": "yes", "layer": "-1"} if j % 2 else t, [q for *_, q in m]))
    return out


def lawns(F, fields):
    """Grass that is kept short: every airfield in the region, as one shape, and the same with all the paving of ours as wide parallel lines, for keeping trees away."""
    A = [(g, t) for _, g, t in F["areas"] if t.get("aeroway") in ("aerodrome", "apron")]; wide = {"runway": 200, "stopway": 200, "taxiway": 75, "taxilane": 75}
    g = unary_union([LineString(c).buffer(wide[t["aeroway"]]) for _, c, t, _ in F["lines"] if t.get("aeroway") in wide and not t.get("ref", "").startswith("H")] + [g.buffer(25) for g, t in A if t["aeroway"] == "apron"]).intersection(unary_union([g for g, t in A if t["aeroway"] == "aerodrome"]))
    shapely.prepare(g); g = g.difference(unary_union([LineString(c).buffer(22) for _, c, t, _ in F["roads"] if drives(t) is not None and not under(t) and g.intersects(LineString(c))])); core = g.buffer(-25); x0, z0, x1, z1 = core.bounds; lines = []
    for z in np.arange(z0, z1, 56): q = core.intersection(LineString([(x0, z), (x1, z)])); lines += [(l, 62) for l in getattr(q, "geoms", [q]) if l.geom_type == "LineString" and l.length > 2]
    for p in flat(unary_union([f.paved for f in fields]).buffer(5).difference(unary_union([l.buffer(w / 2) for l, w in lines]))):   # what the wide lines leave over
        x0, z0, x1, z1 = p.bounds
        for z in np.arange(z0 + 2, z1, 9): q = p.intersection(LineString([(x0, z), (x1, z)])); lines += [(l, 11) for l in getattr(q, "geoms", [q]) if l.geom_type == "LineString" and l.length > 1]
    return g, lines


def airports(F, near):
    """Every field in FIELDS as something json can take, with its number of planes and moves. near(polygon): footprints of buildings that may be in the way."""
    halls, tower, jewel = terminals(F); out = []; aprons = [(g, t) for _, g, t in F["areas"] if t.get("aeroway") == "apron"]; lawn = [g for _, g, t in F["areas"] if t.get("landuse") == "grass" and g.area > 300]; num = lambda a, k=10: np.round(np.asarray(a, float) * k).astype(int)
    def steps(p, k=10): q = num(p, k); return np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()
    def ring(p, k=10):
        """A polygon as one ring, its holes cut open."""
        c = list(shapely.geometry.polygon.orient(p, -1).exterior.coords)[:-1]
        for h in sorted(p.interiors, key=lambda h: -max(x for x, _ in h.coords)):
            r = list(h.coords)[:-1]; r = r if h.is_ccw else r[::-1]
            if Polygon(r).area < 4: continue
            _, i, j = min((math.dist(u, v), i, j) for i, u in enumerate(c) for j, v in enumerate(r)); c = c[:i + 1] + r[j:] + r[:j + 1] + c[i:]
        return steps(c, k)
    for cfg in FIELDS:
        f = Field(F, cfg, near); f.aprons = [p for g, t in aprons if f.area.buffer(260).contains(g.representative_point()) for p in flat(g)]; f.fill(*f.rules())
        for s in f.taken: s["line_"] = f.airline(s)
        f.timetable(); pave, lamps = pavement(f, crossings(F, f), [p for _, H, _, P, _ in halls for p in [*H, *P]], lawn); place = {id(s): i for i, s in enumerate(f.stand)}; standing = {id(s) for s in f.taken}; kinds = list(PLANES)
        merged = shapely.ops.linemerge(unary_union([LineString(c) for k in ("taxiway", "taxilane") for _, c, *_ in f.ways[k]])); holds = []
        for i, p, t in F["aero"]:
            if t["aeroway"] != "holding_position" or not f.area.buffer(50).contains(Point(p)) or i not in f.near: continue
            r = min(f.runway.values(), key=lambda r: LineString([r["a"], r["b"]]).distance(Point(p))); g = LineString([r["a"], r["b"]]); d = g.distance(Point(p))
            if d > 190: continue
            b = f.near[i][0][0]; h = f.at[b] - f.at[i]; h = h / np.hypot(*h); q = np.array(g.interpolate(g.project(Point(p))).coords[0]) - f.at[i]; h = h if h @ q > 0 else -h; holds.append([*num(f.at[i]).tolist(), *num(h, 100).tolist()])
        def simple(p):
            d = LineString(p).simplify(0.06); return steps(np.asarray(d.coords), 20), float(LineString(p).length / d.length)
        moves = []
        for m in f.moves:
            w, stretch = simple(m["way"]); flat3 = lambda K, k: [round(float(v) * j) for r in K for v, j in zip(r, (10, k, 100))]; e = {"stand": place[id(m["stand"])], "in": int(m["back"] is None), "t": int(m["t"]), "way": w, "K": flat3([[a, b / stretch, c] for a, b, c in m["K"]], 100), "Y": [round(float(v) * 10) for r in m["Y"] for v in r]}
            if m["back"] is None: e["at"] = [round(float(m[k]), 1) for k in ("down", "off", "stop")]
            else: b, st = simple(m["back"]); e.update(back=b, Kb=flat3([[a, d / st, c] for a, d, c in m["Kb"]], 100), at=[round(float(m[k]), 1) for k in ("pushed", "ready", "roll", "lift", "end")])
            moves.append(e)
        d = {"name": cfg["name"], "cycle": cfg["cycle"], "kinds": kinds, "runways": [[*num(r["a"]).tolist(), *num(r["b"]).tolist(), round(r["width"]), *r["names"], int(n in (cfg["lands"], cfg["leaves"]))] for n, r in sorted(f.runway.items())],
             "pave": [[k, ring(p)] for k, p in pave], "lines": [steps(np.asarray(l.simplify(0.15).coords)) for l in getattr(merged, "geoms", [merged])], "lamps": steps(sorted(lamps)) if lamps else [], "holds": holds, "mouths": [[*num(p).tolist(), *num(e, 100).tolist(), round(h * 20)] for p, e, h in f.mouths],
             "stands": [[s["ref"], *num(s["nose"]).tolist(), *num(s["f"], 1000).tolist(), steps(np.asarray(s["line"].coords)), *([kinds.index(s["kind"]), s["line_"], *(s.get("turn") or [])] if id(s) in standing else [-1])] for s in f.stand],
             "bridges": [[steps(np.asarray(g.coords)), place[id(s)] if s else -1, j] for g, s, j in f.bridges()], "moves": moves}
        if cfg["name"] == "changi": d["halls"] = [[n, [ring(p) for p in H], h, [ring(p) for p in P], l] for n, H, h, P, l in halls]; d["tower"] = [round(v, 1) for v in tower]; d["jewel"] = [ring(jewel), 37]
        out.append((cfg["name"], f, d))
    return out, (halls, tower, jewel)
