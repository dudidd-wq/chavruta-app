#!/usr/bin/env python3
"""v2 citation resolver + 50-note LS pilot (rules only, no merge, no API)."""
from __future__ import annotations

import collections, json, random, re, subprocess, sys
from pathlib import Path

sys.path.insert(0, "/workspace/chavruta/work/cite-corr-pilot-20261126")
sys.path.insert(0, "/workspace/chavruta/work/pr539")
if __package__:
    from . import run_pilots as rp
else:
    import run_pilots as rp

OUT = Path("/workspace/chavruta/work/cite-corr-pilot-20261126/v2")
PREV20 = Path("/workspace/chavruta/work/cite-corr-pilot-20261126/pilot-results.json")
SEED = 202611262

BOOK_RX = [
    ("ליקוטי שיחות", r'ליקוטי שיחות|לקוטי שיחות|לקו["״]ש'),
    ("ליקוטי תורה", r'ליקוטי תורה|לקוטי תורה|לקו["״]ת'),
    ("תורה אור", r'תורה אור|תו["״]א'),
    ("תורת חיים", r'תורת חיים|תו["״]ח'),
    ("אור התורה", r'אור התורה|אוה["״]ת'),
    ("תניא", r'(?<![לה])תניא'),
    # split windows so these are not absorbed as LS/OHT pages
    ("ספר השיחות", r'ספר השיחות|סה["״]ש(?![מ])|ספה["״]ש'),
    ("ספר המאמרים", r'ספר המאמרים|סה["״]מ|ספה["״]מ'),
    ("אגרות קודש", r'אגרות[\s\-]?קודש|אג["״]ק'),
]

# longer first
SECTIONS = [
    "שיר השירים", "דרושים לר\"ה", "דרושי ר\"ה", "שמיני עצרת", "שמע\"צ",
    "לך לך", "חיי שרה", "בחוקותי", "בחקותי", "וזאת הברכה", "האזינו",
    "נצבים", "תצא", "בשלח", "יתרו", "תולדות", "חקת", "בלק", "אמור",
    "שלח", "בראשית", "שמות", "ויקרא", "במדבר", "דברים", "וארא", "בא",
    "משפטים", "תרומה", "תצוה", "כי תשא", "ויקהל", "פקודי", "צו", "שמיני",
    "תזריע", "מצורע", "אחרי", "קדושים", "אמר", "בהר", "בחוקתי", "נשא",
    "בהעלותך", "קרח", "קורח", "חקת", "פנחס", "מטות", "מסעי", "ואתחנן",
    "עקב", "ראה", "שופטים", "כי תצא", "כי תבוא", "תבוא", "וילך", "הברכה",
    "ברכה", "וישלח", "וישב", "מקץ", "ויגש", "ויחי", "נח", "וירא", "תולדת",
    "ראש השנה", "ר\"ה", "יוהכ\"פ", "יום הכפורים", "סוכות", "חנוכה", "פורים",
    "פסח", "שבועות",
    "תבא", "לך",
]

PARSHA_TO_SEFER = {
    "בראשית": "בראשית", "נח": "בראשית", "לך לך": "בראשית", "וירא": "בראשית",
    "חיי שרה": "בראשית", "תולדות": "בראשית", "תולדת": "בראשית", "וישלח": "בראשית",
    "וישב": "בראשית", "מקץ": "בראשית", "ויגש": "בראשית", "ויחי": "בראשית",
    "שמות": "שמות", "וארא": "שמות", "בא": "שמות", "בשלח": "שמות", "יתרו": "שמות",
    "משפטים": "שמות", "תרומה": "שמות", "תצוה": "שמות", "כי תשא": "שמות",
    "ויקהל": "שמות", "פקודי": "שמות",
    "ויקרא": "ויקרא", "צו": "ויקרא", "שמיני": "ויקרא", "תזריע": "ויקרא",
    "מצורע": "ויקרא", "אחרי": "ויקרא", "קדושים": "ויקרא", "אמור": "ויקרא",
    "אמר": "ויקרא", "בהר": "ויקרא", "בחוקותי": "ויקרא", "בחקותי": "ויקרא", "בחוקתי": "ויקרא",
    "במדבר": "במדבר", "נשא": "במדבר", "בהעלותך": "במדבר", "שלח": "במדבר",
    "קרח": "במדבר", "קורח": "במדבר", "חקת": "במדבר", "בלק": "במדבר",
    "פנחס": "במדבר", "מטות": "במדבר", "מסעי": "במדבר",
    "דברים": "דברים", "ואתחנן": "דברים", "עקב": "דברים", "ראה": "דברים",
    "שופטים": "דברים", "תצא": "דברים", "כי תצא": "דברים", "תבוא": "דברים",
    "כי תבוא": "דברים", "נצבים": "דברים", "וילך": "דברים", "האזינו": "דברים",
    "ברכה": "דברים", "הברכה": "דברים", "וזאת הברכה": "דברים",
    "תבא": "דברים", "לך": "בראשית",
    "שיר השירים": "שיר השירים",
    'נ"ך': "נביאים וכתובים", "נביאים": "נביאים וכתובים",
    "נביאים וכתובים": "נביאים וכתובים",
    'שמע"צ': "שיר השירים", "שמיני עצרת": "שיר השירים",
}

FOLIO_STOP = {
    "תורה", "התורה", "התודה", "תודה", "תולדות", "תהלים", "תפלה", "תפילה",
    "תשובה", "תצוה", "תרומה", "תמיד", "תחת", "שמות", "שליט", "קדיש", "מפתח",
    "בראשית", "ויקרא", "במדבר", "דברים", "השירים", "פרשת", "המפתח", "המפתחות",
    "תילנ", "תילך", "תהלך", "תנור", "תשמור", "תהעומר", "שם", "שהי", "קנין",
    "שמל", "שני", "שלא", "שכל", "שבו", "שדי", "שדה", "שבת", "שנה", "שער",
}

