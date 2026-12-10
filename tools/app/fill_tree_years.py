#!/usr/bin/env python3
"""Fill tree unit years that can be recovered safely from titles, subtitles, or a yearly volume name.

Confidence written as מדויק only. Does not assign a year from a rebbe's lifespan,
from a reprint/publication date, or from ambiguous abbreviations (תו"א, השי"ת, …).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

VAL = {
    "א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9,
    "י": 10, "כ": 20, "ך": 20, "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50,
    "ס": 60, "ע": 70, "פ": 80, "ף": 80, "צ": 90, "ץ": 90,
    "ק": 100, "ר": 200, "ש": 300, "ת": 400,
}
HUNDREDS = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"]
TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"]
ONES = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"]

# Acronym-style years used in Chabad maamarim volumes (עת"ר = תר"ע, etc.)
ACRO_YEARS = {
    "עטרת": 5679, "עזרת": 5677, "פרת": 5680,
    "עתר": 5670, "העתר": 5670, "אעתר": 5671, "עתרו": 5676,
}

# Tokens that look like years but are book/title abbreviations or the Divine name.
ABBREV = {
    "תוא", "תא", "תהא", "אגהת", "תח", "תז", "תת", "תזומ", "תחמ", "מלת", "כתי",
    "אמת", "אחת", "פתח", "אדרת", "תולח", "עתב", "תחהמ", "לקות", "לקוש", "תוח",
    "שוע", "שות", "אגהק", "סהמ", "סהש", "התס", "אוהת", "אגות", "אחות",
    "שית",  # ambiguous: השי"ת (Hashem) vs ה'שי"ת (5710)
    "שת",
}

# Lifespan/nesius spans used on the timeline; a year after death is treated as a reprint.
REBBE_SPAN = [
    (5458, 5520), (5460, 5533), (5505, 5573), (5534, 5588), (5549, 5626),
    (5594, 5643), (5621, 5680), (5640, 5710), (5662, 5754),
]

GER_RE = re.compile(
    r'(?:(?<=[^א-ת])|^)(ה[\'"]?)?(ת[א-ת]{0,4})["\']([א-ת])(?=[^א-ת]|$)',
)
HE_PREFIX_RE = re.compile(
    r'(?:(?<=[^א-ת])|^)ה[\'"](ת[א-ת]{2,5})(?=[^א-ת]|$)',
)
ACRO_RE = re.compile(
    r'(?:(?<=[^א-ת])|^)(ה)?([א-ש][א-ת]{1,4})["\']([א-ת])(?=[^א-ת]|$)',
)
PUB_RE = re.compile(r"(דפוס|היברובוקס|נדפס|מהדורת|ניו יורק|n\.y\.|ny)", re.I)


def norm(s: str) -> str:
    if not s:
        return ""
    t = s.replace("״", '"').replace("’’", '"').replace("''", '"').replace("“", '"').replace("”", '"')
    t = t.replace("׳", "'").replace("`", "'").replace("’", "'")
    t = t.replace("־", "-").replace("–", "-").replace("—", "-")
    return t


def letters_only(tok: str) -> str:
    return "".join(ch for ch in tok if ch in VAL)


def gematria(letters: str) -> int | None:
    s = letters
    n = 0
    if s.endswith("טו"):
        n += 15
        s = s[:-2]
    elif s.endswith("טז"):
        n += 16
        s = s[:-2]
    for ch in s:
        if ch not in VAL:
            return None
        n += VAL[ch]
    return n


def year_from_letters(letters: str, lo: int = 5492, hi: int = 5756) -> int | None:
    n = gematria(letters)
    if n is None or n <= 0:
        return None
    year = 5000 + n if n < 1000 else n
    if lo <= year <= hi:
        return year
    return None


def format_year(year: int) -> str:
    """Canonical Hebrew year with gershayim, like תשנ\"א."""
    n = year - 5000 if year >= 5000 else year
    if not 0 < n < 1000:
        return str(year)
    h, n = divmod(n, 100)
    t, o = divmod(n, 10)
    if t == 1 and o == 5:
        body = HUNDREDS[h] + "טו"
    elif t == 1 and o == 6:
        body = HUNDREDS[h] + "טז"
    else:
        body = HUNDREDS[h] + TENS[t] + ONES[o]
    if len(body) >= 2:
        return body[:-1] + '"' + body[-1]
    return body + "'"


