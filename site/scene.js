// A real photograph placed in real 3D space with its depth map. Units: 1 = eye height above the lake.
export const F = 0.78;            // focal length of the photo, in photo widths
const LODGE_U = 0.69, LODGE_Z = 16.5;

export const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 cam; uniform vec4 lens; uniform float t, sun, fog;   // lens: focal, aspect, pan, horizon ndc
uniform sampler2D noise;
const float F = ${F};
vec4 project(vec3 P){ vec3 q = P - cam;
  return vec4(2.*lens.x*(q.x - lens.z*q.z), 2.*lens.x*lens.y*q.y + lens.w*q.z, 1.0005*q.z - .1, q.z); }
vec3 grade(vec3 c){
  float l = dot(c, vec3(.3,.59,.11));
  vec3 dawn = mix(vec3(l), c, .68) * vec3(.80,.91,1.02);
  vec3 day = c * mix(vec3(.98,1.,1.02), vec3(1.26,1.13,.92), smoothstep(.08,.6,l)) * 1.10;
  return mix(dawn, day, sun); }
float fogAt(vec3 P){ float n = texture(noise, vec2(P.x*.02 + t*.004, P.z*.03 + P.y*.06)).b;
  return clamp(fog * (1. - exp(-(P.z - cam.z)*.035)) * (.20 + .95*exp(-max(P.y, 0.)*.55)*n), 0., .8); }
