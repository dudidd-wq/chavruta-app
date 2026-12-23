import sys, re, html as H, pickle, os, time, collections, json
from common import *
import refparse as P
import rv2
from targets import Resolver, SOURCE, WORK

sys.path.insert(0, SOURCE)
try:
    from chavruta import kabbalah as K
except ImportError:
    K = None

OUT=os.path.join(WORK, 'out')
TAG=re.compile(r'<(/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)', re.S)
HREF=re.compile(r'href="#/read/([a-z0-9-]+)/(\d+)"')
CMAP=str.maketrans({'״':'"','׳':"'",'“':'"','”':'"','„':'"','‘':"'",'’':"'",'\u00ad':''})
def clean_piece(s):
    s=H.unescape(s).translate(CMAP)
    s=re.sub(r'[\u0591-\u05c7]','',s)   # drop niqqud/te'amim so regexes work on pointed texts (Zohar etc.)
    return re.sub(r'\s+',' ',s)
def strip(htmltext, keep_anchors=False):
    out=[]; n=0; anchors=[]; cur=None; skip=0
    for m in TAG.finditer(htmltext or ''):
        if m.group(4) is not None:
            if skip: continue
            p=clean_piece(m.group(4))
            if p.startswith(' ') and (n==0 or out[-1].endswith(' ')): p=p[1:]
            if p: out.append(p); n+=len(p)
            continue
        close,tag,attrs=m.group(1),m.group(2).lower(),m.group(3)
        if tag=='sup':
            skip = 0 if close else 1; continue
        if tag in ('p','br','h3','h4','div','li') and n and not out[-1].endswith(' '):
            out.append(' '); n+=1
        if keep_anchors and tag=='a':
            if not close and 'ft-cite' in attrs:
                h=HREF.search(attrs)
                if h: cur=(h.group(1),int(h.group(2)),n)
            elif close and cur:
                anchors.append((cur[0],cur[1],cur[2],n)); cur=None
    return ''.join(out), anchors

PAREN=re.compile(r'\(([^()]{2,400})\)|\)([^()]{2,400})\(|\[([^\[\]]{2,400})\]')
ZOHAR_W={'zohar','tz','zh','mm','ramaz','idra','raya_mehemna','sifra_ditzniuta'}
BOOKTYPE={'ליקוטי שיחות':'sichot','תניא':'tanya'}
BOOKKEY={'ליקוטי שיחות':'ls','תורה אור':'to','ליקוטי תורה':'lt','תורת חיים':'tc','אור התורה':'oht','תניא':'tanya'}
SLUGTYPE={'likkutei-sichot':'sichot','torat-menachem':'sichot','torat-menachem-5742-5752':'sichot','torat-menachem-sk-5734-5741':'sichot','sefer-hasichot-rayatz':'sichot',
 'sefer-hasichos-5747-5750':'sichot','sefer-hasichos-5751-5752':'sichot','likutei-dibburim':'sichot','tanya':'tanya','zohar':'zohar','tikkunei-zohar':'zohar','zohar-chadash':'zohar',
 'igrot-rebbe':'igrot','igrot-rayatz':'igrot','igrot-rashab':'igrot','igrot-admur-hazaken':'igrot','igrot-admur-haemtzai':'igrot','igrot-tzemach-tzedek':'igrot','igrot-maharash':'igrot',
 'etz-chaim':'kabbalah','pri-etz-chaim':'kabbalah','pardes-rimonim':'kabbalah','shaar-hakavanot':'kabbalah','shenei-luchot-haberit':'kabbalah'}
PRI={'link':0,'chassidus':1,'kabbalah':2,'regex':3,'dh':4}

def v2_end(t,loc,nxt):
    st=loc['start']; w=loc.get('window') or ''
    ws=t.find(w,st) if w else -1
    if ws<0: ws=st+len(loc.get('token',''))
    cut=re.search(r'[.;]|\s(?:ו?ראה|וראה|ועוד|ובכ"מ)\s',w)
    e=ws+(cut.start() if cut else len(w))
    if nxt is not None: e=min(e,nxt)
    return max(e, st+len(loc.get('token','')))


def resolve_classical(resolver, key):
    """Keep legacy tree-unit targets and fill gaps using the edition maps."""
    kind, *parts = key.split(':')
    if kind == 'tm' and len(parts) == 3:
        year, part, page = parts
        if not year:
            unit = resolver.tm_unit(int(part), int(page[1:]))
            if unit is not None:
                return None, unit
        elif (volume := resolver.tm_pages.early_volume(int(year), int(part) if part else None)):
            pg = int(page[1:])
            entries = resolver.tm.get(volume, ())
            if entries and entries[0][0] <= pg <= entries[-1][0]:
                unit = resolver.tm_unit(volume, pg)
                if unit is not None:
                    return None, unit
    node = resolver.resolve_key(key)
    if not node and kind in ('sh', 'shm') and len(parts) == 3 and parts[0] and not parts[1]:
        node = resolver._legacy_yearpage(kind, int(parts[0]), int(parts[2][1:]))
    return node, None