def extract_years(text: str, lo: int = 5492, hi: int = 5756) -> list[tuple[int, str, str]]:
    """Return unique years found in text as (year, raw, kind), first occurrence kept."""
    if not text:
        return []
    t = norm(text)
    found: list[tuple[int, str, str, tuple[int, int]]] = []

    def skip_abbrev(raw: str) -> bool:
        compact = letters_only(norm(raw))
        return compact in ABBREV

    for m in GER_RE.finditer(t):
        letters = m.group(2) + m.group(3)
        y = year_from_letters(letters, lo, hi)
        if y and not skip_abbrev(m.group(0)):
            found.append((y, m.group(0), "ger", m.span()))
    occupied = [span for *_, span in found]
    for m in HE_PREFIX_RE.finditer(t):
        span = m.span()
        if any(not (span[1] <= a or span[0] >= b) for a, b in occupied):
            continue  # already captured as gershayim form, e.g. ה'תשנ"ב
        y = year_from_letters(m.group(1), lo, hi)
        if y and not skip_abbrev(m.group(0)):
            found.append((y, m.group(0), "he", span))
    for m in ACRO_RE.finditer(t):
        compact = letters_only((m.group(1) or "") + m.group(2) + m.group(3))
        y = ACRO_YEARS.get(compact)
        if y and not skip_abbrev(m.group(0)):
            found.append((y, m.group(0), "acro", m.span()))

    seen: set[int] = set()
    out: list[tuple[int, str, str]] = []
    for y, raw, kind, _ in found:
        if y not in seen:
            seen.add(y)
            out.append((y, raw, kind))
    return out


def unique_year(text: str) -> int | None:
    ys = extract_years(text)
    return ys[0][0] if len(ys) == 1 else None


def in_rebbe_span(year: int, r: int) -> bool:
    if r is None or r < 0 or r >= len(REBBE_SPAN):
        return False
    a, b = REBBE_SPAN[r]
    return (a - 1) <= year <= (b + 1)


def main_title(name: str) -> str:
    """Strip reprint/publication parentheses and phrases, keep the work title."""
    t = name or ""
    t = re.split(r"[\(（]", t, maxsplit=1)[0]
    t = PUB_RE.split(t, 1)[0]
    return t.strip(" -–,;")


def book_year(name: str) -> int | None:
    return unique_year(main_title(name))


def load_tree(root: Path) -> dict:
    text = (root / "data" / "tree.js").read_text(encoding="utf-8")
    return json.loads(re.match(r'window\.__D\("tree",(.*)\);\s*$', text, re.S).group(1))


def load_units(root: Path, T: dict) -> list[tuple[int, list, int, Path]]:
    parts = T["parts"]
    out = []
    files = sorted((root / "data").glob("tree-u*.js"), key=lambda p: int(re.search(r"tree-u(\d+)", p.name).group(1)))
    for p in files:
        k = int(re.search(r"tree-u(\d+)", p.name).group(1))
        chunk = json.loads(re.match(r'window\.__D\("tree-u\d+",(.*)\);\s*$', p.read_text(encoding="utf-8"), re.S).group(1))
        s = chunk.get("s", parts[k][0])
        for j, u in enumerate(chunk["u"]):
            out.append((s + j, u, k, p))
    return out


def parse_existing(u) -> int | None:
    if len(u) <= 5 or u[5] in (None, "", 0):
        return None
    return unique_year(str(u[5])) or (extract_years(str(u[5]))[0][0] if extract_years(str(u[5])) else None)


def choose_fill(u, books) -> tuple[int, str, str] | None:
    """Return (year, method, hebrew) or None.

    Title, then subtitle, then yearly volume name. If two sources disagree, skip.
    """
    b = u[0]
    bk = books[b]
    r = bk[0]
    title_y = unique_year(u[2] or "")
    sub_y = unique_year(u[3] or "")
    vol_y = book_year(bk[1])
    sources = [(title_y, "title"), (sub_y, "subtitle"), (vol_y, "book")]
    present = [(y, how) for y, how in sources if y and in_rebbe_span(y, r)]
    if not present:
        return None
    years = {y for y, _ in present}
    if len(years) > 1:
        return None  # conflicting dates, leave empty
    y, how = present[0]
    return y, how, format_year(y)


