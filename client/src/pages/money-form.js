// The one money screen (its shared parts are in money-fields.js). "What is
// this?" picks the kind and the form changes to fit. Before saving, it says whether the entry will be final or wait
// for a shareholder, and why. A duplicate warning opens a dialog that shows
// the earlier entries, offers each fix, and asks for a reason; answering
// sends the same entry again with the same op_id, so it is saved once.
// Also used to correct an entry (#/money/new?replaces=ID).

import { html, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { can } from '../core/state.js';
import { read, write } from '../core/api.js';
import { dateShort, money, today } from '../core/format.js';
import { isDirty, markDirty } from '../core/router.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { KINDS } from '../../../shared/money/kinds.js';
import { kindLabel, saveUnlessSimilar } from './money-common.js';
import { BOUGHT_WITH_CASH, approvalNotice, duplicateDialog, fieldsFor } from './money-fields.js';

const FIELDS = ['kind', 'date', 'amount', 'account_id', 'to_account_id', 'category_id', 'party_id', 'direction', 'covers_up_to', 'period', 'instalment', 'loan_id', 'note', 'ref',
  'utility', 'bill_month', 'units', 'meter', 'late_fee', 'due_date'];
// Sent beside the fields when it was opened to pay a claim.
const KEPT = ['claim_id'];

const AREAS = { books: 'setup.area.books', cafe: 'setup.area.cafe', shared: 'setup.area.shared' };

// A new expense category from the money form: its name and area; a name
// close to an existing one offers to use that one instead.
function newCategory(boot, onPicked) {
  const dialog = formDialog(t('setup.add_category'), formView({
    submit: t('common.save'),
    values: { area: 'shared' },
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'area', label: t('setup.area'), type: 'select', required: true, options: Object.entries(AREAS).map(([value, label]) => ({ value, label: t(label) })), help: t('setup.area_help') },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['setup.category.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ name: v.name, area: v.area, status: 'active' }),
    onSubmit: async (payload) => {
      const reply = await saveUnlessSimilar('setup.category.save', payload);
      if (reply.status === 'use') {
        dialog.close();
        const found = boot.categories.find((c) => c.name === reply.name);
        if (found) onPicked(found.id);
        return { status: 'closed' };
      }
      if (reply.status === 'saved') boot.categories.push({ id: reply.record_id, name: payload.name });
      return reply;
    },
    onSaved: (reply) => {
      dialog.close();
      toast(t('setup.saved'));
      onPicked(reply.record_id);
    },
  });
}

function fromEntry(e) {
  const values = {};
  for (const f of FIELDS) values[f] = e[f] ?? '';
  values.amount = String(e.amount);
  values.instalment = e.details && e.details.instalment ? String(e.details.instalment) : '';
  values.loan_id = e.details && e.details.loan_id ? e.details.loan_id : '';
  const u = e.details && e.details.utility;
  if (u) {
    Object.assign(values, {
      utility: u.kind, bill_month: u.month, units: u.units === null ? '' : String(u.units), meter: u.meter === null ? '' : String(u.meter),
      late_fee: u.late_fee ? String(u.late_fee) : '', due_date: u.due_date,
    });
  }
  return values;
}

export const moneyFormPage = {
  path: '/money/new',
  title: 'money.new_title',
  perm: 'acc.entry',
  mount(el, { query }) {
    let boot = null;
    let values = { kind: query.kind || 'expense', date: today() };
    for (const f of FIELDS) if (query[f]) values[f] = query[f];
    // Set when a fix turns an expense and an income into one transfer.
    let pairId = query.pair_id || '';
    const replaces = query.replaces || '';
    // One op_id for this entry, kept through duplicate questions and fixes.
    const opId = crypto.randomUUID();

    function current() {
      const form = el.querySelector('form');
      if (!form) return values;
      const next = { ...values };
      for (const input of form.elements) if (input.name) next[input.name] = input.value;
      return next;
    }

    // For a publisher payment: what is owed, what earlier payments settled,
    // and the latest sales day this payment settles (filled in if empty).
    let hintSeq = 0;
    async function publisherHint(form) {
      const slot = form.querySelector('.supplier-slot');
      if (!KINDS[values.kind].covers || !values.party_id || boot.suppliers.every((s) => s.owed === null)) {
        render(slot, '');
        return;
      }
      const mine = ++hintSeq;
      try {
        const amount = Number(String(values.amount || '0').replace(/,/g, '')) || 0;
        const { data } = await read('publisher.suggest', { id: values.party_id, amount });
        if (mine !== hintSeq || !form.isConnected) return;
        render(slot, html`<p class="approval">${t('money.publisher_hint', { owed: money(data.owed) })}
          ${data.settled_to ? html`<br>${t('money.settled_to', { date: dateShort(data.settled_to) })}` : ''}
          ${data.suggest ? html`<br>${t('money.suggest_covers', { date: dateShort(data.suggest) })}` : ''}</p>`);
        const covers = form.elements.covers_up_to;
        if (covers && data.suggest && (!covers.value || covers.dataset.suggested === '1')) {
          covers.value = data.suggest;
          covers.dataset.suggested = '1';
          values.covers_up_to = data.suggest;
        }
      } catch (err) {
        render(slot, '');
      }
    }

    function draw() {
      const old = el.querySelector('form');
      const wasDirty = old && isDirty(old);
      if (old) markDirty(old, false);
      if (!KINDS[values.kind] || boot.kinds[values.kind] === 'none') values.kind = Object.keys(KINDS).find((id) => boot.kinds[id] !== 'none');
      render(el, html`
        ${replaces ? html`<p class="notice">${t('money.correcting', { id: replaces })}</p>` : ''}
        ${pairId ? html`<p class="notice">${t('money.pair_note', { id: pairId })}</p>` : ''}
        <section class="panel">${formView({
          fields: fieldsFor(values.kind, boot, { links: true, values }),
          values,
          submit: replaces ? t('money.save_correction') : t('common.save'),
          extra: html`<div class="supplier-slot" aria-live="polite"></div><div class="approval-slot" aria-live="polite">${approvalNotice(values, boot)}</div>`,
        })}</section>`);
      const form = el.querySelector('form');
      if (wasDirty) markDirty(form, true);
      // Someone who manages setup adds a category here.
      const category = form.elements.category_id;
      if (category && can('acc.setup')) {
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'btn btn-small';
        add.textContent = t('setup.add_category');
        add.addEventListener('click', () => newCategory(boot, (id) => {
          values = { ...current(), category_id: id };
          draw();
          markDirty(el.querySelector('form'), true);
        }));
        category.closest('.field').append(add);
      }
      form.addEventListener('change', (e) => {
        values = current();
        if (e.target.name === 'kind' && e.target.value === BOUGHT_WITH_CASH) location.hash = '#/books/delivery?cash=1';
        else if (e.target.name === 'kind' || e.target.name === 'utility') draw();
        else if (e.target.name === 'party_id' || e.target.name === 'amount') publisherHint(form);
      });
      publisherHint(form);
      form.addEventListener('input', (e) => {
        // A date typed by the person is kept; only a suggested one is updated.
        if (e.target.name === 'covers_up_to') e.target.dataset.suggested = '0';
        values = current();
        render(form.querySelector('.approval-slot'), approvalNotice(values, boot));
      });
      bindForm(form, {
        schema: ACTIONS['money.save'].schema,
        busyLabel: t('common.saving'),
        mapValues: (raw) => {
          const out = {};
          for (const f of FIELDS) if (raw[f] !== undefined && raw[f] !== '') out[f] = raw[f];
          if (replaces) out.replaces = replaces;
          if (pairId && out.kind === 'transfer') out.pair_id = pairId;
          for (const k of KEPT) if (query[k]) out[k] = query[k];
          return out;
        },
        onSubmit: async (payload) => {
          const label = `${kindLabel(payload.kind)} · ${money(Number(String(payload.amount).replace(/,/g, '')))}`;
          let body = payload;
          for (;;) {
            const reply = await write('money.save', body, { opId, label });
            if (reply.status !== 'needs_input') return reply;
            const answer = await duplicateDialog(reply.prompt);
            if (!answer) return { status: 'closed' };
            // Guard G: this pays an approved claim.
            if (answer.claim) {
              body = { ...payload, claim_id: answer.claim };
              continue;
            }
            if (answer.fix) {
              const { pair_id: pair, ...figures } = answer.fix;
              values = { ...current(), ...figures, amount: String(figures.amount) };
              pairId = pair || '';
              draw();
              markDirty(el.querySelector('form'), true);
              return { status: 'closed' };
            }
            body = { ...payload, reason: answer.reason };
          }
        },
        onSaved: async (reply) => {
          if (reply.status === 'queued') toast(t('money.saved_on_phone'));
          else toast(reply.data.approval === 'waiting' ? t('money.saved_waiting') : t('money.saved'));
          // Opened from a task: the entry is the task's record.
          if (query.task && reply.status === 'saved') await write('tasks.record', { id: query.task, record_id: reply.record_id });
          location.hash = query.task ? '#/tasks' : '#/money';
        },
      });
    }

    render(el, html`<div aria-busy="true"></div>`);
    (async () => {
      try {
        boot = (await read('money.boot')).data;
        // A utility-bill task names its category.
        const named = query.category_name && boot.categories.find((c) => c.name.toLowerCase() === query.category_name.toLowerCase());
        if (named && !values.category_id) values.category_id = named.id;
        if (replaces) {
          const { data } = await read('money.get', { id: replaces });
          values = fromEntry(data.entry);
        }
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err)));
      }
    })();
  },
};
