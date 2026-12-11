// What goes out when a book is shared: the made card picture (1200 x 630), the words and link for the share sheet,
// and the tags a chat app or social network reads from the book's page. Nothing here touches the page or the
// network; drawCard() is the only part that needs a canvas.

export const CARD = { width: 1200, height: 630 };

// The shop's colours, as in prototypes/intake/confirm/style.css.
const COLOUR = { ground: '#f1ede3', ink: '#1d2220', muted: '#565c58', line: '#d9d2c2', accent: '#0f3d34', photo: '#e4e0d6' };
const TITLE_FONT = '"Noto Sans Bengali", Georgia, "Times New Roman", serif';
const TEXT_FONT = '"Noto Sans Bengali", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BANGLA = /[ঀ-৿]/;
const ADDRESS = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const DEFAULTS = {
  siteUrl: 'https://biblion.example/',
  shopName: { en: 'Biblion', bn: 'বিবলিওন' },
  linkText: { en: 'See this book at Biblion', bn: 'বিবলিওনে বইটি দেখুন' },
  passage: {
    en: 'Order this book from Biblion: tap the link, or message or call us. Pick it up at the shop or have it delivered. Come and read with a coffee at Biblion. Everyone is welcome.',
    bn: 'বইটি বিব্লিয়ন থেকে অর্ডার করুন: লিংকে চাপ দিন, অথবা আমাদের মেসেজ বা ফোন করুন। দোকান থেকে নিন বা ডেলিভারিতে পান। এক কাপ কফি নিয়ে বিব্লিয়নে বসে পড়ুন। সবাইকে স্বাগত।',
  },
};
// The longest each setting may be, counted in letters as a reader sees them (a Bangla letter with its signs is one).
export const LIMITS = { shopName: 40, linkText: 80, passage: 400 };

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Plain words only: tags, stray angle brackets, control characters and direction overrides are taken out, runs of
// space become one space, and the rest is cut to the limit between letters. Nothing usable left: the default.
const plain = (value, limit, fallback) => {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/<[^>]*>/g, ' ').replace(/[<>\p{Cc}‪-‮⁦-⁩]/gu, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(letters.segment(text), (s) => s.segment).slice(0, limit).join('').trim() || fallback;
};