class Ex:
    def __init__(s):
        s.R=Resolver()
        s.maps,s.oht,s.heads,s.ls_map,_=rv2.R.load_maps()
    def v2key(s,r):
        b=BOOKKEY.get(r['book'],'chassidus')
        if r.get('target_id'): return f"node:{r['slug']}:{r['target_id']}"
        parts=[b]
        for k in ('vol','section'):
            if r.get(k): parts.append(str(r[k]))
        if r.get('daf'): parts.append(f"{r['daf'][0]},{r['daf'][1]}")
        if r.get('pages'): parts.append(f"p{r['pages'][0]}")
        if r.get('perek'): parts.append(str(r['perek']))
        return ':'.join(parts) if len(parts)>1 else None
    def segment_refs(s,t,ctx,kind,src_rebbe,anchors=(),*,src_slug=None):
        """t: normalized plain text. Returns candidate refs (before overlap filtering)."""
        c=[]
        for slug,nid,a,b in anchors:
            c.append(dict(m='link',type=SLUGTYPE.get(slug,'chassidus'),key=f'node:{slug}:{nid}',start=a,end=b,conf=3,ts=slug,tn=nid,st='ok'))
        # Chassidus books (LS, TO, LT, TC, OHT, Tanya)
        try:
            res,ctx=rv2.R.resolve_note(t,s.maps,s.oht,s.heads,s.ls_map,ctx)
        except Exception:
            res=[]
        starts=[r['start'] for r in res]
        for i,r in enumerate(res):
            nxt=starts[i+1] if i+1<len(starts) else None
            end=v2_end(t,r,nxt)
            key=s.v2key(r)
            target = (r.get('slug'), r['target_id']) if r.get('target_id') else None
            if not target and r['book']=='תניא':
                target = s.R.chassidus.tanya_locus(t[r['start']+len(r['token']):end])
            if not target and r['status']=='volume_only' and r['book']=='ליקוטי שיחות':
                target = s.R.chassidus.ls_volume(r.get('vol'), r.get('window'))
            if not target and key and r.get('status') != 'no_locus':
                target = s.R.resolve_key(key)
            if target:
                key = f'node:{target[0]}:{target[1]}'
            if not target and (not key or r.get('status')=='no_locus'):
                continue
            st='ok' if target else r.get('status','unresolved')
            c.append(dict(m='chassidus',type=BOOKTYPE.get(r['book'],'chassidus'),key=key,start=r['start'],end=end,
                          conf=3 if st=='ok' and not r.get('sham') else (2 if st=='ok' else 1),ts=target[0] if target else None,tn=target[1] if target else None,st=st))
        # Kabbalah (Zohar, Tikkunim, Etz Chaim, Pardes, Shelah, ...)
        try: kr=K.find_refs(t) if K else ()
        except Exception: kr=[]
        for r in kr:
            w=r['work']; uid=r.get('uid')
            if not uid and not r.get('loc'): continue
            cat=K.W.get(w,{}).get('cat','קבלה')
            typ='zohar' if w in ZOHAR_W else ('kabbalah' if cat=='קבלה' else 'other')
            key=uid or (f"{w}:{r['loc']}" if r.get('loc') else f"{w}:?")
            nd=s.R.kab_node(key)
            c.append(dict(m='kabbalah',type=typ,key=key,start=r['start'],end=r['end'],conf=3 if uid else 1,ts=nd[0] if nd else None,tn=nd[1] if nd else None,
                          st='ok' if nd else ('canonical' if uid else 'unresolved')))
        # classical + Chabad page-style refs
        for r in P.parse_classical(t,src_rebbe,src_slug=src_slug):
            nd,tu=resolve_classical(s.R,r['key'])
            ts,tn=nd or (None,None)
            c.append(dict(m='regex',type=r['type'],key=r['key'],start=r['start'],end=r['end'],conf=r['conf'],ts=ts,tn=tn,tu=tu,
                          st='ok' if (tn or tu is not None) else 'canonical'))
        for r in P.parse_dh(t):
            ex=r['extra']; tu,n=s.R.dh_lookup(ex['dh'],ex.get('year'))
            nd = None
            if tu is None:
                tu, matches = s.R.dh_strict.lookup(ex['dh'],ex.get('year'))
                n = max(n,matches)
                if tu is None and matches == 0 and n <= 1:
                    nd, matches = s.R.dh_node(ex['dh'],ex.get('year'))
                    n = max(n,matches)
            ts,tn = nd or (None,None)
            resolved = tu is not None or tn is not None
            c.append(dict(m='dh',type='maamar',key=r['key'],start=r['start'],end=r['end'],conf=2 if resolved and ex.get('year') else 1,tu=tu,ts=ts,tn=tn,
                          st='ok' if resolved else ('ambiguous' if n>1 else 'unresolved'),nc=n))
        return c,ctx
    @staticmethod
    def pick(c):
        c=sorted(c,key=lambda r:(PRI[r['m']],r['start']))
        kept=[]
        for r in c:
            if r['end']<=r['start']: continue
            if any(not (r['end']<=k['start'] or r['start']>=k['end']) for k in kept):
                # a lower-priority parser overlapping a kept span: keep only if it is a different target type fully outside the kept token
                continue
            kept.append(r)
        return sorted(kept,key=lambda r:r['start'])
    def run_slug(s,slug):
        t0=time.time(); recs=[]; stats=collections.Counter()
        node=s.R.node; units=s.R.units; T=s.R.T
        ctx=None; last_u='x'
        for fn,p in paras(slug):
            nid=p[0]; nd=node.get(nid); su=nd[1] if nd else None
            if su is None and nd:
                # nearest unit through parent chain is already applied in nodemap; fall back to None
                pass
            reb=None
            if su is not None:
                reb=T['rebbeim'][T['books'][units[su][0]][0]]
            src_rebbe='rebbe' if reb=='הרבי' else None
            if su!=last_u: ctx={'last':{},'last_any':None}; last_u=su
            notes=p[2] if len(p)>2 and isinstance(p[2],list) else []
            for ni,nr in enumerate(notes):
                if not isinstance(nr,(list,tuple)) or len(nr)<3: continue
                t,anch=strip(str(nr[2]),True)
                if not t.strip(): continue
                stats['notes']+=1
                cands,ctx=s.segment_refs(t,ctx,'note',src_rebbe,anch,src_slug=slug)
                nid_=str(nr[0]) if str(nr[0]) else f'#{ni}'
                for r in s.pick(cands):
                    nl=str(nr[1])
                    if not nl:
                        # a block of editor's notes («הערות», «מקורות ומראה מקומות»): label = the footnote number before the span
                        fm=list(re.finditer(r'(?:^|\s)(\d{1,4}|\*\d{0,3})\)\s',t[:r['start']]))
                        nl=fm[-1].group(1) if fm else ''
                    r.update(src=nid,su=su,seg=nid_,nl=nl,lbl=t[r['start']:r['end']][:60]); recs.append(r)
            body,_=strip(str(p[1]))
            stats['paras']+=1; stats['chars']+=len(body)
            bctx={'last':{},'last_any':None}
            segs=[(m.start(1) if m.group(1) is not None else (m.start(2) if m.group(2) is not None else m.start(3)), m.group(1) or m.group(2) or m.group(3)) for m in PAREN.finditer(body)]
            seen=[]
            for off,seg in segs:
                stats['parens']+=1
                cands,bctx=s.segment_refs(seg,bctx,'body',src_rebbe,src_slug=slug)
                for r in s.pick([x for x in cands if x['m']!='kabbalah']):
                    r['start']+=off; r['end']+=off
                    if r['m']=='chassidus' and r['conf']>2: r['conf']=2   # body text (incl. OCR): rule-resolved, not author-linked
                    r.update(src=nid,su=su,seg='',nl='',lbl=body[r['start']:r['end']][:60]); recs.append(r); seen.append((r['start'],r['end']))
            # Kabbalah refs anywhere in the body (they carry their own location, so no parentheses needed)
            try: kr=K.find_refs(body) if K else ()
            except Exception: kr=[]
            if kr:
                for r in kr:
                    if not r.get('uid') and not r.get('loc'): continue
                    if any(not (r['end']<=a or r['start']>=b) for a,b in seen): continue
                    w=r['work']; uid=r.get('uid'); cat=K.W.get(w,{}).get('cat','קבלה')
                    key=uid or (f"{w}:{r['loc']}" if r.get('loc') else f"{w}:?")
                    nd2=s.R.kab_node(key)
                    recs.append(dict(m='kabbalah',type='zohar' if w in ZOHAR_W else ('kabbalah' if cat=='קבלה' else 'other'),
                        key=key,start=r['start'],end=r['end'],conf=3 if uid else 1,
                        ts=nd2[0] if nd2 else None,tn=nd2[1] if nd2 else None,st='ok' if nd2 else ('canonical' if uid else 'unresolved'),
                        src=nid,su=su,seg='',nl='',lbl=body[r['start']:r['end']][:60]))
        for r in recs:
            if r.get('tn') and r.get('tu') is None: r['tu']=s.R.unit_of(r['tn'])
            if r.get('ts')==slug and r.get('tn')==r['src']: r['self']=1
        os.makedirs(OUT,exist_ok=True)
        with open(f'{OUT}/{slug}.pkl','wb') as f:
            pickle.dump((recs,dict(stats)),f)
        return slug,len(recs),dict(stats),round(time.time()-t0,1)

_EX=None
def work(slug):
    global _EX
    if _EX is None: _EX=Ex()
    try: return _EX.run_slug(slug)
    except Exception as e:
        import traceback; return slug,-1,{'err':traceback.format_exc()[-800:]},0
if __name__=='__main__':
    import multiprocessing as mp
    sl=sys.argv[1:] or slugs()
    size={x:sum(os.path.getsize(f) for f in chunks(x)) for x in sl}
    sl=sorted(sl,key=lambda x:-size[x])
    with mp.Pool(int(os.environ.get('W','4'))) as pool:
        for r in pool.imap_unordered(work,sl):
            print(*r,flush=True)