VOL_RXS = [
    (re.compile(r'ח["״]([א-ת]{1,3})(?![א-ת])'), lambda m: rp.gematria(m.group(1))),
    (re.compile(r'חי["״]([א-ת])(?![א-ת])'), lambda m: 10 + (rp.gematria(m.group(1)) or 0)),
    (re.compile(r'חט["״]ו(?![א-ת])'), lambda m: 15),
    (re.compile(r'חט["״]ז(?![א-ת])'), lambda m: 16),
    (re.compile(r'חכ["״]([א-ט])(?![א-ת])'), lambda m: 20 + (rp.gematria(m.group(1)) or 0)),
    (re.compile(r'כרך\s+([א-ת]{1,3}|\d+)'), lambda m: int(m.group(1)) if m.group(1).isdigit() else rp.gematria(m.group(1))),
]
PAGE_RX = re.compile(
    r"(?:"
    r"סוף\s*ע(?:מוד)?|"
    r"ס[\"״]ע|"
    r"סע[\"״']?|"
    # בעמוד כח / עמ׳ 30 / ע' :448; not עמודים, not מע' (ערך), not תקע"א
    r"(?:(?<![א-ת])|[בדהוכלמש])עמוד(?!ים)['׳\"״]?|"
    r"(?:(?<![א-ת])|[בדהוכלש])עמ['׳\"״]|"
    r"(?:(?<![א-ת])|[בדהוכלש])עמ(?=\s)|"
    r"(?:(?<![א-ת])|[בדהוכלשה])ע['׳\"״]"
    r")\s*[:.]?\s*"
    r"([0-9]{1,5}|"
    r"[א-ט]['\"״׳][א-ת]{1,6}|"
    r"[א-ת](?:[\"״'][א-ת]|[א-ת]){0,5})"
)
# דף, א / דף, סע״ב / דף, רע״ב (ראש/סוף עמוד)
DAF_RX = re.compile(
    r"(?<![א-ת])([א-ת](?:[\"״'][א-ת]|[א-ת]){0,5})\s*,\s*(?:רע[\"״']?|סע[\"״']?)?([א-ד])(?![א-ת])"
)
DAF_RX_NC = re.compile(
    r"(?<![א-ת])([א-ת](?:[\"״'][א-ת]|[א-ת]){1,5})\s+(?:רע[\"״']?|סע[\"״']?)?([א-ד])(?![א-ת])"
)
RANGE_TAIL = re.compile(r"^\s*[-־–]\s*\d{1,4}")
SHAM_RX = re.compile(r'(?<![א-ת])שם(?![א-ת])')
SICHA_RH_RX = re.compile(r'שיחה\s+ל?ר["״]ה|לר["״]ה|ראש השנה|דרושי\s+ר["״]ה')
SICHA_NUM_RX = re.compile(r'שיחה\s+([א-ד1-9])')
TANYA_PARTS = [
    (r'ח["״]ב|שער היחוד|שעה["״]י', "שער היחוד והאמונה"),
    (r'אגה["״]ת|אגרת התשובה', "אגרת התשובה"),
    (r'אגה["״]ק|אגרת הקדש', "אגרת הקדש"),
    (r'קונטרס אחרון', "קונטרס אחרון"),
]


def norm(s: str) -> str:
    s = (s or "").replace("״", '"').replace("׳", "'")
    s = s.replace("־", "-")  # maqaf → hyphen so 323־4 stays a range
    s = re.sub(r"[֑-ֽֿ-ׇ]", "", s)
    return s


def hebnum(g):
    if g is None:
        return None
    if str(g).isdigit():
        return int(g)
    s = str(g).replace("״", '"').replace("׳", "'")
    # א׳סב / ב'תרלג = thousands*1000 + rest (never bare תרלג=633)
    m = re.match(r"^([א-ט])['\"](.+)$", s)
    if m:
        th = rp.gematria(m.group(1))
        rest = rp.gematria(m.group(2).replace('"', "").replace("'", ""))
        if th and rest:
            return th * 1000 + rest
        return None
    return rp.gematria(s.replace('"', "").replace("'", ""))


def parse_vol_at(t, i):
    sl = t[i:i + 18]
    for rx, fn in VOL_RXS:
        m = rx.match(sl)
        if m:
            v = fn(m)
            if v and 1 <= v <= 45:
                return v, i + m.end()
    return None, i


def is_leaf(rec):
    return not (len(rec) > 2 and isinstance(rec[2], list))


# ---------------- maps ----------------

def typo_page_no(title):
    m = re.match(r"^עמ׳\s*(\d+)$", (title or "").strip())
    if m:
        return int(m.group(1))
    if (title or "").isdigit():
        return int(title)
    return None


def collect_vol_leaves(n):
    out = []
    if is_leaf(n[0]):
        return out
    for c in n[0][2]:
        rec = n[c]
        leaves = []
        st = list(rec[2]) if not is_leaf(rec) else []
        while st:
            ch = n[st.pop(0)]
            if is_leaf(ch):
                leaves.append(ch)
            elif len(ch) > 2:
                st[0:0] = ch[2]
        out.append((rec[1], rec[0], leaves))
    return out


def extract_header_folios(head: str):
    """Return list of (folio, amud_or_None, pos, tok) from a typography header."""
    t = re.sub(r"<[^>]+>", " ", head or "")
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"(?<![א-ת])(ת(?:\s+[א-ת]){2,4})(?![א-ת])", lambda m: re.sub(r"\s+", "", m.group(1)), t)
    cands = []

    def add(tok, amud, pos):
        if not tok or tok in FOLIO_STOP:
            return
        # prefer classic folio spellings: ת + 3-5 letters, or ק/ר/ש + 2-3
        if tok[0] == "ת":
            if not (3 <= len(tok) <= 5):
                return
        elif tok[0] in "קרש":
            if not (2 <= len(tok) <= 3):
                return
        else:
            return
        g = rp.gematria(tok)
        if g and 20 <= g <= 1600:
            cands.append((g, amud, pos, tok))

    # folio after אור התורה / messy OCR variants, first 100 chars strongest
    for m in re.finditer(r'(?:אור\s+)?(?:ה?תוד[הה]|ה?תורה|ה?תורר|ה?תזרה|זתורה)\s+(ת[א-ת]{2,4})(?![א-ת])', t[:120]):
        add(m.group(1), None, m.start())
    for m in re.finditer(r'(?<![א-ת])(ת[א-ת]{2,4})(?![א-ת])\s+(?:ל[דך]\s+){0,2}(?:אור)?', t[:80]):
        add(m.group(1), None, m.start())
    # folio + amud with separator, only near the start (not TOC lists)
    for m in re.finditer(r'(?<![א-ת])([תשקר][א-ת]{1,4})[\'׳״".,]*\s+([א-ד])(?![א-ת])', t[:80]):
        add(m.group(1), "אבגד".index(m.group(2)) + 1, m.start())
    cands.sort(key=lambda x: (0 if x[1] else 1, x[2]))
    return cands


