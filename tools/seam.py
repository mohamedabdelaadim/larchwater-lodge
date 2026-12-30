"""Looks for a jump where one scene hands over to the next. usage: seam.py from to steps"""
import os, sys, io
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
a, b, n = float(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3])
with sync_playwright() as pw:
    br = pw.chromium.launch(channel='msedge', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); pg = br.new_page(viewport=dict(width=960, height=540))
    pg.goto(os.environ.get('BASE', 'http://localhost:8137/') + '?view=3d'); pg.wait_for_function("!document.body.classList.contains('loading')"); pg.evaluate("scrollTo(0,innerHeight*.3)"); pg.wait_for_timeout(2500)
    pg.add_style_tag(content='.word,header{display:none!important}'); last = None; d = []
    for s in [a + (b - a) * k / (n - 1) for k in range(n)]:
        pg.evaluate(f"scrollTo(0,document.querySelector('.track').offsetHeight/12.6*{s})"); pg.wait_for_timeout(1500 if last is None else 1000)
        i = Image.open(io.BytesIO(pg.screenshot())).convert('L').crop((0, 0, 960, 250)); d.append(0 if last is None else ImageStat.Stat(ImageChops.difference(i, last)).mean[0]); last = i
    print('change per step', [round(x, 2) for x in d[1:]]); br.close()
