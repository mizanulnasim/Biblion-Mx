
// ---------- Moving towards where the book should be ----------
const clampRx = (v) => clamp(v, -80, -2);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Under a finger the book turns at once and a page follows just behind; everything else eases.
function pace(k) {
  if (g && (g.mode === 'spin' || g.mode === 'tilt') && (k === 'rx' || k === 'ry' || k === 'vy')) return 1;
  if (g && g.mode === 'turn' && k === g.turn.k) return 0.4;
  if (k[0] === 'z' && k.length === 2) return g && (g.mode === 'zoom' || g.mode === 'pan') ? 1 : 0.2;
  return 0.11;
}
let lastT = 0, slow = 0;
function tick(t) {
  if (lastT && t - lastT < 200) { slow = slow * 0.9 + (t - lastT > 24 ? 0.1 : 0); if (slow > 0.6 && sharp > 1) { sharp = Math.max(1, Math.min(sharp, dpr) - 0.25); slow = 0; resize(); } }
  let moving = false;
  const to = order();
  // Each step goes as far as the time since the last frame allows, so a frame the phone drops is made up
  // and the book never hitches.
  const frames = lastT ? Math.min(t - lastT, 100) / (1000 / 60) : 1;
  for (const k of Object.keys(tgt)) {
    const near = k === 'zk' ? 0.0005 : 0.05;
    if (Math.abs(tgt[k] - cur[k]) > near) moving = true;
    const d = to[k] - cur[k];
    if (Math.abs(d) > near) cur[k] += d * (1 - Math.pow(1 - pace(k), frames)); else cur[k] = to[k];
  }
  draw();
  landed();
  raf = moving || pulse ? requestAnimationFrame(tick) : 0;
  if (!raf && settling) redraw();
  if (!moving) sharpenSoon();
  lastT = raf ? t : 0;
}
// As hands do it: a book is laid down before its cover opens, and its cover before its pages; shutting goes the other way round.
function order() {
  const to = { ...tgt }, leaves = ['l0', 'l1', 'l2'];
  if (to.cover > cur.cover) to.cover = Math.min(to.cover, Math.max(cur.cover, ((cur.pose - 60) / 30) * 180));
  if (to.cover < cur.cover) to.cover = Math.max(to.cover, ...leaves.map((k) => cur[k] - 15));
  const lead = cur.cover > 179.9 ? 180 : cur.cover - 15;
  for (const k of leaves) if (to[k] > cur[k]) to[k] = Math.min(to[k], Math.max(cur[k], lead));
  if (to.pose < cur.pose && cur.cover > 2) to.pose = cur.pose;
  // A book turned over is turned back before it opens.
  if (cur.flip > 1) to.cover = Math.min(to.cover, cur.cover);
  if (cur.cover > 2) to.flip = cur.flip;
  return to;
}
const go = () => { if (reduced()) { Object.assign(cur, tgt); draw(); if (!pulse) return; } if (!raf) raf = requestAnimationFrame(tick); };

// ---------- What the book is doing ----------
const LAST = 'Only the first pages were photographed.';
// How a closed book rests: standing, seen from the front; a thin one lying on its back cover, seen from above.
const rest = (b = book) => (thin(b) ? { pose: 90, rx: -70, ry: 0, flip: 0 } : { pose: 0, rx: VIEWS.front[0], ry: VIEWS.front[1], flip: 0 });
// Already as far out as the view goes, zooming out once more puts the book back as it rests: shut, standing (a thin one
// lying), seen from the front (owner's choice, 9 Dec 2026).
const restful = () => !open && ['pose', 'rx', 'ry', 'flip'].every((k) => Math.abs(tgt[k] - rest()[k]) < 0.5);
function standBack() {
  if (open) { setOpen(false); learn('shut'); return; }
  Object.assign(tgt, rest()); chips(); hint(); go();
}
let fullOutAt = 0;
function setOpen(v) {
  open = v; turned = 0; unzoom();
  Object.assign(tgt, v ? { pose: 90, cover: 180, rx: -72, ry: 0, flip: 0 } : { cover: 0, ...rest() });
  if (v) learn('open');
  pages();
}
function pages() {
  [0, 1, 2].forEach((i) => { tgt[`l${i}`] = open && i < turned ? 180 : 0; });
  if (open) tgt.cover = 180;
  chips(); hint(); go();
}
function step(d) {
  if (!open) return;
  const t = clamp(turned + d, 0, 3);
  if (t === turned) { if (d > 0) tell(LAST); return; }
  turned = t; pages();
}
function view(v) {
  if (open) setOpen(false);
  // A book lying down shows its back by being turned over, seen from above as it lies.
  if (lying()) Object.assign(tgt, { rx: -70, ry: 0, flip: v === 'back' ? 180 : 0 }); else [tgt.rx, tgt.ry] = VIEWS[v];
  chips(); go();
}
// A shut book lying on the table can be turned over to show its back cover (owner's choice, 10 Dec 2026): dragged down
// past the lowest tilt, or F on a keyboard; the same again turns it back.
const lying = () => !open && tgt.pose === 90 && !setView();
function flip() { tgt.flip = tgt.flip > 90 ? 0 : 180; learn('flip'); chips(); go(); }

// Where each fact was read, found from the facts measured on this book's pictures.
const FIELDS = { title: 'Title', author: 'Author', publisher: 'Publisher', desc: 'Description', edition: 'Edition', printer: 'Printer', isbn: 'ISBN', price: 'Price' };
const PLACES = { front: 'the front cover', back: 'the back cover', flap: 'the front flap', title: 'the title page', imprint: 'the imprint page' };
function places(f) {
  const at = faces.filter((x) => x.place && x.marks.some((m) => m.f === f)).map((x) => x.place);
  return ['back', 'flap', 'front', 'title', 'imprint'].filter((p) => at.includes(p));
}
function goTo(p) {
  if (p === 'front' || p === 'back') return view(p);
  if (!open) setOpen(true);
  turned = p === 'imprint' ? 1 : 0; pages();
}
function where(f, i = 0) {
  unzoom();
  const at = places(f);
  if (!at.length) return;
  i %= at.length;
  goTo(at[i]);
  say = { f, i, n: at.length, p: at[i] }; hint();
  pulse = { f, t0: performance.now() + (reduced() ? 0 : 500) };
  go();
}