def build_oht_folio_map(index_series):
    n = rp.load_toc("or-hatorah-hb")
    vols = collect_vol_leaves(n)
    wanted = {leaf[0] for _, _, leaves in vols for leaf in leaves}
    print(f"  loading {len(wanted)} OHT-HB pages for folio map…")
    pages = rp.load_series_pages("or-hatorah-hb", index_series, wanted)
    result = {}
    for title, _vid, leaves in vols:
        anchors = []  # (page_no, folio, amud, typo_id, tok)
        for rec in leaves:
            pno = typo_page_no(rec[1])
            if not pno or pno <= 6:
                continue
            text, _ = pages.get(rec[0], ("", []))
            head = text[:200]
            if re.search(r"מפתח|לוח המפתח|פתח דבר", head) and pno <= 12:
                continue
            cands = extract_header_folios(head)
            if not cands:
                continue
            folio, amud, _, tok = cands[0]
            anchors.append((pno, folio, amud, rec[0], tok))
        # keep monotonic anchors (folio rises with typography page)
        kept = []
        last_f, last_p = None, None
        for pno, folio, amud, tid, tok in anchors:
            if last_f is not None:
                if folio < last_f:
                    continue
                # implied pages-per-folio should be roughly 1 or 2
                df, dp = folio - last_f, pno - last_p
                if df and not (0.4 <= dp / df <= 3.5):
                    continue
            kept.append((pno, folio, amud, tid, tok))
            last_f, last_p = folio, pno
        by = {}
        for pno, folio, amud, tid, tok in kept:
            if amud:
                by[f"{folio},{amud}"] = {"id": tid, "page": pno, "title": title, "src": "header"}
            else:
                by.setdefault(f"{folio},1", {"id": tid, "page": pno, "title": title, "src": "header"})
        # interpolate only between nearby consistent 2-page-per-folio anchors
        if len(kept) >= 4:
            id_by_page = {typo_page_no(r[1]): r[0] for r in leaves if typo_page_no(r[1])}
            for (p1, f1, a1, id1, _), (p2, f2, a2, id2, _) in zip(kept, kept[1:]):
                if f2 <= f1:
                    continue
                df, dp = f2 - f1, p2 - p1
                if df > 80 or abs(dp - df * 2) > 1:
                    continue
                for i in range(df + 1):
                    f = f1 + i
                    p_a = p1 + i * 2
                    p_b = p_a + 1
                    if i == 0 and a1 == 2:
                        continue
                    if p_a in id_by_page:
                        by.setdefault(f"{f},1", {"id": id_by_page[p_a], "page": p_a, "title": title, "src": "interp"})
                    if p_b in id_by_page and (i < df or a2 == 2 or p_b < p2):
                        by.setdefault(f"{f},2", {"id": id_by_page[p_b], "page": p_b, "title": title, "src": "interp"})
        result[title] = {"anchors": len(kept), "n": len(by), "by": by, "first_keep": kept[:3], "last_keep": kept[-2:]}
        print(f"    {title}: anchors={len(kept)} mapped={len(by)}")
    return result


def build_ls_heading_map(ls_n, index_series):
    """h3 headings on vols 1-29; TOC parsha/sicha on 30-39."""
    heads = collections.defaultdict(list)  # (vol, norm_title) -> [(page, id)]
    # vols 30-39 from TOC
    for rec in ls_n:
        t = rec[1] or ""
        m = re.match(r"^כרך\s+(.+)$", t)
        if not m or is_leaf(rec):
            continue
        vol = hebnum(m.group(1))
        if not vol:
            continue
        if vol >= 30:
            for c in rec[2]:
                par = ls_n[c]
                parsha = par[1] or ""
                if is_leaf(par):
                    pno = typo_page_no(par[1]) or 0
                    heads[vol, rp.norm_he(parsha)].append((pno, par[0], parsha))
                    continue
                # first leaf under parsha / under each sicha
                for s in par[2]:
                    sich = ls_n[s]
                    title = sich[1] or ""
                    first = sich
                    if not is_leaf(sich) and sich[2]:
                        # first leaf
                        stack = list(sich[2])
                        while stack:
                            ch = ls_n[stack.pop(0)]
                            if is_leaf(ch):
                                first = ch
                                break
                            if len(ch) > 2:
                                stack[0:0] = ch[2]
                    pno = typo_page_no(first[1]) or 0
                    label = f"{parsha} {title}".strip()
                    heads[vol, rp.norm_he(parsha)].append((pno, first[0], label))
                    heads[vol, rp.norm_he(label)].append((pno, first[0], label))
                    heads[vol, rp.norm_he(title)].append((pno, first[0], label))
    # vols 1-29: need typography headings. Load first 200 chars of all LS pages? heavy but ok.
    # We'll collect ids of vols 1-29 and load.
    wanted = set()
    vol_pages = collections.defaultdict(list)
    ls_map, _, id_to_vol = rp.build_ls_map(ls_n)
    # walk leaves for vols 1-29
    for rec in ls_n:
        t = rec[1] or ""
        m = re.match(r"^כרך\s+(.+)$", t)
        if not m or is_leaf(rec):
            continue
        vol = hebnum(m.group(1))
        if not vol or vol >= 30:
            continue
        stack = list(rec[2])
        while stack:
            ch = ls_n[stack.pop(0)]
            if is_leaf(ch):
                vol_pages[vol].append(ch)
                wanted.add(ch[0])
            elif len(ch) > 2:
                stack[0:0] = ch[2]
    print(f"  loading {len(wanted)} LS pages (vols 1-29) for headings…")
    pages = rp.load_series_pages("likkutei-sichot", index_series, wanted)
    n_heads = 0
    for vol, leaves in vol_pages.items():
        for rec in leaves:
            text, _ = pages.get(rec[0], ("", []))
            hs = re.findall(r"<h[1-3][^>]*>(.*?)</h[1-3]>", text, re.S)
            pno = typo_page_no(rec[1]) or 0
            for h in hs:
                title = re.sub(r"<[^>]+>", "", h).strip()
                title = re.sub(r"\s+", " ", title)
                if not title or len(title) > 40:
                    continue
                heads[vol, rp.norm_he(title)].append((pno, rec[0], title))
                n_heads += 1
    print(f"    heading keys={len(heads)} raw_h3={n_heads}")
    return {f"{v}|{k}": vlist for (v, k), vlist in heads.items()}, heads



def build_oht_page_index():
    """Typography עמ׳ N → id from the TOC, cheap (no page text)."""
    n = rp.load_toc("or-hatorah-hb")
    out = {}
    for title, _vid, leaves in collect_vol_leaves(n):
        pmap = {}
        for rec in leaves:
            pno = typo_page_no(rec[1])
            if pno:
                pmap[pno] = rec[0]
        if pmap:
            out[title] = pmap
    return out


