#!/usr/bin/env python3
"""Pilots (rules only, no merge, no API): 20 LS notes + 20 COL high-conf matches."""
from __future__ import annotations

import collections, json, random, re, subprocess, sys
from pathlib import Path

WT = Path("/workspace/chavruta/github/work/chavruta-app-zichronot-yiddish-20261126")
GIT = ["git", "-C", str(WT), "show"]
OUT = Path("/workspace/chavruta/work/cite-corr-pilot-20261126")
COL_JS = Path("/workspace/chavruta/work/col-pagemap-rerun-20261122/col-classify.js")
COL_Q = Path("/workspace/chavruta/work/col-pagemap-rerun-20261122/queue-525.jsonl")

sys.path.insert(0, "/workspace/chavruta/work/pr539")

_VAL = {c: v for c, v in zip("אבגדהוזחטיכלמנסעפצקרשת",
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400])}
_VAL.update({"ך": 20, "ם": 40, "ן": 50, "ף": 80, "ץ": 90})

CHASSIDUS = {
    "ליקוטי שיחות", "תורה אור", "ליקוטי תורה", "אור התורה", "תורת חיים",
    "תניא", "אמרי בינה", "שערי תשובה", "עטרת ראש", "דרך מצותיך",
    "המשך תער״ב", "המשך תרס״ו", "קונטרס ומעין", "ספר השיחות",
    "ספר המאמרים", "ספר המאמרים מלוקט", "תורת מנחם", "תורת מנחם — ספר המאמרים",
    "אגרות קודש", "היום יום", "ספרי הבעש״ט והמגיד", "מאמרי אדה״ז",
    "מאמרי אדמו״ר האמצעי", "שו״ע אדה״ז", "ליקוטי דיבורים",
}


def gematria(tok: str):
    t = (tok or "").replace("״", "").replace('"', "").replace("'", "").replace("׳", "")
    if not t or any(c not in _VAL for c in t):
        return None
    return sum(_VAL[c] for c in t)


def show(path: str) -> str:
    return subprocess.check_output(GIT + [f"origin/main:{path}"], text=True)


def parse_d(raw: str) -> dict:
    m = re.search(r'window\.__D\("[^"]+",(\{.*\})\s*\)\s*;?\s*$', raw, re.S)
    if not m:
        raise SystemExit("cannot parse payload")
    return json.loads(m.group(1))


def load_toc(slug: str):
    return parse_d(show(f"data/text/{slug}/toc.js"))["n"]


def is_leaf(rec) -> bool:
    return not (len(rec) > 2 and isinstance(rec[2], list))


def build_ls_map(n):
    vol_re = re.compile(r"^כרך\s+(.+)$")
    em_re = re.compile(r"^עמ׳\s*(\d+)$")
    m = collections.defaultdict(list)
    titles = {}
    id_to_vol = {}
    for rec in n:
        mv = vol_re.match(rec[1] or "")
        if not mv or is_leaf(rec):
            continue
        vol = gematria(mv.group(1).replace('"', "").replace("״", "").replace("׳", ""))
        if not vol:
            continue
        titles[vol] = rec[1]
        stack = list(rec[2])
        while stack:
            ch = n[stack.pop(0)]
            id_to_vol[ch[0]] = vol
            if not is_leaf(ch):
                stack[0:0] = ch[2]
                continue
            t = (ch[1] or "").strip()
            mm = em_re.match(t)
            if mm:
                m[vol, int(mm.group(1))].append(ch[0])
            elif t.isdigit():
                m[vol, int(t)].append(ch[0])
    return m, titles, id_to_vol


def build_section_daf_maps(n):
    sections = []

    def rec_map(idx, section_title):
        rec = n[idx]
        if is_leaf(rec):
            t = (rec[1] or "").strip()
            mm = re.match(r"^([א-ת]{1,4})[, ]\s*([א-ד])$", t)
            if mm and gematria(mm.group(1)):
                return {(gematria(mm.group(1)), "אבגד".index(mm.group(2)) + 1): rec[0]}
            return {}
        acc = {}
        for c in rec[2]:
            acc.update(rec_map(c, rec[1] or section_title))
        if acc and rec[0] != n[0][0]:
            sections.append((rec[1] or section_title, dict(acc), rec[0]))
        return acc

    rec_map(0, n[0][1])
    return sections


