"""Browser flow checks for the booking views.

Usage:  python tests/booking_e2e.py
Needs the local server: http://127.0.0.1:3436 (process-compose corte-site).
Prints PASS/FAIL per check (ASCII only) and exits non-zero on any failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3436"
A_URL = BASE + "/index.html"
results = []


def check(name, cond):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name)


def new_page(browser, url, reduced=False, mem=None):
    ctx = browser.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce" if reduced else "no-preference")
    if mem is not None:
        ctx.add_init_script("localStorage.setItem('corte.booking.last', %r)" % mem)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(url)
    return page, errs


def a_section(page):
    page.evaluate("document.getElementById('booking').scrollIntoView()")
    page.wait_for_selector("#bk-a .bk-svc__row")
    return page.locator("#bk-a")


def a_to_form(a, page, barber="gyoko"):
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='%s']" % barber).wait_for(timeout=3000)
    a.locator("[data-barber='%s']" % barber).click()
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
    a.locator(".bk-time").first.click()
    a.locator("#bk-name").wait_for(timeout=3000)


def run_a(browser):
    page, errs = new_page(browser, A_URL)
    a = a_section(page)
    check("A: services listed (3)", a.locator(".bk-svc__row").count() == 3)
    check("A: no old price section", page.locator("#menu-section").count() == 0)
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=3000)
    check("A: service tap advances to barber step", a.locator(".bk-h").inner_text().lower().startswith("при кого"))
    a.locator("[data-barber='gyoko']").click()
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
    check("A: clip then day row with a day preselected", a.locator(".bk-day[aria-pressed='true']").count() == 1)
    a.locator(".bk-time").first.click()
    a.locator("#bk-name").wait_for(timeout=3000)
    check("A: time tap advances to form", True)
    # F-24: the button stays enabled; a tap with empty fields shows an error under each field
    a.locator("#bk-name").fill(""); a.locator("#bk-phone").fill("")
    a.locator("#bk-go").click()
    page.wait_for_timeout(150)
    check("A: empty submit -> enabled button, both field errors, still on form",
          (not a.locator("#bk-go").is_disabled()) and "Напиши името си" in a.locator("#bk-name-hint").inner_text()
          and "0888 123 456" in a.locator("#bk-hint").inner_text() and a.locator(".bk-card").count() == 0)
    a.locator("#bk-name").fill("Иван")
    a.locator("#bk-phone").fill("0888123456")
    go = a.locator("#bk-go")
    check("A: button enabled + labelled", (not go.is_disabled()) and "ЗАПАЗИ ·" in go.inner_text().upper() and ":" in go.inner_text())
    check("A: bill shows service, barber, total", a.locator(".bk-bill__row").count() >= 2 and "Гьокай" in a.locator(".bk-bill").inner_text() and a.locator(".bk-bill__tot").count() == 1)
    go.dblclick()
    a.locator(".bk-card").wait_for(timeout=4000)
    check("A: double tap -> exactly one card", a.locator(".bk-card").count() == 1)
    check("A: card speaks", "Ще те чакам" in a.locator(".bk-card__say").inner_text())
    check("A: no page errors (main flow)", not errs)

    page.reload()
    a = a_section(page)
    check("A: rebook card after reload", a.locator("[data-rebook-yes]").count() == 1)
    check("A: name prefilled from memory", page.evaluate("JSON.parse(localStorage.getItem('corte.booking.last')).name") == "Иван")
    a.locator("[data-rebook-yes]").click()
    a.locator(".bk-time").first.wait_for(timeout=3000)
    check("A: rebook Da jumps to times", a.locator(".bk-dl").count() == 2)
    page.reload()
    a = a_section(page)
    a.locator("[data-forget]").click()
    check("A: Не си ти? clears memory", a.locator("[data-rebook-yes]").count() == 0 and page.evaluate("localStorage.getItem('corte.booking.last')") is None)

    # Review focus 2: service change after time
    a_to_form(a, page)
    a.locator("[data-edit='0']").click()
    a.locator("[data-service='combo']").click()
    page.wait_for_timeout(900)
    h = a.locator(".bk-h").inner_text().lower()
    check("A: switching to combo keeps only a valid time",
          (h.startswith("кога") and a.locator(".bk-time[aria-pressed='true']").count() == 0) or h.startswith("как да"))
    page.context.close()

    # taken
    page, errs = new_page(browser, A_URL + "?fail=taken")
    a = a_section(page)
    a_to_form(a, page)
    a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456")
    a.locator("#bk-go").click()
    a.locator(".bk-line").wait_for(timeout=4000)
    check("A: taken -> back on times with the line", "току-що взе" in a.locator(".bk-line").inner_text())
    a.locator(".bk-time").first.click()
    a.locator("#bk-name").wait_for(timeout=3000)
    check("A: taken keeps name", a.locator("#bk-name").input_value() == "Иван")
    page.context.close()

    # failed
    page, errs = new_page(browser, A_URL + "?fail=failed")
    a = a_section(page)
    a_to_form(a, page)
    a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456")
    a.locator("#bk-go").click()
    a.locator(".bk-err").wait_for(timeout=4000)
    check("A: failed -> WhatsApp message, button active", "WhatsApp" in a.locator(".bk-err").inner_text() and not a.locator("#bk-go").is_disabled())
    # PUX-15: the message sits above the button and offers a call too
    check("A: failed message above the button, with a tel: link",
          page.evaluate("document.querySelector('.bk-err').getBoundingClientRect().bottom <= document.getElementById('bk-go').getBoundingClientRect().top")
          and a.locator(".bk-err a[href='tel:+359896146141']").count() == 1)
    page.context.close()

    # phone UX pass 2026-12-19: name "next" key, wash on the bill, 00359 numbers
    page, errs = new_page(browser, A_URL)
    a = a_section(page)
    a_to_form(a, page)
    a.locator("#bk-phone").fill("")
    a.locator("#bk-name").fill("Иван"); a.locator("#bk-name").press("Enter"); page.wait_for_timeout(150)
    check("A: Enter in name moves to phone, no phone error (PUX-06)",
          page.evaluate("document.activeElement.id") == "bk-phone" and a.locator("#bk-phone").get_attribute("aria-invalid") is None
          and a.locator("#bk-hint").inner_text() == "" and a.locator(".bk-card").count() == 0)
    a.locator(".bk-bill__wash").click(); page.wait_for_timeout(150)
    check("A: wash switched on from the bill, name kept (PUX-05)",
          a.locator(".bk-bill__wash").get_attribute("aria-pressed") == "true" and a.locator("#bk-name").input_value() == "Иван")
    a.locator("#bk-phone").fill("00359 888 123 456"); a.locator("#bk-go").click()
    a.locator(".bk-card").wait_for(timeout=4000)
    check("A: 00359 number books, wash on the card (PUX-19)", "измиване" in a.locator(".bk-card").inner_text())
    check("A: price never splits from the euro sign (PUX-17)", "12\u00a0€" in a.locator(".bk-card").inner_text())
    check("A: phone pass, no page errors", not errs)
    page.context.close()

    # reduced motion: no clip wait
    page, errs = new_page(browser, A_URL, reduced=True)
    a = a_section(page)
    a.locator("[data-service='beard']").click()
    a.locator("[data-barber='aleks']").wait_for(timeout=3000)
    a.locator("[data-barber='aleks']").click()
    a.locator(".bk-day").first.wait_for(timeout=1500)
    check("A: reduced motion advances without the clip", True)
    page.context.close()

    # corrupt memory
    page, errs = new_page(browser, A_URL, mem="{bad json")
    a = a_section(page)
    check("A: corrupt memory ignored", a.locator(".bk-svc__row").count() == 3 and a.locator("[data-rebook-yes]").count() == 0 and not errs)

    # team card preset
    page.evaluate("document.querySelector('[data-book-barber=\"aleks\"]').click()")
    page.wait_for_timeout(400)
    a.locator("[data-service='cut']").click()
    a.locator(".bk-day").first.wait_for(timeout=3000)
    check("A: team-card link presets Алекс, skips barber step", "Александър" in a.locator(".bk-done").inner_text())
    page.context.close()

    # --- review fixes ---
    # I1: time tap then a quick day tap must not advance to a form with no time
    page, errs = new_page(browser, A_URL)
    a = a_section(page)
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=3000)
    a.locator("[data-barber='gyoko']").click()
    a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
    page.evaluate("""() => { const r = document.getElementById('bk-a');
        r.querySelector('.bk-time').click();
        const d = [...r.querySelectorAll('.bk-day:not([disabled])')].find(x => x.getAttribute('aria-pressed') !== 'true');
        d.click(); }""")
    page.wait_for_timeout(700)
    check("FIX I1: quick day tap after a time stays on the times", a.locator(".bk-h").inner_text().lower().startswith("кога"))
    page.context.close()

    # I2: reduced motion, pick barber then Смени on service within 400 ms -> stay on service step
    page, errs = new_page(browser, A_URL, reduced=True)
    a = a_section(page)
    a.locator("[data-service='cut']").click()
    a.locator("[data-barber='gyoko']").wait_for(timeout=3000)
    page.evaluate("""() => { const r = document.getElementById('bk-a');
        r.querySelector('[data-barber="gyoko"]').click();
        r.querySelector('[data-edit="0"]').click(); }""")
    page.wait_for_timeout(1500)
    check("FIX I2: reduced-motion leftover timer does not jump ahead", a.locator(".bk-h").inner_text().lower().startswith("какво"))
    page.context.close()

    # M1: switching to combo on a day with no combo starts lands on a day that has room
    page, errs = new_page(browser, A_URL)
    a = a_section(page)
    # shift the sample clock until such a day falls inside the 14-day window
    found = page.evaluate("""async () => { const B = window.CorteBooking;
        for (let k = 0; k < 120; k++) {
          const now = new Date(); now.setHours(8, 0, 0, 0); now.setDate(now.getDate() + k);
          B._now = () => new Date(now);
          const t = new Date(now); t.setHours(0,0,0,0);
          for (const id of ['gyoko', 'aleks']) {
            const cut = await B.getSlots(id, t, 14, 30), combo = await B.getSlots(id, t, 14, 60);
            const i = cut.findIndex((d, j) => d.starts.length && !combo[j].starts.length);
            if (i >= 0) return [id, i]; } }
        return null; }""")
    if not found:
        check("FIX M1: found a qualifying day", False)
    else:
        bid, idx = found
        a.locator("[data-service='cut']").click()
        a.locator("[data-barber='%s']" % bid).wait_for(timeout=3000)
        a.locator("[data-barber='%s']" % bid).click()
        a.locator(".bk-day[aria-pressed='true']").wait_for(timeout=6000)
        a.locator("[data-day='%d']" % idx).click()
        a.locator(".bk-time").first.click()
        a.locator("#bk-name").wait_for(timeout=3000)
        a.locator("[data-edit='0']").click()
        a.locator("[data-service='combo']").click()
        page.wait_for_timeout(900)
        check("FIX M1: after service change the selected day has free times", a.locator(".bk-time").count() > 0)
    page.context.close()

    # M6: team card for Алекс while memory says Гьоко -> no Гьоко rebook, Алекс shown
    page, errs = new_page(browser, A_URL, mem='{"serviceId":"cut","wash":false,"barberId":"gyoko","name":"Иван","phone":"0888123456"}')
    a = a_section(page)
    page.evaluate("document.querySelector('[data-book-barber=\"aleks\"]').click()")
    page.wait_for_timeout(400)
    txt = a.inner_text()
    check("FIX M6: preset Алекс hides Гьоко rebook and shows Алекс", a.locator("[data-rebook-yes]").count() == 0 and "Александър" in txt)
    page.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        br = p.chromium.launch()
        run_a(br)
        br.close()
    bad = [n for n, ok in results if not ok]
    print("%d/%d passed" % (len(results) - len(bad), len(results)))
    sys.exit(1 if bad else 0)