def build_all_maps():
    cache = OUT / "maps.json"
    index_series = rp.parse_d(rp.show("data/text/index.js"))["series"]
    print("Building typography maps…")
    ls_n = rp.load_toc("likkutei-sichot")
    ls_map, _, _ = rp.build_ls_map(ls_n)
    maps = {
        "ls": {f"{v},{p}": ids for (v, p), ids in ls_map.items()},
        "torah-or": rp.build_section_daf_maps(rp.load_toc("torah-or")),
        "likkutei-torah": rp.build_section_daf_maps(rp.load_toc("likkutei-torah")),
        "torat-chaim": rp.build_section_daf_maps(rp.load_toc("torat-chaim")),
        "tanya": rp.build_tanya_map(rp.load_toc("tanya")),
    }
    maps["oht_pages"] = build_oht_page_index()
    # section maps are list of tuples — keep as-is in memory; only cache oht + headings
    print("Building OHT folio map…")
    oht = build_oht_folio_map(index_series)
    print("Building LS heading map…")
    heads_ser, heads = build_ls_heading_map(ls_n, index_series)
    payload = {
        "oht": {k: {"anchors": v["anchors"], "n": v["n"], "by": v["by"]} for k, v in oht.items()},
        "ls_heads": heads_ser,
    }
    cache.write_text(json.dumps(payload, ensure_ascii=False))
    print("Wrote", cache)
    return maps, oht, heads, ls_map, index_series


def load_maps():
    index_series = rp.parse_d(rp.show("data/text/index.js"))["series"]
    ls_n = rp.load_toc("likkutei-sichot")
    ls_map, _, _ = rp.build_ls_map(ls_n)
    maps = {
        "torah-or": rp.build_section_daf_maps(rp.load_toc("torah-or")),
        "likkutei-torah": rp.build_section_daf_maps(rp.load_toc("likkutei-torah")),
        "torat-chaim": rp.build_section_daf_maps(rp.load_toc("torat-chaim")),
        "tanya": rp.build_tanya_map(rp.load_toc("tanya")),
    }
    maps["oht_pages"] = build_oht_page_index()
    cache = OUT / "maps.json"
    if not cache.exists():
        return build_all_maps()
    payload = json.loads(cache.read_text())
    oht = payload["oht"]
    heads = collections.defaultdict(list)
    for k, vlist in payload["ls_heads"].items():
        vol_s, title = k.split("|", 1)
        heads[int(vol_s), title] = [tuple(x) for x in vlist]
    print("Loaded cached maps:", cache)
    return maps, oht, heads, ls_map, index_series


# ---------------- locus split ----------------


FOREIGN_DAF = re.compile(
    r'(?:זח["״][אבג]|זהר|זוהר|ברכות|שבת|עירובין|פסחים|יומא|סוכה|ביצה|'
    r'תענית|מגילה|חגיגה|יבמות|כתובות|נדרים|נזיר|סוטה|גיטין|קידושין|'
    r'סנהדרין|מכות|שבועות|הוריות|זבחים|מנחות|חולין|בכורות|ערכין|'
    r'תמורה|כריתות|מעילה|תמיד|מדות|נידה|מכילתא|ספרי|תוספתא|ירושלמי|'
    r'תנחומא|במדבר רבה|בראשית רבה|שמות רבה|ויקרא רבה|מדרש|'
    r'אג["״]ק|סה["״]ש|התמים|שו["״]ע|טו["״]א|צפע["״]נ|'
    r'בבא\s+קמא|בבא\s+מציעא|בבא\s+בתרא|עבודה\s+זרה|מועד\s+קטן|דרמ["״]צ|דרך מצותיך|דרך מצוותיך'
    r')[א-ת\d]*\s*$'
)

def foreign_daf(text, pos):
    pre = text[max(0, pos-40):pos]
    if FOREIGN_DAF.search(pre):
        return True
    # manuscript folios ("בכת״י 1056 רנט, א") are not OHT/LT dafim
    if re.search(r'(?:כת["״]י|כתי["״]ק|גוכתי["״]ק)', pre):
        return True
    return False


def book_mentions(text):
    t = norm(text)
    hits = []
    for book, rx in BOOK_RX:
        for m in re.finditer(rx, t):
            hits.append((m.start(), m.end(), book, m.group(0)))
    hits.sort()
    out = []
    for h in hits:
        if out and h[0] < out[-1][1]:
            if h[0] == out[-1][0] and h[1] > out[-1][1]:
                out[-1] = h
            continue
        out.append(h)
    return out, t


# short names that are also common words — only with פ'/פרשת/ר"פ
NEED_PREFIX = {"בא", "ראה", "אמר", "נח", "צו", "לך", "שם", "אחרי", "חי", "זה"}

def find_sections_in(t, start, end, book_end=None):
    found = []
    blob = t[start:end]
    alias_rx = [
        (r'שה["״]ש', "שיר השירים"),
        (r'(?<![א-ת])ש["״]ש(?![א-ת])', "שיר השירים"),
        (r'ח["״]ש(?![א-ת])', "שיר השירים"),
        (r'נ["״]ך', "נביאים וכתובים"),
    ]
    for s in SECTIONS:
        for m in re.finditer(s, blob):
            if s in NEED_PREFIX:
                abs_pos = start + m.start()
                pre = blob[max(0, m.start()-8):m.start()]
                after = blob[m.end():m.end()+16]
                near_book = book_end is not None and abs_pos <= book_end + 3
                has_pref = bool(re.search(r'פרשת?|פ["״]|ר["״]פ\s*$', pre))
                before_daf = bool(re.match(r'\s*[א-ת]{1,6}\s*,', after) or re.match(r'\s*ת[א-ת]{2,4}', after))
                if not (near_book or has_pref or (m.start() <= 2) or before_daf):
                    continue
            found.append((start + m.start(), start + m.end(), s))
    for rx, name in alias_rx:
        for m in re.finditer(rx, blob):
            found.append((start + m.start(), start + m.end(), name))
    # longest section first at the same start: "שמיני עצרת" must win over its prefix "שמיני"
    found.sort(key=lambda f: (f[0], -f[1], f[2]))
    return found


