// Boughs, front door, lounge, sliding door and room. Units: metres. Loaded after the lake scene is on screen.
// Rooms are flat, sharp photographs with a small camera move. Only the door is real geometry, so nothing in a photo can bend.
import { COMMON, program, grid, mix, step } from './scene.js';

export const T = { boughs: [4.0, 5.4], door: 4.7, enter: 7.8, slide: [9.9, 11.2], room: 10.55, end: 12.6 };   // in screens of scroll
const EYE = 1.3, SLAB = .062;      // eye height, thickness of the door

// A photograph that fills the screen. Where its alpha is low, something shows behind it: flames in the fireplace, the lake in the window.
const FLAT_VS = COMMON + `in vec2 uv; out vec2 q; void main(){ q = uv; gl_Position = vec4(uv.x*2. - 1., 1. - uv.y*2., .999, 1.); }`;
const FLAT_FS = COMMON + `
in vec2 q; out vec4 o; uniform sampler2D photo, flames; uniform vec4 rect, fire; uniform vec3 light; uniform float heat;   // rect: u, v, width, height on screen
vec3 frame(vec2 f, float i){ i = mod(i, 24.); return textureLod(flames, (vec2(mod(i, 6.), floor(i/6.)) + clamp(f, .01, .99)) / vec2(6., 4.), 0.).rgb; }
void main(){
  vec2 uv = rect.xy + q*rect.zw; vec4 c = texture(photo, uv);
  if (heat > 0.) {
    vec2 f = (uv - fire.xy) / (fire.zw - fire.xy), d = f - vec2(.5, .95); float n = t*12., i = floor(n);
    c.rgb *= 1. + vec3(.50,.22,.05) * exp(-dot(d, d)*.55) * heat * (.9 + .1*sin(t*9.1)*sin(t*5.3 + 1.7));
    if (f.x > 0. && f.x < 1. && f.y > 0. && f.y < 1.) { float open = 1. - c.a; c.rgb = mix(c.rgb, vec3(1.5,.75,.45)*c.r, open); c.rgb += mix(frame(f, i), frame(f, i + 1.), n - i) * vec3(1.45,1.02,.62) * open * heat; }
    c.a = 1.;
  }
  o = vec4(c.rgb*light, 1.) * c.a;
}`;
// A board of the door or its frame: O + U*u + V*v, pushed out along N by a height map measured from the photo.
const PANEL_VS = COMMON + `
in vec2 uv; out vec2 vUv, q; out vec3 vP; out float vH; uniform vec3 O, U, V, N; uniform vec4 rect, hm; uniform sampler2D heights; uniform float back;   // hm: lowest, range, u scale, u offset
void main(){
  q = uv; vUv = rect.xy + uv*(rect.zw - rect.xy); vH = hm.y > 0. ? hm.x + hm.y*texture(heights, vec2(vUv.x*hm.z + hm.w, vUv.y)).r : 0.;
  vP = O + U*uv.x + V*uv.y + N*(back > 0. ? min(vH, .004) : vH); gl_Position = project(vP);
}`;
const PANEL_FS = COMMON + `
in vec2 vUv, q; in vec3 vP; in float vH; out vec4 o; uniform sampler2D photo, sky; uniform vec3 light, U, V, N;
uniform sampler2D heights; uniform vec4 hole, shadow, glow, paint, hm; uniform float cut, sunk, occ, glass, back, res;   // shadow: left, right, top, bottom; glow: warm light from the left edge; sunk: how deep the board sits in its frame
void main(){
  if (paint.a > 0.) { float a = paint.a * mix(1., smoothstep(0., 1., q.x), shadow.x); o = vec4(paint.rgb*a, a); return; }
  if (glass > 0.) {                                                                  // old textured glass: see-through, and it mirrors the lake and trees behind you
    vec3 I = normalize(vP - cam), n = normalize(N), R = reflect(I, n), g = texture(photo, vUv).rgb; float grain = dot(g - texture(photo, vUv, 5.).rgb, vec3(.34));
    vec2 w = vec2(.5 + R.x / (abs(R.z) + .25)*.45, .47 - R.y / (abs(R.z) + .25)*.75) + grain*.35;
    float k = abs(dot(I, n)), f = .20 + .80*pow(1. - k, 4.); vec3 s = texture(sky, w, 2.).rgb; s *= s*1.5;
    vec3 inside = texture(heights, hm.xy + vec2(gl_FragCoord.x*hm.z, hm.w - gl_FragCoord.y*hm.w/res) + grain*.02, 5.).rgb;      // the dim room, blurred by the glass
    o = vec4(g*light*.50 + inside*back + s*f*(1. + grain*3.), mix(.80, 1., max(f, back*4.))); return;
  }
  if (vH < cut || (vUv.x > hole.x && vUv.x < hole.z && vUv.y > hole.y && vUv.y < hole.w)) discard;
  vec3 c = texture(photo, vUv).rgb;
  if (back > 0.) { vec2 m = 1. - smoothstep(vec2(.09, .055), vec2(.12, .075), abs(vUv - vec2(.5, .375))); c = mix(c, texture(photo, vUv + vec2(.25, 0.)).rgb, m.x*m.y); }      // no iron ring on the inside
  c *= (1. - shadow.x*exp(-q.x*14.)) * (1. - shadow.y*exp(-(1.-q.x)*14.)) * (1. - shadow.z*exp(-q.y*14.)) * (1. - shadow.w*exp(-(1.-q.y)*14.));
  if (sunk > 0.) { vec2 m = vec2(q.x*length(U) - sunk*.60, q.y*length(V) - sunk); m = smoothstep(-.005, .009, m); c *= mix(.46, 1., m.x*m.y); }   // shadow of the frame, sun from the upper left
  if (occ > 0. && vUv.x < hole.x) c *= 1. - occ*exp(-(hole.x - vUv.x)*length(U)*2.6);
  o = vec4(c * (light + glow.rgb*exp(-q.x*glow.a)), 1.);
}`;

