// Saved on this phone: entries made without a connection, waiting to be
// sent. Each can be sent now, answered (when the server asked a question),
// or removed.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { dateShortTime } from '../core/format.js';
import { ApiError, editItem, queueItems, releaseClaims, removeItem, retryItem, sendQueue, write } from '../core/api.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { getState, subscribe } from '../core/state.js';
import { errorMessageId } from '../../../shared/contract/errors.js';

const STATUS = {
  pending: ['saved.waiting', 'muted'],
  sending: ['saved.sending', 'muted'],
  needs_input: ['saved.needs_input', 'warn'],
  failed: ['saved.failed', 'danger'],
};

const REASON_SCHEMA = { reason: { type: 'text', required: true, max: 500 } };

// The details of a waiting entry that can be changed before it is sent:
// plain amounts, dates, numbers and words (not choices of records or lists).
const LABELS = {
  date: 'money.field.date', amount: 'money.field.amount', note: 'money.field.note', ref: 'money.field.ref', covers_up_to: 'money.field.covers_up_to', instalment: 'money.field.instalment',
  net_sales: 'shift.net_sales', books_sales: 'shift.books_sales', cash: 'shift.cash', bkash: 'shift.bkash', card: 'shift.card', handed: 'shift.handed',
  actual_cash: 'shift.actual_cash', pos_expected: 'shift.pos_expected', reason: 'books.reason',
  customer_name: 'order.customer', phone: 'cust.mobile', title: 'books.title', qty: 'books.copies', advance: 'order.advance',
};
const EDITABLE = new Set(['text', 'money', 'int', 'number', 'date']);
// The screen each kind is changed on, from its saved payload.
const SCREENS = {
  'money.save': () => '/money/new',
  'shift.save': (p) => `/daily?date=${p.date}`,
  'books.sales.save': (p) => `/books/sales?date=${p.date}`,
  'books.order.save': () => '/books/order',
  'cafe.count.save': (p) => `/cafe/count?date=${p.date}`,
};
function editable(item) {
  const schema = (ACTIONS[item.action] || {}).schema || {};
  return Object.entries(schema).filter(([key, rule]) => LABELS[key] && EDITABLE.has(rule.type) && key in (item.payload || {})).map(([key, rule]) => ({ key, rule }));
}

function itemView(item) {
  const [statusLabel, tone] = STATUS[item.status];
  const problem = item.status === 'failed' && item.last_error
    ? t(errorMessageId(item.last_error.code), item.last_error.params)
    : '';
  return html`<li class="card">
    <div class="card-head">
      <strong>${item.label || item.action}</strong>
      ${chip(t(statusLabel), tone)}
    </div>
    <p class="muted">${t('saved.made_at', { time: dateShortTime(new Date(item.created_at).toISOString()) })}</p>
    ${item.prompt ? html`<ul class="warnings">${(item.prompt.warnings || []).map((w) => html`<li>${t(w.code, w.params)}</li>`)}</ul>` : ''}
    ${problem ? html`<p class="field-error">${problem}</p>` : ''}
    <div class="card-actions">
      ${item.status === 'needs_input'
        ? html`<button type="button" class="btn btn-primary" data-act="answer" data-id="${item.op_id}">${t('saved.answer')}</button>`
        : html`<button type="button" class="btn" data-act="send" data-id="${item.op_id}">${t('saved.send_now')}</button>`}
      ${item.status !== 'sending' && (SCREENS[item.action] || editable(item).length) ? html`<button type="button" class="btn" data-act="edit" data-id="${item.op_id}">${t('saved.edit')}</button>` : ''}
      ${item.status !== 'sending' ? html`<button type="button" class="btn btn-danger-quiet" data-act="remove" data-id="${item.op_id}">${t('saved.remove')}</button>` : ''}
    </div>
  </li>`;
}

