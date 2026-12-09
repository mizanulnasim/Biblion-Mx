// Several expenses at once (rulebook 6.2, bulk entry): a table of small
// expenses, a line each (date, category, amount, the account it was paid
// from, a note), saved with one Save. Each line is its own entry, sent as
// the money screen sends one (the same checks, warnings and approvals); a
// line that is saved leaves the table, one that isn't stays with why. A
// category's usual account is filled in, as on the money screen.

import { html, on, render } from '../ui/html.js';
import { adds, icon } from '../ui/icons.js';
import { errorBox } from '../ui/feedback.js';
import { errorText, savedBack, whileBusy } from '../ui/form.js';
import { headed } from '../ui/tip.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { money, num, today } from '../core/format.js';
import { markDirty } from '../core/router.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { validate } from '../../../shared/lib/validate.js';
import { sendMoney } from './money-fields.js';

const START_LINES = 3;
const FIELDS = ['date', 'category_id', 'amount', 'account_id', 'note'];

export const moneyManyPage = {
  path: '/money/many',
  title: 'many.title',
  perm: 'acc.entry',
  mount(el) {
    let boot = null;
    let lines = [];
    // The account each category is usually paid from, else expenses' usual.
    const usualAccount = (category) => {
      const { usual } = boot.habits;
      const id = (usual[`expense|${category}`] || {}).account_id || (usual.expense || {}).account_id;
      return boot.accounts.some((a) => a.id === id) ? id : '';
    };
    // op: one id for the line's entry, kept through warnings and tries, so it is saved once.
    const blank = () => ({ date: today(), category_id: '', amount: '', account_id: usualAccount(''), note: '', op: crypto.randomUUID(), error: {}, auto: true });
    const typedIn = (l) => Boolean(l.amount || l.category_id || l.note);

    // A line's error ({k, text}) sits under the field it is about; one about
    // the whole line (no field in the table) sits at the line's end.
    const LABELS = { date: 'money.field.date', category_id: 'money.field.category', amount: 'money.field.amount', account_id: 'money.field.from_account', note: 'money.field.note' };
    const looks = (l, k) => (l.error.k === k ? html`aria-invalid="true" style="border-color:var(--danger)"` : '');
    const why = (l, k) => (l.error.k === k ? html`<p class="field-error">${l.error.text}</p>` : '');
    const cell = (l, k, input) => html`<td data-label="${t(LABELS[k])}">${input}${why(l, k)}</td>`;
    const select = (k, l, options) => html`<select class="reason-input" data-k="${k}" aria-label="${t(LABELS[k])}" ${looks(l, k)}>
      <option value="">${t('money.choose')}</option>${options.map((o) => html`<option value="${o.id}" ${o.id === l[k] ? 'selected' : ''}>${o.name}</option>`)}</select>`;
    const input = (k, l, extra) => html`<input class="reason-input" data-k="${k}" value="${l[k]}" aria-label="${t(LABELS[k])}" ${extra} ${looks(l, k)}>`;
    const row = (l, i) => html`<tr data-i="${i}">
      ${cell(l, 'date', input('date', l, html`type="date"`))}
      ${cell(l, 'category_id', select('category_id', l, boot.categories))}
      ${cell(l, 'amount', input('amount', l, html`inputmode="decimal"`))}
      ${cell(l, 'account_id', select('account_id', l, boot.accounts))}
      ${cell(l, 'note', input('note', l, ''))}
      <td class="row-x"><button type="button" class="icon-btn" data-act="remove" aria-label="${t('many.remove')}" title="${t('many.remove')}">${icon('close')}</button>
        ${l.error.text && !LABELS[l.error.k] ? html`<p class="field-error">${l.error.text}</p>` : ''}</td></tr>`;
    const total = () => money(lines.reduce((sum, l) => sum + num(l.amount), 0));

    function draw() {
      const old = el.querySelector('form');
      const dirty = Boolean(old) && lines.some(typedIn);
      render(el, html`<section class="panel">${headed(t('many.heading'), t('many.help'))}
        ${boot.kinds.expense === 'request' ? html`<p class="notice">${t('many.as_request')}</p>` : ''}
        <form class="form" novalidate style="max-width:none">
          <div class="list-body"><table class="table"><thead><tr><th>${t('money.field.date')}</th><th>${t('money.field.category')}</th><th>${t('money.field.amount')}</th>
            <th>${t('money.field.from_account')}</th><th>${t('money.field.note')}</th><th></th></tr></thead>
            <tbody>${lines.map(row)}</tbody></table></div>
          <p><button type="button" class="btn btn-small" data-act="add">${adds(t('many.add_line'), true)}</button>
            <strong data-role="total">${t('items.total', { amount: total() })}</strong></p>
          <div class="form-actions"><button type="submit" class="btn btn-primary">${t('common.save')}</button></div>
        </form></section>`);
      if (dirty) markDirty(el.querySelector('form'), true);
    }

    const fieldError = ([k, e]) => ({ k, text: t(e.code, e.params) });
    const lineOf = (target) => lines[Number(target.closest('tr').dataset.i)];
    el.addEventListener('input', (e) => {
      if (!e.target.dataset.k) return;
      lineOf(e.target)[e.target.dataset.k] = e.target.value;
      markDirty(e.target.form, true);
      el.querySelector('[data-role="total"]').textContent = t('items.total', { amount: total() });
    });
    el.addEventListener('change', (e) => {
      if (e.target.dataset.k === 'account_id') lineOf(e.target).auto = false;
      if (e.target.dataset.k !== 'category_id') return;
      // The category's usual account, unless the person chose one.
      const line = lineOf(e.target);
      if (!line.auto) return;
      line.account_id = usualAccount(line.category_id);
      e.target.closest('tr').querySelector('[data-k="account_id"]').value = line.account_id;
    });

    // Each line typed in, one after the other: a warning about one is
    // answered (or the line left) before the next is sent.
    async function save(button) {
      const todo = lines.filter(typedIn);
      if (!todo.length) {
        toast(t('many.nothing'), 'error');
        return;
      }
      let done = 0;
      let waiting = 0;
      await whileBusy(button, t('common.saving'), async () => {
        for (const l of todo) {
          l.error = {};
          const payload = { kind: 'expense', ...Object.fromEntries(FIELDS.filter((k) => l[k]).map((k) => [k, l[k]])) };
          const [wrong] = Object.entries(validate(ACTIONS['money.save'].schema, payload).fields || {});
          if (wrong) {
            l.error = fieldError(wrong);
            continue;
          }
          try {
            const reply = await sendMoney(payload, l.op);
            if (reply.status === 'saved' || reply.status === 'queued') {
              lines = lines.filter((x) => x !== l);
              done++;
              if (reply.status === 'saved' && reply.data.approval === 'waiting') waiting++;
            } else if (reply.status === 'rejected') {
              const [field] = Object.entries(reply.error.fields || {});
              l.error = field ? fieldError(field) : { text: t(errorMessageId(reply.error.code), reply.error.params) };
            } else l.error = { text: t('many.not_saved') };
          } catch (err) {
            l.error = { text: errorText(err) };
          }
        }
      });
      if (!lines.some(typedIn)) {
        markDirty(el.querySelector('form'), false);
        savedBack(t(waiting ? 'many.saved_waiting' : 'many.saved', { count: done, waiting }), '/money');
        return;
      }
      draw();
      toast(t('many.some_left', { count: done }), done ? 'info' : 'error');
    }

    const off = on(el, 'click', {
      add: () => {
        lines.push(blank());
        draw();
      },
      remove: (e, btn) => {
        lines = lines.filter((x) => x !== lineOf(btn));
        if (!lines.length) lines.push(blank());
        draw();
      },
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      save(e.target.querySelector('[type="submit"]'));
    });

    render(el, html`<div aria-busy="true"></div>`);
    read('money.boot').then(({ data }) => {
      boot = data;
      lines = Array.from({ length: START_LINES }, blank);
      draw();
    }).catch((err) => render(el, errorBox(errorText(err), true)));
    return off;
  },
};
