"""Booking with slow or failing free-times loads (F-01, F-02, F-10).

Usage:  PYTHONIOENCODING=utf-8 python tests/booking_slow_slots.py
Needs the local server: http://127.0.0.1:3436 (process-compose corte-site), demo data.
getSlots is wrapped in the page so every call resolves 1.2 s late (or rejects, for F-02).
Prints PASS/FAIL per check and exits non-zero on any failure.
"""
import sys
from playwright.sync_api import sync_playwright

A_URL = "http://127.0.0.1:3436/index.html"
results = []

SLOW = """() => { const B = window.CorteBooking, g = B.__orig || B.getSlots; B.__orig = g;
  B.getSlots = function () { const a = arguments; return new Promise(r => setTimeout(() => r(g.apply(B, a)), 1200)); }; }"""
FAIL = """() => { const B = window.CorteBooking, g = B.__orig || B.getSlots; B.__orig = g;
  B.getSlots = function () { return new Promise((_, no) => setTimeout(() => no(new Error('slots 502')), 200)); }; }"""
RESTORE = "() => { const B = window.CorteBooking; if (B.__orig) B.getSlots = B.__orig; }"


def check(name, cond):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name)


def open_page(browser):
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(A_URL)
    page.wait_for_function("window.CorteBooking && document.querySelector('#bk-a .bk-svc__row')")
    return page, errs


def to_section(page):
    page.evaluate("document.getElementById('booking').scrollIntoView()")
    return page.locator("#bk-a")


def heading(a):
    return a.locator(".bk-h").inner_text().lower()


def run(browser):
    # 1. team-card "Запази час" first, then a service whose times are not cached yet
    page, errs = open_page(browser)
    page.evaluate(SLOW)
    a = to_section(page)
    page.evaluate("document.querySelector('[data-book-barber=\"aleks\"]').click()")
    page.wait_for_timeout(300)
    a.locator("[data-service='beard']").click()
    page.wait_for_timeout(500)
    check("F-01 team card: no error while the times are loading", not errs)
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=5000)
    check("F-01 team card: lands on the calendar with a day picked", heading(a).startswith("кога") and a.locator(".bk-time").count() + a.locator(".bk-none").count() > 0)
    check("F-01 team card: no page errors", not errs)
    page.context.close()

    # 2. full flow to the bill, then "Смени" on the service -> a different duration
    page, errs = open_page(browser)
    a = to_section(page)
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=3000)
    a.locator("[data-barber='gyoko']").click()
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
    a.locator(".bk-time").first.click()
    a.locator("#bk-name").wait_for(timeout=3000)
    page.evaluate(SLOW)
    a.locator(".bk-bill [data-edit='0']").click()
    a.locator("[data-service='combo']").click()
    page.wait_for_timeout(500)
    check("F-01 bill Смени: no error while the times are loading", not errs)
    page.wait_for_timeout(1800)
    h = heading(a)
    check("F-01 bill Смени: lands on the calendar or the form", h.startswith("кога") or h.startswith("как да"))
    check("F-01 bill Смени: no page errors", not errs)
    page.context.close()

    # 3. F-02: times fail to load -> phone + retry, never "пълно"; retry recovers
    page, errs = open_page(browser)
    page.evaluate(FAIL)
    a = to_section(page)
    a.locator("[data-service='beard']").click()
    a.locator(".bk-fail").wait_for(timeout=4000)
    txt = a.inner_text().replace("\u00a0", " ")   # the number is joined with no-break spaces (PVIS-06)
    check("F-02: error state with the phone number", "089 614 6141" in txt and a.locator(".bk-fail a[href='tel:+359896146141']").count() == 1)
    check("F-02: no 'пълно' / 'Този ден съм пълен' on unloaded data", "пълно" not in txt and "пълен" not in txt)
    page.evaluate(RESTORE)
    a.locator("[data-retry]").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=4000)
    check("F-02: Опитай пак loads the times", a.locator(".bk-fail").count() == 0 and "свободен час" in a.inner_text().lower())
    check("F-02: no page errors", not errs)
    page.context.close()

    # 4. F-10: keyboard focus survives re-renders (day, time)
    page, errs = open_page(browser)
    a = to_section(page)
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=3000)
    a.locator("[data-barber='gyoko']").click()
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
    day = a.locator(".bk-day:not([disabled]):not([aria-pressed='true'])").first
    idx = day.get_attribute("data-day")
    day.focus(); page.keyboard.press("Enter")
    page.wait_for_timeout(100)
    check("F-10: Enter on a day keeps focus on that day",
          page.evaluate("document.activeElement && document.activeElement.dataset.day") == idx)
    page.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        br = p.chromium.launch()
        run(br)
        br.close()
    bad = [n for n, ok in results if not ok]
    print("%d/%d passed" % (len(results) - len(bad), len(results)))
    sys.exit(1 if bad else 0)
