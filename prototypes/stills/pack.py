# python3 pack.py: the finished stills (final/<id>-<view>.png) made small for the website mock-up: WebP pictures in
# ../website-mockup/src/stills/ and stills.json with each book's backdrop colour and its views, in showing order.
import json, os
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
    views = ['front', 'back'] + [f'p{s}{k}' for s in range(shown) for k in (0, 1)] + [f's{s}' for s in range(shown)]
    have = []
    for v in views:
        src = os.path.join(HERE, 'final', f'{id}-{v}.png')
        if not os.path.exists(src):
            continue
        im = Image.open(src).convert('RGB')
        # Pictures of the closed book and its pages at 720 x 900; whole spreads at 1200 x 800.
        im = im.resize((1200, 800) if v.startswith('s') else (720, 900), Image.LANCZOS)
        im.save(os.path.join(OUT, f'{id}-{v}.webp'), 'WEBP', quality=80, method=6)
        have.append(v)
    index[id] = {'bg': meta['backdrop'], 'views': have}
json.dump(index, open(os.path.join(OUT, 'stills.json'), 'w'), indent=1)
size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print(len(index), 'books,', sum(len(b['views']) for b in index.values()), 'pictures,', round(size / 1024), 'KB')
