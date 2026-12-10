#!/usr/bin/env python3
"""PR smoke test: every link to a text that has a digital edition opens the in-site reader (#/read/...).

The reader map (data/text/map.js) is held back for a few seconds, so pages that render before it loads
must still upgrade their links once it arrives. Off-origin requests are blocked.

Usage: python3 tests/links_smoke.py [base_url]   (default http://127.0.0.1:8765/)
"""
from __future__ import annotations

import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
if not BASE.endswith("/"):
    BASE += "/"
HOLD_MAP_S = 4

# (hash, minimum number of in-site reader links expected on the page)
PAGES = [
    ("#/topics/%D7%90%D7%91%D7%90%20%D7%95%D7%90%D7%9E%D7%90", 5),          # מפתח: אבא ואמא
    ("#/tree/k/p/%D7%91%D7%A8%D7%90%D7%A9%D7%99%D7%AA", 20),                 # קבלה לפי פרשה
    ("#/tree/m/%D7%9E%D7%95%D7%A2%D7%93/%D7%A4%D7%A1%D7%97", 20),            # מפה: פסח
    ("#/tree/r/2", 3),                                                       # אדה״ז בעץ
    ("#/books/b/35", 20),                                                    # סדר הספר (ליקוטי תורה)
    ("#/books/g/s/10", 1),                                                   # ליקוטי תורה: כפתור מהדורה דיגיטלית
    ("#/sources", 20),                                                       # טבלת המקורות
    ("#/biur/G1", 3),                                                        # קישורים בתוך ביאור
    ("#/item/2000500025", 1),                                                # כרטיס פריט
    ("#/read?tab=editions", 7),                                              # מדף המהדורות + מהדורות דיגיטליות נוספות
]

CHECK = r"""() => {
  const view = document.querySelector('#view'); const bad = []; let reader = 0;
  for (const a of view.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#/read/')) { reader++; continue; }
    if (!/chabadlibrary\.org\/books\/\d+/.test(href) || a.closest('.ft-credit') || a.classList.contains('ft-src')) continue;
    if (ftHashFor(href)) bad.push((a.textContent || '').trim().slice(0, 40) + ' -> ' + href);
  }
  return { bad, reader };
}"""


def main() -> int:
    failures: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        try:
            context = browser.new_context(viewport={"width": 1280, "height": 900})
            origin = BASE.rstrip("/")
            held = []

            def route_handler(route):
                url = route.request.url
                if url.startswith(origin + "/"):
                    if "/data/text/map.js" in url:
                        held.append(route)
                        return None
                    return route.continue_()
                if url.startswith("data:") or url.startswith("about:"):
                    return route.continue_()
                return route.abort()

            context.route("**/*", route_handler)
            for hsh, minimum in PAGES:
                page = context.new_page()
                errors: list[str] = []
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.goto(BASE + "index.html" + hsh, wait_until="domcontentloaded")
                start = time.time()
                while time.time() - start < HOLD_MAP_S:
                    page.wait_for_timeout(200)
                while held:
                    held.pop().continue_()
                page.wait_for_function("() => typeof FT !== 'undefined' && FT.ids && FT.ids.size > 0", timeout=30000)
                page.wait_for_timeout(2500)
                res = page.evaluate(CHECK)
                if res["bad"]:
                    failures.append(f"{hsh}: {len(res['bad'])} links leave the site although the text is in the reader, e.g. {res['bad'][:2]}")
                if res["reader"] < minimum:
                    failures.append(f"{hsh}: expected at least {minimum} in-site reader links, got {res['reader']}")
                if errors:
                    failures.append(f"{hsh}: page errors: {errors[:2]}")
                print(f"{hsh}: reader links {res['reader']}, leaking {len(res['bad'])}")
                while held:
                    held.pop().continue_()
                page.close()

            # Every library card that has a digital edition must open the text, even if the
            # last saved reader layout was "scan". צוואת הריב״ש is the regression case.
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.add_init_script("try{localStorage.setItem('chavruta-reader-layout-v1','scan')}catch(e){}")
            page.goto(BASE + "index.html#/read", wait_until="domcontentloaded")
            page.locator(".ft-card").first.wait_for(state="visible", timeout=30000)
            missing = page.evaluate("""() => {
              const bad = [];
              for (const a of document.querySelectorAll('.ft-card')) {
                const href = a.getAttribute('href') || '';
                if (!href.startsWith('#/read/') || !/[?&]view=text(?:&|$)/.test(href))
                  bad.push(((a.querySelector('b')||a).textContent || '').trim().slice(0, 40) + ' -> ' + href);
              }
              return { n: document.querySelectorAll('.ft-card').length, bad };
            }""")
            print(f"#/read library cards: {missing['n']}, without view=text: {len(missing['bad'])}")
            if missing["n"] < 80:
                failures.append(f"library shelf expected at least 80 digital series cards, got {missing['n']}")
            if missing["bad"]:
                failures.append(f"library cards do not open the digital text: {len(missing['bad'])} e.g. {missing['bad'][:3]}")
            card = page.locator(".ft-card", has_text="צוואת הריב")
            if not card.count():
                failures.append("צוואת הריב״ש is missing from the library shelf")
            else:
                card.first.click()
                toc = page.locator(".ft-toc a, .ft-toc-l a").first
                toc.wait_for(state="visible", timeout=30000)
                if "view=text" not in (toc.get_attribute("href") or ""):
                    failures.append("צוואת הריב״ש TOC link lacks view=text")
                toc.click()
                page.locator(".ft-stage").first.wait_for(state="visible", timeout=30000)
                page.wait_for_timeout(1500)
                cls = page.locator(".ft-stage").get_attribute("class") or ""
                body = page.locator(".ft-body")
                print(f"צוואת הריב״ש with saved scan pref: {cls}, text len {len(body.inner_text()) if body.count() else 0}")
                if "is-text" not in cls:
                    failures.append(f"צוואת הריב״ש opened as {cls} although a digital edition exists (saved layout was scan)")
                if not body.count() or len(body.inner_text()) < 100:
                    failures.append("צוואת הריב״ש digital text did not render")
            if errors:
                failures.append("library card page errors: " + " | ".join(errors[:2]))
            page.close()
        finally:
            browser.close()
    if failures:
        raise SystemExit("links_smoke failed:\n" + "\n".join(failures))
    print("links_smoke ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