def split_loci(note):
    hits, t = book_mentions(note)
    # also treat a mid-window "שם" after a book as a potential new locus (handled below)
    loci = []
    for i, (st, en, book, tok) in enumerate(hits):
        win_end = hits[i + 1][0] if i + 1 < len(hits) else min(len(t), en + 180)
        # extend a bit if no next book
        win = t[en:win_end]
        # atoms with positions relative to t
        atoms = []
        for m in SHAM_RX.finditer(win):
            pre = win[max(0, m.start()-16):m.start()]
            # "בהערה שם" / "פרש״י שם" / "בהקדמה שם" is not a book-שם
            if re.search(r'(?:הער[הות]|פרש["״]י|רש["״]י|בהקדמה|בקונטרס|בשוה["״]ג|בשם)\s*$', pre):
                continue
            atoms.append((en + m.start(), "sham", True))
        for rx, fn in VOL_RXS:
            for m in rx.finditer(win):
                v = fn(m)
                if v and 1 <= v <= 45:
                    after = win[m.end():m.end()+8]
                    if re.search(r'אלול|תמוז|ניסן|אייר|סיון|סיוון|תשרי|חשון|כסלו|טבת|שבט|אדר|מנחם', after):
                        continue
                    atoms.append((en + m.start(), "vol", v))
        if book in ("ליקוטי שיחות", "אור התורה"):
            for m in PAGE_RX.finditer(win):
                pre = win[max(0, m.start() - 16):m.start()]
                if re.search(r"לעיל|לקמן|סה[\"״]ש|סה[\"״]מ|ספה[\"״]מ|אג[\"״]ק|התמים|שו[\"״]ע|מלוקט", pre):
                    continue
                p = hebnum(m.group(1))
                if not p:
                    continue
                # 323־4 / 323-324 → first page only; never glue into 3234
                if RANGE_TAIL.match(win[m.end():]):
                    pass
                atoms.append((en + m.start(), "page", p))
        covered = set()
        def add_daf(m, no_comma=False):
            tok = m.group(1).replace('"', "").replace("'", "")
            # no-comma form must not swallow words like «כרך ב׳»
            if no_comma and (
                tok in {"כרך", "פרק", "סימן", "אות", "עמוד", "דף", "חלק", "ראה", "שיר", "יום", "סוף", "ראש", "ספר", "דבור", "המאמר"}
                or tok in CHUMASHIM
                or tok in PARSHA_TO_SEFER
                or tok in SECTIONS
            ):
                return
            nxt = win[m.end():m.end()+1]
            if nxt in ('"', "'", "״", "׳"):
                return
            d = hebnum(m.group(1))
            if d and not foreign_daf(t, en + m.start()):
                a = "אבגד".index(m.group(2)) + 1
                pos = en + m.start()
                if pos - en > 70 and book != "ליקוטי שיחות":
                    return
                covered.update(range(m.start(), m.end()))
                atoms.append((pos, "daf", (d, a)))
        for m in DAF_RX.finditer(win):
            add_daf(m)
        for m in DAF_RX_NC.finditer(win):
            if any(i in covered for i in range(m.start(), m.end())):
                continue
            add_daf(m, no_comma=True)
        for m in SICHA_RH_RX.finditer(win):
            atoms.append((en + m.start(), "sicha", "ראש השנה"))
        for m in SICHA_NUM_RX.finditer(win):
            atoms.append((en + m.start(), "sicha_n", m.group(1)))
        secs = find_sections_in(t, st, win_end, book_end=en)
        for pos, endp, sec in secs:
            # a shorter section starting inside a longer one ("שמיני" inside "שמיני עצרת") is not a separate locus
            if any(p2 <= pos and endp <= e2 and (e2 - p2) > (endp - pos) for p2, e2, _ in secs):
                continue
            if pos >= en - 12:
                atoms.append((pos, "section", "לך לך" if sec == "לך" else sec))
        atoms.sort()

        # group into loci: start new when sham, or vol after this locus already has vol+ (page|daf),
        # or daf/page after a completed (page|daf)
        cur = {"book": book, "token": tok, "start": st, "sham": False,
               "vol": None, "pages": [], "daf": None, "dafs": [], "section": None,
               "sicha": None, "sicha_n": None, "window": win.strip()}
        started = False

        def flush():
            nonlocal cur, started
            if started or cur["pages"] or cur["daf"] or cur["sicha"] or cur["sham"] or cur["vol"] or cur["section"]:
                loci.append(cur)
            cur = {"book": book, "token": tok, "start": st, "sham": False,
                   "vol": None, "pages": [], "daf": None, "dafs": [], "section": None,
                   "sicha": None, "sicha_n": None, "window": win.strip()}
            started = False

        def has_locus_point(c):
            return bool(c["pages"] or c["daf"] or c["sicha"])

        for pos, kind, val in atoms:
            if kind == "sham":
                if has_locus_point(cur) or cur["vol"] or cur["section"]:
                    flush()
                cur["sham"] = True
                started = True
                continue
            if kind == "vol" and (has_locus_point(cur) and cur["vol"] is not None and val != cur["vol"]):
                flush()
            if kind == "daf" and cur["daf"] is not None:
                prev_sec = cur.get("section")
                prev_pos = cur.get("daf_pos")
                flush()
                # carry parsha only across a short gap ("ה, א. מו, ג"), not past another sefer
                if prev_sec and prev_pos is not None and 0 <= pos - prev_pos <= 18:
                    gap = t[prev_pos:pos]
                    if not re.search(r'דרמ|זהר|זח["״]|תניא|לקו|אוה|תו["״]|סה["״]|סידור|פרדס', gap):
                        cur["section"] = prev_sec
            if kind == "page" and cur["pages"] and cur["vol"] is not None:
                # another page with maybe a new vol already flushed; if same vol, could be a 2nd page of same cite ("ע' 129 ... ע' 99" with new vol in between handled above)
                pass
            if kind == "vol":
                if cur["vol"] is not None and cur["vol"] != val and has_locus_point(cur):
                    flush()
                if cur["vol"] is not None and cur["vol"] != val and not has_locus_point(cur):
                    cur["vol"] = val  # replace bare vol
                else:
                    cur["vol"] = val
                started = True
            elif kind == "page":
                # new page after one already recorded, without a new vol in this atom — if previous page exists, start new only if a vol appeared after that page
                if cur["pages"] and has_locus_point(cur):
                    flush()
                cur["pages"].append(val)
                started = True
            elif kind == "daf":
                cur["daf"] = val
                cur["dafs"].append(val)
                cur["daf_pos"] = pos
                started = True
            elif kind == "section":
                if has_locus_point(cur) and cur["section"] and val != cur["section"]:
                    flush()
                    cur["section"] = val
                elif not cur["section"]:
                    cur["section"] = val
                started = True
            elif kind == "sicha":
                cur["sicha"] = val
                started = True
            elif kind == "sicha_n":
                cur["sicha_n"] = val
                started = True
        if book == "תניא":
            started = True
        flush()
    loci = [c for c in loci if c["pages"] or c["daf"] or c["sicha"] or c["sham"] or c["book"] == "תניא" or c["section"] or c["vol"]]
    return loci, t


