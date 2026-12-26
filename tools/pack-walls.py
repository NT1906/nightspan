# Makes the wall sheets of the city and the bridge from Poly Haven sets in assets-src/tex (see fetch-assets.mjs), for tools/optimize-assets.mjs to compress.
#   python3 tools/pack-walls.py [name ...]      then add wall_<name> to TEX in src/render/post/opt.js and run optimize-assets.mjs tex
# A sheet is one grey picture, four squares above each other, unpacked on the GPU by src/world/buildings/wallset.js:
#   1 brightness: sqrt(luminance / mean) / 2, the slow drift taken out so that repeats do not show   2, 3 normal x, y   4 hue: warmer (or rustier) than the mean > 0.5
# Pictures are rolled until their darkest row (a joint) is the lower edge: the shader may then shift each repeat sideways without a visible seam.
import sys, os, numpy as np
from PIL import Image, ImageFilter
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets-src', 'tex')
# name: source, flatten 0..1, roll rows, roll columns, hue channel pair, normal gain
SETS = {
  'brick_old': ('brick_wall_006', .6, 1, 0, (0, 2), 1.0), 'brick_smooth': ('brick_wall_10', .6, 1, 0, (0, 2), 1.0), 'limestone': ('marble_01', .35, 1, 0, (0, 2), 1.6), 'concrete': ('concrete_wall_008', .5, 1, 0, (0, 2), 1.3),
  'paint': ('green_metal_rust', .5, 0, 0, (0, 1), 1.0), 'plaster': ('painted_plaster_wall', .6, 0, 0, (0, 2), 1.3), 'granite': ('granite_tile_03', .5, 1, 1, (0, 2), 1.0), 'ribbed': ('box_profile_metal_sheet', .5, 0, 0, (0, 2), 1.0), 'boards': ('wood_textured_concrete', .5, 0, 0, (0, 2), 1.2),
}
for name in sys.argv[1:] or SETS:
    src, flat, rr, rc, (a, b), gain = SETS[name]
    c = np.asarray(Image.open(f'{D}/{src}_diff.jpg').convert('RGB')).astype(float) / 255; n = np.asarray(Image.open(f'{D}/{src}_nor.jpg').convert('RGB')).astype(float) / 127.5 - 1
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); l = c @ [.2126, .7152, .0722]; N = len(l)
    f = np.fft.fftfreq(N) * N; low = np.fft.ifft2(np.fft.fft2(l) * np.exp(-(f[:, None] ** 2 + f[None] ** 2) / (2 * 2.2 ** 2))).real; l = l / (low / low.mean()) ** flat; l /= l.mean()
    h = np.log2((c[..., a] + .004) / (c[..., b] + .004)); h -= np.median(h)
    r = -(int(np.argmin(np.convolve(np.r_[l.mean(1)[-3:], l.mean(1), l.mean(1)[:3]], np.ones(7) / 7, 'valid'))) + 1) if rr else 0; q = -int(np.argmin(l.mean(0))) if rc else 0
    out = [np.sqrt(np.clip(l, 0, None)) / 2, n[..., 0] * gain / 2 + .5, n[..., 1] * gain / 2 + .5, h / 4 + .5]; out = np.concatenate([np.roll(np.roll(o, r, 0), q, 1) for o in out])
    Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{D}/wall_{name}.jpg', quality=95)
    print(name, src, 'mean linear rgb %.3f %.3f %.3f' % tuple(c.reshape(-1, 3).mean(0)), 'brightness spread %.2f' % l.std(), 'hue spread %.2f' % h.std(), 'rolled', r, q)