def rebuild_tree_years(root: Path, T: dict, units, today: str) -> dict:
    books = T["books"]
    rows_map: dict[int, list[int]] = {}
    ids: dict[str, list[int]] = defaultdict(list)
    dated = undated = 0
    for i, u, k, p in units:
        y = parse_existing(u)
        if y is None:
            undated += 1
            continue
        dated += 1
        r = books[u[0]][0]
        rec = rows_map.setdefault(y, [0] * 9)
        if 0 <= r < 9:
            rec[r] += 1
        ids[str(y)].append(i)
    if not rows_map:
        raise SystemExit("no dated units")
    ymin, ymax = min(rows_map), max(rows_map)
    rows = [[y, *rows_map[y]] for y in sorted(rows_map)]
    payload = {
        "built": today,
        "ymin": ymin,
        "ymax": ymax,
        "dated": dated,
        "undated": undated,
        "rows": rows,
        "ids": {k: ids[k] for k in sorted(ids, key=int)},
    }
    path = root / "data" / "tree-years.js"
    path.write_text(
        "window.__D(" + json.dumps("tree-years") + "," + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ");\n",
        encoding="utf-8",
    )
    return payload


def update_cache_version(root: Path) -> str:
    data = root / "data"
    tree_files = sorted(data.glob("tree*.js")) + [data / "book-catalog.js"]
    tree_hash = hashlib.sha256()
    for tree_file in tree_files:
        tree_hash.update(tree_file.name.encode("utf-8") + b"\0" + tree_file.read_bytes())
    value = tree_hash.hexdigest()[:16]
    page_path = root / "index.html"
    page = page_path.read_text(encoding="utf-8")
    page, n = re.subn(
        r'(<meta name="chavruta-tree-version" content=")[^"]*(">)',
        r"\g<1>" + value + r"\2",
        page,
        count=1,
    )
    if n != 1:
        raise SystemExit("could not stamp chavruta-tree-version")
    page_path.write_text(page, encoding="utf-8")
    return value


def write_chunks(root: Path, T: dict, units, filled: dict[int, tuple]):
    """Rewrite only the chunks that changed."""
    by_chunk: dict[int, list] = defaultdict(list)
    for i, u, k, p in units:
        by_chunk[k].append((i, u, p))
    for k, items in by_chunk.items():
        if not any(i in filled for i, u, p in items):
            continue
        p = items[0][2]
        start = T["parts"][k][0]
        payload = {"s": start, "u": [u for i, u, _ in items]}
        # Keep original key order if the file had no s (tree-u33) — add s to match other chunks.
        text = "window.__D(" + json.dumps(f"tree-u{k}") + "," + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ");\n"
        p.write_text(text, encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=Path("."))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    root = args.root.resolve()
    T = load_tree(root)
    books = T["books"]
    units = load_units(root, T)
    existing = 0
    unparsed = 0
    fills = []
    method = Counter()
    by_r = Counter()
    for i, u, k, p in units:
        if parse_existing(u) is not None:
            existing += 1
            continue
        if len(u) > 5 and u[5] not in (None, "", 0):
            unparsed += 1
            continue  # leave ambiguous existing field alone
        got = choose_fill(u, books)
        if not got:
            continue
        y, how, heb = got
        fills.append((i, u, k, p, y, how, heb, u[0]))
        method[how] += 1
        by_r[books[u[0]][0]] += 1

    print("units", len(units))
    print("already_dated", existing, "unparsed_existing_field", unparsed)
    print("fills", len(fills), dict(method))
    print("after_dated", existing + len(fills), "after_undated", len(units) - existing - len(fills) - unparsed)
    # unparsed existing stay undated for the axis unless we later parse them as acronym years
    # (those are already in the field; parse_existing will count them after ACRO is applied)
    print("by_rebbe", {int(r): n for r, n in by_r.items()})
    if not args.apply:
        return
    filled = {}
    for i, u, k, p, y, how, heb, b in fills:
        if len(u) < 10:
            u.extend([""] * (10 - len(u)))
        u[5] = heb
        filled[i] = (y, how, heb, b)
    write_chunks(root, T, units, filled)
    # reload? units already mutated in place
    payload = rebuild_tree_years(root, T, units, date.today().isoformat())
    ver = update_cache_version(root)
    audit = {
        "built": payload["built"],
        "before_dated": existing,
        "filled": len(fills),
        "after_dated": payload["dated"],
        "after_undated": payload["undated"],
        "methods": dict(method),
        "version": ver,
        "confidence": "מדויק",
        "items": [
            {"id": i, "book": int(b), "year": y, "label": heb, "method": how}
            for i, u, k, p, y, how, heb, b in fills
        ],
    }
    summary = {k: v for k, v in audit.items() if k != "items"}
    summary["n_items"] = len(fills)
    (root / "data" / "tree-year-fills-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print("wrote tree-years dated", payload["dated"], "undated", payload["undated"], "version", ver)


if __name__ == "__main__":
    main()