const site = (value) => {
  try {
    const url = new URL(value);
    if (typeof value !== 'string' || url.protocol !== 'https:' || url.username || url.password) return DEFAULTS.siteUrl;
    return url.origin + url.pathname.replace(/\/*$/, '/');
  } catch {
    return DEFAULTS.siteUrl;
  }
};

// The settings as they are safe to use, whatever was typed or stored.
export const cleanSettings = (input) => {
  const given = input && typeof input === 'object' ? input : {};
  const both = (key) => Object.fromEntries(['en', 'bn'].map((l) => [l, plain(given[key]?.[l], LIMITS[key], DEFAULTS[key][l])]));
  return { siteUrl: site(given.siteUrl), shopName: both('shopName'), linkText: both('linkText'), passage: both('passage') };
};

const language = (lang) => (lang === 'bn' ? 'bn' : 'en');
const say = (names, lang) => names?.[lang] ?? names?.[lang === 'bn' ? 'en' : 'bn'] ?? '';

// The writers' line: the authors, or whoever is named when no one is marked as the author.
const writerLine = (book, lang) => {
  const all = book.writers ?? [];
  const authors = all.filter((w) => (w.role ?? 'author') === 'author');
  return (authors.length ? authors : all).map((w) => say(w.name, lang)).filter(Boolean).join(', ');
};
const heading = (book, lang) => [say(book.title, lang), writerLine(book, lang)].filter(Boolean).join(' – ');

const addressOf = (book, lang) => {
  const address = book.address?.[lang];
  if (!ADDRESS.test(address ?? '')) throw new Error(`the book ${book.id} has no plain Latin address for "${lang}"`);
  return address;
};
const pageUrl = (book, lang, settings) => `${settings.siteUrl}${lang}/book/${addressOf(book, lang)}.html`;
const cardUrl = (book, lang, settings) => `${settings.siteUrl}cards/${lang}/${addressOf(book, lang)}.png`;

// What navigator.share() takes. Most apps put the link after the text, so the text ends with the link's words.
export const shareText = (book, lang, settings) => {
  const l = language(lang), s = cleanSettings(settings);
  return { title: heading(book, l), text: `${s.passage[l]}\n${s.linkText[l]}`, url: pageUrl(book, l, s) };
};

// The share tags for the book's page, as [name, content]. The "og:" ones are written with property=, the rest
// with name=; the page builder escapes the content.
export const metaTags = (book, lang, settings) => {
  const l = language(lang), s = cleanSettings(settings);
  const title = heading(book, l), picture = cardUrl(book, l, s), alt = `${title} | ${s.shopName[l]}`;
  return [
    ['og:type', 'book'], ['og:title', title], ['og:description', s.passage[l]], ['og:url', pageUrl(book, l, s)], ['og:site_name', s.shopName[l]],
    ['og:image', picture], ['og:image:type', 'image/png'], ['og:image:width', String(CARD.width)], ['og:image:height', String(CARD.height)], ['og:image:alt', alt],
    ['twitter:card', 'summary_large_image'], ['twitter:title', title], ['twitter:description', s.passage[l]], ['twitter:image', picture], ['twitter:image:alt', alt],
  ];
};

// Text fitted into a column. Lines break at spaces only, so a Bangla word is never split and nothing is counted
// but what measure() says. The sizes are tried from the largest; a size is taken when the text needs one line
// fewer than the most allowed, and the smallest size may use them all. Text that is still too long ends with an
// ellipsis, and a single word wider than the column makes the whole text smaller.
const fit = (text, { sizes, width, maxLines, font }, measure) => {
  const words = text.split(/\s+/).filter(Boolean);
  const at = (size) => {
    const wide = (line) => measure(line, font(size));
    const lines = [];
    for (const word of words) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && wide(longer) <= width) lines[lines.length - 1] = longer; else lines.push(word);
    }
    const cut = lines.length > maxLines;
    if (cut) {
      const last = lines.slice(maxLines - 1).join(' ').split(' ');
      while (last.length > 1 && wide(`${last.join(' ')}…`) > width) last.pop();
      lines.splice(maxLines - 1, Infinity, `${last.join(' ')}…`);
    }
    return { size, lines, cut, widest: Math.max(0, ...lines.map(wide)) };
  };
  let found;
  for (const size of sizes) {
    found = at(size);
    const allowed = size === sizes.at(-1) ? maxLines : Math.max(1, maxLines - 1);
    if (!found.cut && found.widest <= width && found.lines.length <= allowed) return found;
  }
  return found.widest > width ? at(Math.floor(found.size * width / found.widest)) : found;
};

// A fitted text as something to draw, with its top at "top". Bangla gets taller lines, for the signs above and
// below the letters.
const textBlock = (text, { x, width, sizes, maxLines, weight, family, fill }, measure) => {
  const font = (size) => `${weight} ${size}px ${family}`;
  const { size, lines } = fit(text, { sizes, width, maxLines, font }, measure);
  const lineHeight = Math.round(size * (BANGLA.test(text) ? 1.45 : 1.2));
  return { height: lines.length * lineHeight, place: (top) => ({ type: 'text', lines, x, y: Math.round(top + (lineHeight - size) / 2 + size * 0.8), size, lineHeight, font: font(size), fill }) };
};

// The picture's place on the card: the 3D still fills the left panel edge to edge (cropped about its middle), the
// flat cover sits whole on the panel with a shadow.
const PANEL = { x: 0, y: 0, w: 504, h: CARD.height };
const stillItem = ({ width, height }) => {
  const scale = Math.max(PANEL.w / width, PANEL.h / height), w = PANEL.w / scale, h = PANEL.h / scale;
  return { type: 'image', image: 'still', source: { x: (width - w) / 2, y: (height - h) / 2, w, h }, ...PANEL };
};
const coverItem = ({ width, height }) => {
  const edge = 64, scale = Math.min((PANEL.w - 2 * edge) / width, (PANEL.h - 2 * edge) / height);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  return { type: 'image', image: 'cover', source: { x: 0, y: 0, w: width, h: height }, x: Math.round((PANEL.w - w) / 2), y: Math.round((PANEL.h - h) / 2), w, h,
    shadow: { color: 'rgb(40 36 20 / 35%)', blur: 28, y: 10 } };
};

// The card as plain data: { width, height, kind, lang, items }, the items in drawing order. "has" says which
// pictures the book has and their sizes in pixels: { still: { width, height }, cover: { width, height } }, either
// left out when there is none. measure(text, font) gives the width of a line in pixels.
export const cardLayout = (book, lang, settings, has, measure) => {
  const l = language(lang), s = cleanSettings(settings);
  const kind = has?.still ? 'still' : has?.cover ? 'cover' : 'plain';
  const pictured = kind !== 'plain', edge = 64;
  const x = pictured ? PANEL.w + edge : 96, width = CARD.width - edge - x;
  const items = [{ type: 'rect', x: 0, y: 0, w: CARD.width, h: CARD.height, fill: COLOUR.ground }];
  if (kind === 'still') items.push(stillItem(has.still));
  else if (kind === 'cover') items.push({ type: 'rect', ...PANEL, fill: COLOUR.photo }, coverItem(has.cover));
  else items.push({ type: 'rect', x: 0, y: 0, w: 24, h: CARD.height, fill: COLOUR.accent });
  if (pictured) items.push({ type: 'rect', x: PANEL.w, y: 0, w: 1, h: CARD.height, fill: COLOUR.line });

  // The shop's name stands at the foot under a short rule; the title and the writer sit in the middle of the rest.
  const shop = textBlock(s.shopName[l], { x, width, sizes: [pictured ? 30 : 34], maxLines: 1, weight: 700, family: TEXT_FONT, fill: COLOUR.accent }, measure);
  const shopTop = CARD.height - edge - shop.height, ruleTop = shopTop - 24;
  const title = textBlock(say(book.title, l), { x, width, sizes: pictured ? [64, 56, 48, 42] : [84, 72, 60, 50], maxLines: 3, weight: 700, family: TITLE_FONT, fill: COLOUR.ink }, measure);
  const writer = textBlock(writerLine(book, l), { x, width, sizes: pictured ? [32, 28] : [40, 32], maxLines: 2, weight: 400, family: TEXT_FONT, fill: COLOUR.muted }, measure);
  const gap = writer.height ? 20 : 0;
  const top = edge + Math.max(0, (ruleTop - 2 * edge - title.height - gap - writer.height) / 2);
  items.push(title.place(top));
  if (writer.height) items.push(writer.place(top + title.height + gap));
  items.push({ type: 'rect', x, y: ruleTop, w: 64, h: 4, fill: COLOUR.accent }, shop.place(shopTop));
  return { ...CARD, kind, lang: l, items };
};

// measure() for a browser: the widths the canvas itself will draw.
export const canvasMeasure = (ctx) => (text, font) => {
  ctx.font = font;
  return ctx.measureText(text).width;
};

// Draws a layout. "images" holds the loaded pictures the layout names: { still } or { cover }.
export const drawCard = (ctx, layout, images = {}) => {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const item of layout.items) {
    ctx.fillStyle = item.fill ?? COLOUR.ink;
    if (item.type === 'rect') ctx.fillRect(item.x, item.y, item.w, item.h);
    else if (item.type === 'text') {
      ctx.font = item.font;
      item.lines.forEach((line, i) => ctx.fillText(line, item.x, item.y + i * item.lineHeight));
    } else {
      const { source: from, shadow } = item;
      ctx.save();
      if (shadow) Object.assign(ctx, { shadowColor: shadow.color, shadowBlur: shadow.blur, shadowOffsetY: shadow.y });
      ctx.drawImage(images[item.image], from.x, from.y, from.w, from.h, item.x, item.y, item.w, item.h);
      ctx.restore();
    }
  }
};
