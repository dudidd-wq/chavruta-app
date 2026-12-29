/* חברותא · שכבת קריאה למסך צר (<768px).
   מסך קטן מקבל קורא נקי: סרגל עליון מינימלי (ספרייה · כותרת · אא · הקראה), נגן הקראה מקוצר מתחת לסרגל,
   גיליון ״אא״ שמחובר להעדפות הקריאה האמיתיות (window.chavrutaPreferences), ומגירה תחתונה ״מקורות וקשרים״
   שמציגה את פאנל המקורות הקיים (ftRelated) בלשוניות. בדף הבית: ״המשך קריאה״ ממקום הקריאה השמור ומדף לפי רבותינו.
   ברוחב 768px ומעלה השכבה כבויה לגמרי — שולחן המחקר נשאר כפי שהוא. נטען אחרי app.js ומשתמש בעזריו (h, mkHash, Tts, loadChunk). */
(() => {
  "use strict";
  const MQ = window.matchMedia("(max-width: 767.98px)");
  const root = document.documentElement;
  const LAST_KEY = "chv-m-last-read", NOTES_KEY = "chv-m-notes";
  const FONTS = [["noto", "נוטו"], ["frank", "פרנק"], ["david", "דוד"], ["ezra", "עזרא"], ["cardo", "קרדו"], ["assistant", "אסיסטנט"], ["noto-rashi", "רש״י"]];
  const LEADS = [[1.6, "צפוף"], [1.9, "רגיל"], [2.2, "מרווח"]];
  const THEMES = [["system", "אוטומטי"], ["light", "בהיר"], ["dark", "כהה"]];
  const M = { head: null, top: null, title: null, aa: null, ttsBtn: null, ttsHost: null, bot: null, srcBtn: null, srcCount: null,
    drawer: null, sheet: null, scrim: null, tabs: null, pane: null, body: null, details: null, slot: null, scrollOff: null, srcObs: null };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  const P = () => window.chavrutaPreferences;
  const appReady = () => typeof h === "function" && typeof mkHash === "function";

  /* ---------- מצב קריאה אחרון (מקום הקריאה בטקסט המלא) ---------- */
  function lastRead() { try { const x = JSON.parse(ls.get(LAST_KEY) || "null"); return x && typeof x.h === "string" && /^#\/read\//.test(x.h) ? x : null; } catch (_) { return null; } }
  function saveLast(pageId) {
    const seg = (location.hash.replace(/^#\/?/, "").split("?")[0] || "").split("/");
    if (seg[0] !== "read" || !seg[1]) return;
    const parts = document.title.split(" · ");
    const rec = { h: mkHash(["read", decodeURIComponent(seg[1]), String(pageId || seg[2] || "")].filter(Boolean)), t: (parts[0] || "").slice(0, 120), b: (parts[1] || "").slice(0, 80), at: Date.now() };
    ls.set(LAST_KEY, JSON.stringify(rec));
  }
  function trackPosition(body) {
    let raf = 0;
    const onScroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0;
      const y = (M.head ? M.head.getBoundingClientRect().bottom : 0) + 8;
      const pg = [...body.querySelectorAll(".ft-page[id]")].find(p => p.getBoundingClientRect().bottom > y);
      if (pg) saveLast(pg.id.slice(3)); }); };
    window.addEventListener("scroll", onScroll, { passive: true });
    saveLast();
    return () => window.removeEventListener("scroll", onScroll);
  }

  /* ---------- מבנה כללי ---------- */
  function iconBtn(cls, label, text, onclick) { return h("button", { type: "button", class: cls, "aria-label": label, title: label, onclick }, text); }
  function buildChrome() {
    if (M.head) return;
    M.title = h("span", { class: "m-title" });
    M.aa = iconBtn("m-btn m-aa", "עיצוב הקריאה", "אא", () => toggleSheet());
    M.aa.setAttribute("aria-haspopup", "dialog"); M.aa.setAttribute("aria-expanded", "false");
    M.ttsBtn = iconBtn("m-btn m-tts", "הקראה קולית", "הקראה", () => toggleTts());
    M.ttsBtn.setAttribute("aria-pressed", "false");
    M.top = h("div", { class: "m-top", role: "toolbar", "aria-label": "סרגל קריאה" },
      h("a", { class: "m-btn m-back", href: mkHash(["read"]), "aria-label": "חזרה לספרייה" }, "→ ספרייה"), M.title, M.aa, M.ttsBtn);
    M.ttsHost = h("div", { class: "m-tts-host" });
    M.head = h("div", { class: "m-head no-print" }, M.top, M.ttsHost);
    M.srcCount = h("span", { class: "m-src-n" });
    M.srcBtn = h("button", { type: "button", class: "m-src-btn", "aria-haspopup": "dialog", "aria-expanded": "false", onclick: () => openDrawer() }, "מקורות וקשרים ", M.srcCount);
    M.bot = h("nav", { class: "m-bot no-print", "aria-label": "כלי קריאה" }, M.srcBtn, iconBtn("m-btn m-tts2", "הקראה קולית", "הקראה", () => toggleTts()));
    M.scrim = h("div", { class: "m-scrim", hidden: true, onclick: () => closeAll() });
    M.tabs = h("div", { class: "m-tabs", role: "tablist", "aria-label": "חלקי המקורות" });
    M.pane = h("div", { class: "m-pane" });
    M.drawer = h("div", { class: "m-drawer no-print", role: "dialog", "aria-modal": "true", "aria-label": "מקורות וקשרים", hidden: true },
      h("div", { class: "m-grab", "aria-hidden": "true" }),
      h("header", { class: "m-dhead" }, h("b", null, "מקורות וקשרים"), iconBtn("m-btn m-x", "סגירה", "✕", () => closeAll())), M.tabs, M.pane);
    M.sheet = h("div", { class: "m-sheet no-print", role: "dialog", "aria-modal": "true", "aria-label": "עיצוב הקריאה", hidden: true });
    document.body.prepend(M.head);
    document.body.append(M.bot, M.scrim, M.drawer, M.sheet);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && (!M.drawer.hidden || !M.sheet.hidden)) closeAll(); });
    window.addEventListener("prefchange", () => { if (!M.sheet.hidden) renderSheet(); });
  }
  function removeChrome() {
    restoreSources();
    for (const k of ["head", "bot", "scrim", "drawer", "sheet"]) M[k]?.remove();
    for (const k of Object.keys(M)) M[k] = null;
  }

  /* ---------- הקראה ---------- */
  function ttsOk() { try { return typeof Tts === "object" && Tts && Tts.supported; } catch (_) { return false; } }
  function syncTts() {
    const on = ttsOk() && Tts.isOpen() && M.ttsHost && M.ttsHost.contains(document.querySelector(".tts"));
    for (const b of document.querySelectorAll(".m-tts, .m-tts2")) b.setAttribute("aria-pressed", String(!!on));
  }
  function toggleTts() {
    if (!M.body) return;
    if (!ttsOk()) { if (typeof toast === "function") toast("הדפדפן הזה אינו תומך בהקראה קולית"); return; }
    if (Tts.isOpen()) { Tts.close(); syncTts(); return; }
    closeAll();
    Tts.openIn(M.body, { host: M.ttsHost, onClose: syncTts });
    syncTts();
    window.scrollBy(0, 0);
  }

  /* ---------- גיליון אא ---------- */
  function chip(label, on, onclick, extra) { return h("button", Object.assign({ type: "button", class: "m-chip" + (on ? " on" : ""), "aria-pressed": !!on, onclick }, extra || {}), label); }
  function row(title, ...kids) { return h("div", { class: "m-row" }, h("span", { class: "m-row-k" }, title), h("div", { class: "m-row-v" }, ...kids)); }
  function renderSheet() {
    const api = P(); if (!api) return;
    const p = api.get(), up = patch => api.update(patch);
    const pal = window.__chavrutaReadingPalettes || {}, tone = typeof api.tone === "function" ? api.tone() : "light";
    const nik = document.querySelector("#view .ft-nikud-toggle");
    const notesOn = root.dataset.mNotes !== "off";
    const size = h("span", { class: "m-size", "aria-live": "polite" }, p.font + "px");
    M.sheet.replaceChildren(
      h("div", { class: "m-grab", "aria-hidden": "true" }),
      h("header", { class: "m-dhead" }, h("b", null, "עיצוב הקריאה"), iconBtn("m-btn m-x", "סגירה", "✕", () => closeAll())),
      h("div", { class: "m-sheet-body" },
        row("גופן", ...FONTS.map(([id, l]) => chip(l, p.family === id, () => up({ family: id }), { class: "m-chip m-font" + (p.family === id ? " on" : ""), "data-font": id }))),
        row("גודל",
          iconBtn("m-chip m-step", "הקטנת הגופן", "א−", () => up({ font: Math.max(16, p.font - 1) })), size,
          iconBtn("m-chip m-step", "הגדלת הגופן", "א+", () => up({ font: Math.min(36, p.font + 1) }))),
        row("ריווח", ...LEADS.map(([v, l]) => chip(l, Math.abs(p.leading - v) < .05, () => up({ leading: v })))),
        row("צבעים", ...Object.keys(pal).map(id => { const c = (pal[id] || {})[tone] || {};
          return h("button", { type: "button", class: "m-chip m-pal" + (p.palette === id ? " on" : ""), "aria-pressed": p.palette === id, onclick: () => up({ palette: id }) },
            h("i", { class: "m-sw", style: { background: c.paper || "#fff", borderColor: c.accent || "#888" }, "aria-hidden": "true" }, h("i", { style: { background: c.accent || "#888" } })), pal[id].name || id); })),
        row("תאורה", ...THEMES.map(([v, l]) => chip(l, p.theme === v, () => up({ theme: v })))),
        row("טקסט",
          chip("גופן מודגש", p.weight === "500", () => up({ weight: p.weight === "500" ? "400" : "500" })),
          chip("הערות שוליים", notesOn, () => { const off = notesOn; root.dataset.mNotes = off ? "off" : "on"; ls.set(NOTES_KEY, off ? "off" : "on"); renderSheet(); }),
          nik ? chip("ניקוד", nik.getAttribute("aria-pressed") === "true", () => { nik.click(); setTimeout(renderSheet, 60); }) : null),
        h("div", { class: "m-sheet-foot" },
          h("button", { type: "button", class: "m-chip", onclick: () => { api.reset(); } }, "איפוס"),
          typeof openReadingPreferences === "function" ? h("button", { type: "button", class: "m-chip", onclick: () => { closeAll(); openReadingPreferences(); } }, "כל ההגדרות…") : null)));
  }
  function toggleSheet() { if (M.sheet.hidden) { closeAll(); renderSheet(); show(M.sheet, M.aa); } else closeAll(); }

  /* ---------- מגירת מקורות וקשרים ---------- */
  function show(panel, btn) {
    panel.hidden = false; M.scrim.hidden = false; root.classList.add("m-locked");
    btn?.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => panel.classList.add("open"));
    (panel.querySelector(".m-x") || panel).focus?.({ preventScroll: true });
  }
  function closeAll() {
    for (const [p, b] of [[M.drawer, M.srcBtn], [M.sheet, M.aa]]) { if (!p || p.hidden) continue; p.classList.remove("open"); p.hidden = true; b?.setAttribute("aria-expanded", "false"); }
    if (M.scrim) M.scrim.hidden = true; root.classList.remove("m-locked");
  }
  function sections() { return M.details ? [...M.details.querySelectorAll(".ft-src-sec")] : []; }
  function secCount(sec) { const m = (sec?.querySelector(".ft-src-count")?.textContent || "").replace(/[^\d]/g, ""); return m ? +m : 0; }
  const TAB_NAMES = ["מזכיר", "מפנים לכאן", "קשרים"];
  function buildTabs(active) {
    const secs = sections();
    const tabs = secs.map((s, i) => ({ id: "s" + i, label: (TAB_NAMES[i] || "חלק " + (i + 1)) + " (" + secCount(s).toLocaleString("he") + ")" }));
    tabs.push({ id: "time", label: "בזמן ובסריקה" });
    const cur = tabs.some(t => t.id === active) ? active : tabs[0].id;
    M.tabs.replaceChildren(...tabs.map(t => h("button", { type: "button", role: "tab", class: "m-tab", "data-id": t.id, "aria-selected": t.id === cur, onclick: () => buildTabs(t.id) }, t.label)));
    secs.forEach((s, i) => { s.hidden = cur !== "s" + i; });
    M.details.querySelectorAll(".ft-src-foot").forEach(f => { f.hidden = cur !== "time"; });
    M.details.hidden = cur === "time" && secs.length > 0;
    M.pane.querySelector(".m-time")?.remove();
    if (cur === "time") M.pane.append(timePane());
  }
  function timePane() {
    const out = h("div", { class: "m-time" });
    const lay = [...document.querySelectorAll("#view .ft-layout-tools button")];
    if (lay.length) out.append(h("p", { class: "m-time-k" }, "תצוגת הטקסט והסריקה"), h("div", { class: "m-row-v" }, ...lay.map(b => chip((b.querySelector(".ft-layout-long") || b).textContent.trim(), b.getAttribute("aria-pressed") === "true" || b.classList.contains("on"), () => { b.click(); closeAll(); }))));
    const toc = document.querySelector("#view .ft-docnav a.ghost");
    out.append(h("p", { class: "m-time-k" }, "ניווט"), h("div", { class: "m-row-v" },
      toc ? h("a", { class: "m-chip", href: toc.getAttribute("href") }, "תוכן הספר") : null,
      h("a", { class: "m-chip", href: mkHash(["tree"]) }, "עץ וזמן"),
      h("a", { class: "m-chip", href: mkHash(["read"], { tab: "editions" }) }, "מהדורות וסריקות")));
    return out;
  }
  function updateCount() {
    const secs = sections();
    if (!secs.length) { M.srcCount.textContent = ""; return; }
    M.srcCount.textContent = "(" + secs.reduce((a, s) => a + secCount(s), 0).toLocaleString("he") + ")";
    buildTabs(curTab());
  }
  function adoptSources() {
    const det = document.querySelector("#view details.ft-sources");
    if (!det) { restoreSources(); if (M.srcBtn) M.srcBtn.hidden = true; return; }
    if (M.srcBtn) M.srcBtn.hidden = false;
    if (det === M.details) return;
    restoreSources();
    M.details = det; M.slot = document.createComment("m-sources");
    det.before(M.slot); M.pane.append(det);
    M.tabs.replaceChildren(); M.srcCount.textContent = "";
    M.srcObs = new MutationObserver(() => { if (sections().length) updateCount(); });
    M.srcObs.observe(det, { childList: true, subtree: true });
    // טעינה מוקדמת כדי שהמספר יופיע בסרגל התחתון; הטעינה עצמה היא של הפאנל הקיים.
    const go = () => { if (M.details === det && !det.open) det.open = true; };
    if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 600);
  }
  function restoreSources() {
    M.srcObs?.disconnect(); M.srcObs = null;
    if (M.details && M.slot && M.slot.parentNode) { M.slot.replaceWith(M.details); }
    if (M.details) { M.details.hidden = false; M.details.querySelectorAll(".ft-src-sec,.ft-src-foot").forEach(s => { s.hidden = false; }); }
    M.details = null; M.slot = null;
  }
  function curTab() { return M.tabs?.querySelector('[aria-selected="true"]')?.dataset.id || "s0"; }
  function openDrawer() {
    if (!M.details) return;
    closeAll();
    if (!M.details.open) M.details.open = true;
    if (sections().length) buildTabs(curTab());
    show(M.drawer, M.srcBtn);
  }

  /* ---------- דף הבית: המשך קריאה + מדף לפי רבותינו ---------- */
  async function decorateHome(main) {
    if (main.querySelector(".m-home")) return;
    const lead = main.querySelector(".h-lead"); if (!lead) return;
    const sec = h("section", { class: "m-home", "aria-label": "המשך קריאה ומדף הספרים" });
    lead.after(sec);
    const last = lastRead();
    if (last) sec.append(h("a", { class: "m-resume", href: last.h },
      h("span", { class: "m-resume-k" }, "המשך קריאה"), h("b", null, last.t || last.b || "הספר האחרון"),
      h("span", { class: "m-resume-m" }, [last.b, typeof studyDate === "function" && last.at ? studyDate(last.at) : ""].filter(Boolean).join(" · ")), h("span", { class: "m-resume-go", "aria-hidden": "true" }, "←")));
    let ix = null; try { ix = await loadChunk("text/index"); } catch (_) {}
    if (!ix || !main.isConnected) return;
    const by = new Map();
    for (const s of ix.series || []) { const k = s.rebbe || "אוספים"; if (!by.has(k)) by.set(k, { gen: s.gen ?? 99, list: [] }); by.get(k).list.push(s); }
    const groups = [...by].sort((a, b) => a[1].gen - b[1].gen);
    sec.append(h("h2", { class: "m-shelf-h" }, "המדף"), h("ul", { class: "m-shelf" }, ...groups.map(([rebbe, g]) => {
      const list = g.list.slice().sort((a, b) => (b.pages || 0) - (a.pages || 0));
      return h("li", { class: "m-shelf-r" }, h("div", { class: "m-shelf-rh" }, h("b", null, rebbe), h("small", null, list.length.toLocaleString("he") + " ספרים")),
        h("div", { class: "m-shelf-b" }, ...list.slice(0, 4).map(s => h("a", { class: "m-book", href: mkHash(["read", s.slug]) }, s.title)),
          list.length > 4 ? h("a", { class: "m-book m-more", href: mkHash(["read"], { f: rebbe }) }, "עוד " + (list.length - 4).toLocaleString("he")) : null));
    })), h("nav", { class: "m-links", "aria-label": "עוד באתר" },
      h("a", { href: mkHash(["read"]) }, "כל הספרייה"), h("a", { href: mkHash(["tree"]) }, "עץ וזמן"), h("a", { href: mkHash(["learn"]) }, "ביאורים"), h("a", { href: mkHash(["topics"]) }, "מפתח")));
  }

  /* ---------- תיאום לפי מצב ---------- */
  let untrack = null, cur = null, pending = 0;
  function decorate() {
    pending = 0;
    if (!appReady()) return;
    if (!MQ.matches) { teardown(); return; }
    root.classList.add("m-on");
    if (!root.dataset.mNotes) root.dataset.mNotes = ls.get(NOTES_KEY) === "off" ? "off" : "on";
    const main = document.getElementById("view");
    const body = main && main.querySelector(".ft-body");
    if (body && body.querySelector(".ft-page")) {
      buildChrome();
      root.classList.add("m-reader");
      if (cur !== body) {
        if (ttsOk() && Tts.isOpen()) Tts.close();
        closeAll(); untrack?.(); cur = body; M.body = body; untrack = trackPosition(body);
      }
      const t = main.querySelector(".ft-head .page-title")?.textContent || document.title.split(" · ")[0];
      if (M.title.textContent !== t) M.title.textContent = t;
      adoptSources();
      syncTts();
    } else {
      root.classList.remove("m-reader");
      if (cur) { if (ttsOk() && Tts.isOpen() && M.ttsHost?.querySelector(".tts")) Tts.close(); untrack?.(); untrack = null; cur = null; closeAll(); restoreSources(); }
      if (main && main.classList.contains("home")) decorateHome(main);
    }
  }
  function teardown() {
    if (!root.classList.contains("m-on")) return;
    if (ttsOk() && Tts.isOpen() && M.ttsHost?.querySelector(".tts")) Tts.close();
    untrack?.(); untrack = null; cur = null;
    removeChrome();
    document.querySelectorAll(".m-home").forEach(x => x.remove());
    root.classList.remove("m-on", "m-reader", "m-locked");
  }
  function schedule() { if (!pending) pending = requestAnimationFrame(decorate); }
  function init() {
    const view = document.getElementById("view");
    if (view) new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
    window.addEventListener("hashchange", schedule);
    (MQ.addEventListener ? MQ.addEventListener("change", schedule) : MQ.addListener(schedule));
    schedule();
  }
  window.chavrutaMobile = { decorate, teardown, lastRead, active: () => root.classList.contains("m-on") };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
