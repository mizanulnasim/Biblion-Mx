// Above a list that mixes kinds of things (owner's choice, 8 Dec 2026): a
// row of tabs, one for each type present (its icon in its colour, its name,
// its count beneath), "All" first, and "Sort by". Each row starts with its
// type's icon in the type's colour. What a person last chose is kept per
// list on this device. A list the server pages asks it for the type and
// the order (ui/list.js); one the phone holds whole is filtered and ordered
// here, by the same rules (shared/lists/order.js).

import { html } from './html.js';
import { icon } from './icons.js';
import { localDigits, t } from '../core/i18n.js';
import { device, getState } from '../core/state.js';
import { FAMILIES, PART_ICONS, arrange, typeCounts } from '../../../shared/lists/order.js';

const SORT = {
  urgent: 'sort.urgent', newest: 'sort.newest', waiting: 'sort.waiting', type: 'sort.type', largest: 'sort.largest',
  smallest: 'sort.smallest', person: 'sort.person', due: 'sort.due', unread: 'sort.unread', name: 'sort.name',
};
const FAMILY = { money: 'types.money', buying: 'types.buying', staff: 'types.staff', events: 'types.events', tasks: 'types.tasks', stock: 'types.stock' };

// A part's colour: its own, or that of "other" for a type of no part.
const colour = (family) => `var(--type-${PART_ICONS[family] ? family : 'other'})`;
// A row's mark: its type's icon in the type's colour (name: an icon of the
// type's own, where its part's would not tell it apart), sitting on the
// row's first line of writing (inline: among a table cell's words).
export const mark = (family, name, inline = false) => icon(name || PART_ICONS[family] || PART_ICONS.other, `color:${colour(family)};${inline ? 'vertical-align:-5px' : 'position:relative;top:5px'}`);
// A row that starts with its mark: the mark, then all else beside it.
export const MARKED = 'display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 10px;align-items:baseline';
// The tabs: one line over a thin rule, every tab the same width and height
// on every list (one width on a phone, a wider one on a computer),
// moved sideways when there are more than fit (an edge then fades where
// more lies beyond it). A tab: icon, name (room for two lines, never
// cut), count; the chosen one bold and underlined in its colour. Its
// focus ring is drawn inside, where the row does not cut it off.
const TABS = 'display:grid;grid-auto-flow:column;grid-auto-columns:clamp(66px,7vw,88px);overflow-x:auto;position:relative;margin-bottom:var(--space-2);border-bottom:1px solid var(--border)';
const TAB = 'display:grid;justify-items:center;align-content:start;gap:2px;min-height:var(--control);padding:6px 1px 5px;border:0;background:none;color:inherit;font:inherit;font-size:var(--fs-xs);line-height:1.2;outline-offset:-3px;cursor:pointer;border-bottom:3px solid ';
const NAME = 'display:grid;align-content:center;height:2.4em;overflow-wrap:anywhere;text-wrap:balance';
// How wide an edge fades where the tabs go on beyond it.
const FADE = 36;
// Shows at which edges a row of tabs has more to the side.
export function cue(row) {
  const before = row.scrollLeft > 1;
  const after = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
  const fade = before || after ? `linear-gradient(90deg,${before ? 'transparent' : 'black'},black ${FADE}px,black calc(100% - ${FADE}px),${after ? 'transparent' : 'black'})` : '';
  row.style.webkitMaskImage = fade;
  row.style.maskImage = fade;
}

// The families as a list's types, with whatever belongs to none last.
export const familyTypes = () => [...FAMILIES.map((id) => ({ id, label: t(FAMILY[id]), family: id })), { id: 'other', label: t('types.other'), family: 'other' }];

const keyOf = (key) => `list:${getState().meta.user.id}:${key}`;
const kept = (key) => device.get(keyOf(key)) || {};

export function choose(key, patch) {
  device.set(keyOf(key), { ...kept(key), ...patch });
}

