# python3 pack.py: the finished stills (final/<id>-<view>.png) made small for the website mock-up: WebP pictures in
# ../website-mockup/src/stills/ and stills.json with each book's backdrop colour and its views, in showing order (the
# cover, each inner page on its own, the back). Each inner page also goes in flat and sharp for reading (in/<id>/p*.png,
# the page as intake straightens it), cut to its print with a little paper round it, so the text fills a phone's screen.
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'website-mockup', 'src', 'stills')
os.makedirs(OUT, exist_ok=True)
index = {}
for id in sorted(os.listdir(os.path.join(HERE, 'in'))):
    if id == 'chart' or not os.path.exists(os.path.join(HERE, 'final', f'{id}-front.png')):
        continue
    meta = json.load(open(os.path.join(HERE, 'final', f'{id}.json')))
    shown = json.load(open(os.path.join(HERE, 'in', id, 'book.json')))['pagesShown']
    pages = [f'p{s}{k}' for s in range(shown) for k in (0, 1)]
    views = ['front'] + pages + ['back']
    have = []
    for v in views:
        src = os.path.join(HERE, 'final', f'{id}-{v}.png')
        if not os.path.exists(src):
            continue
        im = Image.open(src).convert('RGB')
        im = im.resize((720, 900), Image.LANCZOS)
        im.save(os.path.join(OUT, f'{id}-{v}.webp'), 'WEBP', quality=80, method=6)
        have.append(v)
    read = []
    for v in pages:
        im = Image.open(os.path.join(HERE, 'in', id, v + '.png')).convert('RGB')
        g = np.asarray(im.convert('L'), dtype=np.float64)
        ink = np.abs(g - np.median(g)) > 40
        # The fold's shadow and the paper's cut edges are not print: the outer 2% of the page is left out.
        e = round(im.width * 0.02)
        ink[:, :e] = ink[:, -e:] = False
        ink[:e] = ink[-e:] = False
        ys, xs = np.where(ink)
        if not len(xs):
            continue
        # The print with 5 mm of paper round it, never narrower than two thirds of the page (a nearly empty page stays a page).
        pad, W, H = round(im.width * 5 / json.load(open(os.path.join(HERE, 'in', id, 'book.json')))['w']), im.width, im.height
        x0, x1 = max(e, xs.min() - pad), min(W - e, xs.max() + pad)
        if x1 - x0 < W * 2 / 3:
            c = (x0 + x1) / 2
            x0 = int(max(e, min(W - e - W * 2 / 3, c - W / 3))); x1 = int(x0 + W * 2 / 3)
        im = im.crop((x0, max(e, ys.min() - pad), x1, min(H - e, ys.max() + pad)))
        im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
        im.save(os.path.join(OUT, f'{id}-read-{v}.webp'), 'WEBP', quality=72, method=6)
        read.append(v)
    index[id] = {'bg': meta['backdrop'], 'views': have, 'read': read}
json.dump(index, open(os.path.join(OUT, 'stills.json'), 'w'), indent=1)
size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print(len(index), 'books,', sum(len(b['views']) for b in index.values()), 'pictures,', round(size / 1024), 'KB')
