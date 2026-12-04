#!/usr/bin/env python3
"""מחשב מחדש chars/bytes/empty/v של סדרות טקסט בקובץ data/text/index.js (ואת v של האינדקס) אחרי שינוי קבצי c*.js.
שימוש (משורש המאגר):  python3 tools/quality/reindex_series.py SLUG [SLUG ...]"""
import json, sys, os, hashlib, glob


def load(p):
    s = open(p, encoding='utf8').read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])


def main():
    ip = 'data/text/index.js'; idx = load(ip)
    for slug in sys.argv[1:]:
        d = f'data/text/{slug}'; chars = empty = 0
        for f in sorted(glob.glob(f'{d}/c*.js')):
            for p in load(f)['p']:
                chars += len(p[1]); empty += not p[1].strip()
        size = sum(os.path.getsize(f) for f in glob.glob(f'{d}/*'))
        ids = [n[0] for n in load(f'{d}/toc.js')['n']]
        ver = hashlib.sha256(''.join(str(i) for i in sorted(ids)).encode() + str(size).encode()).hexdigest()[:10]
        for s in idx['series']:
            if s['slug'] == slug: s.update(chars=chars, bytes=size, empty=empty, v=ver); print(slug, s['chars'], size, empty, ver)
    mp = open('data/text/map.js', encoding='utf8').read()
    idx['v'] = hashlib.sha256((''.join(s['v'] for s in idx['series']) + mp).encode('utf-8')).hexdigest()[:10]
    open(ip, 'w', encoding='utf8').write('window.__D("text/index",' + json.dumps(idx, ensure_ascii=False, separators=(',', ':')) + ');\n')


if __name__ == '__main__':
    main()
