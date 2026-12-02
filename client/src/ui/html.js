// Escape-by-default HTML. Every value placed in an html`` template is escaped
// unless it is itself the result of html``. There is no way to insert a raw
// string, so text from the server can never become markup.

import { t } from '../core/i18n.js';

class SafeHtml {
  constructor(text) {
    this.text = text;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

function piece(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.text;
  if (Array.isArray(value)) return value.map(piece).join('');
  return String(value).replace(/[&<>"'`]/g, (c) => ESCAPES[c]);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += piece(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

// A row of actions shows its main two; with more than three, the rest fold
// under "More", which opens them on the line below.
const SHOWN = 2;
function foldActions(root) {
  for (const box of root.querySelectorAll('.check-actions, .card-actions')) {
    const buttons = [...box.children].filter((x) => x.classList.contains('btn'));
    if (buttons.length <= SHOWN + 1) continue;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'btn btn-small more-btn';
    more.setAttribute('aria-expanded', 'false');
    more.textContent = t('common.more');
    const rest = document.createElement('span');
    rest.className = 'more-menu';
    rest.hidden = true;
    rest.append(...buttons.slice(SHOWN));
    more.addEventListener('click', () => {
      rest.hidden = !rest.hidden;
      more.setAttribute('aria-expanded', String(!rest.hidden));
    });
    box.append(more, rest);
  }
}

export function render(element, content) {
  element.innerHTML = piece(content);
  foldActions(element);
}

// Calls handlers[name] for clicks (or other events) on elements with data-act="name".
export function on(root, type, handlers) {
  const listener = (event) => {
    const target = event.target.closest('[data-act]');
    if (target && root.contains(target) && handlers[target.dataset.act]) handlers[target.dataset.act](event, target);
  };
  root.addEventListener(type, listener);
  return () => root.removeEventListener(type, listener);
}
