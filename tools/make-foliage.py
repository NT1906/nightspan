# Bakes the derived environment textures from CC0 photo scans into assets-src/tex; run tools/optimize-assets.mjs tex afterwards.
#   python3 -I tools/make-foliage.py <dir with the unpacked sources> <assets-src/tex>
# Sources: ambientCG LeafSet001/007/010/021/024 and Grass004 (1K-JPG, one folder each); Poly Haven tree_bark_03, rusty_metal_02, rosewood_veneer1 (1k, *_diff/_nor/_arm.jpg in one folder "ph").
# leaf_atlas_diff / leaf_atlas_mask (R = normal x, G = alpha, B = normal y), 1024: plane twig | beech twig / locust twig | far clump, two autumn leaves, one brown leaf + opaque corner.
# street_grunge, 512: R = rust and chipped paint, G = wood grain, B = zinc spangle. Tileable.
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1], sys.argv[2]
R = np.random.default_rng(41)
rd = lambda p, m='RGB': np.asarray(Image.open(p).convert(m)).astype(np.float32) / 255
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
def save(a, n, q=96): Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)).save(f'{out}/{n}.jpg', quality=q, subsampling=0); print(n, a.shape)

def leaves(name, turn, target):  # every leaf cut out, stem at the left edge, mean colour (sRGB 0..255) moved to target
    d = f'{src}/{name}/{name}_1K-JPG_'; c, a, n = lin(rd(d + 'Color.jpg')), rd(d + 'Opacity.jpg', 'L'), rd(d + 'NormalGL.jpg') * 2 - 1
    lab, k = nd.label(nd.binary_opening(a > .5, iterations=1)); r = []
    for s in nd.find_objects(lab):
        if (s[0].stop - s[0].start) * (s[1].stop - s[1].start) < 9000: continue
        q = tuple(slice(max(0, z.start - 6), z.stop + 6) for z in s); C, A, N = c[q], a[q], n[q]
        if turn: C, A, N = np.rot90(C, 3), np.rot90(A, 3), np.rot90(N, 3); C, A, N = C[:, ::1], A, np.dstack([N[..., 1], -N[..., 0], N[..., 2]])  # stem at the bottom -> stem at the left (clockwise quarter turn)
        r.append([C.copy(), A.copy(), N.copy()])
    if target is not None:
        g = lin(np.array(target) / 255.) / np.mean([(C * A[..., None]).sum((0, 1)) / A.sum() for C, A, N in r], 0)
        for l in r: l[0] = l[0] * g
    return r

