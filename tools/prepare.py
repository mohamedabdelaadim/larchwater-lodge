"""Photo + depth map -> small web textures. usage: prepare.py photo.jpg depth.npy fir_l.png fir_r.png outdir"""
import sys, os, json, numpy as np, cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
pool = ThreadPoolExecutor(4); jobs = []
photo, dnpy, fl, fr, out = sys.argv[1:]
im = cv2.imread(photo); H, W = im.shape[:2]
d = np.load(dnpy); h, w = d.shape

# The lake is flat, so disparity on it is a straight line in y. That line gives the horizon and the real scale.
ys = np.arange(540, 665); k = np.mean([np.polyfit(ys, d[540:665, x], 1) for x in range(40, 1000, 40)], 0)
D0 = .2; slope = k[0]; horizon = (D0 - k[1]) / slope
assert .03 < slope < .04 and 440 < horizon < 465, (slope, horizon)
inv = np.clip((d - D0) / slope, 0, None)            # = f*camHeight/Z, in depth-map pixels below the horizon

# Snap depth edges to photo edges, then keep the bank at the height of the water.
g = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
inv = cv2.ximgproc.guidedFilter(g, inv.astype(np.float32), 3, 40) if hasattr(cv2, 'ximgproc') else cv2.medianBlur(inv.astype(np.float32), 3)

# Waterline, read off the photo (x, y in 1600-px coordinates).
line = np.array([[0, 763], [330, 762], [500, 760], [640, 764], [780, 766], [800, 776], [850, 781], [1130, 784], [1250, 783], [1470, 772], [1500, 768], [1600, 768]], float)
line[:, 0] *= w / 1600; line[:, 1] *= w / 1600
cut = int(line[:, 1].max()) + 6
CROP = cut / h                                       # only the part above the water is shipped
yy = np.arange(h)[:, None]; wl = np.interp(np.arange(w), line[:, 0], line[:, 1])[None]
floor = np.clip(yy - horizon, 0, None)
def poly(pts):
    m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.int32(np.array(pts) * w / 1600)], 1); return cv2.dilate(m, np.ones((5, 5), np.uint8)).astype(bool)
