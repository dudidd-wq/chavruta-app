"""Edition-aware lookups that require only the reader's TOCs."""

from collections import defaultdict
from pathlib import Path
import json
import re

from common import APP, L, paras
from refparse import YEAR_TOKEN, dh_words, gem, normalize_quotes, num, volume_value, year_value


def toc(slug):
    return L(Path(APP) / "data" / "text" / slug / "toc.js")["n"]


def kids(nodes, index):
    row = nodes[index]
    return row[2] if len(row) > 2 and isinstance(row[2], list) else ()


def walk(nodes, index):
    yield index
    for child in kids(nodes, index):
        yield from walk(nodes, child)


def title(row):
    return normalize_quotes(row[1] or "").strip(" \u200e\u200f")


def one(items):
    distinct = set(items)
    return distinct.pop() if len(distinct) == 1 else None


def years(text):
    return tuple(filter(None, map(year_value, re.findall(YEAR_TOKEN, text))))


def year_part(text):
    # A publisher/author abbreviation can precede the actual year (אדה"ז).
    match = next((m for m in re.finditer(YEAR_TOKEN, text) if year_value(m[0])), None)
    if not match:
        return None, None
    suffix = re.match(r"\s+(ח\"[א-ו]|חלק\s+[א-ו]|[א-ו]'?(?=\s*[-–—]|$))", text[match.end():])
    if suffix:
        token = suffix[1]
        part = volume_value(token) if token.startswith('ח') and token != 'ח' else num(token)
    else:
        part = None
    return year_value(match[0]), part


_DECIMAL_PAGE = re.compile(r"(?:עמ(?:וד|')\s*)?([0-9]{1,4})")
_HEBREW_PAGE = re.compile(r"""[א-ת]{1,5}['"]?|[א-ת]{1,4}"[א-ת]""")
_FRONT_MATTER = re.compile(r'^(?:דף השער|שער ומפתח|פתח דבר|מפתחות?|מבוא)(?:\s|$)')


def page_number(text, hebrew=False):
    match = _DECIMAL_PAGE.fullmatch(text)
    if match:
        return int(match[1])
    return num(text) if hebrew and _HEBREW_PAGE.fullmatch(text) else None


def printed_pages(nodes, index, hebrew=False, join_split_pages=False):
    """Collect page labels. KeHot can split one printed page across adjacent headings."""
    pages = defaultdict(list)
    def leaves(i):
        row = nodes[i]
        if _FRONT_MATTER.match(title(row)):
            return
        if not isinstance(row[2], list):
            yield row
        for child in kids(nodes, i):
            yield from leaves(child)

    rows = list(leaves(index))
    numbers = [page_number(title(row), hebrew) for row in rows]
    previous = None
    for pos, (row, pg) in enumerate(zip(rows, numbers)):
        if pg is None and hebrew and 0 < pos < len(rows) - 1:
            # The source sometimes swaps letters in a Hebrew page label.
            # Require two consecutive print neighbors before using its sum.
            text = title(row)
            before, after = numbers[pos - 1], numbers[pos + 1]
            if (before and after == before + 2 and _HEBREW_PAGE.fullmatch(text)
                    and gem(text) == before + 1):
                pg = before + 1
        if pg and (pg != previous or not join_split_pages):
            pages[pg].append(row[0])
        previous = pg
    return {pg: ids[0] for pg, ids in pages.items() if len(ids) == 1}


# Leading/trailing printed folios in the OCR headers anchor each contiguous run.
# Bounds are scan positions (inclusive). The offset is printed page minus scan.
_SICHOT_RUNS = {
    9380000000: ((23, 391, -12),),
    9380010000: ((22, 372, -9),),
    9380020000: ((11, 206, 361),),
    9380030000: ((24, 412, -9),),
    9380040000: ((11, 37, 395), (40, 320, 393), (324, 394, 396), (401, 466, 397)),
    9380050000: ((23, 403, -12),),
    9370000000: ((26, 475, -15),),
    9370010000: ((14, 580, 450),),
    9370020000: ((21, 338, -8), (349, 415, -17)),
}


