"""Conservative Chassidus fallbacks for unresolved vendor loci."""

from collections import defaultdict
from pathlib import Path
import json
import re

from refparse import N, VOL, num, normalize_quotes, volume_value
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
    'ר"ה': "ראש השנה", 'יוה"כ': "יום הכפורים", 'יוהכ"פ': "יום הכפורים",
}
_FOLIO = re.compile(r"(.+?)(?:\s*,\s*|\s+)([א-ד])")
_VOLUME = re.compile(r'(.+?)\s*-?\s*כרך\s+(\S+)')
_LS_VOLUME = re.compile(r"\s*[,(\-]?\s*" + VOL + r'\s*(?:בתחי?לתו)?\s*[,.;)]?\s*')
_TANYA_PARTS = {
    "ליקוטי אמרים": r"(?:ל[יק]ק?וטי אמרים|ח\"א)",
    "שער היחוד והאמונה": r'(?:שער היח[יו]וד(?: והאמונה)?|שעה"י|ח"ב)',
    "אגרת התשובה": r'(?:אי?גרת התשובה|אגה"ת)',
    "אגרת הקדש": r'(?:אי?גרת הקו?דש|אגה"ק)',
    "קונטרס אחרון": r'(?:קונטרס אחרון|קו"א)',
}
_TANYA_PART = "|".join(f"(?P<part{i}>{rx})" for i, rx in enumerate(_TANYA_PARTS.values()))
_TANYA = re.compile(
    r'^\s*[,(\-]?\s*(?:' + _TANYA_PART + r')?\s*[,(\-]?\s*'
    r'(?:(?P<marker>ראש\s+פרק|סוף\s+פרק|פרק|[רס]?פ|אי?גרת|אגר\')\s*"?\s*)?'
    r'(?P<number>' + N + r')(?![0-9א-ת"\'])'
)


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
        match = _TANYA.match(normalize_quotes(window or ""))
        if not match:
            return None
        explicit = next((part for i, part in enumerate(_TANYA_PARTS) if match[f"part{i}"]), None)
        marker = match["marker"] or ""
        if not marker and explicit != "קונטרס אחרון":
            return None
        is_letter = marker.startswith(("אגר", "איגר"))
        if is_letter and explicit not in (None, "אגרת הקדש"):
            return None
        part = explicit or ("אגרת הקדש" if is_letter else "ליקוטי אמרים")
        number = num(match["number"])
        hit = self.tanya.get((part, number))
        return ("tanya", hit) if hit else None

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
            for page, nid in pages.items():
                if nid in valid:
                    self.oht[int(page)].add((series, vol, None, slug, nid))
        slug = "or-hatorah"
        nodes = toc(slug)
        for i in kids(nodes, 0):
            if match := _VOLUME.fullmatch(title(nodes[i])):
                sections = {}
                for j in kids(nodes, i):
                    name = re.sub(r"^הוספות\s*(?:-\s*)?", "", title(nodes[j]))
                    section = parsha(name)
                    for k in walk(nodes, j):
                        sections[nodes[k][0]] = section
                for pg, nid in printed_pages(nodes, i, hebrew=True, join_split_pages=True).items():
                    self.oht[pg].add((match[1].strip(" -"), num(match[2]), sections.get(nid), slug, nid))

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
            series = None  # no Yehal Or text in this checkout
        else:
            series = PARSHA_TO_SEFER.get(section) or {
                "מגלת אסתר": "מגלת אסתר", "מארז\"ל וענינים": "מארז\"ל וענינים",
            }.get(section)
        if not series:
            return None
        return one((slug, nid) for s, v, actual, slug, nid in self.oht.get(page, ())
                   if s == series and (volume is None or v == volume)
                   and (not actual or section == series or actual == section))
