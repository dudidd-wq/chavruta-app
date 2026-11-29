#!/usr/bin/env python3
"""מקור אמת אחד לספירות התוכן באתר חברותא.

המספרים נגזרים מקובצי הנתונים שנבנים לאתר (עץ, קטלוג, ספרייה, core)
ונכתבים אל data/content-counts.js. כל המדורים אמורים להציג את אותם
מספרים לאותה הגדרה, ו-core.site.tree / core.site.sources / catalog.nseries
מתעדכנים מאותו מקור כדי שלא יישארו מאחור אחרי פרסום עץ בלי בניית core מלאה.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path

DEFINITIONS = {
    "tree_units": "יחידות מקוטלגות בעץ הידע (מאמרים, שיחות, אגרות, רשימות והתוועדויות). זה המספר בשער («עץ וזמן») ובעמוד עץ הידע.",
    "tree_series": "סדרות ספרים בעץ הידע. שונה מ«סדרות בספרייה», שהן רק סדרות עם טקסט מלא לקריאה.",
    "tree_books": "רשומות ספרים/כרכים ברשימת העץ.",
    "tree_rebbeim": "דורות ומחברים בעץ, כולל קבלה.",
    "tree_built": "תאריך בניית נתוני העץ (YYYY-MM-DD).",
    "library_series": "סדרות עם טקסט מלא לקריאה בספרייה (data/text/index.js). זה המספר בכרטיס הספרייה בשער ובעמוד הספרייה.",
    "library_pages": "סך העמודים לקריאה בספרייה.",
    "biurim": "ביאורים ושרשראות שפורסמו (מסמכי core.docs ש-kind שלהם אינו dorot). זה המספר בכרטיס הביאורים ובשערי הלימוד.",
    "source_items": "פריטי מקור בטבלת «מקורות» (core.nodes) — הפרשיות שיש להן ביאורים באתר.",
    "mapped_sources": "מספר שורות המיפוי בעץ לפי פרשה (tree.pcount), כפי שמוצג בכרטיס פרשת השבוע ובעמודי הפרשה. בראשית אינה כלולה כאן כי פריטיה חיים ב-core.nodes.",
    "mapped_sources_total": "סך שורות המיפוי בכל הפרשיות שב-tree.pcount.",
    "topics": "ערכים במפתח העניינים.",
    "parshiyot": "פרשיות בלוח האתר.",
}

CHUNK_RE = re.compile(r'window\.__D\("([^"]+)",\s*(.*)\);\s*\Z', re.S)


def js_chunk(name: str, obj: object) -> str:
    payload = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return f"window.__D({json.dumps(name)},{payload});\n"


def read_chunk(path: Path, name: str | None = None) -> object:
    text = path.read_text(encoding="utf-8")
    match = CHUNK_RE.fullmatch(text)
    if not match:
        raise ValueError(f"not a data chunk: {path}")
    got, payload = match.group(1), match.group(2)
    if name and got != name:
        raise ValueError(f"{path} is chunk {got!r}, expected {name!r}")
    return json.loads(payload)


def _replace_json_member(text: str, key: str, value: object) -> str:
    """Replace a top-level JSON member \"key\":... inside a JS chunk, leaving the rest untouched."""
    token = f'"{key}":'
    idx = text.find(token)
    if idx < 0:
        raise ValueError(f"member {key!r} not found")
    start = idx + len(token)
    dec = json.JSONDecoder()
    dec.raw_decode(text, start)
    # raw_decode returns (obj, end) where end is the index after the value
    _, end = dec.raw_decode(text, start)
    new = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return text[:start] + new + text[end:]


def compute_content_counts(data_dir: Path) -> dict:
    data_dir = Path(data_dir)
    tree = read_chunk(data_dir / "tree.js", "tree")
    core = read_chunk(data_dir / "core.js", "core")
    catalog = read_chunk(data_dir / "book-catalog.js", "book-catalog") if (data_dir / "book-catalog.js").exists() else {}
    library = {}
    index_path = data_dir / "text" / "index.js"
    if index_path.exists():
        library = read_chunk(index_path)
    topics = {}
    if (data_dir / "topics.js").exists():
        topics = read_chunk(data_dir / "topics.js", "topics")

    series = tree.get("series") or []
    books = tree.get("books") or []
    rebbeim = tree.get("rebbeim") or []
    pcount = dict(tree.get("pcount") or {})
    docs = core.get("docs") or []
    nodes = core.get("nodes") or []
    lib_series = library.get("series") or []
    return {
        "built": date.today().isoformat(),
        "definitions": DEFINITIONS,
        "tree_units": tree["nunits"],
        "tree_series": len(series),
        "tree_books": len(books),
        "tree_rebbeim": len(rebbeim),
        "tree_built": tree.get("built") or "",
        "library_series": len(lib_series),
        "library_pages": sum(s.get("pages") or 0 for s in lib_series),
        "biurim": len({d["id"] for d in docs if d.get("kind") != "dorot"}),
        "source_items": len(nodes),
        "mapped_sources": pcount,
        "mapped_sources_total": sum(pcount.values()),
        "topics": len(topics.get("terms") or []),
        "parshiyot": len(core.get("parshiyot") or []),
        "catalog_nunits": catalog.get("nunits"),
        "catalog_nseries": catalog.get("nseries"),
        "catalog_nbooks": catalog.get("nbooks"),
    }


