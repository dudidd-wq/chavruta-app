import sys,re,pickle,collections
sys.path.insert(0,'/workspace/refs-extract')
from common import *
def build():
    T,units=pickle.load(open('/workspace/refs-extract/tree.pkl','rb'))
    nid2u={}
    for i,u in units.items():
        for f in (u[9],u[8]):
            m=re.match(r'^(?:cl:|pdf:|hb:|tm:|mm:)?(\d{9,10})$',str(f))
            if m:
                nid2u.setdefault(int(m.group(1)),i)
    # text toc: node -> (slug, parent)
    node={}   # nid -> (slug, unit or None, title)
    for s in slugs():
        try: n=L(f'{APP}/data/text/{s}/toc.js')['n']
        except Exception: continue
        par={}
        for idx,rec in enumerate(n):
            if isinstance(rec[2],list) if len(rec)>2 else False:
                for c in rec[2]: par[c]=idx
        for idx,rec in enumerate(n):
            j=idx; u=None
            while j is not None:
                u=nid2u.get(n[j][0])
                if u is not None: break
                j=par.get(j)
            node[rec[0]]=(s,u,rec[1],par.get(idx))
    return T,units,nid2u,node
if __name__=='__main__':
    T,units,nid2u,node=build()
    pickle.dump((nid2u,node),open('/workspace/refs-extract/nodemap.pkl','wb'))
    print('nid2u',len(nid2u),'nodes',len(node),'with unit',sum(1 for v in node.values() if v[1] is not None))
    c=collections.Counter(); t=collections.Counter()
    for nid,(s,u,ti,p) in node.items():
        t[s]+=1; c[s]+= u is not None
    for s in sorted(t,key=lambda s:-t[s]): print(s,t[s],c[s])