class Sheet:
    def __init__(s, n): s.n = n; s.c = np.zeros((n, n, 3), np.float32); s.a = np.zeros((n, n), np.float32); s.nx = np.zeros((n, n), np.float32); s.ny = np.zeros((n, n), np.float32)
    def put(s, leaf, x, y, th, L, sq, shade, tint=(1, 1, 1), sh=.5, flip=False):  # stem at x,y (y down), pointing along th
        C, A, N = leaf; h, w = A.shape; k = L / w; W, H = max(4, int(L)), max(4, int(h * k * sq))
        rs = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((W, H), Image.LANCZOS))
        a = rs(A); chan = [rs(C[..., i] * A) for i in range(3)] + [rs(N[..., 0] * A), rs(N[..., 1] * A)]
        if flip: a = a[::-1]; chan = [v[::-1] for v in chan]; chan[4] = -chan[4]
        m = int(np.hypot(W, H)) + 6; x0, y0 = int(x) - m, int(y) - m; x1, y1 = x0 + 2 * m, y0 + 2 * m; X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(s.n, x1), min(s.n, y1)
        if X1 <= X0 or Y1 <= Y0: return
        yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); u = (xx - x) * np.cos(th) + (yy - y) * np.sin(th); v = -(xx - x) * np.sin(th) + (yy - y) * np.cos(th) + H / 2
        sm = lambda b: nd.map_coordinates(b, [v, u], order=1, mode='constant'); al = np.clip(sm(a), 0, 1)
        if sh: q = np.s_[Y0:Y1, X0:X1]; s.c[q] *= (1 - sh * nd.shift(nd.gaussian_filter(al, L * .05 + 1), (L * .05, L * .02)))[..., None]
        col = np.stack([sm(z) for z in chan[:3]], -1) * shade * np.array(tint); nx, ny = sm(chan[3]), -sm(chan[4])
        tx, ty = R.normal(0, .3), R.normal(0, .3); wx = nx * np.cos(th) - ny * np.sin(th) + tx * al; wy = nx * np.sin(th) + ny * np.cos(th) + ty * al
        q = np.s_[Y0:Y1, X0:X1]; i = 1 - al; s.c[q] = s.c[q] * i[..., None] + col; s.nx[q] = s.nx[q] * i + wx; s.ny[q] = s.ny[q] * i - wy; s.a[q] = s.a[q] * i + al
    def stem(s, pts, w0, w1, col=(.045, .034, .022)):
        for (x, y), (p, q), t in zip(pts, pts[1:], np.linspace(0, 1, len(pts))):
            w = w0 + (w1 - w0) * t; m = int(w) + 3; X0, X1, Y0, Y1 = max(0, int(min(x, p)) - m), min(s.n, int(max(x, p)) + m), max(0, int(min(y, q)) - m), min(s.n, int(max(y, q)) + m)
            if X1 <= X0 or Y1 <= Y0: continue
            yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); dx, dy = p - x, q - y; f = np.clip(((xx - x) * dx + (yy - y) * dy) / (dx * dx + dy * dy + 1e-6), 0, 1); d = np.hypot(xx - x - f * dx, yy - y - f * dy); al = np.clip(w / 2 - d + .5, 0, 1); z = np.s_[Y0:Y1, X0:X1]; i = 1 - al
            s.c[z] = s.c[z] * i[..., None] + al[..., None] * np.array(col) * (1.3 - .5 * d / w)[..., None]; s.a[z] = s.a[z] * i + al; s.nx[z] *= i; s.ny[z] *= i
    def done(s, n):  # downsample, fill the colour under the holes from its neighbours so mip levels keep it
        f = s.n // n; b = lambda v: v.reshape(n, f, n, f, *v.shape[2:]).mean((1, 3)); c, a, x, y = b(s.c), b(s.a), b(s.nx), b(s.ny); C, W = c.copy(), a.copy() + 1e-5; acc, w = C / W[..., None] * (W > .3)[..., None], (W > .3).astype(np.float32)
        base, bw = acc.copy(), w.copy()
        for g in (2, 6, 20, 80): cc = np.stack([nd.gaussian_filter(acc[..., i], g) for i in range(3)], -1); ww = nd.gaussian_filter(w, g); fill = cc / (ww[..., None] + 1e-6); m = (bw < .5) & (ww > .02); base[m] = fill[m]; bw[m] = 1
        base[bw < .5] = np.median(base[bw > .5], 0)
        return base, a, x / (a + 1e-3), y / (a + 1e-3)

def walk(x, y, th, L, n, bend=.5, wob=.16):
    p = [(x, y)]; t = [th]; b = R.normal(0, bend)
    for i in range(n): th += b / n + R.normal(0, wob); x += np.cos(th) * L / n; y += np.sin(th) * L / n; p.append((x, y)); t.append(th)
    return p, t
def tint(): g = R.normal(0, .07); w = R.normal(0, .1); return (1 + g + w, 1 + g, 1 + g - w * .8)

