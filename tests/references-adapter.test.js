#!/usr/bin/env node
"use strict";
const assert = require("assert");
const R = require("../references-adapter.js");
const eq = (a, b, m) => assert.deepStrictEqual(a, b, m);

// --- malformed input never throws and yields an empty result ---
for (const bad of [null, undefined, 0, "x", [], {}, { byUnit: null }, { byUnit: [] }, { byUnit: { "tanya/1": 5 } }, { byUnit: { "bad key": { out: [{ label: "a" }] } } }]) {
  eq(Object.keys(R.normalizeReferences(bad).byUnit), [], "malformed → empty: " + JSON.stringify(bad));
}
eq(R.lookup(null, "tanya", ["1"]), { out: [], in: [], related: [] });
eq(R.lookup(R.normalizeReferences(null), "tanya", ["1"]), { out: [], in: [], related: [] });

// --- missing file / 404 / bad JSON / network error → empty, no throw ---
(async () => {
  eq(Object.keys((await R.loadReferences(async () => ({ ok: false, status: 404 }))).byUnit), []);
  eq(Object.keys((await R.loadReferences(async () => ({ ok: true, json: async () => { throw new Error("bad json"); } }))).byUnit), []);
  eq(Object.keys((await R.loadReferences(async () => { throw new TypeError("network"); })).byUnit), []);

  // --- valid file ---
  const raw = {
    version: 1,
    byUnit: {
      "tanya/3401310008": {
        out: [
          { label: "ספר הליקוטים", target: { series: "likkutei-torah", id: "4001381156" }, kind: "note", note: "5" },
          { label: "זוהר", target: null, url: "https://www.sefaria.org/Zohar", kind: "marei-makom" },
          { label: "javascript", url: "javascript:alert(1)", kind: "bogus" },
          { label: "", target: null, url: null },
          "junk",
        ],
        in: [{ label: "לקוטי שיחות", target: "likkutei-sichot/1301410067", note: "21" }],
        related: [{ label: "אותו ענין", target: { series: "tanya", id: "3401310006" }, reason: "נושא משותף", score: 7 }],
      },
      "3901370512": { out: [{ label: "x", target: { series: "Bad Slug!", id: "1" } }] },
    },
  };
  const n = R.normalizeReferences(raw);
  const u = R.lookup(n, "tanya", ["3401310008"]);
  eq(u.out.length, 3, "junk and empty items dropped");
  eq(u.out[0].target, { series: "likkutei-torah", id: "4001381156" });
  eq(u.out[1].url, "https://www.sefaria.org/Zohar");
  eq(u.out[1].kind, "marei-makom");
  eq(u.out[2].url, null, "javascript: URL stripped");
  eq(u.out[2].kind, "cite", "unknown kind → default");
  eq(u.in[0].target, { series: "likkutei-sichot", id: "1301410067" }, "string target form");
  eq(u.in[0].kind, "backlink");
  eq(u.related[0].score, 1, "score clamped to 0..1");
  // bare-id key works for any series; invalid target dropped but label kept
  const bare = R.lookup(n, "torah-or", ["3901370512"]);
  eq(bare.out.length, 1);
  eq(bare.out[0].target, null);

  // --- merge + dedupe ---
  const a = [R.normalizeItem({ label: "A", target: { series: "s", id: "1" }, note: "3" })];
  const b = [R.normalizeItem({ label: "A longer", target: { series: "s", id: "1" }, note: "7", url: "https://x.org/" }),
             R.normalizeItem({ label: "A", target: { series: "s", id: "1" }, note: "3" }),
             R.normalizeItem({ label: "ext", url: "https://x.org/p" }),
             R.normalizeItem({ label: "ext again", url: "https://x.org/p" }),
             R.normalizeItem({ label: "plain" }), R.normalizeItem({ label: "plain" })];
  const m = R.mergeItems(a, b);
  eq(m.length, 3, "same target / url / label collapse");
  eq(m[0].label, "A", "earlier source wins");
  eq(m[0].note, "3, 7", "note numbers joined, no duplicates");
  eq(m[0].url, "https://x.org/", "missing fields filled from later duplicate");
  eq(R.mergeItems(null, undefined, []).length, 0);

  console.log("references-adapter tests passed");
})().catch(e => { console.error(e); process.exit(1); });
