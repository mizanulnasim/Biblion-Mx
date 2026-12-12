# python3 comp.py: example pictures of several books (or several views of one book) in one top-view photo, put together
# from each book's ray-traced still. Each still gives the book itself and the shadow it throws; the shadow is carried
# onto one shared backdrop as how much it darkens what lies under it, so light and shadows stay the ray tracer's own.
# Pictures go to ../examples/.
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FIN, IN, OUT = os.path.join(HERE, 'final'), os.path.join(HERE, 'in'), os.path.join(HERE, '..', 'examples')
Y = np.array([0.2126, 0.7152, 0.0722])


def lin(a):
    a = a / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, 12.92 * a, 1.055 * a ** (1 / 2.4) - 0.055)


def hexlin(h):
    return lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float64))


def box(a, r):
    # A box mean of radius r along both axes (edges held), three times over: close to a Gaussian.
    for _ in range(3):
        for ax in (0, 1):
            p = np.concatenate([np.repeat(a.take([0], ax), r + 1, ax), a, np.repeat(a.take([-1], ax), r, ax)], ax)
            c = np.cumsum(p, ax)
            n = a.shape[ax]
            a = (c.take(range(2 * r + 1, 2 * r + 1 + n), ax) - c.take(range(0, n), ax)) / (2 * r + 1)
    return a


def edges(p):
    idx = np.where(p > 0.25 * p.max())[0]
    return idx.min(), idx.max() + 1


def still(id, view, P):
    """The book (colour and coverage) and its shadow (how much it darkens the backdrop), at P pixels per mm."""
    a = lin(np.asarray(Image.open(os.path.join(FIN, f'{id}-{view}.png')).convert('RGB')).astype(np.float64))
    H, W, _ = a.shape
    L = a @ Y
    meta = json.load(open(os.path.join(IN, id, 'book.json')))
    x0, x1 = edges(np.abs(np.diff(L, axis=1))[int(H * 0.3):int(H * 0.7)].mean(0))
    if view.startswith('s'):
        y0, y1 = edges(np.abs(np.diff(L, axis=0))[:, int(W * 0.3):int(W * 0.7)].mean(1))
        s = (y1 - y0) / meta['h']
    else:
        # The closed book: as wide as it is found, as tall as its own shape says, in the middle of the picture.
        s = (x1 - x0) / meta['w']
        y0, y1 = H / 2 - meta['h'] * s / 2, H / 2 + meta['h'] * s / 2
        # Each edge then where the picture changes most sharply, within a few pixels of where its shape puts it.
        gy = np.abs(np.diff(L, axis=0))[:, int(W * 0.3):int(W * 0.7)].mean(1)
        y0, y1 = [int(round(e)) - 12 + int(np.argmax(gy[int(round(e)) - 12:int(round(e)) + 12])) + d for e, d in ((y0, 1), (y1, 1))]
        s = (x1 - x0) / meta['w']
    yy, xx = np.mgrid[0:H, 0:W]
    # The backdrop's light, as a smooth surface fitted to the picture's outer band, well clear of the book's shadow.
    ring = (np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) < 50)
    sel = np.where(ring.ravel())[0][::7]
    u, v = xx.ravel()[sel] / W - 0.5, yy.ravel()[sel] / H - 0.5
    A = np.stack([np.ones_like(u), u, v, u * u, v * v, u * v], 1)
    U, V = xx / W - 0.5, yy / H - 0.5
    basis = np.stack([np.ones_like(U), U, V, U * U, V * V, U * V], -1)
    field = np.stack([basis @ np.linalg.lstsq(A, a.reshape(-1, 3)[sel, c], rcond=None)[0] for c in range(3)], -1)
    ratio = a / field
    # The book: its rectangle, and anything beyond it that is not a plain shadow (a ribbon, deckled page edges).
    # A coloured cover tints its own shadow a little (up to about 0.13 here); that stays shadow, a ribbon is far stronger.
    lr = np.log(np.maximum(ratio, 1e-4))
    tint = np.abs(lr - lr.mean(-1, keepdims=True)).max(-1)
    rect = (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)
    mask = (rect | (tint > 0.2) | (ratio @ Y < 0.45)).astype(np.float64)
    out = 1 - mask
    shade = np.stack([box(ratio[..., c] * out, 2) for c in range(3)], -1) / np.maximum(box(out, 2), 1e-6)[..., None]
    # A shadow only darkens, and only near the book: beyond about 25 mm it fades to nothing.
    near = np.clip(3 * box(mask, max(1, round(8 * s))), 0, 1)[..., None]
    shade = 1 + (np.where(out[..., None] > 0, np.minimum(shade, 1.0), 1) - 1) * near
    # To the common scale: the colour carried with its coverage, so edges take no backdrop of their own.
    k = P / s
    size = (max(1, round(W * k)), max(1, round(H * k)))
    def rs(ch):
        return np.asarray(Image.fromarray(ch.astype(np.float32), 'F').resize(size, Image.BOX), dtype=np.float64)
    m = np.clip(rs(mask), 0, 1)
    col = np.stack([rs(a[..., c] * mask) for c in range(3)], -1) / np.maximum(m, 1e-3)[..., None]
    m = np.where(m < 0.02, 0, m)
    sh = np.stack([rs(shade[..., c]) for c in range(3)], -1)
    exposure = float(np.median((field @ Y)[ring])) / float(hexlin(json.load(open(os.path.join(FIN, f'{id}.json')))['backdrop']) @ Y)
    return {'col': col, 'mask': m, 'shade': sh, 'c': ((x0 + x1) / 2 * k, (y0 + y1) / 2 * k), 'exposure': exposure}


