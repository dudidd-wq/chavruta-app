#!/usr/bin/env python3
"""Strictly validate Wave 3 AI picks against their request metadata and the current reader.

Every pick must name a candidate from the request's own allowlist (code "n<nid>", or an integer index into
the candidate list). The target slug and nid must exist in the current reader TOC and be text-backed, must not
link a source to itself, and Or HaTorah targets must match any parsha/sefer the label or key names. The packed
source row must still exist, unresolved (status != ok, no reader target, no Sefaria path, not a Phase 1 canon
ref). Accepted picks are written as jsonl for `targeted_refresh.py --ai-picks`; rejections go to a separate file.

  python tools/refs/apply_wave3.py --app . --picks high.jsonl --meta part01.meta.jsonl part02.meta.jsonl \
      --out accepted.jsonl --rejected rejected.jsonl
"""
import argparse, collections, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OHT = ("or-hatorah", "or-hatorah-hb")


def strict_json(line):
    def unique(pairs):
        d = dict(pairs)
        if len(d) != len(pairs):
            raise ValueError("duplicate JSON member")
        return d
    return json.loads(line, object_pairs_hook=unique)


class Reader:
    """TOC paths and text-backed nodes of the given slugs (same rules as the Wave 3 builder)."""
    def __init__(self, app, slugs):
        from common import paras
        from extract import strip
        from toc_targets import toc, kids, title
        self.paths, self.sample, self.first = {}, {}, {}
        for slug in sorted(slugs):
            if not os.path.isfile(os.path.join(app, 'data', 'text', slug, 'toc.js')):
                continue
            nodes = toc(slug)
            text = {}
            for _, p in paras(slug):
                if p[1] and p[1].strip():
                    excerpt = strip(str(re.sub(r"<h3>.*?</h3>", "", p[1][:950], flags=re.S)))[0][:460].strip()
                    if excerpt:
                        text[p[0]] = excerpt

            def visit(i, parent):
                row = nodes[i]
                key = slug, row[0]
                path = parent + (title(row),)
                leaf = key if row[0] in text else None
                for child in kids(nodes, i):
                    found = visit(child, path)
                    leaf = leaf or found
                if leaf:
                    self.paths[key] = path
                    self.first[key] = leaf
                    self.sample[key] = text[leaf[1]]
                return leaf
            visit(0, ())


