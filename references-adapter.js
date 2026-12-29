/* Chavruta — references adapter for the reader's "מקורות וקשרים" panel.
 *
 * Adapts the real references layer (data/refs/index, data/refs/<slug>/<chunk>, data/refs-in/NN; schema of record:
 * docs/references/README.md) into the panel's item shape and merges it with the older data sources.
 * Pure functions only (no DOM, no fetching), so it runs in the browser and in node tests.
 * This file must never throw on bad input — it returns empty results.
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

  /** Scan / PDF pages (HebrewBooks, Internet Archive, Drive, any .pdf): a reference must never link there — the exact page is unknown. */
  function isScanUrl(u) {
    try {
      const x = new URL(String(u)), host = x.hostname.replace(/^www\./, "").toLowerCase();
      return /(^|\.)(hebrewbooks\.org|archive\.org|drive\.google\.com|docs\.google\.com)$/.test(host) || /\.pdf$/i.test(x.pathname);
    } catch (_) { return false; }
  }

  /** In-reader link (#/read/<slug>/<nid>) of a reference → always the digital text view: ?view=text replaces any view=scan|split. */
  function textViewHref(href) {
    const m = String(href == null ? "" : href).match(/^(#\/read\/[^?]*)(?:\?(.*))?$/);
    if (!m) return href;
    const q = (m[2] || "").split("&").filter(p => p && !/^view=/.test(p));
    q.push("view=text");
    return m[1] + "?" + q.join("&");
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
    const url0 = safeUrl(x.url), url = url0 && !isScanUrl(url0) ? url0 : null;
    const label = clean(x.label);
    if (!label && !target && !url) return null;
    const kind = KINDS.has(x.kind) ? x.kind : (defaultKind || "cite");
    const score = typeof x.score === "number" && isFinite(x.score) ? Math.max(0, Math.min(1, x.score)) : null;
    const conf = x.conf === 1 || x.conf === 2 || x.conf === 3 ? x.conf : null;
    return { label, target, url, kind, note: clean(x.note, 40), reason: clean(x.reason, 200), score, meta: clean(x.meta, 200), conf, type: clean(x.type, 40), key: clean(x.key, 200) };
  }

  // ---------- real references layer (docs/references/README.md) ----------

  const TYPE_HE = {
    tanakh: "תנ״ך", shas: "תלמוד בבלי", yerushalmi: "תלמוד ירושלמי", mishna: "משנה", tosefta: "תוספתא", midrash: "מדרש",
    zohar: "זוהר", kabbalah: "קבלה", rambam: "רמב״ם", halacha: "הלכה", tanya: "תניא", chassidus: "חסידות",
    maamar: "מאמר", igrot: "אגרות", sichot: "שיחות", other: "אחר"
  };
  const MAX_SHARDS_DEFAULT = 6;

  let CRC_T = null;
  /** zlib-compatible crc32 of the UTF-8 bytes of s, as an unsigned 32-bit integer. */
  function crc32(s) {
    if (!CRC_T) {
      CRC_T = new Uint32Array(256);
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; }
    }
    s = String(s);
    let bytes;
    if (typeof TextEncoder === "function") bytes = new TextEncoder().encode(s);
    else { const u = unescape(encodeURIComponent(s)); bytes = new Uint8Array(u.length); for (let i = 0; i < u.length; i++) bytes[i] = u.charCodeAt(i); }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_T[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const shardOf = (key, n) => crc32(key) % (n > 0 ? n : 64);
  const chunkName = c => "c" + String(c).padStart(3, "0");

  const strArr = v => (Array.isArray(v) ? v.map(x => (typeof x === "string" ? x : "")) : []);
  /** refs/index chunk → {cols, types, statuses, slugs, srcSlugs, shards, chunks} or null. */
  function normalizeIndex(raw) {
    try {
      if (!raw || typeof raw !== "object" || !Array.isArray(raw.cols)) return null;
      const slugs = strArr(raw.slugs);
      const chunks = Object.create(null);
      if (raw.chunks && typeof raw.chunks === "object") for (const k of Object.keys(raw.chunks)) if (SLUG_RE.test(k) && Array.isArray(raw.chunks[k])) chunks[k] = new Set(raw.chunks[k].filter(c => typeof c === "string"));
      return { cols: raw.cols, types: strArr(raw.types), statuses: strArr(raw.statuses), slugs, srcSlugs: raw.src_slugs ? strArr(raw.src_slugs) : slugs, shards: Number.isInteger(raw.shards) && raw.shards > 0 ? raw.shards : 64, chunks };
    } catch (_) { return null; }
  }

  /** refs/<slug>/<chunk> payload → array of row objects. Unknown/short rows are dropped. */
  function parseChunk(raw, idx) {
    const out = [];
    try {
      if (!raw || !Array.isArray(raw.rows) || !idx) return out;
      const cols = Array.isArray(raw.cols) ? raw.cols : idx.cols, ci = {};
      cols.forEach((c, i) => { ci[c] = i; });
      for (const c of ["src_nid", "type", "key", "status", "label"]) if (!(c in ci)) return out;
      const keys = Array.isArray(raw.keys) ? raw.keys : [];
      const canon = Array.isArray(raw.canon) ? raw.canon : [];
      for (const r of raw.rows) {
        if (!Array.isArray(r)) continue;
        const key = keys[r[ci.key]];
        if (typeof key !== "string") continue;
        const ts = r[ci.t_slug], cid = canon[r[ci.key]];
        out.push({
          srcNid: r[ci.src_nid], srcUnit: r[ci.src_unit], noteId: str(r[ci.note_id]), noteLabel: str(r[ci.note_label]),
          type: idx.types[r[ci.type]] || "other", key, conf: r[ci.conf], status: idx.statuses[r[ci.status]] || "unresolved",
          tSlug: ts >= 0 ? (idx.slugs[ts] || null) : null, tNid: r[ci.t_nid] > 0 ? r[ci.t_nid] : 0, label: str(r[ci.label]),
          canon: typeof cid === "string" && (cid.startsWith(CANON_PREFIX) || cid.startsWith(CANON2_PREFIX)) ? cid : ""
        });
      }
    } catch (_) { /* partial result */ }
    return out;
  }

  // ---------- Internal canonical targets (Phase 1 chitas-reader + Phase 2 chavruta-canon) ----------
  // Phase 1 (Tanakh, Bavli, Yerushalmi, Mishnah, Rambam): chitas:<lib path>[#locus] -> chitas-reader library.
  // Phase 2 (Midrash, Tosefta, Shulchan Aruch): canon:<slug>/<section>[#<seg>] -> in-app reader (#/canon/...).
  // The references layer never produces a link to an external site.
  const CANON_PREFIX = "chitas:";
  const CANON2_PREFIX = "canon:";
  const CANON_DEFAULT = { base: "https://dudidd-wq.github.io/chitas-reader/", route: "#/lib/{path}" };
  const CANON_PATH = /^[a-z]+(?:\/[A-Za-z0-9_' ,]+){1,2}$/;
  const CANON_BASE = /^https:\/\/dudidd-wq\.github\.io\/[a-z0-9-]+\/$/;
  const CANON2_SEG = /^[1-9]\d{0,3}$/;
  const CANON2_PART = /^[A-Za-z0-9 '",;&()_-]+$/;
  /** chitas:<path>[#locus] -> chitas-reader address, or canon:<slug>/<sec>[#<seg>] -> #/canon/... hash, else null. */
  function canonHref(id, cfg) {
    try {
      if (typeof id !== "string") return null;
      if (id.startsWith(CANON_PREFIX)) {
        const path = id.slice(CANON_PREFIX.length).split("#", 1)[0];
        if (!CANON_PATH.test(path) || /'{2}|\.\./.test(path)) return null;
        const base = cfg && typeof cfg.base === "string" && CANON_BASE.test(cfg.base) ? cfg.base : CANON_DEFAULT.base;
        const route = cfg && typeof cfg.route === "string" && /^#\/[a-z/]*\{path\}$/.test(cfg.route) ? cfg.route : CANON_DEFAULT.route;
        return base + route.replace("{path}", encodeURIComponent(path).replace(/%2F/g, "/").replace(/%2C/g, ","));
      }
      if (id.startsWith(CANON2_PREFIX)) {
        const raw = id.slice(CANON2_PREFIX.length), hi = raw.indexOf("#");
        const path = hi >= 0 ? raw.slice(0, hi) : raw, seg = hi >= 0 ? raw.slice(hi + 1) : "";
        if (seg && !CANON2_SEG.test(seg)) return null;
        const parts = path.split("/");
        if (parts.length < 2 || parts.length > 5 || !SLUG_RE.test(parts[0])) return null;
        const secParts = parts.slice(1);
        if (secParts.some(p => !p || /'{2}|\.\./.test(p) || !CANON2_PART.test(p))) return null;
        return "#/canon/" + parts[0] + "/" + secParts.map(encodeURIComponent).join("/") + (seg ? "?seg=" + seg : "");
      }
      return null;
    } catch (_) { return null; }
  }

  const cnote = s => { const n = clean(s, 40).replace(/[\s).]+$/, ""); return n.startsWith("#") ? "" : n; };
  /**
   * Row objects of the displayed paragraphs → "mentions" items. Resolved rows (status ok) link to the reader node, or — for
   * Phase 1 canonical keys — to the chitas-reader library (item.href, item.canon). Nothing links to an external site.
   * canonCfg = data-sources.json "canon" (optional).
   */
  function outgoingItems(rows, nids, canonCfg) {
    const out = [];
    for (const r of (Array.isArray(rows) ? rows : [])) {
      try {
        if (nids && !nids.has(r.srcNid)) continue;
        const target = r.status === "ok" && r.tSlug && r.tNid ? { series: r.tSlug, id: String(r.tNid) } : null;
        const href = !target && r.status === "ok" && r.canon ? canonHref(r.canon, canonCfg) : null;
        const it = normalizeItem({
          label: r.label || r.key, target, url: null, kind: r.noteId || r.noteLabel ? "note" : "marei-makom",
          note: r.noteId ? cnote(r.noteLabel) : "", conf: r.conf, type: TYPE_HE[r.type] || "", key: r.key
        });
        if (it && href) { it.href = href; it.canon = r.canon; }
        if (it) out.push(it);
      } catch (_) { /* skip bad row */ }
    }
    return out;
  }

  /** refs-in entries [src_slug_idx, src_nid, src_unit, note_id, conf, type] → "mentioned by" items. titleOf(slug) → book title. */
  function incomingItems(entries, idx, titleOf) {
    const out = [];
    if (!idx) return out;
    for (const e of (Array.isArray(entries) ? entries : [])) {
      try {
        if (!Array.isArray(e)) continue;
        const slug = idx.srcSlugs[e[0]];
        if (!slug || !(e[1] > 0)) continue;
        const it = normalizeItem({
          label: (typeof titleOf === "function" && titleOf(slug)) || slug, target: { series: slug, id: String(e[1]) }, kind: "backlink",
          note: e[3] ? cnote(e[3]) : "", conf: e[4]
        });
        if (it) out.push(it);
      } catch (_) { /* skip */ }
    }
    return out;
  }

  /**
   * Backlink keys to look up, most specific first: n:<slug>:<nid> for the target page, u:<unit> of its rows, the document node,
   * then the other displayed pages / units. o.units = tree units seen in the loaded rows.
   */
  function backlinkKeys(slug, o) {
    const keys = [], seen = new Set();
    const add = k => { if (!seen.has(k)) { seen.add(k); keys.push(k); } };
    try {
      if (o.targetNid) add("n:" + slug + ":" + o.targetNid);
      if (o.targetUnit >= 0) add("u:" + o.targetUnit);
      if (o.docNid) { add("n:" + slug + ":" + o.docNid); add("k:node:" + slug + ":" + o.docNid); }
      for (const u of (o.units || [])) if (Number.isInteger(u) && u >= 0) add("u:" + u);
      for (const n of (o.pageNids || [])) add("n:" + slug + ":" + n);
    } catch (_) { /* partial */ }
    return keys;
  }

  /** keys → [{shard, keys}] (first-seen order), at most max shards (default 6) so a long article never pulls many MB. */
  function shardPlan(keys, nShards, max) {
    const by = new Map();
    for (const k of keys) { const s = shardOf(k, nShards); if (!by.has(s)) by.set(s, []); by.get(s).push(k); }
    return [...by].slice(0, max > 0 ? max : MAX_SHARDS_DEFAULT).map(([shard, ks]) => ({ shard, keys: ks }));
  }

  /** Stable sort: reader-internal (or href) items first, then external links, then text-only. */
  function rankItems(items) {
    // in-site reader links first, then chitas-reader canon links (new tab), then external urls, then unlinked rows
    const rank = it => (it.target || (it.href && !it.canon) ? 0 : it.canon && it.href ? 1 : it.url ? 2 : 3);
    return items.map((it, i) => [rank(it), i, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }

  function itemKey(it) {
    if (it.target) return "t:" + it.target.series + "/" + (it.target.id || "");
    if (it.canon) return "c:" + it.canon;
    if (it.url) return "u:" + it.url;
    if (it.key) return "k:" + it.key;
    return "l:" + it.label;
  }

  /** Merge lists (earlier lists win on conflicts), dedupe by target (else url, key, label), join note numbers. */
  function mergeItems(...lists) {
    const map = new Map();
    for (const l of lists) for (const it of (l || [])) {
      if (!it) continue;
      const k = itemKey(it), have = map.get(k);
      if (!have) { map.set(k, { ...it, notes: it.note ? [it.note] : [] }); continue; }
      if (it.note && !have.notes.includes(it.note)) have.notes.push(it.note);
      for (const f of ["label", "url", "href", "canon", "reason", "meta"]) if (!have[f] && it[f]) have[f] = it[f];
      if (have.score == null && it.score != null) have.score = it.score;
      if (it.conf && (!have.conf || it.conf > have.conf)) have.conf = it.conf;
      if (!have.type && it.type) have.type = it.type;
      if (!have.target && it.target) have.target = it.target;
    }
    return [...map.values()].map(it => { it.note = it.notes.join(", "); return it; });
  }

  return { normalizeItem, mergeItems, rankItems, safeUrl, isScanUrl, textViewHref, itemKey, crc32, shardOf, chunkName, normalizeIndex, parseChunk, outgoingItems, incomingItems, backlinkKeys, shardPlan, canonHref, CANON_PREFIX, CANON2_PREFIX, TYPE_HE };
});
