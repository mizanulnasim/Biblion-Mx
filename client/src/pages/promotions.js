// Promotional emails: an event, an offer, an announcement, to a list of
// customers (everyone, members, loyalty, an event's or a kind of event's
// participants, customers with special orders, or picked by hand), with a
// live count of who gets it. A manager writes and sends it for approval; a
// shareholder may change the words, then approves (their own goes out at
// once). Its page shows how far sending has got.

import { keepInAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { adds, icon } from '../ui/icons.js';
import { chip, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const STATUS = {
  draft: ['prm.status.draft', 'muted'], waiting: ['prm.status.waiting', 'warn'], sending: ['prm.status.sending', 'warn'],
  sent: ['prm.status.sent', 'ok'], cancelled: ['prm.status.cancelled', 'muted'],
};
const AUDIENCE = {
  all: 'prm.to.all', members: 'prm.to.members', members_ending: 'prm.to.members_ending', members_expired: 'prm.to.members_expired',
  loyalty: 'prm.to.loyalty', event: 'prm.to.event', event_type: 'prm.to.event_type', orders: 'prm.to.orders', picked: 'prm.to.picked',
};
const TABS = { open: 'prm.tab.open', done: 'prm.tab.done' };

// The events and kinds of event to choose from.
async function choices() {
  const [up, past, types] = await Promise.all([
    read('shop_events.list', { when: 'upcoming', limit: 100 }), read('shop_events.list', { when: 'earlier', limit: 100 }),
    can('events.manage') ? read('event_types.list') : Promise.resolve({ data: { items: [] } }),
  ]);
  const events = [...up.data.items, ...past.data.items].filter((e) => e.status !== 'cancelled');
  return { events, upcoming: up.data.items.filter((e) => e.status === 'published'), types: types.data.items };
}

function edit(p, onSaved) {
  const dialog = formDialog(p ? p.subject : t('prm.add'), html`<div class="prm-form" aria-busy="true"></div>`);
  // A shareholder deciding changes the words only.
  const wordsOnly = Boolean(p && p.status === 'waiting');
  const picked = p && p.picked ? [...p.picked] : [];
  choices().then(({ events, upcoming, types }) => {
    const label = (e) => `${e.title} · ${dateShort(e.date)}`;
    render(dialog.querySelector('.prm-form'), formView({
      submit: t('common.save'),
      values: p ? { ...p, audience: p.audience.kind, event_id: p.audience.event_id, type_id: p.audience.type_id, link_event_id: p.event_id } : { audience: 'all', lang: 'en' },
      fields: [
        { name: 'subject', label: t('prm.subject'), required: true },
        { name: 'body', label: t('prm.body'), type: 'textarea', required: true, help: t('prm.body_help') },
        { name: 'lang', label: t('prm.lang'), type: 'select', required: true, options: [{ value: 'en', label: 'English' }, { value: 'bn', label: 'বাংলা' }], help: t('prm.lang_help') },
        { name: 'link_event_id', label: t('prm.link_event'), type: 'select', placeholder: t('prm.no_event'), options: upcoming.map((e) => ({ value: e.id, label: label(e) })), help: t('prm.link_event_help') },
        ...(wordsOnly ? [] : [
          { name: 'audience', label: t('prm.audience'), type: 'select', required: true, options: Object.keys(AUDIENCE).filter((k) => k !== 'event_type' || types.length).map((k) => ({ value: k, label: t(AUDIENCE[k]) })) },
          { name: 'event_id', label: t('prm.which_event'), type: 'select', placeholder: t('prm.choose'), options: events.map((e) => ({ value: e.id, label: label(e) })) },
          { name: 'type_id', label: t('prm.which_type'), type: 'select', placeholder: t('prm.choose'), options: types.map((x) => ({ value: x.id, label: x.name })) },
        ]),
      ],
      extra: wordsOnly ? '' : html`<div class="field prm-picker"><label for="prm-find">${t('prm.pick')}</label>
        <input id="prm-find" type="search" autocomplete="off" placeholder="${t('cust.search')}"><ul class="moves prm-found"></ul>
        <ul class="moves prm-picked"></ul><p class="field-error" id="f-picked-err"></p></div><p class="help prm-count" aria-live="polite"></p>`,
    }));
    dialog.querySelector('.prm-form').removeAttribute('aria-busy');
    const form = dialog.querySelector('form.form');
    const audienceOf = () => ({
      audience: form.elements.audience.value, event_id: form.elements.event_id.value || null, type_id: form.elements.type_id.value || null,
      picked: picked.map((c) => ({ id: c.id })),
    });
    let counting = 0;
    const refresh = async () => {
      if (wordsOnly) return;
      const kind = form.elements.audience.value;
      form.elements.event_id.closest('.field').hidden = kind !== 'event';
      form.elements.type_id.closest('.field').hidden = kind !== 'event_type';
      form.querySelector('.prm-picker').hidden = kind !== 'picked';
      render(form.querySelector('.prm-picked'), html`${picked.map((c, i) => html`<li><span><strong>${c.name}</strong> <span class="muted">${c.email ? `${t('cust.email')}: ${c.email}` : t('prm.no_email')}</span></span>
        <button type="button" class="icon-btn" data-act="unpick" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button></li>`)}`);
      const a = audienceOf();
      const mine = ++counting;
      const slot = form.querySelector('.prm-count');
      if ((kind === 'event' && !a.event_id) || (kind === 'event_type' && !a.type_id) || (kind === 'picked' && !picked.length)) return render(slot, '');
      try {
        const { data } = await read('promotions.count', a);
        if (mine === counting) render(slot, t('prm.count', { count: data.count }));
      } catch (err) {
        render(slot, errorText(err));
      }
      return null;
    };
    let finding = 0;
    let found = [];
    const find = async (q) => {
      const mine = ++finding;
      const items = q.trim().length < 2 ? [] : (await read('customers.list', { tab: 'all', q, limit: 25 })).data.items;
      if (mine !== finding) return;
      found = items;
      render(form.querySelector('.prm-found'), html`${items.filter((c) => !picked.some((x) => x.id === c.id)).map((c) => html`<li><span><strong>${c.name}</strong>
        <span class="pairs muted"><span>${t('cust.mobile')}: ${c.mobile}</span><span>${c.email ? `${t('cust.email')}: ${c.email}` : t('prm.no_email')}</span></span></span><button type="button" class="btn btn-small" data-act="pick" data-id="${c.id}">${t('prm.add_one')}</button></li>`)}`);
    };
    if (!wordsOnly) {
      form.addEventListener('change', (e) => {
        if (['audience', 'event_id', 'type_id'].includes(e.target.name)) refresh();
      });
      // Asked once typing pauses, not on every key.
      let typing = 0;
      form.querySelector('#prm-find').addEventListener('input', (e) => {
        clearTimeout(typing);
        typing = setTimeout(() => find(e.target.value).catch((err) => toast(errorText(err), 'error')), 300);
      });
      form.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act="pick"], [data-act="unpick"]');
        if (!btn) return;
        if (btn.dataset.act === 'pick') picked.push(found.find((c) => c.id === btn.dataset.id));
        else picked.splice(Number(btn.dataset.i), 1);
        find(form.querySelector('#prm-find').value);
        refresh();
      });
      refresh();
    }
    bindForm(form, {
      schema: ACTIONS['promotions.save'].schema, busyLabel: t('common.saving'),
      mapValues: (v) => ({
        id: p ? p.id : null, version: p ? p.version : null, subject: v.subject, body: v.body, lang: v.lang, link_event_id: v.link_event_id || null,
        ...(wordsOnly ? { audience: p.audience.kind } : audienceOf()),
      }),
      onSubmit: (v) => write('promotions.save', v),
      onSaved: (reply) => {
        dialog.close();
        toast(t('setup.saved'));
        onSaved(reply.record_id);
      },
    });
  }).catch((err) => render(dialog.querySelector('.prm-form'), errorBox(errorText(err))));
}