def build_oht_maps(n, kind: str):
    vols = []
    em = re.compile(r"^עמ׳\s*(\d+)$")

    def pages_under(idx):
        rec = n[idx]
        out = {}
        if is_leaf(rec):
            t = (rec[1] or "").strip()
            if kind == "hb":
                mm = em.match(t)
                if mm:
                    out[int(mm.group(1))] = rec[0]
            else:
                g = gematria(t) if re.fullmatch(r"[א-ת]{1,5}", t) else None
                if g:
                    out[g] = rec[0]
            return out
        for c in rec[2]:
            out.update(pages_under(c))
        return out

    root = n[0]
    if not is_leaf(root):
        for c in root[2]:
            rec = n[c]
            p = pages_under(c)
            if p:
                vols.append((rec[1], p, rec[0]))
    return vols


def build_tanya_map(n):
    out = {}

    def walk_sec(idx, sec):
        rec = n[idx]
        if is_leaf(rec):
            mm = re.match(r"^פרק\s+(.+)$", rec[1] or "")
            if mm:
                g = gematria(mm.group(1).strip()) or (int(mm.group(1)) if mm.group(1).isdigit() else None)
                if g:
                    out[(sec, g)] = rec[0]
            return
        title = rec[1] or sec
        for c in rec[2]:
            walk_sec(c, title if rec[0] != n[0][0] else sec)

    walk_sec(0, "")
    return out


def parse_vol(text: str):
    t = text.replace("״", '"').replace("׳", "'")
    patterns = [
        (r'ח"([א-ת]{1,3})(?![א-ת])', lambda m: gematria(m.group(1))),
        (r'חי"([א-ת])(?![א-ת])', lambda m: 10 + (gematria(m.group(1)) or 0)),
        (r'חט"ו(?![א-ת])', lambda m: 15),
        (r'חט"ז(?![א-ת])', lambda m: 16),
        (r'חכ"([א-ט])(?![א-ת])', lambda m: 20 + (gematria(m.group(1)) or 0)),
        (r'כרך\s+([א-ת]{1,3}|\d+)', lambda m: int(m.group(1)) if m.group(1).isdigit() else gematria(m.group(1))),
    ]
    for rx, fn in patterns:
        m = re.search(rx, t)
        if m:
            v = fn(m)
            if v and 1 <= v <= 45:
                return v
    return None


def parse_page(text: str):
    t = text.replace("״", '"').replace("׳", "'")
    m = re.search(r'(?:ס"ע|ע(?:מ)?["\']?)\s*([0-9]{1,4}|[א-ת]{1,5})', t)
    if not m:
        return None
    g = m.group(1)
    return int(g) if g.isdigit() else gematria(g)


def parse_daf(text: str):
    m = re.search(r"([א-ת]{1,4})\s*,\s*([א-ד])", text.replace("״", '"'))
    if not m:
        return None
    d = gematria(m.group(1))
    if not d:
        return None
    return d, "אבגד".index(m.group(2)) + 1


def norm_he(s: str) -> str:
    s = re.sub(r"[\u0591-\u05c7]", "", s or "")
    s = s.replace("״", '"').replace("׳", "'").replace("'", '"')
    return re.sub(r"\s+", " ", s).strip()


def load_series_pages(slug: str, index_series, wanted: set):
    s = next(x for x in index_series if x["slug"] == slug)
    pages = {}
    for i in range(s["chunks"]):
        try:
            raw = show(f"data/text/{slug}/c{i:03d}.js")
        except FileNotFoundError:
            # A TOC-only checkout can still build the structural maps.
            continue
        d = parse_d(raw)
        for rec in d["p"]:
            pid = rec[0]
            if wanted is not None and pid not in wanted:
                continue
            text = rec[1] if len(rec) > 1 else ""
            notes = rec[2] if len(rec) > 2 else []
            pages[pid] = (text or "", notes or [])
    return pages


