#!/usr/bin/env python3
"""Build the Or HaTorah (or-hatorah-hb) printed-page map from page headers.

The HB scan TOC numbers pages by scan index ("עמ׳ N"), while citations quote the printed page
(e.g. "אוה"ת בשלח ע' תקלא"). Each scan page header usually carries the printed page (Hebrew gematria,
with א'/ב' thousands, or Arabic digits). Per volume we detect constant offsets
(printed - scan index) supported by many headers, read the printed page of every page that agrees
with its segment offset, interpolate short gaps between agreeing anchors, and keep only printed
pages that map to one scan position (adjacent duplicates collapse to the first).

  python3 tools/refs/oht_printed_map.py --app . [--out tools/refs/vendor/oht_printed_pages.json]
"""
import argparse, bisect, collections, glob, json, os, re, sys

_VAL = {c: v for c, v in zip("אבגדהוזחטיכלמנסעפצקרשת", [1,2,3,4,5,6,7,8,9,10,20,30,40,50,60,70,80,90,100,200,300,400])}
_VAL.update({"ך": 20, "ם": 40, "ן": 50, "ף": 80, "ץ": 90})
FIN = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ'}
LET = set('אבגדהוזחטיכלמנסעפצקרשתךםןףץ')
MARKS = "'׳״\""
# running headers / parsha names that are not page numbers
STOP = {'אור','אוד','אוו','אזר','איר','אוך','התורה','התורח','חתורה','החורח','תורה','התודה','התותז','התורז','התורד',
        'הוספות','מפתח','בראשית','שמות'}
# segments that belong to end matter with restarted numbering (indexes), excluded explicitly
EXCLUDE = {'ויקרא - כרך א': {-352, -353}, 'ויקרא - כרך ב': {-328}, 'ויקרא - כרך ג': {-243, -244}}
# offsets this far below the volume's main offset belong to end-matter numbering restarts
ENDMATTER_GAP = 150

def gem(s):
    s = re.sub(r"[\"'׳״]", "", s or "")
    if not s or any(c not in _VAL for c in s): return None
    return sum(_VAL[c] for c in s)

def norm(t):
    t = t.replace('׳','').replace('״','').replace("'",'').replace('"','')
    return ''.join(FIN.get(c, c) for c in t)

def marked_th(tok):
    return bool(re.match(r"^[אבג]['׳]", tok.strip('.,:;()[]{}־-–')))

def page_cands(head):
    toks = [t.strip('.,:;()[]{}־-–|') for t in head.split()]
    toks = [t for t in toks if t and norm(t) not in STOP]
    out = set(); i = 0
    while i < len(toks):
        t = toks[i]
        if re.fullmatch(r'\d{1,4}', t):
            v = int(t)
            if 1 <= v <= 3200: out.add(v)
            i += 1; continue
        if marked_th(t):
            pre = norm(t)[0]; rest = norm(t)[1:]; j = i + 1
            if not rest and j < len(toks):
                rest = norm(toks[j]); j += 1
            g = gem(rest) if rest and all(c in LET for c in rest) else None
            if g: out.add({'א': 1000, 'ב': 2000, 'ג': 3000}[pre] + g)
            i = j; continue
        marked = any(c in MARKS for c in t)
        nt = norm(t)
        if nt and all(c in LET for c in nt):
            if len(nt) == 1 and not marked:
                j = i; run = ''
                while j < len(toks):
                    nj = norm(toks[j])
                    if len(nj) == 1 and nj in LET and not any(c in MARKS for c in toks[j]):
                        run += nj; j += 1
                    else: break
                if 3 <= len(run) <= 5:
                    g = gem(run)
                    if g: out.add(g)
                i = max(j, i + 1); continue
            if not (len(nt) == 1 and not marked) and len(nt) <= 5:
                g = gem(nt)
                if g: out.add(g)
        i += 1
    return out

