"""Conservative Chassidus fallbacks for unresolved vendor loci."""

from collections import defaultdict
from pathlib import Path
import json
import re

from refparse import N, VOL, gem, num, normalize_quotes, volume_value
from toc_targets import kids, one, page_number, printed_pages, title, toc, walk
from vendor.resolve_v2 import CHUMASHIM, PARSHA_TO_SEFER

_BOOKS = {"lt": "likkutei-torah", "to": "torah-or", "tc": "torat-chaim"}

# In these volumes the TOC starts with scan numbers. The printed contents
# pages and the corresponding section starts agree at both ends of each
# run. Leave divider sheets and gaps between runs unmapped.
# volume nid -> (scan count, first explicitly printed TOC page, runs)
# Each run is (first scan, last scan, printed page minus scan).
_LS_RUNS = {
    1300020000: (471, 468, ((19, 74, 274), (82, 158, 275), (176, 191, 276))),
    1300030000: (289, 994, ((11, 95, 736), (105, 199, 738), (201, 255, 738))),
    1300040000: (431, 1252, ((21, 85, 998), (89, 161, 998), (175, 228, 1000), (246, 250, 1001))),
}

# Bereshit HB prints Hebrew folios on rectos, decimal page numbers
# on versos. Runs bounded by matching headers, restricted to the
# parsha ranges in the running titles. Volume 6 skips a scan.
_BERESHIT_RUNS = {
    8316500000: (463, 1, (
        (11, 117, -10, "בראשית"), (119, 154, -10, "נח"), (167, 181, -10, "לך לך"),
        (187, 221, -10, "וירא"), (223, 281, -10, "חיי שרה"), (282, 353, -10, "תולדות"),
        (354, 463, -10, "ויצא"),
    )),
    8316270000: (491, 2, (
        (8, 54, 446, "וישלח"), (59, 108, 446, "וישב"), (112, 230, 446, "חנוכה"),
        (231, 250, 446, "מקץ"), (252, 258, 446, "ויגש"), (261, 398, 446, "ויחי"),
    )),
    8316530000: (269, 6, (
        (8, 89, 2032, "בראשית"), (91, 108, 2032, "נח"), (109, 118, 2032, "לך לך"),
        (131, 163, 2033, "וישב"), (164, 169, 2033, "מקץ"), (180, 194, 2033, "ויגש"),
        (196, 265, 2033, "ויחי"),
    )),
}


def _scan_run(nodes, children, base, start, end, offset):
    rows = [nodes[i] for i in children[start - 1:end]]
    if any(row[0] != base + scan or page_number(title(row)) != scan
           for scan, row in enumerate(rows, start)):
        return
    for scan, row in enumerate(rows, start):
        yield scan + offset, row[0]

