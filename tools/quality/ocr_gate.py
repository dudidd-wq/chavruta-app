#!/usr/bin/env python3
"""שער איכות OCR: כל סדרת טקסט דיגיטלי נמדדת (tools/quality/text_quality.py) ונכשלת אם עוברת אחד הספים.
סדרה שנכשלה מסומנת ב-data/text/index.js בשדה "gate":"scan" והקורא פותח אותה כסריקה בלבד (הטקסט הדיגיטלי מוסתר).

  python3 tools/quality/ocr_gate.py --update   # מחשב מחדש את כל הסדרות, כותב docs/quality/ocr-gate.{json,md} ומעדכן את הסימון באינדקס
  python3 tools/quality/ocr_gate.py --check    # ל-CI: הבסיס מעודכן (לפי v של כל סדרה), הסימונים באינדקס תואמים לתוצאה; סדרות ששונו נמדדות מחדש

ספים (כשל אם מתקיים אחד מהם; מכוילים על 90 הסדרות, ראו docs/quality/ocr-gate.md):
  mojibake >= 0.05   קידוד שבור (לטינית/מק במקום עברית) ביותר מ-5% מהעמודים
  junk     >= 0.02   יותר מ-2% מהתווים אינם עברית/ספרות/פיסוק רגיל
  unk      >= 0.10   יותר מ-10% מהמילים אינן במילון
  badpages >= 0.25   יותר מרבע מהעמודים במדגם עם >12% מילים לא מוכרות
  dup      >= 0.25   יותר מרבע מהעמודים עם רצף של 8 מילים שחוזר מיד (חפיפת חצאי עמוד שהודבקה פעמיים; נוסחאות חוזרות בספרות יוצרות ~5-15% לגיטימיים)
  score    >= 0.15   הציון המשוקלל (unk + 2*sub + 3*junk + 2*badfin + latin + 0.5*badpages + 0.5*mojibake)
ביטול ידני: docs/quality/ocr-gate.json -> "waivers": {"slug": "סיבה"} (סדרה שנבדקה ידנית מול הסריקה ועוברת).

שער הדיוק (tools/quality/ocr_accuracy.py) מודד שגיאות מול תעתיק עצמאי. הוא לא משנה תצוגה בעצמו: רק החלטה מתועדת
ב-docs/quality/ocr-accuracy-decisions.json קובעת. display=scan -> gate=scan באינדקס (גם אם בדיקת הג'אנק עוברת);
display=warn -> acc=warn באינדקס (תג אזהרה בקורא). waiver של בדיקת הג'אנק לא מבטל החלטת scan.
"""
import json, sys, os, re, argparse, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import text_quality as Q

THRESHOLDS = {'mojibake': 0.05, 'junk': 0.02, 'unk': 0.10, 'badpages': 0.25, 'dup': 0.25, 'score': 0.15}
BASE = 'docs/quality/ocr-gate.json'
DECISIONS = 'docs/quality/ocr-accuracy-decisions.json'
INDEX = 'data/text/index.js'
KEEP = ('unk', 'sub', 'junk', 'latin', 'badfin', 'badpages', 'mojibake', 'dup', 'shortlines', 'score')


def load_index():
    s = open(INDEX, encoding='utf8').read()
    return s, json.loads(s[s.index('{'):s.rindex('}') + 1])


def write_index(idx):
    open(INDEX, 'w', encoding='utf8').write('window.__D("text/index",' + json.dumps(idx, ensure_ascii=False, separators=(',', ':')) + ');\n')


def decisions():
    return json.load(open(DECISIONS, encoding='utf8')) if os.path.exists(DECISIONS) else {}


def want(sl, base, dec):
    """(gate, acc) הצפויים באינדקס לסדרה: כשל ג'אנק או החלטת דיוק scan -> gate=scan; החלטת דיוק warn -> acc=warn."""
    d = dec.get(sl, {}).get('display')
    scan = base['series'][sl]['status'] == 'fail' or d == 'scan'
    return ('scan' if scan else None), ('warn' if d == 'warn' and not scan else None)


def verdict(m):
    return [f'{k}={m[k]:.3f}>={t}' for k, t in THRESHOLDS.items() if m[k] >= t]


def measure(slugs, idx, pages=400, workers=6):
    from multiprocessing import Pool
    clean = [x['slug'] for x in idx['series'] if not x.get('ocr') or x['slug'] == 'torat-menachem-sk-5748-5751']
    with Pool(workers) as p:
        c = collections.Counter()
        for x in p.map(Q.lex_job, clean): c.update(x)
        lex = {w: n for w, n in c.items() if n >= 3}
        res = p.map(Q.score_job, [(sl, lex, pages) for sl in slugs])
    out = {}
    for r in res:
        r['score'] = r['unk'] + 2 * r['sub'] + 3 * r['junk'] + 2 * r['badfin'] + r['latin'] + 0.5 * r['badpages'] + 0.5 * r['mojibake']
        out[r['slug']] = {k: round(r[k], 4) for k in KEEP}
    return out


