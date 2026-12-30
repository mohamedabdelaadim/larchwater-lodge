import { createScene } from './scene.js';

const $ = (s) => document.querySelector(s), root = document.documentElement, body = document.body;
const canvas = $('canvas'), stage = $('.stage'), track = $('.track'), sheet = $('.sheet'), words = [...document.querySelectorAll('.word')], END = 12.6;   // screens of scroll, same as T.end in inside.js
const small = Math.min(innerWidth, innerHeight) < 700, m = small ? '-m' : '', force = new URLSearchParams(location.search).get('view');
const weak = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData || navigator.deviceMemory <= 2;

function simple() {
  root.classList.add('simple');
  for (const e of document.querySelectorAll('.still [data-srcset]')) e.srcset = e.dataset.srcset;
  for (const e of document.querySelectorAll('.still [data-src]')) e.src = e.dataset.src;
  body.classList.remove('loading');
}

let done = 0;   // raise ?v= when an asset changes: phones keep the old file for a day
async function picture(name) {
  const r = await fetch(`assets/${name}?v=2`); if (!r.ok) throw Error(name);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  root.style.setProperty('--load', Math.min(1, ++done / 7)); return b;
}
const json = (name) => fetch(`assets/${name}?v=2`).then((r) => { if (!r.ok) throw Error(name); return r.json(); });

async function start() {
  const [info, depth, far, lake, tint, firL, firR] = await Promise.all([json('scene.json'),
    picture('depth.png'), picture('far.webp'), picture(`lake${m}.webp`), picture('tint.png'), picture('fir-l.webp'), picture('fir-r.webp')]);
  const scene = createScene(canvas, { info, small, images: { depth, far, lake, tint, firL, firR } });
  if (!scene) return simple();

  let quality = Math.min(devicePixelRatio || 1, small ? 2 : 1.5), slow = 0, frames = 0, last = 0, s = -1, seen = true, lost = false, inside = null, asked = false;
  const look = [0, 0], aim = [0, 0], t0 = performance.now(), clock = () => (performance.now() - t0) / 1000;
  const size = () => { const r = canvas.getBoundingClientRect(); scene.resize(Math.round(r.width * quality), Math.round(r.height * quality)); };
  const fail = (e) => { if (e) console.error(e); lost = true; simple(); };
  size(); addEventListener('resize', size);
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { aim[0] = e.clientX / innerWidth * 2 - 1; aim[1] = 1 - e.clientY / innerHeight * 2; } });
  canvas.addEventListener('webglcontextlost', () => fail());
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(stage);

  // The house itself is fetched when the visitor starts to move, so the first load stays small.
  async function openHouse() {
    asked = true; const narrow = small && innerWidth < innerHeight;
    const p = narrow ? '-p' : '', names = { door: `door${p}`, doorH: 'door-h', leaf: 'leaf', leafH: 'leaf-h', lounge: `lounge${p}`, fire: 'fire', room: `room${p}`, view: 'view', cedar: 'cedar' };
    const [mod, plan, ...pics] = await Promise.all([import('./inside.js'), json('inside.json'), ...Object.values(names).map((n) => picture(`${n}.webp`))]);
    if (!lost) inside = mod.createInside(scene, { info: plan, small, images: { narrow, ...Object.fromEntries(Object.keys(names).map((k, i) => [k, pics[i]])) } });
  }

  function frame(now) {
    if (lost) return;
    requestAnimationFrame(frame);
    if (!seen || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(100, now - last) : 16; last = now;
    const at = Math.min(END + .6, Math.max(0, scrollY / track.offsetHeight * END));
    if (!asked && at > .15) openHouse().catch(fail);
    const goal = inside ? Math.min(at, END) : Math.min(at, 4.2), ease = 1 - Math.exp(-dt / 160);   // wait at the lake until the house is ready
    s = s < 0 || Math.abs(goal - s) > 3 ? goal : s + (goal - s) * ease;
    look[0] += (aim[0] - look[0]) * ease * .5; look[1] += (aim[1] - look[1]) * ease * .5;
    try {
      const view = scene.draw(s, look, clock());
      if (inside) inside(s, look, clock(), view);
    } catch (e) { return fail(e); }
    const read = at > END ? at : s;
    for (const w of words) w.classList.toggle('on', read >= +w.dataset.from && read < +w.dataset.to);
    root.classList.toggle('moved', s > .6);
    root.classList.toggle('asking', at > END && sheet.getBoundingClientRect().top < 72);   // the card slides over the header's place
    // Too slow? Draw fewer pixels first; if that is not enough, switch to the picture version.
    frames++; slow += dt > 27 ? 1 : 0;
    if (frames === 60) {
      if (slow > 25 && !force) { if (quality > .75) { quality *= .78; size(); } else return fail(); }
      frames = slow = 0;
    }
  }
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('loading')));
  picture(`lodge${m}.webp`).then((i) => scene.setLodge(i, clock())).catch(() => {});
}

// Demo form: nothing leaves the page.
const form = $('form'), sent = $('.sent');
form.querySelector('button').disabled = false;
form.elements.arrive.min = new Date().toISOString().slice(0, 10);
form.addEventListener('submit', (e) => { e.preventDefault(); form.hidden = true; sent.hidden = false; sent.focus(); });

if (force === 'simple' || (weak && force !== '3d')) simple(); else start().catch((e) => { console.error(e); simple(); });
