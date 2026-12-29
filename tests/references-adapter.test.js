#!/usr/bin/env node
"use strict";
// Unit tests for references-adapter.js against fixtures in the REAL row format (docs/references/README.md).
const assert = require("assert");
const R = require("../references-adapter.js");
const eq = (a, b, m) => assert.deepStrictEqual(a, b, m);

// ---- crc32 / shard calculation: known zlib values (python: zlib.crc32(k.encode()) % 64) ----
eq(R.crc32("123456789"), 0xCBF43926, "standard crc32 check value");
eq(R.crc32(""), 0);
eq(R.crc32("k:זוהר:ש"), 4136746246, "utf-8 bytes, not utf-16 units");
for (const [k, shard] of [["u:2754", 10], ["n:tanya:3401310008", 50], ["k:tanakh:Job:38:7", 5]]) eq(R.shardOf(k, 64), shard, k);
eq(R.chunkName(7), "c007");

// ---- fixtures: index + chunk exactly as built by tools/refs (trimmed) ----
const COLS = ["src_nid", "src_unit", "note_id", "note_label", "start", "end", "type", "key", "conf", "method", "status", "t_slug", "t_nid", "t_unit", "label"];
const rawIndex = {
  schema: 1, cols: COLS, shards: 64,
  chunks: { tanya: ["c000", "c001"], "bad slug!": ["c000"] },
  types: ["tanakh", "shas", "yerushalmi", "mishna", "tosefta", "midrash", "zohar", "kabbalah", "rambam", "halacha", "tanya", "chassidus", "maamar", "igrot", "sichot", "other"],
  statuses: ["ok", "canonical", "ambiguous", "volume_only", "missing", "unresolved"],
  slugs: ["etz-chaim", "likkutei-torah", "tanya"], src_slugs: ["etz-chaim", "likkutei-torah", "tanya"]
};
const idx = R.normalizeIndex(rawIndex);
assert.ok(idx && idx.shards === 64 && idx.chunks.tanya.has("c001") && !idx.chunks["bad slug!"]);
eq(R.normalizeIndex(null), null); eq(R.normalizeIndex({}), null); eq(R.normalizeIndex({ cols: "x" }), null);

const rawChunk = {
  schema: 1, slug: "tanya", chunk: "c000", cols: COLS,
  keys: ["tanakh:Psalms:119:92", "node:etz-chaim:9501500002", "shas:Yoma:76a", "rambam:תשובה:3:4", "ec:50:2", "midrash:Tanchuma:1:2"],
  rows: [
    [3401310006, 2754, "e12", "12", 10, 20, 0, 0, 3, 0, 1, -1, 0, -1, "תהלים קיט, צב"],           // canonical, note → Sefaria
    [3401310006, 2754, "", "", 30, 40, 7, 1, 3, 2, 0, 0, 9501500002, -1, "בע\"ח שער נ' פ\"ב"],      // body, resolved → reader
    [3401310006, 2754, "e5", "5", 50, 60, 1, 2, 1, 3, 1, -1, 0, -1, "יומא עו"],                       // low confidence
    [3401310010, 2758, "e1", "1)", 5, 9, 8, 3, 2, 3, 1, -1, 0, -1, "רמב\"ם הל' תשובה"],              // rambam: no external link
    [3401310010, 2758, "", "", 5, 9, 7, 4, 2, 3, 5, -1, 0, -1, "בע\"ח"],                              // unresolved kabbalah key
    [3401310010, 2758, "e1", "1", 5, 9, 5, 5, 1, 3, 1, -1, 0, -1, "תנחומא"],                          // midrash w/o Sefaria mapping
    [3401310011, 2759, "e2", "2", 5, 9, 0, 0, 3, 0, 1, -1, 0, -1, "תהלים קיט, צב"],                  // other paragraph, same key
    "junk", [1], [3401310012, 1, "", "", 1, 2, 0, 99, 3, 0, 1, -1, 0, -1, "bad key index"]
  ]
};
const rows = R.parseChunk(rawChunk, idx);
eq(rows.length, 7, "junk and bad key rows dropped");
eq(rows[0], { srcNid: 3401310006, srcUnit: 2754, noteId: "e12", noteLabel: "12", type: "tanakh", key: "tanakh:Psalms:119:92", conf: 3, status: "canonical", tSlug: null, tNid: 0, label: "תהלים קיט, צב", canon: "" });
eq(rows[1].tSlug, "etz-chaim"); eq(rows[1].tNid, 9501500002); eq(rows[1].status, "ok");
eq(R.parseChunk(null, idx), []); eq(R.parseChunk({ rows: "x" }, idx), []); eq(R.parseChunk(rawChunk, null), []);
eq(R.parseChunk({ cols: ["a"], rows: [[1]] }, idx), [], "missing required columns");

