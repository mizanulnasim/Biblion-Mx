// Flat "scans" of a made-up book, as the intake gives them: front, back, spine and inner pages, each straightened to the
// book's measured size at 10 pixels per millimetre. Covers are the website mock-up's own designs (coverOf), printed in
// the book's own language. Everything here is made up: books, people, publishers, prices and ISBNs.
const PX = 10;
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bnNum = (n) => String(n).replace(/\d/g, (d) => BN_DIGITS[d]);
// The measured book: size in mm, binding, finish, and the pages photographed.
const SPEC = {
  'tea-stall': { w: 140, h: 210, d: 11, hard: false, finish: 'matte', isbn: '978984900112' },
  'cat-stars': { w: 200, h: 300, d: 9, hard: true, finish: 'gloss', isbn: '978984900341' },
  'monsoon-ledger': { w: 135, h: 203, d: 13, hard: false, finish: 'matte', isbn: '978984900457' },
  collected: { w: 160, h: 240, d: 30, hard: true, finish: 'cloth', isbn: '978984900563' },
  delta: { w: 165, h: 248, d: 58, hard: true, finish: 'matte', isbn: '978984900679' },
};
const book = (id) => BOOKS.find((b) => b.id === id);
// What the intake works out for a book nobody has measured by hand here: the size from its kind (a thin poetry book,
// a picture book, a trade book), the thickness from its pages (80 gsm paper: about 0.1 mm a leaf) and its cover, and
// the binding: Bangla trade books in printed laminated boards, poetry and English books in paper covers.
function specOf(b) {
  const n = BOOKS.indexOf(b), fmt = b.cat === 'children' ? [180, 270] : b.cat === 'poetry' ? [128, 192] : [140, 210];
  const hard = b.cat === 'children' || (b.lang === 'bn' && b.cat !== 'poetry');
  const d = Math.round((b.pages / 2) * 0.1 + (hard ? 5 : 0.6));
  return { w: fmt[0], h: fmt[1], d: Math.max(d, 3), hard, finish: n % 3 === 1 ? 'matte' : 'gloss', isbn: `9789849${String(10000 + n * 137).slice(-5)}` };
}
// The book's making beyond size and binding, as the intake records it (made up here for the mock-up's books, so that
// every kind shows somewhere): the cover's finish (matte, gloss, cloth, soft-touch, uncoated), its spine (round or
// flat), a dust jacket, a stapled booklet, foil (gold, silver, copper), spot UV varnish, embossing
// (raised, or pressed in when the depth is below 0), coloured or gilt page edges, rough deckle edges, a ribbon and
// headbands. Foil, varnish and embossing are each a picture of where they lie on the cover: here the parts of the
// cover's own design that a selector picks.
const MAKING = {
  'tea-stall': { emboss: { sel: '.bk-t', depth: 0.25 }, uv: '.bk svg circle' },
  seventeen: { finish: 'uncoated', deckle: true },
  'night-train': { foil: { sel: '.bk svg path', metal: 'silver' } },
  'cat-stars': { finish: 'soft', foil: { sel: '.bk svg circle', metal: 'gold' } },
  lighthouse: { spine: 'flat', jacket: true },
  'nine-windows': { headbands: ['#f4efe2', '#b4472e'], ribbon: '#b4472e' },
  'monsoon-ledger': { finish: 'uncoated', deckle: true },
  letters: { binding: 'stitched' },
  'dhaka-wait': { spine: 'flat', uv: '.bk svg rect' },
  'rickshaw-bell': { foil: { sel: '.bk svg circle', metal: 'copper' } },
  'moon-rickshaw': { finish: 'soft', foil: { sel: '.bk svg circle', metal: 'gold' } },
  collected: { foil: { sel: '.bk-t, .bk svg rect', metal: 'gold' }, headbands: ['#f1ede2', '#5a1e1e'], ribbon: '#5a1e1e', edges: '#7a2a2a' },
  delta: { foil: { sel: '.bk-t', metal: 'gold' }, emboss: { sel: '.bk-t', depth: 0.3 }, uv: '.bk svg path', headbands: ['#d8a531', '#2f4a3a'], ribbon: '#d8a531', edges: 'gilt' },
  courtyard: { emboss: { sel: '.bk svg rect', depth: -0.2 } },
  'ferry-ghat': { spine: 'flat', jacket: true },
  'borrowed-coat': { jacket: true, foil: { sel: '.bk-t', metal: 'silver' } },
  'small-rivers': { edges: '#2f6f78' },
};
const specFor = (b) => { const m = MAKING[b.id] || {}, s = { ...(SPEC[b.id] || specOf(b)) }; if (m.finish) s.finish = m.finish; if (m.binding === 'stitched') s.hard = false; return s; };
// A cover's mask: white where the selected parts of its design are, black elsewhere.
function mask(b, s, sel) {
  const on = sel.split(',').map((x) => `.s-mask ${x.trim()}`), hollow = on.map((x) => `${x}[fill="none"]`).join(',');
  return `<div class="s-mask ${b.lang === 'bn' ? 'bn' : ''}" style="width:${s.w}mm"><style>.s-mask .bk{background:#000!important} .s-mask .bk svg *{fill:#000!important;stroke:#000!important;opacity:1!important} .s-mask .bk-tx *{color:#000!important} ${on.join(',')}{color:#fff!important;fill:#fff!important;stroke:#fff!important} ${hollow}{fill:none!important}</style>${coverOf(b, b.lang)}</div>`;
}
// EAN-13: the made-up ISBN's check digit and its bars.
function ean(d12) {
  const ds = [...d12].map(Number), ck = (10 - (ds.reduce((s, v, i) => s + v * (i % 2 ? 3 : 1), 0) % 10)) % 10, all = [...ds, ck];
  const Lc = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = Lc.map((c) => [...c].map((b) => (b === '1' ? '0' : '1')).reverse().join('')), R = Lc.map((c) => [...c].map((b) => (b === '1' ? '0' : '1')).join(''));
  const par = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][all[0]];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? Lc : G)[all[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[all[i]];
  bits += '101';
  return { code: all.join(''), bits };
}
function barcode(d12) {
  const { code, bits } = ean(d12);
  let rects = '';
  [...bits].forEach((b, i) => { if (b === '1') { const guard = i < 3 || (i >= 45 && i < 50) || i >= 92; rects += `<rect x="${i + 9}" y="0" width="1" height="${guard ? 54 : 49}"/>`; } });
  const digits = `<text x="4" y="62">${code[0]}</text><text x="13" y="62" textLength="40">${code.slice(1, 7)}</text><text x="59" y="62" textLength="40">${code.slice(7)}</text>`;
  const isbn = `ISBN ${code.slice(0, 3)}-${code.slice(3, 6)}-${code.slice(6, 8)}-${code.slice(8, 12)}-${code[12]}`;
  return `<div class="s-bar"><div class="s-isbn">${isbn}</div><svg viewBox="0 0 113 64" font-family="Barlow" font-size="9">${rects}${digits}</svg></div>`;
}
// Made-up text for the inner pages.
const TEXT = {
  'tea-stall': ['শীত পড়লেই গলির শেষ মাথার চায়ের দোকানটা সবার আগে জেগে ওঠে। ভোরে কেটলিতে পানি ফোটে, আর বেঞ্চে এসে বসে পাড়ার পুরোনো মুখগুলো। কেউ খবরের কাগজ পড়ে, কেউ শুধু ধোঁয়া ওঠা কাপের দিকে তাকিয়ে থাকে।',
    'রফিক মামা দোকানটা চালান তিরিশ বছর ধরে। তিনি সবার নাম জানেন, কার চায়ে কত চিনি লাগে তাও জানেন। কিন্তু সেই শীতের এক সকালে এমন একজন এলেন, যাঁর নাম তিনি জানতেন না।',
    'লোকটা কিছু বলল না। এক কাপ চা নিল, বেঞ্চের এক কোণে বসল, আর তাকিয়ে রইল গলির মুখের দিকে। যেন কারও আসার কথা আছে।',
    'পরদিনও এল সে। তার পরদিনও। সপ্তাহ না যেতেই পাড়ার সবাই তাকে নিয়ে গল্প বানাতে শুরু করল। কেউ বলল সে পুরোনো ভাড়াটে, কেউ বলল হারিয়ে যাওয়া কারও ভাই।'],
  'monsoon-ledger': ['The rain began on the day Nila came home, and it did not stop for forty days. The mill stood at the edge of the paddy fields, its tin roof loud with water, its ledgers stacked in the office where her father had left them.',
    'She had come to stay a week. She had told her manager in Dhaka that it was a family matter, which was true, and that it would not take long, which was not.',
    'The first ledger was green, cloth-bound and swollen with damp. The columns were in her father’s hand, small and upright, and for the first eleven pages they added up exactly.',
    'On the twelfth page they did not. The difference was small, a few hundred taka, carried forward from one month to the next as if nobody had noticed. Somebody had noticed. Somebody had written a tiny pencil mark beside it.'],
  collected: ['হাটবারে নদীর ঘাটে ভিড় জমে যায়। নৌকা থেকে নামে কলার কাঁদি, মাটির হাঁড়ি আর মাছের ঝুড়ি। ঘাটের পাশে বটগাছের নিচে বসে থাকেন করিম মুনশি, তাঁর সামনে একটা ছোট কাঠের বাক্স।',
    'বাক্সে থাকে কাগজ, কলম আর কালির দোয়াত। গ্রামের যারা লিখতে পারে না, তারা এসে তাঁকে দিয়ে চিঠি লেখায়। শহরে থাকা ছেলের কাছে, বিদেশে থাকা স্বামীর কাছে।',
    'মুনশি সাহেব চিঠি লেখেন ধীরে ধীরে। প্রতিটা কথা দুবার শোনেন, তারপর নিজের মতো করে সাজিয়ে দেন। লোকে বলে, তাঁর হাতে লেখা চিঠি পেলে নাকি মন ভালো হয়ে যায়।'],
};
TEXT.delta = ['বর্ষা এলে চরের মানুষ আগে নদীর দিকে তাকায়, তারপর আকাশের দিকে। হাশেম মোল্লার বাবা বলতেন, নদী যা নেয় তা আর ফেরত দেয় না, তবে মাঝে মাঝে অন্য কোথাও নতুন মাটি দিয়ে যায়।',
  'সেই বছর নদী নিয়েছিল তিনটে ঘর, একটা মসজিদের অর্ধেক আর মোল্লাবাড়ির পুরোনো আমগাছটা। হাশেম তখন নয় বছরের, নৌকার গলুইয়ে বসে দেখছিল কীভাবে মাটি ধসে পড়ে।',
  'নতুন চর জাগল তিন বছর পরে, পুবদিকে, দুই ক্রোশ দূরে। প্রথমে কাশবন, তারপর একটা দুটো ঘর। হাশেমের মা বললেন, এবার ওখানেই থাকব, নদী যেখানে নিয়ে যায়।',
  'এই বইয়ের গল্প সেই নতুন চরের, আর তার পরের পাঁচ পুরুষের। কেউ চর ছেড়ে শহরে গেছে, কেউ ফিরে এসেছে, কেউ কোনোদিন নদী পার হয়নি।'];
const CONTENTS = ['হাটবারের চিঠি', 'নদী পারের ঘর', 'কেরানি বাবুর ছাতা', 'শেষ খেয়া', 'মফস্বলের দুপুর', 'লাল খাতা', 'আমগাছের নিচে', 'ডাকঘর'];
const css = `
.s-sheet { position: relative; overflow: hidden; background: #fbf9f4; color: #2a2723; font-family: "Anek Bangla", Barlow, sans-serif; }
.s-pg { position: absolute; inset: 0; padding: 22mm 16mm 20mm 18mm; font-size: 3.7mm; line-height: 1.62; text-align: justify; }
.s-pg.s-en { font-family: Barlow, sans-serif; font-size: 3.6mm; line-height: 1.5; hyphens: auto; }
.s-pg p { margin: 0; text-indent: 6mm; } .s-pg p.s-first { text-indent: 0; }
.s-folio { position: absolute; bottom: 10mm; left: 0; right: 0; text-align: center; font-size: 3.2mm; color: #6b665e; }
.s-ch { font-family: "Squada One", "Anek Bangla Cond", sans-serif; font-size: 9mm; line-height: 1.1; margin: 18mm 0 10mm; text-align: left; }
.s-title { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; text-align: center; padding: 50mm 14mm 0; }
.s-title .s-t { font-family: "Squada One", "Anek Bangla Cond", sans-serif; font-weight: 600; font-size: 11mm; line-height: 1.15; }
.s-title .s-a { margin-top: 8mm; font-size: 5mm; }
.s-title .s-p { position: absolute; bottom: 22mm; font-size: 4mm; letter-spacing: .02em; }
.s-imprint { position: absolute; left: 18mm; right: 16mm; bottom: 26mm; font-size: 3mm; line-height: 1.7; color: #4a4640; }
.s-toc { list-style: none; padding: 0; margin: 0; font-size: 3.8mm; line-height: 2.1; }
.s-toc li { display: flex; gap: 3mm; } .s-toc li span:nth-child(2) { flex: 1; border-bottom: .3mm dotted #9a948a; margin-bottom: 2.2mm; }
.s-back { position: absolute; inset: 0; padding: 26mm 16mm; display: flex; flex-direction: column; gap: 7mm; }
.s-back .s-blurb { font-size: 5.2mm; line-height: 1.5; margin: 0; }
.s-back .s-who { font-size: 4mm; opacity: .85; margin: 0; }
.s-back .s-foot { margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between; gap: 6mm; }
.s-back .s-pub { font-family: "Squada One", "Anek Bangla Cond", sans-serif; font-size: 5mm; line-height: 1.3; }
.s-bar { background: #fff; color: #111; padding: 2.4mm 3mm 1.6mm; width: 40mm; }
.s-bar .s-isbn { font: 500 2.6mm/1 Barlow, sans-serif; text-align: center; margin-bottom: 1mm; letter-spacing: .02em; }
.s-bar svg { display: block; width: 100%; fill: #111; }
.s-spine { position: absolute; inset: 0; display: flex; align-items: center; justify-content: space-between; writing-mode: vertical-rl; padding: 12mm 0; }
.s-spine .s-t { font-family: "Squada One", "Anek Bangla Cond", sans-serif; font-weight: 600; line-height: 1; white-space: nowrap; }
.s-spine .s-a { font-size: .5em; opacity: .9; white-space: nowrap; }
.s-sky { position: absolute; inset: 0; }
.s-sky .s-says { position: absolute; left: 14mm; right: 14mm; bottom: 26mm; font-size: 6mm; line-height: 1.5; text-align: left; }
`;
// The cover as the mock-up draws it, flat as printed: no drawn shadow, spine shade or paper grain (the light does those).
function front(b, s) {
  return `<div class="${b.lang === 'bn' ? 'bn' : ''}" style="width:${s.w}mm">${coverOf(b, b.lang)}</div>`;
}
function back(b, s) {
  const L = b.lang, price = L === 'bn' ? `মূল্য: ${bnNum(b.price)} টাকা` : `Tk ${b.price}`;
  return `<div class="s-sheet" style="width:${s.w}mm;height:${s.h}mm;background:${b.bg};color:${b.fg}"><div class="s-back">
<p class="s-blurb">${b.desc[L]}</p><p class="s-who">${b.author[L]}</p>
<div class="s-foot"><div class="s-pub">${b.pub[L]}<br><span style="font-size:.8em">${price}</span></div>${barcode(s.isbn)}</div></div></div>`;
}
function spine(b, s) {
  const L = b.lang, fs = Math.min(s.d * 0.42, 7);
  return `<div class="s-sheet" style="width:${s.d}mm;height:${s.h}mm;background:${b.bg};color:${b.fg}"><div class="s-spine" style="font-size:${fs}mm">
<span class="s-t">${b.title[L]}</span><span class="s-a">${b.author[L].split(' · ')[0]}</span></div></div>`;
}
const pw = (s) => (s.hard ? s.w - 4 : s.w), ph = (s) => (s.hard ? s.h - 6 : s.h);
const pageBox = (s, inner, cls = '') => `<div class="s-sheet" style="width:${pw(s)}mm;height:${ph(s)}mm">${inner}</div>`;
const folio = (b, n) => `<div class="s-folio">${b.lang === 'bn' ? bnNum(n) : n}</div>`;
function textPage(b, s, n, paras, head) {
  const en = b.lang !== 'bn';
  return pageBox(s, `<div class="s-pg${en ? ' s-en' : ''}">${head ? `<div class="s-ch">${head}</div>` : ''}${paras.map((t, i) => `<p class="${i === 0 && head ? 's-first' : ''}">${t}</p>`).join('')}</div>${folio(b, n)}`);
}
// The pages photographed: spreads of two pages each.
function pages(b, s) {
  const L = b.lang, T = TEXT[b.id], pub = b.pub[L];
  const titlePg = pageBox(s, `<div class="s-title"><div class="s-t">${b.title[L]}</div><div class="s-a">${b.author[L]}</div><div class="s-p">${pub}</div></div>`);
  const imprint = pageBox(s, `<div class="s-imprint">${L === 'bn'
    ? `${b.title[L]}<br>${b.author[L]}<br><br>প্রথম প্রকাশ: ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬<br>প্রকাশক: ${pub}, ঢাকা<br>প্রচ্ছদ: বিবলিওন নকশা দল<br>মুদ্রণ: নমুনা প্রিন্টার্স, ঢাকা<br>মূল্য: ${bnNum(b.price)} টাকা<br>ISBN ${ean(s.isbn).code}`
    : `${b.title[L]}<br>${b.author[L]}<br><br>First published February 2026<br>${pub}, Dhaka<br>Cover: Biblion design team<br>Printed by Sample Printers, Dhaka<br>Price: Tk ${b.price}<br>ISBN ${ean(s.isbn).code}`}</div>`);
  if (b.id === 'cat-stars') {
    // A picture book: the night sky across both pages.
    const sky = (side) => `<div class="s-sheet" style="width:${pw(s)}mm;height:${ph(s)}mm;background:${b.bg};color:${b.fg}"><svg class="s-sky" viewBox="${side * 100} 0 100 150" preserveAspectRatio="none">
<g fill="${b.fg}">${Array.from({ length: 46 }, (_, i) => { const x = (i * 37.7) % 200, y = (i * 23.3) % 100; return `<circle cx="${x}" cy="${y + 4}" r="${0.4 + (i % 4) * 0.35}"/>`; }).join('')}</g>
<circle cx="150" cy="34" r="13" fill="${b.ac}"/><g fill="#1a2747"><path d="M30 150v-34q0-14 14-14h18q14 0 14 14v34z"/><path d="M40 104l4-12 7 10zM58 102l7-10 4 12z"/><path d="M76 140q14 2 12-16" fill="none" stroke="#1a2747" stroke-width="3" stroke-linecap="round"/></g>
<rect y="140" width="200" height="10" fill="#1a2747"/></svg>${side ? `<div class="s-sky"><div class="s-says" style="color:${b.fg}">এক, দুই, তিন… আকাশে এত তারা! মিনি গুনতেই থাকে।</div></div>` : ''}</div>`;
    return [[imprint, titlePg], [sky(0), sky(1)]];
  }
  if (b.id === 'collected') {
    const toc = pageBox(s, `<div class="s-pg"><div class="s-ch">সূচিপত্র</div><ul class="s-toc">${CONTENTS.map((t, i) => `<li><span>${t}</span><span></span><span>${bnNum(9 + i * 14)}</span></li>`).join('')}</ul></div>${folio(b, 7)}`);
    return [[imprint, titlePg], [toc, textPage(b, s, 9, T, 'হাটবারের চিঠি')]];
  }
  if (!T) return [[imprint, titlePg]];
  const head = L === 'bn' ? 'এক' : 'One';
  return [[imprint, titlePg], [textPage(b, s, 10, T.slice(2).concat(T.slice(0, 2)), ''), textPage(b, s, 11, T, head)]];
}
window.scanPart = (id, part) => {
  const b = book(id), s = specFor(b), out = document.getElementById('out');
  if (part === 'front') out.innerHTML = front(b, s);
  else if (part === 'back') out.innerHTML = back(b, s);
  else if (part === 'spine') out.innerHTML = spine(b, s);
  else if (part.startsWith('fx-')) { const m = MAKING[id], k = part.slice(3); out.innerHTML = mask(b, s, k === 'uv' ? m.uv : m[k].sel); }
  else { const [k, side] = part.slice(1).split(''); out.innerHTML = pages(b, s)[k][side]; }
  // Where the book lies open for each spread photographed (a page number), so its two sides have the right thickness.
  const m = MAKING[id] || {};
  const making = { binding: m.binding || (s.hard ? 'case' : 'paper'), spine: m.spine || 'round', jacket: !!m.jacket,
    foil: m.foil ? m.foil.metal : null, uv: !!m.uv, emboss: m.emboss ? m.emboss.depth : 0, edges: m.edges || null, deckle: !!m.deckle,
    ribbon: m.ribbon || null, headbands: m.headbands || null };
  return { ...s, ...making, lang: b.lang, pages: b.pages, pagesShown: pages(b, s).length, spreadAt: b.id === 'cat-stars' ? [4, b.pages / 2] : [4, 10] };
};
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
