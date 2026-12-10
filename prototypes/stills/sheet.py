# scratch: contact sheets of the finished stills, one row per book (front, back, then pages and spreads)
import os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(HERE, 'final')
ids = sorted({f.rsplit('-', 1)[0] for f in os.listdir(F) if f.endswith('.png')})
ids = [i for i in ids if not sys.argv[2:] or i in sys.argv[2:]]
rows = []
for i in ids:
    vs = sorted([f for f in os.listdir(F) if f.startswith(i + '-') and f.endswith('.png') and f[len(i) + 1:-4] in ('front', 'back') or (f.startswith(i + '-') and f[len(i) + 1] in 'ps' and f[len(i) + 2:-4].isdigit())], key=lambda f: (f[len(i) + 1:-4] not in ('front', 'back'), f))
    ims = [Image.open(os.path.join(F, v)).convert('RGB') for v in vs]
    ims = [im.resize((round(im.width * 200 / im.height), 200)) for im in ims]
    row = Image.new('RGB', (sum(im.width + 6 for im in ims) + 130, 206), 'white')
    ImageDraw.Draw(row).text((4, 90), i, fill='black'); x = 130
    for im in ims: row.paste(im, (x, 3)); x += im.width + 6
    rows.append(row)
sheet = Image.new('RGB', (max(r.width for r in rows), sum(r.height for r in rows)), 'white'); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height
sheet.save(sys.argv[1]); print(len(ids), 'books', sheet.size)