def infer_book(raw: str, parsed_book):
    if parsed_book:
        return parsed_book
    t = raw.replace("״", '"')
    if re.search(r'לקו"ש|ליקוטי שיחות', t):
        return "ליקוטי שיחות"
    if re.search(r'תו"א|תורה אור', t):
        return "תורה אור"
    if re.search(r'לקו"ת|ליקוטי תורה', t) and "אריז" not in t:
        return "ליקוטי תורה"
    if re.search(r'אוה"ת|אור התורה', t):
        return "אור התורה"
    if "תניא" in t:
        return "תניא"
    if re.search(r'תו"ח|תורת חיים', t):
        return "תורת חיים"
    if re.search(r'תו"מ|תורת מנחם', t):
        return "תורת מנחם"
    return None


def lookup_daf(sections, parsha, daf, amud):
    pn = (parsha or "").replace("פרשה ", "").replace("פרשת ", "").replace("פרשתנו", "").strip()
    hits = []
    for title, mp, _rid in sections:
        t = (title or "").replace("פרשה ", "").replace("פרשת ", "")
        if pn and (pn in t or t in pn or t.endswith(pn) or pn.endswith(t)):
            if (daf, amud) in mp:
                hits.append((title, mp[daf, amud]))
    if hits:
        return hits[0]
    ids = []
    for title, mp, _rid in sections:
        if (daf, amud) in mp:
            ids.append((title, mp[daf, amud]))
    uniq = {i for _, i in ids}
    if len(uniq) == 1:
        return ids[0]
    return None


def pick_20(cands):
    by = collections.defaultdict(list)
    for c in cands:
        by[c["book"]].append(c)
    quota = [
        ("ליקוטי שיחות", 8),
        ("תורה אור", 3),
        ("ליקוטי תורה", 3),
        ("אור התורה", 2),
        ("תניא", 2),
        ("תורת חיים", 1),
        ("תורת מנחם", 1),
    ]
    picked, used = [], set()

    def take(lst, k):
        lst = [x for x in lst if id(x) not in used]
        lst = sorted(lst, key=lambda x: (x.get("src_vol") or 0, x["src_id"], str(x["note_n"])))
        if len(lst) <= k:
            choice = lst
        else:
            step = len(lst) / k
            choice = [lst[int(i * step)] for i in range(k)]
        for x in choice:
            used.add(id(x))
        return choice

    for book, k in quota:
        picked.extend(take(by.get(book, []), k))
    if len(picked) < 20:
        rest = [c for c in cands if id(c) not in used]
        rest = sorted(rest, key=lambda x: (0 if x.get("page") or x.get("daf") else 1, x["book"], x["src_id"]))
        picked.extend(rest[: 20 - len(picked)])
    return picked[:20]


def col_vol_page(book, printed_page):
    b = (book or "").replace("״", '"').replace("׳", "'")
    m = re.search(r"לקוטי שיחות\s+(.+)$", b)
    if not m or printed_page in (None, ""):
        return None
    tok = m.group(1).strip().strip("'").strip('"').replace('"', "")
    if tok.endswith("'"):
        tok = tok[:-1]
    vol = int(tok) if tok.isdigit() else gematria(tok)
    if not vol:
        return None
    return vol, int(printed_page)


def cite_needles(citation: str):
    c = norm_he(citation)
    needles = [c, c.replace('זח"א', "זהר חלק א").replace('זח"ב', "זהר חלק ב").replace('זח"ג', "זהר חלק ג").replace("זוהר", "זהר")]
    needles.append(re.sub(r"\s*,\s*", ", ", c))
    m = re.search(r"([א-ת]{1,4})\s*,\s*([א-ד])", citation.replace('"', ""))
    if m:
        needles.extend([f"{m.group(1)}, {m.group(2)}", f"{m.group(1)},{m.group(2)}"])
    return [n for n in needles if n]


