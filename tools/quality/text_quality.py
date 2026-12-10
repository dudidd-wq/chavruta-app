#!/usr/bin/env python3
"""בדיקת איכות מכנית לטקסט הדיגיטלי (data/text/<slug>/c*.js) – מזהה ג׳יבריש של OCR והשחתת קידוד.

שימוש (מתוך שורש המאגר):
  python3 tools/quality/text_quality.py [--pages 400] [--out docs/quality/text-quality.json] [--md docs/quality/text-quality.md] [--slug S ...]

המדדים (כולם יחס, נמוך = טוב):
  unk       – שיעור מילים עבריות (3 אותיות ומעלה) שאינן במילון. המילון נבנה מהסדרות שאינן OCR (תדירות >= 6, עם הסרת תחיליות).
  sub       – שיעור מילים לא מוכרות שחילוף אות דומה אחד (ר/ד, ב/כ, ו/י, ה/ח/ת, ם/ס ...) הופך אותן למילה שכיחה: חתימה של טעות OCR.
  junk      – שיעור תווים שאינם עברית, ספרות או פיסוק רגיל (כולל קידוד שבור: לטינית-1/מקדה).
  latin     – שיעור אותיות לטיניות.
  badfin    – מילים עם אות סופית באמצע המילה.
  badpages  – שיעור עמודים (מתוך המדגם) עם unk > 12%, או עם שיעור גבוה של תווי קידוד שבור.
  mojibake  – שיעור עמודים שבהם יותר מ-20% מהתווים הם תווי לטינית-1 (קידוד cp1255 שנקרא כלטיני).
הציון המשוקלל: unk + 2*sub + 3*junk + 2*badfin + latin + 0.5*badpages + 0.5*mojibake.
הדגימה דטרמיניסטית (seed קבוע), עד N עמודים לסדרה.
"""
import re, json, sys, glob, os, random, collections, argparse
from multiprocessing import Pool
ROOT = os.getcwd()
NIK = re.compile('[\u0591-\u05C7]')
HEB = re.compile('[\u05D0-\u05EA]+(?:["\'\u05F4\u05F3][\u05D0-\u05EA]+)*')
FIN = 'ךםןףץ'
PFX = ['', 'ו', 'ה', 'ב', 'כ', 'ל', 'מ', 'ש', 'וה', 'וב', 'ול', 'ומ', 'וש', 'כש', 'מה', 'לה', 'בה', 'שה', 'ד', 'וד', 'שב', 'של', 'שמ', 'שכ', 'מש', 'כל', 'וכ']
CONF = {'ר': 'ד', 'ד': 'ר', 'ב': 'כ', 'כ': 'ב', 'ו': 'י', 'י': 'ו', 'ה': 'חת', 'ח': 'הת', 'ת': 'הח', 'ם': 'ס', 'ס': 'ם', 'מ': 'ס', 'נ': 'ג', 'ג': 'נ', 'ע': 'צ', 'צ': 'ע', 'ז': 'ו', 'ל': 'ך', 'ק': 'ף', 'ש': 'ט', 'ט': 'ש', 'ן': 'ו'}
JUNK = re.compile(r'[^\u05D0-\u05EA0-9\s\.,;:!\?\-\(\)\[\]"\'״׳־—–•\*«»“”„‟‘’/…%&=<>|_\u200e\u200f]')
LAT1 = re.compile(r'[\u00c0-\u00ff\u2030\u02c6-\u02dc\u00a1-\u00bf]')


def load(slug):
    pages = []
    for f in sorted(glob.glob(f'{ROOT}/data/text/{slug}/c*.js')):
        s = open(f, encoding='utf8').read()
        pages += [p[1] for p in json.loads(s[s.index('{'):s.rindex('}') + 1])['p']]
    return pages


def norm(t):
    t = re.sub(r'<[^>]+>', ' ', t)
    return NIK.sub('', t).replace('\u05f3', "'").replace('\u05f4', '"')


def toks(t):
    return [re.sub('["\']', '', w) for w in HEB.findall(norm(t))]


def lex_job(slug):
    c = collections.Counter(); n = 0
    pages = load(slug); random.Random(1).shuffle(pages)
    for t in pages:
        c.update(toks(t)); n += len(t)
        if n > 4_000_000: break
    return c


def known(w, lex):
    return any(w.startswith(p) and len(w) - len(p) >= 2 and lex.get(w[len(p):], 0) >= 6 for p in PFX)


def suspect(w, lex):
    for i, ch in enumerate(w):
        for r in CONF.get(ch, ''):
            v = w[:i] + r + w[i + 1:]
            for p in PFX:
                if v.startswith(p) and len(v) - len(p) >= 2 and lex.get(v[len(p):], 0) >= 40: return True
    return False


def page_stats(t, lex):
    n = unk = sub = 0
    for w in toks(t):
        if len(w) < 3: continue
        n += 1
        if not known(w, lex):
            unk += 1
            if suspect(w, lex): sub += 1
    return n, unk, sub


