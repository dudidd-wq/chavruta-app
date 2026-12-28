"""Crosswalk for Sefaria works whose reader TOC flattens the named sections."""

import re

from common import paras
from refparse import normalize_quotes, num
from toc_targets import kids, title, toc


# Section order and chapter counts from the source editions. Each run is
# validated against the TOC labels before any of its chapters can be used.
_PEC = (
    (8, 8, "התפלה"), (16, 7, "הברכות"), (23, 6, "הציצית"), (29, 17, "התפילין"),
    (46, 6, "עולם העשיה"), (75, 4, "הקדישים"), (79, 6, "הזמירות"),
    (85, 29, "קריאת שמע"), (114, 20, "העמידה"), (134, 7, "חזרת העמידה"),
    (141, 4, "כוונת אמן"), (145, 11, "הוידוי"), (156, 7, "נפילת אפים"),
    (163, 6, "קריאת התורה"), (169, 6, "מנחה ומעריב"), (175, 11, "קריאת שמע שעל המטה"),
    (186, 4, "תיקון חצות"), (190, 1, "הנהגת הלימוד"), (199, 24, "השבת"),
    (223, 6, "ראש חודש חנוכה ופורים"), (229, 6, "יום טוב"), (235, 8, "חג המצות"),
    (243, 7, "ספירת העומר"), (250, 1, "שבועות"), (252, 7, "ראש השנה"),
    (259, 7, "תפילות ראש השנה"), (266, 5, "השופר"), (271, 5, "יום הכפורים"),
    (276, 4, "חג הסוכות"), (280, 8, "הלולב"),
)
_RESHIT = (
    (67, 15, "היראה"), (89, 12, "האהבה"), (109, 7, "התשובה"),
    (121, 17, "הקדושה"), (140, 7, "הענוה"),
)
_PEC_ALIASES = {
    "הקריאת שמע": "קריאת שמע", 'ק"ש': "קריאת שמע", "ק״ש": "קריאת שמע",
    "חג הפסח": "חג המצות", "פסח": "חג המצות", "יום הכיפורים": "יום הכפורים",
    "הסוכות": "חג הסוכות", "השבועות": "שבועות", "התפלין": "התפילין",
    'ר"ח חנוכה ופורים': "ראש חודש חנוכה ופורים", "חג השבועות": "שבועות",
    "מקרא קודש": "יום טוב", "הסליחות": "הוידוי", "קריאת שמע שעל המיטה": "קריאת שמע שעל המטה",
}

# This TOC groups by discourse number across topics. Verify the opening
# words in the reader text, rather than counting children of a topic.
_KAVANOT = {
    "דרושי ציצית": (9515271001, "דרוש א' בענין הציצית"),
    "דרושי תפילין": (9515271002, "דרוש א' בענין התפילין"),
    "דרושי הקדיש": (9515271004, "סדר הקדיש"),
    "דרושי כוונות קריאת שמע": (9515271009, 'כונת ק"ש'),
    "דרושי העמידה": (9515271010, "ועתה נבאר דרושי העמידה"),
    "דרושי חזרת העמידה": (9515271011, "דרושי חזרת העמידה"),
    "דרושי ויעבור": (9515271012, "דרושי ויעבור"),
    "דרושי קידוש ליל שבת": (9515271034, "דרוש א': בענין הקידוש"),
    "דרושי הפסח": (9515271043, "דרוש א': בענין פסח ויציאת מצרים"),
    "דרושי ראש השנה": (9515271044, "דרוש א': כולל בענין ר\"ה"),
    "דרושי יום הכיפורים": (9515271045, "דרוש א': ליוה\"כ"),
    "דרושי חג הסוכות": (9515271046, "דרושי חג הסוכות"),
}


def _kavanot():
    slug = "shaar-hakavanot"
    ids = {row[0] for row in toc(slug) if not isinstance(row[2], list)}
    openings = {p[0]: " ".join(re.sub("<[^>]+>", " ", p[1][:180]).split())
                for _, p in paras(slug)}
    return {name: (slug, nid) for name, (nid, heading) in _KAVANOT.items()
            if nid in ids and openings.get(nid, "").startswith(heading)}