def entry(m, v, waiver):
    why = verdict(m)
    return {'v': v, 'status': 'pass' if (not why or waiver) else 'fail', 'reasons': why, 'metrics': m}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--update', action='store_true'); ap.add_argument('--check', action='store_true')
    ap.add_argument('--workers', type=int, default=6); ap.add_argument('--pages', type=int, default=400)
    a = ap.parse_args()
    _, idx = load_index()
    series = {x['slug']: x for x in idx['series']}
    base = json.load(open(BASE, encoding='utf8')) if os.path.exists(BASE) else {'waivers': {}, 'series': {}}
    waivers = base.get('waivers', {})
    if a.update:
        met = measure(list(series), idx, a.pages, a.workers)
        base = {'thresholds': THRESHOLDS, 'waivers': waivers, 'series': {sl: entry(met[sl], series[sl]['v'], sl in waivers) for sl in series}}
        dec = decisions()
        for sl, s in series.items():
            g, acc = want(sl, base, dec)
            if g: s['gate'] = g
            else: s.pop('gate', None)
            if acc: s['acc'] = acc
            else: s.pop('acc', None)
        write_index(idx)
        os.makedirs('docs/quality', exist_ok=True)
        json.dump(base, open(BASE, 'w', encoding='utf8'), ensure_ascii=False, indent=1, sort_keys=True)
        rows = sorted(base['series'].items(), key=lambda kv: -kv[1]['metrics']['score'])
        L = ['# שער איכות OCR', '', 'כל סדרה נמדדת על מדגם של עד 400 עמודים (`tools/quality/text_quality.py`). סדרה שעוברת אחד הספים נכשלת ונפתחת בקורא כסריקה בלבד.', '',
             '| מדד | סף כשל |', '|---|---|'] + [f'| {k} | {t} |' for k, t in THRESHOLDS.items()] + ['',
             f"נכשלו: {sum(1 for _, e in rows if e['status'] == 'fail')} מתוך {len(rows)}.", '',
             '| # | סדרה | סטטוס | ציון | unk | junk | badpages | mojibake | dup | סיבות |', '|---|---|---|---|---|---|---|---|---|---|']
        for i, (sl, e) in enumerate(rows, 1):
            m = e['metrics']
            L.append(f"| {i} | {series[sl]['title']} (`{sl}`) | {'✗ סריקה בלבד' if e['status'] == 'fail' else '✓'} | {m['score']:.3f} | {m['unk']:.3f} | {m['junk']:.4f} | {m['badpages']:.2f} | {m['mojibake']:.2f} | {m['dup']:.2f} | {'; '.join(e['reasons'])} |")
        open('docs/quality/ocr-gate.md', 'w', encoding='utf8').write('\n'.join(L) + '\n')
        fails = [sl for sl, e in base['series'].items() if e['status'] == 'fail']
        print(f'gate update: {len(series) - len(fails)} pass, {len(fails)} fail'); [print('  FAIL', sl, base['series'][sl]['reasons']) for sl in fails]
        return 0
    # --check
    bad = []
    stale = [sl for sl, s in series.items() if base['series'].get(sl, {}).get('v') != s['v']]
    if stale:
        met = measure(stale, idx, a.pages, a.workers)
        for sl in stale:
            e = entry(met[sl], series[sl]['v'], sl in waivers)
            print(f"measured {sl}: {e['status']} {e['reasons']}")
            base['series'][sl] = e
            bad.append(f'{sl}: הבסיס docs/quality/ocr-gate.json לא מעודכן לגרסת הטקסט (הריצו --update); התוצאה כרגע: {e["status"]}')
    dec = decisions()
    for sl, s in series.items():
        g, acc = want(sl, base, dec)
        if g != s.get('gate'):
            bad.append(f"{sl}: הסימון באינדקס (gate={s.get('gate')}) לא תואם לתוצאת השער ({base['series'][sl]['status']}: {base['series'][sl]['reasons']}; החלטת דיוק: {dec.get(sl, {}).get('display')})")
        if acc != s.get('acc'):
            bad.append(f"{sl}: הסימון באינדקס (acc={s.get('acc')}) לא תואם להחלטת הדיוק ({dec.get(sl, {}).get('display')})")
    for sl in base['series']:
        if sl not in series: bad.append(f'{sl}: בבסיס אך לא באינדקס (הריצו --update)')
    for b in bad: print('GATE FAIL:', b)
    print(f"ocr-gate: {sum(1 for e in base['series'].values() if e['status'] == 'fail')} series scan-only of {len(series)}; {'FAIL' if bad else 'ok'}")
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
