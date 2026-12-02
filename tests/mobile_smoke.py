#!/usr/bin/env python3
"""PR smoke test: the narrow-screen (<768px) reader layer from mobile.js / mobile.css.

Checks, against the local static site:
  * 390x844: clean reader top bar (ספרייה · title · אא · הקראה), the אא sheet writes the real
    reading preferences, the הקראה mini-player mounts directly under the top bar and closes,
    the "מקורות וקשרים (N)" drawer opens the real sources panel in tabs, no horizontal scroll;
    home shows "המשך קריאה" from the saved reading place and the shelf, research cards hidden.
  * 360x740: drawer tabs and player fit with no horizontal scroll.
  * 1280x800: desktop untouched (no mobile chrome, site header and sources panel in place),
    and shrinking then widening the window restores the desktop layout.

Usage: python3 tests/mobile_smoke.py [base_url]   (default http://127.0.0.1:8765/)
Needs: pip install playwright && python -m playwright install chromium
       (or CHROME_PATH=/path/to/chrome to use an installed browser)
"""
from __future__ import annotations

import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
if not BASE.endswith("/"):
    BASE += "/"
READER = BASE + "index.html#/read/tanya/3401310006"
HOME = BASE + "index.html#/home"

failures: list[str] = []


def check(cond: bool, msg: str) -> None:
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


def new_page(browser, w: int, h: int, errors: list[str]):
    mobile = w < 768
    ctx = browser.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1)
    origin = BASE.rstrip("/")

    def route_handler(route):
        url = route.request.url
        if url.startswith(origin + "/") or url.startswith("data:") or url.startswith("about:"):
            return route.continue_()
        return route.abort()

    ctx.route("**/*", route_handler)
    page = ctx.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    return page


def open_reader(page) -> None:
    page.goto(READER, wait_until="domcontentloaded")
    page.wait_for_selector("#view .ft-body .ft-page", timeout=20000)
    page.wait_for_timeout(400)


