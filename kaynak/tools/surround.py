# Builds data/surround.json: what stands around LTAC out to 5 NM, from Overture Maps (OpenStreetMap + Microsoft ML building
# footprints; ODbL / CDLA). Read straight from the public Overture release on S3 (GeoParquet, only the row groups whose
# bounding box touches the area). Coordinates are the local metres of ltac.json (x east, y north).
#   houses : small near-rectangular buildings as oriented boxes (drawn with a pitched tile roof)
#   polys  : every other building as its footprint, with a kind (block / industrial / hangar / tank / mosque / greenhouse)
#   names  : named buildings (hangar door side for hangars, chosen as the wall that faces the apron)
#   roads  : road centrelines outside the aerodrome fence, with a width class
#   pts    : lighting masts, power pylons (+ the lines between them), minarets, communication / water towers
# Footprints are real; heights are mostly ESTIMATED (Overture has a height for <0.1 % of them here): from floors when
# known, else from the building class and footprint size.
import json, math, re, os, sys, base64, struct, hashlib
import shapely.affinity
import numpy as np, requests, fsspec, pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc, shapely, shapely.wkb as wkb
from shapely.geometry import Point, Polygon, LineString
from shapely.strtree import STRtree
from concurrent.futures import ThreadPoolExecutor
root = sys.argv[1] if len(sys.argv) > 1 else '.'
REL = '2026-11-18.0'
CACHE = os.environ.get('OVERTURE_CACHE', '/tmp/overture')
W, S, E, N = 32.86, 40.04, 33.12, 40.21
C, R = (1100.0, 1400.0), 5 * 1852.0
d = json.load(open(root + '/data/ltac.json')); lat0, lon0 = d['origin']['lat'], d['origin']['lon']
mlat = 111132.954 - 559.822 * math.cos(2 * math.radians(lat0)); mlon = 111412.84 * math.cos(math.radians(lat0))
def L(g): return shapely.transform(g, lambda c: np.column_stack([(c[:, 0] - lon0) * mlon, (c[:, 1] - lat0) * mlat]))
BASE = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
def load(theme, typ):
    fn = f'{CACHE}/{theme}_{typ}.parquet'
    if os.path.exists(fn): return pq.read_table(fn)
    os.makedirs(CACHE, exist_ok=True); fs = fsspec.filesystem('http')
    keys = re.findall(r'<Key>([^<]*)</Key>', requests.get(BASE + f'?list-type=2&prefix=release/{REL}/theme={theme}/type={typ}/').text)
    def chk(k):
        f = pq.ParquetFile(fs.open(BASE + k, block_size=1 << 20)); md = f.metadata
        cols = {md.row_group(0).column(i).path_in_schema: i for i in range(md.row_group(0).num_columns)}
        hit = []
        for r in range(md.num_row_groups):
            rg = md.row_group(r); st = lambda c: rg.column(cols[c]).statistics
            if st('bbox.xmin').min <= E and st('bbox.xmax').max >= W and st('bbox.ymin').min <= N and st('bbox.ymax').max >= S: hit.append(r)
        return k, hit
    with ThreadPoolExecutor(32) as ex: hits = [h for h in ex.map(chk, keys) if h[1]]
    tabs = []
    for k, rgs in hits:
        t = pq.ParquetFile(fs.open(BASE + k, block_size=4 << 20)).read_row_groups(rgs); b = t.column('bbox')
        xm = pc.struct_field(b, 'xmin'); ym = pc.struct_field(b, 'ymin')
        tabs.append(t.filter(pc.and_(pc.and_(pc.greater_equal(xm, W), pc.less_equal(xm, E)), pc.and_(pc.greater_equal(ym, S), pc.less_equal(ym, N)))))
    t = pa.concat_tables(tabs); pq.write_table(t, fn); return t
def rows(theme, typ):
    for r in load(theme, typ).to_pylist():
        r['g'] = L(wkb.loads(r['geometry'])); yield r
