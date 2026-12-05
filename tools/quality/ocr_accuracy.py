#!/usr/bin/env python3
"""שער דיוק OCR: השוואת הטקסט שבאתר לתעתיק עצמאי של הסריקה, על מדגם קבוע של עמודים לכל סדרה.

התעתיקים (references) שמורים במאגר: docs/quality/accuracy/<slug>.json. כל דגימה = עמוד סריקה אחד
(מזהה הסריקה, העמוד/ים המתאימים באתר, ותעתיק מנורמל ומתוקן). התעתיקים הופקו פעם אחת מחוץ ל-CI
(תעתוק עצמאי של תמונת העמוד + בוררות מילונית בכל מקום שהתעתיק העצמאי והאתר חלוקים); ב-CI אין שום קריאה לבינה מלאכותית,
החישוב דטרמיניסטי לגמרי.

  python3 tools/quality/ocr_accuracy.py --update   # מחשב את כל הסדרות, כותב docs/quality/ocr-accuracy.{json,md}
  python3 tools/quality/ocr_accuracy.py --check    # ל-CI: התוצאות השמורות מעודכנות לגרסת הטקסט ולתעתיקים; מזהיר על "היה נשלח לסריקה"

מדדים לכל סדרה (משוקללים במספר המילים):
  word_err  – שיעור שגיאות מילה (החלפה/השמטה/הוספה בבלוקים קטנים מ-8 מילים) מתוך המילים שהותאמו.
  order     – סדר שבור: שיעור רצפי 4 מילים שנקראו נכון בסריקה אבל אינם רצופים בשום מקום בעמוד שבאתר (טורים משולבים, שורות מעורבבות).
              הזזה של טור/קטע שלם (סדר קריאה אחר של טורים) כמעט לא משפיעה; ערבוב ברמת השורה מעלה את המדד מאוד.
  complete  – שיעור המילים שבסריקה שנמצאות בעמוד באתר (1 פחות בלוקים של 8+ מילים שאינם מופיעים באתר כלל: הערות חסרות וכד').
פסיקה:
  text           word_err <= 2%
  warn           2% < word_err <= 5%          (טקסט + תג אזהרה)
  would-be-scan  word_err > 5%, או order > 8% (סדר שבור)
  complete < 85% מוסיף סיבה ומעלה לפחות ל-warn (טקסט חסר, למשל הערות שוליים), אבל לא שולח לסריקה לבדו.
השער אינו משנה תצוגה בעצמו. החלטה מתועדת ב-docs/quality/ocr-accuracy-decisions.json
({"slug": {"display": "scan"|"warn"|"text", "by": "...", "date": "YYYY-MM-DD", "note": "..."}}) היא שקובעת;
ocr_gate.py מסמן gate=scan באינדקס לסדרה שההחלטה עליה "scan", ו-acc=warn לסדרה שההחלטה עליה "warn".
סדרה ב-would-be-scan/warn בלי החלטה = אזהרת CI (לא כשל). בדיקת הג'אנק של ocr_gate.py נשארת כמו שהיא.
"""
import json, os, re, sys, glob, html, hashlib, argparse, unicodedata
from collections import Counter

REFDIR = 'docs/quality/accuracy'
BASE = 'docs/quality/ocr-accuracy.json'
DECISIONS = 'docs/quality/ocr-accuracy-decisions.json'
INDEX = 'data/text/index.js'
BLOCK = 8
T_TEXT, T_WARN, T_ORDER, T_COMPLETE, MIN_WORDS = 0.02, 0.05, 0.08, 0.85, 400

try:
    from rapidfuzz.distance import Levenshtein as _RF
except Exception:  # pragma: no cover
    _RF = None

NIKUD = re.compile(r'[\u0591-\u05C7]')


