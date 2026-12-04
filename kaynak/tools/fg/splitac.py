"""split an .ac file: keep only the named top-level kids of the world object. usage: splitac.py in.ac out.ac name1,name2 | --list"""
import sys,re
L=open(sys.argv[1],encoding='latin-1').read().split('\n')
def end(i):  # i at OBJECT line; return index after object incl kids
    j=i+1
    while True:
        if L[j].startswith('numvert'): j+=1+int(L[j].split()[1]); continue
        if L[j].startswith('numsurf'):
            n=int(L[j].split()[1]); j+=1
            for _ in range(n):
                while not L[j].startswith('refs'): j+=1
                j+=1+int(L[j].split()[1])
            continue
        if L[j].startswith('kids'):
            k=int(L[j].split()[1]); j+=1
            for _ in range(k): j=end(j)
            return j
        j+=1
w=next(i for i,l in enumerate(L) if l.startswith('OBJECT world'))
k=next(i for i in range(w,len(L)) if L[i].startswith('kids')); n=int(L[k].split()[1])
kids=[]; j=k+1
for _ in range(n):
    e=end(j); nm=next((l[5:].strip().strip('"') for l in L[j:j+5] if l.startswith('name')),''); kids.append((nm,j,e)); j=e
if sys.argv[2]=='--list': print([x[0] for x in kids]); sys.exit()
want=sys.argv[3].split(','); keep=[x for x in kids if x[0] in want]
out=L[:k]+['kids %d'%len(keep)]
for nm,a,b in keep: out+=L[a:b]
open(sys.argv[2],'w',encoding='latin-1').write('\n'.join(out)+'\n')
