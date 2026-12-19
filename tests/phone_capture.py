"""Every phone screen of the site, replayable.
usage: python tests/phone_capture.py <out_dir> [base_url]
Captures, per device: the home page scrolled one screen at a time, the menu, every booking
state (incl. rebook, taken slot, failed submit, form errors, done), portfolio and privacy
pages scrolled screen by screen. Writes manifest.json + index.html gallery into out_dir."""
import sys, os, json, html
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; BASE = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:3436"
os.makedirs(OUT, exist_ok=True)
UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
      "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
DEVICES = {"iphone-390": {"width": 390, "height": 844, "dpr": 2}, "android-360": {"width": 360, "height": 740, "dpr": 2}}
manifest = []


def shot(pg, dev, name, route, note):
    f = f"{dev}/{name}.png"
    pg.screenshot(path=os.path.join(OUT, f))
    manifest.append({"file": f, "device": dev, "name": name, "route": route, "note": note})


def walk(pg, dev, prefix, route, settle=900):
    """scroll one viewport at a time to the bottom"""
    h = pg.evaluate("innerHeight"); y = 0; i = 0
    while True:
        pg.evaluate(f"window.scrollTo(0,{y})"); pg.wait_for_timeout(settle)
        shot(pg, dev, f"{prefix}-{i:02d}", route, f"scrolled to {y}px")
        total = pg.evaluate("document.documentElement.scrollHeight")
        if y + h >= total - 2 or i > 40: break
        y += int(h * 0.9); i += 1


def to_booking(pg):
    pg.evaluate("document.querySelector('#bk-a').scrollIntoView()"); pg.evaluate("scrollBy(0,-80)"); pg.wait_for_timeout(500)


