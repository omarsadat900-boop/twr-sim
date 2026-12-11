# Tower ground pavement outline with straight curbs (Omar 2026-11-29: "kaldirim kenarlarini duz cizgi haline getir").
# Union of the AIP pavement polygons and a constant-width strip along every taxi line (flat ends, a hull at each
# junction instead of round blobs), Apron 5 as one straight-edged slab, 30 m fillets in the inside corners,
# grass islands cut out (taxiway strips stay paved). Writes data/ltac.json "pave_mask"; rerun after moving taxi lines.
# usage: python3 kaynak/tools/pavemask.py [path/to/ltac.json]
import json,sys,math
from shapely.geometry import LineString,Polygon,MultiPoint,Point
from shapely.ops import unary_union
from collections import defaultdict
import os
src=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..','data','ltac.json'); R=55   # 2026-12-10: softer junction corners (was 30)
d=json.load(open(src)); TWYW=3.2   # Omar 2026-12-10: a notch wider again (keep equal to TWYW in tower.template.html)
pav=unary_union([Polygon(p).buffer(0) for p in d['pavement']])
holes=unary_union([Polygon(p).buffer(0) for p in d['holes']])
parts=[pav]; strips=[]; caps=defaultdict(list)
for e in d['taxi']['edges']:
  if e['kind']=='runway': continue
  w=(16 if e['kind']=='leadin' else 23)*TWYW
  ls=LineString(e['pts'])
  if ls.length<0.5: continue
  s=ls.buffer(w/2,cap_style=2,join_style=1,resolution=12)
  if s.intersection(pav).area>0.8*s.area: s=s.intersection(pav)   # lanes inside aprons: no tabs sticking out
  else:
    for end,nb,nid in ((0,1,e['a']),(-1,-2,e['b'])):
      p=e['pts'][end]; q=e['pts'][nb]; L=math.hypot(q[0]-p[0],q[1]-p[1]) or 1
      nx,ny=-(q[1]-p[1])/L*w/2,(q[0]-p[0])/L*w/2
      caps[nid]+= [(p[0]+nx,p[1]+ny),(p[0]-nx,p[1]-ny)]
  parts.append(s)
  if e['kind']=='taxiway': strips.append(s)
for l in d.get('pave_lines',[]):
  parts.append(LineString(l['pts']).buffer(l['w']*TWYW/2,cap_style=2,join_style=2))
deg=defaultdict(int)
for e in d['taxi']['edges']:
  if e['kind']!='runway': deg[e['a']]+=1; deg[e['b']]+=1
for nid,pts in caps.items():
  if len(pts)>=4: h=MultiPoint(pts).convex_hull; parts.append(h); strips.append(h)
m=unary_union(parts)
m=m.buffer(R,join_style=1,resolution=8).buffer(-R,join_style=1,resolution=8)   # fillets in the inside corners, fills small bites
m=m.union(unary_union([Polygon(d['pavement'][i]).buffer(0) for i in (2,6,9)]).convex_hull)   # Apron 5 + G strip: one straight-edged slab
m=m.difference(holes).union(unary_union(strips))   # as before: taxiway strips stay paved where they cross an island edge
# Omar 2026-12-11: the soil islands between aprons and taxiways (D2 / 200s, Apron 1-3) must stay as they were before the
# taxiways were widened in PR #64: data "islands" = those islands, always cut out again
if d.get('islands'): m=m.difference(unary_union([Polygon(h).buffer(0) for h in d['islands']]))
def clean(g):
  P=[g] if g.geom_type=='Polygon' else [q for q in g.geoms if q.geom_type=='Polygon']
  return unary_union([Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>1500 and not Polygon(r).buffer(-6).is_empty]) for p in P])
m=clean(m).simplify(0.25)
geoms=[m] if m.geom_type=='Polygon' else list(m.geoms)
out=[]
for g in geoms:
  if g.area<50: continue
  out.append({'o':[[round(x,1),round(y,1)] for x,y in g.exterior.coords[:-1]],'h':[[[round(x,1),round(y,1)] for x,y in r.coords[:-1]] for r in g.interiors if Polygon(r).area>30]})
d['pave_mask']=out
json.dump(d,open(src,'w'),separators=(',',':'))
print(len(out),'polys', sum(len(o['o'])+sum(len(h) for h in o['h']) for o in out),'verts')