def scan_printed_pages(nodes, index):
    root = nodes[index][0]
    scans = {nodes[i][0] - root: nodes[i] for i in kids(nodes, index)}
    pages = defaultdict(set)
    for start, end, offset in _SICHOT_RUNS.get(root, ()):
        run = range(start, end + 1)
        if any(scan not in scans for scan in run):
            continue
        anchors = []
        for scan in run:
            header = title(scans[scan])
            page = scan + offset
            if re.search(rf"^{page}\s+\D|\D\s+{page}$", header):
                anchors.append(scan)
        if len(anchors) < 5 or anchors[0] > start + 2 or anchors[-1] < end - 2:
            continue
        supported = set(anchors)
        for left, right in zip(anchors, anchors[1:]):
            if right - left <= 12:
                supported.update(range(left + 1, right))
        for scan in supported:
            pages[scan + offset].add(scans[scan][0])
    return {pg: hit for pg, ids in pages.items() if (hit := one(ids))}


MAAMAR_BOOKS = (
    "maamarei-rashab", "sefer-hamaamarim-rayatz", "sefer-hamaamarim-rayatz-col",
    "torat-shmuel", "maamarim-melukatim", "sefer-hamaamarim-moadim",
    "maamarei-admur-hazaken", "maamarei-admur-hazaken-col",
    "maamarei-admur-haemtzai", "maamarei-admur-haemtzai-col",
)
_SICHOT_BOOKS = ("sefer-hasichot-rayatz", "sefer-hasichos-5747-5750", "sefer-hasichos-5751-5752")
_HEBREW_PAGE_BOOKS = {
    "torat-shmuel", "sefer-hamaamarim-rayatz", "maamarei-admur-hazaken",
    "maamarei-admur-haemtzai",
}
_SERIES_TITLE = re.compile(r'^ספר המאמרים\s+(?:—\s*)?(.+?)(?:\s+(ח"[א-ו]|\([א-ו]\)))?$')


def series_locus(series, part):
    text = normalize_quotes(series or "")
    match = re.fullmatch(r'(.+?)\s+(ח"[א-ו])', text)
    if match:
        parsed = volume_value(match[2])
        if part and part != parsed:
            return None, None
        return match[1], parsed
    return text.replace("מלוקטים", "מלוקט"), part


def _hazaken_pages(nodes, index, headers):
    """COL mixes scan ordinals and printed pages, even within one volume."""
    pages = defaultdict(set)
    root = nodes[index][0]
    for i in kids(nodes, index):
        nid = nodes[i][0]
        if match := re.match(r"<h4>([א-ת]+)</h4>", headers.get(nid, "")):
            page = num(match[1])
            if page and page == page_number(title(nodes[i])):
                pages[page].add(nid)
    if root == 9410040000:
        # 5563 I lacks h4 labels in the body. The repeated Hebrew headers
        # change offset twice. Never interpolate across those scan gaps.
        ids = {nodes[i][0] for i in kids(nodes, index)}
        for first, last, offset in ((10, 251, 6), (254, 383, 4), (386, 414, 2)):
            anchors = []
            for scan in range(first, last + 1):
                text = re.sub("<[^>]+>", " ", headers.get(root + 1000 + scan, ""))
                if ("ספר" in text or "מאמרי" in text) and any(
                    num(word) == scan - offset for word in text.split()[:8]
                ):
                    anchors.append(scan)
            for left, right in zip(anchors, anchors[1:]):
                if right - left <= 6:
                    for scan in range(left, right + 1):
                        nid = root + 1000 + scan
                        if nid in ids and headers.get(nid):
                            pages[scan - offset].add(nid)
    return {page: hit for page, ids in pages.items() if (hit := one(ids))}


