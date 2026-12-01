#!/usr/bin/env python3
"""Merge verified OpenAI batch dates into the tree year data (PR #280 pipeline).

Reads dated_verified.jsonl only. Does not overwrite a unit that already has a
year on main. Records source/confidence/quote in data/tree-year-sources.json
using the existing compact schema {y,c,s,q,g}.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_JSONL = Path("/workspace/openai-pilots-20261201/dating-undated/full/dated_verified.jsonl")
SOURCE_TAG = "openai-gpt-5.4-batch-20261201"

spec = importlib.util.spec_from_file_location(
    "fill_tree_years", Path(__file__).with_name("fill_tree_years.py")
)
fy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fy)


def group_label(book_title: str, genre: str, rebbe_i: int) -> str:
    raw = book_title or ""
    name = fy.main_title(raw)
    if "אגרות" in name or "אגרות" in raw or genre == "אגרת":
        names = [
            "הבעש״ט", "המגיד", "אדמו״ר הזקן", "אדמו״ר האמצעי",
            "הצמח צדק", "אדמו״ר המהר״ש", "אדמו״ר הרש״ב",
            "אדמו״ר הריי״צ", "הרבי",
        ]
        who = names[rebbe_i] if 0 <= rebbe_i < len(names) else ""
        return f"אגרות קודש — {who}".strip(" —")
    if "אור התורה" in name or "אור התורה" in raw:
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
    if "ספר השיחות" in name:
        return "ספר השיחות"
    # Yearly sichos volumes titled by the year, e.g. תשנ"ב *, תש"נ א, תשמ"ח א.
    ys = fy.extract_years(name)
    if ys and 5708 <= ys[0][0] <= 5754 and "מאמר" not in name.lower() and len(name) <= 24:
        return "ספר השיחות"
    if "מאמרים מלוקטים" in name or "מאמרי" in name or "ספר המאמרים" in name:
        return "מאמרים"
    if genre == "מאמר":
        return "מאמרים — הערות"
    if genre == "שיחה":
        return "שיחות"
    return name or "אחר"


def parse_year_token(hy: str, r: int) -> int | None:
    """Parse a dedicated year field; wider than title extraction, still span-checked."""
    t = fy.norm(hy or "").strip()
    if not t:
        return None
    compact = fy.letters_only(t)

    if compact in ("שית", "השית") or re.fullmatch(r"ה?['\"]?שי['\"]ת", t):
        y = 5710
        return y if fy.in_rebbe_span(y, r) else None

    loosened = False
    if "שית" in fy.ABBREV:
        fy.ABBREV.discard("שית")
        fy.ABBREV.discard("שת")
        loosened = True
    try:
        ys = fy.extract_years(t, lo=5450, hi=5760)
    finally:
        if loosened:
            fy.ABBREV.add("שית")
            fy.ABBREV.add("שת")
    years = {y for y, _, _ in ys}
    if len(years) == 1:
        y = next(iter(years))
        return y if fy.in_rebbe_span(y, r) else None

    # Implied leading ת: רפ"ב → תרפ"ב
    m = re.fullmatch(r"ה?['\"]?([קשר][א-ת]{0,3}['\"][א-ת])", t)
    if m:
        ys = fy.extract_years("ת" + m.group(1), lo=5450, hi=5760)
        years = {y for y, _, _ in ys}
        if len(years) == 1:
            y = next(iter(years))
            return y if fy.in_rebbe_span(y, r) else None

    # Two-letter shorthand unique in this rebbe's span
    m = re.fullmatch(r"ה?['\"]?([יכלמנסעפצ]['\"][א-ט]|ת['\"]ש)", t)
    if m:
        n = fy.gematria(fy.letters_only(m.group(1)))
        if n and 1 <= n <= 200:
            cands = [base + n for base in (5500, 5600, 5700) if fy.in_rebbe_span(base + n, r)]
            if len(cands) == 1:
                return cands[0]

    # Entire token is a year without gershayim, e.g. תשנב → תשנ"ב
    if compact.startswith("ת") and 3 <= len(compact) <= 6:
        y = fy.year_from_letters(compact, lo=5450, hi=5760)
        if y and fy.in_rebbe_span(y, r):
            return y
        if len(compact) >= 4 and compact[-2] == "י":
            y = fy.year_from_letters(compact[:-2] + compact[-1], lo=5450, hi=5760)
            if y and fy.in_rebbe_span(y, r):
                return y
    return None


def load_verified(path: Path) -> list[dict]:
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        if r.get("status") != "verified":
            continue
        if not r.get("hebrew_year") or r.get("hebrew_year") == "null":
            continue
        rows.append(r)
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--jsonl", type=Path, default=DEFAULT_JSONL)
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    T = fy.load_tree(ROOT)
    units = fy.load_units(ROOT, T)
    books = T["books"]
    genres = T.get("genres") or []
    by_id = {i: (u, k, p) for i, u, k, p in units}

    dated0 = sum(1 for i, u, k, p in units if fy.parse_existing(u) is not None)
    undated0 = len(units) - dated0

    rows = load_verified(args.jsonl)
    filled: dict[int, tuple] = {}
    sources_new: dict[str, dict] = {}
    skipped_existing = 0
    skipped_unparsed = 0
    skipped_span = 0
    skipped_missing = 0
    by_group: Counter[str] = Counter()
    by_book: Counter[str] = Counter()
    conf_count: Counter[str] = Counter()
    skip_notes: list[str] = []

    for r in rows:
        i = r["unit_id"]
        if i not in by_id:
            skipped_missing += 1
            skip_notes.append(f"missing {i}")
            continue
        u, k, p = by_id[i]
        existing = fy.parse_existing(u)
        if existing is not None:
            skipped_existing += 1
            continue
        rebbe = books[u[0]][0]
        year = parse_year_token(r["hebrew_year"], rebbe)
        if year is not None:
            back = fy.parse_existing(["","","","","", fy.format_year(year)])
            if back != year:
                year = None
        if year is None:
            # Distinguish span vs unparsed
            t = fy.norm(r["hebrew_year"])
            ys = fy.extract_years(t, lo=5400, hi=5800) or fy.extract_years("ת" + t, lo=5400, hi=5800)
            raw_years = {y for y, _, _ in ys}
            if raw_years and all(not fy.in_rebbe_span(y, rebbe) for y in raw_years):
                skipped_span += 1
                skip_notes.append(f"span {i} {r['hebrew_year']} book={books[u[0]][1][:40]}")
            else:
                skipped_unparsed += 1
                skip_notes.append(f"unparsed {i} {r['hebrew_year']} book={books[u[0]][1][:40]}")
            continue
        genre = genres[u[1]] if u[1] < len(genres) else ""
        group = group_label(books[u[0]][1], genre, rebbe)
        conf = "משוער" if r.get("precision") == "estimated" else "מדויק"
        label = fy.format_year(year)
        quote = fy.norm(r.get("evidence_quote") or "")[:120]
        filled[i] = (year, "openai", label)
        sources_new[str(i)] = {
            "y": label,
            "c": conf,
            "s": SOURCE_TAG,
            "q": quote,
            "g": group,
        }
        by_group[group] += 1
        by_book[books[u[0]][1]] += 1
        conf_count[conf] += 1

    print(f"verified input {len(rows)}")
    print(f"would fill {len(filled)}  already-dated skipped {skipped_existing}")
    print(f"unparsed skipped {skipped_unparsed}  out-of-span skipped {skipped_span}  missing {skipped_missing}")
    print("confidence", dict(conf_count))
    print("by group:")
    for g, n in by_group.most_common():
        print(f"  {n:5} {g}")
    print("top books:")
    for b, n in by_book.most_common(12):
        print(f"  {n:5} {b}")

    if not args.apply:
        for i in list(filled)[:8]:
            u = by_id[i][0]
            rec = sources_new[str(i)]
            print(f" ex {i} {rec['y']} {rec['c']} [{rec['g']}] title={(u[2] or '')[:50]} q={rec['q'][:60]}")
        print("skip notes (first 12):")
        for s in skip_notes[:12]:
            print(" ", s)
        return

    # mutate units
    for i, (year, how, label) in filled.items():
        u, k, p = by_id[i]
        while len(u) < 6:
            u.append("")
        u[5] = label

    src_path = ROOT / "data" / "tree-year-sources.json"
    if src_path.exists():
        sources = json.loads(src_path.read_text(encoding="utf-8"))
        if not isinstance(sources, dict):
            raise SystemExit("tree-year-sources.json is not an object")
    else:
        sources = {}
    overlap = [k for k in sources_new if k in sources]
    if overlap:
        raise SystemExit(f"sources already has {len(overlap)} of the new ids, e.g. {overlap[:5]}")
    sources.update(sources_new)

    fy.write_chunks(ROOT, T, units, filled)
    payload = fy.rebuild_tree_years(ROOT, T, units, date.today().isoformat())
    version = fy.update_cache_version(ROOT)
    src_path.write_text(
        json.dumps(sources, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    summary = {
        "built": date.today().isoformat(),
        "source": SOURCE_TAG,
        "input_verified": len(rows),
        "before_dated": dated0,
        "before_undated": undated0,
        "filled": len(filled),
        "skipped_existing": skipped_existing,
        "skipped_unparsed": skipped_unparsed,
        "skipped_span": skipped_span,
        "skipped_missing": skipped_missing,
        "after_dated": payload["dated"],
        "after_undated": payload["undated"],
        "nunits": len(units),
        "confidence": dict(conf_count),
        "by_group": dict(by_group),
        "by_book": dict(by_book.most_common()),
        "version": version,
        "ymin": payload["ymin"],
        "ymax": payload["ymax"],
        "sources_total": len(sources),
    }
    (ROOT / "data" / "tree-year-openai-fills-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        "applied", len(filled),
        "dated", payload["dated"],
        "undated", payload["undated"],
        "ver", version,
        "ymin", payload["ymin"],
        "ymax", payload["ymax"],
        "sources", len(sources),
    )


if __name__ == "__main__":
    main()
