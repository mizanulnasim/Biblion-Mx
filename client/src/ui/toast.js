// Short messages after an action. Errors stay until closed; others fade.
// None outlives its page: moving to another page clears them.

import { html, on, render } from './html.js';
import { t } from '../core/i18n.js';

let region = null;
// A message raised as the app itself moves on ("Saved", then the list) is
// the next page's: only those shown longer than this are cleared.
const JUST_SHOWN_MS = 500;

export function toast(text, tone = 'info') {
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
  render(item, html`<span>${text}</span><button class="icon-btn" data-act="close" aria-label="${t('common.close')}">×</button>`);
  item.shownAt = Date.now();
  region.append(item);
  if (tone !== 'error') setTimeout(() => item.remove(), 5000);
}

export function clearToasts() {
  if (!region) return;
  for (const item of [...region.children]) if (Date.now() - item.shownAt > JUST_SHOWN_MS) item.remove();
}