_PARSHA_ALIASES = {
    "בחוקותי": "בחקותי", "בחוקתי": "בחקותי", "ואתחנו": "ואתחנן",
    "תולדת": "תולדות", "לך": "לך לך", "כי תבא": "תבא", "כי תבוא": "תבא",
    "תבוא": "תבא", "כי תצא": "תצא", "קורח": "קרח", "אמר": "אמור",
    'שמ"ע': "שמיני עצרת", 'שמע"צ': "שמיני עצרת",
    'דרושים לשמ"ע': "שמיני עצרת", 'דרושים לשמע"צ': "שמיני עצרת",
    'ר"ה': "ראש השנה", 'דרושים לר"ה': "ראש השנה",
    'יוה"כ': "יום הכפורים", 'יוהכ"פ': "יום הכפורים", 'דרושים ליוהכ"פ': "יום הכפורים",
    "דרושים לחג השבועות": "שבועות", "דרושים לשבועות": "שבועות",
    "דרושים לסוכות": "סוכות",
    'שה"ש': "שיר השירים", 'ש"ש': "שיר השירים",
    'נ"ך': "נביאים וכתובים",
    "סדור": "סידור", "על סידור": "סידור", "על סידור (תפילה)": "סידור",
}
_FOLIO = re.compile(r"(.+?)(?:\s*[,.]\s*|\s+)([א-ד])")
_VOLUME = re.compile(r'(.+?)\s*-?\s*כרך\s+(\S+)')
_LS_VOLUME = re.compile(r"\s*[,(\-]?\s*" + VOL + r'\s*(?:בתחי?לתו)?\s*[,.;)]?\s*')
_TANYA_PARTS = {
    "ליקוטי אמרים": r"(?:ל[יק]ק?וטי אמרים|ח\"א)",
    "שער היחוד והאמונה": r'(?:שער היח[יו]וד(?: והאמונה)?|שעה"י|שעהיוה"א|ח"ב)',
    "אגרת התשובה": r'(?:אי?גרת התשובה|אגה"ת)',
    "אגרת הקדש": r'(?:אי?גרת הקו?דש|אגה"ק)',
    "קונטרס אחרון": r'(?:קונטרס אחרון|קו"א)',
}
_TANYA_PART = "|".join(f"(?P<part{i}>{rx})" for i, rx in enumerate(_TANYA_PARTS.values()))
_TANYA = re.compile(
    r'^\s*[\]),(\-]?\s*(?:' + _TANYA_PART + r')?\s*[,(\-]?\s*'
    r'(?:(?P<marker>ראש\s+פרק|סוף\s+פרק|פרק|[רס]?פ|אי?גרת|אגר\'|סימן|סי\'|סוס|[רס]?ס)\s*["\']?\s*)?'
    r'(?P<number>' + N + r')(?![0-9א-ת"\'])'
)
# Exact Kuntres Acharon essay incipits (verified against data/text/tanya).
_TANYA_KA_INCIPITS = (
    ('להבין איך הקורא', 1),
    ('עיין ע"ח שער הנקודות', 2),
    ('להבין מ"ש בשער היחודים', 3),
    ('להבין מ"ש בפע"ח', 4),
    ('להבין מה שכתב בפע"ח', 4),
    ('ולהבין פרטי ההלכות', 5),
    ('דוד זמירות', 6),
    ('וצדקה כנחל איתן', 7),
    ('הנה לא טובה השמועה', 8),
    ('הוכח תוכיח', 9),
)
# Standard Vilna Tanya folios strictly inside Kuntres Acharon Essay 4 (spans 155a..158b).
_TANYA_KA4_FOLIOS = {(155, 2), (156, 1), (156, 2), (157, 1), (157, 2), (158, 1), (158, 2)}
# Verified OHT festival -> (series, ((min_page, max_page), ...)) bounds from title/running headers.
_OHT_FESTIVALS = {
    "שבועות": ("במדבר", ((66, 221),)),
    "חנוכה": ("בראשית", ((558, 676), (1825, 1938), (2479, 2525))),
    "ראש השנה": ("דברים", ((1285, 1455), (2077, 2114), (2428, 2494))),
    "שבת שובה": ("דברים", ((1459, 1551), (2115, 2127), (2495, 2513))),
    "יום הכפורים": ("דברים", ((1552, 1614), (2128, 2139), (2514, 2520))),
    "סוכות": ("דברים", ((1703, 1769), (2147, 2148), (2528, 2532))),
    "שמיני עצרת": ("דברים", ((1770, 1832), (2149, 2170), (2533, 2597))),
}
# Verified Bereshit HB printed-page parsha ranges for volumes 3, 4, 5, 7
# (volumes 1, 2, 6 are covered by _BERESHIT_RUNS above).
_BERESHIT_HB_PARSHAS = {
    3: ((940, 1190, "בראשית"), (1191, 1344, "נח")),
    4: ((1346, 1464, "לך לך"), (1465, 1550, "וירא"), (1551, 1594, "חיי שרה"), (1595, 1664, "תולדות")),
    5: ((1670, 1740, "ויצא"), (1741, 1771, "וישלח"), (1772, 1824, "וישב"), (1825, 1938, "חנוכה"),
        (1939, 1957, "מקץ"), (1958, 1978, "ויגש"), (1979, 2020, "ויחי")),
    7: ((2320, 2348, "בראשית"), (2349, 2352, "נח"), (2353, 2362, "לך לך"), (2363, 2390, "וירא"),
        (2391, 2426, "חיי שרה"), (2427, 2441, "תולדות"), (2442, 2453, "ויצא"), (2454, 2466, "וישלח"),
        (2467, 2478, "וישב"), (2479, 2525, "חנוכה"), (2526, 2530, "ויגש"), (2531, 2554, "ויחי")),
}


