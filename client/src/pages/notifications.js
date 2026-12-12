// Notifications: the last 12 months, newest first, grouped by day. Search
// by any word, or show only unread; a button for each part of the app
// shows only its own, and "Sort by" puts unread or urgent ones first, or
// groups them by part (ui/types.js: the server filters and orders, as it
// sends a page at a time). "Load more" brings older ones; "Mark all read"
// clears the bell; each can be marked read or dismissed with the icons at
// its end (owner's choice, 8 Dec 2026).

import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText, tapWrite } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { setState } from '../core/state.js';
import { dateShort } from '../core/format.js';
import { AREA_FAMILY, AREA_ICON, notificationItem } from './notify-common.js';
import { choose, chosen, onTypes, typeBar } from '../ui/types.js';
import { icon } from '../ui/icons.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';

const AREA_LABEL = { accounts: 'ntf.area.accounts', books: 'ntf.area.books', cafe: 'ntf.area.cafe', hr: 'ntf.area.hr', events: 'ntf.area.events', tasks: 'ntf.area.tasks', core: 'ntf.area.core' };
const SEARCH_WAIT_MS = 300;

// The day a notification came, in Bangladesh.
const dayOf = (at) => new Date(Date.parse(at) + 6 * 3600000).toISOString().slice(0, 10);

// A row's action as an icon at its end, named for screen readers and on hover.
const rowButton = (act, id, label, glyph) => html`<button type="button" class="icon-btn" data-act="${act}" data-id="${id}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`;

// byDay: under a heading for each day (only newest first runs day by day).
function listView(items, byDay) {
  if (!items.length) return emptyState(t('ntf.none'));
  const days = [];
  for (const n of items) {
    const day = byDay ? dayOf(n.at) : '';
    if (!days.length || days[days.length - 1].day !== day) days.push({ day, items: [] });
    days[days.length - 1].items.push(n);
  }
  return days.map((d) => html`${d.day ? html`<h2 class="subhead">${dateShort(`${d.day}T06:00:00Z`)}</h2>` : ''}
    <ul class="notify-list">${d.items.map((n) => notificationItem(n, html`
      ${n.read ? '' : rowButton('read', n.id, t('ntf.mark_read'), 'check')}${rowButton('dismiss', n.id, t('msg.dismiss'), 'close')}`, d.day))}</ul>`);
}

export const notificationsPage = {
  path: '/notifications',
  title: 'nav.notifications',
  mount(el) {
    const KEY = 'notifications';
    const filters = { unread: false, q: '' };
    let items = [];
    let more = false;
    let asked = 0;
    render(el, html`<div class="list-bar">
        <label class="search"><input type="search" class="ntf-search" aria-label="${t('ntf.search')}" placeholder="${t('ntf.search')}" autocomplete="off"></label>
        <label class="filter field-check"><input type="checkbox" class="ntf-unread"> ${t('ntf.unread_only')}</label>
        <button type="button" class="btn" data-act="all">${t('ntf.mark_all')}</button>
      </div>
      <div class="ntf-types"></div>
      <div class="ntf-body" aria-busy="true"></div>
      <div class="form-actions ntf-more" hidden><button type="button" class="btn" data-act="more">${t('ntf.more')}</button></div>`);
    const bar = el.querySelector('.ntf-types');
    const body = el.querySelector('.ntf-body');
    const moreBar = el.querySelector('.ntf-more');

    // Only the newest request may draw.
    async function load(append = false) {
      const mine = ++asked;
      const now = chosen(KEY, LIST_SORTS.notifications);
      try {
        const { data } = await read('notify.list', { ...filters, area: now.type || null, sort: now.sort, offset: append ? items.length : 0 });
        if (mine !== asked) return;
        // The part chosen last time has nothing now: every part is shown.
        if (now.type && !data.types.some((x) => x.id === now.type)) {
          choose(KEY, { type: '' });
          load();
          return;
        }
        items = append ? [...items, ...data.items] : data.items;
        more = data.more;
        render(bar, typeBar(KEY, { types: data.types.map((x) => ({ ...x, label: t(AREA_LABEL[x.id]), family: AREA_FAMILY[x.id], icon: AREA_ICON[x.id] })), total: data.all, sorts: LIST_SORTS.notifications }));
        render(body, listView(items, now.sort === 'newest'));
        body.removeAttribute('aria-busy');
        moreBar.hidden = !more;
      } catch (err) {
        render(body, errorBox(errorText(err), true));
      }
    }
    const refreshCount = () => read('notify.count').then((r) => setState({ unread: r.data.unread })).catch(() => {});
    const act = (btn, id) => tapWrite(btn, () => write(btn.dataset.act === 'dismiss' ? 'notify.dismiss' : 'notify.read', { id }), async () => {
      await load();
      refreshCount();
    }, id ? '…' : undefined);

    let timer = null;
    const onInput = (e) => {
      if (e.target.matches('.ntf-search')) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          filters.q = e.target.value.trim();
          load();
        }, SEARCH_WAIT_MS);
      }
    };
    const onChange = (e) => {
      if (!e.target.matches('.ntf-unread')) return;
      filters.unread = e.target.checked;
      load();
    };
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    const offClick = on(el, 'click', {
      seen: (e, a) => write('notify.read', { id: a.dataset.id }).then(refreshCount).catch(() => {}),
      read: (e, btn) => act(btn, btn.dataset.id),
      dismiss: (e, btn) => act(btn, btn.dataset.id),
      all: (e, btn) => act(btn, null),
      more: () => load(true),
    });
    const offArea = onArea('core', () => load());
    const offTypes = onTypes(bar, () => load());
    load();
    return () => {
      clearTimeout(timer);
      el.removeEventListener('input', onInput);
      el.removeEventListener('change', onChange);
      offClick();
      offArea();
      offTypes();
    };
  },
};