// ---- outgoing items ----
const out = R.outgoingItems(rows, new Set([3401310006, 3401310010]));
eq(out.length, 6, "only displayed paragraphs");
for (const it of out) eq(it.url, null, "the references layer never links to an external site: " + it.key);
eq(out[0].target, null); eq(out[0].href, undefined, "status canonical without a chitas target: plain text"); eq(out[0].note, "12"); eq(out[0].type, "תנ״ך"); eq(out[0].kind, "note");
eq(out[1].target, { series: "etz-chaim", id: "9501500002" }); eq(out[1].kind, "marei-makom"); eq(out[1].note, "");
eq(out[2].conf, 1);
eq(out[3].note, "1", "trailing ) stripped");
eq(out[4].key, "ec:50:2");
eq(R.outgoingItems(null), []); eq(R.outgoingItems([null, {}, 5]).length, 0);
// merge: same key from two paragraphs joins notes; ranking puts reader links first, then text-only
const merged = R.rankItems(R.mergeItems(R.outgoingItems(rows)));
eq(merged.length, 6);
eq(merged[0].target.series, "etz-chaim");
eq(merged[1].label, "תהלים קיט, צב"); eq(merged[1].note, "12, 2", "same canonical key → one item, notes joined");
assert.ok(merged.slice(1).every(it => !it.url && !it.target && !it.href));
eq(R.canonicalUrl, undefined, "no Sefaria URL builder is exported"); eq(R.sefariaUrl, undefined);

// ---- Phase 1 internal canonical targets: chunk `canon` list (aligned with keys) → chitas-reader library ----
const CANON = { base: "https://dudidd-wq.github.io/chitas-reader/", route: "#/lib/{path}" };
eq(R.canonHref("chitas:torah/Genesis/1#1", CANON), "https://dudidd-wq.github.io/chitas-reader/#/lib/torah/Genesis/1");
eq(R.canonHref("chitas:nach/I Samuel/2#3", CANON), "https://dudidd-wq.github.io/chitas-reader/#/lib/nach/I%20Samuel/2");
eq(R.canonHref("chitas:tehillim/119#92"), "https://dudidd-wq.github.io/chitas-reader/#/lib/tehillim/119", "default base");
eq(R.canonHref("chitas:bavli/Bava Batra/2a", CANON), "https://dudidd-wq.github.io/chitas-reader/#/lib/bavli/Bava%20Batra/2a");
eq(R.canonHref("chitas:mishnah/Avot/5#1", CANON), "https://dudidd-wq.github.io/chitas-reader/#/lib/mishnah/Avot/5");
eq(R.canonHref("chitas:yerushalmi/Berakhot/7#1:2", CANON), "https://dudidd-wq.github.io/chitas-reader/#/lib/yerushalmi/Berakhot/7");
eq(R.canonHref("chitas:rambam/Second_Tithes_and_Fourth_Year_s_Fruit/1#1", CANON),
  "https://dudidd-wq.github.io/chitas-reader/#/lib/rambam/Second_Tithes_and_Fourth_Year_s_Fruit/1");
eq(R.canonHref("chitas:tehillim/1", { base: "https://www.sefaria.org/", route: "#/lib/{path}" }),
  "https://dudidd-wq.github.io/chitas-reader/#/lib/tehillim/1", "a non-Chavruta base is never used");
eq(R.canonHref("chitas:tehillim/1", { base: CANON.base, route: "javascript:{path}" }), CANON.base + "#/lib/tehillim/1", "bad route ignored");
for (const bad of ["https://www.sefaria.org/Genesis.1.1", "chitas:../x", "chitas:torah", "chitas:Torah/Genesis/1", "chitas:torah/Gen<script>/1",
  "chitas:torah/a/b/c", "tanakh:Genesis:1:1", "", null, undefined, 5])
  eq(R.canonHref(bad, CANON), null, "reject " + bad);