class SeriesPages:
    def __init__(self):
        self.volumes = defaultdict(list)
        for kind, slugs in (("shm", MAAMAR_BOOKS), ("sh", _SICHOT_BOOKS)):
            for slug in slugs:
                self._index_book(kind, slug)

    def _index_book(self, kind, slug):
        nodes = toc(slug)
        if slug == "maamarei-admur-hazaken-col":
            headers = {p[0]: p[1][:70] for _, p in paras(slug)}
        elif slug == "maamarei-rashab":
            rashab_headers = {p[0]: p[1][:120] for _, p in paras(slug)}
        for index in kids(nodes, 0):
            name = title(nodes[index])
            if "אידיש" in name or "הוספות" in name:
                continue
            if slug == "maamarei-rashab" and "תרס\"ו-ס\"ז" in name:
                # This is a separate continuation that also has bare year citations.
                continue
            if slug == "sefer-hasichot-rayatz":
                for child in kids(nodes, index):
                    match = re.fullmatch(r"ספר השיחות\s+[-—]?\s*(" + YEAR_TOKEN + r")", title(nodes[child]))
                    if match:
                        pg = printed_pages(nodes, child, join_split_pages=True)
                        self.volumes[kind, "", year_value(match[1])].append((None, slug, pg))
                continue
            year, part = year_part(name)
            series = ""
            if not year:
                section = _SERIES_TITLE.fullmatch(name)
                if section and slug in ("sefer-hamaamarim-rayatz-col", "sefer-hamaamarim-moadim"):
                    series = section[1]
                    if section[2]:
                        marker = section[2].strip("()")
                        part = volume_value(marker) if marker.startswith('ח"') else num(marker)
                elif slug == "maamarim-melukatim":
                    series, part = "מלוקט", volume_value(name)
                else:
                    continue
            hebrew = slug in _HEBREW_PAGE_BOOKS
            if slug == "maamarei-admur-hazaken-col":
                pages = _hazaken_pages(nodes, index, headers)
            elif slug.startswith("sefer-hasichos-"):
                pages = scan_printed_pages(nodes, index)
            else:
                pages = printed_pages(nodes, index, hebrew, join_split_pages=hebrew)
                if slug == "maamarei-rashab":
                    # Several Rashab volumes place body pages before the first recognized
                    # heading under "שער ומפתח". Include only pages whose opening Hebrew
                    # numeral matches the TOC page number and does not collide with main pages.
                    for child in kids(nodes, index):
                        if title(nodes[child]) != "שער ומפתח":
                            continue
                        extra = defaultdict(list)
                        for leaf in kids(nodes, child):
                            pn = page_number(title(nodes[leaf]))
                            if not pn or pn in pages:
                                continue
                            txt = re.sub("<[^>]+>", " ", rashab_headers.get(nodes[leaf][0], "")).strip()
                            first_tok = txt.split()[0] if txt.split() else ""
                            if num(first_tok) == pn:
                                extra[pn].append(nodes[leaf][0])
                        for pn, ids in extra.items():
                            if len(ids) == 1:
                                pages[pn] = ids[0]
            # The abbreviated years share one pagination. The year dividers
            # are on pp. 159 and 223. The scan jumps to addenda after 248.
            if slug == "maamarei-rashab" and name == 'ספר המאמרים תר"ס,ס"א,ס"ב':
                for y, first, last in ((5661, 161, 222), (5662, 225, 248)):
                    run = {p: pages.get(p) for p in range(first, last + 1)}
                    if all(nid == 9100291041 + p for p, nid in run.items()):
                        self.volumes[kind, "", y].append((None, slug, run))
            # A hyphen marks an inclusive year range. A comma lists specific years.
            # A per-year subtree, when present, takes precedence over the collected volume.
            listed = years(name)
            if len(listed) == 2 and re.search(YEAR_TOKEN + r"\s*[-–—]\s*" + YEAR_TOKEN, name):
                listed = range(listed[0], listed[1] + 1)
            for y in listed or (None,):
                sub = [child for child in kids(nodes, index)
                       if kids(nodes, child) and year_value(title(nodes[child])) == y] if y else []
                pg = printed_pages(nodes, sub[0], hebrew, join_split_pages=hebrew) if len(sub) == 1 else pages
                self.volumes[kind, series, y].append((part, slug, pg))

    def lookup(self, kind, year, page, part=None, series=None):
        if not page or (not year and not series):
            return None
        series, part = series_locus(series, part)
        candidates = self.volumes.get((kind, series, year), ())
        if kind == "shm" and len({slug for _, slug, _ in candidates}) > 1:
            # A shared year (such as the Rashab and Rayatz collections for
            # 5680) does not identify an edition by the availability of a page.
            return None
        if part is not None:
            exact = [entry for entry in candidates if entry[0] == part]
            if exact:
                candidates = exact
            elif part == 1 and candidates and all(entry[0] is None for entry in candidates):
                # Some first/only parts are catalogued by year alone.
                candidates = list(candidates)
            else:
                return None
        return one((slug, pages[page]) for _, slug, pages in candidates if page in pages)


