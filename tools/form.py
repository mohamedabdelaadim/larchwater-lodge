"""Enquiry form + in-between sizes. usage: form.py outdir WxH[@dpr] name"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8137/')
out, vp, name = sys.argv[1:]; vp, _, dpr = vp.partition('@'); w, h = map(int, vp.split('x'))
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=float(dpr or 1), is_mobile=w < 900, has_touch=w < 900); pg = c.new_page(); log = []; posts = []
    pg.on('console', lambda m: log.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: log.append(str(e)))
    pg.goto(BASE + '?view=3d'); pg.wait_for_function("!document.body.classList.contains('loading')", timeout=25000)
    for s in (5.6, 6.7):
        pg.evaluate(f"scrollTo(0,document.querySelector('.track').offsetHeight/12.6*{s})"); pg.wait_for_timeout(2300 if s < 6 else 1500); pg.screenshot(path=f'{out}/{name}_{s}.jpg', type='jpeg', quality=85)
    pg.locator('header a').click(); pg.wait_for_timeout(1800); pg.screenshot(path=f'{out}/{name}_form.jpg', type='jpeg', quality=88)
    pg.locator('form button').scroll_into_view_if_needed(); pg.wait_for_timeout(700); pg.screenshot(path=f'{out}/{name}_low.jpg', type='jpeg', quality=88)
    pg.on('request', lambda r: posts.append(r.url)); f = pg.locator('form')
    pg.locator('form button').click(); assert f.is_visible(), 'empty form must not pass'
    pg.get_by_label('Your name').fill('Test Guest'); pg.get_by_label('Email').fill('guest@example.com'); pg.get_by_label('Arriving').fill('2027-10-02'); pg.get_by_label('Nights').fill('4')
    pg.keyboard.press('Tab'); pg.keyboard.press('Tab'); assert pg.evaluate("document.activeElement.tagName") == 'BUTTON'; pg.keyboard.press('Enter')
    pg.wait_for_timeout(500); assert not f.is_visible() and pg.locator('.sent').is_visible(); pg.screenshot(path=f'{out}/{name}_sent.jpg', type='jpeg', quality=85)
    print(name, 'overflowX', pg.evaluate("document.documentElement.scrollWidth>innerWidth"), 'requests after submit', posts, 'url', pg.url, 'errors', log); b.close()