def tanya_part_and_perek(w, pre=""):
    # part markers after the first perek belong to a later cite (e.g. אגה״ת)
    pat0 = r"(?:ראש\s*פרק|סוף\s*פרק|רפ|ספ|פרק|פ)[\"״]?"
    mp = re.search(pat0, w or "")
    head = (pre or "") + " " + ((w or "")[:mp.start()] if mp else (w or "")[:40])
    part = "ליקוטי אמרים"
    for rx, name in TANYA_PARTS:
        if re.search(rx, head):
            part = name
            break
    # רפכ״ג → 23, ספל״ז → 37, פ״ב → 2, פרק כו → 26
    pat = r"(?:ראש\s*פרק|סוף\s*פרק|רפ|ספ|פרק|פ)[\"״]?\s*([א-ת][\"״\'][א-ת]{1,3}|[א-ת]{1,5}|\d+)"
    m = re.search(pat, w or "")
    pk = hebnum(m.group(1)) if m else None
    return part, pk


def _fold_sec(s):
    s = rp.norm_he(s or "")
    s = s.replace("בחוקותי", "בחקותי").replace("בחוקתי", "בחקותי")
    s = s.replace("קורח", "קרח")
    s = s.replace('שמע"צ', 'שמ"ע').replace("שמיני עצרת", 'שמ"ע').replace("ראש השנה", 'ר"ה')
    s = s.replace('ואתחנו', 'ואתחנן')  # TOC typo in likkutei-torah ("פרשה ואתחנו")
    s = s.replace('דרושים לר"ה', 'ר"ה').replace('דרושי ר"ה', 'ר"ה')
    s = s.replace("כי תבוא", "תבא").replace("תבוא", "תבא")
    s = s.replace('שה"ש', "שיר השירים").replace('ש"ש', "שיר השירים")
    if s == "לך":
        s = "לך לך"
    return s

def sec_ok(title, needle):
    if not needle:
        return False
    a, b = _fold_sec(title), _fold_sec(needle)
    return bool(b and (b in a or a in b))


CHUMASHIM = {"בראשית", "שמות", "ויקרא", "במדבר", "דברים"}


def title_sefer(title):
    ft = _fold_sec(title)
    for name, sefer in PARSHA_TO_SEFER.items():
        if _fold_sec(name) and _fold_sec(name) in ft:
            if name in CHUMASHIM and ft != _fold_sec(name) and not ft.endswith(_fold_sec(name)):
                # prefer a more specific parsha over the chumash word in "אור התורה בראשית"
                continue
            return sefer
    # "פרשה מטות" → במדבר
    for name, sefer in PARSHA_TO_SEFER.items():
        if name not in CHUMASHIM and sec_ok(title, name):
            return sefer
    return None


def resolve_section_daf(sections, book, section, daf):
    d, a = daf
    hits = []
    for title, pmap, _ in sections:
        if (d, a) not in pmap:
            continue
        if section and not sec_ok(title, section):
            continue
        hits.append((title, pmap[d, a]))
    # sefer-level fallback: «לקו״ת במדבר פד, ד» lives under מטות
    if section and not hits and _fold_sec(section) in {_fold_sec(c) for c in CHUMASHIM}:
        sefer = _fold_sec(section)
        for title, pmap, _ in sections:
            if (d, a) not in pmap:
                continue
            if title_sefer(title) == sefer or (sefer in _fold_sec(title) and "דרוש" not in title):
                # include parshiyot of that chumash; exclude shamini atzeret etc.
                hits.append((title, pmap[d, a]))
        # unique among sefer parshiyot only
        sefer_hits = []
        for title, pmap, _ in sections:
            if (d, a) in pmap and title_sefer(title) == sefer:
                sefer_hits.append((title, pmap[d, a]))
        if sefer_hits:
            hits = sefer_hits
    if not section:
        raw = [(t, pmap[d, a]) for t, pmap, _ in sections if (d, a) in pmap]
        uniq = {pid for _, pid in raw}
        if len(uniq) == 1:
            hits = raw[:1]
        else:
            return None, "ambiguous", f"{book} {d},{a} בכמה פרשיות"
    if not hits:
        return None, "missing", f"{book} {section or ''} ({d},{a}) לא נמצא"
    if len({pid for _, pid in hits}) > 1:
        return None, "ambiguous", f"{book} {section} ({d},{a}) בכמה מקומות"
    title, pid = hits[0]
    return pid, "ok", f"{book} {title} {d},{'אבגד'[a-1]}"


def ls_id(ls_map, vol, page):
    ids = ls_map.get((vol, page)) or []
    if not ids:
        return None, "missing", f"LS כרך {vol} עמ׳ {page} לא נמצא"
    fid = 1_300_000_000 + vol * 10_000 + 1_000 + page
    pid = fid if fid in ids else ids[0]
    return pid, "ok", f"LS כרך {vol} עמ׳ {page}"


def resolve_sicha(heads, vol, sicha, sicha_n, section):
    if not vol:
        return None, "no_locus", "שיחה בלי כרך"
    # collect candidates
    keys = list(heads.keys())
    cands = []
    needles = []
    if sicha:
        needles.append(sicha)
    if section:
        needles.append(section)
        if sicha_n:
            needles.append(f"{section} שיחה {sicha_n}")
    if not needles:
        return None, "no_locus", "שיחה בלי שם"
    for (v, k), vlist in heads.items():
        if v != vol:
            continue
        for pno, pid, label in vlist:
            if any(sec_ok(k, nd) or sec_ok(label, nd) for nd in needles):
                # if both section and RH, require both
                cands.append((pno, pid, label))
    # unique first page of matching labels
    if section and sicha and "ראש השנה" in (sicha or ""):
        # prefer labels that match RH and ignore unrelated
        cands = [c for c in cands if sec_ok(c[2], "ראש השנה") or sec_ok(c[2], 'ר"ה')]
    if not cands:
        return None, "missing", f"LS כרך {vol} שיחה {sicha or section} לא נמצאה"
    # unique start page?
    first_ids = []
    seen = set()
    for pno, pid, label in sorted(cands, key=lambda x: x[0]):
        if pid not in seen:
            # group by label family — take earliest of each distinct heading
            first_ids.append((pno, pid, label))
            seen.add(pid)
    # if all share the same first page id or same heading start
    uniq = {x[1] for x in first_ids}
    if len(uniq) == 1:
        pno, pid, label = first_ids[0]
        return pid, "ok", f"LS כרך {vol} תחילת {label} (עמ׳ {pno})"
    # if one heading uniquely matches RH / requested section
    return None, "ambiguous", f"LS כרך {vol} שיחה {sicha or section} לא חד־משמעית ({len(uniq)} התחלות)"