// ---------- The hint: the next gesture worth trying, until it has been used once ----------
const coarse = matchMedia('(pointer: coarse)').matches;
const HINTS = {
  rotate: ['drag', 'Drag to move the book round'],
  flip: ['drag', coarse ? 'Drag down past the lowest tilt to turn the book over' : 'Drag down past the lowest tilt, or press F, to turn the book over'],
  open: ['swipe', coarse ? 'Swipe across the book to open it' : 'Flick across the book to open it'],
  zoom: ['pinch', coarse ? 'Spread two fingers to read up close' : 'Ctrl + scroll to read up close'],
  pan: ['drag', coarse ? 'Drag to move along the page; pinch to see the whole book' : 'Drag to move along the page; Ctrl + scroll back to see the whole book'],
  shut: ['dtap', coarse ? 'Double-tap to close the book' : 'Double-click to close the book'],
  turn: ['swipe', coarse ? 'Swipe a page to turn it' : 'Drag a page sideways to turn it'],
  mark: ['tap', 'Tap a green box to see what it is'],
  pick: ['tap', coarse ? 'Tap a book to bring it out' : 'Click a book to bring it out'],
  browse: ['swipe', coarse ? 'Swipe beside the book for the next one' : 'Drag beside the book for the next one'],
  back: ['pinchin', coarse ? 'Pinch in to put the book back' : 'Ctrl + scroll back to put the book back'],
};
const learned = new Set();
let say = null, sayT = 0, hintsOff = false, lastHint = '', lastChips = '';
const gi = (k) => `<span class="gi" data-g="${k}" aria-hidden="true"><i></i>${k.startsWith('pinch') ? '<i></i>' : ''}</span>`;
const shut = '<button type="button" class="x" data-a="close" aria-label="Close">×</button>';
function hint() {
  let html = '';
  if (say?.f) html = `${gi('find')}<span><b>${FIELDS[say.f]}</b>: on ${PLACES[say.p]}${say.n > 1 ? ` <small>${say.i + 1} of ${say.n}</small>` : ''}</span>${say.n > 1 ? '<button type="button" data-a="again">Next place</button>' : ''}${shut}`;
  else if (say) html = `<span>${say.text}</span>${shut}`;
  else if (!hintsOff) {
    const k = (setView() ? ['pick', 'rotate', 'browse'] : zoomed() ? ['pan', 'shut'] : open ? ['turn', 'zoom', 'shut', ...(reading ? ['mark'] : [])] : ['rotate', ...(lying() ? ['flip'] : []), 'open', ...(SH.out >= 0 ? ['back'] : []), 'browse']).find((x) => !learned.has(x));
    if (k) html = `${gi(HINTS[k][0])}<span>${HINTS[k][1]}</span>${shut}`;
  }
  const el = document.getElementById('hint');
  el.hidden = !html;
  if (html !== lastHint) { el.innerHTML = html; lastHint = html; }
}
function learn(k) { if (!learned.has(k)) { learned.add(k); hint(); } }
function tell(text) { say = { text }; hint(); clearTimeout(sayT); sayT = setTimeout(() => { if (say && !say.f) { say = null; hint(); } }, 4000); }
document.getElementById('hint').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'again') where(say.f, say.i + 1);
  if (a === 'close') { if (say) say = null; else hintsOff = true; hint(); }
});