def dup_share(t):
    """share of tokens inside an 8-word run repeated within 60 tokens (half-page overlap pasted twice)"""
    w = [re.sub('[^א-ת]', '', x) for x in t.split()]
    w = [x for x in w if x]
    seen = {}; cov = [False] * len(w)
    for i in range(len(w) - 7):
        g = tuple(w[i:i + 8])
        j = seen.get(g)
        if j is not None and i - j < 60:
            for k in range(i, i + 8): cov[k] = True
        seen[g] = i
    return sum(cov) / max(len(w), 1)


def score_job(a):
    slug, lex, maxpages = a
    pages = load(slug); allp = len(pages)
    pages = [p for p in pages if len(p) > 50]
    random.Random(7).shuffle(pages); pages = pages[:maxpages]
    tok = unk = sub = short = badfin = chars = junk = latin = 0; bad = moji = dup = 0; lines = shortl = 0
    for t in pages:
        t = norm(t); chars += len(t)
        junk += len(JUNK.findall(t)); latin += len(re.findall(r'[A-Za-z]', t))
        if len(LAT1.findall(t)) > 0.2 * max(len(t), 1): moji += 1
        if dup_share(t) > 0.08: dup += 1
        for ln in t.split('\n'):
            if ln.strip():
                lines += 1
                if len(ln.strip()) < 12: shortl += 1
        n, u, s = page_stats(t, lex)
        if n >= 40 and u / n > 0.12: bad += 1
        unk += u; sub += s; tok += len(toks(t))
        for w in toks(t):
            if len(w) == 1: short += 1
            if any(ch in FIN for ch in w[:-1]): badfin += 1
    np_ = max(len(pages), 1)
    return dict(slug=slug, pages_total=allp, pages_sampled=len(pages), tokens=tok,
                unk=unk / max(tok, 1), sub=sub / max(tok, 1), junk=junk / max(chars, 1), latin=latin / max(chars, 1),
                badfin=badfin / max(tok, 1), short=short / max(tok, 1), badpages=bad / np_, mojibake=moji / np_, dup=dup / np_, shortlines=shortl / max(lines, 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pages', type=int, default=400); ap.add_argument('--out', default=''); ap.add_argument('--md', default='')
    ap.add_argument('--slug', nargs='*', default=[]); ap.add_argument('--workers', type=int, default=6)
    ap.add_argument('--root', default='')
    a = ap.parse_args()
    global ROOT
    if a.root: ROOT = a.root
    s = open(f'{ROOT}/data/text/index.js', encoding='utf8').read()
    idx = json.loads(s[s.index('{'):s.rindex('}') + 1])['series']
    meta = {x['slug']: x for x in idx}
    # milon: non-OCR series plus the Codex/agy-transcribed Sichos Kodesh series (clean, Yiddish-heavy)
    clean = [x['slug'] for x in idx if not x.get('ocr') or x['slug'] == 'torat-menachem-sk-5748-5751']
    with Pool(a.workers) as p:
        c = collections.Counter()
        for x in p.map(lex_job, clean): c.update(x)
        lex = {w: n for w, n in c.items() if n >= 3}
        slugs = a.slug or [x['slug'] for x in idx]
        res = p.map(score_job, [(sl, lex, a.pages) for sl in slugs])
    for r in res:
        m = meta[r['slug']]; r['title'] = m['title']; r['ocr'] = bool(m.get('ocr')); r['chars'] = m['chars']
        r['score'] = r['unk'] + 2 * r['sub'] + 3 * r['junk'] + 2 * r['badfin'] + r['latin'] + 0.5 * r['badpages'] + 0.5 * r['mojibake']
    res.sort(key=lambda r: -r['score'])
    if a.out:
        os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
        json.dump(res, open(a.out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    if a.md:
        L = ['# בדיקת איכות מכנית של הטקסט הדיגיטלי', '', 'מדדים: ראו את ראש `tools/quality/text_quality.py`. נמוך = טוב.', '',
             '| # | סדרה | OCR | ציון | unk | sub | junk | badpages | mojibake |', '|---|---|---|---|---|---|---|---|---|']
        for i, r in enumerate(res, 1):
            L.append(f"| {i} | {r['title']} (`{r['slug']}`) | {'כן' if r['ocr'] else 'לא'} | {r['score']:.3f} | {r['unk']:.3f} | {r['sub']:.3f} | {r['junk']:.4f} | {r['badpages']:.2f} | {r['mojibake']:.2f} |")
        open(a.md, 'w', encoding='utf8').write('\n'.join(L) + '\n')
    for r in res:
        print(f"{r['slug']:38s} ocr={int(r['ocr'])} score={r['score']:.3f} unk={r['unk']:.3f} sub={r['sub']:.3f} junk={r['junk']:.4f} badpg={r['badpages']:.2f} moji={r['mojibake']:.2f}")


if __name__ == '__main__':
    main()