def L(p):
    s = open(p, encoding='utf-8').read(); a = s.index('window.__D('); c = s.index(',', a)
    r = s[c+1:].rstrip().rstrip(';').rstrip(); return json.loads(r[:-1] if r.endswith(')') else r)

def segments(C, title):
    n = len(C)
    votes = collections.Counter()
    for i in range(n):
        for v in C[i]: votes[v - (i + 1)] += 1
    models = []
    for o, _ in votes.most_common(60):
        if o in EXCLUDE.get(title, ()):
            continue
        segs = []; cur = None; gap = 0
        for i in range(n):
            hit = any(abs(v - (i + 1) - o) <= 1 for v in C[i])
            if hit:
                if cur is None: cur = [i, i, 1]
                else: cur[1] = i; cur[2] += 1
                gap = 0
            elif cur is not None:
                gap += 1
                if gap > 12:
                    segs.append(cur); cur = None
        if cur: segs.append(cur)
        for a, b, s in segs:
            if s >= 20: models.append((o, a, b, s))
    models.sort(key=lambda m: -m[3])
    if models:
        main_off = models[0][0]
        models = [m for m in models if m[0] >= main_off - ENDMATTER_GAP]
    keep = []
    for m in models:
        if any(abs(m[0] - k[0]) <= 2 and not (m[2] < k[1] or m[1] > k[2]) for k in keep): continue
        keep.append(m)
    return keep

def build(app):
    base = os.path.join(app, 'data/text/or-hatorah-hb')
    n = L(os.path.join(base, 'toc.js'))['n']
    ps = {}
    for f in sorted(glob.glob(os.path.join(base, '*.js'))):
        if f.endswith('toc.js'): continue
        for p in L(f)['p']: ps[p[0]] = p
    kids = lambda i: n[i][2] if len(n[i]) > 2 and isinstance(n[i][2], list) else []
    out = {}; report = {}
    for vi in kids(0):
        title = n[vi][1]
        ids = [n[c][0] for c in kids(vi)]
        heads = []
        for pid in ids:
            t = re.sub('<[^>]+>', ' ', str(ps[pid][1])) if pid in ps else ''
            heads.append(' '.join(t.split()[:8]))
        C = [page_cands(h) for h in heads]
        N = len(ids)
        pm = collections.defaultdict(set)
        segs = segments(C, title)
        for o, a, b, s in segs:
            lo = max(0, a - 6); hi = min(N - 1, b + 6)
            anch = {}
            for i in range(lo, hi + 1):
                exp = i + 1 + o
                hit = [v for v in C[i] if abs(v - exp) <= 2]
                if hit: anch[i] = min(hit, key=lambda v: abs(v - exp))
            ks = sorted(anch)
            for i in range(lo, hi + 1):
                if i in anch:
                    pm[anch[i]].add(ids[i]); continue
                j = bisect.bisect_left(ks, i)
                if j == 0 or j == len(ks): continue
                p0, p1 = ks[j-1], ks[j]
                if p1 - p0 > 30: continue
                v0, v1 = anch[p0], anch[p1]
                if not (0 < v1 - v0 <= (p1 - p0) + 3): continue
                pm[v0 + (i - p0)].add(ids[i])
        pos = {pid: k + 1 for k, pid in enumerate(ids)}
        m = {}
        for p, v in pm.items():
            v = sorted(v, key=lambda x: pos[x])
            if len(v) == 1 or all(pos[b] - pos[a] <= 2 for a, b in zip(v, v[1:])):
                m[str(p)] = v[0]
        out[title] = m
        report[title] = dict(pages=N, mapped=len(m), dropped_dup=len(pm) - len(m),
                             segments=[(o, a + 1, b + 1, s) for o, a, b, s in segs])
    return out, report

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--app', default='.')
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    out, report = build(a.app)
    for t, r in report.items(): print(t, r)
    if a.out:
        json.dump(out, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        print('wrote', a.out, os.path.getsize(a.out))
