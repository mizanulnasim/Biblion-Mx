// Where a person is signed in (rulebook 2.4): each device, when it signed
// in and was last used, and signing out the others. Used on My settings
// (one's own) and on Users (owners: anyone's).

import { html, on, render } from './html.js';
import { chip, emptyState, errorBox } from './feedback.js';
import { errorText, whileBusy } from './form.js';
import { toast } from './toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShortTime } from '../core/format.js';

function listView(items, others) {
  if (!items.length) return emptyState(t('signins.none'));
  return html`<ul class="waiting-list">${items.map((s) => html`<li class="check-item">
    <span><strong>${s.device || t('signins.unknown')}</strong>${s.current ? html` ${chip(t('signins.this'), 'ok')}` : ''}</span>
    <span class="muted">${t('signins.when', { since: dateShortTime(s.signed_in), used: dateShortTime(s.last_used) })}</span>
    ${s.current && !others ? '' : html`<div class="check-actions"><button type="button" class="btn btn-small" data-act="end-signin" data-id="${s.id}">${t('signins.end')}</button></div>`}
  </li>`)}</ul>`;
}

// userId: someone else's (owners); without it, one's own. Returns the
// cleanup.
export function mountSessions(slot, userId = '') {
  const load = () => read('sessions.list', userId ? { user_id: userId } : {})
    .then(({ data }) => render(slot, listView(data, Boolean(userId))))
    .catch((err) => render(slot, errorBox(errorText(err), true)));
  const off = on(slot, 'click', {
    'end-signin': (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      try {
        const reply = await write('sessions.end', { id: btn.dataset.id });
        if (reply.status === 'saved') {
          toast(t('signins.ended'));
          load();
        }
      } catch (err) {
        toast(errorText(err), 'error');
      }
    }),
  });
  load();
  return off;
}
