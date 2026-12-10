# Omar 2026-12-10: "biraz daha büyüt ki arkadan taksi yapan uçak kuyruğa çarpmasın", "701 yamuk", "201 neredeyse A'ya kaymış".
# Second pass after stand_fwd.py (PR #48). Run ONCE (it moves stands again if re-run).
#  - 201 back to its row (PR #48 had pushed it 25 m toward taxiway A); 701 lead-in made one straight line.
#  - Every other stand whose 2x parked tail still reaches the taxilane behind it is moved forward far enough
#    (typical 2x tail + half the 2x wingspan of an aircraft on the lane + 5 m), but never closer than a 2x nose + 3 m to a
#    building, jet-bridge rotunda/link, taxiway ahead or runway. Where the stop mark now lies past the paved edge, the apron
#    is enlarged forward: a paved slab is added in front of those stands (data "pavement"; run pavemask.py afterwards).
# Usage (repo root): python3 kaynak/tools/stand_fwd2.py kaynak/data/ltac.json kaynak/data/surround.json kaynak/public/tower.template.html
import json, math, re, sys
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
path, surr_path, tpl_path = sys.argv[1:4]
d = json.load(open(path)); surr = json.load(open(surr_path)); tpl = open(tpl_path).read()
T4 = json.loads(re.search(r'const T4=(\{.*?\});', tpl).group(1))
from surr_obst import obstacles
walls = [Polygon(b['pts']) for b in d['buildings']] + [LineString(T4['pier']), Polygon(T4['east'])] + obstacles(surr)   # + hangars from surround.json
rot = [(Point(v['R']), LineString([v['F'], v['R']])) for v in (surr.get('pbb') or {}).values()]
m = d['pave_mask'][0]; pave = Polygon(m['o'], m['h']).buffer(0)
GA = {'APRON 5', 'APRON 6'}
NEED = {'big': 2 * (37.6 - 5.1) + 36 + 5, 'ga': 2 * (32.8 - 2.6) + 28.4 + 5}   # A320 / Q400 at 2x
NOSE = {'big': 11, 'ga': 6}
def hv(h): r = math.radians(h); return (math.sin(r), math.cos(r))
nodes = {n['id']: n for n in d['taxi']['nodes']}
leadin = {e['name'].replace('STAND ', ''): e for e in d['taxi']['edges'] if e['kind'] == 'leadin'}
taxi = [LineString(e['pts']) for e in d['taxi']['edges'] if e['kind'] not in ('runway', 'leadin')]
rw = [LineString(e['pts']) for e in d['taxi']['edges'] if e['kind'] == 'runway']
S = {s['id']: s for s in d['stands']}

def stand_node(st):
    e = leadin[st['id']]
    for nid in (e['a'], e['b']):
        if math.dist((nodes[nid]['x'], nodes[nid]['y']), st['xy']) < 0.6: return e, nid
    raise SystemExit('no stand node ' + st['id'])

def set_stand(st, new, straight_from_lane=False):
    e, sn = stand_node(st)
    lane = e['b'] if e['a'] == sn else e['a']
    if straight_from_lane:
        pts = [[nodes[lane]['x'], nodes[lane]['y']], new]
        if e['a'] == sn: pts = pts[::-1]
        e['pts'] = pts
    else:
        if e['b'] == sn: e['pts'][-1] = new
        else: e['pts'][0] = new
        # keep the line straight: drop a now-collinear old stop point next to it
    e['len'] = round(sum(math.dist(a, b) for a, b in zip(e['pts'], e['pts'][1:])), 1)
    nodes[sn]['x'], nodes[sn]['y'] = new
    st['xy'] = new; st['lead_len'] = e['len']

def move_fwd(st, dx):
    e, sn = stand_node(st); f = hv(st['hdg']); xy = st['xy']
    new = [round(xy[0] + f[0] * dx, 1), round(xy[1] + f[1] * dx, 1)]
    if e['b'] == sn: e['pts'].append(new)
    else: e['pts'].insert(0, new)
    # remove the old stop point (it lies on the straight line between its neighbours)
    P = e['pts']
    if len(P) >= 3:
        i = len(P) - 2 if e['b'] == sn else 1
        a, b, c = P[i - 1], P[i], P[i + 1]
        cr = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (math.dist(a, c) or 1)
        if cr < 0.5: del P[i]
    e['len'] = round(sum(math.dist(a, b) for a, b in zip(e['pts'], e['pts'][1:])), 1)
    nodes[sn]['x'], nodes[sn]['y'] = new
    st['xy'] = new; st['lead_len'] = e['len']