def norm(t):
    t = unicodedata.normalize('NFKD', t)
    t = t.replace('\u00AD', '')
    t = re.sub(r'[\u05BE\-]\s*\n\s*', '', t)
    t = re.sub(r'(?<=[\u05D0-\u05EA])["\u05F4\u201D\u201C](?=[\u05D0-\u05EA])', '', t)
    t = re.sub(r'(?<=[\u05D0-\u05EA]) ["\u05F4] (?=[\u05D0-\u05EA]{1,2}(?:[\s,.;:)]|$))', '', t)
    t = re.sub(r"(?<=[\u05D0-\u05EA]) ['\u05F3\u2019](?=\s|$)", '', t)
    t = re.sub(r'\d+', ' ', t)
    t = t.replace('\u05F0', '\u05D5\u05D5').replace('\u05F1', '\u05D5\u05D9').replace('\u05F2', '\u05D9\u05D9').replace('\uFB1F', '\u05D9\u05D9')
    t = NIKUD.sub(lambda m: ' ' if m.group() == '\u05BE' else '', t)
    for ch in ('\u05F3', '\u05F4', '"', "'", '`', '\u2019', '\u201D', '\u201C'):
        t = t.replace(ch, '')
    t = re.sub(r'[^\w\s]', ' ', t).replace('_', ' ')
    t = unicodedata.normalize('NFC', t)
    return re.sub(r'\s+', ' ', t).strip()


def html2text(h):
    h = re.sub(r'</p>\s*', '\n', h); h = re.sub(r'<br\s*/?>', '\n', h)
    return html.unescape(re.sub(r'<[^>]+>', '', h)).strip()


def site_pages(slug):
    d = {}
    for f in sorted(glob.glob(f'data/text/{slug}/c*.js')):
        s = open(f, encoding='utf8').read()
        for e in json.loads(s[s.index('{'):s.rindex('}') + 1])['p']:
            body = e[1] if isinstance(e[1], str) else ''
            notes = [n[2] for n in (e[2] if len(e) > 2 and isinstance(e[2], list) else []) if isinstance(n, list) and len(n) > 2 and isinstance(n[2], str)]
            d[int(e[0])] = '<br>'.join([body] + notes)  # גוף העמוד ואחריו הערות השוליים
    return d


def _opcodes_py(a, b):
    """Levenshtein opcodes על רשימות מילים (גיבוי בלי rapidfuzz; איטי)."""
    n, m = len(a), len(b)
    D = [list(range(m + 1))] + [[i] + [0] * m for i in range(1, n + 1)]
    for i in range(1, n + 1):
        ai, Di, Dp = a[i - 1], D[i], D[i - 1]
        for j in range(1, m + 1):
            Di[j] = min(Dp[j] + 1, Di[j - 1] + 1, Dp[j - 1] + (ai != b[j - 1]))
    ops, i, j = [], n, m
    while i or j:
        if i and j and D[i][j] == D[i - 1][j - 1] + (a[i - 1] != b[j - 1]):
            ops.append(('equal' if a[i - 1] == b[j - 1] else 'replace', i - 1, i, j - 1, j)); i -= 1; j -= 1
        elif i and D[i][j] == D[i - 1][j] + 1:
            ops.append(('delete', i - 1, i, j, j)); i -= 1
        else:
            ops.append(('insert', i, i, j - 1, j)); j -= 1
    ops.reverse(); out = []
    for o in ops:
        if out and out[-1][0] == o[0] and out[-1][2] == o[1] and out[-1][4] == o[3]:
            out[-1] = (o[0], out[-1][1], o[2], out[-1][3], o[4])
        else:
            out.append(o)
    return out


def opcodes(a, b):
    if _RF is not None:
        return [tuple(o) for o in _RF.opcodes(a, b)]
    return _opcodes_py(a, b)


def trim_span(q, r):
    ops = opcodes(q, r)
    eq = [o for o in ops if o[0] == 'equal' and o[2] - o[1] >= 2] or [o for o in ops if o[0] == 'equal']
    if not eq: return 0, len(r)
    return max(0, eq[0][3] - eq[0][1]), min(len(r), eq[-1][4] + (len(q) - eq[-1][2]))