def oht_volume_matches(title, vol, section):
    ok = True
    if section:
        sefer = PARSHA_TO_SEFER.get(section)
        if section == "שיר השירים" or sefer == "שיר השירים":
            if "שיר השירים" not in title:
                ok = False
        elif sefer and sefer not in title and section not in title:
            # allow if title has the sefer word
            ok = False
    if vol:
        heb = "אבגדהוזחט"[vol - 1] if 1 <= vol <= 9 else None
        if heb and re.search(rf"כרך\s+{heb}\b", title):
            pass
        elif str(vol) in title and "כרך" in title:
            pass
        else:
            ok = False
    return ok


_OHT_PRINTED = None


def oht_printed_pages():
    """Printed-page map (tools/refs/vendor/oht_printed_pages.json, built by oht_printed_map.py)."""
    global _OHT_PRINTED
    if _OHT_PRINTED is None:
        here = Path(__file__).resolve().parent
        for cand in (here / "oht_printed_pages.json", here.parent / "vendor" / "oht_printed_pages.json"):
            if cand.exists():
                _OHT_PRINTED = json.loads(cand.read_text(encoding="utf-8"))
                break
        else:
            _OHT_PRINTED = {}
    return _OHT_PRINTED


def resolve_oht_printed(page, vol, section, printed=None):
    """Fallback for OHT page citations the scan-index lookup left missing/ambiguous.

    Only when the citation names a sefer/parsha or a volume, and the printed page is unique among
    the volumes that match it."""
    printed = oht_printed_pages() if printed is None else printed
    if not printed or not page or not (vol or section):
        return None
    hits = []
    for title, pmap in printed.items():
        if not oht_volume_matches(title, vol, section):
            continue
        nid = pmap.get(str(page))
        if nid:
            hits.append((title, nid))
    if len({h[1] for h in hits}) != 1:
        return None
    return hits[0]


def resolve_oht(oht, daf, vol, section, page=None, oht_pages=None):
    hits = []
    if daf:
        folio, amud = daf
        key = f"{folio},{amud}"
        for title, rec in oht.items():
            if not oht_volume_matches(title, vol, section):
                continue
            item = rec["by"].get(key)
            if item:
                hits.append((title, item["id"], f"דף {folio},{'אבגד'[amud-1]} ({item.get('src')})"))
        if not hits:
            return None, "missing", f"אוה״ת דף {folio},{'אבגד'[amud-1]} לא במפת הדפים"
    elif page and oht_pages:
        for title, pmap in oht_pages.items():
            if not oht_volume_matches(title, vol, section):
                continue
            if page in pmap:
                hits.append((title, pmap[page], f"עמ׳ {page}"))
        # also try the folio map at (page, 1) if typography page missed
        if not hits:
            for title, rec in oht.items():
                if not oht_volume_matches(title, vol, section):
                    continue
                item = rec["by"].get(f"{page},1")
                if item:
                    hits.append((title, item["id"], f"דף {page},א ({item.get('src')})"))
        if not hits:
            return None, "missing", f"אוה״ת עמ׳ {page} לא נמצא"
    else:
        return None, "no_locus", "אוה״ת בלי דף"
    uniq = {h[1] for h in hits}
    if len(uniq) > 1:
        return None, "ambiguous", f"אוה״ת {'דף '+str(daf) if daf else 'עמ׳ '+str(page)} בכמה כרכים"
    title, pid, how = hits[0]
    return pid, "ok", f"אוה״ת {title} {how}"


DAF_BOOKS = {"תורה אור", "ליקוטי תורה", "תורת חיים", "אור התורה"}


def apply_sham(locus, context):
    if not locus.get("sham"):
        return locus
    book = locus["book"]
    last_book = (context.get("last") or {}).get(book) or {}
    last_any = context.get("last_any") or {}
    if locus.get("vol") is None and last_book.get("vol") is not None:
        locus["vol"] = last_book["vol"]
        locus["sham_from"] = "vol"
    # prefer most recent parsha-book cite (אוה״ת לך … תו״א שם) over a stale same-book section
    if not locus.get("section"):
        if last_any.get("section") and last_any.get("book") in DAF_BOOKS and book in DAF_BOOKS:
            locus["section"] = last_any["section"]
            locus["sham_from"] = (locus.get("sham_from") or "") + "+section"
        elif last_book.get("section"):
            locus["section"] = last_book["section"]
            locus["sham_from"] = (locus.get("sham_from") or "") + "+section"
    return locus


def resolve_locus(locus, maps, oht, heads, ls_map, context):
    locus = apply_sham(dict(locus), context)
    book = locus["book"]
    if book == "ליקוטי שיחות":
        if locus.get("pages") and locus.get("vol"):
            pid, st, how = ls_id(ls_map, locus["vol"], locus["pages"][0])
            return {**locus, "status": st, "how": how, "target_id": pid, "slug": "likkutei-sichot"}
        if locus.get("sicha") or (locus.get("vol") and locus.get("section") and not locus.get("pages")):
            pid, st, how = resolve_sicha(heads, locus.get("vol"), locus.get("sicha"), locus.get("sicha_n"), locus.get("section"))
            return {**locus, "status": st, "how": how, "target_id": pid, "slug": "likkutei-sichot"}
        if locus.get("vol") and not locus.get("pages"):
            return {**locus, "status": "volume_only", "how": f"LS כרך {locus['vol']} בלי עמוד", "target_id": None, "slug": "likkutei-sichot"}
        return {**locus, "status": "no_locus", "how": "לקו״ש בלי כרך/עמוד", "target_id": None}
    if book in ("תורה אור", "ליקוטי תורה", "תורת חיים"):
        slug = {"תורה אור": "torah-or", "ליקוטי תורה": "likkutei-torah", "תורת חיים": "torat-chaim"}[book]
        if locus.get("daf"):
            pid, st, how = resolve_section_daf(maps[slug], book, locus.get("section"), locus["daf"])
            return {**locus, "status": st, "how": how, "target_id": pid, "slug": slug}
        return {**locus, "status": "no_locus", "how": f"{book} בלי דף", "target_id": None, "slug": slug}
    if book == "אור התורה":
        page = (locus.get("pages") or [None])[0]
        pid, st, how = resolve_oht(oht, locus.get("daf"), locus.get("vol"), locus.get("section"),
                                   page=page,
                                   oht_pages=maps.get("oht_pages"))
        if st != "ok" and page and not locus.get("daf"):
            hit = resolve_oht_printed(page, locus.get("vol"), locus.get("section"))
            if hit:
                pid, st, how = hit[1], "ok", "OHT printed page"
        return {**locus, "status": st, "how": how, "target_id": pid, "slug": "or-hatorah-hb"}
    if book == "תניא":
        part, pk = tanya_part_and_perek(locus.get("window") or "", "")
        pid = maps["tanya"].get((part, pk)) if pk else None
        if pid:
            return {**locus, "status": "ok", "how": f"תניא {part} פרק {pk}", "target_id": pid, "slug": "tanya", "part": part, "perek": pk}
        return {**locus, "status": "missing" if pk else "no_locus", "how": f"תניא {part} פרק {pk}", "target_id": None, "slug": "tanya"}
    return {**locus, "status": "no_locus", "how": "ספר לא מטופל", "target_id": None}