# 1) 201 back into its row (PR #48 position minus its 25 m push, plus the 9 m its neighbours got)
s = S['201']; f = hv(s['hdg']); move_fwd(s, -16.0)
# 2) 701: one straight lead-in from the lane node along the stand heading (same length)
s = S['701']; e, sn = stand_node(s); lane = e['b'] if e['a'] == sn else e['a']; L0 = (nodes[lane]['x'], nodes[lane]['y'])
f = hv(s['hdg']); Lg = math.dist(L0, s['xy'])
set_stand(s, [round(L0[0] + f[0] * Lg, 1), round(L0[1] + f[1] * Lg, 1)], straight_from_lane=True)

# 3) forward moves
add = []; rep = []
nn = {st['id']: min(math.dist(st['xy'], o['xy']) for o in d['stands'] if o is not st and o['apron'] == st['apron']) for st in d['stands']}
plan = {}
for st in d['stands']:
    if st['id'] in ('201', '701') or st['apron'] in ('APRON 7', 'APRON YKK'): continue
    if st['apron'] == 'APRON 4' and st['id'] < '201': continue          # jet-bridge gates: bridges fix them
    cls = 'ga' if st['apron'] in GA else 'big'; xy = st['xy']; f = hv(st['hdg'])
    room = 200
    for k in range(0, 200):
        p = (xy[0] + f[0] * k, xy[1] + f[1] * k); P = Point(p)
        if any(w.distance(P) < 4 for w in walls) or any(R.distance(P) < 10 or Lk.distance(P) < 7 for R, Lk in rot) \
           or (k > 8 and any(t.distance(P) < 45 and t.distance(Point(xy)) > t.distance(P) + 5 for t in taxi)) \
           or any(r.distance(P) < 120 for r in rw):
            room = k; break
    plan[st['id']] = max(0, min(NEED[cls] - st['lead_len'], room - NOSE[cls] - 3))
# a row of stands (same apron, same heading) moves together so the stop marks stay in one line: the row moves as far as
# its most constrained stand allows
rows = []
for st in d['stands']:
    if st['id'] not in plan: continue
    for r in rows:
        if r[0]['apron'] == st['apron'] and abs((r[0]['hdg'] - st['hdg'] + 180) % 360 - 180) < 8: r.append(st); break
    else: rows.append([st])
for r in rows:
    dxr = math.floor(min(plan[st['id']] for st in r))
    for st in r:
        dx = min(dxr, math.floor(plan[st['id']]))
        if dx < 3: continue
        move_fwd(st, dx); rep.append((st['id'], dx, st['lead_len']))
        f = hv(st['hdg']); n = (f[1], -f[0]); xy = st['xy']; hw = nn[st['id']] / 2 + 2
        cls = 'ga' if st['apron'] in GA else 'big'
        a0, a1 = -dx - 8, NOSE[cls] + 14 + 10
        q = [(xy[0] + f[0] * a + n[0] * w, xy[1] + f[1] * a + n[1] * w) for a, w in ((a0, -hw), (a1, -hw), (a1, hw), (a0, hw))]
        add.append(Polygon(q))
        st['ext'] = 14.0
if add:
    u = unary_union(add).buffer(3, join_style=2).buffer(-3, join_style=2)
    u = u.difference(pave.buffer(-1))
    for g in ([u] if u.geom_type == 'Polygon' else list(u.geoms)):
        if g.area < 80: continue
        g = g.simplify(0.3)
        d['pavement'].append([[round(x, 1), round(y, 1)] for x, y in g.exterior.coords])
json.dump(d, open(path, 'w'), separators=(',', ':'))
for r in rep: print(*r)
print('201', S['201']['xy'], '701', S['701']['xy'], S['701']['lead_len'])
