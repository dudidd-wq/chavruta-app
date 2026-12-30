"""Resolve canonical keys to reader nodes (slug, nid) and tree units."""
import collections
import json
import os
import pickle
import re
import sys

from canon_targets import CanonTargets
from common import APP, paras
from refparse import gem, igrot_headers, letter_value, normalize_quotes, num, year_value
from sa_harav import SAHarav, SLUG as SA_HARAV_SLUG
from toc_targets import DiburHamatchil, SeriesPages, SichotKodesh, ToratMenachemPages, kids, one, title, toc, toc_dh
from chassidus_toc import ChassidusToc, parsha
from kabbalah_toc import KabbalahToc
from vendor.resolve_v2 import PARSHA_TO_SEFER

WORK = os.environ.get('CHAVRUTA_REFS_WORK', '/workspace/refs-extract')
SOURCE = os.environ.get('CHAVRUTA_SOURCE', '/workspace/news-20261130/chavruta')

def para_ids(slug): return [p[0] for _,p in paras(slug)]

class Targets:
    """Reader destinations available without the extraction artifacts."""

    def __init__(self, tree=None, units=None, node=None):
        self.T = tree if tree is not None else {'genres': []}
        self.units = units if units is not None else {}
        self.node = node if node is not None else {}
        self.zam, self.zsec = {}, {}
        self._shaar_perek('etz-chaim','ec'); self._shaar_perek('pardes-rimonim','pardes'); self._tz()
        self._yearpage(); self._tm(); self._igrot(); self._dh()
        self._kab_extra()
        self.series = SeriesPages()
        self.sk = SichotKodesh()
        self.tm_pages = ToratMenachemPages()
        self.chassidus = ChassidusToc()
        self.kabbalah = KabbalahToc()
        self.dh_toc = toc_dh()
        self.sa_harav = SAHarav(APP)

    def resolve_key(self, key, label=None):
        """Resolve an existing canonical key without assuming omitted context."""
        kind, *parts = key.split(':')
        try:
            if kind == 'sk' and len(parts) == 2 and parts[1]:
                return self.sk.lookup(int(parts[0]), int(parts[1]), label)
            if kind in ('shm', 'sh', 'tm') and len(parts) in (3, 4):
                *series, year, part, page = parts
                if not re.fullmatch(r'p[1-9]\d*', page):
                    return None
                year, part, page = int(year) if year else None, int(part) if part else None, int(page[1:])
                if kind == 'tm' and not series:
                    return self.tm_pages.lookup(year, part, page)
                return self.series.lookup(kind, year, page, part, series[0] if series else None)
            if kind == 'igrot' and len(parts) == 3:
                author, vol, locus = parts
                volume = int(vol) if vol else None
                if letter := re.fullmatch(r'letter([1-9]\d*)', locus):
                    return self.igrot_letter(author, volume, int(letter[1]))
                if page := re.fullmatch(r'p([1-9]\d*)', locus):
                    return self.igrot_page(author, volume, int(page[1]))
                return None
            if kind == 'dh' and 1 <= len(parts) <= 2:
                hd = parts[0]
                year = int(parts[1]) if len(parts) == 2 else None
                if year is None and label:
                    lbl = normalize_quotes(label)
                    if 'עת"ר' in lbl and hd.endswith(' עת ר'):
                        hd, year = hd[:-5].strip(), 5670
                    elif 'עטר"ת' in lbl and hd.endswith(' עטר ת'):
                        hd, year = hd[:-6].strip(), 5679
                return self.dh_node(hd, year)[0]
            if kind == 'ls' and len(parts) >= 2 and parts[0].isdigit() and re.fullmatch(r'p[1-9]\d*', parts[-1]):
                return self.chassidus.ls_page(int(parts[0]), int(parts[-1][1:]))
            if kind == 'ls' and len(parts) == 1 and label:
                match = re.match(r'^[ובלכמשה]{0,2}(?:לקו"ש|ליקוטי שיחות|לקוטי שיחות)(?![א-ת])',
                                 normalize_quotes(label))
                if match:
                    return self.chassidus.ls_volume(int(parts[0]), label[match.end():])
                return None
            if kind == 'tanya':
                if label:
                    match = re.match(r'^[ובלכמשה]{0,2}תניא(?![א-ת])', normalize_quotes(label))
                    if match:
                        hit = self.chassidus.tanya_locus(label[match.end():])
                        if hit:
                            return hit
                if len(parts) == 1 and (folio := re.fullmatch(r'(\d+),([12])', parts[0])):
                    return self.chassidus.tanya_folio(int(folio[1]), int(folio[2]))
                return None
            if kind == 'sa-admur' and len(parts) >= 2:
                sa_key = key
                if parts[0] in ('ת"ת שלו', 'ת"ת', 'תלמוד תורה שלו'):
                    sa_key = 'sa-admur:תלמוד תורה:' + ':'.join(parts[1:])
                tn = self.sa_harav.resolve(sa_key)
                return (SA_HARAV_SLUG, tn) if tn else None
            if kind in ('oht', 'lt', 'to', 'tc'):
                volume = int(parts.pop(0)) if parts and parts[0].isdigit() else None
                section = parts.pop(0) if parts and not re.fullmatch(r'(?:\d+,[1-4]|p\d+)', parts[0]) else None
                # The vendor sometimes reads סע"ב (end of side b) or a Bereshit folio twice,
                # or appends a trailing page number from a nearby citation.
                if kind == 'oht' and len(parts) == 2:
                    norm_lbl = normalize_quotes(label or '')
                    fm = re.fullmatch(r'(\d+),([12])', parts[0])
                    pm = re.fullmatch(r'p(\d+)', parts[1])
                    if fm and pm:
                        f_num, s_num = int(fm[1]), int(fm[2])
                        side = re.search(r"""([א-ת]{1,5})\s*,\s*[סר]ע"([אב])(?:\s+ואילך)?\s*\)?\s*$""", norm_lbl)
                        sec_p = parsha(section) if section else ''
                        is_ber = sec_p == 'בראשית' or PARSHA_TO_SEFER.get(sec_p) == 'בראשית' or sec_p == 'חנוכה'
                        if side and parts == [f"{num(side[1])},{num(side[2])}", f"p{num(side[2])}"]:
                            parts.pop()
                        elif is_ber and any(
                            num(m[1]) == f_num and num(m[2]) == s_num
                            for m in re.finditer(r'([א-ת]{1,5})\s*,\s*(?:[סר]?ע")?([אב])(?![א-ת])', norm_lbl)
                        ):
                            parts.pop()
                if len(parts) != 1:
                    return None
                if kind == 'oht' and re.fullmatch(r'p\d+', parts[0]):
                    return self.chassidus.oht_page(section, volume, int(parts[0][1:]))
                if kind == 'oht' and (folio := re.fullmatch(r'(\d+),([12])', parts[0])):
                    return self.chassidus.oht_folio(section, volume, int(folio[1]), int(folio[2]))
                if kind != 'oht' and (folio := re.fullmatch(r'(\d+),([1-4])', parts[0])):
                    return self.chassidus.folio(kind, section, volume, int(folio[1]), int(folio[2]))
                return None
        except ValueError:
            return None
        return self.kab_node(key, label=label)

    def canon_target(self, key):
        """Phase 1: Tanakh / Bavli / Yerushalmi / Mishnah / Rambam key -> internal chitas-reader target or None."""
        if getattr(self, '_canon', None) is None:
            self._canon = CanonTargets()
        return self._canon.resolve(key)

    # ---------- Kabbalah ----------
    def _zohar(self):
        sys.path.insert(0, SOURCE)
        from chavruta import kabbalah as K

        with open(f'{SOURCE}/data/tree/kabbalah/sefaria/shape_Zohar.json', encoding='utf-8') as f:
            sh = json.load(f)
        ids=sorted(para_ids('zohar')); k=0; self.zsec={}
        for c in sh[0]['chapters']:
            par=c['title'].split(', ',1)[1]
            for s in range(1,c['length']+1):
                if k<len(ids) and par!='Addenda': self.zsec[(par,s)]=ids[k]
                k+=1
        self.zam=K.zohar_amudim()
    def _shaar_perek(self,slug,wid):
        n=toc(slug); m={}
        for i,r in enumerate(n):
            mt=re.match(r'^שער\s+(\S+)$',r[1] or '')
            if mt and kids(n,i):
                sh=gem(mt.group(1))
                for c in kids(n,i):
                    mp=re.match(r'^פרק\s+(\S+)$',n[c][1] or '')
                    if mp: m[(sh,gem(mp.group(1)))]=n[c][0]
        setattr(self,'map_'+wid,m)
    def _tz(self):
        n=toc('tikkunei-zohar'); self.map_tz={}
        for r in n:
            mt=re.match(r'^דף\s+(\S+)$',r[1] or '')
            if mt and len(r)>2 and isinstance(r[2],list): self.map_tz[gem(mt.group(1))]=r[0]
    def kab_node(self,uid,label=None):
        p=uid.split(':')
        try:
            if p[0]=='zohar':
                z=self.zam.get((int(p[1]),p[2]))
                if not z: return None
                m=re.match(r'^Zohar, (.+?) (\d+):(\d+)$',z['ref'])
                if m:
                    nid=self.zsec.get((m.group(1),int(m.group(2))))
                    return ('zohar',nid) if nid else None
            if p[0]=='tz':
                nid=self.map_tz.get(int(re.match(r'\d+',p[1]).group(0)))
                return ('tikkunei-zohar',nid) if nid else None
            if p[0]=='ec' and len(p)==3:
                nid=self.map_ec.get((int(p[1]),int(p[2]))); return ('etz-chaim',nid) if nid else None
            if p[0]=='pardes' and len(p)==3:
                nid=self.map_pardes.get((int(p[1]),int(p[2]))); return ('pardes-rimonim',nid) if nid else None
        except (ValueError,IndexError,AttributeError): return None
        return self.kab_extra_node(p) or self.kabbalah.lookup(p, label)
    def _kab_extra(self):
        """Exact structural maps for kabbalah works on the site that kab_node did not cover.

        mikdash-melekh / ramaz-on-zohar: TOC leaves "דף X" per volume (daf level; the amud is not a node).
        sefer-yetzirah: one node per chapter. shaar-hagilgulim: node k is הקדמה k for k<=36 (37-40 are
        later additions, not mapped). sefer-habahir: node k is סימן k (1..200)."""
        for wid,slug in (('mm','mikdash-melekh'),('ramaz','ramaz-on-zohar')):
            m={}
            try: n=toc(slug)
            except Exception: setattr(self,'map_'+wid,m); continue
            for vi in kids(n,0):
                mv=re.fullmatch(r'(?:Volume|כרך)\s+(\S+)',title(n[vi]))
                vol=num(mv.group(1)) if mv else None
                if not vol: continue
                for c in kids(n,vi):
                    leaves=[c] if not kids(n,c) else list(kids(n,c))
                    for lf in leaves:
                        mt=re.match(r'^דף\s+(\S+)$',(n[lf][1] or '').strip())
                        d=gem(mt.group(1)) if mt else None
                        if d: m.setdefault((vol,d),n[lf][0])
            setattr(self,'map_'+wid,m)
        def numbered(slug,prefix):
            out={}
            try: n=toc(slug)
            except Exception: return out
            for i,r in enumerate(n):
                if kids(n,i): continue
                mt=re.match(r'^'+prefix+r'\s+(\S+)$',(r[1] or '').strip())
                v=gem(mt.group(1)) if mt else None
                if v: out.setdefault(v,r[0])
            return out
        self.map_yetzirah=numbered('sefer-yetzirah','פרק')
        self.map_gilgulim=numbered('shaar-hagilgulim','פרק')
        self.map_bahir=numbered('sefer-habahir','סימן')
    def kab_extra_node(self,p):
        try:
            if p[0] in ('mm','ramaz') and len(p)==3:
                md=re.fullmatch(r'(\d+)[abאב]',p[2])
                if not md: return None
                slug='mikdash-melekh' if p[0]=='mm' else 'ramaz-on-zohar'
                nid=getattr(self,'map_'+p[0]).get((int(p[1]),int(md.group(1))))
                return (slug,nid) if nid else None
            if p[0]=='yetzirah' and len(p)==3:
                nid=self.map_yetzirah.get(int(p[1]))
                return ('sefer-yetzirah',nid) if nid else None
            if p[0]=='shaar_hagilgulim' and len(p)==2:
                k=int(p[1])
                nid=self.map_gilgulim.get(k) if 1<=k<=36 else None
                return ('shaar-hagilgulim',nid) if nid else None
            if p[0]=='bahir' and len(p)==2:
                nid=self.map_bahir.get(int(p[1]))
                return ('sefer-habahir',nid) if nid else None
        except (ValueError,IndexError,AttributeError): return None
        return None
    # ---------- year+page volumes ----------
    def _vol_years(self,title):
        ys=[year_value(t) for t in re.findall(r"(?:ה')?[א-ת]{1,3}\"[א-ת]",title.replace('״','"'))]
        ys=[y for y in ys if y]
        return (min(ys),max(ys)) if ys else None
    def _yearpage(self):
        self.yp={}   # slug -> list of (y0,y1,{page:nid})
        for slug in ('sefer-hasichot-rayatz','maamarei-rashab','sefer-hamaamarim-rayatz-col'):
            n=toc(slug); vols=[]
            for i,r in enumerate(n):
                if i==0 or not kids(n,i): continue
                yy=self._vol_years(r[1] or '')
                if not yy: continue
                pages={}; st=list(kids(n,i))
                while st:
                    c=st.pop(); t=(n[c][1] or '').strip()
                    if t.isdigit(): pages.setdefault(int(t),n[c][0])
                    st.extend(kids(n,c))
                if len(pages)>=5: vols.append((yy[0],yy[1],pages,r[1]))
            self.yp[slug]=vols
    def yearpage(self,kind,y,pg,part=None,series=None):
        return self.series.lookup(kind,y,pg,part,series)

    def _legacy_yearpage(self,kind,y,pg):
        if not y or not pg: return None
        if kind=='sh': slugs=['sefer-hasichot-rayatz'] if 5680<=y<=5711 else []
        else: slugs=['maamarei-rashab'] if 5643<=y<=5680 else (['sefer-hamaamarim-rayatz-col'] if 5680<y<=5711 else [])
        for s in slugs:
            vs=sorted([v for v in self.yp[s] if v[0]<=y<=v[1]],key=lambda v:(v[1]-v[0],-len(v[2])))
            hits=[v for v in vs if pg in v[2]]
            if hits and (len(hits)==1 or hits[0][1]-hits[0][0] < hits[1][1]-hits[1][0]):
                return (s,hits[0][2][pg])
        return None
    # ---------- Torat Menachem by volume/page (tree units) ----------
    def _tm(self):
        self.tm=collections.defaultdict(list)
        for i,u in self.units.items():
            if u[0]==26 and str(u[4]).strip().isdigit():
                m=re.match(r'^\s*[–-]\s*([א-ת"]+)\s*[–-]',u[3]) or re.match(r'^\s*([א-ת"]+)\s*-\s*שנת',u[3])
                if m:
                    v=gem(m.group(1))
                    if v: self.tm[v].append((int(u[4]),i))
        for v in self.tm: self.tm[v].sort()
    def tm_unit(self,vol,pg):
        lst=self.tm.get(vol)
        if not lst or pg is None: return None
        best=None
        for p,i in lst:
            if p<=pg: best=i
            else: break
        if best is None: return None
        if pg-[p for p,i in lst if i==best][0] > 60: return None
        return best
    # ---------- Igrot by letter ----------
    def _igrot(self):
        self.ig={}
        self.ig_pages={}
        self.ig_ranges = {}
        self.ig_volumes=collections.defaultdict(set)
        for reb,slug in (('rebbe','igrot-rebbe'),('rayatz','igrot-rayatz'),('rashab','igrot-rashab'),('adhaz','igrot-admur-hazaken'),('mitteler','igrot-admur-haemtzai'),('tzemach-tzedek','igrot-tzemach-tzedek'),('maharash','igrot-maharash')):
            n=toc(slug); m=collections.defaultdict(set)
            for i in kids(n,0):
                name = title(n[i])
                mv=re.fullmatch(r'כרך\s+(\S+)',name)
                vol=num(mv[1]) if mv else None
                if vol is None and not name.startswith('אגרות-קודש אדמו"ר'):
                    continue
                self.ig_volumes[vol or 1].add(reb)
                for c in kids(n,i):
                    t=title(n[c])
                    if pg := re.fullmatch(r"(?:עמוד|עמ')\s*(\d+)",t):
                        self.ig_pages.setdefault((reb,vol or 1,int(pg[1])),set()).add((slug,n[c][0]))
                        continue
                    if t.endswith('*'):
                        continue
                    v=letter_value(re.sub(r'^אגרת\s+','',t))
                    # A lone thousands marker is confirmed by adjacent letters.
                    neighbors=kids(n,i)
                    if re.fullmatch(r"[א-ת]{1,2}'",t):
                        pos=neighbors.index(c)
                        if pos and pos+1<len(neighbors):
                            before=letter_value(title(n[neighbors[pos-1]]))
                            after=letter_value(title(n[neighbors[pos+1]]))
                            if before and after and (before,after)==(v*1000-1,v*1000+1):
                                v *= 1000
                    if v:
                        lo, hi = self.ig_ranges.get((reb, vol or 1), (v, v))
                        self.ig_ranges[reb, vol or 1] = min(lo, v), max(hi, v)
                        m[vol or 1,v].add(n[c][0])
                        m[None,v].add(n[c][0])
            self.ig[reb]=(slug,m)
            if reb in ('rayatz', 'rashab') and m:
                self._igrot_printed(reb, slug, n)

    def _igrot_printed(self, author, slug, nodes):
        # A PDF scan index and a letter number are both independent of
        # printed pagination. Require corroborating headers inside the same
        # letter, bounded by nearby letters in the same volume.
        headers = {p[0]: list(igrot_headers(p[1])) for _, p in paras(slug)}
        for i in kids(nodes, 0):
            match = re.fullmatch(r'כרך\s+(\S+)', title(nodes[i]))
            if not match or not (vol := num(match[1])):
                continue
            ids = [nodes[j][0] for j in kids(nodes, i)]
            markers = [headers.get(nid, ()) for nid in ids]
            for pos, nid in enumerate(ids):
                if len(markers[pos]) < 2:
                    continue
                earlier = reversed(markers[max(0, pos - 12):pos])
                before = next((group[-1][1] for group in earlier if group), None)
                after = next((group[0][1] for group in markers[pos + 1:pos + 13] if group), None)
                for line, page in markers[pos]:
                    if not before or not after or not before < page < after:
                        continue
                    # Require increasing page order and enough intervening
                    # lines for body text, allowing up to two lost headers.
                    if any(1 <= abs(page - pg) <= 3 and (line > j) == (page > pg)
                           and 8 <= abs(line - j) <= 220 for j, pg in markers[pos]):
                        self.ig_pages.setdefault((author, vol, page), set()).add((slug, nid))

    def _igrot_author(self,reb,vol):
        if reb == '?' and vol:
            return one(self.ig_volumes.get(vol, ()))
        return reb if reb in self.ig else None

    def igrot_letter(self,reb,vol,letter):
        if reb == '?' and vol and letter and letter >= 1000:
            # Continuous thousands numbering distinguishes several overlapping
            # series. An in-range gap in another series is still ambiguous.
            possible = []
            for author in self.ig_volumes.get(vol, ()):
                bounds = self.ig_ranges.get((author, vol))
                if not bounds or bounds[0] <= letter <= bounds[1]:
                    possible.append(author)
            reb = one(possible)
        reb=self._igrot_author(reb,vol)
        if not reb or not letter: return None
        slug,m=self.ig[reb]; nid=one(m.get((vol,letter), ()))
        return (slug,nid) if nid else None

    def igrot_page(self,reb,vol,page):
        reb=self._igrot_author(reb,vol)
        return one(self.ig_pages.get((reb,vol or 1,page), ())) if reb and (vol or reb in (
            'adhaz','mitteler','tzemach-tzedek','maharash'
        )) else None
    # ---------- ד"ה index ----------
    def _dh(self):
        from refparse import norm_dh
        self.dh=collections.defaultdict(set)
        G=self.T['genres']
        for i,u in self.units.items():
            g=G[u[1]] if isinstance(u[1],int) and u[1]<len(G) else ''
            if g not in ('מאמר','תורה','הוספה','ביאור'): continue
            t=re.sub(r'^(?:ד["״]ה|ד״ה|מאמר|בס"ד\.?)\s*','',u[2] or '')
            nd=norm_dh(t)
            w=nd.split()
            if len(w)<2: continue
            self.dh[' '.join(w[:3])].add(i)
        self.uyear={}
        self.dh_strict = DiburHamatchil()
        for i,u in self.units.items():
            y=None
            for tok in re.findall(r"(?:ה')?[א-ת]{1,3}\"[א-ת]",(u[5] or '').replace('״','"')):
                y=year_value(tok) or y
            self.uyear[i]=y
            g=G[u[1]] if isinstance(u[1],int) and u[1]<len(G) else ''
            if g in ('מאמר','תורה','הוספה','ביאור'):
                self.dh_strict.add(u[2], y, i)
    def dh_lookup(self,nd,y):
        from refparse import norm_dh
        w=nd.split(); key=' '.join(w[:3])
        c=self.dh.get(key,set())
        if not c and len(w)>=2: c=self.dh.get(' '.join(w[:2]),set()) if len(w)==2 else set()
        if not c: return None,0
        def pick(cs):
            # duplicates of one maamar in several sources (same full heading): prefer the unit with reader text
            full={norm_dh(re.sub(r'^(?:ד["״]ה|ד״ה|מאמר|בס"ד\.?)\s*','',self.units[i][2] or '')) for i in cs}
            if len(full)==1:
                return sorted(cs,key=lambda i:(0 if self.units[i][9] else 1,i))[0]
            return None
        if y:
            cy={i for i in c if self.uyear.get(i)==y}
            if len(cy)==1: return next(iter(cy)),2
            if cy:
                p=pick(cy); return (p,2) if p is not None else (None,len(cy))
            return None,len(c)
        if len(c)==1: return next(iter(c)),1
        return None,len(c)

    def dh_node(self,heading,year):
        # Unstructured or missing editions limit the completeness of the TOC
        # index. A year is required even for a unique TOC heading.
        return self.dh_toc.lookup(heading,year) if year else (None,0)
    # ---------- node -> unit ----------
    def unit_of(self,nid):
        v=self.node.get(nid); return v[1] if v else None


class Resolver(Targets):
    """Production resolver with the existing tree-unit and Zohar indexes."""

    def __init__(self):
        with open(f'{WORK}/nodemap.pkl','rb') as f:
            self.nid2u, node = pickle.load(f)
        with open(f'{WORK}/tree.pkl','rb') as f:
            tree, units = pickle.load(f)
        super().__init__(tree,units,node)
        self._zohar()
