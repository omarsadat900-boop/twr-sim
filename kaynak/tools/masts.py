# Apron floodlight masts (Omar 2026-12-10): one mast in front of every stand, as at real airports; never in a taxilane or
# taxiway path, never near a runway. Writes data/ltac.json "masts": [[x, y, stand], ...]. Apron 4 gates 103-120 keep
# their masts beside the jet bridges (drawn by the tower from the bridges). Also drops the Overture/OSM lighting masts
# inside the aerodrome from data/surround.json (some stood in Apron 5's taxilanes and beside runway 21L).
# Re-run after moving stands or taxi lines.  Usage (repo root):
#   python3 kaynak/tools/masts.py kaynak/data/ltac.json kaynak/data/surround.json
import json, math, sys
from shapely.geometry import Polygon, LineString, Point
path, surr_path = sys.argv[1:3]
d = json.load(open(path)); surr = json.load(open(surr_path))
GA = {'APRON 5', 'APRON 6'}
# 2x footprint of the typical largest type per class: (length, nose gear from tip, span)
DIM = {'big': (2 * 37.6, 2 * 5.1, 2 * 35.8), 'ga': (2 * 32.8, 2 * 2.6, 2 * 28.4)}
LANE = {'big': 40.0, 'ga': 32.0}                 # mast to taxiway/taxilane centre line (half a 2x span + margin)
m = d['pave_mask'][0]; pave = Polygon(m['o'], m['h']).buffer(0)
from surr_obst import obstacles
blds = [Polygon(b['pts']).buffer(0) for b in d['buildings']] + obstacles(surr)
lanes = [(LineString(e['pts']), e['kind']) for e in d['taxi']['edges'] if e['kind'] in ('taxiway', 'taxilane')]
rwys = [LineString(e['pts']) for e in d['taxi']['edges'] if e['kind'] == 'runway']
def hv(h): r = math.radians(h); return (math.sin(r), math.cos(r))
cls = lambda s: 'ga' if s['apron'] in GA else 'big'

def in_footprint(p, s, pad=3.0):
    L, ng, sp = DIM[cls(s)]; f = hv(s['hdg']); dx, dy = p[0] - s['xy'][0], p[1] - s['xy'][1]
    a = dx * f[0] + dy * f[1]; l = dx * f[1] - dy * f[0]
    return -(L - ng) - pad <= a <= ng + pad and abs(l) <= sp / 2 + pad

def ok(p, s, placed):
    P = Point(p); c = cls(s)
    if pave.distance(P) > 40: return 'çimde çok uzak'
    if any(b.distance(P) < 4 for b in blds): return 'bina'
    if any(r.distance(P) < 150 for r in rwys): return 'pist'
    if any(l.distance(P) < (LANE['big'] if k == 'taxiway' else LANE[c]) for l, k in lanes): return 'taksi hattı'   # jets use every taxiway
    if any(in_footprint(p, o) for o in d['stands'] if o is not s): return 'komşu park'
    if any(math.dist(p, q[:2]) < 12 for q in placed): return 'başka direk'
    return None

out = []; skip = []
for s in d['stands']:
    if s['apron'] == 'APRON 4' and '103' <= s['id'] <= '120': continue
    L, ng, sp = DIM[cls(s)]; f = hv(s['hdg']); n = (f[1], -f[0]); base = max(s.get('ext', 14) + 11, ng + 8)
    got = None; why = None
    for a in list(range(int(base), int(base) + 30, 3)) + list(range(int(base) - 3, int(ng) + 5, -3)):
        for l in (0, 6, -6, 12, -12):
            p = (s['xy'][0] + f[0] * a + n[0] * l, s['xy'][1] + f[1] * a + n[1] * l)
            why = ok(p, s, out)
            if not why: got = p; break
        if got: break
    if got: out.append([round(got[0], 1), round(got[1], 1), s['id']])
    else: skip.append((s['id'], why))
d['masts'] = out
json.dump(d, open(path, 'w'), separators=(',', ':'))
X0, X1, Y0, Y1 = -450, 2650, -700, 3450
before = len(surr['pts'])
surr['pts'] = [p for p in surr['pts'] if not (p[0] == 0 and X0 < p[1] < X1 and Y0 < p[2] < Y1)]
json.dump(surr, open(surr_path, 'w'), ensure_ascii=False)
print(len(out), 'masts;', before - len(surr['pts']), 'OSM masts removed; no room:', skip)
