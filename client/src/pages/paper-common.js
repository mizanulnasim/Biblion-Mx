// A library paper as it is shown on Documents and on "Save a paper": its
// small picture (or, with none, a file icon in the colour of its type of
// document over the kind of file) and the line of facts under its title.

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateDoc } from '../core/format.js';
import { INTAKE_KINDS } from '../../../shared/intake/kinds.js';
import { icon } from '../ui/icons.js';

export const kindLabel = (k) => t((INTAKE_KINDS[k] || INTAKE_KINDS.other).label);

export const groupOf = (f) => (INTAKE_KINDS[f.kind] || INTAKE_KINDS.other).group;
// The colour of each type of document.
export const GROUP_FAMILY = { money: 'money', shop: 'stock', customers: 'events', staff: 'staff', legal: 'indigo', other: 'other' };

// f: {thumb, mime, kind}. marked: the row already starts with its type's
// icon, so a file with no picture shows only what kind of file it is.
export function picture(f, marked) {
  if (f.thumb) return html`<img class="doc-thumb" src="${f.thumb}" alt="" loading="lazy">`;
  const kind = f.mime === 'application/pdf' ? 'PDF' : f.mime.startsWith('image/') ? 'IMG' : 'TXT';
  const look = 'color:var(--text-muted);font-size:var(--fs-xs);font-weight:600';
  // Under the row's icon, the kind of file as a small line.
  if (marked) return html`<span aria-hidden="true" style="display:block;${look}">${kind}</span>`;
  return html`<span class="doc-thumb" aria-hidden="true" style="align-content:center;gap:2px;border:0;${look}">${icon('log', `position:static;color:var(--type-${GROUP_FAMILY[groupOf(f)]})`)}${kind}</span>`;
}

// What was read from a paper, each fact saying what it is. expiry: whether
// the day it runs out is said here (Documents shows it as a chip instead).
// The kind is said unless it is the plain "Anything else" or one the app
// makes itself (a salary receipt), which has no kind of its own to say.
export function paperFacts(f, expiry) {
  const out = f.to_sort ? [t('paper.to_sort')] : f.kind === 'other' || !INTAKE_KINDS[f.kind] ? [] : [kindLabel(f.kind)];
  if (f.to_sort && f.guess) out.push(t('paper.looks_like', { kind: kindLabel(f.guess) }));
  if (f.doc_no) out.push(t('docs.number', { number: f.doc_no }));
  if (f.party) out.push(t('paper.from', { party: f.party }));
  if (f.period_from && f.expires_on) out.push(t('paper.period', { from: dateDoc(f.period_from), to: dateDoc(f.expires_on) }));
  else if (f.expires_on && expiry) out.push(t('docs.expires', { date: dateDoc(f.expires_on) }));
  if (f.reply_by) out.push(t('paper.reply_by', { date: dateDoc(f.reply_by) }));
  if (f.original_at) out.push(t('paper.original', { place: f.original_at }));
  if (f.earlier.length) out.push(t('paper.earlier_count', { count: f.earlier.length }));
  return out;
}
