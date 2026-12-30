"""Door, lounge and room photos -> web textures. usage: inside.py assetdir outdir [names]   (names: only write these, e.g. "leaf|door")"""
import sys, os, re, json, numpy as np, cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
A, out, *only = sys.argv[1:]; pool = ThreadPoolExecutor(4); jobs = []
read = lambda n: cv2.imread(f'{A}/src/{n}.jpg')
blur = lambda a, s: cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s)
def save(name, bgr, a, width, q):
    size = (width, round(width * bgr.shape[0] / bgr.shape[1])); r = cv2.cvtColor(cv2.resize(bgr, size, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    if a is not None: r = np.dstack([r, cv2.resize(a, size, interpolation=cv2.INTER_AREA)])
    Image.fromarray(r).save(f'{out}/{name}.webp', quality=q, alpha_quality=70, method=5); print(name, size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
def webp(*a): 
    if not only or re.match(only[0], a[0]): jobs.append(pool.submit(save, *a))
def tone(im, gain, sat, black=0., gamma=1.):               # one shared look: warm timber, soft blacks
    f = (np.float32(im) / 255) ** gamma * np.float32(gain[::-1]); l = f @ np.float32([.11, .59, .3])
    return np.uint8(np.clip(l[..., None] + (f - l[..., None]) * sat + black * (1 - f), 0, 1) * 255)
def patch(im, x0, y0, x1, y1, dx, dy, f=18):                # cover a sign with the same wood from next to it
    m = np.zeros(im.shape[:2], np.float32); m[y0 + f:y1 - f, x0 + f:x1 - f] = 1; m = blur(m[y0:y1, x0:x1], f / 2.5)[..., None]
    im[y0:y1, x0:x1] = np.uint8(im[y0:y1, x0:x1] * (1 - m) + im[y0 + dy:y1 + dy, x0 + dx:x1 + dx] * m)
def light(h, px):                                           # height in metres -> how much sky each point sees, and the shadow of an upper-left sun
    ao = np.ones_like(h)
    for s, k in ((3, .5), (9, .6), (24, .5)): ao -= k * np.clip((blur(h, s) - h) / (s * px * 1.6), 0, 1) * .6
    lit = np.ones_like(h); step = 1.5 * px
    for i in range(1, 34):                                  # walk towards the sun; anything higher than the ray hides it
        M = np.float32([[1, 0, .60 * i * 1.5], [0, 1, 1.0 * i * 1.5]]); up = cv2.warpAffine(h, M, h.shape[::-1], borderMode=cv2.BORDER_REPLICATE)
        lit = np.minimum(lit, 1 - np.clip((up - h - i * step * .80) / .003, 0, 1))
    return np.clip(ao, .2, 1), blur(lit, 1.2)
HLO, HHI = -.04, .07
def relief(name, h, size):                                  # height only, one grey picture
    webp(name, np.dstack([np.uint8(np.clip((h - HLO) / (HHI - HLO), 0, 1) * 255)] * 3), None, size, 82)
def sunlit(im, h, px, sun=.30):                             # soft sun and sky light, with the shadows the real relief throws
    ao, lit = light(h, px); k = (.80 + sun * lit) * (.72 + .28 * ao); warm = np.float32([-.10, 0, .06]) * lit[..., None] * sun
    return np.uint8(np.clip(np.float32(im) * (k[..., None] + warm), 0, 255))

# ---- Door photo, straightened
d = read('7498447'); H, W = d.shape[:2]
M = cv2.getPerspectiveTransform(np.float32([[474, 870], [1571, 870], [1541, 3632], [458, 3632]]), np.float32([[465, 870], [1555, 870], [1555, 3632], [465, 3632]]))
patch(d, 1650, 1300, 1905, 1510, 0, 235)                    # real house number
dep = cv2.resize(np.load(f'{A}/d_7498447.npy'), (W, H), interpolation=cv2.INTER_CUBIC)
D, dep = [cv2.warpPerspective(a, M, (W, H), borderMode=cv2.BORDER_REFLECT) for a in (d, dep)]

# The door leaf on its own, with a height map measured from the photo (pixels of the leaf, heights in metres).
leaf = D[968:3632, 465:1555].copy(); lh, lw = leaf.shape[:2]; DOOR = 2.05; lp = DOOR / lh
h = np.zeros((lh, lw), np.float32)
def flat(pts, z): cv2.fillPoly(h, [np.int32(pts)], z)
L = cv2.cvtColor(leaf, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
flat([(0, 0), (1090, 0), (1090, 137), (0, 150)], .010)
flat([(158, 150), (942, 140), (942, 702), (158, 702)], -.014)
for p in ([(172, 156), (546, 156), (546, 407), (172, 386)], [(592, 156), (938, 152), (938, 407), (592, 409)], [(172, 434), (546, 450), (546, 699), (172, 699)], [(592, 452), (938, 450), (938, 699), (592, 699)]): flat(p, -.034)
flat([(546, 150), (592, 150), (592, 702), (546, 702)], -.012); flat([(166, 386), (546, 407), (942, 407), (942, 450), (546, 451), (166, 431)], -.008)
flat([(0, 152), (150, 152), (153, 922), (0, 925)], .024); flat([(940, 143), (1086, 143), (1090, 912), (942, 916)], .024)
flat([(155, 700), (940, 700), (940, 845), (155, 848)], .028)
b, g, r = [leaf[..., i].astype(np.float32) for i in range(3)]; iron = np.zeros((lh, lw), np.float32)
box = np.s_[862:1152, 440:640]; iron[box] = ((r - b)[box] < 34) & (r[box] > 26); iron = cv2.morphologyEx(iron, cv2.MORPH_CLOSE, np.ones((9, 9)))
n, lab, st, _ = cv2.connectedComponentsWithStats(np.uint8(iron)); iron = np.float32(np.isin(lab, [i for i in range(1, n) if st[i, 4] > 900]))
h = h * (1 - iron) + blur(iron, 5) * .013
cv2.fillPoly(h, [np.int32([(898, 1262), (925, 1236), (975, 1230), (1022, 1250), (1040, 1238), (1040, 1278), (1000, 1262), (960, 1250)])], .034); flat([(1040, 1140), (1086, 1140), (1086, 1462), (1040, 1462)], .008)
wood = 1 - blur(h < -.02, 2); h = blur(h, 1.6) + wood * np.clip(blur(L, 1.6) - blur(L, 16), -.22, .10) * .020      # joints and beads sink in
relief('leaf-h', h, 360)
webp('leaf', sunlit(tone(leaf, (1.05, .99, .94), .92, .012, .94), h, lp), None, 1000, 64)

# The wall: logs left of the door are not in the photo, so they continue with the mirrored logs from the right.
HW, HY0, HY1, SIDE = 1180, 775, 3632, 1650
def facade(a): return np.hstack([a[:, 1640:1640 + SIDE][:, ::-1], cv2.resize(a[:, 318:1640], (HW, H), interpolation=cv2.INTER_AREA), a[:, 1640:1640 + SIDE]])
wall, wd = facade(D), facade(dep)
top = 720; e = round(318 * HW / 1322); fe = 150; ramp = np.clip(np.arange(e) / fe, 0, 1)[None, :, None].astype(np.float32)   # above the left post the photo has its own logs: use them
own = cv2.resize(D[:top, :318], (e, top), interpolation=cv2.INTER_AREA).astype(np.float32); down = np.clip((640 - np.arange(top)) / 60, 0, 1)[:, None, None].astype(np.float32) * ramp
wall[:top, SIDE - e:SIDE] = np.uint8(wall[:top, SIDE - e:SIDE] * (1 - down) + own * down)
hh, ww = wall.shape[:2]; px = DOOR / (HY1 - HY0)
f = np.float32(wall); chroma = np.clip((f[..., 2] - f[..., 0]) / 70, 0, 1)[..., None]; l = f.mean(2, keepdims=True)
wall = np.uint8(np.clip(f * chroma + (f * .42 + l * np.float32([.72, .87, 1.08]) * .58) * (1 - chroma), 0, 255)); wall = tone(wall, (1.04, .98, .93), .96, .012, .98)   # grey logs lean to the brown of the lodge
w2 = cv2.resize(blur(wd, 6), (ww // 2, hh // 2)); L = cv2.resize(cv2.cvtColor(wall, cv2.COLOR_BGR2GRAY), (ww // 2, hh // 2), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
z = np.clip((w2 - np.median(w2)) / 4.2, -.10, .5) * .09
for x in (SIDE - 288, SIDE + HW): z[300:, x // 2:(x + 288) // 2] = .030                          # the two squared posts
z[335:HY0 // 2, SIDE // 2:(SIDE + HW) // 2] = .030; z[HY0 // 2 - 4:HY1 // 2 + 4, SIDE // 2 - 4:(SIDE + HW) // 2 + 4] = .030                                               # the lintel between them
z = blur(z, 2) + np.clip(blur(L, 2) - blur(L, 14), -.25, .12) * .030
hole = np.zeros_like(z); hole[HY0 // 2 - 10:HY1 // 2 + 10, SIDE // 2 - 10:(SIDE + HW) // 2 + 10] = 1; hole = blur(hole, 3); relief('door-h', z * (1 - hole) + .030 * hole, 640)
wall = sunlit(wall, cv2.resize(z, (ww, hh)), px, .26)
cx = SIDE + HW / 2; full = wall.copy(); full[HY0:HY1, SIDE:SIDE + HW] = cv2.resize(leaf, (HW, HY1 - HY0), interpolation=cv2.INTER_AREA)
wall[HY0 + 12:HY1 - 12, SIDE + 12:SIDE + HW - 12] = (18, 22, 28)
def frame(x0, x1): return dict(x=(x0 - cx) * px, w=(x1 - x0) * px, y=HY1 * px, h=hh * px, hole=[(SIDE - x0) / (x1 - x0), HY0 / hh, (SIDE + HW - x0) / (x1 - x0), HY1 / hh], crop=[x0 / ww, x1 / ww], post=288 / (x1 - x0))
m0, m1 = round(cx - .95 / px), round(cx + .95 / px); info = dict(door=frame(0, ww), door_p=frame(m0, m1), lo=HLO, hi=HHI)
webp('door', wall, None, 2200, 54); webp('door-p', wall[:, m0:m1], None, 1280, 58); webp('still-door', full[:, m0 - 400:m1 + 400], None, 1400, 58)

# ---- Lounge and room stay flat, sharp photos. Phones get a tall crop at full height.
def tall(im, u0, u1): return im[:, round(u0 * im.shape[1]):round(u1 * im.shape[1])]
r = read('9899840'); RH, RW = r.shape[:2]; patch(r, 770, 830, 910, 1070, 215, 60)   # exit sign
box = np.zeros((RH, RW), np.float32); cv2.fillPoly(box, [np.int32([(1735, 1702), (2322, 1702), (2322, 2196), (2210, 2228), (1860, 2250), (1740, 2262)])], 1.)
g = cv2.cvtColor(r, cv2.COLOR_BGR2GRAY).astype(np.float32); bars = np.clip((blur(g, 1.5) - blur(g, 16) - 1.5) / 7, 0, 1)      # the iron screen stands in front of the fire
y = blur(g, 9) / 255; lift = 1 + .85 * np.clip(1 - y / .16, 0, 1) * np.clip(1 - y / .16, 0, 1).clip(0, 1) * (1 - blur(box, 6)); r = np.uint8(np.clip(r * lift[..., None], 0, 255))   # the sofas keep their fabric in the shade
flame = blur(box * (1 - bars), 1.6); r = tone(r, (1.03, .98, .94), .97, .008, .84); A8 = np.uint8(255 - 215 * flame); LC = [.24, .60]
FIRE = [1735 / RW, 1690 / RH, 2322 / RW, 2235 / RH]; webp('lounge', r, A8, 2400, 66); webp('lounge-p', tall(r, *LC), tall(A8, *LC), 1300, 66); webp('still-lounge', tall(r, .12, .80), None, 1400, 60)

q = read('30070551'); QH, QW = q.shape[:2]; E0 = np.load(f'{A}/d_30070551.npy'); h0, w0 = E0.shape      # window panes become clear glass, with our own lake behind them
pane = np.zeros((h0, w0), np.uint8); xa, xb, ya, yb = [round(v) for v in (.31 * w0, .585 * w0, .20 * h0, .585 * h0)]
wallv = float(np.median(E0[ya:yb, round(.20 * w0):round(.27 * w0)])); pane[ya:yb, xa:xb] = E0[ya:yb, xa:xb] < wallv - .28
m9 = cv2.medianBlur(q, 9); glass = (cv2.resize(pane, (QW, QH), interpolation=cv2.INTER_LINEAR) > 0) & (m9.astype(np.float32) @ np.float32([-1, 0, 1]) < 62) & (m9.min(2) > 120)   # orange or dark means window frame
_, lab, st, _ = cv2.connectedComponentsWithStats(np.uint8(~glass)); glass |= np.isin(lab, np.where(st[:, 4] < 6000)[0])   # specks far outside are not frame
P = np.uint8(np.clip(blur(cv2.morphologyEx(np.uint8(glass), cv2.MORPH_OPEN, np.ones((9, 9))), 4) * 1.8 - .5, 0, 1) * 255)
C = lambda a: a[:round(.975 * a.shape[0]), :round(.95 * a.shape[1])]; q, P = C(tone(q, (1.03, .95, .92), .92, .01, .90)), C(P)
v = read('33191386'); vh, vw = v.shape[:2]; v = v[round(.33 * vh):round(.93 * vh), round(.02 * vw):round(.47 * vw)]
v = tone(cv2.GaussianBlur(v, (0, 0), 1.6), (1.18, 1.14, 1.10), .82, .20, .74); webp('view', v, None, 1100, 52)
RC = [.21, .78]; webp('room', q, 255 - P, 2400, 68); webp('room-p', tall(q, *RC), 255 - tall(P, *RC), 1400, 62)
bh, bw = q.shape[:2]; x0, y0, x1, y1 = [round(a * b) for a, b in zip([.31 / .95, .20 / .975, .585 / .95, .585 / .975], (bw, bh, bw, bh))]   # the same room as one flat picture, for the simple version
a = P[y0:y1, x0:x1, None] / 255.; vv = cv2.resize(v[:, :round(v.shape[0] * (x1 - x0) / (y1 - y0))], (x1 - x0, y1 - y0)); fl = q.copy(); fl[y0:y1, x0:x1] = np.uint8(fl[y0:y1, x0:x1] * (1 - a) + vv * a); webp('still-room', fl, None, 1500, 62)
c = read('cedar'); webp('cedar', tone(c, (.86, .80, 1.05), .80, 0, 1.25), None, 900, 50)

# ---- Real flames: 24 frames in one 6 x 4 sheet; the last ones melt into the first, so the loop has no jump.
fr = [cv2.imread(f'{A}/fire/{i:02d}.png').astype(np.float32) for i in range(1, 31)]
for i in range(6): fr[i] = fr[i] * (i + 1) / 7 + fr[24 + i] * (6 - i) / 7
fr = [cv2.resize(x[0:540, 190:770], (272, 252), interpolation=cv2.INTER_AREA) for x in fr[:24]]; webp('fire', np.uint8(np.vstack([np.hstack(fr[i:i + 6]) for i in range(0, 24, 6)])), None, 272 * 6, 58)
info.update(lounge=dict(ratio=RW / RH, crop=LC, fire=FIRE), room=dict(ratio=bw / bh, crop=RC), view=v.shape[1] / v.shape[0])
[j.result() for j in jobs]; json.dump(info, open(f'{out}/inside.json', 'w')); print(json.dumps(info))