const COLS2 = COLS.concat("sefaria");
const rawChunk2 = {
  schema: 1, slug: "tanya", chunk: "c000", cols: COLS2,
  keys: ["rambam:תשובה:3:4", "sa-admur:תלמוד תורה:2:9", "tanakh:Psalms:119:92", "node:etz-chaim:9501500002", "shas:Yoma:76a", "tanakh:Genesis:1:40"],
  canon: ["chitas:rambam/Repentance/3#4", "", "chitas:tehillim/119#92", "chitas:torah/Genesis/1#1", "javascript:alert(1)", ""],
  rows: [
    [3401310010, 2758, "e1", "1", 5, 9, 8, 0, 3, 3, 0, -1, 0, -1, "רמב\"ם הל' תשובה פ\"ג ה\"ד", "Mishneh_Torah,_Repentance.3.4"],
    [3401310010, 2758, "e2", "2", 10, 20, 9, 1, 3, 3, 1, -1, 0, -1, "הל' ת\"ת לאדה\"ז פ\"ב ה\"ט", "Shulchan_Arukh_HaRav,_Talmud_Torah.2.9"],
    [3401310010, 2758, "e3", "3", 40, 50, 0, 2, 3, 3, 0, -1, 0, -1, "תהלים קיט, צב", ""],
    [3401310006, 2754, "", "", 30, 40, 7, 3, 3, 2, 0, 0, 9501500002, -1, "בע\"ח", ""],
    [3401310010, 2758, "e4", "4", 50, 60, 1, 4, 2, 3, 0, -1, 0, -1, "יומא עו.", ""],
    [3401310010, 2758, "e5", "5", 60, 70, 0, 5, 2, 3, 1, -1, 0, -1, "בראשית א, מ", ""],
    [3401310011, 2759, "e6", "6", 1, 9, 0, 2, 3, 3, 0, -1, 0, -1, "תהלים קיט, צב", ""],
    [3401310011, 2759, "e7", "7", 10, 19, 8, 0, 3, 3, 1, -1, 0, -1, "רמב\"ם שם", ""]
  ]
};
const rows2 = R.parseChunk(rawChunk2, idx);
eq(rows2[0].canon, "chitas:rambam/Repentance/3#4"); eq(rows2[1].canon, ""); eq(rows2[4].canon, "", "non-chitas canon value dropped");
eq(rows2[0].sefaria, undefined, "the sefaria column is not read");
const out2 = R.outgoingItems(rows2, null, CANON);
for (const it of out2) eq(it.url, null, "no external url: " + it.key);
eq(out2[0].href, "https://dudidd-wq.github.io/chitas-reader/#/lib/rambam/Repentance/3", "rambam → chitas-reader");
eq(out2[0].canon, "chitas:rambam/Repentance/3#4"); eq(out2[0].target, null);
eq(out2[1].href, undefined, "sa-admur without chitas target: plain text, no Sefaria");
eq(out2[2].href, "https://dudidd-wq.github.io/chitas-reader/#/lib/tehillim/119");
eq(out2[3].target, { series: "etz-chaim", id: "9501500002" }); eq(out2[3].href, undefined, "reader node wins over a canon value");
eq(out2[4].href, undefined, "invalid canon value → no link");
eq(out2[5].href, undefined, "verse not in chitas: no target");
eq(out2[6].href, "https://dudidd-wq.github.io/chitas-reader/#/lib/tehillim/119");
eq(out2[7].href, undefined, "row status canonical (not applied) → no link even if the key has a canon value");
const merged2 = R.rankItems(R.mergeItems(out2));
eq(merged2.slice(0, 3).map(it => it.target ? "t" : it.canon), ["t", "chitas:rambam/Repentance/3#4", "chitas:tehillim/119#92"], "in-site reader links first, then chitas-reader links, stable");
assert.ok(merged2.slice(3).every(it => !it.href && !it.target && !it.url));
eq(merged2.find(it => it.canon === "chitas:tehillim/119#92").note, "3, 6", "same chitas target merges notes");
eq(R.parseChunk({ ...rawChunk2, canon: "x" }, idx)[0].canon, "", "malformed canon list ignored");

// ---- Phase 2 internal canonical targets: canon:<slug>/<section>[#<seg>] -> in-app reader (#/canon/...) ----
eq(R.canonHref("canon:bereshit-rabbah/1#4", CANON), "#/canon/bereshit-rabbah/1?seg=4");
eq(R.canonHref("canon:shir-hashirim-rabbah/1/4", CANON), "#/canon/shir-hashirim-rabbah/1/4");
eq(R.canonHref("canon:midrash-tanchuma/Ki Tisa/12", CANON), "#/canon/midrash-tanchuma/Ki%20Tisa/12");
eq(R.canonHref('canon:otzar-midrashim/Sefer HaBahir ("The Book of Brightness")#5', CANON),
  "#/canon/otzar-midrashim/Sefer%20HaBahir%20(%22The%20Book%20of%20Brightness%22)?seg=5");
