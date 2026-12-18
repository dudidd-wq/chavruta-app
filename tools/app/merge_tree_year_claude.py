#!/usr/bin/env python3
"""Merge verified Claude (Sonnet) dating results into the tree year data (same rules as PR #293).

Input: all.jsonl from the Claude run of 17.12.2026 (worker status verified).
Never overwrites a unit that already has a year. Year parsed with the PR #293
parser (parse_year_token) and checked against the Admor span. Ambiguous printed
forms (scrambled year letters the model "corrected") go to review, not filled.
"""
from __future__ import annotations
import argparse, importlib.util, json
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_TAG = "claude-sonnet-5-5-20261217"
AMBIGUOUS = {33068, 34168, 34272, 40999}  # printed תיש"א / תשג"ה read as תשי"א / תש"ג

spec = importlib.util.spec_from_file_location("m293", Path(__file__).with_name("merge_tree_year_openai.py"))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
fy = m.fy

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jsonl", type=Path, required=True)
    ap.add_argument("--review-out", type=Path)
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()
    T = fy.load_tree(ROOT); units = fy.load_units(ROOT, T)
    books = T["books"]; genres = T.get("genres") or []
    by_id = {i: (u, k, p) for i, u, k, p in units}
    dated0 = sum(1 for i, u, k, p in units if fy.parse_existing(u) is not None)
    rows = [json.loads(l) for l in a.jsonl.read_text(encoding="utf-8").splitlines() if l.strip()]
    st = Counter(r["status"] for r in rows)
    filled, sources_new = {}, {}
    review = []
    skip = Counter(); by_group = Counter(); conf_count = Counter(); by_rebbe = Counter()
    names = ["הבעש״ט", "המגיד", "אדמו״ר הזקן", "אדמו״ר האמצעי", "הצמח צדק", "אדמו״ר המהר״ש", "אדמו״ר הרש״ב", "אדמו״ר הריי״צ", "הרבי"]
    for r in rows:
        i = r["unit_id"]
        if r["status"] == "needs_review":
            review.append(dict(unit_id=i, book=r["book"], hebrew_year=r["hebrew_year"], quote=r.get("evidence_quote"), why=r.get("detail")))
            continue
        if r["status"] != "verified":
            continue
        u = by_id[i][0]
        if fy.parse_existing(u) is not None:
            skip["existing"] += 1; continue
        if i in AMBIGUOUS:
            review.append(dict(unit_id=i, book=r["book"], hebrew_year=r["hebrew_year"], quote=r.get("evidence_quote"), why="ambiguous printed form")); continue
        rebbe = books[u[0]][0]
        y = m.parse_year_token(r["hebrew_year"], rebbe)
        if y is not None and fy.parse_existing(["", "", "", "", "", fy.format_year(y)]) != y:
            y = None
        if y is None:
            skip["unparsed_or_span"] += 1
            review.append(dict(unit_id=i, book=r["book"], hebrew_year=r["hebrew_year"], quote=r.get("evidence_quote"), why="unparsed or out of span")); continue
        if r.get("year_num") not in (None, y):
            skip["worker_year_mismatch"] += 1
            review.append(dict(unit_id=i, book=r["book"], hebrew_year=r["hebrew_year"], quote=r.get("evidence_quote"), why="year mismatch")); continue
        genre = genres[u[1]] if u[1] < len(genres) else ""
        group = m.group_label(books[u[0]][1], genre, rebbe)
        conf = "משוער" if r.get("precision") == "estimated" else "מדויק"
        label = fy.format_year(y)
        filled[i] = (y, "claude", label)
        sources_new[str(i)] = {"y": label, "c": conf, "s": SOURCE_TAG, "q": fy.norm(r.get("evidence_quote") or "")[:120], "g": group}
        by_group[group] += 1; conf_count[conf] += 1
        by_rebbe[names[rebbe] if 0 <= rebbe < len(names) else str(rebbe)] += 1
    print("input", len(rows), dict(st))
    print("fill", len(filled), "skipped", dict(skip), "review", len(review), dict(conf_count))
    print("by group", by_group.most_common()); print("by rebbe", by_rebbe.most_common())
    if a.review_out:
        a.review_out.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in review), encoding="utf-8")
    if not a.apply:
        return
    for i, (y, how, label) in filled.items():
        u = by_id[i][0]
        while len(u) < 6: u.append("")
        u[5] = label
    src_path = ROOT / "data" / "tree-year-sources.json"
    sources = json.loads(src_path.read_text(encoding="utf-8"))
    overlap = [k for k in sources_new if k in sources]
    if overlap: raise SystemExit(f"sources already has {len(overlap)} ids")
    sources.update(sources_new)
    fy.write_chunks(ROOT, T, units, filled)
    payload = fy.rebuild_tree_years(ROOT, T, units, date.today().isoformat())
    version = fy.update_cache_version(ROOT)
    src_path.write_text(json.dumps(sources, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    summary = {"built": date.today().isoformat(), "source": SOURCE_TAG, "input_rows": len(rows), "input_status": dict(st),
               "before_dated": dated0, "before_undated": len(units) - dated0, "filled": len(filled),
               "skipped": dict(skip), "sent_to_review": len(review), "after_dated": payload["dated"],
               "after_undated": payload["undated"], "nunits": len(units), "confidence": dict(conf_count),
               "by_group": dict(by_group), "by_rebbe": dict(by_rebbe), "version": version, "sources_total": len(sources)}
    (ROOT / "data" / "tree-year-claude-fills-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("applied", len(filled), "dated", payload["dated"], "undated", payload["undated"], "ver", version)

if __name__ == "__main__":
    main()