lodge = poly([(788, 800), (788, 722), (830, 688), (838, 674), (880, 652), (1055, 552), (1155, 574), (1155, 536), (1236, 541), (1236, 600), (1458, 680), (1458, 730), (1478, 742), (1478, 800)])
shed = poly([(680, 685), (745, 640), (862, 660), (868, 690), (832, 702), (800, 736), (700, 734)])
# Forest: soft depth, so trees drift apart gently instead of tearing. Buildings are left out of the blur.
blur = lambda a, s: cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s)
def fill(a, m, s): return blur(a * m, s) / np.maximum(blur(m, s), 1e-4)
# Two layers: everything nearer than the hillside (trees, shore, lodge) and the mountain behind it.
fg = (cv2.medianBlur(np.float32(d), 5) > .92) | lodge | shed | (yy > horizon - 40)
n, lab, st, _ = cv2.connectedComponentsWithStats(np.uint8(fg)); fg = lab == 1 + st[1:, 4].argmax()
fg = cv2.morphologyEx(np.uint8(fg), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))) > 0   # close thin gaps between trees
_, sky = cv2.connectedComponents(np.uint8(~fg)); fg = sky != sky[2, w // 2]
farinv = fill(inv, (~fg).astype(np.float32), 25)
keep = (fg & ~(lodge | shed) & (yy < wl)).astype(np.float32)
inv = fill(inv, keep, 45)
near = np.clip((yy - (wl - 14)) / 14, 0, 1); inv = inv * (1 - near) + floor * near
# Buildings: every column is a vertical wall standing on its own waterline, so straight lines stay straight.
base = blur(np.broadcast_to(wl - horizon, (h, w)), 12)
near = np.exp(-cv2.distanceTransform(np.uint8(~lodge), cv2.DIST_L2, 5) / 40); inv = inv * (1 - near) + base * near   # forest meets the lodge without a step
inv = np.where(shed, 37, inv); inv = np.where(lodge, base, inv)
inv, farinv, fgcut = inv[:cut], farinv[:cut], fg[:cut]
MAX = 80.
enc = lambda a: np.uint8(np.clip(a / MAX, 0, 1) ** .5 * 255)
os.makedirs(out, exist_ok=True)
small = lambda a: cv2.resize(enc(a), (640, round(640 * cut / w)), interpolation=cv2.INTER_NEAREST)
cv2.imwrite(f'{out}/depth.png', np.dstack([small(inv) * 0, small(farinv), small(inv)]))   # red: near layer, green: mountain

top = im[:round(H * CROP)]
mask = np.uint8(255 * (np.arange(top.shape[0])[:, None] <= np.interp(np.arange(W), line[:, 0] * W / w, line[:, 1] * W / w)[None]))
edge = cv2.GaussianBlur(cv2.resize(np.uint8(fgcut) * 255, (W, top.shape[0]), interpolation=cv2.INTER_CUBIC), (0, 0), 3)
mask = np.minimum(mask, edge)
# Mountain layer: behind the trees, continue it with its own mirrored texture.
fw = 1280; fh = round(fw * top.shape[0] / W); far = cv2.resize(top, (fw, fh), interpolation=cv2.INTER_AREA)
m = cv2.resize(np.uint8(~fgcut), (fw, fh), interpolation=cv2.INTER_NEAREST)
tl = np.where(m.all(0), fh, m.argmin(0)).astype(np.float32); tl = cv2.GaussianBlur(cv2.erode(tl[None], np.ones((1, 25))), (0, 0), 8)[0]
my, mx = np.mgrid[:fh, :fw].astype(np.float32); my = np.where(my > tl, np.abs(2 * tl - my), my)
shade = np.uint8(cv2.remap(far, mx, my, cv2.INTER_LINEAR) * .5 + np.array([24, 40, 26]) * .5)   # as dark as the forest it stands behind
far = np.where(m[..., None] > 0, far, shade)
def webp(*a): jobs.append(pool.submit(save, *a))
def save(name, bgr, a, width, q):
    size = (width, round(width * bgr.shape[0] / bgr.shape[1]))
    r = cv2.cvtColor(cv2.resize(bgr, size, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    if a is not None: r = np.dstack([r, cv2.resize(a, size, interpolation=cv2.INTER_AREA)])
    Image.fromarray(r).save(f'{out}/{name}.webp', quality=q, alpha_quality=50, method=6); print(name, size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
webp('far', far, None, 1280, 62); webp('lake', top, mask, 2560, 70); webp('lake-m', top, mask, 1440, 66)
# Sharp close-up of the lodge, used once the camera is near.
x0, y0, x1, y1 = .40, .50, .94, 1.0
t = top.shape[0]; X0, X1, Y0, Y1 = [round(v) for v in (x0 * W, x1 * W, y0 * t, y1 * t)]
webp('lodge', top[Y0:Y1, X0:X1], mask[Y0:Y1, X0:X1], 2400, 74); webp('lodge-m', top[Y0:Y1, X0:X1], mask[Y0:Y1, X0:X1], 1400, 68)
webp('still', im[:, :], None, 1920, 70); webp('still-m', im[:, round(.49 * W):round(.49 * W) + round(H * .62)], None, 900, 68)
# Colour of the lake itself: the photo's water, blurred until only the hue is left.
wat = cv2.GaussianBlur(cv2.resize(im[round(H * .77):], (96, 32), interpolation=cv2.INTER_AREA), (0, 0), 3)
cv2.imwrite(f'{out}/tint.png', wat)
for n, p in (('fir-l', fl), ('fir-r', fr)):
    if os.path.exists(p):
        f = cv2.imread(p, cv2.IMREAD_UNCHANGED); webp(n, f[..., :3], f[..., 3], 760, 55)
[j.result() for j in jobs]
json.dump(dict(aspect=W / top.shape[0], horizon=horizon / w, max=MAX / w, crop=CROP, lodge=[x0, y0, x1, y1]), open(f'{out}/scene.json', 'w'))
print(open(f'{out}/scene.json').read())