export const promotionsPage = {
  path: '/promotions',
  title: 'nav.promotions',
  perm: 'customers.view',
  mount(el, { query }) {
    let tab = TABS[query.tab] ? query.tab : 'open';
    let list = null;
    const bar = () => html`<nav class="tabs">${Object.keys(TABS).map((k) => html`<button type="button" class="tab-link ${k === tab ? 'is-current' : ''}" data-tab="${k}" aria-pressed="${k === tab}">${t(TABS[k])}</button>`)}</nav>`;
    render(el, html`<p class="help">${t('prm.intro')}</p><div class="tab-slot">${bar()}</div><div class="body-slot"></div>`);
    const go = (id) => {
      location.hash = `#/promotion?id=${id}`;
    };
    const mount = () => {
      if (list) list.destroy();
      list = mountList(el.querySelector('.body-slot'), {
        key: `promotions-${tab}`, action: 'promotions.list', area: 'core', fixed: { state: tab }, searchLabel: t('prm.search'),
        empty: t(tab === 'open' ? 'prm.none_open' : 'prm.none_done'), emptySearch: t('list.no_match'),
        tools: can('customers.manage') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t('prm.add'))}</button>` : '',
        columns: [
          { label: t('prm.subject'), cell: (p) => html`<strong>${p.subject}</strong><span class="pairs muted"><span>${t('prm.number', { number: p.number })}</span><span>${t('prm.to_line', { who: t(AUDIENCE[p.audience.kind]) })}</span></span>` },
          { label: t('prm.by'), cell: (p) => html`${p.created_by}<br><span class="muted">${t('prm.written_on', { date: dateShort(p.created_at.slice(0, 10)) })}</span>` },
          { label: t('money.field.state'), cell: (p) => html`${chip(t(STATUS[p.status][0]), STATUS[p.status][1])}${p.total ? html`<br><span class="muted">${t('prm.progress', { sent: p.sent, total: p.total })}</span>` : ''}` },
        ],
        onRow: (p) => go(p.id),
        onTool: () => edit(null, go),
      });
    };
    mount();
    const onTab = (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      tab = btn.dataset.tab;
      keepInAddress('tab', tab);
      render(el.querySelector('.tab-slot'), bar());
      mount();
    };
    el.querySelector('.tab-slot').addEventListener('click', onTab);
    return () => {
      el.querySelector('.tab-slot').removeEventListener('click', onTab);
      if (list) list.destroy();
    };
  },
};

function view(p) {
  const who = p.audience.kind === 'picked' ? html`: ${p.picked.map((c) => c.name).join(', ')}` : p.audience_name ? `: ${p.audience_name}` : '';
  const manage = can('customers.manage');
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${p.subject}</h2>${chip(t(STATUS[p.status][0]), STATUS[p.status][1])}</div>
    <p class="pairs muted"><span>${t('prm.number', { number: p.number })}</span><span>${t('prm.written_by', { name: p.created_by })}</span><span>${t('prm.written_on', { date: dateShort(p.created_at.slice(0, 10)) })}</span>${p.approved_by ? html`<span>${t('prm.approved_by', { name: p.approved_by })}</span>` : ''}</p>
    ${p.sent_back_reason ? html`<p class="notice">${t('prm.sent_back', { reason: p.sent_back_reason })}</p>` : ''}
    ${p.cancel_reason ? html`<p class="notice">${t('prm.stopped', { reason: p.cancel_reason })}</p>` : ''}
    <p><strong>${t('prm.audience')}:</strong> ${t(AUDIENCE[p.audience.kind])}${who}</p>
    <p>${p.status === 'draft' || p.status === 'waiting' ? t('prm.count', { count: p.count }) : t('prm.progress', { sent: p.sent, total: p.total })}
      ${p.status === 'sending' ? html`<br><span class="help">${t('prm.sending_help')}</span>` : ''}</p>
    <div class="prm-preview">${p.body}</div>
    ${p.event_title ? html`<p class="muted">${t('prm.promotes', { title: p.event_title })}</p>` : ''}
    <div class="form-actions">
      ${p.can_edit ? html`<button type="button" class="btn" data-act="edit">${t('common.edit')}</button>` : ''}
      ${p.status === 'draft' && manage ? html`<button type="button" class="btn btn-primary" data-act="submit">${t(can('acc.approve') ? 'prm.send_now' : 'prm.send_for_approval')}</button>` : ''}
      ${p.can_decide ? html`<button type="button" class="btn btn-primary" data-act="approve">${t('prm.approve')}</button>
        <button type="button" class="btn" data-act="send-back">${t('prm.send_back')}</button>` : ''}
      ${['draft', 'waiting', 'sending'].includes(p.status) && manage ? html`<button type="button" class="btn btn-danger-quiet" data-act="stop">${t(p.status === 'sending' ? 'prm.stop' : 'prm.drop')}</button>` : ''}
    </div></section>`;
}

// The page's own address, for the links in the emails.
const site = () => location.href;

export const promotionPage = {
  path: '/promotion',
  title: 'nav.promotion',
  perm: 'customers.view',
  mount(el, { query }) {
    let p = null;
    async function load() {
      try {
        p = (await read('promotions.get', { id: query.id })).data;
        render(el, view(p));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const done = () => {
      toast(t('setup.saved'));
      return load();
    };
    const reasonStep = (title, action, extra) => {
      const dialog = formDialog(title, formView({ submit: title, fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }] }));
      bindForm(dialog.querySelector('form.form'), {
        schema: ACTIONS[action].schema, busyLabel: t('common.saving'),
        mapValues: (v) => ({ id: p.id, reason: v.reason, ...extra }),
        onSubmit: (v) => write(action, v),
        onSaved: () => {
          dialog.close();
          load();
        },
      });
    };
    const off = on(el, 'click', {
      edit: () => edit(p, load),
      submit: (e, btn) => tapWrite(btn, () => write('promotions.submit', { id: p.id, site: site() }), done),
      approve: (e, btn) => tapWrite(btn, () => write('promotions.decide', { id: p.id, decision: 'approve', site: site() }), done),
      'send-back': () => reasonStep(t('prm.send_back'), 'promotions.decide', { decision: 'send_back' }),
      stop: () => reasonStep(t(p.status === 'sending' ? 'prm.stop' : 'prm.drop'), 'promotions.cancel', {}),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return off;
  },
};
