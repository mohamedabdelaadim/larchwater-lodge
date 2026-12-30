"""Screenshots of the walk at scroll points. usage: shots.py outdir name WxH[@dpr] p1,p2,... [query]"""
import os, sys, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8137/')
out, name, vp, ps, *q = sys.argv[1:]
vp, _, dpr = vp.partition('@'); w, h = map(int, vp.split('x'))
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=float(dpr or 1), is_mobile=w < 700, has_touch=w < 700)
    pg = c.new_page(); log = []
    pg.on('console', lambda m: log.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: log.append('PAGEERROR ' + str(e)))
    pg.goto(BASE + (q[0] if q else '?view=3d')); pg.wait_for_function("!document.body.classList.contains('loading')", timeout=25000); pg.evaluate("scrollTo(0,innerHeight*.3)"); pg.wait_for_timeout(2600)
    for p in ps.split(','):
        pg.evaluate(f"scrollTo(0,document.querySelector('.track').offsetHeight/12.6*{p})"); pg.wait_for_timeout(1200)
        pg.screenshot(path=f'{out}/{name}_{p}.jpg', type='jpeg', quality=88)
    print(name, 'simple' if pg.evaluate("document.documentElement.classList.contains('simple')") else '3d',
          pg.evaluate("(()=>{const g=document.querySelector('canvas').getContext('webgl2');const e=g&&g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'none'})()"),
          'overflowX', pg.evaluate("document.documentElement.scrollWidth>innerWidth"), log[:4])
    b.close()