def name(r): return ((r.get('names') or {}) or {}).get('primary')
def inR(p): return (p.x - C[0]) ** 2 + (p.y - C[1]) ** 2 < R * R
def hsh(s): return int(hashlib.md5(s.encode()).hexdigest()[:8], 16) / 0xffffffff
infra = list(rows('base', 'infrastructure'))
aero = next(r['g'] for r in infra if r['class'] == 'international_airport')
aprons = [r['g'] for r in infra if r['class'] == 'apron']; AT = STRtree(aprons)
def on_apron(x, y): p = Point(x, y); return any(aprons[i].contains(p) for i in AT.query(p))
# ---------------- local registration fixes ----------------
# The sim's Apron 7 (from the chart) sits ~100 m NE of where OSM/imagery has it, so the hangars behind it landed on its
# stands. Buildings around that apron are carried along with it: a similarity transform fitted on the 4 apron corners.
def fit_sim(src, dst):
    A = []; b = []
    for (x, y), (u, v) in zip(src, dst): A += [[x, -y, 1, 0], [y, x, 0, 1]]; b += [u, v]
    a_, b_, tx, ty = np.linalg.lstsq(np.array(A, float), np.array(b, float), rcond=None)[0]
    return lambda x, y: (a_ * x - b_ * y + tx, b_ * x + a_ * y + ty)
FIX = []
a7 = next((r['g'] for r in infra if r['class'] == 'apron' and name(r) == 'Apron 7'), None)
if a7 is not None:
    ours = [q for q in d['pavement'] if Polygon(q).buffer(0).distance(Point(600, 1800)) < 50]
    if ours:
        oc = list(Polygon(ours[0]).exterior.coords)[:-1]; sc = list(a7.minimum_rotated_rectangle.exterior.coords)[:-1]
        pairs_ = [(p_, min(oc, key=lambda q: math.dist(p_, q))) for p_ in sc]
        FIX.append((a7.buffer(160), fit_sim([p_ for p_, q in pairs_], [q for p_, q in pairs_])))
def fixpt(x, y):
    for zone, f in FIX:
        if zone.contains(Point(x, y)): return f(x, y)
    return x, y
def fixgeom(g):
    for zone, f in FIX:
        if zone.contains(g.centroid): return shapely.transform(g, lambda c: np.array([f(x, y) for x, y in c]))
    return g
# buildings that still stand on the sim's apron/taxiway surface are pushed straight back off it (6 m clear of the edge)
PAVE = (shapely.union_all([Polygon(m['o'], m['h']).buffer(0) for m in d['pave_mask']]) if d.get('pave_mask')   # the drawn surface incl. taxiway strips
        else shapely.union_all([Polygon(q).buffer(0) for q in d['pavement']]))
for r_ in d['runways']:   # and the runways themselves (drawn 1.4x wide, with stopways)
    (xa, ya), (xb, yb) = (r_['thr'][e]['xy'] for e in r_['ends']); L_ = math.hypot(xb - xa, yb - ya); ux, uy = (xb - xa) / L_, (yb - ya) / L_
    sw = r_.get('stopway', 0)
    PAVE = PAVE.union(LineString([(xa - ux * sw, ya - uy * sw), (xb + ux * sw, yb + uy * sw)]).buffer(r_['width'] * 0.7, cap_style=2))

def clear_pavement(g):
    if g.area > 30000 or g.intersection(PAVE).area < 0.02 * g.area: return g
    for _ in range(3):
        if not g.intersects(PAVE.buffer(5.9)): break
        bd = PAVE.boundary; c = g.centroid; q = bd.interpolate(bd.project(c))           # nearest edge point of the pavement
        e1 = bd.interpolate(bd.project(c) - 3); e2 = bd.interpolate(bd.project(c) + 3); ex, ey = e2.x - e1.x, e2.y - e1.y; l = math.hypot(ex, ey) or 1
        nx, ny = -ey / l, ex / l
        if PAVE.contains(Point(q.x + nx * 2, q.y + ny * 2)): nx, ny = -nx, -ny            # point the normal away from the pavement
        depth = max(((x - q.x) * -nx + (y - q.y) * -ny) for x, y in g.exterior.coords)    # deepest corner inside the edge line
        g = shapely.affinity.translate(g, nx * (depth + 6), ny * (depth + 6))
    return g