class SichotKodesh:
    """Only explicit annual parts. Scan ordinals are not printed pages."""

    def __init__(self):
        self.parts = defaultdict(set)
        for slug in ("torat-menachem-sk-5730-5733", "torat-menachem-sk-5734-5741"):
            nodes = toc(slug)
            for i in kids(nodes, 0):
                year = year_value(title(nodes[i]))
                for j in kids(nodes, i):
                    part = re.search(r"""(?:^|\s)חלק ([א-ד])'$""", title(nodes[j]))
                    if year and part and kids(nodes, j):
                        self.parts[year, num(part[1])].add((slug, nodes[j][0]))

    def lookup(self, year, part, label):
        text = re.sub(r'\s*"\s*', '"', normalize_quotes(label or ""))
        match = re.fullmatch(r'שיחות קודש\s+(' + YEAR_TOKEN + r')\s+ח"([א-ד])\s*[.,]?\s*', text)
        if match and year_value(match[1]) == year and num(match[2]) == part:
            return one(self.parts.get((year, part), ()))
        return None


class ToratMenachemPages:
    def __init__(self):
        self.pages = defaultdict(list)
        self.volumes = {}
        self.parts = defaultdict(list)
        slug = "torat-menachem-5742-5752"
        nodes = toc(slug)
        for i in kids(nodes, 0):
            year, part = year_part(title(nodes[i]))
            self.pages[year, part].append(printed_pages(nodes, i))
        nodes = toc("torat-menachem")
        for i in kids(nodes, 0):
            name = title(nodes[i])
            match = re.match(r"^\s*[-–]?\s*([א-ת]+)\s*[-–]\s*שנת", name)
            if not match:
                continue
            volume = gem(match[1])
            self.volumes[volume] = nodes[i][0]
            part = re.search(r"חלק (ראשון|שני|שלישי|רביעי)", name)
            if part:
                self.parts[years(name)[0], ("ראשון", "שני", "שלישי", "רביעי").index(part[1]) + 1].append(volume)

    def lookup(self, year, part, page):
        return one(("torat-menachem-5742-5752", pages[page])
                   for (y, p), groups in self.pages.items() if y == year and (part is None or p == part)
                   for pages in groups if page in pages)

    def early_volume(self, year, part):
        return one(self.parts.get((year, part), ()))


class DiburHamatchil:
    """Index complete Hebrew words and keep all candidates until year filtering."""

    def __init__(self):
        self.exact = defaultdict(set)
        self.prefixes = defaultdict(set)

    def add(self, heading, year, target):
        words = dh_words(heading)
        if len(words) < 2 or not any(len(word) >= 3 for word in words):
            return
        self.exact[words].add((year, target))
        for length in range(2, min(7, len(words))):
            self.prefixes[words[:length]].add((year, target))

    def lookup(self, heading, year):
        words = dh_words(heading)
        if len(words) < 2:
            return None, 0
        # A second exact heading in another edition stays ambiguous. Short
        # phrases are accepted only as complete headings with a stated year.
        exact_allowed = bool(year) or len(words) >= 3
        prefixes_allowed = (bool(year) and len(words) >= 2) or len(words) >= 4
        candidates = self.exact.get(words, set()) if exact_allowed else set()
        prefixes = self.prefixes.get(words, set()) if prefixes_allowed else set()
        candidates = {target for y, target in candidates | prefixes if year is None or y == year}
        return one(candidates), len(candidates)


# Some volumes list only page numbers or an abbreviated verse. Verify
# both the year-bearing ancestor and the opening text in this edition.
# The 5710 scan misreads the nun of לגני as a second gimel.
_DATED_OPENINGS = {
    "maamarei-rashab": (5649, 9100031002, "אחרי מות", "אחרי מות שני בני אהרן"),
    "torat-shmuel": (5629, 2000570068, "ענין הגשת יהודה ליוסף", "ענין הגשת יהודה ליוסף"),
    "sefer-hamaamarim-rayatz-col": (5710, 9430181115, "באתי לגני", "באתי לגגי אחותי כלה"),
}


def _add_dated_opening(index, slug, nodes):
    year, nid, heading, signature = _DATED_OPENINGS[slug]
    if not any(one(years(title(nodes[i]))) == year and
               any(nodes[j][0] == nid for j in walk(nodes, i)) for i in kids(nodes, 0)):
        return
    text = next((p[1] for _, p in paras(slug) if p[0] == nid), "")
    if signature in text[:180]:
        index.add(heading, year, (slug, nid))


