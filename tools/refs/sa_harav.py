#!/usr/bin/env python3
"""Resolve `sa-admur:` canonical keys to the digital Shulchan Aruch HaRav (shulchan-aruch-harav-kehot, chabadlibrary, PR #304).

  sa-admur:Orach Chaim:<siman>[:<seif>]      -> siman / seif paragraph (או"ח חלקים א-ד)
  sa-admur:Yoreh Deah|Choshen Mishpat:<siman>[:<seif>]
  sa-admur:תלמוד תורה:<perek>[:<halacha>]      -> הלכות תלמוד תורה (יו"ד)
Only exact structural matches; anything else stays canonical. Targets are text paragraphs (first leaf of a siman/perek).
"""
import re, os, sys, json
APP_DEFAULT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
SLUG='shulchan-aruch-harav-kehot'
G={'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ך':20,'ל':30,'מ':40,'ם':40,'נ':50,'ן':50,'ס':60,'ע':70,'פ':80,'ף':80,'צ':90,'ץ':90,'ק':100,'ר':200,'ש':300,'ת':400}
ORD={'ראשון':1,'שני':2,'שלישי':3,'רביעי':4}
def gem(s):
    s=re.sub(r'[\"\'״׳]','',s or '')
    if not s or any(c not in G for c in s): return None
    return sum(G[c] for c in s)
def L(p):
    with open(p, encoding='utf-8') as f:
        s = f.read()
    a = s.index('window.__D('); c = s.index(',', a)
    r = s[c+1:].rstrip().rstrip(';').rstrip(); return json.loads(r[:-1])
class SAHarav:
    def __init__(self,app=APP_DEFAULT):
        n=L(f'{app}/data/text/{SLUG}/toc.js')['n']; self.n=n
        kids=lambda i: n[i][2] if isinstance(n[i][2],list) else []
        def leaf(i):
            while kids(i): i=kids(i)[0]
            return n[i][0]
        self.m={}
        for top in kids(0):
            t=n[top][1]
            part='Orach Chaim' if t.startswith('אורח חיים') else 'Yoreh Deah' if t=='יורה דעה' else 'Choshen Mishpat' if t=='חושן משפט' else None
            if not part: continue   # קונטרס אחרון, מפתח: not addressed by sa-admur keys
            for h in kids(top):
                ht=n[h][1]
                if part=='Yoreh Deah' and 'תלמוד תורה' in ht:
                    for pk in kids(h):
                        mo=re.search(r'פרק\s+(\S+)',n[pk][1]); p=ORD.get(mo.group(1)) if mo else None
                        if not p: continue
                        self.m[('תלמוד תורה',p,None)]=leaf(pk)
                        for lf in kids(pk):
                            v=gem(n[lf][1].strip())
                            if v: self.m.setdefault(('תלמוד תורה',p,v),n[lf][0])
                    continue
                for si in kids(h):
                    mo=re.match(r'^\s*(?:סימן\s+)?([א-ת"\'״׳]+)\s',n[si][1]+' ')
                    v=gem(mo.group(1)) if mo else None
                    if not v or not kids(si): continue
                    self.m.setdefault((part,v,None),leaf(si))
                    for lf in kids(si):
                        s=gem(n[lf][1].strip())
                        if s: self.m.setdefault((part,v,s),n[lf][0])
    def resolve(self,key):
        p=key.split(':')
        if p[0]!='sa-admur' or len(p)<3: return None
        try:
            a=int(p[2]); b=int(p[3]) if len(p)>3 and p[3] else None
        except ValueError: return None
        return self.m.get((p[1],a,b))
if __name__=='__main__':
    S=SAHarav(); print(len(S.m)); 
    for k in sys.argv[1:]: print(k,S.resolve(k))