def collect_mismatches(data_dir: Path, counts: dict | None = None) -> list[str]:
    """Compare the shared counts, core.site, the catalog headers, and the live data files."""
    data_dir = Path(data_dir)
    counts = counts or compute_content_counts(data_dir)
    tree = read_chunk(data_dir / "tree.js", "tree")
    core = read_chunk(data_dir / "core.js", "core")
    errors: list[str] = []

    def eq(label: str, got, expected) -> None:
        if got != expected:
            errors.append(f"{label}: {got!r} != {expected!r}")

    eq("tree.nunits", tree.get("nunits"), counts["tree_units"])
    eq("len(tree.series)", len(tree.get("series") or []), counts["tree_series"])
    eq("len(tree.books)", len(tree.get("books") or []), counts["tree_books"])
    eq("len(tree.rebbeim)", len(tree.get("rebbeim") or []), counts["tree_rebbeim"])
    eq("tree.pcount", dict(tree.get("pcount") or {}), counts["mapped_sources"])

    site = (core.get("site") or {})
    site_tree = site.get("tree") or {}
    eq("core.site.tree.units", site_tree.get("units"), counts["tree_units"])
    eq("core.site.tree.series", site_tree.get("series"), counts["tree_series"])
    eq("core.site.tree.rebbeim", site_tree.get("rebbeim"), counts["tree_rebbeim"])
    eq("core.site.tree.built", site_tree.get("built"), counts["tree_built"])
    eq("core.site.sources", dict(site.get("sources") or {}), counts["mapped_sources"])

    if (data_dir / "book-catalog.js").exists():
        catalog = read_chunk(data_dir / "book-catalog.js", "book-catalog")
        eq("book-catalog.nunits", catalog.get("nunits"), counts["tree_units"])
        eq("book-catalog.nseries", catalog.get("nseries"), counts["tree_series"])
        eq("book-catalog.nbooks", catalog.get("nbooks"), counts["tree_books"])

    if (data_dir / "text" / "index.js").exists():
        library = read_chunk(data_dir / "text" / "index.js")
        series = library.get("series") or []
        eq("text/index series", len(series), counts["library_series"])
        eq("text/index pages", sum(s.get("pages") or 0 for s in series), counts["library_pages"])

    docs = core.get("docs") or []
    eq("biurim", len({d["id"] for d in docs if d.get("kind") != "dorot"}), counts["biurim"])
    eq("source_items", len(core.get("nodes") or []), counts["source_items"])
    eq("parshiyot", len(core.get("parshiyot") or []), counts["parshiyot"])

    written = data_dir / "content-counts.js"
    if written.exists():
        saved = read_chunk(written, "content-counts")
        for key in (
            "tree_units", "tree_series", "tree_books", "tree_rebbeim", "tree_built",
            "library_series", "library_pages", "biurim", "source_items",
            "mapped_sources", "mapped_sources_total", "topics", "parshiyot",
        ):
            eq(f"content-counts.{key}", saved.get(key), counts.get(key))
    else:
        errors.append("content-counts.js is missing")
    return errors


def write_content_counts(data_dir: Path, counts: dict | None = None) -> dict:
    data_dir = Path(data_dir)
    counts = counts or compute_content_counts(data_dir)
    public = {k: v for k, v in counts.items() if not k.startswith("catalog_")}
    (data_dir / "content-counts.js").write_text(js_chunk("content-counts", public), encoding="utf-8")
    return counts


def patch_core_site(data_dir: Path, counts: dict | None = None) -> bool:
    """Refresh the baked site.tree and site.sources inside core.js without rewriting the rest of the file."""
    data_dir = Path(data_dir)
    counts = counts or compute_content_counts(data_dir)
    path = data_dir / "core.js"
    text = path.read_text(encoding="utf-8")
    site_idx = text.find('"site":')
    if site_idx < 0:
        raise ValueError("core.js has no site object")
    start = site_idx + len('"site":')
    dec = json.JSONDecoder()
    site, end = dec.raw_decode(text, start)
    if not isinstance(site, dict):
        raise ValueError("core.site is not an object")
    site["tree"] = {
        "units": counts["tree_units"],
        "series": counts["tree_series"],
        "rebbeim": counts["tree_rebbeim"],
        "built": counts["tree_built"],
    }
    site["sources"] = counts["mapped_sources"]
    new = text[:start] + json.dumps(site, ensure_ascii=False, separators=(",", ":")) + text[end:]
    if new != text:
        path.write_text(new, encoding="utf-8")
        return True
    return False