export const savedPage = {
  path: '/saved',
  title: 'nav.saved',
  mount(el) {
    let items = [];
    render(el, html`
      <p class="intro">${t('saved.intro')}</p>
      <div class="list-bar"><button type="button" class="btn btn-primary" data-act="send-all">${t('saved.send_all')}</button></div>
      <div class="saved-notice"></div>
      <ul class="cards"></ul>`);
    const list = el.querySelector('.cards');
    const notice = el.querySelector('.saved-notice');
    const sendAll = el.querySelector('[data-act="send-all"]');

    async function draw() {
      items = await queueItems();
      sendAll.hidden = !items.length;
      render(list, items.length ? items.map(itemView) : html`<li>${emptyState(t('saved.empty'))}</li>`);
    }

    async function send(button) {
      if (!getState().online) {
        render(notice, errorBox(t('saved.offline')));
        return;
      }
      render(notice, '');
      await whileBusy(button, t('saved.sending'), async () => {
        try {
          const report = await sendQueue();
          if (report && report.sent) toast(t('sync.sent', { count: report.sent }));
        } catch (err) {
          render(notice, errorBox(errorText(err), true));
        }
      });
      await draw();
    }

    // Changing a waiting entry before it goes: its own screen, filled in
    // (rulebook 18.4); other kinds (a task's note) in a small dialog.
    function change(item) {
      const screen = SCREENS[item.action];
      if (screen) {
        location.hash = `#${screen(item.payload)}${screen(item.payload).includes('?') ? '&' : '?'}edit=${item.op_id}`;
        return;
      }
      const fields = editable(item);
      const inputmode = { money: 'decimal', int: 'numeric', number: 'decimal' };
      const dialog = formDialog(t('saved.edit_title'), formView({
        values: Object.fromEntries(fields.map(({ key }) => [key, item.payload[key] ?? ''])),
        fields: fields.map(({ key, rule }) => ({ name: key, label: t(LABELS[key]), required: Boolean(rule.required), ...(rule.type === 'date' ? { type: 'date' } : {}), ...(inputmode[rule.type] ? { inputmode: inputmode[rule.type] } : {}) })),
        submit: t('common.save'),
      }));
      bindForm(dialog.querySelector('form.form'), {
        schema: Object.fromEntries(fields.map(({ key, rule }) => [key, rule])),
        busyLabel: t('common.saving'),
        // As the entry's own form sends them: blank is nothing, figures are numbers.
        mapValues: (v) => Object.fromEntries(fields.map(({ key, rule }) => {
          const x = String(v[key] ?? '').trim();
          if (!x) return [key, null];
          return [key, inputmode[rule.type] && !Number.isNaN(Number(x)) ? Number(x) : x];
        })),
        onSubmit: async (v) => {
          if (!await editItem(item.op_id, { ...item.payload, ...v })) throw new ApiError('ALREADY_SENT');
          return { status: 'saved' };
        },
        onSaved: async () => {
          dialog.close();
          toast(t('saved.edited'));
          await draw();
        },
      });
    }

    function answer(item) {
      const dialog = formDialog(t('saved.answer_title'), formView({
        fields: [{ name: 'reason', label: t('saved.reason'), help: t('saved.reason_help'), required: true }],
        submit: t('saved.send_now'),
      }));
      bindForm(dialog.querySelector('form.form'), {
        schema: REASON_SCHEMA,
        busyLabel: t('saved.sending'),
        onSubmit: async ({ reason }) => {
          await retryItem(item.op_id, { ...item.payload, reason });
          return { status: 'saved' };
        },
        onSaved: async () => {
          dialog.close();
          await draw();
        },
      });
    }

    const find = (btn) => items.find((i) => i.op_id === btn.dataset.id);
    const off = on(el, 'click', {
      'send-all': (e, btn) => send(btn),
      send: async (e, btn) => {
        await retryItem(btn.dataset.id);
        await draw();
      },
      answer: (e, btn) => answer(find(btn)),
      edit: (e, btn) => change(find(btn)),
      remove: async (e, btn) => {
        const item = find(btn);
        // With a reason, kept in the activity log (sent later if offline).
        const dialog = formDialog(t('saved.remove_title'), formView({
          fields: [{ name: 'reason', label: t('saved.remove_reason'), type: 'textarea', required: true, help: t('saved.remove_body', { label: item.label || item.action }) }],
          submit: t('saved.remove'),
        }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['saved.removed'].schema,
          busyLabel: t('common.saving'),
          mapValues: (v) => ({ reason: v.reason, label: (item.label || item.action).slice(0, 120), action: item.action, op_id: item.op_id }),
          // The reason is kept first; only then does the entry leave.
          onSubmit: async (v) => {
            const reply = await write('saved.removed', v, { label: t('saved.removed_label') });
            if (reply.status === 'rejected') return reply;
            if (!await removeItem(item.op_id)) throw new ApiError('ALREADY_SENT');
            return reply;
          },
          onSaved: async () => {
            dialog.close();
            toast(t('saved.removed'));
            await draw();
          },
        });
      },
    });
    const unsubscribe = subscribe(() => draw());
    // Back at the list: nothing is being changed any more.
    releaseClaims().then(draw);
    return () => {
      off();
      unsubscribe();
    };
  },
};
