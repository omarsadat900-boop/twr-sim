"""keep only the surfaces of a single-object .ac whose vertices all have x > thr. usage: clipac.py in.ac out.ac thr"""
import sys
L=open(sys.argv[1],encoding='latin-1').read().split('\n'); thr=float(sys.argv[3])
i=next(k for k,l in enumerate(L) if l.startswith('numvert')); n=int(L[i].split()[1]); V=[[float(x) for x in L[i+1+j].split()[:3]] for j in range(n)]
j=i+1+n; assert L[j].startswith('numsurf'); ns=int(L[j].split()[1]); k=j+1; keep=[]
for _ in range(ns):
    a=k
    while not L[k].startswith('refs'): k+=1
    r=int(L[k].split()[1]); refs=[int(L[k+1+q].split()[0]) for q in range(r)]; k+=1+r
    if all(V[q][0]>thr for q in refs): keep.append(L[a:k])
out=L[:j]+['numsurf %d'%len(keep)]+[x for s in keep for x in s]+L[k:]
open(sys.argv[2],'w',encoding='latin-1').write('\n'.join(out)); print('kept',len(keep),'of',ns)