// ---------- Suggestions that fit what the book is doing now ----------
const ASK = { price: 'Where is the price?', desc: 'Where is the description?', publisher: 'Where is the publisher?', isbn: 'Where is the ISBN?', edition: 'Where is the edition?' };
function nearView() {
  const d = (v) => Math.abs(v[0] - tgt.rx) + Math.abs(((((v[1] - tgt.ry) % 360) + 540) % 360) - 180);
  return Object.keys(VIEWS).find((k) => d(VIEWS[k]) < 20);
}
// Every move is a gesture (owner's choice, 9 Dec 2026), taught by the hint line; the buttons here only ask where a fact is.
function chips() {
  const list = [];
  if (!setView() && !zoomed()) for (const f of open ? ['publisher', 'edition', 'price'] : ['price', 'desc', 'isbn']) list.push([`where:${f}`, ASK[f]]);
  const html = list.map(([a, t]) => `<button type="button" data-a="${a}"${a.startsWith('where') ? ' class="where"' : ''}>${t}</button>`).join('');
  if (html === lastChips) return;
  const el = document.getElementById('chips'), had = el.contains(document.activeElement) && document.activeElement.dataset.a;
  el.innerHTML = html; lastChips = html;
  if (had) (el.querySelector(`[data-a="${had}"]`) || el.querySelector('button')).focus();
}
document.getElementById('chips').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.a;
  if (!a) return;
  if (a.startsWith('where:')) where(a.slice(6));
  hint();
});
document.querySelector('.tools').addEventListener('click', (e) => {
  const x = e.target.closest('button');
  if (!x) return;
  if (x.id === 'read') { reading = x.getAttribute('aria-pressed') !== 'true'; x.setAttribute('aria-pressed', String(reading)); hint(); redraw(); }
  if (x.dataset.bg === 'photo') document.getElementById('snap').click();
  else if (x.dataset.bg) setBg(x.dataset.bg);
});
// The book in a photo of the owner's own (a shelf, a desk, a café table), picked here on the phone and never sent
// anywhere. Made no larger than 2048 px across; the colour of its lower third becomes the table's for the book's own
// bounce light, of its upper third the wall's.
let snap = null;
document.getElementById('snap').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !gl) return;
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); lightNote('That file could not be opened as a picture.'); return; }
  URL.revokeObjectURL(url);
  const k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, c.width, c.height);
  const avg = (y0, y1) => {
    const d = x.getImageData(0, Math.round(c.height * y0), c.width, Math.max(1, Math.round(c.height * (y1 - y0)))).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += (d[i + j] / 255) ** 2.2;
    return s.map((v) => v / (d.length / 4));
  };
  TABLE_ALB.photo = avg(2 / 3, 1); PLAIN.photo = avg(0, 1 / 3);
  if (snap) gl.deleteTexture(snap.tex);
  snap = { tex: texture(c), w: c.width, h: c.height, room: roomOf(c), c };
  rigKey = ''; BOUNCE.key = '';
  lightNote('');
  if (bg === 'photo') photoRoom(true, true); else setBg('photo');
});
// The photo made into a whole room round the book, so the book takes its light and its colour from it and mirrors it:
// the photo in front, a mirror copy behind that meets it at both edges, its top and bottom rows drawn out to the ceiling
// and the floor, and softened, since only a blur of it matters for light.
function roomOf(c) {
  const W = 1024, H = 512, t = H / 6, h = H - 2 * t, mk = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; return k; };
  const s = mk(), y = s.getContext('2d');
  y.drawImage(c, W / 4, 0, W / 2, h);
  y.scale(-1, 1); y.drawImage(c, -W / 4, 0, W / 2, h); y.drawImage(c, (-5 * W) / 4, 0, W / 2, h);
  const r = mk(), x = r.getContext('2d');
  x.drawImage(s, 0, 0, W, h, 0, t, W, h); x.drawImage(s, 0, 0, W, 1, 0, 0, W, t); x.drawImage(s, 0, h - 1, W, 1, 0, H - t, W, t);
  const o = mk(), z = o.getContext('2d');
  z.filter = 'blur(6px)'; z.drawImage(r, 0, 0);
  return o;
}
// In the photo, the photo is the room, facing the camera; leaving it brings back the room chosen under Light, as turned.
let roomTurn = 0;
function photoRoom(on, was) {
  if (on && !was) roomTurn = env.turn;
  envFrom(on ? snap.room : roomOfMode(lightMode()));
  setTurn(on ? 0 : Math.round(roomTurn / rad(1)));
  relight();
}
// ---------- The light ----------
// The book's light ratio, and the room round it: the drawn cream room, a real room photographed in 360° (ROOMS, read
// once when first chosen), or a 360° photo picked from this phone. The photo is read here on the phone and never sent
// anywhere.
let pano = null;
const roomImg = {};
function lightMode() { return document.querySelector('[data-light][aria-pressed=true]')?.dataset.light || 'cream'; }
function roomOfMode(m) { return m === 'photo' ? pano : ROOMS[m] ? roomImg[m] : creamRoom(); }
function readRoom(m) {
  if (roomImg[m]) return Promise.resolve();
  const i = new Image();
  i.src = ROOMS[m];
  return i.decode().then(() => { roomImg[m] = i; });
}
const lightKey = () => [env.key, env.turn, env.strength, RIG.ratio].join();
function lightNote(t) { const n = document.getElementById('lightnote'); n.textContent = t || ''; n.hidden = !t; }
// The book's light ratio is chosen from the cover when a book is opened: a cover darker than about 40 in 100 on the whole
// takes the even 1:2, so its print is not lost in shade; any other, the shaped 1:3. Either button changes it afterwards.
function setRatio(r) {
  RIG.ratio = r;
  document.querySelectorAll('[data-ratio]').forEach((y) => y.setAttribute('aria-pressed', String(Number(y.dataset.ratio) === r)));
  relight();
}
function autoRatio() {
  const c = document.createElement('canvas'), x = paint(faceBy('front'), c, 0.6), p = palette(x.getImageData(0, 0, c.width, c.height).data, 1);
  setRatio(p.reduce((l, k) => l + k[0] * k.share, 0) < 40 ? 2 : 3);
}
// Sets the turn, slider and number together.
function setTurn(deg) { env.turn = rad(deg); document.getElementById('lturn').value = document.getElementById('lturnN').value = deg; }
// A room picked starts turned so its brightest patch is on the key light's side; it can then be turned by hand.
function setRoom(mode) {
  envFrom(roomOfMode(mode));
  setTurn(bestTurn());
  document.querySelectorAll('[data-light]').forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.light === mode)));
  relight();
  showSuits(false);
}
document.getElementById('light').addEventListener('click', (e) => {
  const r = e.target.closest('[data-ratio]'), x = e.target.closest('[data-light]');
  if (r) { setRatio(Number(r.dataset.ratio)); showSuits(false); }
  if (e.target.closest('#bestturn')) { setTurn(bestTurn()); relight(); showSuits(false); }
  if (!x) return;
  lightNote('');
  const m = x.dataset.light;
  if (m === 'photo') document.getElementById('pano').click();
  else if (ROOMS[m]) readRoom(m).then(() => setRoom(m));
  else setRoom('cream');
});
document.getElementById('pano').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); lightNote('That file could not be opened as a picture.'); return; }
  URL.revokeObjectURL(url);
  const r = img.naturalWidth / img.naturalHeight;
  if (r < 1.8 || r > 2.2) { lightNote('A 360° photo is twice as wide as it is tall; this one is ' + r.toFixed(2) + ' to 1. Take one with the phone camera’s 360° or panorama sphere mode.'); return; }
  pano = img;
  setRoom('photo');
});
// Each slider has its number beside it; either can be used and the other follows. The scenes' scores are worked out again
// once the slider is let go.
[['lstr', (v) => { env.strength = v; }], ['lturn', setTurn]].forEach(([id, put]) => {
  const range = document.getElementById(id), num = document.getElementById(id + 'N');
  const use = (v, from) => { v = clamp(Math.round(Number(v) || 0), Number(range.min), Number(range.max)); range.value = num.value = v; put(v); relight(); if (from !== 'drag') showSuits(false); };
  range.addEventListener('input', () => use(range.value, 'drag'));
  range.addEventListener('change', () => use(range.value));
  num.addEventListener('change', () => use(num.value));
});
function setBg(v) { const was = bg === 'photo'; bg = v; if (gl && snap && was !== (v === 'photo')) photoRoom(!was, was); aimKey(sceneOf(v)?.light || KEY0); document.querySelectorAll('[data-bg]').forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.bg === v))); shades(); if (gl) propShadows(); redraw(); }
// Shadow shapes cast on the light by a cut-out in front of it (a cookie): a window's bars, blinds, lace, leaves and more.
function shades() { const k = shadeNow(); document.querySelectorAll('[data-shade]').forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.shade === k))); }
document.getElementById('shades').addEventListener('click', (e) => { const x = e.target.closest('[data-shade]'); if (!x) return; shade = x.dataset.shade; shades(); redraw(); });

