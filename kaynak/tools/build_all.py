import json,sys
w=sys.argv[1]
d=json.load(open(w+'/data/ltac.json'))
geo=json.load(open('geo/geo_tr.json'))
wx=open(w+'/public/wx.js').read()
net=open(w+'/public/net.js').read()
models=open(w+'/public/models.js').read()
gltf=open(w+'/public/GLTFLoader.js').read()
import os
terr=open(w+'/data/terrain.json').read() if os.path.exists(w+'/data/terrain.json') else 'null'
grnd=open(w+'/data/ground.json').read() if os.path.exists(w+'/data/ground.json') else 'null'
surr=open(w+'/data/surround.json').read() if os.path.exists(w+'/data/surround.json') else 'null'
D=json.dumps(d,separators=(',',':')); G=json.dumps(geo,separators=(',',':'),ensure_ascii=False)
for name in ['pilot','tower']:
    t=open(f'{w}/public/{name}.template.html').read()
    t=t.replace('/*__GLTF__*/',gltf).replace('/*__MODELS__*/',models).replace('/*__WX__*/',wx).replace('/*__NET__*/',net).replace('__GEO__',G).replace('__DATA__',D).replace('__TERRAIN__',terr).replace('__GROUND__',grnd).replace('__SURROUND__',surr)
    open(f'{w}/public/{name}.html','w').write(t)
t=open(w+'/public/chart.template.html').read(); open(w+'/public/chart.html','w').write(t.replace('__DATA__',D))
