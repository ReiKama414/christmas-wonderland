"""Foliage colour metric: mean/median of green-hued pixels inside the tree box (ornaments/lights excluded)."""
import sys, colorsys
from PIL import Image

def stats(im, box):
    px = im.crop(box).convert('RGB').getdata()
    fol = []
    for r, g, b in px:
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if 0.14 <= h <= 0.45 and s > 0.25 and v > 0.06:
            fol.append((r, g, b, v))
    n = len(fol)
    if not n:
        return None
    mean = tuple(int(sum(p[i] for p in fol) / n) for i in range(3))
    vs = sorted(p[3] for p in fol)
    return {'mean': mean, 'v_median': round(vs[n // 2], 3), 'v_p90': round(vs[int(n * 0.9)], 3), 'share': round(n / (len(px)), 3)}

ref = Image.open('references/full/t06_6.png').convert('RGB').crop((0, 420, 1080, 1330))
app = Image.open(sys.argv[1] if len(sys.argv) > 1 else 'e2e/visual/out/ref-3d-square-high.png').convert('RGB')
app = app.resize((910, 910))
print('ref', stats(ref, (330, 300, 700, 700)))
print('app', stats(app, (300, 250, 620, 650)))
