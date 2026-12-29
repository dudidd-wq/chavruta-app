/* חברותא · אפליקציה — עזרים כלליים. הכול בלי ספריות חיצוניות ובלי רשת. */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const NS = "http://www.w3.org/2000/svg";
/* append / prepend / replaceChildren מתעלמים מ־null ו־false (אחרת הדפדפן כותב ״null״ בטקסט) */
for (const m of ["append", "prepend", "replaceChildren"]) { const o = Element.prototype[m]; Element.prototype[m] = function (...a) { return o.apply(this, a.flat().filter(x => x != null && x !== false)); }; }
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** בונה אלמנט: h("div", {class:"x", onclick:fn}, child, ...) */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (k.startsWith("aria-") && typeof v === "boolean") { e.setAttribute(k, String(v)); continue; }   // aria-pressed / aria-checked: ״true״ / ״false״
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
function sv(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.append(e);
  return e;
}
const icon = (id, cls) => { const s = document.createElementNS(NS, "svg"); if (cls) s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true"); const u = document.createElementNS(NS, "use"); u.setAttribute("href", "#" + id); s.append(u); return s; };
const debounce = (fn, ms = 160) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---- עברית ---- */
const NUM = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
function gem(n) {
  let o = "";
  if (n === 15) o = "טו"; else if (n === 16) o = "טז";
  else for (const [v, c] of NUM) while (n >= v) { o += c; n -= v; }
  return o.length > 1 ? o.slice(0, -1) + "״" + o.slice(-1) : o + "׳";
}
const hebYear = y => gem(y - 5000);
const NIQ = /[֑-ׇ]/g;
function norm(s) {
  return String(s || "").replace(NIQ, "").replace(/־/g, " ").replace(/[׳״"'’]/g, "").replace(/[^א-ת0-9A-Za-z ]/g, " ").replace(/\s+/g, " ").trim();
}
/** עדכון תצוגת שם: בלי בס״ד פותח */
const cleanT = s => String(s || "").replace(/^בס["״]ד\.?\s*/, "").replace(/^בעזה["״]י\.?\s*/, "").trim();
const trunc = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };

/* ---- ניתוב ---- */
function encId(s) { return encodeURIComponent(s).replace(/%3A/gi, ":").replace(/%2C/gi, ","); }
function parseHash(hash = location.hash) {
  let s = hash.replace(/^#\/?/, "");
  const qi = s.indexOf("?");
  const q = new URLSearchParams(qi >= 0 ? s.slice(qi + 1) : "");
  if (qi >= 0) s = s.slice(0, qi);
  const seg = s.split("/").filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  return { seg, q, raw: hash };
}
let MODE = "read";
function mkHash(seg, q0, opts) {
  const q = Object.assign({}, q0 || {});
  if (!(opts && opts.nomode) && q.mode === undefined) q.mode = MODE;
  const qs = q ? Object.entries(q).filter(([, v]) => v !== "" && v != null && v !== false).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v === true ? "1" : v)).join("&") : "";
  return "#/" + seg.map(encId).join("/") + (qs ? "?" + qs : "");
}
function go(hash, replace) {
  if (replace) { history.replaceState(null, "", hash); window.dispatchEvent(new HashChangeEvent("hashchange")); }
  else location.hash = hash;
}
/** מעדכן את הכתובת בלי להפעיל ניתוב מחדש (לסנכרון מצב: סינון, גלילה) */
function quietHash(hash) { try { history.replaceState(null, "", hash); } catch (e) {} }

/* ---- העתקה ---- */
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); }
  catch (e) { const ta = h("textarea", { style: { position: "fixed", opacity: 0 } }); ta.value = s; document.body.append(ta); ta.select(); try { document.execCommand("copy"); } catch (_) {} ta.remove(); }
  toast("הקישור הועתק");
}
function absUrl(hash) { return location.href.replace(/#.*$/, "") + hash; }
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const ltr = s => h("bdi", { dir: "ltr" }, s);
const fmt = n => Number(n).toLocaleString("he-IL");

/** עוטף מזהים לטיניים (U-day2, G5, ChatGPT…) ב־bdi כדי שלא ישברו את סדר המשפט העברי */
function proseHtml(html) {
  return String(html || "").replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => tag ? tag : txt.replace(/(?<![A-Za-z0-9])((?:U-[A-Za-z0-9-]+)|(?:[A-Z]\d{1,2}(?:-\d+)?)|ChatGPT|Grok|Gemini|PASS(?: בתנאי)?|REVISE|COVERAGE\.md|STATUS\.md|excerpts\.json|map\.json|hb:\d+:\d+)(?![A-Za-z0-9])/g, (x) => x.includes("PASS בתנאי") ? '<bdi>' + x + '</bdi>' : '<bdi dir="ltr">' + x + '</bdi>'));
}

/* טבלאות רחבות בטלפון (אותה פונקציה כמו ב־tools/site/nav.js) */
function chvStackTables(root) {
  [].forEach.call((root || document).querySelectorAll('table'), function (t) {
    if (t.classList.contains('stack')) return;
    var ths = t.querySelectorAll('thead th'); if (ths.length < 4) return;
    var lab = [].map.call(ths, function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); });
    t.classList.add('stack'); if (lab[0] === '#' || lab[0] === '') t.classList.add('lead2');
    [].forEach.call(t.querySelectorAll('tbody tr'), function (tr) {
      var i = 0; [].forEach.call(tr.children, function (td) { if (lab[i] && !td.hasAttribute('data-label')) td.setAttribute('data-label', lab[i]); i += +(td.getAttribute('colspan') || 1); });
    });
  });
}

/* חברותא · טעינת נתונים. הנתונים נטענים בתגיות <script> (data/*.js) ולכן עובדים גם מ־file:// וגם מכל אחסון סטטי. */
const D = { chunks: {}, waiting: {}, loading: {}, loadedAt: {}, attempts: {} };
window.__D = (name, obj) => { D.chunks[name] = obj; D.loadedAt[name] = Date.now(); const waiting = D.waiting[name] || []; D.waiting[name] = []; waiting.forEach(f => f(obj)); };
function chunkFile(name) {
  if (name.startsWith("b:")) return `data/b-${name.slice(2)}.js`;
  if (name.startsWith("text/")) { const rb = dsRemoteTextBase(name.split("/")[1]); if (rb) return rb + "data/" + name + ".js"; }
  if (name.startsWith("canon/")) return dsBase("canon2") + "data/" + name.slice(6) + ".js";
  return `data/${name}.js`;
}
/* ---- מפת הכתובות המרכזית (data/data-sources.json): שכבות כבדות במאגרים נפרדים ב־GitHub Pages ---- */
const DS_FALLBACK = { nikud: "https://dudidd-wq.github.io/chavruta-nikud/", corr: "https://dudidd-wq.github.io/chavruta-corr/", text: "https://dudidd-wq.github.io/chavruta-text/", canon: { base: "https://dudidd-wq.github.io/chitas-reader/", route: "#/lib/{path}" }, canon2: { base: "https://dudidd-wq.github.io/chavruta-canon/", route: "#/canon/{path}" } };
const DS = { promise: null, cfg: null, remoteText: new Map() };
const dsSlash = u => String(u || "").replace(/\/?$/, "/");
function dsLoad() {
  if (!DS.promise) DS.promise = fetch("data/data-sources.json", { cache: "no-cache" })
    .then(r => (r.ok ? r.json() : null)).catch(() => null)
    .then(j => {
      DS.cfg = j && typeof j === "object" ? j : {};
      const tx = DS.cfg.text;
      if (tx && Array.isArray(tx.series)) for (const e of tx.series) {
        const slug = typeof e === "string" ? e : e && e.slug;
        if (slug) DS.remoteText.set(slug, { base: dsSlash((typeof e === "object" && e.base) || tx.base || DS_FALLBACK.text), entry: typeof e === "object" ? e : null });
      }
      return DS.cfg;
    });
  return DS.promise;
}
function dsBase(kind) {
  const v = DS.cfg && DS.cfg[kind];
  const fb = DS_FALLBACK[kind];
  const b = (typeof v === "string" ? v : v && v.base) || (typeof fb === "string" ? fb : fb && fb.base);
  return dsSlash(b);
}
/** בסיס כתובת לסדרת טקסט שיושבת במאגר chavruta-text, או null לסדרה מקומית */
function dsRemoteTextBase(slug) { const r = slug && DS.remoteText.get(slug); return r ? r.base : null; }
function loadChunk(name) {
  if (name === "new" && D.chunks[name] && Date.now() - D.loadedAt[name] > 300000) { delete D.chunks[name]; delete D.loading[name]; }
  if (D.chunks[name]) return Promise.resolve(D.chunks[name]);
  if (D.loading[name]) return D.loading[name];
  const attempt = D.attempts[name] || 0; D.attempts[name] = attempt + 1;
  D.loading[name] = new Promise((res, rej) => {
    if (/^(?:text|canon)\/[^/]+\//.test(name) && !DS.cfg) { dsLoad().then(() => startChunkLoad(name, res, rej, attempt), () => startChunkLoad(name, res, rej, attempt)); return; }
    startChunkLoad(name, res, rej, attempt);
  });
  return D.loading[name];
}
function startChunkLoad(name, res, rej, attempt) {
  {
    const s = document.createElement("script"); let settled = false;
    const removeWaiter = () => { D.waiting[name] = (D.waiting[name] || []).filter(f => f !== accept); };
    const accept = obj => { if (settled) return; settled = true; clearTimeout(timer); removeWaiter(); s.onerror = s.onload = null; res(obj); };
    const fail = () => {
      if (settled) return; settled = true; clearTimeout(timer); removeWaiter(); s.onerror = s.onload = null; s.remove();
      delete D.loading[name]; rej(new Error("לא ניתן לטעון " + chunkFile(name) + ". אפשר לנסות שוב."));
    };
    const timer = setTimeout(fail, 20000);
    (D.waiting[name] = D.waiting[name] || []).push(accept);
    const newsVersion = document.querySelector('meta[name="chavruta-news-version"]')?.content || "news";
    const query = new URLSearchParams();
    if (name === "book-covers") query.set("v", document.querySelector('meta[name="chavruta-book-covers-version"]')?.content || document.querySelector('script[src^="app.js?v="]')?.getAttribute("src")?.split("?v=")[1] || "covers-v1");
    if (name === "book-covers" && attempt) query.set("refresh", String(Math.floor(Date.now() / 60000)));
    if (name === "sheets") query.set("v", document.querySelector('meta[name="chavruta-sheets-version"]')?.content || "sheets");
    if (name === "learning") query.set("v", document.querySelector('meta[name="chavruta-learning-version"]')?.content || "learning");
    if (name === "new") query.set("v", newsVersion + "-" + Math.floor(Date.now() / 300000));
    if (name === "core" || name === "content-counts" || name === "tree" || name === "book-catalog" || /^tree-(?:u[0-9]+|t|years)$/.test(name)) query.set("v", document.querySelector('meta[name="chavruta-tree-version"]')?.content || "tree");
    if (name === "core" || name === "content-counts" || name === "links" || name === "search" || name === "parsha" || name.startsWith("topics") || name.startsWith("b:")) query.set("v", document.querySelector('meta[name="chavruta-corpus-version"]')?.content || document.querySelector('meta[name="chavruta-tree-version"]')?.content || "corpus");
    if (name === "cite-resolutions" || name.startsWith("cite-text-") || name === "kab-citers" || name === "kabbalah" || name === "corr-links" || name === "cite-backlinks" || name.startsWith("refs/") || name.startsWith("refs-in/")) query.set("v", document.querySelector('script[src^="app.js?v="]')?.getAttribute("src")?.split("?v=")[1] || "cite");
    if (name.startsWith("text/")) query.set("v", typeof ftVersion === "function" ? ftVersion(name) : "text");
    if (attempt) query.set("retry", String(attempt));
    const chunkSrc = chunkFile(name);
    const assetBase = /^https?:\/\//.test(chunkSrc) ? "" : (document.querySelector('meta[name="chavruta-asset-base"]') || {}).content || "";
    s.src = assetBase + chunkSrc + (query.size ? "?" + query : ""); s.async = true;
    s.onerror = fail;
    s.onload = () => { if (!settled) fail(); };
    document.head.append(s);
  }
}

const S = { core: null, nodes: new Map(), docs: new Map(), docList: [], links: null, selNode: null, edgesOut: new Map(), edgesIn: new Map() };
const CAT = {
  covered: { label: "מכוסה בביאור", short: "מכוסה", cls: "acc" },
  mentioned: { label: "מוזכר בלבד", short: "מוזכר בלבד", cls: "warn" },
  excluded: { label: "הושמט / מחוץ להיקף", short: "הושמט", cls: "mute" },
  notext: { label: "הטקסט אינו בידינו", short: "אין טקסט", cls: "bad" },
  gap: { label: "פער", short: "פער", cls: "bad" },
};
const CHAPTER = { 0: "פתיחות", 1: "פרק א", 2: "פרק ב", 3: "פרק ג", 4: "פרק ד", 5: "פרק ה", 6: "פרק ו" };
const EDGE_KIND = ["הפניה", "אותו ד״ה", "ביאור על", "נוסח אחר"];
const gcol = g => `var(--g${g == null || g < 0 ? "x" : g})`;
const GS = { 0: "בעש״ט והמגיד", 1: "אדה״ז", 2: "האמצעי", 3: "הצמח צדק", 4: "מהר״ש", 5: "הרש״ב", 6: "הריי״צ", 7: "הרבי", "-1": "לא זוהה" };
const GEN_IDS = [0, 1, 2, 3, 4, 5, 6, 7];
const TYPES = ["מאמר", "הנחה", "שיחה", "מכתב", "הגהות ורשימות"];
const CATS = ["covered", "mentioned", "excluded", "notext"];

/** Overlay the shared build-time counts onto core.site so every section reads the same numbers. */
function applyContentCounts(core, counts) {
  if (!core || !counts) return;
  core.site = core.site || {};
  core.site.tree = { units: counts.tree_units, series: counts.tree_series, rebbeim: counts.tree_rebbeim, built: counts.tree_built };
  if (counts.mapped_sources) core.site.sources = counts.mapped_sources;
  S.contentCounts = counts;
}

function initCore(core) {
  S.core = core;
  for (const n of core.nodes) S.nodes.set(n.id, n);
  S.docList = core.docs;
  for (const d of core.docs) S.docs.set(d.id, d);
  S.docByKey = new Map(); for (const d of core.docs) if (d.kind !== "dorot") S.docByKey.set(d.key, d);
  for (const e of core.edges) {
    (S.edgesOut.get(e[0]) || S.edgesOut.set(e[0], []).get(e[0])).push(e);
    (S.edgesIn.get(e[1]) || S.edgesIn.set(e[1], []).get(e[1])).push(e);
  }
  S.xref = core.xref || {};
  S.home = core.parsha;                   // פרשת הבית (בראשית): ספר ביאורים מלא
  S.par = null; setPar(S.home);
}
/* ---- פרשה נוכחית ----
   כל ביאור וכל פריט שייכים לפרשה (d.p / n.p). התצוגות (רשימת הביאורים, החקר, המקורות, הסטטוס) עובדות על הפרשה הנוכחית:
   S.verseDocs / S.chainDocs / S.dorotDocs / S.books / S.pnodes מתעדכנים ב־setPar. S.core.nodes ו־S.docList — כל הפרשיות יחד. */
const PAR_CACHE = new Map();
function docsOf(p) {
  let r = PAR_CACHE.get(p); if (r) return r;
  const ds = S.core.docs.filter(d => !isCalendarDoc(d) && (d.p || S.home) === p);
  const nodes = S.core.nodes.filter(n => n.gate !== "calendar" && (n.p || S.home) === p);
  const cats = {}; for (const n of nodes) cats[n.cat] = (cats[n.cat] || 0) + 1;
  r = { p, verse: ds.filter(d => d.kind === "verse").sort((a, b) => a.order - b.order), chain: ds.filter(d => d.kind === "chain").sort((a, b) => a.seq - b.seq),
    dorot: ds.filter(d => d.kind === "dorot"), books: ds.filter(d => d.kind !== "dorot").sort((a, b) => a.n - b.n), nodes, cats };
  PAR_CACHE.set(p, r); return r;
}
/** האם יש לפרשה ביאורים באפליקציה (בראשית, נח) — אחרת יש לה רק מיפוי מקורות מעץ הידע */
function hasDocs(p) { return !!p && docsOf(p).books.length > 0; }
function setPar(p) {
  if (!hasDocs(p)) p = S.par || S.home;
  if (p === S.par) return;
  const r = docsOf(p);
  S.par = p; S.verseDocs = r.verse; S.chainDocs = r.chain; S.dorotDocs = r.dorot; S.books = r.books; S.pnodes = r.nodes; S.pcats = r.cats;
  S.counts = { total: r.nodes.length, cats: r.cats };
}
const isHome = (p = S.par) => p === S.home;
/** הכתובת של עמוד הפרשה (בבראשית: #/biurim; בשאר: #/parsha/<שם>) כמקטעים */
const parRoot = (p = S.par) => isHome(p) ? ["biurim"] : ["parsha", p];
/** סדר הספר: יחידות כלליות, ואחר כך לפי פרקים ופסוקים (יחידות פסוק ושרשראות מעורבות).
   בפרשה שאין בה יחידות פסוק (נח): השרשראות לפי פרק הפסוק שלהן, ובסוף — שרשראות על פסוק מן ההפטרה או מספר אחר */
function bookGroups(p = S.par) {
  if (!isHome(p)) {
    const D = docsOf(p), by = new Map(), rest = [];
    for (const d of D.chain) { if (d.cv) (by.get(d.cv[0]) || by.set(d.cv[0], []).get(d.cv[0])).push(d); else rest.push(d); }
    const out = [...by].sort((a, b) => a[0] - b[0]).map(([c, ds]) => ({ id: "c" + c, title: "פרק " + gem(c).replace(/[׳״]/g, ""), sub: ds.length + (ds.length === 1 ? " שרשרת" : " שרשראות"), docs: ds.sort((a, b) => a.cv[1] - b.cv[1] || a.seq - b.seq) }));
    if (rest.length) out.push({ id: "x", title: "מן ההפטרה ומפסוקים אחרים", sub: "פסוק העוגן אינו בפרשה עצמה", docs: rest });
    return out;
  }
  const H = docsOf(p);
  const out = [{ id: "g", title: "נושאים כלליים ופתיחות", sub: "יחידות כלליות, פתיחות והפטרות", docs: [...H.verse.filter(d => !d.range), ...H.chain.filter(d => !d.cv)].sort((a, b) => a.n - b.n) }];
  const ch = S.core.torah.chapters;
  for (let c = 1; c <= 6; c++) {
    const docs = [];
    for (const d of H.verse) if (d.range && d.range[0] === c) docs.push([d.range[1], 0, d]);
    for (const d of H.chain) if (d.cv && d.cv[0] === c) docs.push([d.cv[1], 1, d]);
    docs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].n - b[2].n);
    out.push({ id: "c" + c, title: "פרק " + gem(c).replace(/[׳״]/g, ""), sub: ch[c].length + " פסוקים", docs: docs.map(x => x[2]) });
  }
  return out;
}
/** ביאורים אחרים החולקים פריטים עם ביאור נתון: [[docId, [nodeIds]]] לפי כמות */
function sharedDocs(did) {
  const mine = new Set((S.links?.d[did]) || []); const base = S.docs.get(did);
  const out = [];
  for (const [o, list] of Object.entries(S.links?.d || {})) {
    if (o === did) continue;
    const od = S.docs.get(o); if (!od) continue;
    if (base && ((base.kind === "chain" && od.kind === "dorot" && od.parent === base.id) || (base.kind === "dorot" && od.id === base.parent))) continue;
    const sh = list.filter(x => mine.has(x)); if (sh.length) out.push([o, sh]);
  }
  return out.sort((a, b) => b[1].length - a[1].length);
}
/** פריטים שכנים: חולקים יחידה/שרשרת עם הפריט */
function neighborsOf(n) {
  const keys = new Set([...(n.un || []), ...(n.ch || [])]);
  if (!keys.size) return [];
  return S.core.nodes.filter(o => o.id !== n.id && (o.un.some(k => keys.has(k)) || o.ch.some(k => keys.has(k))));
}
const getNode = id => S.nodes.get(id);
const getDoc = id => S.docs.get(id);
const loadDoc = id => loadChunk("b:" + id);
const loadLinks = () => S.links ? Promise.resolve(S.links) : loadChunk("links").then(l => (S.links = l));

const loadSearch = () => loadChunk("search");
let CITE_RES = null;
const loadCiteResolutions = () => CITE_RES ? Promise.resolve(CITE_RES) : loadChunk("cite-resolutions").then(d => (CITE_RES = d)).catch(() => (CITE_RES = { byNode: {}, byUrl: {} }));
function normalizeCiteUrl(url) {
  if (!url) return "";
  try { const u = new URL(url); const host = u.hostname.toLowerCase().replace(/^www\./, ""); return u.protocol + "//" + host + (u.pathname.replace(/\/$/, "") || "/") + u.search + u.hash; }
  catch (_) { return url; }
}
function lookupCiteRes(node, url) {
  const table = CITE_RES || {};
  if (node && table.byNode?.[node]) return table.byNode[node];
  const normalized = normalizeCiteUrl(url);
  if (normalized && table.byUrl?.[normalized]) return table.byUrl[normalized];
  if (url && table.byUrl?.[url]) return table.byUrl[url];
  return null;
}


function nodeTitle(n, max = 90) { return trunc(cleanT(n.t) || cleanT(n.ti) || n.id, max); }
function nodeYearLabel(n) { return n.ys || n.yw || n.yp || ""; }
function docShort(d) {
  if (d.kind === "dorot") return "שרשרת הדורות · " + (S.docs.get(d.parent)?.title || "");
  return d.title;
}
/** הפסוק בקיצור (לעמודת הפסוקים ברשימה): ״ו, ט״; לשרשרת שעוגנה אינו בפרשה — הספר בקיצור והפסוק הראשון */
const BOOK_ABBR = { "שיר השירים": "שה״ש", "מלכים א": "מל״א", "מלכים ב": "מל״ב", "שמואל א": "שמו״א", "שמואל ב": "שמו״ב", "דברי הימים א": "דהי״א", "דברי הימים ב": "דהי״ב" };
function anchorShort(d) {
  if (d.cv) return verseLabel(d.cv);
  const m = String(d.anchor || "").match(/(בראשית|שמות|ויקרא|במדבר|דברים|יהושע|שופטים|שמואל [אב]|מלכים [אב]|ישעיה|ירמיה|יחזקאל|הושע|יואל|עמוס|עובדיה|יונה|מיכה|נחום|חבקוק|צפניה|חגי|זכריה|מלאכי|תהלים|משלי|איוב|שיר השירים|רות|איכה|קהלת|אסתר|דניאל|עזרא|נחמיה|דברי הימים [אב]) ([א-ת]{1,3}, [א-ת]{1,3}(?:[–-][א-ת]{1,3})?)/);
  return m ? (BOOK_ABBR[m[1]] || m[1]) + " " + m[2] : "";
}
function verseLabel(r) {
  if (!r) return "";
  const [c1, v1, c2, v2] = r;
  if (c1 === c2) return `${gem(c1).replace(/[׳״]/g, "")}, ${gem(v1).replace(/[׳״]/g, "")}${v2 !== v1 ? "–" + gem(v2).replace(/[׳״]/g, "") : ""}`;
  return `${gem(c1).replace(/[׳״]/g, "")}, ${gem(v1).replace(/[׳״]/g, "")}–${gem(c2).replace(/[׳״]/g, "")}, ${gem(v2).replace(/[׳״]/g, "")}`;
}
function isCalendarDoc(d) { return d?.gate === "calendar" && !!d.occasion; }
function docContext(d) {
  return isCalendarDoc(d) ? { label: d.occasion, href: mkHash(["learn", "calendar"]), print: "חברותא · " + d.occasion }
    : { label: "פרשת " + (d.p || S.home), href: parshaHrefOf(d.p || S.home), print: "חברותא · פרשת " + (d.p || S.home) };
}
function readerBooks(d) {
  return isCalendarDoc(d) ? S.core.docs.filter(x => isCalendarDoc(x) && x.occasion === d.occasion && x.kind !== "dorot") : S.books;
}
function docWhere(d) {
  if (isCalendarDoc(d)) return d.kind === "dorot" ? d.occasion + " · שרשרת הדורות" : d.occasion;
  if (d.kind === "verse") return d.range ? "בראשית " + verseLabel(d.range) : "יחידה כללית";
  if (d.kind === "chain") return d.anchor;
  return "שרשרת הדורות";
}
/** כל המסמכים (47 ביאורים) שבהם הפריט משויך — [docId, parts[]] */
function docsOfNode(id) { return (S.links?.n[id]) || []; }
function stateClass(st) { return st === "PASS" ? "ok" : st === "PASS בתנאי" ? "warn" : "warn"; }


/* Personal reading environment. The dialog is rendered only when requested. */
const READING_SETUP_KEY = "chavruta-reading-setup-v1";
let readingSetupDismissed = false;
function readingSetupPending() { return !readingSetupDismissed && !lsGet(READING_SETUP_KEY); }
function completeReadingSetup() {
  readingSetupDismissed = true; lsSet(READING_SETUP_KEY, "done");
  const anchor = captureAnchor();
  document.querySelectorAll(".reading-setup-invite").forEach(el => el.remove());
  requestAnimationFrame(() => restoreAnchor(anchor));
}
function readingSetupInvite() {
  if (!readingSetupPending()) return null;
  return h("aside", { class: "reading-setup-invite no-print", "aria-label": "התאמת הקריאה הראשונה" },
    h("div", null, h("h2", null, "סביבת לימוד שנוחה לך"), h("p", null, "בחירה קצרה של גופן, גודל וצבעים — ואפשר להתחיל ללמוד.")),
    h("div", { class: "reading-setup-actions" },
      h("button", { type: "button", class: "btn", onclick: () => openReadingPreferences({ quickStart: true }) }, "להתאמת הקריאה"),
      h("button", { type: "button", class: "linkbtn", onclick: completeReadingSetup }, "אפשר גם אחר כך")));
}
function openReadingPreferences(options = {}) {
  const P = window.chavrutaPreferences;
  if (!P) return;
  document.getElementById("reading-preferences")?.close();
  const dialog = h("dialog", { id: "reading-preferences", class: "reading-preferences no-print", "aria-labelledby": "chv-preferences-title" });
  const markup = "    <section class=\"reading-preferences-content\" id=\"reading-preferences-content\" aria-labelledby=\"chv-preferences-title\">\n      <div class=\"chv-preferences-heading\"><div><h2 id=\"chv-preferences-title\">סביבת הלימוד שלי</h2><p class=\"chv-pref-status\" role=\"status\" aria-live=\"polite\">כל שינוי מופיע מיד בקריאה.</p><p class=\"chv-pref-error\" role=\"alert\" hidden></p></div><div class=\"chv-heading-actions\"><button type=\"button\" data-action=\"type\">סיום התאמה</button><button type=\"button\" data-action=\"quick-start\">התאמה מהירה</button></div></div>\n      <section class=\"chv-quick-preview\" aria-label=\"תצוגת קריאה מקדימה\" hidden><p>אפשר ללמוד בקצב שלך, בגופן ובצבעים שנוחים לך. התצוגה מתעדכנת עם כל בחירה.</p></section>\n      <div class=\"chv-pref-columns\">\n        <details open><summary>אותיות וריווח</summary><div class=\"chv-pref-fields\">\n          <label class=\"chv-quick-control\">גופן הקריאה<select data-pref=\"family\"><option value=\"noto\">נוטו סריף עברית</option><option value=\"frank\">פרנק ריהל ליברה</option><option value=\"ezra\">עזרא SIL — כולל טעמים</option><option value=\"david\">דוד ליברה</option><option value=\"cardo\">קרדו — כולל טעמים</option><option value=\"assistant\">אסיסטנט</option><option value=\"noto-rashi\">נוטו רש״י</option><option value=\"arial\">Arial — מהמכשיר</option><option value=\"narkisim\">Narkisim — אם מותקן</option><option value=\"times\">Times New Roman — אם מותקן</option></select></label>\n          <label class=\"chv-quick-control\" for=\"chv-pref-font\">גודל האות <output aria-hidden=\"true\" data-value=\"font\">21</output><input type=\"range\" min=\"16\" max=\"36\" step=\"1\" value=\"21\" data-setting=\"font\" data-pref=\"font\" id=\"chv-pref-font\"></label>\n          <label>משקל האות<select data-pref=\"weight\"><option value=\"400\">רגיל</option><option value=\"500\">מודגש מעט</option></select></label>\n          <label for=\"chv-pref-leading\">מרווח בין שורות <output aria-hidden=\"true\" data-value=\"leading\">1.9</output><input type=\"range\" min=\"1.35\" max=\"2.5\" step=\"0.05\" value=\"1.9\" data-pref=\"leading\" id=\"chv-pref-leading\"></label>\n          <label for=\"chv-pref-paragraph\">מרווח בין פסקאות <output aria-hidden=\"true\" data-value=\"paragraph\">1</output><input type=\"range\" min=\"0.4\" max=\"2.5\" step=\"0.1\" value=\"1\" data-pref=\"paragraph\" id=\"chv-pref-paragraph\"></label>\n          <label for=\"chv-pref-word\">מרווח בין מילים <output aria-hidden=\"true\" data-value=\"word\">0</output><input type=\"range\" min=\"0\" max=\"0.5\" step=\"0.025\" value=\"0\" data-pref=\"word\" id=\"chv-pref-word\"></label>\n          <label for=\"chv-pref-letter\">מרווח בין אותיות <output aria-hidden=\"true\" data-value=\"letter\">0</output><input type=\"range\" min=\"0\" max=\"0.12\" step=\"0.01\" value=\"0\" data-pref=\"letter\" id=\"chv-pref-letter\"></label>\n          <p class=\"chv-pref-caption\">פסקאות התוכן מוצגות תמיד ביישור לשני הצדדים.</p>\n        </div></details>\n        <details><summary>צבעים ותאורה</summary><div class=\"chv-pref-fields\">\n          <label class=\"chv-quick-control\">תאורה<select data-pref=\"theme\"><option value=\"system\">לפי המכשיר</option><option value=\"light\">בהירה</option><option value=\"dark\">כהה</option></select></label>\n          <div class=\"chv-pref-wide chv-quick-control\"><span>ערכת צבעים</span><div class=\"chv-palette-choices\" role=\"group\" aria-label=\"ערכת צבעים\"><button type=\"button\" data-palette=\"sefer\" aria-pressed=\"true\" >ספר</button><button type=\"button\" data-palette=\"techelet\" aria-pressed=\"false\" >תכלת</button><button type=\"button\" data-palette=\"zayit\" aria-pressed=\"false\" >זית</button><button type=\"button\" data-palette=\"dyo\" aria-pressed=\"false\" >ניגודיות</button></div></div>\n          <p class=\"chv-pref-caption chv-pref-wide\">הצבעים האישיים נשמרים בנפרד לתאורה בהירה וכהה. בחירת ערכה מחליפה את הצבעים האישיים.</p>\n          <label class=\"chv-color-field\">רקע הקריאה<input type=\"color\" data-color=\"paper\" value=\"#faf7f0\"></label>\n          <label class=\"chv-color-field\">צבע האותיות<input type=\"color\" data-color=\"ink\" value=\"#26211b\"></label>\n          <label class=\"chv-color-field\">קישורים והדגשות<input type=\"color\" data-color=\"accent\" value=\"#76283a\"></label>\n          <label class=\"chv-color-field\">רקע המקור<input type=\"color\" data-color=\"surface\" value=\"#fffdf9\"></label>\n          <label class=\"chv-color-field\">רקע הציטוט הנבחר<input type=\"color\" data-color=\"soft\" value=\"#f1e3e1\"></label>\n          <div class=\"chv-contrast chv-pref-wide\"><span class=\"chv-contrast-text\" aria-live=\"polite\"></span><button type=\"button\" data-personal=\"repair-contrast\"  hidden>שיפור ניגודיות</button></div>\n        </div></details>\n        <details><summary>פריסה ומקורות</summary><div class=\"chv-pref-fields\">\n          <label for=\"chv-pref-width\">רוחב שורת הקריאה <output aria-hidden=\"true\" data-value=\"width\">66 תווים בקירוב</output><input type=\"range\" min=\"40\" max=\"100\" step=\"2\" value=\"66\" data-pref=\"width\" id=\"chv-pref-width\"></label>\n          <label for=\"chv-pref-margin\">שוליים <output aria-hidden=\"true\" data-value=\"margin\">30</output><input type=\"range\" min=\"12\" max=\"64\" step=\"2\" value=\"30\" data-pref=\"margin\" id=\"chv-pref-margin\"></label>\n          <label>פתיחת מקור<select data-pref=\"sourcePlace\"><option value=\"auto\">לצד הטקסט, ובנייד מתחת לציטוט</option><option value=\"inline\">תמיד מתחת לציטוט</option></select></label>\n          <label class=\"chv-check\"><input type=\"checkbox\" data-pref=\"toc\" checked> תוכן עניינים</label>\n          <label class=\"chv-check\"><input type=\"checkbox\" data-pref=\"focus\"> מיקוד בקריאה</label>\n          <label class=\"chv-check\"><input type=\"checkbox\" data-pref=\"quoteTint\" checked> רקע לאזורי ציטוט</label>\n          <label class=\"chv-check chv-pref-wide\"><input type=\"checkbox\" data-pref=\"sourceLinked\" checked> אותם גופן, גודל וריווח גם במקור</label>\n          <div class=\"chv-source-prefs chv-pref-wide\" hidden><label>גופן המקור<select data-pref=\"sourceFamily\"><option value=\"noto\">נוטו סריף עברית</option><option value=\"frank\">פרנק ריהל ליברה</option><option value=\"ezra\">עזרא SIL — כולל טעמים</option><option value=\"david\">דוד ליברה</option><option value=\"cardo\">קרדו — כולל טעמים</option><option value=\"assistant\">אסיסטנט</option><option value=\"noto-rashi\">נוטו רש״י</option><option value=\"arial\">Arial — מהמכשיר</option><option value=\"narkisim\">Narkisim — אם מותקן</option><option value=\"times\">Times New Roman — אם מותקן</option></select></label><label for=\"chv-pref-sourceFont\">גודל המקור <output aria-hidden=\"true\" data-value=\"sourceFont\">20</output><input type=\"range\" min=\"16\" max=\"36\" step=\"1\" value=\"20\" data-pref=\"sourceFont\" id=\"chv-pref-sourceFont\"></label><label for=\"chv-pref-sourceLeading\">מרווח שורות במקור <output aria-hidden=\"true\" data-value=\"sourceLeading\">1.85</output><input type=\"range\" min=\"1.35\" max=\"2.5\" step=\"0.05\" value=\"1.85\" data-pref=\"sourceLeading\" id=\"chv-pref-sourceLeading\"></label></div>\n        </div></details>\n        <details><summary>הסביבות השמורות שלי</summary><div class=\"chv-pref-fields\">\n          <label class=\"chv-pref-wide\">שם לסביבה<input type=\"text\" class=\"chv-profile-name\" maxlength=\"40\" placeholder=\"למשל: לימוד ערב\"></label>\n          <button type=\"button\" data-personal=\"save-profile\" >שמירת סביבה חדשה</button>\n          <label class=\"chv-pref-wide\">סביבה שמורה<select class=\"chv-profile-select\"><option value=\"\">בחירת סביבה</option></select></label>\n          <div class=\"chv-pref-actions chv-pref-wide\"><button type=\"button\" data-personal=\"update-profile\"  disabled>עדכון הסביבה שנבחרה</button><button type=\"button\" data-personal=\"delete-profile\"  disabled>מחיקה</button></div>\n          <div class=\"chv-pref-actions chv-pref-wide\"><button type=\"button\" data-personal=\"export\" >ייצוא העדפות</button><label class=\"chv-import\">ייבוא העדפות<input type=\"file\" accept=\"application/json,.json\" class=\"chv-import-file\"></label></div>\n          <p class=\"chv-pref-caption chv-pref-wide\">השמירה היא בדפדפן הזה. להעברה למכשיר אחר אפשר לייצא ולייבא את ההעדפות.</p>\n        </div></details>\n      </div>\n      <div class=\"chv-quick-actions\" hidden><button type=\"button\" data-action=\"type\">נוח לי, אפשר ללמוד</button><button type=\"button\" data-action=\"all-settings\">כל אפשרויות ההתאמה</button><p class=\"chv-pref-caption\">ההעדפות נשמרות בדפדפן הזה. אפשר לחזור להתאמה דרך הכפתור שבראש האתר.</p></div>\n      <div class=\"chv-preferences-footer\"><button type=\"button\" data-personal=\"reset\" >חזרה לעיצוב המקורי</button><button type=\"button\" data-personal=\"undo-reset\"  hidden>ביטול האיפוס</button><span>נוסח הלימוד נשאר כפי שהוא.</span></div>\n    </section>\n";
  dialog.append(h("div", { html: markup }));
  const shortcuts = h("nav", { class: "reading-shortcuts", "aria-label": "מצב לימוד וקישורי האתר" }, h("div", { class: "modesw sm", role: "radiogroup", "aria-label": "מצב עבודה" }, ...MODES.map(m => { const button = modeBtn(m); button.addEventListener("click", () => dialog.close()); return button; })));
  for (const [label, target] of [["הלימוד שלי", "study"], ["מחברת הלימוד והגיבוי", "notebook"], ["לקריאה בהמשך", "later"], ["המקורות שלי", "saved"], ["סטטוס הביאורים", "status"], ["כיסוי המפה", "coverage"], ["מפתח עניינים", "topics"], ["אודות ושיטת העבודה", "about"]]) shortcuts.append(h("a", { href: mkHash([target]), onclick: () => dialog.close() }, label));
  shortcuts.append(h("a", { href: "status.html", onclick: () => dialog.close() }, "מצב המערכת"));
  shortcuts.append(h("button", { type: "button", onclick: () => { dialog.close(); requestAnimationFrame(showHelp); } }, "קיצורי מקלדת"));
  dialog.append(shortcuts);
  document.body.append(dialog);
  let state = P.get(), selected = "", undo = null;
  const query = selector => dialog.querySelector(selector);
  const all = selector => Array.from(dialog.querySelectorAll(selector));
  const message = (text, error = false) => { const el = query(error ? ".chv-pref-error" : ".chv-pref-status"); el.textContent = text; if (error) el.hidden = false; else query(".chv-pref-error").hidden = true; };
  const savedMessage = text => message(P.storageAvailable() ? text : "השינויים פעילים כעת, אך לא נשמרו בדפדפן. לשמירה אפשר לייצא את ההעדפות.");
  function change(action) {
    const anchor = captureAnchor(); action();
    requestAnimationFrame(() => restoreAnchor(anchor));
    savedMessage("ההעדפות נשמרות אוטומטית בדפדפן הזה.");
  }
  for (const key of ["family", "sourceFamily"]) {
    const select = query('[data-pref="' + key + '"]'); select.replaceChildren();
    for (const [id, font] of Object.entries(P.model.fonts)) select.append(h("option", { value: id }, font.label));
  }
  function render() {
    state = P.get();
    all("[data-pref]").forEach(input => { if (input.type === "checkbox") input.checked = state[input.dataset.pref]; else input.value = String(state[input.dataset.pref]); });
    all("[data-value]").forEach(out => { const key = out.dataset.value; out.textContent = key === "width" ? state.width + " תווים בקירוב" : ["font", "sourceFont", "margin"].includes(key) ? state[key] + " px" : key === "paragraph" ? Number(state[key].toFixed(2)) + " × גודל אות" : Number(state[key].toFixed(3)); });
    all("[data-palette]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.palette === state.palette)));
    const colors = P.colors(); all("[data-color]").forEach(input => input.value = colors[input.dataset.color]);
    const low = P.score(colors) < 4.5;
    query(".chv-contrast-text").textContent = low ? "הניגודיות נמוכה; ייתכן שהטקסט יהיה קשה לקריאה." : "ניגודיות הטקסט והקישורים טובה.";
    query('[data-personal="repair-contrast"]').hidden = !low;
    query(".chv-source-prefs").hidden = state.sourceLinked;
    const select = query(".chv-profile-select"); select.replaceChildren(h("option", { value: "" }, "בחירת סביבה"));
    for (const profile of P.profiles()) select.append(h("option", { value: profile.id }, profile.name));
    if (!P.profiles().some(x => x.id === selected)) selected = "";
    select.value = selected;
    for (const action of ["update-profile", "delete-profile"]) query('[data-personal="' + action + '"]').disabled = !selected;
  }
  all("[data-pref]").forEach(input => input.addEventListener(input.type === "range" ? "input" : "change", () => {
    const value = input.type === "checkbox" ? input.checked : input.type === "range" ? Number(input.value) : input.value;
    change(() => P.update({ [input.dataset.pref]: value }));
  }));
  all("[data-color]").forEach(input => input.addEventListener("input", () => { const custom = P.get().custom; custom[P.tone()][input.dataset.color] = input.value; change(() => P.update({ custom })); }));
  all("[data-palette]").forEach(button => button.addEventListener("click", () => change(() => P.update({ palette: button.dataset.palette, custom: { light: {}, dark: {} } }))));
  all('[data-action="type"]').forEach(button => button.addEventListener("click", () => { completeReadingSetup(); dialog.close(); }));
  function quickStart(on) {
    dialog.classList.toggle("reading-quickstart", on);
    query("#chv-preferences-title").textContent = on ? "ניצור סביבה שנוחה לך" : "סביבת הלימוד שלי";
    query(".chv-quick-preview").hidden = !on;
    query(".chv-quick-actions").hidden = !on;
    all('[data-action="type"]').forEach(b => b.textContent = on ? "נוח לי, אפשר ללמוד" : "סיום התאמה");
    if (on) all(".chv-pref-columns > details").slice(0, 2).forEach(el => el.open = true);
  }
  query('[data-action="quick-start"]').addEventListener("click", () => { quickStart(true); query('[data-action="type"]').focus(); });
  query('[data-action="all-settings"]').addEventListener("click", () => { quickStart(false); query('[data-action="type"]').focus(); });
  query(".chv-profile-select").addEventListener("change", e => { selected = e.target.value; const profile = P.profiles().find(x => x.id === selected); if (profile) { query(".chv-profile-name").value = profile.name; change(() => P.update(profile.prefs)); } else render(); });
  all("[data-personal]").forEach(button => button.addEventListener("click", () => {
    const action = button.dataset.personal;
    if (action === "reset") { undo = P.get(); change(() => P.reset()); query('[data-personal="undo-reset"]').hidden = false; }
    if (action === "undo-reset" && undo) { change(() => P.update(undo)); undo = null; button.hidden = true; }
    if (action === "repair-contrast") change(() => P.repair());
    if (action === "save-profile" || action === "update-profile") {
      try { selected = P.saveProfile(query(".chv-profile-name").value, action === "update-profile" ? selected : null); render(); savedMessage("סביבת הלימוד נשמרה."); }
      catch (e) { message(e.message === "profile-limit" ? "אפשר לשמור עד שמונה סביבות. ניתן לעדכן סביבה קיימת." : "יש לתת שם לסביבת הלימוד.", true); }
    }
    if (action === "delete-profile") { P.removeProfile(selected); selected = ""; render(); savedMessage("הסביבה השמורה נמחקה."); }
    if (action === "export") {
      const url = URL.createObjectURL(new Blob([JSON.stringify(P.exportData(), null, 2)], { type: "application/json" }));
      const link = h("a", { href: url, download: "chavruta-reading-preferences.json" }); dialog.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }));
  query(".chv-import-file").addEventListener("change", async e => {
    const file = e.target.files?.[0]; if (!file) return;
    try { if (file.size > 32768) throw Error("size"); const data = JSON.parse(await file.text()); selected = ""; change(() => P.importData(data)); savedMessage("ההעדפות יובאו והוחלו על סביבת הלימוד."); }
    catch (_) { message("לא ניתן לייבא את הקובץ. בחר קובץ העדפות שיוצא מחברותא.", true); }
    finally { e.target.value = ""; }
  });
  const unsubscribe = P.subscribe(render);
  dialog.addEventListener("keydown", e => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    const controls = Array.from(dialog.querySelectorAll("button,a[href],input,select,summary")).filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
      e.preventDefault(); first.focus();
    }
  });
  dialog.addEventListener("close", () => { unsubscribe(); document.getElementById("disp-btn")?.setAttribute("aria-expanded", "false"); dialog.remove(); document.getElementById("disp-btn")?.focus({ preventScroll: true }); }, { once: true });
  dialog.addEventListener("click", e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
  render(); quickStart(options.quickStart === true); dialog.showModal(); document.getElementById("disp-btn")?.setAttribute("aria-expanded", "true");
}

/* חברותא · מעטפת: סרגל עליון, מתג מצבי עבודה, העדפות תצוגה, ניתוב, קיצורי מקלדת, גיליון תחתון */
const VIEWS = {};
let routeSeq = 0;
const R = { cur: { seg: [], q: new URLSearchParams() }, view: null, ctx: null };
const MODE_KEY = "chavruta-mode";
const MODES = [
  { id: "read", n: 1, label: "קריאה", icon: "n-read", hint: "קריאה רציפה בעמודה אחת, הערות בשוליים" },
  { id: "links", n: 2, label: "קשרים", icon: "n-links", hint: "לוח קשרים לכל קטע, ציטוט או פריט שנבחר" },
  { id: "research", n: 3, label: "חקר", icon: "n-research", hint: "שלשלת דורות, מטריצת פסוק × דורות ומפה" },
];
const SelListeners = new Set();
function selectNode(id, opts = {}) { S.selNode = id || null; for (const f of SelListeners) f(id, opts); }

/* ---------- טולטיפ קל (ריחוף מעל פריט) ---------- */
let tipEl;
function showTip(html, x, y) {
  if (!tipEl) { tipEl = h("div", { class: "tip", role: "tooltip" }); document.body.append(tipEl); }
  tipEl.innerHTML = html; tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect();
  let left = x + 12, top = y + 16;
  if (left + r.width > innerWidth - 8) left = x - r.width - 12;
  if (left < 8) left = 8;
  if (top + r.height > innerHeight - 8) top = y - r.height - 12;
  tipEl.style.left = left + "px"; tipEl.style.top = top + "px";
}
function hideTip() { if (tipEl) tipEl.hidden = true; }

/* ---------- תפריטים צפים ---------- */
let menuEl = null, menuBtn = null;
function closeMenu() { menuEl?.remove(); menuEl = null; menuBtn?.setAttribute("aria-expanded", "false"); menuBtn = null; }
function openMenu(btn, content, cls) {
  if (menuBtn === btn) { closeMenu(); return; }
  closeMenu();
  menuEl = h("div", { class: "menu " + (cls || ""), role: "menu" }, content); menuBtn = btn; btn.setAttribute("aria-expanded", "true");
  document.body.append(menuEl);
  const r = btn.getBoundingClientRect(), w = menuEl.offsetWidth;
  const left = clamp(r.left + (r.width - w) / 2, 8, innerWidth - w - 8);
  menuEl.style.left = left + "px";
  const below = r.bottom + 6, h2 = menuEl.offsetHeight;
  menuEl.style.top = (below + h2 > innerHeight - 70 && r.top > h2 + 12 ? r.top - h2 - 6 : below) + "px";
  menuEl.querySelector("button,a")?.focus({ preventScroll: true });
}
document.addEventListener("mousedown", e => { if (menuEl && !menuEl.contains(e.target) && !menuBtn?.contains(e.target)) closeMenu(); });

/* ---------- העדפות תצוגה ---------- */
const FS = [18, 20, 22];
function applyPrefs() { window.chavrutaPreferences.apply(); }
function setFont(id) { window.chavrutaPreferences.update({ family: id }); }
function setJustify(on) { window.chavrutaPreferences.update({ alignment: on ? "justify" : "right" }); }
function setFs(i) { window.chavrutaPreferences.update({ font: FS[clamp(i, 0, 2)] }); }
function displayMenu() { openReadingPreferences(); }
function pdfMenu() {
  const box = h("div", { class: "menu-body" });
  const add = (label, sub, fn) => box.append(h("button", { class: "menu-item", onclick: () => { closeMenu(); fn(); } }, h("b", null, label), sub ? h("small", null, sub) : null));
  if (R.view === "biur" && RD.meta) {
    const d = RD.meta;
    add("הפרק הנוכחי", RD.cur ? partTitle(RD.data, RD.cur) : "", () => window.chavrutaExport.printDoc(d, RD.cur || d.parts[0].id));
    add("הביאור כולו", trunc(d.title, 46), () => window.chavrutaExport.printDoc(d, "all"));
  }
  if (isHome()) {          // הספר המלא — לפרשת הבית בלבד
    add("הפרשה כולה כספר", "שער, תוכן עניינים וכל 47 הביאורים", () => window.chavrutaExport.printBook({ dorot: true }));
    add("הספר בלי שרשראות הדורות", "47 הביאורים בלבד", () => window.chavrutaExport.printBook({ dorot: false }));
  }
  if (R.view === "search") add("תוצאות החיפוש", "", () => $("#export-results")?.click());
  return box;
}

/* ---------- סרגל עליון, מצבים ---------- */
/* bn: 1 — מופיע בסרגל התחתון בנייד; main: false — לא בסרגל העליון (חיפוש קבוע בכלי הסרגל). */
const NAVITEMS = [
  { id: "home", icon: "n-home", label: "ראשי", bn: 1, href: () => mkHash(["home"]) },
  { id: "read", icon: "n-read", label: "ספרייה", bn: 1, href: () => mkHash(["read"]) },
  { id: "learn", icon: "n-gates", label: "ביאורים", bn: 1, href: () => mkHash(["learn"]) },
  { id: "tree", icon: "n-tree", label: "עץ וזמן", href: () => mkHash(["tree"]) },
  { id: "topics", icon: "n-topics", label: "מפתח", href: () => mkHash(["topics"]) },
  { id: "new", icon: "n-new", label: "מה חדש", href: () => mkHash(["new"]) },
  { id: "search", icon: "n-search", label: "חיפוש", bn: 1, main: false, act: () => openPalette(), kbd: "/" },
];
/** פירורי לחם תחת «ביאורים» (שלב 4): דפי שיעור, לימוד יומי, הלימוד שלי וספר הביאורים. */
function learnCrumbs(...tail) {
  const parts = [h("a", { href: mkHash(["learn"]) }, "ביאורים")];
  for (const item of tail) {
    if (!item) continue;
    parts.push(h("span", { "aria-hidden": "true" }, "›"));
    parts.push(typeof item === "string" ? h("span", { "aria-current": "page" }, item) : item);
  }
  return h("nav", { class: "crumbs", "aria-label": "מיקום" }, ...parts);
}
function viewToNav(v) {
  return {
    home: "home",
    read: "read", books: "read",
    learn: "learn", biurim: "learn", biur: "learn", parsha: "learn",
    sheets: "learn", daily: "learn", study: "learn", notebook: "learn", saved: "learn",
    tree: "tree", sources: "tree", item: "tree",
    topics: "topics",
    new: "new", later: "new",
    search: "search",
    status: "", coverage: "", closure: "", about: "",
  }[v] ?? "";
}
function buildHistoryNavigation() {
  const host = $("#historynav"); if (!host || host.dataset.ready) return;
  host.dataset.ready = "1";
  const back = h("button", { type: "button", class: "history-arrow", "aria-label": "אחורה לעמוד הקודם", title: "אחורה לעמוד הקודם", onclick: () => history.back() }, icon("n-back"));
  const forward = h("button", { type: "button", class: "history-arrow history-forward", "aria-label": "קדימה לעמוד הבא", title: "קדימה לעמוד הבא", onclick: () => history.forward() }, icon("n-back"));
  const sync = () => {
    const nav = window.navigation;
    back.disabled = typeof nav?.canGoBack === "boolean" ? !nav.canGoBack : history.length < 2;
    forward.disabled = typeof nav?.canGoForward === "boolean" ? !nav.canGoForward : false;
  };
  host.append(back, forward);
  window.navigation?.addEventListener?.("currententrychange", sync);
  for (const event of ["hashchange", "popstate", "pageshow"]) window.addEventListener(event, sync);
  sync();
}
function modeBtn(m) {
  return h("button", { class: "mode-btn", role: "radio", "aria-checked": m.id === MODE, "data-mode": m.id, title: `${m.hint} (${m.n})`, onclick: () => setMode(m.id) }, icon(m.icon), h("span", { class: "lbl" }, m.label));
}
/** הפרשה של התצוגה הנוכחית: עמוד פרשה → הפרשה; ביאור → הפרשה שלו; פריט → הפרשה שלו; רשימת הביאורים → פרשת הבית;
   המקורות והסטטוס → הפרשה שנבחרה (?p=…) או הנוכחית; עץ הידע, לימוד יומי וכו׳ → אין */
function curParsha() {
  const { seg: p, q } = parseHash(), home = S.core?.parsha || "בראשית";
  if (p[0] === "parsha" && p[1]) return p[1];
  if (p[0] === "tree" && p[1] === "p" && p[2]) return p[2];
  if (p[0] === "biur") { const d = getDoc(p[1]); return isCalendarDoc(d) ? null : d?.p || home; }
  if (p[0] === "item") { const n = getNode(p.slice(1).join("/")); return isCalendarDoc(n) ? null : n?.p || home; }
  if (p[0] === "biurim") return home;
  if (["sources", "status", "coverage", "closure"].includes(p[0])) return (hasDocs(q.get("p")) && q.get("p")) || S.par || home;
  return null;
}
/* בורר הפרשה (<details id="psw">, נבנה ב־tools/site/chrome.py): מסמן את הפרשה הנוכחית ונסגר בבחירה, בלחיצה בחוץ וב־Esc */
function buildParshaSel() {
  const d = $("#psw"); if (!d || d.dataset.ready) return; d.dataset.ready = "1";
  const sync = () => {
    const cur = curParsha();
    $$("a[data-parsha]", d).forEach(a => { if (a.dataset.parsha === cur) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const l = $(".psw-l", d); if (l) l.replaceChildren(...(cur ? [h("span", { class: "psw-p" }, "פרשת "), cur] : ["הפרשיות"]));
    d.querySelector("summary")?.setAttribute("aria-label", "בחירת פרשה (כעת: " + (cur ? "פרשת " + cur : "הפרשיות") + ")");
    d.open = false;
  };
  window.addEventListener("hashchange", sync); sync();
  d.addEventListener("click", e => { if (e.target.closest("a")) d.open = false; });
  document.addEventListener("click", e => { if (d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && d.open) { d.open = false; d.querySelector("summary")?.focus(); } });
}
function buildChrome() {
  buildHistoryNavigation();
  const nav = $("#mainnav"); nav.textContent = "";
  for (const it of NAVITEMS) {
    if (it.main === false) continue;
    nav.append(h(it.act ? "button" : "a", { class: "nav-i", "data-nav": it.id, href: it.act ? null : it.href(), onclick: it.act ? it.act : null, title: it.kbd ? "קיצור: " + it.kbd : it.label, "aria-label": it.label }, icon(it.icon), h("span", { class: "lbl", "aria-hidden": "true" }, it.label)));
  }
  const tools = $(".tools");
  if (tools && !tools.querySelector("#search-btn")) {
    tools.prepend(h("button", { type: "button", class: "tool", id: "search-btn", "aria-label": "חיפוש באתר", title: "חיפוש (קיצור: /)", onclick: () => openPalette() }, icon("n-search"), h("span", { class: "lbl" }, "חיפוש בספרים ובביאורים"), h("kbd", { class: "search-kbd", "aria-hidden": "true" }, "/")));
  }
  buildBottomNav();
  const ms = $("#modesw"); ms.textContent = ""; for (const m of MODES) ms.append(modeBtn(m));
  $("#disp-btn").addEventListener("click", () => { closeMenu(); openReadingPreferences(); });
  $("#pdf-btn").addEventListener("click", e => openMenu(e.currentTarget, pdfMenu(), "menu-pdf"));
  $("#toc-btn")?.addEventListener("click", () => openToc());
  $("#reading-exit-focus")?.addEventListener("click", () => window.chavrutaPreferences.update({ focus: false }));
  applyPrefs();
}
/* סרגל תחתון (נייד): הפריטים המסומנים bn, ואחריהם "עוד" — גיליון עם שאר היעדים.
   כשהיעד הנוכחי נמצא בגיליון, "עוד" מסומן ב־CSS (:has), בלי קוד ב־updateChrome.
   כל פריט: אזור מגע ≥ 44px, aria-label, עטיפת אייקון (.bn-ic) לסימון הפעיל לפי הערכה. */
function bnItem(it, cls) {
  return h(it.act ? "button" : "a", { class: cls, "data-nav": it.id, href: it.act ? null : it.href(), type: it.act ? "button" : null, "aria-label": it.label, onclick: it.act ? () => { closeBnSheet(); it.act(); } : () => closeBnSheet() },
    h("span", { class: "bn-ic", "aria-hidden": "true" }, icon(it.icon)), h("span", { class: "bn-l", "aria-hidden": "true" }, it.label));
}
function closeBnSheet(focus) {
  const sh = $("#bn-sheet"), mb = $("#bn-more"); if (!sh || sh.hidden) return;
  sh.hidden = true; mb?.setAttribute("aria-expanded", "false"); document.body.classList.remove("bn-sheet-open");
  if (focus) mb?.focus();
}
function buildBottomNav() {
  const bn = $("#bn"); if (!bn) return;
  bn.textContent = ""; $("#bn-sheet")?.remove();
  const prim = NAVITEMS.filter(it => it.bn), rest = NAVITEMS.filter(it => !it.bn);
  for (const it of prim) bn.append(bnItem(it, "bn-i"));
  if (!rest.length) return;
  const sheet = h("div", { class: "bn-sheet", id: "bn-sheet", role: "dialog", "aria-label": "עוד יעדים", hidden: "" },
    h("div", { class: "bn-sheet-h" }, h("b", null, "עוד"), h("button", { type: "button", class: "bn-x", "aria-label": "סגירה", onclick: () => closeBnSheet(true) }, icon("n-close"))),
    h("div", { class: "bn-grid" }, ...rest.map(it => bnItem(it, "bn-i bn-s"))));
  const more = h("button", { type: "button", class: "bn-i bn-more", id: "bn-more", "data-wired": "1", "aria-label": "עוד יעדים", "aria-haspopup": "dialog", "aria-expanded": "false", "aria-controls": "bn-sheet",
    onclick: () => { if (!sheet.hidden) return closeBnSheet(); sheet.hidden = false; more.setAttribute("aria-expanded", "true"); document.body.classList.add("bn-sheet-open"); sheet.querySelector("a,button:not(.bn-x)")?.focus(); } },
    h("span", { class: "bn-ic", "aria-hidden": "true" }, icon("n-more")), h("span", { class: "bn-l", "aria-hidden": "true" }, "עוד"));
  bn.append(more); bn.closest(".bottombar")?.append(sheet);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) { e.stopPropagation(); closeBnSheet(true); } }, true);
  document.addEventListener("click", e => { if (!sheet.hidden && !sheet.contains(e.target) && !more.contains(e.target)) closeBnSheet(); });
  window.addEventListener("hashchange", () => closeBnSheet());
}
function updateChrome() {
  const cur = viewToNav(R.view);
  $$(".nav-i, .bn-i, .history-topics").forEach(a => { if (a.dataset.nav === cur) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  updateModeUI();
  document.body.dataset.view = R.view || "";
  document.body.classList.toggle("has-modes", R.view === "biur" || R.view === "biurim" || (R.view === "parsha" && hasDocs(R.cur.seg[1])));
}
function updateModeUI() {
  document.body.dataset.mode = MODE;
  $$(".mode-btn").forEach(b => b.setAttribute("aria-checked", b.dataset.mode === MODE));
  document.body.dataset.sheet = isSheet() ? "1" : "0";
}
function isSheet() { return MODE === "read" ? innerWidth < 1000 : innerWidth < 900; }

/* ---------- מעבר מצב ללא איבוד מקום הקריאה ---------- */
function captureAnchor(art = R.view === "biur" ? $("article.biur") : null) {
  const topH = ($("#top")?.classList.contains("hidden") ? 0 : $("#top")?.offsetHeight || 0) + 4;
  if (art) {
    for (const el of art.querySelectorAll("p[id],li[id],h2[id],h3[id],h4[id],blockquote[id],tr[id]")) {
      const r = el.getBoundingClientRect();
      if (r.bottom > topH + 8) return { id: el.id, top: r.top, part: el.closest("section.part")?.dataset.part || null, ratio: null };
    }
  }
  const mx = document.documentElement.scrollHeight - innerHeight;
  return { id: null, top: 0, ratio: mx > 0 ? scrollY / mx : 0 };
}
function restoreAnchor(a) {
  if (!a) return;
  if (a.id) { const el = document.getElementById(a.id); if (el) { window.scrollBy(0, el.getBoundingClientRect().top - a.top); return; } }
  if (a.ratio != null) { const mx = document.documentElement.scrollHeight - innerHeight; window.scrollTo(0, mx * a.ratio); }
}
const MODE_REROUTE = new Set(["biurim", "parsha"]);
function setMode(m, o = {}) {
  if (!MODES.some(x => x.id === m)) return;
  if (m === MODE && !o.force) return;
  const anc = captureAnchor();
  MODE = m; lsSet(MODE_KEY, m); updateModeUI();
  if (!o.noHash) quietHash(mkHash(R.cur.seg, Object.fromEntries([...R.cur.q].filter(([k]) => k !== "mode"))));
  const v = VIEWS[R.view];
  closeMenu();
  if (v && v.onMode) { try { v.onMode(m, anc); } catch (e) { console.error(e); } }
  else if (MODE_REROUTE.has(R.view)) { route({ keep: true }); return; }
  requestAnimationFrame(() => { restoreAnchor(anc); requestAnimationFrame(() => restoreAnchor(anc)); });
  toast("מצב " + MODES.find(x => x.id === m).label, true);
}

/* ---------- ניתוב ---------- */
async function route(opts = {}) {
  const seq = ++routeSeq;
  if (!S.core) return;
  const p = parseHash();
  let [view, ...rest] = p.seg;
  if (!view) { go(mkHash(["home"], {}, { nomode: true }), true); return; }
  const qm = p.q.get("mode");
  let modeChanged = false;
  if (qm && qm !== MODE && MODES.some(x => x.id === qm)) { MODE = qm; lsSet(MODE_KEY, qm); modeChanged = true; updateModeUI(); }
  const cp = curParsha(); if (cp && hasDocs(cp)) setPar(cp);          // הפרשה הנוכחית — לפני התצוגה (רשימות, חקר, מקורות)
  if (["status", "coverage", "closure"].includes(view)) { go(mkHash(parRoot(), { tab: "status", sub: view, mode: "research" }), true); return; }
  if (view === "map") { go(mkHash(parRoot(), { tab: "map", sel: p.q.get("sel") || "" }), true); return; }
  const handler = VIEWS[view];
  const main = $("#view");
  closeMenu(); hideTip(); closePalette?.(); Notes.hide?.();
  document.querySelectorAll("#top .ft-nikud-toggle, #top .ft-nikud-tools, .ft-nikud-float").forEach(el => el.remove());
  document.body.classList.remove("toc-open");
  if (!handler) { main.replaceChildren(h("div", { class: "empty" }, h("b", null, "העמוד לא נמצא"), "הכתובת אינה מוכרת. ", h("a", { href: mkHash(["home"]) }, "לדף הבית"))); R.view = ""; updateChrome(); return; }
  const sameView = R.view === view && R.cur.seg[1] === rest[0];
  R.cur = { seg: p.seg, q: p.q }; R.view = view;
  const prev = R.ctx || {};
  const ctx = { seq, same: sameView, modeChanged, keep: !!opts.keep, alive: () => seq === routeSeq, prevCleanup: prev.cleanup };
  if (sameView) ctx.cleanup = prev.cleanup; else { try { prev.cleanup?.(); } catch (e) { console.warn(e); } }
  R.ctx = ctx;
  document.body.classList.remove("hide-aside");
  updateChrome();
  await handler(rest, p.q, ctx);
  if (seq === routeSeq) {
    if (!p.q.get("mode")) quietHash(mkHash(p.seg, Object.fromEntries(p.q)));
    updateChrome();
  }
}

/* ---------- הודעה קצרה ---------- */
let toastT;
function toast(msg, quiet) {
  $(".toast")?.remove();
  const t = h("div", { class: "toast" + (quiet ? " quiet" : ""), role: "status" }, msg); document.body.append(t);
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), quiet ? 1300 : 2400);
}

/* ---------- גיליון תחתון (נייד) / חלון עזרה ---------- */
function openToc() {
  if (!RD.meta) return;
  const d = RD.meta, doc = RD.data;
  const list = h("ol", { class: "toc-list" });
  for (const p of doc.parts) list.append(h("li", null, h("a", { href: mkHash(["biur", d.id, p.id]), onclick: e => { e.preventDefault(); gotoPart(d, p.id, true); document.body.classList.remove("toc-open"); $(".toc-sheet")?.remove(); } }, readingPartTitle(p.title))));
  $(".toc-sheet")?.remove();
  const sh = h("div", { class: "toc-sheet", role: "dialog", "aria-label": "תוכן עניינים" }, h("div", { class: "sheet-h" }, h("b", null, "תוכן הביאור"), h("button", { class: "icon-btn", "aria-label": "סגירה", onclick: () => sh.remove() }, icon("i-x"))), list);
  document.body.append(sh);
  sh.querySelector("a")?.focus();
}
function showHelp() {
  $(".help")?.remove();
  const rows = [["1 · 2 · 3", "קריאה · קשרים · חקר"], ["/", "חיפוש מהיר"], ["j · k", "פסקה הבאה · הקודמת"], ["[ · ]", "פרק קודם · הבא"], ["Esc", "סגירת חלון, הערה או חיפוש"], ["g", "חזרה לרשימת הביאורים"]];
  const el = h("div", { class: "help", role: "dialog", "aria-label": "קיצורי מקלדת", onclick: e => { if (e.target === el) el.remove(); } }, h("div", { class: "help-in" }, h("div", { class: "sheet-h" }, h("b", null, "קיצורי מקלדת"), h("button", { class: "icon-btn", "aria-label": "סגירה", onclick: () => el.remove() }, icon("i-x"))), h("dl", null, ...rows.flatMap(([k, v]) => [h("dt", null, h("kbd", null, k)), h("dd", null, v)]))));
  document.body.append(el); el.querySelector("button")?.focus();
}

/* ---------- סרגל שמתרחק בזמן קריאה ---------- */
(function () {
  let last = 0, ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY, top = $("#top"); if (!top) return;
      const reading = R.view === "biur" && MODE !== "research";
      const hide = reading && y > 180 && y > last + 2 && !top.matches(":focus-within") && !menuEl;
      const show = y < last - 4 || y < 120 || !reading;
      if (hide) top.classList.add("hidden"); else if (show) top.classList.remove("hidden");
      document.body.classList.toggle("chrome-off", top.classList.contains("hidden"));
      last = y;
    });
  }, { passive: true });
  document.addEventListener("mousemove", e => { if (e.clientY < 36) $("#top")?.classList.remove("hidden"); }, { passive: true });
})();

/* ---------- מקלדת ---------- */
document.addEventListener("keydown", e => {
  if (document.querySelector("#reading-preferences[open],#source-reader[open],.notebook-editor[open]")) return;
  const tag = document.activeElement?.tagName, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag || "") || document.activeElement?.isContentEditable;
  if (e.key === "Escape") {
    if ($(".help")) { $(".help").remove(); return; }
    if ($(".pal")) { closePalette(); return; }
    if (menuEl) { const b = menuBtn; closeMenu(); b?.focus(); return; }
    if ($(".toc-sheet")) { $(".toc-sheet").remove(); return; }
    if (Notes.active) { Notes.hide(true); return; }
    if (R.view === "biur" && MODE !== "read" && !$("#aside").classList.contains("empty") && document.body.classList.contains("sheet-open")) { Aside.close(); return; }
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); openPalette(); return; }
  const m = MODES.find(x => String(x.n) === e.key); if (m) { e.preventDefault(); setMode(m.id); return; }
  if (e.key === "?") { showHelp(); return; }
  if (e.key === "g") { go(mkHash(parRoot())); return; }
  if (R.view === "biur") {
    if (e.key === "j" || e.key === "k") { e.preventDefault(); stepPara(e.key === "j" ? 1 : -1); }
    if (e.key === "]" || e.key === "[") { e.preventDefault(); stepPart(e.key === "]" ? 1 : -1); }
  }
});
window.addEventListener("resize", debounce(() => { updateModeUI(); window.dispatchEvent(new Event("relayout")); }, 150));


/* Text location is a literal comparison, never an assertion about attribution. */
function sourceFold(value) {
  let offset = 0, space = true; const chars = [], start = [], end = [];
  for (const c of String(value || "")) {
    const from = offset; offset += c.length;
    if (/\p{M}/u.test(c)) { if (end.length && !space) end[end.length - 1] = offset; continue; }
    if (/["'׳״‘’“”]/u.test(c)) continue;
    const out = /[\p{L}\p{N}]/u.test(c) ? c.toLowerCase() : " ";
    if (out === " " && space) continue;
    chars.push(out); space = out === " "; for (let i = 0; i < out.length; i++) { start.push(from); end.push(offset); }
  }
  if (space && chars.length) { chars.pop(); start.pop(); end.pop(); }
  return { text: chars.join(""), start, end };
}
function sourceFindRanges(index, query, words = false) {
  const needle = sourceFold(query).text, ranges = []; let position = 0, limited = false;
  if (!needle) return { ranges, limited };
  while ((position = index.text.indexOf(needle, position)) >= 0) {
    const finish = position + needle.length;
    if (!words || ((!position || index.text[position - 1] === " ") && (finish === index.text.length || index.text[finish] === " "))) {
      if (ranges.length === 100) { limited = true; break; }
      ranges.push({ start: index.start[position], end: index.end[finish - 1] });
    }
    position = finish;
  }
  return { ranges, limited };
}
function sourceLocateQuote(index, quote) {
  const pieces = String(quote || "").split(/\.{3,}|…/).map(x => ({ raw: x.trim(), norm: sourceFold(x).text })).filter(x => x.norm.length >= 24 && x.norm.split(" ").length >= 5).sort((a, b) => b.norm.length - a.norm.length);
  for (const piece of pieces) {
    const found = sourceFindRanges(index, piece.raw, true);
    if (found.ranges.length) return { ...found, query: piece.raw, partial: /\.{3,}|…/.test(quote) };
  }
  return { ranges: [], limited: false, query: "", partial: false };
}
function sourceTextIndex(root) {
  const chunks = [], nodes = []; let length = 0, truncated = false;
  const add = (text, node) => { if (length >= 400000) { truncated = true; return; } const part = text.slice(0, 400000 - length); if (node) nodes.push({ node, start: length, end: length + part.length }); chunks.push(part); length += part.length; if (part.length < text.length) truncated = true; };
  const visit = node => {
    if (truncated) return;
    if (node.nodeType === 3) { add(node.textContent, node); return; }
    if (node.nodeType !== 1 || node.tagName === "SUP") return;
    const block = /^(P|DIV|H[1-6]|BLOCKQUOTE|LI|BR)$/.test(node.tagName);
    if (block) add("\n"); for (const child of node.childNodes) visit(child); if (block) add("\n");
  };
  visit(root); return { ...sourceFold(chunks.join("")), nodes, truncated };
}
function sourceTextFind(reader, article) {
  const body = reader.body, quote = String(reader.quote || "");
  const input = h("input", { type: "search", maxlength: "300", placeholder: "מילים מתוך המקור", "aria-label": "חיפוש בטקסט המקור" });
  const status = h("p", { class: "sr-find-status", role: "status", "aria-live": "polite" });
  const count = h("span", { class: "sr-find-count", "aria-live": "polite", "aria-atomic": "true" });
  const prev = h("button", { class: "btn sm", type: "button", disabled: true, "aria-label": "התאמה קודמת", onclick: () => step(-1) }, "הקודם");
  const next = h("button", { class: "btn sm", type: "button", disabled: true, "aria-label": "התאמה הבאה", onclick: () => step(1) }, "הבא");
  let groups = [], current = -1, active = "";
  const clearMarks = () => { for (const mark of article.querySelectorAll("mark.sr-hit")) { const parent = mark.parentNode; mark.replaceWith(document.createTextNode(mark.textContent)); parent.normalize(); } groups = []; current = -1; count.textContent = ""; prev.disabled = next.disabled = true; window.dispatchEvent(new Event("notebookpaint")); };
  const scroll = () => { const mark = groups[current]?.[0]; if (mark) body.scrollTop += mark.getBoundingClientRect().top - body.getBoundingClientRect().top - toolbar.offsetHeight - 24; };
  function step(delta) {
    if (!groups.length) return;
    for (const mark of groups[current] || []) mark.classList.remove("sr-current-hit");
    current = current < 0 ? delta < 0 ? groups.length - 1 : 0 : (current + delta + groups.length) % groups.length;
    for (const mark of groups[current]) mark.classList.add("sr-current-hit");
    count.textContent = (current + 1) + " מתוך " + groups.length; scroll();
  }
  const paint = (index, ranges) => {
    groups = ranges.map(() => []);
    for (const entry of index.nodes) {
      const matches = ranges.map((range, i) => ({ start: Math.max(0, range.start - entry.start), end: Math.min(entry.node.textContent.length, range.end - entry.start), i })).filter(x => x.end > x.start);
      if (!matches.length) continue;
      const fragment = document.createDocumentFragment(), text = entry.node.textContent; let offset = 0;
      for (const m of matches) { fragment.append(document.createTextNode(text.slice(offset, m.start))); const mark = h("mark", { class: "sr-hit" }, text.slice(m.start, m.end)); fragment.append(mark); groups[m.i].push(mark); offset = m.end; }
      fragment.append(document.createTextNode(text.slice(offset))); entry.node.replaceWith(fragment);
    }
    prev.disabled = next.disabled = groups.length < 2;
    window.dispatchEvent(new Event("notebookpaint"));
  };
  const run = (value, automatic = false) => {
    clearMarks(); const index = sourceTextIndex(article);
    const result = automatic ? sourceLocateQuote(index, quote) : sourceFindRanges(index, value);
    active = automatic ? "" : value; reader.findTerm = automatic ? null : value;
    if (!automatic && !sourceFold(value).text) { status.textContent = "החיפוש בטקסט של הדף המוצג, ללא הערות השוליים."; return; }
    paint(index, result.ranges);
    const scope = index.truncated ? " החיפוש הוגבל לחלק הראשון של הטקסט הארוך." : "";
    if (!groups.length) { status.textContent = (automatic ? "לא נמצאה התאמה מילולית לציטוט בדף המוצג. אפשר לחפש מילים ממנו." : "לא נמצאו התאמות בטקסט הדף המוצג.") + scope; return; }
    const label = automatic ? result.partial ? "נמצא חלק מילולי מהציטוט" : "נמצאה התאמה מילולית לציטוט" : "נמצאו התאמות בטקסט";
    status.textContent = label + (groups.length > 1 ? " · " + groups.length + (result.limited ? "+" : "") + " מופעים. אפשר לעבור ביניהם בחצים." : ".") + scope;
    if (!automatic || groups.length === 1) step(1); else count.textContent = groups.length + " התאמות";
  };
  const clear = () => { input.value = ""; run(""); input.focus({ preventScroll: true }); };
  const form = h("form", { class: "sr-find-form", role: "search", "aria-label": "חיפוש בדף המקור", onsubmit: e => { e.preventDefault(); if (input.value && input.value === active && groups.length) step(1); else run(input.value); } }, input, h("button", { type: "submit", class: "btn sm" }, "חיפוש"), prev, next, count, h("button", { type: "button", class: "linkbtn", onclick: clear }, "ניקוי"));
  if (quote) form.append(h("button", { type: "button", class: "linkbtn", onclick: () => { input.value = ""; run("", true); } }, "איתור הציטוט"));
  const toolbar = h("div", { class: "sr-find" }, form, status); article.before(toolbar);
  input.addEventListener("keydown", e => { if (e.key === "Escape" && input.value) { e.preventDefault(); e.stopPropagation(); clear(); } else if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); step(-1); } });
  if (reader.findTerm !== null && reader.findTerm !== undefined) { input.value = reader.findTerm; run(reader.findTerm); }
  else if (quote) run("", true); else run("");
}

/* Follow only a publisher's explicit numeric page list, with bounded requests. */
function sourceFollowingPages(children, id, limit = 8) {
  const seen = new Set();
  const rows = (Array.isArray(children) ? children : []).filter(x => {
    const id = String(x?.id || "");
    if (!/^\d{1,12}$/.test(id) || seen.has(id)) return false;
    seen.add(id); return true;
  });
  const at = rows.findIndex(x => String(x.id) === String(id));
  return at < 0 ? [] : rows.slice(at + 1, at + 1 + Math.min(12, Math.max(0, limit)));
}
async function sourcePageFetch(id, signal) {
  if (!/^\d{1,12}$/.test(String(id))) throw Error("invalid-page");
  const response = await fetch(sourceGateway() + "/v1/library/" + id, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw Error("unavailable"); const data = await response.json();
  const target = sourceTarget(data.url);
  if (String(data.id) !== String(id) || target?.kind !== "library" || target.id !== String(id)) throw Error("invalid-page");
  return data;
}
function sourcePageText(data) {
  const root = h("article", null, sourceSafeHTML(sourceLibraryMarkup(data.html || "")));
  return sourceTextIndex(root);
}
function sourceLibraryPages(reader, initial) {
  const body = reader.body, holder = h("section", { class: "sr-page-continuation no-print", "aria-label": "המשך המקור" }), status = h("p", { role: "status", "aria-live": "polite" });
  let last = initial, appended = 0, busy = false, searching = false;
  body.append(holder);
  const current = () => reader.dialog && reader.body === body && holder.isConnected && reader.mode === "text";
  const fetchOne = async (id, controller) => { const timer = setTimeout(() => controller.abort(), 18000); try { return await sourcePageFetch(id, controller.signal); } finally { clearTimeout(timer); } };
  const action = async fn => {
    if (busy) return; busy = true; const controller = new AbortController(); reader.pagesController = controller; draw();
    try { await fn(controller); }
    catch (_) { if (current()) status.textContent = controller.signal.aborted ? "הפעולה נעצרה. הטקסט שכבר נטען נשאר לקריאה." : "לא ניתן לטעון את המשך המקור כרגע. אפשר לנסות שוב."; }
    finally { if (reader.pagesController === controller) reader.pagesController = null; busy = searching = false; if (current()) draw(); }
  };
  const append = data => {
    if (!data.html) throw Error("no-page-text");
    const section = h("section", { class: "sr-next-page", "data-source-page": data.id }, h("h3", null, data.title || "הדף הבא"), h("a", { class: "linkbtn", href: data.url, target: "_blank", rel: "noopener noreferrer" }, "דף זה באתר המקור"));
    const article = h("article", { class: "sr-text", dir: "rtl", "data-source-url": data.url }, sourceSafeHTML(sourceLibraryMarkup(data.html || ""), "sr-library-" + data.id)); section.append(h("p", { class: "no-print" }, notebookContextControl(() => ({ kind: "source", title: data.title || reader.info.title, url: data.url }))), article);
    if (data.footnotes) section.append(h("section", { class: "sr-text sr-notes", "aria-label": "הערות המקור" }, h("h3", null, "הערות המקור"), sourceSafeHTML(sourceLibraryMarkup(data.footnotes, true), "sr-library-" + data.id)));
    holder.before(section);
    const pageReader = { body, quote: "", findTerm: null }; sourceTextFind(pageReader, article);
    const cleanup = notebookMount(article, { kind: "source", title: String(data.title || reader.info.title).slice(0, 300), url: data.url, quote: "" });
    (reader.pageNoteCleanups ||= []).push(cleanup);
    last = data; appended++; reader.libraryPage = data.id; if (reader.original) reader.original.href = data.url; reader.refreshSave?.();
    status.textContent = "נוסף דף לקריאה הרציפה. הדפים הקודמים נשארו למעלה.";
    body.scrollTop += section.getBoundingClientRect().top - body.getBoundingClientRect().top - 16;
  };
  const draw = () => {
    if (!current()) return;
    holder.replaceChildren(h("h3", null, "המשך המקור"), status);
    const root = reader.libraryRoot;
    if (!root) {
      const parent = initial.breadcrumb?.at(-2);
      if (!/^\d{1,12}$/.test(String(parent?.id || ""))) { status.textContent = "לא נמצאה רשימת דפים סמוכים במקור הזה."; return; }
      holder.append(h("button", { class: "btn sm", type: "button", disabled: busy, onclick: () => action(async controller => { status.textContent = "טוען את רשימת הדפים הסמוכים…"; const data = await fetchOne(parent.id, controller); if (!current() || controller.signal.aborted) return; if (!data.children?.some(x => String(x.id) === String(initial.id))) { status.textContent = "המקור אינו מספק רשימת דפים הכוללת את הדף הזה."; return; } reader.libraryRoot = data; status.textContent = "רשימת הדפים נטענה."; }) }, "טעינת דפים סמוכים"));
    } else {
      const next = sourceFollowingPages(root.children, last.id, 1)[0];
      holder.append(h("p", { class: "sr-notice" }, "אפשר להוסיף עד 12 דפים לקריאה רציפה. כל חיפוש מילים מתייחס לדף שלצדו הוא מוצג."), h("button", { class: "btn sm", type: "button", disabled: busy || !next || appended >= 12, onclick: () => action(async controller => { status.textContent = "טוען את הדף הבא…"; const data = await fetchOne(next.id, controller); if (current() && !controller.signal.aborted) append(data); }) }, "הוספת הדף הבא לקריאה"));
      if (!next) holder.append(h("p", null, "הגעת לסוף רשימת הדפים הזמינה."));
      if (reader.quote && sourceFollowingPages(root.children, initial.id).length) holder.append(h("button", { class: "btn sm", type: "button", disabled: busy, onclick: () => action(async controller => {
        searching = true; draw(); const pages = sourceFollowingPages(root.children, initial.id), deadline = setTimeout(() => controller.abort(), 60000); let checked = 0;
        try { for (const page of pages) { status.textContent = `מחפש התאמה מילולית לציטוט בדפים הבאים: ${++checked} מתוך ${pages.length}…`; const data = await fetchOne(page.id, controller); if (!current() || controller.signal.aborted) return;
          const found = sourceLocateQuote(sourcePageText(data), reader.quote);
          if (found.ranges.length) { reader.libraryPage = data.id; reader.findTerm = null; reader.render(); return; }
        } status.textContent = `לא נמצאה התאמה מילולית ב־${checked} הדפים הבאים שנבדקו. שאר המקור לא נבדק.`;
        } finally { clearTimeout(deadline); }
      }) }, "איתור הציטוט בדפים הבאים"));
    }
    if (busy) holder.append(h("button", { class: "linkbtn", type: "button", onclick: () => reader.pagesController?.abort() }, searching ? "עצירת האיתור" : "עצירת הטעינה"));
  }; draw();
}

/* חברותא · קורא מקורות ציבוריים. מטמון המקורות הפרטי אינו מועבר לקורא. */
function sourceGateway() {
  const value = document.querySelector?.('meta[name="chavruta-source-gateway"]')?.content;
  try { const u = new URL(value); return !u.username && !u.password && !u.search && !u.hash && (u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname))) ? u.href.replace(/\/$/, "") : ""; } catch (_) { return ""; }
}
// Keep the worker and every decoder/font asset on exactly the same PDF.js release.
const CITE_LICENSE_CREDIT = {
  "sefaria-pd": "הטקסט מוצג מתוך ספריא (Sefaria), נחלת הכלל. מציינים את המהדורה שממנה נלקח.",
  "sefaria-cc-by-nc": "© Kehot Publication Society, באמצעות ספריא, ברישיון CC BY-NC. שימוש לא מסחרי עם ייחוס לקה״ת ולספריא.",
  "kehot-nc": "© Kehot Publication Society. מוצג לשימוש לא מסחרי, בייחוס לקה״ת.",
  "chabadlibrary": "טקסט מתוך ספריית חב״ד (chabadlibrary.org). © Kehot Publication Society. שימוש לא מסחרי, בייחוס לקה״ת.",
  "wikisource": "הטקסט מוצג מתוך ויקיטקסט, ברישיון CC BY-SA.",
  "pd-foundational": "הטקסט המקורי הוא נחלת הכלל. מוצג נוסח היסוד בלבד, בלי תוספות עריכה מודרניות, עם קרדיט למהדורה שממנה נלקח.",
  "excerpt": "מוצג הציטוט כפי שהוא מופיע בביאור. קישור לעמוד המקור להלן.",
  "ref-only": "הטקסט המלא של מקור זה אינו מוצג כאן (הוצאה שאינה קה״ת ואינה מקור פתוח או נחלת הכלל). להלן המקור המדויק וקישור לעמוד המקורי."
};
function isOtzarUrl(url) {
  try { const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase(); return host === "otzar.org" || host.endsWith(".otzar.org"); }
  catch (_) { return false; }
}
function stripModernApparatus(text) {
  let out = String(text || "").replace(/\[\s*\d+\s*\]/g, "").replace(/\(\s*הערה\s+[^)]{0,80}\)/g, "");
  out = out.split(/\n/).filter(line => !/^\s*(עי(?:ין|ינו)|ראה|ע׳|עמ׳|pp?\.)\s*.{0,80}$/.test(line) && !/^\s*\[\s*מהדורת .{0,80}\s*\]\s*$/.test(line)).join("\n");
  return out.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
const SOURCE_PDF_ASSETS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/";
function sourcePDFOptions(data) {
  return { data, isEvalSupported: false, stopAtErrors: true, useSystemFonts: true,
    wasmUrl: SOURCE_PDF_ASSETS + "wasm/", cMapUrl: SOURCE_PDF_ASSETS + "cmaps/", cMapPacked: true,
    standardFontDataUrl: SOURCE_PDF_ASSETS + "standard_fonts/" };
}
// PDF.js 6.4.299 can resolve render() even when an image decoder failed. In
// layered scans that exposes the inaccurate OCR text underneath the scan.
// Validate the decoded raster objects before attaching the canvas to the reader.
function sourcePDFObject(objects, id, signal) {
  if (signal?.aborted) return Promise.reject(Error("PDF scan canceled"));
  if (objects.has?.(id) !== false) return Promise.resolve(objects.get(id));
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (value, error) => { if (done) return; done = true; signal?.removeEventListener("abort", abort); error ? reject(error) : resolve(value); };
    const abort = () => finish(null, Error("PDF scan canceled"));
    signal?.addEventListener("abort", abort, { once: true });
    try { objects.get(id, value => finish(value)); } catch (error) { finish(null, error); }
  });
}
async function sourcePDFValidateImages(lib, page, signal) {
  const list = await page.getOperatorList(), imageOps = new Set([
    lib.OPS.paintImageXObject, lib.OPS.paintImageXObjectRepeat,
    lib.OPS.paintInlineImageXObject, lib.OPS.paintInlineImageXObjectGroup,
    lib.OPS.paintImageMaskXObject, lib.OPS.paintImageMaskXObjectRepeat,
  ].filter(Number.isInteger));
  let count = 0;
  for (let i = 0; i < list.fnArray.length; i++) {
    if (!imageOps.has(list.fnArray[i])) continue;
    const ref = list.argsArray[i]?.[0];
    const img = typeof ref === "string" ? await sourcePDFObject(ref.startsWith("g_") ? page.commonObjs : page.objs, ref, signal) : ref;
    if (!img || !(img.width > 0) || !(img.height > 0) || (!img.bitmap && !img.data?.length)) throw Error("incomplete PDF scan");
    count++;
  }
  return count;
}
function sourceScanNotice(info, target) {
  const url = sourceURL(info.url);
  if (target.kind === "hebrewbooks" && url && url.hostname.replace(/^www\./, "") === "hebrewbooks.org" && /^\/\d{1,8}\/?$/.test(url.pathname) && !info.pdfPage) {
    return info.page ? "הקישור במיפוי מפנה לכרך שלם. העמוד המודפס הרשום הוא " + info.page + "; אין בקישור מספר דף מאומת של המאמר בקובץ. אפשר להזין למעלה מספר דף בקובץ." : "הקישור מפנה לכרך שלם שנפתח מתחילתו. אפשר להזין למעלה מספר דף בקובץ.";
  }
  return "מספר הדף בקובץ עשוי להיות שונה ממספר העמוד המודפס. אפשר גם לפתוח את הקובץ המקורי.";
}
function sourceRetrySeconds(response) {
  const raw = response.headers?.get?.("Retry-After"), seconds = Number(raw);
  const delay = raw && Number.isFinite(seconds) ? seconds : raw ? (Date.parse(raw) - Date.now()) / 1000 : 60;
  return Math.min(300, Math.max(1, Math.ceil(Number.isFinite(delay) ? delay : 60)));
}
let sourcePDFModule;
function sourcePDFLibrary() {
  if (!sourcePDFModule) sourcePDFModule = import(SOURCE_PDF_ASSETS + "build/pdf.min.mjs").then(lib => {
    lib.GlobalWorkerOptions.workerSrc = SOURCE_PDF_ASSETS + "build/pdf.worker.min.mjs"; return lib;
  }).catch(e => { sourcePDFModule = null; throw e; });
  return sourcePDFModule;
}
function sourceURL(value) {
  try { const u = new URL(String(value || "")); return u.protocol === "https:" && !u.username && !u.password ? u : null; } catch (_) { return null; }
}
function sourceTarget(value, pdfPage, book = false) {
  const u = sourceURL(value); if (!u) return null;
  const host = u.hostname.replace(/^www\./, "");
  if (host === "hebrewbooks.org" && /^\/\d{1,8}\/?$/.test(u.pathname)) {
    const page = Number(pdfPage || 1);
    if (Number.isSafeInteger(page) && page > 0 && page < 100000) return { kind: "hebrewbooks", provider: "היברובוקס", book: u.pathname.split("/")[1], page };
  }
  if (host === "hebrewbooks.org" && /^\/pdfpager\.aspx$/i.test(u.pathname)) {
    const book = u.searchParams.get("req"), page = Number(u.searchParams.get("pgnum") || pdfPage || 1);
    if (/^\d+$/.test(book || "") && Number.isSafeInteger(page) && page > 0 && page < 100000) return { kind: "hebrewbooks", provider: "היברובוקס", book, page };
  }
  if (host === "sefaria.org" && u.pathname.length > 1 && !/^\/(api|sheets|search|topics|texts|collections)(\/|$)/.test(u.pathname)) {
    try { const ref = decodeURIComponent(u.pathname.slice(1)).replace(/_/g, " "); return /\d/.test(ref) || book ? { kind: "sefaria", provider: "ספריא", ref } : { kind: "link", provider: "ספריא" }; } catch (_) { return null; }
  }
  if (host === "chabadlibrary.org" && /^\/books\/\d{1,12}\/?$/.test(u.pathname)) return { kind: "library", provider: "ספריית חב״ד", id: u.pathname.split("/")[2] };
  if (/\.pdf$/i.test(u.pathname)) { const page = Number(pdfPage) || Number(new URLSearchParams(u.hash.slice(1)).get("page")) || 1; return { kind: "pdf", provider: host, url: u.href, page: Number.isSafeInteger(page) && page > 0 ? page : 1 }; }
  if (host === "maamarim.com" && u.pathname === "/maamar.html" && /^(?:\d{1,12}|(?:pdf|lahak|gb)_\d{1,12})$/.test(u.searchParams.get("id") || "")) return { kind: "maamarim", provider: "מאמרים", id: u.searchParams.get("id"), url: u.href };
  if (host === "mafteiach.app" && /^\/all\/\d{4}-\d{2}-\d{2}[a-z]?\/?$/.test(u.pathname)) return { kind: "mafteiach", provider: "מפתח", id: u.pathname.split("/")[2], url: u.href };
  if (host === "drive.google.com" || host === "docs.google.com") {
    const match = u.pathname.match(/^\/(?:file|document)\/d\/([A-Za-z0-9_-]{10,180})(?:\/(?:view|edit|preview))?\/?$/), id = match?.[1] || (u.pathname === "/open" ? u.searchParams.get("id") : null);
    if (/^[A-Za-z0-9_-]{10,180}$/.test(id || "")) { const preview = new URL("https://" + host + (host === "docs.google.com" ? "/document/d/" : "/file/d/") + id + "/preview"); if (u.searchParams.get("resourcekey")) preview.searchParams.set("resourcekey", u.searchParams.get("resourcekey")); return { kind: "drive", provider: "מסמך המקור", url: u.href, preview: preview.href }; }
  }
  return { kind: "link", provider: host === "chabadlibrary.org" ? "ספריית חב״ד" : host };
}
function sourcePDF(target, page = target?.page, zoom = "page-width") {
  if (target?.kind === "drive") return target.preview;
  if (target?.kind === "hebrewbooks") return `https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_${target.book}_${page}.pdf#toolbar=1&navpanes=0&view=FitH&zoom=${zoom}`;
  if (target?.kind === "pdf") { const u = new URL(target.url); u.hash = `page=${Math.max(1, Number(page) || 1)}&toolbar=1&navpanes=0&zoom=${zoom}`; return u.href; }
  return "";
}
/* קובצי PDF ישירים (קה״ת, ספריית חב״ד, COL ועוד): רוב השרתים אינם שולחים כותרות CORS,
   ודפדפני אנדרואיד (וגם Chromium ללא תוסף PDF) אינם מציגים PDF בתוך iframe — לכן קבצים משרתים
   מורשים החסומים ל־CORS מוזרמים דרך שער המקורות (/v1/pdf) ב־PDF.js עם בקשות Range, ואחרת מנסים
   טעינה ישירה ב־PDF.js; אם גם היא נכשלת, חוזרים למציג המובנה (בדסקטופ) או למציג של Google Drive. */
const SOURCE_PDF_MAX_BYTES = 80 * 1024 * 1024;
const SOURCE_PDF_RANGE_CHUNK = 262144;
const SOURCE_PDF_PROXY_HOSTS = new Set([
  "media.col.org.il",
  "www.kehot.org",
  "kehot.org",
  "chabadpedia.co.il",
  "torahprint.nyc3.cdn.digitaloceanspaces.com",
  "dvarmalchus.com",
  "neirot.com",
  "www.lahak.org",
  "www.soulwords.org",
  "soulwords.org",
  "shop.sie.org",
  "chabad.info",
  "media.chabad.info",
  "w2.chabad.org",
  "files.anash.org",
  "www.hageula.com",
  "beta.hebrewbooks.org"
]);
const SOURCE_PDF_CORS_BLOCKED_HOSTS = new Set([
  "media.col.org.il",
  "www.kehot.org",
  "kehot.org",
  "chabadpedia.co.il",
  "torahprint.nyc3.cdn.digitaloceanspaces.com",
  "dvarmalchus.com",
  "neirot.com",
  "www.lahak.org",
  "www.soulwords.org",
  "soulwords.org",
  "chabad.info",
  "media.chabad.info",
  "w2.chabad.org",
  "files.anash.org",
  "www.hageula.com",
  "beta.hebrewbooks.org"
]);
function sourcePdfInlineMissing() {
  if (navigator.pdfViewerEnabled === false) return true;
  if (navigator.pdfViewerEnabled === true) return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function sourcePdfCleanUrl(url) { const u = new URL(url); u.hash = ""; return u.href; }
function sourcePdfProxyUrl(url, gateway = sourceGateway()) {
  if (!gateway || typeof url !== "string" || /[\x00-\x1f\x7f\\]/.test(url)) return "";
  const rawMatch = url.match(/^https:\/\/[^/?#]+([^?#]*)/i);
  if (!rawMatch) return "";
  try {
    const rawDecoded = decodeURIComponent(rawMatch[1]);
    if (rawMatch[1].includes("..") || rawDecoded.includes("..") || /[\x00-\x1f\x7f\\]/.test(rawDecoded) || /%2e/i.test(rawDecoded)) return "";
  } catch (_) { return ""; }
  const u = sourceURL(url);
  if (!u || u.port) return "";
  const host = u.hostname.toLowerCase();
  if (!SOURCE_PDF_PROXY_HOSTS.has(host)) return "";
  try {
    const decoded = decodeURIComponent(u.pathname);
    if (!/\.pdf$/i.test(decoded) || decoded.includes("..") || /[\x00-\x1f\x7f\\]/.test(decoded)) return "";
  } catch (_) { return ""; }
  u.hash = "";
  return gateway + "/v1/pdf?url=" + encodeURIComponent(u.href);
}
function sourcePdfKnownNoCors(url) {
  const u = sourceURL(url);
  return !!u && SOURCE_PDF_CORS_BLOCKED_HOSTS.has(u.hostname.toLowerCase());
}
function sourcePDFStreamOptions(url) {
  const { data: _unused, ...base } = sourcePDFOptions(null);
  return { ...base, url, rangeChunkSize: SOURCE_PDF_RANGE_CHUNK, disableAutoFetch: true, disableStream: true, withCredentials: false };
}
function sourcePdfDriveViewer(url) { return "https://drive.google.com/viewerng/viewer?embedded=true&hl=iw&url=" + encodeURIComponent(sourcePdfCleanUrl(url)); }
function sourceSection(value) { return typeof value === "string" && /^[A-Za-z][\w-]{0,79}$/.test(value) ? value : null; }
function sourceReaderMode(target) { return target?.kind === "sefaria" || (sourceGateway() && ["library", "maamarim", "mafteiach"].includes(target?.kind)) ? "text" : ["pdf", "hebrewbooks", "drive"].includes(target?.kind) ? "scan" : ["web", "maamarim", "mafteiach"].includes(target?.kind) ? "web" : "excerpt"; }
function sourceExcerpt(id, row) {
  return { id, page: row[0], pdfPage: row[1], url: row[2], node: row[3], topic: row[4], text: row[5], verified: row[6], provider: row[7] };
}
function sourceFromSelection(sel) {
  const n = sel.node ? getNode(sel.node) : null;
  const row = sel.ex && RD.data?.ex?.[sel.ex];
  const sourceUrl = row?.[2] || n?.u || "";
  const res = lookupCiteRes(n?.id || row?.[3], sourceUrl);
  const url = res?.sefaria || sourceUrl;
  return { node: n?.id, title: n ? cleanT(n.t) : (row?.[4] || res?.book || "מקור"), author: n?.rb, book: res?.book || n?.col || n?.bk,
    url, originalUrl: sourceUrl, page: res?.page || row?.[0] || n?.pg, pdfPage: row?.[1] || n?.pgs,
    quote: sel.quote || row?.[5] || "", excerpts: row ? [sourceExcerpt(sel.ex, row)] : [],
    license: res?.license, credit: CITE_LICENSE_CREDIT[res?.license] || "", uid: res?.uid, displayMode: res?.mode, tx: res?.mode === "text" ? (lookupCiteRes("", sourceUrl)?.tx || res?.tx || "") : "" };
}
function sourceFromNode(n, url = n.u) {
  return { node: n.id, title: cleanT(n.t), author: n.rb, book: n.col || n.bk, url, page: n.pg, pdfPage: n.pgs };
}
function sourceLink(info, label = "קריאה כאן", attrs = {}) {
  const u = sourceURL(info.url);
  return h("a", { ...attrs, href: u?.href || "#", "aria-haspopup": "dialog", onclick: e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0) return;
    e.preventDefault(); SourceReader.open(info, e.currentTarget);
  } }, label);
}
function sourceTextBlocks(value) {
  if (Array.isArray(value)) return value.flatMap(sourceTextBlocks);
  return typeof value === "string" && value.trim() ? [value] : [];
}
/* Build fresh nodes: never import scripts, event attributes or remote URLs into the app. */
function sourceLibraryMarkup(value, notes = false) {
  let text = String(value || "").replace(/\[cup\]/g, "<b>").replace(/\[\/cup\]/g, "</b>").replace(/\[\/?dibur_maschil\]/g, "");
  if (!notes) return text.replace(/\[ftnref_(\d+)_([\d*]+)\]/g, '<sup data-sr-ref="$1">$2</sup>');
  const parts = text.split(/\[ftn_(\d+)_([\d*]+)\]/g);
  if (parts.length === 1) return text;
  let result = parts[0]; for (let i = 1; i < parts.length; i += 3) result += '<div data-sr-note="' + parts[i] + '"><b>' + parts[i + 1] + '</b>' + parts[i + 2] + '</div>';
  return result;
}
function sourceSafeHTML(value, prefix = "") {
  const parsed = new DOMParser().parseFromString(String(value), "text/html"), fragment = document.createDocumentFragment();
  const allowed = new Set(["P", "BR", "B", "STRONG", "I", "EM", "SUP", "SUB", "SPAN", "SMALL", "BLOCKQUOTE", "UL", "OL", "LI", "DIV", "H2", "H3", "H4", "H5", "H6"]);
  const add = (from, to) => { for (const node of from.childNodes) {
    if (node.nodeType === 3) { to.append(document.createTextNode(node.textContent)); continue; }
    if (node.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|SVG|MATH|LINK|META|IMG)$/.test(node.tagName)) continue;
    const next = allowed.has(node.tagName) ? document.createElement(node.tagName.toLowerCase()) : to;
    if (next !== to) to.append(next);
    const ref = node.getAttribute("data-sr-ref"), note = node.getAttribute("data-sr-note");
    if (prefix && /^\d+$/.test(ref || "")) {
      const a = document.createElement("a"); a.id = prefix + "-ref-" + ref; a.href = "#" + prefix + "-note-" + ref; a.setAttribute("aria-label", "הערה " + node.textContent);
      a.addEventListener("click", e => { e.preventDefault(); document.getElementById(prefix + "-note-" + ref)?.focus(); }); next.append(a); add(node, a); continue;
    }
    if (prefix && /^\d+$/.test(note || "")) {
      next.id = prefix + "-note-" + note; next.tabIndex = -1; next.className = "sr-footnote";
      add(node, next); const back = document.createElement("a"); back.href = "#" + prefix + "-ref-" + note; back.textContent = "חזרה לטקסט"; back.className = "sr-note-back";
      back.addEventListener("click", e => { e.preventDefault(); document.getElementById(prefix + "-ref-" + note)?.focus(); }); next.append(back); continue;
    }
    add(node, next);
  } };
  add(parsed.body, fragment); return fragment;
}
const SourceReader = {
  dialog: null, ticket: 0, cache: new Map(), controller: null, scanSeq: 0, pdfBytes: new Map(),
  stop() {
    this.pagesController?.abort(); this.pagesController = null;
    this.controller?.abort(); this.controller = null; clearTimeout(this.scanTimer); ++this.scanSeq;
    this.pdfRender?.cancel(); this.pdfRender = null; this.pdfLoading?.destroy().catch(() => {}); this.pdfLoading = null;
  },
  close(restore = true) {
    if (!this.dialog) return;
    this.noteCleanup?.(); this.noteCleanup = null;
    for (const cleanup of this.pageNoteCleanups || []) cleanup(); this.pageNoteCleanups = [];
    const d = this.dialog; this.dialog = null; ++this.ticket; this.stop();
    if (this.pdfDocs) { for (const doc of this.pdfDocs.values()) doc.destroy?.().catch?.(() => {}); this.pdfDocs.clear(); }
    if (this.onKey && typeof document.removeEventListener === "function") document.removeEventListener("keydown", this.onKey); this.onKey = null;
    d.close(); d.remove(); document.body.classList.remove("source-reader-open", "source-reader-docked");
    if (restore) {
      window.scrollTo(this.position.x, this.position.y); restoreAnchor(this.anchor);
      const opener = this.opener?.isConnected ? this.opener : Array.from(document.querySelectorAll('a[aria-haspopup="dialog"]')).find(a => a.getAttribute("href") === this.openerHref);
      (opener || document.querySelector?.("#view"))?.focus({ preventScroll: true });
    }
  },
  async open(info, opener, opts = {}) {
    this.close(false); this.info = { ...info }; this.docked = !!opts.docked; this.quote = info.quote || ""; this.findTerm = null; this.opener = opener || document.activeElement; this.openerHref = this.opener?.getAttribute("href"); this.pending = false; this.original = null;
    this.pdfForceViewer = false; this.position = { x: scrollX, y: scrollY }; this.anchor = captureAnchor(); this.page = 1; this.zoom = "page-width"; this.section = sourceSection(info.section); this.remoteData = null; this.remoteAll = false; this.providerParent = null;
    this.target = sourceTarget(info.url, info.pdfPage, !!info.book); this.excerpts = (info.excerpts || []).filter(x => x.text);
    const otzar = isOtzarUrl(info.originalUrl || info.url);
    if (otzar && (!this.target || this.target.kind === "web" || this.target.kind === "pdf")) this.target = { kind: "link", provider: "אוצר החכמה" };

    const ticket = ++this.ticket;
    const d = h("dialog", { class: "source-reader no-print", id: "source-reader", dir: "rtl", "aria-labelledby": "source-reader-title" });
    this.dialog = d;
    const close = h("button", { type: "button", class: "icon-btn", "aria-label": "סגירת המקור וחזרה ללימוד", onclick: () => this.close() }, icon("i-x"));
    const expand = h("button", { type: "button", class: "btn sm sr-expand", "aria-pressed": false, onclick: () => { const on = d.classList.toggle("sr-wide"); expand.setAttribute("aria-pressed", String(on)); expand.textContent = on ? "הקטנת החלון" : "הרחבת החלון"; } }, "הרחבת החלון");
    d.append(h("header", { class: "sr-head" }, h("div", null, h("small", null, "קורא המקורות"), h("h2", { id: "source-reader-title" }, info.title || "מקור")), close),
      h("div", { class: "sr-meta" }, [info.author, info.book, info.page ? "ע׳ " + info.page : "", info.uid ? "יחידה " + info.uid : "", this.target?.provider].filter(Boolean).join(" · ")));
    this.bar = h("div", { class: "sr-tabs", role: "group", "aria-label": "תצוגת המקור" });
    this.body = h("div", { class: "sr-body", tabindex: "0", "aria-label": "תוכן המקור" });
    const footer = h("footer", { class: "sr-footer" }, expand, h("button", { type: "button", class: "btn sm", onclick: () => openReadingPreferences() }, "התאמת הקריאה"));
    const sourcePage = info.originalUrl || info.url;
    if (sourceURL(sourcePage)) footer.append(this.original = h("a", { class: "linkbtn", href: sourcePage, target: "_blank", rel: "noopener noreferrer" }, "לאתר המקור", icon("i-ext")));
    if (sourceURL(info.url) && info.url !== sourcePage) footer.append(h("a", { class: "linkbtn", href: info.url, target: "_blank", rel: "noopener noreferrer" }, "לספריא", icon("i-ext")));
    const credit = info.credit || CITE_LICENSE_CREDIT[info.license] || "";
    if (credit) footer.append(h("p", { class: "sr-credit" }, credit));
    // הטקסט המלא בספרייה באתר (fulltext.js), כשהמקור הוא עמוד בספר שכבר נמצא בה
    if (typeof ftReady === "function") ftReady().then(() => {
      const q = info.quote ? { hl: String(info.quote).split(/\s+/).slice(0, 4).join(" ") } : {};
      const a = ftReadLink(info.originalUrl || info.url, "קריאה בספר המלא", q) || ftReadLink(info.uid, "קריאה בספר המלא", q) || ftReadLink(info.node, "קריאה בספר המלא", q);
      if (a && this.dialog === d) { a.classList.add("linkbtn"); a.addEventListener("click", () => this.close(false)); footer.insertBefore(a, footer.querySelector(".sr-credit")); }
    });

    footer.prepend(sourceSaveControl(this)); footer.append(notebookSourceControl(this), notebookContextControl(() => notebookSourceBase(this))); footer.append(h("a", { class: "linkbtn", href: mkHash(["saved"]) }, "המקורות שלי"));
    d.append(this.bar, this.body, footer); document.body.append(d);
    d.addEventListener("cancel", e => { e.preventDefault(); this.close(); });
    d.addEventListener("click", e => { if (e.target === d && !this.docked) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close(); } });
    this.onKey = e => { if (e.key === "Escape") { e.preventDefault(); this.close(); } };
    if (this.docked) { d.classList.add("sr-docked"); document.body.classList.add("source-reader-docked"); if (typeof document.addEventListener === "function") document.addEventListener("keydown", this.onKey); d.show(); }
    else { d.showModal(); document.body.classList.add("source-reader-open"); }
    close.focus({ preventScroll: true });
    this.libraryRoot = null; this.libraryPage = this.target?.id;
    this.mode = this.info.tx ? "full" : this.excerpts.length ? "excerpt" : sourceReaderMode(this.target);
    this.page = this.target?.page || 1; this.render();
    if (!this.excerpts.length && info.node) {
      this.pending = true; this.render();
      try {
        const found = await this.nodeExcerpts(info.node);
        if (ticket !== this.ticket) return;
        this.excerpts = found;
      } catch (_) { /* The external viewer remains usable if a data chunk fails. */ }
      if (ticket !== this.ticket) return;
      this.pending = false; this.render();
    }
  },
  async nodeExcerpts(nid) {
    if (this.cache.has(nid)) return this.cache.get(nid);
    await loadLinks();
    const docs = docsOfNode(nid).slice(0, 6);
    const result = await Promise.allSettled(docs.map(r => loadDoc(r[0])));
    const rows = [], seen = new Set();
    for (const r of result) if (r.status === "fulfilled") for (const [id, row] of Object.entries(r.value.ex || {})) {
      if (row[3] === nid && row[5] && !seen.has(row[5])) { seen.add(row[5]); rows.push(sourceExcerpt(id, row)); }
    }
    this.cache.set(nid, rows); return rows;
  },
  render() {
    if (!this.dialog) return;
    this.stop(); this.pending = !!this.pending;
    const modes = this.excerpts.length || this.info.node || this.mode === "excerpt" ? [["excerpt", "קטעים בביאור"]] : [];
    if (this.info?.tx) modes.unshift(["full", "הדף המלא"]);
    if (this.target?.kind === "sefaria" || (["library", "maamarim", "mafteiach"].includes(this.target?.kind) && sourceGateway())) modes.push(["text", this.target.kind === "mafteiach" ? "בחירת נוסח ומסמך" : "טקסט המקור"]);
    const hideScan = this.info?.displayMode === "ref-only" || isOtzarUrl(this.info?.originalUrl || this.info?.url);
    if (!hideScan && ["pdf", "hebrewbooks", "drive"].includes(this.target?.kind)) modes.push(["scan", this.target.kind === "hebrewbooks" ? "צילום הדף" : "מסמך המקור"]);
    if (!hideScan && (this.target?.kind === "web" || (!sourceGateway() && ["maamarim", "mafteiach"].includes(this.target?.kind)))) modes.push(["web", "אתר המקור"]);
    this.bar.replaceChildren(...modes.map(([mode, label]) => h("button", { type: "button", class: "fchip", "aria-pressed": this.mode === mode, onclick: () => { if (this.mode !== mode) { this.mode = mode; this.render(); } } }, label)));
    if (this.providerParent) this.bar.prepend(h("button", { type: "button", class: "btn sm", onclick: () => { const p = this.providerParent; this.providerParent = null; this.info = p.info; this.target = p.target; this.remoteData = p.data; this.mode = "text"; this.providerCaption(); this.render(); } }, "חזרה לרשימת המסמכים"));
    this.noteCleanup?.(); this.noteCleanup = null;
    for (const cleanup of this.pageNoteCleanups || []) cleanup(); this.pageNoteCleanups = [];
    this.body.replaceChildren(); this.body.scrollTop = 0;
    if (this.mode === "full") return this.renderFull();
    if (this.mode === "scan") return this.renderScan();
    if (this.mode === "text") return ["maamarim", "mafteiach"].includes(this.target.kind) ? this.renderRemote() : this.target.kind === "library" ? this.renderLibrary() : this.renderText();
    if (this.mode === "web") return this.renderWeb();
    if (this.pending && !this.excerpts.length) { this.body.append(h("p", { class: "sr-status", role: "status" }, "טוען קטעי מקור מהביאורים…")); return; }
    if (!this.excerpts.length) { this.body.append(h("div", { class: "sr-empty" }, h("h3", null, this.info?.displayMode === "ref-only" ? "הטקסט המלא אינו מוצג כאן" : "אין כרגע טקסט זמין לקריאה בחלון"), h("p", null, this.info?.displayMode === "ref-only" ? "מוצג המקור המדויק וקישור לעמוד המקורי." : (modes.length > 1 ? "אפשר לעבור לתצוגת המקור למעלה." : "עדיין אין בחברותא תצוגה ישירה למקור הזה. אפשר לפתוח אותו באתר המקור.")))); return; }
    this.body.append(h("p", { class: "sr-notice" }, "קטעי המקור המשולבים בביאורים. אלה קטעים נבחרים, ולא נוסח המקור המלא."));
    for (const row of this.excerpts) {
      const section = h("section", { class: "sr-excerpt" }, h("h3", null, [row.topic || row.id, row.page ? "ע׳ " + row.page : ""].filter(Boolean).join(" · ")), h("div", { class: "sr-text", dir: "auto" }, row.text), row.verified ? h("small", { class: "sr-verified" }, "אומת: " + row.verified) : null);
      const target = sourceTarget(row.url, row.pdfPage);
      if (target?.kind === "sefaria" || (target?.kind === "library" && sourceGateway())) section.append(h("button", { type: "button", class: "linkbtn", onclick: () => { this.quote = row.text; this.findTerm = null; this.target = target; this.libraryRoot = null; this.libraryPage = target.id; if (this.original) this.original.href = row.url; this.mode = "text"; this.render(); } }, "למקום הקטע בטקסט המלא"));
      if (["hebrewbooks", "pdf"].includes(target?.kind)) section.append(h("button", { type: "button", class: "linkbtn", onclick: () => { this.target = target; this.page = target.page; if (this.original) this.original.href = row.url; this.mode = "scan"; this.render(); } }, "לצילום של הקטע הזה"));
      this.body.append(section);
    }
  },
  renderWeb() {
    const seq = this.scanSeq;
    const status = h("p", { class: "sr-status", role: "status" }, "תצוגת אתר המקור בתוך הקורא. אם התצוגה חסומה, אפשר לבחור ׳לאתר המקור׳ למטה.");
    const frame = h("iframe", { class: "sr-frame", src: this.target.url, title: this.info.title || "אתר המקור", sandbox: "allow-scripts allow-same-origin", referrerpolicy: "no-referrer", onerror: () => { if (seq === this.scanSeq) status.textContent = "האתר אינו זמין בתצוגה המובנית. אפשר לבחור ׳לאתר המקור׳ למטה."; } });
    this.body.append(status, frame, h("button", { type: "button", class: "btn sm", onclick: () => this.render() }, "טעינה מחדש"));
  },
  providerCaption() {
    if (this.original) this.original.href = this.info.url;
    const title = this.dialog?.querySelector?.("#source-reader-title"), meta = this.dialog?.querySelector?.(".sr-meta");
    if (title) title.textContent = this.info.title || "מקור";
    if (meta) meta.textContent = [this.info.author, this.info.book, this.target?.provider].filter(Boolean).join(" · ");
    this.refreshSave?.();
  },
  async renderRemote() {
    const target = this.target, body = this.body;
    if (this.remoteData?.provider === target.kind && this.remoteData.id === target.id) return this.renderRemoteData(this.remoteData);
    const controller = new AbortController(); this.controller = controller;
    body.append(h("p", { role: "status" }, target.kind === "maamarim" ? "טוען את נוסח המאמר והערותיו…" : "טוען את רשימת הנוסחים והמסמכים ממפתח…"));
    const timeout = setTimeout(() => controller.abort(), 22000);
    try {
      const response = await fetch(sourceGateway() + "/v1/" + target.kind + "/" + encodeURIComponent(target.id), { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) throw Error("unavailable"); const data = await response.json();
      if (this.controller !== controller || controller.signal.aborted || !this.dialog || this.mode !== "text") return;
      if (data.provider !== target.kind || data.id !== target.id) throw Error("wrong source");
      this.remoteData = data; this.renderRemoteData(data);
    } catch (_) {
      if (this.controller !== controller || !this.dialog || this.mode !== "text") return;
      this.remoteData = null; body.replaceChildren(h("div", { class: "sr-empty", role: "status" }, h("h3", null, "לא ניתן לטעון כעת את המקור"), h("p", null, "אפשר לנסות שוב או לפתוח באתר המקור."), h("button", { class: "btn", type: "button", onclick: () => this.render() }, "ניסיון נוסף")));
    } finally { clearTimeout(timeout); }
  },
  renderRemoteData(data) {
    if (data.provider === "maamarim") return this.renderMaamarim(data);
    if (!Array.isArray(data.choices) || !data.choices.length || data.choices.length > 200) throw Error("invalid index");
    this.body.replaceChildren(h("p", { class: "sr-notice" }, [data.title, data.id].filter(Boolean).join(" · ")), h("h3", null, "בחירת נוסח ומסמך"), h("p", null, "אלה המסמכים שמפתח מקשר אליהם בתאריך שנבחר. בחרו את הפרסום הרצוי לקריאה."));
    const list = h("ul", { class: "sr-source-choices" });
    for (const choice of data.choices) {
      const url = sourceURL(choice.url); if (!url || typeof choice.label !== "string") continue;
      list.append(h("li", null, h("p", { class: "sr-notice" }, choice.context || ""), h("button", { type: "button", class: "btn", onclick: () => {
        this.providerParent = { target: this.target, info: this.info, data };
        this.info = { title: choice.label, book: choice.context, url: url.href }; this.target = sourceTarget(url.href); this.section = null; this.remoteData = null; this.mode = sourceReaderMode(this.target); this.page = this.target?.page || 1; this.providerCaption(); this.render();
      } }, choice.label)));
    }
    this.body.append(list);
  },
  renderMaamarim(data) {
    if (!Array.isArray(data.paragraphs) || !data.paragraphs.length || data.paragraphs.length > 2000 || !Array.isArray(data.footnotes) || data.footnotes.length > 2000 || data.paragraphs.some(p => !sourceSection(p.id) || typeof p.text !== "string")) throw Error("invalid text");
    let at = data.paragraphs.findIndex(p => p.id === this.section); const missing = at < 0 && !!this.section; if (at < 0) at = 0; this.section = data.paragraphs[at].id; this.refreshSave?.();
    const move = i => { this.section = data.paragraphs[i].id; this.render(); };
    const select = h("select", { "aria-label": "בחירת קטע במאמר", onchange: () => { this.section = select.value; this.render(); } }, ...data.paragraphs.map((p, i) => h("option", { value: p.id, selected: i === at }, "קטע " + (i + 1) + " מתוך " + data.paragraphs.length)));
    const tools = h("div", { class: "sr-scan-tools" }, h("button", { type: "button", class: "btn sm", disabled: at === 0, onclick: () => move(at - 1) }, "הקטע הקודם"), select, h("button", { type: "button", class: "btn sm", disabled: at === data.paragraphs.length - 1, onclick: () => move(at + 1) }, "הקטע הבא"), h("button", { type: "button", class: "btn sm", "aria-pressed": this.remoteAll, onclick: () => { this.remoteAll = !this.remoteAll; this.render(); } }, "המאמר ברצף"));
    const notes = h("details", { class: "sr-text sr-notes" }, h("summary", null, "הערות המקור (" + data.footnotes.length + ")")), noteIds = new Map(), references = new Map();
    data.footnotes.forEach((n, i) => { if (!/^(?:\d{1,5}|\*)$/.test(n.marker) || typeof n.text !== "string") throw Error("invalid notes"); const rows = noteIds.get(n.marker) || []; rows.push(i); noteIds.set(n.marker, rows); });
    const article = h("article", { class: "sr-text", dir: "rtl" });
    for (const p of this.remoteAll ? data.paragraphs : [data.paragraphs[at]]) {
      const section = h("section", { "data-source-section": p.id }), parts = p.text.split(/〔FN:(\d{1,5}|\*)〕/g);
      parts.forEach((part, i) => { if (!(i % 2)) { section.append(part); return; } const ids = noteIds.get(part), id = ids?.length === 1 ? "sr-mm-note-" + ids[0] : null;
        if (!id) { section.append(h("sup", null, part)); return; }
        const link = h("a", { href: "#" + id, onclick: e => { e.preventDefault(); notes.open = true; notes.querySelector("#" + id)?.scrollIntoView({ block: "center" }); } }, part); if (!references.has(part)) references.set(part, link); section.append(h("sup", null, link));
      }); article.append(section);
    }
    data.footnotes.forEach((n, i) => notes.append(h("div", { id: "sr-mm-note-" + i, class: "sr-footnote" }, h("b", null, n.marker + " "), n.text, references.has(n.marker) ? h("button", { type: "button", class: "linkbtn", onclick: () => references.get(n.marker).focus() }, "חזרה לקטע") : null)));
    this.body.replaceChildren(h("p", { class: "sr-notice" }, [data.title, data.date, "נוסח מאתר מאמרים"].filter(Boolean).join(" · ")), tools, missing ? h("p", { role: "status" }, "מקום הקריאה השמור לא נמצא בנוסח הנוכחי. מוצגת תחילת המאמר.") : null, article, notes);
    sourceTextFind(this, article);
    const cleanups = [...article.children].map(section => notebookMount(section, { ...notebookSourceBase(this), section: section.dataset.sourceSection }));
    this.noteCleanup = () => cleanups.forEach(cleanup => cleanup?.());
    article.dataset.sourceUrl = this.original?.href || this.info.url; notebookSourceRestore(this, article);
  },
  renderScan() {
    const target = this.target;
    const tools = h("div", { class: "sr-scan-tools" + (target.kind === "hebrewbooks" ? " sr-scan-pager" : "") });
    if (target.kind === "hebrewbooks") {
      const input = h("input", { type: "number", min: "1", max: "99999", value: this.page, "aria-label": "מספר הדף בקובץ" });
      const change = p => { if (Number.isSafeInteger(p) && p > 0 && p < 100000) { this.page = p; this.renderScanFrame(); input.value = p; prev.disabled = p === 1; next.disabled = p === 99999; } };
      const prev = h("button", { type: "button", class: "btn sm", disabled: this.page === 1, onclick: () => change(this.page - 1) }, "הדף הקודם");
      const next = h("button", { type: "button", class: "btn sm", disabled: this.page === 99999, onclick: () => change(this.page + 1) }, "הדף הבא");
      tools.append(prev, h("form", { onsubmit: e => { e.preventDefault(); change(Number(input.value)); } }, h("label", null, "דף בקובץ ", input), h("button", { type: "submit", class: "btn sm" }, "מעבר")), next);
    }
    if (target.kind === "pdf") {
      const input = h("input", { type: "number", min: "1", value: this.page, "aria-label": "מספר העמוד בקובץ" });
      const total = h("span", { class: "sr-pdf-total" });
      const sync = () => { const n = this.pdfDocPages || 0; input.value = this.page; if (n) input.max = n; prev.disabled = this.page <= 1; next.disabled = !!n && this.page >= n; total.textContent = n ? " מתוך " + n : ""; };
      const change = p => { const n = this.pdfDocPages || 99999; if (Number.isSafeInteger(p) && p > 0 && p <= n) { this.page = p; this.renderScanFrame(); } sync(); };
      const prev = h("button", { type: "button", class: "btn sm", onclick: () => change(this.page - 1) }, "העמוד הקודם");
      const next = h("button", { type: "button", class: "btn sm", onclick: () => change(this.page + 1) }, "העמוד הבא");
      const parts = [prev, h("form", { onsubmit: e => { e.preventDefault(); change(Number(input.value)); } }, h("label", null, "עמוד ", input), total, " ", h("button", { type: "submit", class: "btn sm" }, "מעבר")), next];
      for (const part of parts) { part.classList.add("sr-pdf-pager"); part.hidden = true; }
      this.pdfPager = parts;
      this.pdfPagerSync = sync; tools.classList.add("sr-scan-pager"); tools.append(...parts);
    } else { this.pdfPager = null; this.pdfPagerSync = null; }
    const zoom = h("select", { "aria-label": "הגדלת צילום המקור", onchange: () => { this.zoom = zoom.value; this.renderScanFrame(); } }, ...[["page-width", "התאמה לרוחב"], ["100", "100%"], ["150", "150%"], ["200", "200%"]].map(([v, t]) => h("option", { value: v, selected: this.zoom === v }, t)));
    if (target.kind !== "drive") tools.append(zoom); this.scan = h("div", { class: "sr-scan" });
    this.body.append(tools, h("p", { class: "sr-notice" }, sourceScanNotice(this.info, target)), this.scan);
    this.renderScanFrame();
  },
  renderScanFrame() {
    this.stop();
    const url = sourcePDF(this.target, this.page, this.zoom); if (!url || !this.scan) return;
    if (this.original && this.target.kind === "hebrewbooks") this.original.href = `https://hebrewbooks.org/pdfpager.aspx?req=${this.target.book}&pgnum=${this.page}`;
    this.refreshSave?.();
    const file = h("a", { class: "linkbtn sr-file", href: url, target: "_blank", rel: "noopener noreferrer" }, this.target.kind === "drive" ? "פתיחת המסמך" : "פתיחת קובץ הדף", icon("i-ext"));
    if (this.target.kind === "hebrewbooks" && sourceGateway()) return this.renderScanCanvas(file);
    if (this.target.kind === "pdf") return this.renderPdfDocument(file, url);
    const status = h("p", { class: "sr-status", role: "status" }, this.target.kind === "drive" ? "אפשר לקרוא ולנווט באמצעות הכלים של מציג המסמך למטה." : "פותח את מציג המסמכים של הדפדפן…"), seq = this.scanSeq;
    const frame = h("iframe", { class: "sr-frame", src: url, title: this.target.kind === "hebrewbooks" ? "צילום המקור — דף " + this.page : "מסמך המקור", referrerpolicy: "no-referrer", onerror: () => { if (seq === this.scanSeq) status.textContent = "לא ניתן לפתוח את המציג. אפשר לנסות שוב או לפתוח את הקובץ."; } });
    this.scan.replaceChildren(status, frame, h("button", { class: "btn sm", type: "button", onclick: () => this.renderScanFrame() }, "טעינה מחדש"), file);
    this.scanTimer = setTimeout(() => { if (seq === this.scanSeq && this.dialog) status.textContent = "אם הדף אינו מופיע, אפשר לנסות טעינה מחדש או לפתוח את קובץ הדף. המציג תלוי בתמיכת הדפדפן."; }, 15000);
  },
  async renderScanCanvas(file) {
    const scan = this.scan, seq = this.scanSeq, controller = new AbortController(); this.controller = controller;
    const status = h("p", { class: "sr-status", role: "status" }, "טוען את צילום הדף מהיברובוקס…"); scan.replaceChildren(status, file);
    const current = () => seq === this.scanSeq && this.dialog && this.mode === "scan" && !controller.signal.aborted;
    let timeout; const deadline = new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(Error("timeout")); }, 26000); });
    try {
      const task = async () => {
        const key = this.target.book + "/" + this.page;
        const [lib, bytes] = await Promise.all([sourcePDFLibrary(), (async () => {
          if (this.pdfBytes.has(key)) return this.pdfBytes.get(key);
          const response = await fetch(sourceGateway() + "/v1/hebrewbooks/" + key, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
          if (response.status === 429) throw Object.assign(Error("rate_limited"), { retrySeconds: sourceRetrySeconds(response) });
          if (!response.ok) throw Error("unavailable"); const bytes = new Uint8Array(await response.arrayBuffer());
          if (bytes.length > 6 * 1024 * 1024 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw Error("invalid PDF");
          if (!current()) return null; if (this.pdfBytes.size >= 4) this.pdfBytes.delete(this.pdfBytes.keys().next().value); this.pdfBytes.set(key, bytes); return bytes;
        })()]);
        if (!current() || !bytes) return;
        status.textContent = "מצייר את צילום הדף…"; const loading = lib.getDocument(sourcePDFOptions(bytes.slice())); this.pdfLoading = loading;
        const pdf = await loading.promise; if (!current()) return;
        const page = await pdf.getPage(1); if (!current()) return;
        const natural = page.getViewport({ scale: 1 }), width = Math.max(220, scan.clientWidth - 4), scale = this.zoom === "page-width" ? width / natural.width : Number(this.zoom) / 100;
        const viewport = page.getViewport({ scale }), ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6000000 / (viewport.width * viewport.height)));
        const canvas = h("canvas", { role: "img", "aria-label": "צילום המקור מהיברובוקס, דף בקובץ " + this.page });
        canvas.width = Math.ceil(viewport.width * ratio); canvas.height = Math.ceil(viewport.height * ratio); canvas.style.width = Math.ceil(viewport.width) + "px"; canvas.style.height = Math.ceil(viewport.height) + "px";
        const render = page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] }); this.pdfRender = render;
        await render.promise; if (!current()) return;
        await sourcePDFValidateImages(lib, page, controller.signal); if (!current()) return;
        status.textContent = "צילום הדף נטען"; scan.replaceChildren(status, h("div", { class: "sr-canvas-wrap", tabindex: "0", "aria-label": "צילום הדף — אפשר לגלול" }, canvas), file);
      };
      await Promise.race([task(), deadline]);
    } catch (error) {
      if (seq !== this.scanSeq || !this.dialog || this.mode !== "scan") return;
      this.pdfRender?.cancel(); this.pdfLoading?.destroy().catch(() => {}); this.pdfLoading = null;
      const wait = error.retrySeconds || 0, note = h("p", null, wait ? "שירות המקור מגביל בקשות כרגע. אפשר לנסות שוב בעוד " + wait + " שניות." : "צילום המקור לא פוענח בשלמותו או שאינו זמין כרגע. אפשר לנסות שוב או לפתוח את הקובץ המקורי.");
      const retry = h("button", { type: "button", class: "btn", disabled: !!wait, onclick: () => this.renderScanFrame() }, "ניסיון נוסף");
      scan.replaceChildren(h("div", { class: "sr-empty", role: "status" }, h("h3", null, "צילום הדף לא נטען"), note, retry), file);
      if (wait) this.scanTimer = setTimeout(() => { if (seq === this.scanSeq && this.dialog && this.mode === "scan") { retry.disabled = false; note.textContent = "אפשר לנסות שוב כעת."; } }, wait * 1000);
    } finally { clearTimeout(timeout); }
  },
  renderPdfFrame(file, url, viewer) {
    const status = h("p", { class: "sr-status", role: "status" }, viewer ? "פותח את המסמך במציג של Google Drive…" : "פותח את מציג המסמכים של הדפדפן…"), seq = this.scanSeq;
    const frame = h("iframe", { class: "sr-frame", src: viewer ? sourcePdfDriveViewer(url) : url, title: "מסמך המקור", referrerpolicy: "no-referrer", onerror: () => { if (seq === this.scanSeq) status.textContent = "לא ניתן לפתוח את המציג. אפשר לנסות שוב או לפתוח את הקובץ."; } });
    const again = h("button", { class: "btn sm", type: "button", onclick: () => this.renderScanFrame() }, "טעינה מחדש");
    const toggle = viewer
      ? h("a", { class: "linkbtn sr-pdf-toggle", href: url, target: "_blank", rel: "noopener noreferrer" }, "פתיחה ישירה של ה־PDF", icon("i-ext"))
      : sourcePdfInlineMissing() ? h("button", { class: "btn sm sr-pdf-toggle", type: "button", onclick: () => { this.pdfForceViewer = true; this.renderScanFrame(); } }, "הצגה במציג של Google Drive") : null;
    if (viewer && this.page > 1) status.textContent = "פותח את המסמך במציג של Google Drive… המקור מפנה לעמוד " + this.page + " בקובץ; אפשר לעבור אליו בשדה ״דף״ של המציג.";
    this.scan.replaceChildren(status, frame, h("div", { class: "sr-pdf-actions" }, again, toggle), file);
    this.scanTimer = setTimeout(() => { if (seq === this.scanSeq && this.dialog) status.textContent = viewer ? "אם המסמך אינו מופיע (למשל קובץ גדול מדי למציג של Google Drive), אפשר לנסות טעינה מחדש או לפתוח את קובץ הדף ישירות." : "אם הדף אינו מופיע, אפשר לנסות טעינה מחדש או לפתוח את קובץ הדף. המציג תלוי בתמיכת הדפדפן."; }, 15000);
  },
  async renderPdfDocument(file, url) {
    if (this.pdfPager) for (const part of this.pdfPager) part.hidden = true;
    const clean = sourcePdfCleanUrl(this.target.url), cached = this.pdfDocs?.get(clean);
    this.pdfDocPages = cached ? cached.numPages : 0;
    if (!cached && (this.pdfNoCors?.has(clean) || this.pdfForceViewer)) return this.renderPdfFrame(file, url, !!this.pdfForceViewer || sourcePdfInlineMissing());
    const proxied = cached ? "" : sourcePdfProxyUrl(clean);
    const useProxyFirst = !cached && !!proxied && sourcePdfKnownNoCors(clean);
    const scan = this.scan, seq = this.scanSeq, controller = new AbortController(); this.controller = controller;
    const status = h("p", { class: "sr-status", role: "status" }, "טוען את מסמך המקור…"); scan.replaceChildren(status, file);
    const current = () => seq === this.scanSeq && this.dialog && this.mode === "scan" && !controller.signal.aborted;
    let timeout, doc = cached, freshDoc = null, stage = doc ? "render" : (useProxyFirst ? "proxy" : "fetch");
    const deadlineMs = proxied ? 120000 : 60000;
    const deadline = new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); this.pdfLoading?.destroy().catch(() => {}); reject(Error("timeout")); }, deadlineMs); });
    const cachePdfDoc = loaded => {
      this.pdfDocs = this.pdfDocs || new Map();
      if (this.pdfDocs.size >= 2) { const [k, old] = this.pdfDocs.entries().next().value; this.pdfDocs.delete(k); old.destroy?.().catch?.(() => {}); }
      this.pdfDocs.set(clean, loaded);
    };
    const openProxiedDoc = async lib => {
      stage = "proxy"; status.textContent = "טוען את מסמך המקור…";
      const loading = lib.getDocument(sourcePDFStreamOptions(proxied)); this.pdfLoading = loading;
      const loaded = await loading.promise; this.pdfLoading = null;
      if (!current()) { loaded.destroy?.().catch?.(() => {}); return null; }
      return loaded;
    };
    try {
      const task = async () => {
        if (!doc) {
          if (useProxyFirst) {
            const lib = await sourcePDFLibrary();
            if (!current()) return;
            doc = await openProxiedDoc(lib);
            if (!doc || !current()) return;
            freshDoc = doc;
          } else {
            const libPromise = sourcePDFLibrary();
            libPromise.catch(() => {});
            let bytes = null;
            try {
              const response = await fetch(clean, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer", mode: "cors" });
              if (!response.ok) throw Error("unavailable");
              if (Number(response.headers.get("content-length")) > SOURCE_PDF_MAX_BYTES) throw Error("too large");
              const buf = new Uint8Array(await response.arrayBuffer());
              if (buf.length > SOURCE_PDF_MAX_BYTES || new TextDecoder().decode(buf.slice(0, 1024)).indexOf("%PDF-") < 0) throw Error("invalid PDF");
              bytes = buf;
            } catch (fetchErr) {
              if (!current() || !proxied) throw fetchErr;
            }
            const lib = await libPromise;
            if (!current()) return;
            if (bytes) {
              stage = "render"; status.textContent = "מצייר את המסמך…";
              const loading = lib.getDocument(sourcePDFOptions(bytes)); this.pdfLoading = loading;
              doc = await loading.promise; this.pdfLoading = null; if (!current()) { doc.destroy?.().catch?.(() => {}); return; }
              cachePdfDoc(doc);
            } else {
              doc = await openProxiedDoc(lib);
              if (!doc || !current()) return;
              freshDoc = doc;
            }
          }
        }
        if (!current()) return;
        this.pdfDocPages = doc.numPages;
        if (this.page > doc.numPages) this.page = doc.numPages;
        if (this.page < 1) this.page = 1;
        status.textContent = "מצייר את המסמך…";
        const page = await doc.getPage(this.page); if (!current()) { if (freshDoc) freshDoc.destroy?.().catch?.(() => {}); return; }
        if (freshDoc) { cachePdfDoc(freshDoc); freshDoc = null; }
        stage = "render";
        const natural = page.getViewport({ scale: 1 }), width = Math.max(220, scan.clientWidth - 4), scale = this.zoom === "page-width" ? width / natural.width : Number(this.zoom) / 100;
        const viewport = page.getViewport({ scale }), ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6000000 / (viewport.width * viewport.height)));
        const canvas = h("canvas", { role: "img", "aria-label": "מסמך המקור, עמוד " + this.page + " מתוך " + doc.numPages });
        canvas.width = Math.ceil(viewport.width * ratio); canvas.height = Math.ceil(viewport.height * ratio); canvas.style.width = Math.ceil(viewport.width) + "px"; canvas.style.height = Math.ceil(viewport.height) + "px";
        const render = page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] }); this.pdfRender = render;
        await render.promise; if (!current()) return;
        status.textContent = "עמוד " + this.page + " מתוך " + doc.numPages;
        if (this.pdfPager) { for (const part of this.pdfPager) part.hidden = false; this.pdfPagerSync?.(); }
        scan.replaceChildren(status, h("div", { class: "sr-canvas-wrap", tabindex: "0", "aria-label": "מסמך המקור — אפשר לגלול" }, canvas), file);
      };
      await Promise.race([task(), deadline]);
    } catch (error) {
      if (freshDoc) { freshDoc.destroy?.().catch?.(() => {}); freshDoc = null; }
      if (seq !== this.scanSeq || !this.dialog || this.mode !== "scan") return;
      this.pdfRender?.cancel(); this.pdfLoading?.destroy().catch(() => {}); this.pdfLoading = null;
      if (stage === "fetch" || stage === "proxy") { (this.pdfNoCors = this.pdfNoCors || new Set()).add(clean); return this.renderPdfFrame(file, url, sourcePdfInlineMissing()); }
      const note = h("p", null, "המסמך לא פוענח בשלמותו. אפשר לנסות שוב או לפתוח את הקובץ המקורי.");
      scan.replaceChildren(h("div", { class: "sr-empty", role: "status" }, h("h3", null, "המסמך לא נטען"), note, h("button", { type: "button", class: "btn", onclick: () => this.renderScanFrame() }, "ניסיון נוסף")), file);
    } finally { clearTimeout(timeout); }
  },
  async renderLibrary() {
    const body = this.body, controller = new AbortController(); this.controller = controller;
    body.append(h("p", { role: "status", class: "sr-status" }, "טוען טקסט והערות מספריית חב״ד…"));
    const timeout = setTimeout(() => controller.abort(), 22000);
    try {
      const response = await fetch(sourceGateway() + "/v1/library/" + this.libraryPage, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) throw Error("unavailable"); const data = await response.json();
      if (this.controller !== controller || controller.signal.aborted || !this.dialog || this.mode !== "text") return;
      if (!data.html && !data.children?.length) throw Error("empty source");
      if (!this.libraryRoot && data.children?.length) this.libraryRoot = data;
      body.replaceChildren(h("p", { class: "sr-notice" }, (data.breadcrumb || []).map(x => x.title).join(" › ")));
      const root = this.libraryRoot;
      if (this.original) this.original.href = data.url;
      this.refreshSave?.();
      if (root) {
        const select = h("select", { "aria-label": "בחירת דף במקור", onchange: () => { this.libraryPage = select.value; this.render(); } }, h("option", { value: root.id, selected: data.id === root.id }, "בחירת דף מתוך " + root.title), ...root.children.map(x => h("option", { value: x.id, selected: x.id === data.id }, x.page ? x.title + " · " + x.page : x.title)));
        const i = root.children.findIndex(x => x.id === data.id), move = delta => { this.libraryPage = root.children[i + delta].id; this.render(); };
        body.append(h("div", { class: "sr-scan-tools" }, h("button", { type: "button", class: "btn sm", disabled: i <= 0, onclick: () => move(-1) }, "הדף הקודם"), select, h("button", { type: "button", class: "btn sm", disabled: i < 0 || i >= root.children.length - 1, onclick: () => move(1) }, "הדף הבא")));
      }
      if (!data.html) { body.append(h("p", null, "בחרו דף לקריאה. הטקסט וההערות יופיעו כאן.")); return; }
      const prefix = "sr-library-" + data.id;
      const article = h("article", { class: "sr-text", dir: "rtl" }, sourceSafeHTML(sourceLibraryMarkup(data.html), prefix)); body.append(article);
      if (data.footnotes) body.append(h("section", { class: "sr-text sr-notes", "aria-label": "הערות המקור" }, h("h3", null, "הערות המקור"), sourceSafeHTML(sourceLibraryMarkup(data.footnotes, true), prefix)));
      body.append(h("p", { class: "sr-notice" }, "הנוסח וההערות כפי שהתקבלו מספריית חב״ד. מוצגת יחידת המקור שנבחרה; אין בכך אימות של זיהוי הציטוט בביאור."));
      sourceTextFind(this, article);
      this.noteCleanup = notebookMount(article, notebookSourceBase(this));
      article.dataset.sourceUrl = this.original?.href || this.info.url;
      notebookSourceRestore(this, article);
      sourceLibraryPages(this, data);
    } catch (_) {
      if (!this.dialog || this.mode !== "text" || this.controller !== controller) return;
      body.replaceChildren(h("div", { class: "sr-empty", role: "status" }, h("h3", null, "לא ניתן לטעון כעת את המקור מספריית חב״ד"), h("p", null, "אפשר לנסות שוב או לפתוח באתר המקור."), h("button", { type: "button", class: "btn", onclick: () => this.render() }, "ניסיון נוסף")));
    } finally { clearTimeout(timeout); }
  },
  async renderFull() {
    const body = this.body, ticket = this.ticket, [shard, key] = String(this.info.tx || "").split("|");
    body.append(h("p", { role: "status", class: "sr-status" }, "טוען את הדף המלא…"));
    let entry = null;
    try { entry = (await loadChunk("cite-text-" + shard))?.[key] || null; } catch (_) { entry = null; }
    if (ticket !== this.ticket || !this.dialog || this.mode !== "full") return;
    body.replaceChildren();
    if (!entry?.t) { body.append(h("div", { class: "sr-empty", role: "status" }, h("h3", null, "לא ניתן לטעון כעת את הדף המלא"), h("p", null, "אפשר לעבור לקטעים בביאור או לצילום הדף."), h("button", { type: "button", class: "btn", onclick: () => this.render() }, "ניסיון נוסף"))); return; }
    let blocks = String(entry.t).split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
    if (this.info?.license === "pd-foundational") blocks = blocks.map(stripModernApparatus).filter(Boolean);
    const notice = entry.s === "ocr"
      ? "הדף המלא, מתוך סריקה (OCR). ייתכנו שגיאות זיהוי; לנוסח המדויק ראו את צילום הדף. הציטוט מסומן בטקסט."
      : entry.s === "sefaria" || entry.ed
        ? ("הדף המלא, נוסח היסוד" + (entry.ed ? " מתוך המהדורה: " + entry.ed : "") + ". הציטוט מסומן בטקסט.")
        : "הדף המלא, מהטקסט הדיגיטלי של ספריית חב״ד. הציטוט מסומן בטקסט.";
    body.append(h("p", { class: "sr-notice" }, notice));
    const article = h("article", { class: "sr-text sr-full", dir: "rtl" });
    for (const block of blocks) article.append(h("p", null, block));
    body.append(article);
    sourceTextFind(this, article);
    this.noteCleanup = notebookMount(article, notebookSourceBase(this));
    article.dataset.sourceUrl = this.original?.href || this.info.url;
    notebookSourceRestore(this, article);
  },
  async renderText() {
    const body = this.body, target = this.target, controller = new AbortController(); this.controller = controller;
    body.append(h("p", { role: "status", class: "sr-status" }, "טוען את נוסח המקור מספריא…"));
    const timeout = setTimeout(() => controller.abort(), 18000);
    try {
      let ref = target.ref;
      if (!/\d/.test(ref)) {
        const reference = await fetch("https://www.sefaria.org/api/ref/" + encodeURIComponent(ref), { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
        if (!reference.ok) throw new Error("reference unavailable");
        const metadata = await reference.json();
        if (this.controller !== controller || controller.signal.aborted || !this.dialog || this.mode !== "text") return;
        const first = metadata.navigation_refs?.first_available_section_ref;
        if (metadata.is_ref !== true || typeof first !== "string" || !first.trim() || first.length >= 500 || first === ref) throw new Error("no available section");
        ref = first;
      }
      const response = await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref) + "?version=primary&return_format=default", { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) throw new Error("source unavailable");
      const data = await response.json(); if (this.controller !== controller || controller.signal.aborted || !this.dialog || this.mode !== "text") return;
      const version = data.versions?.[0]; let blocks = sourceTextBlocks(version?.text); if (this.info?.license === "pd-foundational") blocks = blocks.map(stripModernApparatus).filter(Boolean);
      if (!blocks.length) throw new Error("empty source");
      const license = version.license && version.license !== "unknown" ? version.license : "";
      body.replaceChildren(h("p", { class: "sr-notice" }, [data.heRef || data.ref || target.ref, version.versionTitle, license].filter(Boolean).join(" · ")));
      if (typeof data.ref === "string" && data.ref) {
        if (this.original) this.original.href = "https://www.sefaria.org/" + encodeURIComponent(data.ref.replace(/ /g, "_"));
        this.refreshSave?.();
      }
      const move = ref => { this.target = { ...target, ref }; this.render(); };
      const validRef = ref => typeof ref === "string" && ref.trim() && ref.length < 500;
      if (validRef(data.prev) || validRef(data.next)) body.append(h("div", { class: "sr-scan-tools" }, h("button", { type: "button", class: "btn sm", disabled: !validRef(data.prev), onclick: () => { if (validRef(data.prev)) move(data.prev); } }, "הקטע הקודם"), h("button", { type: "button", class: "btn sm", disabled: !validRef(data.next), onclick: () => { if (validRef(data.next)) move(data.next); } }, "הקטע הבא")));
      const article = h("article", { class: "sr-text", dir: version.direction === "ltr" ? "ltr" : "rtl" });
      for (const block of blocks) article.append(h("p", null, sourceSafeHTML(block)));
      const edition = [version.versionTitle, version.license && version.license !== "unknown" ? version.license : ""].filter(Boolean).join(" · ");
      body.append(article, h("p", { class: "sr-notice" }, this.info?.license === "pd-foundational" ? ("מוצג נוסח היסוד בלבד, בלי תוספות עריכה מודרניות" + (edition ? ". המהדורה: " + edition : ".") + " הטקסט התקבל מספריא; אין בכך אישור לזיהוי הציטוט בביאור.") : "הנוסח מוצג כפי שהתקבל מספריא. אין בכך אישור להתאמת המהדורה או לזיהוי הציטוט בביאור."));
      sourceTextFind(this, article);
      this.noteCleanup = notebookMount(article, notebookSourceBase(this));
      article.dataset.sourceUrl = this.original?.href || this.info.url;
      notebookSourceRestore(this, article);
    } catch (_) {
      if (!this.dialog || this.mode !== "text" || this.controller !== controller) return;
      body.replaceChildren(h("div", { class: "sr-empty" }, h("h3", null, "לא ניתן לטעון כעת את טקסט המקור"), h("p", null, "אפשר לנסות שוב או לפתוח את המקור באתר ספריא."), h("button", { type: "button", class: "btn", onclick: () => this.render() }, "ניסיון נוסף")));
    } finally { clearTimeout(timeout); }
  },
};
window.addEventListener("hashchange", () => SourceReader.close(false));
/* Existing text and catalogue links keep their real href (including modifier-click). */
document.addEventListener("click", e => {
  if (e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest?.("#view a[href],#aside a[href]");
  if (!link || link.hasAttribute("download") || link.closest("#source-reader")) return;
  const target = sourceTarget(link.href); if (!target || target.kind === "link" || (target.kind === "library" && !sourceGateway())) return;
  e.preventDefault();
  const title = link.closest("li")?.textContent || link.closest("tr")?.querySelector("td")?.textContent || link.textContent;
  SourceReader.open({ title: trunc(title, 150) || "מקור", url: link.href }, link);
});

/* Personal source bookmarks contain metadata only, never downloaded source text. */
const SOURCE_SAVED_KEY = "chavruta-sources-saved-v1";
function savedSourceRecord(info) {
  const u = sourceURL(info?.url); if (!u) return null;
  const target = sourceTarget(u.href, info.pdfPage);
  if (target?.kind === "hebrewbooks") { u.pathname = "/pdfpager.aspx"; u.search = "req=" + target.book + "&pgnum=" + target.page; u.hash = ""; }
  else if (target?.kind === "library") { u.search = ""; u.hash = ""; }
  else if (target?.kind === "pdf") u.hash = "page=" + Math.max(1, Number(info.pdfPage) || Number(new URLSearchParams(u.hash.slice(1)).get("page")) || 1);
  const row = { url: u.href, title: String(info.title || "מקור").slice(0, 300) };
  for (const key of ["author", "book", "node", "page"]) if (typeof info[key] === "string" || typeof info[key] === "number") row[key] = String(info[key]).slice(0, 300);
  if (target?.kind === "hebrewbooks") row.pdfPage = target.page;
  else if (target?.kind === "pdf") row.pdfPage = Number(new URLSearchParams(u.hash.slice(1)).get("page"));
  if (target?.kind === "maamarim" && sourceSection(info.section)) row.section = info.section;
  return row;
}
function savedSourceRows() {
  try { const rows = JSON.parse(localStorage.getItem(SOURCE_SAVED_KEY) || "[]"); if (!Array.isArray(rows)) return []; const seen = new Set(); return rows.slice(0, 100).map(savedSourceRecord).filter(row => row && !seen.has(row.url) && seen.add(row.url)); } catch (_) { return []; }
}
function savedSourceWrite(rows) {
  try { localStorage.setItem(SOURCE_SAVED_KEY, JSON.stringify(rows)); window.dispatchEvent?.(new Event("sourceschange")); return true; } catch (_) { return false; }
}
function sourceSaveControl(reader) {
  const button = h("button", { type: "button", class: "btn sm" }), status = h("span", { class: "sr-save-status", role: "status" });
  const current = () => savedSourceRecord({ ...reader.info, section: reader.section, url: reader.original?.href || reader.info.url, pdfPage: reader.page && reader.target?.kind === "hebrewbooks" ? reader.page : reader.info.pdfPage });
  const refresh = () => { const row = current(), saved = row && savedSourceRows().find(x => x.url === row.url), changed = saved && saved.section !== row.section; button.disabled = !row; button.setAttribute("aria-pressed", String(!!saved && !changed)); button.textContent = changed ? "עדכון מקום הקריאה" : saved ? "הסרה מהמקורות שלי" : "שמירה למקורות שלי"; };
  button.addEventListener("click", () => {
    const row = current(); if (!row) return;
    const rows = savedSourceRows(), saved = rows.find(x => x.url === row.url), changed = saved && saved.section !== row.section;
    if (!saved && rows.length >= 100) { status.textContent = "אפשר לשמור עד 100 מקורות. ניתן להסיר מקורות מהרשימה."; return; }
    const next = saved && !changed ? rows.filter(x => x.url !== row.url) : [row, ...rows.filter(x => x.url !== row.url)];
    status.textContent = savedSourceWrite(next) ? changed ? "מקום הקריאה עודכן" : saved ? "המקור הוסר מהרשימה" : "המקור נשמר בדפדפן הזה" : "השמירה בדפדפן אינה זמינה. המקור לא נשמר.";
    refresh();
  });
  reader.refreshSave = () => { status.textContent = ""; refresh(); }; refresh();
  return h("div", { class: "sr-save" }, button, status);
}
VIEWS.saved = function () {
  const main = $("#view"); main.className = "main page"; main.replaceChildren(); document.title = "המקורות שלי · חברותא";
  main.append(h("h1", { class: "page-title" }, "המקורות שלי"), h("p", { class: "lede" }, "מקורות ששמרת לחזרה בהמשך. הרשימה נשמרת בדפדפן הזה, ללא סנכרון בין מכשירים."));
  main.append(h("a", { class: "btn", href: mkHash(["notebook"]) }, "למחברת הלימוד ולגיבוי"));
  const content = h("div", { class: "saved-sources" }), notice = h("p", { role: "status" }); main.append(notice, content);
  const render = () => {
    const rows = savedSourceRows(); content.replaceChildren();
    if (!rows.length) { content.append(h("p", null, "עוד אין כאן מקורות. בחלון הקריאה של מקור אפשר לבחור ׳שמירה למקורות שלי׳."), h("a", { class: "btn", href: mkHash(["sources"]) }, "לעיון במקורות")); return; }
    const list = h("ul");
    for (const row of rows) {
      const remove = h("button", { type: "button", class: "linkbtn", "aria-label": "הסרת " + row.title, onclick: () => {
        if (!savedSourceWrite(savedSourceRows().filter(x => x.url !== row.url))) { notice.textContent = "לא ניתן לעדכן את הרשימה בדפדפן הזה."; return; }
        render(); notice.replaceChildren("המקור הוסר. ", h("button", { class: "linkbtn", type: "button", onclick: () => { const current = savedSourceRows(); if (savedSourceWrite([row, ...current.filter(x => x.url !== row.url)].slice(0, 100))) { notice.textContent = "המקור הוחזר לרשימה"; render(); } } }, "ביטול ההסרה"));
      } }, "הסרה");
      list.append(h("li", null, h("div", null, sourceLink(row, row.title), h("p", { class: "muted" }, [row.author, row.book, row.pdfPage ? "דף בקובץ " + row.pdfPage : row.page ? "ע׳ " + row.page : "", sourceTarget(row.url)?.provider].filter(Boolean).join(" · "))), remove));
    }
    content.append(list);
  }; render(); window.scrollTo(0, 0);
};

/* User-authored notes and small text anchors only. Nothing is sent to a server. */
const NOTEBOOK_KEY = "chavruta-notebook-v1";
const NOTEBOOK_LIMIT = 500;
const NOTE_COLORS = { gold: "צהוב", green: "ירוק", blue: "כחול", rose: "ורוד" };
function notebookString(value, max) { return typeof value === "string" && value.length <= max ? value : null; }
function notebookRecord(value) {
  if (!value || typeof value !== "object" || typeof value.id !== "string" || !/^[a-zA-Z0-9-]{1,90}$/.test(value.id)) return null;
  const a = value.anchor;
  if (!a || !["biur", "source"].includes(a.kind) || !Object.hasOwn(NOTE_COLORS, value.color)) return null;
  const text = notebookString(value.text, 8000), title = notebookString(a.title, 300), quote = notebookString(a.quote, 2000);
  if (text === null || title === null || quote === null || (!text.trim() && !quote.trim())) return null;
  if (![value.created, value.updated].every(t => Number.isSafeInteger(t) && t > 0 && t <= 8640000000000000)) return null;
  const anchor = { kind: a.kind, title, quote };
  if (a.kind === "biur") {
    for (const key of ["doc", "part", "block"]) {
      if (notebookString(a[key], 180) === null || (key === "doc" && !a[key]) || /[\u0000-\u001f]/.test(a[key])) return null;
      anchor[key] = a[key];
    }
  } else {
    const u = sourceURL(a.url); if (!u || u.href.length > 2048) return null;
    anchor.url = u.href;
    if (a.section !== undefined) { if (!sourceSection(a.section) || sourceTarget(u.href)?.kind !== "maamarim") return null; anchor.section = a.section; }
  }
  if (Number.isSafeInteger(a.start) && a.start >= 0 && Number.isSafeInteger(a.end) && a.end > a.start && a.end <= 400000) {
    anchor.start = a.start; anchor.end = a.end;
    for (const key of ["prefix", "suffix"]) anchor[key] = notebookString(a[key] || "", 80) ?? "";
  }
  return { id: value.id, anchor, text, color: value.color, created: value.created, updated: value.updated };
}
function notebookRows() {
  const raw = localStorage.getItem(NOTEBOOK_KEY); if (!raw) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length > NOTEBOOK_LIMIT || rows.some(row => !notebookRecord(row)) || new Set(rows.map(x => x.id)).size !== rows.length) throw Error("notebook-unreadable");
  return rows.map(notebookRecord);
}
function notebookWrite(rows) {
  if (rows.length > NOTEBOOK_LIMIT || rows.some(row => !notebookRecord(row)) || new Set(rows.map(x => x.id)).size !== rows.length) throw Error("notebook-limit");
  localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(rows));
  window.dispatchEvent(new Event("notebookchange"));
}
function notebookID() { return "n-" + (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)); }
function notebookSignature(row) { return JSON.stringify([row.anchor, row.text, row.color]); }
function notebookContextRows(rows, base) {
  if (base?.kind === "biur" && typeof base.doc === "string" && base.doc) return rows.filter(row => row.anchor.kind === "biur" && row.anchor.doc === base.doc);
  const url = base?.kind === "source" && sourceURL(base.url)?.href;
  return url ? rows.filter(row => row.anchor.kind === "source" && row.anchor.url === url) : [];
}
function notebookMerge(current, incoming) {
  const rows = current.map(notebookRecord), signatures = new Set(rows.map(notebookSignature)), ids = new Set(rows.map(x => x.id));
  for (const item of incoming) {
    const row = notebookRecord(item); if (!row) throw Error("invalid-note");
    const signature = notebookSignature(row); if (signatures.has(signature)) continue;
    if (ids.has(row.id)) row.id = notebookID();
    rows.push(row); ids.add(row.id); signatures.add(signature);
  }
  if (rows.length > NOTEBOOK_LIMIT) throw Error("notebook-limit");
  return rows;
}
/* Prefer an exact offset+context; otherwise only an unambiguous literal match. */
function notebookLocate(raw, anchor) {
  if (!anchor.quote) return null;
  const { start, end, prefix = "", suffix = "" } = anchor;
  if (Number.isSafeInteger(start) && raw.slice(start, end) === anchor.quote && raw.slice(Math.max(0, start - prefix.length), start) === prefix && raw.slice(end, end + suffix.length) === suffix) return { start, end };
  const matches = []; let at = -1;
  while ((at = raw.indexOf(anchor.quote, at + 1)) >= 0) {
    const finish = at + anchor.quote.length;
    if ((!prefix || raw.slice(Math.max(0, at - prefix.length), at) === prefix) && (!suffix || raw.slice(finish, finish + suffix.length) === suffix)) matches.push({ start: at, end: finish });
    if (matches.length > 1) return null;
  }
  return matches[0] || null;
}

const NEWS_PERSONAL_KEY = "chavruta-news-personal-v1";
function newsPersonalClean(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.terms) || value.terms.length > 8 || value.terms.some(x => typeof x !== "string" || x.length > 60) || !Array.isArray(value.saved) || value.saved.length > 100) throw Error("invalid-news-personal");
  const saved = [], seen = new Set();
  for (const item of value.saved) {
    const u = sourceURL(item?.u), pdf = item?.pdf ? sourceURL(item.pdf) : null;
    if (!u || u.href.length > 2048 || typeof item.t !== "string" || item.t.length > 300 || (item.pdf && !pdf)) throw Error("invalid-news-item");
    if (seen.has(u.href)) continue; seen.add(u.href);
    saved.push({ t: item.t, u: u.href, ...(pdf ? { pdf: pdf.href } : {}), src: String(item.src || "").slice(0, 150) });
  }
  return { terms: [...new Set(value.terms.map(x => x.trim()).filter(Boolean))], saved };
}
function newsPersonalRead() { const raw = localStorage.getItem(NEWS_PERSONAL_KEY); return raw ? newsPersonalClean(JSON.parse(raw)) : { terms: [], saved: [] }; }
function newsPersonalWrite(value) { localStorage.setItem(NEWS_PERSONAL_KEY, JSON.stringify(newsPersonalClean(value))); }
function newsInterestMatch(item, terms) {
  const text = sourceFold([item.t, item.checked === true ? item.s : "", ...(Array.isArray(item.tags) ? item.tags : [])].filter(Boolean).join(" ")).text;
  return terms.some(term => sourceFold(term).text && text.includes(sourceFold(term).text));
}
function newsSaveButton(item) {
  const status = h("span", { role: "status" }), button = h("button", { type: "button", class: "btn sm" });
  const render = () => { try { const saved = newsPersonalRead().saved.some(x => x.u === sourceURL(item.u)?.href); button.textContent = saved ? "הסרה מהקריאה להמשך" : "שמירה לקריאה בהמשך"; button.setAttribute("aria-pressed", String(saved)); } catch (_) { button.textContent = "שמירה לקריאה בהמשך"; } };
  button.addEventListener("click", () => { try {
    const value = newsPersonalRead(), url = sourceURL(item.u)?.href, saved = value.saved.some(x => x.u === url);
    if (!saved && value.saved.length >= 100) { status.textContent = "אפשר לשמור עד 100 פרסומים."; return; }
    value.saved = saved ? value.saved.filter(x => x.u !== url) : [{ t: item.t, u: item.u, pdf: item.pdf, src: item.src }, ...value.saved]; newsPersonalWrite(value); render(); status.textContent = saved ? "הוסר מהרשימה" : "נשמר לקריאה בהמשך בדפדפן הזה";
  } catch (_) { status.textContent = "השמירה בדפדפן אינה זמינה. הרשימה לא עודכנה."; } }); render();
  return h("div", { class: "notebook-actions news-save" }, button, status);
}
function newsPersonalControls(onchange) {
  let initial; try { initial = newsPersonalRead().terms; } catch (_) { initial = []; }
  const input = h("input", { type: "text", maxlength: "480", value: initial.join(", "), placeholder: "למשל: בראשית, תפילה, אהבת ישראל", "aria-label": "הפרשות והנושאים שמעניינים אותי" }), status = h("p", { role: "status" });
  return h("details", { class: "news-personal no-print" }, h("summary", null, "הפרשות והנושאים שלי"), h("p", null, "עד שמונה מילים או ביטויים, מופרדים בפסיקים. הסינון מחפש אותם בכותרת, בתגיות ובתקציר שנבדק. פרסום ללא אזכור מפורש עשוי שלא להופיע."),
    h("form", { onsubmit: e => { e.preventDefault(); const terms = input.value.split(/[,،\n]/).map(x => x.trim()).filter(Boolean); if (terms.length > 8 || terms.some(x => x.length > 60)) { status.textContent = "אפשר לבחור עד שמונה ביטויים, עד 60 תווים לביטוי."; return; } try { const value = newsPersonalRead(); value.terms = terms; newsPersonalWrite(value); status.textContent = "הנושאים נשמרו בדפדפן הזה"; onchange(terms); } catch (_) { status.textContent = "לא ניתן לשמור את הנושאים בדפדפן הזה."; } } }, input, h("button", { class: "btn sm", type: "submit" }, "שמירת הנושאים")), status, h("a", { href: mkHash(["later"]) }, "הפרסומים ששמרתי לקריאה בהמשך"));
}
VIEWS.later = function () {
  const main = $("#view"); main.className = "main page"; main.replaceChildren(h("h1", { class: "page-title" }, "לקריאה בהמשך"), h("p", { class: "lede" }, "פרסומים ששמרת מתוך ׳מה חדש׳. הקישורים נשמרים בדפדפן הזה גם לאחר שהפרסום יוצא מחלון העדכונים."), h("a", { class: "btn", href: mkHash(["new"]) }, "בחזרה למה חדש"));
  const notice = h("p", { role: "status" }), list = h("div", { class: "newlist" }); main.append(notice, list);
  const draw = () => { list.replaceChildren(); try {
    const rows = newsPersonalRead().saved;
    if (!rows.length) list.append(h("p", null, "עוד אין כאן פרסומים. אפשר לשמור פריטים מתוך ׳מה חדש׳."));
    for (const row of rows) list.append(h("article", { class: "newitem" }, h("h2", null, h("a", { href: row.u, target: "_blank", rel: "noopener noreferrer", dir: "auto" }, row.t)), h("p", { class: "muted" }, row.src), row.pdf ? sourceLink({ title: row.t, url: row.pdf }, "קריאת PDF כאן", { class: "btn sm" }) : null, h("button", { class: "linkbtn", type: "button", onclick: () => { try { const value = newsPersonalRead(); value.saved = value.saved.filter(x => x.u !== row.u); newsPersonalWrite(value); draw(); notice.replaceChildren("הפרסום הוסר. ", h("button", { class: "linkbtn", type: "button", onclick: () => { try { const value = newsPersonalRead(); if (value.saved.length >= 100) throw Error("limit"); if (!value.saved.some(x => x.u === row.u)) value.saved.unshift(row); newsPersonalWrite(value); draw(); notice.textContent = "הפרסום הוחזר"; } catch (_) { notice.textContent = "לא ניתן להחזיר את הפרסום כעת."; } } }, "ביטול ההסרה")); } catch (_) { notice.textContent = "לא ניתן לעדכן את הרשימה."; } } }, "הסרה")));
  } catch (_) { notice.textContent = "לא ניתן לקרוא את הרשימה השמורה. הנתונים הקיימים לא שונו."; } }; draw(); window.scrollTo(0, 0);
};

/* Validate the entire import before writing; merge never silently discards notes. */
function personalSavedSources() {
  const raw = localStorage.getItem(SOURCE_SAVED_KEY); if (!raw) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length > 100 || rows.some(row => !savedSourceRecord(row))) throw Error("unreadable-sources");
  return rows.map(savedSourceRecord);
}
function personalPositions() {
  const rows = {};
  for (const doc of S.core.docs) { const raw = localStorage.getItem("chavruta-pos:" + doc.id); if (raw) { const value = JSON.parse(raw); if (value) rows[doc.id] = value; } }
  return rows;
}
function personalBackupData() {
  return { format: "chavruta-personal-backup", version: 1, exported: new Date().toISOString(), notes: notebookRows(), sources: personalSavedSources(), reading: window.chavrutaPreferences.exportData(), positions: personalPositions(), news: newsPersonalRead() };
}
function personalBackupValidate(data) {
  if (!data || data.format !== "chavruta-personal-backup" || data.version !== 1 || !Array.isArray(data.notes) || data.notes.length > NOTEBOOK_LIMIT || !Array.isArray(data.sources) || data.sources.length > 100) throw Error("invalid-backup");
  const notes = data.notes.map(notebookRecord); if (notes.some(x => !x) || new Set(notes.map(x => x.id)).size !== notes.length) throw Error("invalid-notes");
  const sources = data.sources.map(savedSourceRecord); if (sources.some(x => !x)) throw Error("invalid-sources");
  const P = window.chavrutaPreferences, r = data.reading;
  if (!r || r.format !== "chavruta-reading-preferences" || r.version !== 1 || !r.preferences || typeof r.preferences !== "object" || Array.isArray(r.preferences) || !Array.isArray(r.profiles) || r.profiles.length > 8) throw Error("invalid-preferences");
  const reading = { format: r.format, version: 1, preferences: P.model.sanitize(r.preferences), profiles: P.model.cleanProfiles(r.profiles) };
  if (!data.positions || typeof data.positions !== "object" || Array.isArray(data.positions) || Object.keys(data.positions).length > 1000) throw Error("invalid-positions");
  const positions = {};
  for (const [id, value] of Object.entries(data.positions)) {
    if (!/^[\w-]{1,180}$/.test(id) || ["__proto__", "constructor", "prototype"].includes(id) || !value || notebookString(value.id, 180) === null || notebookString(value.part || "", 180) === null || !Number.isSafeInteger(value.t) || value.t <= 0) throw Error("invalid-position");
    positions[id] = { id: value.id, part: value.part || "", t: value.t };
  }
  return { notes, sources, reading, positions, news: newsPersonalClean(data.news) };
}
function personalBackupImport(data, applyReading = false) {
  const clean = personalBackupValidate(data), P = window.chavrutaPreferences;
  const notes = notebookMerge(notebookRows(), clean.notes), currentSources = personalSavedSources(), sources = [...currentSources], urls = new Set(sources.map(x => x.url));
  for (const source of clean.sources) if (!urls.has(source.url)) { sources.push(source); urls.add(source.url); }
  if (sources.length > 100) throw Error("source-limit");
  const currentNews = newsPersonalRead(), news = { terms: [...new Set([...currentNews.terms, ...clean.news.terms])], saved: [...currentNews.saved] };
  if (news.terms.length > 8) throw Error("news-interest-limit");
  for (const row of clean.news.saved) if (!news.saved.some(x => x.u === row.u)) news.saved.push(row);
  if (news.saved.length > 100) throw Error("news-limit");
  let reading = P.exportData();
  if (applyReading) {
    const profiles = [...reading.profiles];
    for (const profile of clean.reading.profiles) if (!profiles.some(x => x.name === profile.name && JSON.stringify(x.prefs) === JSON.stringify(profile.prefs))) profiles.push(profile);
    if (profiles.length > 8) throw Error("profile-limit");
    reading = { ...clean.reading, profiles: P.model.cleanProfiles(profiles) };
  }
  const writes = new Map([[NOTEBOOK_KEY, JSON.stringify(notes)], [SOURCE_SAVED_KEY, JSON.stringify(sources)], [NEWS_PERSONAL_KEY, JSON.stringify(news)]]);
  const known = new Set(S.core.docs.map(x => x.id));
  for (const [id, row] of Object.entries(clean.positions)) if (known.has(id)) {
    const key = "chavruta-pos:" + id, raw = localStorage.getItem(key), current = raw ? JSON.parse(raw) : null;
    if (!current || row.t > current.t) writes.set(key, JSON.stringify(row));
  }
  if (applyReading) writes.set("chavruta-reading-preferences-v1", JSON.stringify({ version: 1, preferences: reading.preferences, profiles: reading.profiles }));
  const before = new Map([...writes.keys()].map(k => [k, localStorage.getItem(k)]));
  try { for (const [key, value] of writes) localStorage.setItem(key, value); }
  catch (_) {
    let restored = true;
    for (const key of writes.keys()) { try { localStorage.removeItem(key); } catch (_) { restored = false; } }
    for (const [key, value] of before) if (value !== null) { try { localStorage.setItem(key, value); } catch (_) { restored = false; } }
    throw Error(restored ? "storage-failed" : "partial-import");
  }
  if (applyReading) P.importData(reading);
  window.dispatchEvent(new Event("notebookchange"));
  return { notes: notes.length - beforeCount(before.get(NOTEBOOK_KEY)), sources: sources.length - currentSources.length, news: news.saved.length - currentNews.saved.length };
}
function beforeCount(raw) { return raw ? JSON.parse(raw).length : 0; }
function personalDownload(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), link = h("a", { href: url, download: filename }); document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function personalBackupPanel(onImported) {
  const status = h("p", { role: "status" }), apply = h("input", { type: "checkbox" }), file = h("input", { type: "file", accept: ".json,application/json", "aria-label": "בחירת קובץ גיבוי אישי" }); let pending = null;
  const importButton = h("button", { type: "button", class: "btn", disabled: true, onclick: () => {
    try { const result = personalBackupImport(pending, apply.checked); status.textContent = `הגיבוי יובא: ${result.notes} רשומות חדשות, ${result.sources} מקורות ו־${result.news} פרסומים. רשומות קיימות נשמרו.`; pending = null; importButton.disabled = true; file.value = ""; onImported?.(); }
    catch (e) { status.textContent = e.message === "partial-import" ? "הייבוא נעצר ולא ניתן היה לשחזר את כל המצב הקודם. הורד עותק גולמי של הנתונים ושמור גם את קובץ הגיבוי המקורי." : /limit/.test(e.message) ? "המיזוג עובר את מגבלת הרשומות או הסביבות. לא בוצעו שינויים; אפשר לייצא את המידע הקיים ולפנות מקום." : "הייבוא לא בוצע. הקובץ אינו תקין או שהשמירה בדפדפן אינה זמינה. הנתונים הקיימים נשמרו."; }
  } }, "מיזוג הגיבוי");
  file.addEventListener("change", async () => {
    pending = null; importButton.disabled = true;
    try { const chosen = file.files?.[0]; if (!chosen) return; if (chosen.size > 10 * 1024 * 1024) throw Error("size"); const data = JSON.parse(await chosen.text()), clean = personalBackupValidate(data); pending = data; importButton.disabled = false; status.textContent = `הקובץ מוכן: ${clean.notes.length} רשומות, ${clean.sources.length} מקורות ו־${clean.news.saved.length} פרסומים. לחץ על ׳מיזוג הגיבוי׳ כדי לייבא.`; }
    catch (_) { status.textContent = "הקובץ לא נקרא. בחר גיבוי אישי של חברותא בגודל עד 10MB. לא בוצעו שינויים."; }
  });
  return h("details", { class: "personal-backup no-print" }, h("summary", null, "גיבוי והעברה למכשיר אחר"), h("p", null, "הגיבוי כולל את המחברת, המקורות השמורים, הפרסומים לקריאה בהמשך, מיקום הקריאה והעדפות התצוגה. הקובץ נשמר אצלך; אין סנכרון אוטומטי בין מכשירים."),
  h("div", { class: "notebook-actions" }, h("button", { type: "button", class: "btn", onclick: () => { try { personalDownload(personalBackupData(), "chavruta-personal-backup-" + new Date().toISOString().slice(0, 10) + ".json"); status.textContent = "קובץ הגיבוי הוכן להורדה."; } catch (_) { status.textContent = "לא ניתן להכין גיבוי רגיל. אפשר להוריד עותק גולמי לשחזור."; } } }, "הורדת גיבוי אישי"), h("button", { type: "button", class: "linkbtn", onclick: () => { try { const keys = [NOTEBOOK_KEY, SOURCE_SAVED_KEY, NEWS_PERSONAL_KEY, "chavruta-reading-preferences-v1", ...S.core.docs.map(x => "chavruta-pos:" + x.id)]; personalDownload({ format: "chavruta-raw-recovery", values: Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])) }, "chavruta-raw-recovery.json"); status.textContent = "עותק גולמי הוכן להורדה. הוא מיועד לשחזור ואינו קובץ ייבוא רגיל."; } catch (_) { status.textContent = "אין גישה לנתוני הדפדפן."; } } }, "הורדת עותק גולמי לשחזור")),
  h("h3", null, "ייבוא גיבוי"), file, h("label", { class: "backup-reading-option" }, apply, " להחיל גם את העדפות הקריאה מהקובץ ולמזג סביבות שמורות"), h("p", { class: "card-note" }, "הערות ומקורות מתמזגים. גרסאות שונות של הערה נשמרות בנפרד. מקום קריאה חדש יותר נשמר."), importButton, status);
}

/* Annotation overlays use DOM Ranges; the original wording and links stay intact. */
const notebookMounts = new Set();
function notebookText(root) {
  const nodes = []; let raw = "";
  const visit = node => {
    if (raw.length >= 400000) return;
    if (node.nodeType === 3) { const text = node.textContent.slice(0, 400000 - raw.length); nodes.push({ node, start: raw.length, end: raw.length + text.length }); raw += text; return; }
    if (node.nodeType !== 1 || node.matches("sup,button,.no-print,.mnote,[data-reading-ui],.part-tools,.topic-chips")) return;
    for (const child of node.childNodes) visit(child);
  }; visit(root); return { raw, nodes };
}
function notebookRange(index, location) {
  const first = index.nodes.find(x => location.start >= x.start && location.start < x.end), last = index.nodes.find(x => location.end > x.start && location.end <= x.end);
  if (!first || !last) return null;
  const range = document.createRange(); range.setStart(first.node, location.start - first.start); range.setEnd(last.node, location.end - last.start); return range;
}
function notebookPaint() {
  if (!window.CSS?.highlights || typeof Highlight === "undefined") return;
  const colors = Object.fromEntries(Object.keys(NOTE_COLORS).map(k => [k, []])); let rows;
  try { rows = notebookRows(); } catch (_) { for (const color of Object.keys(NOTE_COLORS)) CSS.highlights.delete("notebook-" + color); return; }
  const indexes = new Map();
  for (const mount of notebookMounts) {
    if (!mount.root.isConnected) { notebookMounts.delete(mount); continue; }
    for (const row of rows.filter(x => mount.matches(x.anchor))) {
      const root = row.anchor.kind === "biur" && row.anchor.block ? mount.root.querySelector("#" + CSS.escape(row.anchor.block)) : mount.root;
      if (!root) continue;
      if (!indexes.has(root)) indexes.set(root, notebookText(root));
      const index = indexes.get(root), found = notebookLocate(index.raw, row.anchor);
      const range = found && notebookRange(index, found); if (range) colors[row.color].push(range);
    }
  }
  for (const [color, ranges] of Object.entries(colors)) CSS.highlights.set("notebook-" + color, new Highlight(...ranges));
}
window.addEventListener("notebookchange", notebookPaint);
window.addEventListener("notebookpaint", notebookPaint);
function notebookSelection(root, base) {
  const selection = getSelection(); if (!selection?.rangeCount || selection.isCollapsed) return { ...base, quote: "" };
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return { ...base, quote: "" };
  const startElement = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const block = base.kind === "biur" ? startElement.closest("p[id],li[id],blockquote[id],td[id],section.part") : null;
  const scope = block?.contains(range.endContainer) ? block : root;
  const index = notebookText(scope), selected = index.nodes.filter(x => range.intersectsNode(x.node));
  if (!selected.length) return { ...base, quote: "" };
  const first = selected[0], last = selected[selected.length - 1];
  const start = first.start + (range.startContainer === first.node ? range.startOffset : 0), end = last.start + (range.endContainer === last.node ? range.endOffset : last.node.length);
  const quote = index.raw.slice(start, end); if (quote.length > 2000) throw Error("selection-too-long");
  return { ...base, ...(base.kind === "biur" ? { block: scope === root ? "" : scope.id, part: startElement.closest("section.part")?.dataset.part || base.part } : {}), quote, start, end, prefix: index.raw.slice(Math.max(0, start - 60), start), suffix: index.raw.slice(end, end + 60) };
}
function notebookEditor(anchor, existing, afterSave) {
  const opener = document.activeElement;
  const dialog = h("dialog", { class: "notebook-editor no-print", "aria-labelledby": "notebook-editor-title", dir: "rtl" });
  const text = h("textarea", { id: "notebook-note-text", rows: "7", maxlength: "8000", placeholder: "מחשבה, שאלה או נקודה לחזרה…" }, existing?.text || "");
  let color = existing?.color || "gold";
  const colors = h("div", { class: "notebook-colors", role: "group", "aria-label": "צבע הסימון" });
  for (const [key, name] of Object.entries(NOTE_COLORS)) colors.append(h("button", { type: "button", class: "note-color note-" + key, "aria-label": name, "aria-pressed": key === color, onclick: () => { color = key; for (const b of colors.children) b.setAttribute("aria-pressed", String(b.getAttribute("aria-label") === name)); } }, name));
  const error = h("p", { role: "alert" });
  const form = h("form", { onsubmit: e => {
    e.preventDefault(); if (!text.value.trim() && !anchor.quote) { error.textContent = "יש לכתוב הערה או לבחור קטע לסימון."; text.focus(); return; }
    try {
      const rows = notebookRows(), now = Date.now();
      const record = notebookRecord({ id: existing?.id || notebookID(), anchor, text: text.value.trim(), color, created: existing?.created || now, updated: now });
      if (!record) throw Error("invalid-note");
      const at = existing && rows.findIndex(x => x.id === existing.id);
      if (existing && at >= 0) rows[at] = record; else rows.unshift(record);
      notebookWrite(rows); dialog.close(); toast("נשמר במחברת הלימוד"); afterSave?.();
    } catch (e) { error.textContent = e.message === "notebook-limit" ? "המחברת מוגבלת ל־500 רשומות. אפשר לייצא גיבוי ולהסיר רשומות." : "ההערה לא נשמרה. השמירה בדפדפן אינה זמינה או שנתוני המחברת אינם תקינים. הטקסט שלך נשאר כאן להעתקה."; }
  } }, h("h2", { id: "notebook-editor-title" }, existing ? "עריכת הערה אישית" : "הערה אישית"), h("p", { class: "muted" }, anchor.title), anchor.quote ? h("blockquote", { class: "notebook-quote" }, anchor.quote) : h("p", { class: "card-note" }, "ההערה תקושר למקום הקריאה הנוכחי. לסימון מדויק אפשר לבחור מילים לפני פתיחת ההערה."),
  h("label", { for: "notebook-note-text" }, "ההערה שלי"), text, colors, h("p", { class: "card-note" }, "נשמר בדפדפן הזה. מומלץ להוריד גיבוי מהמחברת."), error,
  h("div", { class: "notebook-actions" }, h("button", { class: "btn", type: "submit" }, "שמירה במחברת"), h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "ביטול")));
  dialog.append(form); document.body.append(dialog); dialog.addEventListener("close", () => { dialog.remove(); opener?.isConnected && opener.focus({ preventScroll: true }); }, { once: true }); dialog.showModal(); text.focus();
}
function notebookControl(root, getBase) {
  let captured;
  const button = h("button", { class: "btn sm no-print", type: "button", onpointerdown: () => { try { captured = notebookSelection(root, getBase()); } catch (_) { captured = null; } }, onclick: () => {
    try { const anchor = captured || notebookSelection(root, getBase()); captured = null; notebookEditor(anchor); }
    catch (_) { toast("אפשר לסמן עד 2,000 תווים בכל רשומה. בחר קטע קצר יותר."); }
  } }, "הערה אישית");
  return button;
}
function notebookMount(root, base) {
  const matches = a => a.kind === base.kind && (a.kind === "biur" ? a.doc === base.doc : a.url === base.url && (!a.section || a.section === base.section));
  const mount = { root, matches }; notebookMounts.add(mount);
  const getBase = () => {
    if (base.kind !== "biur") return base;
    const a = captureAnchor(root); return { ...base, block: a.id || "", part: a.part || "" };
  };
  const floating = h("div", { class: "notebook-selection no-print", hidden: true }, notebookControl(root, getBase)); root.parentNode.append(floating);
  const selected = () => { const s = getSelection(); floating.hidden = !s?.rangeCount || s.isCollapsed || !root.contains(s.anchorNode) || !root.contains(s.focusNode) || !!document.querySelector(".notebook-editor[open]"); };
  document.addEventListener("selectionchange", selected);
  notebookPaint();
  return () => { document.removeEventListener("selectionchange", selected); floating.remove(); notebookMounts.delete(mount); notebookPaint(); };
}
function notebookSourceBase(reader) { return { kind: "source", title: String(reader.info.title || "מקור").slice(0, 300), url: reader.original?.href || reader.info.url, quote: "", ...(sourceSection(reader.section) ? { section: reader.section } : {}) }; }
function notebookSourceRestore(reader, article) {
  if (!reader.info.note) return;
  try {
    const note = notebookRows().find(x => x.id === reader.info.note && x.anchor.kind === "source" && x.anchor.url === article.dataset.sourceUrl);
    if (!note) return;
    const scope = note.anchor.section ? article.querySelector('[data-source-section="' + note.anchor.section + '"]') : article;
    if (!scope) return;
    const index = notebookText(scope), found = notebookLocate(index.raw, note.anchor), range = found && notebookRange(index, found);
    if (range) requestAnimationFrame(() => { const target = range.startContainer.parentElement; reader.body.scrollTop += target.getBoundingClientRect().top - reader.body.getBoundingClientRect().top - (reader.body.querySelector(".sr-find")?.offsetHeight || 0) - 24; notebookPaint(); });
    else if (note.anchor.quote) article.before(h("p", { role: "status", class: "sr-notice" }, "הקטע המדויק שסימנת לא אותר בנוסח הנוכחי. ההערה נשמרת במחברת."));
  } catch (_) {}
}
function notebookSourceControl(reader) {
  return h("button", { class: "btn sm", type: "button", onclick: () => {
    const selected = getSelection()?.anchorNode, element = selected?.nodeType === 1 ? selected : selected?.parentElement;
    const article = element?.closest("article.sr-text") || reader.body.querySelector("article.sr-text:last-of-type"), base = { ...notebookSourceBase(reader), ...(element?.closest("article[data-source-url]") ? { url: element.closest("article[data-source-url]").dataset.sourceUrl } : {}) };
    try { notebookEditor(article ? notebookSelection(article, base) : base); } catch (_) { toast("אפשר לסמן עד 2,000 תווים בכל רשומה."); }
  } }, "הערה למקור");
}
function notebookOpen(row, opener) {
  if (row.anchor.kind === "biur") { location.hash = mkHash(["biur", row.anchor.doc, row.anchor.part].filter(Boolean), { a: row.anchor.block, note: row.id }); }
  else SourceReader.open({ title: row.anchor.title, url: row.anchor.url, section: row.anchor.section, quote: row.anchor.quote, note: row.id }, opener);
}
function notebookContextControl(getBase) {
  const button = h("button", { type: "button", class: "btn sm", "aria-haspopup": "dialog", onclick: () => notebookContextOpen(getBase(), button) }, "ההערות שלי כאן");
  return button;
}
function notebookContextOpen(base, opener) {
  const dialog = h("dialog", { class: "notebook-editor notebook-context no-print", dir: "rtl", "aria-labelledby": "notebook-context-title" });
  const close = h("button", { class: "btn sm", type: "button", onclick: () => dialog.close() }, "סגירה וחזרה ללימוד");
  const count = h("p", { role: "status" }), list = h("div", { class: "notebook-list" });
  dialog.append(h("h2", { id: "notebook-context-title" }, "ההערות שלי כאן"), h("p", null, base.title || ""), close, count, list, h("a", { href: mkHash(["notebook"], base.kind === "biur" ? { doc: base.doc } : { source: base.url }), onclick: () => dialog.close() }, "למחברת ולגיבוי"));
  const draw = () => {
    list.replaceChildren(); let rows;
    try { rows = notebookContextRows(notebookRows(), base).sort((a, b) => b.updated - a.updated); }
    catch (_) { count.textContent = "לא ניתן לקרוא את ההערות. הנתונים הקיימים לא שונו; אפשר להוריד עותק לשחזור במחברת."; return; }
    count.textContent = rows.length + " הערות וסימונים";
    if (!rows.length) list.append(h("p", null, "עוד אין הערות למקום הזה. אפשר לסמן מילים בלימוד או לבחור ׳הערה אישית׳."));
    for (const row of rows) {
      const open = h("button", { class: "linkbtn", type: "button", onclick: () => { dialog.close(); notebookOpen(row, opener); } }, "למקום המסומן");
      list.append(h("article", { class: "notebook-entry note-" + row.color }, row.anchor.quote ? h("blockquote", null, row.anchor.quote) : null, row.text ? h("p", { class: "notebook-text" }, row.text) : null,
        h("div", { class: "notebook-actions" }, h("button", { class: "btn sm", type: "button", onclick: () => notebookEditor(row.anchor, row) }, "עריכת ההערה"), open)));
    }
  };
  const leave = () => dialog.close();
  dialog.addEventListener("close", () => { window.removeEventListener("notebookchange", draw); window.removeEventListener("hashchange", leave); dialog.remove(); if (opener?.isConnected) opener.focus({ preventScroll: true }); }, { once: true });
  window.addEventListener("notebookchange", draw); window.addEventListener("hashchange", leave);
  document.body.append(dialog); draw(); dialog.showModal(); close.focus();
}
VIEWS.notebook = function (rest, q = new URLSearchParams()) {
  const main = $("#view"); main.className = "main page notebook-page"; main.replaceChildren(); document.title = "מחברת הלימוד שלי · חברותא";
  main.append(h("h1", { class: "page-title" }, "מחברת הלימוד שלי"), h("p", { class: "lede" }, "המחשבות, השאלות והקטעים שסימנת. נשמרים בדפדפן הזה; גיבוי מאפשר להעביר אותם למכשיר אחר."));
  const query = h("input", { type: "search", "aria-label": "חיפוש במחברת", placeholder: "חיפוש בהערות ובקטעים שסימנת" }), count = h("p", { role: "status" }), notice = h("p", { role: "status" }), list = h("div", { class: "notebook-list" });
  main.append(personalBackupPanel(() => draw()), h("div", { class: "notebook-actions no-print" }, h("a", { class: "btn", href: mkHash(["saved"]) }, "המקורות שלי"), h("button", { type: "button", class: "btn", onclick: () => window.print() }, "הדפסת המחברת")), query, count, notice, list);
  const base = q.get("doc") ? { kind: "biur", doc: q.get("doc") } : q.get("source") ? { kind: "source", url: q.get("source") } : null;
  if (base) main.append(h("p", { class: "notebook-scope" }, "מוצגות ההערות ", base.kind === "biur" ? "לביאור שנבחר." : "לדף המקור שנבחר.", " ", h("a", { href: mkHash(["notebook"]) }, "לכל המחברת")));
  const draw = () => {
    list.replaceChildren(); let rows;
    try { rows = notebookRows(); } catch (_) { count.textContent = "לא ניתן לקרוא את המחברת. הנתונים הקיימים לא שונו. אפשר להוריד עותק גולמי דרך הגיבוי."; return; }
    const term = sourceFold(query.value).text;
    const scoped = base ? notebookContextRows(rows, base) : rows;
    const shown = scoped.filter(row => !term || sourceFold(row.anchor.title + " " + row.anchor.quote + " " + row.text).text.includes(term)).sort((a, b) => b.updated - a.updated);
    count.textContent = shown.length + " רשומות" + (term ? " מתוך " + rows.length : "");
    if (!shown.length) list.append(h("p", null, rows.length ? "אין רשומות התואמות לחיפוש." : "כדי להתחיל, סמן מילים בביאור או במקור ובחר ׳הערה אישית׳. אפשר גם לכתוב הערה ללא סימון."));
    for (const row of shown) {
      const open = h("button", { class: "linkbtn", type: "button", onclick: () => notebookOpen(row, open) }, row.anchor.kind === "biur" ? "חזרה למקום בביאור" : "פתיחת דף המקור");
      list.append(h("article", { class: "notebook-entry note-" + row.color, "data-note-id": row.id }, h("p", { class: "muted" }, row.anchor.kind === "biur" ? "מתוך ביאור" : "מתוך מקור", " · ", new Date(row.updated).toLocaleDateString("he-IL")), h("h2", null, row.anchor.title), row.anchor.quote ? h("blockquote", null, row.anchor.quote) : null, row.text ? h("p", { class: "notebook-text" }, row.text) : null,
      h("div", { class: "notebook-actions no-print" }, open, h("button", { class: "linkbtn", type: "button", onclick: () => notebookEditor(row.anchor, row, draw) }, "עריכה"), h("button", { class: "linkbtn", type: "button", onclick: () => {
        try { notebookWrite(notebookRows().filter(x => x.id !== row.id)); draw(); notice.replaceChildren("הרשומה הוסרה. ", h("button", { class: "linkbtn", type: "button", onclick: () => { try { notebookWrite(notebookMerge(notebookRows(), [row])); draw(); notice.textContent = "הרשומה הוחזרה"; } catch (_) { notice.textContent = "לא ניתן להחזיר את הרשומה כעת."; } } }, "ביטול ההסרה")); } catch (_) { notice.textContent = "לא ניתן לעדכן את המחברת."; }
      } }, "הסרה"))));
    }
  }; query.addEventListener("input", draw); draw(); window.scrollTo(0, 0);
};

/* Reuse saved reading positions; the study hub adds no browsing-history store. */
function studyRecent(docs, position, now = Date.now(), limit = 20) {
  const rows = [];
  const safe = value => typeof value === "string" && value.length <= 180 && !/[\u0000-\u001f]/.test(value);
  for (const doc of docs || []) {
    if (!doc || !safe(doc.id) || !doc.id || doc.kind === "dorot") continue;
    let p; try { p = position(doc.id); } catch (_) { continue; }
    if (!p || !safe(p.id) || !p.id || !safe(p.part ?? "") || !Number.isSafeInteger(p.t) || p.t <= 0 || p.t > now + 86400000) continue;
    rows.push({ d: doc, p: { id: p.id, part: p.part ?? "", t: p.t } });
  }
  return rows.sort((a, b) => b.p.t - a.p.t || a.d.id.localeCompare(b.d.id)).slice(0, Math.min(20, Math.max(0, limit)));
}
function studyHref(row) { return mkHash(["biur", row.d.id, row.p.part].filter(Boolean), { a: row.p.id }); }
function studyDate(t) { return new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" }).format(t); }
function studyLinks() {
  return h("nav", { class: "study-links no-print", "aria-label": "הלימוד האישי שלי" },
    [["sheets", "דפי שיעור ולימוד"], ["study", "הלימוד שלי"], ["notebook", "מחברת וגיבוי"], ["saved", "המקורות שלי"], ["later", "לקריאה בהמשך"]].map(([view, title]) => h("a", { class: "btn sm", href: mkHash([view]) }, title)));
}
function studyShelf() {
  const rows = studyRecent(S.core.docs, readPos, Date.now(), 3);
  return h("section", { class: "h-sec study-shelf", "aria-labelledby": "study-shelf-title" },
    h("h2", { id: "study-shelf-title" }, "הלימוד שלי"), studyLinks(),
    rows.length ? h("ul", { class: "study-recent" }, rows.map(row => h("li", null, h("a", { href: studyHref(row) }, row.d.title), h("small", null, "מקום קריאה נשמר · " + studyDate(row.p.t))))) : null);
}
VIEWS.study = function () {
  const main = $("#view"); main.className = "main page study-page";
  document.title = "הלימוד שלי · חברותא";
  main.replaceChildren(learnCrumbs("הלימוד שלי"), h("h1", { class: "page-title" }, "הלימוד שלי"), h("p", { class: "lede" }, "חזרה למקום הקריאה, להערות ולמקורות ששמרת בדפדפן הזה."), studyLinks(), h("h2", null, "הביאורים האחרונים שקראת"), h("p", { class: "card-note" }, "עד 20 ביאורים שיש בהם מקום קריאה שמור. הרשימה אינה מעידה על השלמת הלימוד."));
  const list = h("ol", { class: "study-recent" }), rows = studyRecent(S.core.docs, readPos);
  for (const row of rows) list.append(h("li", null,
    h("a", { href: studyHref(row) }, row.d.title), h("small", null, [row.d.p || S.home, studyDate(row.p.t)].filter(Boolean).join(" · ")),
    h("a", { class: "linkbtn study-notes", href: mkHash(["notebook"], { doc: row.d.id }) }, "ההערות לביאור הזה")));
  main.append(rows.length ? list : h("p", null, "עדיין אין מקום קריאה שמור. לאחר גלילה בביאור אפשר לחזור אליו מכאן."));
  main.append(h("p", null, h("a", { href: mkHash(["notebook"]) }, "גיבוי והעברה למכשיר אחר")));
  window.scrollTo(0, 0);
};

/* Approved sheets remain separate from commentary IDs, source UIDs and counts. */
function sheetSourceHref(source) {
  if (source.doc) return mkHash(['biur',source.doc]);
  try { const u=new URL(source.url);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null; }
  catch(e) { return null; }
}
function sheetSearch(rows, query) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return words.length ? rows.filter(s => words.every(w => norm(s.title + ' ' + s.text).includes(w))) : rows;
}
async function sheetSearchResults(query, main, ctx) {
  const rows = sheetSearch(await loadChunk('sheets'), query);
  if (!ctx.alive() || !rows.length) return 0;
  main.append(h('section', {class:'res-grp',id:'res-sheets'}, h('h2',null,'דפי שיעור ולימוד'), ...rows.map(s => h('a',{class:'res-it',href:mkHash(['sheets',s.id])},s.title))));
  return rows.length;
}
VIEWS.sheets = async function(rest,q,ctx) {
  Aside.detach(); const main=$('#view');main.className='main page';main.textContent='טוען דפי שיעור…';
  let rows; try { rows=await loadChunk('sheets'); } catch(e) { if(ctx.alive()) main.textContent='לא ניתן לטעון את דפי השיעור. אפשר לנסות שוב.';return; }
  if(!ctx.alive())return;
  const sheet=rows.find(s=>s.id===rest[0]);
  main.replaceChildren(learnCrumbs(rest[0] ? h('a',{href:mkHash(['sheets'])},'דפי שיעור') : 'דפי שיעור'));
  if(!rest.length) {
    document.title='דפי שיעור ולימוד · חברותא';
    main.append(h('h1',null,'דפי שיעור ולימוד'),...rows.map(s=>h('p',null,h('a',{href:mkHash(['sheets',s.id])},s.title),' · גרסה '+s.version)));
  } else if(!sheet) main.append(h('h1',null,'דף השיעור לא נמצא'));
  else {
    document.title=sheet.title+' · חברותא';
    const c=sheet.calendar;
    main.append(h('header',{class:'sheet-meta'},h('p',null,[c.parsha||c.occasion,c.hebrew_date,c.gregorian_date,'גרסה '+sheet.version].filter(Boolean).join(' · ')),h('p',null,'כיסוי: '+sheet.sources.map(s=>s.title+' — '+s.anchor).join('; ')+(sheet.coverage_complete?'':' · הדף אינו משלים את הפרשה')),h('nav',{'aria-label':'מקורות הדף'},...sheet.sources.map(s=>sheetSourceHref(s)?h('a',{class:'btn sm',href:sheetSourceHref(s)},s.title):h('span',{class:'btn sm'},s.title))),h('button',{class:'btn no-print',onclick:()=>window.print()},'הדפסת A4')),
      h('article',{class:'biur prose study-sheet',lang:'he',dir:'rtl',html:sheet.html}));
  }
  window.scrollTo(0,0);
};
let sheetPrintHeader = null;
window.addEventListener('beforeprint', () => {
  if (R.view !== 'sheets' || !document.querySelector('.study-sheet')) return;
  const header = document.getElementById('pagehead');
  if (header) { sheetPrintHeader = header.textContent; header.textContent = '@page { @top-right { content: ' + JSON.stringify(document.title.replace(/ · חברותא$/, '')) + '; font:9pt "Assistant",sans-serif; } }'; }
});
window.addEventListener('afterprint', () => {
  if (sheetPrintHeader !== null) { const header = document.getElementById('pagehead'); if (header) header.textContent = sheetPrintHeader; sheetPrintHeader = null; }
});


/* חברותא · סמל הפריט, כרטיס הפריט וקפיצה אל המקום המדויק בביאור */

/** סמן פריט: צורה לפי סוג (מאמר ○ · הנחה ▢ · שיחה ◇ · מכתב/הגהות △), מילוי לפי כיסוי; גוון = דור (בהדרגה של גוון אחד) */
function drawMark(parent, n, r, extraClass) {
  const g = sv("g", { class: "nd st-" + n.cat + (extraClass ? " " + extraClass : ""), "data-id": n.id }, parent);
  const col = gcol(n.g);
  sv("circle", { class: "halo", r: r + 4.5 }, g);
  const hollow = n.cat === "excluded" || n.cat === "notext";
  const common = { class: "mk", fill: hollow ? "var(--paper)" : col };
  let shape;
  if (n.ty === "מאמר") shape = sv("circle", { ...common, r }, g);
  else if (n.ty === "הנחה") shape = sv("rect", { ...common, x: -r, y: -r, width: 2 * r, height: 2 * r, rx: 2 }, g);
  else if (n.ty === "שיחה") shape = sv("rect", { ...common, x: -r * .92, y: -r * .92, width: r * 1.84, height: r * 1.84, rx: 1.5, transform: "rotate(45)" }, g);
  else shape = sv("path", { ...common, d: `M0,${-r * 1.1} L${r * 1.05},${r * .85} L${-r * 1.05},${r * .85} Z`, "stroke-linejoin": "round" }, g);
  if (hollow) { shape.setAttribute("stroke", col); shape.setAttribute("stroke-width", "2"); shape.style.stroke = col; }
  if (n.cat === "mentioned") { shape.setAttribute("fill-opacity", ".45"); shape.setAttribute("stroke-dasharray", "2.4 2"); }
  if (n.cat === "notext") sv("path", { d: `M${-r * .6},${-r * .6} L${r * .6},${r * .6} M${r * .6},${-r * .6} L${-r * .6},${r * .6}`, stroke: col, "stroke-width": 1.6, fill: "none", "pointer-events": "none" }, g);
  return g;
}
function glyphSvg(n, size = 20) {
  const s = sv("svg", { viewBox: "-14 -14 28 28", width: size, height: size, "aria-hidden": "true", class: "glyph" });
  const g = drawMark(s, n, 9); g.querySelector(".halo")?.remove();
  return s;
}
function rebbeChip(n) { return h("span", { class: "rb", style: { "--gc": gcol(n.g) } }, h("i", { class: "dot" }), n.rb || "מחבר לא זוהה"); }
function catChip(n) { const c = CAT[n.cat]; return h("span", { class: "tag " + c.cls, title: n.cs }, c.short); }
function srcName(n) { return n.src === "היברובוקס" ? "היברובוקס" : n.src === "אוצר החכמה" ? "אוצר החכמה (במנוי)" : n.src === "ספריית חב״ד" ? "ספריית חב״ד" : "המקור"; }
function partTitle(doc, pid) {
  const p = doc.parts.find(x => x.id === pid);
  return p ? trunc(p.title, 56) : pid;
}
const yearsLine = n => [n.ys ? "נאמר " + n.ys : "", n.yw ? "נכתב " + n.yw : "", n.yp ? "נדפס " + n.yp : ""].filter(Boolean).join(" · ");

/** היעד הטוב ביותר ל״פתח בביאור״ */
function bestTarget(nid, preferDoc) {
  const rows = docsOfNode(nid).map(r => [getDoc(r[0]), r[1]]).filter(r => r[0]);
  if (!rows.length) return null;
  const pri = d => d.kind === "verse" ? d.order : d.kind === "chain" ? 100 + d.seq : 200 + d.n;
  rows.sort((a, b) => ((b[1].length > 0) - (a[1].length > 0)) || (pri(a[0]) - pri(b[0])));
  const [doc, plist] = rows[0];
  if (plist.length) { const pk = plist[0][2][0]; return { doc: doc.id, part: plist[0][0], a: pk ? pk[0] : "", ex: pk ? pk[1] : "" }; }
  return { doc: doc.id, part: "sources", a: "" };
}
/** קפיצה לביאור (מזכירה את המקום שממנו יצאנו, כדי שאפשר יהיה לחזור) */
const NavBack = { stack: [] };
function jumpTo(docId, part, a, nid, opts = {}) {
  if (R.view === "biur" && RD.meta && !opts.noBack) NavBack.stack.push({ doc: RD.meta.id, title: RD.meta.title, anc: captureAnchor(), part: RD.cur, nid: S.selNode });
  go(mkHash(["biur", docId, part || ""].filter((x, i) => i < 2 || x), { a, n: nid }));
}
function openInBiur(nid, docId, part, a) {
  if (!docId) { const t = bestTarget(nid); if (!t) { toast("הפריט לא נותח בביאור"); return; } docId = t.doc; part = t.part; a = t.a; }
  jumpTo(docId, part, a, nid);
}
function backPill() {
  let el = $(".backpill");
  const top = NavBack.stack[NavBack.stack.length - 1];
  if (!top || R.view !== "biur" || (RD.meta && top.doc === RD.meta.id && false)) { el?.remove(); return; }
  if (!el) { el = h("button", { class: "backpill", onclick: () => { const t = NavBack.stack.pop(); go(mkHash(["biur", t.doc, t.part || ""].filter((x, i) => i < 2 || x), { a: t.anc?.id || "", n: t.nid || "" })); } }); document.body.append(el); }
  el.replaceChildren(icon("i-back"), h("span", null, "חזרה אל "), h("b", null, trunc(top.title, 38)));
}

/* ---------- כרטיס פריט ---------- */
function yrBox(label, v) { return h("div", { class: v ? "" : "na" }, h("small", null, label), h("b", null, v || "לא צוין")); }
function itemHead(n, o = {}) {
  const sub = [n.col || n.bk, n.pg ? "ע׳ " + n.pg : "", n.pgs ? (/^pdf/.test(n.pgs) ? n.pgs : "pdf " + n.pgs) : ""].filter(Boolean).join(" · ");
  return h("div", { class: "ihead" }, h("span", { class: "ig", style: { "--gc": gcol(n.g) } }, glyphSvg(n, 30)),
    h("div", null, h(o.h1 ? "h1" : "h3", { class: "ititle" }, trunc(cleanT(n.t), o.max || 150)),
      h("div", { class: "imeta" }, rebbeChip(n), n.gn ? h("span", null, n.gn) : null, yearsLine(n) ? h("span", null, yearsLine(n)) : null, catChip(n)),
      o.noSub ? null : (n.ti && cleanT(n.ti) !== cleanT(n.t) ? h("div", { class: "isub" }, trunc(cleanT(n.ti), 150)) : null),
      o.noSub || !sub ? null : h("div", { class: "isub" }, sub)));
}
function itemRow(n, o = {}) {
  const el = h(o.href ? "a" : "button", { class: "irow" + (o.cls ? " " + o.cls : ""), "data-id": n.id, href: o.href, onclick: o.onclick, title: nodeTitle(n, 140) },
    h("span", { class: "ig", style: { "--gc": gcol(n.g) } }, glyphSvg(n, 20)),
    h("span", { class: "it" }, h("b", null, nodeTitle(n, o.max || 70)), h("small", null, [n.rb, nodeYearLabel(n), n.gn].filter(Boolean).join(" · "))),
    o.tail ? h("span", { class: "tail" }, o.tail) : null);
  return el;
}

function appearances(nid, box) {
  loadLinks().then(() => {
    const rows = docsOfNode(nid).map(r => [getDoc(r[0]), r[1]]).filter(r => r[0]);
    box.textContent = "";
    if (!rows.length) { box.append(h("p", { class: "note" }, "הפריט אינו משויך לאף ביאור. ", CAT[getNode(nid).cat].label + ".  " + (getNode(nid).cn || ""))); return; }
    const pri = d => d.kind === "verse" ? d.order : d.kind === "chain" ? 100 + d.seq : 200 + d.n;
    rows.sort((a, b) => pri(a[0]) - pri(b[0]));
    const ul = h("ul", { class: "applist" });
    for (const [doc, plist] of rows) {
      const total = plist.reduce((s, p) => s + p[1], 0);
      const li = h("li", null, h("div", { class: "doc" }, h("a", { href: mkHash(["biur", doc.id], { n: nid }) }, doc.title), h("small", null, doc.kind === "verse" ? docWhere(doc) : "שרשרת", total ? " · " + total + " אזכורים" : " · משויך ליחידה")));
      if (plist.length) {
        const pts = h("ul", { class: "pts" });
        for (const [pid, cnt, picks] of plist) {
          const first = picks[0];
          const row = h("li", null, h("a", { href: mkHash(["biur", doc.id, pid], { a: first ? first[0] : "", n: nid }) }, partTitle(doc, pid) + (cnt > 1 ? " ×" + cnt : "")));
          const snip = picks.find(p => p[3]);
          if (snip) row.append(h("q", null, trunc(snip[3], 150)), snip[4] === "likely" ? h("small", { class: "hedge" }, " התאמה משוערת") : null);
          pts.append(row);
        }
        li.append(pts);
      }
      ul.append(li);
    }
    box.append(ul);
  });
}

function relatedList(nid, onpick) {
  const out = S.edgesOut.get(nid) || [], inc = S.edgesIn.get(nid) || [];
  if (!out.length && !inc.length) return null;
  const ul = h("ul", { class: "rel" });
  const add = (e, other, dir) => {
    const o = getNode(other); if (!o) return;
    ul.append(h("li", null, itemRow(o, { max: 60, tail: h("small", null, (dir === "out" ? "מפנה אל · " : "מופנה מ־ ") + EDGE_KIND[e[2]]), onclick: () => onpick(other) })));
  };
  out.slice(0, 14).forEach(e => add(e, e[1], "out")); inc.slice(0, 14).forEach(e => add(e, e[0], "in"));
  return ul;
}

/** כרטיס פריט מלא. mode: aside | page | print */
function itemCard(nid, opts = {}) {
  const n = getNode(nid), mode = opts.mode || "aside";
  if (!n) return h("div", { class: "empty" }, h("b", null, "פריט לא נמצא"), nid);
  const root = h("div", { class: "icard", "data-card": n.id });
  root.append(itemHead(n, { h1: mode === "page" }));
  root.append(h("div", { class: "yrs" }, yrBox("אמירה", n.ys), yrBox("כתיבה", n.yw), yrBox("פרסום ראשון", n.yp)));
  // אותו מאמר כורטס גם בשרשרת אחרת (twins.json): שני הפריטים נשמרים, וכאן — קישור אל התאום
  for (const t of (n.tw || [])) { const o = getNode(t); if (!o) continue;
    root.append(h("p", { class: "twin" }, "מופיע גם בשרשרת ", h("a", { href: mkHash(["item", t]) }, "״" + (o.chain || t) + "״"), h("small", null, " · אותו ד״ה, כרטיס נפרד"))); }
  if (n.ye) root.append(h("p", { class: "note" }, "שנת המהדורה שנסרקה: ", h("b", null, n.ye)));
  const notes = [["הערת האמירה", n.sn], ["הערת הפרסום", n.pn], ["בסיס לשנה", n.yb], ["מעמד", n.at], ["נרשם בידי", n.rec], ["מקור הנתונים", n.pv]].filter(x => x[1]);
  if (notes.length) root.append(h("details", null, h("summary", null, "הערות הכרטיס (" + notes.length + ")"), h("dl", { class: "notes" }, ...notes.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, trunc(v, 700))]))));
  const srcRow = h("div", { class: "acts" });
  const addSource = (url, label) => srcRow.append(mode === "print" ? h("a", { href: url }, label) : sourceLink(sourceFromNode(n, url), label, { class: "btn" }));
  if (n.u && mode !== "print" && ftMayMap(n.u)) ftWhenReady(srcRow, () => { const r = ftHashFor(n.u); if (r && !srcRow.querySelector(".ft-digital")) { srcRow.querySelector("a")?.classList.add("ft-src"); srcRow.prepend(h("a", { class: "btn primary ft-in ft-digital", href: ftTextHref(r), title: "קריאת הטקסט המלא באתר" }, icon("n-read"), "קריאה בטקסט הדיגיטלי")); } });
  if (n.u) addSource(n.u, "קריאה כאן · " + srcName(n));
  if (n.uh && n.uh !== n.u) addSource(n.uh, "גם בהיברובוקס");
  if (n.ua && n.ua !== n.u) addSource(n.ua, "נוסח נוסף");
  root.append(h("h4", { class: "sech" }, "מקור"), srcRow.children.length ? srcRow : h("p", { class: "note" }, "אין קישור מקור בכרטיס."));
  root.append(h("p", { class: "note" }, "מזהה ", ltr(n.id), n.xn ? ` · ${n.xn} קטעי מקור בידינו` : ""));
  root.append(h("h4", { class: "sech" }, "מופיע בביאורים"));
  const apBox = h("div", { class: "ap" }, h("p", { class: "note" }, "טוען…")); root.append(apBox); appearances(nid, apBox);
  const rel = relatedList(nid, id => (opts.onpick ? opts.onpick(id) : go(mkHash(["item", id]))));
  if (rel) root.append(h("h4", { class: "sech" }, "קשרים במפה"), rel);
  if (mode !== "print") {
    const act = h("div", { class: "acts no-print" });
    const openBtn = h("button", { class: "btn primary", onclick: () => openInBiur(nid) }, icon("i-book"), "פתח בביאור");
    act.append(openBtn);
    loadLinks().then(() => { if (!bestTarget(nid)) { openBtn.disabled = true; openBtn.title = "הפריט אינו משויך לביאור"; } });
    if (mode !== "page") act.append(h("a", { class: "btn", href: mkHash(["item", nid]) }, "עמוד הפריט"));
    act.append(h("button", { class: "btn", onclick: () => copyText(absUrl(mkHash(["item", nid]))) }, icon("i-link"), "העתק קישור"));
    act.append(h("button", { class: "btn", onclick: () => printCard(nid) }, icon("i-pdf"), "PDF"));
    root.append(act);
  }
  return root;
}

function nodeTipHtml(n) { return `<b>${esc(trunc(cleanT(n.t), 80))}</b><span>${esc(n.rb)}${nodeYearLabel(n) ? " · " + esc(nodeYearLabel(n)) : ""} · ${esc(n.gn)} · ${esc(CAT[n.cat].short)}</span>`; }
document.addEventListener("mouseover", e => {
  const el = e.target.closest?.("article.biur [data-n]"); if (!el) return;
  const n = getNode(el.getAttribute("data-n")); if (!n) return;
  let extra = ""; if (el.getAttribute("data-conf") === "likely") extra = "<br><span>התאמה משוערת של השורה לפריט</span>";
  showTip(nodeTipHtml(n) + extra, e.clientX, e.clientY);
});
document.addEventListener("mouseout", e => { if (e.target.closest?.("article.biur [data-n]")) hideTip(); });


/* חברותא · המפה המשנית: פריסת שנים לפי דורות (מנוע הציור) */
const MAPS = new Set();
const YMIN = 5492, YMAX = 5756;

/** פריסה: שורה לכל דור, ציר שנים מימין (עתיק) לשמאל (חדש), ואזור ״ללא שנה״ בקצה השמאלי. מחזיר {pos, rows, H} */
function layoutYears(nodes, W, o = {}) {
  const r = o.r || 6, pitch = r * 2 + (o.gap ?? 3);
  const LABW = o.labw ?? 124, UND = o.und ?? 190, TOP = o.top ?? 34;
  const xR = W - LABW - 14, xL = UND + 26;
  const xOf = y => xR - (y - YMIN) / (YMAX - YMIN) * (xR - xL);
  const gens = [...new Set(nodes.map(n => n.g))].sort((a, b) => a - b);
  const pos = new Map(), rows = [];
  let top = TOP;
  for (const g of gens) {
    const ns = nodes.filter(n => n.g === g);
    const dated = ns.filter(n => n.y).sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
    const und = ns.filter(n => !n.y).sort((a, b) => (a.bk || "").localeCompare(b.bk || "", "he") || a.id.localeCompare(b.id));
    // ״נחיל״: מציבים כל נקודה בשנתה, ואם תפוס — קודם מוסיפים שורות (עד מקסימום), ורק אחר כך מזיזים הצידה
    const maxL = o.maxLanes ?? 8, placedPts = [], dpos = []; let usedL = 0;
    const free = (x, l) => { const yy = l * pitch; for (const q of placedPts) { const dx = q[0] - x, dy = q[1] - yy; if (dx * dx + dy * dy < pitch * pitch * .92) return false; } return true; };
    for (const n of dated) {
      const x0 = xOf(n.y); let done = false;
      for (let k = 0; k < 60 && !done; k++) {
        const offs = k === 0 ? [0] : [k * pitch * .5, -k * pitch * .5];
        for (const dx of offs) { const x = x0 + dx; if (x > xR + 4 || x < xL - UND * 0 - 6) continue;
          for (let l = 0; l < maxL; l++) if (free(x, l)) { placedPts.push([x, l * pitch]); dpos.push([n, x, l]); usedL = Math.max(usedL, l + 1); done = true; break; }
          if (done) break; }
      }
      if (!done) { const l = maxL; placedPts.push([x0, l * pitch]); dpos.push([n, x0, l]); usedL = Math.max(usedL, l + 1); }
    }
    const lanes = new Array(usedL);
    const cols = Math.max(1, Math.floor((UND - 14) / pitch));
    const urows = Math.ceil(und.length / cols);
    const nl = Math.max(usedL, urows, 1);
    const h = Math.max(o.minRow ?? 52, 26 + nl * pitch + 6);
    dpos.forEach(([n, x, l]) => pos.set(n.id, { x, y: top + 24 + l * pitch + r, g, und: false }));
    und.forEach((n, i) => pos.set(n.id, { x: UND - 8 - r - (i % cols) * pitch, y: top + 24 + Math.floor(i / cols) * pitch + r, g, und: true }));
    rows.push({ g, top, h, count: ns.length, undCount: und.length });
    top += h;
  }
  return { pos, rows, H: top + 8, xOf, xR, xL, UND, LABW, r, W };
}

function mapDraw(svg, L, nodes, o) {
  const { rows, pos } = L;
  svg.textContent = "";
  const gBg = sv("g", null, svg), gAx = sv("g", { class: "axis" }, svg), gEdges = sv("g", { class: "edges", "pointer-events": "none" }, svg), gNodes = sv("g", { class: "nodes" }, svg);
  rows.forEach((row, i) => {
    sv("rect", { x: 0, y: row.top, width: L.W, height: row.h, fill: i % 2 ? "transparent" : "var(--map-band)" }, gBg);
    const lab = sv("text", { x: L.W - 10, y: row.top + 22, "text-anchor": "start", class: "rowlab", direction: "rtl" }, gBg); lab.textContent = S.core.gens[row.g] || "מחבר לא זוהה";
    lab.setAttribute("text-anchor", "start");
    const sub = sv("text", { x: L.W - 10, y: row.top + 38, class: "rowsub", "text-anchor": "start" }, gBg); sub.textContent = row.count + " פריטים"; sub.setAttribute("data-row", row.g);
    if (!o.compact && row.undCount) { const u = sv("text", { x: L.UND - 2, y: row.top + 16, class: "rowsub", "text-anchor": "start" }, gBg); u.textContent = "ללא שנה · " + row.undCount; }
  });
  // ציר שנים
  const step = o.compact ? 50 : 25;
  for (let y = Math.ceil(YMIN / step) * step; y <= YMAX; y += step) {
    const x = L.xOf(y);
    sv("line", { x1: x, x2: x, y1: 18, y2: L.H, stroke: "var(--map-grid)", "stroke-width": 1 }, gAx);
    const t = sv("text", { x, y: 12, "text-anchor": "middle" }, gAx); t.textContent = hebYear(y);
  }
  if (!o.compact) { sv("line", { x1: L.UND + 10, x2: L.UND + 10, y1: 18, y2: L.H, stroke: "var(--rule)", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, gAx); const t = sv("text", { x: L.UND - 2, y: 12, "text-anchor": "start" }, gAx); t.textContent = "ללא שנה מוכרת"; }
  const els = new Map();
  for (const n of nodes) {
    const p = pos.get(n.id); if (!p) continue;
    const g = drawMark(gNodes, n, L.r);
    g.setAttribute("transform", `translate(${p.x},${p.y})`);
    g.setAttribute("tabindex", "-1"); g.setAttribute("role", "button");
    g.setAttribute("aria-label", `${nodeTitle(n, 60)} — ${n.rb}${nodeYearLabel(n) ? ", " + nodeYearLabel(n) : ""} — ${CAT[n.cat].short}`);
    els.set(n.id, g);
  }
  return { gEdges, els };
}

function curve(pa, pb) {
  const dx = pb.x - pa.x, dy = pb.y - pa.y;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
  const lift = Math.min(70, 12 + Math.abs(dx) * .2);
  if (Math.abs(dy) < 3) return `M${pa.x},${pa.y} Q${(pa.x + pb.x) / 2},${pa.y - lift} ${pb.x},${pb.y}`;
  return `M${pa.x},${pa.y} C${pa.x},${pa.y + dy * .5} ${pb.x},${pb.y - dy * .5} ${pb.x},${pb.y}`;
}

/** מופע מפה (ראשי או מיני). opts: {nodes, compact, W, r, passes(n), onSelect(id), edges} */
class MapInst {
  constructor(host, opts) {
    this.host = host; this.o = opts; this.nodes = opts.nodes; this.pass = opts.passes || (() => true);
    this.sel = null; this.hot = new Set();
    this.svg = sv("svg", { role: "img", "aria-label": opts.label || "מפת הפריטים לפי דורות ושנים" });
    host.append(this.svg);
    this.draw();
    MAPS.add(this);
    if (!opts.compact && window.ResizeObserver) { this.ro = new ResizeObserver(debounce(() => { const w = this.host.clientWidth; if (Math.abs(w - 2 - this._w) > 14 && w > 0) this.draw(); }, 120)); this.ro.observe(host); }
    this.onClick = e => { const g = e.target.closest?.(".nd"); if (g) { this.o.onSelect?.(g.dataset.id, e); } };
    this.svg.addEventListener("click", this.onClick);
    this.svg.addEventListener("mousemove", e => { const g = e.target.closest?.(".nd"); if (g) { const n = getNode(g.dataset.id); showTip(nodeTipHtml(n), e.clientX, e.clientY); } else hideTip(); });
    this.svg.addEventListener("mouseleave", hideTip);
    this.svg.addEventListener("keydown", e => this.key(e));
    this.svg.addEventListener("focusin", e => { const g = e.target.closest?.(".nd"); if (g) { const n = getNode(g.dataset.id); const r = g.getBoundingClientRect(); showTip(nodeTipHtml(n), r.left, r.bottom); } });
    this.svg.addEventListener("focusout", hideTip);
  }
  width() { return this.o.W || Math.max((this.host.clientWidth || 900) - 2, 640); }
  draw() {
    const W = this.width(); this._w = W;
    this.L = layoutYears(this.nodes, W, { r: this.o.r, gap: this.o.gap, labw: this.o.labw, und: this.o.und, top: this.o.top, minRow: this.o.minRow });
    this.svg.setAttribute("viewBox", `0 0 ${W} ${this.L.H}`);
    if (this.o.compact) { this.svg.removeAttribute("width"); this.svg.setAttribute("width", "100%"); }
    else { this.svg.setAttribute("width", W); this.svg.setAttribute("height", this.L.H); }
    const d = mapDraw(this.svg, this.L, this.nodes, this.o);
    this.gEdges = d.gEdges; this.els = d.els;
    this.refresh();
  }
  setNodes(nodes) { this.nodes = nodes; this.draw(); }
  refresh() {
    let shown = 0;
    for (const [id, el] of this.els) {
      const n = getNode(id), ok = this.pass(n);
      el.classList.toggle("dim", !ok); if (ok) shown++;
      el.classList.toggle("sel", id === this.sel);
      el.classList.toggle("hot", this.hot.has(id));
      el.setAttribute("tabindex", id === (this.sel || this.firstId()) ? "0" : "-1");
    }
    this.shown = shown;
    this.drawEdges();
    for (const t of $$("[data-row]", this.svg)) {
      const g = +t.dataset.row; const tot = this.nodes.filter(n => n.g === g).length, sh = this.nodes.filter(n => n.g === g && this.pass(n)).length;
      t.textContent = sh === tot ? tot + " פריטים" : sh + " מתוך " + tot;
    }
  }
  firstId() { return this._first ||= this.nodes[0]?.id; }
  drawEdges() {
    const g = this.gEdges; g.textContent = "";
    const showAll = this.o.edges && this.o.edges();
    const drawn = new Set();
    const add = (e, on) => {
      const a = this.L.pos.get(e[0]), b = this.L.pos.get(e[1]); if (!a || !b) return;
      const key = e[0] + ">" + e[1]; if (drawn.has(key)) return; drawn.add(key);
      const d = curve(a, b); if (!d) return;
      sv("path", { class: "edge k" + e[2] + (on ? " on" : ""), d }, g);
    };
    if (showAll) for (const e of S.core.edges) { if (this.pass(getNode(e[0])) && this.pass(getNode(e[1]))) add(e, false); }
    if (this.sel) { for (const e of (S.edgesOut.get(this.sel) || [])) add(e, true); for (const e of (S.edgesIn.get(this.sel) || [])) add(e, true); }
  }
  setSel(id, scroll) {
    this.sel = id; this.refresh();
    if (scroll && id) this.reveal(id);
  }
  setHot(ids) { this.hot = new Set(ids || []); for (const [id, el] of this.els) el.classList.toggle("hot", this.hot.has(id)); }
  reveal(id) {
    const p = this.L.pos.get(id), sc = this.host; if (!p) return;
    if (sc.scrollWidth > sc.clientWidth + 2 || sc.scrollHeight > sc.clientHeight + 2) {
      const sx = this.svg.getBoundingClientRect().width / this.L.W;
      // ב־RTL scrollLeft שלילי; מחשבים לפי מיקום יחסי
      const r = sc.getBoundingClientRect(), s = this.svg.getBoundingClientRect();
      const targetX = s.left + p.x * sx, targetY = s.top + p.y * sx;
      const dx = targetX - (r.left + r.width / 2), dy = targetY - (r.top + r.height / 2);
      sc.scrollBy({ left: dx, top: dy, behavior: "smooth" });
    }
  }
  focusNode(id) { this.els.get(id)?.focus({ preventScroll: true }); }
  key(e) {
    const g = e.target.closest?.(".nd"); if (!g) return;
    const id = g.dataset.id;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.o.onSelect?.(id, e); return; }
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key]; if (!d) return;
    e.preventDefault();
    const p = this.L.pos.get(id); let best = null, bs = 1e9;
    for (const [oid, q] of this.L.pos) {
      if (oid === id || !this.pass(getNode(oid))) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      const along = dx * d[0] + dy * d[1]; if (along <= 0.5) continue;
      const across = Math.abs(d[0] ? dy : dx);
      const sc = along + across * 2.2;
      if (sc < bs) { bs = sc; best = oid; }
    }
    if (best) { this.focusNode(best); this.els.get(best).setAttribute("tabindex", "0"); g.setAttribute("tabindex", "-1"); }
  }
  destroy() { MAPS.delete(this); this.ro?.disconnect(); this.svg.remove(); }
}
SelListeners.add((id, o) => {
  for (const m of MAPS) { if (o && o.hover) m.setHot(o.off ? [] : id ? [id] : []); else if (!o?.hover) m.setSel(id, !!(o && (o.open || o.reveal))); }
});


/* חברותא · ספר הביאורים (שער ותוכן) וקורא הביאור: עמודת קריאה אחת, הערות בשוליים, מצבי עבודה */

function stateChip(d) {
  if (!d.state) return null;
  return h("span", { class: "tag " + (/^PASS$/.test(d.state) ? "ok" : "warn") }, d.state);
}
function genStrip(d) {
  const ids = (S.links?.d[d.id]) || d.members || [];
  const cnt = {}; for (const i of ids) { const n = getNode(i); if (n) cnt[n.g] = (cnt[n.g] || 0) + 1; }
  const mx = Math.max(1, ...Object.values(cnt));
  return h("span", { class: "gstrip", role: "img", "aria-label": "פריטים לפי דורות: " + GEN_IDS.filter(g => cnt[g]).map(g => `${GS[g]} ${cnt[g]}`).join(", ") },
    ...GEN_IDS.map(g => h("i", { style: { "--v": (cnt[g] || 0) / mx }, title: `${GS[g]}: ${cnt[g] || 0}` })));
}
function readPos(id) { try { return JSON.parse(lsGet("chavruta-pos:" + id) || "null"); } catch (e) { return null; } }

/* ---------- השער והתוכן ---------- */
function libraryList(host, o = {}) {
  const groups = bookGroups();
  for (const g of groups) {
    if (!g.docs.length) continue;
    const sec = h("section", { class: "lib-grp" }, h("header", null, h("h2", null, g.title), h("span", null, g.sub)));
    const ol = h("ol", { class: "lib-list" });
    for (const d of g.docs) {
      const mem = (S.links?.d[d.id] || d.members || []).length;
      const dd = d.kind === "chain" ? S.docs.get(d.id + "d") : null;
      const pos = readPos(d.id);
      const vl = d.kind === "chain" ? anchorShort(d) : d.range ? verseLabel(d.range) : "כללי";
      ol.append(h("li", null, h("a", { class: "lib-i", href: mkHash(["biur", d.id]) },
        h("span", { class: "lib-v" }, vl, d.kind === "chain" ? h("small", null, "שרשרת") : null),
        h("span", { class: "lib-c" },
          h("span", { class: "lib-t" }, d.title),
          h("span", { class: "lib-m" }, mem + " פריטים", d.state && d.state !== "PASS" ? " · " + d.state : "", pos ? " · בקריאה" : ""),
          d.intro && !o.compact ? h("span", { class: "lib-p" }, d.intro) : null,
          MODE === "links" || o.strips ? genStrip(d) : null)),
        dd ? h("a", { class: "lib-dorot", href: mkHash(["biur", dd.id]) }, "שרשרת הדורות") : null));
    }
    sec.append(ol); host.append(sec);
  }
}
/** ״המשך מאיפה שעצרת״: הביאור שנקרא לאחרונה — בפרשה par, או בכל הפרשיות (בשער) */
function continueLink(par) {
  const best = studyRecent(S.core.docs.filter(d => !par || (!isCalendarDoc(d) && (d.p || S.home) === par)), readPos, Date.now(), 1)[0];
  if (!best) return null;
  return h("a", { class: "continue", href: mkHash(["biur", best.d.id, best.p.part || ""].filter((x, i) => i < 2 || x), { a: best.p.id || "" }) }, h("small", null, "המשך מאיפה שעצרת"), h("b", null, trunc(best.d.title, 70)));
}
async function renderLibrary(main) {
  main.className = "main lib";
  main.textContent = "";
  const p = S.core.parsha;
  document.title = "פרשת " + p + " · חברותא";
  main.append(...parshaHead(p, {
    stats: [[S.verseDocs.length, "יחידות פסוק"], [S.chainDocs.length, "שרשראות דורות"], [S.pnodes.length, "פריטי מקור"], [S.core.built.split("-").reverse().join("."), "עדכון אחרון"]],
    extra: [continueLink(p), pageInfo(`${S.books.length} ביאורים על דברי שבעת הרביים בשבת ${p}, לפי סדר הפסוקים. כל ציטוט מקושר אל מקורו, ואפשר לעבור בין קריאה, קשרים וחקר בלחיצה.`)] }));
  libraryList(main);
  main.append(parshaPager(p));
}
VIEWS.biurim = async function (rest, q, ctx) {
  Aside.detach();
  setPar(S.home);
  const main = $("#view");
  if (MODE === "research") { await Workspace.render(main, q, ctx); }
  else await renderLibrary(main);
  if (!ctx.keep) window.scrollTo(0, 0);
};
VIEWS.biurim.onMode = null;

/* ---------- קורא ---------- */
const RD = { doc: null, meta: null, data: null, art: null, cur: null, spy: null, onScroll: null, matches: [], sel: null, selEl: null };
function cleanupReader() { RD.notebookCleanup?.(); RD.notebookCleanup = null; RD.positionCleanup?.(); RD.positionCleanup = null; Tts.close(); RD.spy?.disconnect(); if (RD.onScroll) window.removeEventListener("scroll", RD.onScroll); RD.onScroll = null; Notes.hide?.(); Aside.detach(); $(".backpill")?.remove(); document.body.classList.remove("sheet-open"); }

function readingPositionTracker(d, art) {
  let timer;
  const save = () => {
    clearTimeout(timer);
    if (RD.art !== art || !art.isConnected) return;
    const a = captureAnchor(art);
    if (a.id && scrollY > 200) lsSet("chavruta-pos:" + d.id, JSON.stringify({ id: a.id, part: a.part || RD.cur, t: Date.now() }));
  };
  const visibility = () => { if (document.visibilityState === "hidden") save(); };
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", visibility);
  return {
    schedule() { clearTimeout(timer); timer = setTimeout(save, 700); },
    dispose() { save(); window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", visibility); },
  };
}

function verseStrip(d) {
  const T = S.core.torah.chapters;
  const rng = d.range || d.cv; if (!rng) return null;
  const [c1, v1, c2, v2] = rng;
  // d.cv נקבע רק לעוגן בספר בראשית (build_app.chain_verse); עוגן מספר אחר (שיר השירים, ישעיה) — בלי רצועה.
  // נוסח הפסוקים שבידינו: הפרקים שב־core.torah (בראשית); פרק או פסוק חסר — בלי רצועה, ולא רצועה חלקית או שגויה
  for (let c = c1; c <= c2; c++) if (!T[c]) return null;
  const items = [];
  for (let c = c1; c <= c2; c++) { const a = c === c1 ? v1 : 1, b = c === c2 ? v2 : T[c].length; for (let v = a; v <= b; v++) items.push([c, v, T[c][v - 1]]); }
  if (!items.length || items.some(x => !x[2])) return null;
  const box = h("details", { class: "verses", open: items.length <= 3 ? "" : null });
  box.append(h("summary", null, h("b", null, "בראשית " + verseLabel(rng)), h("small", null, `${items.length === 1 ? "פסוק אחד" : items.length + " פסוקים"} · נוסח מנוקד (Sefaria, נחלת הכלל)`)));
  const vs = h("div", { class: "vs", lang: "he" }); let lastC = null;
  for (const [c, v, t] of items) { vs.append(h("sup", null, (c !== lastC && c1 !== c2 ? gem(c).replace(/[׳״]/g, "") + ":" : "") + gem(v).replace(/[׳״]/g, "")), t + " "); lastC = c; }
  box.append(vs);
  return box;
}

function wrapCells(art) {
  for (const td of $$("td", art)) { if (td.firstElementChild?.classList.contains("cell")) continue; const w = h("div", { class: "cell" }); while (td.firstChild) w.append(td.firstChild); td.append(w); }
  for (const t of $$("table", art)) t.classList.add("clamp");
}
function rowToggles(art) {
  for (const t of $$("table.clamp", art)) for (const tr of $$("tbody tr", t)) {
    const cells = $$("td .cell", tr);
    if (!cells.some(c => c.scrollHeight > c.clientHeight + 4)) continue;
    const first = tr.querySelector("td"); if (!first || first.querySelector(".rowtog")) continue;
    const b = h("button", { class: "rowtog no-print", "aria-expanded": "false", "aria-label": "הרחבת השורה", onclick: e => { e.stopPropagation(); const o = tr.classList.toggle("open"); b.setAttribute("aria-expanded", o); } }, icon("i-chev"));
    first.prepend(b);
  }
}

function scrollToEl(el, flash, behavior) {
  if (!el) return;
  const review = el.closest("details.reading-review") || (el.classList.contains("reading-editorial") && el.querySelector("details.reading-review"));
  if (review) review.open = true;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 110), behavior: behavior || (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") });
  if (flash) flashEl(el);
}
function flashEl(el) { el.classList.remove("hl"); void el.offsetWidth; el.classList.add("hl"); setTimeout(() => el.classList.remove("hl"), 3200); }
function gotoPart(d, pid, push, anchorId) {
  const sec = RD.art?.querySelector(`section.part[data-part="${CSS.escape(pid)}"]`); if (!sec) return;
  const target = anchorId ? RD.art.querySelector("#" + CSS.escape(anchorId)) : null;
  scrollToEl(target || sec, !!target);
  if (push) quietHash(mkHash(["biur", d.id, pid], anchorId ? { a: anchorId } : {}));
}
function stepPart(dir) {
  const ps = RD.data?.parts; if (!ps) return;
  const i = ps.findIndex(p => p.id === RD.cur), t = ps[clamp(i + dir, 0, ps.length - 1)];
  if (t) gotoPart(RD.meta, t.id, true);
}
function stepPara(dir) {
  const els = $$("p[id],li[id],blockquote[id]", RD.art).filter(e => e.offsetParent);
  const top = 120;
  let i = els.findIndex(e => e.getBoundingClientRect().top > top + (dir > 0 ? 6 : -6));
  if (dir > 0) { if (i < 0) return; } else { i = i < 0 ? els.length - 1 : i - 1; i = Math.max(0, i); const cur = els.findIndex(e => e.getBoundingClientRect().bottom > top); if (cur >= 0) i = Math.max(0, cur - (els[cur].getBoundingClientRect().top < top - 8 ? 0 : 1)); }
  scrollToEl(els[i], true);
}
function markNode(id) {
  $$(".nmatch", RD.art || document).forEach(e => e.classList.remove("nmatch"));
  RD.matches = [];
  if (!id || !RD.art) return;
  const els = $$(`[data-n="${CSS.escape(id)}"]`, RD.art);
  els.forEach(e => e.classList.add("nmatch"));
  RD.matches = els.filter(e => !els.some(o => o !== e && o.contains(e)));
}
function markSelEl(el) { $$(".selel", RD.art || document).forEach(e => e.classList.remove("selel")); RD.selEl = el || null; el?.classList.add("selel"); }

/* ---------- קטעי קצה: מי מפנה לכאן, מה עולה ---------- */
function endMatter(d, doc) {
  const box = h("footer", { class: "end no-print" });
  // מי מפנה לכאן
  const sh = sharedDocs(d.id);
  const explicit = (S.xref[d.id] || []).map(x => x[0]);
  const bl = h("section", { class: "end-sec", id: "backlinks" }, h("h2", null, "מי מפנה לכאן"),
    h("p", { class: "end-note" }, "ביאורים אחרים שנוגעים באותם מקורות, ורשומות שמזכירות ביאור זה במפורש."));
  if (!sh.length && !explicit.length) bl.append(h("p", { class: "end-empty" }, "אין ביאור אחר החולק פריטים עם ביאור זה."));
  else {
    const ul = h("ul", { class: "end-list" });
    const seen = new Set();
    const rows = [...explicit.filter(x => S.docs.get(x)).map(x => [x, (sh.find(s => s[0] === x) || [x, []])[1], true]), ...sh.map(s => [s[0], s[1], false])];
    for (const [id, nodes, exp] of rows) {
      if (seen.has(id)) continue; seen.add(id);
      const od = S.docs.get(id);
      ul.append(h("li", null, h("a", { href: mkHash(["biur", id], nodes[0] ? { n: nodes[0] } : {}) }, docShort(od)),
        h("small", null, [exp ? "מזכיר ביאור זה" : "", nodes.length ? nodes.length + " פריטים משותפים: " + nodes.slice(0, 2).map(i => trunc(cleanT(getNode(i)?.t), 28)).join("; ") : ""].filter(Boolean).join(" · "))));
      if (seen.size >= 8) break;
    }
    bl.append(ul);
    if (sh.length + explicit.length > 8) bl.append(h("p", { class: "end-note" }, `ועוד ${sh.length - 8 > 0 ? sh.length - 8 : ""} ביאורים. ב״קשרים״ אפשר לראות לכל פריט איפה עוד הוא מנותח.`));
  }
  // מה עולה
  const mem = (S.links.d[d.id] || []).map(getNode).filter(Boolean);
  const loose = mem.filter(n => n.cat !== "covered");
  const open = doc.parts.find(p => p.id === "open" || /פתוח לבקרה|שאלות שנבדקו/.test(p.title));
  const books = readerBooks(d);
  const idx = books.findIndex(x => x.id === (d.kind === "dorot" ? d.parent : d.id));
  const next = idx >= 0 ? books[idx + 1] : null, dd = d.kind === "chain" ? S.docs.get(d.id + "d") : null;
  const up = h("section", { class: "end-sec", id: "whatnext" }, h("h2", null, "מה עולה מכאן"));
  const ul = h("ul", { class: "end-list" });
  if (open) ul.append(h("li", null, h("a", { href: mkHash(["biur", d.id, open.id]), onclick: e => { e.preventDefault(); gotoPart(d, open.id, true); } }, "השאלות שנבדקו: מה הוכרע ומה אין בידינו להכריע"), h("small", null, "בסוף הביאור, לפני בדיקה אנושית")));
  if (loose.length) ul.append(h("li", null, h("a", { href: mkHash(["sources"], { p: isCalendarDoc(d) ? "all" : d.p || "", unit: d.kind === "verse" ? d.key : "", chain: d.kind !== "verse" ? (d.kind === "dorot" ? S.docs.get(d.parent)?.key : d.key) : "", st: "mentioned" }) }, `${loose.length} פריטים שהוזכרו או הושמטו ולא נותחו במלואם`), h("small", null, loose.slice(0, 3).map(n => trunc(cleanT(n.t), 30)).join("; "))));
  if (dd) ul.append(h("li", null, h("a", { href: mkHash(["biur", dd.id]) }, "שרשרת הדורות של המאמר"), h("small", null, "אותו מאמר, לפי סדר הדורות")));
  if (next) ul.append(h("li", null, h("a", { href: mkHash(["biur", next.id]) }, "הביאור הבא: " + trunc(next.title, 60)), h("small", null, docWhere(next))));
  up.append(ul.children.length ? ul : h("p", { class: "end-empty" }, "אין המשך מסומן."));
  box.append(bl, up);
  return box;
}
function roundsBox(d) {
  const det = h("details", { class: "rounds" });
  det.append(h("summary", null, "סבבי בקרה", stateChip(d), d.rounds?.length ? h("small", null, d.rounds.length + " סבבים") : null));
  const body = h("div", { class: "rbody" });
  if (d.rounds?.length) { const t = h("table", null, h("thead", null, h("tr", null, h("th", null, "סבב"), h("th", null, "בוחנים ופסיקה: ממצאים / התקבלו / נדחו")))); const tb = h("tbody"); d.rounds.forEach((r, i) => tb.append(h("tr", null, h("td", null, i + 1), h("td", null, r)))); t.append(tb); body.append(t); }
  if (d.rdec?.length) { body.append(h("h4", null, "הכרעות המחבר")); for (const r of d.rdec) body.append(h("p", null, h("b", null, r.title + ": "), r.summary)); }
  if (!d.rounds?.length && !d.rdec?.length) body.append(h("p", null, "אין נתוני סבבים ליחידה זו."));
  det.append(body); return det;
}
function pager(d) {
  const base = d.kind === "dorot" ? S.docs.get(d.parent) : d;
  const books = readerBooks(d), i = books.findIndex(x => x.id === base?.id), prev = i >= 0 ? books[i - 1] : null, next = i >= 0 ? books[i + 1] : null;
  const a = (x, lab) => x ? h("a", { href: mkHash(["biur", x.id]) }, h("small", null, lab), trunc(x.title, 52)) : h("span");
  return h("nav", { class: "pager no-print", "aria-label": "מעבר בין ביאורים" }, a(next, "הבא ←"), a(prev, "→ הקודם"));
}

/* ---------- צד הקורא: הערות שוליים / קשרים / חקר ---------- */
const Aside = {
  el: null, inner: null,
  attach(el) { this.el = el; },
  detach() { this.el = null; this.inner = null; },
  open() { document.body.classList.add("sheet-open"); },
  close() { document.body.classList.remove("sheet-open"); },
  render() {
    const el = this.el; if (!el) return;
    Notes.note?.remove(); Notes.note = null;
    document.body.classList.remove("notes-side", "notes-inline");
    el.replaceChildren();
    const x = h("button", { class: "aside-x icon-btn", "aria-label": "סגירה", onclick: () => this.close() }, icon("i-x"));
    const inner = h("div", { class: "aside-in" }); this.inner = inner;
    el.append(x, inner);
    el.dataset.mode = MODE;
    if (MODE === "read") { inner.append(h("div", { class: "mnotes" })); if (Notes.active) Notes.show(Notes.active.sel, Notes.active.anchor, true); }
    else if (MODE === "links") Conn.render(inner);
    else Dock.render(inner);
  },
};
function readingInlineNotes() {
  const prefs = window.chavrutaPreferences.get();
  return MODE === "read" && (innerWidth < 1000 || prefs.sourcePlace === "inline" || prefs.focus);
}
const Notes = {
  active: null, note: null,
  host() { return Aside.inner?.querySelector(".mnotes"); },
  hide(returnFocus = false) {
    const anchor = this.active?.anchor;
    this.note?.remove(); this.note = null; this.active = null;
    this.host()?.replaceChildren(); document.body.classList.remove("notes-side", "notes-inline");
    markSelEl(null); if (MODE === "read") Aside.close();
    if (returnFocus && anchor?.isConnected) { anchor.focus({ preventScroll: true }); anchor.scrollIntoView({ block: "center", behavior: "auto" }); }
  },
  show(sel, anchor, keep) {
    const host = this.host(); if (!host || !anchor?.isConnected) return;
    this.note?.remove();
    this.active = { sel, anchor };
    const note = noteContent(sel); this.note = note;
    host.replaceChildren(note);
    const inline = readingInlineNotes();
    document.body.classList.toggle("notes-inline", inline);
    document.body.classList.toggle("notes-side", !inline && MODE === "read");
    if (inline) {
      const block = anchor.closest("blockquote") || anchor.closest("p,li") || anchor.closest(".scroll") || anchor.closest("table") || anchor;
      if (block.tagName === "LI") block.append(note); else block.after(note);
      note.classList.add("mnote-inline", "no-print"); Aside.close();
      if (!keep) note.scrollIntoView({ block: "nearest", behavior: "auto" });
      return;
    }
    Aside.close(); this.place(note, anchor);
  },
  place(note, anchor) {
    note = note || this.note; anchor = anchor || this.active?.anchor;
    const host = this.host(); if (!host || !note || !anchor?.isConnected || note.classList.contains("mnote-inline")) return;
    const top = anchor.getBoundingClientRect().top - host.getBoundingClientRect().top;
    const max = host.offsetHeight - note.offsetHeight - 8;
    note.style.top = clamp(top - 6, 0, Math.max(0, max)) + "px";
    const r = note.getBoundingClientRect(), over = r.bottom - (innerHeight - 12);
    if (over > 0) note.style.top = Math.max(0, parseFloat(note.style.top) - over) + "px";
  },
};
window.addEventListener("relayout", () => { if (R.view === "biur" && Notes.active) Aside.render(); });
window.addEventListener("prefchange", () => { if (R.view === "biur" && Notes.active) requestAnimationFrame(() => Aside.render()); });

function noteContent(sel) {
  const doc = RD.data;
  const n = sel.node ? getNode(sel.node) : null;
  const note = h("div", { class: "mnote", role: "note" });
  note.append(h("button", { class: "mnote-x icon-btn", "aria-label": "סגירת ההערה", onclick: () => Notes.hide(true) }, icon("i-x")));
  if (sel.ex && doc.ex[sel.ex]) {
    const [page, pdf, url, node, topic, text, verified, src] = doc.ex[sel.ex];
    note.append(h("div", { class: "mnote-h" }, h("b", { dir: "ltr" }, sel.ex), h("span", null, [n ? trunc(cleanT(n.t), 44) : src, page ? "ע׳ " + page : "", pdf ? "pdf " + pdf : ""].filter(Boolean).join(" · "))));
    if (topic) note.append(h("div", { class: "mnote-t" }, topic));
    note.append(h("p", { class: "mnote-b" }, text));
    if (verified) note.append(h("small", { class: "mnote-v" }, "אומת: " + verified));
  } else if (n) {
    note.append(itemHead(n, { max: 90, noSub: true }));
  }
  const acts = h("div", { class: "mnote-a" });
  if (n) acts.append(h("button", { class: "linkbtn", onclick: () => { setMode("links"); Conn.show(sel); Aside.open(); } }, "הצג קשרים"));
  const url = sel.ex && doc.ex[sel.ex]?.[2];
  if (url || n?.u) acts.append(sourceLink(sourceFromSelection(sel), "הרחבת המקור", { class: "linkbtn" }));
  if (n) acts.append(h("a", { class: "linkbtn", href: mkHash(["item", n.id]) }, "עמוד הפריט"));
  note.append(acts);
  return note;
}

/* ---------- בחירה בטקסט ---------- */
function pick(sel, el) {
  RD.sel = sel; markSelEl(el);
  if (sel.node) { S.selNode = sel.node; markNode(sel.node); }
  if (MODE === "read") {
    if (sel.ex || sel.quote) {
      if (Notes.active) { Notes.note?.remove(); Notes.note = null; Notes.active = null; Notes.host()?.replaceChildren(); document.body.classList.remove("notes-side", "notes-inline"); }
      SourceReader.open(sourceFromSelection(sel), el, { docked: true });
    } else Notes.show(sel, el);
  }
  else if (MODE === "links") { Conn.show(sel); Aside.open(); }
  else { Dock.select(sel); Aside.open(); }
}
function onArticleClick(ev, d) {
  if (ev.target.closest(".mnote")) return;
  const t = ev.target; hideTip();
  if (t.closest?.("button.rowtog,.pcopy")) return;
  if (ev.type === "click" && (ev.ctrlKey || ev.metaKey || ev.button === 1) && t.closest("a[href^=http]")) return;
  const rl = t.closest?.("a.rowlink");
  if (rl) {
    ev.preventDefault();
    const sec = rl.closest("section.part"), n = rl.dataset.row;
    const tr = sec?.querySelector(`tr[data-row="${CSS.escape(n)}"]`) || RD.art.querySelector(`tr[data-row="${CSS.escape(n)}"]`);
    if (tr) { tr.classList.add("open"); scrollToEl(tr, true); if (tr.dataset.n) pick({ node: tr.dataset.n }, tr); }
    return;
  }
  if (t.closest("a") && !t.closest("a.nref")) return;
  const ex = t.closest?.("[data-ex]");
  if (ex) { ev.preventDefault(); const n = ex.closest("[data-n]")?.dataset.n || RD.data.ex[ex.dataset.ex]?.[3]; pick({ ex: ex.dataset.ex, node: n && getNode(n) ? n : null, quote: ex.matches(".cite") ? ex.textContent : "" }, ex); return; }
  const nel = t.closest?.("[data-n]");
  if (nel && nel.closest("article")) { ev.preventDefault(); pick({ node: nel.dataset.n }, nel); return; }
  if (MODE === "links" && !getSelection()?.toString()) {
    const blk = t.closest?.("p[id],li[id],blockquote[id],tr[id],h3[id],h4[id]");
    if (blk && RD.art.contains(blk)) pick({ para: blk.id }, blk);
  }
}
function setupPcopy(art, d) {
  let btn = null, cur = null;
  const hide = () => { btn?.remove(); btn = null; cur = null; };
  art.addEventListener("mouseover", e => {
    if (matchMedia("(hover: none)").matches) return;
    const blk = e.target.closest?.("p[id],li[id],h3[id],h4[id],blockquote[id]");
    if (!blk || blk === cur) return;
    hide(); cur = blk;
    const sec = blk.closest("section.part"); if (!sec) return;
    btn = h("button", { class: "pcopy no-print", "aria-label": "העתקת קישור לפסקה זו", title: "העתק קישור לפסקה", onclick: ev => { ev.stopPropagation(); copyText(absUrl(mkHash(["biur", d.id, sec.dataset.part || ""].filter(Boolean), { a: blk.id }))); } }, icon("i-link"));
    sec.append(btn);
    btn.style.top = (blk.getBoundingClientRect().top - sec.getBoundingClientRect().top + 4) + "px";
  });
  art.addEventListener("mouseleave", e => { if (!e.relatedTarget?.closest?.(".pcopy")) hide(); });
}

function readingPartTitle(title) {
  return /נוסח קריאה נעול|שלב [0-9]+ \(ביאורים\)/.test(title) ? "על הביאור והבקרה" : title;
}
function readingEditorial(art) {
  const first = art.querySelector("section.part"), heading = first?.querySelector("h2");
  if (!first || !heading || readingPartTitle(heading.textContent) === heading.textContent || first.querySelector("p,ul,ol,table,blockquote")) return;
  first.classList.add("reading-editorial");
  first.replaceChildren(h("details", { class: "reading-review" }, h("summary", { class: "no-print", "data-reading-ui": "" }, "על הביאור והבקרה"), ...Array.from(first.childNodes)));
}
let readingPrintReviews = [];
window.addEventListener("beforeprint", () => { readingPrintReviews = $$("details.reading-review").map(el => [el, el.open]); readingPrintReviews.forEach(([el]) => { el.open = true; }); });
window.addEventListener("afterprint", () => { readingPrintReviews.forEach(([el, open]) => { el.open = open; }); readingPrintReviews = []; });

VIEWS.biur = async function (rest, q, ctx) {
  const docId = rest[0], partId = rest[1] || "";
  const d = getDoc(docId), main = $("#view");
  if (!d) { Aside.detach(); main.className = "main"; main.replaceChildren(h("div", { class: "empty" }, h("b", null, "הביאור לא נמצא"), docId, h("br"), h("a", { href: mkHash(["biurim"]) }, "לרשימת הביאורים"))); return; }
  const anchor = q.get("a") || "", nid = q.get("n") || "";
  if (ctx.same && RD.doc === d.id && RD.art?.isConnected) { if (ctx.modeChanged) VIEWS.biur.onMode(); afterRender(d, partId, anchor, nid, false, q.get("hl")); backPill(); return; }
  cleanupReader();
  main.className = "main"; main.replaceChildren(h("div", { class: "loading" }, "טוען את הביאור…"));
  let doc;
  try { [doc] = await Promise.all([loadDoc(d.id), loadLinks(), loadCiteResolutions()]); } catch (e) { main.replaceChildren(h("div", { class: "empty" }, h("b", null, "שגיאה בטעינה"), String(e.message))); return; }
  if (!ctx.alive()) return;
  RD.doc = d.id; RD.meta = d; RD.data = doc; RD.cur = d.parts[0]?.id; RD.sel = null; S.selNode = null; Notes.active = null;
  document.title = trunc(doc.hero.h1 || d.title, 60) + " · חברותא";

  const art = h("article", { class: "biur", html: doc.html, lang: "he" });
  RD.art = art;
  readingEditorial(art);
  wrapCells(art);
  chvStackTables(art);
  for (const e of $$("[data-n]", art)) if (!getNode(e.dataset.n)) { e.removeAttribute("data-n"); e.setAttribute("data-out", "1"); e.classList.remove("nref", "rowref", "srcitem"); }
  // קישורי ספריית חב״ד בתוך הביאור: כשיש ליחידה טקסט דיגיטלי, הקישור (גם בפתיחה בלשונית חדשה) מוביל לקורא באתר
  ftWhenReady(art, () => { for (const a of $$('a[href*="chabadlibrary.org/books/"]', art)) { const r = ftHashFor(a.getAttribute("href")); if (!r) continue; a.setAttribute("href", ftTextHref(r)); a.removeAttribute("target"); a.removeAttribute("rel"); a.classList.add("ft-in"); a.title = a.title || "קריאת הטקסט המלא באתר"; } });
  art.addEventListener("click", ev => onArticleClick(ev, d));
  art.addEventListener("keydown", ev => { if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.("li.srcitem,.cite,.exref,.nref")) { ev.preventDefault(); onArticleClick(ev, d); } });
  for (const e of $$(".cite,.exref", art)) { if (!e.hasAttribute("tabindex")) e.setAttribute("tabindex", "0"); e.setAttribute("role", "button"); }
  setupPcopy(art, d);

  // כותרת
  const parent = d.kind === "dorot" ? S.docs.get(d.parent) : null;
  const nitems = (S.links.d[d.id] || []).length;
  const hero = h("header", { class: "hero" },
    h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["home"]) }, "חברותא"), h("span", { class: "sep", "aria-hidden": "true" }, "›"), h("a", { href: docContext(d).href }, docContext(d).label), parent ? [h("span", { class: "sep", "aria-hidden": "true" }, "›"), h("a", { href: mkHash(["biur", parent.id]) }, trunc(parent.title, 40))] : null),
    h("h1", null, doc.hero.h1 || d.title),
    h("div", { class: "metaline" }, h("span", null, d.kind === "verse" ? docWhere(d) : d.kind === "chain" ? "שרשרת מאמרים · " + d.anchor : "שרשרת הדורות"), nitems ? h("span", null, nitems + " פריטים") : null, stateChip(d),
      h("button", { class: "linkbtn no-print", onclick: () => copyText(absUrl(mkHash(["biur", d.id]))) }, icon("i-link"), "העתק קישור"), Tts.button(art)),
    doc.hero.lead ? h("p", { class: "lead", html: doc.hero.lead }) : null,
    doc.hero.status ? h("p", { class: "statusline", html: doc.hero.status }) : null);
  const dd = d.kind === "chain" ? S.docs.get(d.id + "d") : null;
  if (parent) hero.append(h("p", { class: "no-print sibling" }, h("a", { class: "linkbtn", href: mkHash(["biur", parent.id]) }, "חזרה לביאור")));
  if (dd) hero.append(h("p", { class: "no-print sibling" }, h("a", { class: "linkbtn", href: mkHash(["biur", dd.id]) }, "שרשרת הדורות של המאמר הזה")));

  const rail = h("nav", { class: "rail no-print", "aria-label": "תוכן עניינים" });
  const ol = h("ol");
  d.parts.forEach((p, i) => {
    const m = p.title.match(/^([א-ת]{1,3})\.\s/);
    ol.append(h("li", { "data-part": p.id }, h("a", { href: mkHash(["biur", d.id, p.id]), onclick: e => { e.preventDefault(); gotoPart(d, p.id, true); } }, h("i", { class: "tick" }, m ? m[1] : "·"), h("span", { class: "ttl" }, readingPartTitle(p.title).replace(/^[א-ת]{1,3}\.\s/, "")))));
  });
  rail.append(ol);
  const aside = h("aside", { class: "aside", id: "aside", "aria-label": "הערות וקשרים" });
  Aside.attach(aside);
  const col = h("div", { class: "col" }, hero, readingSetupInvite(), verseStrip(d), art, endMatter(d, doc), roundsBox(d), pager(d));
  const progress = h("div", { class: "progress no-print", "aria-hidden": "true" }, h("i"));
  main.className = "main reader";
  main.replaceChildren(progress, h("div", { class: "rd" }, rail, col, aside));
  const noteBase = { kind: "biur", doc: d.id, part: "", block: "", title: String(d.title).slice(0, 300), quote: "" };
  hero.append(h("nav", { class: "notebook-reader-tools no-print", "aria-label": "מחברת אישית" }, notebookControl(art, () => { const a = captureAnchor(art); return { ...noteBase, block: a.id || "", part: a.part || "" }; }), notebookContextControl(() => noteBase), h("a", { href: mkHash(["notebook"], { doc: d.id }) }, "מחברת הביאור הזה")));
  RD.notebookCleanup = notebookMount(art, noteBase);
  Aside.render();
  requestAnimationFrame(() => rowToggles(art));

  const prog = $("i", progress), position = readingPositionTracker(d, art);
  RD.positionCleanup = () => position.dispose();
  RD.onScroll = () => {
    const r = art.getBoundingClientRect(), tot = r.height - innerHeight * .5;
    prog.style.width = (clamp((-r.top + innerHeight * .2) / Math.max(tot, 1), 0, 1) * 100).toFixed(1) + "%";
    position.schedule();
  };
  window.addEventListener("scroll", RD.onScroll, { passive: true }); RD.onScroll();
  const lis = new Map($$("li[data-part]", rail).map(li => [li.dataset.part, li]));
  RD.spy = new IntersectionObserver(es => {
    for (const en of es) if (en.isIntersecting) { const pid = en.target.dataset.part; RD.cur = pid; lis.forEach(li => li.classList.remove("cur")); lis.get(pid)?.classList.add("cur"); }
  }, { rootMargin: "-12% 0px -75% 0px" });
  $$("section.part", art).forEach(s => RD.spy.observe(s));
  topicChips(d, art);
  afterRender(d, partId, anchor, nid, true, q.get("hl"));
  backPill();
  ctx.cleanup = cleanupReader;
};
VIEWS.biur.onMode = function () { Notes.active = Notes.active; Aside.close(); Aside.render(); if (RD.sel && MODE === "links") Conn.show(RD.sel, { quiet: true }); if (RD.sel && MODE === "research") Dock.select(RD.sel, true); };

function afterRender(d, partId, anchor, nid, first, hl) {
  const noteId = R.cur.q.get("note");
  if (noteId) { try { const note = notebookRows().find(x => x.id === noteId && x.anchor.kind === "biur" && x.anchor.doc === d.id); if (note) { const scope = note.anchor.block ? RD.art.querySelector("#" + CSS.escape(note.anchor.block)) : RD.art; if (scope) { const index = notebookText(scope), found = notebookLocate(index.raw, note.anchor), range = found && notebookRange(index, found); requestAnimationFrame(() => { const el = range?.startContainer.parentElement || scope; el.closest("details")?.setAttribute("open", ""); el.closest("tr")?.classList.add("open"); scrollToEl(el, true); notebookPaint(); toast(found ? "הקטע שסימנת במחברת" : note.anchor.quote ? "הסימון המדויק לא אותר; מוצג המקום המקושר. ההערה נשמרת במחברת." : "המקום המקושר להערה שלך"); }); return; } } } catch (_) {}
  }
  const exId = R.cur.q.get("ex");
  if (exId) { const el = RD.art.querySelector(`[data-ex="${CSS.escape(exId)}"]`); if (el) { requestAnimationFrame(() => { el.closest("tr")?.classList.add("open"); scrollToEl(el, true); const nn = el.closest("[data-n]")?.dataset.n || RD.data.ex[exId]?.[3]; pick({ ex: exId, node: nn && getNode(nn) ? nn : null }, el); }); return; } }
  if (hl) { const sec = partId ? RD.art.querySelector(`section.part[data-part="${CSS.escape(partId)}"]`) : RD.art; if (sec && highlightWordsIn(sec, hl)) { const m = sec.querySelector("mark.sh"); if (m) { requestAnimationFrame(() => scrollToEl(m, false)); return; } } }
  if (nid && getNode(nid)) { S.selNode = nid; markNode(nid); RD.sel = { node: nid }; if (MODE === "links") Conn.show(RD.sel, { quiet: true }); else if (MODE === "research") Dock.select(RD.sel, true); }
  if (anchor) {
    const el = RD.art.querySelector("#" + CSS.escape(anchor));
    if (el) { requestAnimationFrame(() => { const tr = el.closest("tr"); if (tr) tr.classList.add("open"); scrollToEl(el, true); }); return; }
  }
  if (partId) { const sec = RD.art.querySelector(`section.part[data-part="${CSS.escape(partId)}"]`); if (sec) { requestAnimationFrame(() => scrollToEl(sec, false)); return; } }
  if (first) {
    const saved = readPos(d.id), target = saved?.id ? RD.art.querySelector("#" + CSS.escape(saved.id)) : null;
    if (target) requestAnimationFrame(() => scrollToEl(target, false, "auto"));
    else window.scrollTo(0, 0);
  }
}
SelListeners.add((id, o) => {
  if (R.view !== "biur" || o?.inDoc || !id) return;
  markNode(id); RD.sel = { node: id };
  if (MODE === "links") Conn.show(RD.sel, { quiet: true }); else if (MODE === "research") Dock.select(RD.sel, true);
});

/* ״עניינים בפרק״: בסוף כל פרק — הערכים ממפתח העניינים שהפרק עוסק בהם בעיקר (לפי משקל), כקישורים למפתח.
   נטען אחרי הביאור (data/topics.js), ואינו נוגע בנוסח עצמו. */
async function topicChips(d, art) {
  let T; try { T = await loadChunk("topics"); } catch (e) { return; }
  if (RD.art !== art) return;
  if (!T._byPart) {
    T._byPart = new Map();
    for (const t of T.terms) for (const [did, pid, w] of t.s) { const k = did + "|" + pid; if (!T._byPart.has(k)) T._byPart.set(k, []); T._byPart.get(k).push([t.t, w, t.n]); }
  }
  for (const sec of art.querySelectorAll("section.part")) {
    const pid = sec.dataset.part; if (!pid || pid === "sources" || pid === "open" || pid === "iyun") continue;
    // משקל 2 לפחות (הופעה חוזרת או בכותרת), ערכים נדירים קודם כשהמשקל שווה
    const xs = (T._byPart.get(d.id + "|" + pid) || []).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 6);
    if (!xs.length) continue;
    sec.append(h("p", { class: "tp-inline no-print", "aria-label": "עניינים בפרק" }, h("span", null, "עניינים בפרק:"),
      ...xs.map(([t]) => h("a", { href: mkHash(["topics", t], {}, { nomode: true }) }, t))));
  }
}


/* הקראה קולית — מנוע pro-tts החדש (BlueV3 v1.0.261, הקראה רציפה ללא פערים, 4 קולות עבריים טבעיים,
   ניתוח טקסט וניקוד, שמירה על שם השם, וניקוד משופר אופציונלי Phonikud), עם גיבוי נקי ל-Web Speech API. */
const Tts = (() => {
  const SS = window.speechSynthesis;
  const webSupported = !!(SS && window.SpeechSynthesisUtterance);
  const proBrowserSupported = typeof WebAssembly === "object" && typeof Worker === "function" &&
    typeof caches === "object" && !!(window.AudioContext || window.webkitAudioContext) && typeof BigInt64Array === "function";
  const supported = proBrowserSupported || webSupported;

  // פתיחת ראשי תיבות וקיצורים חב״דיים: מילון + קידומות (ו, ב, ה, ל, מ, כ, ש, ד) + תבניות (שנים, סעיף, חלק, פרק).
  const D = {
    "אדמו״ר": "אדמור", "אדה״ז": "אדמור הזקן", "אדה״ר": "אדם הראשון", "הרש״ב": "הרבי רבי שלום דובער", "הריי״צ": "הרבי רבי יוסף יצחק",
    "הצ״צ": "הצמח צדק", "הבעש״ט": "הבעל שם טוב", "מהר״ש": "רבי שמואל", "רש״י": "רשי", "הקב״ה": "הקדוש ברוך הוא", "ע״י": "על ידי",
    "ע״פ": "על פי", "ע״ד": "על דרך", "ד״ה": "דיבור המתחיל", "ש״פ": "שבת פרשת", "כו׳": "וכולי", "וכו׳": "וכולי", "גו׳": "וגומר",
    "המו״ל": "המוציא לאור", "ג״כ": "גם כן", "הנ״ל": "הנזכר לעיל", "כנ״ל": "כנזכר לעיל", "י״ל": "יש לומר", "חב״ד": "חבד",
    "כ״ק": "כבוד קדושת", "כמ״ש": "כמו שכתוב", "מ״ש": "מה שכתוב", "משא״כ": "משא כן", "לקו״ש": "לקוטי שיחות", "תו״מ": "תורת מנחם",
    "אוה״ת": "אור התורה", "חז״ל": "חכמינו זכרונם לברכה", "מבה״ח": "מברכים החודש", "ז״א": "זעיר אנפין", "ע״כ": "עד כאן",
    "צ״ל": "צריך להיות", "ואפ״ל": "ואפשר לומר", "אפ״ל": "אפשר לומר", "שמח״ת": "שמחת תורה", "ואח״כ": "ואחר כך", "אח״כ": "אחר כך",
    "א״כ": "אם כן", "וא״כ": "ואם כן", "לע״ל": "לעתיד לבוא", "עי״ז": "על ידי זה", "בג״ע": "בגן עדן", "נ״ע": "נשמתו עדן", "ב״ה": "ברוך השם",
    "ח״ו": "חס ושלום", "סה״מ": "ספר המאמרים", "א״ס": "אין סוף", "ח״ע": "חכמה עילאה", "מ״ה": "מה", "מ״מ": "מכל מקום", "טו״ר": "טוב ורע",
    "ית׳": "יתברך", "נק׳": "נקרא", "בחי׳": "בחינת", "אלקי׳": "אלקית", "פנימי׳": "פנימית", "דאצי׳": "דאצילות", "הוי׳": "הויה", "מל׳": "מלכות",
    "חכ׳": "חכמה", "עמ׳": "עמוד", "ע׳": "עמוד", "ר׳": "רבי", "סי׳": "סימן", "ס׳": "סעיף", "ה׳": "השם", "הי׳": "היה", "יהי׳": "יהיה",
    "שיהי׳": "שיהיה", "שהי׳": "שהיה", "ז״ל": "זכרונו לברכה", "ע״ה": "עליו השלום", "כ״ז": "כל זה", "ר״ל": "רוצה לומר", "הלכ׳": "הלכה",
    "ת״ח": "תלמיד חכם", "תנצב״ה": "תהא נשמתו צרורה בצרור החיים", "בע״ה": "בעזרת השם", "אי״ה": "אם ירצה השם", "ב״ב": "בבא בתרא",
    "פרק׳": "פרק", "וגו׳": "וגומר", "וכד׳": "וכדומה", "וכיו״ב": "וכיוצא בזה", "לדוגמ׳": "לדוגמה", "מוהרש״ב": "מוהר שלום דובער",
    "ע״ש": "על שם", "ע״ז": "על זה", "ע״ג": "על גבי", "בד״כ": "בדרך כלל", "בכ״מ": "בכל מקום", "וש״נ": "ושאר מקומות", "ועוד״": "ועוד",
  };
  const PRE = "ובהלמכשד";
  const gem = w => { let n = 0; const m = { א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ך:20,ל:30,מ:40,ם:40,נ:50,ן:50,ס:60,ע:70,פ:80,ף:80,צ:90,ץ:90,ק:100,ר:200,ש:300,ת:400 }; for (const c of w) n += m[c] || 0; return n; };
  function expandToken(raw) {
    let t = raw.replace(/["]/g, "״").replace(/[']/g, "׳");
    t = t.replace(/^[״׳]+/, "").replace(/[״]+$/, "");
    if (D[t]) return D[t];
    for (let k = 1; k <= 2 && k < t.length; k++) {
      const p = t.slice(0, k), r = t.slice(k);
      if ([...p].every(c => PRE.includes(c)) && D[r]) return p + D[r];
    }
    let m;
    if ((m = t.match(/^ס״([א-ת]{1,2})$/))) return "סעיף " + gem(m[1]);
    if ((m = t.match(/^פ״([א-ת]{1,2})$/))) return "פרק " + gem(m[1]);
    if ((m = t.match(/^ח״([א-ת])$/)) && m[1] !== "ו" && m[1] !== "ע") return "חלק " + gem(m[1]);
    if ((m = t.match(/^[הבמלכש]?׳?(ת[א-ת]{0,3}״[א-ת])$/))) return m[1].replace("״", "");
    if (/״/.test(t)) return t.replace(/״/g, "");
    if (/׳$/.test(t) && t.length > 2) return t.replace(/׳$/, "");
    return t;
  }
  function expandAbbr(text) { return text.replace(/[א-ת"״׳']+/g, w => /[א-ת]/.test(w) ? expandToken(w) : w); }

  const PRO_VOICES_FALLBACK = [
    { id: "daniel", gender: "male", name: "אליהו" },
    { id: "jonathan", gender: "male", name: "שמעון" },
    { id: "yael", gender: "female", name: "רחל" },
    { id: "noa", gender: "female", name: "שרה" },
  ];
  const savedProVoice = () => {
    const v = lsGet("pro-voice");
    return PRO_VOICES_FALLBACK.some(x => x.id === v) ? v : "daniel";
  };

  let bridgeP = null;
  function loadBridge() {
    if (!proBrowserSupported) return Promise.resolve(null);
    bridgeP ??= import("./tts/chavruta-pro-bridge.js").catch(() => { bridgeP = null; return null; });
    return bridgeP;
  }

  const st = {
    open: false, blocks: [], i: 0, playing: false, paused: false,
    bar: null, art: null, host: null, onClose: null, compact: false, gen: 0,
    rate: +(lsGet("chv-tts-rate") || 1.0),
    engine: proBrowserSupported ? (lsGet("chv-tts-engine") === "web" ? "web" : "pro") : "web",
    proVoice: savedProVoice(),
    voice: lsGet("chv-tts-voice") || "",
    emph: lsGet("chv-tts-emph") !== "0",
    follow: lsGet("chv-tts-follow") !== "0",
    hl: lsGet("chv-tts-hl") !== "0",
    proSpeaker: null,
    liveBridge: null,
    liveId: null,
    proArt: null,
    proEmph: null,
    installing: false,
    installAbort: null,
    panelOpen: false,
  };

  function clean(el, emph) {
    const c = el.cloneNode(true);
    c.querySelectorAll(".pcopy,sup,button,svg,[aria-hidden='true'],.no-print,script,style").forEach(n => n.remove());
    let t = c.textContent.replace(/\[[^\]]{0,80}\]/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
    if (emph) t = expandAbbr(t);
    return t;
  }
  // מנוע pro-tts: לא מוחקים סוגריים מרובעים (בהם יש טקסט אמיתי ומראי מקומות) ולא מריצים את פתיחת הקיצורים הישנה,
  // שמורידה גרשיים וגרש (ארז"ל ← ארזל, לעבו' ← לעבו). ההכנה נעשית ב־tts/chavruta-speech.js ואחריה ב־tts-prep של קודי.
  function cleanPro(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll(".pcopy,sup,button,svg,[aria-hidden='true'],.no-print,script,style").forEach(n => n.remove());
    return c.textContent.replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
  }
  function collect(art) {
    const sel = "h1,h2,h3,h4,p,li,blockquote,tr";
    const all = [...art.querySelectorAll(sel)];
    return all.filter(e => !e.closest(".no-print,[hidden],.ft-notes,.ft-pgmark") && (e.tagName === "TR" ? !e.querySelector("tr,p,li") : !e.querySelector(sel)))
      .filter(e => cleanPro(e).length > 1);
  }
  function chunks(t) {
    const parts = t.match(/[^.!?:;]+[.!?:;]*/g) || [t], out = [];
    let cur = "";
    for (const p of parts) {
      if ((cur + p).length > 190 && cur) { out.push(cur); cur = p; } else cur += p;
    }
    if (cur.trim()) out.push(cur);
    return out.flatMap(s => { const r = []; while (s.length > 230) { let k = s.lastIndexOf(" ", 200); if (k < 60) k = 200; r.push(s.slice(0, k)); s = s.slice(k); } r.push(s); return r; });
  }
  function pickWebVoice() {
    if (!webSupported) return null;
    const vs = SS.getVoices();
    return vs.find(v => v.voiceURI === st.voice) || vs.find(v => /^he|^iw/i.test(v.lang)) || null;
  }
  function mark(i, chunk) {
    st.i = i;
    st.art?.querySelectorAll(".tts-cur").forEach(n => n.classList.remove("tts-cur"));
    const b = st.blocks[i]; if (!b) return;
    if (st.hl) b.classList.add("tts-cur");
    // live highlight: follow the ~2-line chunk being spoken when it exists, otherwise the whole block
    const t = chunk && chunk.isConnected ? chunk : b;
    const r = t.getBoundingClientRect(), top = st.host ? st.host.getBoundingClientRect().bottom + 12 : 90, bottom = st.host ? 80 : 110;
    if (st.follow && (r.top < top || r.bottom > innerHeight - bottom)) t.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    refresh();
  }
  /** Live highlight inside the paragraph (pro engine only): show the chunk q.hl.id that is spoken now. */
  function liveChunk(b, q, si) {
    const br = st.liveBridge;
    if (!br || st.engine !== "pro") return null;
    const id = q?.hl?.id;
    if (!st.hl || !id) { br.clearLiveChunks(); return null; }
    st.liveId = id;
    return br.showLiveChunk(id, st.blocks[si] || b);
  }
  function clearLive() {
    st.liveId = null;
    if (st.liveBridge) st.liveBridge.restoreLiveBlocks();
    else document.querySelectorAll(".hl-now").forEach(n => n.classList.remove("hl-now"));
  }
  function speakBlockWeb() {
    if (!webSupported) { stop(); return; }
    const my = ++st.gen;
    if (st.i >= st.blocks.length) { stop(); return; }
    const el = st.blocks[st.i], head = /^H[1-4]$/.test(el.tagName);
    const parts = chunks(clean(el, st.emph));
    mark(st.i);
    let k = 0;
    const next = () => {
      if (my !== st.gen || !st.playing) return;
      if (k >= parts.length) { st.i++; setTimeout(() => { if (my === st.gen && st.playing) speakBlockWeb(); }, st.emph ? (head ? 450 : 250) : 0); return; }
      const u = new SpeechSynthesisUtterance(parts[k++]);
      const v = pickWebVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "he-IL";
      u.rate = st.rate; u.pitch = st.emph && head ? 1.12 : 1;
      u.onend = next;
      u.onerror = e => { if (e.error === "interrupted" || e.error === "canceled") return; st.playing = false; refresh(); };
      SS.speak(u);
    };
    next();
  }
  function startIndex() {
    const idx = st.blocks.findIndex(b => b.getBoundingClientRect().top >= 60);
    return idx < 0 ? 0 : idx;
  }

  let ui = {};
  function setNote(content) {
    if (!ui.note) return;
    ui.note.replaceChildren();
    if (!content) { ui.note.hidden = true; return; }
    if (typeof content === "string") ui.note.textContent = content;
    else if (Array.isArray(content)) ui.note.append(...content.filter(Boolean));
    else ui.note.append(content);
    ui.note.hidden = false;
  }
  function refresh() {
    if (!st.bar) return;
    ui.pp.textContent = st.playing ? "⏸" : "▶";
    ui.pp.setAttribute("aria-label", st.playing ? "השהה הקראה" : "הפעל הקראה");
    ui.pos.textContent = st.blocks.length ? `${Math.min(st.i + 1, st.blocks.length)} / ${st.blocks.length}` : "";
  }

  function releaseProSpeaker() {
    if (st.proSpeaker) {
      try { st.proSpeaker.stop(true); } catch { /* ignore */ }
      st.proSpeaker = null;
      st.proArt = null;
      st.proEmph = null;
    }
  }

  function showProSetupBanner(reason, bridge) {
    const mb = bridge ? bridge.formatMB(bridge.packBytes()) : "105 MB";
    const fallbackBtn = webSupported ? h("button", {
      class: "tts-act tts-act-sec", type: "button",
      onclick: () => {
        st.engine = "web";
        lsSet("chv-tts-engine", "web");
        syncSelectValue();
        setNote(null);
        play(st.i);
      }
    }, "קול דפדפן (גיבוי)") : null;

    if (reason === "not-installed") {
      setNote([
        h("span", { class: "tts-msg" }, `מנוע ההקראה החדש (4 קולות עבריים טבעיים, ללא שליחת טקסט לשרת) — התקנה חד-פעמית (~${mb}).`),
        h("span", { class: "tts-acts" },
          h("button", { class: "tts-act", type: "button", onclick: () => startInstall(bridge) }, `התקן והפעל (~${mb})`),
          fallbackBtn)
      ]);
      return;
    }
    if (reason === "no-selftest") {
      setNote([
        h("span", { class: "tts-msg" }, "מנוע ההקראה מותקן במכשיר — נדרשת בדיקת מהירות קצרה לפני ההפעלה."),
        h("span", { class: "tts-acts" },
          h("button", { class: "tts-act", type: "button", onclick: () => startInstall(bridge) }, "בדוק והפעל"),
          fallbackBtn)
      ]);
      return;
    }
    const coiBtn = (reason === "slow" && bridge?.isChromium?.() && !window.crossOriginIsolated) ? h("button", {
      class: "tts-act", type: "button",
      onclick: () => bridge.enableCOI()
    }, "הפעל האצה (COI)") : null;
    const msg = reason === "slow"
      ? "המכשיר איטי מדי למנוע ההקראה החדש במצב הנוכחי."
      : reason === "crashes"
        ? "מנוע ההקראה נתקע פעמיים במכשיר הזה ונעצר זמנית."
        : "מנוע ההקראה החדש אינו נתמך בדפדפן הזה.";
    setNote([
      h("span", { class: "tts-msg" }, msg),
      h("span", { class: "tts-acts" }, coiBtn, fallbackBtn)
    ]);
  }

  async function startInstall(bridge) {
    if (st.installing) return;
    bridge = bridge || await loadBridge();
    if (!bridge) { setNote("לא ניתן לטעון את מנוע ההקראה."); return; }
    st.installing = true;
    st.installAbort = new AbortController();
    const prog = h("progress", { class: "tts-prog", max: "100", value: "0" });
    const lbl = h("span", { class: "tts-msg" }, "מתחיל התקנת מנוע ההקראה…");
    const cancelBtn = h("button", {
      class: "tts-act tts-act-sec", type: "button",
      onclick: () => st.installAbort?.abort()
    }, "ביטול");
    setNote([lbl, prog, cancelBtn]);
    try {
      const res = await bridge.installAndTest(p => {
        if (p.phase === "download") {
          const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
          prog.value = pct;
          lbl.textContent = `מוריד קובצי קול… ${pct}% (${bridge.formatMB(p.done)} / ${bridge.formatMB(p.total)})`;
        } else if (p.phase === "test") {
          prog.removeAttribute("value");
          lbl.textContent = typeof p.step === "string" ? p.step : "בודק מהירות במכשיר…";
        }
      }, st.installAbort.signal);
      st.installing = false;
      st.installAbort = null;
      if (res && res.ok) {
        setNote("מנוע ההקראה מוכן!");
        if (st.panelOpen) renderPanel();
        if (st.open) play(st.i);
      } else {
        showProSetupBanner(res?.reason || "slow", bridge);
        if (st.panelOpen) renderPanel();
      }
    } catch (err) {
      st.installing = false;
      st.installAbort = null;
      if (err?.name === "AbortError") {
        showProSetupBanner("not-installed", bridge);
      } else if (err?.code === "quota") {
        setNote("אין מספיק מקום אחסון פנוי במכשיר להתקנת מנוע ההקראה.");
      } else {
        setNote("ההתקנה נכשלה: " + (err?.message || "שגיאת רשת"));
      }
      if (st.panelOpen) renderPanel();
    }
  }

  async function renderPanel() {
    if (!ui.panel) return;
    ui.panel.replaceChildren(h("div", { class: "tts-msg" }, "טוען מצב מנוע…"));
    const bridge = await loadBridge();
    if (!bridge) {
      ui.panel.replaceChildren(h("div", { class: "tts-msg" }, "מנוע pro-tts אינו נתמך בדפדפן הזה (פועל בגיבוי Web Speech)."));
      return;
    }
    const [status, ready, isCoi] = await Promise.all([bridge.proStatus(), bridge.proReady(), bridge.coiEnabled()]);
    const stRes = bridge.selfTestResult();
    const threads = bridge.threadsNow();
    const rows = [];

    const summary = ready.ok
      ? `מנוע pro-tts v${bridge.PRO_VERSION} פעיל · ${threads} ${threads === 1 ? "תהליכון" : "תהליכונים"}${stRes?.rtf ? ` · RTF ${stRes.rtf}` : ""}`
      : status.pack
        ? "החבילה מותקנת — ממתין לבדיקת מהירות."
        : `החבילה אינה מותקנת (~${bridge.formatMB(bridge.packBytes())}).`;
    rows.push(h("div", { class: "tts-panel-row" },
      h("span", { class: "tts-msg" }, summary),
      h("span", { class: "tts-acts" },
        !status.pack
          ? h("button", { class: "tts-act", type: "button", onclick: () => startInstall(bridge) }, "התקן חבילה")
          : h("button", { class: "tts-act tts-act-sec", type: "button", onclick: () => startInstall(bridge) }, "בדיקה מחדש"),
        status.pack
          ? h("button", {
              class: "tts-act tts-act-sec", type: "button",
              onclick: async () => {
                releaseProSpeaker();
                await bridge.removePro();
                setNote("חבילת מנוע ההקראה הוסרה מהמכשיר.");
                renderPanel();
              }
            }, "הסר חבילה")
          : null)));

    // Optional Phonikud (308 MB) on non-low-memory devices
    if (status.pack && !bridge.isLowMem()) {
      const phMb = bridge.formatMB(bridge.PHONIKUD_SIZE);
      rows.push(h("div", { class: "tts-panel-row" },
        h("span", { class: "tts-msg" }, status.phonikud ? `ניקוד משופר (Phonikud) מותקן (${phMb})` : `ניקוד משופר (Phonikud, אופציונלי · ${phMb})`),
        h("span", { class: "tts-acts" },
          status.phonikud
            ? h("label", { class: "tts-em" },
                h("input", {
                  type: "checkbox",
                  checked: bridge.proPhonikudPrepass() || null,
                  onchange: e => { bridge.setProPhonikudPrepass(e.target.checked); releaseProSpeaker(); }
                }), "הפעל לפני הקראה")
            : null,
          status.phonikud
            ? h("button", {
                class: "tts-act tts-act-sec", type: "button",
                onclick: async () => { await bridge.removePhonikud(); releaseProSpeaker(); renderPanel(); }
              }, "הסר")
            : h("button", {
                class: "tts-act tts-act-sec", type: "button",
                onclick: async () => {
                  const prog = h("progress", { class: "tts-prog", max: "100", value: "0" });
                  const lbl = h("span", { class: "tts-msg" }, "מוריד ניקוד משופר…");
                  setNote([lbl, prog]);
                  try {
                    await bridge.installPhonikud((done, total) => {
                      const pct = total ? Math.round((done / total) * 100) : 0;
                      prog.value = pct;
                      lbl.textContent = `מוריד ניקוד משופר… ${pct}% (${bridge.formatMB(done)} / ${bridge.formatMB(total)})`;
                    });
                    bridge.setProPhonikudPrepass(true);
                    setNote("הניקוד המשופר הותקן.");
                    releaseProSpeaker();
                  } catch (e) {
                    setNote("הורדת הניקוד המשופר נכשלה: " + (e?.message || ""));
                  }
                  renderPanel();
                }
              }, `התקן (${phMb})`))));
    }

    // COI acceleration toggle on Chromium
    if (bridge.isChromium()) {
      rows.push(h("div", { class: "tts-panel-row" },
        h("span", { class: "tts-msg" }, isCoi || window.crossOriginIsolated ? "האצת ריבוי תהליכונים (COI) פעילה" : "האצת ריבוי תהליכונים (COI) כבויה"),
        h("span", { class: "tts-acts" },
          isCoi || window.crossOriginIsolated
            ? h("button", { class: "tts-act tts-act-sec", type: "button", onclick: () => bridge.disableCOI() }, "כבה COI")
            : h("button", { class: "tts-act tts-act-sec", type: "button", onclick: () => bridge.enableCOI() }, "הפעל COI"))));
    }

    rows.push(h("div", { class: "tts-panel-row tts-panel-foot" },
      h("a", { href: bridge.LICENSE_URL, target: "_blank", rel: "noopener" }, "רישיון BlueV3 (OpenRAIL-M)")));

    ui.panel.replaceChildren(...rows);
  }

  async function playPro(from) {
    const my = ++st.gen;
    if (webSupported) SS.cancel();
    st.blocks = collect(st.art);
    if (!st.blocks.length) { stop(); return; }
    const target = from ?? (st.i < st.blocks.length && st.paused ? st.i : startIndex());
    st.i = clamp(target, 0, st.blocks.length - 1);

    // Resume existing paused ProSpeaker seamlessly if same article & options
    if (from == null && st.paused && st.proSpeaker && st.proArt === st.art && st.proEmph === st.emph) {
      st.paused = false;
      st.playing = true;
      setNote(null);
      refresh();
      st.proSpeaker.play();
      if (st.liveId && st.hl) st.liveBridge?.showLiveChunk(st.liveId, st.blocks[st.i]);
      return;
    }

    const bridge = await loadBridge();
    if (my !== st.gen || !st.open) return;
    if (bridge) st.liveBridge = bridge;
    if (!bridge) {
      if (webSupported) { st.engine = "web"; playWeb(st.i); }
      else setNote("מנוע ההקראה אינו זמין בדפדפן הזה.");
      return;
    }
    const ready = await bridge.proReady();
    if (my !== st.gen || !st.open) return;
    if (!ready.ok) {
      st.playing = false;
      st.paused = false;
      refresh();
      showProSetupBanner(ready.reason, bridge);
      return;
    }

    releaseProSpeaker();
    clearLive();
    st.paused = false;
    st.playing = true;
    setNote("מכין הקראה…");
    refresh();

    try {
      const speaker = await bridge.createProSpeaker(
        st.blocks,
        cleanPro,
        { rate: st.rate, proVoice: st.proVoice, emph: st.emph, title: document.title, liveHighlight: true },
        {
          onSegment: (si, frac, q) => {
            if (my !== st.gen || !st.open) return;
            setNote(null);
            mark(si, liveChunk(null, q, si));
          },
          onState: (s) => {
            if (my !== st.gen || !st.open) return;
            st.playing = s === "playing";
            st.paused = s === "paused";
            refresh();
          },
          onEnd: () => {
            if (my !== st.gen || !st.open) return;
            st.playing = false;
            st.paused = false;
            st.art?.querySelectorAll(".tts-cur").forEach(n => n.classList.remove("tts-cur"));
            clearLive();
            refresh();
          },
          onError: (code) => {
            if (my !== st.gen || !st.open) return;
            st.playing = false;
            st.paused = false;
            clearLive();
            refresh();
            setNote(bridge.ERR_HE[code] || `ההקראה נעצרה (${code}).`);
          },
          onNotice: (msg) => {
            if (my !== st.gen || !st.open) return;
            setNote(msg);
          },
        }
      );
      if (my !== st.gen || !st.open) { speaker.stop(true); return; }
      st.proSpeaker = speaker;
      st.proArt = st.art;
      st.proEmph = st.emph;
      speaker.startAt(st.i);
    } catch (err) {
      if (my !== st.gen || !st.open) return;
      st.playing = false;
      st.paused = false;
      refresh();
      showProSetupBanner(err?.code || "load-failed", bridge);
    }
  }

  function playWeb(from) {
    if (!webSupported) return;
    releaseProSpeaker();
    clearLive();
    SS.cancel(); st.gen++;
    st.blocks = collect(st.art);
    st.i = from ?? (st.i < st.blocks.length && st.paused ? st.i : startIndex());
    st.paused = false; st.playing = true; refresh(); speakBlockWeb();
  }

  function play(from) {
    if (!supported) return;
    if (st.engine === "pro" && proBrowserSupported) playPro(from);
    else playWeb(from);
  }
  function pause() {
    if (st.proSpeaker && st.engine === "pro") {
      st.proSpeaker.pause();
      st.playing = false; st.paused = true; refresh();
      return;
    }
    if (webSupported) SS.cancel();
    st.gen++; st.playing = false; st.paused = true; refresh();
  }
  function stop() {
    st.installAbort?.abort(); st.installAbort = null; st.installing = false;
    releaseProSpeaker();
    if (webSupported) SS.cancel();
    st.gen++; st.playing = false; st.paused = false;
    st.art?.querySelectorAll(".tts-cur").forEach(n => n.classList.remove("tts-cur"));
    clearLive();
    setNote(null);
    refresh();
  }
  function skip(d) {
    if (!st.blocks.length && st.art) st.blocks = collect(st.art);
    if (!st.blocks.length) return;
    if (st.proSpeaker && st.engine === "pro") {
      st.proSpeaker.skip(d);
      return;
    }
    st.i = clamp(st.i + d, 0, st.blocks.length - 1);
    play(st.i);
  }

  function syncSelectValue() {
    if (!ui.sel) return;
    const want = st.engine === "pro" ? ("pro:" + st.proVoice) : ("web:" + st.voice);
    if ([...ui.sel.options].some(o => o.value === want)) ui.sel.value = want;
  }

  function buildBar(compact) {
    ui.pp = h("button", { class: "tts-b", type: "button", onclick: () => st.playing ? pause() : play() }, "▶");
    ui.pos = h("span", { class: "tts-pos" });
    ui.rate = h("input", {
      type: "range", min: "0.7", max: "1.5", step: "0.05", value: String(clamp(st.rate, 0.7, 1.5)), "aria-label": "מהירות",
      oninput: e => {
        st.rate = +e.target.value;
        lsSet("chv-tts-rate", st.rate);
        ui.rl.textContent = st.rate.toFixed(2) + "×";
        if (st.proSpeaker && st.engine === "pro") st.proSpeaker.setRate(st.rate);
      }
    });
    ui.rl = h("span", { class: "tts-pos" }, clamp(st.rate, 0.7, 1.5).toFixed(2) + "×");
    ui.sel = h("select", {
      "aria-label": "קול",
      onchange: e => {
        const val = e.target.value || "";
        if (val.startsWith("pro:")) {
          st.engine = "pro";
          st.proVoice = val.slice(4);
          lsSet("chv-tts-engine", "pro");
          lsSet("pro-voice", st.proVoice);
          loadBridge().then(b => b?.setProVoicePref?.(st.proVoice));
          if (st.proSpeaker) st.proSpeaker.setVoice(st.proVoice);
          else if (st.playing) play(st.i);
        } else if (val.startsWith("web:")) {
          st.engine = "web";
          st.voice = val.slice(4);
          lsSet("chv-tts-engine", "web");
          lsSet("chv-tts-voice", st.voice);
          releaseProSpeaker();
          clearLive();
          if (st.playing) play(st.i);
        }
      }
    });
    const fill = () => {
      ui.sel.replaceChildren();
      if (proBrowserSupported) {
        const proGrp = h("optgroup", { label: "מנוע ההקראה החדש (pro-tts)" },
          PRO_VOICES_FALLBACK.map(v => h("option", {
            value: "pro:" + v.id,
            selected: (st.engine === "pro" && st.proVoice === v.id) || null
          }, `${v.name} (${v.gender === "male" ? "גבר" : "אישה"})`)));
        ui.sel.append(proGrp);
      }
      if (webSupported) {
        const all = SS.getVoices(), he = all.filter(v => /^he|^iw/i.test(v.lang));
        if (he.length) {
          ui.sel.append(h("optgroup", { label: "קול דפדפן (גיבוי)" },
            he.map(v => h("option", {
              value: "web:" + v.voiceURI,
              selected: (st.engine === "web" && st.voice === v.voiceURI) || null
            }, v.name))));
        } else if (!proBrowserSupported) {
          ui.sel.append(h("option", { value: "web:" }, "קול דפדפן"));
        }
      }
      syncSelectValue();
    };
    ui.note = h("div", { class: "tts-note", hidden: true });
    ui.panel = h("div", { class: "tts-panel", hidden: true });
    ui.cfg = proBrowserSupported ? h("button", {
      class: "tts-b tts-cfg", type: "button", "aria-label": "הגדרות מנוע הקראה", "aria-expanded": "false",
      onclick: () => {
        st.panelOpen = !st.panelOpen;
        ui.panel.hidden = !st.panelOpen;
        ui.cfg.setAttribute("aria-expanded", st.panelOpen ? "true" : "false");
        if (st.panelOpen) renderPanel();
      }
    }, "⚙") : null;
    ui.em = h("label", { class: "tts-em" }, h("input", {
      type: "checkbox", checked: st.emph || null,
      onchange: e => {
        st.emph = e.target.checked;
        lsSet("chv-tts-emph", st.emph ? "1" : "0");
        releaseProSpeaker();
        if (st.playing) play(st.i);
      }
    }), "הטעמה (פתיחת קיצורים והפסקות)");
    const bar = h("div", { class: "tts no-print", role: "region", "aria-label": "הקראה קולית" },
      h("div", { class: "tts-row" },
        h("button", { class: "tts-b", type: "button", "aria-label": "פסקה קודמת", onclick: () => skip(-1) }, "⏮"), ui.pp,
        h("button", { class: "tts-b", type: "button", "aria-label": "פסקה הבאה", onclick: () => skip(1) }, "⏭"),
        h("button", { class: "tts-b", type: "button", "aria-label": "עצור", onclick: stop }, "⏹"),
        ui.pos, h("span", { class: "tts-sp" }), ui.rate, ui.rl, ui.cfg,
        h("button", { class: "tts-b", type: "button", "aria-label": "סגור", onclick: close }, "✕")),
      h("div", { class: "tts-row tts-row2" }, ui.sel, ui.em,
        // תצוגה צרה (מובייל): הדגשת הפסקה הנקראת וגלילה אחריה — ברירת המחדל זהה להתנהגות הקיימת (שתיהן פעילות).
        compact ? h("label", { class: "tts-em" }, h("input", { type: "checkbox", checked: st.hl || null, onchange: e => { st.hl = e.target.checked; lsSet("chv-tts-hl", st.hl ? "1" : "0"); if (!st.hl) { st.art?.querySelectorAll(".tts-cur").forEach(n => n.classList.remove("tts-cur")); st.liveBridge?.clearLiveChunks(); } else if (st.liveId && st.engine === "pro") st.liveBridge?.showLiveChunk(st.liveId, st.blocks[st.i]); else if (st.playing) mark(st.i); } }), "הדגשת הפסקה") : null,
        compact ? h("label", { class: "tts-em" }, h("input", { type: "checkbox", checked: st.follow || null, onchange: e => { st.follow = e.target.checked; lsSet("chv-tts-follow", st.follow ? "1" : "0"); } }), "גלילה אוטומטית") : null),
      ui.note, ui.panel);
    if (compact) bar.classList.add("tts-compact");
    fill();
    if (webSupported) { SS.addEventListener?.("voiceschanged", fill); setTimeout(fill, 400); }
    return bar;
  }
  function open(art, opts) {
    if (!supported) return;
    const o = opts || {}, compact = !!o.host;
    st.art = art; st.host = o.host || null; st.onClose = typeof o.onClose === "function" ? o.onClose : null;
    st.panelOpen = false;
    if (!st.bar || st.compact !== compact) { st.bar = buildBar(compact); st.compact = compact; }
    if (ui.panel) { ui.panel.hidden = true; ui.cfg?.setAttribute("aria-expanded", "false"); }
    (st.host || document.body).append(st.bar); st.open = true; st.blocks = collect(art); st.i = 0; refresh();
  }
  function close() { stop(); st.bar?.remove(); const cb = st.onClose; st.open = false; st.art = null; st.host = null; st.onClose = null; if (cb) cb(); }
  function button(art) {
    if (!supported) return null;
    return h("button", { class: "linkbtn no-print tts-open", type: "button", onclick: () => { if (st.open && st.art === art) { close(); } else { close(); open(art); play(); } } }, icon("i-speaker"), "הקראה");
  }
  /** פתיחה בתוך מארח נתון (נגן מקוצר מתחת לסרגל העליון בתצוגה הצרה); בלי מארח — כמו הכפתור הרגיל. */
  function openIn(art, opts) { if (!supported || !art) return false; close(); open(art, opts); play(); return true; }
  return { button, close, stop, openIn, supported, isOpen: () => st.open, isPlaying: () => st.playing };
})();

/* חברותא · מצב ״קשרים״ (לוח קשרים בסגנון ספריא) ולוח החקר שבתוך ביאור */

const GAB = ["בעש״ט", "אדה״ז", "אמצעי", "צ״צ", "מהר״ש", "רש״ב", "ריי״צ", "הרבי"];

/** קשתות מיניאטוריות: הפריט הנבחר וקרוביו על ציר הדורות (הדור הראשון מימין) */
function arcMini(n, onpick) {
  const W = 320, H = 104, pad = 12, base = 66, slot = (W - 2 * pad) / 8;
  const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "arcmini", role: "img", "aria-label": "קשתות בין הפריט לפריטים הקרובים אליו, לפי דורות" });
  const sx = g => W - pad - (g < 0 ? 7.5 : g + .5) * slot;
  for (let g = 0; g < 8; g++) {
    sv("line", { x1: sx(g) + slot / 2, x2: sx(g) + slot / 2, y1: base - 4, y2: base + 4, class: "ax" }, svg);
    const t = sv("text", { x: sx(g), y: base + 20, "text-anchor": "middle", class: g === n.g ? "on" : "" }, svg); t.textContent = GAB[g];
  }
  sv("line", { x1: pad, x2: W - pad, y1: base, y2: base, class: "axis" }, svg);
  const rel = new Map();
  for (const e of (S.edgesOut.get(n.id) || [])) rel.set(e[1], e[2]);
  for (const e of (S.edgesIn.get(n.id) || [])) if (!rel.has(e[0])) rel.set(e[0], e[2]);
  const near = neighborsOf(n).filter(o => !rel.has(o.id));
  const pos = new Map(); const placed = {};
  const put = (o, strong) => {
    const k = o.g; const i = (placed[k] = (placed[k] || 0) + 1) - 1; const per = 5;
    const off = ((i % per) - (per - 1) / 2) * (slot / per * .9);
    const x = sx(o.g) + off; pos.set(o.id, { x, o, strong }); return x;
  };
  put(n, true);
  [...rel.keys()].map(getNode).filter(Boolean).slice(0, 14).forEach(o => put(o, true));
  near.sort((a, b) => Math.abs(a.g - n.g) - Math.abs(b.g - n.g)).slice(0, 10).forEach(o => put(o, false));
  const a = pos.get(n.id);
  for (const [id, p] of pos) {
    if (id === n.id) continue;
    const dx = Math.abs(p.x - a.x); const lift = Math.min(46, 8 + dx * .22);
    const k = rel.get(id);
    sv("path", { d: `M${a.x},${base} C${a.x},${base - lift * 1.3} ${p.x},${base - lift * 1.3} ${p.x},${base}`, class: "arc" + (p.strong ? " strong k" + (k ?? 0) : ""), fill: "none" }, svg);
  }
  for (const [id, p] of pos) {
    const g = sv("g", { class: "adot" + (id === n.id ? " me" : "") + (p.strong ? "" : " weak"), transform: `translate(${p.x},${base})`, tabindex: id === n.id ? "-1" : "0", role: "button", "aria-label": nodeTitle(p.o, 60) }, svg);
    sv("circle", { r: id === n.id ? 5.2 : 3.4, fill: gcol(p.o.g) }, g);
    const tt = sv("title", null, g); tt.textContent = `${nodeTitle(p.o, 60)} · ${p.o.rb}`;
    if (id !== n.id && onpick) { g.addEventListener("click", () => onpick(id)); g.addEventListener("keydown", e => { if (e.key === "Enter") onpick(id); }); }
  }
  return svg;
}

function occurrenceRows(n, onpick) {
  const ul = h("ul", { class: "occ" });
  const els = RD.art ? $$(`[data-n="${CSS.escape(n.id)}"]`, RD.art) : [];
  const main = els.filter(e => !els.some(o => o !== e && o.contains(e)));
  main.slice(0, 12).forEach((el, i) => {
    const blk = el.closest("p,li,blockquote,tr") || el;
    const sec = el.closest("section.part");
    ul.append(h("li", null, h("button", { class: "occ-i", onclick: () => { const tr = el.closest("tr"); tr?.classList.add("open"); scrollToEl(el, true); markSelEl(el); } },
      h("small", null, sec ? partTitle(RD.data, sec.dataset.part) : ""), h("span", null, trunc((el.textContent || blk.textContent || "").replace(/\s+/g, " "), 110)))));
  });
  if (main.length > 12) ul.append(h("li", { class: "note" }, `ועוד ${main.length - 12} מקומות`));
  return { ul, count: main.length };
}

const Conn = {
  host: null, cur: null, hist: [], filter: "all",
  render(host) { this.host = host; this.draw(); },
  show(sel, o = {}) {
    if (!o.quiet && this.cur && JSON.stringify(this.cur) !== JSON.stringify(sel)) this.hist.push(this.cur);
    if (this.hist.length > 30) this.hist.shift();
    this.cur = sel;
    if (!this.host?.isConnected) return;
    this.draw();
  },
  back() { const p = this.hist.pop(); if (p) { this.cur = p; this.draw(); if (p.node) { S.selNode = p.node; markNode(p.node); } } },
  draw() {
    const host = this.host; if (!host) return;
    const sel = this.cur;
    const head = h("header", { class: "conn-h" }, h("h2", null, "קשרים"),
      this.hist.length ? h("button", { class: "linkbtn", onclick: () => this.back() }, icon("i-back"), "חזרה") : null);
    const body = h("div", { class: "conn-b" });
    host.replaceChildren(h("div", { class: "conn" }, head, body));
    if (!sel) { body.append(h("div", { class: "empty-aside" }, h("b", null, "בחרו קטע"), h("p", null, "לחיצה על פסקה, על ציטוט, על שורה בטבלה או על פריט מקור פותחת כאן את הקשרים שלהם: איפה עוד נאמר, מי ביאר את אותו מקור, ומה אמרו הדורות הסמוכים."), h("p", { class: "hint" }, "קיצור: מקש 1 חוזר לקריאה בלי לוח."))); return; }
    if (sel.para) {
      const el = RD.art.querySelector("#" + CSS.escape(sel.para));
      const ids = [...new Set($$("[data-n]", el || document.createElement("p")).map(e => e.dataset.n))].filter(getNode);
      const sec = el?.closest("section.part");
      body.append(h("div", { class: "para-h" }, h("small", null, sec ? partTitle(RD.data, sec.dataset.part) : "פסקה"), h("p", { class: "para-q" }, trunc(el?.textContent || "", 150)),
        h("button", { class: "linkbtn", onclick: () => copyText(absUrl(mkHash(["biur", RD.meta.id, sec?.dataset.part || ""].filter(Boolean), { a: sel.para }))) }, icon("i-link"), "העתק קישור לפסקה")));
      body.append(h("h3", { class: "conn-sec" }, ids.length ? `${ids.length} פריטי מקור בפסקה` : "אין בפסקה זו הפניות למקורות"));
      const ul = h("div", { class: "rows" }); ids.forEach(i => ul.append(itemRow(getNode(i), { onclick: () => this.show({ node: i }) }))); body.append(ul);
      return;
    }
    const n = sel.node ? getNode(sel.node) : null;
    if (sel.ex && RD.data.ex[sel.ex]) {
      const [page, pdf, url, , topic, text] = RD.data.ex[sel.ex];
      body.append(h("blockquote", { class: "ex-q" }, h("small", null, h("b", { dir: "ltr" }, sel.ex), " · ", [page ? "ע׳ " + page : "", topic].filter(Boolean).join(" · ")), h("p", null, text), url ? sourceLink(sourceFromSelection(sel), "הרחבת המקור", { class: "linkbtn" }) : null));
    }
    if (!n) { if (!sel.ex) body.append(h("p", { class: "note" }, "אין פריט מקור משויך.")); return; }
    this.nodeBody(body, n);
  },
  nodeBody(body, n, o = {}) {
    body.append(itemHead(n, { max: 110, noSub: !!o.compact }));
    const acts = h("div", { class: "acts tight" });
    if (n.u) acts.append(sourceLink(sourceFromNode(n), "קריאה כאן", { class: "btn" }));
    acts.append(h("a", { class: "btn", href: mkHash(["item", n.id]) }, "עמוד הפריט"));
    body.append(acts);
    body.append(h("div", { class: "arcwrap" }, arcMini(n, id => this.show({ node: id })), h("small", null, "הקשתות מחברות את הפריט להפניות במפה ולפריטים שנוגעים באותם נושאים, לפי דורות (הדור הראשון מימין).")));
    // קבוצות
    const inDoc = R.view === "biur" && RD.art?.isConnected;
    const occ = inDoc ? occurrenceRows(n, null) : { ul: null, count: 0 };
    const exs = inDoc && RD.data ? Object.entries(RD.data.ex).filter(([, v]) => v[3] === n.id) : [];
    const rows = docsOfNode(n.id).map(r => [getDoc(r[0]), r[1]]).filter(r => r[0] && (!inDoc || r[0].id !== RD.meta?.id));
    const pri = d => d.kind === "verse" ? d.order : d.kind === "chain" ? 100 + d.seq : 200 + d.n;
    rows.sort((a, b) => pri(a[0]) - pri(b[0]));
    const nb = neighborsOf(n); const byG = {}; nb.forEach(o2 => (byG[o2.g] = byG[o2.g] || []).push(o2));
    const gk = Object.keys(byG).map(Number).sort((a, b) => Math.abs(a - n.g) - Math.abs(b - n.g) || a - b);
    const edges = (S.edgesOut.get(n.id) || []).length + (S.edgesIn.get(n.id) || []).length;
    const kinds = [["all", "הכול", null], ...(inDoc ? [["quote", "בטקסט", occ.count + exs.length]] : []), ["biur", "ביאורים", rows.length], ["gen", "דורות", nb.length], ["ref", "הפניות", edges]];
    const bar = h("div", { class: "fbar", role: "group", "aria-label": "סינון הקשרים לפי סוג" });
    const secs = [];
    const apply = f => { this.filter = f; if (f === "quote" && !inDoc) f = "all"; bar.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === f)); secs.forEach(s => s.hidden = !(f === "all" || s.dataset.k === f)); };
    for (const [k, l, c] of kinds) bar.append(h("button", { class: "fchip", "data-k": k, "aria-pressed": k === this.filter, onclick: () => apply(k) }, l, c != null ? h("small", null, c) : null));
    body.append(bar);
    const mkSec = (k, title, content) => { const s = h("section", { class: "conn-s", "data-k": k }, h("h3", { class: "conn-sec" }, title), content); secs.push(s); body.append(s); return s; };
    // בטקסט
    const q = h("div", null);
    if (occ.count) q.append(occ.ul); else q.append(h("p", { class: "note" }, "הפריט אינו מצוטט בביאור הזה."));
    for (const [id, v] of exs.slice(0, 6)) q.append(h("details", { class: "exd" }, h("summary", null, h("b", { dir: "ltr" }, id), " ", v[0] ? "ע׳ " + v[0] + " · " : "", trunc(v[5], 70)), h("p", null, v[5])));
    if (inDoc) mkSec("quote", "ציטוטים בביאור הזה", q);
    // ביאורים אחרים
    const bl = h("div", { class: "rows" });
    if (!rows.length) bl.append(h("p", { class: "note" }, "לא נמצא ביאור אחר שמנתח את המקור הזה."));
    for (const [doc, plist] of rows) {
      const tot = plist.reduce((s, p) => s + p[1], 0), pk = plist[0]?.[2][0];
      const sn = plist.flatMap(p => p[2]).find(p => p[3]);
      bl.append(h("button", { class: "bcard", onclick: () => jumpTo(doc.id, plist[0]?.[0] || "", pk ? pk[0] : "", n.id) },
        h("b", null, trunc(docShort(doc), 70)), h("small", null, (doc.kind === "verse" ? docWhere(doc) : "שרשרת") + (tot ? " · " + tot + " אזכורים" : " · משויך ליחידה") + (plist[0] ? " · " + partTitle(doc, plist[0][0]) : "")),
        sn ? h("q", null, trunc(sn[3], 130)) : null));
    }
    mkSec("biur", inDoc ? "ביאורים אחרים שדנים בו" : "הביאורים שדנים בו", bl);
    // דורות סמוכים
    const gb = h("div", { class: "gnb" });
    if (!nb.length) gb.append(h("p", { class: "note" }, "אין פריטים שכנים באותה יחידה או שרשרת."));
    for (const g of gk) {
      const list = byG[g].sort((a, b) => (a.y || 9999) - (b.y || 9999));
      const grp = h("div", { class: "gnb-g" }, h("h4", null, GS[g], h("small", null, g === n.g ? " · אותו דור" : g === n.g - 1 ? " · הדור הקודם" : g === n.g + 1 ? " · הדור הבא" : ""), h("small", { class: "cnt" }, list.length)));
      const more = list.slice(4);
      list.slice(0, 4).forEach(o2 => grp.append(itemRow(o2, { max: 56, onclick: () => this.show({ node: o2.id }) })));
      if (more.length) { const det = h("details", null, h("summary", null, `עוד ${more.length}`)); more.forEach(o2 => det.append(itemRow(o2, { max: 56, onclick: () => this.show({ node: o2.id }) }))); grp.append(det); }
      gb.append(grp);
    }
    mkSec("gen", "הדורות הסמוכים", gb);
    // הפניות במפה
    const rl = relatedList(n.id, id => this.show({ node: id }));
    mkSec("ref", "הפניות במפה", rl || h("p", { class: "note" }, "אין הפניות מסומנות בין פריט זה לפריטים אחרים."));
    apply(this.filter);
  },
};

/* ---------- מצב חקר בתוך ביאור ---------- */
const Dock = {
  host: null, tab: "lineage", sel: null, lin: null,
  render(host) { this.host = host; this.draw(); },
  select(sel, quiet) { this.sel = sel; if (sel?.node) { S.selNode = sel.node; markNode(sel.node); } if (this.host?.isConnected) this.draw(); },
  draw() {
    const host = this.host, d = RD.meta; if (!host || !d) return;
    const ids = (S.links.d[d.id] || []);
    const tabs = h("div", { class: "tabs", role: "tablist" });
    for (const [id, l] of [["lineage", "שלשלת"], ["items", "פריטים"], ["ctl", "בקרה"]]) tabs.append(h("button", { role: "tab", "aria-selected": id === this.tab, onclick: () => { this.tab = id; this.draw(); } }, l));
    const body = h("div", { class: "dock-b" });
    host.replaceChildren(h("div", { class: "dock" }, h("header", { class: "conn-h" }, h("h2", null, "חקר הביאור"), h("small", null, ids.length + " פריטים")), tabs, body));
    const n = this.sel?.node ? getNode(this.sel.node) : null;
    if (this.tab === "lineage") {
      if (!ids.length) { body.append(h("p", { class: "note" }, "לביאור זה לא שויכו פריטי מקור.")); return; }
      body.append(h("p", { class: "note" }, "הפריטים שבביאור לפי דורות. לחיצה על פריט מסמנת בטקסט את כל מקומותיו."));
      this.lin = Lineage.create(ids.map(getNode).filter(Boolean), { compact: true, sel: n?.id, onPick: id => { this.sel = { node: id }; S.selNode = id; markNode(id); const m = RD.matches[0]; if (m) { m.closest("tr")?.classList.add("open"); scrollToEl(m, true); } this.draw(); } });
      body.append(this.lin.el);
      this.lin.layout();
      if (n) { const box = h("div", { class: "dock-sel" }); body.append(box); Conn.nodeBody(box, n, { compact: true }); }
    } else if (this.tab === "items") {
      const list = h("div", { class: "rows" });
      ids.map(getNode).filter(Boolean).sort((a, b) => (a.g < 0 ? 9 : a.g) - (b.g < 0 ? 9 : b.g) || (a.y || 9999) - (b.y || 9999)).forEach(x => list.append(itemRow(x, { cls: x.id === n?.id ? "on" : "", onclick: () => { this.sel = { node: x.id }; S.selNode = x.id; markNode(x.id); const m = RD.matches[0]; if (m) scrollToEl(m, true); this.tab = "lineage"; this.draw(); } })));
      body.append(list);
    } else {
      const doc = RD.data, st = S.core.status.details[d.key];
      body.append(h("div", { class: "conn-sec" }, "מצב הבקרה"), h("div", null, stateChip(d)));
      if (st) body.append(h("div", { class: "prose small", html: proseHtml(st) }));
      else if (d.sl || S.docs.get(d.parent)?.sl) body.append(h("p", { class: "prose small" }, d.sl || S.docs.get(d.parent).sl));      // שורת המצב שבראש הביאור (פרשות שאינן בראשית)
      else body.append(h("p", { class: "note" }, "אין פירוט סטטוס נפרד ליחידה זו."));
      const open = doc.parts.find(p => p.id === "open" || /פתוח לבקרה|שאלות שנבדקו/.test(p.title));
      if (open) body.append(h("p", null, h("button", { class: "btn", onclick: () => { Aside.close(); gotoPart(d, open.id, true); } }, icon("i-flag"), "קפיצה אל ״שאלות שנבדקו״")));
      if (d.rounds?.length) { body.append(h("h3", { class: "conn-sec" }, "סבבים")); d.rounds.forEach((r, i) => body.append(h("p", { class: "round" }, h("b", null, (i + 1) + ". "), r))); }
    }
  },
};


/* חברותא · מצב ״חקר״: שלשלת דורות, מטריצת פסוק × דורות, מפה משנית, מקורות וסטטוס */

/* ---------- עמודת פריט (לחקר ולמקורות) ---------- */
const Side = {
  el: null,
  mount(host) { this.el = h("aside", { class: "side", "aria-label": "כרטיס פריט", hidden: "" }); host.append(this.el); return this.el; },
  show(id) {
    const n = getNode(id); if (!this.el || !n) return;
    S.selNode = id;
    const body = h("div", { class: "side-b" });
    this.el.replaceChildren(h("header", { class: "conn-h" }, h("h2", null, "פריט"), h("button", { class: "icon-btn", "aria-label": "סגירה", onclick: () => this.close() }, icon("i-x"))), body);
    Conn.nodeBody(body, n);
    body.append(h("div", { class: "acts" }, h("button", { class: "btn primary", onclick: () => openInBiur(id) }, icon("i-book"), "פתח בביאור"), h("button", { class: "btn", onclick: () => copyText(absUrl(mkHash(["item", id]))) }, icon("i-link"), "העתק קישור")));
    this.el.hidden = false; this.el.parentElement?.classList.add("has-side"); document.body.classList.add("sheet-open");
    this.el.scrollTop = 0;
  },
  close() { if (!this.el) return; this.el.hidden = true; this.el.parentElement?.classList.remove("has-side"); document.body.classList.remove("sheet-open"); for (const f of SelListeners) f(null, {}); },
};

/* ---------- שלשלת דורות ---------- */
const Lineage = {
  create(nodes, o = {}) {
    const st = { nodes, sel: o.sel || null, lines: !!o.lines, dense: !!o.dense || !!o.compact };
    const el = h("div", { class: "lin" + (o.compact ? " compact" : "") });
    const svg = sv("svg", { class: "lin-lines", "aria-hidden": "true" });
    const rows = h("div", { class: "lin-rows" });
    el.append(rows, svg);
    const chips = new Map();
    function build() {
      rows.replaceChildren(); chips.clear();
      const gens = [...new Set(st.nodes.map(n => n.g))].sort((a, b) => (a < 0 ? 99 : a) - (b < 0 ? 99 : b));
      let ord = 0;
      for (const g of gens) {
        const ns = st.nodes.filter(n => n.g === g);
        const row = h("section", { class: "lin-row", "data-g": g },
          h("header", { class: "lin-lab" }, g >= 0 ? h("i", { class: "ord" }, gem(++ord).replace(/[׳״]/g, "")) : h("i", { class: "ord" }, "?"), h("b", null, o.compact ? GS[g] : (S.core.gens[g] || "מחבר לא זוהה")), h("small", null, ns.length + " פריטים")));
        const body = h("div", { class: "lin-body" });
        const byRb = new Map(); ns.forEach(n => { const k = n.rb || "—"; if (!byRb.has(k)) byRb.set(k, []); byRb.get(k).push(n); });
        for (const [rb, list] of [...byRb].sort((a, b) => b[1].length - a[1].length)) {
          list.sort((a, b) => (a.y || 9999) - (b.y || 9999) || a.id.localeCompare(b.id));
          const grp = h("div", { class: "lin-grp" });
          if (byRb.size > 1 || !o.compact) grp.append(h("h4", null, rb === "—" ? "מחבר לא זוהה" : rb, h("small", null, list.length)));
          const cw = h("div", { class: "lin-chips" });
          for (const n of list) {
            const b = h("button", { class: "lchip" + (st.dense ? " dn" : ""), "data-id": n.id, "aria-pressed": n.id === st.sel, title: `${nodeTitle(n, 90)}\n${n.rb}${nodeYearLabel(n) ? " · " + nodeYearLabel(n) : ""} · ${CAT[n.cat].short}`, onclick: () => pick(n.id) });
            b.append(glyphSvg(n, st.dense ? 18 : 16));
            if (!st.dense) b.append(h("span", { class: "lt" }, trunc(cleanT(n.t), 30)), n.ys || n.yw || n.yp ? h("small", null, nodeYearLabel(n)) : null);
            chips.set(n.id, b); cw.append(b);
          }
          grp.append(cw); body.append(grp);
        }
        row.append(body); rows.append(row);
      }
    }
    function pick(id) { api.setSel(id); o.onPick?.(id); }
    function drawLines() {
      svg.replaceChildren();
      const R0 = el.getBoundingClientRect();
      svg.setAttribute("width", R0.width); svg.setAttribute("height", R0.height); svg.setAttribute("viewBox", `0 0 ${R0.width} ${R0.height}`);
      const edges = [];
      if (st.sel) { for (const e of (S.edgesOut.get(st.sel) || [])) edges.push([e, true]); for (const e of (S.edgesIn.get(st.sel) || [])) edges.push([e, true]); }
      if (st.lines) for (const e of S.core.edges) if (chips.has(e[0]) && chips.has(e[1])) edges.push([e, false]);
      const seen = new Set();
      for (const [e, hot] of edges) {
        const a = chips.get(e[0]), b = chips.get(e[1]); if (!a || !b) continue;
        const k = e[0] + ">" + e[1]; if (seen.has(k)) continue; seen.add(k);
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const ax = ra.left + ra.width / 2 - R0.left, ay = ra.top + ra.height / 2 - R0.top, bx = rb.left + rb.width / 2 - R0.left, by = rb.top + rb.height / 2 - R0.top;
        const dy = by - ay;
        const d = Math.abs(dy) < 8 ? `M${ax},${ay - 8} Q${(ax + bx) / 2},${ay - 8 - Math.min(40, Math.abs(ax - bx) * .25)} ${bx},${by - 8}`
          : `M${ax},${ay + Math.sign(dy) * 8} C${ax},${ay + dy * .55} ${bx},${by - dy * .55} ${bx},${by - Math.sign(dy) * 8}`;
        sv("path", { d, class: "ln k" + e[2] + (hot ? " hot" : "") }, svg);
        if (hot) { const oid = e[0] === st.sel ? e[1] : e[0]; chips.get(oid)?.classList.add("rel"); }
      }
    }
    const api = {
      el, st,
      setSel(id) { chips.forEach(c => { c.classList.remove("rel"); c.setAttribute("aria-pressed", "false"); }); st.sel = id; chips.get(id)?.setAttribute("aria-pressed", "true"); drawLines(); },
      setNodes(ns) { st.nodes = ns; build(); this.layout(); },
      setOpts(p) { Object.assign(st, p); build(); this.layout(); },
      layout() { requestAnimationFrame(() => { drawLines(); if (st.sel) chips.get(st.sel)?.setAttribute("aria-pressed", "true"); }); },
      reveal(id) { chips.get(id)?.scrollIntoView({ block: "center", behavior: "smooth" }); },
    };
    build();
    if (window.ResizeObserver) { let w = 0; new ResizeObserver(() => { const nw = el.clientWidth; if (nw && Math.abs(nw - w) > 6) { w = nw; drawLines(); } }).observe(el); }
    return api;
  },
};

/* ---------- סינון נפוץ ---------- */
function wsFilterBar(f, onchange, o = {}) {
  const bar = h("div", { class: "ws-filters", role: "group", "aria-label": "סינון" });
  const sel = (label, key, opts) => h("label", null, h("span", null, label), h("select", { onchange: e => { f[key] = e.target.value; onchange(); } }, ...opts.map(([v, l]) => h("option", { value: v, selected: f[key] === v }, l))));
  bar.append(sel("ביאור", "doc", [["", "כל הביאורים"], ...S.verseDocs.map(d => ["u:" + d.key, `${d.verses === "כללי" ? "כללי" : d.verses} · ${trunc(d.title, 36)}`]), ...S.chainDocs.map(d => ["c:" + d.key, "שרשרת · " + trunc(d.title, 36)])]),
    sel("סוג", "ty", [["", "הכול"], ...TYPES.map(t => [t, t])]),
    sel("מצב כיסוי", "st", [["", "הכול"], ...CATS.map(c => [c, CAT[c].short])]));
  if (o.extra) bar.append(...o.extra);
  return bar;
}
const wsPass = f => n => {
  if (f.doc) { const [k, key] = [f.doc[0], f.doc.slice(2)]; if (!(k === "u" ? n.un : n.ch).includes(key)) return false; }
  if (f.ty && n.ty !== f.ty && !(f.ty === "הגהות ורשימות" && n.ty === "אחר")) return false;
  if (f.st && n.cat !== f.st) return false;
  if (f.q) { const hay = norm([n.t, n.ti, n.rb, n.col, n.bk].join(" ")); if (!norm(f.q).split(" ").every(w => hay.includes(w))) return false; }
  return true;
};

/* ---------- מטריצה ---------- */
function matrixView(host, f) {
  const mode = f.mx || "units";
  const docs = mode === "chains" ? S.chainDocs : S.verseDocs.filter(d => d.range).concat(S.verseDocs.filter(d => !d.range));
  const nodes = S.pnodes.filter(wsPass({ ...f, doc: "" }));
  const key = d => d.key;
  const cell = {}; let max = 1;
  for (const d of docs) for (const g of GEN_IDS) { const ms = nodes.filter(n => n.g === g && (mode === "chains" ? n.ch : n.un).includes(key(d))); cell[d.id + "|" + g] = ms; max = Math.max(max, ms.length); }
  const seg = h("div", { class: "seg", role: "group", "aria-label": "שורות המטריצה" });
  for (const [v, l] of [["units", "יחידות פסוק"], ["chains", "שרשראות מאמרים"]]) if (v !== "units" || S.verseDocs.length) seg.append(h("button", { "aria-pressed": mode === v, onclick: () => { f.mx = v; host.replaceChildren(); matrixView(host, f); } }, l));
  const wrap = h("div", { class: "mx-wrap", tabindex: 0, role: "region", "aria-label": "מטריצת פסוק × דורות (גלילה לצדדים)" });
  const tbl = h("table", { class: "mx" });
  const head = h("tr", null, h("th", { scope: "col", class: "mx-c0" }, mode === "chains" ? "שרשרת" : "פסוקים וביאור"));
  GEN_IDS.forEach((g, i) => head.append(h("th", { scope: "col" }, h("b", null, GS[g]), h("small", null, "דור " + gem(i + 1).replace(/[׳״]/g, "")))));
  head.append(h("th", { scope: "col" }, h("b", null, "סה״כ")));
  tbl.append(h("thead", null, head));
  const tb = h("tbody"); let last = null;
  const detail = h("section", { class: "mx-detail", "aria-live": "polite", hidden: "" });
  for (const d of docs) {
    const grpLab = mode === "units" ? (d.range ? "פרק " + gem(d.range[0]).replace(/[׳״]/g, "") : "נושאים כלליים") : "";
    if (grpLab && grpLab !== last) { tb.append(h("tr", { class: "mx-grp" }, h("th", { colspan: 10 }, grpLab))); last = grpLab; }
    const tr = h("tr", null, h("th", { scope: "row", class: "mx-r" }, h("a", { href: mkHash(["biur", d.id]) }, trunc(d.title, 52)), h("small", null, mode === "chains" ? d.anchor : docWhere(d))));
    let tot = 0;
    for (const g of GEN_IDS) {
      const ms = cell[d.id + "|" + g]; tot += ms.length;
      const cov = ms.filter(n => n.cat === "covered").length;
      const td = h("td", null);
      if (ms.length) {
        td.append(h("button", { class: "mx-cell", style: { "--p": Math.round(6 + 44 * ms.length / max) + "%" }, title: `${GS[g]} · ${trunc(d.title, 40)}: ${ms.length} פריטים, ${cov} מכוסים`, "aria-label": `${GS[g]}, ${trunc(d.title, 40)}: ${ms.length} פריטים`,
          onclick: e => { tbl.querySelectorAll(".mx-cell.on").forEach(x => x.classList.remove("on")); e.currentTarget.classList.add("on"); showDetail(d, g, ms); } }, h("b", null, ms.length), h("i", { class: "covbar" }, h("u", { style: { width: (cov / ms.length * 100) + "%" } }))));
      } else td.append(h("span", { class: "mx-empty", "aria-label": "אין פריטים" }, "·"));
      tr.append(td);
    }
    tr.append(h("td", { class: "mx-tot" }, tot || "·")); tb.append(tr);
  }
  tbl.append(tb); wrap.append(tbl);
  function showDetail(d, g, ms) {
    detail.hidden = false;
    detail.replaceChildren(h("header", null, h("h3", null, `${GS[g]} · ${trunc(d.title, 60)}`), h("small", null, `${mode === "chains" ? d.anchor : docWhere(d)} · ${ms.length} פריטים`), h("a", { class: "linkbtn", href: mkHash(["biur", d.id]) }, "פתח את הביאור")),
      h("div", { class: "rows cols" }, ...ms.sort((a, b) => (a.y || 9999) - (b.y || 9999)).map(n => itemRow(n, { max: 70, tail: catChip(n), onclick: () => Side.show(n.id) }))));
    detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  host.append(h("div", { class: "mx-bar" }, S.verseDocs.length ? seg : null, h("p", { class: "note" }, "כל תא מספר את הפריטים של הדור באותה יחידה. עוצמת הגוון = כמות; הפס הדק = כמה מהם מכוסים במלואם. לחיצה על תא פותחת את הרשימה.")), wrap, detail);
}

/* ---------- מפה (משנית) ---------- */
function mapView(host, f, o) {
  const gens = new Set(GEN_IDS.concat([-1]));
  const bar = h("div", { class: "ws-filters" });
  const gb = h("div", { class: "fbar" });
  for (const g of GEN_IDS) gb.append(h("button", { class: "fchip", "aria-pressed": true, onclick: e => { gens.has(g) ? gens.delete(g) : gens.add(g); e.currentTarget.setAttribute("aria-pressed", gens.has(g)); refresh(); } }, h("i", { class: "dot", style: { "--gc": gcol(g) } }), GS[g]));
  let edges = false;
  const eb = h("button", { class: "fchip", "aria-pressed": false, onclick: e => { edges = !edges; e.currentTarget.setAttribute("aria-pressed", edges); inst.drawEdges(); } }, "הצג קשרים");
  bar.append(gb, eb);
  const scroller = h("div", { class: "mapscroll", tabindex: 0, "aria-label": "המפה: חצים לתנועה בין פריטים, Enter לפתיחת כרטיס" });
  const legend = h("div", { class: "legend", "aria-label": "מקרא" }, h("span", null, "צורה:"));
  const mk = (ty, cat) => { const s = sv("svg", { viewBox: "-11 -11 22 22", width: 16, height: 16 }); drawMark(s, { id: "", ty, cat, g: 4 }, 7).querySelector(".halo")?.remove(); return s; };
  legend.append(h("span", null, mk("מאמר", "covered"), "מאמר"), h("span", null, mk("הנחה", "covered"), "הנחה"), h("span", null, mk("שיחה", "covered"), "שיחה"), h("span", null, mk("מכתב", "covered"), "מכתב והגהות"),
    h("span", { class: "sp" }, "כיסוי:"), h("span", null, mk("מאמר", "covered"), "מלא"), h("span", null, mk("מאמר", "mentioned"), "הוזכר בלבד"), h("span", null, mk("מאמר", "excluded"), "הושמט"), h("span", null, "גוון כהה יותר = דור מאוחר יותר; השורות מסומנות בשם הדור."));
  host.append(h("p", { class: "note" }, "מבט כולל משני: כל פריט במקומו לפי שנת האמירה. הקריאה והחקר העיקריים נעשים בשלשלת ובמטריצה."), bar, scroller, legend);
  const pass = filterPass(f);
  const inst = new MapInst(scroller, { nodes: S.pnodes, passes: n => pass(n) && gens.has(n.g), edges: () => edges, onSelect: id => { selectNode(id, { open: true }); Side.show(id); } });
  function filterPass(f) { const p = wsPass(f); return n => p(n); }
  function refresh() { inst.pass = n => pass(n) && gens.has(n.g); inst.refresh(); }
  SelListeners.add(o.listener = (id, oo) => { if (!scroller.isConnected) SelListeners.delete(o.listener); });
  o.inst = inst;
}

/* ---------- סביבת העבודה ---------- */
const Workspace = {
  tabs: [["lineage", "שלשלת דורות"], ["matrix", "פסוק × דורות"], ["books", "הביאורים"], ["map", "מפה"], ["sources", "מקורות"], ["status", "סטטוס וכיסוי"]],
  async render(main, q, ctx) {
    document.title = "חקר · פרשת " + S.par + " · חברותא";
    const tab = this.tabs.some(t => t[0] === q.get("tab")) ? q.get("tab") : "lineage";
    main.className = "main ws-main";
    const mx0 = S.verseDocs.length ? "units" : "chains";        // בפרשה בלי יחידות פסוק (נח) — שורות המטריצה הן השרשראות
    const f = { doc: q.get("doc") || "", ty: q.get("ty") || "", st: q.get("st") || "", q: "", mx: q.get("mx") || mx0 };
    const head = h("header", { class: "ws-h" },
      h("div", null, h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["home"]) }, "חברותא"), h("span", { class: "sep", "aria-hidden": "true" }, "›"), h("a", { href: mkHash(parRoot(), { mode: "read" }) }, "פרשת " + S.par)),
        h("h1", null, "חקר פרשת " + S.par), h("p", null, `${fmt(S.pnodes.length)} פריטי מקור משבעה דורות, ${S.books.length} ביאורים. בחרו מבט, או חפשו.`)),
      searchField());
    const tabs = h("nav", { class: "ws-tabs", role: "tablist", "aria-label": "מבטי חקר" });
    for (const [id, l] of this.tabs) tabs.append(h("button", { role: "tab", "aria-selected": id === tab, onclick: () => { const p = Object.fromEntries([...R.cur.q].filter(([k]) => k !== "mode")); p.tab = id; go(mkHash(parRoot(), p)); } }, l));
    const body = h("div", { class: "ws-body" });
    const grid = h("div", { class: "ws" }, h("div", { class: "ws-main-col" }, body));
    main.replaceChildren(head, tabs, grid); this.lin = null;
    Side.mount(grid);
    const sync = () => quietHash(mkHash(parRoot(), { tab, doc: f.doc, ty: f.ty, st: f.st, mx: f.mx !== mx0 ? f.mx : "" }));
    if (tab === "lineage") {
      const dens = h("button", { class: "fchip", "aria-pressed": false }, "תצוגה צפופה");
      const lines = h("button", { class: "fchip", "aria-pressed": false }, "הצג את כל הקשרים");
      const draw = () => { lin.setNodes(S.pnodes.filter(wsPass(f))); cnt.textContent = `${S.pnodes.filter(wsPass(f)).length} מתוך ${S.pnodes.length} פריטים`; sync(); };
      const bar = wsFilterBar(f, draw, { extra: [dens, lines] });
      const cnt = h("span", { class: "cnt" });
      const lin = Lineage.create(S.pnodes.filter(wsPass(f)), { onPick: id => { selectNode(id, { inDoc: true }); Side.show(id); lin.layout(); } });
      dens.onclick = () => { const on = dens.getAttribute("aria-pressed") !== "true"; dens.setAttribute("aria-pressed", on); lin.setOpts({ dense: on }); };
      lines.onclick = () => { const on = lines.getAttribute("aria-pressed") !== "true"; lines.setAttribute("aria-pressed", on); lin.setOpts({ lines: on }); };
      body.append(bar, h("p", { class: "note" }, h("span", null, "הדורות מלמעלה למטה, מהראשון לאחרון; בכל דור הפריטים מקובצים תחת כל רבי ומסודרים לפי שנה. בחירת פריט מציירת קווים אל הפריטים שהוא נסמך עליהם או שנסמכים עליו. "), cnt), lin.el);
      cnt.textContent = `${S.pnodes.filter(wsPass(f)).length} מתוך ${S.pnodes.length} פריטים`;
      lin.layout(); Workspace.lin = lin;
      const sel = q.get("sel"); if (sel && getNode(sel)) { lin.setSel(sel); Side.show(sel); lin.reveal(sel); }
      ctx.cleanup = () => {};
    } else if (tab === "matrix") {
      const host = h("div"); const draw = () => { host.replaceChildren(); matrixView(host, f); sync(); };
      const bar = h("div", { class: "ws-filters" });
      const mk = (label, key, opts) => h("label", null, h("span", null, label), h("select", { onchange: e => { f[key] = e.target.value; draw(); } }, ...opts.map(([v, l]) => h("option", { value: v, selected: f[key] === v }, l))));
      bar.append(mk("סוג", "ty", [["", "הכול"], ...TYPES.map(t => [t, t])]), mk("מצב כיסוי", "st", [["", "הכול"], ...CATS.map(c => [c, CAT[c].short])]));
      body.replaceChildren(bar, host); draw();
    } else if (tab === "books") {
      const box = h("div", { class: "lib" }); libraryList(box, { strips: true, compact: true }); body.append(box);
    } else if (tab === "map") {
      const o = {}; mapView(body, f, o);
      const sel = q.get("sel"); if (sel && getNode(sel)) { o.inst.setSel(sel, true); Side.show(sel); }
      ctx.cleanup = () => o.inst?.destroy();
    } else if (tab === "sources") {
      await SourcesView.render(body, q, ctx, true);
    } else {
      await StatusViews.render(body, q.get("sub") || "status");
    }
  },
};
{
  const _show = Conn.show.bind(Conn);
  Conn.show = function (sel, o) { if (R.view !== "biur") { if (sel?.node) { Side.show(sel.node); if (Workspace.lin) Workspace.lin.setSel(sel.node); } return; } return _show(sel, o); };
}

/* חברותא · מקורות: טבלת 532 הפריטים עם מסננים, מיון, ועמוד פריט */

function yearOf(label) {
  if (!label) return null;
  const s = String(label).replace(/^ה['׳]/, "").replace(/[^א-ת]/g, "");
  let v = 0; for (const c of s) { const k = "אבגדהוזחטיכלמנסעפצקרשתךםןףץ".indexOf(c); if (k < 0) continue; const tbl = { "א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9, "י": 10, "כ": 20, "ל": 30, "מ": 40, "נ": 50, "ס": 60, "ע": 70, "פ": 80, "צ": 90, "ק": 100, "ר": 200, "ש": 300, "ת": 400, "ך": 20, "ם": 40, "ן": 50, "ף": 80, "ץ": 90 }; v += tbl[c]; }
  return v >= 400 && v <= 800 ? 5000 + v : null;
}
function parseYearInput(s) {
  s = (s || "").trim(); if (!s) return null;
  if (/^\d+$/.test(s)) { let n = +s; if (n < 1000) n += 5000; return n; }
  return yearOf(s);
}
function nyear(n, k) { const key = "_y" + k; if (n[key] === undefined) n[key] = yearOf(n[k === "s" ? "ys" : k === "w" ? "yw" : "yp"]); return n[key]; }

const SORTS = {
  t: (a, b) => cleanT(a.t).localeCompare(cleanT(b.t), "he"),
  rb: (a, b) => ((a.g < 0 ? 99 : a.g) - (b.g < 0 ? 99 : b.g)) || cleanT(a.t).localeCompare(cleanT(b.t), "he"),
  ys: (a, b) => (nyear(a, "s") ?? 9999) - (nyear(b, "s") ?? 9999),
  yw: (a, b) => (nyear(a, "w") ?? 9999) - (nyear(b, "w") ?? 9999),
  yp: (a, b) => (nyear(a, "p") ?? 9999) - (nyear(b, "p") ?? 9999),
  ty: (a, b) => TYPE_ORDER.indexOf(a.ty) - TYPE_ORDER.indexOf(b.ty),
  cat: (a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat),
};

function srcFilter(q) {
  const qp = q.get("p");
  const f = { p: qp === "all" ? "all" : hasDocs(qp) ? qp : S.par, gens: q.get("g") ? new Set(q.get("g").split(",").map(Number)) : null, ty: q.get("ty") || "", st: q.get("st") || "", unit: q.get("unit") || "", chain: q.get("chain") || "", yk: q.get("yk") || "s", y1: q.get("y1") || "", y2: q.get("y2") || "", q: q.get("q") || "", sort: q.get("sort") || "rb", dir: q.get("dir") || "asc", cov: q.get("cov") || "" };
  return f;
}
function srcQuery(f) {
  const o = { p: f.p };
  if (f.gens) o.g = [...f.gens].join(","); if (f.ty) o.ty = f.ty; if (f.st) o.st = f.st; if (f.unit) o.unit = f.unit; if (f.chain) o.chain = f.chain;
  if (f.y1 || f.y2) { o.yk = f.yk; o.y1 = f.y1; o.y2 = f.y2; } if (f.q) o.q = f.q; if (f.cov) o.cov = f.cov;
  if (f.sort !== "rb") o.sort = f.sort; if (f.dir !== "asc") o.dir = f.dir;
  return o;
}
function srcPass(f) {
  const words = norm(f.q).split(" ").filter(Boolean);
  const y1 = parseYearInput(f.y1), y2 = parseYearInput(f.y2);
  return n => {
    if (f.p !== "all" && (n.p || S.home) !== f.p) return false;
    if (f.gens && !f.gens.has(n.g)) return false;
    if (f.ty && n.ty !== f.ty) return false;
    if (f.st && n.cat !== f.st) return false;
    if (f.unit && !n.un.includes(f.unit)) return false;
    if (f.chain && !n.ch.includes(f.chain)) return false;
    if (f.cov === "none" && (n.un.length || n.ch.length)) return false;
    if (y1 || y2) { const y = nyear(n, f.yk); if (y == null || (y1 && y < y1) || (y2 && y > y2)) return false; }
    if (words.length) { const hay = norm([n.t, n.ti, n.rb, n.col, n.bk, n.ys, n.yw, n.yp, n.gn, n.id].join(" ")); if (!words.every(w => hay.includes(w))) return false; }
    return true;
  };
}

let SRC_SEL = null;
const SourcesView = {};
VIEWS.sources = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page wide"; main.textContent = "";
  document.title = "מקורות · חברותא";
  const grid = h("div", { class: "ws" }); const col = h("div", { class: "ws-main-col" }); grid.append(col); main.append(grid);
  Side.mount(grid);
  await SourcesView.render(col, q, ctx, false);
  if (!ctx.keep) window.scrollTo(0, 0);
};
SourcesView.render = async function (main, q, ctx, embedded) {
  const f = srcFilter(q);
  if (embedded) f.p = S.par;
  const scope = f.p === "all" ? S.core.nodes : docsOf(f.p).nodes, total = scope.length;
  const pdocs = f.p === "all" ? null : docsOf(f.p);            // היחידות והשרשראות במסננים — של הפרשה שנבחרה
  // בחירת הפרשה: המקורות של כל פרשה שיש בה ביאורים (בבראשית — מפת הפרשה; בנח — כרטיסי השרשראות), או כל הפרשיות יחד
  const pars = (S.core.parshiyot || []).map(x => x.n).filter(hasDocs);
  const parSel = h("label", null, "פרשה", h("select", { onchange: e => { f.p = e.target.value; f.unit = ""; f.chain = ""; go(mkHash(["sources"], srcQuery(f)), true); } },
    ...pars.map(x => h("option", { value: x, selected: f.p === x }, "פרשת " + x)), h("option", { value: "all", selected: f.p === "all" }, "כל הביאורים")));
  const pname = f.p === "all" ? "בכל תחומי הלימוד" : "בפרשת " + f.p;
  if (!embedded) main.append(h("h1", { class: "page-title" }, "מקורות"), h("a", { class: "btn sm", href: mkHash(["saved"]) }, "המקורות שלי"), h("p", { class: "lede" }, `${total} הפריטים ${pname}: מאמרים, הנחות, שיחות ומכתבים של שבעה הרביים. לכל פריט שלוש שנים (אמירה, כתיבה, פרסום), מקור, והמקומות שבהם הוא מנותח בביאורים.`));
  const sync = () => quietHash(embedded ? mkHash(parRoot(), { tab: "sources", ...srcQuery(f), p: "" }) : mkHash(["sources"], srcQuery(f)));
  const sel = (label, key, opts, val) => h("label", null, label, h("select", { onchange: e => { f[key] = e.target.value; refresh(); } }, ...opts.map(([v, l]) => h("option", { value: v, selected: v === val }, l))));
  const genSel = h("label", null, "הרבי / דור", h("select", { onchange: e => { f.gens = e.target.value === "" ? null : new Set([+e.target.value]); refresh(); } },
    h("option", { value: "" }, "כולם"), ...GEN_IDS.map(g => h("option", { value: g, selected: f.gens && f.gens.size === 1 && f.gens.has(g) }, S.core.gens[g])), h("option", { value: -1, selected: f.gens && f.gens.has(-1) && f.gens.size === 1 }, "לא זוהה")));
  const yk = h("select", { "aria-label": "סוג השנה", onchange: e => { f.yk = e.target.value; refresh(); } }, ...[["s", "שנת אמירה"], ["w", "שנת כתיבה"], ["p", "שנת פרסום"]].map(([v, l]) => h("option", { value: v, selected: f.yk === v }, l)));
  const yin = key => h("input", { type: "text", inputmode: "text", placeholder: "תשכ״ח או 5728", value: f[key], "aria-label": key === "y1" ? "משנה" : "עד שנה", style: { width: "6.4rem" }, oninput: debounce(e => { f[key] = e.target.value; refresh(); }, 200) });
  const vdocs = pdocs ? pdocs.verse : S.core.docs.filter(d => d.kind === "verse"), cdocs = pdocs ? pdocs.chain : S.core.docs.filter(d => d.kind === "chain");
  const unitSel = !vdocs.length ? null : sel("מכוסה ביחידה", "unit", [["", "הכול"], ...vdocs.map(d => [d.key, `${d.verses === "כללי" ? "כללי" : d.verses} · ${trunc(d.title, 34)}`])], f.unit);
  const chainSel = sel("בשרשרת", "chain", [["", "הכול"], ...cdocs.map(d => [d.key, (f.p === "all" ? docContext(d).label + " · " : "") + trunc(d.title, 40)])], f.chain);
  const qin = h("label", null, "חיפוש בטבלה", h("input", { type: "search", value: f.q, placeholder: "כותרת, ספר, שנה…", oninput: debounce(e => { f.q = e.target.value; refresh(); }, 140) }));
  const filters = h("div", { class: "ws-filters srcf", role: "search", "aria-label": "מסנני המקורות" }, embedded ? null : parSel, qin, genSel,
    sel("סוג", "ty", [["", "הכול"], ...TYPES.map(t => [t, t])], f.ty), sel("סטטוס", "st", [["", "הכול"], ...CATS.map(c => [c, CAT[c].short])], f.st), unitSel, chainSel,
    h("label", null, "טווח שנים", h("span", { style: { display: "flex", gap: ".3rem", alignItems: "center" } }, yk, yin("y1"), "–", yin("y2"))),
    h("div", { style: { display: "flex", gap: ".4rem", marginInlineStart: "auto" } }, h("button", { class: "btn ghost", onclick: () => go(embedded ? mkHash(parRoot(), { tab: "sources" }) : mkHash(["sources"], { p: f.p }), true) }, "איפוס"), h("button", { class: "btn", onclick: () => exportItems(currentRows(), "מקורות — " + describeFilter()) }, icon("i-pdf"), "PDF")));
  const cnt = h("div", { class: "count", "aria-live": "polite" });
  const tw = h("div", { class: "dtw" });
  main.append(filters, cnt, tw);
  let rowsCache = [];
  const describeFilter = () => { const bits = []; if (f.gens) bits.push([...f.gens].map(g => S.core.gens[g] || "לא זוהה").join(", ")); if (f.ty) bits.push(f.ty); if (f.st) bits.push(CAT[f.st].short); if (f.unit) bits.push("יחידה " + f.unit); if (f.chain) bits.push("שרשרת " + f.chain.replace(/^.*\//, "")); if (f.y1 || f.y2) bits.push(`${f.y1 || "…"}–${f.y2 || "…"}`); if (f.q) bits.push("״" + f.q + "״"); return bits.join(" · ") || "הכול"; };
  const currentRows = () => rowsCache;
  const cols = [["t", "כותרת"], ["rb", "הרבי"], ["ys", "אמירה"], ["yw", "כתיבה"], ["yp", "פרסום"], ["ty", "סוג"], ["cat", "סטטוס"], ["x", "מכוסה ב"], ["u", "מקור"]];
  function refresh() {
    const pass = srcPass(f);
    const rows = scope.filter(pass);
    const sf = SORTS[f.sort] || SORTS.rb;
    rows.sort((a, b) => (f.dir === "desc" ? -1 : 1) * (sf(a, b) || a.id.localeCompare(b.id)));
    rowsCache = rows;
    cnt.replaceChildren(...[h("span", null, h("b", null, rows.length), ` מתוך ${total} פריטים`), rows.length < total ? h("span", { class: "tag" }, describeFilter()) : null].filter(Boolean));
    const thead = h("thead", null, h("tr", null, ...cols.map(([k, l]) => h("th", { scope: "col", "aria-sort": f.sort === k ? (f.dir === "asc" ? "ascending" : "descending") : null }, SORTS[k] ? h("button", { onclick: () => { if (f.sort === k) f.dir = f.dir === "asc" ? "desc" : "asc"; else { f.sort = k; f.dir = "asc"; } refresh(); } }, l, f.sort === k ? (f.dir === "asc" ? " ▲" : " ▼") : "") : l))));
    const tb = h("tbody");
    if (!rows.length) tb.append(h("tr", null, h("td", { colspan: cols.length }, h("div", { class: "empty" }, h("b", null, "אין פריטים שמתאימים"), "נסו להרחיב את הטווח או לאפס את המסננים."))));
    const LIM = 600;
    for (const n of rows.slice(0, LIM)) {
      const tr = h("tr", { "data-id": n.id, class: SRC_SEL === n.id ? "sel" : "", tabindex: 0, onclick: e => { if (e.target.closest("a")) return; pick(n.id, tr); }, onkeydown: e => { if (e.key === "Enter") pick(n.id, tr); } });
      const tags = h("div", { class: "tags" });
      n.un.slice(0, 4).forEach(k => { const d = S.docByKey.get(k); if (d) tags.append(h("a", { href: mkHash(["biur", d.id], { n: n.id }), title: d.title }, d.verses === "כללי" ? d.id : d.verses)); });
      n.ch.slice(0, 3).forEach(k => { const d = S.docByKey.get(k); if (d) tags.append(h("a", { href: mkHash(["biur", d.id], { n: n.id }), title: d.title }, trunc(k.replace(/^.*\//, ""), 14))); });
      if (n.un.length + n.ch.length > 7) tags.append(h("span", null, "+" + (n.un.length + n.ch.length - 7)));
      tr.append(h("td", { class: "tt" }, h("span", { class: "ig inl", style: { "--gc": gcol(n.g) } }, glyphSvg(n, 18)), nodeTitle(n, 90)),
        h("td", { class: "rbc" }, rebbeChip(n)), h("td", { class: "num" }, n.ys || "—"), h("td", { class: "num" }, n.yw || "—"), h("td", { class: "num" }, n.yp || "—"), h("td", null, n.gn), h("td", null, catChip(n)), h("td", null, tags),
        h("td", null, n.u ? (() => { const ext = h("a", { href: n.u, target: "_blank", rel: "noopener noreferrer", "aria-label": "פתח במקור" }, icon("i-ext")), cell = h("span", { class: "ft-pair" }, ext);
          if (ftMayMap(n.u)) ftWhenReady(cell, () => { const r = ftIconLink(n.u); if (r && !cell.querySelector(".ft-in")) { ext.classList.add("ft-src"); cell.prepend(r, " "); } });
          return cell; })() : "—"));
      tb.append(tr);
    }
    if (rows.length > LIM) tb.append(h("tr", null, h("td", { colspan: cols.length }, `מוצגים ${LIM} הראשונים. צמצמו את המסננים כדי לראות את השאר.`)));
    tw.replaceChildren(h("table", { class: "dt" }, thead, tb));
    sync();
  }
  function pick(id, tr) {
    SRC_SEL = id; $$("tr.sel", tw).forEach(x => x.classList.remove("sel")); tr.classList.add("sel");
    selectNode(id, { open: true }); Side.show(id);
  }
  refresh();
};

/* ---------- עמוד פריט ---------- */
VIEWS.item = async function (rest, q, ctx) {
  const id = rest.join("/");
  const n = getNode(id);
  const main = $("#view"); main.className = "main page"; main.textContent = "";
  if (!n) { main.append(h("div", { class: "empty" }, h("b", null, "הפריט לא נמצא"), id, h("br"), h("a", { href: mkHash(["sources"]) }, "לרשימת המקורות"))); return; }
  document.title = nodeTitle(n, 50) + " · חברותא";
  const np = isCalendarDoc(n) ? "all" : n.p || S.home;
  main.append(h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: docContext(n).href }, docContext(n).label), h("span", { class: "sep", "aria-hidden": "true" }, "›"), h("a", { href: mkHash(["sources"], { p: np }) }, "מקורות"), h("span", { class: "sep", "aria-hidden": "true" }, "›"), h("span", { "aria-current": "page" }, n.rb || "מחבר לא זוהה")), h("div", { class: "itempage" }, itemCard(id, { mode: "page" })));
  selectNode(id, { inDoc: true });
  window.scrollTo(0, 0);
};

/* ---------- מקרא הפריטים: ייצוא רשימה ---------- */
function exportItems(nodes, title) { if (window.chavrutaExport) window.chavrutaExport.printItems(nodes, title); }

/* חברותא · כיסוי וסטטוס: תצוגות חיות על בסיס אותם נתונים של המפה והביאורים */

function kpi(v, label, cls) { return h("div", { class: "kpi " + (cls || "") }, h("b", null, v), h("span", null, label)); }
function stackbar(parts) {
  const tot = parts.reduce((s, p) => s + p[1], 0) || 1;
  return h("div", { class: "stackbar", role: "img", "aria-label": parts.map(p => p[2] + " " + p[1]).join(", ") }, ...parts.filter(p => p[1]).map(p => h("i", { class: p[0], style: { flex: p[1] / tot }, title: p[2] + " · " + p[1] })));
}
function pageHead(title, lede) { return [h("h1", { class: "page-title" }, title), lede ? h("p", { class: "lede" }, lede) : null]; }
/** הסברים ארוכים מאחורי ״מידע״, כדי שהתוכן יופיע קודם */
function pageInfo(...body) {
  const nodes = body.flat(Infinity).filter(Boolean);
  if (!nodes.length) return null;
  return h("details", { class: "page-info no-print" }, h("summary", null, "מידע"),
    ...nodes.map(n => typeof n === "string" ? h("p", null, n) : n));
}
const StatusViews = {};

/* פרשה שאינה פרשת הבית (נח): מצב כל שרשרת כתוב בשורת המצב שבראש הביאור (d.sl) — כאן כולן יחד, עם סבבי הבחינה ומוני הקישור */
StatusViews.parStatus = async function (main) {
  const docs = S.books, ls = (S.core.plinks || {})[S.par] || {};
  main.append(...pageHead("סטטוס הביאורים — פרשת " + S.par, `מצב הבקרה של כל שרשרת בפרשת ${S.par} כתוב בשורת המצב שבראש הביאור ובראש שרשרת הדורות שלו; כאן — כולן יחד. הנתונים נבנו מהקבצים של הפרויקט ביום ${S.core.built}.`));
  const cov = S.pnodes.filter(n => n.cat === "covered").length;
  main.append(h("div", { class: "kpis" }, kpi(docs.length, "ביאורי שרשראות"), kpi(S.dorotDocs.length, "שרשראות דורות"), kpi(S.pnodes.length, "פריטי מקור"), kpi(cov, "פריטים שמצוטטים בנוסח", "ok"),
    kpi((ls.quotes || {}).matched || 0, "ציטוטים שקושרו לקטע מקור"), kpi(((ls.rows || {}).matched || 0) + " / " + ((ls.rows || {}).total || 0), "שורות טבלה שקושרו לפריט")));
  main.append(h("div", { class: "sec-h" }, h("h2", null, "כל השרשראות"), h("span", { class: "chip mute" }, docs.length)));
  const tb = h("tbody");
  for (const d of docs) {
    const dd = S.docs.get(d.id + "d"), open = (d.parts || []).find(p => p.id === "open") ? d : dd && (dd.parts || []).find(p => p.id === "open") ? dd : null;
    tb.append(h("tr", { style: { cursor: "default" } },
      h("td", { class: "tt" }, h("a", { href: mkHash(["biur", d.id]) }, d.title), dd ? h("div", null, h("a", { class: "sm", href: mkHash(["biur", dd.id]) }, "שרשרת הדורות")) : null),
      h("td", { class: "num" }, d.anchor || "—"), h("td", null, d.sl || "—"), h("td", { class: "num" }, d.reviewRounds ?? ((d.rdec || []).length || "—")), h("td", { class: "num" }, (S.links?.d[d.id] || d.members || []).length),
      h("td", null, open ? h("a", { class: "btn sm", href: mkHash(["biur", open.id, "open"]) }, icon("i-flag"), "שאלות שנבדקו") : "—")));
  }
  main.append(h("div", { class: "dtw" }, h("table", { class: "dt" }, h("thead", null, h("tr", null, ...["שרשרת", "פסוק העוגן", "שורת המצב", "סבבי בחינה", "פריטים", "בקרה"].map(x => h("th", { scope: "col" }, x)))), tb)));
  for (const d of docs) {
    if (!(d.rdec || []).length) continue;
    main.append(h("details", { class: "unit" }, h("summary", null, h("b", null, d.title), h("span", { class: "chip mute" }, (d.reviewRounds ?? d.rdec.length) + " סבבים")),
      h("div", { class: "ub" }, ...d.rdec.map(r => h("p", null, h("b", null, r.title + ": "), r.summary)), h("p", null, h("a", { class: "btn sm", href: mkHash(["biur", d.id]) }, icon("i-book"), "פתח את הביאור")))));
  }
};
StatusViews.status = async function (main, emb) {
  if (!isHome()) return StatusViews.parStatus(main);
  const St = S.core.status;
  const units = S.verseDocs;
  const cnt = {}; units.forEach(u => cnt[u.state] = (cnt[u.state] || 0) + 1);
  const ls = S.core.link_stats;
  main.append(...pageHead("סטטוס הביאורים — פרשת בראשית", "מצב הבקרה של כל הביאורים בפרשת בראשית, מה נשאר פתוח לבדיקה אנושית, ומה השתנה לאחרונה. (בפרשת נח — מצב כל שרשרת כתוב בראש הביאור שלה.) הנתונים נבנו מהקבצים של הפרויקט ביום " + S.core.built + "."));
  main.append(h("div", { class: "kpis" },
    kpi(units.length, "ביאורי פסוק"), kpi(S.chainDocs.length, "ביאורי שרשראות"), kpi(cnt["PASS"] || 0, "PASS", "ok"), kpi(cnt["PASS בתנאי"] || 0, "PASS בתנאי", "warn"), kpi(cnt["נסגר עם פתוחים"] || 0, "נסגר עם פתוחים", "warn"),
    kpi(S.pnodes.length, "פריטים במפה"), kpi(0, "פערי כיסוי", "ok")));
  main.append(h("div", { class: "sec-h" }, h("h2", null, "מה חדש וחשוב לדעת")), h("div", { class: "prose", html: proseHtml(St.important) }));
  main.append(h("div", { class: "sec-h" }, h("h2", null, "סיכום המצב")), h("div", { class: "prose", html: proseHtml(St.summary) }));
  // טבלה חיה
  main.append(h("div", { class: "sec-h" }, h("h2", null, "כל היחידות"), h("span", { class: "chip mute" }, units.length)));
  const tb = h("tbody");
  for (const u of units) {
    const open = (u.parts || []).find(p => p.id === "open");
    tb.append(h("tr", { style: { cursor: "default" } },
      h("td", { class: "tt" }, h("a", { href: mkHash(["biur", u.id]) }, u.title)),
      h("td", { class: "num" }, u.verses === "כללי" ? "כללי" : "בראשית " + u.verses), h("td", null, stateChip(u)),
      h("td", { class: "num" }, (u.rounds || []).length || "—"), h("td", { class: "num" }, u.covadd && u.covadd !== "—" ? u.covadd : "—"),
      h("td", { class: "num" }, (u.members || []).length),
      h("td", null, open ? h("a", { class: "btn sm", href: mkHash(["biur", u.id, "open"]) }, icon("i-flag"), "שאלות שנבדקו") : "—")));
  }
  main.append(h("div", { class: "dtw" }, h("table", { class: "dt" }, h("thead", null, h("tr", null, ...["יחידה", "פסוקים", "מצב", "סבבים", "תוספת כיסוי", "פריטים", "בקרה"].map(x => h("th", { scope: "col" }, x)))), tb)));
  // פירוט לפי יחידה
  main.append(h("div", { class: "sec-h" }, h("h2", null, "פירוט: מצב ופתוח לבקרה אנושית, לפי יחידה")));
  for (const u of units) {
    const det = St.details[u.key]; if (!det) continue;
    const d = h("details", { class: "unit", id: "st-" + u.key }, h("summary", null, h("b", null, u.title), stateChip(u), h("span", { class: "chip mute" }, u.verses === "כללי" ? "כללי" : u.verses)), h("div", { class: "ub" }, h("div", { class: "prose", html: proseHtml(det) }), h("p", null, h("a", { class: "btn sm", href: mkHash(["biur", u.id]) }, icon("i-book"), "פתח את הביאור"))));
    if (/פתוח/.test(u.state)) d.open = false;
    main.append(d);
  }
  // איכות הקישור
  main.append(h("div", { class: "sec-h" }, h("h2", null, "איכות הקישור בין המפה לביאורים"), h("span", { class: "chip mute" }, "נבנה אוטומטית")));
  main.append(h("div", { class: "kpis" }, kpi(ls.with_evidence, "פריטים שיש להם מקום מדויק בביאור"), kpi(ls.unresolved_keys, "מפתחות hb שלא נפתרו", ls.unresolved_keys === 0 ? "ok" : "bad"), kpi(ls.rows.matched + " / " + ls.rows.total, "שורות טבלה שקושרו לפריט"), kpi(ls.quotes.matched, "ציטוטים שקושרו לקטע מקור"), kpi(ls.rowlinks, "הפניות ״שורה N״ שנקשרו")));
  main.append(h("p", { class: "card-note" }, `שורות שהקישור שלהן ״משוער״ (${ls.rows.conf_likely}) מסומנות בקו מקווקו ובתיאור הריחוף, כדי שלא יוצג קישור ודאי במקום משוער. פירוט מלא בקובץ LINKAGE_REPORT.md שבתיקיית האפליקציה.`));
  if (location.hash.includes("#st-")) { }
};

StatusViews.coverage = async function (main, emb) {
  const home = isHome(), C = S.core.coverage, N = S.pnodes;
  main.append(...pageHead(home ? "כיסוי המפה" : "כיסוי המקורות — פרשת " + S.par, home ? "איך 532 פריטי המפה מתחלקים בין הביאורים. הספירות נחשבות חי מהנתונים; הטקסט המילולי מתוך דוח הכיסוי של הפרויקט."
    : `איך ${N.length} כרטיסי המקורות של השרשראות בפרשת ${S.par} מתחלקים. ״מכוסה״ = יש לו אזכור מזוהה בנוסח (ציטוט, מזהה קטע, קישור או שורת טבלה); ״אין טקסט״ = ידוע רק מהפניה.`));
  const cc = Object.assign({ covered: 0, mentioned: 0, excluded: 0, notext: 0 }, S.pcats);
  main.append(h("div", { class: "kpis" }, kpi(N.length, "פריטים במפה"), kpi(cc.covered, "מכוסים בביאור", "ok"), kpi(cc.mentioned, "מוזכרים בלבד", "warn"), kpi(cc.excluded, "הושמטו / מחוץ להיקף"), kpi(cc.notext, "הטקסט אינו בידינו", "bad"), kpi(0, "פערי כיסוי", "ok")));
  main.append(stackbar([["cv-ok", cc.covered, "מכוסים"], ["cv-m", cc.mentioned, "מוזכרים בלבד"], ["cv-x", cc.excluded, "הושמטו"], ["cv-n", cc.notext, "אין טקסט"]]));
  // לפי דור
  main.append(h("div", { class: "sec-h" }, h("h2", null, "לפי דורות")));
  const gtb = h("tbody");
  for (const g of GEN_IDS.concat([-1])) {
    const ns = N.filter(n => n.g === g); if (!ns.length) continue;
    const c = k => ns.filter(n => n.cat === k).length;
    gtb.append(h("tr", { style: { cursor: "default" } }, h("td", null, h("span", { class: "rb", style: { "--gc": gcol(g) } }, h("i", { class: "dot" }), S.core.gens[g] || "לא זוהה")), h("td", { class: "num" }, ns.length),
      ...CATS.map(k => h("td", { class: "num" }, c(k) ? h("a", { href: mkHash(["sources"], { p: S.par, g, st: k }) }, c(k)) : "—")),
      h("td", { style: { minWidth: "10rem" } }, stackbar([["cv-ok", c("covered"), "מכוסים"], ["cv-m", c("mentioned"), "מוזכרים"], ["cv-x", c("excluded"), "הושמטו"], ["cv-n", c("notext"), "אין טקסט"]]))));
  }
  main.append(h("div", { class: "dtw" }, h("table", { class: "dt" }, h("thead", null, h("tr", null, h("th", null, "דור"), h("th", null, "סה״כ"), ...CATS.map(k => h("th", null, CAT[k].short)), h("th", null, "חלוקה"))), gtb)));
  // לפי יחידה / שרשרת (חי)
  const docTable = (title, docs, key) => {
    main.append(h("div", { class: "sec-h" }, h("h2", null, title), h("span", { class: "chip mute" }, docs.length)));
    const tb = h("tbody");
    for (const d of docs) {
      const ns = d.members.map(getNode).filter(Boolean);
      const gset = new Set(ns.map(n => n.g));
      tb.append(h("tr", { style: { cursor: "default" } }, h("td", { class: "tt" }, h("a", { href: mkHash(["biur", d.id]) }, d.title)), h("td", { class: "num" }, docWhere(d)), h("td", { class: "num" }, ns.length ? h("a", { href: mkHash(parRoot(), { tab: "lineage", doc: (key === "unit" ? "u:" : "c:") + d.key }) }, ns.length) : 0),
        h("td", null, h("div", { class: "tags" }, ...[...gset].sort((a, b) => a - b).map(g => h("span", { class: "rb", style: { "--gc": gcol(g) } }, h("i", { class: "dot" }), (S.core.gens[g] || "?").replace("אדמו״ר ", ""))))),
        h("td", { class: "num" }, ns.filter(n => n.cat === "covered").length)));
    }
    main.append(h("div", { class: "dtw" }, h("table", { class: "dt" }, h("thead", null, h("tr", null, ...["ביאור", "היכן", "פריטים", "דורות", "מהם מכוסים"].map(x => h("th", null, x)))), tb)));
  };
  if (S.verseDocs.length) docTable("לפי יחידות הפסוק", S.verseDocs, "unit");
  docTable("לפי שרשראות", S.chainDocs, "chain");
  // הפריטים שאינם מכוסים במלואם
  const rest = N.filter(n => n.cat !== "covered").sort((a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || a.g - b.g);
  main.append(h("div", { class: "sec-h" }, h("h2", null, "הפריטים שאינם מכוסים בביאור מלא"), h("span", { class: "chip mute" }, rest.length)));
  main.append(h("p", { class: "lede" }, "לכל פריט נרשם נימוק. לחיצה על שורה פותחת את הכרטיס שלו."));
  const rtb = h("tbody");
  for (const n of rest) rtb.append(h("tr", { tabindex: 0, onclick: e => { if (e.target.closest("a")) return; selectNode(n.id, { open: true }); Side.show(n.id); }, onkeydown: e => { if (e.key === "Enter") { selectNode(n.id, { open: true }); Side.show(n.id); } } },
    h("td", { class: "tt" }, nodeTitle(n, 80)), h("td", null, rebbeChip(n)), h("td", null, catChip(n)), h("td", null, trunc(n.cn || n.cs || "", 220))));
  main.append(h("div", { class: "dtw" }, h("table", { class: "dt" }, h("thead", null, h("tr", null, ...["פריט", "הרבי", "סטטוס", "נימוק"].map(x => h("th", null, x)))), rtb)));
  // הטקסט המקורי (דוח הכיסוי — של מפת בראשית)
  if (!home) return;
  main.append(h("div", { class: "sec-h" }, h("h2", null, "מתוך דוח הכיסוי")), h("div", { class: "prose", html: proseHtml(C.intro) }));
  for (const [k, v] of Object.entries(C.sections)) main.append(h("details", { class: "unit" }, h("summary", null, h("b", null, k)), h("div", { class: "ub" }, h("div", { class: "prose", html: proseHtml(v) }))));
};

StatusViews.closure = async function (main, emb) {
  if (!isHome()) { main.append(...pageHead("סיכום סגירה — פרשת " + S.par, `סיכום הסגירה נכתב לספר הביאורים של פרשת ${S.home}. בפרשת ${S.par} — הכרעות הסבבים של כל שרשרת מופיעות ב״סטטוס הביאורים״ ובסוף כל ביאור.`)); return; }
  main.append(h("div", { class: "prose", html: proseHtml(S.core.closure) }), h("div", { class: "ic-act no-print" }, h("button", { class: "btn", onclick: () => window.chavrutaExport?.printMain("סיכום סגירה — פרשת בראשית") }, icon("i-pdf"), "ייצוא PDF")));
};

StatusViews.render = async function (host, sub) {
  host.replaceChildren();
  const seg = h("div", { class: "seg", role: "group" });
  for (const [k, l] of [["status", "סטטוס הביאורים"], ["coverage", isHome() ? "כיסוי המפה" : "כיסוי המקורות"], ["closure", "סיכום סגירה"]])
    seg.append(h("button", { "aria-pressed": sub === k, onclick: () => { const p = Object.fromEntries([...R.cur.q].filter(([x]) => x !== "mode")); p.tab = "status"; p.sub = k; go(mkHash(parRoot(), p)); } }, l));
  const box = h("div", { class: "page-in" });
  host.append(h("div", { class: "mx-bar" }, seg), box);
  await StatusViews[sub in StatusViews ? sub : "status"](box, true);
};
for (const k of ["status", "coverage", "closure"]) VIEWS[k] = async function () {
  const main = $("#view"); main.className = "main page wide"; main.textContent = "";
  const grid = h("div", { class: "ws" }); const col = h("div", { class: "ws-main-col" }); grid.append(col); main.append(grid); Side.mount(grid);
  document.title = { status: "סטטוס", coverage: "כיסוי", closure: "סיכום סגירה" }[k] + " · חברותא";
  await StatusViews[k](col);
  window.scrollTo(0, 0);
};

/* Written publications; publisher dates and discovery dates stay distinct. */
const NEW_KIND = { makor: ["מקור", "פרסום חדש של מאמר, שיחה, מכתב או הנחה"], biur: ["ביאור", "מאמר כתוב המבאר מאמר או שיחה"], gilyon: ["גיליון", "גיליון שבועי"] };
const NEWS_LANG = { he: "עברית", en: "אנגלית", yi: "יידיש", ru: "רוסית", fr: "צרפתית" };
function newsTime(value) { const t = Date.parse(value || ""); return Number.isFinite(t) ? t : null; }
function freshNewsItems(feed, now = Date.now()) {
  const cutoff = now - (feed.window || 30) * 86400000;
  return (feed.items || []).filter(i => { const t = newsTime(i.sort || i.d || i.seen); return Object.hasOwn(NEW_KIND, i.k) && t != null && t >= cutoff && t <= now + 86400000; })
    .sort((a, b) => (newsTime(b.sort || b.d || b.seen) || 0) - (newsTime(a.sort || a.d || a.seen) || 0) || a.t.localeCompare(b.t, "he"));
}
function newsLanguage(item) { return (item.lang || "").split(/[+, -]/).filter(Boolean); }
function filterNews(items, filters) {
  return items.filter(i => (!filters.kind || i.k === filters.kind) && (!filters.source || (i.sid || i.src) === filters.source) && (!filters.lang || newsLanguage(i).includes(filters.lang)));
}
function newsDate(value) { const t = newsTime(value); return t == null ? "" : new Intl.DateTimeFormat("he-IL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jerusalem" }).format(t); }
VIEWS.new = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page ix-page"; main.textContent = "";
  document.title = "מה חדש · חברותא";
  let W;
  try { W = await loadChunk("new"); } catch (_) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את המדור"), h("p", null, "אפשר לנסות שוב בעוד כמה רגעים."), h("button", { class: "btn", onclick: () => route() }, "ניסיון נוסף"))); return; }
  if (!ctx.alive()) return;
  const items = freshNewsItems(W), health = W.health || [];
  let interests = []; try { interests = newsPersonalRead().terms; } catch (_) {}
  let personalOnly = q.get("mine") === "1";
  const stale = newsTime(W.generated) == null || Date.now() - newsTime(W.generated) > 3 * 86400000;
  main.append(h("h1", { class: "page-title" }, "מה חדש"),
    h("p", { class: "lede" }, `פרסומים מ־${W.window || 30} הימים האחרונים.`),
    h("p", { class: "news-updated" + (stale ? " is-stale" : "") }, "בדיקה אחרונה: ", newsDate(W.generated) || "המועד אינו ידוע", stale ? " · הנתונים ממתינים לעדכון" : ""),
    pageInfo("כאשר תאריך הפרסום אינו ידוע, מוצג מועד הגילוי ומצוין שאינו תאריך פרסום. תקציר מוצג רק לאחר שנבדק מול פרטי המקור. שיעורים, פודקאסטים והקלטות אינם נכללים. החדש ביותר מופיע ראשון; כל קישור מוביל לאתר המפרסם."));
  if (health.length) {
    const ok = health.filter(s => ["ok", "baseline"].includes(s.status)).length, errors = health.filter(s => s.status === "error").length;
    const statusLabel = { ok: "נבדק", baseline: "נבדק לראשונה", error: "לא זמין כרגע", browser: "דורש בדיקה בדפדפן", manual: "בדיקה ידנית" };
    main.append(h("details", { class: "news-health" }, h("summary", null, `${ok} מקורות נבדקו בהצלחה מתוך ${W.sources} מוגדרים${errors ? " · " + errors + " לא זמינים" : ""}`),
      h("p", { class: "card-note" }, "מקור שלא נבדק אוטומטית אינו נספר כהצלחה. במקרה של תקלה נשמר המידע מהבדיקה התקינה האחרונה, עד תום חלון הפרסום."),
      h("ul", null, health.map(s => h("li", null, h("b", null, s.name), " — ", statusLabel[s.status] || "טרם נבדק", s.retained ? " · נשמר מידע קודם" : "", s.lastSuccess ? " · הצלחה אחרונה: " + newsDate(s.lastSuccess) : "")))));
  }
  const f = { kind: Object.hasOwn(NEW_KIND, q.get("k")) ? q.get("k") : "", source: q.get("src") || "", lang: q.get("lang") || "" };
  const sources = [...new Map(items.map(i => [i.sid || i.src, i.src])).entries()].sort((a, b) => a[1].localeCompare(b[1], "he"));
  const langs = [...new Set(items.flatMap(newsLanguage))].sort();
  if (!sources.some(([id]) => id === f.source)) f.source = "";
  if (!langs.includes(f.lang)) f.lang = "";
  const controls = h("div", { class: "news-filters" }), bar = h("div", { class: "chips", role: "group", "aria-label": "סינון לפי סוג" });
  const source = h("select", { "aria-label": "סינון לפי מקור" }, h("option", { value: "" }, "כל המקורות"), sources.map(([id, name]) => h("option", { value: id }, name)));
  const lang = h("select", { "aria-label": "סינון לפי שפה" }, h("option", { value: "" }, "כל השפות"), langs.map(id => h("option", { value: id }, NEWS_LANG[id] || id)));
  const count = h("p", { class: "news-count", role: "status", "aria-live": "polite" });
  const list = h("div", { class: "newlist" });
  const personalToggle = h("button", { class: "btn sm", type: "button", onclick: () => { personalOnly = !personalOnly; draw(); } });
  main.append(newsPersonalControls(terms => { interests = terms; personalOnly = terms.length > 0; draw(); }), h("div", { class: "notebook-actions no-print" }, personalToggle, h("a", { href: mkHash(["later"]) }, "לקריאה בהמשך")));
  const draw = () => {
    personalToggle.textContent = personalOnly ? "הנושאים שלי" : "כל הפרסומים"; personalToggle.setAttribute("aria-pressed", String(personalOnly));
    source.value = f.source; lang.value = f.lang;
    quietHash(mkHash(["new"], { ...(f.kind ? { k: f.kind } : {}), ...(f.source ? { src: f.source } : {}), ...(f.lang ? { lang: f.lang } : {}), ...(personalOnly ? { mine: "1" } : {}) }));
    bar.replaceChildren();
    const available = personalOnly ? items.filter(i => newsInterestMatch(i, interests)) : items;
    const scoped = filterNews(available, { ...f, kind: "" });
    for (const [kind, label] of [["", "הכול"], ["makor", "מקורות"], ["biur", "ביאורים"], ["gilyon", "גיליונות"]]) {
      const n = scoped.filter(i => !kind || i.k === kind).length;
      bar.append(h("button", { class: "fchip", "aria-pressed": f.kind === kind, onclick: () => { f.kind = kind; draw(); } }, label, h("small", null, n)));
    }
    const shown = filterNews(available, f); count.textContent = `${shown.length} פריטים מוצגים מתוך ${items.length}`;
    list.replaceChildren();
    if (!shown.length) list.append(h("div", { class: "empty" }, personalOnly ? interests.length ? "אין פרסומים שמזכירים כרגע את הנושאים שלך." : "כדי לסנן, הוסף פרשה או נושא ב׳הפרשות והנושאים שלי׳." : items.length ? "אין פריטים שמתאימים לסינון שבחרת." : "לא נמצאו כרגע פרסומים בחלון הזמן הזה.", h("button", { class: "btn", onclick: () => { f.kind = f.source = f.lang = ""; personalOnly = false; draw(); } }, "הצגת הכול")));
    for (const i of shown) {
      const date = i.d ? "פורסם: " + newsDate(i.d) : "נמצא: " + newsDate(i.seen) + " · תאריך הפרסום לא ידוע";
      list.append(h("article", { class: "newitem", "data-news-id": i.id || i.u },
        h("div", { class: "ni-meta" }, h("span", { class: "chip " + (i.k === "makor" ? "acc" : "mute"), title: NEW_KIND[i.k][1] }, NEW_KIND[i.k][0]), h("span", null, i.src), h("span", { class: "ni-date" }, date)),
        h("h2", { class: "ni-t" }, i.pdf || (sourceTarget(i.u) && sourceTarget(i.u).kind !== "link") ? sourceLink({ title: i.t, url: i.pdf || i.u }, i.t, { dir: i.lang === "he" ? "rtl" : "auto" }) : h("a", { href: i.u, target: "_blank", rel: "noopener", dir: i.lang === "he" ? "rtl" : "auto" }, i.t, " ", icon("i-ext"))),
        i.checked === true && i.s ? h("p", { class: "ni-s" }, i.s) : null,
        i.stale ? h("p", { class: "card-note" }, "המקור לא היה זמין בבדיקה האחרונה; פרטי הפרסום נשמרו מבדיקה קודמת.") : null,
        i.pdf ? sourceLink({ title: i.t, url: i.pdf }, "קריאת PDF כאן", { class: "btn sm" }) : null, newsSaveButton(i)));
    }
  };
  source.addEventListener("change", () => { f.source = source.value; draw(); });
  lang.addEventListener("change", () => { f.lang = lang.value; draw(); });
  controls.append(h("label", null, "מקור", source), h("label", null, "שפה", lang));
  main.append(controls, bar, count, list); draw();
  if (!ctx.keep) window.scrollTo(0, 0);
};

/* חברותא · לימוד יומי: תניא יומי (חלוקה וטקסט מ־Sefaria, קה״ת) ולוח תורה אור ולקוטי תורה תשפ״ז */
const LUACH_PDF = "https://chabad.info/wp-content/uploads/2026/10/10-10-2026-17-36-06-%D7%9E%D7%95%D7%A8%D7%94-%D7%A9%D7%99%D7%A2%D7%95%D7%A8-%D7%AA%D7%A9%D7%A4%D7%96-%D7%9C%D7%94%D7%A4%D7%A6%D7%94-1.pdf";
const HE_FMT = new Intl.DateTimeFormat("he-u-ca-hebrew-nu-latn", { day: "numeric", month: "long", year: "numeric" });
const HE_MONTH = { "סיוון": "סיון", "אב": "מנחם אב", "חשון": "חשוון" };
const HE_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function parseIso(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); }
function heParts(d) {
  const p = Object.fromEntries(HE_FMT.formatToParts(d).map(x => [x.type, x.value]));
  return { y: +p.year, m: HE_MONTH[p.month] || p.month, d: +p.day };
}
function heNum(n) {
  if (n === 15) return "ט״ו"; if (n === 16) return "ט״ז";
  const vals = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
  let s = ""; for (const [v, c] of vals) while (n >= v) { s += c; n -= v; }
  return s.length > 1 ? s.slice(0, -1) + "״" + s.slice(-1) : s + "׳";
}
function heLabel(d) { const p = heParts(d); return `${heNum(p.d)} ${p.m} ${heNum(p.y % 1000)}`.replace("ה׳", ""); }

/* תורה אור ולקוטי תורה: הטקסט נטען בחלקים (data/tolt-<n>.js, ב־K פסקאות לחלק) רק כשקוראים */
function dlyLoadTolt(i) {
  const name = "tolt-" + i;
  if (D.chunks[name]) return Promise.resolve(D.chunks[name]);
  if (D.loading[name]) return D.loading[name];
  D.loading[name] = new Promise((res, rej) => {
    (D.waiting[name] = D.waiting[name] || []).push(res);
    const s = document.createElement("script");
    s.src = `data/${name}.js`; s.async = true;
    s.onerror = () => { delete D.loading[name]; rej(new Error("לא ניתן לטעון " + s.src)); };
    document.head.append(s);
  });
  return D.loading[name];
}
function dlySeg(i) { const T = D.chunks.daily && D.chunks.daily.tolt; if (!T) return null; const c = D.chunks["tolt-" + Math.floor(i / T.K)]; return c ? c[i % T.K] : null; }
const DLY_PARTS = new Set(["שיר השירים", "ראש השנה", "דרושים לשבת שובה", "יום כיפור", "סוכות", "דרושים לשמיני עצרת", "מגלת אסתר", "פרשת זכור"]);
function dlyPart(he) { return he.startsWith("הוספות") || DLY_PARTS.has(he) ? he : "פרשת " + he; }
/* פסקה: הטקסט מ־Sefaria אחרי ניקוי (רק <b> וסימני עמוד ⟦דף,טור⟧) — נבנה כצמתים, בלי innerHTML */
function dlyPara(s, opts) {
  const p = h("p", { class: "daily-p", id: opts && opts.id ? opts.id : undefined });
  let bold = null;
  for (const tok of s.split(/(<\/?b>|⟦[^⟧]*⟧)/)) {
    if (!tok) continue;
    if (tok === "<b>") { bold = h("b"); p.append(bold); continue; }
    if (tok === "</b>") { bold = null; continue; }
    if (tok.startsWith("⟦")) {
      const label = tok.slice(1, -1);
      const page = window.DailyAnchors && window.DailyAnchors.parsePage(label);
      p.append(h("span", { class: "daily-pg", title: "עמוד בספר", id: page ? window.DailyAnchors.luachPageId(page) : undefined }, label));
      continue;
    }
    (bold || p).append(tok);
  }
  return p;
}

VIEWS.daily = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page daily"; main.textContent = "";
  document.title = "לימוד יומי · חברותא";
  const DA = window.DailyAnchors;
  const todayIso = iso(new Date());
  let parsed = DA ? DA.parseDailyQuery(q, todayIso) : { d: q.get("d"), t: q.get("t") === "luach" ? "luach" : "tanya", ch: null, p: null, pg: null, m: null, sec: "la", explicitDate: /^\d{4}-\d{2}-\d{2}$/.test(q.get("d") || "") };
  let W;
  try { W = await loadChunk("daily"); } catch (e) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את הלימוד היומי"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  let day = parsed.d || todayIso;
  let tab = parsed.t === "luach" || parsed.t === "rambam" ? parsed.t : "tanya";
  let tanyaChap = null;
  const body = h("div", { class: "daily-body" });
  const head = h("div", { class: "daily-head" });
  const dailyHash = (withTarget) => {
    const qq = {};
    if (day !== iso(new Date())) qq.d = day;
    if (tab !== "tanya") qq.t = tab;
    if (withTarget && DA) Object.assign(qq, DA.hashQuery({ t: tab, d: day, sec: parsed.sec, ch: parsed.ch, p: parsed.p, pg: parsed.pg, m: parsed.m, n: tanyaChap && tanyaChap.n }, iso(new Date())));
    return mkHash(["daily"], qq);
  };
  const go = (d, t) => { day = d ?? day; tab = t ?? tab; parsed = { ...parsed, ch: null, p: null, pg: null, m: null, explicitDate: true }; tanyaChap = null; quietHash(dailyHash(false)); draw(); };
  const shift = n => { const d = parseIso(day); d.setDate(d.getDate() + n); go(iso(d)); };
  function focusDailyTarget() {
    if (!DA) return false;
    const id = DA.dailyTargetId({ t: tab, p: parsed.p, pg: parsed.pg, m: parsed.m }, tanyaChap);
    const el = id && document.getElementById(id);
    if (!el) return false;
    scrollToEl(el, true);
    requestAnimationFrame(() => scrollToEl(el, false, "auto"));
    return true;
  }
  async function resolveTanyaTarget() {
    if (!DA || tab !== "tanya" || !parsed.ch) return;
    tanyaChap = DA.resolveTanyaChapter(W.chaps, parsed);
    if (!tanyaChap) return;
    let T;
    try { T = await loadChunk("tanya"); } catch (e) { return; }
    if (!ctx.alive()) return;
    const found = DA.findTanyaDay(W.days, T.segs, tanyaChap.ci, parsed.p, parsed.explicitDate ? day : null, todayIso);
    if (!found || !found.date) return;
    if (!parsed.explicitDate) {
      day = found.date;
      if (day !== iso(new Date())) q.set("d", day);
      else q.delete("d");
      quietHash(dailyHash(true));
    }
  }
  async function draw() {
    const d = parseIso(day), hp = heLabel(d);
    head.textContent = "";
    head.append(
      h("div", { class: "daily-date" }, h("b", null, `יום ${HE_DAYS[d.getDay()]}, ${hp}`), h("span", null, d.toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric" }))),
      h("div", { class: "daily-nav" },
        h("button", { class: "btn sm", onclick: () => shift(-1) }, "היום הקודם"),
        h("button", { class: "btn sm", onclick: () => go(iso(new Date())) }, "היום"),
        h("button", { class: "btn sm", onclick: () => shift(1) }, "היום הבא"),
        h("input", { type: "date", class: "daily-pick", value: day, "aria-label": "בחירת תאריך", onchange: e => e.target.value && go(e.target.value) })),
      h("div", { class: "chips", role: "group", "aria-label": "סוג הלימוד" },
        ...[["tanya", "תניא יומי"], ["luach", "תורה אור ולקוטי תורה"], ...(tab === "rambam" ? [["rambam", "רמב״ם יומי"]] : [])].map(([k, l]) => h("button", { class: "fchip", "aria-pressed": tab === k, onclick: () => go(null, k) }, l))));
    body.textContent = "";
    if (tab === "rambam") {
      body.append(h("div", { class: "empty" }, h("b", null, "רמב״ם יומי עדיין אינו בקורא"), "אפשר לקשר לתניא או לתורה אור ולקוטי תורה, לפרק ולפסקה או לדף."));
      return;
    }
    if (tab === "tanya") await drawTanya(d); else await drawLuach(d);
  }
  async function drawTanya(d) {
    const rec = W.days[day];
    if (!rec) { body.append(h("div", { class: "empty" }, h("b", null, "אין נתוני תניא יומי לתאריך הזה"), `הנתונים בטווח ${W.first} עד ${W.last}.`)); return; }
    const [a, b, label, heDate] = rec;
    body.append(h("h2", { class: "daily-h" }, "תניא יומי"), h("p", { class: "daily-label" }, label));
    const holder = h("div", { class: "tanya-text", dir: "rtl" }, h("p", { class: "card-note" }, "טוען את הטקסט…"));
    body.append(holder);
    let T; try { T = await loadChunk("tanya"); } catch (e) { holder.textContent = "לא ניתן לטעון את הטקסט: " + e.message; return; }
    if (!ctx.alive() || tab !== "tanya" || day !== iso(d)) return;
    holder.textContent = "";
    let last = -1;
    for (let i = a; i < b; i++) {
      const [ci, txt] = T.segs[i];
      const pn = DA ? DA.tanyaParaNumber(T.segs, i) : null;
      if (ci !== last) { holder.append(h("h3", { class: "tanya-ch", id: DA ? DA.tanyaChapterId(ci) : undefined }, W.chaps[ci])); last = ci; }
      holder.append(h("p", { class: "tanya-p", id: DA && pn ? DA.tanyaParaId(ci, pn) : undefined }, txt));
    }
    body.append(h("p", { class: "card-note" }, `החלוקה היומית והטקסט: ${T.source}. הקטע של היום הוא מנקודת ההתחלה של היום עד נקודת ההתחלה של היום הבא. התאריך נקבע לפי חצות הלילה.`));
  }
  async function drawLuach(d) {
    const hp = heParts(d);
    const find = (p) => W.luach.find(r => r[0] === p.y && r[1] === p.m && r[2] === p.d);
    const r = find(hp);
    const TL = W.tolt;
    body.append(h("h2", { class: "daily-h" }, "תורה אור ולקוטי תורה"));
    if (!r) body.append(h("div", { class: "empty" }, h("b", null, "אין שורה בלוח לתאריך הזה"), "הלוח מכסה מכ״ג תשרי תשפ״ז עד כ״ב תשרי תשפ״ח."));
    else if (!r[4]) body.append(h("p", { class: "daily-label" }, "הלוח אינו מציין לימוד ליום זה."));
    else {
      const rec = TL && TL.days[`${r[0]}|${r[1]}|${r[2]}`];
      if (!rec) {
        body.append(h("p", { class: "daily-label" }, `${r[4]} · ${r[5]}`),
          h("p", { class: "daily-sub" }, `${r[6]} עמודים` + (r[7] ? ` · תחילת הקטע: ${r[7]}` : "")),
          h("p", { class: "daily-note" }, "הטקסט של הקטע הזה לא נמצא בנוסח שב־Sefaria" + (TL && TL.missing.length ? " (ראו ברשימת החסרים למטה)" : "") + ". אפשר ללמוד מן הספר או מן הלוח המקורי."));
      } else await drawTolt(TL, r, rec, d);
    }
    // השבוע הקרוב
    const next = [];
    for (let i = 1; i <= 7; i++) { const dd = new Date(d); dd.setDate(dd.getDate() + i); const rr = find(heParts(dd)); if (rr) next.push([dd, rr]); }
    if (next.length) {
      body.append(h("h3", { class: "daily-h3" }, "הימים הבאים"));
      const tb = h("table", { class: "tree-tbl" }, h("thead", null, h("tr", null, ...["תאריך", "מיקום", "עמודים", "תחילת הקטע"].map(t => h("th", null, t)))));
      const tbd = h("tbody");
      for (const [dd, rr] of next) tbd.append(h("tr", null, h("td", null, h("a", { href: mkHash(["daily"], { d: iso(dd), t: "luach" }) }, `${rr[2] ? heNum(rr[2]) : ""} ${rr[1]}`)), h("td", null, rr[4] ? `${rr[4]} · ${rr[5]}` : "אין לימוד בלוח"), h("td", null, rr[6]), h("td", null, rr[7])));
      tb.append(tbd); body.append(h("div", { class: "tbl-wrap" }, tb));
    }
    body.append(h("p", { class: "card-note" }, "הלוח: \"מורה שיעור בתורה אור ולקוטי תורה, ה׳תשפ״ז\" (לוח להפצה). הלימוד היומי מתחיל למחרת שמחת תורה ונמשך שנה, וכל יום מסתיים בנקודת ההתחלה של היום הבא. הפרטים כפי שהם בלוח: שם הפרשה (או \"שה״ש\" לשיר השירים ו\"מג״א\" למגילת אסתר), ספר ודף (פרק,עמוד), מספר העמודים והמילים הראשונות. ",
      h("a", { href: LUACH_PDF, target: "_blank", rel: "noopener" }, "הלוח המקורי (PDF)"), "."));
    if (TL && TL.missing.length) body.append(h("details", { class: "daily-missing" }, h("summary", null, `ימים בלוח שאין להם טקסט באתר (${TL.missing.length})`),
      h("ul", null, TL.missing.map(x => h("li", null, x)))));
  }

  /* הקטע של היום: הכותרת, הטקסט (נטען לפי הצורך מ־data/tolt-<n>.js), הקישורים לעבודה שלנו, המקור והרישיון, והמעבר בין הימים */
  async function drawTolt(TL, r, rec, d) {
    const [a0, a1, b0, b1, mids, pc, pe, note, cut, mid] = rec;
    const m0 = TL.maam[mids[0]], node = TL.nodes[m0[0]];
    const box = h("section", { class: "daily-tolt", "aria-label": "הקטע של היום" });
    const meta = h("div", { class: "daily-tolt-head" },
      h("p", { class: "daily-book" }, `${node[0]} · ${dlyPart(node[1])}`),
      h("ul", { class: "daily-maams" }, mids.map((mi, k) => h("li", null, k === 0 && mid ? h("span", { class: "daily-mh-c" }, "המשך ") : null, TL.maam[mi][1]))),
      h("p", { class: "daily-sub" }, `מדף ${pc} עד ${pe} · ${r[6]} עמודים לפי הלוח · תחילת הקטע: ״${r[7].replace(/\s*\(עד [^)]*\)\s*$/, "")}״`),
      note ? h("p", { class: "daily-note" }, note + ".") : null,
      cut ? h("p", { class: "daily-note" }, `הלוח אינו ממשיך מכאן ביום אחר, ולכן סוף הקטע נקבע לפי מספר העמודים שבלוח: ${cut === "maamar" ? "עד סוף המאמר" : "עד סוף הפסקה"}.`) : null);
    if (node[4]) meta.append(h("p", { class: "daily-nikud" },
      h("a", { href: node[4], target: "_blank", rel: "noopener" }, `לנוסח המנוקד והמפוסק של ${node[0]} ${dlyPart(node[1])} — חסידות בהירה`),
      h("small", null, " (קובץ PDF לכל הפרשה, באתר שלהם; עם פתיחת ראשי התיבות)")));
    box.append(meta);
    const holder = h("div", { class: "daily-text", dir: "rtl", lang: "he" }, h("p", { class: "card-note" }, "טוען את הטקסט…"));
    box.append(holder);
    body.append(box);
    const need = new Set(); for (let i = Math.floor(a0 / TL.K); i <= Math.floor(Math.max(a0, b1 ? b0 : b0 - 1) / TL.K); i++) need.add(i);
    try { await Promise.all([...need].map(dlyLoadTolt)); } catch (e) { holder.textContent = "לא ניתן לטעון את הטקסט: " + e.message; return; }
    if (!ctx.alive() || tab !== "luach" || day !== iso(d)) return;
    holder.textContent = "";
    // הכותרת של המאמר הראשון: ״המשך״ כשהקטע מתחיל באמצע מאמר
    let last = -1, paraN = 0;
    const end = b1 ? b0 : b0 - 1;
    for (let i = a0; i <= end; i++) {
      const [mi, html] = dlySeg(i);
      let s = html;
      if (i === b0 && b1) s = s.slice(0, b1);
      if (i === a0 && a1) s = s.slice(a1);
      if (mi !== last) {
        const cont = i === a0 && mid;
        holder.append(h("h3", { class: "daily-mh", id: DA ? DA.luachMaamarId(mi) : undefined }, cont ? h("span", { class: "daily-mh-c" }, "המשך ") : null, TL.maam[mi][1]));
        last = mi;
      }
      if (s.replace(/⟦[^⟧]*⟧|<[^>]+>/g, "").trim()) { paraN++; holder.append(dlyPara(s, { id: DA ? DA.luachParaId(paraN) : undefined })); }
    }
    // הקישורים לעבודה שלנו — רק התאמות לפי ספר + עמוד (או ספר + חלק + ד״ה)
    const groups = [];
    for (const mi of mids) {
      const out = { bi: [], map: [] };
      for (const [kind, label, href, q] of TL.links[mi] || []) {
        const a = h("a", Array.isArray(href) ? { href: mkHash(href, q || {}) } : { href }, label.replace(/^ביארנו: /, ""));
        (kind === "chain" ? out.bi : out.map).push(a);
      }
      const ids = TL.core[mi] || [];
      if (ids.length && S.core) {
        const seen = new Set();
        for (const doc of S.core.docs) if ((doc.members || []).some(x => ids.includes(x)) && !seen.has(doc.id)) {
          seen.add(doc.id);
          out.bi.push(h("a", { href: mkHash(["biur", doc.id], {}) }, doc.title));
        }
        for (const id of ids) if (S.core.nodes.some(n => n.id === id)) out.map.push(h("a", { href: mkHash(["item", id], {}) }, "במפת המקורות של פרשת בראשית"));
      }
      if (out.bi.length || out.map.length) groups.push([mi, out]);
    }
    if (groups.length) {
      const lb = h("aside", { class: "daily-links", "aria-label": "מה כבר עשינו על המאמרים של היום" }, h("h3", null, "באתר על המאמרים של היום"));
      for (const [mi, out] of groups) {
        lb.append(h("div", { class: "daily-lk" }, h("p", { class: "daily-lk-t" }, TL.maam[mi][1]),
          out.bi.length ? h("div", { class: "daily-lk-row" }, h("span", { class: "daily-lk-k" }, "ביארנו"), h("ul", null, out.bi.map(a => h("li", null, a)))) : null,
          out.map.length ? h("div", { class: "daily-lk-row" }, h("span", { class: "daily-lk-k map" }, "מופה בעץ הידע"), h("ul", null, out.map.map(a => h("li", null, a)))) : null));
      }
      box.append(lb);
    }
    const sref = "https://www.sefaria.org/" + encodeURIComponent(node[2].replace(/ /g, "_")).replace(/%2C/g, ",") + "?lang=he";
    box.append(h("p", { class: "card-note daily-src" }, `הטקסט: ${TL.source} · רישיון `, h("bdi", null, TL.license === "CC-BY-NC" ? "CC BY-NC" : TL.license), " · ", h("bdi", null, "© Kehot Publication Society"), " · ",
      h("a", { href: sref, target: "_blank", rel: "noopener" }, "החלק הזה ב־Sefaria"),
      `. ${TL.nikud ? "" : "הטקסט בלי ניקוד: " + TL.nikud_note} הקטע של היום הוא מנקודת ההתחלה שבלוח עד ההתחלה הבאה באותו ספר; הסימנים [דף,טור] הם עמודי הספר כפי שהם בנוסח שב־Sefaria.`));
    // מעבר בין הימים
    const prevD = parseIso(day); prevD.setDate(prevD.getDate() - 1);
    const nextD = parseIso(day); nextD.setDate(nextD.getDate() + 1);
    const lab = dd => { const rr = W.luach.find(x => { const p = heParts(dd); return x[0] === p.y && x[1] === p.m && x[2] === p.d; }); return rr && rr[4] ? `${rr[4]} ${rr[5]}` : "אין לימוד בלוח"; };
    box.append(h("nav", { class: "daily-pager", "aria-label": "היום הקודם והבא" },
      h("button", { class: "btn sm", onclick: () => shift(-1) }, h("small", null, "היום הקודם"), h("span", null, lab(prevD))),
      h("button", { class: "btn sm", onclick: () => shift(1) }, h("small", null, "היום הבא"), h("span", null, lab(nextD)))));
  }
  main.append(learnCrumbs("לימוד יומי"), h("h1", { class: "page-title" }, "לימוד יומי"), head, body);
  await resolveTanyaTarget();
  if (!ctx.alive()) return;
  await draw();
  if (!focusDailyTarget() && !ctx.keep) window.scrollTo(0, 0);
};

function treeNativeContents(T, b) {
  const native = T.nativeBooks?.[String(b)], book = T.books[b];
  if (!native || !book) return null;
  const parts = native.parts.map(part => h("details", { class: "books-native-part" },
    h("summary", null, part.title + " · " + part.units.length + " יחידות"),
    h("ol", { class: "books-contents" }, ...part.units.map(([title, url, page]) => h("li", null,
      treeSourceLink(title, url, { author: T.rebbeim[book[0]], book: book[1], page }),
      page ? h("small", { class: "muted" }, "ע׳ " + page) : null)))));
  return h("section", { class: "books-native", "aria-label": "סדר הספר במקור" },
    h("h2", null, "לימוד לפי סדר הספר"),
    h("p", { class: "muted" }, native.count + " יחידות לפי סדר ספריית חב״ד. מהדורות דפוס עשויות להיות שונות."),
    ...parts);
}

/* חברותא · עץ הידע: איפה נמצאים כל המאמרים, השיחות, האגרות והרשימות של רבותינו נשיאינו (מהבעש״ט ועד הרבי).
   רבנים → סדרות (הרשם, עם הכרכים ותוכנם) → ספרים → יחידות. וגם: מיפוי הפרשות הקרובות. */
const TREE_GEN = [0, 0, 1, 2, 3, 4, 5, 6, 7];
const TREE_WHERE = w => !w ? null : w.startsWith("hb:") ? { t: "היברובוקס", u: "https://hebrewbooks.org/" + w.slice(3) } : w === "cl" ? { t: "ספריית חב״ד", u: "" } : null;
const treeUrl = u => u.startsWith("cl:") ? "https://www.chabadlibrary.org/books/" + u.slice(3) : u.startsWith("mm:") ? "https://maamarim.com/maamar.html?id=" + u.slice(3) : u;
function treeSourceLink(label, url, info = {}) {
  const normalized = sourceURL(treeUrl(String(url || "")));
  // טקסט מלא בספרייה (fulltext.js): הכותרת פותחת את הקורא באתר, והמקור נשאר בקישור קטן לידה
  let read = typeof ftHashFor === "function" ? (ftHashFor(String(info.text || "")) || ftHashFor(String(url || ""))) : null;
  if (read && info.textView) read = ftTextHref(read);   // תוצאת חיפוש דיגיטלית נפתחת בטקסט, לא בסריקה
  if (read) return h("span", { class: "ft-pair" }, h("a", { href: read, class: "ft-in", title: "קריאת הטקסט המלא באתר" }, label), normalized ? sourceLink({ ...info, title: info.title || label, url: normalized.href }, icon("i-ext"), { class: "ft-src", title: "המקור", "aria-label": "המקור: " + label }) : null);
  const link = normalized ? sourceLink({ ...info, title: info.title || label, url: normalized.href }, label) : label;
  if (info.badge && normalized && ["pdf", "hebrewbooks", "drive"].includes(sourceTarget(normalized.href)?.kind)) return h("span", { class: "ft-pair" }, link, " ", h("span", { class: "src-badge", title: "אין לנו טקסט דיגיטלי ליחידה הזו: נפתח צילום המקור" }, "סריקה"));
  // מפת הקורא עוד לא נטענה (העמוד לא חיכה ל-ftReady): כשהיא נטענת, הקישור מוחלף באותה מתכונת — הכותרת לקורא באתר, המקור בקישור קטן
  if (link instanceof Node && ftMayMap(info.text, url)) ftWhenReady(link, () => { const up = treeSourceLink(label, url, info); if (up?.classList?.contains("ft-pair") && up.querySelector(".ft-in") && link.parentNode) link.replaceWith(up); });
  return link;
}
/** סוג יחידת עץ לפי מה שהיא פותחת: digital = יש לה טקסט בקורא; scan = רק צילום (היברובוקס / PDF / דרייב); other = שאר הקישורים או בלי קישור */
function treeUnitKind(T, i) {
  const u = treeRow(T, i); if (!u) return "other";
  if (typeof ftHashFor === "function" && (ftHashFor(String(u[9] || "")) || ftHashFor(String(u[8] || "")))) return "digital";
  const n = sourceURL(treeUrl(String(u[8] || "")));
  return n && ["pdf", "hebrewbooks", "drive"].includes(sourceTarget(n.href)?.kind) ? "scan" : "other";
}
/** תוצאות יחידות עץ עם בורר ״טקסט דיגיטלי / סריקות / הכול״ (ברירת מחדל: טקסט דיגיטלי; אם אין — הכול, עם תווית ״סריקה״). o.limit, o.extraDigital */
function treeSrcResults(T, hits, o = {}) {
  const kinds = hits.map(i => treeUnitKind(T, i));
  const by = k => hits.filter((_, j) => kinds[j] === k);
  const dig = by("digital"), scan = by("scan"), oth = by("other");
  const nDig = dig.length || o.extraDigital || 0, nAll = hits.length;
  let src = o.src === "scan" || o.src === "all" || o.src === "digital" ? o.src : (nDig ? "digital" : "all");
  const root = h("div", { class: "src-results" });
  const draw = () => {
    const chips = h("div", { class: "fbar src-bar", role: "group", "aria-label": "מה להציג בתוצאות" });
    for (const [v, l, n] of [["digital", "טקסט דיגיטלי", nDig], ["scan", "סריקות", scan.length], ["all", "הכול", nAll]])
      chips.append(h("button", { type: "button", class: "fchip", "aria-pressed": src === v, onclick: () => { src = v; o.onChange?.(v); draw(); } }, l, h("small", null, n.toLocaleString("he"))));
    const list = src === "digital" ? dig : src === "scan" ? scan : dig.concat(scan, oth);
    const note = !o.src && !nDig && nAll ? h("p", { class: "muted" }, "אין תוצאות בטקסט דיגיטלי — מוצגים הקישורים לסריקות ולמקורות, ולכל סריקה יש תווית ״סריקה״.") : src === "digital" && nAll > nDig ? h("p", { class: "muted" }, `מוצג הטקסט הדיגיטלי. עוד ${(nAll - nDig).toLocaleString("he")} יחידות שיש להן רק סריקה או מקור חיצוני — בכפתורים ״סריקות״ ו״הכול״.`) : null;
    const shownList = o.limit ? list.slice(0, o.limit) : list;
    root.replaceChildren(chips, note, shownList.length ? treeTable(T, shownList, true, { textView: true, badge: true }) : h("p", { class: "muted" }, "אין תוצאות בבחירה הזו."));
    o.after?.(list, src);
  };
  draw();
  return root;
}
const TREE_PAGE = 150;

/* ---- היחידות בחלקים: data/tree-u<k>.js = {s: מזהה ראשון, u: [יחידות]} (build_app.py: write_tree_chunks) ---- */
const treePart = k => loadChunk("tree-u" + k);
const treePartOf = (T, i) => { const P = T.parts; let lo = 0, hi = P.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m][0] <= i) lo = m; else hi = m - 1; } return lo; };
/** יחידה לפי מזהה — רק מחלק שכבר נטען */
function treeRow(T, i) { const c = D.chunks["tree-u" + treePartOf(T, i)]; return c ? c.u[i - c.s] : null; }
/** טוען את החלקים שבהם המזהים האלה */
function treeEnsure(T, ids) { return Promise.all([...new Set(ids.map(i => treePartOf(T, i)))].map(treePart)); }
/** מזהי היחידות של ספר (טוען את החלק שלו) */
async function treeBookIds(T, b) {
  const k = T.bookPart[b]; if (k == null || k < 0) return [];
  const c = await treePart(k), out = [];
  c.u.forEach((u, j) => { if (u[0] === b) out.push(c.s + j); });
  return out;
}

function treeHead(main, title, crumbs, lede) {
  const nav = h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["tree"]) }, "עץ וזמן"));
  for (const [t, href] of crumbs) nav.append(h("span", null, "›"), href ? h("a", { href }, t) : h("span", null, t));
  main.append(crumbs.length ? nav : null, h("h1", { class: "page-title" }, title), lede ? h("p", { class: "lede" }, lede) : null);
}
function treeDot(r) { return h("i", { class: "dot", style: `--gc:${gcol(TREE_GEN[r] ?? -1)}` }); }

VIEWS.tree = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page tree"; main.textContent = "";
  document.title = "עץ הידע · חברותא";
  if (rest[0] === "k") return treeKabbalah(main, rest.slice(1), q, ctx);
  if (rest[0] === "m") return treePlaces(main, rest.slice(1), q, ctx);
  let T;
  try { T = await loadChunk("tree"); } catch (e) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את עץ הידע"), String(e.message || e))); return; }
  if (typeof ftReady === "function") await ftReady();   // קישורי ״קריאה בספר״ ליחידות שיש להן טקסט מלא
  if (!ctx.alive()) return;
  if (T.series && typeof booksRegisterCatalog === "function") {
    try { booksRegisterCatalog(T, await loadChunk("book-catalog")); } catch (_) { /* The original tree remains usable if the optional shelf index is unavailable. */ }
    if (!ctx.alive()) return;
  }
  if (!T._ix) {   // אינדקס: ספרים לפי רבי (היחידות עצמן — בחלקים, data/tree-u<k>.js, נטענות לפי הצורך)
    T._booksOf = new Map();
    T.books.forEach((b, i) => { const author = typeof booksAuthor === "function" ? booksAuthor(T,i) : b[0]; (T._booksOf.get(author) || T._booksOf.set(author, []).get(author)).push(i); });
    T._ix = true;
  }
  const [kind, id] = rest;
  if (kind === "k") return treeKabbalah(main, rest.slice(1), q, ctx);
  if (kind === "r") return treeRebbe(main, T, +id, q);
  if (kind === "b") return treeBook(main, T, +id, q, ctx);
  if (kind === "p") { go(mkHash(["parsha", decodeURIComponent(id || "")]), true); return; }   // כתובת ישנה → עמוד הפרשה
  if (kind === "y") return treeYear(main, T, id, q, ctx);
  return treeHome(main, T, q, ctx);
};

/* שנות חיים ונשיאות המקובלות, לציר הדורות. שנות היחידות (כשיש) נפתחות לפי דרישה מ־data/tree-years.js. */
const TREE_REBBE_SPAN = [[5458, 5520], [5460, 5533], [5505, 5573], [5534, 5588], [5549, 5626], [5594, 5643], [5621, 5680], [5640, 5710], [5662, 5754]];
const TREE_TIME_PREVIEW = 8;
const TREE_TIME_DECADE_PREVIEW = 10;
const treeYearLabel = y => (typeof hebYear === "function" ? hebYear(y) : String(y));
const treeDecade = y => Math.floor(Number(y) / 10) * 10;
const treeTimeFmt = n => Number(n || 0).toLocaleString("he");
const treeTimeBooks = (T, r) => T.series.filter(s => s.r === r).length;
const treeTimeYearTotal = row => row.slice(1).reduce((a, b) => a + (b || 0), 0);

function treeTimeBins(Y, rebbe) {
  const bins = new Map();
  for (const row of Y.rows || []) {
    const n = rebbe == null ? treeTimeYearTotal(row) : (row[rebbe + 1] || 0);
    if (!n) continue;
    const d = treeDecade(row[0]);
    bins.set(d, (bins.get(d) || 0) + n);
  }
  return [...bins.entries()].sort((a, b) => a[0] - b[0]);
}

function treeTimeScale(n, max) {
  const pct = max > 0 ? Math.max(n > 0 ? 6 : 0, Math.round(100 * n / max)) : 0;
  return h("span", { class: "tree-time-scale", "aria-hidden": "true" }, h("i", { style: { width: pct + "%" } }));
}

function treeTimeSummary({ dot, name, years, units, books, scale }) {
  const meta = [];
  if (units != null) meta.push(treeTimeFmt(units) + " יחידות");
  if (books != null) meta.push(treeTimeFmt(books) + " ספרים");
  return h("summary", { class: "tree-time-row" },
    dot || null,
    h("b", { class: "tree-time-name" }, name),
    years ? h("small", { class: "tree-time-yrs" }, years) : null,
    h("span", { class: "tree-time-meta" }, meta.join(" · ")),
    scale || null);
}

function treeTimeExclusive(root, sel) {
  root.addEventListener("toggle", ev => {
    const t = ev.target;
    if (t === root || !t.open || !t.matches(sel)) return;
    root.querySelectorAll(sel + "[open]").forEach(d => { if (d !== t) d.open = false; });
  }, true);
}

function treeTimeMore(rest, label) {
  const box = h("div", { hidden: true });
  for (const node of rest) box.append(node);
  const btn = h("button", { class: "btn tree-time-more", type: "button" }, label);
  btn.addEventListener("click", () => { box.hidden = false; btn.remove(); });
  return [box, btn];
}

function treeTimeDecadeList(Y, bins, max, opts) {
  const limit = (opts && opts.limit != null) ? opts.limit : TREE_TIME_DECADE_PREVIEW;
  const wrap = h("div", { class: "tree-time-sub" });
  const item = (d, n) => {
    const label = treeYearLabel(d) + "–" + treeYearLabel(d + 9);
    const det = h("details", { class: "tree-time-dec" });
    det.append(treeTimeSummary({ name: label, units: n, scale: treeTimeScale(n, max) }));
    const panel = h("div", { class: "tree-time-panel" });
    det.append(panel);
    det.addEventListener("toggle", () => {
      if (!det.open || panel.dataset.ready) return;
      panel.dataset.ready = "1";
      const years = [];
      for (const row of Y.rows || []) {
        if (treeDecade(row[0]) !== d) continue;
        const nY = (opts && opts.rebbe != null) ? (row[opts.rebbe + 1] || 0) : treeTimeYearTotal(row);
        if (nY) years.push([row[0], nY]);
      }
      if (!years.length) { panel.append(h("p", { class: "muted" }, "אין יחידות עם שנה בעשור זה.")); return; }
      const chips = h("div", { class: "tree-time-chips" });
      for (const [y, nY] of years) {
        chips.append(h("a", { class: "fchip", href: mkHash(["tree", "y", y]) }, treeYearLabel(y), h("small", null, treeTimeFmt(nY))));
      }
      panel.append(chips, h("p", { class: "tree-time-links" }, h("a", { href: mkHash(["tree", "y", d + "-" + (d + 9)]) }, "לסיכום העשור ←")));
    });
    return h("li", null, det);
  };
  const ol = h("ol", { class: "tree-time-list", "aria-label": "עשורים" });
  for (const [d, n] of bins.slice(0, limit)) ol.append(item(d, n));
  wrap.append(ol);
  const rest = bins.slice(limit);
  if (rest.length) {
    const more = h("ol", { class: "tree-time-list", hidden: true, "aria-label": "עשורים נוספים" });
    for (const [d, n] of rest) more.append(item(d, n));
    const btn = h("button", { class: "btn tree-time-more", type: "button" }, "הצג עוד " + treeTimeFmt(rest.length) + " עשורים");
    btn.addEventListener("click", () => { more.hidden = false; btn.remove(); });
    wrap.append(more, btn);
  }
  return wrap;
}

function treeTimeSection(T, Y) {
  const dated = Y && Y.rows && Y.rows.length;
  const wrap = h("section", { class: "tree-time", "aria-label": "ציר זמן" },
    h("div", { class: "sec-h" }, h("h2", null, "ציר הזמן")),
    h("p", { class: "muted tree-time-note" },
      dated
        ? `${treeTimeFmt(Y.dated)} יחידות עם שנה ידועה, מ${treeYearLabel(Y.ymin)} עד ${treeYearLabel(Y.ymax)}. פתחו דור כדי לראות עשורים.`
        : "פתחו דור כדי לראות את העשורים שלו."));
  const list = h("div", { class: "tree-time-gens" });
  const units = [];
  for (let r = 0; r < 9; r++) units.push((T.rcount[r] || {}).n || 0);
  const maxU = Math.max(1, ...units);
  for (let r = 0; r < 9; r++) {
    const name = T.rebbeim[r]; if (!name) continue;
    const span = TREE_REBBE_SPAN[r];
    const nDated = dated ? Y.rows.reduce((a, row) => a + (row[r + 1] || 0), 0) : 0;
    const det = h("details", { class: "tree-time-gen" });
    det.append(treeTimeSummary({
      dot: treeDot(r),
      name,
      years: span ? treeYearLabel(span[0]) + "–" + treeYearLabel(span[1]) : "",
      units: units[r],
      books: treeTimeBooks(T, r),
      scale: treeTimeScale(units[r], maxU)
    }));
    const panel = h("div", { class: "tree-time-panel" });
    det.append(panel);
    det.addEventListener("toggle", () => {
      if (!det.open || panel.dataset.ready) return;
      panel.dataset.ready = "1";
      const bins = dated ? treeTimeBins(Y, r) : [];
      if (nDated && nDated < units[r]) {
        panel.append(h("p", { class: "muted" }, treeTimeFmt(nDated) + " יחידות עם שנה בקטלוג. השאר מופיעות בדפי הספרים בלי שנה."));
      } else if (!nDated) {
        panel.append(h("p", { class: "muted" }, "אין שנה בקטלוג לרוב היחידות של הדור הזה. אפשר לפתוח את דף הספרים."));
      }
      if (bins.length) panel.append(treeTimeDecadeList(Y, bins, Math.max(1, ...bins.map(x => x[1])), { rebbe: r }));
      panel.append(h("p", { class: "tree-time-links" }, h("a", { href: mkHash(["tree", "r", r]) }, "לדף " + name + " ←")));
    });
    list.append(det);
  }
  if (Y && Y.undated) {
    list.append(h("div", { class: "tree-time-undated", role: "note" },
      h("b", { class: "tree-time-name" }, "לא מתוארך"),
      h("small", { class: "tree-time-yrs" }, "לפי דור, בדפי הספרים"),
      h("span", { class: "tree-time-meta" }, treeTimeFmt(Y.undated) + " יחידות"),
      treeTimeScale(Y.undated, Math.max(maxU, Y.undated))));
  }
  treeTimeExclusive(list, "details.tree-time-gen");
  wrap.append(list);
  if (dated) {
    const all = treeTimeBins(Y, null);
    const allDet = h("details", { class: "tree-time-all" });
    allDet.append(h("summary", { class: "tree-time-all-sum" }, "כל העשורים", h("small", null, treeTimeFmt(all.length) + " עשורים")));
    const allPanel = h("div", { class: "tree-time-panel" });
    allDet.append(allPanel);
    allDet.addEventListener("toggle", () => {
      if (!allDet.open || allPanel.dataset.ready) return;
      allPanel.dataset.ready = "1";
      allPanel.append(treeTimeDecadeList(Y, all, Math.max(1, ...all.map(x => x[1])), {}));
    });
    wrap.append(allDet);
  }
  return wrap;
}

function treeTimeGroupUnits(T, ids) {
  const groups = new Map();
  for (const i of ids) {
    const u = treeRow(T, i); if (!u) continue;
    const bk = T.books[u[0]];
    const r = typeof booksAuthor === "function" ? booksAuthor(T, u[0]) : (bk && bk[0]);
    let byBook = groups.get(r);
    if (!byBook) { byBook = new Map(); groups.set(r, byBook); }
    let list = byBook.get(u[0]);
    if (!list) { list = []; byBook.set(u[0], list); }
    list.push(i);
  }
  return groups;
}

function treeTimeUnitList(T, ids) {
  const box = h("div", { class: "tree-time-units" });
  let page = 0;
  const draw = () => {
    const shown = ids.slice(0, (page + 1) * TREE_TIME_PREVIEW);
    const ol = h("ol", { class: "tree-time-ulist" });
    for (const i of shown) {
      const u = treeRow(T, i); if (!u) continue;
      const bk = T.books[u[0]];
      ol.append(h("li", null,
        treeSourceLink(u[2] || "(ללא כותרת)", u[8], { author: T.rebbeim[bk[0]], book: bk[1], page: u[4], text: u[9] }),
        h("div", { class: "muted sm" }, [bk && bk[1], u[5], u[4] ? "עמ׳ " + u[4] : ""].filter(Boolean).join(" · "))));
    }
    box.replaceChildren(ol);
    if (shown.length < ids.length) {
      box.append(h("p", null, h("button", { class: "btn tree-time-more", type: "button", onclick: () => { page++; draw(); } },
        "הצג עוד (" + treeTimeFmt(ids.length - shown.length) + ")")));
    }
  };
  draw();
  return box;
}

function treeTimeBookAccordions(T, groups) {
  const wrap = h("div", { class: "tree-time-sub" });
  const rebbes = [...groups.keys()].sort((a, b) => (a ?? 99) - (b ?? 99));
  const addBooks = (parent, byBook) => {
    const books = [...byBook.entries()].sort((a, b) => b[1].length - a[1].length);
    const node = (b, list) => {
      const name = (T.books[b] || [])[1] || ("ספר " + b);
      const det = h("details", { class: "tree-time-book" });
      det.append(treeTimeSummary({ name, units: list.length }));
      const panel = h("div", { class: "tree-time-panel tree-time-clip" });
      det.append(panel);
      det.addEventListener("toggle", () => {
        if (!det.open || panel.dataset.ready) return;
        panel.dataset.ready = "1";
        panel.append(treeTimeUnitList(T, list), h("p", { class: "tree-time-links" }, h("a", { href: mkHash(["tree", "b", b]) }, "לדף הספר ←")));
      });
      return det;
    };
    const first = books.slice(0, TREE_TIME_PREVIEW);
    for (const [b, list] of first) parent.append(node(b, list));
    const rest = books.slice(TREE_TIME_PREVIEW);
    if (rest.length) parent.append(...treeTimeMore(rest.map(([b, list]) => node(b, list)), "הצג עוד " + treeTimeFmt(rest.length) + " ספרים"));
  };
  if (rebbes.length <= 1) { addBooks(wrap, groups.get(rebbes[0]) || new Map()); return wrap; }
  for (const r of rebbes) {
    const byBook = groups.get(r);
    const n = [...byBook.values()].reduce((a, l) => a + l.length, 0);
    const det = h("details", { class: "tree-time-gen" });
    det.append(treeTimeSummary({ dot: treeDot(r), name: T.rebbeim[r] || "לא ידוע", units: n, books: byBook.size }));
    const panel = h("div", { class: "tree-time-panel" });
    det.append(panel);
    det.addEventListener("toggle", () => {
      if (!det.open || panel.dataset.ready) return;
      panel.dataset.ready = "1";
      addBooks(panel, byBook);
    });
    wrap.append(det);
  }
  treeTimeExclusive(wrap, ":scope > details.tree-time-gen");
  return wrap;
}

async function treeYearFillPanel(panel, T, Y, y1, y2, ctx) {
  const ids = [];
  for (let y = y1; y <= y2; y++) {
    const list = (Y.ids && Y.ids[String(y)]) || [];
    if (list.length) ids.push(...list);
  }
  if (!ids.length) { panel.append(h("p", { class: "muted" }, "אין יחידות עם שנה בטווח הזה.")); return; }
  try { await treeEnsure(T, ids); } catch (e) {
    panel.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את היחידות"), String(e.message || e)));
    return;
  }
  if (ctx && !ctx.alive()) return;
  panel.append(treeTimeBookAccordions(T, treeTimeGroupUnits(T, ids)));
}

async function treeYear(main, T, range, q, ctx) {
  const raw = decodeURIComponent(range || "");
  const m = /^(\d{4})(?:-(\d{4}))?$/.exec(raw);
  if (!m) { main.append(h("div", { class: "empty" }, "לא נמצא")); return; }
  const y1 = +m[1], y2 = m[2] ? +m[2] : y1;
  const title = y1 === y2 ? treeYearLabel(y1) : treeYearLabel(y1) + "–" + treeYearLabel(y2);
  document.title = title + " · עץ וזמן · חברותא";
  treeHead(main, title, [[title, null]], `${title} · יחידות בעץ שיש להן שנה בקטלוג.`);
  const wait = h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען סיכום לפי שנה…");
  main.append(wait);
  let Y;
  try { Y = await loadChunk("tree-years"); } catch (e) {
    wait.replaceWith(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את ציר הזמן"), String(e.message || e)));
    return;
  }
  if (ctx && !ctx.alive()) return;
  const yearRows = [];
  let total = 0;
  for (let y = y1; y <= y2; y++) {
    const n = ((Y.ids && Y.ids[String(y)]) || []).length;
    if (n) { yearRows.push([y, n]); total += n; }
  }
  wait.remove();
  main.append(h("p", { class: "muted tree-time-note" }, treeTimeFmt(total) + " יחידות. פתחו שנה או ספר כדי לראות כותרות."));
  if (y1 === y2) {
    const panel = h("div", { class: "tree-time" });
    const loading = h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען יחידות…");
    panel.append(loading);
    main.append(panel);
    await treeYearFillPanel(panel, T, Y, y1, y2, ctx);
    loading.remove();
    window.scrollTo(0, 0);
    return;
  }
  const max = Math.max(1, ...yearRows.map(x => x[1]));
  const list = h("div", { class: "tree-time-gens" });
  for (const [y, n] of yearRows) {
    const det = h("details", { class: "tree-time-gen" });
    det.append(treeTimeSummary({ name: treeYearLabel(y), units: n, scale: treeTimeScale(n, max) }));
    const panel = h("div", { class: "tree-time-panel" });
    det.append(panel);
    det.addEventListener("toggle", async () => {
      if (!det.open || panel.dataset.ready) return;
      panel.dataset.ready = "1";
      panel.append(h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען יחידות…"));
      await treeYearFillPanel(panel, T, Y, y, y, ctx);
      panel.querySelector(".loading")?.remove();
    });
    list.append(det);
  }
  treeTimeExclusive(list, "details.tree-time-gen");
  main.append(list);
  window.scrollTo(0, 0);
}

async function treeHome(main, T, q, ctx) {
  document.title = "עץ וזמן · חברותא";
  treeHead(main, "עץ וזמן", [], `${T.nunits.toLocaleString("he")} יחידות · ${T.series.length} סדרות, מהבעש״ט עד הרבי.`);
  let kabCounts;
  const timeSlot = h("div", { class: "tree-time-slot" }, h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען את ציר הזמן…"));
  main.append(timeSlot);
  main.append(pageInfo(
    `קטלוג המיקום של תורת רבותינו נשיאינו: לכל יחידה — ספר, כרך, עמוד ושנה, וקישור למקום שבו היא נמצאת ברשת. העץ נבנה מספריית חב״ד, ממפתחות הכרכים בהיברובוקס, מ־maamarim.com ומקונטרסי קה״ת; רשימת הסדרות והכרכים הושלמה מחב״דפדיה.`,
    `עדכון אחרון: ${T.built.split("-").reverse().join(".")}. מוצגים רישומי הקטלוג והמקורות שנאספו. רישום כרך או קישור לעותק אינם אישור להשלמת המיפוי או הטקסט.`,
    h("p", null, "הספרים שלמטה מסודרים מהבעש״ט עד הרבי. ", h("a", { href: mkHash(["learn"]) }, "לשערי הלימוד ←"))));
  // חיפוש בכותרות
  const inp = h("input", { type: "search", class: "tree-q", placeholder: "חיפוש ד״ה או כותרת בכל העץ…", value: q.get("q") || "", "aria-label": "חיפוש בעץ הידע" });
  const res = h("div", { class: "tree-res" });
  let seq = 0;
  const doSearch = async () => {
    const s = inp.value.trim(), my = ++seq; res.textContent = "";
    quietHash(mkHash(["tree"], s ? { q: s } : {}));
    if (s.length < 2) return;
    res.append(h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "מחפש בכל העץ…"));
    let hits;
    try { hits = await treeSearch(T, s, 300); } catch (e) { res.replaceChildren(h("p", { class: "muted" }, "לא ניתן לטעון את אינדקס החיפוש: " + (e.message || e))); return; }
    if (my !== seq) return;
    if (typeof ftReady === "function") await ftReady();
    if (my !== seq) return;
    res.replaceChildren(h("p", { class: "muted" }, hits.length >= 300 ? "300 התוצאות הראשונות" : `${hits.length} תוצאות`), treeSrcResults(T, hits, {}));
  };
  let tmo; inp.addEventListener("input", () => { clearTimeout(tmo); tmo = setTimeout(doSearch, 250); });
  main.append(h("div", { class: "tree-search" }, inp), res);
  // הרבנים
  const grid = h("div", { class: "tree-grid" });
  T.rebbeim.forEach((name, r) => {
    if (r >= 9 || name === "קבלה") return;
    const { n, g: cnt } = T.rcount[r] || { n: 0, g: {} };
    const ser = T.series.filter(s => s.r === r);
    const vols = ser.reduce((a, s) => a + (typeof s.nv === "number" ? s.nv : 0), 0);
    grid.append(h("a", { class: "tree-card", href: mkHash(["tree", "r", r]) },
      h("div", { class: "tc-h" }, treeDot(r), h("b", null, name)),
      h("div", { class: "tc-n" }, h("span", null, h("strong", null, n.toLocaleString("he")), " יחידות"), h("span", null, h("strong", null, ser.length), " סדרות"), vols ? h("span", null, h("strong", null, vols), " כרכים") : null),
      h("div", { class: "tc-g" }, Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([g, v]) => h("span", { class: "chip mute" }, `${g} ${v.toLocaleString("he")}`)))));
  });
  main.append(h("div", { class: "sec-h" }, h("h2", null, "ספרי רבותינו נשיאינו")), grid);
  main.append(h("div", { class: "sec-h" }, h("h2", null, "ספרי הקבלה — מקורות קודמים")),
    h("a", { class: "tree-card", href: mkHash(["tree", "k"]) }, h("div", { class: "tc-h" }, h("b", null, "עץ הקבלה")),
      (kabCounts = h("div", { class: "tc-n" }, h("span", null, "זהר · תקו״ז · ע״ח · פע״ח · פרדס · של״ה · שער הכוונות · שער הפסוקים · ספר יצירה · ועוד")))));
  let kabShelf = T.series.some(s => s.r === 9) ? h("p", { class: "muted" }, h("a", { href: mkHash(["tree", "r", 9]) }, "ספרי קבלה לקריאה ←")) : null;
  if (kabShelf) main.append(kabShelf);
  // הפרשות — לפי ספר
  const ps = Object.keys(T.pcount || {});
  if (ps.length) {
    main.append(h("div", { class: "sec-h" }, h("h2", null, "מיפוי הפרשות")),
      pageInfo("כל היחידות בעץ שנאמרו בשבת הפרשה או בשבוע שלה, מסודרות תחתיה, או שהד״ה שלהן פותח בפסוק מן הפרשה או מן ההפטרה."));
    const list = S.core.parshiyot || [];
    for (const b of [...new Set(list.map(x => x.b || "בראשית"))]) {
      const these = list.filter(x => (x.b || "בראשית") === b && (T.pcount[x.n] || x.home));
      if (!these.length) continue;
      main.append(h("h3", { class: "sub-h" }, "ספר " + b),
        h("div", { class: "chips" }, these.map(x => h("a", { class: "fchip", href: mkHash(["parsha", x.n]) }, "פרשת " + x.n, T.pcount[x.n] ? h("small", null, T.pcount[x.n]) : null))));
    }
  }
  // מועדים, נ״ך ותחומים
  main.append(h("div", { class: "sec-h" }, h("h2", null, "מפות לפי מקום")),
    h("p", { class: "muted" }, "מה שאינו על פרשה: לכל מועד ויום בלוח חב״ד, לכל ספר בנביאים ובכתובים (לפי הפסוק שהמאמר פותח בו), ולמאמרי חז״ל, לסידור ולספרים לפי ענינים."),
    h("a", { class: "tree-card", href: mkHash(["tree", "m"]) }, h("div", { class: "tc-h" }, h("b", null, "מועדים · נ״ך · תחומים")),
      h("div", { class: "tc-n" }, h("span", null, "ראש השנה · סוכות · חנוכה · פורים · פסח · שבועות · י״ט כסלו · י״ב תמוז · תהלים · ישעיה · שיר השירים · מאמרי חז״ל · ועוד"))));
  if (q.get("q")) doSearch();
  (async () => {
    let Y = null, K = null;
    try { [Y, K] = await Promise.all([loadChunk("tree-years").catch(() => null), loadChunk("kabbalah").catch(() => null)]); } catch (_) {}
    if (ctx && !ctx.alive()) return;
    timeSlot.replaceChildren(treeTimeSection(T, Y));
    if (K && kabCounts) {
      kabCounts.replaceChildren(
        h("span", null, h("strong", null, Number(K.nunits || 0).toLocaleString("he")), " יחידות רשומות"),
        h("span", null, h("strong", null, (K.works || []).length.toLocaleString("he")), " ספרים"),
        h("span", null, h("strong", null, Number(K.total || 0).toLocaleString("he")), " הפניות"));
    }
  })();
}

function treeRebbe(main, T, r, q) {
  const name = T.rebbeim[r];
  if (!name) { main.append(h("div", { class: "empty" }, "לא נמצא")); return; }
  document.title = name + " · עץ הידע · חברותא";
  treeHead(main, name, [[name, null]], null);
  main.append(pageInfo("רישומי הכרכים והעותקים המקושרים מוצגים בנפרד. שיוך לסדרה מבוסס על מזהה מקור מפורש; מקורות ששיוכם טרם אומת נשארים ברשימה נפרדת."));
  const ser = T.series.filter(s => s.r === r);
  const workGroups = typeof booksGroups === "function" ? booksGroups(T).filter(g => g.r === r) : null;
  main.append(h("div", { class: "sec-h" }, h("h2", null, "סדרות הספרים"), h("span", { class: "chip mute" }, ser.length)));
  for (const s of ser) {
    const seriesId = T.series.indexOf(s);
    const det = h("details", { class: "tree-ser", open: q.get("s") === String(seriesId) });
    const avail = [s.cl ? "ספריית חב״ד" : null, s.hb ? `היברובוקס (${s.hb})` : null, s.col && s.col.length ? `חב״ד און ליין (${s.col.length})` : null].filter(Boolean).join(" · ") || "לא אותר ברשת";
    const sc = { "מכוסה": "acc", "חלקי": "warn", "ממתין לאיסוף": "warn", "לא ברשת": "bad" }[s.stt] || "mute";
    det.append(h("summary", null, h("b", null, s.n), h("span", { class: "muted" }, ` · ${s.g || ""}${s.inventory?.length ? " · " + s.inventory.length + " רישומי קטלוג" : ""}${s.source_count ? " · " + s.source_count + " מקורות מקושרים" : ""} · ${avail}${s.hb ? ` · מפתחות סריקה ${s.hbi}/${s.hb}` : ""} `), s.stt ? h("span", { class: "chip " + sc }, s.stt) : null));
    if (s.st) det.append(h("p", null, s.st));
    if (s.pub) det.append(h("p", { class: "muted" }, "הוצאה: " + s.pub));
    if (s.notes) det.append(h("p", { class: "muted" }, s.notes));
    if (s.inventory?.length) det.append(h("details", {class:"books-inventory"}, h("summary",null,"רשימת רישומי הכרכים והמהדורות (" + s.inventory.length + ")"), h("ol",null,...s.inventory.map(title=>h("li",null,title)))));
    const work = workGroups?.find(g => g.id === "g:s:" + seriesId);
    if (work) det.append(h("p", null, h("a", { href: mkHash(booksPath(work.id)) }, "בחירת כרך, מהדורה ומקור"),
      h("span", { class: "muted" }, " · " + work.unitBooks.reduce((sum, b) => sum + (T.bcount[b] || 0), 0).toLocaleString("he") + " יחידות מקוטלגות")));
    if (s.cl) det.append(h("p", null, treeSourceLink(ftHashFor("cl:" + s.cl) ? "קריאה במהדורה הדיגיטלית" : "קריאה בספריית חב״ד", "cl:" + s.cl, { title: s.n, author: name, book: s.n })));
    const structure = s.vols.filter(v => v[3]?.confirmed === false);
    if (structure.length) det.append(h("details",null,h("summary",null,"תיאור מבנה הסדרה"),h("ul",null,...structure.map(v=>h("li",null,v[0]+" · "+v[1])))));
    if (s.vols.some(v=>v[3]?.confirmed !== false)) {
      const tb = h("tbody");
      for (const [volumeId, [v, c, w, meta]] of s.vols.entries()) {
        if (meta?.confirmed === false) continue;
        const W = meta ? (meta.confirmed ? {t:meta.source_key?.startsWith("h:")?"היברובוקס":meta.source_key?.startsWith("cl:")?"ספריית חב״ד":"חב״ד און ליין",u:meta.url}:null) : TREE_WHERE(w);
        const path = meta?.key ? ["books","e",seriesId,...meta.key.split(":")] : ["books","v",seriesId,volumeId];
        tb.append(h("tr", null, h("td", null, h("a", { href: mkHash(path) }, v || s.n)), h("td", null, c), h("td", null, W ? (W.u ? treeSourceLink(W.t, W.u, { title: s.n + " · " + v, author: name, book: s.n }) : W.t) : h("span", { class: "muted" }, "רישום מבנה · שיוך מקור בבדיקה"))));
      }
      det.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" }, h("thead", null, h("tr", null, h("th", null, "כרך"), h("th", null, "תוכן"), h("th", null, "ברשת"))), tb)));
    }
    if (!s.vols.length) det.append(h("p", null, h("a", { href: mkHash(["books", "s", seriesId]) }, "הספר במדף הספרים")));
    if (s.col && s.col.length && s.inventory_status !== "registered_sources_only") {
      const ul = h("ul", { class: "tree-col" });
      for (const [t, u] of s.col) ul.append(h("li", null, treeSourceLink(t, "https://media.col.org.il/files/uploads/original/" + u, { author: name, book: s.n })));
      det.append(h("p", { class: "muted" }, "קובצי PDF לקריאה — מאגר האינדקסים של חב״ד און ליין:"), ul);
    }
    if (s.url && /chabadlibrary\.org\/books\//.test(s.url)) { if (!s.cl) det.append(h("p", null, treeSourceLink(ftHashFor(s.url) ? "קריאה במהדורה הדיגיטלית" : "קריאה בספריית חב״ד", s.url, { title: s.n, author: name, book: s.n }))); }
    else if (s.url) det.append(h("p", null, h("a", { href: s.url, target: "_blank", rel: "noopener" }, "הערך בחב״דפדיה ", icon("i-ext"))));
    main.append(det);
  }
  const bks = (T._booksOf.get(r) || []).map(b => [b, T.bcount[b] || 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  main.append(h("div", { class: "sec-h" }, h("h2", null, workGroups ? "מקורות נוספים — שיוך לסדרה בבדיקה" : "יחידות בעץ לפי ספר")));
  const ul = h("ul", { class: "tree-books" });
  if (typeof booksGroups === "function") {
    for (const group of workGroups.filter(g => g.id.startsWith("g:b:") && !g.collection && g.unitBooks.some(b => T.bcount[b]))) {
      const n = group.unitBooks.reduce((sum, b) => sum + (T.bcount[b] || 0), 0);
        ul.append(h("li", null, h("a", { href: mkHash(booksPath(group.id)) }, group.name), h("span", { class: "muted" }, " · " + group.entries.length + " כרכים, מהדורות ומקורות · " + n.toLocaleString("he") + " יחידות"), group.authorReview ? h("p",{class:"books-note"},booksAuthorReview(T,group.authorReview)) : null));
    }
  } else for (const [b, n] of bks) ul.append(h("li", null, h("a", { href: mkHash(["tree", "b", b]) }, T.books[b][1]), h("span", { class: "muted" }, ` · ${T.books[b][2]} · ${n.toLocaleString("he")}`)));
  main.append(ul);
  const references = workGroups?.filter(g=>g.collection?.kind === "source_index") || [];
  if (references.length) main.append(h("h2",null,"מפתחות ומאגרי מאמרים"),h("ul",null,...references.map(g=>h("li",null,h("a",{href:mkHash(booksPath(g.id))},g.name)))));
  window.scrollTo(0, 0);
}

async function treeBook(main, T, b, q, ctx) {
  const bk = T.books[b];
  if (!bk) { main.append(h("div", { class: "empty" }, "לא נמצא")); return; }
  const [, originalName, src] = bk, entry = typeof booksEntry === "function" ? booksEntry(T,b) : null, r = entry?.r ?? bk[0];
  const collection = entry?.collection, name = collection?.name || originalName;
  document.title = name + " · עץ הידע · חברותא";
  treeHead(main, name, [[T.rebbeim[r] || "אוספי פרסומים", r >= 0 ? mkHash(["tree", "r", r]) : null], [name, null]], `${T.rebbeim[r] || ""} · מקור: ${src}`);
  if (collection?.kind === "publisher_collection") main.append(h("p", { class: "books-note" }, "אוסף של " + collection.count + " קובצי פרסום נפרדים מאתר קה״ת — מאמרים, שיחות ותדפיסים. קה״ת היא ההוצאה לאור; הרישום אינו ספר אחד ולא נקבע לו מחבר אחד."));
  if (collection?.kind === "source_index") main.append(h("p",{class:"books-note"},"זהו מפתח של "+collection.count+" רישומי מקורות, ולא כרך מודפס אחד."));
    const authorReview = typeof booksEntry === "function" ? booksEntry(T,b)?.authorReview : null;
    if (authorReview) main.append(h("p",{class:"books-note"},booksAuthorReview(T,authorReview)));
  const unitAuthorNote = entry ? booksUnitAuthorNote(T,entry) : "";
  if (unitAuthorNote) main.append(h("p",{class:"books-note"},unitAuthorNote));
  main.append(h("p", null, h("a", { href: mkHash(["books", "b", b]) }, "דפדוף בספר במדף הספרים")));
  const wait = h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען את יחידות הספר…");
  main.append(wait);
  let all;
  try { all = await treeBookIds(T, b); await loadKabCiters(); } catch (e) { wait.replaceWith(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את יחידות הספר"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  wait.remove();
  const inp = h("input", { type: "search", class: "tree-q", placeholder: "סינון בספר…", value: q.get("f") || "" });
  const box = h("div");
  let page = 0;
  const draw = () => {
    const f = inp.value.trim();
    const ids = f ? all.filter(i => { const u = treeRow(T, i); return (u[2] + " " + u[3] + " " + u[6] + " " + u[7] + " " + u[5]).includes(f); }) : all;
    box.textContent = "";
    const shown = ids.slice(0, (page + 1) * TREE_PAGE);
    box.append(h("p", { class: "muted" }, `${ids.length.toLocaleString("he")} יחידות`), treeTable(T, shown, false));
    if (shown.length < ids.length) box.append(h("button", { class: "btn", onclick: () => { page++; draw(); } }, "הצג עוד"));
  };
  inp.addEventListener("input", () => { page = 0; quietHash(mkHash(["tree", "b", b], inp.value ? { f: inp.value } : {})); draw(); });
  const native = treeNativeContents(T, b); if (native) main.append(native);
  main.append(h("div", { class: "tree-search" }, inp), box);
  draw();
  window.scrollTo(0, 0);
}

/** חיפוש בכותרות כל העץ (data/tree-t.js נטען בחיפוש הראשון): כל המילים בכותרת, עד max תוצאות; טוען את החלקים של התוצאות */
async function treeSearch(T, s, max = 300) {
  const titles = await loadChunk("tree-t");
  const nz = x => String(x).replace(/["״]/g, "\"").replace(/['׳]/g, "'").replace(/[\u0591-\u05C7]/g, "");   // גרשיים וניקוד — בלי הבדל
  const words = nz(s).trim().split(/\s+/).filter(Boolean), hits = [];
  if (!words.length) return hits;
  for (let i = 0; i < titles.length && hits.length < max; i++) { const t = nz(titles[i]); if (words.every(w => t.includes(w))) hits.push(i); }
  await treeEnsure(T, hits);
  return hits;
}

function treeTable(T, ids, showBook, opts = {}) {
  const citers = KAB_CITERS || { byUrl: {}, byCiting: {} };
  const tb = h("tbody");
  for (const i of ids) {
    const u = treeRow(T, i); if (!u) continue;
    const bk = T.books[u[0]];
    const tags = [u[6] ? "פרשת " + u[6] : "", u[7]].filter(Boolean).join(" · ");
    const uk = u[8] || "";
    const recs = (uk && citers.byUrl[uk]) || [];
    const citeCell = recs.length ? h("td", null, recs.length.toLocaleString("he") + " הפניות לקבלה",
      h("div", { class: "muted sm citing-list" }, ...recs.slice(0, 6).flatMap((r, j) => [j ? "; " : "", (r.work ? r.work + " · " : "") + (r.match || "")]))) : h("td", null, "");
    tb.append(h("tr", null,
      showBook ? h("td", null, treeDot(typeof booksAuthor === "function" ? booksAuthor(T,u[0]) : bk[0]), " ", h("a", { href: mkHash(["tree", "b", u[0]]) }, bk[1])) : null,
      h("td", null, treeSourceLink(u[2] || "(ללא כותרת)", u[8], { author: T.rebbeim[bk[0]], book: bk[1], page: u[4], text: u[9], textView: opts.textView, badge: opts.badge }), u[3] ? h("div", { class: "muted sm" }, u[3]) : null),
      h("td", null, T.genres[u[1]]), h("td", null, u[5]), h("td", null, u[4]), h("td", null, tags), citeCell));
  }
  return h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" },
    h("thead", null, h("tr", null, showBook ? h("th", null, "ספר") : null, h("th", null, "כותרת / ד״ה"), h("th", null, "סוג"), h("th", null, "שנה"), h("th", null, "עמוד"), h("th", null, "פרשה / מועד"), h("th", null, "איזכורים"))), tb));
}

/* ---------- עמוד פרשה: אותה תבנית של ספר הביאורים בבראשית (reader.js: libraryList) — רשימה עם עמודת הפסוק, כותרת, מספר הפריטים,
   הפתיחה וקישור ל״שרשרת הדורות״; ואחריה ״בשלב ב׳״ ומיפוי המקורות מן העץ. במצב ״חקר״ — מבטי החקר של הפרשה (research.js) ---------- */
VIEWS.parsha = async function (rest, q, ctx) {
  const p = rest[0] || "";
  if (!p || p === S.home) { go(mkHash(["biurim"], Object.fromEntries([...q].filter(([k]) => k !== "mode"))), true); return; }
  Aside.detach?.();
  const main = $("#view");
  if (typeof ftReady === "function") { await ftReady(); if (!ctx.alive()) return; }
  if (hasDocs(p)) {
    setPar(p);
    if (MODE === "research") { await Workspace.render(main, q, ctx); if (!ctx.keep) window.scrollTo(0, 0); return; }
  }
  main.className = "main lib tree"; main.textContent = "";
  let T;
  main.append(h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען את פרשת " + p + "…"));
  try {
    T = await loadChunk("parsha");
    const n = (T.order || []).indexOf(p);
    T.rows = T.rows || {};
    if (n >= 0 && T.counts?.[p] && !T.rows[p]) T.rows[p] = await loadChunk("parsha-" + n);   // רק המיפוי של הפרשה הזו
  } catch (e) { main.replaceChildren(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את נתוני הפרשה"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  main.textContent = "";
  parshaPage(main, T, p);
  if (!ctx.keep) window.scrollTo(0, 0);
};
/* ---------- סינון לפי פסוק: התאמת פסוק מרשימת הפסוקים לשורות מיפוי המקורות (שדה 7 = הפסוקים שהד״ה פותח בהם) ---------- */
const vfTokens = vv => String(vv || "").split(/[;,]/).map(t => t.trim()).filter(Boolean);
const vfNorm = s => String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/[״"'׳.,:;()\[\]־–-]/g, " ").replace(/\s+/g, " ").trim();
const vfInc = s => vfNorm(s).replace(/\s+\S*ת[א-ת][א-ת]\S*$/, "").replace(/\s+(גו|וגו|כו)$/, "").trim();
const vfKeys = x => [x.ref, x.book && !String(x.ref).startsWith(x.book + " ") ? x.book + " " + x.ref : null].filter(Boolean);
const vfId = x => x.book + "|" + x.ref;
/* לכל פסוק — קבוצת אינדקסי השורות שפותחות בו. פסוק חוזר (אותה פתיחה בכמה פסוקים, כמו ״כבשים בני שנה״ בנשא):
   כשהמיפוי רשם את השורה רק תחת חלק מהפסוקים החוזרים, מצרפים גם שורות שפותחות באותן מילים ונרשמו תחת פסוק חוזר אחר. */
function verseRowIndex(sb, rows) {
  const all = [...(sb.stage || []), ...(sb.reeh || [])];
  const map = new Map();
  for (const x of all) {
    const keys = vfKeys(x);
    const hit = r => vfTokens(r[7]).some(t => keys.includes(t));
    const idx = new Set(); rows.forEach((r, i) => { if (hit(r)) idx.add(i); });
    if (idx.size < x.n) {
      const inc = vfInc(x.incipit);
      const grp = all.filter(y => vfInc(y.incipit) === inc);
      if (grp.length > 1 && inc.length >= 4) {
        const gc = new Set(grp.flatMap(vfKeys));
        rows.forEach((r, i) => { if (!idx.has(i) && vfInc(r[3]).startsWith(inc) && vfTokens(r[7]).some(t => gc.has(t))) idx.add(i); });
      }
    }
    map.set(vfId(x), idx);
  }
  return map;
}
function stageBlock(sb, p, vf) {
  if (!sb || (!sb.stage.length && !sb.reeh.length)) return null;
  const live = !!(vf && vf.enabled);
  const li = x => {
    const body = [h("span", { class: "sb-inc" }, "״" + x.incipit + "״"), " ", h("span", { class: "sb-ref" }, "— " + x.label)];
    if (!live) return h("li", null, ...body, h("span", { class: "sb-n" }, x.n + (x.n === 1 ? " מאמר" : " מאמרים")));
    const k = (vf.index.get(vfId(x)) || new Set()).size;
    const btn = h("button", { type: "button", class: "sb-btn", "data-vf": vfId(x), "aria-pressed": "false", disabled: !k,
      title: k ? "סינון המקורות שלמטה לפסוק " + x.label : "אין במקורות שלמטה יחידה שפותחת בפסוק זה",
      onclick: () => vf.toggle(vfId(x), true) }, ...body,
      h("span", { class: "sb-n" }, k ? k + (k === 1 ? " מקור" : " מקורות") : "אין מקור ממופה"));
    return h("li", null, btn);
  };
  const tor = sb.stage.filter(x => !x.haftarah), haf = sb.stage.filter(x => x.haftarah);
  const list = xs => h("ul", { class: "sb-list" + (live ? " sb-click" : "") }, xs.map(li));
  return h("section", { class: "stageb" + (live ? " sb-filter" : ""), id: "stage-b", "aria-labelledby": "sb-h" },
    h("h2", { id: "sb-h" }, live ? "סינון לפי פסוק בפרשה" : "פסוקים עם מאמרים בפרשה"),
    live ? h("p", { class: "sb-lede" }, `פסוקים בפרשת ${p} שיש עליהם מאמרים בעץ הידע. לחיצה על פסוק מסננת את טבלת ״המקורות בעץ הידע״ שלמטה ומציגה רק את המאמרים והשיחות שפותחים בו; לחיצה חוזרת על אותו פסוק, או ״הצג הכול״, מחזירה את כל המקורות.`)
      : h("p", { class: "sb-lede" }, `פסוקים בפרשת ${p} שיש עליהם מאמרים בעץ הידע.`),
    pageInfo(`פסוקים בפרשת ${p} שיש עליהם מאמרים בעץ הידע, ואינם בשרשראות שכבר התבארו.`),
    tor.length ? list(tor) : null,
    haf.length ? [h("p", { class: "sb-sub" }, "מן ההפטרה"), list(haf)] : null,
    sb.reeh.length ? [h("p", { class: "sb-sub" }, "לאלול / הפטרת ראה"), h("p", { class: "sb-note" }, "פסוקים מן ההפטרה שנקראת גם בשבת ראה; מאמריהם נאמרו בעיקר לאלול ולשבת ראה."), list(sb.reeh)] : null,
    sb.dropped && sb.dropped.length ? h("p", { class: "sb-note" }, "לא נמנו: " + sb.dropped.map(x => `${x.label} (״${x.incipit}״) — ${x.note}`).join("; ") + ".") : null);
}
function parshaPage(main, T, p) {
  const rows = (T.rows || {})[p] || [];
  const D = docsOf(p), chs = D.chain;
  document.title = "פרשת " + p + " · חברותא";
  main.append(...parshaHead(p, {
    lede: chs.length ? null : "עוד אין ביאורים — כאן מיפוי המקורות.",
    stats: [chs.length ? [chs.length, chs.length === 1 ? "שרשרת מבוארת" : "שרשראות מבוארות"] : null, D.nodes.length ? [D.nodes.length, "פריטי מקור"] : null, rows.length ? [rows.length, "מקורות במיפוי"] : null, [(T.stageb?.[p]?.stage || []).length, "פסוקים עם מאמרים"]].filter(x => x && x[0]),
    extra: [chs.length ? continueLink(p) : null, pageInfo(chs.length
      ? `${chs.length === 1 ? "ביאור אחד" : chs.length + " ביאורים"} על דברי רבותינו בפרשת ${p}, לפי סדר הפסוקים. כל ביאור הוא שרשרת מאמרים על פסוק אחד — מה אמר כל רבי, מדור לדור — ולצדו ״שרשרת הדורות״. כל ציטוט מקושר אל מקורו, ואפשר לעבור בין קריאה, קשרים וחקר בלחיצה.`
      : "מיפוי המקורות מעץ הידע: המאמרים, השיחות והאגרות שנאמרו על הפרשה או פותחים בפסוק ממנה.")] }));
  if (chs.length) libraryList(main);            // אותה רשימה של ספר הביאורים (reader.js)
  const sb = (T.stageb || {})[p];
  const vf = { enabled: rows.length > 0, rows, index: null, key: null, item: null, sec: null, toggle: null, set: null };
  if (sb && vf.enabled) {
    vf.index = verseRowIndex(sb, rows);
    const items = [...(sb.stage || []), ...(sb.reeh || [])];
    const q0 = new URLSearchParams((location.hash.split("?")[1]) || "");
    const want = q0.get("verse");
    if (want && items.some(x => vfId(x) === want) && vf.index.get(want)?.size) { vf.key = want; }
    vf.item = k => items.find(x => vfId(x) === k) || null;
  }
  main.append(stageBlock(sb, p, vf));
  if (!rows.length) { main.append(parshaPager(p)); return; }
  main.append(h("div", { class: "sec-h", id: "sources" }, h("h2", null, "המקורות בעץ הידע"), h("span", { class: "tag" }, rows.length)),
    pageInfo(h("p", null, "היחידות מן העץ שנאמרו בשבת הפרשה, מסודרות תחתיה בספרים הערוכים לפי פרשות, או שהד״ה פותח בפסוק מן הפרשה או מן ההפטרה. המיפוי עדיין חלקי בסדרות שנמצאות רק בהיברובוקס (לקוטי שיחות א–כט, תורת מנחם תשמ״ב–תשנ״ב, שיחות קודש, אור התורה בראשית ועוד). ", h("a", { href: mkHash(["tree"]) }, "לעץ הידע כולו"))));
  parshaSources(main, T, p, rows, vf.enabled && vf.index ? vf : null);
  main.append(h("p", { class: "sec-lede" }, h("a", { href: mkHash(["tree", "k", "p", p]) }, `מקורות הקבלה שמצוטטים במאמרים על פרשת ${p} (זהר, כתבי האריז״ל ועוד) ←`)));
  main.append(parshaPager(p));
}

/* ---------- ״איך שויך״: למה כל יחידה נמצאת במפת הפרשה (tree_parsha.py: how), ומה זיהה אותה כשהזיהוי מורחב (fill) ---------- */
const HOW = [
  ["said", "נאמר בשבת הפרשה", "נאמר בשבת שבה קוראים את הפרשה"],
  ["week", "בשבוע הפרשה", "נאמר בימי החול של שבוע הפרשה"],
  ["arr", "מסודר תחת הפרשה", "בספר הערוך לפי פרשות הוא מסודר תחת הפרשה, או בין מאמריה בכרך"],
  ["verse", "פותח בפסוק", "הד״ה פותח בפסוק מן הפרשה"],
  ["haf", "פותח בפסוק מן ההפטרה", "הד״ה פותח בפסוק מן ההפטרה"],
  ["cont", "המשך למאמר שלפניו", "המשך או ביאור למאמר שלפניו בכרך, שהוא במפת הפרשה"],
  ["chain", "בשרשרת מבוארת", "תחנה בשרשרת מבוארת על פסוק מן הפרשה"],
  ["other", "שיוך אחר", "סימן שיוך אחר"],
];
const HOW_BY = Object.fromEntries(HOW.map(x => [x[0], x]));
function howKinds(how) {
  const out = new Set();
  for (const x of String(how || "").split(/;\s*/).filter(Boolean)) {
    out.add(x.startsWith("נאמר בשבת") ? "said" : x.startsWith("בשבוע") ? "week" : x.startsWith("מסודר") ? "arr" : x.startsWith("פותח בפסוק מן ההפטרה") ? "haf"
      : x.startsWith("פותח ב") ? "verse" : x.startsWith("המשך") ? "cont" : x.startsWith("בשרשרת") ? "chain" : "other");
  }
  return [...out];
}
function howCell(how, vv, fill) {
  const ks = howKinds(how);
  const verses = vv ? String(vv).replace(/(\d+):(\d+)/g, (m, a, b) => heNum(+a) + ", " + heNum(+b)) : "";
  return h("td", { class: "how" },
    h("span", { class: "how-chips" }, ks.map(k => h("span", { class: "how-chip" + (fill ? " est" : ""), title: HOW_BY[k][2] }, HOW_BY[k][1]))),
    verses ? h("span", { class: "how-v" }, " " + verses) : null,
    fill ? h("div", { class: "how-fill" }, "זיהוי מורחב: " + fill) : null);
}
function parshaSources(main, T, p, rows, vf) {
  const q = new URLSearchParams((location.hash.split("?")[1]) || "");
  const sel = new Set((q.get("how") || "").split(",").filter(k => HOW_BY[k]));
  let direct = q.get("direct") === "1";
  const kinds = rows.map(r => howKinds(r[6]));
  const cnt = {}; for (const ks of kinds) for (const k of ks) cnt[k] = (cnt[k] || 0) + 1;
  const nEst = rows.filter(r => r[9]).length;
  const box = h("div", { class: "how-results" });
  const bar = h("div", { class: "how-bar", role: "group", "aria-label": "סינון לפי איך שויך" });
  const save = () => { const o = {}; if (sel.size) o.how = [...sel].join(","); if (direct) o.direct = "1"; if (vf && vf.key) o.verse = vf.key; quietHash(mkHash(["parsha", p], o)); };
  let vbar = null;
  if (vf) {
    vbar = h("div", { class: "vf-bar", role: "status", "aria-live": "polite", hidden: !vf.key });
    const syncBtns = () => { for (const b of document.querySelectorAll("#stage-b .sb-btn")) b.setAttribute("aria-pressed", b.dataset.vf === vf.key ? "true" : "false"); };
    const drawVbar = () => {
      const x = vf.key && vf.item(vf.key);
      vbar.hidden = !x;
      if (!x) { vbar.replaceChildren(); return; }
      vbar.replaceChildren(
        h("span", { class: "vf-txt" }, "מסונן לפי הפסוק ", h("b", null, "״" + x.incipit + "״"), " — " + x.label),
        h("button", { type: "button", class: "fchip vf-clear", onclick: () => { vf.set(null, false); } }, "הצג הכול"),
        h("a", { class: "vf-back", href: "#stage-b", onclick: e => { e.preventDefault(); $("#stage-b")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); } }, "חזרה לרשימת הפסוקים"));
    };
    vf.set = (k, scroll) => {
      vf.key = k && vf.index.get(k)?.size ? k : null;
      save(); syncBtns(); drawVbar(); draw();
      if (scroll && vf.key) ($("#sources") || vbar).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };
    vf.toggle = (k, scroll) => vf.set(vf.key === k ? null : k, scroll && vf.key !== k);
  }
  const drawBar = () => {
    bar.replaceChildren(
      h("span", { class: "how-lbl" }, "איך שויך:"),
      h("button", { class: "fchip", "aria-pressed": !sel.size, onclick: () => { sel.clear(); save(); drawBar(); draw(); } }, "הכול", h("small", null, rows.length)),
      ...HOW.filter(([k]) => cnt[k]).map(([k, l, d]) => h("button", { class: "fchip", title: d, "aria-pressed": sel.has(k), onclick: () => { sel.has(k) ? sel.delete(k) : sel.add(k); save(); drawBar(); draw(); } }, l, h("small", null, cnt[k]))),
      nEst ? h("label", { class: "how-direct" }, h("input", { type: "checkbox", checked: direct, onchange: e => { direct = e.target.checked; save(); draw(); } }), ` רק שיוך ישיר (בלי ${nEst} בזיהוי מורחב)`) : null);
  };
  const draw = () => {
    box.textContent = "";
    const vset = vf && vf.key ? vf.index.get(vf.key) : null;
    const xs0 = rows.filter((r, i) => (!sel.size || kinds[i].some(k => sel.has(k))) && (!direct || !r[9]) && (!vset || vset.has(i)));
    box.append(h("p", { class: "muted how-count", "aria-live": "polite" }, xs0.length === rows.length ? `${rows.length.toLocaleString("he")} יחידות` : `${xs0.length.toLocaleString("he")} מתוך ${rows.length.toLocaleString("he")} יחידות`));
    if (!xs0.length) { box.append(h("div", { class: "empty" }, vset ? "אין יחידות שפותחות בפסוק הזה בסינון ״איך שויך״ הנוכחי." : "אין יחידות בסינון הזה.")); return; }
    const by = new Map(); for (const x of xs0) (by.get(x[0]) || by.set(x[0], []).get(x[0])).push(x);
    for (const [r, xs] of [...by].sort((a, b) => a[0] - b[0])) {
      box.append(h("div", { class: "sec-h sub" }, h("h3", null, treeDot(r), " ", T.rebbeim[r] || "לא שויך"), h("span", { class: "tag mute" }, xs.length)));
      const tb = h("tbody");
      xs.sort((a, b) => String(a[2]).localeCompare(String(b[2]), "he") || String(a[4] || "").localeCompare(String(b[4] || ""), "he") || pgNum(a[5]) - pgNum(b[5]));
      for (const [, g, book, t0, y, pg, how, vv, url, fill, text] of xs) {
        const t = treeT(t0);
        // מזהה טקסט מקומי מאומת (שדה 11, רשות): הכותרת פותחת את הקורא באתר, והסריקה נשארת כקישור משני
        tb.append(h("tr", null, h("td", null, treeSourceLink(t, url, { author: T.rebbeim[r], book, page: pg, text: text || undefined })), h("td", null, book), h("td", null, g), h("td", null, y), h("td", null, pg ? "ע׳ " + pg : ""), howCell(how, vv, fill)));
      }
      box.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" }, h("thead", null, h("tr", null, h("th", null, "כותרת / ד״ה"), h("th", null, "ספר"), h("th", null, "סוג"), h("th", null, "שנה"), h("th", null, "עמוד"), h("th", null, "איך שויך"))), tb)));
    }
    chvStackTables(box);
  };
  main.append(h("details", { class: "how-legend" }, h("summary", null, "מה פירוש ״איך שויך״?"),
    h("ul", null, HOW.filter(([k]) => cnt[k]).map(([, l, d]) => h("li", null, h("b", null, l), " — ", d)),
      nEst ? h("li", null, h("span", { class: "how-chip est" }, "קו מקווקו"), " — זיהוי מורחב: היחידה שויכה בכלל עקיף (למשל זיהוי הפסוק לפי מילות הפתיחה, או זמן האמירה לפי שורת המפתח), והשורה מתחת לסימן אומרת לפי מה.") : null)),
    bar, vbar, box);
  if (vf) { drawBar(); vf.set(vf.key, false); } else { drawBar(); draw(); }
}

/* ---------- מפות לפי מקום: מועדים, נ״ך לפי ספר, תחומים (build_app.py: build_places ← chavruta.tree_place) ---------- */
async function treePlaces(main, rest, q, ctx) {
  let P;
  try { P = await loadChunk("places"); } catch (e) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את המפות"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  const [kind, name] = rest.map(x => decodeURIComponent(x || ""));
  if (kind && name) return placeMap(main, P, kind, name);
  document.title = "מפות לפי מקום · עץ הידע · חברותא";
  treeHead(main, "מפות לפי מקום", [["מפות לפי מקום", null]], "יחידות התורה שאינן על פרשה: לפי מועד ויום בלוח חב״ד, לפי ספר בנביאים ובכתובים (לפי הפסוק שהמאמר פותח בו), ולפי תחום. מאמר שנאמר בשבת שהיא גם מועד מופיע גם במפת הפרשה וגם במפת המועד.");
  if (P.summary) main.append(h("p", { class: "card-note" }, P.summary.replace(/\(UNASSIGNED\.md\)/, "")));
  const groups = [["מועד", "מועדים וימים בלוח חב״ד"], ["נ״ך", "נביאים וכתובים — לפי ספר"], ["תחום", "תחומים"], ["לוח", "לוח השנה — לפי חודש ועונה"]];
  for (const [k, title] of groups) {
    const ms = P.maps.filter(m => m.k === k).sort((a, b) => b.rows.length - a.rows.length);
    if (!ms.length) continue;
    main.append(h("div", { class: "sec-h" }, h("h2", null, title)),
      h("div", { class: "place-grid" }, ms.map(m => h("a", { class: "fchip", href: mkHash(["tree", "m", k, m.n]) }, m.n, h("small", null, m.rows.length.toLocaleString("he"))))));
  }
  window.scrollTo(0, 0);
}
function placeMap(main, P, kind, name) {
  const m = P.maps.find(x => x.k === kind && x.n === name);
  if (!m) { main.append(h("div", { class: "empty" }, "לא נמצא")); return; }
  document.title = name + " · עץ הידע · חברותא";
  treeHead(main, (kind === "מועד" ? "" : kind === "נ״ך" ? "ספר " : "") + name, [["מפות לפי מקום", mkHash(["tree", "m"])], [name, null]],
    kind === "נ״ך" ? `${m.rows.length.toLocaleString("he")} יחידות שהד״ה שלהן פותח בפסוק מספר ${name}, לפי סדר הפרקים. הפסוק זוהה לפי מילות הפתיחה של הד״ה.`
      : kind === "לוח" ? `${m.rows.length.toLocaleString("he")} שיחות ומאמרים בלי פרשה ומועד, שזמן אמירתם ידוע לפי ${/קיץ|חורף/.test(name) ? "העונה" : "החודש"}.`
      : `${m.rows.length.toLocaleString("he")} יחידות בעץ הידע.`);
  const by = new Map(); for (const x of m.rows) (by.get(x[0]) || by.set(x[0], []).get(x[0])).push(x);
  for (const [r, xs] of [...by].sort((a, b) => a[0] - b[0])) {
    main.append(h("div", { class: "sec-h sub" }, h("h3", null, treeDot(r), " ", P.rebbeim[r] || "לא שויך"), h("span", { class: "tag mute" }, xs.length)));
    const tb = h("tbody");
    for (const [, g, book, t0, y, pg, occ, url] of xs) {
      const t = treeT(t0);
      tb.append(h("tr", null, h("td", null, treeSourceLink(t, url, { author: P.rebbeim[r], book, page: pg })), h("td", null, book), h("td", null, g), h("td", null, y), h("td", null, pg ? "ע׳ " + pg : ""), h("td", null, occ)));
    }
    main.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" }, h("thead", null, h("tr", null, h("th", null, "כותרת / ד״ה"), h("th", null, "ספר"), h("th", null, "סוג"), h("th", null, "שנה"), h("th", null, "עמוד"), h("th", null, kind === "נ״ך" ? "פסוק" : "זמן אמירה / שיוך"))), tb)));
  }
  chvStackTables?.(main);
  window.scrollTo(0, 0);
}

/* כותרות מן העץ (מן הסריקות): בלי סוגריים יתומים, ״<״ ורווחים לפני פיסוק */
function pgNum(p) { const m = String(p ?? "").match(/\d+/); return m ? +m[0] : 1e9; }
function treeT(t) {
  let s = String(t || "").replace(/[<>]/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/([א-ת])\s+'(?=\s|$)/g, "$1'").replace(/\s+/g, " ").trim();
  s = s.replace(/\)\s*([^()]+?)\s*\(/g, "($1)").replace(/\[\s*([^[\]]+?)\s*\]/g, "[$1]");          // סוגריים הפוכים מן הסריקה
  for (const [o, c] of [["(", ")"], ["[", "]"]]) {
    const no = s.split(o).length - 1, nc = s.split(c).length - 1;
    if (no !== nc) s = s.split(o).join("").split(c).join("");
  }
  s = s.replace(/\s*\/\s*$/, "").replace(/^[\s,.;:'״׳-]+|[\s,;:'-]+$/g, "").replace(/\s+/g, " ").trim();
  return s || "(ללא כותרת)";
}


/* ---------- עץ הקבלה: הספרים (שכבות 1–3), היחידות המצוטטות ביותר, ומקורות הקבלה לפי פרשה (build_app.py: build_kabbalah) ---------- */
const KTIER = { 1: "יחידות ומפתח הפוך", 2: "יחידות ומפתח הפוך", 3: "רישום בלבד" };
function kRebbeChips(K, by) {
  return by.map((n, i) => n ? h("span", { class: "chip mute" }, treeDot(i), " ", `${K.rebbeim[i]} ${n.toLocaleString("he")}`) : null).filter(Boolean);
}
function kLink(label, url, book) { return treeSourceLink(label, url, { book }); }

let KAB_CITERS = null;
function loadKabCiters() {
  return KAB_CITERS ? Promise.resolve(KAB_CITERS) : loadChunk("kab-citers").then(d => {
    const byKab = {}, byUrl = {}, byCiting = {}, byWork = {};
    for (const row of (d.links || [])) {
      const [cu, ku, work, match, ri, title, uk] = row;
      const rec = { cu, ku, work, match, ri, title, uk };
      if (ku) (byKab[ku] ||= []).push(rec);
      if (uk) (byUrl[uk] ||= []).push(rec);
      (byCiting[cu] ||= []).push(rec);
      if (work) (byWork[work] ||= []).push(rec);
    }
    return (KAB_CITERS = { n: d.n || (d.links || []).length, rebbeim: d.rebbeim || [], byKab, byUrl, byCiting, byWork });
  }).catch(() => (KAB_CITERS = { n: 0, rebbeim: [], byKab: {}, byUrl: {}, byCiting: {}, byWork: {} }));
}
function citingLinks(recs, K) {
  const names = (K && K.rebbeim) || (KAB_CITERS && KAB_CITERS.rebbeim) || [];
  const out = [];
  const seen = new Set();
  for (const r of recs || []) {
    if (!r.cu || seen.has(r.cu + "|" + r.match)) continue;
    seen.add(r.cu + "|" + r.match);
    const href = r.uk && String(r.uk).startsWith("cl:") ? "https://www.chabadlibrary.org/books/" + r.uk.slice(3)
      : (r.uk && /^https?:/.test(r.uk) ? r.uk : "");
    const who = (r.ri >= 0 ? (names[r.ri] || "") + " — " : "") + (r.title || r.cu);
    out.push(href ? treeSourceLink(who, href, { author: names[r.ri], title: r.title }) : h("span", null, who));
    if (r.match) out[out.length - 1] = h("span", null, out[out.length - 1], h("small", { class: "muted" }, " · " + r.match));
  }
  return out;
}

async function treeKabbalah(main, rest, q, ctx) {
  let K;
  try { K = await loadChunk("kabbalah"); await loadKabCiters(); } catch (e) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את עץ הקבלה"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  const [sub, arg] = rest;
  if (sub === "w") return kWork(main, K, decodeURIComponent(arg || ""));
  if (sub === "p") return kParsha(main, K, decodeURIComponent(arg || ""));
  document.title = "עץ הקבלה · עץ הידע · חברותא";
  treeHead(main, "עץ הקבלה — מקורות קודמים", [["עץ הקבלה", null]],
    `${K.works.length} ספרים, ${K.nunits.toLocaleString("he")} יחידות רשומות, ו־${K.total.toLocaleString("he")} הפניות שנמצאו בספרי רבותינו, מהן ${Number(K.citing_linked || KAB_CITERS.n || 0).toLocaleString("he")} מקושרות ליחידה מפנה בעץ. היחידה היא המקום כפי שספרי החסידות מפנים אליו (״זח״א עב, ב״, ״ע״ח שער מט פ״ג״, ״שער הפסוקים פ׳ וירא״); בספרים שבספריא — עם קישור. הטקסט עצמו אינו מועתק כאן.`);
  main.append(h("p", { class: "card-note" }, `עדכון אחרון: ${K.built.split("-").reverse().join(".")}. ההפניות זוהו בשכבת הטקסט של כרכי חב״ד און ליין (סריקה — יש החמצות ורעש) ובטקסט של ספריית חב״ד. כל הפניה נבדקת בטקסט לפני שמביאים אותה.`));
  const ps = Object.keys(K.parsha || {});
  if (ps.length) main.append(h("div", { class: "sec-h" }, h("h2", null, "מקורות הקבלה לפי פרשה")),
    h("p", { class: "muted" }, "לכל פרשה: אילו מקורות קבלה מצוטטים במאמרים ובשיחות שבמיפוי הפרשה, ואצל מי."),
    h("div", { class: "chips" }, ps.map(p => h("a", { class: "fchip", href: mkHash(["tree", "k", "p", p]) }, "פרשת " + p, h("small", null, K.parsha[p].length)))));
  for (const tier of [1, 2, 3]) {
    const ws = K.works.filter(w => w.tier === tier);
    if (!ws.length) continue;
    main.append(h("div", { class: "sec-h" }, h("h2", null, tier === 1 ? "שכבה 1 — הזהר, האריז״ל, הרמ״ק והשל״ה" : tier === 2 ? "שכבה 2 — שאר כתבי האריז״ל וספרי יסוד" : "שכבה 3 — רישום בלבד")));
    const tb = h("tbody");
    for (const w of ws) tb.append(h("tr", null,
      h("td", null, w.nr && tier < 3 ? h("a", { href: mkHash(["tree", "k", "w", w.id]) }, w.he) : w.he),
      h("td", null, w.unit || KTIER[tier]), h("td", null, w.nu ? w.nu.toLocaleString("he") : "—"), h("td", null, w.nr ? w.nr.toLocaleString("he") : "—"),
      h("td", null, w.url ? treeSourceLink("קריאה בספר", w.url, { title: w.he, book: w.he }) : "—")));
    main.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" },
      h("thead", null, h("tr", null, h("th", null, "ספר"), h("th", null, "יחידת רישום"), h("th", null, "יחידות"), h("th", null, "הפניות"), h("th", null, "ברשת"))), tb)));
  }
  main.append(h("div", { class: "sec-h" }, h("h2", null, "כמה פעמים מצוטט כל ספר אצל כל אחד מרבותינו נשיאינו")));
  const tb = h("tbody");
  for (const w of K.works.filter(w => w.nr)) tb.append(h("tr", null, h("td", null, w.he), ...w.by.map(n => h("td", null, n ? n.toLocaleString("he") : ""))));
  main.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" },
    h("thead", null, h("tr", null, h("th", null, "ספר"), ...K.rebbeim.map((r, i) => h("th", null, treeDot(i), " ", r)))), tb)));
  chvStackTables?.(main);
  window.scrollTo(0, 0);
}
function kWork(main, K, wid) {
  const w = K.works.find(x => x.id === wid);
  if (!w) { main.append(h("div", { class: "empty" }, "לא נמצא")); return; }
  document.title = w.he + " · עץ הקבלה · חברותא";
  treeHead(main, w.he, [["עץ הקבלה", mkHash(["tree", "k"])], [w.he, null]],
    `יחידת רישום: ${w.unit || "—"} · ${w.nu.toLocaleString("he")} יחידות · ${w.nr.toLocaleString("he")} הפניות בספרי רבותינו.`);
  if (w.url) main.append(h("p", null, treeSourceLink("קריאת הספר כאן", w.url, { title: w.he, book: w.he })));
  main.append(h("div", { class: "chips" }, kRebbeChips(K, w.by)));
  const rows = (K.top || {})[wid] || [];
  main.append(h("div", { class: "sec-h" }, h("h2", null, "היחידות המצוטטות ביותר"), h("span", { class: "tag" }, rows.length)));
  if (!rows.length) { main.append(h("p", { class: "muted" }, "ההפניות לספר זה נספרו בלי יחידה (הפניה כללית, או מקום שאין לו מיפוי).")); return; }
  const tb = h("tbody");
  for (const row of rows) {
    const [label, url, sec, n, by, uid] = row;
    const citers = uid && KAB_CITERS.byKab[uid] ? KAB_CITERS.byKab[uid] : [];
    const shown = citingLinks(citers.slice(0, 8), K);
    const more = citers.length > 8 ? h("small", { class: "muted" }, " ועוד " + (citers.length - 8)) : null;
    tb.append(h("tr", null, h("td", null, kLink(label, url, w.he)), h("td", null, sec), h("td", null, n.toLocaleString("he")),
      h("td", null, by.map((c, i) => c ? `${K.rebbeim[i]} ${c}` : null).filter(Boolean).join(" · ")),
      h("td", null, shown.length ? h("div", { class: "citing-list" }, ...shown.flatMap((el, i) => i ? [h("br"), el] : [el]), more) : "—")));
  }
  main.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" },
    h("thead", null, h("tr", null, h("th", null, "מקום"), h("th", null, "פרשה / שער"), h("th", null, "הפניות"), h("th", null, "אצל"), h("th", null, "יחידה מפנה בעץ"))), tb)));
  chvStackTables?.(main);
  window.scrollTo(0, 0);
}
function kParsha(main, K, p) {
  const rows = (K.parsha || {})[p];
  if (!rows) { main.append(h("div", { class: "empty" }, "אין נתונים לפרשה זו")); return; }
  document.title = "מקורות קבלה בפרשת " + p + " · חברותא";
  const wname = Object.fromEntries(K.works.map(w => [w.id, w.he]));
  treeHead(main, "מקורות הקבלה בפרשת " + p, [["עץ הקבלה", mkHash(["tree", "k"])], ["פרשת " + p, null]],
    `${rows.length} מקומות בספרי הקבלה שמצוטטים במאמרים ובשיחות על פרשת ${p} (מתוך המאמרים במיפוי הפרשה שיש להם טקסט כאן — ספריית חב״ד וחב״ד און ליין). רשימה לאיתור: כל הפניה נבדקת בטקסט לפני שמביאים אותה.`);
  main.append(h("p", null, h("a", { href: mkHash(["parsha", p]) }, "לעמוד הפרשה ולמיפוי המקורות ←")));
  const byW = new Map(); for (const r of rows) (byW.get(r[3]) || byW.set(r[3], []).get(r[3])).push(r);
  const order = K.works.map(w => w.id).filter(id => byW.has(id));
  for (const wid of order) {
    const xs = byW.get(wid);
    main.append(h("div", { class: "sec-h sub" }, h("h3", null, wname[wid] || wid), h("span", { class: "tag mute" }, xs.length)));
    const tb = h("tbody");
    for (const [label, url, sec, , cites] of xs) tb.append(h("tr", null, h("td", null, kLink(label, url, wname[wid])), h("td", null, sec),
      h("td", null, ...cites.flatMap(([r, t, y, u], i) => [i ? "; " : "", treeDot(r), " ", K.rebbeim[r] || "", " — ", treeSourceLink(treeT(t) + (y ? " " + y : ""), u, { author: K.rebbeim[r] })]))));
    main.append(h("div", { class: "tbl-wrap" }, h("table", { class: "tree-tbl" },
      h("thead", null, h("tr", null, h("th", null, "מקום"), h("th", null, "פרשה / שער"), h("th", null, "מצוטט אצל"))), tb)));
  }
  chvStackTables?.(main);
  window.scrollTo(0, 0);
}


/* חברותא · מדף ספרים. קורא את הקטלוג הקיים; אינו משנה מיפוי או מספור עמודים. */
const BOOK_COVER_CACHE = new Map();
const BOOK_COVER_ASSET_FAILURES = new Set();
let bookCoverManifest, bookCoverManifestAt = 0, bookCoverManifestPending = false, bookCoverAssets = {};
function booksCoverManifest(force = false) {
  if (bookCoverManifestPending || (bookCoverManifest && !force && Date.now() - bookCoverManifestAt < 60000)) return bookCoverManifest;
  if (bookCoverManifest && typeof D !== "undefined") { delete D.chunks["book-covers"]; if (D.loading) delete D.loading["book-covers"]; }
  bookCoverManifestAt = Date.now(); bookCoverManifestPending = true;
  return bookCoverManifest = loadChunk("book-covers").then(value => {
    BOOK_COVER_ASSET_FAILURES.clear();
    return bookCoverAssets = value?.schema === 1 && value.page === 1 && value.covers && typeof value.covers === "object" ? value.covers : {};
  }).catch(() => { bookCoverManifestAt = 0; return {}; }).finally(() => { bookCoverManifestPending = false; });
}
function booksCoverScans(T, id) {
  const entry = booksEntry(T, id), index = BOOK_CATALOG_INDEX.get(T);
  if (entry?.scan) return [entry.scan];
  if (!entry) return null;
  if (!index && !entry.sourceIdentity) return null;
  const keys = entry.sourceIdentity ? [entry.sourceIdentity] : entry.unitBooks.flatMap(b => index.sourceKeys?.[b] || []);
  const linked = [...new Set(keys)].map(key => {
    const book = index?.coverSources?.[key];
    return key.startsWith("pdf:") && /^c-[a-f0-9]{24}$/.test(book || "") ? { book, url: key.slice(4) } :
      key.startsWith("h:") && /^[0-9]{1,8}$/.test(book || "") ? { book, url: "https://hebrewbooks.org/" + book } : null;
  }).filter(Boolean);
  if (linked.length) return linked;
  const scans = new Set(entry.unitBooks.flatMap(b => index?.scans?.[b] || []));
  return [...scans].filter(book => /^[0-9]{1,8}$/.test(book)).map(book => ({ book, url: "https://hebrewbooks.org/" + book }));
}
async function booksCoverStored(book, value) {
  if (typeof caches === "undefined" || !document.baseURI) return null;
  try {
    const cache = await caches.open("chavruta-book-covers-v1"), key = new URL("data/book-covers/cache/" + book, document.baseURI).href;
    if (value) {
      await cache.put(key, new Response(value, { headers: { "Content-Type": "text/plain" } }));
      const keys = await cache.keys();
      for (const old of keys.slice(0, Math.max(0, keys.length - 256))) await cache.delete(old);
      return value;
    }
    const response = await cache.match(key), stored = response && await response.text();
    return stored?.length < 160000 && /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(stored) ? stored : null;
  } catch (_) { return null; }
}
const BOOK_SHELF_PAGE = 48;
const BOOK_CATALOG_INDEX = new WeakMap();
function booksSourceKey(raw) {
  const url = sourceURL(treeUrl(String(raw || ""))); if (!url) return null;
  const host = url.hostname.replace(/^www\./, "");
  if (host === "hebrewbooks.org") { const id = /^\/(\d{1,8})\/?$/.exec(url.pathname)?.[1] || (url.pathname.toLowerCase() === "/pdfpager.aspx" ? url.searchParams.get("req") : ""); return /^[0-9]{1,8}$/.test(id) ? "h:" + id : null; }
  if (host === "chabadlibrary.org" && /^\/books\/[0-9]{1,12}\/?$/.test(url.pathname)) return "cl:" + url.pathname.split("/")[2];
  if (host === "media.col.org.il" && url.pathname.startsWith("/files/uploads/original/") && /\.pdf$/i.test(url.pathname)) { url.hash = ""; return "pdf:" + url.href; }
  return null;
}
function booksRegisterCatalog(T, C) {
  if (!C || C.schema !== 1 || C.nbooks !== T.books.length || C.nunits !== T.nunits || C.nseries !== T.series.length || C.bookScans?.length !== T.books.length || !Array.isArray(C.links)) throw Error("קטלוג הספרים אינו תואם לעץ");
  const authors = C.bookAuthors || T.books.map(b => b[0]), authorOverrides = new Map();
  if (!Array.isArray(authors) || authors.length !== T.books.length) throw Error("שיוך מחבר הספר אינו תקין");
  authors.forEach((r,b) => {
    if (r === T.books[b][0]) return;
    const proof = C.bookAuthorOverrides?.[b], keys = C.bookSourceKeys?.[b];
    if (!Number.isInteger(r) || !T.rebbeim[r] || !proof || proof.unitAuthor !== T.books[b][0] || proof.bookAuthor !== r || !keys?.length || !Array.isArray(proof.sourceKeys) || proof.sourceKeys.length !== keys.length || keys.some(k => !proof.sourceKeys.includes(k) || !T.series.some(s => s.r === r && s.vols.some(v => v[3]?.confirmed && v[3].source_key === k)))) throw Error("שיוך מחבר הספר אינו תואם למקורות");
    authorOverrides.set(b,proof);
  });
  const links = new Map();
  for (const [si, vi, ids] of C.links) {
    const series = T.series[si], volume = series?.vols?.[vi], match = /^hb:([0-9]{1,8})$/.exec(volume?.[2] || ""), meta = volume?.[3];
    const identity = meta ? (meta.confirmed ? meta.source_key : null) : match ? "h:" + match[1] : null;
    if (!Number.isInteger(si) || !Number.isInteger(vi) || !volume || !Array.isArray(ids) || ids.some(b => !Number.isInteger(b) || !T.books[b] || authors[b] !== series.r || !identity || !(C.bookSourceKeys?.[b]?.includes(identity) || (identity.startsWith("h:") && C.bookScans[b]?.includes(identity.slice(2)))))) throw Error("קישור כרך אינו תואם למקור");
    links.set(si + ":" + vi, [...new Set(ids)]);
  }
  if (links.size !== T.series.reduce((n, x) => n + x.vols.length, 0)) throw Error("קטלוג כרכים חסר");
  const collections = new Map();
  for (const [b, item] of Object.entries(C.collections || {})) if (T.books[b] && (item.kind === "source_index" || (T.books[b][0] < 0 && item.kind === "publisher_collection")) && item.count === T.bcount?.[b] && typeof item.name === "string") collections.set(Number(b), item);
  if (C.bookSeries && (C.bookSeries.length !== T.books.length || C.bookSeries.some((ids, b) => !Array.isArray(ids) || ids.some(si => !Number.isInteger(si) || T.series[si]?.r !== authors[b])))) throw Error("שיוך סדרה אינו תואם למחבר");
  const authorReviews = new Map();
  for (const [b, item] of Object.entries(C.authorReviews || {})) if (T.books[b] && item.unitAuthor === T.books[b][0] && Array.isArray(item.sourceAuthors) && item.sourceAuthors.every(r => T.rebbeim[r])) authorReviews.set(Number(b), item);
  BOOK_CATALOG_INDEX.set(T, { links, scans: C.bookScans, coverSources: C.coverSources || {}, collections, memberships: C.bookSeries, sourceKeys: C.bookSourceKeys, authorReviews, authors, authorOverrides });
}
function booksAuthor(T,b) { return BOOK_CATALOG_INDEX.get(T)?.authors?.[b] ?? T.books[b]?.[0]; }
function booksEntry(T, id) {
  if (typeof id === "number" || /^[0-9]+$/.test(String(id))) {
    const b = Number(id), row = T.books[b];
    const collection = BOOK_CATALOG_INDEX.get(T)?.collections?.get(b);
    return row ? { id: b, r: booksAuthor(T,b), name: collection?.name || row[1], source: row[2], unitBooks: [b], mapped: true, collection, authorReview: BOOK_CATALOG_INDEX.get(T)?.authorReviews?.get(b) } : null;
  }
  const parts = String(id).split(":"), [kind, si] = parts, series = T.series?.[Number(si)];
  if (!series || !/^[0-9]+$/.test(si || "")) return null;
  const vi = kind === "e" ? series.vols.findIndex(v => v[3]?.key === parts.slice(2).join(":")) : /^[0-9]+$/.test(parts[2] || "") ? Number(parts[2]) : -1;
  const volume = (kind === "v" || kind === "e") && vi >= 0 ? series.vols[vi] : null;
  if (kind !== "s" && !volume) return null;
  const metadata = volume?.[3], where = metadata?.confirmed === false ? "" : volume?.[2] || "", match = /^hb:([0-9]{1,8})$/.exec(where);
  const unitBooks = volume ? (BOOK_CATALOG_INDEX.get(T)?.links.get(si + ":" + vi) || []) : [];
  const label = volume?.[0] || "";
  return { id, r: series.r, name: label && label !== series.n ? series.n + " · " + label : series.n,
    source: match ? "היברובוקס · עותק מקושר" : metadata?.source_key?.startsWith("pdf:") ? "חב״ד און ליין · PDF" : metadata?.source_key?.startsWith("cl:") ? "ספריית חב״ד · עץ המקור" : "קטלוג הסדרות והכרכים", unitBooks, mapped: !!unitBooks.length,
    overview: kind === "s", series: Number(si), volume: volume ? Number(vi) : null, sourceIdentity: metadata?.confirmed ? metadata.source_key : null, document: metadata?.confirmed && !match ? metadata.url : null,
    unverifiedSource: metadata?.confirmed === false,
    scan: match ? { book: match[1], url: "https://hebrewbooks.org/" + match[1] }
      : (metadata?.confirmed && /^c:[a-f0-9]{24}$/.test(metadata.key || "")
        ? { book: "c-" + metadata.key.slice(2), url: metadata.url || (String(metadata.source_key || "").startsWith("pdf:") ? metadata.source_key.slice(4) : "") }
        : null) };
}
function booksPath(id) {
  return typeof id === "number" ? ["books", "b", id] : ["books", ...String(id).split(":")];
}
/** הטקסט הדיגיטלי בקורא (#/read/<slug>) של סדרת קטלוג המהדורות; null כשאין לסדרה טקסט דיגיטלי (או שהאינדקס טרם נטען) */
function booksDigitalSeries(si) {
  return si == null || si === "" ? null : FT.idx?.series.find(s => s.catalogSeries === Number(si)) || null;
}
function booksDigitalEntry(si) {
  const d = booksDigitalSeries(si); if (!d) return null;
  return h("section", { class: "books-digital", "aria-label": "המהדורה הדיגיטלית" },
    h("a", { class: "btn primary", href: ftTextHref(mkHash(["read", d.slug])) }, "קריאה במהדורה הדיגיטלית"),
    h("small", { class: "muted" }, d.title + " · " + d.pages.toLocaleString("he") + " עמ׳ · הטקסט כפי שהוא בספריית חב״ד, באתר"));
}
function booksAuthorReview(T, review) {
  return "שיוך בבדיקה: היחידות רשומות תחת " + T.rebbeim[review.unitAuthor] + "; העותק המקושר מקוטלג תחת " + review.sourceAuthors.map(r => T.rebbeim[r]).join(" / ") + ". ייתכן שזהו חיבור משולב או הקדמה בתוך ספר של מחבר אחר.";
}
function booksUnitAuthorNote(T,entry) {
  const other = [...new Set(entry.unitBooks.map(b => T.books[b][0]))].filter(r => r !== entry.r && T.rebbeim[r]);
  return other.length ? "הספר מקוטלג תחת " + T.rebbeim[entry.r] + ". הוא כולל גם יחידות המיוחסות ל" + other.map(r=>T.rebbeim[r]).join(" / ") + "; מחבר היחידה מצוין בהפניה שלה." : "";
}
function booksEntries(T) {
  const entries = [], hidden = new Set(), index = BOOK_CATALOG_INDEX.get(T);
  (T.series || []).forEach((series, si) => {
    if (!series.vols.length || series.vols.every(v => v[3]?.confirmed === false)) entries.push(booksEntry(T, "s:" + si));
    series.vols.forEach((v, vi) => {
      if (v[3]?.confirmed === false) return;
      const entry = booksEntry(T, v[3]?.key ? "e:" + si + ":" + v[3].key : "v:" + si + ":" + vi); entries.push(entry);
      for (const b of entry.unitBooks) if ((index?.sourceKeys ? index.sourceKeys[b]?.length : index?.scans[b]?.length) === 1) hidden.add(b);
    });
  });
  T.books.forEach((_, id) => { if (!hidden.has(id)) entries.push(booksEntry(T, id)); });
  return entries;
}
function booksList(T, query = "", rebbe = "", mapping = "") {
  const words = norm(query).toLowerCase().split(" ").filter(Boolean);
  return booksEntries(T)
    .filter(b => (rebbe === "" || String(b.r) === String(rebbe)) && (mapping === "" || (mapping === "mapped" ? b.mapped : !b.mapped)) && words.every(w => norm(b.name + " " + (T.rebbeim[b.r] || "") + " " + b.source + " " + b.unitBooks.map(id => T.books[id].slice(1).join(" ")).join(" ")).toLowerCase().includes(w)))
    .sort((a, b) => a.r - b.r || a.name.localeCompare(b.name, "he") || String(a.id).localeCompare(String(b.id)));
}
/* Navigation groups only: original editions, units, URLs and preferred sources stay separate. */
function booksGroups(T) {
  const entries = booksEntries(T), index = BOOK_CATALOG_INDEX.get(T), grouped = new Map(), named = new Map(), linked = new Map();
  const titleKey = name => norm(name).toLowerCase().replace(/ליקוט/g, "לקוט").replace(/[^א-ת0-9a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const key = (r, name) => r + ":" + titleKey(name);
  (T.series || []).forEach((s, si) => {
    const k = key(s.r, s.n); if (!named.has(k)) named.set(k, si);
    for (const [v] of s.vols.entries()) for (const b of index?.links.get(si + ":" + v) || []) {
      if (!linked.has(b)) linked.set(b, new Set()); linked.get(b).add(k);
    }
  });
  for (const entry of entries) {
    const associations = linked.get(entry.id), exact = key(entry.r, entry.name);
    const membership = typeof entry.id === "number" ? index?.memberships?.[entry.id] : null;
    const authoritative = membership?.length === 1 ? key(entry.r, T.series[membership[0]].n) : null;
    const k = entry.series != null ? key(entry.r, T.series[entry.series].n) : authoritative || (!index?.memberships && associations?.size === 1 ? [...associations][0] : index?.memberships ? "indexed:" + exact : exact);
    let group = grouped.get(k);
    if (!group) {
      const si = named.get(k);
      group = { id: si == null ? "g:b:" + entry.id : "g:s:" + si, r: entry.r, name: si == null ? entry.name : T.series[si].n, entries: [], mapped: false, unitBooks: [], collection: entry.collection, authorReview: entry.authorReview };
      grouped.set(k, group);
    }
    group.entries.push(entry); group.mapped ||= entry.mapped;
    group.authorReview ||= entry.authorReview;
    for (const b of entry.unitBooks) if (!group.unitBooks.includes(b)) group.unitBooks.push(b);
  }
  return [...grouped.values()].sort((a, b) => (a.r < 0 ? 999 : a.r) - (b.r < 0 ? 999 : b.r) || a.name.localeCompare(b.name, "he"));
}
function booksGroupList(T, query = "", rebbe = "", mapping = "", photographed = false) {
  const words = norm(query).toLowerCase().split(" ").filter(Boolean);
  return booksGroups(T).filter(g => (rebbe === "" || String(g.r) === String(rebbe)) &&
    (mapping === "" || (mapping === "mapped" ? g.mapped : !g.mapped)) &&
    (!photographed || g.entries.some(e => booksCoverScans(T, e.id)?.length)) &&
    words.every(w => norm(g.name + " " + (T.rebbeim[g.r] || "") + " " + g.entries.map(e => e.name + " " + e.source + " " + e.unitBooks.map(b => T.books[b][1]).join(" ")).join(" ")).toLowerCase().includes(w)));
}
function booksGroupCover(T, group, covers) {
  const entry = group.entries.find(e => booksCoverScans(T, e.id)?.some(s => bookCoverAssets[s.book])) || group.entries.find(e => booksCoverScans(T, e.id)?.length) || group.entries[0];
  return h("div", { class: "books-group-cover" }, booksCover(T, entry.id, covers),
    booksCoverScans(T, entry.id)?.length ? h("small", { class: "books-cover-caption" }, "צילום מתוך: " + entry.name + " · " + entry.source) : null);
}
function booksGroup(main, T, group, ctx, covers) {
  document.title = group.name + " · ספרים · חברותא";
  main.append(h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["books"]) }, "ספרים")),
    h("header", { class: "books-book-head" }, booksGroupCover(T, group, covers), h("div", null, h("h1", { class: "page-title" }, group.name),
      h("p", { class: "muted" }, T.rebbeim[group.r] || "אוספי פרסומים"))),
    h("p", { class: "books-note" }, "בחרו כרך, מהדורה ומקור. לכל רישום נשמרים תוכן העניינים, העימוד וההפניות שלו; הצגתם תחת שם ספר אחד אינה אישור לזהות הנוסח."),
    ...[booksDigitalEntry(group.entries.find(e => e.series != null)?.series)].filter(Boolean));
  const choices = group.entries.filter(e => !e.overview);
  const choose = h("select", { "aria-label": "בחירת כרך, מהדורה ומקור" }, h("option", { value: "" }, "בחירת כרך, מהדורה ומקור…"),
    ...choices.map((e, i) => h("option", { value: String(i) }, e.name + " · " + e.source)));
  choose.addEventListener("change", () => { if (choose.value !== "") window.location.hash = mkHash(booksPath(choices[Number(choose.value)].id)); });
  if (choices.length) main.append(h("div", { class: "books-filters" }, choose), h("ul", { class: "books-editions" }, ...choices.map(e => h("li", null,
    h("a", { href: mkHash(booksPath(e.id)) }, e.name), h("small", { class: "muted" }, e.source + " · " + (e.mapped ? "יש יחידות מקוטלגות" : "תוכן העניינים טרם מופה"))))));
  const si = /^g:s:([0-9]+)$/.exec(group.id)?.[1], inventory = T.series?.[si]?.inventory;
  if (inventory?.length) main.append(h("details", {class:"books-inventory"}, h("summary",null,inventory.length + " רישומי כרכים ומהדורות בקטלוג"),
    h("p",{class:"books-note"},"רשימת הקטלוג נשמרת בנפרד מן העותקים המקושרים. היא אינה אישור לשלמות הטקסט או המיפוי."), h("ol",null,...inventory.map(title=>h("li",null,title)))));
  if (!ctx.keep) window.scrollTo(0, 0);
}
function booksPageNumber(value) {
  const s = String(value).trim();
  return /^[0-9]{1,5}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}
async function booksMetadata(T, id) {
  const entry = booksEntry(T, id), ids = [], scans = new Map();
  if (!entry) throw Error("הספר לא נמצא");
  if (entry.scan) scans.set(entry.scan.book, entry.scan);
  for (const b of entry.unitBooks) {
    for (const i of await treeBookIds(T, b)) {
      const row = treeRow(T, i), target = sourceTarget(treeUrl(String(row?.[8] || "")));
      // Registry links may only collect units from this exact scan and author.
      if (entry.series != null && (booksAuthor(T,row[0]) !== entry.r || (entry.sourceIdentity ? booksSourceKey(row[8]) !== entry.sourceIdentity : target?.kind !== "hebrewbooks" || target.book !== entry.scan?.book))) continue;
      ids.push(i);
      if (target?.kind === "hebrewbooks" && !scans.has(target.book)) scans.set(target.book, { book: target.book, url: "https://hebrewbooks.org/" + target.book });
    }
  }
  return { ids, scans: [...scans.values()] };
}
function booksSourceInfo(T, id, scan, page = 1) {
  const entry = booksEntry(T, id);
  return { title: entry.name, book: entry.name, author: T.rebbeim[entry.r] || "", url: scan.url, pdfPage: page };
}
function booksSavedScan(scan) {
  if (typeof savedSourceRows !== "function") return null;
  for (const row of savedSourceRows()) {
    const target = sourceTarget(row.url, row.pdfPage);
    if (target?.kind === "hebrewbooks" && target.book === scan.book) return { ...row, pdfPage: target.page };
  }
  return null;
}
function booksUnitInfo(T, id, row) {
  const entry = booksEntry(T, id), original = T.books[row[0]];
  return { title: row[2] || entry.name, book: original[1], author: T.rebbeim[original[0]] || "", url: treeUrl(String(row[8] || "")), page: row[4] };
}
/* Each thumbnail is the original first PDF page, with the same decoder validation as the reader. */
async function booksCoverImage(scan, signal) {
  if (!/^(?:[0-9]{1,8}|c-[a-f0-9]{24})$/.test(scan.book)) throw Error("invalid cover ID");
  if (signal.aborted) throw Error("cover canceled");
  const cached = BOOK_COVER_CACHE.get(scan.book); if (cached) return cached;
  const assets = await booksCoverManifest(), asset = assets[scan.book];
  if (signal.aborted) throw Error("cover canceled");
  if (!BOOK_COVER_ASSET_FAILURES.has(scan.book) && typeof asset === "string" && new RegExp("^data/book-covers/" + scan.book + "-[a-f0-9]{16}\\.webp$").test(asset)) return asset;
  const stored = await booksCoverStored(scan.book);
  if (signal.aborted) throw Error("cover canceled");
  if (stored) { BOOK_COVER_CACHE.set(scan.book, stored); return stored; }
  throw Error("cover_not_prepared");
}
/* One cover job at a time, scheduled after a paint; cancel on navigation/filtering. */
function booksCovers(T) {
  let stopped = false, active = 0, scheduled = null, scheduledAt = 0;
  const queue = [], controllers = new Set(), jobs = new Map();
  const schedule = (delay = 32) => {
    const at = Date.now() + delay;
    if (!stopped && (scheduled === null || at < scheduledAt)) { clearTimeout(scheduled); scheduledAt = at; scheduled = setTimeout(() => { scheduled = null; pump(); }, delay); }
  };
  const pump = () => {
    if (stopped || !queue.length) return;
    if (SourceReader.dialog) { schedule(1000); return; }
    while (!stopped && active < 1 && queue.length) {
      const i = queue.findIndex(job => !job.ready || job.ready <= Date.now());
      if (i < 0) { schedule(Math.max(32, Math.min(...queue.map(job => job.ready)) - Date.now())); return; }
      const job = queue.splice(i, 1)[0], { host, id } = job; if (!host.isConnected) continue;
      const controller = new AbortController(); controllers.add(controller); active++;
      const timer = setTimeout(() => controller.abort(), 18000);
      (async () => {
        try {
          const scans = booksCoverScans(T, id) ?? (await booksMetadata(T, id)).scans;
          if (stopped || controller.signal.aborted || !host.isConnected) return;
          if (!scans.length) { host.replaceChildren(icon("i-read"), h("small", null, "צילום שער אינו זמין")); return; }
          const scan = scans.find(s => bookCoverAssets[s.book]) || scans[0], url = await booksCoverImage(scan, controller.signal);
          if (!stopped && !controller.signal.aborted && host.isConnected) host.replaceChildren(h("img", { src: url, alt: "צילום הדף הראשון של " + booksEntry(T, id).name, width: "240", height: "340", decoding: "async", onerror: () => {
            if (stopped || !host.isConnected) return;
            if (!url.startsWith("data/book-covers/") || BOOK_COVER_ASSET_FAILURES.has(scan.book)) { host.replaceChildren(icon("i-read"), h("small", null, "הצילום לא נטען")); return; }
            BOOK_COVER_ASSET_FAILURES.add(scan.book); queue.push({ host, id }); schedule();
          } }));
        } catch (error) {
          if (!stopped && !controller.signal.aborted && host.isConnected && error.message === "cover_deferred") { job.ready = Date.now() + error.delay; queue.push(job); host.replaceChildren(icon("i-read"), h("small", null, "השער ייטען בהמשך")); }
          else if (!stopped && host.isConnected) host.replaceChildren(icon("i-read"), h("small", null, error.message === "cover_not_prepared" ? "צילום השער בהכנה" : "הצילום לא נטען"));
        } finally { clearTimeout(timer); controllers.delete(controller); active--; schedule(); }
      })();
    }
  };
  const enqueue = host => { const id = jobs.get(host); if (id == null) return; jobs.delete(host); queue.push({ host, id }); schedule(); };
  const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => { for (const e of entries) if (e.isIntersecting) { observer.unobserve(e.target); enqueue(e.target); } }, { rootMargin: "120px" }) : null;
  return {
    add(host, id) {
      jobs.set(host, id);
      if (!observer) { queueMicrotask(() => enqueue(host)); return; }
      observer.observe(host);
      // After a filter redraw, IntersectionObserver can miss the first callback in some browsers (including headless CI).
      queueMicrotask(() => {
        if (!jobs.has(host) || !host.isConnected) return;
        const r = host.getBoundingClientRect(), vh = window.innerHeight || 0, vw = window.innerWidth || 0;
        if (r.width && r.height && r.bottom > -120 && r.top < vh + 120 && r.right > -120 && r.left < vw + 120) {
          observer.unobserve(host);
          enqueue(host);
        }
      });
    },
    close() { stopped = true; clearTimeout(scheduled); observer?.disconnect(); queue.length = 0; jobs.clear(); for (const c of controllers) c.abort(); }
  };
}
function booksCover(T, id, covers) {
  if (booksCoverScans(T, id)?.length === 0) return h("div", { class: "books-cover books-cover-unlinked", "aria-hidden": "true" }, icon("i-read"), h("small", null, "לא קושר צילום שער למקור זה"));
  const host = h("div", { class: "books-cover", "aria-hidden": "true" }, icon("i-read"), h("small", null, "צילום הדף הראשון"));
  covers.add(host, id); return host;
}
VIEWS.books = async function(rest, q, ctx) {
  if (!rest.length) {
    const qobj = {};
    for (const [k, v] of q) if (v) qobj[k] = v;
    qobj.tab = "editions";
    go(mkHash(["read"], qobj), true);
    return;
  }
  ctx.prevCleanup?.();
  void booksCoverManifest();
  const main = $("#view"); main.className = "main page wide books"; main.replaceChildren(h("p", { class: "loading", role: "status" }, "טוען את מדף הספרים…"));
  document.title = "ספרים · חברותא";
  let T;
  try { [T] = await Promise.all([loadChunk("tree"), booksCoverManifest(), ftReady()]); }
  catch (_) { if (ctx.alive()) main.replaceChildren(h("div", { class: "empty" }, "לא ניתן לטעון את הספרים כעת.", h("button", { class: "btn", type: "button", onclick: () => route() }, "ניסיון נוסף"))); return; }
  if (!ctx.alive()) return;
  if (T.series) try { booksRegisterCatalog(T, await loadChunk("book-catalog")); } catch (err) { console.warn("book-catalog not applied", err); }
  main.replaceChildren();
  const covers = booksCovers(T); ctx.cleanup = () => covers.close();
  if (rest[0] === "e" && /^[0-9]+$/.test(rest[1] || "") && /^(?:h|c|l)$/.test(rest[2] || "") && /^[0-9a-f]+$/.test(rest[3] || "")) {
    const id = rest.join(":"); if (booksEntry(T, id)) return booksBook(main, T, id, q, ctx, covers);
  }
  if (rest[0] === "g" && /^(?:s|b)$/.test(rest[1] || "") && /^[0-9]+$/.test(rest[2] || "")) {
    const groups = booksGroups(T), group = groups.find(g => g.id === "g:" + rest[1] + ":" + rest[2]) || (rest[1] === "b" ? groups.find(g => g.unitBooks.includes(Number(rest[2]))) : null);
    if (group) return booksGroup(main, T, group, ctx, covers);
  }
  if (rest[0] === "b" && /^\d+$/.test(rest[1] || "") && T.books[Number(rest[1])]) return booksBook(main, T, Number(rest[1]), q, ctx, covers);
  if (rest[0] === "v" && /^[0-9]+$/.test(rest[1] || "") && /^[0-9]+$/.test(rest[2] || "") && booksEntry(T, "v:" + rest[1] + ":" + rest[2])) return booksBook(main, T, "v:" + rest[1] + ":" + rest[2], q, ctx, covers);
  if (rest[0] === "s" && /^[0-9]+$/.test(rest[1] || "") && booksEntry(T, "s:" + rest[1])) return booksBook(main, T, "s:" + rest[1], q, ctx, covers);
  main.append(h("p", { class: "empty" }, "הספר לא נמצא"), h("a", { href: mkHash(["read"], { tab: "editions" }) }, "חזרה למדף המהדורות"));
};
function booksShelf(main, T, q, ctx, initialCovers, opts = {}) {
  if (!opts.embedded) main.append(h("h1", { class: "page-title" }, "ספרים"), pageInfo("ספר אחד בכל כרטיס. בתוך הספר בוחרים כרך, מהדורה ומקור; כל הפניה נשמרת ברישום המקורי שלה."));
  const search = h("input", { type: "search", value: q.get("q") || "", placeholder: "חיפוש בשם ספר…", "aria-label": "חיפוש ספר" });
  const filter = h("select", { "aria-label": "ספרים לפי רבי" }, h("option", { value: "" }, "כל הרביים"), ...T.rebbeim.map((name, r) => h("option", { value: r, selected: q.get("r") === String(r) }, name)), ...(T.books.some(b => b[0] < 0) ? [h("option", { value: "-1", selected: q.get("r") === "-1" }, "אוספי פרסומים")] : []));
  const mapping = h("select", { "aria-label": "מצב מיפוי הספר", value: q.get("m") || "" }, h("option", { value: "" }, "כל מצבי המיפוי"), h("option", { value: "mapped", selected: q.get("m") === "mapped" }, "יש יחידות מקוטלגות"), h("option", { value: "pending", selected: q.get("m") === "pending" }, "טרם מופו יחידות"));
  const status = h("p", { class: "muted", role: "status", "aria-live": "polite" });
  const shelf = h("div"), more = h("div", { class: "books-more" }), pendingSources = h("div",{class:"books-pending-sources"});
  const photographed = h("input", { type: "checkbox", checked: q.get("covers") === "1", "aria-label": "רק ספרים עם צילום שער מקושר" });
  const refresh = h("button", { class: "btn", type: "button" }, "רענון צילומי השער");
  main.append(h("div", { class: "books-filters" }, search, filter, mapping, h("label", { class: "books-cover-filter" }, photographed, "רק עם צילום שער")), status, shelf, more, pendingSources,
    h("p", { class: "books-note muted" }, "צילום השער מזוהה עם המהדורה שמצוינת מתחתיו. ברישום ללא צילום מקושר אין תמונה שממתינה לטעינה. מהדורות ומקורות נפתחים בבחירה מפורשת בתוך הספר."),
    h("details", { class: "books-advanced" }, h("summary", null, "כלים למדף"), refresh));
  let limit = BOOK_SHELF_PAGE, covers = initialCovers, first = true;
  const draw = () => {
    if (!first) { covers.close(); covers = booksCovers(T); } first = false;
    shelf.replaceChildren(); more.replaceChildren(); pendingSources.replaceChildren();
    const results = booksGroupList(T, search.value, filter.value, mapping.value, photographed.checked);
    const pending = BOOK_CATALOG_INDEX.get(T)?.memberships ? results.filter(g=>g.id.startsWith("g:b:") && !g.collection) : [];
    const references = results.filter(g=>g.collection?.kind === "source_index");
    const all = results.filter(g=>!pending.includes(g) && !references.includes(g)), browsingAll = !search.value.trim() && filter.value === "" && mapping.value === "" && !photographed.checked;
    const counts = new Map();
    const shown = browsingAll ? all.filter(b => { const n = counts.get(b.r) || 0; counts.set(b.r, n + 1); return n < 12; }) : all.slice(0, limit);
    status.textContent = all.length.toLocaleString("he") + " ספרים ואוספים · " + all.filter(g => g.entries.some(e => booksCoverScans(T, e.id)?.length)).length.toLocaleString("he") + " עם צילום שער מקושר" + (pending.length ? " · " + pending.length + " מקורות ששיוכם בבדיקה" : "");
    for (const r of [...new Set(shown.map(b => b.r))]) {
      const list = shown.filter(b => b.r === r), total = all.filter(b => b.r === r).length;
      const heading = h("div", { class: "sec-h books-group-head" }, h("h2", null, T.rebbeim[r] || "אוספי פרסומים"), h("span", { class: "muted" }, total + " ספרים ואוספים"));
      if (browsingAll && total > list.length) heading.append(h("a", { href: mkHash(["books"], { r }) }, "לכל ספרי " + (T.rebbeim[r] || "")));
      const grid = h("div", { class: "books-grid" });
      const workCards = list.filter(b=>b.r>=0), unpictured = list.filter(b=>b.r<0);
      for (const b of workCards) grid.append(h("a", { class: "books-card" + (b.entries.some(e=>booksCoverScans(T,e.id)?.length)?"":" books-card-without-photo"), href: mkHash(b.entries.length === 1 ? booksPath(b.entries[0].id) : booksPath(b.id)) }, booksGroupCover(T, b, covers), h("h3", null, b.name), h("small", { class: "muted" }, b.entries.length === 1 ? "כרך ומקור אחד" : b.entries.length + " כרכים, מהדורות ומקורות"), h("small", { class: "books-mapping" }, b.mapped ? "יש יחידות מקוטלגות" : "טרם מופו יחידות"), booksDigitalSeries(b.entries.find(e => e.series != null)?.series) ? h("small", { class: "books-digital-badge" }, "יש מהדורה דיגיטלית") : null));
      const textList = unpictured.length ? h("details", { class: "books-unphotographed", open: !workCards.length || !!search.value.trim() },
        h("summary", null, unpictured.length + " ספרים ואוספים ללא צילום שער מקושר"), h("ul", { class: "books-text-list" }, ...unpictured.map(b => h("li", null,
          h("a", { class: "books-text-card", href: mkHash(b.entries.length === 1 ? booksPath(b.entries[0].id) : booksPath(b.id)) }, b.name),
          h("small", { class: "muted" }, b.collection ? "אוסף פרסומים של ההוצאה" : b.entries.length === 1 ? "כרך ומקור אחד" : b.entries.length + " כרכים, מהדורות ומקורות"))))) : null;
      shelf.append(h("section", { class: "books-group", "aria-label": T.rebbeim[r] || "אוספי פרסומים" }, heading, workCards.length ? grid : null, textList));
    }
    if (pending.length) pendingSources.append(h("details",{open:!!search.value.trim()},h("summary",null,"מקורות נוספים — שיוך לספר בבדיקה ("+pending.length+")"),
      h("p",{class:"books-note"},"אלה רישומי יחידות ומפתחות שעדיין לא שויכו לספר בקטלוג. הם נשמרים כאן כדי שאפשר יהיה לפתוח אותם, ואינם נספרים כספרים נוספים."),
      h("ul",{class:"books-text-list"},...pending.map(g=>h("li",null,h("a",{href:mkHash(booksPath(g.id))},g.name),h("small",{class:"muted"},T.rebbeim[g.r]||""))))));
    if (references.length) pendingSources.append(h("details",{open:!!search.value.trim()},h("summary",null,"מפתחות ומאגרי מאמרים ("+references.length+")"),
      h("ul",{class:"books-text-list"},...references.map(g=>h("li",null,h("a",{href:mkHash(booksPath(g.id))},g.name))))));
    if (!all.length && !pending.length && !references.length) shelf.append(h("p", { class: "empty" }, "לא נמצאו ספרים התואמים לחיפוש."));
    if (!browsingAll && shown.length < all.length) more.append(h("button", { class: "btn", type: "button", onclick: () => { limit += BOOK_SHELF_PAGE; draw(); } }, "הצגת ספרים נוספים"));
  };
  const change = () => { limit = BOOK_SHELF_PAGE; quietHash(mkHash(["books"], { q: search.value || "", r: filter.value, m: mapping.value, covers: photographed.checked ? "1" : "" })); draw(); };
  const refreshCovers = async () => { refresh.disabled = true; await booksCoverManifest(true); if (ctx.alive()) draw(); refresh.disabled = false; };
  refresh.addEventListener("click", refreshCovers);
  const regainFocus = () => { if (Date.now() - bookCoverManifestAt >= 60000) void refreshCovers(); };
  window.addEventListener("focus", regainFocus);
  ctx.cleanup = () => { covers.close(); window.removeEventListener?.("focus", regainFocus); };
  search.addEventListener("input", change); filter.addEventListener("change", change); mapping.addEventListener("change", change); photographed.addEventListener("change", change); draw();
  if (!ctx.keep) window.scrollTo(0, 0);
}
async function booksBook(main, T, id, q, ctx, covers) {
  const entry = booksEntry(T, id), { r, name, source } = entry;
  document.title = name + " · ספרים · חברותא";
  main.append(h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["read"], { tab: "editions" }) }, "ספרייה"), " › ", h("a", { href: mkHash(["read"], { tab: "editions", r }) }, T.rebbeim[r] || "אוספי פרסומים")),
    h("header", { class: "books-book-head" }, booksCover(T, id, covers), h("div", null, h("h1", { class: "page-title" }, name), h("p", { class: "muted" }, [T.rebbeim[r], source].filter(Boolean).join(" · ")), h("a", { href: entry.series == null ? mkHash(["tree", "b", id]) : mkHash(["tree", "r", r], { s: entry.series }) }, "הספר בעץ הידע"))));
  { const digital = booksDigitalEntry(entry.series); if (digital) main.append(digital); }
  if (entry.collection?.kind === "publisher_collection") main.append(h("p", { class: "books-note" }, "אוסף של " + entry.collection.count + " קובצי פרסום נפרדים מאתר קה״ת: מאמרים, שיחות ותדפיסים. קה״ת היא ההוצאה לאור; לא נקבע לאוסף מחבר אחד. הרישום אינו ספר אחד בעל מספר פרקים זה."));
  if (entry.collection?.kind === "source_index") main.append(h("p",{class:"books-note"},"זהו מפתח הכולל "+entry.collection.count+" רישומי מקורות, ולא כרך מודפס אחד."));
  if (entry.unverifiedSource) main.append(h("p", { class: "books-note" }, "זהו רישום מבנה. שיוך סריקה לכרך זה טרם אומת; עותקים עם קישור מפורש זמינים בבחירת המקור של הסדרה."));
  if (entry.authorReview) main.append(h("p", {class:"books-note"}, booksAuthorReview(T, entry.authorReview)));
  const unitAuthorNote = booksUnitAuthorNote(T,entry);
  if (unitAuthorNote) main.append(h("p",{class:"books-note"},unitAuthorNote));
  const group = booksGroups(T).find(g => g.entries.some(e => e.id === id));
  if (group?.entries.length > 1) main.append(h("p", null, h("a", { href: mkHash(booksPath(group.id)) }, "בחירת כרך, מהדורה ומקור של " + group.name)));
  const content = h("div", null, h("p", { role: "status" }, "טוען את תוכן הספר…")); main.append(content);
  let meta;
  try { meta = await booksMetadata(T, id); }
  catch (_) { if (ctx.alive()) content.replaceChildren(h("p", null, "תוכן הספר לא נטען."), h("button", { class: "btn", type: "button", onclick: () => route() }, "ניסיון נוסף")); return; }
  if (!ctx.alive()) return; content.replaceChildren();
  content.append(h("p", { class: "books-note books-mapping" }, meta.ids.length ? meta.ids.length.toLocaleString("he") + (entry.collection ? " פרסומים מקוטלגים באוסף." : " יחידות מקוטלגות · רישום יחידות אינו מעיד שהספר מופה במלואו.") : "הספר רשום בקטלוג; תוכן העניינים טרם מופה."));
  if (entry.unitBooks.length === 1) { const native = treeNativeContents(T, entry.unitBooks[0]); if (native) content.append(native); }
  if (entry.series != null) {
    const series = T.series[entry.series];
    if (series.cl && !booksDigitalSeries(entry.series)) content.append(treeSourceLink("פתיחת הסדרה בספריית חב״ד", "cl:" + series.cl, { title: series.n, author: T.rebbeim[r], book: series.n }));
    if (entry.unitBooks.length) content.append(h("p", { class: "books-note" }, "מפתחות המקושרים לאותה סריקה: ", ...entry.unitBooks.map(b => h("a", { href: mkHash(["tree", "b", b]) }, T.books[b][1] + " · "))));
    if (!entry.document && !meta.scans.length && series.col?.length) content.append(h("ul", null, ...series.col.map(([title, url]) => h("li", null, treeSourceLink(title, "https://media.col.org.il/files/uploads/original/" + url, { title, author: T.rebbeim[r], book: series.n })))));
  }
  if (entry.document) content.append(sourceLink({title: name, book: name, author: T.rebbeim[r] || "", url: entry.document}, "פתיחת המקור המקושר", {class:"btn"}));
  if (meta.scans.length) {
    const choose = h("select", { "aria-label": "בחירת סריקת המקור" }, ...meta.scans.map((s, i) => h("option", { value: i }, "היברובוקס · " + s.book)));
    const page = h("input", { type: "number", min: "1", max: "99999", step: "1", value: booksPageNumber(q.get("page")) || 1, required: true, "aria-label": "מספר הדף בקובץ הספר" });
    const message = h("p", { class: "muted", role: "status" });
    const open = h("a", { class: "btn", href: meta.scans[0].url, "aria-haspopup": "dialog", onclick: e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0) return;
      e.preventDefault(); SourceReader.open(booksSourceInfo(T, id, meta.scans[Number(choose.value)]), e.currentTarget);
    } }, "פתיחת הספר מתחילתו");
    const resume = h("div", { class: "books-resume" });
    const updateResume = () => {
      const scan = meta.scans[Number(choose.value)], saved = booksSavedScan(scan);
      resume.replaceChildren(saved ? sourceLink({ ...booksSourceInfo(T, id, scan, saved.pdfPage), url: saved.url }, "המשך מהמקום ששמרת · דף " + saved.pdfPage, { class: "btn" }) : null);
    };
    choose.addEventListener("change", () => { open.href = meta.scans[Number(choose.value)].url; updateResume(); });
    window.addEventListener("sourceschange", updateResume);
    const cleanup = ctx.cleanup; ctx.cleanup = () => { cleanup?.(); window.removeEventListener?.("sourceschange", updateResume); };
    updateResume();
    const jump = h("form", { class: "books-jump", onsubmit: e => {
      e.preventDefault(); const p = booksPageNumber(page.value);
      if (!p) { message.textContent = "יש להזין מספר דף שלם בין 1 ל־99999."; page.focus(); return; }
      message.textContent = ""; SourceReader.open(booksSourceInfo(T, id, meta.scans[Number(choose.value)], p), jump.querySelector("button"));
    } }, h("label", null, "מעבר לדף בקובץ ", page), h("button", { class: "btn", type: "submit" }, "פתיחת הדף"));
    content.append(h("section", { class: "books-reader-entry", "aria-label": "דפדוף בספר" }, h("h2", null, "דפדוף בספר"), meta.scans.length > 1 ? choose : null, open, resume, jump, message, h("p", { class: "muted" }, "בקורא אפשר לעבור לדף הקודם והבא או להזין כל מספר דף בקובץ. המספר בקובץ עשוי להיות שונה מהעמוד המודפס. דף שאינו קיים בסריקה לא ייטען.")));
  } else if (!entry.document) content.append(h("p", { class: "books-note" }, "אפשר לפתוח את היחידות שקוטלגו ואת המקורות המקושרים של הסדרה."));
  if (!meta.ids.length) { if (!ctx.keep) window.scrollTo(0, 0); return; }
  const search = h("input", { type: "search", placeholder: "חיפוש בתוכן הספר או בעמוד המודפס…", "aria-label": "חיפוש בתוכן הספר" });
  const select = h("select", { "aria-label": "מעבר ליחידה בספר" });
  const list = h("ol", { class: "books-contents" }), count = h("p", { class: "muted", role: "status" }), more = h("div");
  const rows = meta.ids.map(i => treeRow(T, i)).filter(Boolean);
  let limit = 100;
  const draw = () => {
    const words = norm(search.value).split(" ").filter(Boolean), filtered = rows.filter(u => words.every(w => norm([u[2], u[3], u[4], u[5]].join(" ")).includes(w)));
    select.replaceChildren(h("option", { value: "" }, "בחירת כותרת או עמוד"), ...filtered.map((u, i) => h("option", { value: i }, [u[2], u[4] ? "ע׳ " + u[4] : ""].filter(Boolean).join(" · "))));
    select.onchange = () => { if (select.value === "") return; const u = filtered[Number(select.value)], info = booksUnitInfo(T, id, u), read = ftHashFor(String(u[9] || "")) || ftHashFor(info.url); if (read) { go(ftTextHref(read)); return; } if (sourceURL(info.url)) SourceReader.open(info, select); };
    list.replaceChildren(...filtered.slice(0, limit).map(u => {
      const info = booksUnitInfo(T, id, u);
      return h("li", null, sourceURL(info.url) ? treeSourceLink(u[2] || "ללא כותרת", info.url, { ...info, text: u[9] }) : h("span", null, u[2] || "ללא כותרת"), h("small", { class: "muted" }, [T.books[u[0]][0] !== r ? info.author : "", u[3], u[4] ? "ע׳ " + u[4] : "", u[5]].filter(Boolean).join(" · ")));
    }));
    count.textContent = filtered.length.toLocaleString("he") + " יחידות בתוכן המקוטלג"; more.replaceChildren();
    if (filtered.length > limit) more.append(h("button", { class: "btn", type: "button", onclick: () => { limit += 100; draw(); } }, "הצגת יחידות נוספות"));
    if (!filtered.length) list.append(h("li", null, "לא נמצאו יחידות להצגה."));
  };
  search.addEventListener("input", () => { limit = 100; draw(); });
  content.append(h("h2", null, "תוכן הספר"), h("div", { class: "books-filters" }, search, select), count, list, more); draw();
  if (!ctx.keep) window.scrollTo(0, 0);
}

/* חברותא · שערי לימוד: רשומת ביאור אחת, עוגנים וקשרים בכמה הקשרים. */
function learningNorm(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0591-\u05c7]/g, "").replace(/["'״׳]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
function learningRecords(core, catalog) {
  const assignments = new Map((catalog.assignments || []).map(a => [a.doc, a]));
  const anchors = new Map((catalog.anchors || []).map(a => [a.id, a]));
  const records = new Map();
  for (const doc of core.docs || []) {
    if (doc.kind === "dorot" || records.has(doc.id)) continue;
    const assignment = assignments.get(doc.id);
    const home = assignment?.home || doc.gate || "torah";
    const linked = (assignment?.anchors || []).map(id => anchors.get(id)).filter(Boolean);
    records.set(doc.id, { doc, home, anchors: linked, gates: [...new Set([home, ...linked.map(a => a.gate)])] });
  }
  return [...records.values()];
}
function learningMaps(places, gate) {
  return (places.maps || []).filter(map => (gate.maps || []).some(s => s.kind === map.k && (!s.name || s.name === map.n)));
}
function learningSourceKey(row) {
  return row[8] || JSON.stringify([row[0], row[2], row[3], row[5], row[7]]);
}
function learningSources(maps) {
  const rows = new Map();
  for (const map of maps) for (const row of map.rows || []) {
    const key = learningSourceKey(row);
    if (!rows.has(key)) rows.set(key, row);
  }
  return [...rows.values()];
}
function learningGateCards(catalog, options = {}) {
  const records = learningRecords(S.core, catalog);
  return h("section", { class: "h-sec learning-home", "aria-labelledby": "learning-title" },
    h("header", { class: "h-sec-h" }, h(options.page ? "h1" : "h2", { id: "learning-title", class: options.page ? "page-title" : null }, "שערי הלימוד")),
    h("div", { class: "learning-gates" }, catalog.gates.map(gate => {
      const count = records.filter(r => r.gates.includes(gate.id)).length;
      return h("a", { class: "learning-gate", href: mkHash(["learn", gate.id]) },
        h("h3", null, gate.title), h("p", null, gate.description),
        h("small", null, count ? fmt(count) + " ביאורים שפורסמו" : "מקורות ללימוד · ביאורים יתווספו לאחר בקרה"));
    })));
}
function learningCommentaryList(records, activeAnchor) {
  if (!records.length) return h("p", { class: "empty" }, "עדיין אין כאן ביאורים שפורסמו. אפשר ללמוד מן המקורות שבהמשך.");
  return h("ul", { class: "learning-docs" }, records.map(record => {
    const doc = record.doc, links = record.anchors.filter(a => a.id !== activeAnchor);
    return h("li", null,
      h("h3", null, h("a", { href: mkHash(["biur", doc.id]) }, doc.title)),
      (doc.gate === "calendar" && doc.occasion) ? h("p", { class: "muted" }, doc.occasion) : doc.p ? h("p", { class: "muted" }, "פורסם בפרשת " + doc.p) : null,
      links.length ? h("div", { class: "learning-tags" }, links.map(a => h("a", { class: "fchip", href: mkHash(["learn", a.gate, a.id]) }, a.title))) : null);
  }));
}
function learningAnchorCards(anchors, records) {
  return h("div", { class: "learning-topic-grid" }, anchors.map(anchor => {
    const count = records.filter(record => record.anchors.some(a => a.id === anchor.id)).length;
    return h("a", { class: "learning-topic", href: mkHash(["learn", anchor.gate, anchor.id]) },
      h("small", null, anchor.path.slice(0, -1).join(" · ")),
      h("h3", null, anchor.title), h("span", null, fmt(count) + " ביאורים · לקריאה ←"));
  }));
}
function learningBrowseSources(host, places, gate, q) {
  const maps = learningMaps(places, gate), sources = learningSources(maps);
  host.append(h("p", { class: "learning-meta" }, fmt(sources.length) + " פריטי מקור"));
  if (maps.length > 1) host.append(h("details", { class: "learning-map-picker" },
    h("summary", null, "בחירה לפי " + (gate.id === "calendar" ? "מועד" : "ספר")),
    h("div", { class: "learning-tags" }, maps.map(map => h("a", { class: "fchip", href: mkHash(["tree", "m", map.k, map.n]) },
      map.n, h("small", null, fmt(learningSources([map]).length)))))));
  const input = h("input", { type: "search", class: "learning-search", value: q.get("q") || "",
    placeholder: "חיפוש מאמר, ספר או מילות פתיחה…", "aria-label": "חיפוש במקורות של " + gate.title });
  const authorIds = [...new Set(sources.map(row => row[0]))].sort((a, b) => a - b);
  const requestedAuthor = q.get("author") || "";
  const author = h("select", { class: "learning-author", "aria-label": "סינון לפי מחבר" },
    h("option", { value: "", selected: !requestedAuthor }, "כל המחברים"),
    authorIds.map(id => h("option", { value: String(id), selected: requestedAuthor === String(id) }, places.rebbeim[id] || "לא זוהה")));
  author.value = authorIds.some(id => String(id) === requestedAuthor) ? requestedAuthor : "";
  const output = h("div", { class: "learning-source-results" });
  let page = Math.max(1, Number.parseInt(q.get("page"), 10) || 1);
  const pageSize = 12;
  const draw = () => {
    const query = learningNorm(input.value);
    const rows = sources.filter(row => (!author.value || String(row[0]) === author.value) &&
      learningNorm([row[3], row[2], places.rebbeim[row[0]], row[4], row[5]].join(" ")).includes(query));
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    page = Math.min(page, pageCount);
    const params = { tab: "sources" };
    if (input.value.trim()) params.q = input.value.trim();
    if (author.value) params.author = author.value;
    if (page > 1) params.page = String(page);
    quietHash(mkHash(["learn", gate.id], params));
    const first = (page - 1) * pageSize, shown = rows.slice(first, first + pageSize);
    output.replaceChildren(h("p", { class: "learning-meta", role: "status", "aria-live": "polite" },
      rows.length ? fmt(first + 1) + "–" + fmt(first + shown.length) + " מתוך " + fmt(rows.length) + " מקורות" : "לא נמצאו מקורות בסינון הזה."));
    if (!rows.length) return;
    output.append(h("ul", { class: "learning-source-list" }, shown.map(row => {
      const [authorId, genre, book, title, year, sourcePage, occasion, url] = row;
      const metadata = [places.rebbeim[authorId] || "לא זוהה", book, sourcePage ? "עמ׳ " + sourcePage : "", year].filter(Boolean);
      return h("li", { class: "learning-source-card" },
        h("h3", null, url ? treeSourceLink(treeT(title), url, { author: places.rebbeim[authorId], book, page: sourcePage }) : treeT(title)),
        h("p", { class: "learning-source-meta" }, metadata.join(" · ")));
    })));
    if (pageCount > 1) output.append(h("nav", { class: "learning-pagination", "aria-label": "עמודי המקורות" },
      page > 1 ? h("a", { class: "btn", rel: "prev", href: mkHash(["learn", gate.id], { ...params, page: String(page - 1) }) }, "→ הקודמים") : h("span"),
      h("span", null, "עמוד " + fmt(page) + " מתוך " + fmt(pageCount)),
      page < pageCount ? h("a", { class: "btn", rel: "next", href: mkHash(["learn", gate.id], { ...params, page: String(page + 1) }) }, "הבאים ←") : h("span")));
  };
  input.addEventListener("input", () => { page = 1; draw(); });
  author.addEventListener("change", () => { page = 1; draw(); });
  host.append(h("div", { class: "learning-filters" }, input, h("label", { class: "learning-author-label" }, h("span", null, "מחבר"), author)), output,
    h("details", { class: "learning-source-note" }, h("summary", null, "על המקורות והמיפוי"),
      h("p", null, gate.id === "prayer" || gate.id === "chazal" ?
        "המקורות מוצגים לפי המיפוי הקיים. השיוך לקטעי תפילה ולמראי מקום מדויקים נבדק בהדרגה; פריטי מקור נספרים בנפרד מביאורים." :
        "המקורות מוצגים לפי המיפוי הקיים. שיוך לפי כותרת או זמן אמירה אינו תמיד עיסוק ישיר בנושא.")));
  draw();
}
VIEWS.learn = async function(rest, q, ctx) {
  Aside.detach?.();
  /* עמוד האינדקס (#/learn בלי שער) על הציר המשותף; דפי השער והקריאה נשארים ברוחבם */
  const main = $("#view"); main.className = "main page learning" + (rest[0] ? "" : " ix-page"); main.textContent = "";
  if (!ctx.keep) window.scrollTo(0, 0);
  let catalog;
  try { catalog = await loadChunk("learning"); }
  catch (error) { if (ctx.alive()) main.append(h("div", { class: "empty" }, "לא ניתן לטעון את שערי הלימוד. ", h("button", { class: "btn", onclick: () => route() }, "ניסיון נוסף"))); return; }
  if (!ctx.alive()) return;
  const gateId = rest[0], anchorId = rest[1], gate = catalog.gates.find(g => g.id === gateId);
  if (!gateId) {
    document.title = "ביאורים · חברותא";
    const n = learningRecords(S.core, catalog).length;
    main.append(
      h("h1", { class: "page-title" }, "ביאורים"),
      pageInfo(
        "חלק מן הביאורים הם טיוטה, ומסומנים בראש העמוד.",
        "ביאור המשויך לכמה שערים נספר פעם אחת בסך הכול."),
      h("nav", { class: "lib-tabs learn-links", "aria-label": "עוד בביאורים" },
        h("a", { href: mkHash(["biurim"]) }, "ספר הביאורים · בראשית"),
        h("a", { href: mkHash(["daily"]) }, "לימוד יומי"),
        h("a", { href: mkHash(["sheets"]) }, "דפי שיעור"),
        h("a", { href: mkHash(["study"]) }, "הלימוד שלי")),
      continueLink(),
      learningGateCards(catalog, { page: false }),
      h("p", { class: "learning-meta" }, fmt(n) + " ביאורים"),
      h("p", null, h("a", { href: mkHash(["topics"]) }, "מפתח הנושאים ←")));
    return;
  }
  const anchor = anchorId && catalog.anchors.find(a => a.id === anchorId && a.gate === gateId);
  if (!gate || (anchorId && !anchor)) {
    main.append(h("div", { class: "empty" }, "שער הלימוד לא נמצא. ", h("a", { href: mkHash(["learn"]) }, "לכל השערים"))); return;
  }
  document.title = (anchor?.title || gate.title) + " · חברותא";
  const heading = h("h1", { class: "page-title", tabindex: "-1" }, anchor?.title || gate.title);
  main.append(h("nav", { class: "crumbs", "aria-label": "מיקום" },
    h("a", { href: mkHash(["home"]) }, "חברותא"), h("span", { "aria-hidden": "true" }, "›"),
    h("a", { href: mkHash(["learn"]) }, "ביאורים"), h("span", { "aria-hidden": "true" }, "›"),
    anchor ? h("a", { href: mkHash(["learn", gateId]) }, gate.title) : h("span", { "aria-current": "page" }, gate.title),
    anchor ? [h("span", { "aria-hidden": "true" }, "›"), h("span", { "aria-current": "page" }, anchor.title)] : null),
    h("header", { class: "learning-header" }, heading,
      h("p", { class: "lede" }, anchor ? anchor.path.join(" · ") : gate.description)));
  heading.focus?.({ preventScroll: true });
  const allRecords = learningRecords(S.core, catalog);
  const records = allRecords.filter(r => r.gates.includes(gateId) && (!anchor || r.anchors.some(a => a.id === anchor.id)));
  if (anchor) {
    main.append(h("section", { class: "learning-section", "aria-label": "ביאורים שפורסמו" },
      h("h2", null, "ביאורים שפורסמו · " + fmt(records.length)), learningCommentaryList(records, anchorId)));
    const evidence = anchor.evidence, doc = getDoc(evidence.doc);
    if (doc) main.append(h("p", null, h("a", { href: mkHash(["biur", doc.id, evidence.part]) }, "למהלך המבואר במקומו ←")));
    main.append(h("p", null, h("a", { href: mkHash(["learn", gateId]) }, "→ חזרה ל" + gate.title)));
    return;
  }
  const sourceTab = q.get("tab") === "sources" || (!q.has("tab") && !!q.get("q"));
  const sourceParams = { tab: "sources" };
  if (q.get("q")) sourceParams.q = q.get("q");
  main.append(h("nav", { class: "learning-tabs", "aria-label": "תוכן שער הלימוד" },
    h("a", { href: mkHash(["learn", gateId]), "aria-current": !sourceTab ? "page" : null }, "ביאורים ונושאים", h("small", null, fmt(records.length))),
    h("a", { href: mkHash(["learn", gateId], sourceParams), "aria-current": sourceTab ? "page" : null }, "עיון במקורות")));
  if (!sourceTab) {
    const anchors = catalog.anchors.filter(a => a.gate === gateId).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (anchors.length) main.append(h("section", { class: "learning-section" }, h("h2", null, "במה נלמד?"), learningAnchorCards(anchors, records)));
    if (gateId === "torah") main.append(h("section", { class: "learning-section" }, h("h2", null, "לפי פרשה"),
      h("div", { class: "learning-tags" }, (S.core.parshiyot || []).map(p => h("a", { class: "fchip", href: parshaHrefOf(p.n) }, p.he)))));
    main.append(h("section", { class: "learning-section", "aria-label": "ביאורים שפורסמו" },
      h("h2", null, "ביאורים שפורסמו · " + fmt(records.length)), learningCommentaryList(records)),
      h("a", { class: "learning-source-entry", href: mkHash(["learn", gateId], { tab: "sources" }) },
        h("b", null, "עיון במקורות ←")));
  } else {
    const host = h("section", { class: "learning-section learning-source-browser", "aria-label": "מקורות ללימוד" },
      h("h2", null, "עיון במקורות"), h("p", { class: "learning-loading", role: "status" }, "טוען מקורות…"));
    main.append(host);
    let places;
    try { places = await loadChunk("places"); }
    catch (error) {
      if (ctx.alive()) { host.textContent = ""; host.append(h("h2", null, "עיון במקורות"), h("p", { class: "empty" }, "לא ניתן לטעון את המקורות. ", h("button", { class: "btn", onclick: () => route({ keep: true }) }, "ניסיון נוסף"))); }
      return;
    }
    if (!ctx.alive()) return;
    host.textContent = ""; host.append(h("h2", null, "עיון במקורות"));
    learningBrowseSources(host, places, gate, q);
  }
  main.append(h("p", { class: "learning-footer-link" }, h("a", { href: mkHash(["topics"]) }, "למפתח הנושאים המשותף ←")));
};

/* חברותא · שער האתר (#/home): מה זה חברותא, הפרשיות (כל פרשה — כרטיס), פרשת השבוע, הלימוד היומי, מה חדש, עץ הידע, ואיך לומדים כאן.
   וגם רכיבים משותפים לעמודי הפרשה (בראשית — reader.js, שאר הפרשיות — tree.js): כותרת הפרשה והמעבר לפרשה הקודמת/הבאה. */

/* ---------- לוח עברי (Intl, בלי ספריות) ---------- */
const HEB_MONTH = { Tishri: "תשרי", Heshvan: "חשוון", Kislev: "כסלו", Tevet: "טבת", Shevat: "שבט", Adar: "אדר", "Adar I": "אדר א׳", "Adar II": "אדר ב׳", Nisan: "ניסן", Iyar: "אייר", Sivan: "סיוון", Tamuz: "תמוז", Av: "אב", Elul: "אלול" };
function hebParts(d) {
  try {
    const f = new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const ps = f.formatToParts(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)));
    const g = t => ps.find(x => x.type === t)?.value;
    return { d: +g("day"), m: g("month"), y: +String(g("year") || "").replace(/\D/g, "") };
  } catch (e) { return null; }
}
/** ״ג׳ בחשוון תשפ״ז״ */
function hebDate(d) {
  const p = hebParts(d); if (!p || !HEB_MONTH[p.m]) return "";
  return `${gem(p.d)} ב${HEB_MONTH[p.m]} ${p.y ? hebYear(p.y) : ""}`.trim();
}
/** פרשת השבוע — מלוח השבתות שנבנה עם האתר (build_app.py: week_calendar, חוץ לארץ): השבת הקרובה (או היום, בשבת).
   מחזיר את שם הפרשה הראשונה (בפרשיות מחוברות — הראשונה; weekParshas — שתיהן). שבת של חג — null. */
function weekParshas(today = new Date()) {
  const W = S.core?.weeks || [];
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const t = iso(today);
  const w = W.find(x => x[0] >= t);
  return w ? w[1] : [];
}
function weekParsha(today = new Date()) { return weekParshas(today)[0] || null; }

/* ---------- רכיבים משותפים לעמודי הפרשה ---------- */
const PARSHA_DESC = {
  "בראשית": "ספר ביאורים שלם: כל פסוקי הפרשה שיש עליהם מאמרים — יחידה אחר יחידה, ושרשראות הדורות על הפסוקים המרכזיים.",
  "נח": "שרשראות מבוארות על פסוקי הפרשה וההפטרה, ומיפוי כל המקורות בעץ הידע.",
};
function parshaInfo(p) {
  const list = S.core.parshiyot || [], i = list.findIndex(x => x.n === p), rec = list[i] || { n: p, he: "פרשת " + p };
  const site = S.core.site || {};
  const chains = (site.chains || {})[p] || [], src = (site.sources || {})[p] || 0;
  const stage = rec.home ? "full" : chains.length ? "chains" : "map";
  const book = rec.b || "בראשית", inBook = list.filter(x => (x.b || "בראשית") === book).findIndex(x => x.n === p);
  return { ...rec, i, book, ord: gem(inBook + 1), chains, src, stage, prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}
const STAGE_LABEL = { full: "ביאור מלא", chains: "שרשראות מבוארות", map: "מיפוי מקורות" };
function weekBadge(p) { return weekParshas().includes(p) ? h("span", { class: "wk" }, "פרשת השבוע") : null; }
function parshaHead(p, o = {}) {
  const P = parshaInfo(p);
  return [
    learnCrumbs("פרשת " + p),
    h("header", { class: "phead2" },
      h("p", { class: "kicker" }, h("span", null, `פרשה ${P.ord} בספר ${P.book}`), h("span", { class: "stage s-" + P.stage }, STAGE_LABEL[P.stage]), weekBadge(p)),
      h("h1", { class: "page-title" }, "פרשת " + p),
      o.lede ? h("p", { class: "lede" }, o.lede) : null,
      o.stats && o.stats.length ? h("ul", { class: "pstats" }, o.stats.map(([n, l]) => h("li", null, h("b", null, typeof n === "number" ? fmt(n) : n), h("span", null, l)))) : null,
      o.extra || null)];
}
function parshaHrefOf(n) { return n === S.core.parsha ? mkHash(["biurim"]) : mkHash(["parsha", n]); }
function parshaPager(p) {
  const P = parshaInfo(p);
  if (!P.prev && !P.next) return null;
  return h("nav", { class: "ppager2", "aria-label": "פרשה קודמת והבאה" },
    P.prev ? h("a", { href: parshaHrefOf(P.prev.n), rel: "prev", class: "prev" }, h("small", null, "→ הפרשה הקודמת"), h("b", null, P.prev.he)) : h("span"),
    P.next ? h("a", { href: parshaHrefOf(P.next.n), rel: "next", class: "next" }, h("small", null, "הפרשה הבאה ←"), h("b", null, P.next.he)) : h("span"));
}

/* ---------- השער ---------- */
VIEWS.home = async function (rest, q, ctx) {
  Aside.detach?.();
  const main = $("#view"); main.className = "main home"; main.textContent = "";
  document.title = "חברותא · לימוד במאמרי חסידות";
  const site = S.core.site || {};
  const today = new Date(), wk = weekParsha(today), wks = weekParshas(today), hd = hebDate(today);
  const [ft, freshFeed] = await Promise.all([
    loadChunk("text/index").catch(() => null),
    loadChunk("new").catch(() => null),
  ]);
  if (!ctx.alive()) return;
  const nBiurim = new Set((S.core.docs || []).filter(d => d.kind !== "dorot").map(d => d.id)).size;
  const nSeries = ft?.series?.length || 0;
  const nPages = (ft?.series || []).reduce((a, s) => a + (s.pages || 0), 0);
  const newsItems = freshFeed ? freshNewsItems(freshFeed) : [];
  const N = { generated: (freshFeed?.generated || "").slice(0, 10), n: newsItems.length, sources: freshFeed?.sources || 0, top: newsItems };
  const T = site.tree || {};

  /* שער mobile-first: בלי כותרת גדולה ובלי קיצורי ספרים. חיפוש + משבצת פרשת השבוע, ואז המדורים.
     הזמנות ההתאמה בסוף העמוד. הספירות מגיעות מהנתונים החיים, בלי מספרים קשיחים. */
  const bestResume = studyRecent(S.core.docs, readPos, Date.now(), 1)[0];
  const resume = bestResume ? h("a", { class: "h-resume", href: studyHref(bestResume) },
    h("span", { class: "h-resume-k" }, "המשך לימוד"),
    h("span", { class: "h-resume-t" }, bestResume.d.title),
    h("span", { class: "h-resume-m" }, "מקום קריאה נשמר" + (bestResume.p?.t ? " · " + studyDate(bestResume.p.t) : "")),
    h("span", { class: "h-resume-go", "aria-hidden": "true" }, "להמשיך ←")) : null;

  const sin = h("input", { type: "search", name: "q", id: "h-q", placeholder: "ספר, ביאור, מושג או ד״ה…", autocomplete: "off" });
  const search = q => go(mkHash(["search"], q ? { q } : {}));
  const searchForm = h("form", { class: "h-search", role: "search", "aria-label": "חיפוש באתר", onsubmit: e => { e.preventDefault(); search(sin.value.trim()); } },
    h("label", { class: "h-search-l", for: "h-q" }, "חיפוש בספרים ובביאורים"),
    h("div", { class: "h-search-row" }, icon("i-search"), sin, h("button", { class: "btn primary", type: "submit" }, "חיפוש")));

  const weekSq = () => h("span", { class: "h-week-sq", "aria-hidden": "true" }, icon("n-daily"));
  const weekTile = (() => {
    if (!wk) {
      const href = mkHash(["daily"]);
      const aria = "לימוד יומי" + (hd ? ", " + hd : "");
      return h("a", { class: "h-week", href, "aria-label": aria },
        weekSq(),
        h("span", { class: "h-week-txt" },
          h("span", { class: "h-week-k" }, "לימוד יומי"),
          h("span", { id: "h-week", class: "h-week-t" }, "תניא וליקוטי תורה"),
          hd ? h("span", { class: "h-week-d" }, hd) : null));
    }
    const href = parshaHrefOf(wk);
    const extra = wks.length > 1 ? wks.slice(1).map(x => "–" + x).join("") : "";
    const name = wk + extra;
    const aria = "פרשת השבוע: " + name + (hd ? ", " + hd : "");
    return h("a", { class: "h-week", href, "aria-label": aria },
      weekSq(),
      h("span", { class: "h-week-txt" },
        h("span", { class: "h-week-k" }, "פרשת השבוע"),
        h("span", { id: "h-week", class: "h-week-t" }, name),
        hd ? h("span", { class: "h-week-d" }, hd) : null));
  })();

  const lead = h("section", { class: "h-lead", "aria-labelledby": "h-title" },
    h("h1", { class: "sr-only", id: "h-title" }, "חברותא"),
    searchForm, weekTile);

  const card = (ord, href, title, desc, go) => h("li", { class: "h-card" },
    h("p", { class: "h-card-n", "aria-hidden": "true" }, ord),
    h("h3", null, h("a", { href }, title)),
    desc ? h("p", { class: "h-card-d" }, desc) : null,
    h("p", { class: "h-card-go", "aria-hidden": "true" }, go + " ←"));
  const newsDate = N.generated ? N.generated.split("-").reverse().join(".") : "";
  const entries = h("section", { class: "h-entries", "aria-labelledby": "h-entries-t" },
    h("header", { class: "h-sec-row" }, h("h2", { id: "h-entries-t" }, "המדורים")),
    h("ul", { class: "h-cards" },
      card("01", mkHash(["read"]), "ספרייה", nSeries ? `${fmt(nSeries)} סדרות · ${fmt(nPages)}\u00a0עמודים` : "", "אל הספרים"),
      card("02", mkHash(["learn"]), "ביאורים", `${fmt(nBiurim)} ביאורים`, "אל שערי הלימוד"),
      card("03", mkHash(["tree"]), "עץ וזמן", `${fmt(T.units || 0)} יחידות · ${T.series || 0} סדרות`, "לעץ")),
    h("ul", { class: "h-rows" },
      h("li", { class: "h-row" },
        h("h3", null, h("a", { href: mkHash(["topics"]) }, "מפתח")),
        h("p", null, "מושגי החסידות, האישים, הזמנים והדימויים."),
        h("span", { class: "h-row-go", "aria-hidden": "true" }, "←")),
      h("li", { class: "h-row h-row-news" },
        h("h3", null, h("a", { href: mkHash(["new"]) }, "מה חדש"), newsDate ? h("small", null, newsDate) : null),
        (N.top || []).length ? h("ul", { class: "h-row-list" }, N.top.slice(0, 2).map(i => h("li", null, h("a", { href: i.u, target: "_blank", rel: "noopener", dir: i.lang === "he" ? "rtl" : "auto" }, i.t), h("small", null, i.src))))
          : null,
        h("a", { class: "h-row-more", href: mkHash(["new"]) }, N.n ? `כל ${fmt(N.n)} הפריטים ←` : "לכל הפריטים ←"))));

  const invites = h("div", { class: "h-after" }, ...[readingSetupInvite()].filter(Boolean));

  main.append(...[resume, lead, entries, studyShelf(), invites].filter(Boolean));
  if (!ctx.keep) window.scrollTo(0, 0);
};


VIEWS.about = async function (rest, q, ctx) {
  Aside.detach?.();
  const main = $("#view"); main.className = "main page about"; main.textContent = "";
  document.title = "אודות ושיטת העבודה · חברותא";
  const site = (S.core.site || {});
  const homeDocs = docsOf(S.home);
  const nVerse = homeDocs.verse.length, nHomeChains = homeDocs.chain.length;
  const chainPars = Object.entries(site.chains || {}).filter(([, c]) => c.length);
  const nCh = chainPars.reduce((a, [, c]) => a + c.length, 0);
  const chainNames = chainPars.map(([n]) => n);
  const chainLabel = !chainNames.length ? "בפרשות נוספות" : chainNames.length === 1 ? "בפרשת " + chainNames[0] : "ב" + chainNames.slice(0, -1).join(", ") + " ו" + chainNames.at(-1);
  const ft = await loadChunk("text/index").catch(() => null);
  if (!ctx.alive()) return;
  const nSeries = ft?.series?.length || 0;
  const nPages = (ft?.series || []).reduce((a, s) => a + (s.pages || 0), 0);
  const P = (...c) => h("p", null, ...c);
  const A = (href, t, ext) => h("a", ext ? { href, target: "_blank", rel: "noopener" } : { href }, t);
  const sec = (id, title, ...body) => h("section", { class: "ab-sec", id }, h("h2", null, title), ...body);
  const steps = [
    ["איסוף המקורות", "לכל פסוק או ד״ה אוספים את המאמרים, השיחות והאגרות של רבותינו נשיאינו עליו — מן הספרים שבספריות המקוונות (ספריית חב״ד, היברובוקס, Sefaria ועוד), ככל האפשר מול צילום הדף. כל קטע שמצוטט נשמר כ״קטע מקור״ עם הספר, הכרך והעמוד."],
    ["כתיבת הביאור", "הביאור נכתב בסיוע בינה מלאכותית, מתוך קטעי המקור בלבד. הציטוטים באים בלשון המקור, ואחרי כל ציטוט — הסבר שפותח ב״כלומר״. קשר שאנחנו מציעים בין מאמרים מסומן במסגרת ״סינתזה״, והערה שלנו — ״(הערת המהדורה: …)״, כדי שיהיה ברור מה אמרו רבותינו ומה אומרים אנחנו."],
    ["שרשרת הדורות", "לכל שרשרת יש גם טבלה: מתי נאמר כל מאמר, מתי נכתב ונדפס, מה השאלה שהוא שואל, מה התשובה, ולאילו מאמרים שלפניו הוא מפנה — ובכל תא מסומן אם הדבר חדש, מתבאר, במרכז או חוזר."],
    ["בקרה פנימית", "כל ציטוט במירכאות נבדק במכונה מול קטעי המקור, אות באות. אחר כך בודק נפרד, שלא ראה את תהליך הכתיבה, עובר על הביאור מול המקורות."],
    ["בחינה חיצונית", "הביאור נשלח, יחד עם קטעי המקור והנחיות בדיקה, לבוחנים חיצוניים — מודלים אחרים (ChatGPT, ובחלק מהביאורים גם Grok ו־Gemini). הם מחפשים טעויות בייחוס, בשנים ובעמודים, סייגים שנשמטו, והסברים שאומרים יותר מן המקור. כל ממצא מתקבל או נדחה בנימוק, וההכרעות נשמרות."],
    ["סבב סגירה ונעילה", "סבב שני בודק את התיקונים עצמם. אחריו הנוסח ננעל, ובראש כל ביאור כתוב מה הוא עבר ומתי."],
    ["סגירת השאלות הפתוחות", "כל שאלה שנשארה פתוחה אחרי הבקרה נחקרת מול המקורות: ראיה מילולית לכל הכרעה, בדיקת מכונה שהראיה אכן במקור, בודק נפרד שמאשר או מוריד את ההכרעה, ובחינה חיצונית של כל שינוי בגוף הביאור. בסוף כל ביאור, בפרק ״שאלות שנבדקו״, כתוב ליד כל שאלה אם הוכרעה, או למה אין בידינו להכריע ומה היה מכריע."]];
  main.append(
    h("nav", { class: "crumbs" }, h("a", { href: mkHash(["home"], {}, { nomode: true }) }, "חברותא"), h("span", null, "›"), "אודות"),
    h("h1", { class: "page-title" }, "אודות חברותא"),
    h("p", { class: "lede" }, "חברותא מלווה את הלומד בדברי רבותינו נשיאינו על פרשות התורה: מה אמר כל רבי על כל פסוק, מן הבעל שם טוב והמגיד ועד הרבי, איך כל דור בנה על קודמו, ומה התחדש בו. כל ציטוט מקושר אל מקורו."),
    h("div", { class: "ab-note", role: "note" }, h("b", null, "חשוב לדעת: "), "זו טיוטה בעבודה. הביאורים נכתבו בסיוע בינה מלאכותית ונבדקו מול המקורות, אבל לא עברו בקרה רבנית או תורנית. אין להסתמך עליהם להלכה או למעשה לפני עיון במקורות עצמם."),
    sec("what", "מה יש באתר",
      h("dl", { class: "ab-dl" },
        h("dt", null, A(mkHash(["home"], {}, { nomode: true }), "הפרשיות")), h("dd", null, `בפרשת ${S.home} — ביאור מלא לכל הפסוקים (${nVerse} ביאורי פסוק ו־${nHomeChains} שרשראות). ${chainLabel} — שרשראות מבוארות (${nCh} עד עכשיו). בשאר הפרשיות — מיפוי המקורות, לקראת הביאור.`),
        h("dt", null, A(mkHash(["read"]), "ספרייה")), h("dd", null, nSeries ? `הטקסט המלא של ספרי היסוד לקריאה באתר: ${nSeries.toLocaleString("he")} סדרות, ${nPages.toLocaleString("he")} עמודים, לשימוש לא מסחרי ובייחוס להוצאה.` : "הטקסט המלא של ספרי היסוד, לקריאה באתר."),
        h("dt", null, "שלושה מצבי קריאה"), h("dd", null, "בפרשת בראשית: קריאה — עמודה אחת והערות בשוליים; קשרים — לכל קטע או ציטוט: מאיפה הוא ומה עוד מתקשר אליו; חקר — שלשלת הדורות, מטריצת פסוק × דורות ומפת המקורות."),
        h("dt", null, A(mkHash(["tree"]), "עץ הידע")), h("dd", null, "קטלוג המיקום של תורת רבותינו נשיאינו — מאמרים, שיחות, אגרות ורשימות — לפי ספר, כרך, עמוד ושנה, עם קישור למקום ברשת."),
        h("dt", null, A(mkHash(["sources"]), "מקורות")), h("dd", null, "כל הפריטים שבמפת פרשת בראשית, עם שנות האמירה, הכתיבה והפרסום, וסינון לפי רבי, סוג וביאור."),
        h("dt", null, A(mkHash(["daily"]), "לימוד יומי")), h("dd", null, "תניא יומי, ותורה אור ולקוטי תורה לפי הלוח — הטקסט עצמו, קישור לנוסח המנוקד, ומה שכבר ביארנו או מיפינו על המאמר של היום."),
        h("dt", null, A(mkHash(["topics"], {}, { nomode: true }), "מפתח עניינים")), h("dd", null, "מושגי החסידות, האישים, הזמנים והדימויים, ובאילו ביאורים וקטעי מקור כל אחד מהם נידון; ולכל ערך — ערכים שבאים איתו בדרך כלל."),
        h("dt", null, A(mkHash(["new"]), "מה חדש")), h("dd", null, "פרסומים כתובים חדשים בעולם החסידות מן החודש האחרון, בסיכום קצר וקישור למקור."))),
    sec("how", "איך נבנה כל ביאור", h("ol", { class: "ab-steps" }, steps.map(([t, d]) => h("li", null, h("b", null, t), h("span", null, d))))),
    sec("sources", "מקורות ורישיונות",
      h("ul", { class: "ab-list" },
        h("li", null, "ציטוטי המאמרים והשיחות — מן הספרים שיצאו לאור בהוצאת קה״ת ובהוצאות אחרות. הזכויות בהם שייכות למו״לים; הציטוטים באים לשם לימוד ועיון, וכל ציטוט מקושר אל מקורו."),
        h("li", null, "פסוקי התורה המנוקדים — מ־", A("https://www.sefaria.org/", "Sefaria", true), " (נחלת הכלל)."),
        h("li", null, "התניא, תורה אור ולקוטי תורה בלימוד היומי — נוסח הוצאת קה״ת (© Kehot Publication Society) באמצעות ", A("https://www.sefaria.org/", "Sefaria", true), ", ברישיון CC BY-NC."),
        h("li", null, "הנוסח המנוקד והמפוסק של תורה אור ולקוטי תורה — באתר ", A("https://chassidutbehirah.com/", "חסידות בהירה", true), ". אנחנו רק מקשרים אליו; הטקסט שלהם אינו מועתק לכאן."),
        h("li", null, "לוח הלימוד בתורה אור ולקוטי תורה — ״מורה שיעור״ לשנת תשפ״ז, כפי שהופץ."),
        h("li", null, "הגופנים — Frank Ruhl Libre, David Libre, Noto Serif Hebrew ו־Assistant, ברישיון SIL Open Font License."))),
    sec("open", "מצב הבקרה", P("מצב הבקרה של כל ביאור בפרשת בראשית מפורט ב", A(mkHash(["biurim"], { tab: "status", mode: "research" }), "תצוגת הסטטוס"), ". בפרשת נח — מצב כל שרשרת כתוב בראש הביאור שלה, ובסופו — ״שאלות שנבדקו״."))
  );
  if (!ctx.keep) window.scrollTo(0, 0);
};

/* חברותא · מפתח עניינים (#/topics, #/topics/<ערך>): מושגים, אישים, זמנים ודימויים — איפה הם בביאורים, בקטעי המקור ובעץ הידע.
   הנתונים: data/topics.js (tools/app/build_topics.py). לכל ערך: הפרקים בביאורים (לפי משקל) ו״ראו גם״.
   בדף הערך נטענים גם data/topics-x.js (כל קטעי המקור, בלי חיתוך) ו־data/topics-u.js (יחידות העץ בתיוג אוטומטי, והפניות מפורשות לספר הערכים). */

VIEWS.topics = async function (rest, q, ctx) {
  Aside.detach?.();
  const main = $("#view"); main.className = "main page topics" + (rest.length ? "" : " ix-page"); main.textContent = "";
  let T;
  try { T = await loadChunk("topics"); } catch (e) { main.append(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את מפתח העניינים"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  const byName = new Map(T.terms.map(t => [t.t, t]));
  const name = rest.length ? decodeURIComponent(rest.join("/")) : "";
  const crumbs = (...xs) => h("nav", { class: "crumbs" }, h("a", { href: mkHash(["home"], {}, { nomode: true }) }, "חברותא"), ...xs.flatMap(x => [h("span", null, "›"), x]));
  const termLink = (t, extra) => h("a", { class: "tp-chip", href: mkHash(["topics", t.t]) }, t.t, h("small", null, t.n), extra || null);
  if (name && byName.has(name)) return topicPage(main, T, byName.get(name), byName, crumbs, ctx);
  // ---------- דף המפתח ----------
  document.title = "מפתח עניינים · חברותא";
  const cat = q.get("c") || "", qs0 = q.get("q") || "", sort = q.get("s") || "ab";
  main.append(crumbs("מפתח עניינים"), h("h1", { class: "page-title" }, "מפתח עניינים"),
    h("p", { class: "lede" }, `${T.terms.length.toLocaleString("he")} ערכים בביאורים, במקורות ובעץ.`),
    pageInfo(`הערכים הם מושגי החסידות, האישים, הזמנים והדימויים. לכל ערך: הפרקים שבהם הוא עיקרי (${T.nsec.toLocaleString("he")} פרקים בביאורים), קטעי המקור בלשון רבותינו${T.stats?.units_tagged ? `, יחידות העץ שהוא מופיע בהן (${T.stats.units_tagged.toLocaleString("he")} יחידות, בתיוג אוטומטי)` : ""}, וערכים שבאים איתו בדרך כלל.`));
  const inp = h("input", { type: "search", class: "tp-q", placeholder: "סינון הערכים…", value: qs0, "aria-label": "סינון הערכים" });
  const bar = h("div", { class: "chips", role: "group", "aria-label": "קטגוריה" });
  const sortBar = h("div", { class: "chips tp-sort", role: "group", "aria-label": "סדר" });
  const body = h("div", { class: "tp-body" });
  const state = { cat, q: qs0, sort };
  const sync = () => quietHash(mkHash(["topics"], Object.fromEntries(Object.entries({ c: state.cat, q: state.q, s: state.sort === "ab" ? "" : state.sort }).filter(([, v]) => v))));
  const draw = () => {
    bar.textContent = "";
    for (const c of ["", ...T.cats]) bar.append(h("button", { class: "fchip", "aria-pressed": state.cat === c, onclick: () => { state.cat = c; sync(); draw(); } }, c || "הכול", h("small", null, c ? T.terms.filter(t => t.c === c).length : T.terms.length)));
    sortBar.textContent = "";
    for (const [k, l] of [["ab", "לפי א״ב"], ["n", "לפי היקף"]]) sortBar.append(h("button", { class: "fchip", "aria-pressed": state.sort === k, onclick: () => { state.sort = k; sync(); draw(); } }, l));
    body.textContent = "";
    const nq = norm(state.q);
    let ts = T.terms.filter(t => (!state.cat || t.c === state.cat) && (!nq || norm(t.t + " " + t.f.join(" ")).includes(nq)));
    if (!ts.length) { body.append(h("div", { class: "empty" }, "אין ערך מתאים. נסו מילה אחרת, או ", h("a", { href: mkHash(["search"], { q: state.q }) }, "חפשו את ״" + state.q + "״ בכל האתר"), ".")); return; }
    if (state.sort === "n") { ts = [...ts].sort((a, b) => b.n - a.n); body.append(h("div", { class: "tp-cloud" }, ts.map(t => termLink(t)))); return; }
    // לפי א״ב, בקבוצות לפי האות הראשונה
    ts = [...ts].sort((a, b) => a.t.localeCompare(b.t, "he"));
    const groups = new Map();
    for (const t of ts) { const k = t.t[0]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const az = h("nav", { class: "tp-az", "aria-label": "אותיות" }, [...groups.keys()].map(k => h("a", { href: "#", onclick: e => { e.preventDefault(); document.getElementById("tp-" + k)?.scrollIntoView({ block: "start" }); } }, k)));
    body.append(az);
    for (const [k, xs] of groups) body.append(h("section", { class: "tp-letter", id: "tp-" + k }, h("h2", null, k),
      h("ul", { class: "tp-list" }, xs.map(t => h("li", null, h("a", { href: mkHash(["topics", t.t]) }, t.t), h("span", { class: "tp-n" }, topicCounts(t)), t.see.length ? h("span", { class: "tp-see" }, "ראו גם: ", t.see.slice(0, 3).join(" · ")) : null)))));
  };
  let tmo; inp.addEventListener("input", () => { clearTimeout(tmo); tmo = setTimeout(() => { state.q = inp.value.trim(); sync(); draw(); }, 200); });
  main.append(h("div", { class: "tp-tools" }, inp, sortBar), bar, body);
  draw();
  if (!ctx.keep) window.scrollTo(0, 0);
};

async function topicPage(main, T, t, byName, crumbs, ctx) {
  document.title = t.t + " · מפתח עניינים · חברותא";
  main.append(crumbs(h("a", { href: mkHash(["topics"]) }, "מפתח עניינים"), t.t),
    h("p", { class: "tp-cat" }, h("a", { href: mkHash(["topics"], { c: t.c }) }, t.c)),
    h("h1", { class: "page-title" }, t.t),
    h("p", { class: "lede" }, topicCounts(t)),
    pageInfo(
      topicLede(t),
      t.f.length ? h("p", { class: "tp-forms" }, "צורות שנכללו: ", t.f.join(" · "), ".") : null));
  if (t.see.length) main.append(h("div", { class: "tp-related" }, h("b", null, "ראו גם"), h("div", { class: "tp-cloud" }, t.see.map(s => byName.get(s)).filter(Boolean).map(x => h("a", { class: "tp-chip", href: mkHash(["topics", x.t]) }, x.t, h("small", null, x.n))))));
  // הפרקים — מקובצים לפי ביאור, הביאורים לפי סך המשקל
  const per = new Map();
  for (const [did, pid, w] of t.s) { if (!getDoc(did)) continue; if (!per.has(did)) per.set(did, []); per.get(did).push([pid, w]); }
  const docs = [...per].map(([did, ps]) => [did, ps, ps.reduce((a, x) => a + x[1], 0)]).sort((a, b) => b[2] - a[2]);
  const words = t.f.concat([t.t]);
  const re = wordReForms(words);
  const sec = h("section", { class: "tp-sec" }, h("h2", null, "בביאורים", h("small", null, docs.length)));
  const list = h("div", { class: "tp-docs" }); sec.append(list); if (docs.length) main.append(sec);
  const PER = 8; let shown = 0;
  const more = h("button", { class: "btn", onclick: () => drawDocs() });
  const drawDocs = async () => {
    const slice = docs.slice(shown, shown + PER); shown += slice.length;
    for (const [did, ps] of slice) {
      const d = getDoc(did);
      const box = h("article", { class: "tp-doc" }, h("h3", null, h("a", { href: mkHash(["biur", did]) }, docShort(d))), h("p", { class: "tp-where" }, (d.p ? "פרשת " + d.p + " · " : "") + docWhere(d) + ` · ${ps.length} פרקים`));
      const ul = h("ul", { class: "tp-parts" });
      for (const [pid, w] of ps.slice(0, 4)) {
        const part = d.parts.find(p => p.id === pid);
        let seg = "", r = null;
        try { const text = await sectionText(did, pid); [seg, r] = snippet(text, [], 200); if (re) { re.lastIndex = 0; const m = re.exec(text); if (m) { const st = Math.max(0, m.index - 70); seg = (st > 0 ? "…" : "") + text.slice(st, st + 200).replace(/\s+/g, " ") + "…"; } } } catch (e) {}
        ul.append(h("li", null, h("a", { href: mkHash(["biur", did, pid], { hl: t.t }) }, part ? trunc(part.title, 90) : pid), seg ? h("p", { class: "tp-snip" }, ...hlNodes(seg, re)) : null));
      }
      if (ps.length > 4) ul.append(h("li", { class: "muted" }, `ועוד ${ps.length - 4} פרקים בביאור הזה`));
      box.append(ul); list.append(box);
      if (!ctx.alive()) return;
    }
    more.hidden = shown >= docs.length; more.textContent = `עוד ביאורים (${docs.length - shown})`;
  };
  sec.append(more); await drawDocs();
  // קטעי המקור — הרשימה המלאה (data/topics-x.js)
  let TX = null;
  if (t.nx) { try { TX = await loadChunk("topics-x"); } catch (e) {} }
  if (!ctx.alive()) return;
  const allx = (TX && TX.x[t.t]) || t.x || [];
  if (allx.length) {
    const xs = allx.filter(x => getDoc(x[0]));
    const xsec = h("section", { class: "tp-sec" }, h("h2", null, "בקטעי המקור", h("small", null, xs.length)));
    const ul = h("ul", { class: "tp-ex" }); xsec.append(ul); main.append(xsec);
    let xshown = 0;
    const xmore = h("button", { class: "btn", onclick: () => drawEx() });
    const drawEx = async () => {
      const slice = xs.slice(xshown, xshown + 12); xshown += slice.length;
      for (const [did, exid] of slice) {
        let e = null; try { e = (await loadDoc(did)).ex[exid]; } catch (er) {}
        if (!e) continue;
        const text = (e[5] || "").replace(/\s+/g, " ");
        let seg = text.slice(0, 220);
        if (re) { re.lastIndex = 0; const m = re.exec(text); if (m) { const st = Math.max(0, m.index - 80); seg = (st > 0 ? "…" : "") + text.slice(st, st + 220) + "…"; } }
        const nd = e[3] ? getNode(e[3]) : null;
        ul.append(h("li", null, h("a", { href: mkHash(["biur", did], { ex: exid }) }, h("bdi", { dir: "ltr" }, exid), " · ", e[4] || (nd ? nodeTitle(nd, 70) : docShort(getDoc(did)))),
          h("p", { class: "tp-snip" }, ...hlNodes(seg, re)), h("small", { class: "muted" }, [e[8], e[0]].filter(Boolean).join(" · "))));
      }
      xmore.hidden = xshown >= xs.length; xmore.textContent = `עוד קטעים (${xs.length - xshown})`;
    };
    xsec.append(xmore); await drawEx();
  }
  if (t.nu || t.ne) await topicTree(main, t, ctx);
  main.append(pageInfo(
    h("p", null, "המפתח נבנה במכונה מתוך מילון מושגים קבוע (ערך וצורות הכתיב שלו), ובו גם ערכים שנלקחו מכותרות ספר הערכים שמצוטטות בהערות שבידינו; ״ראו גם״ — ערכים שבאים יחד באותם פרקים יותר מן הצפוי. ייתכנו הופעות שאינן במובן המושגי. ", h("a", { href: mkHash(["search"], { q: t.t }) }, "חיפוש חופשי של ״" + t.t + "״"))));
  if (!ctx.keep) window.scrollTo(0, 0);
}

function topicCounts(t) {
  return [t.n ? `${t.n} פרקים · ${t.docs} ביאורים` : "", t.nu ? `${t.nu.toLocaleString("he")} יחידות בעץ` : "", t.ne ? `${t.ne} הפניות בספר הערכים` : ""].filter(Boolean).join(" · ") || "—";
}
function topicLede(t) {
  const xs = [];
  if (t.n) xs.push(`נידון ב־${t.n} פרקים ב־${t.docs} ביאורים`);
  if (t.nx) xs.push(`מופיע ב־${t.nx.toLocaleString("he")} קטעי מקור`);
  if (t.nu) xs.push(`וב־${t.nu.toLocaleString("he")} יחידות של עץ הידע (תיוג אוטומטי)`);
  if (t.ne) xs.push(`ובהערות שבידינו יש ${t.ne} הפניות לספר הערכים חב״ד בערך הזה`);
  if (xs.length) xs[0] = xs[0].replace(/^וב־/, "מופיע ב־").replace(/^ובהערות/, "בהערות");
  return (xs.join(", ") || "ערך במפתח") + "." + (t.o === "erchim" ? " הערך נוסף לפי כותרת בספר הערכים חב״ד שמצוטטת בהערות." : "");
}

/* עץ הידע בדף הערך: יחידות בתיוג אוטומטי (מופע מילוני בטקסט שבידינו, בלי בדיקה עניינית), והפניות מפורשות לספר הערכים מתוך הערות השוליים */
async function topicTree(main, t, ctx) {
  let TU; try { TU = await loadChunk("topics-u"); } catch (e) { return; }
  let T; try { T = await loadChunk("tree"); } catch (e) { return; }
  if (!ctx.alive()) return;
  const es = (TU.e && TU.e[t.t]) || [];
  if (es.length) {
    const esec = h("section", { class: "tp-sec" }, h("h2", null, "הפניות לספר הערכים חב״ד", h("small", null, es.length)),
      pageInfo("מקומות שבהם העורכים הפנו בהערה לספר הערכים חב״ד בערך הזה — ציון ביבליוגרפי בלבד (כרך, ערך, סעיף, עמוד), בלי טקסט של ספר הערכים. חלק מן ההפניות נקראו משכבת טקסט סרוקה, וייתכנו בהן שגיאות קריאה."));
    const ids = es.map(e => e[0]).filter(i => i >= 0);
    await treeEnsure(T, ids);
    const ul = h("ul", { class: "tp-ex" });
    for (const [i, vol, entry, sub, sect, page] of es) {
      const where = ["ספר הערכים", vol ? "כרך " + vol : "", "ערך " + entry + (sub ? " – " + sub : ""), sect ? "ס׳ " + sect : "", page ? "ע׳ " + page : ""].filter(Boolean).join(" · ");
      const u = i >= 0 ? treeRow(T, i) : null;
      ul.append(h("li", null, u ? h("span", null, treeSourceLink(u[2] || "(ללא כותרת)", u[8], { author: T.rebbeim[T.books[u[0]][0]], book: T.books[u[0]][1], page: u[4], text: u[9] }), h("small", { class: "muted" }, " · " + T.books[u[0]][1])) : h("span", { class: "muted" }, "(מקום ההערה לא שויך ליחידה)"),
        h("div", { class: "muted sm" }, where)));
    }
    esec.append(ul); main.append(esec);
  }
  const us = (TU.u && TU.u[t.t]) || [];
  if (!us.length) return;
  const usec = h("section", { class: "tp-sec" }, h("h2", null, "ביחידות עץ הידע", h("small", null, us.length.toLocaleString("he"))),
    h("p", { class: "muted" }, h("b", null, "תיוג אוטומטי: "), "יחידות שיש לנו את הטקסט שלהן, והערך מופיע בהן שלוש פעמים לפחות או בכותרת. זה מופע מילוני ולא בדיקה עניינית. מסודר לפי הופעה בכותרת ואחר כך לפי מספר ההופעות."));
  const box = h("div"); usec.append(box); main.append(usec);
  const PER = 25; let shown = 0;
  const umore = h("button", { class: "btn", onclick: () => drawU() });
  const drawU = async () => {
    const slice = us.slice(shown, shown + PER); shown += slice.length;
    await treeEnsure(T, slice.map(r => r[0]));
    if (!ctx.alive()) return;
    box.append(treeTable(T, slice.map(r => r[0]), true));
    umore.hidden = shown >= us.length; umore.textContent = `עוד יחידות (${(us.length - shown).toLocaleString("he")})`;
  };
  usec.append(umore); await drawU();
}

/* ביטוי להדגשת כל צורות הערך (בלי ניקוד וגרשיים, עם אותיות שימוש) */
function wordReForms(forms) {
  const parts = forms.filter(Boolean).sort((a, b) => b.length - a.length).map(f => [...f.replace(/[׳״'"]/g, "")].map(c => c === " " ? "\\s+" : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[֑-ׇ\"׳״'־]*"));
  if (!parts.length) return null;
  return new RegExp("(?<![א-ת])[ובהלמשכ]{0,3}(?:" + parts.join("|") + ")(?![א-ת])", "g");
}

/* חברותא · חיפוש בצד הלקוח: אינדקס הפוך על פריטים, פרקי ביאור וקטעי מקור; תחיליות עבריות; ניקוד וגרשיים לא מפריעים */

const PFX = "ושהבכלמ";
const SE = { idx: null, ready: null, docs: null, tlist: null, secText: new Map() };

function loadSearchIndex() {
  if (SE.ready) return SE.ready;
  SE.ready = loadSearch().then(raw => {
    SE.docs = raw.docs; SE.terms = raw.terms; SE.tlist = Object.keys(raw.terms);
    SE.stop = new Set(raw.stop || []);
    SE.cache = new Map();
    return SE;
  });
  return SE.ready;
}
/** posting-ים של מונח: [[מסמך, משקל]]. במקור: ״delta״ או ״delta.w״ (base36); w = דרגת השכיחות (1–3) + 4 אם המילה בכותרת (build_app.py: build_search) */
function postings(term) {
  let p = SE.cache.get(term); if (p) return p;
  p = []; let acc = 0;
  for (const s of SE.terms[term].split(",")) { const i = s.indexOf("."); acc += parseInt(i < 0 ? s : s.slice(0, i), 36); p.push([acc, i < 0 ? 1 : +s.slice(i + 1)]); }
  SE.cache.set(term, p); return p;
}
/** הגברת הדירוג: מילה בכותרת (הפרק / הביאור / הפריט) — מעל כל פגיעה בגוף בלבד; ובגוף — יותר הופעות, יותר גבוה */
const wBoost = w => (w > 4 ? 2.2 : 1) * (1 + .18 * (((w - 1) % 4)));
/** כל המונחים באינדקס שמתאימים למילת חיפוש: זהות, תחילית, או הוספת אותיות שימוש בתחילה */
function expandWord(w) {
  const out = new Map();     // term -> weight
  const variants = [[w, 1]];
  for (let i = 1; i <= 2; i++) if (w.length - i >= 2 && PFX.includes(w[i - 1]) && [...w.slice(0, i)].every(c => PFX.includes(c))) variants.push([w.slice(i), .8]);
  for (const t of SE.tlist) {
    for (const [v, wt] of variants) {
      if (t === v) { out.set(t, Math.max(out.get(t) || 0, wt * 3)); continue; }
      if (v.length >= 2 && t.startsWith(v) && t.length <= v.length + 4) out.set(t, Math.max(out.get(t) || 0, wt * 1.6));
      else if (v.length >= 3 && t.length > v.length && t.length <= v.length + 2 && t.endsWith(v) && [...t.slice(0, t.length - v.length)].every(c => PFX.includes(c))) out.set(t, Math.max(out.get(t) || 0, wt * 2.2));
      else if (v.length >= 4 && t.startsWith(v)) out.set(t, Math.max(out.get(t) || 0, wt * 1.1));
    }
  }
  return out;
}
const TYPE_W = { i: 3, s: 1, x: .8 };
async function runSearch(qs, limit = 400) {
  await loadSearchIndex();
  const words = norm(qs).split(" ").filter(w => w.length >= 1);
  const queryWords = words.filter(w => w.length >= 2 && !SE.stop.has(w));
  if (!queryWords.length) return { words, hits: [], total: 0 };
  let acc = null;
  for (const w of queryWords) {
    const m = new Map();
    for (const [t, wt] of expandWord(w)) for (const [d, pw] of postings(t)) m.set(d, Math.max(m.get(d) || 0, wt * wBoost(pw)));
    if (!acc) acc = m; else { for (const k of acc.keys()) if (!m.has(k)) acc.delete(k); else acc.set(k, acc.get(k) + m.get(k)); }
    if (!acc.size) break;
  }
  const hits = [];
  for (const [d, sc] of acc || []) { const doc = SE.docs[d]; hits.push({ type: doc[0], a: doc[1], b: doc[2], score: sc * TYPE_W[doc[0]] }); }
  hits.sort((x, y) => y.score - x.score);
  return { words, hits: hits.slice(0, limit), total: hits.length };
}

/* ---------- טקסטים וסניפטים ---------- */
function wordRe(words) {
  const parts = words.filter(w => w.length > 0).map(w => [...w].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[֑-ׇ\"׳״'־]*"));
  if (!parts.length) return null;
  return new RegExp("(?<![א-ת])[" + PFX + "]{0,2}(?:" + parts.join("|") + ")[א-ת]{0,3}", "g");
}
function snippet(text, words, len = 190) {
  const re = wordRe(words); text = text.replace(/\s+/g, " ").trim();
  if (!re) return [text.slice(0, len)];
  const m = re.exec(text); const pos = m ? m.index : 0;
  const start = Math.max(0, pos - Math.floor(len * .35));
  let seg = text.slice(start, start + len);
  if (start > 0) seg = "…" + seg.replace(/^\S*\s/, ""); if (start + len < text.length) seg = seg.replace(/\s\S*$/, "") + "…";
  return [seg, re];
}
function hlNodes(seg, re) {
  if (!re) return [seg];
  re.lastIndex = 0; const out = []; let last = 0, m;
  while ((m = re.exec(seg))) { if (m.index > last) out.push(seg.slice(last, m.index)); out.push(h("mark", null, m[0])); last = m.index + m[0].length; if (m[0].length === 0) re.lastIndex++; }
  if (last < seg.length) out.push(seg.slice(last));
  return out;
}
async function sectionText(docId, secId) {
  let m = SE.secText.get(docId);
  if (!m) {
    const d = await loadDoc(docId); m = new Map();
    const t = document.createElement("template"); t.innerHTML = d.html;
    for (const s of t.content.querySelectorAll("section.part")) m.set(s.id, s.textContent);
    SE.secText.set(docId, m);
  }
  return m.get(secId) || "";
}

/** ״פרשת נח · בראשית ו, ט״ — היכן הביאור (עם שם הפרשה, כשהאתר מכיל יותר מפרשה אחת) */
const docWhereP = d => "פרשת " + (d.p || S.home) + " · " + docWhere(d);

/* ---------- תוצאות מהירות: משותף לפלטה ולשדה שבחקר ---------- */
async function suggestInto(box, qv, opts = {}) {
  const r = await runSearch(qv, 80);
  const items = [];
  box.textContent = "";
  const re = wordRe(r.words);
  const grp = (title, nodes) => { if (!nodes.length) return; box.append(h("h4", { class: "pal-g" }, title)); nodes.forEach(x => { box.append(x); items.push(x); }); };
  const its = r.hits.filter(x => x.type === "i").slice(0, 5).map(x => { const n = getNode(x.a); return h("a", { class: "pal-i", role: "option", href: mkHash(["item", n.id]) }, h("span", { class: "ig", style: { "--gc": gcol(n.g) } }, glyphSvg(n, 18)), h("span", { class: "pt" }, h("b", null, ...hlNodes(nodeTitle(n, 70), re)), h("small", null, n.rb + (nodeYearLabel(n) ? " · " + nodeYearLabel(n) : "") + " · " + n.gn))); });
  const ss = r.hits.filter(x => x.type === "s").slice(0, 6).map(x => { const d = getDoc(x.a); const sec = d.parts.find(p => p.id === x.b); return h("a", { class: "pal-i", role: "option", href: mkHash(["biur", x.a, x.b], { hl: qv }) }, icon("i-book"), h("span", { class: "pt" }, h("b", null, trunc(docShort(d), 60)), h("small", null, ["פרשת " + (d.p || S.home), sec ? trunc(sec.title, 80) : ""].filter(Boolean).join(" · ")))); });
  const xs = r.hits.filter(x => x.type === "x").slice(0, 3).map(x => { const d = getDoc(x.a); return h("a", { class: "pal-i", role: "option", href: mkHash(["biur", x.a], { ex: x.b }) }, icon("i-quote"), h("span", { class: "pt" }, h("b", { dir: "ltr" }, x.b), h("small", null, trunc(d.title, 60)))); });
  grp("פריטי מקור", its); grp("בביאורים", ss); grp("קטעי מקור", xs);
  if (!items.length) box.append(h("p", { class: "pal-empty" }, "לא נמצאו תוצאות. נסו מילה קצרה יותר, בלי תחילית."));
  const all = h("a", { class: "pal-i pal-all", role: "option", href: mkHash(["search"], { q: qv }) }, icon("i-search"), h("span", { class: "pt" }, h("b", null, `כל ${r.total} התוצאות ל־״${qv}״`), h("small", null, "עם סינון וייצוא ל־PDF")));
  box.append(all); items.push(all);
  return { items, total: r.total };
}
function wireList(input, box, onGo) {
  let sel = -1, items = [], tick = 0;
  const mark = () => items.forEach((a, i) => { a.setAttribute("aria-selected", i === sel); if (i === sel) a.scrollIntoView({ block: "nearest" }); });
  const run = debounce(async () => {
    const mine = ++tick, qv = input.value.trim();
    if (qv.length < 1) { box.textContent = ""; items = []; sel = -1; box.dispatchEvent(new Event("empty")); return; }
    let r; try { r = await suggestInto(box, qv); } catch (e) { return; }
    if (mine !== tick) return; items = r.items; sel = items.length > 1 ? 0 : -1; mark();
  }, 110);
  input.addEventListener("input", run);
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!items.length) return; e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; mark(); }
    else if (e.key === "Enter") { e.preventDefault(); const a = items[sel >= 0 ? sel : items.length - 1]; if (a) { onGo?.(); const u = a.getAttribute("href"); if (u.startsWith("#")) location.hash = u; else location.href = u; } else if (input.value.trim()) { onGo?.(); go(mkHash(["search"], { q: input.value.trim() })); } }
  });
  box.addEventListener("click", e => { const a = e.target.closest("a"); if (a) { e.preventDefault(); onGo?.(); const u = a.getAttribute("href"); if (u.startsWith("#")) location.hash = u; else location.href = u; } });
  return { run };
}
let palEl = null;
function closePalette() { if (!palEl) return; palEl.remove(); palEl = null; document.body.classList.remove("pal-open"); }
function openPalette(seed) {
  if (palEl) { palEl.querySelector("input")?.focus(); return; }
  loadSearchIndex();
  const input = h("input", { type: "search", id: "pal-q", placeholder: "חיפוש בפריטים, בביאורים ובקטעי מקור", "aria-label": "חיפוש", autocomplete: "off", enterkeyhint: "search", role: "combobox", "aria-expanded": "true", "aria-controls": "pal-res" });
  const res = h("div", { class: "pal-res", id: "pal-res", role: "listbox" });
  const cmds = () => {
    res.textContent = "";
    const a = (ic, t, s, fn) => res.append(h("button", { class: "pal-i", role: "option", onclick: () => { closePalette(); fn(); } }, icon(ic), h("span", { class: "pt" }, h("b", null, t), s ? h("small", null, s) : null)));
    res.append(h("h4", { class: "pal-g" }, "מעבר מהיר"));
    a("i-book", "רשימת הביאורים", "פרשת " + S.par + ": השער ותוכן העניינים", () => go(mkHash(parRoot())));
    a("i-list", "המקורות", `${S.pnodes.length} פריטים בפרשת ${S.par}, עם סינון`, () => go(mkHash(["sources"], { p: S.par })));
    for (const m of MODES) a(m.icon, "מצב " + m.label, m.hint + " · מקש " + m.n, () => setMode(m.id));
    a("i-flag", "מה חדש בעולם החסידות", "פרסומים חדשים באתרים החיצוניים", () => go(mkHash(["new"])));
    a("i-flag", "סטטוס הביאורים", "מצב הבקרה ומה פתוח", () => go(mkHash(["status"])));
  };
  cmds();
  res.addEventListener("empty", cmds);
  palEl = h("div", { class: "pal", role: "dialog", "aria-modal": "true", "aria-label": "חיפוש", onmousedown: e => { if (e.target === palEl) closePalette(); } },
    h("div", { class: "pal-box" }, h("div", { class: "pal-in" }, icon("i-search"), input, h("kbd", null, "Esc")), res,
      h("footer", { class: "pal-f" }, h("span", null, h("kbd", null, "↑↓"), " ניווט"), h("span", null, h("kbd", null, "Enter"), " פתיחה"), h("span", { class: "sp" }, "מוצא גם עם תחיליות, ניקוד וגרשיים"))));
  document.body.append(palEl); document.body.classList.add("pal-open");
  wireList(input, res, closePalette);
  input.focus();
  if (seed) { input.value = seed; input.dispatchEvent(new Event("input")); }
}
/** שדה חיפוש גלוי בבית של מצב החקר */
function searchField() {
  const input = h("input", { type: "search", placeholder: "חיפוש בכל החומר: פריט, ביאור או קטע מקור", "aria-label": "חיפוש בכל החומר", autocomplete: "off", role: "combobox" });
  const res = h("div", { class: "pal-res inline", role: "listbox" });
  const form = h("form", { class: "sfield", role: "search", onsubmit: e => e.preventDefault() }, icon("i-search"), input, h("kbd", { "aria-hidden": "true", title: "קיצור חיפוש מהיר" }, "/"), res);
  input.addEventListener("focus", () => loadSearchIndex());
  wireList(input, res, () => { res.textContent = ""; });
  return form;
}

/* ---------- עמוד תוצאות מלא ---------- */
VIEWS.search = async function (rest, q, ctx) {
  Aside.detach();
  const qs = q.get("q") || "";
  const main = $("#view"); main.className = "main page"; main.textContent = "";
  document.title = (qs ? qs + " · " : "") + "חיפוש · חברותא";
  const inp = h("input", { type: "search", value: qs, placeholder: "מה מחפשים?", "aria-label": "חיפוש", autocomplete: "off" });
  main.append(h("h1", { class: "page-title" }, "חיפוש"), h("form", { class: "sfield big", role: "search", onsubmit: e => { e.preventDefault(); const v = inp.value.trim(); if (v) go(mkHash(["search"], { q: v })); } }, icon("i-search"), inp));
  if (!qs.trim()) { main.append(h("div", { class: "empty" }, h("b", null, "מה מחפשים?"), "כתבו מילה או ביטוי. החיפוש מוצא פריטי מקור, פסקאות בביאורים, קטעי מקור וכותרות בעץ הידע, גם עם ניקוד, גרשיים ואותיות שימוש בתחילת המילה. אפשר גם ללחוץ ״/״ בכל מקום באתר.")); inp.focus(); return; }
  const status = h("div", { class: "count", "aria-live": "polite" }, h("span", null, "מחפש…"));
  const resBox = h("div", { class: "res" });
  main.append(status, resBox);
  let R0;
  try { R0 = await runSearch(qs); } catch (e) { status.textContent = "שגיאה בטעינת אינדקס החיפוש"; return; }
  if (!ctx.alive()) return;
  const types = new Set((q.get("t") || "i,s,x,u").split(","));
  const gSel = q.get("g") === null || q.get("g") === "" ? null : +q.get("g");
  const dSel = q.get("d") || "";
  const tOf = x => x.type;
  const hits = R0.hits.filter(x => { if (!types.has(tOf(x))) return false; if (x.type === "i") return gSel === null || getNode(x.a)?.g === gSel; if (dSel && x.a !== dSel) return false; return true; });
  const cnt = t => R0.hits.filter(x => tOf(x) === t).length;
  const upd = (k, v) => { const o = { q: qs }; const cur = { t: [...types].join(","), g: gSel ?? "", d: dSel }; Object.assign(cur, { [k]: v }); if (cur.t && cur.t !== "i,s,x,u") o.t = cur.t; if (cur.g !== "") o.g = cur.g; if (cur.d) o.d = cur.d; go(mkHash(["search"], o), true); };
  const bar = h("div", { class: "ws-filters", role: "group", "aria-label": "סינון תוצאות" });
  const tb = h("div", { class: "fbar" });
  const uCnt = h("small", null, "…");
  for (const [t, l] of [["i", "פריטי מקור"], ["s", "פרקים בביאורים"], ["x", "קטעי מקור"], ["u", "בעץ הידע"]])
    tb.append(h("button", { class: "fchip", "aria-pressed": types.has(t), onclick: () => { const n = new Set(types); n.has(t) ? n.delete(t) : n.add(t); if (!n.size) n.add(t); upd("t", [...n].join(",")); } }, l, t === "u" ? uCnt : h("small", null, cnt(t))));
  bar.append(tb, h("label", null, h("span", null, "הרבי (לפריטים)"), h("select", { onchange: e => upd("g", e.target.value) }, h("option", { value: "" }, "כולם"), ...GEN_IDS.map(g => h("option", { value: g, selected: gSel === g }, S.core.gens[g])))),
    h("label", null, h("span", null, "ביאור"), h("select", { onchange: e => upd("d", e.target.value) }, h("option", { value: "" }, "כל הביאורים"), ...(S.core.parshiyot || []).map(x => x.n).filter(hasDocs).map(p => h("optgroup", { label: "פרשת " + p }, ...docsOf(p).books.flatMap(b => [b, S.docs.get(b.id + "d")]).filter(Boolean).map(d => h("option", { value: d.id, selected: dSel === d.id }, trunc(docShort(d), 42))))))),
    h("button", { class: "btn", id: "export-results", onclick: () => exportResultsList(qs, shownList) }, icon("i-pdf"), "ייצוא התוצאות ל־PDF"));
  status.replaceChildren(h("span", null, h("b", null, R0.total), ` תוצאות ל־״${qs}״`, R0.total > R0.hits.length ? ` (מוצגות ${R0.hits.length} הראשונות)` : ""));
  main.insertBefore(bar, status);
  const re = wordRe(R0.words);
  const shownList = [];
  const PER = 14;
  for (const [t, label] of [["i", "פריטי מקור"], ["s", "פרקים בביאורים"], ["x", "קטעי מקור"]]) {
    if (!types.has(t)) continue;
    const hs = hits.filter(x => tOf(x) === t); if (!hs.length) continue;
    const box = h("section", { class: "res-grp" }, h("h2", null, label, h("small", null, hs.length)));
    const list = h("div"); box.append(list);
    let shown = 0;
    const more = h("button", { class: "btn", onclick: () => draw() }, "הצג עוד");
    const draw = async () => {
      const slice = hs.slice(shown, shown + PER); shown += slice.length;
      for (const x of slice) { const el = await resultEl(x, re, qs, R0.words); if (!ctx.alive()) return; if (el.node) shownList.push(el.node); list.append(el.el); }
      more.hidden = shown >= hs.length; more.textContent = `הצג עוד (${hs.length - shown})`;
    };
    box.append(more); resBox.append(box);
    await draw();
  }
  const sheetCount = await sheetSearchResults(qs, resBox, ctx).catch(() => 0);
  const libCount = typeof ftSearchSection === "function" ? await ftSearchSection(qs, resBox, ctx).catch(() => 0) : 0;
  if (libCount) status.append(` · ועוד ${libCount >= 60 ? "60+" : libCount} בספרייה`);
  if (sheetCount) status.append(` · ועוד ${sheetCount} דפי שיעור`);
  if (!ctx.alive()) return;
  const noRes = h("div", { class: "empty" }, h("b", null, "לא נמצאו תוצאות"), "נסו מילה קצרה יותר, בלי תחילית, או בדקו את הסינון שלמעלה.");
  if (!resBox.children.length) resBox.append(noRes);
  window.scrollTo(0, 0);
  // עץ הידע: כותרות כל היחידות (data/tree-t.js) — נטען אחרי שהתוצאות האחרות כבר מוצגות
  try {
    const T = await loadChunk("tree"); if (!ctx.alive()) return;
    const uh = await treeSearch(T, qs, 300); if (!ctx.alive()) return;
    uCnt.textContent = uh.length >= 300 ? "300+" : uh.length;
    if (uh.length) status.append(` · ועוד ${uh.length >= 300 ? "300+" : uh.length} בעץ הידע`);
    if (!types.has("u") || !uh.length) return;
    noRes.remove();
    const TOP = 40;
    if (typeof ftReady === "function") await ftReady();
    if (!ctx.alive()) return;
    const lib = resBox.querySelector("#res-library");
    resBox.append(h("section", { class: "res-grp", id: "res-tree" },
      h("h2", null, "יחידות בעץ הידע", h("small", null, uh.length >= 300 ? "300+" : uh.length)),
      h("p", { class: "muted" }, "מאמרים, שיחות, אגרות ורשימות שהמילים מופיעות בכותרת שלהם בעץ הידע — עם הספר, השנה, העמוד וקישור למקום ברשת. הטקסט הדיגיטלי קודם; יחידה שיש לה רק צילום מסומנת ״סריקה״."),
      treeSrcResults(T, uh, { src: q.get("src") || "", limit: TOP, extraDigital: libCount, onChange: v => { if (lib) lib.hidden = v === "scan"; quietHash(mkHash(["search"], Object.assign({ q: qs }, q.get("t") ? { t: q.get("t") } : {}, q.get("g") ? { g: q.get("g") } : {}, q.get("d") ? { d: q.get("d") } : {}, { src: v }))); } }),
      h("p", null, h("a", { href: mkHash(["tree"], { q: qs }) }, uh.length > TOP ? `לכל ${uh.length >= 300 ? "300 התוצאות הראשונות" : uh.length + " התוצאות"} בעץ הידע ←` : "לחיפוש בעץ הידע ←"))));
    if (lib && q.get("src") === "scan") lib.hidden = true;
    chvStackTables?.(resBox);
  } catch (e) { uCnt.textContent = "—"; }
};

async function resultEl(x, re, qs, words) {
  if (x.type === "i") {
    const n = getNode(x.a); if (!n) return { el: h("span") };
    const hay = [cleanT(n.ti) !== cleanT(n.t) ? cleanT(n.ti) : "", n.col].filter(Boolean).join(" · ");
    const [seg, r] = snippet(hay, words, 160);
    const el = h("a", { class: "res-it", href: mkHash(["item", n.id]), "data-n": n.id }, h("div", { class: "t" }, ...hlNodes(nodeTitle(n, 140), re)), h("div", { class: "m" }, rebbeChip(n), n.gn ? h("span", null, n.gn) : null, nodeYearLabel(n) ? h("span", null, nodeYearLabel(n)) : null, catChip(n)), seg ? h("div", { class: "s" }, ...hlNodes(seg, r || re)) : null);
    return { el, node: n };
  }
  if (x.type === "s") {
    const d = getDoc(x.a); const sec = d.parts.find(p => p.id === x.b);
    const text = await sectionText(x.a, x.b);
    const [seg, r] = snippet(text, words);
    const el = h("a", { class: "res-it", href: mkHash(["biur", x.a, x.b], { hl: qs }) }, h("div", { class: "t" }, docShort(d)), h("div", { class: "m" }, h("span", { class: "tag" }, docWhereP(d)), sec ? trunc(sec.title, 90) : x.b), h("div", { class: "s" }, ...hlNodes(seg, r || re)));
    return { el, node: { doc: d, part: sec, text: seg } };
  }
  const d = getDoc(x.a); const doc = await loadDoc(x.a); const e = doc.ex[x.b]; if (!e) return { el: h("span") };
  const [seg, r] = snippet(e[5], words);
  const nd = e[3] ? getNode(e[3]) : null;
  const el = h("a", { class: "res-it", href: mkHash(["biur", x.a], { ex: x.b }) }, h("div", { class: "t" }, h("bdi", { dir: "ltr" }, x.b), " · ", e[4] || (nd ? nodeTitle(nd, 80) : "")), h("div", { class: "m" }, nd ? rebbeChip(nd) : null, e[0], d.title), h("div", { class: "s" }, ...hlNodes(seg, r || re)));
  return { el, node: { ex: x.b, doc: d, text: seg, page: e[0], node: nd } };
}

/* הדגשת מילות החיפוש בתוך פרק בביאור (?hl=…) */
function highlightWordsIn(root, qs) {
  if (!qs) return 0;
  const re = wordRe(norm(qs).split(" ")); if (!re) return 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest("script,style,mark.sh") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const targets = []; let n;
  while ((n = walker.nextNode())) { re.lastIndex = 0; if (re.test(n.nodeValue)) targets.push(n); if (targets.length > 60) break; }
  let c = 0;
  for (const tn of targets) {
    const frag = document.createDocumentFragment(); let last = 0; const s = tn.nodeValue; re.lastIndex = 0; let m;
    while ((m = re.exec(s))) { if (m.index > last) frag.append(s.slice(last, m.index)); const mk = h("mark", { class: "sh" }, m[0]); frag.append(mk); last = m.index + m[0].length; c++; if (!m[0].length) re.lastIndex++; }
    if (last < s.length) frag.append(s.slice(last));
    tn.replaceWith(frag);
  }
  return c;
}

/* חברותא · קורא הטקסט המלא (#/read). ספרי קה״ת כפי שהם בספריית חב״ד, בחלקים שנטענים לפי הצורך (data/text/**, build_fulltext.py).
   ספרייה → סדרה (עץ תוכן) → מאמר/פרק (כל עמודיו ברצף) → עמוד (עוגן #ft-<id>). כתובות: #/read · #/read/<slug> · #/read/<slug>/<id>[?at=דף או עמ׳][?hl=מילים]
   קישורים מבחוץ: יחידות עץ הידע ומפות הפרשות (treeSourceLink), חלון המקור בביאורים, החיפוש. */
const FT = { idx: null, ids: null, tocs: new Map(), ready: null };
const FT_WINDOW = [12, 24];      // כמה עמודים לפני ואחרי עמוד היעד במאמר ארוך
const FT_TEXT_RE = /chabadlibrary\.org\/books\/(\d{6,12})|^(?:cl|dh):(\d{6,12})|^(\d{9,12})(?:#\d+)?$/;

/** גרסת קובץ טקסט לטעינה (data.js): האינדקס מתחדש כל שעה; השאר לפי הגרסה שבאינדקס */
function ftVersion(name) {
  if (name === "text/index") return "t" + Math.floor(Date.now() / 3600000);
  const ix = D.chunks["text/index"]; if (!ix) return "text";
  if (name === "text/map" || name === "text/igr-map") return ix.v;
  const slug = name.split("/")[1];
  return ix.series.find(s => s.slug === slug)?.v || ix.v;
}
/** טוען אינדקס ומפת מזהים (פעם אחת). לא זורק: אם אין ספרייה, הקישורים נשארים כמו שהיו. */
function ftReady() {
  if (!FT.ready) FT.ready = (async () => {
    try {
      await dsLoad();
      FT.idx = await loadChunk("text/index");
      try {
        const have = new Set(FT.idx.series.map(x => x.slug)), add = [];
        for (const [slug, r] of DS.remoteText) if (!have.has(slug) && r.entry && r.entry.title) { const e = { ...r.entry }; delete e.base; add.push(e); }
        if (add.length) FT.idx = { ...FT.idx, series: FT.idx.series.concat(add) };
      } catch (e) { console.warn("data-sources text", e); }
      const m = await loadChunk("text/map"); FT.ids = new Map();
      for (const [slug, deltas] of Object.entries(m)) { let v = 0; for (const d of deltas) { v += d; FT.ids.set(v, slug); } }
      try { FT.igr = await loadChunk("text/igr-map"); } catch (e) { FT.igr = {}; }
    } catch (e) { FT.idx = FT.idx || null; FT.ids = FT.ids || new Map(); console.warn("fulltext", e); }
    return FT;
  })();
  return FT.ready;
}
function ftSeries(slug) { return FT.idx?.series.find(s => s.slug === slug) || null; }
/** כתובת בקורא למזהה/קישור של ספריית חב״ד (cl:ID, dh:ID:n, chabadlibrary.org/books/ID) — או null */
function ftHashFor(urlOrUid, q) {
  if (!FT.ids || !urlOrUid) return null;
  const s = String(urlOrUid);
  const m = s.match(FT_TEXT_RE);
  const id = m ? +(m[1] || m[2] || m[3]) : (FT.igr && s.startsWith("igr:") ? +FT.igr[s] : 0);
  if (!id) return null;
  const slug = FT.ids.get(id);
  if (!slug) return null;
  const href = mkHash(["read", slug, String(id)], q || {});
  return q && q.view ? href : ftTextHref(href);
}
/** האם קישור/מזהה עשוי להיות בקורא (לפני שהמפה נטענה) */
function ftMayMap(...xs) { return xs.some(x => x && (FT_TEXT_RE.test(String(x)) || String(x).startsWith("igr:"))); }
/** מריץ fn מיד אם מפת הקורא כבר נטענה, ואחרת אחרי ftReady — כדי שכל קישור לטקסט שיש לו מהדורה דיגיטלית ייפתח בקורא גם בעמוד שלא חיכה לה */
function ftWhenReady(el, fn) {
  if (FT.ids?.size) { fn(); return el; }
  ftReady().then(() => { if (FT.ids?.size) setTimeout(fn, 0); });
  return el;
}
/** קישור קטן «קריאה באתר» (אייקון) ליד קישור חיצוני לספריית חב״ד, כשהיחידה בקורא */
function ftIconLink(urlOrUid) {
  const href = ftHashFor(urlOrUid); if (!href) return null;
  return h("a", { class: "ft-in ft-icon", href: ftTextHref(href), title: "קריאת הטקסט המלא באתר", "aria-label": "קריאת הטקסט המלא באתר" }, icon("n-read"));
}
/** עץ התוכן של סדרה, עם אינדקסים: byId, parent, leaves (סדר הקריאה) */
async function ftToc(slug) {
  if (FT.tocs.has(slug)) return FT.tocs.get(slug);
  const raw = await loadChunk("text/" + slug + "/toc"), n = raw.n, byId = new Map(), parent = new Int32Array(n.length).fill(-1), leaves = [];
  n.forEach((x, i) => { byId.set(x[0], i); if (Array.isArray(x[2])) for (const k of x[2]) parent[k] = i; });
  const order = i => { if (Array.isArray(n[i][2])) n[i][2].forEach(order); else leaves.push(i); };
  order(0);
  const leafPos = new Map(leaves.map((i, p) => [i, p]));
  const t = { slug, n, byId, parent, leaves, leafPos };
  FT.tocs.set(slug, t); return t;
}
const ftIsLeaf = (t, i) => !Array.isArray(t.n[i][2]);
const ftKids = (t, i) => Array.isArray(t.n[i][2]) ? t.n[i][2] : [];
function ftPath(t, i) { const out = []; for (let j = i; j >= 0; j = t.parent[j]) out.unshift(j); return out; }
/** מספר העמודים בצומת */
function ftCount(t, i) { if (ftIsLeaf(t, i)) return 1; if (t.n[i]._c == null) t.n[i]._c = ftKids(t, i).reduce((a, k) => a + ftCount(t, k), 0); return t.n[i]._c; }
/** "מסמך" = הצומת שהעמודים שלו נקראים ברצף: ההורה של עמוד, או צומת שיש לו ילדי־עמוד */
function ftDocOf(t, i) { return ftIsLeaf(t, i) ? (t.parent[i] >= 0 ? t.parent[i] : i) : i; }
const ftHasLeafKids = (t, i) => ftKids(t, i).some(k => ftIsLeaf(t, k));
/** המסמכים בסדר הספר (לניווט הקודם/הבא) */
function ftDocs(t) {
  if (t.docs) return t.docs;
  const out = [], seen = new Set();
  for (const l of t.leaves) { const d = t.parent[l] >= 0 ? t.parent[l] : l; if (!seen.has(d)) { seen.add(d); out.push(d); } }
  t.docs = out; t.docPos = new Map(out.map((d, p) => [d, p])); return out;
}

/* ---- ניקוי HTML: רק תגים מותרים, בלי מאפיינים (מלבד data-k / data-n מוכרים) ---- */
const FT_TAGS = new Set(["P", "BR", "B", "I", "SUP", "SUB", "SMALL", "SPAN", "A", "H1", "H2", "H3", "H4", "H5", "H6", "HR"]);
const FT_KINDS = { pg: "ft-old", gp: "ft-gp", sm: "ft-sm", q: "ft-q", ks: "ft-ks" };
function ftIsCoreChar(ch) {
  return (ch >= "\u05D0" && ch <= "\u05EA") || (ch >= "0" && ch <= "9");
}
function ftIsNiqqudChar(ch) {
  const c = ch.charCodeAt(0);
  return c >= 0x0591 && c <= 0x05C7;
}
/** מחזיר סימני <sup> (והפניות) מהמקור אל טקסט ש־Dicta הסירה ממנו תגיות */
function ftRestoreMarkup(srcHtml, destText) {
  if (!destText) return srcHtml || "";
  if (!srcHtml || !/<sup\b/i.test(srcHtml)) return destText;
  if (/<sup\b/i.test(destText)) {
    return destText.replace(/<sup(\s[^>]*)?>(\s*)(e?\d{1,9})(\s*)<\/sup>/gi, (m, a, pre, n, post) => {
      if (/\bdata-n\s*=/.test(a || "")) return m;
      return "<sup data-n=\"" + n + "\">" + pre + n + post + "</sup>";
    });
  }
  const src = [];
  const pushText = (s, n) => {
    s = String(s || "").replace(/<[^>]+>/g, "");
    for (const ch of s) src.push({ ch, n });
  };
  const re = /<sup(\s[^>]*)?>([\s\S]*?)<\/sup>/gi;
  let last = 0, m;
  while ((m = re.exec(srcHtml))) {
    if (m.index > last) pushText(srcHtml.slice(last, m.index), null);
    const inner = m[2].replace(/<[^>]+>/g, "").trim();
    const dn = /data-n\s*=\s*["']?(e?\d+)/i.exec(m[1] || "");
    const n = (dn && dn[1]) || (/^e?\d{1,9}$/.test(inner) ? inner : null);
    pushText(inner, n);
    last = m.index + m[0].length;
  }
  if (last < srcHtml.length) pushText(srcHtml.slice(last), null);
  let i = 0, si = 0, open = null, out = "";
  const close = () => { if (open) { out += "</sup>"; open = null; } };
  const openSup = n => { if (open === n) return; close(); if (n) { out += "<sup data-n=\"" + n + "\">"; open = n; } };
  const dest = String(destText);
  while (si < dest.length && i < src.length) {
    const dch = dest[si];
    if (!ftIsCoreChar(dch)) {
      if (open && !ftIsNiqqudChar(dch)) close();
      out += dch; si++; continue;
    }
    const sch = src[i].ch;
    if (!ftIsCoreChar(sch)) { i++; continue; }
    if (sch === dch) { openSup(src[i].n); out += dch; i++; si++; continue; }
    if (sch === "י" || sch === "ו") { i++; continue; }
    if (dch === "י" || dch === "ו") { out += dch; si++; continue; }
    close(); out += dch; si++; i++;
  }
  close();
  if (si < dest.length) out += dest.slice(si);
  return out;
}
function ftAlignNotes(orig, vocal) {
  if (!orig || !orig.length) return vocal || orig || [];
  if (vocal && vocal.length === orig.length) return vocal;
  if (!vocal || !vocal.length) return orig;
  const joined = vocal.join("\n");
  const idxs = [];
  const re = /(?:^|\n)\s*\*?\d+\s*[).]\s*/g;
  let m;
  while ((m = re.exec(joined))) idxs.push(m.index);
  if (idxs.length !== orig.length) return orig;
  return idxs.map((st, i) => joined.slice(st, i + 1 < idxs.length ? idxs[i + 1] : joined.length).trim());
}
function ftNoteNum(s, i) {
  const m = String(s || "").match(/^\s*\*?(\d{1,9})\s*[).]/);
  return m ? m[1] : String(i + 1);
}

function ftSafe(html, prefix) {
  const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html"), frag = document.createDocumentFragment();
  const add = (from, to) => { for (const node of from.childNodes) {
    if (node.nodeType === 3) { to.append(document.createTextNode(node.textContent)); continue; }
    if (node.nodeType !== 1) continue;
    const tag = node.tagName;
    if (!FT_TAGS.has(tag)) { if (!/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|TEMPLATE)$/.test(tag)) add(node, to); continue; }
    const tagName = /^H[1-6]$/.test(tag) ? "H" + Math.min(6, Math.max(3, +tag[1] + 2)) : tag;   // כותרות הספר — מתחת לכותרת העמוד
    const el = document.createElement(tagName.toLowerCase());
    if (tag === "SPAN") { const k = node.getAttribute("data-k"); if (FT_KINDS[k]) el.className = FT_KINDS[k]; if (k === "pg") el.title = "עמוד במהדורה הקודמת"; if (k === "gp") el.textContent = "עמ׳ "; }
    if (tag === "A") {
      const href = node.getAttribute("href") || "";
      if (!/^#\/read\/[a-z0-9-]+\/\d+$/.test(href)) { add(node, to); continue; }
      el.setAttribute("href", ftTextHref(href));
      el.className = "ft-cite";
      const slug = node.getAttribute("data-slug") || "";
      const id = node.getAttribute("data-id") || "";
      if (/^[a-z0-9-]+$/.test(slug)) el.setAttribute("data-slug", slug);
      if (/^\d+$/.test(id)) el.setAttribute("data-id", id);
    }
    if (tag === "SUP" && prefix) {
      let n = node.getAttribute("data-n");
      if (!n) { const t = (node.textContent || "").trim(); if (/^e?\d{1,9}$/.test(t)) n = t; }
      if (/^e?\d{1,9}$/.test(n || "")) { const a = h("a", { class: "ft-ref", href: "#", id: prefix + "-r-" + n, "data-note": prefix + "-n-" + n, "aria-label": "הערה " + n }); el.append(a); add(node, a); to.append(el); continue; }
    }
    to.append(el); add(node, el);
  } };
  add(doc.body, frag); return ftSeparateSups(frag);
}
/** טקסט העמוד: שורות בלי <p> הופכות לפסקאות — גם אחרי כותרת (סעיף א בראש המאמר) */
function ftBlocks(html) {
  const wrap = part => String(part || "").split(/\n+/).filter(s => s.trim()).map(s => "<p>" + s + "</p>").join("");
  const s = String(html || "");
  if (!/<(?:p|h\d)\b/i.test(s)) return wrap(s);
  return s.split(/(<h[1-6][\s\S]*?<\/h[1-6]>|<p\b[\s\S]*?<\/p>)/i).map(part => {
    if (!part) return "";
    if (/^<(?:h[1-6]|p)\b/i.test(part.trim())) return part;
    return wrap(part);
  }).join("");
}

function ftCrumbs(t, i, s) {
  const nav = h("nav", { class: "crumbs", "aria-label": "מיקום" }, h("a", { href: mkHash(["read"]) }, "ספרייה"));
  for (const j of ftPath(t, i)) nav.append(h("span", null, "›"), j === i ? h("span", { "aria-current": "page" }, t.n[j][1] || s.title) : h("a", { href: mkHash(["read", t.slug, String(t.n[j][0])]) }, j === 0 ? s.title : t.n[j][1]));
  return nav;
}
function ftCredit(s, id) {
  const src = s.source || "";
  const col = /col\.org/.test(src) || s.ocr || (id && id >= 9e9 && id < 1e10) || (s.root && s.root >= 9e9 && s.root < 1e10);
  const hb = /hebrewbooks\.org/.test(src) || (id && id >= 8e9 && id < 9e9) || (s.root && s.root >= 8e9 && s.root < 9e9);
  let href = "https://www.chabadlibrary.org/books/" + (id || s.root), label = "העמוד בספריית חב״ד";
  if (col) { href = src || "https://col.org.il/indexes"; label = "המקור ב־COL (OCR)"; }
  else if (hb) {
    href = /hebrewbooks\.org/.test(src) ? src : "https://hebrewbooks.org/";
    if (id && id >= 8e9 && id < 9e9) {
      const req = Math.floor((id - 8e9) / 1e4), pg = (id - 8e9) % 1e4;
      if (req && pg) href = "https://hebrewbooks.org/pdfpager.aspx?req=" + req + "&pgnum=" + pg;
    }
    label = "העמוד בהיברובוקס (סריקה)";
  }
  return h("p", { class: "ft-credit" }, s.credit, " ", h("a", { href, target: "_blank", rel: "noopener" }, label, icon("i-ext")));
}
function ftFail(main, msg, e) { main.replaceChildren(h("div", { class: "empty" }, h("b", null, msg), e ? String(e.message || e) : "", h("br"), h("a", { href: mkHash(["read"]) }, "לספרייה"))); }

function libraryTabs(active, counts = {}) {
  const tab = (id, href, label) => h("a", { href, role: "tab", "aria-selected": active === id ? "true" : "false", "aria-current": active === id ? "page" : null }, label, counts[id] ? h("small", null, fmt(counts[id])) : null);
  return h("nav", { class: "lib-tabs", role: "tablist", "aria-label": "מדורי הספרייה" },
    tab("read", mkHash(["read"]), "לקריאה"),
    tab("editions", mkHash(["read"], { tab: "editions" }), "מהדורות"));
}
/* "בהכנה לספרייה": אחרי האוסף, מקופל (העיצוב המשולב — תוכן זמין קודם) */
function libraryForthcoming(pending = []) {
  pending = pending.filter(p => p && p.title && !/ספר הערכים|קונטרס/.test(p.title));
  return h("details", { class: "lib-soon" },
    h("summary", null, h("b", { class: "lib-soon-h" }, "בהכנה לספרייה"), h("span", null, `${2 + pending.length} סדרות נקלטו ויצטרפו לקריאה בהמשך`)),
    h("ul", { class: "lib-soon-list" },
      h("li", null, h("b", null, "ספר הערכים"),
        h("span", null, "שמונה כרכים נקלטו להכנה (כרכים ט–י חסרים או חלקיים). הטקסט המלא ייכנס לקריאה באתר בשלב הבא. "),
        h("a", { href: mkHash(["topics"]) }, "הפניות במפתח העניינים ←")),
      h("li", null, h("b", null, "קונטרסי קה״ת"),
        h("span", null, "132 קונטרסים נקלטו ממקורות קה״ת. הטקסט המלא ייכנס לספרייה לאחר חילוץ תקין של העמודים. "),
        h("a", { href: mkHash(["tree"]) }, "רישום בעץ הידע ←")),
      ...pending.map(p => h("li", null, h("b", null, p.title), h("span", null, p.rebbe)))));
}
function libraryIntro(main, active, lede, stats, info) {
  main.append(h("header", { class: "lib-head" },
    h("div", { class: "lib-head-t" },
      h("h1", { class: "page-title" }, "ספרייה"),
      lede ? h("p", { class: "lede" }, lede) : null,
      info || null),
    stats ? h("ul", { class: "lib-stats" }, stats.map(([n, l]) => h("li", null, h("b", null, fmt(n)), h("span", null, l)))) : null),
    libraryTabs(active, { read: FT.idx?.series?.length || 0 }));
}

async function libraryEditions(main, q, ctx) {
  ctx.prevCleanup?.();
  void booksCoverManifest();
  main.className = "main page wide books ft lib-home";
  document.title = "מהדורות · ספרייה · חברותא";
  main.replaceChildren();
  libraryIntro(main, "editions", null, null, pageInfo("ספר אחד בכל כרטיס. בתוך הספר בוחרים כרך, מהדורה ומקור; כל הפניה נשמרת ברישום המקורי שלה."));
  const host = h("div", { class: "lib-editions" }, h("p", { class: "loading", role: "status" }, "טוען את מדף המהדורות…"));
  main.append(host);
  let T;
  try { [T] = await Promise.all([loadChunk("tree"), booksCoverManifest()]); }
  catch (_) { if (ctx.alive()) host.replaceChildren(h("div", { class: "empty" }, "לא ניתן לטעון את המהדורות כעת.", h("button", { class: "btn", type: "button", onclick: () => route() }, "ניסיון נוסף"))); return; }
  if (!ctx.alive()) return;
  if (T.series) try { booksRegisterCatalog(T, await loadChunk("book-catalog")); } catch (err) { console.warn("book-catalog not applied", err); }
  host.replaceChildren();
  const covers = booksCovers(T); ctx.cleanup = () => covers.close();
  booksShelf(host, T, q, ctx, covers, { embedded: true });
  // ספרים שיש להם מהדורה דיגיטלית בקורא אבל אין להם רישום בקטלוג המהדורות (זהר, שו״ע הרב קה״ת וכו׳): שלא ייעלמו מהמדף
  const extra = (FT.idx?.series || []).filter(s => s.catalogSeries == null);
  if (extra.length) host.append(h("section", { class: "books-digital-only", "aria-label": "מהדורות דיגיטליות נוספות" },
    h("h2", null, "מהדורות דיגיטליות נוספות"),
    h("p", { class: "books-note muted" }, "ספרים שהטקסט המלא שלהם בקורא באתר, ועדיין אין להם רישום כרכים ומהדורות בקטלוג."),
    h("ul", { class: "books-text-list" }, ...extra.map(s => h("li", null, h("a", { class: "ft-in", href: ftTextHref(mkHash(["read", s.slug])) }, s.title),
      h("small", { class: "muted" }, s.rebbe + " · " + s.pages.toLocaleString("he") + " עמ׳ · מהדורה דיגיטלית"))))));
  if (!ctx.keep) window.scrollTo(0, 0);
}

/* ---- קורא מקורות קנוניים (שלב 2 · chavruta-canon: מדרש, תוספתא ושולחן ערוך) ---- */
const CANON2_CACHE = new Map();
const CANON2_KIND_HE = { midrash: "מדרש", tosefta: "תוספתא", halacha: "שולחן ערוך" };
async function canon2Json(rel) {
  if (CANON2_CACHE.has(rel)) return CANON2_CACHE.get(rel);
  await dsLoad().catch(() => null);
  const url = dsBase("canon2") + rel;
  const p = fetch(url).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  CANON2_CACHE.set(rel, p);
  p.catch(() => CANON2_CACHE.delete(rel));
  return p;
}
function canon2Gem(s) {
  const n = Number(s);
  return /^[1-9]\d{0,3}$/.test(String(s)) && typeof gem === "function" ? gem(n) : String(s);
}
function canon2SecLabel(work, path) {
  const hp = work.he_parts || {};
  if (path === "Petichta") return "פתיחתא";
  const parts = path.split("/");
  if (work.slug === "shir-hashirim-rabbah" && parts.length === 2) return "פרק " + canon2Gem(parts[0]) + " · פסוק " + canon2Gem(parts[1]);
  if (parts.length === 1 && /^\d+$/.test(parts[0])) return (work.kind === "halacha" ? "סימן " : "פרק ") + canon2Gem(parts[0]);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const pfx = parts.slice(0, i + 1).join("/");
    if (hp[pfx]) { out.push(hp[pfx]); continue; }
    if (hp[parts[i]]) { out.push(hp[parts[i]]); continue; }
    out.push(/^\d+$/.test(parts[i]) ? canon2Gem(parts[i]) : parts[i]);
  }
  return out.join(" · ");
}
function canon2Crumbs(work, secLabel) {
  const parts = [h("a", { href: mkHash(["home"], {}, { nomode: true }) }, "חברותא"),
    h("a", { href: mkHash(["read"]) }, "ספרייה"),
    work ? h("a", { href: mkHash(["canon"]) }, "מקורות קנוניים") : "מקורות קנוניים"];
  if (work) parts.push(secLabel ? h("a", { href: mkHash(["canon", work.slug]) }, work.heTitle || work.title) : (work.heTitle || work.title));
  if (secLabel) parts.push(secLabel);
  return h("nav", { class: "crumbs", "aria-label": "מיקום" }, ...parts.flatMap((x, k) => k ? [h("span", null, "›"), x] : [x]));
}
function canon2CreditEl(work) {
  const bits = [work.credit || ((work.heTitle || work.title) + " (" + (work.license || "") + ")")];
  return h("p", { class: "ft-credit" }, ...bits);
}

VIEWS.canon = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page ft"; main.textContent = "";
  const wait = h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען את המקור הקנוני…");
  main.append(wait);
  if (!rest[0]) {
    let top;
    try { top = await canon2Json("index.json"); } catch (e) { wait.remove(); return ftFail(main, "ספריית המקורות הקנוניים אינה זמינה כרגע", e); }
    if (!ctx.alive()) return;
    wait.remove();
    document.title = "מקורות קנוניים · חברותא";
    main.append(canon2Crumbs(null, null), h("h1", { class: "page-title" }, "מקורות קנוניים"),
      h("p", { class: "lede" }, (top.works || []).length.toLocaleString("he") + " ספרים · מדרש, תוספתא ושולחן ערוך (מהדורות פתוחות)"));
    for (const kind of ["midrash", "halacha", "tosefta"]) {
      const list = (top.works || []).filter(w => w.kind === kind);
      if (!list.length) continue;
      main.append(h("section", { class: "ft-gen" },
        h("header", { class: "ft-gen-h" }, h("h2", null, CANON2_KIND_HE[kind] || kind), h("p", null, list.length.toLocaleString("he") + " ספרים")),
        h("ul", { class: "ft-list" }, ...list.map(w => h("li", null, h("a", { class: "ft-card", href: mkHash(["canon", w.slug]) },
          h("b", null, w.heTitle || w.title), h("small", { class: "ft-pp" }, (w.sections || 0).toLocaleString("he") + " קטעים")))))));
    }
    window.scrollTo(0, 0);
    return;
  }
  const slug = rest[0];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) { wait.remove(); return ftFail(main, "מזהה ספר לא תקין"); }
  let work;
  try { work = await canon2Json("data/" + slug + "/index.json"); } catch (e) { wait.remove(); return ftFail(main, "הספר לא נמצא בספריית המקורות הקנוניים", e); }
  if (!ctx.alive()) return;
  const wTitle = work.heTitle || work.title || slug;
  const secs = Array.isArray(work.sections) ? work.sections : [];
  if (rest.length === 1) {
    wait.remove();
    document.title = wTitle + " · מקורות קנוניים · חברותא";
    main.append(canon2Crumbs(work, null), h("h1", { class: "page-title" }, wTitle),
      h("p", { class: "lede" }, (CANON2_KIND_HE[work.kind] || work.kind) + " · " + secs.length.toLocaleString("he") + " קטעים"),
      h("ol", { class: "ft-toc-l" }, ...secs.map(([p]) => h("li", { class: "ft-leaf" },
        h("a", { href: mkHash(["canon", slug, ...p.split("/")]) }, canon2SecLabel(work, p))))),
      canon2CreditEl(work));
    window.scrollTo(0, 0);
    return;
  }
  let secPath = rest.slice(1).join("/");
  let pos = secs.findIndex(x => x[0] === secPath);
  if (pos < 0 && work.section_aliases && work.section_aliases[secPath]) {
    secPath = work.section_aliases[secPath];
    pos = secs.findIndex(x => x[0] === secPath);
  }
  if (pos < 0) { wait.remove(); return ftFail(main, "הקטע המבוקש לא נמצא בספר הזה"); }
  const [, chunkIdx] = secs[pos];
  const chunkName = "canon/" + slug + "/c" + String(chunkIdx).padStart(3, "0");
  let chunk;
  try { chunk = await loadChunk(chunkName); } catch (e) { wait.remove(); return ftFail(main, "לא ניתן לטעון את טקסט המקור", e); }
  if (!ctx.alive()) return;
  const found = (chunk && Array.isArray(chunk.s) ? chunk.s : []).find(x => x[0] === secPath);
  const segs = found && Array.isArray(found[1]) ? found[1] : [];
  const nonempty = segs.map((txt, idx) => [idx + 1, String(txt || "").trim()]).filter(([, t]) => t);
  if (!nonempty.length) { wait.remove(); return ftFail(main, "הקטע ריק במהדורה הזו"); }
  wait.remove();
  const sLabel = canon2SecLabel(work, secPath);
  document.title = sLabel + " · " + wTitle + " · חברותא";
  const wantSeg = /^[1-9]\d{0,3}$/.test(q.get("seg") || "") ? Number(q.get("seg")) : 0;
  const nav = () => h("nav", { class: "ft-docnav", "aria-label": "מעבר בין קטעים" },
    pos > 0 ? h("a", { class: "btn", href: mkHash(["canon", slug, ...secs[pos - 1][0].split("/")]), rel: "prev" }, "→ ", trunc(canon2SecLabel(work, secs[pos - 1][0]), 36)) : h("span"),
    h("a", { class: "btn ghost", href: mkHash(["canon", slug]) }, "תוכן"),
    pos < secs.length - 1 ? h("a", { class: "btn", href: mkHash(["canon", slug, ...secs[pos + 1][0].split("/")]), rel: "next" }, trunc(canon2SecLabel(work, secs[pos + 1][0]), 36), " ←") : h("span"));
  const tools = h("div", { class: "ft-tools" },
    h("button", { type: "button", class: "btn sm", onclick: () => typeof openReadingPreferences === "function" && openReadingPreferences() }, icon("n-type"), "התאמת הקריאה"),
    h("button", { type: "button", class: "btn sm", onclick: async () => { await copyText(absUrl(mkHash(["canon", slug, ...secPath.split("/")], wantSeg ? { seg: String(wantSeg) } : {}, { nomode: true }))); toast("הקישור הועתק"); } }, "העתקת קישור"));
  const body = h("article", { class: "ft-body", lang: "he", dir: "rtl" });
  let hitEl = null;
  for (const [n, txt] of nonempty) {
    const isHit = wantSeg === n;
    const secEl = h("section", { class: "ft-page" + (isHit ? " ft-target" : ""), id: "ft-c-" + n, "data-seg": String(n) },
      h("a", { class: "ft-pgmark", href: mkHash(["canon", slug, ...secPath.split("/")], { seg: String(n) }) }, canon2Gem(n)),
      h("div", { class: "ft-text" }, h("p", null, txt)));
    if (isHit) hitEl = secEl;
    body.append(secEl);
  }
  const stage = h("div", { class: "ft-stage is-text" }, body);
  main.append(canon2Crumbs(work, sLabel), h("header", { class: "ft-head" }, h("h1", { class: "page-title" }, wTitle + " · " + sLabel), h("p", { class: "lede" }, (CANON2_KIND_HE[work.kind] || work.kind) + " · " + nonempty.length.toLocaleString("he") + " קטעים"), tools), nav(), stage, nav(), canon2CreditEl(work));
  if (hitEl) ftRevealPage(hitEl); else window.scrollTo(0, 0);
};

VIEWS.read = async function (rest, q, ctx) {
  const main = $("#view"); main.className = "main page ft"; main.textContent = "";
  await ftReady(); if (!ctx.alive()) return;
  if (!rest[0] && (q.get("tab") || "") === "editions") return libraryEditions(main, q, ctx);
  if (!FT.idx) return ftFail(main, "הספרייה אינה זמינה כרגע");
  if (!rest[0]) return ftHome(main, q);
  const s = ftSeries(rest[0]); if (!s) return ftFail(main, "הספר לא נמצא בספרייה");
  let t; try { t = await ftToc(s.slug); } catch (e) { return ftFail(main, "לא ניתן לטעון את תוכן הספר", e); }
  if (!ctx.alive()) return;
  const i = rest[1] ? t.byId.get(+rest[1]) : 0;
  if (i == null) return ftFail(main, "העמוד לא נמצא בספר הזה");
  if (!ftIsLeaf(t, i) && !ftHasLeafKids(t, i)) return ftTocView(main, s, t, i, q);
  return ftDocView(main, s, t, i, q, ctx);
};

/* ---- דף הבית של הספרייה ---- */
function ftHome(main, q) {
  document.title = "ספרייה · חברותא";
  main.classList.add("lib-home");
  const ix = FT.idx, pages = ix.series.reduce((a, s) => a + s.pages, 0), nGen = new Set(ix.series.map(s => s.gen)).size;
  libraryIntro(main, "read", null,
    [[ix.series.length, "סדרות"], [pages, "עמודים"], [nGen, "דורות"]],
    pageInfo("ספרי קה״ת כפי שהם בספריית חב״ד, מסודרים לפי דורות מהבעש״ט ועד הרבי, ואחריהם ספרי חסידים וקבלה. לשימוש לא מסחרי ובייחוס לקה״ת."));
  const inp = h("input", { type: "search", class: "tree-q", placeholder: "סינון לפי שם ספר או רבי…", "aria-label": "סינון הספרייה", value: q.get("f") || "" });
  /* העיצוב המשולב: כל דור הוא שורה — שם הדור בעמודה הימנית (3), והספרים כרשימה טיפוגרפית בזרימה (9). אין רשת עם חורים. */
  const box = h("div", { class: "ft-shelf" });
  /* שם הדור נקבע מכל ספרי הדור, לפני הסינון — כך שהכותרת לא משתנה לפי תוצאות החיפוש */
  const genRebbes = new Map();
  for (const s of ix.series) { const a = genRebbes.get(s.gen) || genRebbes.set(s.gen, []).get(s.gen); if (!a.includes(s.rebbe)) a.push(s.rebbe); }
  /* מדף "חסידים" (gen 9): ספרי חסידים גדולים — בא אחרי הרבי ולפני הקבלה; לכל ספר שם המחבר שלו */
  const SHELF_NAME = { 9: "חסידים" }, shelfOrder = g => g === 9 ? 7.5 : g;
  const genName = g => { if (SHELF_NAME[g]) return SHELF_NAME[g]; const a = genRebbes.get(g) || []; return a.includes("הבעש״ט") && a.includes("המגיד ממעזריטש") ? "הבעש״ט והמגיד" : a[0] || ""; };
  const draw = () => {
    const f = norm(inp.value || ""); box.textContent = "";
    const by = new Map();
    for (const s of ix.series) { if (f && !norm(s.title + " " + s.rebbe).includes(f)) continue; (by.get(s.gen) || by.set(s.gen, []).get(s.gen)).push(s); }
    for (const [g, list] of [...by].sort((a, b) => shelfOrder(a[0]) - shelfOrder(b[0]))) {
      const name = genName(g), lead = SHELF_NAME[g] ? null : (genRebbes.get(g) || [])[0], sum = list.reduce((a, s) => a + s.pages, 0);
      box.append(h("section", { class: "ft-gen", style: "--gc:" + gcol(g), "aria-label": name },
        h("header", { class: "ft-gen-h" }, h("h2", null, h("i", { class: "dot", "aria-hidden": "true" }), name),
          h("p", null, (list.length === 1 ? "ספר אחד" : list.length + " ספרים") + " · " + sum.toLocaleString("he") + " עמ׳")),
        h("ul", { class: "ft-list" }, ...list.map(s => h("li", null, h("a", { class: "ft-card", href: ftTextHref(mkHash(["read", s.slug])) },
          h("b", null, s.title), s.rebbe !== lead ? h("small", { class: "ft-by" }, s.rebbe) : null, h("small", { class: "ft-pp" }, s.pages.toLocaleString("he") + " עמ׳")))))));
    }
    if (!box.children.length) box.append(h("p", { class: "muted" }, "לא נמצא ספר בשם הזה."));
  };
  inp.addEventListener("input", debounce(() => { quietHash(mkHash(["read"], inp.value ? { f: inp.value } : {})); draw(); }));
  main.append(h("div", { class: "tree-search lib-filter" }, icon("i-search"), inp), box, libraryForthcoming(ix.pending || []));
  main.append(h("p", { class: "ft-credit" }, "הטקסטים: © Kehot Publication Society (הוצאת ספרים קה״ת), מתוך ספריית חב״ד (chabadlibrary.org). מוצגים לשימוש לא מסחרי, בייחוס לקה״ת. לכל ספר מצוין מקורו."));
  draw(); window.scrollTo(0, 0);
}

/* ---- תוכן: סדרה או כרך ---- */
function ftTocView(main, s, t, i, q) {
  const title = i === 0 ? s.title : t.n[i][1];
  document.title = title + (i ? " · " + s.title : "") + " · ספרייה · חברותא";
  main.append(ftCrumbs(t, i, s), h("h1", { class: "page-title" }, title), h("p", { class: "lede" }, s.rebbe + " · " + ftCount(t, i).toLocaleString("he") + " עמודים"));
  const inp = h("input", { type: "search", class: "tree-q", placeholder: "חיפוש כותרת או דיבור המתחיל…", "aria-label": "חיפוש בתוכן", value: q.get("f") || "" });
  const box = h("div", { class: "ft-toc" });
  const link = j => h("a", { href: ftTextHref(mkHash(["read", t.slug, String(t.n[j][0])])) }, t.n[j][1] || "(ללא כותרת)");
  const list = (j, depth) => {
    const ol = h("ol", { class: "ft-toc-l" });
    for (const k of ftKids(t, j)) {
      if (ftIsLeaf(t, k)) { ol.append(h("li", { class: "ft-leaf" }, link(k))); continue; }
      if (ftHasLeafKids(t, k) || depth >= 2) { ol.append(h("li", null, link(k), h("small", { class: "muted" }, " · " + ftCount(t, k) + " עמ׳"))); continue; }
      const d = h("details", { open: depth === 0 && ftKids(t, j).length <= 8 ? "" : null }, h("summary", null, t.n[k][1], h("small", { class: "muted" }, " · " + ftCount(t, k) + " עמ׳")));
      d.addEventListener("toggle", () => { if (d.open && d.childElementCount === 1) d.append(list(k, depth + 1), h("p", null, link(k), " ←")); }, { once: false });
      if (d.open) d.append(list(k, depth + 1));
      ol.append(h("li", null, d));
    }
    return ol;
  };
  const draw = () => {
    const f = norm(inp.value || ""); box.textContent = "";
    if (!f) { box.append(list(i, 0)); return; }
    const hits = [], stack = [i];
    while (stack.length && hits.length < 200) { const j = stack.pop(); if (j !== i && norm(t.n[j][1]).includes(f)) hits.push(j); stack.push(...ftKids(t, j).slice().reverse()); }
    box.append(h("p", { class: "muted" }, hits.length >= 200 ? "200+ תוצאות" : hits.length + " תוצאות"),
      h("ol", { class: "ft-toc-l ft-hits" }, ...hits.map(j => h("li", null, link(j), h("small", { class: "muted" }, " · " + ftPath(t, j).slice(1, -1).map(x => t.n[x][1]).join(" › "))))));
  };
  inp.addEventListener("input", debounce(() => { quietHash(mkHash(["read", t.slug, ...(i ? [String(t.n[i][0])] : [])], inp.value ? { f: inp.value } : {})); draw(); }));
  main.append(h("div", { class: "tree-search" }, inp), box, ftCredit(s, t.n[i][0]));
  draw(); window.scrollTo(0, 0);
}

/* ---- קריאה: מסמך (מאמר/פרק) — כל עמודיו ברצף, עם חלון סביב היעד במסמך ארוך ---- */
const FT_SCAN_LAYOUT_KEY = "chavruta-reader-layout-v1";
const FT_SCAN_ZOOM_KEY = "chavruta-reader-scan-zoom-v1";
const FT_HB_PAGE_BASE = 8e9;

function ftScanList(s) {
  const list = [];
  const add = sc => {
    if (sc && sc.kind === "hebrewbooks" && /^\d{1,8}$/.test(String(sc.id || ""))) list.push(sc);
    if (sc && sc.kind === "internetarchive" && /^[a-zA-Z][a-zA-Z0-9._-]{2,64}$/.test(String(sc.id || ""))) list.push(sc);
  };
  if (Array.isArray(s?.scans)) s.scans.forEach(add);
  else add(s?.scan);
  return list;
}

function ftScanOriginalUrl(kind, book, page) {
  return kind === "internetarchive"
    ? "https://archive.org/details/" + book + "/page/n" + (page - 1)
    : "https://hebrewbooks.org/pdfpager.aspx?req=" + book + "&pgnum=" + page;
}

function ftScanOriginalLabel(kind) {
  return kind === "internetarchive" ? "הדף בארכיון האינטרנט" : "הדף בהיברובוקס";
}

function ftIaFromPageId(s, pageId) {
  if (!s || s.slug !== "sefer-hazichronot-yiddish") return null;
  const id = Number(pageId), root = Number(s.root);
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(root) || id < root) return null;
  const volCode = Math.floor((id - root) / 100000), page = id % 10000;
  if (volCode < 1 || page < 1) return null;
  const sc = ftScanList(s).find(x => x.kind === "internetarchive" && Number(x.catalogVolume) === volCode - 1);
  if (!sc) return null;
  return { kind: "internetarchive", provider: "ארכיון האינטרנט", book: String(sc.id), page, align: "exact", original: ftScanOriginalUrl("internetarchive", sc.id, page) };
}

function ftPageIdFromIa(s, book, page) {
  if (!s || s.slug !== "sefer-hazichronot-yiddish") return null;
  const p = Number(page);
  if (!Number.isSafeInteger(p) || p < 1 || p >= 10000) return null;
  const sc = ftScanList(s).find(x => x.kind === "internetarchive" && String(x.id) === String(book));
  if (!sc || !Number.isInteger(Number(sc.catalogVolume))) return null;
  return s.root + (Number(sc.catalogVolume) + 1) * 100000 + p;
}

function ftHbFromPageId(pageId) {
  const id = Number(pageId);
  if (!Number.isSafeInteger(id) || id < FT_HB_PAGE_BASE || id >= 9e9) return null;
  const off = id - FT_HB_PAGE_BASE, book = Math.floor(off / 10000), page = off % 10000;
  return book > 0 && page > 0 && page < 10000 ? { book: String(book), page } : null;
}

function ftPageIdFromHb(book, page) {
  const b = Number(book), p = Number(page);
  return Number.isSafeInteger(b) && b > 0 && Number.isSafeInteger(p) && p > 0 && p < 10000 ? FT_HB_PAGE_BASE + b * 10000 + p : null;
}


function ftAnchorFor(scans, pageId) {
  const id = Number(pageId);
  if (!Number.isFinite(id) || !scans) return null;
  let best = null, bestTid = -Infinity;
  for (const sc of scans) {
    if (!Array.isArray(sc?.anchors)) continue;
    for (const a of sc.anchors) {
      const tid = Number(a.typographyId), page = Number(a.page);
      if (!Number.isFinite(tid) || !Number.isFinite(page) || page < 1 || tid > id) continue;
      if (tid >= bestTid) { bestTid = tid; best = { sc, page }; }
    }
  }
  return best;
}

function ftFollowsText(align) {
  return align === "exact" || align === "anchor";
}

function ftScanTarget(s, pageId) {
  const scans = ftScanList(s), ia = ftIaFromPageId(s, pageId);
  if (ia) return ia;
  const fromId = ftHbFromPageId(pageId);
  if (fromId) {
    const known = scans.find(sc => sc.kind === "hebrewbooks" && String(sc.id) === fromId.book);
    return { kind: "hebrewbooks", provider: "היברובוקס", book: fromId.book, page: fromId.page, align: known?.pageAlign || "exact", original: ftScanOriginalUrl("hebrewbooks", fromId.book, fromId.page) };
  }
  const first = scans[0];
  if (!first) return null;
  const anchored = ftAnchorFor(scans, pageId);
  if (anchored && (anchored.sc.pageAlign === "anchor" || first.pageAlign === "anchor")) {
    const kind = anchored.sc.kind === "internetarchive" ? "internetarchive" : "hebrewbooks";
    const book = String(anchored.sc.id);
    const page = anchored.page;
    return { kind, provider: kind === "internetarchive" ? "ארכיון האינטרנט" : "היברובוקס", book, page, align: "anchor", original: ftScanOriginalUrl(kind, book, page) };
  }
  if (first.kind === "internetarchive") {
    return { kind: "internetarchive", provider: "ארכיון האינטרנט", book: String(first.id), page: 1, align: first.pageAlign || "series", original: ftScanOriginalUrl("internetarchive", first.id, 1) };
  }
  return { kind: "hebrewbooks", provider: "היברובוקס", book: String(first.id), page: 1, align: first.pageAlign || "series", original: ftScanOriginalUrl("hebrewbooks", first.id, 1) };
}

function ftScanPref(q) {
  const fromUrl = q?.get?.("view");
  if (fromUrl === "text" || fromUrl === "split" || fromUrl === "scan") return fromUrl;
  try {
    const v = localStorage.getItem(FT_SCAN_LAYOUT_KEY);
    if (v === "text" || v === "split" || v === "scan") return v;
  } catch (_) {}
  return window.matchMedia("(min-width: 901px)").matches ? "split" : "text";
}

function ftScanZoomPref() {
  try {
    const v = localStorage.getItem(FT_SCAN_ZOOM_KEY);
    if (v === "page-width" || v === "75" || v === "100" || v === "125" || v === "150" || v === "200") return v;
  } catch (_) {}
  return "page-width";
}

function ftScanLocalProxy(kind) {
  const suffix = kind === "internetarchive" ? "/ia-page" : "/hb-page";
  const host = location.hostname;
  if ((host === "127.0.0.1" || host === "localhost") && /^https?:$/.test(location.protocol)) return location.origin + suffix;
  const value = document.querySelector?.('meta[name="chavruta-scan-proxy"]')?.content;
  try {
    const u = new URL(value);
    return !u.username && !u.password && !u.search && !u.hash && (u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname))) ? u.href.replace(/\/$/, "") + suffix : "";
  } catch (_) { return ""; }
}

function ftScanCache() {
  if (!ftScanCache.map) ftScanCache.map = new Map();
  return ftScanCache.map;
}

function ftScanPayloadType(bytes) {
  if (!bytes || bytes.length < 8 || bytes.length > 6 * 1024 * 1024) return null;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) return "pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image";
  return null;
}

async function ftScanFetch(book, page, signal, kind) {
  kind = kind || "hebrewbooks";
  const key = kind + "/" + book + "/" + page, cache = ftScanCache();
  if (cache.has(key)) return cache.get(key);
  const urls = [];
  const gw = typeof sourceGateway === "function" ? sourceGateway() : "";
  if (kind === "internetarchive") {
    if (gw) urls.push(gw + "/v1/internetarchive/" + book + "/" + page);
    const proxy = ftScanLocalProxy("internetarchive");
    if (proxy) urls.push(proxy + "/" + book + "/" + page);
  } else {
    if (gw) urls.push(gw + "/v1/hebrewbooks/" + book + "/" + page);
    const proxy = ftScanLocalProxy("hebrewbooks");
    if (proxy) urls.push(proxy + "/" + book + "/" + page);
    urls.push("https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_" + book + "_" + page + ".pdf");
  }
  let last;
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (response.status === 429) throw Object.assign(Error("rate_limited"), { retrySeconds: sourceRetrySeconds(response) });
      if (response.status === 404) throw Object.assign(Error("not_found"), { notFound: true });
      if (!response.ok) throw Error("unavailable");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const type = ftScanPayloadType(bytes);
      if (!type) throw Error("invalid scan");
      if (kind === "internetarchive" && type !== "image") throw Error("invalid scan");
      if (kind !== "internetarchive" && type !== "pdf") throw Error("invalid PDF");
      const payload = { type, bytes };
      if (cache.size >= 8) cache.delete(cache.keys().next().value);
      cache.set(key, payload);
      return payload;
    } catch (error) {
      if (signal?.aborted) throw error;
      last = error;
      if (error.retrySeconds || error.notFound) throw error;
    }
  }
  throw last || Error("unavailable");
}

function ftScanMakeCanvas(naturalWidth, naturalHeight, zoom, canvasHost, label) {
  const width = Math.max(220, (canvasHost.clientWidth || 480) - 8);
  const scale = zoom === "page-width" ? width / naturalWidth : Number(zoom) / 100;
  const w = naturalWidth * scale, hgt = naturalHeight * scale;
  const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6000000 / Math.max(1, w * hgt)));
  const canvas = h("canvas", { role: "img", "aria-label": label });
  canvas.width = Math.ceil(w * ratio); canvas.height = Math.ceil(hgt * ratio);
  canvas.style.width = Math.ceil(w) + "px"; canvas.style.height = Math.ceil(hgt) + "px";
  return { canvas, ratio, width: w, height: hgt };
}

async function ftScanDraw(canvasHost, book, page, zoom, signal, kind) {
  kind = kind || "hebrewbooks";
  const payload = await ftScanFetch(book, page, signal, kind);
  if (signal?.aborted) throw Error("scan canceled");
  const label = kind === "internetarchive"
    ? "צילום הספר המקורי מארכיון האינטרנט, דף " + page
    : "צילום הספר המקורי מהיברובוקס, דף " + page;
  if (payload.type === "image") {
    const blob = new Blob([payload.bytes], { type: "image/jpeg" });
    const bmp = await createImageBitmap(blob);
    try {
      if (signal?.aborted) throw Error("scan canceled");
      const made = ftScanMakeCanvas(bmp.width, bmp.height, zoom, canvasHost, label);
      made.canvas.getContext("2d").drawImage(bmp, 0, 0, made.canvas.width, made.canvas.height);
      return made.canvas;
    } finally { bmp.close?.(); }
  }
  const lib = await sourcePDFLibrary();
  if (signal?.aborted) throw Error("PDF scan canceled");
  const loading = lib.getDocument(sourcePDFOptions(payload.bytes.slice()));
  try {
    const pdf = await loading.promise;
    if (signal?.aborted) throw Error("PDF scan canceled");
    const pdfPage = await pdf.getPage(1);
    if (signal?.aborted) throw Error("PDF scan canceled");
    const natural = pdfPage.getViewport({ scale: 1 });
    const made = ftScanMakeCanvas(natural.width, natural.height, zoom, canvasHost, label);
    const viewport = pdfPage.getViewport({ scale: made.width / natural.width });
    const render = pdfPage.render({ canvas: made.canvas, canvasContext: made.canvas.getContext("2d"), viewport, transform: made.ratio === 1 ? null : [made.ratio, 0, 0, made.ratio, 0, 0] });
    await render.promise;
    if (signal?.aborted) throw Error("PDF scan canceled");
    await sourcePDFValidateImages(lib, pdfPage, signal);
    if (signal?.aborted) throw Error("PDF scan canceled");
    return made.canvas;
  } finally { loading.destroy().catch(() => {}); }
}

function ftScanBind({ s, t, body, scanPane, layoutTools, stage, docLeaves, initialPageId, q, ctx, revealTextPage }) {
  const hasScan = !!ftScanTarget(s, initialPageId) || ftScanList(s).length;
  /* שער איכות OCR (tools/quality/ocr_gate.py): סדרה שנכשלה מסומנת gate:"scan" — מציגים סריקה בלבד והטקסט הדיגיטלי מוסתר */
  const gated = s.gate === "scan";
  layoutTools.replaceChildren();
  if (!hasScan) {
    scanPane.hidden = true; scanPane.replaceChildren(); stage.className = "ft-stage is-text";
    if (gated) { body.hidden = true; body.before(h("div", { class: "empty ft-gate-note", role: "status" }, h("b", null, "הטקסט הדיגיטלי של הספר עדיין לא מוכן"), "הוא לא עבר בדיקת איכות אוטומטית, ולכן הוא מוסתר עד שיתוקן.")); }
    return null;
  }

  let mode = gated ? "scan" : ftScanPref(q), zoom = ftScanZoomPref(), kind, book, page, align, seq = 0, controller, observer, syncing = false;
  const status = h("p", { class: "ft-scan-status", role: "status" });
  const view = h("div", { class: "ft-scan-view", tabindex: "0", "aria-label": "צילום הדף — אפשר לגלול ולהגדיל" });
  const pageInput = h("input", { type: "number", min: "1", max: "99999", class: "ft-scan-page", "aria-label": "מספר הדף בסריקה" });
  const credit = h("p", { class: "ft-scan-credit" }, s.credit || "צילום המקור מהיברובוקס. שימוש לא מסחרי, בייחוס לקה״ת ולהיברובוקס.");
  const notice = h("p", { class: "ft-scan-notice" });
  const original = h("a", { class: "linkbtn ft-scan-original", href: "#", target: "_blank", rel: "noopener noreferrer" }, "הדף בהיברובוקס", typeof icon === "function" ? icon("i-ext") : "");

  const applyTarget = pageId => {
    const target = ftScanTarget(s, pageId) || ftScanTarget(s, initialPageId);
    if (!target) return false;
    kind = target.kind; book = target.book; page = target.page; align = target.align;
    pageInput.value = page;
    original.href = target.original || ftScanOriginalUrl(kind, book, page);
    original.childNodes[0].textContent = ftScanOriginalLabel(kind);
    notice.textContent = align === "exact" ? "הסריקה מיושרת לדף הנוכחי בטקסט." : align === "anchor" ? "הסריקה קופצת לתחילת היחידה בטקסט." : "הסריקה שייכת לכרך, ולא בהכרח לדף המדויק של הטקסט.";
    return true;
  };
  applyTarget(initialPageId);

  const setMode = (next, persist) => {
    mode = next;
    stage.className = "ft-stage is-" + mode;
    scanPane.hidden = mode === "text";
    for (const btn of layoutTools.querySelectorAll("button[data-layout]")) btn.setAttribute("aria-pressed", btn.dataset.layout === mode ? "true" : "false");
    if (persist !== false && !gated) try { localStorage.setItem(FT_SCAN_LAYOUT_KEY, mode); } catch (_) {}
    if (mode !== "text") requestAnimationFrame(() => draw());
  };

  const modes = [["text", "טקסט", "טקסט"], ["split", "טקסט וסריקה", "יחד"], ["scan", "סריקה", "סריקה"]];
  /* שער דיוק OCR (tools/quality/ocr_accuracy.py): סדרה שהוחלט עליה acc:"warn" (2%–5% שגיאות מילה במדגם) — מציגים טקסט עם תג אזהרה */
  if (!gated && s.acc === "warn") layoutTools.append(h("span", { class: "ft-acc-tag", role: "note", title: "בבדיקת דיוק מול הסריקה נמצאו בטקסט הזה כמה שגיאות זיהוי (2%–5% מהמילים). במקרה של ספק כדאי לבדוק בסריקה." }, "ייתכנו שגיאות זיהוי · כדאי להשוות לסריקה"));
  if (gated) layoutTools.append(h("span", { class: "ft-gate-tag", title: "הטקסט הדיגיטלי לא עבר בדיקת איכות אוטומטית" }, "סריקה בלבד · הטקסט הדיגיטלי עדיין לא מוכן"));
  else for (const [id, long, short] of modes) {
    const btn = h("button", { type: "button", class: "btn sm", "data-layout": id, "aria-pressed": "false" },
      h("span", { class: "ft-layout-long" }, long), h("span", { class: "ft-layout-short" }, short));
    btn.addEventListener("click", () => setMode(id));
    layoutTools.append(btn);
  }

  const go = async (nextPage, syncText) => {
    const p = Number(nextPage);
    if (!Number.isSafeInteger(p) || p < 1 || p > 99999 || (p === page && view.querySelector("canvas") && seq)) return;
    page = p; pageInput.value = p;
    original.href = ftScanOriginalUrl(kind, book, page);
    if (mode !== "text") await draw();
    if (syncText && align === "exact" && typeof revealTextPage === "function") {
      const id = kind === "internetarchive" ? ftPageIdFromIa(s, book, page) : ftPageIdFromHb(book, page);
      if (id) { syncing = true; try { await revealTextPage(id); } finally { setTimeout(() => { syncing = false; }, 80); } }
    }
  };

  const prevBtn = h("button", { type: "button", class: "btn sm", onclick: () => go(page - 1, true) }, "הדף הקודם");
  const nextBtn = h("button", { type: "button", class: "btn sm", onclick: () => go(page + 1, true) }, "הדף הבא");
  const zoomSel = h("select", { "aria-label": "הגדלת הסריקה", onchange: () => {
    zoom = zoomSel.value; try { localStorage.setItem(FT_SCAN_ZOOM_KEY, zoom); } catch (_) {} draw();
  } }, ...[["page-width", "התאמה לרוחב"], ["75", "75%"], ["100", "100%"], ["125", "125%"], ["150", "150%"], ["200", "200%"]].map(([v, lab]) => h("option", { value: v, selected: zoom === v }, lab)));
  const tools = h("div", { class: "ft-scan-tools" },
    prevBtn,
    h("form", { class: "ft-scan-jump", onsubmit: e => { e.preventDefault(); go(Number(pageInput.value), true); } }, h("label", null, "דף ", pageInput), h("button", { type: "submit", class: "btn sm" }, "מעבר")),
    nextBtn, zoomSel);

  scanPane.replaceChildren(tools, status, view, notice, credit, original);

  const draw = async () => {
    if (mode === "text" || !book || !ctx.alive()) return;
    const my = ++seq;
    controller?.abort(); controller = new AbortController();
    prevBtn.disabled = page <= 1; nextBtn.disabled = page >= 99999;
    status.textContent = "טוען את צילום הדף…";
    view.replaceChildren();
    try {
      const canvas = await ftScanDraw(view, book, page, zoom, controller.signal, kind);
      if (my !== seq || !ctx.alive()) return;
      view.replaceChildren(canvas);
      status.textContent = "צילום הדף " + page;
      const nxt = (kind || "hebrewbooks") + "/" + book + "/" + (page + 1);
      if (!ftScanCache().has(nxt)) ftScanFetch(book, page + 1, controller.signal, kind).catch(() => {});
    } catch (error) {
      if (my !== seq || error.name === "AbortError" || /canceled/i.test(String(error.message || ""))) return;
      const wait = error.retrySeconds || 0;
      const note = error.notFound ? "אין דף בסריקה במספר הזה."
        : wait ? "שירות המקור מגביל בקשות כרגע. אפשר לנסות שוב בעוד " + wait + " שניות."
        : "לא ניתן לטעון את צילום הדף מהכתובת הנוכחית. הקורא המובנה מצייר את הסריקה כתמונה (בלי מציג ה-PDF של הדפדפן) כשיש שער מקורות, או כשהאתר מוגש מקומית עם הכלי שמתווך את דפי היברובוקס.";
      const retry = h("button", { type: "button", class: "btn sm", disabled: !!wait, onclick: () => draw() }, "ניסיון נוסף");
      status.textContent = "צילום הדף לא נטען";
      view.replaceChildren(h("div", { class: "ft-scan-empty", role: "status" }, h("p", null, note), retry));
      if (wait) setTimeout(() => { if (my === seq) { retry.disabled = false; } }, wait * 1000);
    }
  };

  const onKey = e => {
    if (!ctx.alive() || mode === "text") return;
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const tag = (e.target && e.target.closest) ? e.target.closest("input, textarea, select, [contenteditable=true]") : null;
    if (tag) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); go(page + 1, true); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(page - 1, true); }
    else if (e.key === "+" || e.key === "=") { zoomSel.selectedIndex = Math.min(zoomSel.options.length - 1, zoomSel.selectedIndex + 1); zoomSel.dispatchEvent(new Event("change")); }
    else if (e.key === "-") { zoomSel.selectedIndex = Math.max(0, zoomSel.selectedIndex - 1); zoomSel.dispatchEvent(new Event("change")); }
  };
  document.addEventListener("keydown", onKey);

  observer = new IntersectionObserver(entries => {
    if (syncing || !ctx.alive() || !ftFollowsText(align)) return;
    const vis = entries.filter(en => en.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!vis) return;
    const id = Number(String(vis.target.id || "").replace(/^ft-/, ""));
    const hb = ftHbFromPageId(id);
    if (!hb || (hb.book === book && hb.page === page)) return;
    if (applyTarget(id) && mode !== "text") draw();
  }, { root: null, threshold: [0.35, 0.6] });
  const watch = () => { if (!ftFollowsText(align)) return; for (const el of body.querySelectorAll(".ft-page[id]")) observer.observe(el); };
  watch();
  const mo = new MutationObserver(watch);
  mo.observe(body, { childList: true, subtree: true });

  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = view.clientWidth;
    if (mode === "text" || w < 40 || Math.abs(w - lastW) < 8) return;
    lastW = w;
    draw();
  });
  ro.observe(view);

  const tick = setInterval(() => {
    if (ctx.alive()) return;
    clearInterval(tick); document.removeEventListener("keydown", onKey);
    observer?.disconnect(); mo.disconnect(); ro.disconnect(); controller?.abort();
  }, 500);

  setMode(mode, false);
  return { refreshFromText(pageId) { if (syncing || !ftFollowsText(align)) return; if (applyTarget(pageId) && mode !== "text") draw(); }, reveal: watch };
}



/** גלילה מודגשת לעמוד יעד בתוך המאמר (אחרי פריסה / גופנים / חלון הסריקה). */
function ftNormAt(s) { return String(s || "").replace(/[\s,.'׳״"]/g, ""); }
function ftLeafByAt(t, docLeaves, at) {
  if (!at) return null;
  const want = ftNormAt(at);
  if (!want) return null;
  if (/^\d+$/.test(want)) {
    const id = +want;
    const byId = docLeaves.find(k => t.n[k][0] === id);
    if (byId != null) return byId;
    const byTitle = docLeaves.find(k => (String(t.n[k][1] || "").match(/\d+/) || [])[0] === want);
    if (byTitle != null) return byTitle;
  }
  return docLeaves.find(k => ftNormAt(t.n[k][1]) === want) || null;
}
function ftRevealPage(el, mark) {
  if (!el) return;
  document.querySelectorAll(".ft-page.ft-target").forEach(x => x.classList.remove("ft-target"));
  el.classList.add("ft-target");
  const target = mark || el;
  const go = () => { if (el.isConnected) target.scrollIntoView({ block: mark ? "center" : "start", behavior: "auto" }); };
  go();
  requestAnimationFrame(() => { requestAnimationFrame(go); });
  setTimeout(go, 120);
  setTimeout(go, 400);
}

async function ftDocView(main, s, t, i, q, ctx) {
  const d = ftDocOf(t, i), docLeaves = ftIsLeaf(t, d) ? [d] : ftKids(t, d).filter(k => ftIsLeaf(t, k));
  const target = ftIsLeaf(t, i) ? i : docLeaves[0];
  const tp = Math.max(0, docLeaves.indexOf(target));
  let from = Math.max(0, tp - FT_WINDOW[0]), to = Math.min(docLeaves.length, tp + FT_WINDOW[1]);
  const title = t.n[d][1] || s.title;
  document.title = title + " · " + s.title + " · חברותא";
  const docs = ftDocs(t), dp = t.docPos.get(d);
  const nav = () => h("nav", { class: "ft-docnav", "aria-label": "מעבר בין מאמרים" },
    dp > 0 ? h("a", { class: "btn", href: mkHash(["read", t.slug, String(t.n[docs[dp - 1]][0])]), rel: "prev" }, "→ ", trunc(t.n[docs[dp - 1]][1], 40)) : h("span"),
    h("a", { class: "btn ghost", href: mkHash(["read", t.slug, String(t.n[t.parent[d] >= 0 ? t.parent[d] : 0][0])]) }, "תוכן"),
    dp < docs.length - 1 ? h("a", { class: "btn", href: mkHash(["read", t.slug, String(t.n[docs[dp + 1]][0])]), rel: "next" }, trunc(t.n[docs[dp + 1]][1], 40), " ←") : h("span"));
  const nikudTools = h("span", { class: "ft-nikud-tools" });
  const tools = h("div", { class: "ft-tools" },
    nikudTools,
    h("button", { type: "button", class: "btn sm", onclick: () => typeof openReadingPreferences === "function" && openReadingPreferences() }, icon("n-type"), "התאמת הקריאה"),
    h("button", { type: "button", class: "btn sm", onclick: async () => { await copyText(absUrl(mkHash(["read", t.slug, String(t.n[target][0])], {}, { nomode: true }))); toast("הקישור הועתק"); } }, "העתקת קישור"));
  const layoutTools = h("span", { class: "ft-layout-tools", role: "group", "aria-label": "תצוגת הטקסט והסריקה" });
  tools.append(layoutTools);
  const body = h("article", { class: "ft-body", lang: "he", dir: "rtl" });
  const scanPane = h("aside", { class: "ft-scan", hidden: true, "aria-label": "צילום הספר המקורי" });
  const stage = h("div", { class: "ft-stage is-text" }, body, scanPane);
  main.append(ftCrumbs(t, d, s), h("header", { class: "ft-head" }, h("h1", { class: "page-title" }, title), h("p", { class: "lede" }, s.rebbe + " · " + s.title + (docLeaves.length > 1 ? " · " + docLeaves.length + " עמ׳" : "")), tools), nav(), stage);
  const before = h("button", { type: "button", class: "btn ft-more", onclick: () => grow(-1) }), after = h("button", { type: "button", class: "btn ft-more", onclick: () => grow(1) });
  body.append(before, after);
  const chunkOf = j => t.n[j][2];
  const loadRows = async (a, b) => {
    const need = [...new Set(docLeaves.slice(a, b).map(chunkOf).filter(c => c >= 0))];
    const loaded = await Promise.all(need.map(c => loadChunk(`text/${t.slug}/c${String(c).padStart(3, "0")}`)));
    const rows = new Map(); for (const c of loaded) for (const r of c.p) rows.set(r[0], r);
    return rows;
  };
  const renderedPages = new Map();
  let readerNikudOn = false;
  const readerNikudNote = h("p", { class: "ft-related-note ft-nikud-note", hidden: true }, "ניקוד אוטומטי מאת Dicta (כתיב מקורי שמור). ייתכנו טעויות.");
  body.prepend(readerNikudNote);
  const paintPageNikud = (j, row, sec, marksMap) => {
    if (!row || !sec) return;
    const textEl = sec.querySelector(".ft-text");
    if (!textEl) return;
    const pid = t.n[j][0];
    const marks = marksMap ? marksMap.get(pid) : null;
    const rawHtml = (readerNikudOn && marks) ? ftApplyNikudMarks(row[1] || "", marks) : (row[1] || "");
    const html = ftPlainNotes(row, ftCleanOcrHtml(rawHtml)).html;
    textEl.replaceChildren(ftSafe(ftBlocks(html), "ft" + pid));
    const hlCur = q.get("hl");
    if (hlCur && typeof highlightWordsIn === "function") highlightWordsIn(sec, hlCur);
  };
  const applyReaderNikud = async (targetPages) => {
    const entries = targetPages || [...renderedPages.values()];
    if (!entries.length) return;
    let marksMap = null;
    if (readerNikudOn) {
      const needChunks = [...new Set(entries.map(e => chunkOf(e.j)).filter(c => c >= 0))];
      const loaded = await Promise.all(needChunks.map(c => ftNikudChunk(t.slug, c)));
      if (!ctx.alive()) return;
      marksMap = new Map();
      for (const ch of loaded) {
        if (ch && ch.p) {
          for (const [k, v] of Object.entries(ch.p)) marksMap.set(Number(k), v);
        }
      }
    }
    for (const e of entries) paintPageNikud(e.j, e.row, e.sec, marksMap);
  };
  const render = async (a, b, where, readyRows) => {
    const rows = readyRows || await loadRows(a, b);
    const frag = document.createDocumentFragment();
    const added = [];
    for (const j of docLeaves.slice(a, b)) {
      const row = rows.get(t.n[j][0]);
      const sec = ftPage(t, j, row, docLeaves.length > 1);
      const entry = { j, row, sec };
      renderedPages.set(t.n[j][0], entry);
      added.push(entry);
      frag.append(sec);
    }
    if (where < 0) before.after(frag); else after.before(frag);
    if (readerNikudOn && added.length) await applyReaderNikud(added);
  };
  const sync = () => {
    before.hidden = from <= 0; before.textContent = "↑ " + Math.min(FT_WINDOW[1], from) + " עמודים קודמים";
    after.hidden = to >= docLeaves.length; after.textContent = "עוד " + Math.min(FT_WINDOW[1], docLeaves.length - to) + " עמודים ↓";
  };
  const grow = async dir => {
    if (dir < 0) { const a = Math.max(0, from - FT_WINDOW[1]); const anchor = body.querySelector(".ft-page"), y = anchor?.getBoundingClientRect().top; await render(a, from, -1); from = a; if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - y); }
    else { const b = Math.min(docLeaves.length, to + FT_WINDOW[1]); await render(to, b, 1); to = b; }
    sync();
  };
  const wait = h("div", { class: "loading", role: "status" }, h("span", { class: "spin", "aria-hidden": "true" }), "טוען את הטקסט…");
  body.prepend(wait);
  try {
    const rows0 = await loadRows(from, to);
    if (!ctx.alive()) return;
    let vis = tp;
    for (let k = tp - 1; k >= from; k--) {
      const row = rows0.get(t.n[docLeaves[k]][0]);
      if (!row || ftPageIsGarbage(row[1] || "")) break;
      vis = k;
    }
    from = vis;
    await render(from, to, 1, rows0);
  } catch (e) { wait.replaceWith(h("div", { class: "empty" }, h("b", null, "לא ניתן לטעון את הטקסט"), String(e.message || e))); return; }
  if (!ctx.alive()) return;
  wait.remove(); sync();
  const revealTextPage = async pageId => {
    const show = () => { const el = document.getElementById("ft-" + pageId); if (el) ftRevealPage(el); };
    if (document.getElementById("ft-" + pageId)) { show(); return; }
    const idx = docLeaves.findIndex(j => t.n[j][0] === pageId);
    if (idx < 0) return;
    if (idx < from) { const a = idx; const anchor = body.querySelector(".ft-page"), y = anchor?.getBoundingClientRect().top; await render(a, from, -1); from = a; if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - y); }
    else if (idx >= to) { await render(to, idx + 1, 1); to = idx + 1; }
    sync();
    show();
  };
  ftScanBind({ s, t, body, scanPane, layoutTools, stage, docLeaves, initialPageId: t.n[target][0], q, ctx, revealTextPage });
  const heHost = h("div");
  main.append(nav(), heHost, ftRelated(t, target, { body, docId: t.n[d][0] }), ftCredit(s, t.n[target][0]));
  ftMafteiachLayer(s, t, d, nikudTools).then(el => { if (!ctx.alive()) return; if (el) heHost.replaceWith(el); else heHost.remove(); });
  ftNikudManifest().then(mf => {
    if (!ctx.alive() || !mf || !mf.series || !mf.series[t.slug]) return;
    const readPref = () => { try { return localStorage.getItem(FT_NIKUD_PREF_KEY) === "1"; } catch (e) { return false; } };
    const writePref = v => { try { localStorage.setItem(FT_NIKUD_PREF_KEY, v ? "1" : "0"); } catch (e) {} };
    const btn = h("button", { type: "button", class: "btn sm ft-nikud-toggle ft-reader-nikud-toggle", "aria-pressed": "false", title: "הצג או הסתר ניקוד בטקסט הספר" });
    const setLabel = (on, busy) => {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.disabled = !!busy;
      btn.replaceChildren(
        h("span", { class: "ft-nikud-long" }, busy ? "טוען ניקוד…" : (on ? "הסתר ניקוד" : "הצג ניקוד")),
        h("span", { class: "ft-nikud-short" }, busy ? "…" : "ניקוד")
      );
    };
    const toggle = async on => {
      readerNikudOn = !!on;
      writePref(readerNikudOn);
      readerNikudNote.hidden = !readerNikudOn;
      setLabel(readerNikudOn, readerNikudOn);
      await applyReaderNikud();
      if (!ctx.alive()) return;
      setLabel(readerNikudOn, false);
    };
    setLabel(false, false);
    btn.addEventListener("click", () => toggle(!readerNikudOn));
    nikudTools.prepend(btn);
    if (readPref()) toggle(true);
  });
  body.addEventListener("click", e => {
    const a = e.target.closest("a.ft-ref, a.ft-back"); if (!a) return;
    e.preventDefault(); const el = document.getElementById(a.dataset.note); if (!el) return;
    const det = el.closest("details"); if (det) det.open = true;
    el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true });
  });
  const hl = q.get("hl");
  const at = q.get("at");
  let revealId = t.n[target][0];
  if (at) {
    const j = ftLeafByAt(t, docLeaves, at);
    if (j != null) revealId = t.n[j][0];
  }
  const tEl = document.getElementById("ft-" + revealId);
  if (hl && tEl && typeof highlightWordsIn === "function") highlightWordsIn(tEl, hl);
  if (tEl) ftRevealPage(tEl, tEl.querySelector("mark.sh"));
  else window.scrollTo(0, 0);
}

/** הפניות לקבלה שכבר קיימות במערכת ליחידת הקורא הנוכחית (kab-citers). נטען רק בפתיחה. */

const FT_HE_LABEL = "תרגום ללשון הקודש – לא מוגה (מפתח)";
/** שכבת תרגום מפתח (אם יש לשיחה הנוכחית). מוצגת בנפרד, מתחת לנוסח המקור. */
async function ftMafteiachLayer(s, t, d, toolsHost) {
  const mf = s && s.mafteiach;
  if (!mf || !mf.he) return null;
  const leaves = ftIsLeaf(t, d) ? [d] : ftKids(t, d).filter(k => ftIsLeaf(t, k));
  if (!leaves.length) return null;
  const firstId = t.n[leaves[0]][0];
  const vol = Math.floor((firstId - s.root) / 10000);
  if (Array.isArray(mf.vols) && mf.vols.length && !mf.vols.includes(vol)) return null;
  const name = mf.he.replace("{vol}", String(vol).padStart(2, "0"));
  let layer;
  try { layer = await loadChunk(name); } catch (e) { return null; }
  if (!layer) return null;
  let entry = null;
  for (const j of leaves) {
    const rec = layer[String(t.n[j][0])];
    if (rec && rec.t) { entry = rec; break; }
  }
  if (!entry) return null;
  const label = mf.label || FT_HE_LABEL;
  const text = h("div", { class: "ft-he-text ft-text" });
  const notesHost = h("div", { class: "ft-he-notes-host" });
  const prefKey = "chavruta-nikud-v1";
  const readPref = () => { try { return localStorage.getItem(prefKey) === "1"; } catch (e) { return false; } };
  const writePref = v => { try { localStorage.setItem(prefKey, v ? "1" : "0"); } catch (e) {} };
  let nikudEntry = null;
  const nikudName = (mf.nikud && mf.nikud.he)
    ? mf.nikud.he.replace("{vol}", String(vol).padStart(2, "0"))
    : name + "-nikud";
  const nikudVols = mf.nikud && Array.isArray(mf.nikud.vols) ? mf.nikud.vols : null;
  if (!nikudVols || nikudVols.includes(vol)) {
    try {
      const nk = await loadChunk(nikudName);
      if (nk) {
        for (const j of leaves) {
          const rec = nk[String(t.n[j][0])];
          if (rec && rec.t) { nikudEntry = rec; break; }
        }
      }
    } catch (e) { /* שכבת ניקוד אופציונלית */ }
  }
  const paint = useNikud => {
    const rec = (useNikud && nikudEntry)
      ? { t: ftCleanOcrHtml(ftRestoreMarkup(entry.t, nikudEntry.t)), n: ftAlignNotes(entry.n, nikudEntry.n), k: nikudEntry.k || entry.k }
      : { ...entry, t: ftCleanOcrHtml(entry.t) };
    const pre = "ft-he-" + rec.k;
    text.replaceChildren();
    text.append(ftSafe(ftBlocks(rec.t), pre));
    notesHost.replaceChildren();
    if (rec.n && rec.n.length) {
      const ol = h("div", { class: "ft-notes-l" });
      rec.n.forEach((n, i) => {
        const num = ftNoteNum(n, i);
        const it = h("div", { class: "ft-note", id: pre + "-n-" + num, tabindex: "-1" });
        it.append(ftSafe(n, ""));
        ol.append(it);
      });
      notesHost.append(h("details", { class: "ft-notes" }, h("summary", null, "הערות (" + rec.n.length + ")"), ol));
    }
  };
  paint(false);
  const body = h("div", { class: "ft-related-body ft-he-body" },
    h("p", { class: "ft-related-note" }, "תרגום מאתר מפתח (mafteiach.app). אינו מוגה, ואינו הנוסח המקורי."),
    text, notesHost);
  const wrap = h("details", { class: "ft-related ft-he-layer" }, h("summary", null, label), body);
  wrap.addEventListener("click", e => {
    const a = e.target.closest("a.ft-ref, a.ft-back"); if (!a) return;
    e.preventDefault();
    const el = document.getElementById(a.dataset.note); if (!el) return;
    const det = el.closest("details"); if (det) det.open = true;
    wrap.open = true;
    el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true });
  });
  if (nikudEntry) {
    const buttons = [];
    const note = h("p", { class: "ft-related-note ft-nikud-note" }, "ניקוד אוטומטי מאת Dicta (שירות חינמי). ייתכנו טעויות.");
    const labelBtn = (btn, on) => {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.replaceChildren(
        h("span", { class: "ft-nikud-long" }, on ? "הסתר ניקוד" : "הצג ניקוד"),
        h("span", { class: "ft-nikud-short" }, "ניקוד")
      );
    };
    const apply = (on, scroll) => {
      writePref(on);
      for (const b of buttons) labelBtn(b, on);
      note.hidden = !on;
      paint(on);
      if (on) wrap.open = true;
      if (on && scroll) {
        try { wrap.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) { wrap.scrollIntoView(true); }
      }
    };
    const makeBtn = () => {
      const btn = h("button", { type: "button", class: "btn sm ft-nikud-toggle", "aria-pressed": "false", title: "הצג או הסתר ניקוד בתרגום ללשון הקודש" });
      labelBtn(btn, false);
      btn.addEventListener("click", () => apply(btn.getAttribute("aria-pressed") !== "true", true));
      buttons.push(btn);
      return btn;
    };
    body.prepend(h("div", { class: "ft-nikud-bar" }, note));
    if (toolsHost) toolsHost.append(makeBtn());
    const topTools = document.querySelector("#top .tools");
    if (topTools) topTools.prepend(makeBtn());
    const topBar = document.getElementById("top");
    if (topBar) {
      const float = h("div", { class: "ft-nikud-float no-print" }, makeBtn());
      topBar.after(float);
    }
    if (!buttons.length) body.prepend(h("div", { class: "ft-nikud-bar" }, makeBtn()));
    if (readPref()) apply(true, false);
    else note.hidden = true;
  }
  if (entry.src) {
    body.append(h("p", { class: "muted" }, h("a", { href: entry.src, target: "_blank", rel: "noopener" }, "המקור במפתח", typeof icon === "function" ? icon("i-ext") : " ↗")));
  }
  return wrap;
}


/** ספרי קבלה שכבר ארוזים בטיפוגרפיה — קישור לעמוד הטקסט במקום לעץ. */
const FT_KAB_SLUG = {
  zohar: "zohar", tz: "tikkunei-zohar", zh: "zohar-chadash",
  ec: "etz-chaim", pec: "pri-etz-chaim", pardes: "pardes-rimonim",
  mm: "mikdash-melekh", ramaz: "ramaz-on-zohar", shelah: "shenei-luchot-haberit",
  shaar_hakavanot: "shaar-hakavanot", shaar_hapesukim: "shaar-hapesukim",
  shaar_hagilgulim: "shaar-hagilgulim", shaar_maamarei_rashbi: "shaar-maamarei-rashbi",
  shaar_maamarei_razal: "shaar-maamarei-razal", shaar_ruach_hakodesh: "shaar-ruach-hakodesh",
  yetzirah: "sefer-yetzirah", bahir: "sefer-habahir", reshit_chochmah: "reshit-chochmah",
  shaarei_kedusha: "shaarei-kedusha", tomer_devorah: "tomer-devorah", or_neerav: "or-neerav"
};

function ftKabSlug(work) { return FT_KAB_SLUG[work] || ""; }

function ftKabRoot(slug) {
  const s = typeof FT === "object" && FT.idx && Array.isArray(FT.idx.series) ? FT.idx.series.find(x => x.slug === slug) : null;
  return s && s.root ? s.root : 0;
}

/** מזהה עמוד טיפוגרפיה רק כשהסכימה של ku תואמת את אריזת הסדרה. אחרת null — ייפתח שורש הסדרה. */
function ftKabPageId(work, ku) {
  const slug = ftKabSlug(work);
  const root = slug ? ftKabRoot(slug) : 0;
  if (!root || !ku) return null;
  const parts = String(ku).split(":");
  const leaf = (vol, n) => (n >= 1 && n <= 2000) ? root + vol * 10000 + 1000 + n : null;
  if ((work === "tz" || work === "bahir" || work === "shaar_hagilgulim") && parts.length === 2) {
    const m = /^(\d+)([ab])?$/.exec(parts[1]);
    return m ? leaf(1, Number(m[1])) : null;
  }
  if ((work === "ec" || work === "pardes") && parts.length === 3 && /^\d+$/.test(parts[1]) && /^\d+$/.test(parts[2])) {
    return leaf(Number(parts[1]), Number(parts[2]));
  }
  if (work === "yetzirah" && parts.length >= 2 && /^\d+$/.test(parts[1])) {
    return leaf(1, Number(parts[1]));
  }
  return null;
}

function ftKabTarget(r) {
  const slug = ftKabSlug(r.work);
  if (!slug) return { href: r.work ? mkHash(["tree", "k", "w", r.work]) : mkHash(["tree", "k"]), packed: false, page: false };
  const id = ftKabPageId(r.work, r.ku);
  return { href: id ? mkHash(["read", slug, String(id)]) : mkHash(["read", slug]), packed: true, page: !!id };
}

/* ---- מקורות וקשרים: שלושה חלקים מתויגים (מזכיר / מוזכר ב / קשרים אפשריים) ---- */
const FT_SRC_CAP = 8;
let FT_SRC_SEQ = 0;

let CORR_LINKS = null;
function loadCorrLinks() {
  return CORR_LINKS ? Promise.resolve(CORR_LINKS) : loadChunk("corr-links").then(d => (CORR_LINKS = d || { byNid: {} })).catch(() => (CORR_LINKS = { byNid: {} }));
}

/* ---- קורלציות (השערה) ממאגר chavruta-corr: 64 רסיסים לפי crc32(uid) % 64, נטענים לפי דרישה בפתיחת הפאנל בלבד ---- */
const CORR_E5 = { index: null, shards: new Map(), idUid: null };
const CORR_E5_PREFIXES = ["cl", "nid", "pdf", "hb", "tm"];
function corrE5Load(path, name) {
  return dsLoad().then(() => new Promise((res, rej) => {
    if (D.chunks[name]) return res(D.chunks[name]);
    const s = document.createElement("script");
    const timer = setTimeout(() => { s.remove(); rej(new Error("timeout " + path)); }, 20000);
    (D.waiting[name] = D.waiting[name] || []).push(obj => { clearTimeout(timer); res(obj); });
    s.src = dsBase("corr") + path; s.async = true;
    s.onerror = () => { clearTimeout(timer); s.remove(); rej(new Error("load " + path)); };
    document.head.append(s);
  }));
}
function corrE5Index() {
  if (!CORR_E5.index) CORR_E5.index = corrE5Load("data/corr/index.js", "corr/index").catch(e => { CORR_E5.index = null; throw e; });
  return CORR_E5.index;
}
function corrE5Shard(n) {
  const nn = String(n).padStart(2, "0");
  if (!CORR_E5.shards.has(nn)) CORR_E5.shards.set(nn, corrE5Load("data/corr/" + nn + ".js", "corr/" + nn).catch(e => { CORR_E5.shards.delete(nn); throw e; }));
  return CORR_E5.shards.get(nn);
}
/** uid של יחידה לפי המזהה המספרי שלה בקורא (הקידומת cl/nid/pdf/hb/tm אינה ידועה מראש) */
async function corrE5UidFor(id) {
  const ix = await corrE5Index();
  const R = window.ChavrutaRefs;
  const shards = ix && ix.shards > 0 ? ix.shards : 64;
  const crc = k => (R && R.crc32 ? R.crc32(k) : corrE5Crc(k));
  for (const pre of CORR_E5_PREFIXES) {
    const uid = pre + ":" + id;
    const sh = await corrE5Shard(crc(uid) % shards);
    if (sh && sh.byUid && sh.byUid[uid]) return { uid, list: sh.byUid[uid], ix };
  }
  return null;
}
const CORR_E5_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function corrE5Crc(str) {
  const b = new TextEncoder().encode(String(str)); let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = CORR_E5_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/** פריטי קורלציה ליחידה: [{label, target, meta, score}] או [] אם אין / המאגר לא זמין */
async function corrE5Items(ids) {
  const R = window.ChavrutaRefs; if (!R) return [];
  try {
    await ftReady();
    let hit = null;
    for (const id of ids) { hit = await corrE5UidFor(id); if (hit) break; }
    if (!hit) return [];
    const books = Array.isArray(hit.ix.books) ? hit.ix.books : [], out = [], seen = new Set(ids.map(String));
    for (const e of hit.list) {
      if (!Array.isArray(e) || typeof e[0] !== "string") continue;
      const nid = e[0].split(":").slice(1).join(":");
      if (!/^\d+$/.test(nid) || seen.has(nid)) continue; seen.add(nid);
      const slug = FT.ids && FT.ids.get(+nid);
      const book = books[e[3]] || (slug && ftSeries(slug) ? ftSeries(slug).title : "");
      const score = typeof e[4] === "number" ? e[4] : null;
      const it = R.normalizeItem({ label: book || "יחידה מקבילה", target: slug ? { series: slug, id: nid } : null, kind: "corr", meta: ["קורלציה", score != null ? "דמיון " + Math.round(score * 100) + "%" : ""].filter(Boolean).join(" · ") });
      if (it) out.push(it);
    }
    return out;
  } catch (e) { return []; }
}

let CITE_BACKLINKS = null;
function loadCiteBacklinks() {
  return CITE_BACKLINKS ? Promise.resolve(CITE_BACKLINKS) : loadChunk("cite-backlinks").then(d => (CITE_BACKLINKS = d || { byKey: {} })).catch(() => (CITE_BACKLINKS = { byKey: {} }));
}

/* ---- שכבת ההפניות האמיתית (docs/references/README.md): refs/index, refs/<slug>/<chunk>, refs-in/NN. הכול נטען בפתיחת הפאנל בלבד ונשמר במטמון. ---- */
const FT_REFS_MAX_SHARDS = 6;
let FT_REFS_INDEX = null;
function loadRefsIndex() {
  if (!FT_REFS_INDEX) FT_REFS_INDEX = Promise.resolve(window.ChavrutaRefs ? loadChunk("refs/index").then(d => window.ChavrutaRefs.normalizeIndex(d)) : null).catch(() => null);
  return FT_REFS_INDEX;
}

/** הפניות יוצאות (ליחידות/עמודים המוצגים) והפניות חוזרות. כל כשל — החלק פשוט ריק. לא זורק. */
async function ftLoadRefsLayer(t, pageNids, targetNid, docNid) {
  const R = window.ChavrutaRefs, res = { out: [], in: [] };
  try {
    const idx = R && await loadRefsIndex();
    if (!idx) return res;
    const have = idx.chunks[t.slug] || new Set(), nids = new Set(pageNids);
    const need = new Set();
    for (const nid of pageNids) { const i = t.byId.get(nid); const c = i == null ? -1 : t.n[i][2]; if (Number.isInteger(c) && c >= 0 && have.has(R.chunkName(c))) need.add(R.chunkName(c)); }
    const rows = [];
    await Promise.all([...need].map(c => loadChunk("refs/" + t.slug + "/" + c).then(d => { for (const r of R.parseChunk(d, idx)) rows.push(r); }).catch(() => null)));
    rows.sort((a, b) => a.srcNid - b.srcNid);
    const mine = rows.filter(r => nids.has(r.srcNid));
    // יעדים קנוניים פנימיים (תנ״ך, בבלי, ירושלמי, משנה, רמב״ם) → ספריית קורא חת״ת לפי data/data-sources.json "canon"
    const ds = await dsLoad().catch(() => null);
    res.out = R.outgoingItems(mine, null, (ds && ds.canon) || DS_FALLBACK.canon);
    for (const it of res.out) {
      if (it.target || it.url || it.href) continue;
      const w = (it.key || "").split(":")[0];
      if (FT_KAB_SLUG[w]) { const d = ftKabTarget({ work: w, ku: it.key }); if (d.packed) it.href = d.href; }
    }
    // הפניות חוזרות: מפתחות לפי סדר חשיבות, ולכל היותר FT_REFS_MAX_SHARDS רסיסים (~250KB כל אחד)
    const tr = mine.find(r => r.srcNid === targetNid);
    const keys = R.backlinkKeys(t.slug, { targetNid, targetUnit: tr ? tr.srcUnit : -1, docNid, units: [...new Set(mine.map(r => r.srcUnit))], pageNids });
    const plan = R.shardPlan(keys, idx.shards, FT_REFS_MAX_SHARDS);
    const entries = [];
    await Promise.all(plan.map(p => loadChunk("refs-in/" + String(p.shard).padStart(2, "0")).then(d => { for (const k of p.keys) for (const e of (d && d.byKey && d.byKey[k]) || []) entries.push(e); }).catch(() => null)));
    entries.sort((a, b) => (b[4] || 0) - (a[4] || 0));
    res.in = R.incomingItems(entries, idx, slug => ftSeries(slug)?.title || "");
  } catch (_) { /* החלקים נשארים ריקים */ }
  return res;
}

/** כותרת היחידה המפנה (לפי ה־toc של הספר) — רק אם ה־toc כבר טעון או קטן (עד ~4,000 צמתים). */
async function ftHeadingOf(slug, nid, mayLoad) {
  const s = ftSeries(slug);
  if (!s || !FT.tocs) return "";
  if (!FT.tocs.has(slug) && !(mayLoad && s.nodes <= 4000)) return "";
  const t = await ftToc(slug), i = t.byId.get(nid);
  if (i == null) return "";
  const own = t.n[i][1] || "", doc = t.n[ftDocOf(t, i)][1] || "";
  const name = doc && doc !== s.title ? doc : own !== s.title ? own : "";
  return name ? trunc(name, 70) : "";
}
function ftEnrichHeadings(ul, mayLoad) {
  let budget = FT_SRC_CAP;
  for (const li of ul.querySelectorAll("li[data-tslug]:not([hidden]):not([data-enriched])")) {
    if (mayLoad && budget-- <= 0) mayLoad = false;   // רק הפריטים הראשונים רשאים לטעון toc; השאר — רק אם הוא כבר במטמון
    li.dataset.enriched = "1";
    ftHeadingOf(li.dataset.tslug, +li.dataset.tnid, mayLoad).then(txt => {
      const a = li.querySelector("a");
      if (txt && a) a.after(h("small", { class: "muted ft-src-meta" }, " · " + txt));
    }).catch(() => {});
  }
}

/** קישור הפניה אל הקורא נפתח תמיד בטקסט הדיגיטלי (view=text), גם אם המשתמש היה במצב סריקה או ״יחד״. */
function ftTextHref(href) {
  const R = window.ChavrutaRefs;
  return R && R.textViewHref ? R.textViewHref(href) : href;
}

function ftRefHref(it) {
  if (it.href) return ftTextHref(it.href);
  const tg = it.target;
  if (tg && (!FT.idx || ftSeries(tg.series))) return ftTextHref(mkHash(["read", tg.series].concat(tg.id ? [tg.id] : [])));
  return "";
}

function ftRefHost(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return ""; } }

function ftRefItem(it, hyp) {
  const href = ftRefHref(it);
  const sTitle = it.target && FT.idx ? (ftSeries(it.target.series)?.title || "") : "";
  const label = it.label || sTitle || (it.target ? it.target.series : "") || ftRefHost(it.url) || "מקור";
  const noteTxt = it.note ? (it.note.includes(",") ? "הערות " : "הערה ") + it.note : "";
  const li = h("li", { class: "ft-src-item" });
  if (href && it.canon && href.startsWith("#/")) li.append(h("a", { href, "data-canon": it.canon }, label, h("span", { class: "ft-src-sr" }, " (בספריית המקורות הקנוניים)")));
  else if (href && it.canon) li.append(h("a", { href, target: "_blank", rel: "noopener", "data-canon": it.canon }, label, h("span", { class: "ft-src-sr" }, " (בספריית קורא חת״ת, נפתח בלשונית חדשה)")));
  else if (href) li.append(h("a", { href }, label));
  else if (it.url) {
    const host = ftRefHost(it.url);
    li.append(h("a", { href: it.url, target: "_blank", rel: "noopener noreferrer" }, label, h("span", { class: "ft-src-sr" }, " (אתר חיצוני" + (host ? " — " + host : "") + ", נפתח בלשונית חדשה)")), h("span", { class: "ft-src-ext", "aria-hidden": "true" }, " ↗"));
  } else li.append(h("span", null, label));
  const meta = [...new Set([sTitle && sTitle !== label ? sTitle : "", sTitle ? "" : it.type, it.meta, noteTxt].filter(Boolean))].join(" · ");
  if (meta) li.append(h("small", { class: "muted ft-src-meta" }, " · " + meta));
  if (it.conf === 1) li.append(" ", h("small", { class: "ft-src-low", title: "זיהוי ההפניה לא ודאי" }, "זיהוי לא ודאי"));
  if (it.kind === "backlink" && it.target) { li.dataset.tslug = it.target.series; li.dataset.tnid = it.target.id || ""; }
  if (hyp) {
    li.append(" ", h("span", { class: "ft-corr-tag ft-corr-tag-hyp" }, h("span", { class: "ft-src-sr" }, "קשר אפשרי, השערה: "), it.reason || "קשר אפשרי"));
    if (it.score != null) li.append(h("small", { class: "muted" }, " · ציון " + Math.round(it.score * 100) + "%"));
  }
  if (!href && !it.url) li.append(h("small", { class: "muted ft-src-meta" }, it.target ? " · אין עמוד באתר" : ""));
  return li;
}

/** חלק מתויג: כותרת + ספירה + הסבר + רשימה מוגבלת עם ״הצג עוד״ (בלי גלילה אינסופית). */
function ftRefSection(title, note, items, hyp) {
  const n = ++FT_SRC_SEQ, hid = "ft-src-h" + n, lid = "ft-src-l" + n;
  const sec = h("section", { class: "ft-src-sec" + (hyp ? " ft-src-hyp" : ""), "aria-labelledby": hid },
    h("h3", { class: "ft-corr-h", id: hid }, title, " ", h("span", { class: "ft-src-count" }, "(" + items.length.toLocaleString("he") + ")")));
  if (hyp) sec.append(h("p", { class: "ft-src-badge-row" }, h("span", { class: "ft-src-badge" }, h("span", { class: "ft-src-sr" }, "שימו לב: "), "השערה"), " ", h("span", { class: "ft-related-note" }, note)));
  else if (note) sec.append(h("p", { class: "ft-related-note" }, note));
  if (!items.length) { sec.append(h("p", { class: "muted ft-src-empty" }, "אין נתונים כרגע.")); return sec; }
  const ul = h("ul", { class: "ft-related-list", id: lid });
  items.forEach((it, i) => { const li = ftRefItem(it, hyp); if (i >= FT_SRC_CAP) { li.hidden = true; li.dataset.extra = "1"; } ul.append(li); });
  sec.append(ul);
  ftEnrichHeadings(ul, true);
  if (items.length > FT_SRC_CAP) {
    const rest = items.length - FT_SRC_CAP;
    const btn = h("button", { type: "button", class: "btn sm ft-src-more", "aria-expanded": "false", "aria-controls": lid }, "הצג עוד " + rest.toLocaleString("he"));
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      for (const li of ul.querySelectorAll("li[data-extra]")) li.hidden = !open;
      if (open) ftEnrichHeadings(ul, false);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "הצג פחות" : "הצג עוד " + rest.toLocaleString("he");
    });
    sec.append(btn);
  }
  return sec;
}

/** הפניות שבהערות הטקסט המוצג (קישורי ft-cite) → פריטי ״מזכיר״. */
function ftNoteCites(body) {
  const out = [];
  if (!body || !window.ChavrutaRefs) return out;
  for (const a of body.querySelectorAll(".ft-note a.ft-cite")) {
    const series = a.getAttribute("data-slug") || "", id = a.getAttribute("data-id") || "";
    const note = (a.closest(".ft-note")?.id || "").match(/-n-(e?\d+)$/)?.[1] || "";
    const it = window.ChavrutaRefs.normalizeItem({ label: a.textContent, target: series ? { series, id } : null, kind: "note", note: note.replace(/^e/, "") });
    if (it) out.push(it);
  }
  return out;
}

function ftRelated(t, target, opts) {
  const o = opts || {};
  const id = t.n[target][0];
  const ids = [...new Set([id].concat(o.docId ? [o.docId] : []))];
  const uid = "ft-src-body" + (++FT_SRC_SEQ);
  const box = h("details", { class: "ft-related ft-sources" }, h("summary", { id: uid + "-s" }, "מקורות וקשרים"));
  const body = h("div", { class: "ft-related-body", id: uid, role: "region", "aria-labelledby": uid + "-s" });
  box.append(body);
  // קישור הפניה ליחידה אחרת נפתח תמיד בטקסט הדיגיטלי: view=text גובר גם על מצב סריקה / ״יחד״ שנשמר
  // או שהיה פתוח. הסריקה זמינה ביחידה היעד בלחיצה על ״סריקה״ (מצב ההעדפה השמור לא משתנה).
  body.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest('a[href^="#/read/"]');
    if (!a) return;
    const href = a.getAttribute("href"), next = ftTextHref(href);
    if (next !== href) a.setAttribute("href", next);
  });
  box.addEventListener("toggle", async () => {
    if (!box.open || box.dataset.loaded) return;
    box.dataset.loaded = "1";
    body.replaceChildren(h("p", { class: "muted", role: "status" }, "טוען הפניות…"));
    const safe = p => Promise.resolve(p).catch(() => null);
    const pageNids = [...(o.body ? o.body.querySelectorAll(".ft-page[id]") : [])].map(e => +e.id.slice(3)).filter(n => n > 0);
    if (!pageNids.includes(id)) pageNids.push(id);
    const [layer, corrE5] = await Promise.all([Promise.all([safe(typeof loadKabCiters === "function" ? loadKabCiters() : null), safe(loadCorrLinks()), safe(loadCiteBacklinks()), ftLoadRefsLayer(t, pageNids, id, o.docId || 0)]).then(a => a[3] || { out: [], in: [] }), corrE5Items([...new Set(pageNids.concat(ids))])]);
    try {
      const R = window.ChavrutaRefs;
      if (!R) throw new Error("no adapter");
      // 1) מזכיר: שכבת ההפניות (refs/<slug>/<chunk>) + קישורי ft-cite בהערות המוצגות + הפניות לקבלה
      const C = typeof KAB_CITERS === "object" && KAB_CITERS || { byCiting: {}, byUrl: {} };
      const kab = [], seenK = new Set();
      for (const key of ids.flatMap(i => ["cl:" + i, "dh:" + i, String(i)])) {
        for (const r of (C.byCiting[key] || []).concat(C.byUrl[key] || [])) {
          const k = (r.ku || "") + "|" + (r.work || "") + "|" + (r.match || "");
          if (seenK.has(k)) continue; seenK.add(k);
          const dest = ftKabTarget(r);
          const it = R.normalizeItem({ label: [r.match || r.work, r.title].filter(Boolean).join(" · ") || "קבלה", kind: "kabbalah", meta: dest.packed ? (dest.page ? "" : "בספרייה") : "בעץ הקבלה" });
          if (it) { it.href = dest.href; kab.push(it); }
        }
      }
      const outs = R.rankItems(R.mergeItems(layer.out, ftNoteCites(o.body), kab));
      // 2) מוזכר ב: refs-in (u:/n:/k:) + cite-backlinks
      const back = [];
      for (const i of ids) for (const x of ((CITE_BACKLINKS && CITE_BACKLINKS.byKey && CITE_BACKLINKS.byKey[t.slug + ":" + i]) || [])) {
        const it = R.normalizeItem({ label: x.book || x.src_slug || x.slug, target: { series: x.src_slug || x.slug, id: String(x.src_id || x.nid || "") }, kind: "backlink", note: x.note_n });
        if (it) back.push(it);
      }
      const ins = R.mergeItems(layer.in, back);
      // 3) קשרים אפשריים (השערה): corr-links (אותו ד״ה)
      const hyps = [];
      const corr = (CORR_LINKS && CORR_LINKS.byNid && CORR_LINKS.byNid[String(id)]) || { same_dh: [] };
      for (const x of (corr.same_dh || [])) {
        const it = R.normalizeItem({ label: [x.heading, x.book].filter(Boolean).join(" · "), target: x.slug ? { series: x.slug, id: x.nid ? String(x.nid) : "" } : null, kind: "dh", reason: "אותו ד״ה", meta: [x.rebbe, x.year].filter(Boolean).join(" · ") });
        if (it) hyps.push(it);
      }
      const rel = R.mergeItems(hyps, corrE5 || []);
      const parts = [];
      if (!outs.length && !ins.length && !rel.length) {
        parts.push(h("p", { class: "muted" }, "לא נמצאו הפניות או מאמרים מקבילים ליחידה הזו בנתונים שיש בידינו."));
      } else {
        parts.push(
          ftRefSection("מקורות שהיחידה מזכירה", "הפניות מההערות ומגוף הטקסט של היחידה. מקור שיש בספרייה מקושר אליה; תנ״ך, ש״ס ועוד — לספריא; אחרת טקסט בלבד. ״זיהוי לא ודאי״ — הפענוח האוטומטי עמום.", outs),
          ftRefSection("מאמרים שמפנים לכאן", "הפניות בהערות של יחידות אחרות אל היחידה הזו, גם אם אין כאן הערות משלה.", ins),
          ftRefSection("קורלציות וקשרים אפשריים", "קורלציות שהמחשב הציע לפי דמיון תוכן (השערה), וקשרים לפי התאמת כותרת או נושא — לא הפניה מפורשת. ייתכנו טעויות.", rel, true));
      }
      parts.push(h("p", { class: "ft-related-note ft-src-foot" }, "הפניות לקבלה בעץ: ", h("a", { href: mkHash(["tree", "k"]) }, "עץ הקבלה"), "."));
      body.replaceChildren(...parts);
    } catch (e) {
      body.replaceChildren(h("p", { class: "muted" }, "לא ניתן להציג את ההפניות כרגע."));
    }
  });
  return box;
}


function ftPlainOcr(s) {
  return String(s || "").replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").replace(/[ \t]+/g, " ").trim();
}

function ftStripNiqqud(s) {
  return String(s || "").replace(/[\u0591-\u05C7]/g, "");
}

function ftIsGarbageLine(line) {
  if (/<(?:sup|h[1-6])\b/i.test(line)) return false;
  const text = ftPlainOcr(line);
  if (!text) return true;
  const bare = ftStripNiqqud(text).replace(/[\"״'"׳]/g, "");
  if (/^(?:\*\s*){1,6}$/.test(text) || /\*\s+\*\s+\*/.test(text)) return false;
  if (/^[\u05D0-\u05EA]{1,3}[).:]$/.test(bare.trim()) || /^[\u05D0-\u05EA]{1,3}\.\s*.+/.test(bare)) return false;
  if (/^[\u05D0-\u05EA]$/.test(bare.trim())) return false;
  if (/^ב[\s]*[הד][\s]*\.?$/.test(bare.trim())) return false;
  if (/^פרשת\s/.test(bare)) return false;
  if (/^[\u05D0-\u05EA]{2,12}$/.test(bare.trim())) return false;
  const heb = (bare.match(/[\u05D0-\u05EA]/g) || []).length;
  const w3 = (bare.match(/[\u05D0-\u05EA]{3,}/g) || []).length;
  const w2 = (bare.match(/[\u05D0-\u05EA]{2,}/g) || []).length;
  const n = bare.length;
  const punct = (bare.match(/[.\-–,;:!?\[\]()%*|/=_*]/g) || []).length;
  if (w3 >= 3) return false;
  if (w3 >= 2 && n && heb / n >= 0.45) return false;
  if (w3 >= 1 && n && heb / n >= 0.55 && n >= 8) return false;
  if (w3 === 0 && w2 <= 2) return true;
  if (n && heb / n < 0.4 && w3 <= 1) return true;
  if (n && punct / n > 0.5 && w3 <= 2) return true;
  return false;
}

function ftCleanOcrHtml(html) {
  if (!html) return html || "";
  const s = String(html).replace(/<br\s*\/?>/gi, "\n");
  const parts = s.split(/(<(?:h[1-6])[\s\S]*?<\/(?:h[1-6])>|<p\b[\s\S]*?<\/p>)/i);
  const out = [];
  for (const part of parts) {
    if (!part) continue;
    const t = part.trim();
    if (/^<h[1-6]\b/i.test(t)) { out.push(part); continue; }
    if (/^<p\b/i.test(t)) { if (!ftIsGarbageLine(part)) out.push(part); continue; }
    for (const ln of part.split("\n")) {
      if (!ln.trim()) { out.push(ln); continue; }
      if (!ftIsGarbageLine(ln)) out.push(ln);
    }
  }
  return out.join("\n").replace(/^\s+|\s+$/g, "");
}

function ftPageIsGarbage(html) {
  const text = ftStripNiqqud(ftPlainOcr(ftCleanOcrHtml(html)));
  if (!text) return true;
  const w3 = (text.match(/[\u05D0-\u05EA]{3,}/g) || []).length;
  const heb = (text.match(/[\u05D0-\u05EA]/g) || []).length;
  const n = text.length;
  if (w3 <= 3 && n < 120) return true;
  if (w3 <= 5 && n < 80) return true;
  if (heb / n < 0.28 && w3 < 15) return true;
  return false;
}


/* ---- שכבת ניקוד חיצונית (כתיב מקורי שמור · chavruta-nikud sidecars) ---- */
const FT_NIKUD_BASE = "https://dudidd-wq.github.io/chavruta-nikud/";
const ftNikudBase = () => dsLoad().then(() => (DS.cfg && DS.cfg.nikud ? dsBase("nikud") : FT_NIKUD_BASE), () => FT_NIKUD_BASE);
const FT_NIKUD_PREF_KEY = "chavruta-reader-nikud-v1";
const FT_NIKUD_CACHE = { manifestPromise: null, manifest: null, chunks: new Map() };

function ftNikudManifest() {
  if (FT_NIKUD_CACHE.manifest) return Promise.resolve(FT_NIKUD_CACHE.manifest);
  if (!FT_NIKUD_CACHE.manifestPromise) {
    FT_NIKUD_CACHE.manifestPromise = ftNikudBase().then(base => fetch(base + "manifest.json", { cache: "no-cache" }))
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (j && j.series) FT_NIKUD_CACHE.manifest = j; return FT_NIKUD_CACHE.manifest; })
      .catch(() => null);
  }
  return FT_NIKUD_CACHE.manifestPromise;
}

async function ftNikudChunk(slug, chunkNum) {
  const cname = "c" + String(chunkNum).padStart(3, "0");
  const key = slug + "/" + cname;
  if (FT_NIKUD_CACHE.chunks.has(key)) return FT_NIKUD_CACHE.chunks.get(key);
  const p = ftNikudBase().then(base => fetch(base + "data/" + slug + "/" + cname + ".json.gz"))
    .then(async r => {
      if (!r.ok) return null;
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b && typeof DecompressionStream === "function") {
        const ds = new DecompressionStream("gzip");
        const stream = new Blob([buf]).stream().pipeThrough(ds);
        return await new Response(stream).json();
      }
      return JSON.parse(new TextDecoder("utf-8").decode(buf));
    })
    .catch(() => null);
  FT_NIKUD_CACHE.chunks.set(key, p);
  return p;
}

function ftApplyNikudMarks(rawHtml, marksStr) {
  if (!rawHtml || !marksStr) return rawHtml || "";
  const marks = marksStr.split("|");
  let mi = 0;
  const parts = String(rawHtml).split(/(<[^>]+>|&[A-Za-z0-9#]+;)/);
  const out = [];
  for (let pi = 0; pi < parts.length; pi++) {
    const seg = parts[pi];
    if (!seg) continue;
    if ((seg[0] === "<" && seg[seg.length - 1] === ">") || (seg[0] === "&" && seg[seg.length - 1] === ";")) {
      out.push(seg);
      continue;
    }
    let buf = "";
    for (let i = 0; i < seg.length; ) {
      const code = seg.charCodeAt(i);
      if (code >= 0x05D0 && code <= 0x05EA) {
        let j = i + 1;
        while (j < seg.length) {
          const mc = seg.charCodeAt(j);
          if (mc >= 0x0591 && mc <= 0x05C7) j++;
          else break;
        }
        const mStr = mi < marks.length ? marks[mi] : "";
        mi++;
        if (j > i + 1) {
          buf += seg.slice(i, j);
        } else {
          buf += seg[i];
          if (mStr) buf += mStr;
        }
        i = j;
      } else {
        buf += seg[i];
        i++;
      }
    }
    out.push(buf);
  }
  return out.join("");
}

/* ---- הערות שוליים שנשמרו כמספרים רגילים בגוף הטקסט (תורת מנחם, אגרות קודש, שו"ת תורת שלום) ----
   בחלק מהסדרות סימני ההערות נשמרו כספרות רגילות צמודות למילה ("להספד\"1."), ובלוק ההערות נשמר כרשומה אחת בלי מזהים —
   ולכן המספרים הוצגו בגודל מלא ולא הפנו לשום מקום. כאן, בזמן התצוגה בלבד (הנתונים לא משתנים):
   1) בלוק ההערות מפוצל להערות נפרדות לפי "N)" או "N " בתחילת פסקה, רק כשהמספור רצוף;
   2) ספרה בגוף שהיא ההמשך המדויק של רצף ההפניות מוחלפת ב-<sup data-n="N">N</sup> ומקושרת כרגיל. */
const FT_PN_MARK = /^\s*\*?(\d{1,3})(?:\s*\)|\s+(?=\S))/;
const FT_PN_HEB = /[\u05D0-\u05EA]/, FT_PN_QUOTES = "\"'\u05F3\u05F4)]";
function ftSplitBlobNotes(notes) {
  const chunks = [];
  for (const n of notes) {
    const html = String((Array.isArray(n) ? n[2] : n) || "");
    for (const c of html.split(/<\/?p\b[^>]*>|<br\s*\/?>|\n/i)) if (c.trim()) chunks.push(c.trim());
  }
  const lead = [], out = [];
  for (const c of chunks) {
    const plain = c.replace(/<[^>]+>/g, "");
    const m = FT_PN_MARK.exec(plain);
    if (m) {
      // מסירים את הסימן עצמו מתחילת ה-HTML (הסימן מוצג בנפרד כ-"N)")
      const hm = /^(\s*(?:<[^>]+>\s*)*)\*?(\d{1,3})((?:\s*(?:<[^>]+>\s*)*)(?:\)|\s))/i.exec(c);
      const body = hm && hm[2] === m[1] ? c.slice(hm[0].length) : c;
      out.push({ mark: m[1], html: body.trim() });
    } else if (out.length) out[out.length - 1].html += "\n" + c;
    else lead.push(c);
  }
  if (!out.length) return null;
  for (let i = 1; i < out.length; i++) if (+out[i].mark !== +out[i - 1].mark + 1) return null;   // מספור לא רצוף — לא נוגעים
  return { lead, notes: out };
}
function ftLinkPlainRefs(html, marks) {
  const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
  const nodes = [];
  // תחילת בלוק (פסקה/כותרת/שורה חדשה) — מספר שפותח בלוק, כמו מספר עמוד בכותרת, אינו צמוד למילה שלפניו
  const BLOCK = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|SECTION|ARTICLE|TABLE|TR|TD|TH|PRE|DL|DT|DD)$/;
  const startsBlock = tn => {
    let nd = tn;
    while (nd && nd !== doc.body) {
      let ps = nd.previousSibling;
      while (ps && ((ps.nodeType === 3 && !ps.nodeValue.trim()) || (ps.nodeType === 1 && ps.tagName === "BR"))) ps = ps.previousSibling;
      if (ps) return false;
      nd = nd.parentNode;
      if (nd && nd.nodeType === 1 && BLOCK.test(nd.tagName)) return true;
    }
    return true;
  };
  const walk = nd => { for (const c of nd.childNodes) { if (c.nodeType === 3) nodes.push(c); else if (c.nodeType === 1 && !/^(SCRIPT|STYLE)$/.test(c.tagName)) walk(c); } };
  walk(doc.body);
  const esc = x => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const first = +marks[0], last = +marks[marks.length - 1];
  let prev = "", prevSig = "", expect = first, linked = 0;
  for (const tn of nodes) {
    if (startsBlock(tn)) { prev = ""; prevSig = ""; }
    const s = tn.nodeValue; let i = 0, buf = "", changed = false; const frag = [];
    while (i < s.length) {
      const ch = s[i];
      if (/\d/.test(ch)) {
        let j = i; while (j < s.length && /\d/.test(s[j])) j++;
        const run = s.slice(i, j), after = j < s.length ? s[j] : "";
        const attached = prev !== "" && !/\s/.test(prev);
        const boundary = after === "" || /[\s.,:;!?\])(\u05BE\u05C3"'\u05F3\u05F4\u2013\u2014-]/.test(after);
        const prevOk = FT_PN_HEB.test(prev) || FT_PN_QUOTES.includes(prev) || ((prev === "." || prev === "," || prev === ":") && FT_PN_HEB.test(prevSig));
        let hit = null;
        if (attached && boundary && prevOk && expect <= last) {
          if (+run === expect) hit = run;
        }
        if (hit) {
          buf += '<sup data-n="' + hit + '">' + hit + "</sup>" + run.slice(hit.length);
          changed = true; linked++; expect = +hit + 1;
        } else buf += esc(run);
        prev = run[run.length - 1]; prevSig = prev; i = j; continue;
      }
      buf += esc(ch);
      if (!/\s/.test(ch) && !ftIsNiqqudChar(ch)) { prev = ch; prevSig = ch; }   // סימני ניקוד (Dicta) לא מנתקים את הספרה מהאות שלפניה
      if (ch === "\n") { prev = ""; prevSig = ""; }
      i++;
    }
    if (changed) { const span = doc.createElement("span"); span.innerHTML = buf; tn.replaceWith(...span.childNodes); }
  }
  return { html: doc.body.innerHTML, linked };
}
const FT_PN_CACHE = new WeakMap();
/** מחזיר { html, notes } מוכנים לתצוגה; אם העמוד לא מתאים — המקור כמו שהוא */
function ftPlainNotes(row, html) {
  const notes = (row && row[2]) || [];
  const orig = { html, notes };
  if (!row || !notes.length || /<sup\b/i.test(html || "")) return orig;
  if (notes.some(n => Array.isArray(n) && n[0])) return orig;   // הערות עם מזהים — המבנה הרגיל
  const ck = FT_PN_CACHE.get(row); if (ck && ck.html0 === html) return ck;
  let res = orig;
  try {
    const sp = ftSplitBlobNotes(notes);
    if (sp) {
      const marks = sp.notes.map(x => x.mark);
      const lk = ftLinkPlainRefs(html, marks);
      if (lk.linked) {
        const nn = sp.lead.map(x => ["", "", x]);
        for (const x of sp.notes) nn.push([x.mark, x.mark, x.html]);
        res = { html: lk.html, notes: nn, html0: html };
      }
    }
  } catch (e) { res = orig; }
  FT_PN_CACHE.set(row, res);
  return res;
}
/** שתי הפניות סמוכות (<sup>12</sup><sup>13</sup>) נראו כמספר אחד (1213) — מפרידים ביניהן בפסיק עילי */
function ftSeparateSups(root) {
  for (const s of root.querySelectorAll("sup")) {
    const nx = s.nextSibling;
    if (nx && nx.nodeType === 1 && nx.tagName === "SUP") {
      const sep = document.createElement("span"); sep.className = "ft-ref-sep"; sep.setAttribute("aria-hidden", "true"); sep.textContent = ",";
      s.after(sep);
    }
  }
  return root;
}
function ftPage(t, j, row, marker) {
  const id = t.n[j][0], sec = h("section", { class: "ft-page", id: "ft-" + id, "aria-label": t.n[j][1] || "עמוד" });
  if (marker) sec.append(h("a", { class: "ft-pgmark", href: mkHash(["read", t.slug, String(id)]), title: "קישור לעמוד הזה" }, t.n[j][1]));
  if (!row) { sec.append(h("p", { class: "muted" }, "הטקסט של העמוד הזה אינו זמין.")); return sec; }
  const pn = ftPlainNotes(row, ftCleanOcrHtml(row[1] || ""));
  const html = pn.html;
  if (ftPageIsGarbage(row[1] || "")) sec.classList.add("ft-page-empty");
  const pre = "ft" + id, text = h("div", { class: "ft-text" }); text.append(ftSafe(ftBlocks(html), pre)); sec.append(text);
  const notes = pn.notes;
  if (notes.length) {
    const ol = h("div", { class: "ft-notes-l" });
    for (const [n, mark, html] of notes) {
      const it = h("div", { class: "ft-note", id: n ? pre + "-n-" + n : null, tabindex: n ? "-1" : null }, mark ? h("b", { class: "ft-note-m" }, mark + ") ") : null);
      it.append(ftSafe(html, "")); if (n) it.append(" ", h("a", { class: "ft-back", href: "#", "data-note": pre + "-r-" + n }, "↩"));
      ol.append(it);
    }
    sec.append(h("details", { class: "ft-notes", open: "" }, h("summary", null, "הערות ומראי מקומות (" + notes.filter(x => x[0]).length + ")"), ol));
  }
  return sec;
}

/* ---- חיפוש: כותרות בכל ספרי הספרייה (נטען רק כשמחפשים) ---- */
async function ftSearchHeadings(qs, max = 60) {
  await ftReady(); if (!FT.idx) return [];
  const f = norm(qs).trim(); if (!f) return [];
  const words = f.split(/\s+/), out = [];
  for (const s of FT.idx.series) {
    let t; try { t = await ftToc(s.slug); } catch (e) { continue; }
    for (let j = 1; j < t.n.length && out.length < max; j++) {
      if (ftIsLeaf(t, j) && t.parent[j] >= 0 && ftHasLeafKids(t, t.parent[j]) && ftKids(t, t.parent[j]).length > 1) continue;   // עמודים בתוך מאמר: רק כותרת המאמר
      const x = norm(t.n[j][1]); if (words.every(w => x.includes(w))) out.push({ s, t, j });
    }
    if (out.length >= max) break;
  }
  return out;
}
async function ftSearchSection(qs, resBox, ctx) {
  const hits = await ftSearchHeadings(qs); if (!ctx.alive() || !hits.length) return 0;
  resBox.append(h("section", { class: "res-grp", id: "res-library" }, h("h2", null, "בספרייה (טקסט מלא)", h("small", null, hits.length >= 60 ? "60+" : hits.length)),
    h("p", { class: "muted" }, "מאמרים, פרקים ושיחות שהמילים מופיעות בכותרת שלהם, לקריאה מלאה באתר."),
    h("div", null, ...hits.map(({ s, t, j }) => h("a", { class: "res-it", href: ftTextHref(mkHash(["read", t.slug, String(t.n[j][0])])) },
      h("div", { class: "t" }, t.n[j][1]), h("div", { class: "m" }, h("span", null, s.rebbe), h("span", null, [s.title, ...ftPath(t, j).slice(1, -1).map(x => t.n[x][1])].join(" › "))))))));
  return hits.length;
}

/* ---- קישור "קריאה בספר" ליד מקור (עץ הידע, מפות, חלון המקור) ---- */
function ftReadLink(urlOrUid, label = "קריאה בספר", q) {
  const href = ftHashFor(urlOrUid, q); if (!href) return null;
  return h("a", { class: "ft-readlink", href, title: "קריאת הטקסט המלא באתר" }, icon("n-read"), label);
}
setTimeout(() => { ftReady(); }, 2500);

/* חברותא · ייצוא PDF בצד הלקוח (הדפסה לדפדפן): פרק, ביאור, הספר כולו, כרטיס פריט, רשימת מקורות או תוצאות חיפוש.
   מסמן את <body> ב־data-print; print.css מציג רק את מה שנבחר. בלי שרת ובלי רשת. */
(function () {
  const B = document.body, PH = () => document.getElementById("pagehead");
  let saved = null, area = null, cancelled = false;
  const escq = s => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
  const short = x => x.length > 64 ? x.slice(0, 62).replace(/\s+\S*$/, "") + "…" : x;
  function today() {
    const d = new Date(); let hb = "", g = "";
    try { const m = {}; new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" }).formatToParts(d).forEach(x => m[x.type] = x.value); hb = gem(parseInt(m.day, 10)) + " " + m.month + " " + gem(parseInt(m.year, 10) % 1000); } catch (e) {}
    try { g = d.toLocaleDateString("he-IL"); } catch (e) { g = d.toISOString().slice(0, 10); }
    return hb ? hb + " · " + g : g;
  }
  function begin(mode, headerText, title) {
    restore();
    saved = { title: document.title, page: PH()?.textContent || "" };
    B.setAttribute("data-print", mode);
    if (PH()) PH().textContent = `@page { @top-right { content: "${escq(short(headerText))}"; font: 9pt "Assistant", "Liberation Sans", Arial, sans-serif; color: #555; } }`;
    document.title = title || headerText;
  }
  function restore() {
    document.querySelector(".book-progress")?.remove();
    if (!saved) return;
    B.removeAttribute("data-print");
    document.querySelectorAll(".print-target").forEach(s => s.classList.remove("print-target"));
    area?.remove(); area = null;
    document.title = saved.title; if (PH()) PH().textContent = saved.page; saved = null;
    document.querySelectorAll(".phead").forEach(e => e.remove());
  }
  function pheadFor(unit, part, meta, parsha = S.par || S.home, contextLabel = "") {
    return h("div", { class: "phead", "aria-hidden": "true" }, h("div", { class: "ph-top" }, h("span", null, contextLabel || (parsha ? "חברותא · פרשת " + parsha : "חברותא")), h("span", null, "הופק מהאתר " + today())), h("p", { class: "ph-unit" }, unit), part ? h("p", { class: "ph-part" }, part) : null, meta ? h("div", { class: "ph-meta" }, meta) : null);
  }
  function doPrint() { setTimeout(() => window.print(), 80); }
  function toBody(el) { area = h("div", { id: "print-area" }, el); document.body.append(area); }

  function printDoc(d, part) {
    const art = document.querySelector("article.biur"); if (!art) return;
    const sec = part && part !== "all" ? art.querySelector(`section.part[data-part="${CSS.escape(part)}"]`) : null;
    const title = sec ? (sec.querySelector("h2")?.textContent || "") : "";
    begin(sec ? "part:" + part : "all", d.title + (sec ? " — " + title : ""), d.title + (sec ? " — " + title.slice(0, 60) : ""));
    if (sec) sec.classList.add("print-target");
    const meta = [d.state ? "מצב: " + d.state : "", docWhere(d)].filter(Boolean).join(" · ");
    document.querySelector(".col")?.prepend(pheadFor(d.title, sec ? title : "כל הביאור", meta, d.p || S.home, docContext(d).print));
    doPrint();
  }
  function printCard(nid) {
    const n = getNode(nid); if (!n) return;
    begin("card", nodeTitle(n, 60), nodeTitle(n, 60));
    toBody(h("div", null, pheadFor(nodeTitle(n, 120), "כרטיס פריט", n.rb, n.p || S.home, docContext(n).print), itemCard(nid, { mode: "print" })));
    loadLinks().then(() => setTimeout(() => window.print(), 250));
  }
  function printItems(nodes, title) {
    begin("results", "מקורות", "מקורות — " + title);
    const list = h("div");
    for (const n of nodes) list.append(h("div", { class: "res-it" }, h("div", { class: "t" }, nodeTitle(n, 150)), h("div", { class: "m" }, n.rb, n.gn, "אמירה: " + (n.ys || "—"), "כתיבה: " + (n.yw || "—"), "פרסום: " + (n.yp || "—"), CAT[n.cat].short), h("div", { class: "s" }, [n.col || n.bk, n.u].filter(Boolean).join(" · "))));
    toBody(h("div", null, pheadFor("מקורות", title, nodes.length + " פריטים"), list)); doPrint();
  }
  function printResults(qs, list) {
    begin("results", "חיפוש: " + qs, "חיפוש — " + qs);
    const box = h("div");
    for (const r of list) {
      if (r.rb !== undefined) box.append(h("div", { class: "res-it" }, h("div", { class: "t" }, nodeTitle(r, 150)), h("div", { class: "m" }, r.rb, nodeYearLabel(r), CAT[r.cat].short)));
      else if (r.ex) box.append(h("div", { class: "res-it" }, h("div", { class: "t" }, "קטע מקור " + r.ex + " · " + r.doc.title), h("div", { class: "m" }, r.page || ""), h("div", { class: "s" }, r.text)));
      else box.append(h("div", { class: "res-it" }, h("div", { class: "t" }, r.doc.title), h("div", { class: "m" }, r.part ? trunc(r.part.title, 100) : ""), h("div", { class: "s" }, r.text)));
    }
    toBody(h("div", null, pheadFor("חיפוש: ״" + qs + "״", "", list.length + " תוצאות מוצגות", null), box)); doPrint();
  }
  function printMain(title) { begin("", title, title); B.removeAttribute("data-print"); doPrint(); }

  /* ----- הספר כולו: נבנה בחלקים (מסמך אחרי מסמך) כדי לא לתקוע את הדפדפן ----- */
  function bookOrder(withDorot) {
    const out = [];
    for (const g of bookGroups(S.home)) for (const d of g.docs) { out.push({ d, g }); if (withDorot && d.kind === "chain") { const dd = S.docs.get(d.id + "d"); if (dd) out.push({ d: dd, g, sub: true }); } }
    return out;
  }
  async function prepareBook(opts = {}) {
    cancelled = false;
    const withDorot = opts.dorot !== false;
    const order = bookOrder(withDorot);
    begin("book", "חברותא · פרשת בראשית", "חברותא · פרשת בראשית: הספר");
    const prog = h("div", { class: "book-progress no-print", role: "status" }, h("b", null, "מכין את הספר להדפסה"), h("span", { class: "bp-t" }, "0 / " + order.length), h("div", { class: "bp-bar" }, h("i")), h("button", { class: "btn", onclick: () => { cancelled = true; } }, "ביטול"));
    document.body.append(prog);
    const root = h("div", { id: "book" });
    root.append(h("section", { class: "book-cover" }, h("div", { class: "bc-in" }, h("p", { class: "bc-k" }, "חברותא"), h("h1", null, "פרשת בראשית"), h("p", { class: "bc-s" }, "ביאורים על דברי שבעת הרביים בשבת בראשית"), h("p", { class: "bc-m" }, `${docsOf(S.home).books.length} ביאורים · ${fmt(docsOf(S.home).nodes.length)} פריטי מקור`), h("p", { class: "bc-d" }, "הופק מהאתר " + today()))));
    const toc = h("section", { class: "book-toc" }, h("h2", null, "תוכן העניינים"));
    let lastG = null, ul = null, num = 0;
    for (const { d, g, sub } of order) {
      if (g.id !== lastG) { lastG = g.id; toc.append(h("h3", null, g.title, h("small", null, g.sub))); ul = h("ol"); toc.append(ul); }
      if (!sub) num++;
      ul.append(h("li", { class: sub ? "sub" : "" }, h("span", { class: "tn" }, sub ? "" : num), h("span", { class: "tt" }, sub ? "שרשרת הדורות" : d.title), h("span", { class: "tw" }, sub ? "" : (d.kind === "chain" ? d.anchor.replace("בראשית ", "") : d.range ? verseLabel(d.range) : "כללי"))));
    }
    root.append(toc);
    area = h("div", { id: "print-area" }, root); document.body.append(area);
    let i = 0, n0 = 0, chars = 0;
    for (const { d, sub } of order) {
      if (cancelled) { restore(); return { cancelled: true }; }
      const doc = await loadDoc(d.id);
      if (!sub) n0++;
      const sec = h("section", { class: "book-doc" + (sub ? " sub" : ""), "data-doc": d.id },
        h("header", { class: "book-h" }, h("p", { class: "bh-w" }, (sub ? "שרשרת הדורות · " : "") + (d.kind === "verse" ? docWhere(d) : d.kind === "chain" ? "שרשרת מאמרים · " + d.anchor : "שרשרת הדורות") + (d.state ? " · " + d.state : "")), h("h1", null, doc.hero.h1 || d.title),
          doc.hero.lead ? h("p", { class: "lead", html: doc.hero.lead }) : null, doc.hero.status ? h("p", { class: "statusline", html: doc.hero.status }) : null),
        h("article", { class: "biur", lang: "he", html: doc.html }));
      root.append(sec); chars += doc.html.length;
      i++; prog.querySelector(".bp-t").textContent = i + " / " + order.length; prog.querySelector("i").style.width = (i / order.length * 100) + "%";
      await new Promise(r => setTimeout(r, 0));
    }
    prog.remove();
    return { docs: order.length, chars, root };
  }
  async function printBook(opts) {
    const r = await prepareBook(opts);
    if (r.cancelled) { toast("הייצוא בוטל"); return; }
    setTimeout(() => window.print(), 300);
  }
  window.chavrutaExport = { printDoc, printCard, printItems, printResults, printMain, printBook, prepareBook, restore };
  window.addEventListener("afterprint", restore);
  try { const mq = matchMedia("print"); (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(e => { if (!e.matches) restore(); }); } catch (e) {}
})();
function printCard(nid) { window.chavrutaExport.printCard(nid); }
function exportResultsList(qs, list) { window.chavrutaExport.printResults(qs, list); }
function exportItems(nodes, title) { window.chavrutaExport.printItems(nodes, title); }


/* חברותא · אתחול האפליקציה */
(async function boot() {
  const view = document.getElementById("view");
  const fail = (msg, err) => { view.replaceChildren(h("div", { class: "empty" }, h("b", null, msg), err ? String(err.message || err) : "", h("br"), h("button", { type: "button", class: "btn", onclick: () => location.reload() }, "ניסיון נוסף"))); console.error(err); };
  try {
    MODE = initialMode();
    document.body.dataset.mode = MODE;
    buildChrome();
  } catch (e) { fail("לא ניתן לפתוח את הממשק כרגע", e); return; }
  let core;
  try { core = await loadChunk("core"); } catch (e) { fail("לא ניתן לטעון את נתוני הפרשה", e); return; }
  try { applyContentCounts(core, await loadChunk("content-counts")); } catch (_) { /* core.site stays as published; CI should have kept it in sync */ }
  initCore(core);
  buildParshaSel();
  window.addEventListener("hashchange", () => route().catch(e => fail("שגיאה בתצוגה", e)));
  // Views needing links await them locally. A slow background index must not block navigation.
  loadLinks().catch(() => {});
  try { await route(); } catch (e) { fail("שגיאה בתצוגה", e); }
  setTimeout(() => { try { loadSearchIndex(); } catch (e) {} }, 1800);
  window.__chv = { S, route, selectNode, setMode, RD, D, MODES };
})();
function initialMode() { const m = parseHash().q.get("mode"); if (MODES.some(x => x.id === m)) return m; const s = lsGet(MODE_KEY); return MODES.some(x => x.id === s) ? s : "read"; }

/* חברותא · בורר ערכת הצבעים והתאורה — משותף לאפליקציה ולעמודי השרשראות.
   הערכה: :root[data-theme-name] (chavruta-theme-name); התאורה: :root[data-theme] = light/dark, בלי — לפי המערכת (chavruta-theme).
   הערכים נקבעים כבר ב־<head> (chrome.theme_boot) כדי שלא יהיה הבהוב; כאן — החלונית, השמירה, ו־meta theme-color. */
(function () {
  var R = document.documentElement, KN = "chavruta-theme-name", KS = "chavruta-theme";
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  var btn = document.getElementById("theme-btn"), pnl = document.getElementById("thp");
  var mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function scheme() { var t = R.getAttribute("data-theme"); return t === "light" || t === "dark" ? t : "auto"; }
  function meta() {
    var m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); }
    var c = getComputedStyle(R).getPropertyValue("--paper").trim(); if (c) m.content = c;
  }
  function sync() {
    var n = R.getAttribute("data-theme-name") || "sefer", s = scheme();
    if (pnl) {
      [].forEach.call(pnl.querySelectorAll("[data-tn]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tn") === n ? "true" : "false"); });
      [].forEach.call(pnl.querySelectorAll("[data-ts]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-ts") === s ? "true" : "false"); });
    }
    meta();
  }
  function apply(n, s) {
    if (n) { R.setAttribute("data-theme-name", n); put(KN, n); }
    if (s) { if (s === "light" || s === "dark") { R.setAttribute("data-theme", s); put(KS, s); } else { R.removeAttribute("data-theme"); put(KS, null); } }
    sync();
    try { window.dispatchEvent(new Event("themechange")); } catch (e) {}
  }
  function open(o) {
    if (!pnl || !btn) return;
    pnl.hidden = !o; btn.setAttribute("aria-expanded", o ? "true" : "false");
    if (o) { var c = pnl.querySelector('[aria-pressed="true"]') || pnl.querySelector("button"); if (c) c.focus({ preventScroll: true }); }
  }
  if (btn && pnl) {
    btn.addEventListener("click", function (e) { e.stopPropagation(); open(pnl.hidden); });
    pnl.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-tn")) apply(b.getAttribute("data-tn"), null);
      else if (b.hasAttribute("data-ts")) apply(null, b.getAttribute("data-ts"));
    });
    document.addEventListener("click", function (e) { if (!pnl.hidden && !pnl.contains(e.target) && !btn.contains(e.target)) open(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pnl.hidden) { e.stopPropagation(); open(false); btn.focus(); } }, true);
  }
  if (mq) { var f = function () { sync(); try { window.dispatchEvent(new Event("themechange")); } catch (e) {} }; if (mq.addEventListener) mq.addEventListener("change", f); else if (mq.addListener) mq.addListener(f); }
  window.chavrutaTheme = { apply: apply, open: open, sync: sync };
  sync();
})();