export function createInside(scene, { info, images, small }) {
  const { gl, texture, bind, noise, cards } = scene, narrow = images.narrow, wall = info[narrow ? 'door_p' : 'door'];
  const P = { flat: program(gl, FLAT_VS, FLAT_FS), panel: program(gl, PANEL_VS, PANEL_FS) };
  const X = {}; for (const k of ['door', 'leaf', 'lounge', 'room', 'view', 'leafH', 'doorH', 'fire']) X[k] = texture(images[k], { mirror: true });
  X.cedar = texture(images.cedar, { repeat: true });
  const boards = small ? grid(gl, 110, 270) : grid(gl, 170, 415), logs = small ? grid(gl, 120, 170) : grid(gl, 230, 200), quad = grid(gl, 1, 1);
  const [h0, h1, h2, h3] = wall.hole, x0 = wall.x + h0 * wall.w, x1 = wall.x + h2 * wall.w, y1 = wall.y - h1 * wall.h, y0 = wall.y - h3 * wall.h;
  const none = [2, 2, 2, 2], zero = [0, 0, 0, 0], O3 = [0, 0, 0], grey = (v, warm = 0) => [v * (1 + warm * .10), v, v * (1 - warm * .16)];
  let cam, lens, time;

  // Smooth edges: the house is drawn with 4 samples per pixel, then copied to the screen.
  const soft = [gl.createFramebuffer(), gl.createRenderbuffer(), gl.createRenderbuffer()], still = [gl.createFramebuffer(), gl.createRenderbuffer()]; let tw = 0, th = 0;
  function begin() {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, FB = gl.FRAMEBUFFER, RB = gl.RENDERBUFFER;
    if (w !== tw || h !== th) {
      tw = w; th = h;
      const room = (fb, rb, samples, format, spot) => { gl.bindFramebuffer(FB, fb); gl.bindRenderbuffer(RB, rb); gl.renderbufferStorageMultisample(RB, samples, format, w, h); gl.framebufferRenderbuffer(FB, spot, RB, rb); };
      room(still[0], still[1], 0, gl.RGBA8, gl.COLOR_ATTACHMENT0); room(soft[0], soft[1], 4, gl.RGBA8, gl.COLOR_ATTACHMENT0); room(soft[0], soft[2], 4, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    }
    gl.bindFramebuffer(FB, soft[0]);
  }
  function finish() {
    for (const [from, to] of [[soft[0], still[0]], [still[0], null]]) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to); gl.blitFramebuffer(0, 0, tw, th, 0, 0, tw, th, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  const use = (g, light) => { gl.useProgram(g.p); gl.uniform3f(g.u.cam, ...cam); gl.uniform4f(g.u.lens, ...lens); gl.uniform1f(g.u.t, time); gl.uniform3f(g.u.light, ...light); bind(g, 'noise', 0, noise); };
  const flat = (tex, light, rect, fire = zero, heat = 0) => {
    const g = P.flat; use(g, light); bind(g, 'photo', 1, tex); bind(g, 'flames', 2, X.fire); gl.uniform4f(g.u.rect, ...rect); gl.uniform4f(g.u.fire, ...fire); gl.uniform1f(g.u.heat, heat);
    gl.depthMask(false); quad(); gl.depthMask(true);
  };
  const panel = (tex, light, O, U, V, { N = O3, rect = [0, 0, 1, 1], heights, span = [1, 0], hole = none, paint = zero, glow = zero, shadow = zero, cut = -9, sunk = 0, occ = 0, glass = 0, back = 0, mesh = quad } = {}) => {
    const g = P.panel; use(g, light); bind(g, 'photo', 1, tex); bind(g, 'heights', 2, heights || noise); bind(g, 'sky', 3, X.view);
    for (const [k, v] of [['O', O], ['U', U], ['V', V], ['N', N]]) gl.uniform3f(g.u[k], ...v);
    for (const [k, v] of [['rect', rect], ['hm', glass ? span : heights ? [info.lo, info.hi - info.lo, ...span] : zero], ['hole', hole], ['paint', paint], ['glow', glow], ['shadow', shadow]]) gl.uniform4f(g.u[k], ...v);
    for (const [k, v] of [['cut', cut], ['sunk', sunk], ['occ', occ], ['glass', glass], ['back', back], ['res', th]]) gl.uniform1f(g.u[k], v);
    mesh();
  };

  // Which part of a photo fills the screen: centre (cu, cv) and zoom, kept inside the picture. Phones load a tall crop of the same photo.
  function framing({ ratio, crop }, asp, zoom, cu, cv) {
    const [a, b] = narrow ? crop : [0, 1], R = ratio * (b - a), w = Math.min(1, asp / R) / zoom, h = Math.min(1, R / asp) / zoom, keep = (c, size) => Math.min(1 - size, Math.max(0, c - size / 2));
    return [keep((cu - a) / (b - a), w), keep(cv, h), w, h];
  }
  const inCrop = ([u0, v0, u1, v1], [a, b]) => (narrow ? [(u0 - a) / (b - a), v0, (u1 - a) / (b - a), v1] : [u0, v0, u1, v1]);

  function drawLounge(s, asp, tall, look) {
    const k = step(5.4, T.slide[1] + .4, s), dim = 1 - step(T.enter - 1.5, T.enter + .4, s), L = info.lounge;      // eyes get used to the light indoors
    const seen = framing(L, asp, mix(1.01, mix(1.13, 1.17, tall), k), mix(mix(.50, .43, tall), mix(.45, .395, tall), k) + look[0] * .006, mix(.50, .53, k) - look[1] * .006);
    flat(X.lounge, grey(mix(1.06, .66, dim), dim), seen, inCrop(L.fire, L.crop), 1); return seen;
  }

  function drawDoor(s, asp, tall, focal, look) {
    const d = (s - T.door) / (T.enter - T.door), open = step(.32, .70, d), up = .5 / (focal * asp), half = .5 / focal;
    const far = Math.min(3.9, wall.h * .985 / (2 * up), (Math.min(-wall.x, wall.x + wall.w) - .05) / half);       // as far back as the photo of the wall allows on this screen
    cam = [look[0] * .05, mix(wall.y - wall.h / 2, EYE, step(0, .6, d)) + look[1] * .02, -mix(far * mix(1, .84, step(0, .5, d)), 0, step(.44, 1, d) ** 1.25)]; lens[2] = 0;
    const seen = drawLounge(s, asp, tall, look);

    const w = x1 - x0, H = y1 - y0, day = grey(1.12, .2), front = -.030, sit = .010, stop = .078, deep = .25, lip = .024, post = wall.post;
    const wood = (a, b) => [h0 - post * b, h1, h0 - post * a, h3], inner = grey(mix(.50, .82, open), .5 + open), warm = [.42 * open, .23 * open, .08 * open, 1.4];
    panel(X.door, day, [wall.x, wall.y, 0], [wall.w, 0, 0], [0, -wall.h, 0], { N: [0, 0, -1], heights: X.doorH, span: [wall.crop[1] - wall.crop[0], wall.crop[0]], hole: wall.hole, occ: .42 * open, mesh: logs });
    // The frame: a deep jamb, a stop that the door closes against, and the sill.
    for (const [side, x] of [[1, x0], [-1, x1]]) {
      panel(X.door, inner, [x, y1, front], [0, 0, stop - front], [0, -H, 0], { rect: wood(.55, .08), shadow: [0, .55, .5, .2] });
      panel(X.door, inner, [x, y1, stop], [side * lip, 0, 0], [0, -H, 0], { rect: wood(.70, .60), shadow: [.5, 0, .4, .2] });
      panel(X.door, inner, [x + side * lip, y1, stop], [0, 0, deep - stop], [0, -H, 0], { rect: wood(.98, .40), shadow: [.25, 0, .5, .2], glow: [warm[0], warm[1], warm[2], .1] });
    }
    panel(X.door, grey(.42, 1), [x0, y1, front], [0, 0, stop - front], [w, 0, 0], { rect: wood(.55, .08), shadow: [0, .5, .3, .3] });
    panel(X.door, inner, [x0, y1, stop], [0, -lip, 0], [w, 0, 0], { rect: wood(.70, .60), shadow: [.5, 0, .3, .3] });
    panel(X.door, inner, [x0, y1 - lip, stop], [0, 0, deep - stop], [w, 0, 0], { rect: wood(.98, .40), glow: [warm[0], warm[1], warm[2], .1] });
    panel(X.door, grey(.95, open), [x0, y0, deep], [w, 0, 0], [0, 0, front - deep], { rect: [h0 + .01, h3 + .008, h2 - .01, .985], shadow: [.5, .5, .55, 0] });

    // The door itself: a solid slab hung on its left side, opening towards you.
    const a = open * 1.80, c = Math.cos(a), n = Math.sin(a), gap = .004, W = w - 2 * gap, U = [W * c, 0, -W * n], V = [0, -(H - gap - .008), 0], N = [-n, 0, -c];
    const at = (z) => [x0 + gap + N[0] * z, y1 - gap, sit + N[2] * z], through = (z) => [N[0] * z, 0, N[2] * z];
    const outside = grey(mix(1.12, .62, n), .2), within = grey(mix(.40, .62, n), .6), edge = mix(.55, 1.0, n), lamp = [.40 * n, .21 * n, .06 * n, 2.2];
    panel(X.leaf, outside, at(0), U, V, { N, heights: X.leafH, cut: -.022, sunk: .040 * (1 - step(0, .25, open)), shadow: [.45, .35, .35, .30], mesh: boards });
    if (open > 0) {
      panel(X.leaf, within, at(-SLAB), U, V, { N: N.map((v) => -v), heights: X.leafH, cut: -.022, back: 1, glow: lamp, shadow: [.45, 0, .2, .35], mesh: boards });
      const tip = at(-SLAB).map((v, i) => v + U[i]), strip = (y, h, z, color, more) => panel(X.door, color, [tip[0], tip[1] - y, tip[2]], through(z), [0, -h, 0], more), oak = [edge * 1.22, edge * .92, edge * .62];
      strip(0, -V[1], SLAB, oak, { rect: wood(.62, .33), shadow: [.35, .35, .1, .3] });
      strip(0, .345 * H, SLAB + .024, oak, { rect: [h0 - post * .62, h1, h0 - post * .28, mix(h1, h3, .345)], shadow: [.35, .3, .1, .4] });
      const steel = (y, h, i, o, v, rect = [.968, .434, .988, .468]) => panel(X.leaf, grey(v * edge, .3), [tip[0] + U[0] * .002 - N[0] * -i, tip[1] - y, tip[2] + U[2] * .002 + N[2] * i], through(o - i), [0, -h, 0], { rect, shadow: [.5, .5, .12, .3] });
      gl.disable(gl.DEPTH_TEST); if (n * -tip[0] < 9) { steel(.86, .25, .019, .043, 2.6); steel(.905, .032, .023, .039, .25); steel(1.01, .050, .025, .037, .2); } gl.enable(gl.DEPTH_TEST);
    }
    const pane = [.145, .050, .872, .268], O = at(-.030);
    panel(X.leaf, grey(mix(1, .7, n)), [O[0] + U[0] * pane[0], O[1] + V[1] * pane[1], O[2] + U[2] * pane[0]], U.map((v) => v * (pane[2] - pane[0])), V.map((v) => v * (pane[3] - pane[1])), { N, rect: pane, glass: 1, heights: X.lounge, back: .24 * (1 - n), span: [seen[0], seen[1], seen[2] / tw, seen[3]] });
  }

  function drawRoom(s, asp, tall, look) {
    const k = step(T.room - .4, T.end, s), R = info.room, zoom = mix(1.01, 1.13, k), cu = mix(mix(.50, .52, tall), .47, k) + look[0] * .006, cv = mix(.51, .48, k) - look[1] * .006, B = [.03, -.17, .755, .947];
    const [u, v, w, h] = framing(R, asp, zoom, cu, cv), [a, b] = narrow ? R.crop : [0, 1], full = [a + u * (b - a), v, w * (b - a), h], z = 1 + (zoom - 1) * .55;      // the lake is far away, so it grows less than the window
    const lake = [full[0] + full[2] / 2 - full[2] * z / 2 + look[0] * .006, full[1] + full[3] / 2 - full[3] * z / 2, full[2] * z, full[3] * z];
    flat(X.view, grey(1.06), [(lake[0] - B[0]) / B[2], (lake[1] - B[1]) / B[3], lake[2] / B[2], lake[3] / B[3]]);
    flat(X.room, grey(1.04, .2), [u, v, w, h]);
  }

  // The sliding door runs across in front of you: lounge on one side of it, bedroom on the other. Planks behind, rails and stiles in front, so it has real layers.
  function drawSlide(k, asp, focal) {
    cam = O3; lens[2] = 0; const z = focal * .95, H = 1.15 * .95 / asp, w = 1.30, x = mix(.50, -w - .50, k), b = .06, tile = 1.05, stile = .13, rail = .15, top = H / 2;
    const near = 1 - Math.abs(k * 2 - 1), warm = grey(mix(1.0, .84, near), .3), light = grey(mix(1.12, .96, near), .2), shade = { paint: [.02, .012, .008, .6], shadow: [1, 0, 0, 0] };
    gl.clear(gl.DEPTH_BUFFER_BIT);
    panel(X.cedar, warm, [x - .26, top, z + .02], [.26, 0, 0], [0, -H, 0], shade); panel(X.cedar, warm, [x + w + .26, top, z + .02], [-.26, 0, 0], [0, -H, 0], shade);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const rails = asp < 1 ? [.13, .56, .93] : [.20, .84], edges = [-.2, ...rails.map((r) => r * H), H + .2];
    for (let i = 1; i < edges.length; i++) {      // the planks, one field between each pair of rails, darker where the rail above throws its shadow
      const a = edges[i - 1], h = edges[i] - a; panel(X.cedar, warm, [x + .02, top - a, z + .022], [w - .04, 0, 0], [0, -h, 0], { rect: [0, a / tile, w / tile, (a + h) / tile], shadow: [.8, .55, i > 1 ? .75 : 0, .3] });
    }
    for (const r of rails) {
      const y = top - r * H + rail / 2, l = x + stile - .01, len = w - 2 * stile + .02;
      panel(X.cedar, light, [l, y, z + .004], [0, -rail, 0], [len, 0, 0], { rect: [.60, .1, .60 + rail / tile * .8, .1 + len / tile * .8], shadow: [.12, .42, .35, .35] });
      panel(X.cedar, grey(y > 0 ? .34 : 1.2, .2), [l, y > 0 ? y - rail : y, z + .004], [0, 0, .02], [len, 0, 0], { rect: [.1, 0, .12, len / tile] });      // the side of the rail you can see: under it above your eyes, on top of it below
    }
    for (const [e, sx] of [[0, .52], [w - stile, .23]]) panel(X.cedar, light, [x + e, top, z], [stile, 0, 0], [0, -H, 0], { rect: [sx, .1, sx + stile / tile * .8, .1 + H / tile * .8], shadow: [.30, .30, 0, 0] });
    for (const [e, v] of [[0, .42], [w, .55]]) panel(X.cedar, grey(v, .4), [x + e, top, z], [0, 0, b], [0, -H, 0], { rect: [.1, 0, .14, H / tile] });
  }

  // Fir boughs you push through on the way up from the water.
  function drawBoughs(k, asp, focal) {
    cam = O3; lens[2] = 0; const M = Math.max(1, 1 / asp), z = focal, dark = 1 - step(.30, .47, k) * (1 - step(.53, .74, k));
    gl.disable(gl.DEPTH_TEST);
    if (dark < 1) panel(X.cedar, grey(1), [-1, 2 / asp, z], [2, 0, 0], [0, -4 / asp, 0], { paint: [.030, .050, .034, 1 - dark] });
    cards(lens, time, (card, fir) => {
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1, back = i < 2, q = Math.min(1, Math.max(0, (k - .03 * i) / .79)), out = Math.abs(2 * q - 1) ** 1.3;
        const size = M * (back ? 2.1 : [1.45, 1.25, 1.6][i % 3]) * (.85 + .55 * q), edge = .52 + size * .82 * out;      // the cut end of the branch stays off screen
        if (q > 0 && q < 1) card(fir, side * (edge - size / 2), [.05, -.05, .30, -.22, -.34, .26, .02, -.40][i] * M - .06 * M * out, -side * size, size, z, 2 * M, back ? .15 : .55, back ? 4 : 1.2);
      }
    });
    gl.enable(gl.DEPTH_TEST);
  }

  return function draw(s, look, now, view) {
    ({ lens } = view); time = now; cam = O3; const { asp, tall, focal } = view, home = s >= T.door;
    if (home) {
      begin(); gl.clearColor(.03, .02, .015, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
      if (s < T.enter) drawDoor(s, asp, tall, focal, look); else if (s < T.room) drawLounge(s, asp, tall, look); else drawRoom(s, asp, tall, look);
    }
    const part = ([a, b]) => (s - a) / (b - a), k = part(T.slide), b = part(T.boughs);
    if (k > 0 && k < 1) drawSlide(k, asp, focal);
    if (b > 0 && b < 1) drawBoughs(b, asp, focal);
    if (home) finish();
  };
}