# Sefaria contents order. A named section lands at its first paragraph.
_PESUKIM = (
    "בראשית|נח|לך לך|וירא|חיי שרה|תולדות|ויצא|וישלח|וישב|מקץ|ויגש|ויחי|"
    "שמות|וארא|בא|בשלח|יתרו|משפטים|תרומה|תצוה|כי תשא|ויקהל|פקודי|"
    "ויקרא|שמיני|תזריע|קדושים|אמור|בהר|בחקותי|במדבר|נשא|בהעלותך|שלח|"
    "קרח|חקת|בלק|פנחס|מטות|דברים|ואתחנן|עקב|ראה|שופטים|כי תצא|כי תבא|"
    "נצבים|האזינו|וזאת הברכה|שיר השירים|איכה|קהלת|אסתר|יהושע|שופטים נביא|"
    "שמואל א|שמואל ב|מלכים א|מלכים ב|ישעיהו|ירמיהו|יחזקאל|הושע|עמוס|חבקוק|"
    "תהלים|משלי|איוב|נחמיה|דברי הימים"
).split("|")
_RAZAL = (
    "מסכת ברכות|מסכת שבת|מסכת עירובין|מסכת פסחים|מסכת חגיגה|מסכת מועד קטן|"
    "מסכת ראש השנה|מסכת יומא|מסכת מגילה|מסכת יבמות|מסכת כתובות|מסכת נדרים|"
    "מסכת סוטה|מסכת בבא קמא|מסכת בבא מציעא|מסכת בבא בתרא|מסכת סנהדרין|פרקי אבות|מסכת נדה"
).split("|")
_RASHBI = (
    "פירוש ספרא דצניעותא|תצוה|כי תשא|ויקהל|פקודי|"
    "ויקרא|צו|תזריע|אחרי מות|קדושים|אמור|בהר|במדבר|נשא|פירוש אדרא רבה|בהעלותך|שלח|"
    "בלק|פנחס|ואתחנן|עקב|כי תצא|וילך|האזינו|פירוש אדרא זוטא|פירוש ספר יצירה|"
    "פירוש פרק שירה|פירוש זוהר שיר השירים|השמטה"
).split("|")
_SHELAH_TOLDOT = (
    "הקדמה|בית השם|בית החכמה|בית ישראל|בית נאמן|בית המקדש|בית אחרון|"
    "בית ישראל תניינא|בית חכמה תניינא|בית ישראל תליתאה|בית דוד|בית השם ב|"
    "בית דוד ב|בית חכמה ג|בית השם בית דוד|בית עיר חומה|בית הבחירה|שער הגדול|חתימה"
).split("|")


def _flat_rows(slug):
    n = toc(slug)
    (book,) = kids(n, 0)
    return [n[i] for i in kids(n, book)]


def _chapters(slug, specs):
    rows = _flat_rows(slug)
    out = {}
    for start, count, gate in specs:
        seq = rows[start:start + count]
        numbers = [num(m[1]) if (m := re.fullmatch(r"פרק (.+)", title(row))) else None for row in seq]
        if numbers != list(range(1, count + 1)):
            continue
        for i, row in enumerate(seq, 1):
            out[gate, i] = slug, row[0]
    return out


def _sections(slug, names, starts, pattern=r"(?:פסקה|paragraph) א"):
    rows = _flat_rows(slug)
    if len(names) != len(starts) or any(
        i >= len(rows) or not re.fullmatch(pattern, title(rows[i])) for i in starts
    ):
        return {}
    return {name: (slug, rows[i][0]) for name, i in zip(names, starts)}