def patch_catalog_headers(data_dir: Path, counts: dict | None = None) -> bool:
    data_dir = Path(data_dir)
    path = data_dir / "book-catalog.js"
    if not path.exists():
        return False
    counts = counts or compute_content_counts(data_dir)
    text = path.read_text(encoding="utf-8")
    new = text
    for key, field in (("nunits", "tree_units"), ("nseries", "tree_series"), ("nbooks", "tree_books")):
        new = _replace_json_member(new, key, counts[field])
    if new != text:
        path.write_text(new, encoding="utf-8")
        return True
    return False


def update_cache_versions(app_root: Path) -> dict[str, str]:
    """Recompute chavruta-tree-version and chavruta-corpus-version without rebuilding app.js.

    Needed when patching published data in chavruta-app, whose app.js is not regenerated
    from the chavruta source bundle (the live shell is maintained in the app repo).
    """
    app_root = Path(app_root)
    out = app_root
    data = out / "data"
    page_path = out / "index.html"
    page = page_path.read_text(encoding="utf-8")
    versions: dict[str, str] = {}

    tree_files = sorted(data.glob("tree*.js")) + [data / "book-catalog.js"]
    if tree_files and all(p.exists() for p in tree_files):
        tree_hash = hashlib.sha256()
        for tree_file in tree_files:
            tree_hash.update(tree_file.name.encode("utf-8") + b"\0" + tree_file.read_bytes())
        versions["chavruta-tree-version"] = tree_hash.hexdigest()[:16]

    corpus_names = ("core.js", "links.js", "search.js", "parsha.js", "content-counts.js")
    corpus_files = sorted(
        p for p in data.glob("*.js")
        if p.name.startswith("b-") or p.name.startswith("topics") or p.name in corpus_names
    )
    if corpus_files:
        corpus_hash = hashlib.sha256()
        for corpus_file in corpus_files:
            corpus_hash.update(corpus_file.name.encode("utf-8") + b"\0" + corpus_file.read_bytes())
        versions["chavruta-corpus-version"] = corpus_hash.hexdigest()[:16]

    for name, value in versions.items():
        page, n = re.subn(
            r'(<meta name="' + re.escape(name) + r'" content=")[^"]*(">)',
            r"\g<1>" + value + r"\2",
            page,
            count=1,
        )
        if n != 1:
            raise ValueError(f"could not update {name} in {page_path}")
    page_path.write_text(page, encoding="utf-8")
    return versions


def sync_content_counts(data_dir: Path, *, patch: bool = True) -> dict:
    """Write content-counts.js and optionally align core.site and catalog headers."""
    data_dir = Path(data_dir)
    counts = compute_content_counts(data_dir)
    if patch:
        patch_core_site(data_dir, counts)
        patch_catalog_headers(data_dir, counts)
        counts = compute_content_counts(data_dir)
    write_content_counts(data_dir, counts)
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build or check the shared Chavruta content counts")
    parser.add_argument("--data-dir", type=Path, help="Directory with tree.js, core.js, and related chunks")
    parser.add_argument("--app-root", type=Path, help="App root (uses <root>/data and updates index.html versions)")
    parser.add_argument("--write", action="store_true", help="Write content-counts.js and patch stale baked counts")
    parser.add_argument("--check", action="store_true", help="Exit 1 if any published count disagrees")
    parser.add_argument("--update-versions", action="store_true", help="Refresh tree/corpus cache metas in index.html")
    args = parser.parse_args(argv)

    app_root = args.app_root
    data_dir = args.data_dir
    if app_root and not data_dir:
        data_dir = Path(app_root) / "data"
    if not data_dir:
        parser.error("pass --data-dir or --app-root")

    if args.write:
        counts = sync_content_counts(data_dir, patch=True)
        if args.update_versions:
            if not app_root:
                parser.error("--update-versions requires --app-root")
            versions = update_cache_versions(app_root)
            print("updated cache versions:", versions)
        print(json.dumps(
            {k: counts[k] for k in (
                "built", "tree_units", "tree_series", "tree_books", "tree_rebbeim", "tree_built",
                "library_series", "library_pages", "biurim", "source_items", "mapped_sources_total",
                "topics", "parshiyot",
            )},
            ensure_ascii=False,
        ))
    elif not args.check:
        parser.error("pass --write and/or --check")

    if args.check or args.write:
        errors = collect_mismatches(data_dir)
        if errors:
            print("content-count mismatches:", file=sys.stderr)
            for err in errors:
                print(" -", err, file=sys.stderr)
            return 1
        print("content-counts ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
