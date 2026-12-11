// The confirm-card screen: draws the state kept by confirm.js and turns taps and typing into its actions.
// Nothing here is wired to the real app: the books come from data.js and nothing is stored.
(() => {
  const C = globalThis.BiblionConfirm, STRINGS = globalThis.BiblionStrings;
  const $ = (id) => document.getElementById(id);

  let lang = new URLSearchParams(location.search).get('lang') === 'bn' ? 'bn' : 'en';
  let state = C.startSession(globalThis.BiblionSample);
  let said = null;            // the last thing told to the person: [key, values], put into words again when the language changes
  const opened = new Set();   // which folded parts the person has opened, so a redraw leaves them open

  // Words and numbers
  const num = (n) => (lang === 'bn' ? String(n).replace(/[0-9]/g, (d) => String.fromCharCode(0x09e6 + Number(d))) : String(n));
  function t(key, values = {}) {
    const text = key.split('.').reduce((at, part) => at[part], STRINGS[lang]);
    return text.replace(/\{(\w+)\}/g, (_, name) => (typeof values[name] === 'number' ? num(values[name]) : values[name]));
  }
  function show(field, value) {
    if (C.OPTIONS[field]) return t(`opt.${value}`);
    if (field === 'price') return `৳ ${num(value)}`;
    if (field === 'pages') return num(value);
    if (field === 'size') return `${num(value.split('×').join(' × '))}\u00a0${t('mm')}`;
    return value;
  }
  const fieldNames = (fields) => fields.map((f) => t(`field.${f}`)).join(', ');
  const valueOf = (book, field) => (book.fields[field].doubt ? book.fields[field].chosen?.value : book.fields[field].value);
  const nameOf = (book) => valueOf(book, 'title') ?? t('titleUnread');
  // Where a value came from. A size says how it was got: measured free-hand, from the corner stop, or typed.
  function sourceText(book, field, source) {
    const how = field === 'size' && C.sizeBy(book, source);
    return t(how ? `sizeBy.${how}` : `src.${source}`);
  }
  const sourceLine = (book, field, c) => (c.note ? `${sourceText(book, field, c.source)} · ${t(`note.${c.note}`)}` : sourceText(book, field, c.source));
  const grams = (n) => `${num(n)}\u00a0${t('g')}`;
  const bookById = (id) => state.books.find((b) => b.id === id);

  // Building the page
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === false || value == null) continue;
      if (name === 'on') for (const [event, fn] of Object.entries(value)) el.addEventListener(event, fn);
      else el.setAttribute(name, value === true ? '' : value);
    }
    el.append(...kids.flat(2).filter((kid) => kid != null && kid !== false));
    return el;
  }
  function drawing(shapes, cls, viewBox = '0 0 100 150') {
    const box = document.createElement('template');
    box.innerHTML = `<svg class="${cls}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${shapes}</svg>`;
    return box.content.firstChild;
  }

  // The made-up covers: a plain colour, one motif, the title as it is printed. A whole cover is 100 by 150.
  const MOTIFS = {
    sun: '<circle cx="50" cy="104" r="24"/><path d="M8 128h84M20 138h60" stroke="currentColor" stroke-width="3" fill="none"/>',
    waves: '<path d="M0 100q12-10 25 0t25 0 25 0 25 0M0 116q12-10 25 0t25 0 25 0 25 0M0 132q12-10 25 0t25 0 25 0 25 0" stroke="currentColor" stroke-width="4" fill="none"/>',
    bars: '<path d="M14 140V96h12v44zM34 140V78h12v62zM54 140v-34h12v34zM74 140V88h12v52z"/>',
    grid: '<path d="M22 86h56v50H22zM22 111h56M50 86v50" stroke="currentColor" stroke-width="3" fill="none"/>',
    hills: '<path d="M0 140q22-44 48-14 20-36 52-6v30H0z"/><circle cx="74" cy="86" r="8"/>',
    kite: '<path d="M50 74l20 26-20 34-20-34z"/><path d="M50 134q-10 6 0 12" stroke="currentColor" stroke-width="2" fill="none"/>',
    leaf: '<path d="M50 140V96M50 118q-26-4-24-30 26 2 24 30zM50 106q22-6 20-28-22 4-20 28z" stroke="currentColor" stroke-width="2"/>',
    moon: '<path d="M62 84a26 26 0 1 0 14 44 22 22 0 0 1-14-44z"/>',
    lamp: '<path d="M42 92h16l6 30H36zM46 86h8v6h-8zM40 122h20v6H40z"/><path d="M50 78v8" stroke="currentColor" stroke-width="2"/>',
  };
  const MOTIF_BOX = '0 70 100 80';   // the motifs are drawn in the lower half of a cover
  const ORNATE = '<path d="M2 12q8-14 14 0t14 0 14 0 14 0 14 0M6 28q7-12 12 0t12 0 12 0 12 0 12 0M14 42q6-10 10 0t10 0 10 0 10 0" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
  const ORNATE_BOX = '0 0 76 46';
  const LOGO = '<path d="M30 20h40l-8 12H38zM50 4v14M50 6l12 10H50zM30 40h40l-8 12H38zM50 34v4" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linejoin="round"/>';
  const LOGO_BOX = '24 0 52 56';

  function cover(book, small) {
    const title = book.fields.title.value, writer = book.fields.writer.value;
    return h('div', { class: small ? 'cover small' : 'cover', 'aria-hidden': 'true', style: `--paper:${book.cover.paper};--ink:${book.cover.ink}` },
      drawing(MOTIFS[book.cover.motif], 'motif', MOTIF_BOX),
      !small && (title ? h('span', { class: 'cover-title' }, title) : drawing(ORNATE, 'ornate', ORNATE_BOX)),
      !small && writer && h('span', { class: 'cover-by' }, writer),
      !small && book.cover.logo && drawing(LOGO, 'cover-logo', LOGO_BOX));
  }

  // One doubted field: why it is doubted, the offered values as large buttons, and a place to type. A size is typed in
  // three boxes, kept as one text with × between them; a doubted size can also be sent to the light box.
  function fieldBox(book, field) {
    const f = book.fields[field], options = C.OPTIONS[field], base = `${book.id}:${field}`, helpId = `help-${book.id}-${field}`, againId = `again-${book.id}`;
    const offer = (value, source, pick, key) => h('button', { type: 'button', class: 'cand', 'data-key': key, 'data-value': value, 'data-source': source.key, on: { click: pick } },
      h('span', { class: 'cand-value' }, show(field, value)),
      h('span', { class: 'cand-src' }, source.text));
    const offers = options
      ? options.map((option, i) => {
        const at = f.candidates.findIndex((c) => c.value === option);
        return at >= 0
          ? offer(option, { key: f.candidates[at].source, text: sourceLine(book, field, f.candidates[at]) }, () => act(C.choose(state, book.id, field, at)), `${base}:${i}`)
          : offer(option, { key: 'person', text: t('src.person') }, () => act(C.typeValue(state, book.id, field, option)), `${base}:${i}`);
      })
      : f.candidates.map((c, i) => offer(c.value, { key: c.source, text: sourceLine(book, field, c) }, () => act(C.choose(state, book.id, field, i)), `${base}:${i}`));
    const inputId = `in-${book.id}-${field}`, isSize = field === 'size', parts = (f.typed || '').split('×');
    const sizeTyped = (e) => {
      const boxes = [...e.target.closest('.size-boxes').querySelectorAll('input')].map((box) => box.value.trim());
      typed(book.id, field, boxes.some(Boolean) ? boxes.join('×') : '');
    };
    return h('fieldset', { class: 'field', 'data-field': field },
      h('legend', {}, h('span', { class: 'field-name' }, t(`field.${field}`)), ' ', h('span', { class: 'field-state' })),
      h('p', { class: 'why' }, t(`why.${f.doubt}`)),
      f.doubt === 'logo' && h('p', { class: 'evidence' }, drawing(LOGO, 'logo-crop', LOGO_BOX), t('logoCaption')),
      isSize && h('p', { class: 'how' }),
      isSize && f.candidates.length > 0 && h('p', { class: 'order' }, t('sizeOrder')),
      h('div', { class: 'cands' }, offers),
      !options && h('label', { class: 'type-label', for: inputId }, t(f.candidates.length ? 'orType' : 'type', { field: t(`fieldInSentence.${field}`) })),
      isSize && h('div', { class: 'size-boxes' }, ['w', 'h', 'd'].map((part, i) => h('label', {},
        h('span', {}, t(`sizePart.${part}`)),
        h('input', {
          id: i ? null : inputId, class: 'type', type: 'text', 'data-key': i ? `${base}:type:${i}` : `${base}:type`, value: parts[i] || null, autocomplete: 'off',
          enterkeyhint: i < 2 ? 'next' : 'done', inputmode: 'decimal', 'aria-describedby': helpId, on: { input: sizeTyped },
        })))),
      !options && !isSize && h('input', {
        id: inputId, class: 'type', type: 'text', 'data-key': `${base}:type`, value: f.typed || null, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done',
        inputmode: field === 'price' || field === 'pages' ? 'numeric' : null, 'aria-describedby': helpId,
        on: { input: (e) => typed(book.id, field, e.target.value) },
      }),
      !options && h('p', { class: 'help', id: helpId }),
      f.doubt === 'disagree' && h('label', { class: 'fix' },
        h('input', { type: 'checkbox', 'data-key': `${base}:fix`, on: { change: (e) => act(C.setRecordFix(state, book.id, field, e.target.checked)) } }),
        h('span', {}, t('fixRecord'))),
      isSize && [
        h('button', { type: 'button', class: 'btn again', 'data-key': `${book.id}:remeasure`, 'aria-describedby': againId, on: { click: () => measureAgain(book.id) } }, t(f.doubt === 'unmeasured' ? 'measure' : 'remeasure')),
        h('p', { class: 'again-note', id: againId }, t('remeasureHelp')),
      ]);
  }

  // The weight, on every card and saved book: as it was understood and where it came from, or "weight missing"; in
  // small print what a book of this size usually weighs when the weight does not fit; and, folded, a box to type or
  // correct it. It is a reminder only: nothing here keeps a book from being saved.
  function weightBox(book) {
    const key = `${book.id}:weight`, helpId = `help-${book.id}-weight`;
    const el = h('div', { class: 'weight', 'data-weight': book.id },
      h('p', { class: 'weight-line' },
        h('span', { class: 'row-name' }, t('weight')),
        h('span', { class: 'row-value' }, h('span', { class: 'weight-value' }), h('small', { class: 'weight-src' }), h('small', { class: 'weight-note' }))),
      h('details', { class: 'weight-edit', open: opened.has(key), on: { toggle: (e) => (e.target.open ? opened.add(key) : opened.delete(key)) } },
        h('summary', { 'data-key': key }),
        h('input', {
          class: 'type', type: 'text', 'data-key': `${key}:type`, value: book.weightTyped || null, autocomplete: 'off', enterkeyhint: 'done', inputmode: 'decimal',
          'aria-label': t('weightType'), 'aria-describedby': helpId, on: { input: (e) => typedWeight(book.id, e.target.value) },
        }),
        h('p', { class: 'help', id: helpId })));
    syncWeight(el, book);
    return el;
  }
  function syncWeight(el, book) {
    const w = C.weightOf(book), off = Boolean(w) && w.verdict !== 'ok', refused = C.weightRefused(book);
    const value = el.querySelector('.weight-value'), note = el.querySelector('.weight-note'), help = el.querySelector('.help');
    value.textContent = w ? grams(w.grams) : t('weightMissing');
    value.classList.toggle('missing', !w);
    el.querySelector('.weight-src').textContent = w ? t(`weightSrc.${w.source}`) : '';
    note.textContent = !w ? t('weightMissingHelp') : off ? t('weightExpected', { low: w.expected.low, high: w.expected.high }) : '';
    note.classList.toggle('off', off);
    el.querySelector('summary').textContent = t(w ? 'weightCorrect' : 'weightType');
    el.querySelector('.type').setAttribute('aria-invalid', String(refused));
    help.textContent = refused ? `${t('weightInvalid')} ${t('weightHelp')}` : t('weightHelp');
    help.classList.toggle('wrong', refused);
  }

  // The fields nobody doubts, folded away; each can be opened for changing.
  function sureFields(book) {
    const sure = C.FIELDS.filter((f) => !book.fields[f].doubt), key = `${book.id}:sure`;
    return h('details', { class: 'sure', open: opened.has(key), on: { toggle: (e) => (e.target.open ? opened.add(key) : opened.delete(key)) } },
      h('summary', { 'data-key': key }, t(sure.length < C.FIELDS.length ? 'sureCount' : 'sureAll', { n: sure.length })),
      h('ul', {}, sure.map((f) => h('li', {},
        h('span', { class: 'row-name' }, t(`field.${f}`)),
        h('span', { class: 'row-value' }, show(f, book.fields[f].value), h('small', {}, sourceText(book, f, book.fields[f].source))),
        h('button', { type: 'button', class: 'btn small', 'data-key': `${book.id}:${f}:change`, 'aria-label': t('changeField', { field: t(`fieldInSentence.${f}`) }),
          on: { click: () => { act(C.reopenField(state, book.id, f)); focusKey(`${book.id}:${f}:type`) || focusKey(`${book.id}:${f}:0`); } } }, t('change'))))));
  }

  function card(book) {
    const el = h('article', { class: 'card', 'data-book': book.id, 'aria-labelledby': `h-${book.id}` },
      h('header', { class: 'card-head' },
        h('div', { class: 'photo' }, cover(book)),
        h('div', { class: 'card-id' },
          h('h2', { id: `h-${book.id}`, tabindex: '-1', 'data-key': `${book.id}:head` }),
          h('p', { class: 'by' }),
          h('ul', { class: 'marks' },
            book.skipped && h('li', {}, t('skipped')),
            book.notCheckedOnline && h('li', {}, t('notCheckedOnline')),
            book.reopened && h('li', {}, t('reopenedBook'))))),
      C.doubted(book).map((f) => fieldBox(book, f)),
      weightBox(book),
      sureFields(book),
      h('p', { class: 'needs', id: `needs-${book.id}` }),
      h('button', { type: 'button', class: 'btn primary wide', 'data-key': `${book.id}:confirm`, 'aria-describedby': `needs-${book.id}`, on: { click: () => confirmOne(book.id) } }, t('confirm')));
    syncCard(el, book);
    return el;
  }

  // The parts of a card that change while the person chooses or types; nothing is rebuilt, so typing is not disturbed.
  function syncCard(el, book) {
    const title = valueOf(book, 'title'), head = el.querySelector('h2');
    head.textContent = title ?? t('titleUnread');
    head.classList.toggle('unread', !title);
    el.querySelector('.by').textContent = valueOf(book, 'writer') ?? '';
    for (const box of el.querySelectorAll('.field')) {
      const field = box.dataset.field, f = book.fields[field], how = box.querySelector('.how');
      // A size is called wrong only once all three boxes have something in them.
      const typedWrong = Boolean(f.typed) && !f.chosen && (field !== 'size' || f.typed.split('×').every(Boolean));
      for (const b of box.querySelectorAll('.cand')) {
        const on = Boolean(f.chosen) && f.chosen.value === b.dataset.value && f.chosen.source === b.dataset.source && (!f.typed || Boolean(C.OPTIONS[field]));
        b.setAttribute('aria-pressed', String(on));
      }
      box.classList.toggle('done', Boolean(f.chosen));
      box.querySelector('.field-state').textContent = f.chosen ? `${t('chosen')}: ${show(field, f.chosen.value)}` : t('needsYou');
      if (how) how.textContent = f.chosen ? sourceText(book, field, f.chosen.source) : '';
      const fix = box.querySelector('.fix'), fixOn = C.recordFix(book, field);
      if (fix) {
        fix.hidden = fixOn === null;
        fix.querySelector('input').checked = fixOn === true;
      }
      const help = box.querySelector('.help');
      if (help) {
        const hint = STRINGS[lang].help[field] ?? '';
        for (const input of box.querySelectorAll('.type')) input.setAttribute('aria-invalid', String(typedWrong));
        help.textContent = typedWrong ? `${t('invalid')} ${hint}` : hint;
        help.classList.toggle('wrong', typedWrong);
      }
    }
    syncWeight(el.querySelector('.weight'), book);
    const missing = C.missing(book), needs = el.querySelector('.needs');
    needs.textContent = missing.length ? t('needs', { fields: fieldNames(missing) }) : t('readyCard');
    needs.classList.toggle('ready', !missing.length);
    el.classList.toggle('ready', !missing.length);
    el.querySelector('.btn.wide').setAttribute('aria-disabled', String(missing.length > 0));
  }

  const savedHow = (book) => [t(book.confirmed ? 'savedByYou' : 'savedAuto'), book.notCheckedOnline && t('notCheckedOnline'), !book.weight && t('weightMissing')].filter(Boolean).join(' · ');

  function savedRow(book) {
    const key = `${book.id}:saved`;
    return h('li', {}, h('details', { open: opened.has(key), on: { toggle: (e) => (e.target.open ? opened.add(key) : opened.delete(key)) } },
      h('summary', { class: 'book-row', 'data-key': key },
        cover(book, true),
        h('span', { class: 'saved-id' },
          h('strong', {}, book.fields.title.value),
          h('span', {}, book.fields.writer.value),
          h('span', { class: 'saved-how' }, savedHow(book)))),
      h('dl', {}, C.FIELDS.map((f) => [
        h('dt', {}, t(`field.${f}`)),
        h('dd', {}, show(f, book.fields[f].value), h('small', {}, [sourceText(book, f, book.fields[f].source), book.fields[f].confirmed && t('confirmedMark'), book.fixRecord?.includes(f) && t('fixMark')].filter(Boolean).join(' · '))),
      ])),
      weightBox(book),
      h('button', { type: 'button', class: 'btn', 'data-key': `${book.id}:back`, on: { click: () => backToCheck(book.id, C.reopenBook(state, book.id)) } }, t('sendBack'))));
  }

  function remeasureRow(book) {
    const writer = valueOf(book, 'writer');
    return h('li', {},
      h('div', { class: 'book-row' },
        cover(book, true),
        h('span', { class: 'saved-id' }, h('strong', {}, nameOf(book)), writer && h('span', {}, writer))),
      h('button', { type: 'button', class: 'btn', 'data-key': `${book.id}:here`, on: { click: () => backToCheck(book.id, C.cancelRemeasure(state, book.id)) } }, t('bringBack')));
  }

  // How many books have no weight: said quietly under the count, and gone when there are none.
  function syncNoWeight() {
    const n = C.report(state).weightMissing.length;
    $('no-weight').textContent = n ? t('noWeight', { n }) : '';
    $('no-weight').hidden = !n;
  }

  function syncBar() {
    const ready = C.ready(state).length, anyToCheck = C.toCheck(state).length > 0;
    $('said').textContent = said ? t(`say.${said[0]}`, said[1]) : '';
    $('undo').textContent = t('undo');
    $('undo').setAttribute('aria-disabled', String(!C.canUndo(state)));
    $('confirm-all').hidden = !anyToCheck;
    $('confirm-all').textContent = ready ? t('confirmAll', { n: ready }) : t('confirmAllNone');
    $('confirm-all').setAttribute('aria-disabled', String(!ready));
  }

  function render() {
    const key = document.activeElement?.dataset?.key;
    const toCheck = C.toCheck(state), saved = C.saved(state), again = C.toRemeasure(state), total = state.books.length;
    const done = again.length ? t('savedSome', { n: saved.length }) : t('allSaved', { total });
    document.documentElement.lang = lang;
    document.title = t('pageTitle');
    $('eyebrow').textContent = t('eyebrow');
    $('lang').setAttribute('aria-label', t('language'));
    for (const b of $('lang').children) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    $('summary').classList.toggle('all-saved', !toCheck.length);
    $('count').replaceChildren(toCheck.length ? t('count', { n: toCheck.length, total }) : done, ...(again.length ? [h('span', { class: 'also' }, t('countRemeasure', { n: again.length }))] : []));
    $('count-help').textContent = t(toCheck.length ? 'countHelp' : again.length ? 'savedSomeHelp' : 'allSavedHelp');
    $('saved-link').textContent = t('savedLink', { n: saved.length });
    $('saved-link').hidden = !saved.length;
    syncNoWeight();
    $('cards').setAttribute('aria-label', t('cards'));
    $('cards').replaceChildren(...toCheck.map(card));
    $('remeasure').hidden = !again.length;
    $('remeasure-title').textContent = t('remeasureTitle', { n: again.length });
    $('remeasure-help').textContent = t('remeasureListHelp');
    $('remeasure-list').replaceChildren(...again.map(remeasureRow));
    $('saved').hidden = !saved.length;
    $('saved-title').textContent = t('savedTitle', { n: saved.length });
    $('saved-help').textContent = t('savedHelp');
    $('saved-list').replaceChildren(...saved.map(savedRow));
    syncBar();
    if (key) focusKey(key, true);
  }

  function focusKey(key, quietly) {
    const el = document.querySelector(`[data-key="${key}"]`);
    if (el) el.focus({ preventScroll: Boolean(quietly) });
    return Boolean(el);
  }

  // Actions
  function act(next, message) {
    if (next === state) return;
    state = next;
    if (message) said = message;
    render();
  }
  function tell(message) { said = message; syncBar(); }

  function typed(id, field, text) {
    state = C.typeValue(state, id, field, text);
    syncCard(document.querySelector(`[data-book="${id}"]`), bookById(id));
    syncBar();
  }

  // A weight typed on a card or on a saved book: only that weight's own lines are redrawn.
  function typedWeight(id, text) {
    state = C.typeWeight(state, id, text);
    const book = bookById(id), el = document.querySelector(`[data-weight="${id}"]`), row = el.closest('li');
    syncWeight(el, book);
    if (row) row.querySelector('.saved-how').textContent = savedHow(book);
    syncNoWeight();
    syncBar();
  }

  // An incomplete card is not confirmed: the person is told what is missing and taken to it.
  function confirmOne(id) {
    const book = bookById(id), missing = C.missing(book);
    if (missing.length) {
      tell(['blocked', { fields: fieldNames(missing) }]);
      const first = document.querySelector(`[data-book="${id}"] [data-field="${missing[0]}"]`);
      first.querySelector('.cand, .type').focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center' });
      return;
    }
    leaveCards(id, C.confirm(state, id), 'saved');
  }

  function measureAgain(id) { leaveCards(id, C.remeasure(state, id), 'remeasure'); }

  // A card leaves the books to check: the person is told where it went, and focus goes to the card that took its place.
  function leaveCards(id, next, say) {
    const book = bookById(id), place = C.toCheck(state).indexOf(book);
    act(next, [say, { title: nameOf(book) }]);
    const left = C.toCheck(state);
    if (!left.length || !focusKey(`${left[Math.min(place, left.length - 1)].id}:head`, true)) $('count').focus();
  }

  function confirmAll() {
    const n = C.ready(state).length;
    if (!n) return tell(['noneReady']);
    act(C.confirmAll(state), ['savedMany', { n }]);
    $('count').focus();
  }

  // A saved book, or one that was to be measured again, comes back to the books to check.
  function backToCheck(id, next) {
    act(next, ['back', { title: nameOf(bookById(id)) }]);
    focusKey(`${id}:head`);
  }

  $('undo').addEventListener('click', () => (C.canUndo(state) ? act(C.undo(state), ['undone']) : tell(['nothingToUndo'])));
  $('confirm-all').addEventListener('click', confirmAll);
  $('lang').addEventListener('click', (e) => {
    const chosen = e.target.dataset.lang;
    if (chosen && chosen !== lang) { lang = chosen; render(); }
  });
  $('saved-link').addEventListener('click', (e) => {
    e.preventDefault();
    $('saved').open = true;
    $('saved-title').focus({ preventScroll: true });
    $('saved').scrollIntoView({ block: 'start' });
  });

  render();
})();
