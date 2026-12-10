#!/usr/bin/env python3
"""תיקון דטרמיניסטי של קידוד שבור בטקסט הדיגיטלי (עברית cp1255 שנקראה כ-cp1252 או כ-MacRoman, בסדר ויזואלי הפוך).

לכל שורה שרובה תווי לטינית/מק: מנסים 4 פענוחים (cp1252|mac_roman × הפוך|ישר) ובוחרים את זה שמניב הכי הרבה מילים מוכרות במילון.
שורה שאף פענוח לא נותן בה לפחות 50% מילים מוכרות נשארת כמות שהיא (ונספרת כ"לא תוקנה").

שימוש (משורש המאגר):  python3 tools/quality/fix_mojibake.py --slug kehot-kuntreisim-adhaz [--apply] [--sample 6]
בלי --apply רק מדפיס סטטיסטיקה ודוגמאות.
"""
import re, json, sys, os, html, glob, argparse, collections, math, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import text_quality as Q

BAD = re.compile(r'[\u00a1-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6-\u02dc\u2013-\u203a\u20ac\u2122\u2202\u2206\u220f\u2211\u221a\u221e\u222b\u2248\u2260\u2264\u2265\u25ca\uf8ff]')
HEBL = re.compile('[\u05d0-\u05ea]')
MIRROR = str.maketrans('()[]{}<>«»', ')(][}{><»«')


def to_bytes(s, enc):
    out = bytearray()
    for ch in s:
        if ord(ch) < 128: out.append(ord(ch)); continue
        if ch == '\uf8ff' and enc == 'mac_roman': out.append(0xf0); continue
        try: out += ch.encode(enc)
        except UnicodeEncodeError:
            try: out += ch.encode('cp1252' if enc == 'mac_roman' else 'mac_roman')
            except UnicodeEncodeError: out.append(0x3f)
    return bytes(out)


def vis_reverse(s):
    r = s[::-1].translate(MIRROR)
    # מספרים ורצפי לטינית נשארים בכיוון שלהם
    return re.sub(r'[0-9A-Za-z][0-9A-Za-z.,:/\-]*[0-9A-Za-z]|[0-9A-Za-z]', lambda m: m.group(0)[::-1], r)


def good_ratio(s, lex):
    w = [x for x in Q.toks(s) if len(x) >= 3]
    if not w: return 0.0, 0
    k = sum(1 for x in w if Q.known(x, lex))
    return k / len(w), len(w)


FAILED = []


def tok_dec(w, lex):
    """פענוח מילה בודדת: בוחרים בין cp1252 ל-MacRoman לפי מילון (קידודים מעורבים בשורה אחת קורים)."""
    if not BAD.search(w): return w
    best = (-1, w)
    for enc in ('cp1252', 'mac_roman'):
        d = vis_reverse(to_bytes(w, enc).decode('cp1255', 'replace'))
        h = len(HEBL.findall(d)); bad = len(BAD.findall(d)) + d.count('\ufffd')
        k = 2 if Q.known(Q.norm(d), lex) else 0
        sc = k + (h - 3 * bad) / max(len(d), 1)
        if sc > best[0]: best = (sc, d)
    return best[1]


def wordrev(d, lex=None):
    return ' '.join(tok_dec(w, lex) for w in d.split(' '))


def fullrev(d, lex):
    return ' '.join(tok_dec(w, lex) for w in reversed(d.split(' ')))


def bigram_score(s, bg):
    w = Q.toks(s)
    return sum(math.log(1 + bg.get(p, 0)) for p in zip(w, w[1:])), len(w)


def fix_line(core, lex, bg):
    """מחזיר (טקסט, 'word'|'full'|None אם השורה תקינה, False אם נכשל)"""
    letters = [c for c in core if c.isalpha() or BAD.match(c)]
    if not letters: return core, None, None
    if sum(1 for c in letters if BAD.match(c)) / len(letters) < 0.4: return core, None, None
    w, f = wordrev(core, lex), fullrev(core, lex)
    r, n = good_ratio(w, lex)
    if n == 0 and not BAD.search(w): r = 1.0
    if r < 0.5: return core, False, None
    sw, n = bigram_score(w, bg); sf, _ = bigram_score(f, bg)
    vote = None
    if n >= 4:
        if sf > sw + 3: vote = 'full'
        elif sw > sf + 3: vote = 'word'
    return (w, f), True, vote


