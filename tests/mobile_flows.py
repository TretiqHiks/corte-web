"""Every booking entry point and outcome on phones.
usage: python tests/mobile_flows.py [live|local]
live  = https://corte-web.vercel.app, navigation flows only, NEVER submits
local = http://127.0.0.1:3436 demo mode, also submits (success, taken, failed, rebook)"""
import sys
from playwright.sync_api import sync_playwright
MODE = sys.argv[1] if len(sys.argv) > 1 else "local"
BASE = "https://corte-web.vercel.app" if MODE == "live" else "http://127.0.0.1:3436"
UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
DEVICES = {"iphone-390": (390, 844), "android-360": (360, 740)}
R = []
def check(name, cond, extra=""):
    R.append(cond); print(("PASS " if cond else "FAIL ") + name + (" | " + str(extra) if extra else ""))

def in_view(pg, sel):
    return pg.evaluate("(s)=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}", sel)

def to_calendar(a, svc="cut", barber="gyoko"):
    a.locator(f"[data-service='{svc}']").click()
    a.locator(f"[data-barber='{barber}']").click()
    a.locator(".bk-days").wait_for(timeout=15000)

def to_bill(pg, a):
    a.locator(".bk-day:not([disabled]):not(.is-full):not(.is-closed)").nth(1).click(); pg.wait_for_timeout(300)
    a.locator(".bk-time").first.click(); a.locator("#bk-name").wait_for(timeout=8000)

