#!/usr/bin/env python3
"""PR checks for chavruta-app: HTML/JSON validity and a guard against source text or secrets."""

from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STATUS_JSON = ROOT / "data/project-status.json"
STATUS_JS = ROOT / "data/project-status.js"
STATUS_HTML = ROOT / "status.html"

BLOCKED_KEYS = {
    "text",
    "body",
    "content",
    "ocr",
    "quote",
    "excerpt",
    "snippet",
    "match",
    "context",
    "citation_text",
    "segments_text",
}
def _secret_re() -> re.Pattern[str]:
    parts = [
        "sk-" + "ant-",
        "sk-" + "proj-",
        "xai" + "-",
        "ghp" + "_",
        "gho" + "_",
        "github_" + "pat_",
        r"AIza[0-9A-Za-z_-]{20,}",
        r"-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----",
    ]
    return re.compile("(?:%s)" % "|".join(parts), re.I)


SECRET_RE = _secret_re()
# Hebrew-heavy source-like payloads (not titles).
LONG_HEBREW_RE = re.compile(r"[\u0590-\u05FF]{80,}")
FORBIDDEN_PATH_PARTS = (
    "chabadlibrary-cache",
    "sources_open",
    "ocr/",
    "corpus/",
)
REQUIRED_COVERAGE_FIELDS = {"name", "linked", "total", "pct", "status", "status_label"}


class HtmlCheck(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.tags: list[str] = []
        self.seen: set[str] = set()
        self.errors: list[str] = []

    def handle_starttag(self, tag, attrs) -> None:
        self.tags.append(tag)
        self.seen.add(tag)
        ad = dict(attrs)
        if tag == "html":
            if ad.get("lang") != "he":
                self.errors.append("html lang must be he")
            if ad.get("dir") != "rtl":
                self.errors.append("html dir must be rtl")
        if tag == "meta" and ad.get("name") == "robots":
            content = (ad.get("content") or "").lower()
            if "noindex" not in content:
                self.errors.append("status page must be noindex")

    def error(self, message: str) -> None:  # pragma: no cover
        self.errors.append(message)


def _walk(obj, path="$"):
    if isinstance(obj, dict):
        for key, value in obj.items():
            if key.lower() in BLOCKED_KEYS:
                raise SystemExit(f"blocked key {key} at {path}")
            yield from _walk(value, f"{path}.{key}")
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from _walk(value, f"{path}[{i}]")
    elif isinstance(obj, str):
        yield path, obj


def check_status_json() -> None:
    if not STATUS_JSON.is_file():
        raise SystemExit(f"missing {STATUS_JSON.relative_to(ROOT)}")
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))
    for key in ("generated", "generated_label", "coverage", "correlation", "sefaria", "qa"):
        if key not in data:
            raise SystemExit(f"project-status.json missing {key}")
    rows = data["coverage"]["rows"]
    if not rows:
        raise SystemExit("coverage.rows is empty")
    for row in rows:
        missing = REQUIRED_COVERAGE_FIELDS - set(row)
        if missing:
            raise SystemExit(f"coverage row missing {missing}")
        if row["name"] == "אדמו״ר הזקן":
            # Finalized run: total is fixed; later reviews may only add links (8,390 -> 8,426 after the Sonnet retry).
            if not 8390 <= row["linked"] <= 9542 or row["total"] != 9542 or row["status"] != "final":
                raise SystemExit("Adah\"z coverage must stay final, 9,542 citations, linked >= 8,390")
        elif not 0 <= row["linked"] <= row["total"]:
            raise SystemExit(f"{row['name']} linked count out of range")
        elif row["status"] != "in_progress":
            raise SystemExit(f"{row['name']} must be marked in_progress until finalized")
    qa = {s["id"]: s for s in data["qa"]["strata"]}
    if qa["rule_haiku"]["agree_pct"] != 92.4 or qa["sonnet"]["agree_pct"] != 70.6:
        raise SystemExit("QA rates must stay 92.4 / 70.6 until a new review replaces them")
    if data["qa"]["status"] != "pending_review":
        raise SystemExit("QA must stay labelled pending_review until a further review")
    for path, value in _walk(data):
        if len(value) > 400:
            raise SystemExit(f"oversized string at {path}")
        if LONG_HEBREW_RE.search(value) and "generated_label" not in path:
            # Titles and short notes only; a long Hebrew run is treated as source text.
            raise SystemExit(f"possible source text at {path}")
    js = STATUS_JS.read_text(encoding="utf-8")
    if "window.CHAVRUTA_PROJECT_STATUS" not in js:
        raise SystemExit("project-status.js is missing the global assignment")
    # The JS wrapper must carry the same payload as the JSON.
    assign = js[js.find("{"): js.rfind("}") + 1]
    if json.loads(assign) != data:
        raise SystemExit("project-status.js does not match project-status.json")


def check_status_html() -> None:
    raw = STATUS_HTML.read_text(encoding="utf-8")
    parser = HtmlCheck()
    parser.feed(raw)
    if "html" not in parser.seen or "main" not in parser.seen:
        raise SystemExit("status.html is missing html/main")
    if "טיוטה" not in raw:
        raise SystemExit("status.html must keep the draft banner")
    if 'id="sys-root"' not in raw:
        raise SystemExit("status.html is missing the status root")
    if 'class="bottombar' not in raw or 'id="bn"' not in raw:
        raise SystemExit("status.html must keep the mobile bottom navigation bar")
    if parser.errors:
        raise SystemExit("; ".join(parser.errors))