def sample(img, xs, ys, fill):
    # Bilinear sampling; outside the picture, fill.
    h, w = img.shape[:2]
    x0, y0 = np.floor(xs).astype(int), np.floor(ys).astype(int)
    fx, fy = xs - x0, ys - y0
    inside = (x0 >= 0) & (y0 >= 0) & (x0 < w - 1) & (y0 < h - 1)
    x0c, y0c = np.clip(x0, 0, w - 2), np.clip(y0, 0, h - 2)
    if img.ndim == 3:
        fx, fy, inside = fx[..., None], fy[..., None], inside[..., None]
    v = (img[y0c, x0c] * (1 - fx) + img[y0c, x0c + 1] * fx) * (1 - fy) + (img[y0c + 1, x0c] * (1 - fx) + img[y0c + 1, x0c + 1] * fx) * fy
    return np.where(inside, v, fill)


def compose(name, size_mm, bg, items, P=2.2, seed=1):
    """items: (id, view, x mm, y mm, turn in degrees), from the bottom of a pile to its top."""
    Wc, Hc = round(size_mm[0] * P), round(size_mm[1] * P)
    cache = {}
    def get(id, view):
        if (id, view) not in cache:
            cache[(id, view)] = still(id, view, P)
        return cache[(id, view)]
    first = get(items[0][0], items[0][1])
    yy, xx = np.mgrid[0:Hc, 0:Wc].astype(np.float64)
    # The shared backdrop: the colour asked for, at the light the stills were taken in, a lens's gentle fall-off to the
    # corners, and the faintest tooth of the paper.
    r2 = ((xx / Wc - 0.5) ** 2 + (yy / Hc - 0.5) ** 2) / 0.5
    rng = np.random.default_rng(seed)
    tooth = 1 + 0.004 * box(rng.standard_normal((Hc, Wc)), 1) / 0.25
    canvas = hexlin(bg)[None, None, :] * first['exposure'] * (1 - 0.06 * r2)[..., None] * tooth[..., None]
    for id, view, X, Yv, turn in items:
        st = get(id, view)
        t = np.radians(turn)
        cx, cy = X * P, Yv * P
        dx, dy = xx - cx, yy - cy
        # Where each place on the canvas comes from in the still, turned back by the book's turn.
        xs = st['c'][0] + np.cos(t) * dx + np.sin(t) * dy
        ys = st['c'][1] - np.sin(t) * dx + np.cos(t) * dy
        m = sample(st['mask'], xs, ys, 0.0)[..., None]
        canvas = canvas * sample(st['shade'], xs, ys, 1.0)
        canvas = m * sample(st['col'], xs, ys, 0.0) + (1 - m) * canvas
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((srgb(canvas) * 255 + 0.5).astype(np.uint8))
    im.save(os.path.join(OUT, name + '.png'))
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6)
    print(name, im.size)


def corners(item):
    # The four corners of a book (or an open spread) as it lies, in mm.
    id, view, X, Yv, turn = item
    meta = json.load(open(os.path.join(IN, id, 'book.json')))
    w, h, t = meta['w'] * (2 if view.startswith('s') else 1), meta['h'], np.radians(turn)
    return [(X + np.cos(t) * dx - np.sin(t) * dy, Yv + np.sin(t) * dx + np.cos(t) * dy) for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]


def fit(items, margin):
    # The picture cut to the books with an even margin of backdrop round them, in mm.
    pts = [p for i in items for p in corners(i)]
    x0, y0 = min(p[0] for p in pts) - margin, min(p[1] for p in pts) - margin
    x1, y1 = max(p[0] for p in pts) + margin, max(p[1] for p in pts) + margin
    return [(i[0], i[1], i[2] - x0, i[3] - y0, i[4]) for i in items], [round(x1 - x0), round(y1 - y0)]


if __name__ == '__main__':
    import sys
    places = {}
    SET = json.load(open(os.path.join(HERE, 'layouts.json')))
    for name, L in SET.items():
        if len(sys.argv) > 1 and name not in sys.argv[1:]:
            continue
        items, size = [tuple(i) for i in L['items']], L.get('size')
        if 'margin' in L:
            items, size = fit(items, L['margin'])
        compose(name, size, L['bg'], items, L.get('P', 2.2))
        places[name] = {'size': size, 'books': [{'id': i[0], 'view': i[1], 'shape': [[round(x / size[0], 4), round(y / size[1], 4)] for x, y in corners(i)]} for i in items]}
    # Where each book lies in each picture (corners as shares of the picture), so a page can tell which one is tapped.
    out = os.path.join(OUT, 'places.json')
    old = json.load(open(out)) if os.path.exists(out) else {}
    json.dump({**old, **places}, open(out, 'w'), indent=1)
