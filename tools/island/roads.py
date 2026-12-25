"""What cars drive on: streets from one junction to the next, with their lanes, traffic lights and the height of every bridge. src/island/roads.js reads them."""
import collections, heapq
from common import *
from ground import little, road_width, under

CLASS = dict(motorway=0, trunk=1, primary=2, secondary=3, tertiary=4, motorway_link=5, trunk_link=5, primary_link=6, secondary_link=6, tertiary_link=6, residential=7, unclassified=7, living_street=7, road=7)
SPEED = [90, 70, 60, 50, 50, 50, 40, 40]       # km/h where the map has no limit
LANES = [3, 3, 3, 2, 2, 1, 1, 1]               # each way, where it has no count
DIP = 36                                       # metres before a tunnel at which cars start to go down, as in src/island/roads.js
WHOLE = 45                                     # metres: junction nodes with lights closer than this are one crossing, as where two dual carriageways meet


def drives(t):
    """What class of street a way is, or None where no cars go."""
    k = CLASS.get(t["highway"]); return None if t.get("area") == "yes" or k == 7 and t.get("access") in ("no", "private") else k


def lanes(t, k):
    """(ahead, back) of a way. Nothing comes back on a one-way street."""
    n, one = int(number(t.get("lanes"))), t.get("oneway") in ("yes", "1", "true") or t.get("junction") in ("roundabout", "circular") or t["highway"] == "motorway"
    if one or t.get("oneway") == "-1": return min(7, n or LANES[k]), 0
    f = int(number(t.get("lanes:forward"))) or max(1, (n + 1) // 2 if n else LANES[k] if k < 5 else 1); return min(7, f), min(7, max(1, n - f if n else f))


def along(line, h, span):
    """Points of a bridge where its deck bends, up or sideways: [(distance, height above the road at its foot)]. As span() in src/island/build.js and createRoads() in src/city.js."""
    n = max(2, math.ceil(line.length / 9)); return [(line.length * i / n, h(line.length * i / n)) for i in range(n + 1)]


def ease(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)


def deck(b, shipped):
    """How high a bridge's deck stands at each distance along it."""
    g = b["line"]; L = g.length; ramp = min(70, L * 0.48)
    if b["free"]: a, m, c = b["h3"]; return lambda s: 0.35 + (a + (m - a) * ease(s / ramp) if s < L / 2 else c + (m - c) * ease((L - s) / ramp))
    old = min(shipped, key=lambda o: sum(o["g"].distance(g.interpolate(f, normalized=True)) for f in (0.2, 0.5, 0.8))); l = old["g"].length; r = min(70, l * 0.48); top = old["l"] * 6 - (old["k"][0] == "f")
    def h(s):
        q = old["g"].project(g.interpolate(s)); e = 1
        if not old["a"]: e = min(e, q / r)
        if not old["b"]: e = min(e, (l - q) / r)
        return 0.35 + top * ease(e)
    return h


def streets(F, SG, B, shipped):
    """[{cls, speed, ahead, back, round, sink, deep, sig, stop, p}]: p is (x, z, height above ground) from junction to junction. The next four are for its two ends: does it go underground there, how far down are cars by then (0 to 15: fifteenths of DIP metres on the way down), what do the lights say to those who arrive (0: none), and how far short of the junction is the line to stop at."""
    shapely.prepare(SG); spans = {b["id"]: b for b in B}; old = [{**b, "g": LineString(np.reshape(b["p"], (-1, 2)))} for b in shipped]; W, mouths, at = [], set(), {}
    for i, c, t, n in F["roads"]:
        k = drives(t)
        if k is None or not SG.contains(Point(c[len(c) // 2])): continue
        if under(t) and not (t.get("tunnel") == "building_passage" and layer(t) >= 0): mouths |= {n[0], n[-1]}; continue
        if t.get("oneway") == "-1": c, n = c[::-1], n[::-1]
        f, r = lanes(t, k); v = number(t.get("maxspeed")) or SPEED[k]
        for q, p in zip(n, c): at[q] = tuple(p)
        W.append((n, (k, int(min(v, 50) if k in (5, 6) else v), f, r, t.get("junction") in ("roundabout", "circular")), i))
    use = collections.Counter(); ends = collections.defaultdict(list)
    for n, a, _ in W:
        for q in n[1:-1]: use[q] += 2
        for q in (n[0], n[-1]): use[q] += 1
    # cut at junctions, then sew together what goes on as before
    P = []
    for n, a, i in W:
        s = 0
        for j in range(1, len(n)):
            if j == len(n) - 1 or use[n[j]] > 2:
                if j > s and n[s] != n[j] or j > s + 2: P.append([[(n[s:j + 1], i)], a])
                s = j
    for x, p in enumerate(P): ends[p[0][0][0][0]].append(x); ends[p[0][-1][0][-1]].append(x)
    head, tail = lambda p: p[0][0][0][0], lambda p: p[0][-1][0][-1]
    def turn(p): p[0] = [(n[::-1], i) for n, i in p[0][::-1]]; k, v, f, r, o = p[1]; p[1] = (k, v, r, f, o)
    size = lambda p: sum(np.hypot(*(np.array(at[b]) - at[a])) for n, _ in p[0] for a, b in zip(n, n[1:]))
    for q in list(ends):
        l = ends[q]
        if len(l) != 2 or use[q] != 2 or l[0] == l[1] or q in mouths: continue
        a, b = P[l[0]], P[l[1]]
        if tail(a) != q and (tail(b) == q or not a[1][3]): a, b, l = b, a, l[::-1]     # a should end here and b set out from here
        if tail(a) != q: turn(a) if a[1][3] else None
        if head(b) != q: turn(b) if b[1][3] else None
        if tail(a) != q or head(b) != q: continue
        if a[1] != b[1] or head(a) == tail(b) or size(a) + size(b) > 1500: continue
        e = tail(b); a[0] += b[0]; P[l[1]] = None; ends[e] = [l[0] if x == l[1] else x for x in ends[e]]
    P = [p for p in P if p]; ends = collections.defaultdict(list)
    for x, p in enumerate(P): ends[head(p)].append((x, 0)); ends[tail(p)].append((x, 1))

    # The last street before a tunnel may be short: then cars are on their way down before they come to it. Not where others drive past: those stay up, and nobody turns off into that tunnel, see STEP in src/island/roads.js
    def past(q, x):
        """Can one drive over a junction without using street x?"""
        l = [(y, e, P[y][1]) for y, e in ends[q] if y != x]; return any(a != b and (u[2] if e else u[3]) and (v[3] if d else v[2]) for a, e, u in l for b, d, v in l)
    down = {q: DIP for q in mouths if q in ends}; todo = [(-DIP, q) for q in sorted(down)]
    while todo:
        r, q = heapq.heappop(todo)
        if -r < down[q]: continue
        for x, e in ends[q]:
            o = head(P[x]) if e else tail(P[x]); left = -r - size(P[x])
            if left > down.get(o, 1.2) and not past(o, x): down[o] = left; heapq.heappush(todo, (-left, o))

    # traffic lights: which junctions have them, and which way is green together
    J = {q for q, l in ends.items() if len(l) > 2}; lit = {q for q in J if q in F["signals"]}
    for x, p in enumerate(P):                                                 # lights that stand a little before the junction they are for
        n = [q for m, _ in p[0] for q in m]
        for m in (n, n[::-1]):
            d = 0
            for a, b in zip(m, m[1:]):
                d += math.dist(at[a], at[b])
                if d > 35: break
                if b in F["signals"] and m[0] in J: lit.add(m[0])
    lit = sorted(lit); tree = shapely.STRtree([Point(at[q]) for q in lit]); group = {q: q for q in lit}
    def root(q):
        while group[q] != q: q = group[q]
        return q
    for i, q in enumerate(lit):
        for j in tree.query(Point(at[q]), "dwithin", WHOLE): group[root(q)] = root(lit[j])
    crossing = collections.defaultdict(list); sig = collections.defaultdict(lambda: [0, 0])
    for q in lit: crossing[root(q)].append(q)
    for r, Q in crossing.items():
        come = []
        for q in Q:
            for x, e in ends[q]:
                p = P[x]; other = head(p) if e else tail(p)
                if not (p[1][2] if e else p[1][3]) or other in Q and size(p) < 60: continue      # nobody arrives, or it is a street within the crossing
                n = [m for l, _ in p[0] for m in l]; n = n if e else n[::-1]; a = np.array(at[n[-1]]); k = len(n) - 2
                while k > 0 and math.dist(at[n[k]], a) < 15: k -= 1
                d = a - at[n[k]]; come.append((x, e, math.atan2(d[1], d[0]), 9 - p[1][0]))
        if len(come) < 2: continue
        axis = math.atan2(sum(w * math.sin(2 * a) for *_, a, w in come), sum(w * math.cos(2 * a) for *_, a, w in come)) / 2; when = int(hash31(Q[0]) * 64)
        for x, e, a, w in come: sig[x][e] = 128 | (64 if math.cos(2 * (a - axis)) < 0 else 0) | when
    def heading(x, e):
        """Which way a street sets off from one of its ends, judged a little way in."""
        n = [m for l, _ in P[x][0] for m in l]; n = n[::-1] if e else n; a = np.array(at[n[0]]); k = 1
        while k < len(n) - 1 and math.dist(at[n[k]], a) < 12: k += 1
        d = np.array(at[n[k]]) - a; return d / (np.hypot(*d) or 1)
    half = lambda x: (P[x][1][2] + P[x][1][3]) * 1.7 + 0.5; stop = {}
    for q, l in ends.items():
        D = [heading(*w) for w in l]
        for i, w in enumerate(l):
            room = 3.0
            for j, o in enumerate(l):
                if i == j: continue
                c = float(D[i] @ D[j]); room = max(room, 4.0 if c < -0.87 else 7.0 if c > 0.87 else half(o[0]) / max(0.6, math.sqrt(1 - c * c)) + (5.5 if q in group else 2.5))
            stop[w] = min(room, 0.42 * size(P[w[0]]), 25)
    out = []
    for x, (parts, (k, v, f, r, o)) in enumerate(P):
        p = []
        for n, i in parts:
            c = [at[q] for q in n]; b = spans.get(i); q = [(*u, 0.0) for u in c]
            if b is not None:
                g = b["line"]; s = along(g, deck(b, old), None); D, H = [a for a, _ in s], [a for _, a in s]; own = sorted((g.project(Point(u)), u) for u in c); lo, hi = own[0][0], own[-1][0]
                m = [(d, u) for d, u in own] + [(d, g.interpolate(d).coords[0]) for d in D if lo + 1.5 < d < hi - 1.5 and all(abs(d - e) > 1.5 for e, _ in own)]; q = [(*u, float(np.interp(d, D, H))) for d, u in sorted(m)]
                if math.dist(q[0][:2], c[0]) > 0.5: q = q[::-1]
            p += q[1:] if p else q
        if len(p) > 1 and LineString([u[:2] for u in p]).length > 1: out.append({"cls": k, "speed": v, "ahead": f, "back": r, "round": o, "sink": [head(P[x]) in mouths, tail(P[x]) in mouths], "deep": [round(down.get(q, 0) / DIP * 15) for q in (head(P[x]), tail(P[x]))], "sig": sig[x], "stop": [stop[x, 0], stop[x, 1]], "p": p})
    return out, {"streets": len(out), "junctions": len(J), "crossings with lights": len(crossing), "going underground": sum(sum(s["sink"]) for s in out)}


def hash31(i):
    v = (int(i) * 2654435761) & 0xFFFFFFFF; v ^= v >> 15; v = (v * 2246822519) & 0xFFFFFFFF; return (v ^ v >> 13) / 2 ** 32