// ---------- Which scenes suit this cover ----------
// The cover's own colours, and each scene's whole picture with the book standing in it, are each boiled down to their three
// main colours. A scene suits the cover when the book stands out from what is round it (light against dark first, then warm
// against cool), when the whole picture comes near a 60:30:10 balance, and a little more when the scene echoes one of the
// cover's smaller colours. A dark scene never goes with a dark cover. The best is chosen when a book is opened.
const SCENE_NAME = { cream: 'Cream', table: 'Table', studio: 'Studio', mat: 'Mat', white: 'White desk', curtain: 'Curtain', grey: 'Grey desk' };
const toLab = (r, g, b) => {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const h = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
};
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Three main colours of a set of pixels (every step-th), largest share first; each with its share and a colour to show.
function palette(px, step) {
  const pts = [];
  for (let i = 0; i < px.length; i += 4 * step) pts.push([...toLab(px[i], px[i + 1], px[i + 2]), px[i], px[i + 1], px[i + 2]]);
  // Start from the darkest, middle and lightest sixths, so the same picture always gives the same answer.
  const byL = [...pts].sort((a, b) => a[0] - b[0]), ks = [1, 3, 5].map((q) => byL[Math.floor((byL.length * q) / 6)].slice(0, 3));
  let lab = [];
  for (let it = 0; it < 10; it++) {
    const sum = ks.map(() => [0, 0, 0, 0, 0, 0, 0]);
    lab = pts.map((p) => { let best = 0; ks.forEach((k, j) => { if (dE(p, k) < dE(p, ks[best])) best = j; }); const s = sum[best]; for (let c = 0; c < 6; c++) s[c] += p[c]; s[6]++; return best; });
    sum.forEach((s, j) => { if (s[6]) ks[j] = [s[0] / s[6], s[1] / s[6], s[2] / s[6]]; ks[j].rgb = s[6] ? [s[3] / s[6], s[4] / s[6], s[5] / s[6]] : [0, 0, 0]; ks[j].share = s[6] / pts.length; });
  }
  return ks.filter((k) => k.share > 0).sort((a, b) => b.share - a.share);
}
const hex = (k) => '#' + k.rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const warmth = (k) => (Math.hypot(k[1], k[2]) < 8 ? 0 : k[2] + k[1] * 0.5 > 0 ? 1 : -1);
function judge(cover, whole, round) {
  // Lightness is weighed over all of what is round the book, not just its largest colour.
  const c = cover[0], s = round[0], why = [], L = round.reduce((t, k) => t + k[0] * k.share, 0), dl = c[0] - L;
  const contrast = round.reduce((t, k) => t + k.share * Math.min(1, Math.abs(c[0] - k[0]) / 35), 0);
  why.push(contrast < 0.5 ? 'Little light-dark contrast' : dl < 0 ? 'Light scene, darker cover' : 'Dark scene, lighter cover');
  const wc = warmth(c), ws = warmth(s), temp = wc && ws ? (wc !== ws ? 1 : 0.55) : 0.8;
  if (wc && ws && wc !== ws) why.push(ws > 0 ? 'warm against the cool cover' : 'cool against the warm cover');
  const sh = [0, 1, 2].map((i) => (whole[i] ? whole[i].share : 0)), ratio = 1 - (Math.abs(sh[0] - 0.6) + Math.abs(sh[1] - 0.3) + Math.abs(sh[2] - 0.1)) / 1.2;
  why.push(`whole picture ${sh.map((v) => Math.round(v * 100)).join(':')}`);
  const echo = cover.slice(1).some((k) => k.share > 0.03 && round.some((r) => r.share >= 0.08 && dE(k, r) < 18));
  if (echo) why.push('echoes a cover colour');
  let score = Math.round(100 * (0.5 * contrast + 0.25 * ratio + 0.25 * temp) + (echo ? 5 : 0));
  if (c[0] < 45 && L < 45) { score = Math.min(score, 25); why.splice(0, why.length, 'Not used: a dark scene with a dark cover'); }
  return { score: Math.min(100, score), why: why.join(', ') };
}
// Each scene drawn once at the shop's usual front view, read back, and put back as it was.
const suitsCache = {};
function suits() {
  if (!gl) return null;
  const ck = book.id + '|' + lightKey();
  if (suitsCache[ck]) return suitsCache[ck];
  const cvs = document.createElement('canvas'), front = faceBy('front');
  const cx = paint(front, cvs, 0.6), cover = palette(cx.getImageData(0, 0, cvs.width, cvs.height).data, 1);
  const keep = { ...cur }, keepBg = bg, w = cv.width, h = cv.height, px = new Uint8Array(w * h * 4), out = [];
  Object.assign(cur, { pose: 0, cover: 0, l0: 0, l1: 0, l2: 0, rx: VIEWS.front[0], ry: VIEWS.front[1], zk: 1, zx: 0, zy: 0, zz: 0, flip: 0 });
  for (const k of Object.keys(SCENE_NAME)) {
    bg = k; draw();
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const step = Math.max(1, Math.round(Math.sqrt((w * h) / 6000)));
    // What is round the book: the outer thirds of the picture.
    const ring = []; for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (x < w / 3 || x > (2 * w) / 3) { const i = (y * w + x) * 4; ring.push(px[i], px[i + 1], px[i + 2], 255); }
    const whole = palette(px, step * step), round = palette(ring, 1);
    out.push({ k, whole, ...judge(cover, whole, round) });
  }
  Object.assign(cur, keep); bg = keepBg; redraw();
  out.sort((a, b) => b.score - a.score);
  return (suitsCache[ck] = { cover, out });
}
const sw = (k) => `<span class="sw" style="background:${hex(k)}"></span>`;
function showSuits(pick) {
  if (pick && gl) autoRatio();
  const r = suits(), el = document.getElementById('suits');
  if (!r) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<p><b>Cover colours</b> ${r.cover.map((k) => `${sw(k)} ${Math.round(k.share * 100)}%`).join(' ')}</p>
    <ol>${r.out.map((o) => `<li${o.score <= 25 ? ' class="no"' : ''}><b>${SCENE_NAME[o.k]}</b> <span class="sc">${o.score}</span> ${o.whole.map(sw).join('')} <span>${o.why}</span></li>`).join('')}</ol>`;
  // Every scene but the owner's own photo, which is not scored.
  document.querySelectorAll('[data-bg]').forEach((y) => { const o = r.out.find((q) => q.k === y.dataset.bg); if (o) y.dataset.score = o.score; });
  if (pick) setBg(r.out[0].k);
}

// ---------- A tapped green box says what it is and where it was read ----------
let tipT = 0;
function tip(m, face, x, y) {
  const el = document.getElementById('tip');
  clearTimeout(tipT);
  if (!m) { el.hidden = true; return; }
  el.innerHTML = `<b>${FIELDS[m.f]}</b>, read from ${PLACES[face.place] || 'the book'}`;
  el.hidden = false;
  el.style.left = `${clamp(x, el.offsetWidth / 2 + 8, stage.clientWidth - el.offsetWidth / 2 - 8)}px`;
  el.style.top = `${Math.max(y, el.offsetHeight + 22)}px`;
  tipT = setTimeout(() => tip(), 3500);
}

// ---------- Zooming in to read: the camera comes nearer, keeping the point under the fingers where it is ----------
const zoomed = () => tgt.zk < 0.98;
const zoomOf = (s) => ({ zk: s.zk, zx: s.zx, zy: s.zy, zz: s.zz });
function unzoom() { Object.assign(tgt, { zk: 1, zx: 0, zy: 0, zz: 0 }); }
// The look point stays over the book: the nearer the camera, the further it may move.
function fence(z) {
  const s = (1 - z.zk) / (1 - ZMIN), bx = lay.W * (open ? 1.05 : 0.6) * s, by = lay.H * 0.6 * s;
  return { zk: z.zk, zx: clamp(z.zx, -bx, bx), zy: clamp(z.zy, -by, by), zz: clamp(z.zz, -by, by) };
}
// The camera moves straight towards the spot under (x, y) at the depth it looks at; zooming out also brings
// the look point home, reaching the book's middle as the camera reaches its usual distance.
function zoomTo(k, x, y, base = zoomOf(tgt)) {
  const f = frameState;
  if (!f || !lay) return;
  k = clamp(k, ZMIN, 1);
  const W = stage.clientWidth, H = stage.clientHeight, t = Math.tan(FOV / 2), D = f.dist0 * base.zk, r = 1 - k / base.zk;
  const nx = (2 * x) / W - 1, ny = 1 - (2 * y) / H, home = k > base.zk && base.zk < 1 ? (1 - k) / (1 - base.zk) : 1;
  Object.assign(tgt, fence({ zk: k, zx: (base.zx + nx * D * t * (W / H) * r) * home, zy: (base.zy + ny * D * t * Math.cos(f.el) * r) * home, zz: (base.zz - ny * D * t * Math.sin(f.el) * r) * home }));
  if (k < 0.98) learn('zoom');
}
// One finger slides the view: the page follows the finger.
function slide(dx, dy, base = zoomOf(tgt)) {
  const f = frameState, mm = (2 * f.dist0 * base.zk * Math.tan(FOV / 2)) / stage.clientHeight;
  Object.assign(tgt, fence({ zk: base.zk, zx: base.zx - dx * mm, zy: base.zy + dy * mm * Math.cos(f.el), zz: base.zz - dy * mm * Math.sin(f.el) }));
}
const centre = () => [stage.clientWidth / 2, stage.clientHeight / 2];
// Without a finger to choose: the middle of the right-hand page when open, otherwise the middle of the screen.
const readSpot = () => (open && frameState ? [stage.clientWidth / 2 + lay.lp * frameState.pxmm * 0.5, stage.clientHeight / 2] : centre());
function zoomBy(s, x, y) { zoomTo(tgt.zk * s, x, y); chips(); hint(); go(); }
// A page's outer edge, under a finger on the zoomed-in book, still turns the page.
function edgeAt(x, y) {
  const hit = pickAt(x, y);
  if (!hit || !open) return null;
  const sh = lay.sheets.find((s) => s.f0 === hit.face.key || s.f1 === hit.face.key);
  if (!sh || sh.key === 'cover') return null;
  return (sh.f0 === hit.face.key ? hit.u > 0.82 : hit.u < 0.18) ? hit : null;
}

// ---------- Gestures: drag turns the closed book; on the open book a sideways drag turns a page and an upward one tilts it ----------
const pts = new Map();
let lastTap = null;
const at = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
const spread = () => { const [p, q] = pts.values(); return [Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, mid(p, q)]; };
function turnStart(dx, y) {
  if (dx < 0 && turned < 3) g.turn = { k: `l${turned}`, from: 0, to: 180, d: -1 };
  else if (dx > 0 && turned > 0) g.turn = { k: `l${turned - 1}`, from: 180, to: 0, d: 1 };
  else if (dx > 0) g.turn = { k: 'cover', from: 180, to: 40, d: 1 };
  else { tell(LAST); return 'none'; }
  g.turn.p = 0;
  // The row of the page under the finger leads the turn: low on the screen is the page's foot.
  const sh = lay.sheets.find((s) => s.turn === g.turn.k), f = frameState;
  sh.yg = g.edge ? clamp(1 - g.edge.v, 0, 1) : clamp(0.5 - (y - stage.clientHeight * 0.45) / (lay.H * f.pxmm * Math.sin(rad(-cur.rx)) + 1), 0, 1);
  return 'turn';
}
const double = (x, y, e) => { const yes = lastTap && e.timeStamp - lastTap.t < 350 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30; lastTap = yes ? null : { t: e.timeStamp, x, y }; return yes; };
// A double tap always closes the open book, from any page and any zoom (owner's choice, 2026-12-09); on the closed book it opens it.
function tap(x, y, e) {
  // In a set, a book tapped comes out of its place (and any other goes back).
  if (SH.set) {
    const hit = pickAt(x, y);
    if (hit && hit.shelf !== undefined) { lastTap = null; takeOut(hit.shelf); return; }
    if (SH.out < 0) return;
  }
  if (double(x, y, e)) {
    tip(); say = null;
    if (open) { setOpen(false); learn('shut'); } else setOpen(true);
    return;
  }
  const hit = pickAt(x, y), m = hit && markAt(hit.face, hit.u, hit.v);
  if (m && (reading || (pulse && pulse.f === m.f) || hit.face.place)) { tip(m, hit.face, x, y); learn('mark'); }
}
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.hint') || e.button > 0) return;
  stage.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, at(e));
  tip();
  if (pts.size === 2) {
    if (g?.mode === 'turn') { g = null; pages(); }
    const [d, m] = spread();
    g = { mode: 'zoom', d, m, base: zoomOf(tgt) };
    stage.classList.add('busy');
    return;
  }
  if (pts.size > 2) return;
  const [x, y] = at(e);
  g = { x, y, mode: '', rx: tgt.rx, ry: tgt.ry, vy: tgt.vy, vx: 0, lx: x, lt: e.timeStamp, base: zoomOf(tgt), edge: zoomed() ? edgeAt(x, y) : null, beside: !open && !zoomed() && !pickAt(x, y), t0: e.timeStamp };
});
stage.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, at(e));
  if (!g || g.mode === 'none') return;
  if (g.mode === 'zoom') {
    // Two fingers: spreading brings the camera nearer the point between them, and moving them together slides the view.
    const [d, m] = spread();
    // Pinched in on a whole book taken out of a set: it goes back to its place.
    if (g.base.zk > 0.99 && d < g.d * 0.6 && (backable() || !restful())) { g = { mode: 'none' }; if (backable()) { putBack(); learn('back'); } else standBack(); return; }
    zoomTo((g.base.zk * g.d) / d, g.m[0], g.m[1], g.base);
    slide(m[0] - g.m[0], m[1] - g.m[1]);
    go();
    return;
  }
  const [x, y] = at(e), dx = x - g.x, dy = y - g.y;
  const dt = e.timeStamp - g.lt;
  if (dt > 0) { g.vx = 0.6 * g.vx + (0.4 * (x - g.lx)) / dt; g.lx = x; g.lt = e.timeStamp; }
  if (!g.mode) {
    if (Math.hypot(dx, dy) < 8) return;
    if (zoomed()) g.mode = g.edge && Math.abs(dx) > Math.abs(dy) * 1.2 ? turnStart(dx, g.y) : 'pan';
    else if (g.beside && Math.abs(dx) > Math.abs(dy) * 1.2) g.mode = 'browse';
    else g.mode = !open ? 'spin' : Math.abs(dx) > Math.abs(dy) * 1.2 ? turnStart(dx, g.y) : 'tilt';
    stage.classList.add('busy');
    if (say?.f) { say = null; hint(); }
  }
  if (g.mode === 'spin' && setView()) { tgt.vy = clamp(g.vy + dx * 0.25, -40, 40); tgt.rx = clampRx(g.rx - dy * 0.3); if (Math.abs(dx) > 40) learn('rotate'); }
  else if (g.mode === 'spin') {
    tgt.ry = g.ry + dx * 0.4; tgt.rx = clampRx(g.rx - dy * 0.3); if (Math.abs(dx) > 40) learn('rotate');
    // Dragged on down well past the lowest tilt, a lying book turns over, once for each drag.
    if (lying() && !g.flipped && g.rx - dy * 0.3 < -95) { g.flipped = true; flip(); }
  }
  else if (g.mode === 'tilt') tgt.rx = clampRx(g.rx - dy * 0.3);
  else if (g.mode === 'pan') { slide(dx, dy, g.base); learn('pan'); }
  // The picture follows the finger a little, so it is plain the whole view is about to change.
  else if (g.mode === 'browse') { cv.style.transform = `translateX(${dx * 0.35}px)`; cv.style.opacity = String(1 - Math.min(Math.abs(dx) / 600, 0.3)); return; }
  else if (g.mode === 'turn') { const t = g.turn; t.p = clamp(Math.abs(dx) / (lay.lp * frameState.pxmm0 * 0.8), 0, 1); tgt[t.k] = t.from + (t.to - t.from) * t.p; }
  go();
});
// A swipe: quick, mostly sideways and over in a moment; a slower drag turns the book round instead.
const swiped = (d, x, y, e) => e.timeStamp - d.t0 < 320 && Math.abs(x - d.x) > 50 && Math.abs(x - d.x) > 2 * Math.abs(y - d.y) && Math.abs(d.vx) > 0.5;
function release(e) {
  if (!pts.delete(e.pointerId)) return;
  if (!pts.size) stage.classList.remove('busy');
  if (!g) return;
  if (g.mode === 'zoom' || g.mode === 'none') {
    // Pinched nearly all the way back: the whole book again.
    if (pts.size < 2) { if (tgt.zk > 0.9) unzoom(); g = null; chips(); hint(); go(); }
    return;
  }
  const done = g;
  g = null;
  const [x, y] = at(e);
  if (!done.mode && e.type === 'pointerup') tap(x, y, e);
  else if (done.mode === 'turn') {
    const t = done.turn, fling = Math.sign(done.vx) === t.d && Math.abs(done.vx) > 0.45 && e.timeStamp - done.lt < 90;
    if (t.p > 0.33 || (fling && t.p > 0.04)) {
      if (t.k === 'cover') return setOpen(false);
      turned += t.d < 0 ? 1 : -1; learn('turn');
    }
    pages();
  } else if (done.mode === 'spin' && swiped(done, x, y, e)) {
    // A quick swipe across the closed book opens it, as a cover is flicked open (owner's choice, 9 Dec 2026).
    tgt.ry = done.ry; tgt.rx = done.rx; setOpen(true); learn('open'); return;
  } else if (done.mode === 'spin' && Math.abs(done.vx) > 0.25 && e.timeStamp - done.lt < 90) tgt.ry += clamp(done.vx * 160, -80, 80);
  else if (done.mode === 'browse') {
    cv.style.transform = cv.style.opacity = '';
    const dx = x - done.x, fling = Math.abs(done.vx) > 0.45 && e.timeStamp - done.lt < 90;
    if (Math.abs(dx) > stage.clientWidth * 0.18 || fling) return browse(dx < 0 ? 1 : -1);
  }
  chips(); go();
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
// Ctrl + scroll (and a trackpad pinch, which arrives the same way) zooms, as two fingers do.
stage.addEventListener('wheel', (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  // A scroll that reaches the widest view stops there; only a fresh one, after a pause, goes further.
  if (e.deltaY > 0 && !zoomed()) {
    const fresh = e.timeStamp - fullOutAt > 400;
    fullOutAt = e.timeStamp;
    if (!fresh) return;
    if (backable()) { putBack(); learn('back'); } else if (!restful()) standBack();
    return;
  }
  zoomBy(Math.exp(clamp(e.deltaY, -60, 60) * 0.008), ...at(e));
  if (!zoomed()) fullOutAt = e.timeStamp;
}, { passive: false });
stage.addEventListener('keydown', (e) => {
  const k = e.key;
  if (setView() && /^[1-9]$/.test(k) && SH.recs[k - 1]) { takeOut(k - 1); return e.preventDefault(); }
  if (e.shiftKey && (k === 'ArrowRight' || k === 'ArrowLeft') && !open && !zoomed()) { browse(k === 'ArrowRight' ? 1 : -1); return e.preventDefault(); }
  if ((k === 'Backspace' || (k === 'Escape' && !zoomed())) && backable()) { putBack(); learn('back'); return e.preventDefault(); }
  if (zoomed()) {
    if (k.startsWith('Arrow')) { const [dx, dy] = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[k]; slide(dx, dy); go(); return e.preventDefault(); }
    if (k === 'Escape' || k === '0') { unzoom(); chips(); hint(); go(); return e.preventDefault(); }
  }
  if (k === '+' || k === '=') zoomBy(1 / 1.5, ...(zoomed() ? centre() : readSpot()));
  else if (k === '-' && !zoomed() && backable()) { putBack(); learn('back'); }
  else if (k === '-' && !zoomed() && !restful()) standBack();
  else if (k === '-') zoomBy(1.5, ...centre());
  else if (k === 'Enter' || k === ' ') { say = null; setOpen(!open); }
  else if (open && (k === 'ArrowRight' || k === 'PageDown')) { step(1); learn('turn'); }
  else if (open && (k === 'ArrowLeft' || k === 'PageUp')) step(-1);
  else if (!open && (k === 'ArrowLeft' || k === 'ArrowRight')) { tgt.ry += k === 'ArrowLeft' ? -12 : 12; learn('rotate'); chips(); go(); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') { tgt.rx = clampRx(tgt.rx + (k === 'ArrowUp' ? -6 : 6)); go(); }
  else if ((k === 'f' || k === 'F') && lying()) flip();
  else if (k === 'Escape') tip();
  else return;
  e.preventDefault();
});

// ---------- The facts panel ----------
function info() {
  const b = book, num = parseFloat(b.printed.replace(/[^\d.]/g, '')), tk = b.rate ? Math.round(num * b.rate) : b.taka;
  document.getElementById('size').textContent = `${b.w} × ${b.h} × ${b.d} mm`;
  document.getElementById('facts').innerHTML = `<dt>Width</dt><dd>${b.w} mm</dd><dt>Height</dt><dd>${b.h} mm</dd><dt>Thickness</dt><dd>${b.d} mm</dd><dt>Kind</dt><dd>${b.kind}</dd><dt>Pages</dt><dd>${b.pages}</dd>`;
  const row = (f, name, val, from) => `<dt>${f ? `<button type="button" class="find" data-f="${f}">${name}</button>` : name}</dt><dd>${val}${from ? ` <span class="tag">${from}</span>` : ''}</dd>`;
  document.getElementById('readout').innerHTML = [
    row('title', 'Title', b.bn ? `<span class="bn">${b.title}</span> (${b.en})` : b.title, 'cover and title page'),
    row('author', 'Author', b.bn ? `<span class="bn">${b.author}</span> (${b.authorEn})` : b.author),
    row('publisher', 'Publisher', b.publisherEn, 'title and imprint page'),
    row('desc', 'Description', b.blurbEn, b.flap ? 'front flap' : 'back cover'),
    row('edition', 'Edition', b.editionEn, 'imprint page'),
    row('isbn', 'ISBN', b.isbn, 'barcode, matches the imprint page'),
    row('price', 'Printed price', b.printed, b.flap ? 'back cover, imprint page and flap' : 'back cover and imprint page'),
    row('', 'In taka', `৳ ${tk.toLocaleString('en-IN')}`, b.rate ? `at ${b.rate} Tk per ${b.cur}, set in Setup` : ''),
  ].join('');
}
document.getElementById('readout').addEventListener('click', (e) => {
  const f = e.target.closest('.find')?.dataset.f;
  if (!f) return;
  where(f);
  const r = stage.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) stage.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
});
// ---------- Going from one book or set to the next, by swiping beside the book ----------
// Every book alone, then every set, in one line, as photos are on a phone (owner's choice, 9 Dec 2026). Dots below the
// stage show where in the line this is; the name shows on the hint line for a moment.
const STOPS = [...BOOKS.map((b) => ({ book: b.id, name: b.title, bn: !!b.bn })), ...SETS.map((s) => ({ set: s.id, name: `${s.name}: ${s.note.toLowerCase()}` }))];
const stopNow = () => STOPS.findIndex((s) => (SH.set ? s.set === SH.set.id : s.book === book.id));
function showBook(id) {
  useSet(null);
  book = BOOKS.find((b) => b.id === id); open = false; turned = 0; say = null; pulse = null; unzoom();
  Object.assign(tgt, { cover: 0, l0: 0, l1: 0, l2: 0, ...rest() }); Object.assign(cur, tgt);
  buildBook(); info(); pages(); dots(); setTimeout(() => showSuits(true), 60);
}
function showSet(id) {
  open = false; turned = 0; say = null; pulse = null; unzoom();
  Object.assign(tgt, { pose: 0, cover: 0, l0: 0, l1: 0, l2: 0, rx: VIEWS.front[0], ry: VIEWS.front[1], flip: 0 }); Object.assign(cur, tgt);
  useSet(id); dots(); chips(); hint(); go(); redraw();
}
// d: 1 the next, -1 the one before. With a book out of a set, the next book of that set comes out instead.
function browse(d) {
  if (SH.out >= 0) { takeOut((SH.out + d + SH.recs.length) % SH.recs.length); tell(book.title); return; }
  const s = STOPS[(stopNow() + d + STOPS.length) % STOPS.length];
  if (s.set) showSet(s.set); else showBook(s.book);
  learn('browse'); tell(s.name);
}
function dots() {
  const i = stopNow(), el = document.getElementById('dots');
  el.innerHTML = STOPS.map((s, k) => `<i class="${s.set ? 'set' : ''}${k === i ? ' on' : ''}"></i>`).join('');
  el.setAttribute('aria-label', `${i + 1} of ${STOPS.length}: ${STOPS[i].name}`);
}

// ---------- Sets ----------
const setView = () => SH.set && SH.out < 0;
const backable = () => SH.out >= 0 && !open;
// Out of its place to the spot in front, standing as at rest; the camera follows it from the whole set to the book.
function takeOut(i) {
  const r = SH.recs[i];
  if (!r) return;
  SH.out = i; SH.from = null;
  book = r.b; open = false; turned = 0; say = null; pulse = null; unzoom();
  const [sx, sz] = spot();
  const at = rest();
  Object.assign(tgt, { cover: 0, l0: 0, l1: 0, l2: 0, ox: sx, oz: sz, ...at, sf: 0, vy: 0, lift: 1 });
  Object.assign(cur, { pose: at.pose, cover: 0, l0: 0, l1: 0, l2: 0, ox: sx, oz: sz, ry: at.ry, lift: 0, flip: 0 });
  buildBook(); info(); propShadows(); learn('pick'); pages();
}
// Back to its place, turned from however it stands now; the camera draws back to the whole set.
function putBack() {
  if (SH.out < 0) return;
  if (open) setOpen(false);
  unzoom(); SH.from = cur.ry;
  const [rx, vy] = SH.set.view || [-8, 0];
  Object.assign(tgt, { lift: 0, sf: 1, rx, vy });
  cur.lift = Math.min(cur.lift, 0.99);
  pages();
}
// Once it has landed, it is one of the set's still books again.
function landed() { if (SH.out >= 0 && tgt.lift === 0 && cur.lift === 0) { SH.out = -1; propShadows(); chips(); hint(); } }

// ---------- Start ----------
function start() {
  let ok = false;
  let why = 'This browser cannot draw in 3D (WebGL 2 is off or missing).';
  try { ok = initGL(); } catch (err) { why = err.message; }
  if (!ok) { gl = null; cv.hidden = true; stage.insertAdjacentHTML('afterbegin', `<div class="nogl">${why}</div>`); }
  else setTurn(bestTurn());
  resize();
  buildBook(); dots(); shades();
}
// A phone may take the graphics chip back; it is rebuilt when it returns.
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
cv.addEventListener('webglcontextrestored', () => { initGL(); resize(); buildBook(); });
start();
info();
pages();
setTimeout(() => showSuits(true), 60);
new ResizeObserver(() => resize()).observe(stage);
// The book's own typefaces arrive after the first picture; the pictures are painted again with them.
Promise.all(['600 10px "Anek Bangla"', '400 10px "Anek Bangla"', '400 10px "Libre Caslon Text"', '600 10px "Roboto Mono"', '500 10px "Roboto Mono"', '400 10px Barlow'].map((s) => document.fonts.load(s, s.includes('Bangla') ? 'অআ' : 'Aa'))).then(() => { if (gl && lay) repaint(); }, () => {});
}
</script>
</body>
</html>