# Existing news monitor logs may be jsonl; source/OCR dumps may not be added.
ALLOWED_JSONL_PREFIXES = ("data/monitor/",)
STATUS_PATHS = (
    "status.html",
    "status.js",
    "status.css",
    "data/project-status.json",
    "data/project-status.js",
    "tools/app/build_project_status.py",
    "tools/ci/pr_check.py",
)



def _read_chunk(path: Path):
    text = path.read_text(encoding="utf-8")
    start = text.find("window.__D(")
    if start < 0:
        raise SystemExit(f"no window.__D in {path.relative_to(ROOT)}")
    comma = text.find(",", start)
    raw = text[comma + 1 :].lstrip()
    if raw.endswith(");\n"):
        raw = raw[:-3]
    elif raw.endswith(");"):
        raw = raw[:-2]
    return json.loads(raw)


def check_book_catalog() -> None:
    """The editions shelf and עץ וזמן drop the catalog unless every volume link matches a tree volume and a source identity."""
    tree = _read_chunk(ROOT / "data/tree.js")
    catalog = _read_chunk(ROOT / "data/book-catalog.js")
    nbooks = len(tree["books"])
    nseries = len(tree["series"])
    nunits = tree.get("nunits")
    if catalog.get("schema") != 1:
        raise SystemExit("book-catalog schema must be 1")
    if catalog.get("nbooks") != nbooks or len(catalog.get("bookScans") or []) != nbooks:
        raise SystemExit("book-catalog nbooks/bookScans do not match the tree")
    if catalog.get("nunits") != nunits:
        raise SystemExit(f"book-catalog nunits {catalog.get('nunits')} != tree.nunits {nunits}")
    if catalog.get("nseries") != nseries:
        raise SystemExit(f"book-catalog nseries {catalog.get('nseries')} != tree series {nseries}")
    links = catalog.get("links")
    if not isinstance(links, list):
        raise SystemExit("book-catalog links must be an array")
    authors = catalog.get("bookAuthors") or [b[0] for b in tree["books"]]
    source_keys = catalog.get("bookSourceKeys") or []
    scans = catalog.get("bookScans") or []
    seen = set()
    for item in links:
        if not (isinstance(item, list) and len(item) >= 3 and isinstance(item[0], int) and isinstance(item[1], int)):
            raise SystemExit(f"book-catalog link is malformed: {item!r}")
        si, vi = item[0], item[1]
        if si < 0 or si >= nseries or vi < 0 or vi >= len(tree["series"][si].get("vols") or []):
            raise SystemExit(f"book-catalog link {si}:{vi} does not match a tree volume")
        if (si, vi) in seen:
            raise SystemExit(f"book-catalog has a duplicate link for {si}:{vi}")
        seen.add((si, vi))
        ids = item[2]
        if not isinstance(ids, list):
            raise SystemExit(f"book-catalog link {si}:{vi} ids must be an array")
        series = tree["series"][si]
        volume = series["vols"][vi]
        meta = volume[3] if isinstance(volume, list) and len(volume) > 3 and isinstance(volume[3], dict) else None
        hb = re.match(r"^hb:([0-9]{1,8})$", (volume[2] if isinstance(volume, list) and len(volume) > 2 else "") or "")
        if meta:
            identity = meta.get("source_key") if meta.get("confirmed") else None
        else:
            identity = ("h:" + hb.group(1)) if hb else None
        def _ok(b: int) -> bool:
            if not isinstance(b, int) or b < 0 or b >= nbooks or authors[b] != series.get("r") or not identity:
                return False
            keys = source_keys[b] if b < len(source_keys) else None
            if isinstance(keys, list) and identity in keys:
                return True
            return bool(identity.startswith("h:") and b < len(scans) and identity[2:] in (scans[b] or []))
        if any(not _ok(b) for b in ids):
            raise SystemExit(
                f"book-catalog link {si}:{vi} ({series.get('n')}) identity {identity!r} "
                f"is missing from the linked books' source keys (editions shelf / עץ וזמן will drop the catalog)"
            )
    missing = [
        f"{si}:{vi}"
        for si, series in enumerate(tree["series"])
        for vi in range(len(series.get("vols") or []))
        if (si, vi) not in seen
    ]
    if missing:
        raise SystemExit(
            "book-catalog is missing volume links (editions shelf will fail to load): " + ", ".join(missing[:30])
        )


def check_repo_guard() -> None:
    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT).as_posix()
        if ".git" in path.parts:
            continue
        for part in FORBIDDEN_PATH_PARTS:
            if part in rel:
                raise SystemExit(f"forbidden path committed: {rel}")
        if path.suffix == ".jsonl" and not rel.startswith(ALLOWED_JSONL_PREFIXES):
            raise SystemExit(f"jsonl data files must not be committed: {rel}")
        # Scan status artifacts and small text files for secrets. Skip binary and large app bundles.
        if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".woff2", ".woff", ".ttf", ".mp4", ".pdf"}:
            continue
        if path.stat().st_size > 1_000_000 and rel not in STATUS_PATHS:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        if SECRET_RE.search(text):
            raise SystemExit(f"possible secret in {rel}")
        if rel in STATUS_PATHS or rel.startswith("data/project-status"):
            if "ocr" in rel.lower() and path.suffix in {".json", ".txt", ".md"}:
                raise SystemExit(f"ocr artifact must not be published: {rel}")


def main() -> int:
    check_status_json()
    check_status_html()
    check_book_catalog()
    check_repo_guard()
    print("pr-check ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