// What was last chosen for a list: sorts are its choices, its usual order first.
export function chosen(key, sorts = []) {
  const last = kept(key);
  return { type: last.type || '', sort: sorts.includes(last.sort) ? last.sort : sorts[0] || '' };
}

// types: those present, [{id, label, title, family, icon, count}] (icon:
// the type's own, else its part's; title: its full wording, where the
// label is a short form of it; a count not known is left out); total: how
// many rows in all.
export function typeBar(key, { types, total, sorts = [] }) {
  const now = chosen(key, sorts);
  const on = types.some((x) => x.id === now.type) ? now.type : '';
  const tab = (id, label, count, glyph, tint, title) => html`<button type="button" data-type="${id}" aria-pressed="${id === on}" ${title ? html`title="${title}" aria-label="${title}"` : ''} style="${TAB}${id === on ? `${tint};font-weight:700` : 'transparent'}">${icon(glyph, `color:${tint}`)}<span style="${NAME}">${label}</span>${count === null ? '' : html`<span class="muted" style="font-weight:400">${localDigits(String(count))}</span>`}</button>`;
  if (types.length < 2 && sorts.length < 2) return '';
  return html`<div class="type-bar" data-key="${key}">
    ${types.length > 1 ? html`<div data-tabs style="${TABS}">${tab('', t('types.all'), total, 'menu', 'var(--text)')}${types.map((x) => tab(x.id, x.label, x.count, x.icon || PART_ICONS[x.family] || PART_ICONS.other, colour(x.family), x.title))}</div>` : ''}
    ${sorts.length > 1 ? html`<div class="links"><label class="field-inline">${t('sort.by')} <select>${sorts.map((s) => html`<option value="${s}" ${s === now.sort ? 'selected' : ''}>${t(SORT[s])}</option>`)}</select></label></div>` : ''}
  </div>`;
}

// A list the phone holds whole. list: {types: [{id, label, family}], sorts,
// of(row): its facts}. Gives its bar, and pick(rows): the rows of the
// chosen type in the chosen order (also for a second list under the same bar).
export function typedRows(key, rows, { types, sorts = [], of = (row) => row }) {
  const ids = types.map((x) => x.id);
  const present = typeCounts(rows, of, ids).map((c) => ({ ...types.find((x) => x.id === c.id), count: c.count }));
  const now = chosen(key, sorts);
  const one = present.some((x) => x.id === now.type);
  const pick = (some) => arrange(one ? some.filter((row) => of(row).type === now.type) : some, now.sort, of, ids);
  return { bar: typeBar(key, { types: present, total: rows.length, sorts }), rows: pick(rows), pick };
}

// Keeps a choice made in any bar under root, then tells which list changed.
// Whenever a bar is drawn, its chosen tab is brought into view; as its tabs
// are moved or the window changes size, its edges say where more lies.
export function onTypes(root, changed) {
  const pick = (e) => {
    const bar = e.target.closest('.type-bar');
    const button = e.type === 'click' && e.target.closest('[data-type]');
    if (!bar || (e.type === 'click' && !button)) return;
    choose(bar.dataset.key, button ? { type: button.dataset.type } : { sort: e.target.value });
    changed(bar.dataset.key);
  };
  const rows = () => root.querySelectorAll('[data-tabs]');
  const drawn = new MutationObserver(() => {
    for (const row of rows()) {
      const tab = row.querySelector('[aria-pressed="true"]');
      row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
      cue(row);
    }
  });
  const moved = (e) => e.target.matches && e.target.matches('[data-tabs]') && cue(e.target);
  const resized = () => rows().forEach(cue);
  drawn.observe(root, { childList: true, subtree: true });
  root.addEventListener('click', pick);
  root.addEventListener('change', pick);
  root.addEventListener('scroll', moved, true);
  window.addEventListener('resize', resized);
  return () => {
    drawn.disconnect();
    root.removeEventListener('scroll', moved, true);
    window.removeEventListener('resize', resized);
    root.removeEventListener('click', pick);
    root.removeEventListener('change', pick);
  };
}