with sync_playwright() as p:
    b = p.chromium.launch()
    for dev, (w, h) in DEVICES.items():
        print(f"--- {dev} ({MODE})")
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA, locale="bg-BG")
        sent = []; errs = []
        def page():
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("request", lambda r: sent.append(r.url) if "/api/book" in r.url else None)
            return pg
        pg = page()
        # 1 hero CTA (after tapping through the intro)
        pg.goto(BASE + "/"); pg.wait_for_timeout(700); pg.mouse.click(w // 2, h // 2); pg.wait_for_timeout(900)
        check(f"{dev}: tap ends the intro", not pg.evaluate("!!document.querySelector('#intro.is-live')"))
        hero = pg.locator(".hero__mob a[href='#booking'], .hero__mob .pill--primary").first
        hero.tap(); pg.wait_for_timeout(1500)
        check(f"{dev}: hero Запази час lands on booking", in_view(pg, "#bk-a"))
        # 2 floating pill
        pg.evaluate("document.querySelector('#team').scrollIntoView()"); pg.mouse.wheel(0, -200); pg.wait_for_timeout(900)   # real scroll so listeners run
        fab = pg.locator("#bookfab")
        check(f"{dev}: floating pill visible mid-page", fab.is_visible() and pg.evaluate("document.getElementById('bookfab').classList.contains('is-on')"))
        fab.tap(); pg.wait_for_timeout(1500)
        check(f"{dev}: floating pill lands on booking and hides", in_view(pg, "#bk-a") and not pg.evaluate("document.getElementById('bookfab').classList.contains('is-on')"))
        # 3 team card CTA preselects barber
        pg.evaluate("document.querySelector('#team').scrollIntoView()"); pg.wait_for_timeout(500)
        pg.locator("[data-book-barber='aleks']").first.tap(); pg.wait_for_timeout(1400)
        a = pg.locator("#bk-a")
        a.locator("[data-service='cut']").tap(); a.locator(".bk-days").wait_for(timeout=15000)
        check(f"{dev}: team card -> service -> straight to calendar with Александър", "Александър" in a.inner_text() or "Алекс" in a.inner_text())
        # 4 menu -> Запази час
        pg.evaluate("scrollTo(0,0)"); pg.wait_for_timeout(500)
        pg.locator("button[aria-controls='menu-overlay']").locator("visible=true").first.tap(); pg.wait_for_timeout(900)
        pg.locator("#menu-overlay a[href*='booking']").locator("visible=true").first.tap(); pg.wait_for_timeout(1500)
        check(f"{dev}: menu Запази час closes menu, lands on booking", in_view(pg, "#bk-a") and not pg.evaluate("document.getElementById('menu-overlay').classList.contains('is-open')"))
        pg.close()
        # 5 full step flow + back links + wash + validation
        pg = page(); pg.goto(BASE + "/#booking"); pg.wait_for_timeout(2500); a = pg.locator("#bk-a")
        check(f"{dev}: #booking link skips the intro", not pg.evaluate("!!document.querySelector('#intro.is-live')"))
        a.locator("[data-service='combo']").tap(); pg.wait_for_timeout(2500)
        check(f"{dev}: first free time shown per barber", a.locator(".bk-wait").count() == 0 and "Първи свободен час" in a.inner_text())
        a.locator("[data-barber='gyoko']").tap(); a.locator(".bk-days").wait_for(timeout=15000)
        to_bill(pg, a)
        check(f"{dev}: bill shows Комбо 15 €", "Комбо" in a.inner_text() and "15" in a.inner_text())
        box = a.locator("#bk-go").bounding_box()
        check(f"{dev}: Запази button on first screen of step 4", box and box["y"] + box["height"] <= h, round(box["y"] + box["height"]) if box else None)
        a.locator("text=ДОБАВИ").first.tap(); pg.wait_for_timeout(300)
        check(f"{dev}: wash added from the bill", "МАХНИ" in a.inner_text().upper())
        a.locator("#bk-go").tap(); pg.wait_for_timeout(400)
        check(f"{dev}: empty submit -> field errors, nothing sent", a.locator("[aria-invalid='true']").count() >= 1 and not sent)
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("123"); a.locator("#bk-go").tap(); pg.wait_for_timeout(400)
        check(f"{dev}: bad phone rejected, nothing sent", a.locator("#bk-phone[aria-invalid='true']").count() == 1 and not sent)
        # change links: service -> beard keeps barber
        a.locator("[data-edit='0']").first.tap(); pg.wait_for_timeout(500)
        a.locator("[data-service='beard']").tap(); pg.wait_for_timeout(1500)
        txt = a.inner_text()
        check(f"{dev}: 'смени' service keeps barber and returns forward", "Брада" in txt and "Гьокай" in txt and a.locator("[data-service]").count() == 0, txt[:80].replace("\n", " / "))
        check(f"{dev}: no JS errors", not errs, errs[:2])
        if MODE == "live":
            check(f"{dev}: live run sent NO booking", not sent); ctx.close(); continue
        pg.close()
        # 6 success + confirmation + rebook
        pg = page(); pg.goto(BASE + "/#booking"); pg.wait_for_timeout(2500); a = pg.locator("#bk-a")
        to_calendar(a); to_bill(pg, a)
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("00359888123456"); a.locator("#bk-go").tap()
        a.locator(".bk-card").wait_for(timeout=8000); pg.wait_for_timeout(800)
        check(f"{dev}: booking confirmed (00359 number accepted)", a.locator(".bk-card").count() == 1)
        check(f"{dev}: confirmation's main actions (calendar, directions) on first screen", pg.evaluate("(()=>{const bs=[...document.querySelectorAll('.bk-card a, .bk-card button')].slice(0,2);return bs.length===2&&bs.every(b=>b.getBoundingClientRect().bottom<=innerHeight+2)})()"))
        pg.reload(); pg.wait_for_timeout(2500); a = pg.locator("#bk-a")
        check(f"{dev}: returning visitor sees 'Пак при…' card", "Пак при" in a.inner_text())
        a.locator("[data-rebook-yes]").first.tap(); a.locator(".bk-days").wait_for(timeout=10000)
        to_bill(pg, a)
        check(f"{dev}: rebook prefills name and phone", a.locator("#bk-name").input_value() == "Иван" and a.locator("#bk-phone").input_value() != "")
        pg.evaluate("localStorage.clear()"); pg.close()
        # 7 taken
        pg = page(); pg.goto(BASE + "/?fail=taken#booking"); pg.wait_for_timeout(2500); a = pg.locator("#bk-a")
        to_calendar(a); to_bill(pg, a); lost = a.locator(".bk-bill, .bk-h").first.inner_text()
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456"); a.locator("#bk-go").tap(); pg.wait_for_timeout(2500)
        check(f"{dev}: taken -> back to calendar with message", "току-що взе" in a.inner_text() and a.locator(".bk-days").count() == 1)
        a.locator(".bk-time").first.tap(); a.locator("#bk-name").wait_for(timeout=8000)
        check(f"{dev}: after taken, name/phone kept", a.locator("#bk-name").input_value() == "Иван")
        pg.close()
        # 8 failed
        pg = page(); pg.goto(BASE + "/?fail=failed#booking"); pg.wait_for_timeout(2500); a = pg.locator("#bk-a")
        to_calendar(a); to_bill(pg, a)
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456"); a.locator("#bk-go").tap(); pg.wait_for_timeout(2500)
        err_ok = pg.evaluate("(()=>{const e=document.querySelector('#bk-a a[href^=\"tel:\"]');const g=document.getElementById('bk-go');if(!e||!g)return false;const r=e.getBoundingClientRect(),q=g.getBoundingClientRect();return r.top<q.top&&r.bottom>0&&q.bottom<=innerHeight})()")
        check(f"{dev}: failed -> message + phone link above button, both visible", err_ok)
        pg.close()
        # 9 slots fail to load
        pg = page(); pg.goto(BASE + "/#booking"); pg.wait_for_timeout(2500)
        pg.evaluate("() => { window.CorteBooking.getSlots = () => Promise.reject(new Error('down')); }")
        a = pg.locator("#bk-a"); a.locator("[data-service='combo']").tap(); pg.wait_for_timeout(2000)
        check(f"{dev}: slots down -> call button + Опитай пак", a.locator("a[href^='tel:']").count() >= 1 and "опитай пак" in a.inner_text().lower())
        pg.close()
        # 10 portfolio -> booking
        pg = page(); pg.goto(BASE + "/portfolio.html"); pg.wait_for_timeout(2000)
        it = pg.locator(".pcoll__item").nth(1); it.scroll_into_view_if_needed(); pg.wait_for_timeout(500); it.tap(); pg.wait_for_timeout(800)
        pg.locator(".lightbox a[href*='booking']").first.tap(); pg.wait_for_timeout(2500)
        check(f"{dev}: portfolio photo -> Искам тази -> booking, no intro", "index.html" in pg.url or pg.url.endswith("/#booking") and in_view(pg, "#bk-a"), pg.url)
        check(f"{dev}: no JS errors (local)", not errs, errs[:2])
        ctx.close()
    print(f"{sum(R)}/{len(R)} passed")