def no_hscroll(page) -> bool:
    return page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def mobile_390(browser, errors) -> None:
    page = new_page(browser, 390, 844, errors)
    open_reader(page)
    check(page.is_visible(".m-head .m-top"), "390: clean reader top bar is shown")
    check(not page.is_visible("#top"), "390: site header is hidden in the reader")
    check(page.inner_text(".m-title").strip() != "", "390: short title in the top bar")
    check("#/read" in (page.get_attribute(".m-back", "href") or ""), "390: ספרייה back link points to the library")

    # אא sheet → real reading preferences
    before = page.evaluate("window.chavrutaPreferences.get().font")
    page.click(".m-aa")
    check(page.is_visible(".m-sheet"), "390: אא sheet opens")
    page.click(".m-sheet [aria-label='הגדלת הגופן']")
    check(page.evaluate("window.chavrutaPreferences.get().font") == min(36, before + 1), "390: א+ updates chavrutaPreferences.font")
    page.click(".m-sheet .m-pal >> text=תכלת")
    check(page.evaluate("window.chavrutaPreferences.get().palette") == "techelet", "390: palette chip updates chavrutaPreferences.palette")
    page.click(".m-sheet .m-chip >> text=כהה")
    check(page.evaluate("document.documentElement.dataset.theme") == "dark", "390: dark mode applies")
    page.click(".m-sheet .m-chip >> text=הערות שוליים")
    check(page.evaluate("document.documentElement.dataset.mNotes") == "off", "390: footnotes toggle hides notes")
    page.click(".m-sheet .m-chip >> text=הערות שוליים")
    page.click(".m-sheet .m-chip >> text=איפוס")
    check(page.evaluate("window.chavrutaPreferences.get().font") == 21 and page.evaluate("window.chavrutaPreferences.get().palette") == "sefer", "390: reset restores defaults")
    page.click(".m-sheet .m-x")
    check(not page.is_visible(".m-sheet"), "390: אא sheet closes")

    # הקראה mini-player under the top bar
    if page.evaluate("typeof Tts === 'object' && !!Tts.supported"):
        page.click(".m-top .m-tts")
        page.wait_for_selector(".m-tts-host .tts", timeout=5000)
        gap = page.evaluate("document.querySelector('.m-tts-host .tts').getBoundingClientRect().top - document.querySelector('.m-top').getBoundingClientRect().bottom")
        check(abs(gap) <= 2, f"390: mini-player opens directly under the top bar (gap {gap:.1f}px)")
        check(page.get_attribute(".m-top .m-tts", "aria-pressed") == "true", "390: הקראה button shows pressed")
        for label in ("פסקה קודמת", "פסקה הבאה"):
            check(page.is_visible(f".m-tts-host .tts-b[aria-label='{label}']"), f"390: player has {label}")
        check(page.is_visible(".m-tts-host input[type=range]") and page.is_visible(".m-tts-host select"), "390: player has speed and voice")
        check(page.locator(".m-tts-host .tts-em").count() >= 3, "390: player has הטעמה, highlight and auto-scroll toggles")
        check(no_hscroll(page), "390: no horizontal scroll with the player open")
        page.click(".m-tts-host .tts-b[aria-label='סגור']")
        check(page.locator(".tts").count() == 0, "390: player closes")
        check(page.get_attribute(".m-top .m-tts", "aria-pressed") == "false", "390: הקראה button unpressed after close")
    else:
        print("skip speechSynthesis not available in this browser")

    # מקורות וקשרים drawer
    page.wait_for_function("/\\(\\d/.test(document.querySelector('.m-src-btn').textContent)", timeout=20000)
    page.click(".m-src-btn")
    check(page.is_visible(".m-drawer"), "390: sources drawer opens")
    check(page.locator(".m-drawer details.ft-sources").count() == 1 and page.locator("#view details.ft-sources").count() == 0, "390: drawer shows the real sources panel")
    tabs = page.locator(".m-tab")
    check(tabs.count() >= 2 and tabs.last.inner_text().strip() == "בזמן ובסריקה", "390: drawer has section tabs and בזמן ובסריקה")
    check(no_hscroll(page), "390: no horizontal scroll with the drawer open")
    page.keyboard.press("Escape")
    check(not page.is_visible(".m-drawer"), "390: Escape closes the drawer")

    # Home: continue reading + shelf
    page.goto(HOME, wait_until="domcontentloaded")
    page.wait_for_selector(".m-home .m-shelf li", timeout=20000)
    check("tanya" in (page.get_attribute(".m-resume", "href") or ""), "390: home shows המשך קריאה from the saved reading place")
    check(not page.is_visible(".h-entries"), "390: research cards are hidden on the mobile home")
    check(page.locator(".m-links a[href*='#/tree']").count() == 1, "390: tree/time stays reachable from a clean link")
    check(no_hscroll(page), "390: home has no horizontal scroll")
    page.context.close()


