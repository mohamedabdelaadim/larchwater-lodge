"""Is every part of the header inside the screen? usage: header.py [shot-dir]"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8137/'); bad = 0
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge')
    for w in (280, 320, 344, 360, 375, 390, 412, 768, 1440):
        for zoom in (100, 130):                                   # 130: large text set on the phone
            pg = b.new_page(viewport=dict(width=w, height=740)); pg.goto(BASE + '?view=simple'); pg.add_style_tag(content=f'html{{font-size:{1.0625 * zoom}%}}.brand{{opacity:1!important}}' if zoom > 100 else '.brand{opacity:1!important}'); pg.evaluate('document.fonts.ready')
            r = pg.evaluate("[...document.querySelectorAll('.brand,.top a,.concept')].map(e=>{const g=document.createRange();g.selectNodeContents(e);const b=g.getBoundingClientRect();return [Math.round(b.left),Math.round(b.right),Math.round(b.top),Math.round(b.bottom)]})")
            ok = all(a >= 8 and z <= w - 8 for a, z, *_ in r) and not (r[0][1] > r[1][0] and r[0][3] > r[1][2] + 4); bad += not ok; print(w, zoom, 'ok ' if ok else 'BAD', r)
            if len(sys.argv) > 1 and w in (320, 360): pg.screenshot(path=f'{sys.argv[1]}/head_{w}_{zoom}.png', clip=dict(x=0, y=0, width=w, height=110))
            pg.close()
    b.close()
sys.exit(bad)
