"""Link HDB properties to the rendered map exported by bake_hdb.js.

Offline inputs and provenance are in outputs/island-flight/sources.md. The
independent postal check only decides eligibility. No address point or
third-party shape is copied into the game.
"""
import collections
import csv
import json
import sys
from pathlib import Path

import numpy as np
import openpyxl
import shapely as sh
from shapely.geometry import Polygon, Point, shape

from common import project


def check_points(path):
    points = collections.defaultdict(list)
    book = openpyxl.load_workbook(path, read_only=True)
    for row in book.active.iter_rows(min_row=2, values_only=True):
        if row[5] and row[1] and row[2] and row[8] and row[9]:
            points[str(row[5]).zfill(6)].append((str(row[1]), row[2], float(row[9]), float(row[8])))
    book.close()
    return points


def roads(records):
    groups = collections.defaultdict(set)
    for road, blk in records:
        groups[road].add(blk)
    sets = collections.defaultdict(list)
    for road, nums in groups.items():
        if len(nums) >= 3:
            sets[frozenset(nums)].append(road)
    return {s: names[0] for s, names in sets.items() if len(names) == 1}


def normal(name):
    table = {'AVENUE': 'AVE', 'ROAD': 'RD', 'STREET': 'ST', 'DRIVE': 'DR', 'NORTH': 'NTH', 'CENTRAL': 'CTRL',
             'CRESCENT': 'CRES', 'HEIGHTS': 'HTS', 'UPPER': 'UPP', 'BUKIT': 'BT', 'JALAN': 'JLN',
             'LORONG': 'LOR', 'COMMONWEALTH': 'C\'WEALTH', 'GARDENS': 'GDNS', 'TERRACE': 'TER',
             'CLOSE': 'CL', 'SOUTH': 'STH', 'EAST': 'E', 'WEST': 'W', 'PLACE': 'PL', 'CIRCUIT': 'CCT',
             'MOUNT': 'MT', 'PARK': 'PK', 'KAMPONG': 'KG', 'SAINT': 'ST.', 'GARDEN': 'GDN',
             'TANJONG': 'TG', 'SQUARE': 'SQ'}
    return ''.join(table.get(k, k) for k in name.split())


def prepare(polygons):
    geo = np.array(polygons, dtype=object)
    valid = sh.is_valid(geo)
    simple = valid & (sh.get_type_id(geo) == 3) & (sh.get_num_interior_rings(geo) == 0)
    # Keep malformed rings as competitors only. Never adopt one as a match.
    geo[~valid] = sh.buffer(geo[~valid], 0)
    return geo, simple


def best(candidates):
    pairs = sorted(candidates, reverse=True)
    if pairs[0][0] >= .65 and (len(pairs) == 1 or pairs[1][0] < .15):
        return pairs[0]


def match(root):
    addresses = check_points(root / 'check.xlsx')
    with (root / 'existing.json').open() as file:
        features = json.load(file)['features']
    with (root / 'property.csv').open(encoding='utf-8-sig') as file:
        props = list(csv.DictReader(file))
    # Only a unique and identical set of at least three block numbers on both sides.
    streets = roads((p['street'], p['blk_no']) for p in props)
    codes = roads((p['properties']['ST_COD'], p['properties']['BLK_NO']) for p in features)
    names = {codes[k]: streets[k] for k in streets.keys() & codes.keys()}
    rows = {(p['street'], p['blk_no']): p for p in props if p['residential'] == 'Y'}
    outline, info = [], []
    for feature in features:
        p = feature['properties']
        street, n = names.get(p['ST_COD']), p['BLK_NO']
        r = rows.get((street, n))
        if not r:
            continue
        geom = sh.transform(shape(feature['geometry']), project)
        outline.append(geom)
        pts = [pt for pt in addresses.get(p['POSTAL_COD'].zfill(6), []) if pt[0] == n]
        valid = any(normal(pt[1]) == normal(street) and geom.covers(Point(project([pt[2:]])[0])) for pt in pts)
        info.append(dict(n=n, street=street, levels=int(r['max_floor_lvl']), year=int(r['year_completed']),
                         shop=r['commercial'] == 'Y', town=r['bldg_contract_town'], x=round(geom.centroid.x),
                         z=round(geom.centroid.y), pin='checked' if valid else 'unconfirmed'))

    with (root / 'game.json').open() as file:
        game = json.load(file)
    a, good = prepare(outline)
    b, solid = prepare([Polygon(p['ring']) for p in game])
    i, j = sh.STRtree(b).query(a, predicate='intersects')
    area = sh.area(sh.intersection(a[i], b[j]))
    scores = area / (sh.area(a[i]) + sh.area(b[j]) - area)
    left, right = collections.defaultdict(list), collections.defaultdict(list)
    for u, v, t in zip(i[area >= 1], j[area >= 1], scores[area >= 1]):
        left[u].append((t, v))
        right[v].append((t, u))
    for u, candidates in left.items():
        found = best(candidates)
        if not found:
            continue
        score, v = found
        if good[u] and solid[v] and not game[v]['mh'] and best(right[v]) == (score, u):
            info[u].update(game=int(v), iou=round(score, 4))
    print(len(names), 'street pairs,', len(info), 'residential,', sum('game' in p for p in info), 'mutual matches')
    with (root / 'matches.json').open('x') as file:
        json.dump(info, file)


if __name__ == '__main__':
    match(Path(sys.argv[1]))