def main():
    from chavruta.citations import parse_note

    print("Loading index + TOCs…")
    index = parse_d(show("data/text/index.js"))["series"]
    ls_toc = load_toc("likkutei-sichot")
    ls_map, ls_vol_titles, ls_id_to_vol = build_ls_map(ls_toc)
    print(f"  LS map entries: {len(ls_map)} vols: {sorted(ls_vol_titles)}")

    to_secs = build_section_daf_maps(load_toc("torah-or"))
    lt_secs = build_section_daf_maps(load_toc("likkutei-torah"))
    tc_secs = build_section_daf_maps(load_toc("torat-chaim"))
    oht = build_oht_maps(load_toc("or-hatorah"), "cl")
    oht_hb = build_oht_maps(load_toc("or-hatorah-hb"), "hb")
    tanya = build_tanya_map(load_toc("tanya"))
    print(f"  TO {len(to_secs)} LT {len(lt_secs)} TC {len(tc_secs)} OHT {len(oht)}/{len(oht_hb)} Tanya {len(tanya)}")

    print("Scanning LS footnotes…")
    s = next(x for x in index if x["slug"] == "likkutei-sichot")
    n_notes = 0
    cands = []
    for i in range(s["chunks"]):
        d = parse_d(show(f"data/text/likkutei-sichot/c{i:03d}.js"))
        for rec in d["p"]:
            pid = rec[0]
            text = rec[1] if len(rec) > 1 else ""
            notes = rec[2] if len(rec) > 2 else []
            src_vol = ls_id_to_vol.get(pid)
            for note in notes or []:
                n_notes += 1
                nnum = note[0] if note else ""
                ntext = note[2] if len(note) > 2 else (note[1] if len(note) > 1 else "")
                if not ntext:
                    continue
                try:
                    refs = [r for r in parse_note(ntext, "", {}, before="", unit_dh="") if r.book in CHASSIDUS]
                except Exception:
                    refs = []
                raw = ntext
                book = infer_book(raw, refs[0].book if refs else None)
                if not book:
                    continue
                r0 = refs[0] if refs else None
                vol = parse_vol(raw) if book == "ליקוטי שיחות" else None
                page = parse_page(raw)
                daf = parse_daf(raw)
                section = (r0.section if r0 else "") or ""
                perek = None
                if book == "תניא":
                    m = re.search(r"פ(?:רק|[\'\"״])\s*([א-ת]{1,3}|\d+)", raw)
                    if m:
                        perek = int(m.group(1)) if m.group(1).isdigit() else gematria(m.group(1))
                locatable = bool(
                    (book == "ליקוטי שיחות" and vol and page)
                    or (daf and book in ("תורה אור", "ליקוטי תורה", "תורת חיים"))
                    or (book == "אור התורה" and (page or daf))
                    or (book == "תניא" and perek)
                )
                if not locatable:
                    continue
                cands.append({
                    "src_id": pid, "src_vol": src_vol, "note_n": nnum, "note": ntext,
                    "book": book, "vol": vol, "page": page, "daf": daf,
                    "section": section, "perek": perek,
                })
    print(f"  notes scanned: {n_notes}; locatable chassidus cands: {len(cands)}")
    bybook = collections.Counter(c["book"] for c in cands)
    print("  by book:", dict(bybook))
    sample = pick_20(cands)
    print(f"  picked {len(sample)}")

    results = []
    wanted = collections.defaultdict(set)
    for c in sample:
        book, vol, page, daf, section = c["book"], c["vol"], c["page"], c["daf"], c["section"]
        target = None
        how = ""
        status = "unresolved"
        detail = ""
        slug = {
            "ליקוטי שיחות": "likkutei-sichot",
            "תורה אור": "torah-or",
            "ליקוטי תורה": "likkutei-torah",
            "תניא": "tanya",
            "תורת חיים": "torat-chaim",
        }.get(book)

        if book == "ליקוטי שיחות" and vol and page:
            ids = ls_map.get((vol, page), [])
            how = f"LS כרך {vol} עמ׳ {page}"
            if ids:
                prefer = 1300000000 + vol * 10000 + 1000 + page
                target = prefer if prefer in ids else ids[0]
                status = "ok"
                if len(ids) > 1:
                    detail = f"כפילות TOC: {ids}"
            else:
                status = "missing_page"
                near = [p for v, p in ls_map if v == vol]
                if near:
                    detail = f"בכרך יש עמ׳ {min(near)}–{max(near)} ({len(near)} עמודים מתויגים)"
        elif book in ("תורה אור", "ליקוטי תורה", "תורת חיים") and daf:
            secs = {"תורה אור": to_secs, "ליקוטי תורה": lt_secs, "תורת חיים": tc_secs}[book]
            hit = lookup_daf(secs, section, daf[0], daf[1])
            if hit:
                target, status, how = hit[1], "ok", f"{book} {hit[0]} {daf[0]},{'אבגד'[daf[1]-1]}"
            else:
                status, how = "missing_page", f"{book} {section or ''} {daf} לא נמצא"
        elif book == "אור התורה" and page:
            hits = [(title, mp[page], "cl") for title, mp, _rid in oht if page in mp]
            hits += [(title, mp[page], "hb") for title, mp, _rid in oht_hb if page in mp]
            if section:
                hits2 = [h for h in hits if section in h[0]]
                if hits2:
                    hits = hits2
            if len(hits) == 1:
                target, status = hits[0][1], "ok"
                slug = "or-hatorah-hb" if hits[0][2] == "hb" else "or-hatorah"
                how = f"או״ת {hits[0][0]} עמ׳ {page}"
            elif hits:
                status, how = "ambiguous", f"או״ת עמ׳ {page} בכמה כרכים"
                detail = "; ".join(f"{h[0]}:{h[1]}" for h in hits[:6])
                target, slug = hits[0][1], ("or-hatorah-hb" if hits[0][2] == "hb" else "or-hatorah")
            else:
                status, how = "missing_page", f"או״ת עמ׳ {page} לא נמצא"
        elif book == "תניא" and c.get("perek"):
            key = ("ליקוטי אמרים", c["perek"])
            if key in tanya:
                target, status, how = tanya[key], "ok", f"תניא ליקוטי אמרים פרק {c['perek']}"
            else:
                opts = [(sec, i) for (sec, p), i in tanya.items() if p == c["perek"]]
                if len(opts) == 1:
                    target, status, how = opts[0][1], "ok", f"תניא {opts[0][0]} פרק {c['perek']}"
                elif opts:
                    status, how, detail = "ambiguous", f"תניא פרק {c['perek']}", str(opts)
                else:
                    status, how = "missing_page", f"תניא פרק {c['perek']} לא נמצא"
        else:
            how = "אין מספיק נתוני מיקום"

        rec = {
            **{k: c[k] for k in ("src_id", "src_vol", "note_n", "note", "book", "vol", "page", "daf", "section", "perek")},
            "target_id": target, "target_slug": slug, "status": status, "how": how, "detail": detail,
            "href": f"#/read/{slug}/{target}" if target and slug else None,
        }
        if target and slug:
            wanted[slug].add(target)
        wanted["likkutei-sichot"].add(c["src_id"])
        results.append(rec)

    print("Loading typography pages for verification…")
    loaded = {slug: load_series_pages(slug, index, ids) for slug, ids in wanted.items()}
    for rec in results:
        tid, slug = rec["target_id"], rec["target_slug"]
        if rec["status"] in ("ok", "ambiguous") and tid and slug:
            page = loaded.get(slug, {}).get(tid)
            if not page:
                rec["status"] = "missing_text"
                rec["target_snip"] = ""
                rec["verify"] = "המזהה בתוכן אבל אין טקסט בחלק"
            else:
                text, _notes = page
                rec["target_snip"] = (text or "")[:220]
                rec["target_empty"] = not (text or "").strip()
                if rec["target_empty"]:
                    rec["status"] = "empty_target"
                    rec["verify"] = "העמוד קיים אבל ריק"
                else:
                    rec["verify"] = "העמוד קיים ויש בו טקסט"
        else:
            rec["target_snip"] = ""
            rec["verify"] = rec["how"]

    # COL
    print("Sampling COL high-conf items…")
    col = parse_d(COL_JS.read_text())
    items = col["items"]
    queue = {}
    if COL_Q.exists():
        for line in COL_Q.read_text(encoding="utf-8-sig").splitlines():
            if line.strip():
                r = json.loads(line)
                queue[r["id"]] = r

    groups = collections.defaultdict(list)
    for it in items:
        b = it["book"] or ""
        if "לקוטי שיחות" in b:
            key = "ls"
        elif any(x in b for x in ("תשמ", "תשנ", "תש״", 'תש"')):
            key = "tm"
        elif "ספר המאמרים" in b:
            key = "sm"
        elif "אמרי בינה" in b or "שערי תשובה" in b:
            key = "mitteler"
        else:
            key = "resh"
        groups[key].append(it)
    print("  COL groups", {k: len(v) for k, v in groups.items()})
    quota = [("ls", 6), ("tm", 5), ("sm", 3), ("mitteler", 3), ("resh", 3)]
    col_sample = []
    for key, k in quota:
        lst = sorted(groups.get(key, []), key=lambda x: x["id"])
        if not lst:
            continue
        if len(lst) <= k:
            col_sample.extend(lst)
        else:
            step = len(lst) / k
            col_sample.extend(lst[int(i * step)] for i in range(k))
    if len(col_sample) < 20:
        rest = [it for it in items if it["id"] not in {x["id"] for x in col_sample}]
        col_sample.extend(rest[: 20 - len(col_sample)])
    col_sample = col_sample[:20]

    col_rows = []
    col_ls_ids = set()
    for it in col_sample:
        vp = col_vol_page(it["book"], it.get("printed_page"))
        rec = {
            "id": it["id"], "uid": it["uid"], "confidence": it["confidence"],
            "citation": it["citation"], "book": it["book"],
            "printed_page": it.get("printed_page"), "url": it.get("url"),
            "reason": it.get("reason"), "vol_page": vp,
        }
        q = queue.get(it["id"])
        rec["in_queue"] = bool(q)
        if q:
            contains = [c for c in (q.get("cands") or []) if c.get("contains")]
            rec["cands_contains"] = [c.get("uid") for c in contains]
            rec["uid_in_contains"] = it["uid"] in rec["cands_contains"] if contains else None
            rec["uid_in_cands"] = it["uid"] in {c.get("uid") for c in (q.get("cands") or [])}
            chosen = next((c for c in (q.get("cands") or []) if c.get("uid") == it["uid"]), None)
            rec["cand"] = None
            if chosen:
                rec["cand"] = {k: chosen[k] for k in chosen if k in (
                    "title", "path", "page", "printed_start", "printed_end", "pdf_page", "end_pdf_page", "contains")}
                if it.get("printed_page") is not None and chosen.get("printed_start") and chosen.get("printed_end"):
                    rec["page_in_range"] = chosen["printed_start"] <= int(it["printed_page"]) <= chosen["printed_end"]
        if vp:
            ids = ls_map.get(vp, [])
            rec["typo_ids"] = ids
            rec["typo_id"] = ids[0] if ids else None
            if rec["typo_id"]:
                col_ls_ids.add(rec["typo_id"])
        else:
            rec["typo_ids"] = []
            rec["typo_id"] = None
        col_rows.append(rec)

    ls_pages_col = load_series_pages("likkutei-sichot", index, col_ls_ids) if col_ls_ids else {}
    for rec in col_rows:
        evidence = []
        if rec.get("page_in_range") is True:
            evidence.append("העמוד המודפס בטווח היחידה שנבחרה")
        elif rec.get("page_in_range") is False:
            evidence.append("העמוד המודפס מחוץ לטווח היחידה שנבחרה")
        if rec.get("uid_in_contains") is True:
            evidence.append("ה־uid סומן contains במועמדים")
        elif rec.get("uid_in_contains") is False:
            evidence.append("ה־uid לא ב־contains")
        typo_hit = None
        if rec.get("typo_id"):
            page = ls_pages_col.get(rec["typo_id"])
            if not page:
                evidence.append("יש מזהה טיפוגרפיה אבל הטקסט לא נטען")
            else:
                text, notes = page
                blob = norm_he(text + "\n" + "\n".join(n[2] if len(n) > 2 else "" for n in notes))
                rec["typo_snip"] = (text or "")[:220]
                rec["notes_snip"] = " | ".join((n[2][:80] if len(n) > 2 else "") for n in (notes or [])[:6])
                typo_hit = False
                for nd in cite_needles(rec["citation"]):
                    if norm_he(nd) and norm_he(nd) in blob:
                        typo_hit = True
                        evidence.append(f"הציטוט נמצא בעמוד הטיפוגרפיה ({nd})")
                        break
                if typo_hit is False:
                    words = [w for w in re.findall(r"[א-ת]{3,}", rec["citation"]) if w not in ("חלק", "זהר", "זוהר", "ספר")]
                    if words and all((w in blob or w in blob.replace(" ", "")) for w in words[:3]):
                        typo_hit = True
                        evidence.append("מילות הציטוט נמצאו בעמוד (התאמה רופפת)")
                    else:
                        evidence.append("הציטוט לא נמצא בטקסט/הערות של העמוד הטיפוגרפי")
                rec["typo_hit"] = typo_hit
        if rec.get("page_in_range") is False:
            status = "bad"
        elif typo_hit is True and rec.get("page_in_range") is not False:
            status = "ok"
        elif typo_hit is False and rec.get("vol_page"):
            status = "citation_not_on_page"
        elif rec.get("page_in_range") is True or rec.get("uid_in_contains") is True:
            status = "ok_range"
        elif rec.get("typo_id") is None and rec.get("vol_page"):
            status = "missing_typo_page"
        else:
            status = "range_only_unverified"
        rec["status"] = status
        rec["evidence"] = evidence

    ls_counts = collections.Counter(r["status"] for r in results)
    col_counts = collections.Counter(r["status"] for r in col_rows)
    print("LS statuses", dict(ls_counts))
    print("COL statuses", dict(col_counts))

    out = {
        "generated": "2026-11-26 Asia/Jerusalem",
        "ls_notes_scanned": n_notes,
        "ls_locatable_cands": len(cands),
        "ls_cands_by_book": dict(bybook),
        "ls_pilot_n": len(results),
        "ls_status": dict(ls_counts),
        "ls": results,
        "col_pilot_n": len(col_rows),
        "col_status": dict(col_counts),
        "col": col_rows,
    }
    (OUT / "pilot-results.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    print("Wrote", OUT / "pilot-results.json")

    print("\n===== LS PILOT =====")
    for r in results:
        print(f"- מקור: לקו״ש כרך {r.get('src_vol')} id {r['src_id']} הערה {r['note_n']}")
        print(f"  ההערה: {r['note'][:200]}")
        print(f"  יעד: {r['book']} → {r['how']} status={r['status']} href={r.get('href')}")
        print(f"  אימות: {r.get('verify')} {r.get('detail') or ''}")
        if r.get("target_snip"):
            print(f"  קטע יעד: {r['target_snip'][:160]}")
        print()
    print("\n===== COL PILOT =====")
    for r in col_rows:
        print(f"- {r['id']} {r['book']} עמ׳ {r['printed_page']} cite={r['citation']!r} uid={r['uid']} conf={r['confidence']} status={r['status']}")
        print("  ", "; ".join(r["evidence"]))
        if r.get("typo_snip"):
            print("  typo:", r["typo_snip"][:160])
        print()


if __name__ == "__main__":
    main()
