// Above a list that mixes kinds of things (owner's choice, 8 Dec 2026):
// a button for each type present with its count, "All" first, and "Sort
// by". Each row carries its type's colour on its left edge. What a person
// last chose is kept per list on this device. A list the server pages asks
// it for the type and the order (ui/list.js); one the phone holds whole is
// filtered and ordered here, by the same rules (shared/lists/order.js).

import { html } from './html.js';
import { t } from '../core/i18n.js';
import { device, getState } from '../core/state.js';
import { FAMILIES, arrange, typeCounts } from '../../../shared/lists/order.js';

const SORT = {
  urgent: 'sort.urgent', newest: 'sort.newest', waiting: 'sort.waiting', type: 'sort.type', largest: 'sort.largest',
  smallest: 'sort.smallest', person: 'sort.person', due: 'sort.due', unread: 'sort.unread', name: 'sort.name',
};
const FAMILY = { money: 'types.money', buying: 'types.buying', staff: 'types.staff', events: 'types.events', tasks: 'types.tasks', stock: 'types.stock' };

// A colour's name: a family's own, or one of the further colours for types
// that belong to no family, so that a list's types can be told apart.
const COLOURS = new Set([...FAMILIES, 'indigo', 'olive', 'sky', 'other']);
const colour = (family, none) => (COLOURS.has(family) ? `var(--type-${family})` : none);
// A row's style: a thin strip of its family's colour down its left edge,
// and the row moved clear of it; plain: a row with room of its own (a
// table's row outside a box).
export const edge = (family, plain = false) => `box-shadow:inset 4px 0 ${colour(family, 'transparent')}${plain ? '' : ';padding-left:var(--space-3)'}`;
// A type's button: a pill outlined in its own colour. The chosen one is
// filled with the accent; "All", not chosen, is as writing.
const PILL = 'border:2px solid;border-radius:999px;color:';
const CHOSEN = 'var(--on-fill);background:var(--accent-text);border-color:var(--accent-text)';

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

// types: those present, [{id, label, family, count}] (a count not known is
// left out); total: how many rows in all.
export function typeBar(key, { types, total, sorts = [] }) {
  const now = chosen(key, sorts);
  const on = types.some((x) => x.id === now.type) ? now.type : '';
  const button = (id, label, family) => html`<button type="button" class="btn btn-small" data-type="${id}" aria-pressed="${id === on}" style="${PILL}${id === on ? CHOSEN : id ? colour(family, 'var(--text-muted)') : 'var(--text)'}">${label}</button>`;
  if (types.length < 2 && sorts.length < 2) return '';
  return html`<div class="type-bar" data-key="${key}">
    ${types.length > 1 ? html`<div class="links">${button('', t('types.all', { count: total }))}${types.map((x) => button(x.id, x.count === null ? x.label : t('types.one', { name: x.label, count: x.count }), x.family))}</div>` : ''}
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
export function onTypes(root, changed) {
  const pick = (e) => {
    const bar = e.target.closest('.type-bar');
    const button = e.type === 'click' && e.target.closest('[data-type]');
    if (!bar || (e.type === 'click' && !button)) return;
    choose(bar.dataset.key, button ? { type: button.dataset.type } : { sort: e.target.value });
    changed(bar.dataset.key);
  };
  root.addEventListener('click', pick);
  root.addEventListener('change', pick);
  return () => {
    root.removeEventListener('click', pick);
    root.removeEventListener('change', pick);
  };
}
