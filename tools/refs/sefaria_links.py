#!/usr/bin/env python3
"""Paragraph-level source links for the Sefaria-hosted corpora, from Sefaria's `api/links` ($0, no AI).

Each Sefaria corpus in data/text is aligned paragraph-by-paragraph with the Sefaria section structure
(api/shape; aligned only when the paragraph count equals the section count, Talmud-style daf addressing
converted, and text spot-checks match). For every link whose other side is an earlier canonical source
(Tanakh, Bavli/Yerushalmi, Mishnah/Avot, Tosefta, Midrash, Zohar/Tikkunim/Zohar Chadash) one row is added:
method `sefaria`, note_id '' (paragraph-level), start=end=0, label = Hebrew Sefaria ref, `sefaria` = target ref path.
Rows duplicating a key already extracted for the same paragraph are skipped.
Writes JSON lines {"slug":..,"row":[...]} for targeted_refresh.py --extra.

  python3 tools/refs/sefaria_links.py --work /workspace/refs-sefaria-e5-20261202 --out rows.jsonl
"""
import sys, os, json, re, glob, hashlib, pickle, argparse, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from targeted_refresh import L, TYPES, METHODS, STATUS, load_layer
ap=argparse.ArgumentParser(); ap.add_argument('--app',default='.'); ap.add_argument('--work',required=True); ap.add_argument('--out',required=True)
ap.add_argument('--report',default='')
a=ap.parse_args(); app=os.path.abspath(a.app); W=a.work
TALMUD={'tikkunei-zohar':0,'mikdash-melekh':1,'ramaz-on-zohar':1}   # Talmud-addressed (daf/amud) level in the Sefaria address
def daf(k): k=int(k); return f'{(k+1)//2}{"a" if k%2 else "b"}'
def conv(slug,sec):
    if slug not in TALMUD: return sec
    t,loc=sec.rsplit(' ',1); parts=loc.split(':'); i=TALMUD[slug]; parts[i]=daf(parts[i]); return t+' '+':'.join(parts)
def fn(ref): return hashlib.md5(ref.encode()).hexdigest()+'.json'
plan=json.load(open(f'{W}/sef/plan.json'))
ZFAM={'zohar','zohar-sulam','tikkunei-zohar','zohar-chadash','zohar-hebrew-translation'}
# section -> nid per slug (converted addressing)
sec2nid={s:{conv(s,sec):nid for nid,sec in lst} for s,lst in plan.items()}
nid2u,node=pickle.load(open('/workspace/refs-extract/nodemap.pkl','rb'))
def unit(n):
    nd=node.get(n); return nd[1] if nd and nd[1] is not None else -1
# Zohar: (parasha, section) -> (vol, amud) for the canonical key
sys.path.insert(0,'/workspace/news-20261130/chavruta')
from chavruta import kabbalah as K
zkey={}
for (vol,am),z in sorted(K.zohar_amudim().items(), key=lambda t:(t[0][0],t[0][1])):
    m=re.match(r'^Zohar, (.+?) (\d+):(\d+)$',z['ref'])
    if m: zkey.setdefault((m.group(1),int(m.group(2))),f'zohar:{vol}:{am}')
def split_ref(r):
    r=r.split('-')[0] if re.search(r'\d-\d',r) else r
    m=re.match(r'^(.*?) (\d+[ab]?(?::\d+)*)$',r)
    return (m.group(1),m.group(2)) if m else (r,'')
def path(r):
    t,loc=split_ref(r); return t.replace(' ','_')+('.'+loc.replace(':','.') if loc else '')
