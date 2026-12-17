"""Replayable screenshot manifest for the UX pass.
usage: python tests/ux_capture.py <out_dir> [base_url]"""
import sys, os, json
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; BASE = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:3436"
VIEWPORTS = {"desktop": {"width": 1440, "height": 900}, "mobile": {"width": 390, "height": 844}}
SECTIONS = ["top", "team", "portfolio", "reviews", "booking", "faq", "contact", "foot"]
manifest = []

def settle(pg, ms=1600): pg.wait_for_timeout(ms)
def to(pg, sel):
    pg.evaluate("s => { const e = document.querySelector(s); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 0); }", sel)

def shot(pg, name, vp, route, actions):
    path = os.path.join(OUT, f"{vp}-{name}.png"); pg.screenshot(path=path)
    manifest.append({"file": os.path.basename(path), "viewport": vp, "route": route, "actions": actions})

with sync_playwright() as p:
    b = p.chromium.launch()
    for vp, size in VIEWPORTS.items():
        pg = b.new_page(viewport=size, device_scale_factor=1, is_mobile=(vp == "mobile"), has_touch=(vp == "mobile"))
        pg.goto(BASE + "/index.html"); settle(pg, 4000)
        shot(pg, "00-load", vp, "/index.html", ["load", "wait 4s"])
        # mid-page scroll positions: step through the page
        h = pg.evaluate("document.documentElement.scrollHeight")
        for i, sec in enumerate(SECTIONS):
            to(pg, "#" + sec); settle(pg)
            shot(pg, f"{i+1:02d}-{sec}", vp, "/index.html", [f"scroll to #{sec}"])
        # booking flow (demo data on localhost)
        pg.goto(BASE + "/index.html#booking"); settle(pg, 3000)
        a = pg.locator("#bk-a"); to(pg, "#bk-a"); pg.evaluate("scrollBy(0,-90)"); settle(pg, 600)
        shot(pg, "20-bk-service", vp, "/index.html#booking", ["booking step 1"])
        a.locator("[data-service='cut']").click(); settle(pg, 1200); to(pg, "#bk-a"); pg.evaluate("scrollBy(0,-90)"); settle(pg, 500)
        shot(pg, "21-bk-barber", vp, "/index.html#booking", ["pick cut"])
        a.locator("[data-barber='gyoko']").click(); a.locator(".bk-days").wait_for(timeout=10000); settle(pg, 800); to(pg, "#bk-a"); pg.evaluate("scrollBy(0,-90)"); settle(pg, 500)
        shot(pg, "22-bk-day", vp, "/index.html#booking", ["pick gyoko"])
        a.locator(".bk-day:not([disabled]):not(.is-full)").nth(1).click(); settle(pg, 400); a.locator(".bk-time").first.click()
        a.locator("#bk-name").wait_for(timeout=5000); settle(pg, 800); to(pg, "#bk-a"); pg.evaluate("scrollBy(0,-90)"); settle(pg, 500)
        shot(pg, "23-bk-details", vp, "/index.html#booking", ["pick 2nd open day, first time"])
        a.locator("#bk-name").fill("Иван"); a.locator("#bk-phone").fill("0888123456"); a.locator("#bk-go").click()
        a.locator(".bk-card").wait_for(timeout=6000); settle(pg, 1000); to(pg, "#bk-a"); pg.evaluate("scrollBy(0,-90)"); settle(pg, 500)
        shot(pg, "24-bk-done", vp, "/index.html#booking", ["fill name+phone, submit"])
        pg.evaluate("localStorage.clear()")
        # menu overlay
        pg.goto(BASE + "/index.html"); settle(pg, 3500)
        btn = pg.locator("[aria-controls='menu-overlay'], .menu-btn, button[aria-label*='еню']").locator("visible=true").first
        if btn.count(): btn.click(); settle(pg, 1200); shot(pg, "30-menu", vp, "/index.html", ["open menu"])
        # other pages
        for name, route in [("40-portfolio-page", "/portfolio.html"), ("50-privacy-page", "/privacy.html")]:
            pg.goto(BASE + route); settle(pg, 3000); shot(pg, name, vp, route, ["load"])
            pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight/2)"); settle(pg); shot(pg, name + "-mid", vp, route, ["scroll 50%"])
        pg.close()
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(manifest), "shots")