eq(R.canonHref("canon:sa-orach-chaim/1#1"), "#/canon/sa-orach-chaim/1?seg=1");
for (const bad of ["canon:../x/1", "canon:bad_slug/1", "canon:bereshit-rabbah", "canon:bereshit-rabbah/1#0",
  "canon:bereshit-rabbah/1#<script>", "canon:bereshit-rabbah/a/b/c/d/e"])
  eq(R.canonHref(bad, CANON), null, "reject phase2 " + bad);

const rawChunkP2 = {
  schema: 1, slug: "tanya", chunk: "c000", cols: COLS2,
  keys: ["midrash:Bereshit Rabbah:1:4", "midrash:Tanchuma:נשא:16", "node:etz-chaim:9501500002", "tanakh:Psalms:119:92", "midrash:Kohelet Rabbah:1:4"],
  canon: ["canon:bereshit-rabbah/1#4", "canon:midrash-tanchuma/Nasso/16", "", "chitas:tehillim/119#92", ""],
  rows: [
    [3401310010, 2758, "e1", "1", 1, 5, 5, 0, 3, 3, 0, -1, 0, -1, "ב\"ר פ\"א, ד", ""],
    [3401310010, 2758, "e2", "2", 6, 10, 5, 1, 2, 3, 1, -1, 0, -1, "תנחומא (באבער) נשא טז", ""], // canonical (skipped Buber) -> unlinked
    [3401310010, 2758, "", "", 11, 15, 7, 2, 3, 2, 0, 0, 9501500002, -1, "בע\"ח", ""],
    [3401310010, 2758, "e3", "3", 16, 20, 0, 3, 3, 3, 0, -1, 0, -1, "תהלים קיט, צב", ""],
    [3401310010, 2758, "e4", "4", 21, 25, 5, 4, 2, 3, 1, -1, 0, -1, "קה\"ר פ\"א, ד", ""]
  ]
};
const outP2 = R.outgoingItems(R.parseChunk(rawChunkP2, idx), null, CANON);
for (const it of outP2) eq(it.url, null, "phase2 no external url: " + it.key);
eq(outP2[0].href, "#/canon/bereshit-rabbah/1?seg=4"); eq(outP2[0].canon, "canon:bereshit-rabbah/1#4");
eq(outP2[1].href, undefined, "skipped Buber row stays plain text even when key has canon entry");
eq(outP2[4].href, undefined, "missing work stays plain text");
const rankedP2 = R.rankItems(R.mergeItems(outP2));
eq(rankedP2.slice(0, 3).map(it => it.target ? "t" : it.canon), ["t", "canon:bereshit-rabbah/1#4", "chitas:tehillim/119#92"],
  "in-app reader links stay ranked before Phase 2 and Phase 1 canon links");
eq(R.textViewHref("#/canon/bereshit-rabbah/1?seg=4"), "#/canon/bereshit-rabbah/1?seg=4", "textViewHref leaves #/canon/ untouched");

// ---- incoming (refs-in) ----
const entries = [[2, 3401310008, 2756, "1269", 3, 10], [1, 4001381309, -1, "", 2, 11], [2, 3401310008, 2756, "7", 1, 10], [9, 1, 1, "", 3, 0], "junk", [0, 0, 0, "", 3, 0]];
const ins = R.incomingItems(entries, idx, s => ({ tanya: "תניא", "likkutei-torah": "לקוטי תורה" })[s] || "");
eq(ins.length, 3, "unknown slug index / zero nid / junk dropped");
eq(ins[0], { label: "תניא", target: { series: "tanya", id: "3401310008" }, url: null, kind: "backlink", note: "1269", reason: "", score: null, meta: "", conf: 3, type: "", key: "" });
eq(ins[1].type, "", "backlink type (what the source cites) is not shown");
eq(R.incomingItems([[2, 5, 1, "#0", 3, 0]], idx)[0].note, "", "#<i> note ids are not user-facing");
const insM = R.mergeItems(ins);
eq(insM.length, 2, "same (slug,nid) from n: and u: keys deduped"); eq(insM[0].note, "1269, 7"); eq(insM[0].conf, 3);
eq(R.incomingItems(null, idx), []); eq(R.incomingItems(entries, null), []);
eq(R.incomingItems([[0, 5, 1, "", 3, 0]], idx, null)[0].label, "etz-chaim", "falls back to slug");