def score_sample(smp, P):
    """word errors in small blocks; big blocks (>= 8 words) are either moved (their 4-grams exist elsewhere on the site
    page: reading-order difference) or missing. order = 4-grams of correctly read words that the site breaks apart."""
    q = smp['ref'].split()
    r_full = []
    for pid in smp['pids']: r_full += norm(html2text(P.get(pid, ''))).split()
    lo, hi = (0, len(r_full)) if smp['kind'] == 'exact' else trim_span(q, r_full)
    r = r_full[lo:hi]
    N = len(q); G = 4
    grams = {tuple(r_full[i:i + G]) for i in range(len(r_full) - G + 1)}
    err = [False] * N; miss = [False] * N
    small = 0; matched = N
    for tag, a1, a2, b1, b2 in opcodes(q, r):
        if tag == 'equal': continue
        la, lb = a2 - a1, b2 - b1
        if max(la, lb) < BLOCK or la < BLOCK:
            small += max(la, lb) if max(la, lb) < BLOCK else la
            for i in range(a1, a2): err[i] = True
            continue
        inner = [tuple(q[i:i + G]) in grams for i in range(a1, a2 - G + 1)]
        if sum(inner) < 0.5 * len(inner):
            matched -= la
            for i in range(a1, a2): miss[i] = True
    elig = brk = 0
    for i in range(N - G + 1):
        if any(err[i:i + G]) or any(miss[i:i + G]): continue
        elig += 1; brk += tuple(q[i:i + G]) not in grams
    return dict(id=smp['id'], n=N, err=small, matched=matched, grams=elig, broken=brk, missing=N - matched)


def series_result(doc, P):
    rows = [score_sample(s, P) for s in doc['samples']]
    n = sum(x['n'] for x in rows); matched = sum(x['matched'] for x in rows)
    m = dict(samples=len(rows), words=n,
             word_err=round(sum(x['err'] for x in rows) / max(1, matched), 4),
             order=round(sum(x['broken'] for x in rows) / max(1, sum(x['grams'] for x in rows)), 4),
             complete=round(1 - sum(x['missing'] for x in rows) / max(1, n), 4))
    why = []
    if m['words'] < MIN_WORDS: v = 'insufficient'
    else:
        if m['word_err'] > T_WARN: why.append(f"word_err={m['word_err']:.3f}>{T_WARN}")
        if m['order'] > T_ORDER: why.append(f"order={m['order']:.3f}>{T_ORDER}")
        v = 'would-be-scan' if why else ('warn' if m['word_err'] > T_TEXT else 'text')
        if m['complete'] < T_COMPLETE:
            why.append(f"complete={m['complete']:.3f}<{T_COMPLETE}")
            if v == 'text': v = 'warn'
    worst = sorted(rows, key=lambda x: -(x['err'] / max(1, x['matched']) + x['broken'] / max(1, x['grams']) + x['missing'] / max(1, x['n'])))[:3]
    return dict(verdict=v, reasons=why, metrics=m, worst=[x['id'] for x in worst])


def load_index():
    s = open(INDEX, encoding='utf8').read()
    return json.loads(s[s.index('{'):s.rindex('}') + 1])


def ref_hash(path):
    return hashlib.sha1(open(path, 'rb').read()).hexdigest()[:10]


def compute(slugs, series):
    out = {}
    for sl in slugs:
        path = f'{REFDIR}/{sl}.json'
        doc = json.load(open(path, encoding='utf8'))
        res = series_result(doc, site_pages(sl))
        res.update(v=series[sl]['v'], ref=ref_hash(path), method=doc.get('method', ''))
        out[sl] = res
    return out


def load_decisions():
    return json.load(open(DECISIONS, encoding='utf8')) if os.path.exists(DECISIONS) else {}


HE = {'text': 'טקסט', 'warn': 'טקסט + אזהרה', 'would-be-scan': 'היה נשלח לסריקה', 'insufficient': 'מדגם קטן מדי'}