vec3 mistColor(){ return mix(vec3(.62,.71,.78), vec3(.93,.90,.80), sun); }
`;

const PHOTO_VS = COMMON + `
in vec2 uv; out vec2 vUv; out vec3 vP;
uniform sampler2D depthMap; uniform vec3 geo; uniform float flip, near;   // geo: height, horizon, max (all in photo widths)
void main(){
  vec4 m = texture(depthMap, uv); float e = mix(m.g, m.r, near); float Z = F / max(e*e*geo.z, F/160.);
  vec3 P = vec3((uv.x-.5)/F*Z, 1. - (uv.y*geo.x - geo.y)/F*Z, Z);
  if (uv.y <= 0.) P.y += .35*Z;                    // stretch the top row so reflections never run out of mountain
  vUv = uv; vP = P; P.y *= flip; gl_Position = project(P);
}`;
const PHOTO_FS = COMMON + `
in vec2 vUv; in vec3 vP; out vec4 o;
uniform sampler2D photo, detail; uniform vec4 rect; uniform float detailOn;
void main(){
  vec4 c = texture(photo, vUv); if (c.a < .02) discard;
  vec2 q = (vUv - rect.xy) / (rect.zw - rect.xy);
  vec2 b = smoothstep(vec2(0.), vec2(.06), q) * smoothstep(vec2(0.), vec2(.06, .001), 1. - q);
  float k = detailOn * b.x * b.y;
  if (k > 0.) { vec4 d = texture(detail, q); c.rgb = mix(c.rgb, d.rgb, k * step(.5, d.a)); }
  o = vec4(mix(grade(c.rgb), mistColor(), fogAt(vP)) * c.a, c.a);
}`;

const WATER_VS = COMMON + `
in vec2 uv; out vec3 vP;
void main(){ float z = cam.z + .06 + 90.*uv.y*uv.y*uv.y; vP = vec3(cam.x + (uv.x-.5)*(8. + 2.8*(z - cam.z)), 0., z); gl_Position = project(vP); }`;
const WATER_FS = COMMON + `
in vec3 vP; out vec4 o; uniform sampler2D mirror, tint; uniform vec2 res;
void main(){
  float dist = length(vP - cam); vec2 w = vP.xz;
  vec2 n = (texture(noise, w*.055 + vec2(t*.006, t*.010)).rg - .5) * 1.0
         + (texture(noise, w*vec2(.17,.21) - vec2(t*.013, t*.008)).rg - .5) * .75
         + (texture(noise, w*vec2(.61,.73) + vec2(-t*.02, t*.028)).rg - .5) * .5;
  float calm = 1. / (1. + dist*.10);
  vec2 s = gl_FragCoord.xy / res, a = vec2(n.x*.05, n.y*.16) * (.35 + calm);
  vec3 r = texture(mirror, s + a).rgb*.4 + texture(mirror, s + a*1.7 + vec2(0., .006)).rgb*.3 + texture(mirror, s + a*.4 - vec2(0., .006)).rgb*.3;
  // colour of the water itself comes from the same photo
  float iv = F / max(vP.z, .5);
  vec2 tuv = vec2(.5 + vP.x*iv, clamp((iv - .045)/.155, .02, .98));
  vec3 body = grade(texture(tint, clamp(tuv, .02, .98)).rgb) * (1.0 + clamp(n.y, -.4, .4)*.7) * mix(vec3(1.), vec3(.74,1.05,1.17), sun);
  float cosA = clamp(cam.y/dist + n.y*.10, .02, 1.);
  float fres = .04 + .78*pow(1. - cosA, 5.);
  vec3 c = mix(body, r, clamp(fres, 0., .88));
  float sp = texture(noise, w*vec2(1.3, 2.9) + vec2(t*.03, -t*.05)).a * texture(noise, w*vec2(.31,.47) - t*.012).a;
  c += mix(vec3(.45,.55,.62), vec3(1.,.93,.76), sun) * smoothstep(.36, .52, sp) * (.14 + .80*sun) * smoothstep(3., 9., dist);
  o = vec4(mix(c, mistColor(), fogAt(vP)), 1.);
}`;

const CARD_VS = COMMON + `
in vec2 uv; out vec2 vUv; out float vD; uniform vec4 box; uniform vec2 at;   // box: x,y,w,h  at: z, sway
void main(){ vUv = uv; vec3 P = vec3(box.x + (uv.x-.5)*box.z, box.y + (.5-uv.y)*box.w, at.x);
  float s = at.y * (1.-abs(uv.x-.5)); P.x += s*.010*sin(t*.9 + uv.y*3.); P.y += s*.016*sin(t*.7 + uv.x*2.5);
  vD = P.z - cam.z; gl_Position = project(P); }`;
const CARD_FS = COMMON + `
in vec2 vUv; in float vD; out vec4 o; uniform sampler2D photo; uniform float mist, soft;
void main(){
  if (mist < 0.) {
    float h = 1. - vUv.y, w = .07 + .30*h, mid = .30 + .34*h*h + .10*(texture(noise, vec2(.3, h*.45 - t*.035)).b - .5)*h;
    float a = (1. - smoothstep(0., w, abs(vUv.x - mid))) * smoothstep(0., .05, h) * (1. - smoothstep(.25, 1., h));
    a *= smoothstep(.10, .70, texture(noise, vec2(vUv.x*.55 + .2, h*.55 - t*.05)).b) * 1.25; a = min(a, .8);
    o = vec4(mix(vec3(.80,.85,.90), vec3(.97,.95,.90), sun)*a, a);
  } else if (mist > 0.) {
    float a = texture(noise, vec2(vUv.x*1.6 + mist + t*.0045, vUv.y*.34 + mist)).b;
    a = smoothstep(.34, .80, a) * smoothstep(0., .45, vUv.y) * (1. - smoothstep(.82, 1., vUv.y)) * smoothstep(1.5, 5., vD);
    a *= fog * .75; o = vec4(mistColor()*a, a);
  } else {
    vec4 c = texture(photo, vUv, soft); float a = c.a * smoothstep(.06, .35, vD) * (1. - smoothstep(.84, 1., vUv.y));
    o = vec4(grade(c.rgb * 1.5) * a, a);
  }
}`;

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'uv'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

export function grid(gl, nx, ny) {
  const v = new Float32Array((nx + 1) * (ny + 1) * 2), ix = new Uint32Array(nx * ny * 6);
  let a = 0, b = 0;
  for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { v[a++] = x / nx; v[a++] = y / ny; }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = y * (nx + 1) + x; ix.set([i, i + 1, i + nx + 1, i + 1, i + nx + 2, i + nx + 1], b); b += 6;
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  return () => { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0); };
}

// Tiling noise: RG slope (ripples), B soft clouds (mist), A fine grain (glints).
function noisePixels(N = 256) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layer = (c) => {
    const g = Float32Array.from({ length: c * c }, rnd), o = new Float32Array(N * N), s = (x) => x * x * (3 - 2 * x);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = x * c / N, Y = y * c / N, i = X | 0, j = Y | 0, u = s(X - i), v = s(Y - j), i1 = (i + 1) % c, j1 = (j + 1) % c;
      o[y * N + x] = (g[j * c + i] * (1 - u) + g[j * c + i1] * u) * (1 - v) + (g[j1 * c + i] * (1 - u) + g[j1 * c + i1] * u) * v;
    }
    return o;
  };
  const L = [4, 8, 16, 32, 64].map(layer), px = new Uint8Array(N * N * 4);
  const at = (l, x, y) => L[l][((y + N) % N) * N + (x + N) % N];
  const wave = (x, y) => at(1, x, y) * .5 + at(2, x, y) * .3 + at(3, x, y) * .2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    px[k] = 128 + 1400 * (wave(x + 1, y) - wave(x - 1, y)); px[k + 1] = 128 + 1400 * (wave(x, y + 1) - wave(x, y - 1));
    px[k + 2] = 255 * (at(0, x, y) * .5 + at(1, x, y) * .27 + at(2, x, y) * .15 + at(3, x, y) * .08);
    px[k + 3] = 255 * (at(3, x, y) * .4 + at(4, x, y) * .6);
  }
  return px;
}

export const mix = (a, b, k) => a + (b - a) * k, step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function createScene(canvas, { info, images, small }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const texture = (src, { nearest, repeat, mirror, size } = {}) => {
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
    if (size) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const wrap = repeat ? gl.REPEAT : mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    if (!nearest) gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso && repeat) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return x;
  };
  const T = {
    depth: texture(images.depth, { nearest: true }), lake: texture(images.lake), far: texture(images.far), tint: texture(images.tint),
    firL: texture(images.firL), firR: texture(images.firR), noise: texture(noisePixels(), { size: 256, repeat: true }),
    blank: texture(new Uint8Array(4), { size: 1 }), lodge: null,
  };
  const P = { photo: program(gl, PHOTO_VS, PHOTO_FS), water: program(gl, WATER_VS, WATER_FS), card: program(gl, CARD_VS, CARD_FS) };
  const land = small ? grid(gl, 320, 157) : grid(gl, 480, 236), landLow = grid(gl, 160, 79), lake = grid(gl, 1, 60), quad = grid(gl, 12, 12), hills = grid(gl, 64, 32);

  const mirror = gl.createTexture(), fbo = gl.createFramebuffer(), rb = gl.createRenderbuffer(); let mw = 0, mh = 0;
  function resize(w, h) {
    if (canvas.width === w && canvas.height === h && mw) return;   // phones fire resize when the address bar moves
    canvas.width = w; canvas.height = h; mw = Math.round(w * .4); mh = Math.round(h * .4);
    gl.bindTexture(gl.TEXTURE_2D, mirror); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mw, mh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  let detailOn = 0, detailAt = 0;
  const bind = (prog, name, unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u[name], unit); };

  // s: screens scrolled, look: pointer -1..1. The lake takes the first 4.4 screens; from 4.7 on inside.js draws the house.
  function draw(s, look, time) {
    const p = Math.min(1, s / 4.6), W = canvas.width, H = canvas.height, asp = W / H, tall = step(1.25, .7, asp);
    const horizonAt = mix(.66, .47, tall), seen = Math.min(.94, .43 * asp / horizonAt), focal = F / seen;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    if (s >= 4.7) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const seen = Math.min(.94, .86 * asp / 1.5); return { asp, tall, seen, focal: F / seen, lens: [F / seen, asp, 0, 0] };
    }
    const go = step(0, 1, p) * .55 + p * .45, z = 7.2 * go, lodgeX = (LODGE_U - .5) / F * LODGE_Z;
    const x = lodgeX * .42 * go + look[0] * .10, y = 1 - .22 * step(.05, .35, p) + .10 * step(.7, 1, p) + look[1] * .04 + Math.sin(time * .8) * .008;
    const start = (Math.min(1 - seen / 2, Math.max(seen / 2, mix(.5, LODGE_U, tall))) - .5) / F;
    const toLodge = (lodgeX - x) / (LODGE_Z - z) - mix(.16, 0, tall) / focal;
    const pan = mix(start, toLodge, step(.1, .95, p));
    const lens = [focal, asp, pan, 1 - 2 * horizonAt], sun = step(.12, .8, p), fog = mix(.92, .34, step(.05, .9, p));
    if (T.lodge) detailOn = Math.min(1, (time - detailAt) / .8);

    const use = (g) => { gl.useProgram(g.p); gl.uniform3f(g.u.cam, x, y, z); gl.uniform4f(g.u.lens, ...lens); gl.uniform1f(g.u.t, time); gl.uniform1f(g.u.sun, sun); gl.uniform1f(g.u.fog, fog); bind(g, 'noise', 0, T.noise); };
    const drawLand = (flip) => {
      const g = P.photo; use(g); bind(g, 'depthMap', 1, T.depth); bind(g, 'detail', 3, T.lodge || T.blank);
      gl.uniform3f(g.u.geo, 1 / info.aspect, info.horizon, info.max); gl.uniform4f(g.u.rect, ...info.lodge);
      gl.uniform1f(g.u.flip, flip);
      bind(g, 'photo', 2, T.far); gl.uniform1f(g.u.near, 0); gl.uniform1f(g.u.detailOn, 0); hills();
      bind(g, 'photo', 2, T.lake); gl.uniform1f(g.u.near, 1); gl.uniform1f(g.u.detailOn, flip > 0 ? detailOn : 0); (flip > 0 ? land : landLow)();
    };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.clearColor(.45, .52, .55, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, mw, mh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawLand(-1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawLand(1);

    let g = P.water; use(g); bind(g, 'mirror', 1, mirror); bind(g, 'tint', 2, T.tint); gl.uniform2f(g.u.res, W, H); lake();

    gl.depthMask(false);
    g = P.card; use(g); bind(g, 'photo', 1, T.firL);
    const card = (bx, by, bw, bh, cz, sway, mist) => { if (cz - z < .08) return; gl.uniform4f(g.u.box, bx, by, bw, bh); gl.uniform2f(g.u.at, cz, sway); gl.uniform1f(g.u.mist, mist); gl.uniform1f(g.u.soft, 0); quad(); };
    card(5.0, 4.45, 2.2, 3.1, 14.9, 0, -1); card(3, .62, 44, 1.5, 14.6, 0, .13); card(2, .55, 36, 1.3, 11, 0, .47); card(1, .50, 30, 1.1, 7.6, 0, .81);
    // branches sit at the edges of the screen, whatever its shape
    const half = .5 / focal, up = horizonAt / asp / focal, size = mix(1.05, 1.15, tall) * Math.max(half * 1.25, up);
    const firs = [[T.firR, 1.9, 1, .52], [T.firL, 1.35, -1, .50]];
    for (const [tex, cz, side, w] of firs) { bind(g, 'photo', 1, tex); const s = size * cz * 1.25; card((start + side * half) * cz - side * s * (w - .34), 1 + up * cz - s * (side < 0 ? .08 : .12), s, s, cz, 1, 0); }
    gl.depthMask(true); return { asp, tall, seen, focal, lens: [focal, asp, 0, 0] };
  }
  // the same fir branches, drawn straight onto the screen for the walk up to the door
  function cards(lens, time, list) {
    const g = P.card; gl.useProgram(g.p); gl.depthMask(false); gl.uniform3f(g.u.cam, 0, 0, 0); gl.uniform4f(g.u.lens, ...lens); gl.uniform1f(g.u.t, time); gl.uniform1f(g.u.fog, 0); gl.uniform1f(g.u.mist, 0);
    bind(g, 'noise', 0, T.noise);
    list((tex, bx, by, bw, bh, z, sway, sun, soft) => { bind(g, 'photo', 1, tex); gl.uniform1f(g.u.soft, soft); gl.uniform1f(g.u.sun, sun); gl.uniform4f(g.u.box, bx, by, bw, bh); gl.uniform2f(g.u.at, z, sway); quad(); }, T.firL);
    gl.depthMask(true);
  }
  return { gl, resize, draw, texture, bind, cards, noise: T.noise, setLodge(img, time) { T.lodge = texture(img); detailAt = time; } };
}
