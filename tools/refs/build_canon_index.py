#!/usr/bin/env python3
"""Build vendor/chitas_canon_index.json: the structure of the canonical texts hosted in chitas-reader.

The index is the only input of canon_targets.py. It records what exists in the Chavruta ecosystem
(chitas-reader site/data), so a canonical key resolves internally only when its chapter / verse / amud /
mishnah / halacha really exists there. No URL of any external site is read or written.

  python3 tools/refs/build_canon_index.py --chitas ../chitas [--out tools/refs/vendor/chitas_canon_index.json]

Sources in chitas-reader/site/data:
  torah/index.json                    verse counts per chapter (Chumash)
  nach/index.json, nach/<Book>/<c>.json  chapter counts; verse counts from the chapter files (key "v")
  gemara/index.json                   Bavli amudim, Mishnah halacha counts per chapter, Yerushalmi page counts
  gemara/yer/<T>/<page>.json          "ref" of every Yerushalmi page (chapter:halacha:segment range)
  rambam/index.json                   hilchot: slug, Hebrew title, halacha counts per perek
"""
import argparse
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def yer_pages(data, tractate, n, missing):
    """-> {"c:h": first page holding halacha h of chapter c} for every halacha whose existence is certain.

    A page holds every halacha from its start to its end. The first (lowest) page holding a halacha is
    where it begins, also when the next page's "ref" starts with it at a later segment. Halachot inside a
    page that spans two chapters are certain only in the later chapter (1..h2-1); the tail of the earlier
    chapter is not known, so it is not recorded."""
    first = {}
    folder = tractate.replace(' ', '_')
    for page in range(1, n + 1):
        if page in missing:
            continue
        path = f'{data}/gemara/yer/{folder}/{page}.json'
        if not os.path.exists(path):
            continue
        ref = load(path)['ref']
        loc = ref.rsplit(' ', 1)[1]
        a, _, b = loc.partition('-')
        c1, h1, _s1 = (int(x) for x in a.split(':'))
        tail = [int(x) for x in b.split(':')] if b else []
        if len(tail) == 3:
            c2, h2 = tail[0], tail[1]
        elif len(tail) == 2:
            c2, h2 = c1, tail[0]
        else:
            c2, h2 = c1, h1
        held = {(c1, h1), (c2, h2)}
        if c1 == c2:
            held.update((c1, h) for h in range(h1 + 1, h2))
        else:
            held.update((c2, h) for h in range(1, h2))
        for ch in held:
            first.setdefault(ch, page)   # pages are visited in order: the first one wins
    return {f'{c}:{h}': p for (c, h), p in sorted(first.items())}


def build(chitas):
    data = os.path.join(chitas, 'site', 'data')
    torah = load(f'{data}/torah/index.json')
    nach = load(f'{data}/nach/index.json')['books']
    tanakh = {}
    for book, verses in torah.items():
        tanakh[book] = {'fam': 'torah', 'v': verses}
    for book, chapters in nach.items():
        folder = book.replace(' ', '_')
        verses = []
        for c in range(1, chapters + 1):
            verses.append(len(load(f'{data}/nach/{folder}/{c}.json')['v']))
        tanakh[book] = {'fam': 'tehillim' if book == 'Psalms' else 'nach', 'v': verses}

    gem = load(f'{data}/gemara/index.json')
    bavli = {t['t']: {'he': t['he'], 'a': t['a']} for t in gem['bavli']}
    mishnah = {t['t']: {'he': t['he'], 'ch': t['ch']} for t in gem['mishna']}
    yer = {}
    for t in gem['yer']:
        yer[t['t']] = {'he': t['he'], 'n': t['n'], 'missing': t['missing'],
                       'h': yer_pages(data, t['t'], t['n'], set(t['missing']))}

    rambam = {}
    for name, m in load(f'{data}/rambam/index.json').items():
        rambam[name] = {'slug': m['slug'], 'he': m['he'], 'depth': m['depth'], 'ch': m['chapters']}

    return {
        'schema': 1,
        'source': 'chitas-reader site/data (Chavruta ecosystem)',
        'routes': {'tanakh': '{fam}/{book}/{c}', 'tehillim': 'tehillim/{c}', 'bavli': 'bavli/{t}/{amud}',
                   'mishnah': 'mishnah/{t}/{c}', 'yerushalmi': 'yerushalmi/{t}/{page}', 'rambam': 'rambam/{slug}/{c}'},
        'tanakh': tanakh, 'bavli': bavli, 'mishnah': mishnah, 'yerushalmi': yer, 'rambam': rambam,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chitas', required=True, help='chitas-reader checkout')
    ap.add_argument('--out', default=os.path.join(HERE, 'vendor', 'chitas_canon_index.json'))
    a = ap.parse_args()
    idx = build(a.chitas)
    with open(a.out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        f.write('\n')
    print(a.out, {k: len(v) for k, v in idx.items() if isinstance(v, dict) and k != 'routes'})


if __name__ == '__main__':
    main()
