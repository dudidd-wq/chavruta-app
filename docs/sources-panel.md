# Sources & links panel ("מקורות וקשרים")

The panel sits under the text in the full-text reader (`#/read/<series>/<id>`). It is a `<details>`; **nothing is loaded until it is opened**.

## Sections

| Section | Meaning | Sources (merged, deduped) |
|---|---|---|
| **מקורות שהיחידה מזכירה** | what this unit cites | `references.json` `out`; `a.ft-cite` links inside the rendered notes; Kabbalah citations (`data/kab-citers.js`) |
| **מאמרים שמפנים לכאן** | other units that cite this one | `references.json` `in`; `data/cite-backlinks.js` |
| **קשרים אפשריים** *(hypothesis)* | related units; marked with a "השערה" badge and a reason | `references.json` `related`; `data/corr-links.js` (same ד״ה, verified by heading) |

Each section shows a count, is capped at 8 items with a "הצג עוד N" button (`aria-expanded` / `aria-controls`), and shows a muted "אין נתונים כרגע." when empty. Items link to the reader when the target series exists in the library, otherwise to the external `url` (new tab, announced to screen readers), otherwise they are plain text.

## `data/references.json`

Loaded lazily by `loadReferencesData()` in `app.js` and normalized by `references-adapter.js` (`ChavrutaRefs.normalizeReferences`). Missing file, 404, bad JSON or a bad entry → silently ignored; the panel uses the older data only. (A JS chunk `data/references.js` calling `window.__D("references", {...})` with the same object is also accepted.)

```jsonc
{
  "version": 1,
  "byUnit": {
    "<series>/<id>": {          // or just "<id>" (matches any series)
      "out":     [ Item ],      // what this unit cites
      "in":      [ Item ],      // units that cite this one (Item points back at them)
      "related": [ Item ]       // optional: hypotheses (topic / heading correlations)
    }
  }
}
// Item
{
  "label":  "text shown as the link",          // required unless target/url given
  "target": { "series": "tanya", "id": "3401310008" } | "tanya/3401310008" | null,
                                                // reader unit; "id" optional (= series root)
  "url":    "https://..." | null,               // external fallback (http/https only; anything else is dropped)
  "kind":   "note" | "marei-makom" | "cite",    // also accepted: kabbalah, backlink, dh, topic; unknown → default
  "note":   "12",                               // footnote number or short text
  "reason": "why related (related[] only)",
  "score":  0.0-1.0,                            // optional, related[] only; shown as a percentage
  "meta":   "extra muted text, e.g. rebbe · year"
}
```

* `series` is a reader slug (`/^[a-z0-9-]+$/`), `id` digits only; anything else makes `target` null.
* Lookup uses the unit id and the document id of the page being read.
* Dedupe key: `target` (series/id) → else `url` → else `label`. Earlier sources win (`references.json`, then note links, then Kabbalah); note numbers of duplicates are joined ("3, 7").

## Tests

`node tests/references-adapter.test.js` — missing/404/malformed input, valid file, URL sanitising, merge/dedupe. Run in CI (`.github/workflows/pr-check.yml`).
