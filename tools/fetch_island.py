"""Downloads everything bake_island.py needs to build the whole-island map (see docs/island-map.md).
Usage: python fetch_island.py <work dir> [snapshot]    (needs osmium from pip, and curl)

snapshot is a dated Geofabrik extract, YYMMDD. Geofabrik keeps the first of each month for about three months and the
first of January for good, so a later rebuild may have to name a newer one. Whatever is there already is not fetched again."""
import hashlib, json, math, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

WORK = sys.argv[1]
SNAP = sys.argv[2] if len(sys.argv) > 2 else "261201"
REGION = (103.40, 1.05, 104.35, 1.68)          # west, south, east, north: Singapore, its islands and the Johor side of the strait
WIDE = (103.25, 0.66, 104.45, 1.93)            # what can be seen on the horizon; only its coastline is used
GEOFABRIK = "https://download.geofabrik.de/asia/malaysia-singapore-brunei/malaysia-singapore-brunei-%s.osm.pbf"
OVERPASS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass-api.de/api/interpreter"]
EOX = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/%d/%d/%d.jpg"   # the 2016 mosaic, the one under CC BY 4.0
AGENT = "captain-kopi-map-build/1.0"
os.makedirs(f"{WORK}/sat", exist_ok=True)


def curl(url, dest, seconds, *extra):
    """True once dest holds the whole answer."""
    part = dest + ".part"
    ok = subprocess.run(["curl", "-fsSL", "-A", AGENT, "-m", str(seconds), "--retry", "2", "-o", part, *extra, url]).returncode == 0
    if ok: os.replace(part, dest)
    elif os.path.exists(part): os.remove(part)
    return ok


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""): h.update(b)
    return h.hexdigest()


def crop(src, dst):
    """Every node inside REGION, every way that touches one, whole, and every relation that uses one of those."""
    import osmium
    w, s, e, n = REGION
    ids, ways, rels = osmium.IdTracker(), set(), set()
    for o in osmium.FileProcessor(src, osmium.osm.NODE):
        if w <= o.location.lon <= e and s <= o.location.lat <= n: ids.add_node(o.id)
    for o in osmium.FileProcessor(src, osmium.osm.WAY).with_filter(ids.contains_filter()): ways.add(o.id)
    for i in ways: ids.add_way(i)
    for o in osmium.FileProcessor(src, osmium.osm.RELATION):
        if any(m.type == "w" and m.ref in ways for m in o.members): rels.add(o.id)
    for i in rels: ids.add_relation(i)
    for o in osmium.FileProcessor(src, osmium.osm.WAY):
        if o.id in ways:
            for k in o.nodes: ids.add_node(k.ref)
    out = osmium.SimpleWriter(dst + ".part.pbf", overwrite=True)
    for o in osmium.FileProcessor(src).with_filter(ids.id_filter()): out.add(o)
    out.close(); os.replace(dst + ".part.pbf", dst)


# ---------------------------------------------------------------- OpenStreetMap
region, info = f"{WORK}/region.osm.pbf", f"{WORK}/source.json"
if not (os.path.exists(region) and os.path.exists(info) and json.load(open(info))["snapshot"] == SNAP):
    url, whole = GEOFABRIK % SNAP, f"{WORK}/country-{SNAP}.osm.pbf"
    if not curl(url + ".md5", f"{WORK}/md5.txt", 60): sys.exit(f"{url} is gone. Name a snapshot that is still there: python fetch_island.py <work dir> YYMMDD")
    want = open(f"{WORK}/md5.txt").read().split()[0]
    if not (os.path.exists(whole) and md5(whole) == want):
        print("downloading", url, flush=True)
        if not curl(url, whole, 1800) or md5(whole) != want: sys.exit("The extract did not arrive in one piece. Run this again.")
    print("cropping", flush=True); crop(whole, region)
    json.dump({"snapshot": SNAP, "url": url, "md5": want, "region": REGION}, open(info, "w"))
print("region", os.path.getsize(region))

coast = f"{WORK}/coast.json"
if not os.path.exists(coast):
    day = f"20{SNAP[:2]}-{SNAP[2:4]}-{SNAP[4:]}T00:00:00Z"
    ask = f'[out:json][timeout:90][date:"{day}"];way["natural"="coastline"]({WIDE[1]},{WIDE[0]},{WIDE[3]},{WIDE[2]});out geom;'
    for turn in range(6):
        if curl(OVERPASS[turn % len(OVERPASS)], coast, 120, "--data-urlencode", "data=" + ask) and len(json.load(open(coast))["elements"]) > 500: break
        time.sleep(5)
    else: sys.exit("No Overpass server answered. Run this again later.")
print("coast", os.path.getsize(coast))


# ---------------------------------------------------------------- satellite imagery
def tile(z, lat, lon):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def picture(p):
    z, x, y = p; f = f"{WORK}/sat/{z}_{x}_{y}.jpg"
    return os.path.exists(f) or curl(EOX % (z, y, x), f, 40)


todo = []
for z, (w, s, e, n) in ((13, (103.57, 1.12, 104.15, 1.52)), (11, (103.24, 0.70, 104.48, 1.94))):
    (x0, y0), (x1, y1) = tile(z, n, w), tile(z, s, e)
    todo += [(z, x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
with ThreadPoolExecutor(4) as pool: got = sum(pool.map(picture, todo))
print("satellite", got, "of", len(todo))
if got < len(todo): sys.exit("Some satellite pictures are missing. Run this again.")
print("ALLDONE")