# ---- Or HaTorah section guard (ported from the Wave 3 retrieve.py; unknown names fail closed) ----
def _oht_rules():
    from vendor.resolve_v2 import SECTIONS, CHUMASHIM, PARSHA_TO_SEFER
    from chassidus_toc import parsha
    from refparse import normalize_quotes
    aliases = {
        "ויצא": "ויצא", "ואתהנן": "ואתחנן", "ואהחנן": "ואתחנן", "דבריס": "דברים",
        "תןריע": "תזריע", "אסור": "אמור", "הוקת": "חקת", "תיי שרה": "חיי שרה", "הצא": "תצא",
        "יתוו": "יתרו", "ראר": "ראה", "משפסמז": "משפטים", "כיתשא": "כי תשא",
        "כי תבא": "תבא",
        'יוה"כ': "יום הכפורים", 'חה"ש': "שבועות", 'ניך': "נביאים וכתובים",
        "ואתחנז": "ואתחנן", "ואחחנן": "ואתחנן", "ואתחנו": "ואתחנן", "נראשית": "בראשית",
        "ניצבים": "נצבים", "הברכה": "ברכה", "וזאת הברכה": "ברכה", "חוקת": "חקת", "פינחס": "פנחס",
        "אחרי מות": "אחרי", "תשא": "כי תשא", 'חיי"ש': "חיי שרה", 'ח"ש': "חיי שרה",
        'שה"ש': "שיר השירים", 'שיה"ש': "שיר השירים", 'מג"א': "מגלת אסתר", "מגילת אסתר": "מגלת אסתר",
        'נ"ך': "נביאים וכתובים", "נביאים": "נביאים וכתובים", "כתובים": "נביאים וכתובים",
        "סידור": "על סידור (תפילה)", 'ענינים': 'מארז"ל וענינים', 'עניינים': 'מארז"ל וענינים',
        'מארז"ל': 'מארז"ל וענינים', "יהל אור": "תהלים", "תהילים": "תהלים",
        "ישעי": "ישעיה", "ירמי": "ירמיה", "צפני": "צפניה",
        'חגה"ש': "שבועות", 'דרושי ר"ה': "ראש השנה", 'דרושים לר"ה': "ראש השנה",
    }
    special = {"ישעיה", "ירמיה", "צפניה", "יחזקאל", "איוב", "איכה", "תהלים", "רות", "קהלת", "משלי",
               "מיכה", "דניאל", "יהושע", "שופטים", "מלכים", "שמואל", "הושע", "יונה", "זכריה", "מלאכי"}
    series_names = set(CHUMASHIM) | {"שיר השירים", "נביאים וכתובים", "מגלת אסתר", 'מארז"ל וענינים', "על סידור (תפילה)"}
    names = set(SECTIONS) | set(PARSHA_TO_SEFER) | set(aliases) | set(aliases.values()) | special | series_names
    name_rx = re.compile(r"(?<![א-ת])(?:[בלמ]?(?:פרשת |פ' |ר\"פ )?)?(" +
                         "|".join(map(re.escape, sorted(names, key=lambda s: (-len(s), s)))) + r")(?![א-ת])")

    def norm(s):
        s = parsha(normalize_quotes(s))
        return aliases.get(s, s)

    explicit_rx = re.compile(r"(?<![א-ת])(?:פרשת|פ'|ר\"פ|ס\"פ)\s+(" +
                             "|".join(map(re.escape, sorted(names, key=lambda s: (-len(s), s)))) + r")(?![א-ת])")

    def required(key, label, kind='oht'):
        if kind != 'oht':
            # A maamar opening quotes a verse ("לאמר", "בהעלותך את הנרות"); its words are not a section
            # designation. Only an explicit parsha marker in the label names a parsha here.
            return {norm(m[1]) for m in explicit_rx.finditer(normalize_quotes(label))}
        tags = {norm(x) for x in key.split(":")[1:] if not x.isascii()}
        label = normalize_quotes(label)
        label = re.sub(r'אוה"ת(?=[א-ת])', 'אוה"ת ', label)
        label = re.sub(r"(?<![א-ת])(?:[א-ת]\s+){2,}[א-ת](?![א-ת])", lambda m: m[0].replace(" ", ""), label)
        tags.update(norm(m[1]) for m in name_rx.finditer(label))
        if not tags:
            rest = re.sub(r'^[ובלכמשה]{0,2}(?:אוה"ת|אור התורה)', "", label).strip(' ,-.()[]–—:"')
            if rest and not re.match(r"""(?:שם\b|פרשתנו\b|כאן\b|שבהערה|הנ"ל|[סר]?ע['״"]|ריש ע'|כרך |להצ"צ |ד"ה |עה"פ\s+[(]?ע')""", rest):
                tags.add("?")
        return tags

    def accepts(reader, key, tags):
        if key[0] not in OHT:
            return False
        path = reader.paths[key]
        if len(path) < 3:
            return not tags
        series = re.split(r"\s*-?\s*כרך ", path[1])[0]
        if key[0] == "or-hatorah":
            section = path[2].split(" - ")[-1] if path[2].startswith("הוספות - ") else path[2].split(" - ")[0]
            section = re.sub("^הוספות ", "", section)
            sections = {norm(section)}
            if "שבועות" in section:
                sections.add("שבועות")
        else:
            head = reader.sample[key][:58]
            header = re.search(r'^(?:אור|א ו ר|אוד)\s+(.{1,24}?)\s+(?:התורה|התורח|חתורה|חחורח)\b', head)
            sections = {norm(header[1])} if header else set()
        for name in tags:
            if name in series_names:
                if name != series:
                    return False
            elif name == "?" or name not in sections or PARSHA_TO_SEFER.get(name, "בראשית" if name == "ויצא" else series) != series:
                return False
        return True
    return required, accepts