with sync_playwright() as p:
    b = p.chromium.launch()
    for dev, d in DEVICES.items():
        os.makedirs(os.path.join(OUT, dev), exist_ok=True)
        ctx = b.new_context(viewport={"width": d["width"], "height": d["height"]}, device_scale_factor=d["dpr"],
                            is_mobile=True, has_touch=True, user_agent=UA, locale="bg-BG")
        pg = ctx.new_page()
        # 1. home page, intro then screen by screen
        pg.goto(BASE + "/index.html"); pg.wait_for_timeout(600); shot(pg, dev, "00-intro", "/", "0.6s after load (intro)")
        pg.wait_for_timeout(4000); shot(pg, dev, "01-hero", "/", "after intro")
        walk(pg, dev, "10-home", "/")
        # 2. menu
        pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(600)
        pg.locator("[aria-controls='menu-overlay'], .menu-btn, button[aria-label*='еню']").locator("visible=true").first.click()
        pg.wait_for_timeout(1200); shot(pg, dev, "20-menu", "/", "menu open")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(600)
        # 3. booking, every state (demo data on localhost)
        pg.goto(BASE + "/index.html#booking"); pg.wait_for_timeout(3000); a = pg.locator("#bk-a"); to_booking(pg)
        shot(pg, dev, "30-bk-1-service", "/#booking", "step 1")
        a.locator("[data-wash]").click(); pg.wait_for_timeout(300); shot(pg, dev, "31-bk-1-wash", "/#booking", "wash ticked")
        a.locator("[data-service='cut']").click(); pg.wait_for_timeout(1300); to_booking(pg)
        shot(pg, dev, "32-bk-2-barber", "/#booking", "step 2")
        a.locator("[data-barber='gyoko']").click(); a.locator(".bk-days").wait_for(timeout=10000); pg.wait_for_timeout(700); to_booking(pg)
        shot(pg, dev, "33-bk-3-calendar", "/#booking", "step 3")
        pg.evaluate("scrollBy(0, innerHeight*0.8)"); pg.wait_for_timeout(400); shot(pg, dev, "34-bk-3-times", "/#booking", "step 3 scrolled to times")
        a.locator(".bk-day:not([disabled]):not(.is-full):not(.is-closed)").nth(1).click(); pg.wait_for_timeout(300)
        a.locator(".bk-time").first.click(); a.locator("#bk-name").wait_for(timeout=5000); pg.wait_for_timeout(700); to_booking(pg)
        shot(pg, dev, "35-bk-4-bill", "/#booking", "step 4")
        a.locator("#bk-go").click(); pg.wait_for_timeout(500); shot(pg, dev, "36-bk-4-errors", "/#booking", "empty submit: field errors")
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456")
        pg.locator("#bk-name").focus(); pg.wait_for_timeout(300); shot(pg, dev, "37-bk-4-filled", "/#booking", "filled")
        a.locator("#bk-go").click(); a.locator(".bk-card").wait_for(timeout=6000); pg.wait_for_timeout(900); to_booking(pg)
        shot(pg, dev, "38-bk-5-done", "/#booking", "confirmation")
        pg.evaluate("scrollBy(0, innerHeight*0.7)"); pg.wait_for_timeout(400); shot(pg, dev, "39-bk-5-done-lower", "/#booking", "confirmation, lower half")
        # returning visitor: rebook card
        pg.goto(BASE + "/index.html#booking"); pg.reload(); pg.wait_for_timeout(3000); to_booking(pg)
        shot(pg, dev, "40-bk-rebook", "/#booking", "returning visitor (memory)")
        pg.evaluate("localStorage.clear()")
        # taken slot
        pg.goto(BASE + "/index.html?fail=taken#booking"); pg.wait_for_timeout(3000); a = pg.locator("#bk-a")
        a.locator("[data-service='cut']").click(); a.locator("[data-barber='aleks']").click(); a.locator(".bk-days").wait_for(timeout=10000)
        a.locator(".bk-day:not([disabled]):not(.is-full):not(.is-closed)").nth(1).click(); pg.wait_for_timeout(300)
        a.locator(".bk-time").first.click(); a.locator("#bk-name").wait_for(timeout=5000)
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456"); a.locator("#bk-go").click(); pg.wait_for_timeout(2500); to_booking(pg)
        shot(pg, dev, "41-bk-taken", "/?fail=taken#booking", "someone took the slot")
        pg.evaluate("localStorage.clear()")
        # failed submit
        pg.goto(BASE + "/index.html?fail=failed#booking"); pg.wait_for_timeout(3000); a = pg.locator("#bk-a")
        a.locator("[data-service='beard']").click(); a.locator("[data-barber='gyoko']").click(); a.locator(".bk-days").wait_for(timeout=10000)
        a.locator(".bk-day:not([disabled]):not(.is-full):not(.is-closed)").nth(1).click(); pg.wait_for_timeout(300)
        a.locator(".bk-time").first.click(); a.locator("#bk-name").wait_for(timeout=5000)
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456"); a.locator("#bk-go").click(); pg.wait_for_timeout(2500); to_booking(pg)
        shot(pg, dev, "42-bk-failed", "/?fail=failed#booking", "submit failed")
        pg.evaluate("localStorage.clear()")
        # availability could not load
        pg2 = ctx.new_page()
        pg2.add_init_script("window.__corteFailSlots = true;")
        pg2.goto(BASE + "/index.html#booking"); pg2.wait_for_timeout(2500)
        pg2.evaluate("""() => { const B = window.CorteBooking; B.getSlots = () => Promise.reject(new Error('down')); }""")
        a2 = pg2.locator("#bk-a"); a2.locator("[data-service='combo']").click(); pg2.wait_for_timeout(1800); to_booking(pg2)
        shot(pg2, dev, "43-bk-slots-error", "/#booking", "availability failed to load")
        pg2.close()
        # 4. portfolio + privacy pages
        for name, route in [("50-portfolio", "/portfolio.html"), ("60-privacy", "/privacy.html")]:
            pg.goto(BASE + route); pg.wait_for_timeout(2500); walk(pg, dev, name, route)
        ctx.close()

json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
cards = "".join(f'<figure><img loading="lazy" src="{html.escape(m["file"])}"><figcaption><b>{html.escape(m["name"])}</b> {html.escape(m["note"])}</figcaption></figure>'
                for m in manifest)
devs = " · ".join(f"{k} ({v['width']}x{v['height']})" for k, v in DEVICES.items())
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(
    '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Corté phone screens</title><style>'
    'body{background:#111;color:#ddd;font:14px system-ui;margin:24px}h1{font-size:20px}'
    '.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}'
    'figure{margin:0}img{width:100%;border:1px solid #333;border-radius:6px}figcaption{margin-top:6px;color:#999}b{color:#eee}</style>'
    f'<h1>Corté Studio: every phone screen ({len(manifest)} shots, {devs})</h1><div class="g">{cards}</div></html>')
print(len(manifest), "shots")
