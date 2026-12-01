#!/usr/bin/env python3
"""Builds public/bg-map.js (landing page background) from kaynak/tools/bg-map.src.js + geo/geo_tr.json.
Run from the repo root: python3 kaynak/tools/build_bg_map.py"""
import json, os
root=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
d=json.load(open(os.path.join(root,'geo','geo_tr.json')))
r2=lambda ring:[[round(x,2),round(y,2)] for x,y in ring]
geo={'c':[{'tr':bool(c.get('tr')),'r':[r2(r) for r in c['r']]} for c in d['countries']],
     'a':[[a['c'],round(a['lat'],3),round(a['lon'],3)] for a in d['airports']]}
src=open(os.path.join(root,'kaynak','tools','bg-map.src.js'),encoding='utf-8').read()
out=src.replace('/*GEO*/null',json.dumps(geo,separators=(',',':')))
open(os.path.join(root,'public','bg-map.js'),'w',encoding='utf-8').write(out)
print('public/bg-map.js',len(out),'bytes')
