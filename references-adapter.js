/* Chavruta — references adapter for the reader's "מקורות וקשרים" panel.
 *
 * Normalizes data/references.json (produced by a separate pipeline) into one safe shape and merges it
 * with the older data sources. Pure functions only (no DOM), so it runs in the browser and in node tests.
 * Schema: docs/sources-panel.md. This file must never throw on bad input — it returns empty results.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ChavrutaRefs = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KINDS = new Set(["note", "marei-makom", "cite", "kabbalah", "backlink", "dh", "topic"]);
  const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
  const ID_RE = /^\d{1,12}$/;
  const MAX_LABEL = 300;

  const str = v => (typeof v === "string" ? v : typeof v === "number" && isFinite(v) ? String(v) : "");
  const clean = (v, max) => str(v).replace(/\s+/g, " ").trim().slice(0, max || MAX_LABEL);

  /** Only absolute http(s) URLs are allowed; everything else (javascript:, data:, relative) is dropped. */
  function safeUrl(u) {
    const s = clean(u, 2000);
    if (!/^https?:\/\//i.test(s)) return null;
    try { const x = new URL(s); return x.protocol === "http:" || x.protocol === "https:" ? x.href : null; } catch (_) { return null; }
  }

  /** target: {series, id?} | "series/id" | null. id is optional (series root). */
  function normTarget(t) {
    if (typeof t === "string") {
      const m = t.match(/^([a-z0-9-]+)\/(\d+)$/);
      t = m ? { series: m[1], id: m[2] } : null;
    }
    if (!t || typeof t !== "object") return null;
    const series = clean(t.series, 80);
    if (!SLUG_RE.test(series)) return null;
    const id = str(t.id);
    if (id && !ID_RE.test(id)) return null;
    return { series, id: id || null };
  }

  /** One item → { label, target, url, kind, note, reason, score, meta } or null when unusable. */
  function normalizeItem(x, defaultKind) {
    if (!x || typeof x !== "object") return null;
    const target = normTarget(x.target);
    const url = safeUrl(x.url);
    const label = clean(x.label);
    if (!label && !target && !url) return null;
    const kind = KINDS.has(x.kind) ? x.kind : (defaultKind || "cite");
    const score = typeof x.score === "number" && isFinite(x.score) ? Math.max(0, Math.min(1, x.score)) : null;
    return { label, target, url, kind, note: clean(x.note, 40), reason: clean(x.reason, 200), score, meta: clean(x.meta, 200) };
  }

  const list = (v, kind) => (Array.isArray(v) ? v : []).map(i => normalizeItem(i, kind)).filter(Boolean);

  /** raw (parsed JSON or JS chunk object) → { version, byUnit: { key: { out, in, related } } }. Never throws. */
  function normalizeReferences(raw) {
    const empty = { version: 1, byUnit: Object.create(null) };
    try {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty;
      const src = raw.byUnit;
      if (!src || typeof src !== "object" || Array.isArray(src)) return empty;
      const byUnit = Object.create(null);
      for (const key of Object.keys(src)) {
        if (!/^(?:[a-z0-9-]+\/)?\d{1,12}$/.test(key)) continue;
        const e = src[key];
        if (!e || typeof e !== "object") continue;
        const rec = { out: list(e.out, "cite"), in: list(e.in, "backlink"), related: list(e.related, "topic") };
        if (rec.out.length || rec.in.length || rec.related.length) byUnit[key] = rec;
      }
      return { version: 1, byUnit };
    } catch (_) { return empty; }
  }

  /** All entries for a unit: keys "series/id" are preferred, bare "id" is accepted too. Ids = extra ids (e.g. the document id). */
  function lookup(refs, series, ids) {
    const res = { out: [], in: [], related: [] };
    try {
      const by = refs && refs.byUnit;
      if (!by) return res;
      for (const id of [].concat(ids)) {
        for (const key of [series + "/" + id, String(id)]) {
          const e = by[key];
          if (!e) continue;
          res.out.push(...e.out); res.in.push(...e.in); res.related.push(...e.related);
        }
      }
    } catch (_) { /* fall through with what we have */ }
    return res;
  }

  function itemKey(it) {
    if (it.target) return "t:" + it.target.series + "/" + (it.target.id || "");
    if (it.url) return "u:" + it.url;
    return "l:" + it.label;
  }

  /** Merge lists (earlier lists win on conflicts), dedupe by target (else url, else label), join note numbers. */
  function mergeItems(...lists) {
    const map = new Map();
    for (const l of lists) for (const it of (l || [])) {
      if (!it) continue;
      const k = itemKey(it), have = map.get(k);
      if (!have) { map.set(k, { ...it, notes: it.note ? [it.note] : [] }); continue; }
      if (it.note && !have.notes.includes(it.note)) have.notes.push(it.note);
      for (const f of ["label", "url", "reason", "meta"]) if (!have[f] && it[f]) have[f] = it[f];
      if (have.score == null && it.score != null) have.score = it.score;
      if (!have.target && it.target) have.target = it.target;
    }
    return [...map.values()].map(it => { it.note = it.notes.join(", "); return it; });
  }

  /** Fetch + normalize. fetchFn(url) must resolve to a Response-like {ok, json()}; any failure → empty result. */
  async function loadReferences(fetchFn, url) {
    try {
      const r = await fetchFn(url || "data/references.json");
      if (!r || !r.ok) return normalizeReferences(null);
      return normalizeReferences(await r.json());
    } catch (_) { return normalizeReferences(null); }
  }

  return { normalizeItem, normalizeReferences, lookup, mergeItems, loadReferences, safeUrl, itemKey };
});