def parsha(text):
    text = normalize_quotes(text or "").strip()
    text = re.sub(r'^(?:פרשה|פרשת|פ\')\s+', "", text)
    return _PARSHA_ALIASES.get(text, text)


def _folio(label):
    match = _FOLIO.fullmatch(label)
    return (num(match[1]), "אבגד".index(match[2]) + 1) if match else (None, None)


class ChassidusToc:
    def __init__(self):
        self.folios = defaultdict(list)
        self.ls = defaultdict(set)
        self.ls_volumes = {}
        self.tanya = {}
        self.oht = defaultdict(set)
        self.oht_folios = defaultdict(set)
        self._build_folios()
        self._build_ls_tanya()
        self._build_oht()

    def _build_folios(self):
        for key, slug in _BOOKS.items():
            nodes = toc(slug)

            def visit(i, section="", sefer=None, volume=None, inferred=None):
                row = nodes[i]
                name = title(row)
                if isinstance(row[2], list):
                    if key == "tc" and (book := re.fullmatch(r'(.+)\s+ח"([אב])', name)):
                        sefer, volume = book[1], num(book[2])
                    elif i in kids(nodes, 0) or key == "tc" and name.startswith("פרשת "):
                        section = parsha(re.split(r"\s+-\s+", name)[0])
                        if section.startswith("הוספות "):
                            section = parsha(section[7:])
                        sefer = sefer if key == "lt" else PARSHA_TO_SEFER.get(section, sefer)
                        if section == 'דרושים לשמ"ע':
                            section = "שמיני עצרת"
                        elif section == 'דרושים לר"ה':
                            section = "ראש השנה"
                else:
                    page, column = _folio(name)
                    if page or inferred:
                        self.folios[key, page or inferred, column].append((section, sefer, volume, row[0]))
                children = kids(nodes, i)
                folios = [_folio(title(nodes[child])) for child in children]
                for pos, child in enumerate(children):
                    page, column = folios[pos]
                    repair = None
                    if not page and column in (2, 3) and 0 < pos < len(children) - 1:
                        before, after = folios[pos - 1], folios[pos + 1]
                        # A malformed Hebrew folio in the middle of one
                        # uninterrupted printed page (for example הג,ג).
                        if before[0] and before == (after[0], column - 1) and after[1] == column + 1:
                            repair = before[0]
                    if not page and not repair and column and key == "tc":
                        # Swapped-letter Hebrew folio typos in torat-chaim (e.g. ער=270, דש=304):
                        # require both nearest valid neighbors within 4 leaves to bound gem(tok).
                        m_tok = _FOLIO.fullmatch(title(nodes[child]))
                        g = gem(m_tok[1]) if m_tok else None
                        if g:
                            prev_p = next((folios[k][0] for k in range(pos - 1, max(-1, pos - 5), -1) if folios[k][0]), None)
                            next_p = next((folios[k][0] for k in range(pos + 1, min(len(children), pos + 5)) if folios[k][0]), None)
                            if prev_p and next_p and prev_p <= g <= next_p and next_p - prev_p <= 2:
                                repair = g
                    visit(child, section, sefer, volume, repair)

            sefer = "שמות" if key == "lt" else None
            for child in kids(nodes, 0):
                if key == "lt" and (section := parsha(title(nodes[child]))) in (
                    "ויקרא", "במדבר", "דברים", "שיר השירים"
                ):
                    sefer = section
                visit(child, sefer=sefer)

    def folio(self, key, section, volume, page, column):
        candidates = self.folios[key, page, column]
        if volume is not None:
            candidates = [c for c in candidates if c[2] == volume]
        section = parsha(section)
        if section:
            # Chumash names can denote either a parsha or the entire book.
            if section in CHUMASHIM:
                candidates = [c for c in candidates if c[0] == section or c[1] == section]
            elif key == "to" and section == "תצוה":
                # In Torah Or, Parshat Zachor (folios 84b-85c) is printed at the end of Tetzaveh.
                candidates = [c for c in candidates if c[0] in ("תצוה", "זכור")]
            else:
                candidates = [c for c in candidates if c[0] == section]
        # A single printed column can contain multiple distinct entries.
        hit = one(c[3] for c in candidates)
        return (_BOOKS[key], hit) if hit else None

    def _build_ls_tanya(self):
        slug = "likkutei-sichot"
        nodes = toc(slug)
        for i in kids(nodes, 0):
            volume = num(title(nodes[i]).removeprefix("כרך "))
            if not volume:
                continue
            self.ls_volumes[volume] = nodes[i][0]
            root = nodes[i][0]
            if root in _LS_RUNS:
                count, first_printed, runs = _LS_RUNS[root]
                children = kids(nodes, i)
                if (len(children) == count
                        and page_number(title(nodes[children[runs[-1][1]]])) == first_printed):
                    for start, end, offset in runs:
                        for pg, nid in _scan_run(nodes, children, root + 1000, start, end, offset):
                            self.ls[volume, pg].add(nid)
            for j in walk(nodes, i):
                if not isinstance(nodes[j][2], list) and (page := page_number(title(nodes[j]))):
                    self.ls[volume, page].add(nodes[j][0])
        nodes = toc("tanya")
        for i in kids(nodes, 0):
            part = title(nodes[i])
            for j in kids(nodes, i):
                name = title(nodes[j])
                if name.startswith("פרק ") or part == "קונטרס אחרון":
                    if number := num(name.removeprefix("פרק ")):
                        self.tanya[part, number] = nodes[j][0]

    def ls_page(self, volume, page):
        hit = one(self.ls.get((volume, page), ()))
        return ("likkutei-sichot", hit) if hit else None

    def ls_volume(self, volume, window):
        match = _LS_VOLUME.fullmatch(normalize_quotes(window or ""))
        if match and volume_value(match["vol"]) == volume:
            hit = self.ls_volumes.get(volume)
            return ("likkutei-sichot", hit) if hit else None
        return None

    def tanya_locus(self, window):
        norm = normalize_quotes(window or "")
        for incipit, essay in _TANYA_KA_INCIPITS:
            if incipit in norm:
                hit = self.tanya.get(("קונטרס אחרון", essay))
                return ("tanya", hit) if hit else None
        match = _TANYA.match(norm)
        if not match:
            return None
        explicit = next((part for i, part in enumerate(_TANYA_PARTS) if match[f"part{i}"]), None)
        marker = match["marker"] or ""
        if not marker and explicit != "קונטרס אחרון":
            return None
        is_letter = marker.startswith(("אגר", "איגר"))
        is_siman = marker in ("סימן", "סי'", "ס", "רס", "סוס")
        if is_letter and explicit not in (None, "אגרת הקדש"):
            return None
        # A bare "תניא סי' X" is usually Sefer HaTanya (Rabbati), a halachic work;
        # a siman marker only denotes an Iggeret HaKodesh letter when that part is explicit.
        if is_siman and explicit != "אגרת הקדש":
            return None
        part = explicit or ("אגרת הקדש" if is_letter else "ליקוטי אמרים")
        number = num(match["number"])
        hit = self.tanya.get((part, number))
        return ("tanya", hit) if hit else None

    def tanya_folio(self, folio, side):
        if (folio, side) in _TANYA_KA4_FOLIOS:
            hit = self.tanya.get(("קונטרס אחרון", 4))
            return ("tanya", hit) if hit else None
        return None

    def _build_oht(self):
        slug = "or-hatorah-hb"
        nodes = toc(slug)
        for i in kids(nodes, 0):
            root = nodes[i][0]
            if root not in _BERESHIT_RUNS:
                continue
            count, volume, runs = _BERESHIT_RUNS[root]
            children = kids(nodes, i)
            if len(children) != count or title(nodes[i]) != "בראשית - כרך " + "אבגדהו"[volume - 1]:
                continue
            for start, end, offset, section in runs:
                for pg, nid in _scan_run(nodes, children, root, start, end, offset):
                    self.oht_folios[pg].add((volume, section, nid))
        valid = {r[0] for r in nodes if not isinstance(r[2], list)}
        printed = json.loads(Path(__file__).with_name("vendor").joinpath("oht_printed_pages.json").read_text(encoding="utf-8"))
        for name, pages in printed.items():
            match = _VOLUME.fullmatch(normalize_quotes(name))
            series, vol = (match[1].strip(" -"), num(match[2])) if match else (parsha(name), None)
            parsha_ranges = _BERESHIT_HB_PARSHAS.get(vol) if series == "בראשית" else None
            for page, nid in pages.items():
                if nid in valid:
                    pg = int(page)
                    self.oht[pg].add((series, vol, None, slug, nid))
                    if parsha_ranges:
                        for lo, hi, actual in parsha_ranges:
                            if lo <= pg <= hi:
                                self.oht_folios[pg].add((vol, actual, nid))
                                break
        slug = "or-hatorah"
        nodes = toc(slug)
        for i in kids(nodes, 0):
            if match := _VOLUME.fullmatch(title(nodes[i])):
                vol_series, vol_num = match[1].strip(" -"), num(match[2])
                for j in kids(nodes, i):
                    raw_name = title(nodes[j])
                    # Keep הוספות (which restart pagination at 1) out of main-body pagination.
                    if raw_name.startswith("הוספות") or "הוספות" in raw_name:
                        continue
                    section = parsha(raw_name)
                    for pg, nid in printed_pages(nodes, j, hebrew=True, join_split_pages=True).items():
                        self.oht[pg].add((vol_series, vol_num, section, slug, nid))

    def oht_folio(self, section, volume, folio, side):
        if side not in (1, 2) or not section:
            return None
        section = parsha(section)
        page = 2 * (folio - 1) + side
        return one(("or-hatorah-hb", nid) for vol, actual, nid in self.oht_folios.get(page, ())
                   if section in ("בראשית", actual) and volume in (None, vol))

    def oht_page(self, section, volume, page):
        section = parsha(section)
        # A volume number recurs in several independent Chumashim and series.
        if section in CHUMASHIM:
            series = section
        elif section in ('תהלים', 'יהל אור'):
            series = None  # Yehal Or is indexed by Psalm, not Or HaTorah series
        elif fest := _OHT_FESTIVALS.get(section):
            series, ranges = fest
            if not any(lo <= page <= hi for lo, hi in ranges):
                return None
        else:
            series = PARSHA_TO_SEFER.get(section) or {
                "מגלת אסתר": "מגלת אסתר",
                "מארז\"ל וענינים": "מארז\"ל וענינים",
                "שיר השירים": "שיר השירים",
                "נביאים וכתובים": "נביאים וכתובים",
                "סידור": "על סידור (תפילה)",
            }.get(section)
        if not series:
            return None
        return one((slug, nid) for s, v, actual, slug, nid in self.oht.get(page, ())
                   if s == series and (volume is None or v == volume)
                   and (not actual or section == series or actual == section))
