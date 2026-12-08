# Omar 2026-12-08: "apronlardaki park çizgileri çok kısa ve geride" — the aircraft are drawn 2x life size in the
# tower (TRAFFIC_SCALE) and anchored on the nose wheel, so parked tails stuck out into the apron taxilanes and
# taxiing aircraft scraped them. This moves every stand's stop mark (nose-wheel stop point) forward along its
# heading, toward the terminal / apron edge, as far as the room ahead allows, and extends its lead-in line to it.
#
# Room ahead ends at: the paved edge, a building, the Apron 4 terminal facade, a jet-bridge rotunda or fixed link
# on the stand axis, or a taxiway/taxilane ahead (so a parked nose stays clear of aircraft passing in front).
# The stop mark keeps the 2x nose (+ margin) clear of that, and moves no further than needed for the 2x tail of a
# typical type to clear the wing of a 2x aircraft of the same type passing on the taxilane behind it.
#
# Also writes st.ext = length of the painted line continued past the stop mark (tower), so it stays on the pavement.
# Usage (repo root): python3 kaynak/tools/stand_fwd.py kaynak/data/ltac.json kaynak/data/surround.json kaynak/public/tower.template.html
import json, math, re, sys
from shapely.geometry import Polygon, LineString, Point

path, surr_path, tpl_path = sys.argv[1:4]
d = json.load(open(path)); surr = json.load(open(surr_path)); tpl = open(tpl_path).read()
m = d['pave_mask'][0]; pave = Polygon(m['o'], m['h']).buffer(0).buffer(0.5)
T4 = json.loads(re.search(r'const T4=(\{.*?\});', tpl).group(1))
walls = [Polygon(b['pts']) for b in d['buildings']] + [LineString(T4['pier']), Polygon(T4['east'])]
pbb = surr.get('pbb') or {}
rot = [(Point(v['R']), LineString([v['F'], v['R']])) for v in pbb.values()]
S = 2.0                                     # TRAFFIC_SCALE
GA = {'APRON 5', 'APRON 6'}
# typical type per apron: (length, nose gear from tip, span)
TYP = {'big': (37.6, 5.1, 35.8), 'ga': (32.8, 2.6, 28.4)}
NOSE = {'big': 12.0, 'ga': 6.0}             # 2x nose overhang ahead of the nose wheel (largest type that uses it)
MARGIN = 6.0
TAXI_THR = {'big': 45.0, 'ga': 35.0}        # keep the stop mark this far from a taxiway/taxilane ahead

def hv(h): r = math.radians(h); return (math.sin(r), math.cos(r))
taxi_pts = []
for e in d['taxi']['edges']:
    if e['kind'] in ('runway', 'leadin'): continue
    p = e['pts']
    for a, b in zip(p, p[1:]):
        L = math.dist(a, b); n = max(1, int(L / 2))
        for i in range(n + 1): taxi_pts.append((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n))

nodes = {n['id']: n for n in d['taxi']['nodes']}
leadin = {e['name'].replace('STAND ', ''): e for e in d['taxi']['edges'] if e['kind'] == 'leadin'}
report = []
for st in d['stands']:
    cls = 'ga' if st['apron'] in GA else 'big'
    xy = st['xy']; f = hv(st['hdg'])
    ahead = [q for q in taxi_pts if (q[0] - xy[0]) * f[0] + (q[1] - xy[1]) * f[1] > 8]
    pave_room = room = None
    for k in range(0, 250):
        p = (xy[0] + f[0] * k, xy[1] + f[1] * k); P = Point(p)
        hit_wall = (not pave.contains(P)) or any(w.distance(P) < 1.5 for w in walls)
        if pave_room is None and hit_wall: pave_room = k
        hit = hit_wall or any(R.distance(P) < 10 or Lk.distance(P) < 7 for R, Lk in rot) \
              or any(math.dist(p, q) < TAXI_THR[cls] for q in ahead)
        if room is None and hit: room = k
        if room is not None and pave_room is not None: break
    room = 250 if room is None else room; pave_room = 250 if pave_room is None else pave_room
    L, ng, sp = TYP[cls]; need = S * (L - ng) + sp + 5
    dx = max(0.0, min(room - NOSE[cls] - MARGIN, need - st['lead_len']))
    dx = math.floor(dx * 2) / 2
    if dx < 3: dx = 0.0
    new = [round(xy[0] + f[0] * dx, 1), round(xy[1] + f[1] * dx, 1)]
    left = pave_room - dx
    st['ext'] = float(max(0, min(14, math.floor(left - 9))))
    if dx > 0:
        e = leadin.get(st['id'])
        sn = None
        for nid in (e['a'], e['b']):
            n = nodes[nid]
            if math.dist((n['x'], n['y']), xy) < 0.6: sn = nid
        assert sn is not None, st['id']
        if e['b'] == sn: e['pts'].append(new)
        else: e['pts'].insert(0, new)
        # drop the old stop point when it is now just a point on a straight line
        e['len'] = round(sum(math.dist(a, b) for a, b in zip(e['pts'], e['pts'][1:])), 1)
        nodes[sn]['x'], nodes[sn]['y'] = new
        st['xy'] = new; st['lead_len'] = e['len']
    report.append((st['id'], st['apron'], room, pave_room, dx, st['lead_len'], st['ext']))

json.dump(d, open(path, 'w'), separators=(',', ':'))
for r in report: print(*r)
