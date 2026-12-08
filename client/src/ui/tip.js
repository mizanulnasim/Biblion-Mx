// Help behind an (i) (owner's choice, 8 Dec 2026): a small button after a
// label, a heading or at a row's end, and its words in a pale box under
// the thing they explain. The words stay in the page while closed, so a
// field described by them is still read out with them.

import { html } from './html.js';
import { icon } from './icons.js';
import { t } from '../core/i18n.js';

let made = 0;

// [the button, the box of words]: each is placed where it belongs.
export function tips(text, id = `tip-${++made}`) {
  return [
    html`<button type="button" class="tip" aria-expanded="false" aria-controls="${id}" aria-label="${t('tip.about')}">${icon('info')}</button>`,
    html`<p class="tip-text" id="${id}" hidden>${text}</p>`,
  ];
}

// What most rows say (the first, on a tie): said once behind the
// heading's (i), so a row has its own (i) only where it says something else.
export const mostSaid = (texts) => texts.reduce((best, x) => (texts.filter((y) => y === x).length > texts.filter((y) => y === best).length ? x : best), texts[0] || '');

// A box's heading (sub: a part's heading inside a box) with its help behind an (i).
export function headed(title, text, sub) {
  const [about, box] = tips(text);
  return sub ? html`<h3 class="kind-group">${title}${about}</h3>${box}` : html`<h2 class="section-title">${title}${about}</h2>${box}`;
}

// One watch for every (i) in the app. A mouse over it or the keyboard on
// it opens it, and leaving closes it; a tap opens and closes it; a tap
// elsewhere and Escape close it. A tap on it never reaches the row or the
// link it sits in.
export function watchTips(doc) {
  // The one a mouse or the keyboard has just opened: its click keeps it open.
  let fresh = null;
  // Whether the keyboard was used last: only then does the focus open and
  // close (a finger's focus would move the page under the tap).
  let keys = false;
  const set = (b, open) => {
    b.setAttribute('aria-expanded', String(open));
    doc.getElementById(b.getAttribute('aria-controls')).hidden = !open;
  };
  const shut = (keep) => [...doc.querySelectorAll('.tip[aria-expanded="true"]')].filter((b) => b !== keep).map((b) => set(b, false)).length;
  // The (i) a mouse moved over or off, or the keyboard's focus came to or left.
  const tipOf = (e) => ((e.pointerType ? e.pointerType === 'mouse' : keys) && e.target.closest ? e.target.closest('.tip') : null);
  const show = (e) => {
    const b = tipOf(e);
    if (!b) return;
    shut(b);
    set(b, true);
    fresh = b;
  };
  const hide = (e) => {
    const b = tipOf(e);
    if (b && !b.contains(e.relatedTarget)) set(b, false);
  };
  doc.addEventListener('pointerover', show);
  doc.addEventListener('focusin', show);
  doc.addEventListener('pointerout', hide);
  doc.addEventListener('focusout', hide);
  doc.addEventListener('pointerdown', () => {
    keys = false;
  }, true);
  doc.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('.tip') : null;
    shut(b);
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b !== fresh) set(b, b.getAttribute('aria-expanded') !== 'true');
    fresh = null;
  }, true);
  // Escape closes the help first, and only then what is under it.
  doc.addEventListener('keydown', (e) => {
    keys = true;
    if (e.key === 'Escape' && shut()) e.preventDefault();
  }, true);
}
