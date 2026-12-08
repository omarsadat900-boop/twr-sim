# Builds real-livery assets from FlightGear 737-800YV liveries (GPL, painted from photos of the real aircraft):
#  - b738_<AL>.jpg : full UV texture for our B738 model (same UV as FG 737NG)
#  - art_<AL>.png  : paint-only side strips and fins (nose-left) for projecting onto other types (A320, A350)
import numpy as np, json, sys
from PIL import Image
from scipy import ndimage
YV='/home/user/ref/737-800YV/Models/Liveries-800/'; NG='/home/user/fg/737NG/Models/Liveries-800/THY-800.png'
OUT=sys.argv[1]
ng=np.asarray(Image.open(NG)).astype(int); SIL=ng[...,:3].max(-1)>25   # 737NG texture: black outside the UV islands
STR={'R':(4,221,57,1992),'L':(223,442,65,1992)}            # side strips: R = right side (nose right), L = left side (nose left)
FIN={'R':(1609,2034,25,684),'L':(1611,2036,1375,2034)}       # big fins
WGL=[(1607,1826,293,476),(1608,1827,1587,1768),(1735,1952,486,668),(1737,1956,1383,1564)]   # winglets
def hi(f,k=10):
    from PIL import ImageFilter
    im=Image.open(f).convert('RGBA'); W,H=im.size; big=im.resize((W*k,H*k),Image.LANCZOS); a=np.asarray(big).astype(float)
    al=np.asarray(Image.fromarray(a[...,3].astype('uint8')).filter(ImageFilter.GaussianBlur(k*0.5))).astype(float); al=np.clip((al-128)*4+128,0,255)
    return Image.fromarray(np.dstack([a[...,:3],al]).astype('uint8'))
