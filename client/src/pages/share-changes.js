// Changes of shares: a shareholder proposes one (someone joins, leaves, or
// shares move), a different one confirms it with their password (never the
// one leaving), or it is cancelled with a reason. A leaver's exit completes
// once the shop's cash they hold is at 0. A confirmed change prints as the
// share transfer record and, for a leaver, the settlement statement.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { letterhead, signatures } from '../ui/letterhead.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { getState } from '../core/state.js';
import { onArea } from '../core/live.js';
import { dateShort, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';

const KIND = { join: 'shc.kind.join', leave: 'shc.kind.leave', transfer: 'shc.kind.transfer' };
const HOW = { now: 'shc.how.now', parts: 'shc.how.parts', private: 'shc.how.private' };
const STATE = { proposed: ['shc.state.proposed', 'warn'], confirmed: ['shc.state.confirmed', 'ok'], completed: ['shc.state.completed', 'ok'], cancelled: ['shc.state.cancelled', 'muted'] };
const day = (d) => dateShort(`${d}T06:00:00Z`);
const options = (map) => Object.entries(map).map(([value, label]) => ({ value, label: t(label) }));

function proposeDialog(people, onDone) {
  const values = { kind: 'leave', date: today(), buyout_how: 'now' };
  for (const p of people) values[`p_${p.id}`] = '';
  const dialog = formDialog(t('shc.propose'), formView({
    submit: t('shc.send'),
    values,
    fields: [
      { name: 'kind', label: t('shc.kind'), type: 'select', required: true, options: options(KIND) },
      { name: 'shareholder_id', label: t('shc.who'), type: 'select', placeholder: '—', options: people.map((p) => ({ value: p.id, label: p.name })), help: t('shc.who_help') },
      { name: 'new_name', label: t('shc.new_name'), help: t('shc.new_name_help') },
      { name: 'date', label: t('shc.date'), type: 'date', required: true },
      ...people.map((p) => ({ name: `p_${p.id}`, label: t('sh.percent', { name: p.name }), inputmode: 'decimal' })),
      { name: 'p_new', label: t('shc.new_percent'), inputmode: 'decimal' },
      { name: 'buyout_how', label: t('shc.how'), type: 'select', options: options(HOW), help: t('shc.how_help') },
      { name: 'buyout_amount', label: t('shc.amount'), inputmode: 'decimal' },
      { name: 'buyer_note', label: t('shc.buyer_note'), type: 'textarea', help: t('shc.buyer_note_help') },
      { name: 'note', label: t('pay.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['shares.change.propose'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      kind: v.kind, shareholder_id: v.kind === 'join' ? null : v.shareholder_id || null, new_name: v.kind === 'join' ? v.new_name : null, date: v.date,
      shares: [...people.filter((p) => v[`p_${p.id}`]).map((p) => ({ shareholder_id: p.id, percent: v[`p_${p.id}`] })), ...(v.kind === 'join' && v.p_new ? [{ shareholder_id: 'new', percent: v.p_new }] : [])],
      buyout_how: v.kind === 'leave' ? v.buyout_how : null, buyout_amount: v.kind === 'leave' && v.buyout_amount ? v.buyout_amount : null, buyer_note: v.buyer_note || null, note: v.note || null,
    }),
    onSubmit: (v) => write('shares.change.propose', v),
    onSaved: () => {
      dialog.close();
      toast(t('shc.sent'));
      onDone();
    },
  });
}

function cancelDialog(id, onDone) {
  const dialog = formDialog(t('shc.cancel'), formView({ submit: t('shc.cancel'), fields: [{ name: 'reason', label: t('shc.cancel_reason'), type: 'textarea', required: true }] }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['shares.change.cancel'].schema,
    mapValues: (v) => ({ id, reason: v.reason }),
    onSubmit: (v) => write('shares.change.cancel', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

// The share transfer record and, for a leaver, the settlement statement.
function documents(c) {
  const s = c.settlement;
  return html`<article class="doc">${letterhead()}
    <h2 class="doc-title">${t('shc.record')}</h2>
    <p>${t('shc.record_text', { kind: t(KIND[c.kind]), name: c.name, date: day(c.date) })}</p>
    <dl class="slip">${c.shares.map((x) => html`<dt>${x.name}</dt><dd>${x.percent}%</dd>`)}</dl>
    <p class="muted">${t('shc.proposed_confirmed', { by: c.proposed_by, confirmed: c.confirmed_by })}</p>
    ${s ? html`<h2 class="doc-title">${t('shc.settlement')}</h2><p class="muted">${t('shc.as_of', { date: day(s.as_of) })}</p>
      <dl class="slip"><dt>${t('sh.owed_to_them')}</dt><dd>${money(s.owed_to_them)}</dd><dt>${t('sh.owes_business')}</dt><dd>${money(s.owes_business)}</dd>
        <dt>${t('shc.buyout')}</dt><dd>${c.buyout_how === 'private' ? t(HOW.private) : money(s.buyout)}</dd>
        <dt class="slip-total">${t('sh.settle')}</dt><dd class="slip-total">${money(s.settle + s.buyout)}</dd></dl>` : ''}
    ${signatures([c.kind === 'leave' ? 'shc.sign_leaver' : 'shc.sign_shareholder', 'shc.sign_confirmed'].map((x) => t(x)))}
  </article>`;
}

function changeView(c, me) {
  const actions = c.status === 'proposed' ? html`
      ${c.proposed_by_id !== me ? html`<button type="button" class="btn btn-small btn-primary" data-act="confirm" data-id="${c.id}">${t('shc.confirm')}</button>` : ''}
      <button type="button" class="btn btn-small" data-act="cancel" data-id="${c.id}">${t('shc.cancel')}</button>`
    : c.status === 'confirmed' && c.kind === 'leave' ? html`<button type="button" class="btn btn-small" data-act="complete" data-id="${c.id}">${t('shc.complete')}</button>` : '';
  return html`<li class="check-item"><span><strong>${t(KIND[c.kind])} · ${c.name}</strong> ${chip(t(STATE[c.status][0]), STATE[c.status][1])}
    <br><span class="muted">${t('shc.line', { date: day(c.date), by: c.proposed_by })}${c.cancel_reason ? ` · ${c.cancel_reason}` : ''}</span></span>
    <span class="check-actions">${actions}${c.status === 'confirmed' || c.status === 'completed' ? html`<button type="button" class="btn btn-small" data-act="docs" data-id="${c.id}">${t('shc.documents')}</button>` : ''}</span></li>`;
}

export const shareChangesPage = {
  path: '/shareholders/changes',
  title: 'shc.title',
  perm: 'acc.shareholders',
  mount(el) {
    let items = [];
    let people = [];
    const load = async () => {
      try {
        const [changes, holders] = await Promise.all([read('shares.changes'), read('shareholders.view')]);
        items = changes.data.items;
        people = holders.data.shareholders.filter((p) => p.status === 'active');
        render(el, html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('shc.title')}</h2>
          ${getState().meta.user.level === 3 ? html`<button type="button" class="btn" data-act="propose">${t('shc.propose')}</button>` : ''}</div>
          <p class="help">${t('shc.help')}</p>
          ${items.length ? html`<ul class="waiting-list">${items.map((c) => changeView(c, getState().meta.user.id))}</ul>` : emptyState(t('shc.none'))}</section>
          <div data-slot="docs"></div>`);
      } catch (err) {
        render(el, errorBox(errorText(err)));
      }
    };
    const act = (action) => (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      const reply = await write(action, { id: btn.dataset.id });
      if (reply.status === 'saved') load();
      else if (reply.status === 'rejected') toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
    });
    load();
    const off = on(el, 'click', {
      propose: () => proposeDialog(people, load),
      confirm: act('shares.change.confirm'),
      complete: act('shares.change.complete'),
      cancel: (e, btn) => cancelDialog(btn.dataset.id, load),
      docs: (e, btn) => {
        render(el.querySelector('[data-slot="docs"]'), html`<div class="list-bar no-print"><button type="button" class="btn btn-primary" data-act="print">${t('pay.print')}</button></div>${documents(items.find((c) => c.id === btn.dataset.id))}`);
      },
      print: () => window.print(),
    });
    const offArea = onArea('money', load);
    return () => {
      off();
      offArea();
    };
  },
};