PUNCT = {'¢': '"', '§': "'", '¬': ',', '®': '.', '©': '(', '¨': ')', '\u05c3': '"'}
PUNCT_RE = re.compile('[¢§¬®©¨\u05c3]')


def fix_punct(ln):
    """סימני פיסוק שנשארו בקידוד מק (¢=״ §=׳ ¬=, ®=. ©=( ¨=) ׃=\") ו-ׁ (נקודת שין) כמקף כשהיא עומדת לבדה."""
    if not PUNCT_RE.search(ln) and '\u05c1' not in ln: return ln
    ln = re.sub(r'(?<= )\u05c1(?= )', '–', ln)
    return PUNCT_RE.sub(lambda m: PUNCT[m.group(0)], ln)


def fix_page(t, lex, bg):
    stat = collections.Counter(); items = []; global FAILED
    for ln in t.split('\n'):
        m = re.match(r'^((?:<[^>]+>)*)(.*?)((?:<[^>]+>)*)$', ln, re.S)
        pre, core, post = m.groups()
        res, ok, vote = fix_line(html.unescape(core), lex, bg)
        items.append((ln, pre, core, post, res, ok, vote))
    votes = collections.Counter(i[6] for i in items if i[6])
    default = 'full' if votes['full'] > votes['word'] else 'word'
    out = []
    for ln, pre, core, post, res, ok, vote in items:
        if ok is None: out.append(fix_punct(ln)); continue
        if ok is False: stat['failed'] += 1; FAILED.append(html.unescape(core)); out.append(fix_punct(ln)); continue
        mode = vote or default
        stat['fixed'] += 1; stat['m_' + mode] += 1
        out.append(pre + html.escape(fix_punct(res[0] if mode == 'word' else res[1]), quote=False) + post)
    return '\n'.join(out), stat


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--slug', required=True); ap.add_argument('--apply', action='store_true')
    ap.add_argument('--sample', type=int, default=0); ap.add_argument('--lex', default=''); ap.add_argument('--bigram', default='')
    a = ap.parse_args()
    s = open('data/text/index.js', encoding='utf8').read()
    idx = json.loads(s[s.index('{'):s.rindex('}') + 1])['series']
    if a.lex:
        lex = pickle.load(open(a.lex, 'rb'))
    else:
        c = collections.Counter()
        for x in idx:
            if not x.get('ocr') and x['slug'] != a.slug: c.update(Q.lex_job(x['slug']))
        lex = {w: n for w, n in c.items() if n >= 3}
    if a.bigram: bg = pickle.load(open(a.bigram, 'rb'))
    else:
        bg = collections.Counter()
        for x in idx:
            if not x.get('ocr') and not x['slug'].startswith('kehot-kuntreisim'):
                for pgt in Q.load(x['slug'])[:600]:
                    for ln in Q.norm(pgt).split('\n'):
                        w = Q.toks(ln); bg.update(zip(w, w[1:]))
        bg = {k: v for k, v in bg.items() if v >= 3}
    tot = collections.Counter(); shown = 0
    for f in sorted(glob.glob(f'data/text/{a.slug}/c*.js')):
        s = open(f, encoding='utf8').read(); i = s.index('{'); j = s.rindex('}') + 1
        d = json.loads(s[i:j])
        for p in d['p']:
            new, st = fix_page(p[1], lex, bg); tot.update(st)
            if st['fixed'] and shown < a.sample:
                shown += 1; print('---', p[0]); print(new[:600])
            p[1] = new
        if a.apply:
            open(f, 'w', encoding='utf8').write(s[:i] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[j:])
    print(dict(tot))
    for x in FAILED[:int(os.environ.get('SHOWFAIL', '0'))]: print('FAIL', x[:100])


if __name__ == '__main__':
    main()