def update_context(context, resolved):
    for r in resolved:
        if r.get("status") in ("ok", "volume_only", "ambiguous") or r.get("vol") or r.get("section"):
            rec = {"book": r["book"], "vol": r.get("vol"), "section": r.get("section")}
            context.setdefault("last", {})[r["book"]] = rec
            context["last_any"] = rec
    return context


def resolve_note(note, maps, oht, heads, ls_map, context=None):
    context = context or {"last": {}, "last_any": None}
    loci, tnote = split_loci(note)
    resolved = []
    for loc in loci:
        r = resolve_locus(loc, maps, oht, heads, ls_map, context)
        resolved.append(r)
        update_context(context, [r])  # same-note «שם» inherits from earlier cites
    return resolved, context


# ---------------- pilot 50 ----------------

def prev20_keys():
    data = json.loads(PREV20.read_text())
    return {(r["src_id"], str(r["note_n"])) for r in data["ls"]}


def scan_ls_notes(index_series):
    s = next(x for x in index_series if x["slug"] == "likkutei-sichot")
    ls_n = rp.load_toc("likkutei-sichot")
    _, _, id_to_vol = rp.build_ls_map(ls_n)
    notes = []  # in typography order
    for i in range(s["chunks"]):
        d = rp.parse_d(rp.show(f"data/text/likkutei-sichot/c{i:03d}.js"))
        for rec in d["p"]:
            pid = rec[0]
            note_list = rec[2] if len(rec) > 2 else []
            vol = id_to_vol.get(pid)
            for ni, nrec in enumerate(note_list):
                if not nrec:
                    continue
                if isinstance(nrec, (list, tuple)):
                    nnum = nrec[0] if len(nrec) > 0 else ni
                    html = nrec[2] if len(nrec) > 2 else (nrec[1] if len(nrec) > 1 else "")
                else:
                    nnum, html = ni, str(nrec)
                text = re.sub(r"<[^>]+>", " ", html or "")
                notes.append({"src_id": pid, "src_vol": vol, "note_n": nnum, "note": text, "order": (pid, ni)})
    notes.sort(key=lambda x: x["order"])
    return notes


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "pilot"
    OUT.mkdir(parents=True, exist_ok=True)
    if cmd == "maps":
        build_all_maps()
        return
    maps, oht, heads, ls_map, index_series = load_maps() if (OUT / "maps.json").exists() else build_all_maps()
    if cmd == "selftest":
        # re-resolve the known 20 and print
        data = json.loads(PREV20.read_text())
        print("SELFTEST former 20")
        for i, r in enumerate(data["ls"], 1):
            resolved, _ = resolve_note(r["note"], maps, oht, heads, ls_map, {"last": {}, "last_any": None})
            oks = [x for x in resolved if x.get("status") == "ok"]
            print(f"#{i:02d} n_ok={len(oks)}")
            for x in resolved:
                print(f"    {x['book']}: {x.get('status')} {x.get('how')} id={x.get('target_id')}")
        return

    print("Scanning all LS notes…")
    all_notes = scan_ls_notes(index_series)
    print("  notes", len(all_notes))
    skip = prev20_keys()
    cands = []
    for n in all_notes:
        hits, _ = book_mentions(n["note"])
        if hits and (n["src_id"], str(n["note_n"])) not in skip:
            cands.append(n)
    print("  candidates (new, with book mention)", len(cands))
    rng = random.Random(SEED)
    if len(cands) < 50:
        raise SystemExit("not enough candidates")
    sample = rng.sample(cands, 50)
    sample.sort(key=lambda x: x["order"])

    # resolve ALL notes in typography order to feed 'שם' context, but only keep the 50
    sample_keys = {n["order"] for n in sample}
    context = {"last": {}, "last_any": None}
    # reset context at volume changes; keep it across nearby notes in the same volume
    last_vol = None
    results = []
    wanted = set()
    for n in all_notes:
        if n["src_vol"] != last_vol:
            context = {"last": {}, "last_any": None}
            last_vol = n["src_vol"]
        key = n["order"]
        if key in sample_keys:
            resolved, context = resolve_note(n["note"], maps, oht, heads, ls_map, context)
            rec = {**n, "resolved": resolved}
            results.append(rec)
            for r in resolved:
                if r.get("target_id"):
                    wanted.add((r.get("slug"), r["target_id"]))
        else:
            # still update context
            resolved, context = resolve_note(n["note"], maps, oht, heads, ls_map, context)

    # load typography for targets
    pages = {}
    slugs = {slug for slug, _ in wanted if slug}
    for slug in slugs:
        ids = {tid for s, tid in wanted if s == slug}
        pages.update(rp.load_series_pages(slug, index_series, ids))

    for rec in results:
        for r in rec["resolved"]:
            tid = r.get("target_id")
            if tid in pages:
                text, notes = pages[tid]
                r["verify"] = "יש טקסט" if (text or "").strip() else "ריק"
                r["snip"] = re.sub(r"\s+", " ", (text or ""))[:220]
                r["href"] = f"#/read/{r['slug']}/{tid}"
            elif tid:
                r["verify"] = "לא נטען"
                r["href"] = f"#/read/{r.get('slug')}/{tid}"

    outp = OUT / "pilot50.json"
    outp.write_text(json.dumps({"seed": SEED, "n": 50, "skipped_prev20": len(skip),
                                 "universe": len(cands), "items": results}, ensure_ascii=False, indent=2))
    print("Wrote", outp)

    # human dump
    for i, rec in enumerate(results, 1):
        note = re.sub(r"\s+", " ", rec["note"])
        oks = [r for r in rec["resolved"] if r.get("status") == "ok"]
        print(f"\n#{i:02d} src=v{rec['src_vol']} id={rec['src_id']} n.{rec['note_n']} links={len(oks)}")
        print(f"  NOTE: {note[:320]}")
        if not rec["resolved"]:
            print("  (no loci)")
        for r in rec["resolved"]:
            print(f"  → {r.get('status'):12} {r.get('how')} {r.get('href') or ''}")
            if r.get("snip"):
                print(f"     SNIP: {r['snip'][:160]}")


if __name__ == "__main__":
    main()