class KabbalahToc:
    def __init__(self):
        self.pec = _chapters("pri-etz-chaim", _PEC)
        self.reshit = _chapters("reshit-chochmah", _RESHIT)
        self.sections = {"shaar_hakavanot": _kavanot()}
        for key, slug, names, pattern in (
            ("shaar_hapesukim", "shaar-hapesukim", _PESUKIM, r"(?:paragraph|פסקה) א"),
            ("shaar_maamarei_razal", "shaar-maamarei-razal", _RAZAL, r"פסקה א"),
        ):
            rows = _flat_rows(slug)
            starts = [i for i, row in enumerate(rows) if re.fullmatch(pattern, title(row))]
            self.sections[key] = _sections(slug, names, starts, pattern)
        # Sifra DeTzeniuta is the only 1–3 chapter run. The paragraph
        # resets after it agree with the source section count. Several
        # earlier sections in the source index have no corresponding reset.
        slug = "shaar-maamarei-rashbi"
        labels = [title(row) for row in _flat_rows(slug)]
        sifra = [i for i in range(len(labels)) if labels[i:i + 3] == ["פרק א", "פרק ב", "פרק ג"]]
        self.sections["shaar_maamarei_rashbi"] = {}
        if len(sifra) == 1:
            start = sifra[0]
            starts = [start, *(i for i in range(start + 3, len(labels)) if labels[i] == "פסקה א")]
            self.sections["shaar_maamarei_rashbi"] = _sections(slug, _RASHBI, starts, r"(?:פרק|פסקה) א")
        # The first 19 runs are Toldot Adam. Match the edition's paragraph-count signature
        # before using the ordered section starts. Printed folios need a separate concordance.
        slug = "shenei-luchot-haberit"
        starts = [0, 58, 145, 150, 206, 228, 231, 269, 285, 360, 412, 522, 532, 533,
                  566, 595, 600, 626, 747]
        rows = _flat_rows(slug)
        actual = [i for i, row in enumerate(rows[:835]) if title(row) == "פסקה א"]
        self.sections["shelah"] = (
            _sections(slug, ["תולדות אדם, " + name for name in _SHELAH_TOLDOT], starts)
            if actual == starts else {}
        )
        # Named treatises begin with the Ner Mitzvah run. Verify the
        # paragraph resets through the following Torah Or or Musar run.
        for tractate, start, following in (
            ("חולין", 1994, 2121), ("שבת", 2259, 2421), ("פסחים", 2508, 2712),
            ("שבועות", 2891, 3024), ("תענית", 3030, 3119), ("ראש השנה", 3130, 3207),
            ("סוכה", 3766, 3867),
        ):
            resets = [i for i, row in enumerate(rows[start:following+1], start)
                      if title(row) == "פסקה א"]
            if resets == [start, following]:
                key = f"עשרת הדברות, מסכת {tractate}, נר מצוה"
                self.sections["shelah"][key] = slug, rows[start][0]
        self.sections["shelah"].update(_sections(slug, ["שער האותיות, אות א' אמת ואמונה"], [1296]))

    def lookup(self, parts):
        kind, *locus = parts
        if len(locus) == 1 and kind in self.sections:
            name = normalize_quotes(locus[0])
            if kind == "shelah" and name == "תולדות אדם, בית ה' (ב)":
                name = "תולדות אדם, בית השם ב"
            if kind == "shelah" and (match := re.fullmatch(r"(?:מס'|מסכת) (.+) שלו", name)):
                tractate = "ראש השנה" if match[1] == 'ר"ה' else match[1]
                name = f"עשרת הדברות, מסכת {tractate}, נר מצוה"
            if kind == "shaar_maamarei_rashbi" and name == "פירוש האדרא רבא קדישא":
                name = "פירוש אדרא רבה"
            name = {"כי תבוא": "כי תבא", "אחרי": "אחרי מות", "בחוקותי": "בחקותי"}.get(name, name)
            return self.sections[kind].get(name)
        if len(locus) == 2 and kind in ("pec", "reshit_chochmah") and locus[0].startswith("שער "):
            gate = normalize_quotes(locus[0][4:])
            chapter = num(locus[1])
            if kind == "pec":
                return self.pec.get((_PEC_ALIASES.get(gate, gate), chapter))
            return self.reshit.get(({"הענווה": "הענוה"}.get(gate, gate), chapter))
        return None