def resolve_pick(pick, cands):
    """pick -> candidate code from the request's own allowlist, or None."""
    codes = list(cands)
    if isinstance(pick, bool) or pick is None:
        return None
    if isinstance(pick, int):
        return codes[pick] if 0 <= pick < len(codes) else None
    if isinstance(pick, str):
        if pick in cands:
            return pick
        if re.fullmatch(r"\d+", pick):
            if "n" + pick in cands:
                return "n" + pick
            i = int(pick)
            return codes[i] if 0 <= i < len(codes) else None
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--app', default='.')
    ap.add_argument('--picks', required=True)
    ap.add_argument('--meta', nargs='+', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--rejected', required=True)
    ap.add_argument('--conf', type=int, default=3, help='conf column for accepted picks (3 = high)')
    a = ap.parse_args()
    app = os.path.abspath(a.app)
    os.environ['CHAVRUTA_APP'] = app
    from targeted_refresh import load_layer, STATUS, METHODS, has_reader_target, canon_id

    meta = {}
    for f in a.meta:
        for line in open(f, encoding='utf-8'):
            if line.strip():
                m = strict_json(line)
                if m['custom_id'] in meta:
                    raise ValueError('duplicate metadata id ' + m['custom_id'])
                meta[m['custom_id']] = m
    picks, seen = [], set()
    for line in open(a.picks, encoding='utf-8'):
        if line.strip():
            p = strict_json(line)
            picks.append(p)

    rej = collections.Counter(); rejected = []; cand = []
    def reject(p, why, **kw):
        rej[why] += 1; rejected.append(dict(custom_id=p.get('custom_id'), pick=p.get('pick'), reason=why, **kw))

    for p in picks:
        cid = p.get('custom_id')
        if not isinstance(cid, str) or cid in seen:
            reject(p, 'duplicate_or_invalid_id'); continue
        seen.add(cid)
        m = meta.get(cid)
        if m is None:
            reject(p, 'no_metadata'); continue
        code = resolve_pick(p.get('pick'), m['cands'])
        if code is None:
            reject(p, 'pick_not_in_allowlist'); continue
        c = m['cands'][code]
        if code != 'n' + str(c['nid']) or not isinstance(c['nid'], int) or not isinstance(c['slug'], str):
            reject(p, 'candidate_code_mismatch'); continue
        cand.append((p, m, code, (c['slug'], c['nid'])))

    reader = Reader(app, {k[0] for *_, k in cand})
    required, accepts = _oht_rules()
    idx, rows = load_layer(app)
    by_occ = collections.defaultdict(list)
    wanted = {(m['slug'], m['src'], m['seg'], m['start'], m['key']) for _, m, _, _ in cand}
    for s, rs in rows.items():
        for ch, r in rs:
            k = (s, r[0], r[2], r[4], r[7])
            if k in wanted:
                by_occ[k].append(r)

    out, targets_used = [], collections.Counter()
    for p, m, code, key in cand:
        if key not in reader.paths:
            reject(p, 'target_not_in_reader_toc', target=list(key)); continue
        if key == (m['slug'], m['src']) or reader.first[key] == (m['slug'], m['src']):
            reject(p, 'self_link', target=list(key)); continue
        if m.get('kind') == 'oht' or key[0] in OHT:
            tags = required(m['key'], m['label'], m.get('kind'))
            if not accepts(reader, key, tags):
                reject(p, 'oht_parsha_sefer_mismatch', target=list(key), tags=sorted(tags),
                       path=list(reader.paths[key][:3])); continue
        occ = by_occ.get((m['slug'], m['src'], m['seg'], m['start'], m['key']), [])
        if len(occ) != 1:
            reject(p, 'source_row_missing' if not occ else 'source_row_not_unique'); continue
        r = occ[0]
        if r[5] != m['end']:
            reject(p, 'source_row_span_changed'); continue
        if r[10] == STATUS.index('ok'):
            reject(p, 'already_resolved_canon' if canon_id(r[7]) and not has_reader_target(r) else 'already_resolved'); continue
        if has_reader_target(r) or r[15] or r[9] in (METHODS.index('ai'), METHODS.index('sefaria')):
            reject(p, 'already_has_target_or_ai'); continue
        out.append(dict(slug=m['slug'], src=m['src'], seg=m['seg'], start=m['start'], end=m['end'], key=m['key'],
                        t_slug=key[0], t_nid=key[1], conf=a.conf, custom_id=m['custom_id'],
                        bucket=m.get('bucket'), kind=m.get('kind')))
        targets_used[key[0]] += 1

    with open(a.out, 'w', encoding='utf-8') as f:
        for x in out:
            f.write(json.dumps(x, ensure_ascii=False) + '\n')
    with open(a.rejected, 'w', encoding='utf-8') as f:
        for x in rejected:
            f.write(json.dumps(x, ensure_ascii=False) + '\n')
    rep = dict(picks=len(picks), metadata=len(meta), accepted=len(out), rejected=sum(rej.values()),
               rejected_by_reason=dict(rej), accepted_by_bucket=dict(collections.Counter(x['bucket'] for x in out)),
               accepted_by_target_slug=dict(targets_used.most_common()))
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
