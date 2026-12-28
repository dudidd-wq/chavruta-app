#!/usr/bin/env python3
"""Dry run of Phase 1 internal canonical resolution over the packed refs layer (data/refs). Writes nothing in data/.

For every row of the canonical types it reports how many resolve to an internal chitas-reader target
(canon_targets.py) before (status ok into the Chavruta reader) and after, why the rest stay unresolved,
and the exact titles still missing internally (Midrash, Tosefta, Halacha, unmatched Rambam names):
the Phase 2 inventory for chavruta-canon.

  python3 tools/refs/canon_stats.py --app . --out canon_phase1.json
"""
import argparse
import collections
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from canon_targets import PHASE1_TYPES, CanonTargets   # noqa: E402
from common import L                                    # noqa: E402

REPORT_TYPES = PHASE1_TYPES + ('midrash', 'tosefta', 'halacha')


def title_of(typ, key):
    p = key.split(':')
    if typ == 'halacha':
        return ':'.join(p[:2]) if len(p) > 1 else key   # sa:Orach Chaim, sa-admur:תלמוד תורה
    return p[1] if len(p) > 1 else key


def reason(C, typ, key):
    """Why a Phase 1 key did not resolve."""
    p = key.split(':')
    if len(p) < 3:
        return 'no_locus'
    name, rest = p[1], p[2:]
    if typ == 'tanakh':
        known = name in C.ix['tanakh']
    elif typ == 'shas':
        known = name in C.ix['bavli']
    elif typ == 'mishna':
        known = name in C.ix['mishnah'] or name in ('Pirkei Avot', "Ta'anit")
    elif typ == 'yerushalmi':
        known = name in C.ix['yerushalmi']
        if known and len(rest) == 1 and re.fullmatch(r'\d+[ab]', rest[0]):
            return 'daf_amud_other_edition'
    else:
        known = C.rambam_name(name) is not None
    if not known:
        return 'unknown_title'
    if not all(re.fullmatch(r'\d+[ab]?', x) for x in rest):
        return 'bad_locus'
    return 'locus_not_in_chitas'


def run(app, C=None):
    C = C or CanonTargets()
    idx = L(f'{app}/data/refs/index.js')
    types, statuses = idx['types'], idx['statuses']
    rows = collections.Counter()
    before = collections.Counter()
    after = collections.Counter()
    sef_before = collections.Counter()
    why = collections.defaultdict(collections.Counter)
    titles = collections.defaultdict(collections.Counter)
    unresolved_names = collections.defaultdict(collections.Counter)
    keys_seen = collections.defaultdict(set)
    keys_hit = collections.defaultdict(set)
    cache = {}
    for slug in idx['src_slugs']:
        for ch in idx['chunks'].get(slug, []):
            d = L(f'{app}/data/refs/{slug}/{ch}.js')
            ci = {c: i for i, c in enumerate(d['cols'])}
            for r in d['rows']:
                typ = types[r[ci['type']]]
                if typ not in REPORT_TYPES:
                    continue
                key = d['keys'][r[ci['key']]]
                rows[typ] += 1
                keys_seen[typ].add(key)
                ok = statuses[r[ci['status']]] == 'ok'
                if ok:
                    before[typ] += 1
                if 'sefaria' in ci and r[ci['sefaria']]:
                    sef_before[typ] += 1
                if typ not in PHASE1_TYPES:
                    if ok:
                        after[typ] += 1
                    else:   # Phase 2 inventory: only what has no internal target yet
                        titles[typ][title_of(typ, key)] += 1
                    continue
                if key not in cache:
                    cache[key] = C.resolve(key)
                hit = cache[key]
                if hit or ok:
                    after[typ] += 1
                if hit:
                    keys_hit[typ].add(key)
                else:
                    rs = reason(C, typ, key)
                    why[typ][rs] += 1
                    if rs == 'unknown_title':
                        unresolved_names[typ][key.split(':')[1]] += 1
    by_type = {}
    for t in REPORT_TYPES:
        if not rows[t]:
            continue
        by_type[t] = {
            'refs': rows[t], 'internal_before': before[t], 'internal_after': after[t],
            'internal_after_pct': round(100 * after[t] / rows[t], 2),
            'keys': len(keys_seen[t]), 'keys_resolved': len(keys_hit[t]),
            'sefaria_column_rows': sef_before[t],
            'unresolved_reasons': dict(why[t].most_common()),
        }
    p1 = [t for t in PHASE1_TYPES if rows[t]]
    tot = {k: sum(by_type[t][k] for t in p1) for k in ('refs', 'internal_before', 'internal_after')}
    tot['internal_after_pct'] = round(100 * tot['internal_after'] / tot['refs'], 2) if tot['refs'] else 0
    return {
        'schema': 1,
        'phase1_types': list(PHASE1_TYPES),
        'phase1_totals': tot,
        'by_type': by_type,
        'phase2_inventory': {
            t: [[name, n] for name, n in titles[t].most_common()] for t in ('midrash', 'tosefta', 'halacha')
        },
        'phase1_unknown_titles': {t: [[n, c] for n, c in v.most_common()] for t, v in unresolved_names.items()},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--app', default='.')
    ap.add_argument('--out', default='')
    a = ap.parse_args()
    rep = run(os.path.abspath(a.app))
    s = json.dumps(rep, ensure_ascii=False, indent=1)
    if a.out:
        with open(a.out, 'w', encoding='utf-8', newline='\n') as f:
            f.write(s + '\n')
    print(json.dumps({'phase1_totals': rep['phase1_totals'],
                      'by_type': {t: {k: v[k] for k in ('refs', 'internal_before', 'internal_after', 'internal_after_pct',
                                                        'unresolved_reasons')}
                                  for t, v in rep['by_type'].items()}}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