# ---------------- buildings ----------------
HOUSEC = {None, 'house', 'residential', 'detached', 'semidetached_house', 'farm', 'bungalow', 'cabin', 'shed', 'garage', 'hut', 'roof', 'stable', 'barn', 'farm_auxiliary'}
BLOCKC = {'apartments', 'school', 'college', 'university', 'dormitory', 'hotel', 'office', 'commercial', 'retail', 'civic', 'public', 'hospital', 'government', 'kindergarten', 'supermarket', 'transportation', 'train_station'}
INDC = {'industrial', 'warehouse', 'manufacture', 'factory', 'service', 'storage', 'garages', 'parking'}
houses, polys, names = [], [], []
for r in rows('buildings', 'building'):
    g = fixgeom(r['g'])
    if g.geom_type != 'Polygon' or not inR(g.centroid): continue
    g = clear_pavement(g.simplify(0.4)); A = g.area
    if A < 12: continue
    cls, nm_, k = r['class'], name(r), hsh(r['id'])
    if r['height'] and (r['height'] <= 30 or A < 400): h = float(r['height'])   # a tall height on a big footprint is a tower tagged on its base building
    elif r['num_floors']: h = r['num_floors'] * 3.2 + 0.8
    else: h = None
    kind = 1
    if h and h >= 35 and A < 300: kind = 7                                    # the control tower (OSM height on its shaft)
    elif cls == 'hangar': kind = 3; h = h or (24 if A > 5000 else 18 if A > 2000 else 12)
    elif cls == 'storage_tank': kind = 4; h = h or min(16, 0.75 * 2 * math.sqrt(A / math.pi))
    elif cls == 'mosque': kind = 5; h = h or 9
    elif cls == 'greenhouse': kind = 6; h = h or 4
    elif cls in INDC or (cls is None and A > 2500): kind = 2; h = h or (11 if A > 1500 else 8)
    elif cls in BLOCKC: h = h or (14 if cls == 'apartments' else 12)
    elif cls in HOUSEC or cls is None:
        h = h or (5.5 if A < 120 else 7 if A < 250 else 9.5 if A < 600 else 12)
        rr = g.minimum_rotated_rectangle
        if cls != 'roof' and A < 260 and A / rr.area > 0.8:
            c = list(rr.exterior.coords); e1 = np.subtract(c[1], c[0]); e2 = np.subtract(c[2], c[1])
            l1, l2 = np.hypot(*e1), np.hypot(*e2); ang = math.atan2(*(e1[::-1])) if l1 >= l2 else math.atan2(*(e2[::-1]))
            ct = rr.centroid; houses.append((ct.x, ct.y, max(l1, l2), min(l1, l2), ang, h * (0.9 + 0.2 * k))); continue
        kind = 0 if A < 400 else 1
    else: h = h or 9
    h *= 0.9 + 0.2 * k if kind in (0, 1, 2) else 1
    if not g.exterior.is_ccw: g = Polygon(list(g.exterior.coords)[::-1])
    pts = list(g.exterior.coords)[:-1]; door = -1
    if kind == 3:   # hangar door: the longest wall whose outside is apron
        best = 0
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]; ex, ey = b[0] - a[0], b[1] - a[1]; l = math.hypot(ex, ey)
            if l < 20: continue
            nx, ny = ey / l, -ex / l; mx, my = (a[0] + b[0]) / 2 + nx * 30, (a[1] + b[1]) / 2 + ny * 30
            if on_apron(mx, my) and l > best: best, door = l, i
    if nm_ or door >= 0: names.append({'i': len(polys), 'name': nm_, 'door': door})
    polys.append((kind, h, pts))
