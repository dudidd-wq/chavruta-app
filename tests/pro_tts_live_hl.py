#!/usr/bin/env python3
"""Live highlight inside the paragraph (pro-tts + tts-live-hl.js) in the Chavruta reader.

Runs the real ProSpeaker queue (load only, no model download) through the bridge, then drives the
player's segment callback exactly as playback does, and checks wrapping, highlight, scrolling target,
cleanup on stop / close / navigation / Web Speech fallback, notebook highlights and search marks.

Usage: python3 tests/pro_tts_live_hl.py [base_url]   (default http://127.0.0.1:8765/)
"""
from __future__ import annotations

import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
if not BASE.endswith("/"):
    BASE += "/"
READER = BASE + "index.html#/read/tanya/3401310006"

failures: list[str] = []


def check(cond: bool, msg: str) -> None:
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


SETUP = """async () => {
  const b = await import('./tts/chavruta-pro-bridge.js');
  const { ProSpeaker } = await import('./tts/pro-voice.js');
  window.__b = b;
  const art = document.querySelector('#view article') || document.querySelector('#view');
  const sel = 'h1,h2,h3,h4,p,li,blockquote,tr';
  const blocks = [...art.querySelectorAll(sel)].filter(e => !e.closest('.no-print,[hidden],.ft-notes,.ft-pgmark') && (e.tagName === 'TR' ? !e.querySelector('tr,p,li') : !e.querySelector(sel))).filter(e => e.textContent.trim().length > 1);
  window.__blocks = blocks;
  window.__before = blocks.map(e => e.innerHTML);
  window.__beforeText = blocks.map(e => e.textContent);
  const log = [];
  const sp = new ProSpeaker({ onSegment: (si, frac, q) => log.push([si, q && q.hl && q.hl.id]) });
  window.__sp = sp; window.__log = log;
  sp.load(blocks.map(el => { const f = b.prepareLiveBlock(el); return { el, parts: [el.textContent.replace(/\\s+/g, ' ').trim()], hls: f.length ? [f] : null }; }),
    { rate: 1, proVoice: 'daniel', havara: 'israeli', stress: true, divineName: 'hashem', guardNames: true }, { title: 't' });
  return { blocks: blocks.length, wrapped: art.querySelectorAll('span.hl-chunk').length, queue: sp.queue.length,
           withHl: sp.queue.filter(q => q.hl && q.hl.id).length, longBlocks: blocks.filter(e => e.querySelector('span.hl-chunk')).length };
}"""

DRIVE = """() => {
  const sp = window.__sp, b = window.__b, blocks = window.__blocks;
  const seen = [];
  let bad = 0;
  for (let k = 0; k < sp.queue.length; k++) {
    const q = sp.queue[k];
    const blk = blocks[q.si];
    const el = b.showLiveChunk(q.hl && q.hl.id, blk);
    const now = document.querySelectorAll('.hl-now');
    if (!el || !now.length) { bad++; continue; }
    if (![...now].every(n => blk.contains(n) || n === blk)) bad++;
    if (!seen.includes(q.si + ':' + (q.hl && q.hl.id))) seen.push(q.si + ':' + (q.hl && q.hl.id));
  }
  // within one long paragraph the highlighted chunk must move
  const perBlock = {};
  for (const s of seen) { const [si, id] = s.split(':'); (perBlock[si] ||= new Set()).add(id); }
  const moving = Object.values(perBlock).filter(s => s.size >= 2).length;
  return { bad, moving, distinct: seen.length };
}"""