def twig(set_, L, step, shoots, n=1024, squeeze=(.5, 1), hang=.25):  # a branch end seen from the side: shoots in three depth layers, leaves alternating along them
    s = Sheet(n); lim = n * .485
    for shade, cnt in ((.42, shoots), (.68, shoots), (1., shoots)):
        main, mt = walk(n * .5 + R.normal(0, 14), n * .985, -np.pi / 2 + R.normal(0, .1), n * .8, 9, .25, .07); lines = [(main, mt, 9)]
        for j in range(cnt): i = 1 + int(R.integers(0, 6)); sd = 1 if j % 2 else -1; p, t = walk(*main[i], mt[i] + sd * R.uniform(.55, 1.15), n * R.uniform(.3, .5) * (1 - .05 * i), 7, .5, .12); lines.append((p, t, 5))
        for p, t, w in lines: s.stem(p, w, 2)
        put = []
        for p, t, w in lines:
            for (x, y), (x2, y2), th in zip(p, p[1:], t[1:]):
                d = np.hypot(x2 - x, y2 - y); m = max(1, int(d / step + R.random()))
                for i in range(m):
                    f = R.random(); X, Y = x + (x2 - x) * f, y + (y2 - y) * f
                    for sd in (-1, 1):
                        if R.random() < .2: continue
                        a = th + sd * R.uniform(.45, 1.25); a += hang * np.cos(a); l = L * R.uniform(.62, 1.1); ex, ey = X + np.cos(a) * l * .9, Y + np.sin(a) * l * .9
                        if np.hypot(ex - n / 2, ey - n / 2) > lim * (.86 + .14 * np.sin(np.arctan2(ey - n / 2, ex - n / 2) * 7 + shade * 9)) or ey > n - 10: continue
                        put.append((X, Y, a, l))
            put.append((*p[-1], t[-1], L * .9))
        R.shuffle(put)
        for X, Y, a, l in put:
            ex, ey = X + np.cos(a) * l, Y + np.sin(a) * l
            if min(X, Y, ex, ey) < 8 or max(X, ex, ey) > n - 8: continue
            s.put(set_[R.integers(len(set_))], X, Y, a, l, R.uniform(*squeeze), shade * R.uniform(.8, 1.15), tint(), .4, R.random() < .5)
    return s
def pinnate(set_, n=1024):  # locust: feathered compound leaves on thin shoots
    s = Sheet(n)
    for shade, cnt in ((.42, 6), (.68, 6), (1., 6)):
        main, mt = walk(n * .5 + R.normal(0, 14), n * .985, -np.pi / 2 + R.normal(0, .1), n * .72, 9, .3, .07); s.stem(main, 8, 2); fr = [(main[-1], mt[-1])]
        for j in range(cnt): i = 1 + int(R.integers(0, 8)); p, t = walk(*main[i], mt[i] + (1 if j % 2 else -1) * R.uniform(.5, 1.2), n * R.uniform(.16, .34), 5, .5, .12); s.stem(p, 5, 2); fr += [(p[k], t[k] + R.choice([-1, 1]) * R.uniform(.4, 1.1)) for k in (1, 2, 3, 4)] + [(p[-1], t[-1])]
        R.shuffle(fr)
        for (x, y), th in fr:
            p, t = walk(x, y, th + .35 * np.cos(th), n * R.uniform(.17, .25), 11, .5, .05); ok = [i for i, (X, Y) in enumerate(p) if min(X, Y) > 60 and max(X, Y) < n - 60 and np.hypot(X - n / 2, Y - n / 2) < n * .47]; m = next((i for i in range(len(p)) if i not in ok), len(p)); p, t = p[:m], t[:m]
            if m < 4: continue
            s.stem(p, 2.4, 1.4, (.05, .055, .02)); k = shade * R.uniform(.8, 1.15); tn = tint()
            for (X, Y), a in zip(p[1:], t[1:]):
                for sd in (-1, 1):
                    b = a + sd * R.uniform(.95, 1.3); l = n * R.uniform(.042, .056)
                    if min(X, Y) < 60 or max(X, Y) > n - 60 or np.hypot(X - n / 2, Y - n / 2) > n * .47: continue
                    s.put(set_[R.integers(len(set_))], X, Y, b, l, R.uniform(.6, 1.), k * R.uniform(.9, 1.1), tn, .25)
    return s
def clump(set_, n=1024):  # a whole tuft for distant trees
    s = Sheet(n)
    for i in range(1500):
        f = i / 1500; a = R.uniform(0, 6.283); lob = .8 + .13 * np.sin(a * 5 + 1) + .07 * np.sin(a * 9); q = np.sqrt(R.random()) * lob
        if q > .55 and R.random() < .45: continue
        s.put(set_[R.integers(len(set_))], n / 2 + np.cos(a) * q * n * .46, n / 2 + np.sin(a) * q * n * .46, R.uniform(0, 6.283), n * R.uniform(.05, .075), R.uniform(.5, 1), (.42 + .6 * f) * R.uniform(.8, 1.15), tint(), .35)
    return s
def single(leaf, n=256, deg=0): s = Sheet(n * 2); s.put(leaf, 26, n, 0, n * 1.86, 1 if leaf[1].shape[0] * 1.86 * n / leaf[1].shape[1] < 1.9 * n else 1.86 * n / (leaf[1].shape[0] * 1.86 * n / leaf[1].shape[1]), 1, (1, 1, 1), 0); return s

