// Short messages after an action. Errors stay until closed; others fade.
// None outlives its page: moving to another page clears them, except one
// raised for the next page ("Saved", then the list it returns to).

import { html, on, render } from './html.js';
import { icon } from './icons.js';
import { t } from '../core/i18n.js';

let region = null;

// next: the app is moving to another page, and the message is that page's.
export function toast(text, tone = 'info', { next = false } = {}) {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toasts';
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
    on(region, 'click', { close: (e, el) => el.closest('.toast').remove() });
  }
  const item = document.createElement('div');
  item.className = `toast toast-${tone}`;
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  render(item, html`<span>${text}</span><button class="icon-btn" data-act="close" aria-label="${t('common.close')}">${icon('close')}</button>`);
  item.forNext = next;
  region.append(item);
  if (tone !== 'error') setTimeout(() => item.remove(), 5000);
}

export function clearToasts() {
  if (!region) return;
  for (const item of [...region.children]) {
    if (item.forNext) item.forNext = false;
    else item.remove();
  }
}