def refs_open_digital(browser, errors, w: int, h: int) -> None:
    """Reference links go to the digital text (view=text) even when the saved layout is scan."""
    page = new_page(browser, w, h, errors)
    page.add_init_script("try { localStorage.setItem('chavruta-reader-layout-v1', 'scan'); } catch (_) {}")
    page.goto(READER, wait_until="domcontentloaded")
    page.wait_for_selector("#view .ft-body .ft-page", state="attached", timeout=20000)
    page.wait_for_timeout(600)
    stage = lambda: page.evaluate("(document.querySelector('.ft-stage')?.className.match(/\\bis-(text|split|scan)\\b/) || [])[1] || ''")
    check(stage() == "scan", f"{w}: reader starts in saved scan mode (got {stage() or 'none'})")
    cites = page.eval_on_selector_all("#view a.ft-cite, .ft-sources a.ft-cite", "els => els.map(a => a.getAttribute('href'))")
    check(all("view=text" in x for x in cites), f"{w}: in-text citation links open the text view ({len(cites)} links)")
    if w < 768:
        page.wait_for_function("/\\(\\d/.test(document.querySelector('.m-src-btn').textContent)", timeout=20000)
        page.click(".m-src-btn")
    else:
        page.click("#view details.ft-sources > summary")
    page.wait_for_selector(".ft-sources .ft-src-item a[href^='#/read/']", timeout=20000)
    hrefs = page.eval_on_selector_all(".ft-sources a[href^='#/read/']", "els => els.map(a => a.getAttribute('href'))")
    check(len(hrefs) > 0 and all("view=text" in x for x in hrefs), f"{w}: every internal reference link in the panel carries view=text ({len(hrefs)} links)")
    check(not any(("view=scan" in x or "view=split" in x) for x in hrefs), f"{w}: no reference link carries view=scan/split")
    page.click(".ft-sources .ft-src-item a[href^='#/read/']")
    page.wait_for_function("/view=text/.test(location.hash)", timeout=10000)
    page.wait_for_selector("#view .ft-body .ft-page", timeout=20000)
    page.wait_for_timeout(500)
    check(stage() in ("text", ""), f"{w}: following a reference from scan mode opens the text view (got {stage() or 'no scan pane'})")
    check(page.evaluate("localStorage.getItem('chavruta-reader-layout-v1')") == "scan", f"{w}: the saved layout preference is not overwritten")
    page.context.close()


def search_digital_first(browser, errors, w: int, h: int) -> None:
    """Search: digital text first by default, a small digital / scans / all switch, scan-only rows labelled."""
    page = new_page(browser, w, h, errors)
    page.goto(BASE + "index.html#/search?q=" + "תניא", wait_until="domcontentloaded")
    page.wait_for_selector(".src-results .src-bar", timeout=30000)
    chips = page.eval_on_selector_all(".src-bar .fchip", "els => els.map(e => [e.firstChild.textContent, e.getAttribute('aria-pressed'), e.querySelector('small').textContent])")
    check([c[0] for c in chips] == ["טקסט דיגיטלי", "סריקות", "הכול"], f"{w}: search shows the digital / scans / all switch")
    check(chips[0][1] == "true", f"{w}: digital text is the default selection")
    check(page.locator(".src-results .src-badge").count() == 0 and page.locator(".src-results a.ft-in").count() > 0, f"{w}: default list has only digital text rows (no scan label)")
    hrefs = page.eval_on_selector_all(".src-results a.ft-in", "els => els.map(a => a.getAttribute('href'))")
    check(all("view=text" in x for x in hrefs), f"{w}: digital results open the text view ({len(hrefs)} links)")
    check(not page.eval_on_selector_all(".src-results table a[aria-haspopup='dialog']:not(.ft-src)", "els => els.length"), f"{w}: no scan link among the digital results")
    page.click(".src-bar .fchip >> text=סריקות")
    check(page.locator(".src-results a.ft-in").count() == 0 and page.locator(".src-results .src-badge").count() > 0, f"{w}: scans filter lists only scan-only rows, each labelled סריקה")
    page.click(".src-bar .fchip >> text=הכול")
    first_kinds = page.eval_on_selector_all(".src-results tbody tr", "rows => rows.map(r => r.querySelector('a.ft-in') ? 'd' : r.querySelector('.src-badge') ? 's' : 'o').join('')")
    check(first_kinds.lstrip("d").find("d") == -1 and first_kinds.startswith("d"), f"{w}: in 'all' every digital row comes before the scans")
    check(no_hscroll(page), f"{w}: search results have no horizontal scroll")
    page.context.close()


