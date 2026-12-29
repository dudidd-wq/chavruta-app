#!/usr/bin/env python3
"""Build vendor/chavruta_canon_index.json: structure + nonempty segment map of chavruta-canon (Phase 2).

Reads a verified chavruta-canon static build (<canon>/index.json, data/<slug>/index.json and data/<slug>/cNNN.js)
and writes a compact structure index recording only work metadata, section paths, chunk indices, and exact
nonempty 1-based segment availability (empty slots are explicitly recorded so canon_targets.py never links to
an empty passage). Zero source text and zero URLs are written.

  python tools/refs/build_phase2_canon_index.py --canon ../chavruta-canon-builder/out
"""
import argparse
import json
import os
from pathlib import Path
import re

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, 'vendor', 'chavruta_canon_index.json')
URLISH = re.compile(r'https?://|www\.|sefaria\.org', re.I)


def load_chunk_js(path):
    s = Path(path).read_text(encoding='utf-8')
    a = s.index('window.__D(')
    c = s.index(',', a)
    r = s[c + 1:].rstrip().rstrip(';').rstrip()
    assert r.endswith(')'), path
    return json.loads(r[:-1])


def build(canon_out):
    root = Path(canon_out)
    top = json.loads((root / 'index.json').read_text(encoding='utf-8'))
    works = {}
    for w in top['works']:
        slug = w['slug']
        wi = json.loads((root / 'data' / slug / 'index.json').read_text(encoding='utf-8'))
        sections = {}
        for ch_name in wi['chunks']:
            ch_num = int(ch_name[1:])
            cd = load_chunk_js(root / 'data' / slug / f'{ch_name}.js')
            for sec_path, segs in cd['s']:
                empties = [i + 1 for i, txt in enumerate(segs) if not str(txt).strip()]
                if len(empties) == len(segs):
                    continue   # skip completely empty sections (builder already drops them)
                spec = [len(segs), empties] if empties else len(segs)
                sections[sec_path] = [ch_num, spec]
        entry = {
            'kind': w['kind'],
            'refs_title': w['refs_title'],
            'title': w['title'],
            'he': wi.get('heTitle') or '',
            'sections': sections,
        }
        if wi.get('aliases'):
            entry['aliases'] = wi['aliases']
        if slug == 'midrash-tanchuma' and wi.get('he_parts'):
            entry['he_parts'] = wi['he_parts']
        if wi.get('section_aliases'):
            entry['section_aliases'] = wi['section_aliases']
        works[slug] = entry
    out = {
        'schema': 1,
        'source': 'chavruta-canon out/ (Phase 2 open-license library)',
        'works': works,
    }
    raw = json.dumps(out, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    if URLISH.search(raw):
        raise ValueError('URL-like string found in generated Phase 2 index')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--canon', required=True, help='verified chavruta-canon out/ directory')
    ap.add_argument('--out', default=DEFAULT_OUT)
    a = ap.parse_args()
    idx = build(a.canon)
    with open(a.out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        f.write('\n')
    n_sec = sum(len(w['sections']) for w in idx['works'].values())
    print(a.out, {'works': len(idx['works']), 'sections': n_sec, 'bytes': os.path.getsize(a.out)})


if __name__ == '__main__':
    main()
