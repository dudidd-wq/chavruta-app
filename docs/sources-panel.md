# Sources & links panel ("מקורות וקשרים")

The panel sits under the text in the full-text reader (`#/read/<series>/<id>`). It is a `<details>`; **nothing is loaded until it is opened**, and then only what the displayed unit needs (see "Loading budget").

Data comes from the real references layer built by `tools/refs/` — schema of record: [`docs/references/README.md`](references/README.md) (`data/refs/index.js`, `data/refs/<slug>/<chunk>.js`, `data/refs-in/NN.js`). There is no `data/references.json`.

## Sections

| Section | Meaning | Sources (merged, deduped) |
|---|---|---|
| **מקורות שהיחידה מזכירה** | what the displayed unit cites | `data/refs/<slug>/<chunk>` rows of the displayed paragraphs; `a.ft-cite` links in the rendered notes; Kabbalah citations (`data/kab-citers.js`) |
| **מאמרים שמפנים לכאן** | other units that cite this one | `data/refs-in/NN` (`n:` / `u:` / `k:` keys); `data/cite-backlinks.js` |
| **קשרים אפשריים** *(hypothesis)* | related units; "השערה" badge + reason | `data/corr-links.js` (same ד״ה, verified by heading). Unchanged by the references layer |

Each section shows a count, the first 8 items, a "הצג עוד N" button (`aria-expanded` / `aria-controls`) and a muted "אין נתונים כרגע." when empty. Any file that fails to load only empties its own section (no thrown errors).

## How a reader unit maps to rows

* The reader shows one *document* (`ftDocView`): the doc node's leaf pages are the paragraphs, each with a `nid` (`t.n[leaf][0]`) and a text chunk number (`t.n[leaf][2]`). The page `<section id="ft-<nid>">` elements currently in the DOM are "what the reader is showing".
* Outgoing: for those pages, load `refs/<slug>/c<chunk>` (same chunk number as `text/<slug>/c<chunk>`, only if listed in `refs/index.chunks[slug]`), keep rows with `src_nid` in the displayed set.
* Incoming keys, most specific first: `n:<slug>:<target nid>`, `u:<src_unit of the target page's rows>`, `n:<slug>:<doc nid>`, `k:node:<slug>:<doc nid>`, the other `u:` units seen in the loaded rows, then `n:` of the other displayed pages. Shard = `crc32(utf8(key)) % 64` (`ChavrutaRefs.shardOf`, tested against zlib values). **At most 6 shards** are loaded per open (~250 KB each).

## Item rules

* Row with status `ok` and `t_slug`/`t_nid` → internal link `#/read/<t_slug>/<t_nid>` (always `?view=text`: a reference opens the digital text even if the saved layout or the current view is scan/split; `ChavrutaRefs.textViewHref`). URLs of scans/PDFs (HebrewBooks, Internet Archive, Drive, `.pdf`) are never linked from a reference (`isScanUrl`): the exact page is unknown.
* Status `canonical` (or any non-resolved row) → external **Sefaria** link when the key is well-formed and Sefaria hosts it: `tanakh`, `shas`, `mishna`, `yerushalmi`, `tosefta`, `midrash` (only `* Rabbah` and Pirkei DeRabbi Eliezer), `zohar:<vol>:<daf>`, `sa:<part>:<siman>[:<seif>]`. `rambam`, `sa-admur`, Tanchuma etc. have no reliable mapping and stay plain text. Packed rows may also carry a `sefaria` column (English Sefaria path from the P3 enrichment, e.g. `Mishneh_Torah,_Repentance.3.4`). When `canonicalUrl(key)` has no mapping (notably `rambam` and `sa-admur`), `outgoingItems` builds `https://www.sefaria.org/<sefaria>?lang=he` from a well-formed path. Existing key-based URLs (`sa:Orach Chaim`, tanakh, shas, …) are unchanged, and a resolved reader target still wins over any Sefaria link. Kabbalah keys of series in the library (`ec`, `pardes`, `tz`, …) reuse `ftKabTarget`.
* Label = the citation text (`label`), muted meta = series title / type (Hebrew) / "הערה N" (note label; body refs show none). `conf = 1` adds a small dashed "זיהוי לא ודאי" tag; conf 2–3 show nothing.
* Order: reader links first, then external links, then text-only; document order inside each group. Items with the same target / URL / key are merged (note numbers joined: "הערות 3, 7"). Existing `ft-cite` / kab-citers items are merged by the same key.
* Incoming labels: book title, plus the source unit's heading from `data/text/<slug>/toc.js` for the first 8 shown items — only when the series has ≤ 4,000 nodes (or its toc is already loaded). Items revealed by "הצג עוד" get a heading only if the toc is already cached.

## `references-adapter.js` (`ChavrutaRefs`, pure, UMD)

`crc32`, `shardOf`, `chunkName`, `normalizeIndex`, `parseChunk`, `outgoingItems`, `incomingItems`, `backlinkKeys`, `shardPlan`, `canonicalUrl`, `normalizeItem`, `mergeItems`, `rankItems`, `safeUrl`. No DOM / fetch; bad input yields empty results. Only absolute http(s) URLs survive `safeUrl`; slugs and ids are validated.

## Loading budget

Per open: `refs/index.js` (24 KB, cached) + the refs chunks of the displayed pages (typically 1–20 KB each) + ≤ 6 `refs-in` shards (≤ 330 KB each) + up to 8 small toc files for labels. Nothing is loaded on reader load; `sw.js` does not precache any of it (data goes through the network-first data cache).

## Tests

`node tests/references-adapter.test.js` — real-format fixtures (index, chunk rows, refs-in entries), crc32/shard values against zlib, Sefaria URL rules, dedupe/merge, malformed input. Run in CI (`.github/workflows/pr-check.yml`).