def notes_default_open(browser, errors, w: int, h: int) -> None:
    """Footnotes of the digital edition are open by default; on mobile אא can turn them off."""
    page = new_page(browser, w, h, errors)
    page.goto(BASE + "index.html#/read/pelach-harimon/4801940076", wait_until="domcontentloaded")
    page.wait_for_selector("#view .ft-page .ft-notes", timeout=30000)
    page.wait_for_timeout(500)
    check(page.evaluate("document.querySelectorAll('#view .ft-notes').length > 0 && [...document.querySelectorAll('#view .ft-notes')].every(d => d.open)"), f"{w}: footnotes are open by default")
    check(page.is_visible("#view .ft-notes .ft-note"), f"{w}: footnote text is visible without a click")
    if w < 768:
        page.click(".m-aa")
        page.click(".m-sheet .m-chip >> text=הערות שוליים")
        page.click(".m-sheet .m-x")
        check(not page.is_visible("#view .ft-notes .ft-note"), f"{w}: אא footnotes toggle turns them off")
        page.click(".m-aa")
        page.click(".m-sheet .m-chip >> text=הערות שוליים")
        page.click(".m-sheet .m-x")
        check(page.is_visible("#view .ft-notes .ft-note"), f"{w}: אא footnotes toggle turns them back on")
    page.context.close()


def mobile_360(browser, errors) -> None:
    page = new_page(browser, 360, 740, errors)
    open_reader(page)
    if page.evaluate("typeof Tts === 'object' && !!Tts.supported"):
        page.click(".m-top .m-tts")
        page.wait_for_selector(".m-tts-host .tts", timeout=5000)
        check(no_hscroll(page), "360: no horizontal scroll with the player open")
        page.click(".m-tts-host .tts-b[aria-label='סגור']")
    page.wait_for_function("/\\(\\d/.test(document.querySelector('.m-src-btn').textContent)", timeout=20000)
    page.click(".m-src-btn")
    inside = page.evaluate("""(() => { const d = document.querySelector('.m-drawer').getBoundingClientRect();
      return [...document.querySelectorAll('.m-tab')].every(t => { const r = t.getBoundingClientRect(); return r.left >= d.left - 1 && r.right <= d.right + 1; }); })()""")
    check(inside, "360: drawer tabs wrap inside the screen")
    check(no_hscroll(page), "360: no horizontal scroll with the drawer open")
    page.context.close()


def desktop_1280(browser, errors) -> None:
    page = new_page(browser, 1280, 800, errors)
    open_reader(page)
    check(page.locator(".m-head, .m-bot, .m-drawer, .m-sheet").count() == 0, "1280: no mobile chrome on desktop")
    check(page.is_visible("#top") and page.is_visible("#view .ft-tools"), "1280: site header and reader tools are shown")
    check(page.locator("#view details.ft-sources").count() == 1, "1280: sources panel stays in the page")
    check("m-on" not in (page.get_attribute("html", "class") or ""), "1280: mobile layer is off")
    # narrow → wide: the layer tears down and the sources panel returns to the page
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_selector(".m-head", timeout=5000)
    page.wait_for_function("!document.querySelector('#view details.ft-sources')", timeout=5000)
    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_function("!document.querySelector('.m-head')", timeout=5000)
    check(page.locator("#view details.ft-sources").count() == 1, "1280: sources panel restored after widening")
    check(page.is_visible("#top"), "1280: site header restored after widening")
    page.goto(HOME, wait_until="domcontentloaded")
    page.wait_for_selector(".h-entries", timeout=20000)
    page.wait_for_timeout(300)
    check(page.is_visible(".h-entries") and page.locator(".m-home").count() == 0, "1280: home keeps the full research cards")
    page.context.close()


def main() -> int:
    errors: list[str] = []
    with sync_playwright() as p:
        kw = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"):
            kw["executable_path"] = os.environ["CHROME_PATH"]
        browser = p.chromium.launch(**kw)
        try:
            mobile_390(browser, errors)
            mobile_360(browser, errors)
            refs_open_digital(browser, errors, 390, 844)
            refs_open_digital(browser, errors, 1280, 800)
            search_digital_first(browser, errors, 360, 740)
            search_digital_first(browser, errors, 1280, 800)
            notes_default_open(browser, errors, 390, 844)
            notes_default_open(browser, errors, 1280, 800)
            desktop_1280(browser, errors)
        finally:
            browser.close()
    for e in errors:
        print("page error:", e)
    if errors:
        failures.append(f"{len(errors)} page error(s)")
    if failures:
        print(f"\n{len(failures)} failure(s)")
        return 1
    print("\nmobile smoke: all checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
