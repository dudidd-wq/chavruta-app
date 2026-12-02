#!/usr/bin/env python3
"""Haggadah shel Pesach (COL OCR): inline citations in parentheses — a targeted supplement to extract.py.

1) OCR spacing: "קטז ,א" -> "קטז, א" (same length, so spans stay valid) and the body parentheses are parsed again;
   new refs that do not overlap an existing span of the paragraph are added.
2) Shulchan Aruch without a part name, as the Haggadah cites it ("שו"ע אדה"ז סתל"ב ס"ח", "שו"ע רבינו סתע"ז ס"ג",
   "שו"ע סתע"ג ס"ל"): accepted only for simanim 1-697 (או"ח; the Haggadah cites only Orach Chaim without a part name).
   With אדה"ז/רבינו/רבנו -> sa-admur:Orach Chaim:<si>[:<se>], otherwise sa:Orach Chaim:<si>[:<se>].
Rewrites /workspace/refs-extract/out/haggadah-shel-pesach.pkl in place (run extract.py for the slug first).
"""
import sys, os, re, pickle, collections
sys.path.insert(0,'/workspace/refs-extract'); sys.path.insert(0,'/workspace/news-20261130/chavruta')
from common import paras
import extract as E
SLUG='haggadah-shel-pesach'; OUT=f'/workspace/refs-extract/out/{SLUG}.pkl'
G={'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ל':30,'מ':40,'נ':50,'ס':60,'ע':70,'פ':80,'צ':90,'ק':100,'ר':200,'ש':300,'ת':400}
def gem(s):
    s=re.sub(r'["\'״׳]','',s)
    return sum(G[c] for c in s) if s and all(c in G for c in s) else None
SA=re.compile(r'(?P<w>טושו"ע|שו"ע|שוע"ר)(?:\s+(?P<adm>אדה"ז|אדמו"ר הזקן|רבינו|רבנו))?(?:\s+או"ח)?\s+'
    r'(?:(?:סו"ס|ס"ס|ר"ס|סי\'|סימן)\s*(?P<si1>[א-ת]{0,2}"[א-ת]|[א-ת]{2,3})|ס(?P<si2>[א-ת]{0,2}"[א-ת])|(?P<si3>[א-ת]{1,2}"[א-ת]))(?![א-ת])'
    r'(?:\s*,?\s*(?:ס"|סעיף\s+|ס(?=[א-ת]{0,2}"))(?P<se>[א-ת]{1,2}"?[א-ת]?)(?![א-ת]))?')
def norm(s): return re.sub(r' ,(?=\S)',', ',s)
def main():
    recs,st=pickle.load(open(OUT,'rb'))
    ex=E.Ex(); R=ex.R
    try:
        sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from sa_harav import SAHarav; SH=SAHarav()
    except Exception: SH=None
    by=collections.defaultdict(list)
    for r in recs: by[r['src']].append(r)
    add=collections.Counter()
    for fn,p in paras(SLUG):
        nid=p[0]; nd=R.node.get(nid); su=nd[1] if nd else None
        body,_=E.strip(str(p[1])); spans=[(r['start'],r['end']) for r in by[nid] if not r['seg']]
        free=lambda a,b: not any(not (b<=x or a>=y) for x,y in spans)
        # (2) SA without part name, anywhere in the body (the OCR lost many parentheses)
        for s in SA.finditer(body):
                si=gem(s.group('si1') or s.group('si2') or s.group('si3')); se=gem(s.group('se')) if s.group('se') else None
                if not si or not (1<=si<=697) or (se and se>60): continue
                a,b=s.start(),s.end()
                if not free(a,b): continue
                adm=bool(s.group('adm')) and s.group('w')!='טושו"ע' or s.group('w')=='שוע"ר'
                key=f"{'sa-admur' if adm else 'sa'}:Orach Chaim:{si}"+(f':{se}' if se else '')
                r=dict(m='regex',type='halacha',key=key,start=a,end=b,conf=2,ts=None,tn=None,tu=None,st='canonical',src=nid,su=su,seg='',nl='',lbl=body[a:b][:60])
                recs.append(r); spans.append((a,b)); add['sa']+=1
        for m in E.PAREN.finditer(body):
            g=1 if m.group(1) is not None else (2 if m.group(2) is not None else 3)
            off=m.start(g); seg=m.group(g)
            # (1) OCR spacing
            ns=norm(seg)
            if ns==seg: continue
            cands,_=ex.segment_refs(ns,{'last':{},'last_any':None},'body',None)
            for r in ex.pick([x for x in cands if x['m']!='kabbalah']):
                a,b=off+r['start'],off+r['end']
                if not free(a,b): continue
                if r['m']=='chassidus' and r['conf']>2: r['conf']=2
                r.update(start=a,end=b,src=nid,su=su,seg='',nl='',lbl=body[a:b][:60])
                if r.get('tn') and r.get('tu') is None: r['tu']=R.unit_of(r['tn'])
                recs.append(r); spans.append((a,b)); add['ocr_spacing']+=1
    recs.sort(key=lambda r:(r['src'],r['seg'],r['start']))
    # keep extraction order = paragraph order
    order={p[0]:i for i,(fn,p) in enumerate(paras(SLUG))}
    recs.sort(key=lambda r:(order.get(r['src'],0),r['seg']!='',r['start']))
    st=dict(st); st['haggadah_supplement']=dict(add)
    pickle.dump((recs,st),open(OUT,'wb'))
    print('added',dict(add),'total',len(recs))
if __name__=='__main__': main()