def run(pw, w, h, label):
    launch = {"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {"executable_path": "/usr/bin/google-chrome"}
    browser = pw.chromium.launch(**launch)
    ctx = browser.new_context(viewport={"width": w, "height": h}, color_scheme="dark" if label == "dark" else "light")
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(READER, wait_until="domcontentloaded")
    page.wait_for_selector("#view p", timeout=30000, state="attached")
    page.wait_for_timeout(1500)

    r = page.evaluate(SETUP)
    print(label, r)
    check(r["blocks"] > 5, f"{label}: reader has blocks ({r['blocks']})")
    check(r["wrapped"] > 0 and r["longBlocks"] > 0, f"{label}: long paragraphs wrapped into hl-chunk spans ({r['wrapped']})")
    check(r["queue"] > 0 and r["withHl"] == r["queue"], f"{label}: every pro queue item carries a live chunk id ({r['withHl']}/{r['queue']})")
    same_text = page.evaluate("() => window.__blocks.every((e, i) => e.textContent === window.__beforeText[i])")
    check(same_text, f"{label}: wrapping does not change displayed text")

    d = page.evaluate(DRIVE)
    print(label, d)
    check(d["bad"] == 0, f"{label}: each spoken chunk highlights inside its own block (bad {d['bad']})")
    check(d["moving"] > 0, f"{label}: highlight moves between chunks inside long paragraphs ({d['moving']})")

    # notebook marks use CSS Custom Highlight ranges: wrapping must not move them
    page.evaluate("() => window.__b.restoreLiveBlocks()")
    nb = page.evaluate("""() => {
      const blocks = window.__blocks;
      const blk = blocks.find(e => e.textContent.length > 200);
      const w = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT); w.nextNode(); const tn = w.currentNode;
      const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, Math.min(3, tn.length));
      const text = r.toString();
      CSS.highlights.set('notebook-test', new Highlight(r));
      let paints = 0; const f = () => paints++;
      window.addEventListener('notebookpaint', f);
      window.__b.prepareLiveBlocks(blocks);
      window.removeEventListener('notebookpaint', f);
      const hl = CSS.highlights.get('notebook-test');
      const after = hl ? [...hl].map(x => x.toString()).join('|') : '';
      const spans = blk.querySelectorAll('span.hl-chunk').length;
      CSS.highlights.delete('notebook-test');
      return { text, after, spans, paints };
    }""")
    check(nb["spans"] > 0 and (nb["after"] == nb["text"] or nb["paints"] >= 1), f"{label}: notebook highlight kept, or rebuilt from anchors via notebookpaint ({nb})")
    page.evaluate("() => window.__b.restoreLiveBlocks()")
    page.evaluate(SETUP)

    restored = page.evaluate("""() => { window.__b.restoreLiveBlocks(); const a = document.querySelector('#view');
      return { spans: a.querySelectorAll('span.hl-chunk').length, now: document.querySelectorAll('.hl-now').length,
               ids: a.querySelectorAll('[data-hl]').length, same: window.__blocks.every((e, i) => e.innerHTML === window.__before[i]),
               diff: window.__blocks.map((e, i) => [i, e.innerHTML, window.__before[i]]).filter(x => x[1] !== x[2]).slice(0, 1) }; }""")
    check(restored["spans"] == 0 and restored["now"] == 0 and restored["ids"] == 0, f"{label}: restore removes wrappers, hl-now and data-hl ({restored})")
    check(restored["same"], f"{label}: restore returns the original DOM")
    browser.close()
    player_checks(pw, w, h, label)


WRAP = """() => { const blocks = window.__blocks.filter(e => e.isConnected); blocks.forEach(e => window.__b.prepareLiveBlock(e));
  const sp = window.__blocks.find(e => e.isConnected && e.querySelector('span.hl-chunk')); if (sp) sp.querySelector('span.hl-chunk').classList.add('hl-now');
  return document.querySelectorAll('span.hl-chunk').length; }"""
LEFT = """() => document.querySelectorAll('span.hl-chunk, .hl-now, [data-hl^="chv-hl-"]').length"""


def player_checks(pw, w, h, label):
    """Open the real player UI, inject live-highlight wrappers, and check stop / close / navigation / fallback clean them."""
    launch = {"executable_path": os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")}
    browser = pw.chromium.launch(**launch)
    page = browser.new_page(viewport={"width": w, "height": h})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    if w < 768:
        page.goto(READER, wait_until="domcontentloaded")
        page.wait_for_selector(".m-top .m-tts", timeout=30000)
        page.wait_for_timeout(1500)
        opener = ".m-top .m-tts"
        bar = ".m-tts-host .tts"
    else:
        page.goto(BASE + "index.html#/biur/G1?mode=read", wait_until="domcontentloaded")
        page.wait_for_selector(".tts-open", timeout=30000)
        page.wait_for_timeout(1500)
        opener = ".tts-open"
        bar = ".tts"
    page.evaluate("""async () => {
      window.__b = await import('./tts/chavruta-pro-bridge.js');
      const art = document.querySelector('#view article') || document.querySelector('#view');
      const sel = 'h1,h2,h3,h4,p,li,blockquote,tr';
      window.__blocks = [...art.querySelectorAll(sel)].filter(e => !e.closest('.no-print,[hidden],.ft-notes,.ft-pgmark') && (e.tagName === 'TR' ? !e.querySelector('tr,p,li') : !e.querySelector(sel))).filter(e => e.textContent.trim().length > 1);
      window.__orig = window.__blocks.map(e => e.innerHTML);
    }""")
    page.click(opener)
    page.wait_for_selector(bar, timeout=5000)
    page.wait_for_timeout(800)
    n = page.evaluate(WRAP)
    check(n > 0, f"{label}: player open, injected live-highlight wrappers ({n})")
    stop_btn = page.locator(f"{bar} .tts-b[aria-label='עצור']")
    if stop_btn.is_visible():
        stop_btn.click()
        left = page.evaluate(LEFT)
        check(left == 0, f"{label}: stop removes live-highlight wrappers ({left})")
        n = page.evaluate(WRAP)
    else:
        print(f"skip {label}: stop button hidden in the compact mobile player")
    n = page.evaluate(WRAP)
    page.click(f"{bar} .tts-b[aria-label='סגור']")
    left = page.evaluate(LEFT)
    same = page.evaluate("() => window.__blocks.every((e, i) => !e.isConnected || e.innerHTML === window.__orig[i])")
    check(n > 0 and left == 0 and same, f"{label}: close removes wrappers and restores DOM (left {left}, same {same})")
    check(page.locator(".tts").count() == 0, f"{label}: player closed")

    # switch to Web Speech fallback clears live wrappers
    page.click(opener)
    page.wait_for_selector(bar, timeout=5000)
    page.wait_for_timeout(500)
    n = page.evaluate(WRAP)
    # headless Chrome lists no voices: add a Web Speech option, then choose it (runs the fallback path)
    page.evaluate("""(bar) => { const s = document.querySelector(bar + ' select');
      if (![...s.options].some(o => o.value.startsWith('web:'))) s.append(new Option('קול בדיקה', 'web:test'));
      s.value = 'web:test'; s.dispatchEvent(new Event('change')); }""", bar)
    page.wait_for_timeout(500)
    left = page.evaluate(LEFT)
    check(n > 0 and left == 0, f"{label}: switching to Web Speech fallback leaves no live wrappers (left {left})")
    if page.locator(bar).count():
        page.click(f"{bar} .tts-b[aria-label='סגור']")
    left = page.evaluate(LEFT)
    check(left == 0, f"{label}: closed after fallback, no live wrappers (left {left})")

    # navigation to another page closes the player and restores
    page.click(opener)
    page.wait_for_selector(bar, timeout=5000)
    page.wait_for_timeout(500)
    n = page.evaluate(WRAP)
    page.evaluate("location.hash = '#/home'")
    page.wait_for_timeout(1500)
    left = page.evaluate(LEFT)
    check(n > 0 and left == 0, f"{label}: navigating away removes live-highlight wrappers (left {left})")
    real = [e for e in errors if "favicon" not in e and "Failed to load resource" not in e and "chavruta-source-reader" not in e]
    check(not real, f"{label}: player checks no console/page errors ({real[:3]})")
    browser.close()


    real = [e for e in errors if "favicon" not in e and "Failed to load resource" not in e and "chavruta-source-reader" not in e]
    check(not real, f"{label}: no console/page errors ({real[:3]})")
    browser.close()


def main() -> int:
    with sync_playwright() as pw:
        run(pw, 1280, 800, "desktop")
        run(pw, 390, 844, "mobile")
        run(pw, 1280, 800, "dark")
    print("FAILURES:", len(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
