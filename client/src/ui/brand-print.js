// Drawing Biblion's printed pieces (ID cards, event tickets) on a canvas in
// its own look: the brand colours and type from the design tokens, text that
// shrinks to fit, dotted lines, the leaves, cutting marks. Each piece is laid
// out on its own grid of design units; `k` turns a unit into print pixels.

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

function brand() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return {
    ink: v('--brand-ink'), sage: v('--brand-sage'), muted: v('--brand-muted'), paper: v('--brand-paper'), tint: v('--brand-tint'), dots: v('--brand-dots'),
    label: v('--font-label'), body: v('--font-card'),
  };
}

// The type, the logo and the leaves, ready before anything is drawn.
export async function brandReady() {
  const B = brand();
  await Promise.all([`20px ${B.label}`, `20px ${B.body}`, `500 20px ${B.body}`, `600 20px ${B.body}`].map((f) => document.fonts.load(f)));
  const [logo, leaf] = await Promise.all([
    loadImage('assets/biblion-logo.png').catch(() => null),
    loadImage('assets/leaves.webp').catch(() => null),
  ]);
  return { logo, leaf };
}

export const imageOf = (mime, data) => loadImage(`data:${mime};base64,${data}`);

// A white sheet of w × h print pixels with a pen for a grid `units` wide.
// colour: an event's own, in place of the shop's.
export function sheet(w, h, units, colour) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const B = { ...brand(), ...(colour ? { sage: colour } : {}) };
  const k = w / units;
  const font = (family, size, weight = 400) => `${weight} ${size * k}px ${family}`;
  ctx.fillStyle = B.paper;
  ctx.fillRect(0, 0, w, h);
  const pen = {
    c, ctx, B, k,
    // Text at baseline y: centred on x, or from x with align 'left' or to x
    // with 'right'; made smaller until it fits the width.
    text(str, x, y, { family = B.body, size, weight, colour = B.ink, align = 'center', width, min = 8 } = {}) {
      let s = size;
      ctx.font = font(family, s, weight);
      while (width && ctx.measureText(str).width > width * k && s > min) {
        s -= 0.5;
        ctx.font = font(family, s, weight);
      }
      ctx.fillStyle = colour;
      ctx.textAlign = align;
      ctx.fillText(str, x * k, y * k);
    },
    measure(str, family, size, weight) {
      ctx.font = font(family, size, weight);
      return ctx.measureText(str).width / k;
    },
    // On one line, or broken into two even lines when it doesn't fit;
    // returns how many lines.
    wrap(str, x, y, lineHeight, opts) {
      const words = String(str).split(/\s+/).filter(Boolean);
      const w = (list) => pen.measure(list.join(' '), opts.family || B.body, opts.size, opts.weight);
      if (words.length < 2 || w(words) <= opts.width) {
        pen.text(words.join(' '), x, y, opts);
        return 1;
      }
      let cut = 1;
      for (let i = 2; i < words.length; i += 1) {
        if (Math.max(w(words.slice(0, i)), w(words.slice(i))) < Math.max(w(words.slice(0, cut)), w(words.slice(cut)))) cut = i;
      }
      pen.text(words.slice(0, cut).join(' '), x, y, opts);
      pen.text(words.slice(cut).join(' '), x, y + lineHeight, opts);
      return 2;
    },
    dots(x1, y1, x2, y2 = y1, colour = B.ink) {
      ctx.save();
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2 * k;
      ctx.lineCap = 'round';
      ctx.setLineDash([0.01, 4 * k]);
      ctx.beginPath();
      ctx.moveTo(x1 * k, y1 * k);
      ctx.lineTo(x2 * k, y2 * k);
      ctx.stroke();
      ctx.restore();
    },
    // Biblion's eucalyptus branch, as on its membership cards.
    leaves(leaf, x, y, width, { mirror = false, alpha = 1 } = {}) {
      if (!leaf) return;
      const height = (width * leaf.height) / leaf.width;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (mirror) {
        ctx.translate((x + width) * k, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(leaf, 0, y * k, width * k, height * k);
      } else ctx.drawImage(leaf, x * k, y * k, width * k, height * k);
      ctx.restore();
    },
    image(img, x, y, width) {
      if (img) ctx.drawImage(img, x * k, y * k, width * k, ((width * img.height) / img.width) * k);
    },
    async jpeg() {
      const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h };
    },
  };
  return pen;
}

// Cutting marks just outside the four corners of a piece placed at x, y
// (PDF points) of size w × h, each `mark` long.
export function cutMarks(x, y, w, h, mark) {
  const out = [];
  for (const [cx, dx] of [[x, -1], [x + w, 1]]) {
    for (const [cy, dy] of [[y, -1], [y + h, 1]]) {
      out.push([cx + dx * 1, cy, cx + dx * mark, cy], [cx, cy + dy * 1, cx, cy + dy * mark]);
    }
  }
  return out;
}
