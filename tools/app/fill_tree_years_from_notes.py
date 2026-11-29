#!/usr/bin/env python3
"""Fill remaining tree unit years from letter headers and in-book notes.

Writes u[5] when a unique year is supported by evidence, and records
confidence plus a short quote in data/tree-year-sources.json.

Does not fill from a rebbe's lifespan, a reprint/publication year,
or a range/bound (לפני / אחרי / בין / עד).
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import re
import subprocess
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GIT = ["git", "-C", str(ROOT)]

spec = importlib.util.spec_from_file_location(
    "fill_tree_years", Path(__file__).with_name("fill_tree_years.py")
)
fy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fy)

MONTH = (
    r"(?:מנחם[ \-]?אב|מנ[\"']א|מר[ \-]?חשון|מרחשון|"
    r"ניסן|אייר|סיון|סיוון|תמוז|אלול|תשרי|חשון|"
    r"כסלו|כסליו|טבת|שבט|"
    r"אדר[ \-]?[אב][\"']?|אד[\"'][רש]|אדר|"
    r"מ[\"']ח|אב)"
)
MONTH_AT = re.compile(r"(?:(?<=[^א-ת])|^)(" + MONTH + r")(?=[^א-ת]|$)")

SEASON = r"(?:קיץ|חורף|סתיו|אביב|פסח|סוכות|שבועות|חנוכה|פורים|ראש[- ]?השנה|יום[- ]?ה?כיפורים)"

# Full Hebrew years (תרפ"ט, ת"ש, שי"ת, OCR תרמיד). Not two-letter abbreviations.
YEAR_FULL = (
    r"(?:ת[א-ת]{0,4}[\"'][א-ת]"
    r"|ה?שי[\"']ת"
    r"|תר[א-ת]{2,5})"
)
# Two-letter year shorthands (פ"ח, צ"ט, מ"ו, ל"ח, ת"ש) — tens letter + ones only.
YEAR_SHORT = r"(?:[יכלמנסעפצ][\"'][א-ט]|ת[\"']ש)"
YEAR_CORE = r"(?:" + YEAR_FULL + r"|" + YEAR_SHORT + r")"

YEAR_AFTER = re.compile(
    r"^[ ,;:\.\-]*"
    r"(?:שנת[ \-]*)?"
    r"(?:ה[\"']?)?"
    r"(" + YEAR_CORE + r")"
    r"(?:[ \-]*(?:לפ[\"']?ק|לפי[\"']?ק))?"
)

YEAR_LPK = re.compile(
    r"(?:(?<=[^א-ת])|^)(?:ה[\"']?)?(" + YEAR_CORE + r")[ \-]*לפ[\"']?ק(?=[^א-ת]|$)"
)

BRACKET_DATE = re.compile(r"\[([^\[\]]{0,60})\]")

PUB_LEFT = re.compile(
    r"(נדפס(?:ה|ו)?|נדפסו|דפוס|הוצאה|מהדור(?:ה|ת)|היברו(?:בוקס)?)"
)
BOUND_WORD = re.compile(r"(?:^|[^א-ת])(לפני|לאחרי|אחרי|עד|בין|מאז)(?=[^א-ת]|$)")
HEDGE_WORD = re.compile(
    r"(השער(?:ה|ת)?|משער(?:ים)?|כנראה|אולי|לערך|בערך|בקירוב|בסביבות|"
    r"אמצע|תחלת|תחילת|סוף|ראשית|כמדומ(?:ה|ני)|נראה ש|"
    r"קיץ|חורף|סתיו|אביב)"
)
NOTE_YEAR = re.compile(
    r"(?:נאמר(?:ה|ו|ים)?|נכתב(?:ה|ו)?|נדבר(?:ה)?|נשנה)"
    r".{0,40}?"
    r"(?:בשנת|משנת|שנת)"
    r"[ \\-]*"
    r"(?:ה[\"']?)?"
    r"(" + YEAR_FULL + r")"
    r"|"
    r"(?:נאמר(?:ה|ו|ים)?|נכתב(?:ה|ו)?|נדבר(?:ה)?|נשנה)"
    r".{0,40}?"
    r"(?:" + SEASON + r"|" + MONTH + r")"
    r"[ \\-]*"
    r"(?:ה[\"']?)?"
    r"(" + YEAR_FULL + r")"
    r"|"
    r"(?:ההשערה|השער(?:ה|ת)|משער(?:ים)?|כנראה).{0,48}?"
    r"(?:בשנת|משנת|שנת)"
    r"[ \\-]*"
    r"(?:ה[\"']?)?"
    r"(" + YEAR_FULL + r")"
)
CIVIL = re.compile(
    r"\b(\d{1,2})\s*/\s*([IVX]{1,4}|0?[1-9]|1[0-2])\s*/\s*((?:18|19|20)\d{2})\b"
    r"|"
    r"\b(\d{1,2})\s*/\s*([IVX]{1,4})\s+((?:18|19|20)\d{2})\b"
)
ROMAN = {
    "I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6,
    "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12,
}


def strip_html(h) -> str:
    if not isinstance(h, str):
        h = "" if h is None else str(h)
    t = re.sub(r"<[^>]+>", " ", h)
    t = fy.norm(t).replace("\n", " ")
    return re.sub(r"\s+", " ", t).strip()


def flatten_notes(obj) -> str:
    if obj is None:
        return ""
    if isinstance(obj, str):
        return strip_html(obj)
    if isinstance(obj, (int, float)):
        return ""
    if isinstance(obj, (list, tuple)):
        return " ".join(flatten_notes(x) for x in obj)
    if isinstance(obj, dict):
        return " ".join(flatten_notes(v) for v in obj.values())
    return ""


def ocr_year_letters(raw: str) -> list[str]:
    compact = fy.letters_only(raw)
    out = [compact]
    if len(compact) >= 4 and compact[-2] == "י":
        out.append(compact[:-2] + compact[-1])
    return out


def years_from_token(raw: str, r: int) -> list[int]:
    cands: list[int] = []
    loosened = False
    if "שית" in fy.ABBREV or "שת" in fy.ABBREV:
        fy.ABBREV.discard("שית")
        fy.ABBREV.discard("שת")
        loosened = True
    try:
        has_quotes = ("\"" in raw) or ("'" in raw)
        letter_opts = ocr_year_letters(raw)
        if not has_quotes and len(letter_opts) > 1:
            no_yod = letter_opts[1]
            y_no = fy.year_from_letters(no_yod)
            if y_no and fy.in_rebbe_span(y_no, r):
                letter_opts = [no_yod]
        if has_quotes or letter_opts[0] == fy.letters_only(raw):
            for src in (raw, "ה'" + raw):
                for y, _, _ in fy.extract_years(src):
                    if fy.in_rebbe_span(y, r):
                        cands.append(y)
        for letters in letter_opts:
            y = fy.year_from_letters(letters)
            if y and fy.in_rebbe_span(y, r):
                cands.append(y)
            n = fy.gematria(letters)
            if n is None:
                continue
            if 1 <= n <= 200 and (len(letters) <= 3 or (letters and letters[0] != "ת")):
                for base in (5500, 5600, 5700):
                    yy = base + n
                    if fy.in_rebbe_span(yy, r):
                        cands.append(yy)
    finally:
        if loosened:
            fy.ABBREV.add("שית")
            fy.ABBREV.add("שת")
    seen: set[int] = set()
    out: list[int] = []
    for y in cands:
        if y not in seen:
            seen.add(y)
            out.append(y)
    return out


def left_ctx(text: str, pos: int, n: int = 40) -> str:
    return text[max(0, pos - n):pos]


def is_pub(ctx: str) -> bool:
    return bool(PUB_LEFT.search(ctx))


def is_bound(text: str) -> bool:
    return bool(BOUND_WORD.search(text))


def is_hedge(text: str) -> bool:
    return bool(HEDGE_WORD.search(text))


def extract_from_text(text: str, r: int) -> tuple[int, str, str, str] | None:
    """Return (year, source, confidence, quote) or None."""
    if not text:
        return None
    t = fy.norm(text)
    head = t[:420]
    hits: list[tuple[int, str, str, str, int]] = []

    def add(y: int, conf: str, src: str, quote: str, pos: int) -> None:
        hits.append((y, conf, src, quote.strip(" ,;:-[]"), pos))

    for m in MONTH_AT.finditer(head):
        after = head[m.end():]
        ym = YEAR_AFTER.match(after)
        if not ym:
            continue
        raw = ym.group(1)
        pos = m.start()
        quote = head[max(0, pos - 8): m.end() + ym.end()]
        ctx = left_ctx(head, pos) + " " + quote
        if is_pub(ctx) or is_bound(ctx):
            continue
        ys = years_from_token(raw, r)
        if len(ys) != 1:
            continue
        bracketed = bool(re.search(r"\[", head[max(0, pos - 16):pos]))
        conf = "משוער" if is_hedge(ctx) else "מדויק"
        src = "הערת המו״ל" if (bracketed or conf == "משוער") else "כותרת המכתב"
        add(ys[0], conf, src, quote, pos)

    if not any(h[4] < 1000 for h in hits):
        for m in YEAR_LPK.finditer(head[:240]):
            ctx = left_ctx(head, m.start()) + " " + m.group(0)
            if is_pub(ctx) or is_bound(ctx):
                continue
            ys = years_from_token(m.group(1), r)
            if len(ys) != 1:
                continue
            add(ys[0], "משוער" if is_hedge(ctx) else "מדויק", "כותרת המכתב", m.group(0), m.start())

    for m in BRACKET_DATE.finditer(head[:280]):
        inner = m.group(1)
        if is_pub(inner) or is_bound(inner):
            continue
        tokens = re.findall(r"(?:ה[\"']?)?(" + YEAR_FULL + r")", inner)
        years: list[int] = []
        for tok in tokens:
            ys = years_from_token(tok, r)
            if len(ys) == 1:
                years.append(ys[0])
        years = list(dict.fromkeys(years))
        if len(years) != 1:
            continue
        conf = "משוער" if (is_hedge(inner) or "?" in inner or re.search(SEASON, inner)) else "מדויק"
        add(years[0], conf, "הערת המו״ל", "[" + inner + "]", m.start())

    body = t[:5000]
    for m in NOTE_YEAR.finditer(body):
        raw = next((g for g in m.groups() if g), None)
        if not raw:
            continue
        ctx = left_ctx(body, m.start(), 28) + " " + m.group(0)
        if is_pub(ctx) or is_bound(ctx):
            continue
        ys = years_from_token(raw, r)
        if len(ys) != 1:
            continue
        conf = "משוער" if is_hedge(ctx) else "מדויק"
        add(ys[0], conf, "הערה בספר", m.group(0)[:80], 1000 + m.start())

    if not any(h[4] < 1000 for h in hits):
        cm = CIVIL.search(head[:220])
        if cm:
            g = [x for x in cm.groups() if x is not None]
            if len(g) == 3:
                day_s, mon_s, year_s = g
                month = ROMAN.get(mon_s.upper()) if mon_s.isalpha() else int(mon_s)
                year_g, day = int(year_s), int(day_s)
                if month and 1 <= month <= 12 and 1 <= day <= 31 and 1750 <= year_g <= 1995:
                    hy = civil_to_hebrew_year_safe(year_g, month, day)
                    if hy and fy.in_rebbe_span(hy, r):
                        add(hy, "מדויק", "תאריך לועזי בכותרת", cm.group(0), cm.start())

    if not hits:
        return None
    header = [h for h in hits if h[4] < 1000]
    use = header or hits
    years = {h[0] for h in use}
    if len(years) != 1:
        return None
    conf = "משוער" if any(h[1] == "משוער" for h in use) else "מדויק"
    pick = use[0]
    return pick[0], pick[2], conf, pick[3]


def civil_to_hebrew_year_safe(y: int, m: int, d: int) -> int | None:
    """Map a Gregorian date to a Hebrew year, skipping the Rosh Hashana window."""
    if m >= 10 and not (m == 10 and d <= 5):
        return y + 3761
    if m <= 8:
        return y + 3760
    return None


def load_git_js(path: str):
    raw = subprocess.check_output(GIT + ["show", f"origin/main:{path}"])
    text = raw.decode("utf-8")
    m = re.match(r'window\.__D\("([^"]+)",(.*)\);\s*$', text, re.S)
    if not m:
        raise ValueError("bad js " + path)
    return json.loads(m.group(2))


def list_text_chunks(slug: str) -> list[str]:
    out = subprocess.check_output(
        GIT + ["ls-tree", "--name-only", "origin/main", f"data/text/{slug}/"],
        text=True,
    )
    return sorted(p for p in out.splitlines() if re.search(r"/c\d+\.js$", p))


def iter_nodes(path: str):
    d = load_git_js(path)
    for rec in d.get("p") or []:
        if isinstance(rec, (list, tuple)) and len(rec) >= 2:
            notes = flatten_notes(rec[2] if len(rec) > 2 else None)
            body = strip_html(rec[1])
            text = (body + (" " + notes if notes else "")).strip()
            yield rec[0], text


def group_label(book_title: str, genre: str, rebbe_i: int) -> str:
    name = book_title or ""
    if "אגרות" in name or genre == "אגרת":
        names = [
            "הבעש״ט", "המגיד", "אדמו״ר הזקן", "אדמו״ר האמצעי",
            "הצמח צדק", "אדמו״ר המהר״ש", "אדמו״ר הרש״ב",
            "אדמו״ר הריי״צ", "הרבי",
        ]
        who = names[rebbe_i] if 0 <= rebbe_i < len(names) else ""
        return f"אגרות קודש — {who}".strip(" —")
    if "אור התורה" in name:
        return "אור התורה"
    if "ליקוטי תורה" in name or "לקוטי תורה" in name:
        return "ליקוטי תורה"
    if "תורה אור" in name:
        return "תורה אור"
    if "כתר שם טוב" in name:
        return "כתר שם טוב"
    if "תורת שלום" in name:
        return "שו״ת תורת שלום"
    if "היום יום" in name:
        return "היום יום"
    if "תורת מנחם" in name:
        return "תורת מנחם"
    if "רשימות" in name:
        return "רשימות"
    if genre == "מאמר":
        return "מאמרים — הערות"
    if genre == "שיחה":
        return "שיחות"
    return "אחר"


def extract_from_title(title: str, subtitle: str, r: int) -> tuple[int, str, str, str] | None:
    for label, text in (("כותרת", title or ""), ("תת-כותרת", subtitle or "")):
        if not text:
            continue
        got = extract_from_text(text, r)
        if got:
            y, src, conf, quote = got
            return y, label, conf, quote
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="write tree-u, tree-years, sources")
    ap.add_argument("--slugs", default="", help="comma-separated slug filter for debugging")
    args = ap.parse_args()

    T = fy.load_tree(ROOT)
    units = fy.load_units(ROOT, T)
    books = T["books"]
    genres = T.get("genres") or []

    needed: dict[int, dict] = {}
    title_fills: dict[int, tuple] = {}

    for i, u, k, p in units:
        if fy.parse_existing(u) is not None:
            continue
        b = u[0]
        r = books[b][0]
        genre = genres[u[1]] if u[1] < len(genres) else ""
        group = group_label(books[b][1], genre, r)
        got = extract_from_title(u[2] or "", u[3] or "", r)
        if got:
            title_fills[i] = got + (group,)
            continue
        key = u[8] if len(u) > 8 else ""
        if not (isinstance(key, str) and key.startswith("cl:")):
            continue
        try:
            clid = int(key.split(":", 1)[1])
        except ValueError:
            continue
        needed[clid] = {"i": i, "r": r, "group": group, "book": books[b][1]}

    print(f"undated needing text: {len(needed)}  title-already: {len(title_fills)}")

    index = load_git_js("data/text/index.js")
    slugs = [s["slug"] for s in index["series"]]
    if args.slugs:
        allow = {x.strip() for x in args.slugs.split(",") if x.strip()}
        slugs = [s for s in slugs if s in allow]

    text_map = load_git_js("data/text/map.js")

    def decode_ids(arr):
        if not arr or not isinstance(arr, list):
            return set()
        cur = arr[0] + arr[1]
        ids = {cur}
        for d in arr[2:]:
            cur += d
            ids.add(cur)
        return ids

    slug_needed: dict[str, set[int]] = {}
    assigned = set()
    for slug in slugs:
        arr = text_map.get(slug)
        if not arr:
            continue
        ids = decode_ids(arr) & needed.keys()
        if ids:
            slug_needed[slug] = ids
            assigned |= ids

    leftover = set(needed) - assigned
    if leftover:
        # Mixed numbering lives in already-selected slugs (e.g. igrot-rayatz).
        # Also open any remaining Igrot series. Do not stream unused maamar corpora.
        for slug in slugs:
            if slug.startswith("igrot-") and slug not in slug_needed:
                slug_needed[slug] = set()
        for slug in list(slug_needed):
            slug_needed[slug] |= leftover

    found: dict[int, tuple] = {}
    found_by_group: Counter[str] = Counter()
    conf_count: Counter[str] = Counter()
    still = set(needed)
    for slug in sorted(slug_needed, key=lambda s: -len(slug_needed[s])):
        if not still:
            break
        chunks = list_text_chunks(slug)
        if not chunks:
            continue
        slug_hits = 0
        for path in chunks:
            if not still:
                break
            for nid, text in iter_nodes(path):
                if nid not in still:
                    continue
                rec = needed[nid]
                got = extract_from_text(text, rec["r"])
                if not got:
                    continue
                y, src, conf, quote = got
                found[rec["i"]] = (y, src, conf, quote, rec["group"])
                found_by_group[rec["group"]] += 1
                conf_count[conf] += 1
                still.discard(nid)
                leftover.discard(nid)
                slug_hits += 1
        print(f"  {slug}: +{slug_hits}")

    for i, rec in title_fills.items():
        found[i] = rec
        conf_count[rec[2]] += 1
        found_by_group[rec[4]] += 1

    print("fills", len(found))
    print("confidence", dict(conf_count))
    print("by group:")
    for g, n in found_by_group.most_common():
        print(f"  {n:5} {g}")

    if not args.apply:
        shown = 0
        for i, (y, src, conf, quote, group) in found.items():
            if shown >= 12:
                break
            print(f" ex {i} {fy.format_year(y)} {conf} {src} [{group}] {quote}")
            shown += 1
        return

    filled: dict[int, tuple] = {}
    sources: dict[str, dict] = {}
    by_chunk_ids = {i: (u, k, p) for i, u, k, p in units}
    for i, (y, src, conf, quote, group) in found.items():
        u, k, p = by_chunk_ids[i]
        label = fy.format_year(y)
        while len(u) < 6:
            u.append("")
        u[5] = label
        filled[i] = (y, "note", label)
        sources[str(i)] = {
            "y": label,
            "c": conf,
            "s": src,
            "q": quote[:120],
            "g": group,
        }

    fy.write_chunks(ROOT, T, units, filled)
    payload = fy.rebuild_tree_years(ROOT, T, units, date.today().isoformat())
    version = fy.update_cache_version(ROOT)
    (ROOT / "data" / "tree-year-sources.json").write_text(
        json.dumps(sources, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    summary = {
        "built": date.today().isoformat(),
        "before_dated": 37260,
        "before_undated": 39070,
        "filled": len(filled),
        "after_dated": payload["dated"],
        "after_undated": payload["undated"],
        "confidence": dict(conf_count),
        "by_group": dict(found_by_group),
        "title_fills": len(title_fills),
        "text_fills": len(found) - len(title_fills),
        "version": version,
        "ymin": payload["ymin"],
        "ymax": payload["ymax"],
    }
    (ROOT / "data" / "tree-year-note-fills-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print("applied", len(filled), "dated", payload["dated"], "undated", payload["undated"], "ver", version)


if __name__ == "__main__":
    main()
