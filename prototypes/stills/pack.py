# python3 pack.py: the finished stills (final/<id>-<view>.png) made small for the website mock-up: WebP pictures in
# ../website-mockup/src/stills/ and stills.json with each book's backdrop colour and its views, in showing order (the
# cover, each inner page on its own, the back), and for wide screens the open book with both its pages ('wide').
# With each picture goes where zooming in should land: the part that then
# fills the picture box from side to side (the whole cover; a page's print), as left, top and right in shares of the picture.
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'website-mockup', 'src', 'stills')
os.makedirs(OUT, exist_ok=True)
index = {}


def target(im, v):
    g = np.asarray(im.convert('L'), dtype=np.float64)
    H, W = g.shape
    if v in ('front', 'back') or v[0] == 's':
        # The book: what differs from the backdrop at the picture's rim.
        rgb = np.asarray(im, dtype=np.float64)
        rim = np.concatenate([rgb[:20].reshape(-1, 3), rgb[-20:].reshape(-1, 3)])
        ys, xs = np.where(np.abs(rgb - np.median(rim, 0)).max(-1) > 45)
        x0, x1, y0 = np.percentile(xs, 0.5) - 0.02 * W, np.percentile(xs, 99.5) + 0.02 * W, np.percentile(ys, 0.5) - 0.02 * H
    else:
        # The page's print: the widest run of columns with ink in them that does not run off the picture (the facing
        # page's does), with a little paper round it; a nearly empty page still zooms to at least half the picture.
        ink = g < 110
        cols = ink.sum(0) > 0
        runs, s = [], None
        for x in range(W + 1):
            on = x < W and cols[max(0, x - 30):x + 31].any()
            if on and s is None:
                s = x
            if not on and s is not None:
                runs.append((s, x)); s = None
        inside = [r for r in runs if r[0] > 0 and r[1] < W] or runs
        x0, x1 = max(inside, key=lambda r: r[1] - r[0])
        ys = np.where(ink[:, x0:x1].any(1))[0]
        y0 = ys.min() - 0.03 * H
        if x1 - x0 < 0.5 * W:
            c = (x0 + x1) / 2
            x0, x1 = c - 0.25 * W, c + 0.25 * W
    return [round(float(max(0, x0)) / W, 4), round(float(max(0, y0)) / H, 4), round(float(min(W, x1)) / W, 4)]

for id in sorted(os.listdir(os.path.join(HERE, 'in'))):
    if id == 'chart' or not os.path.exists(os.path.join(HERE, 'final', f'{id}-front.png')):
        continue
    meta = json.load(open(os.path.join(HERE, 'final', f'{id}.json')))
    shown = json.load(open(os.path.join(HERE, 'in', id, 'book.json')))['pagesShown']
    pages = [f'p{s}{k}' for s in range(shown) for k in (0, 1)]
    views = ['front'] + pages + ['back']
    have, zoom = [], {}
    for v in views:
        src = os.path.join(HERE, 'final', f'{id}-{v}.png')
        if not os.path.exists(src):
            continue
        im = Image.open(src).convert('RGB')
        zoom[v] = target(im, v)
        im.save(os.path.join(OUT, f'{id}-{v}.webp'), 'WEBP', quality=78, method=6)
        have.append(v)
    wide = []
    for k in range(shown):
        src = os.path.join(HERE, 'final', f'{id}-s{k}.png')
        if os.path.exists(src):
            im = Image.open(src).convert('RGB')
            zoom[f's{k}'] = target(im, f's{k}')
            im.save(os.path.join(OUT, f'{id}-s{k}.webp'), 'WEBP', quality=78, method=6)
            wide.append(f's{k}')
    index[id] = {'bg': meta['backdrop'], 'views': have, 'wide': wide, 'zoom': zoom}
json.dump(index, open(os.path.join(OUT, 'stills.json'), 'w'), indent=1)
size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print(len(index), 'books,', sum(len(b['views']) for b in index.values()), 'pictures,', round(size / 1024), 'KB')