def write_md(base, series, dec):
    rows = sorted(base['series'].items(), key=lambda kv: -kv[1]['metrics']['word_err'])
    L = ['# שער דיוק OCR', '',
         'הטקסט שבאתר מושווה לתעתיק עצמאי של הסריקה (`docs/quality/accuracy/<slug>.json`). החישוב: `tools/quality/ocr_accuracy.py`.',
         f'ספים: עד {T_TEXT:.0%} טקסט; עד {T_WARN:.0%} טקסט + אזהרה; מעל {T_WARN:.0%}, או סדר שבור מעל {T_ORDER:.0%}, או שלמות מתחת ל-{T_COMPLETE:.0%} – "היה נשלח לסריקה".',
         'השער לא משנה את התצוגה עד שיש החלטה ב-`docs/quality/ocr-accuracy-decisions.json`.', '',
         f"היו נשלחות לסריקה: {sum(1 for _, e in rows if e['verdict'] == 'would-be-scan')}; אזהרה: {sum(1 for _, e in rows if e['verdict'] == 'warn')}; טקסט: {sum(1 for _, e in rows if e['verdict'] == 'text')}; מתוך {len(rows)} סדרות שנבדקו.", '',
         '| # | סדרה | פסיקה | החלטה | שגיאות מילה | סדר שבור | שלמות | עמודים | מילים | סיבות |', '|---|---|---|---|---|---|---|---|---|---|']
    for i, (sl, e) in enumerate(rows, 1):
        m = e['metrics']; d = dec.get(sl, {}).get('display', '—')
        L.append(f"| {i} | {series.get(sl, {}).get('title', sl)} (`{sl}`) | {HE[e['verdict']]} | {d} | {m['word_err']:.1%} | {m['order']:.1%} | {m['complete']:.0%} | {m['samples']} | {m['words']} | {'; '.join(e['reasons'])} |")
    open(BASE.replace('.json', '.md'), 'w', encoding='utf8').write('\n'.join(L) + '\n')


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--update', action='store_true'); ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    series = {x['slug']: x for x in load_index()['series']}
    refs = sorted(os.path.basename(p)[:-5] for p in glob.glob(f'{REFDIR}/*.json'))
    dec = load_decisions(); bad = []
    for sl, d in dec.items():
        if d.get('display') not in ('scan', 'warn', 'text') or not d.get('by') or not d.get('date'):
            bad.append(f'{sl}: החלטה לא תקינה ב-{DECISIONS} (צריך display=scan|warn|text, by, date)')
        if sl not in series: bad.append(f'{sl}: החלטה לסדרה שלא קיימת באינדקס')
    if a.update:
        base = {'thresholds': dict(text=T_TEXT, warn=T_WARN, order=T_ORDER, complete=T_COMPLETE, min_words=MIN_WORDS),
                'series': compute([r for r in refs if r in series], series)}
        json.dump(base, open(BASE, 'w', encoding='utf8'), ensure_ascii=False, indent=1, sort_keys=True)
        write_md(base, series, dec)
        for sl, e in sorted(base['series'].items()): print(f"{sl:40s} {e['verdict']:14s} {e['metrics']}")
        return 0
    base = json.load(open(BASE, encoding='utf8')) if os.path.exists(BASE) else {'series': {}}
    for sl in refs:
        if sl not in series: bad.append(f'{sl}: יש תעתיק ייחוס אך הסדרה לא באינדקס'); continue
        e = base['series'].get(sl)
        if not e or e.get('v') != series[sl]['v'] or e.get('ref') != ref_hash(f'{REFDIR}/{sl}.json'):
            now = compute([sl], series)[sl]
            bad.append(f"{sl}: {BASE} לא מעודכן לגרסת הטקסט/התעתיק (הריצו --update); כרגע: {now['verdict']} {now['metrics']}")
            base['series'][sl] = now
    for sl, e in sorted(base['series'].items()):
        d = dec.get(sl, {}).get('display')
        if e['verdict'] in ('would-be-scan', 'warn') and not d:
            print(f"::warning title=OCR accuracy::{sl}: {HE[e['verdict']]} ({'; '.join(e['reasons']) or 'word_err=%.3f' % e['metrics']['word_err']}) – ממתין להחלטה ב-{DECISIONS}")
        elif d and {'would-be-scan': 'scan'}.get(e['verdict'], e['verdict']) != d and e['verdict'] != 'insufficient':
            print(f"::warning title=OCR accuracy::{sl}: הפסיקה כעת {HE[e['verdict']]} אבל ההחלטה המתועדת היא {d}")
    for b in bad: print('ACCURACY FAIL:', b)
    c = Counter(e['verdict'] for e in base['series'].values())
    print(f"ocr-accuracy: {len(base['series'])} series measured; would-be-scan {c['would-be-scan']}, warn {c['warn']}, text {c['text']}; decisions {len(dec)}; {'FAIL' if bad else 'ok'}")
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