def target(x):
    """-> (type, key, t_slug, t_nid) or None"""
    c=x.get('category'); r=x['ref']; t,loc=split_ref(r)
    if not loc: return None
    p=loc.split(':')
    if c=='Tanakh': return ('tanakh',f'tanakh:{t}:'+':'.join(p[:2]),None,0)
    if c=='Talmud':
        if t.startswith('Jerusalem Talmud '): return ('yerushalmi',f'yerushalmi:{t[17:]}:'+':'.join(p[:2]),None,0)
        if re.match(r'^\d+[ab]$',p[0]): return ('shas',f'shas:{t}:{p[0]}',None,0)
        return None
    if c=='Mishnah':
        if t=='Pirkei Avot': return ('mishna','mishna:Avot:'+':'.join(p[:2]),None,0)
        if t.startswith('Mishnah '): return ('mishna',f'mishna:{t[8:]}:'+':'.join(p[:2]),None,0)
        return None
    if c=='Tosefta' and t.startswith('Tosefta '): return ('tosefta',f'tosefta:{t[8:]}:'+':'.join(p[:2]),None,0)
    if c=='Midrash': return ('midrash',f'midrash:{t}:'+':'.join(p[:2]),None,0)
    if c=='Kabbalah':
        if t.startswith('Zohar, '):
            par=t[7:]; n=sec2nid['zohar'].get(f'{t} {p[0]}')
            k=zkey.get((par,int(p[0]))) or (f'node:zohar:{n}' if n else None)
            return ('zohar',k,'zohar' if n else None,n or 0) if k else None
        if t=='Tikkunei Zohar' and re.match(r'^\d+[ab]$',p[0]):
            n=sec2nid['tikkunei-zohar'].get(f'{t} {p[0]}'); return ('zohar',f'tz:{p[0]}','tikkunei-zohar' if n else None,n or 0)
        if t.startswith('Zohar Chadash, '):
            n=sec2nid['zohar-chadash'].get(f'{t} {p[0]}')
            return ('zohar',f'node:zohar-chadash:{n}' if n else f'zh:{t[15:]}:{p[0]}','zohar-chadash' if n else None,n or 0)
    return None
idx,rows=load_layer(app)
have=collections.defaultdict(set)
for s in plan:
    for ch,r in rows.get(s,[]): have[(s,r[0])].add(r[7])
# link files per request
reqfile={}
for s,lst in plan.items():
    src='zohar' if s=='zohar-sulam' else s
    for nid,sec in lst:
        t,loc=sec.rsplit(' ',1); reqfile.setdefault(src,set()).add(t+' '+loc.split(':')[0] if ':' in loc else t)
links={}
for src,reqs in reqfile.items():
    L_=[]
    for q in sorted(reqs):
        d=json.load(open(f'{W}/sef/links/{fn(q)}'))
        assert isinstance(d,list),(q,str(d)[:100])
        L_+=d
    links[src]=L_
st=collections.Counter(); per=collections.defaultdict(collections.Counter); out=[]
for s in plan:
    src='zohar' if s=='zohar-sulam' else s
    seen=set()
    for x in links[src]:
        st['links']+=1
        an=x.get('anchorRef') or ''
        an=an.split('-')[0] if re.search(r'\d-\d',an) else an
        nid=None; cand=an
        while True:
            nid=sec2nid[src].get(cand)
            if nid or ':' not in cand.rsplit(' ',1)[-1]: break
            cand=cand.rsplit(':',1)[0]
        if not nid:
            # depth-1 segment-per-paragraph texts: anchor 'Title 5' is itself a section; else unmapped
            st['anchor_unmapped']+=1; continue
        if s=='zohar-sulam':   # same Sefaria sections as zohar, own paragraph ids
            nid=sec2nid[s].get(cand)
            if not nid: st['anchor_unmapped']+=1; continue
        tg=target(x)
        if not tg: per[s]['skip_category_'+str(x.get('category'))]+=1; continue
        if s in ZFAM and tg[0]=='zohar': per[s]['skip_zohar_family_crossref']+=1; continue
        typ,key,ts,tn=tg
        if not key: per[s]['skip_nokey']+=1; continue
        if key in have[(s,nid)]: per[s]['dup_existing']+=1; continue
        if (nid,key) in seen: per[s]['dup_link']+=1; continue
        seen.add((nid,key))
        if ts==s and tn==nid: continue
        tu=unit(tn) if tn else -1
        row=[nid,unit(nid),'','',0,0,TYPES.index(typ),key,2,METHODS.index('sefaria'),STATUS.index('ok' if tn else 'canonical'),ts if tn else None,tn or 0,tu,(x.get('sourceHeRef') or x['ref'])[:60],path(x['ref'])]
        out.append({'slug':s,'row':row}); per[s]['added']+=1; per[s]['added_'+typ]+=1
        if tn: per[s]['added_resolved']+=1
with open(a.out,'w',encoding='utf-8') as f:
    for o in out: f.write(json.dumps(o,ensure_ascii=False)+'\n')
rep={'totals':dict(st),'added':len(out),'per_slug':{s:dict(v) for s,v in per.items()}}
print(json.dumps({'totals':dict(st),'added':len(out),'per_slug_added':{s:v['added'] for s,v in per.items()}},ensure_ascii=False,indent=1))
if a.report: json.dump(rep,open(a.report,'w'),ensure_ascii=False,indent=1)