def _opening_incipit(html_text):
    """Extract the opening maamar incipit from HTML body text after the <h3> date heading."""
    text = re.sub(r"<h[1-6][^>]*>.*?</h[1-6]>", " ", (html_text or "")[:900], flags=re.S | re.I)
    text = re.sub(r"<sup[^>]*>.*?</sup>", "", text, flags=re.S | re.I)
    text = normalize_quotes(re.sub(r"<[^>]+>", " ", text)).strip()
    text = re.sub(r'^(?:[–—-]\s*(?:הנחה|מוגה|בלתי מוגה|הנחת הת\'|נוסח [א-ת]+)\s*[–—-]\s*)+', "", text)
    text = re.sub(r'^(?:בס"ד|ב"ה)[.,:]?\s*', "", text)
    text = re.split(r"[.,;:\[\]()]", text, maxsplit=1)[0].strip()
    words = dh_words(text)
    return " ".join(words[:7]) if len(words) >= 2 else ""


def toc_dh():
    index = DiburHamatchil()
    slugs = (
        "maamarei-rashab", "sefer-hamaamarim-rayatz", "torat-shmuel",
        "maamarim-melukatim", "sefer-hamaamarim-moadim", "maamarei-admur-hazaken",
        "maamarei-admur-haemtzai", "maamarei-tzemach-tzedek", "sefer-hamaamarim-rayatz-col",
    )
    for slug in slugs:
        nodes = toc(slug)
        if slug in _DATED_OPENINGS:
            _add_dated_opening(index, slug, nodes)
        if slug == "sefer-hamaamarim-rayatz-col":
            continue  # flat page labels, no structural discourse headings
        if slug == "maamarim-melukatim":
            texts = {p[0]: p[1][:900] for _, p in paras(slug)}
            for volume in kids(nodes, 0):
                for child in kids(nodes, volume):
                    yy = years(title(nodes[child]))
                    if not yy:
                        continue
                    inc = _opening_incipit(texts.get(nodes[child][0], ""))
                    if inc:
                        index.add(inc, yy[-1], (slug, nodes[child][0]))
            continue
        if slug == "sefer-hamaamarim-rayatz":
            texts = {p[0]: p[1][:900] for _, p in paras(slug)}
            for volume in kids(nodes, 0):
                vy = one(years(title(nodes[volume])))
                for child in kids(nodes, volume):
                    nm = title(nodes[child])
                    cy = year_value(nm) if re.fullmatch(YEAR_TOKEN, nm) else None
                    if cy:
                        for disc in kids(nodes, child):
                            ch = kids(nodes, disc)
                            nid = nodes[ch[0]][0] if ch else nodes[disc][0]
                            inc = _opening_incipit(texts.get(nid, ""))
                            if inc:
                                index.add(inc, cy, (slug, nodes[disc][0]))
                    elif vy and not _FRONT_MATTER.match(nm):
                        index.add(nm, vy, (slug, nodes[child][0]))
            continue
        for volume in kids(nodes, 0):
            yy = years(title(nodes[volume]))
            year = one(yy)

            def visit(i, y):
                row = nodes[i]
                name = title(row)
                if re.fullmatch(YEAR_TOKEN, name):
                    y = year_value(name)
                # Only prose headings from structured editions. A dated header
                # without an incipit cannot be searched as a maamar title.
                if (not _FRONT_MATTER.match(name)
                        and not name.startswith(("הוספ", "הנחות", "הקדמ", "ספר המאמרים"))
                        and not re.match(r'^(?:בס"ד[.,]?\s*)?(?:יום|ליל|ש"פ|משיחת)\s', name)):
                    children = kids(nodes, i)
                    if children and not any(isinstance(nodes[j][2], list) for j in children):
                        index.add(name, one(years(name)) or y, (slug, row[0]))
                    elif not isinstance(row[2], list) and slug == "sefer-hamaamarim-moadim":
                        index.add(name, one(years(name)) or y, (slug, row[0]))
                for child in kids(nodes, i):
                    visit(child, y)

            for child in kids(nodes, volume):
                visit(child, year)
    # Explicit ד"ה discourse headings in Torat Menachem 5742-5752.
    tm42 = toc("torat-menachem-5742-5752")
    for volume in kids(tm42, 0):
        vy = one(years(title(tm42[volume])))
        if not vy:
            continue
        for child in kids(tm42, volume):
            name = title(tm42[child])
            if name.startswith(('ד"ה ', 'מאמר ד"ה ')):
                ch = kids(tm42, child)
                nid = tm42[ch[0]][0] if ch else tm42[child][0]
                index.add(name, vy, ("torat-menachem-5742-5752", nid))
    return index