def ajet():
    """AJet: Pegasus texture with its paint removed; navy fin and winglets with the light-blue A; big AJet titles ahead of the wing"""
    t=np.asarray(Image.open(YV+'PGT.png').convert('RGB')).astype(int); o=t.copy()
    sat=t.max(-1)-t.min(-1)
    for (r0,r1,c0,c1) in STR.values():   # erase saturated paint (titles, flag) and the registration on the fuselage strips
        s=(slice(r0,r1),slice(c0,c1)); m=(sat[s]>60)|(t[s].max(-1)<110)
        lab,n=ndimage.label(ndimage.binary_dilation(m,iterations=2))
        for i,sl in enumerate(ndimage.find_objects(lab)):
            h=sl[0].stop-sl[0].start; w=sl[1].stop-sl[1].start
            if w<=10 and h>25: continue    # keep door outlines / thin vertical lines
            mm=(lab[sl]==i+1); sub=o[s][sl]; sub[mm]=255
    r=(slice(1000,1330),slice(0,340)); o[r][sat[r]>60]=235   # Pegasus red door seals -> white
    navy=np.array([12,27,66]); img=Image.fromarray(o.astype('uint8'))
    A=hi('/home/user/twr-sim/public/liv/tkj_a.png')
    for (r0,r1,c0,c1) in list(FIN.values())+WGL:
        s=(slice(r0,r1),slice(c0,c1)); blk=t[s]; sm=sat[s]
        cl,_=ndimage.label(SIL[s]); cid=np.bincount(cl.ravel())[1:].argmax()+1; own=cl==cid   # only this island (fin boxes overlap the winglets)
        paint=(sm>22)   # yellow fin paint (and its anti-aliased edge) and the red PEGASUS / horse artwork
        paint=ndimage.binary_dilation(ndimage.binary_fill_holes(ndimage.binary_closing(paint,iterations=4)),iterations=2)&SIL[s]
        paint=paint|(ndimage.binary_dilation(paint,iterations=10)&(sm>8))
        paint&=ndimage.binary_dilation(own,iterations=12)
        sub=np.asarray(img)[s].copy(); sub[paint]=navy; arr=np.asarray(img).copy(); arr[s]=sub; img=Image.fromarray(arr)
        ys,xs=np.nonzero(paint); h=r1-r0; w=c1-c0
        # the A: centred on the painted area, 62 % of its height (winglets 45 %)
        big=(r1-r0)>300; sz=int((ys.max()-ys.min())*(0.52 if big else 0.42)); a=A.resize((int(sz*A.width/A.height),sz),Image.LANCZOS)
        ry=int(ys.min()+(ys.max()-ys.min())*(0.5 if big else 0.45)); rc=np.nonzero(paint[ry])[0]; cy=r0+ry; cx=c0+int((rc.min()+rc.max())/2)
        mask=Image.fromarray((paint*255).astype('uint8')); layer=Image.new('RGBA',(w,h)); layer.alpha_composite(a,(cx-c0-a.width//2,cy-r0-a.height//2))
        la=np.asarray(layer).copy(); la[...,3]=(la[...,3]*(paint)).astype('uint8'); base=img.convert('RGBA'); base.alpha_composite(Image.fromarray(la),(c0,r0)); img=base.convert('RGB')
    T=hi('/home/user/twr-sim/public/liv/tkj_title.png')
    # big titles above the windows, from just behind the first door: R strip nose right, L strip nose left
    th=66; tt=T.resize((int(th*T.width/T.height),th),Image.LANCZOS); base=img.convert('RGBA')
    base.alpha_composite(tt,(1650-tt.width,5)); base.alpha_composite(tt,(400,223+5)); return base.convert('RGB')
AL={'THY':lambda:Image.open(YV+'THY.png').convert('RGB'),'PGT':lambda:Image.open(YV+'PGT.png').convert('RGB'),
    'SXS':lambda:Image.open(YV+'SXS.png').convert('RGB'),'CAI':lambda:Image.open(YV+'TC-TJM.png' if False else YV+'CAI.png').convert('RGB'),'AJT':ajet}
geo={}
for k,f in AL.items():
    im=f(); im.save(f'{OUT}/b738_{k}.jpg',quality=88)
    t=np.asarray(im).astype(int); sat=t.max(-1)-t.min(-1)
    parts=[]
    for nm,box in [('fusL',STR['L']),('fusR',STR['R']),('finL',FIN['L']),('finR',FIN['R'])]:
        r0,r1,c0,c1=box; s=(slice(r0,r1),slice(c0,c1)); blk=t[s]; sil=SIL[s]
        if nm.startswith('fus'):
            m=((sat[s]>45)|((blk.max(-1)<120)&(sat[s]>15)))&sil
            lab,n=ndimage.label(ndimage.binary_dilation(m,iterations=1)); keep=np.zeros_like(m)
            for i,sl in enumerate(ndimage.find_objects(lab)):
                h=sl[0].stop-sl[0].start; w=sl[1].stop-sl[1].start
                if h<26 and w<60: continue       # registration, flags, stencils
                if w<=10: continue               # door outlines
                keep[sl]|=(lab[sl]==i+1)
            al=(ndimage.binary_dilation(keep,iterations=1)&sil)
            # the 737's fin root fillet paint along the rear crown is not part of the side livery on other types
            top=np.argmax(sil,axis=0); cols=np.nonzero(sil.any(0))[0]; nose_right=nm=='fusR'
            for cc in cols:
                rear=(cc<cols.min()+(cols.max()-cols.min())*0.35) if nose_right else (cc>cols.min()+(cols.max()-cols.min())*0.65)
                if rear: al[top[cc]:top[cc]+16,cc]=False
        else:
            cl,_=ndimage.label(sil); sil=cl==(np.bincount(cl.ravel())[1:].argmax()+1); al=ndimage.binary_dilation(sil,iterations=2)
        rgba=np.dstack([blk,al*255]).astype('uint8'); P=Image.fromarray(rgba)
        if nm.endswith('R'): P=P.transpose(Image.FLIP_LEFT_RIGHT); sil=sil[:,::-1]
        parts.append((nm,P,sil))
    # atlas: fusL / fusR stacked, fins side by side under them
    Wd=max(p[1].width for p in parts[:2]); Hf=max(p[1].height for p in parts[2:])
    atl=Image.new('RGBA',(Wd,parts[0][1].height+parts[1][1].height+Hf)); y=0; g={}
    for nm,P,sil in parts[:2]:
        atl.paste(P,(0,y)); cols=np.nonzero(sil.any(0))[0]; mid=sil[:,int(cols.mean())]; rows=np.nonzero(mid)[0]
        g[nm]=[0,y,P.width,P.height,int(cols.min()),int(cols.max()),int(rows.min()),int(rows.max())]; y+=P.height
    x=0
    for nm,P,sil in parts[2:]:
        atl.paste(P,(x,y)); rows=np.nonzero(sil.any(1))[0]; le=[];te=[]
        for r in range(rows.min(),rows.max()+1,4):
            c=np.nonzero(sil[r])[0]; le.append(int(c.min()) if len(c) else -1); te.append(int(c.max()) if len(c) else -1)
        g[nm]=[x,y,P.width,P.height,int(rows.min()),int(rows.max()),le,te]; x+=P.width
    atl.save(f'{OUT}/art_{k}.png',optimize=True); geo[k]=g
json.dump(geo['THY'],open(f'{OUT}/geo.json','w'))
print('ok', {k:[geo[k]['fusL'][:8]] for k in geo})
