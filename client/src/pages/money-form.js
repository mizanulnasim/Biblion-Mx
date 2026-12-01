// The one money screen (its shared parts are in money-fields.js). "What is
// this?" picks the kind and the form changes to fit. Before saving, it says whether the entry will be final or wait
// for a shareholder, and why. A duplicate warning opens a dialog that shows
// the earlier entries, offers each fix, and asks for a reason; answering
// sends the same entry again with the same op_id, so it is saved once.
// Also used to correct an entry (#/money/new?replaces=ID).

import { html, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { holdDropped } from '../ui/files.js';
import { asText, doneEditing, savedItem } from '../core/saved-edit.js';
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
import { matchItem, similarItem } from '../../../shared/cafe/match.js';

// A date this many days back or ahead is asked about before saving.
const FAR_PAST_DAYS = 30;
const FAR_AHEAD_DAYS = 1;

const FIELDS = ['kind', 'date', 'amount', 'account_id', 'to_account_id', 'category_id', 'party_id', 'direction', 'covers_up_to', 'period', 'instalment', 'loan_id', 'note', 'ref',
  'utility', 'bill_month', 'units', 'meter', 'late_fee', 'due_date', 'delivery_mode', 'delivery_amount', 'delivery_service_id', 'delivery_paid', 'delivery_account_id'];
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

// A vendor purchase's lines: a café item found by any of its names (or
// another item by name), quantity, unit, rate and expiry; their total fills
// the amount. A name that is no item offers a close one first, then adding
// it as a new item; a close one chosen is learnt as another name (alias).
const blankLine = () => ({ item_id: '', name: '', alias: '', similar: '', qty: '', unit: '', rate: '', expiry: '' });

function itemHint(l, i, boot) {
  if (l.item_id || !l.name) return '';
  const similar = boot.cafe_items.find((c) => c.id === l.similar);
  return html`<p class="item-hint">${similar ? html`<button type="button" class="btn btn-small" data-act="use-similar" data-i="${i}">${t('items.did_you_mean', { name: similar.name })}</button>` : ''}
    ${can('cafe.setup') ? html`<button type="button" class="btn btn-small" data-act="new-item" data-i="${i}">${t('items.add_new', { name: l.name })}</button>` : html`<span class="muted">${t('items.not_listed')}</span>`}</p>`;
}

function linesView(lines, boot) {
  const total = lines.reduce((t, l) => t + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  // Every name an item goes by, to pick from as you type.
  const names = [...new Set(boot.cafe_items.flatMap((c) => [c.name, c.name_bn, ...String(c.aliases || '').split(',')].map((x) => (x || '').trim()).filter(Boolean)))];
  return html`<section class="panel items-panel"><h2 class="section-title">${t('items.title')}</h2><p class="help">${t('items.help')}</p>
    <datalist id="cafe-item-names">${names.map((n) => html`<option value="${n}"></option>`)}</datalist>
    ${lines.map((l, i) => html`<div class="item-row" data-i="${i}">
      <input data-k="name" list="cafe-item-names" autocomplete="off" value="${l.name}" placeholder="${t('items.item')}" aria-label="${t('items.item')}">
      <input data-k="qty" inputmode="decimal" value="${l.qty}" placeholder="${t('items.qty')}" aria-label="${t('items.qty')}">
      <input data-k="unit" value="${l.unit}" placeholder="${t('items.unit')}" aria-label="${t('items.unit')}">
      <input data-k="rate" inputmode="decimal" value="${l.rate}" placeholder="${t('items.rate')}" aria-label="${t('items.rate')}">
      <input data-k="expiry" type="date" value="${l.expiry}" aria-label="${t('items.expiry')}">
      <button type="button" class="icon-btn" data-act="remove-line" data-i="${i}" aria-label="${t('items.remove')}">×</button>
      ${itemHint(l, i, boot)}</div>`)}
    <p><button type="button" class="btn btn-small" data-act="add-line">${t('items.add')}</button>
      ${lines.length ? html` <strong>${t('items.total', { amount: money(total) })}</strong>` : ''}</p></section>`;
}

// Who takes the delivery charge: the vendor (on its bill), a delivery
// service (its own bill, paid now or owed), or nobody.
function deliveryView(values, boot) {
  const select = (name, options, value) => html`<select name="${name}" id="f-${name}">${options.map((o) => html`<option value="${o.value}" ${o.value === value ? 'selected' : ''}>${o.label}</option>`)}</select>`;
  const mode = values.delivery_mode || 'none';
  const services = boot.suppliers.filter((s) => s.delivery_service);
  return html`<section class="panel"><h2 class="section-title">${t('delivery.title')}</h2>
    <div class="field"><label for="f-delivery_mode">${t('delivery.who')}</label>${select('delivery_mode', [
    { value: 'none', label: t('delivery.none') }, { value: 'vendor', label: t('delivery.vendor') }, { value: 'service', label: t('delivery.service') }], mode)}</div>
    ${mode === 'none' ? '' : html`<div class="field"><label for="f-delivery_amount">${t('delivery.amount')}</label><input id="f-delivery_amount" name="delivery_amount" inputmode="decimal" value="${values.delivery_amount || ''}"></div>`}
    ${mode === 'service' ? html`
      <div class="field"><label for="f-delivery_service_id">${t('delivery.which')}</label>${select('delivery_service_id', [{ value: '', label: t('money.choose') }, ...services.map((x) => ({ value: x.id, label: x.name }))], values.delivery_service_id || '')}
        ${services.length ? '' : html`<p class="help">${t('delivery.no_services')}</p>`}</div>
      <div class="field"><label for="f-delivery_paid">${t('delivery.paid')}</label>${select('delivery_paid', [{ value: 'later', label: t('delivery.later') }, { value: 'now', label: t('delivery.now') }], values.delivery_paid || 'later')}</div>
      ${values.delivery_paid === 'now' ? html`<div class="field"><label for="f-delivery_account_id">${t('money.field.from_account')}</label>${select('delivery_account_id', [{ value: '', label: t('money.choose') }, ...boot.accounts.map((a) => ({ value: a.id, label: a.name }))], values.delivery_account_id || '')}</div>` : ''}` : ''}
  </section>`;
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
    let lines = [];
    for (const f of FIELDS) if (query[f]) values[f] = query[f];
    // Set when a fix turns an expense and an income into one transfer.
    let pairId = query.pair_id || '';
    const replaces = query.replaces || '';
    // One op_id for this entry, kept through duplicate questions and fixes
    // (a saved entry being changed keeps its own).
    let opId = crypto.randomUUID();
    let editing = null;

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

    // The purchase's lines; their total fills the amount.
    const fillAmount = () => {
      const form = el.querySelector('form');
      if (!form || !lines.length) return;
      const onBill = form.elements.delivery_mode && form.elements.delivery_mode.value === 'vendor' ? Number(form.elements.delivery_amount.value) || 0 : 0;
      const total = lines.reduce((t, l) => t + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0) + onBill;
      form.elements.amount.value = String(Math.round(total * 100) / 100);
      values = current();
    };
    const lineAt = (target) => lines[Number(target.closest('.item-row').dataset.i)];
    el.addEventListener('input', (e) => {
      // A charge on the vendor's bill is part of the amount.
      if (e.target.name === 'delivery_amount') {
        fillAmount();
        return;
      }
      if (!e.target.dataset.k || !e.target.closest('.item-row')) return;
      lineAt(e.target)[e.target.dataset.k] = e.target.value;
      fillAmount();
      const sum = el.querySelector('.items-panel strong');
      if (sum) sum.textContent = t('items.total', { amount: money(Number(el.querySelector('form').elements.amount.value) || 0) });
    });
    // A typed name: the item it is one of the names of, else a close one to offer.
    const useItem = (line, item, alias = '') => Object.assign(line, { item_id: item.id, name: item.name, alias, similar: '', unit: line.unit || item.unit });
    el.addEventListener('change', (e) => {
      if (e.target.dataset.k !== 'name' || !e.target.closest('.item-row')) return;
      const line = lineAt(e.target);
      const item = matchItem(boot.cafe_items, e.target.value);
      if (item) useItem(line, item);
      else Object.assign(line, { item_id: '', alias: '', similar: (similarItem(boot.cafe_items, e.target.value) || {}).id || '' });
      values = current();
      draw();
    });
    // Adding a typed name as a new café item, in place.
    function newItem(line) {
      const dialog = formDialog(t('cafe.add_item'), formView({
        submit: t('common.save'),
        values: { name: line.name, unit: line.unit, kind: 'stock' },
        fields: [
          { name: 'name', label: t('users.name'), required: true },
          { name: 'name_bn', label: t('cafe.name_bn') },
          { name: 'kind', label: t('cafe.kind'), type: 'select', required: true, options: [{ value: 'stock', label: t('cafe.kind.stock') }, { value: 'supply', label: t('cafe.kind.supply') }] },
          { name: 'unit', label: t('cafe.unit'), required: true },
        ],
      }));
      bindForm(dialog.querySelector('form.form'), {
        schema: ACTIONS['cafe.item.save'].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ ...v, name_bn: v.name_bn || null, status: 'active' }),
        onSubmit: (v) => write('cafe.item.save', v),
        onSaved: (reply) => {
          dialog.close();
          const item = { id: reply.record_id, name: dialog.querySelector('[name="name"]').value, name_bn: '', aliases: '', unit: dialog.querySelector('[name="unit"]').value };
          boot.cafe_items.push(item);
          useItem(line, item);
          draw();
        },
      });
    }
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act || !['add-line', 'remove-line', 'use-similar', 'new-item'].includes(act.dataset.act)) return;
      values = current();
      const line = lines[Number(act.dataset.i)];
      if (act.dataset.act === 'use-similar') useItem(line, boot.cafe_items.find((c) => c.id === line.similar), line.name);
      else if (act.dataset.act === 'new-item') return newItem(line);
      else if (act.dataset.act === 'add-line') lines.push(blankLine());
      else lines.splice(Number(act.dataset.i), 1);
      draw();
      return fillAmount();
    });

    function draw() {
      const old = el.querySelector('form');
      const wasDirty = old && isDirty(old);
      if (old) markDirty(old, false);
      if (!KINDS[values.kind] || boot.kinds[values.kind] === 'none') values.kind = Object.keys(KINDS).find((id) => boot.kinds[id] !== 'none');
      render(el, html`
        ${replaces ? html`<p class="notice">${t('money.correcting', { id: replaces })}</p>` : ''}
        ${pairId ? html`<p class="notice">${t('money.pair_note', { id: pairId })}</p>` : ''}
        ${!replaces && can('intake.upload') ? html`<div class="list-bar"><label class="btn">${t('money.bill_photo')}
          <input type="file" accept="image/*,application/pdf" capture="environment" data-role="bill-photo" hidden></label>
          <span class="muted">${t('money.bill_photo_help')}</span></div>` : ''}
        <section class="panel">${formView({
          fields: fieldsFor(values.kind, boot, { links: true, values }),
          values,
          submit: replaces ? t('money.save_correction') : t('common.save'),
          extra: html`${KINDS[values.kind].bill ? html`${linesView(lines, boot)}${deliveryView(values, boot)}` : ''}<div class="supplier-slot" aria-live="polite"></div><div class="approval-slot" aria-live="polite">${approvalNotice(values, boot)}</div>`,
        })}</section>`);
      const form = el.querySelector('form');
      if (wasDirty) markDirty(form, true);
      // A bill photo first (rulebook 6.2): it is read, and the entry it
      // makes is checked and confirmed on the upload's screen.
      const photo = el.querySelector('[data-role="bill-photo"]');
      if (photo) {
        photo.addEventListener('change', () => {
          if (!photo.files.length) return;
          holdDropped(photo.files);
          markDirty(form, false);
          location.hash = '#/upload?dropped=1&send=1';
        });
      }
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
        else if (e.target.name === 'kind' || e.target.name === 'utility' || e.target.name === 'delivery_mode' || e.target.name === 'delivery_paid') draw();
        else if (e.target.name === 'party_id' && KINDS[values.kind].bill && !values.delivery_mode && boot.delivery_usual[values.party_id]) {
          // The vendor's usual delivery arrangement, from their last purchase.
          const usual = boot.delivery_usual[values.party_id];
          values = { ...values, delivery_mode: usual.mode, delivery_service_id: usual.service_id, delivery_paid: usual.paid || 'later' };
          draw();
        }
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
          const filled = lines.filter((l) => l.qty !== '' && l.rate !== '');
          if (KINDS[out.kind].bill && filled.length) out.items = filled.map((l) => ({ item_id: l.item_id || null, name: l.item_id ? null : l.name || null, alias: l.alias || null, qty: l.qty, unit: l.unit || null, rate: l.rate, expiry: l.expiry || null }));
          return out;
        },
        onSubmit: async (payload) => {
          // A date far back or ahead (rulebook 6.2) is asked about first.
          const days = Math.round((Date.parse(`${payload.date}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86400000);
          if ((days < -FAR_PAST_DAYS || days > FAR_AHEAD_DAYS) && !(await confirmDialog({
            title: t('dup.title'), body: t(days < 0 ? 'warn.date_past' : 'warn.date_ahead', { days: Math.abs(days) }), ok: t('dup.save_anyway'),
          }))) return { status: 'closed' };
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
          await doneEditing(editing, reply);
          if (editing) {
            toast(t(reply.status === 'queued' ? 'saved.changed' : 'saved.sent_one'));
            location.hash = '#/saved';
            return;
          }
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
        editing = await savedItem(query);
        if (editing) {
          const p = editing.payload;
          opId = editing.op_id;
          values = Object.fromEntries(FIELDS.map((f) => [f, asText(p[f])]));
          lines = (p.items || []).map((l) => ({ ...blankLine(), ...l, qty: asText(l.qty), rate: asText(l.rate), unit: l.unit || '', expiry: l.expiry || '' }));
        }
        // A utility-bill task names its category.
        const named = query.category_name && boot.categories.find((c) => c.name.toLowerCase() === query.category_name.toLowerCase());
        if (named && !values.category_id) values.category_id = named.id;
        if (replaces) {
          const { data } = await read('money.get', { id: replaces });
          values = fromEntry(data.entry);
          lines = ((data.entry.details || {}).items || []).map((l) => ({ ...blankLine(), ...l, qty: String(l.qty), rate: String(l.rate) }));
        }
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err)));
      }
    })();
  },
};