# ---------------- roads ----------------
WID = {'motorway': 2, 'trunk': 2, 'primary': 1, 'secondary': 1, 'tertiary': 1, 'residential': 0, 'unclassified': 0, 'living_street': 0, 'service': 3, 'unknown': 3, 'track': 4}
roads = []
for r in rows('transportation', 'segment'):
    g = r['g']
    if r['subtype'] != 'road' or r['class'] not in WID or not inR(g.centroid) or aero.contains(g.centroid): continue
    roads.append((WID[r['class']], list(g.simplify(1.5).coords)))
# ---------------- point features ----------------
pts = []   # [type, x, y, h]: 0 lighting mast, 1 power pylon, 2 minaret, 3 comm tower, 4 water tower
plines = []
for r in infra:
    g = r['g']; c = g.centroid
    if not inR(c): continue
    t = {'lighting': 0, 'power_tower': 1, 'minaret': 2, 'communication_tower': 3, 'mobile_phone_tower': 3, 'water_tower': 4}.get(r['class'])
    if t is not None: pts.append((t, c.x, c.y, float(r['height']) if r.get('height') else [25, 32, 28, 40, 18][t]))
    if r['class'] == 'power_line': plines.append(list(g.coords))
# ---------------- jet bridges (OSM aeroway=jet_bridge): fixed link facade end F and rotunda R, matched to stands 103-120 ----------------
jb = [list(r['g'].coords) for r in infra if dict(r.get('source_tags') or {}).get('aeroway') == 'jet_bridge']
pbb = {}
links = [c for c in jb if len(c) >= 4]
BR = [(((c[0][0] + c[-1][0]) / 2, (c[0][1] + c[-1][1]) / 2), tuple(np.mean(c[1:-1], 0))) for c in links]
stl = [s_ for s_ in d['stands'] if s_['id'].isdigit() and 103 <= int(s_['id']) <= 120]
pairs = []
for s_ in stl:
    hh = math.radians(s_['hdg']); f = (math.sin(hh), math.cos(hh)); l = (-math.cos(hh), math.sin(hh))
    ex = (s_['xy'][0] + f[0] * 42 + l[0] * 15, s_['xy'][1] + f[1] * 42 + l[1] * 15)   # rotunda roughly 42 m ahead, left of the nose
    for i, (F, Rr) in enumerate(BR): pairs.append((math.dist(ex, Rr), s_['id'], i))
used = set()
for dd, sid, i in sorted(pairs):
    if sid in pbb or i in used or dd > 40: continue
    used.add(i); F, Rr = BR[i]; pbb[sid] = {'F': [round(F[0], 1), round(F[1], 1)], 'R': [round(Rr[0], 1), round(Rr[1], 1)]}
def i16(a): return base64.b64encode(np.asarray(a, dtype='<i2').tobytes()).decode()
H = np.array([[x * 2, y * 2, l * 10, w * 10, a * 1000, h * 10] for x, y, l, w, a, h in houses]).round()
P = []; PH = []
for kind, h, p in polys: PH += [kind, round(h * 10), len(p)]; P += [round(v * 2) for q in p for v in q]
RD = []; RH = []
for w, p in roads: RH += [w, len(p)]; RD += [round(v * 2) for q in p for v in q]
out = {'source': f'Overture Maps {REL} (OpenStreetMap contributors, ODbL; Microsoft ML Buildings, CDLA); heights mostly estimated',
       'houses': i16(H.ravel()), 'polyH': PH, 'polys': i16(P), 'names': names, 'roadH': RH, 'roads': i16(RD),
       'pbb': pbb, 'pts': [[t, round(x, 1), round(y, 1), h] for t, x, y, h in pts], 'plines': [[[round(x, 1), round(y, 1)] for x, y in l] for l in plines]}
json.dump(out, open(root + '/data/surround.json', 'w'), ensure_ascii=False)
print('houses', len(houses), 'polys', len(polys), 'named', len(names), 'roads', len(roads), 'bridges', len(pbb), 'pts', len(pts), 'plines', len(plines),
      'json bytes', os.path.getsize(root + '/data/surround.json'))