plane, beech, small = leaves('LeafSet010', 1, (84, 104, 50)), leaves('LeafSet024', 1, (70, 92, 46)), leaves('LeafSet001', 1, (92, 107, 54))
maple, oval = leaves('LeafSet021', 1, None), leaves('LeafSet007', 0, None); maple.sort(key=lambda l: -float((nd.binary_fill_holes(l[1] > .5) == (l[1] > .5)).mean())); print(len(plane), len(beech), len(small), len(maple), len(oval))
D, K = np.zeros((1024, 1024, 3), np.float32), np.zeros((1024, 1024, 3), np.float32)
def cell(s, x, y, n):
    c, a, nx, ny = s.done(n); D[y:y + n, x:x + n] = srgb(c); K[y:y + n, x:x + n] = np.dstack([nx * .5 + .5, a, ny * .5 + .5])
cell(twig(plane, 172, 74, 5), 0, 0, 512); cell(twig(beech, 112, 40, 6), 512, 0, 512); cell(pinnate(small), 0, 512, 512); cell(clump(beech), 512, 512, 256)
cell(single(maple[0]), 768, 512, 256); cell(single(oval[4 % len(oval)]), 512, 768, 256); cell(single(maple[1]), 768, 768, 256); K[992:, 992:] = (.5, 1, .5); D[992:, 992:] = .4
save(D, 'leaf_atlas_diff'); save(K, 'leaf_atlas_mask')
# scale of alpha that keeps the share of leaf (alpha > .42) on every mip level: the constants in props/trees.js come from here
for n, (x, y) in {'plane': (0, 0), 'beech': (512, 0), 'locust': (0, 512)}.items():
    a = K[y:y + 512, x:x + 512, 1]; want = (a > .42).mean(); r = []
    for m in range(7): r.append(round(float(.42 / max(1e-3, np.quantile(a, 1 - want))), 2)); a = a.reshape(a.shape[0] // 2, 2, -1, 2).mean((1, 3))
    print(n, 'cover', round(float(want), 3), r)

half = lambda a, k=2: a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3))
b = lin(rd(f'{src}/ph/tree_bark_03_diff.jpg')); l = b @ np.array([.3, .6, .1]); b = b * .25 + l[..., None] * np.array([1.06, 1., .9]) * .75; save(srgb(half(b * .5)), 'street_bark_diff'); n = half(rd(f'{src}/ph/tree_bark_03_nor.jpg') * 2 - 1); n /= np.linalg.norm(n, axis=-1, keepdims=True); save(n * .5 + .5, 'street_bark_nor')
save(rd(f'{src}/Grass004/Grass004_1K-JPG_Color.jpg'), 'street_grass_diff', 94)

rust = half(rd(f'{src}/ph/rusty_metal_02_diff.jpg')); m = rust[..., 0] - rust[..., 2]; rank = lambda v: (np.argsort(np.argsort(v.ravel())) / v.size).reshape(v.shape); m = rank(m)
g = half(rd(f'{src}/ph/rosewood_veneer1_diff.jpg')).mean(-1); g = rank(g - np.stack([nd.gaussian_filter(g, 60, mode='wrap')])[0])
if np.abs(np.diff(g, axis=0)).mean() < np.abs(np.diff(g, axis=1)).mean(): g = g.T  # grain runs along x... so brightness changes quickest along y
P = R.random((420, 2)) * 512; yy, xx = np.mgrid[0:512, 0:512]; best = np.full((512, 512), 1e9); idv = np.zeros((512, 512)); val = R.random(420)
for (px, py), v in zip(P, val): dx = np.abs(xx - px); dy = np.abs(yy - py); d = np.minimum(dx, 512 - dx) ** 2 + np.minimum(dy, 512 - dy) ** 2; q = d < best; best[q] = d[q]; idv[q] = v
z = nd.gaussian_filter(idv, .8, mode='wrap') * .6 + rank(nd.gaussian_filter(R.random((512, 512)), 22, mode='wrap')) * .4
save(np.dstack([m, g if g.shape == (512, 512) else m, z]), 'street_grunge')