// ---- backlink keys + shard plan ----
const keys = R.backlinkKeys("tanya", { targetNid: 3401310008, targetUnit: 2756, docNid: 3401310001, units: [2756, 2757, -1, "x"], pageNids: [3401310008, 3401310009] });
eq(keys, ["n:tanya:3401310008", "u:2756", "n:tanya:3401310001", "k:node:tanya:3401310001", "u:2757", "n:tanya:3401310009"]);
eq(R.backlinkKeys("tanya", { targetUnit: -1 }), []);
const plan = R.shardPlan(["u:2754", "n:tanya:3401310008", "k:tanakh:Job:38:7", "n:tanya:x"], 64, 2);
eq(plan.map(p => p.shard), [10, 50], "first-seen order, capped"); eq(plan[0].keys, ["u:2754"]);
eq(R.shardPlan(keys, 64).length <= 6, true); eq(R.shardPlan([], 64), []);

// ---- normalizeItem / merge basics (unchanged contract) ----
eq(R.safeUrl("javascript:alert(1)"), null); eq(R.safeUrl("data:text/html,x"), null); eq(R.safeUrl("/rel"), null);
eq(R.safeUrl("https://www.sefaria.org/Psalms.1.1"), "https://www.sefaria.org/Psalms.1.1");
eq(R.normalizeItem({ label: "x", conf: 9 }).conf, null, "conf outside 1..3 dropped");
eq(R.normalizeItem({ label: "", target: null, url: null }), null);
eq(R.normalizeItem({ label: "a", target: { series: "Bad Slug", id: "1" } }).target, null);
eq(R.normalizeItem({ label: "a", target: "tanya/3401310008" }).target, { series: "tanya", id: "3401310008" });
const m = R.mergeItems([R.normalizeItem({ label: "A", target: "tanya/1", note: "3", conf: 1 })], [R.normalizeItem({ label: "B", target: "tanya/1", note: "7", conf: 3, url: "https://x.org/" })], [null]);
eq(m.length, 1); eq(m[0].label, "A"); eq(m[0].note, "3, 7"); eq(m[0].conf, 3); eq(m[0].url, "https://x.org/");
eq(R.mergeItems(null, undefined), []);

// ---- reference links open the digital text, never a scan ----
eq(R.textViewHref("#/read/torat-menachem/1402920101"), "#/read/torat-menachem/1402920101?view=text");
eq(R.textViewHref("#/read/torat-menachem/1402920101?mode=read"), "#/read/torat-menachem/1402920101?mode=read&view=text");
eq(R.textViewHref("#/read/tanya/5?view=scan&mode=read"), "#/read/tanya/5?mode=read&view=text", "view=scan replaced by view=text");
eq(R.textViewHref("#/read/tanya/5?view=split"), "#/read/tanya/5?view=text", "split replaced too");
eq(R.textViewHref(R.textViewHref("#/read/tanya/5")), "#/read/tanya/5?view=text", "idempotent");
eq(R.textViewHref("#/tree/k"), "#/tree/k", "non-reader hashes untouched"); eq(R.textViewHref("https://x.org/a"), "https://x.org/a");
eq(R.isScanUrl("https://hebrewbooks.org/25035"), true); eq(R.isScanUrl("https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_25035_7.pdf"), true);
eq(R.isScanUrl("https://archive.org/details/x"), true); eq(R.isScanUrl("https://drive.google.com/file/d/1/view"), true);
eq(R.isScanUrl("https://www.col.org.il/x/book.pdf#page=3"), true); eq(R.isScanUrl("https://www.sefaria.org/Psalms.1.1"), false);
eq(R.normalizeItem({ label: "תניא", url: "https://hebrewbooks.org/25035" }).url, null, "generic scan URL is not linked");
eq(R.normalizeItem({ label: "תניא", url: "https://hebrewbooks.org/25035", target: "tanya/5" }).target, { series: "tanya", id: "5" }, "digital target kept");
eq(R.normalizeItem({ label: "תהלים", url: "https://www.sefaria.org/Psalms.1.1" }).url, "https://www.sefaria.org/Psalms.1.1");
eq(R.normalizeItem({ label: "x", url: "https://hebrewbooks.org/1" }) !== null, true, "label-only item stays as plain text");
// a resolved row with a digital target links to the reader; its row never carries a scan URL
const okRow = { srcNid: 1, status: "ok", tSlug: "torat-menachem", tNid: 1402920101, key: "node:torat-menachem:1402920101", label: 'ד"ה זה די"א ניסן', noteId: "#0", noteLabel: "21", conf: 3, type: "" };
const okItem = R.outgoingItems([okRow])[0];
eq(okItem.target, { series: "torat-menachem", id: "1402920101" }); eq(okItem.url, null);

console.log("references-adapter tests ok");
