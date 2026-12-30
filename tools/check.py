"""Speed, weight and fallback checks. usage: check.py outdir speed-desktop|speed-phone|weight|fallback"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8137/')
out, what = sys.argv[1:]
U = BASE; phone = dict(viewport=dict(width=390, height=844), device_scale_factor=3, is_mobile=True, has_touch=True)
FPS = """async()=>{const w=document.querySelector('.track'),H=w.offsetHeight;const d=[];let l=performance.now();const t0=l;
await new Promise(r=>{function f(n){d.push(n-l);l=n;const k=(n-t0)/16000;scrollTo(0,H*Math.min(1,k));k<1?requestAnimationFrame(f):r()}requestAnimationFrame(f)});
const long=d.filter(x=>x>50).length;d.sort((a,b)=>a-b);const c=document.querySelector('canvas');return {fps:Math.round(1000*d.length/d.reduce((a,b)=>a+b)),over50ms:long,p95ms:Math.round(d[d.length*.95|0]),canvas:c.width+'x'+c.height,mode:document.documentElement.className}}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    ready = lambda pg: pg.wait_for_function("!document.body.classList.contains('loading')", timeout=25000)
    if what.startswith('speed'):
        c = b.new_context(**(phone if 'phone' in what else dict(viewport=dict(width=1536, height=864), device_scale_factor=1.25))); pg = c.new_page()
        if 'phone' in what: c.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate', dict(rate=4))
        pg.goto(U); ready(pg); pg.wait_for_timeout(1500); pg.evaluate('scrollTo(0,innerHeight*.3)'); pg.wait_for_timeout(2500); print(what, pg.evaluate(FPS))
    if what == 'weight':
        for n, o in (('desktop', dict(viewport=dict(width=1536, height=864))), ('phone', phone)):
            c = b.new_context(**o); pg = c.new_page(); got = []
            pg.on('response', lambda r: got.append((r.url.split('/')[-1], int(r.headers.get('content-length', 0)))))
            pg.goto(U); ready(pg); first = sum(s for _, s in got if not _.startswith('lodge')); pg.wait_for_timeout(1500); lake = sum(s for _, s in got); pg.evaluate('scrollTo(0,innerHeight*.3)'); pg.wait_for_timeout(3000)
            print(n, 'before start KB', first // 1024, 'lake scene KB', lake // 1024, 'whole site KB', sum(s for _, s in got) // 1024); c.close()
        c = b.new_context(**phone); pg = c.new_page()   # loader on a slow connection
        c.new_cdp_session(pg).send('Network.emulateNetworkConditions', dict(offline=False, latency=150, downloadThroughput=1.6e6 / 8, uploadThroughput=1e5))
        pg.goto(U, wait_until='commit'); pg.wait_for_timeout(2200); pg.screenshot(path=f'{out}/loader.jpg', type='jpeg', quality=88)
        ready(pg); print('slow 4G ready ms', pg.evaluate('Math.round(performance.now())'))
    if what == 'fallback':
        for n, o, a in (('reduced', dict(reduced_motion='reduce', **phone), ''), ('nowebgl', dict(viewport=dict(width=1440, height=810)), "HTMLCanvasElement.prototype.getContext=()=>null")):
            c = b.new_context(**o); a and c.add_init_script(a); pg = c.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
            pg.goto(U); ready(pg); pg.wait_for_timeout(600)
            for y in range(0, pg.evaluate('document.documentElement.scrollHeight'), 700): pg.evaluate(f'scrollTo(0,{y})'); pg.wait_for_timeout(150)
            print(n, 'pictures', pg.evaluate("[...document.querySelectorAll('.still img')].map(i=>i.currentSrc.split('/').pop()+' '+i.naturalWidth)")); pg.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=85, full_page=True)
            print(n, 'mode', pg.evaluate("document.documentElement.className"), 'overflowX', pg.evaluate("document.documentElement.scrollWidth>innerWidth"), err); c.close()
    b.close()
