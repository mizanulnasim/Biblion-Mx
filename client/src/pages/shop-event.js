// One event's page: its photo, publishing, the public link and its tasks;
// for those who run events, its registrations with their payments (verify
// bKash or bank, take payment at the counter, cancel: the payment is kept
// unless a refund is asked for in this case), the ticket email of each, who
// came, and its money: collected, waiting, refunded, what was spent on it
// and what it made or lost. Opened by someone who runs events, it also has
// the emails' title band drawn and kept whenever the event's words changed.

import { keepInAddress } from '../core/router.js';
import { pageAt } from '../core/pages.js';
import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { ownWords, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { dateShort, dateShortTime, hours, money } from '../core/format.js';
import { dataUrl, toBase64 } from '../ui/files.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { latinDigits } from '../../../shared/lib/digits.js';
import { openStoredFile } from '../ui/open-file.js';
import { openEntry } from './money-entry.js';
import { details, payLink } from './money-common.js';
import { ROLE, STATUS, appSite, publicLink } from './event-common.js';

const REG = {
  pending: ['tkt.state.checking', 'warn'], pay_at_shop: ['tkt.state.door', 'warn'], paid: ['tkt.state.paid', 'ok'], free: ['tkt.state.free', 'ok'], cancelled: ['tkt.state.cancelled', 'muted'],
  expired: ['sev.reg.expired', 'muted'], refund_due: ['sev.reg.refund_due', 'warn'], unchecked: ['sev.reg.unchecked', 'warn'],
};
const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop', free: 'sev.free' };
// The ways an event offers its customers to pay.
const OFFERED = { bkash: 'sev.way.bkash', bank: 'sev.way.bank', shop: 'sev.way.shop' };
// The ticket email of a registration, and an exceptional refund, as they stand.
const MAIL = { sent: 'sev.mail.sent', waiting: 'sev.mail.waiting', failed: 'sev.mail.failed' };
const REFUND = { requested: 'sev.refund.requested', approved: 'sev.refund.approved', refused: 'sev.refund.refused', paid: 'tkt.state.refunded' };
// Where a refund goes back, by the way it was paid.
const REFUND_TO = { bkash: 'sev.cancel.to.bkash', bank: 'sev.cancel.to.bank', shop: 'sev.cancel.to.shop' };
// The kind of account each way of paying comes into.
const ACCOUNT_KIND = { bkash: 'bkash', bank: 'bank', shop: 'drawer' };
const num = (v) => (v === '' || v === undefined ? null : v);
const confirmed = (r) => r.status === 'paid' || r.status === 'free';
const unchecked = (r) => r.status === 'pending' || r.status === 'unchecked';

// The accounts a payment made this way can be in: those of its kind (all
// of them when there is none), the first one chosen.
function accountsFor(accounts, method) {
  const same = accounts.filter((a) => a.kind === ACCOUNT_KIND[method]);
  return { options: (same.length ? same : accounts).map((a) => ({ value: a.id, label: a.name })), value: same.length ? same[0].id : '' };
}

// Money for a registration into an account (verify, paid at the counter),
// or the refund owed after its event was cancelled, out of one.
function moneyStep(action, reg, onDone) {
  read('money.boot').then(({ data }) => {
    const { options, value } = accountsFor(data.accounts, reg.method);
    const help = action === 'registrations.refund' ? t('sev.refund_help', { amount: money(reg.amount), to: reg.payer || reg.phone })
      : reg.method === 'shop' ? t('sev.paid_help', { amount: money(reg.amount) }) : t('sev.verify_help', { amount: money(reg.amount), txn: reg.txn_id });
    const title = t(action === 'registrations.refund' ? 'sev.send_refund' : reg.method === 'shop' ? 'sev.take_payment' : 'sev.verify');
    const dialog = formDialog(`${title} · ${reg.name}`, formView({
      submit: title, values: { account_id: value },
      fields: [{ name: 'account_id', label: t('money.field.account'), type: 'select', required: true, placeholder: t('money.choose'), options, help }],
    }));
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS[action].schema, busyLabel: t('common.saving'),
      mapValues: (v) => ({ id: reg.id, account_id: v.account_id || null }),
      onSubmit: (v) => write(action, v),
      onSaved: () => {
        dialog.close();
        toast(t('setup.saved'));
        onDone();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

// Cancelling a registration. The customer is told the reason from a short
// list; staff's own note stays here. A payment is kept (the rule) unless a
// refund is chosen for this case: a shareholder's is approved at once,
// anyone else's waits for one. A payment never checked is either recorded
// and refunded, or nothing was received.
function cancelStep(reg, onDone) {
  read('money.boot').then(({ data }) => {
    const accounts = data.accounts.map((a) => ({ value: a.id, label: a.name }));
    const choose = t('money.choose');
    const waits = unchecked(reg) && reg.amount > 0;
    const paid = reg.status === 'paid';
    let values = { money: paid ? 'keep' : waits ? 'none' : '', paid_into: accountsFor(data.accounts, reg.method).value };
    const dialog = formDialog(`${t('sev.cancel_reg_do')} · ${reg.name}`, html`<div class="cancel-form"></div>`);
    const draw = () => {
      const refund = values.money === 'refund';
      render(dialog.querySelector('.cancel-form'), html`${waits ? html`<p class="notice notice-warn">${t('sev.cancel.unchecked', { amount: money(reg.amount), txn: reg.txn_id })}</p>` : ''}
        ${formView({
    submit: t('sev.cancel_reg_do'), values,
    fields: [
      {
        name: 'cancel_kind', label: t('sev.cancel.kind'), type: 'select', required: true, placeholder: choose, help: t('sev.cancel.kind_help'),
        options: [{ value: 'customer', label: t('sev.cancel.kind.customer') }, { value: 'event_changed', label: t('sev.cancel.kind.event_changed') }, { value: 'other', label: t('sev.cancel.kind.other') }],
      },
      { name: 'note', label: t('sev.cancel.note'), type: 'textarea', help: t('sev.cancel.note_help') },
      ...(paid || waits ? [{
        name: 'money', label: t('sev.cancel.money'), type: 'select', required: true,
        options: paid ? [{ value: 'keep', label: t('sev.cancel.keep') }, { value: 'refund', label: t('sev.cancel.refund') }] : [{ value: 'none', label: t('sev.cancel.none') }, { value: 'refund', label: t('sev.cancel.paid_refund') }],
        help: refund ? t(can('acc.approve') ? 'sev.cancel.refund_now' : 'sev.cancel.refund_ask') : paid ? t('sev.cancel.keep_help', { amount: money(reg.amount) }) : t('sev.cancel.none_help'),
      }] : []),
      ...(refund ? [
        ...(waits ? [{ name: 'paid_into', label: t('sev.cancel.paid_into'), type: 'select', required: true, placeholder: choose, options: accounts }] : []),
        { name: 'amount', label: t('sev.cancel.amount'), inputmode: 'decimal', help: t('sev.cancel.amount_help', { max: money(reg.amount) }) },
        { name: 'account_id', label: t('sev.cancel.from'), type: 'select', required: true, placeholder: choose, options: accounts, help: t(REFUND_TO[reg.method], { to: reg.payer || reg.phone }) },
      ] : []),
    ],
  })}`);
      const form = dialog.querySelector('form.form');
      // Keep or refund: the refund's own fields come and go.
      if (form.elements.money) {
        form.elements.money.addEventListener('change', () => {
          values = { ...values, ...Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.value])) };
          draw();
        });
      }
      bindForm(form, {
        schema: ACTIONS['registrations.cancel'].schema, busyLabel: t('common.saving'),
        mapValues: (v) => ({ id: reg.id, cancel_kind: v.cancel_kind || null, note: v.note || null, money: v.money || null, amount: num(v.amount), account_id: v.account_id || null, paid_into: v.paid_into || null }),
        onSubmit: (v) => write('registrations.cancel', v),
        onSaved: (reply) => {
          dialog.close();
          toast(t(reply.data && reply.data.refund === 'requested' ? 'sev.cancel.asked' : 'setup.saved'));
          onDone();
        },
      });
    };
    draw();
  }).catch((err) => toast(errorText(err), 'error'));
}

// At the counter: a place is booked only with its money (owner's rule):
// cash taken now into an account, or bKash or bank with the transaction ID.
function addRegistration(ev, onDone) {
  read('money.boot').then(({ data }) => {
    const dialog = formDialog(t('sev.add_reg'), formView({
      submit: t('common.save'), values: { seats: '1', method: 'shop' },
      fields: [
        { name: 'name', label: t('users.name'), required: true },
        { name: 'phone', label: t('cust.mobile'), required: true, inputmode: 'tel' },
        { name: 'email', label: t('cust.email'), inputmode: 'email' },
        { name: 'seats', label: t('sev.seats'), inputmode: 'numeric' },
        ...(ev.price ? [
          { name: 'method', label: t('sev.how_pay'), type: 'select', required: true, options: ['shop', 'bkash', 'bank'].map((m) => ({ value: m, label: t(METHOD[m]) })) },
          { name: 'account_id', label: t('money.field.account'), type: 'select', placeholder: t('money.choose'), help: t('sev.cash_help'), options: data.accounts.map((x) => ({ value: x.id, label: x.name })) },
          { name: 'txn_id', label: t('sev.txn'), help: t('sev.txn_help') },
        ] : []),
      ],
    }));
    bindForm(dialog.querySelector('form.form'), {
      schema: {}, busyLabel: t('common.saving'),
      mapValues: (v) => ({ event_id: ev.id, name: v.name, phone: v.phone, email: v.email || null, seats: num(v.seats), method: v.method || null, txn_id: v.txn_id || null, account_id: v.account_id || null, site: appSite() }),
      onSubmit: (v) => write('registrations.add', v),
      onSaved: () => {
        dialog.close();
        onDone();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

// An event's photo is 3 wide by 2 high (1500 × 1000 or larger is best). The
// picture chosen is shown in that shape; whoever adds it drags it to the
// part to keep, and it is cut to that (never stretched) before it is saved.
async function cropPhoto(file, onSave) {
  const bitmap = await createImageBitmap(file);
  const at = { x: 50, y: 50 };
  const dialog = formDialog(t('sev.photo_crop'), html`<div class="crop"><img src="${URL.createObjectURL(file)}" alt="" draggable="false" width="1500" height="1000"></div>
    <p class="help">${t('sev.photo_drag')}</p><div class="form-actions"><button type="button" class="btn btn-primary" data-act="save">${t('common.save')}</button></div>`);
  const img = dialog.querySelector('.crop img');
  let from = null;
  img.addEventListener('pointerdown', (ev) => {
    from = { x: ev.clientX, y: ev.clientY, ax: at.x, ay: at.y };
    img.setPointerCapture(ev.pointerId);
  });
  img.addEventListener('pointerup', () => { from = null; });
  img.addEventListener('pointermove', (ev) => {
    if (!from) return;
    // How far the picture can slide inside its frame, each way.
    const box = img.getBoundingClientRect();
    const scale = Math.max(box.width / bitmap.width, box.height / bitmap.height);
    const slide = (start, moved, slack) => (slack > 1 ? Math.min(100, Math.max(0, start - (moved / slack) * 100)) : 50);
    at.x = slide(from.ax, ev.clientX - from.x, bitmap.width * scale - box.width);
    at.y = slide(from.ay, ev.clientY - from.y, bitmap.height * scale - box.height);
    img.style.objectPosition = `${at.x}% ${at.y}%`;
  });
  dialog.querySelector('[data-act="save"]').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    const w = Math.min(bitmap.width, bitmap.height * 1.5);
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1500, Math.round(w));
    canvas.height = Math.round(canvas.width / 1.5);
    canvas.getContext('2d').drawImage(bitmap, ((bitmap.width - w) * at.x) / 100, ((bitmap.height - w / 1.5) * at.y) / 100, w, w / 1.5, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    dialog.close();
    onSave(new Uint8Array(await blob.arrayBuffer()));
  });
}

// How many places are registered and have a ticket, and from its day how many came.
const placesLine = (e) => t(e.came_open ? 'sev.places_came' : 'sev.places_line', e.places);

function aboutView(e) {
  const manage = can('events.manage');
  const open = e.status === 'draft' || e.status === 'published';
  const shared = e.status === 'published' && e.listed;
  const gate = e.came_open && e.status !== 'draft' && e.status !== 'cancelled';
  return html`
    <section class="panel"><div class="panel-head"><h2 class="section-title">${e.title}</h2>${chip(t(STATUS[e.status][0]), STATUS[e.status][1])}</div>
      <dl class="details"><dt>${t('sev.type')}</dt><dd>${e.type}</dd>
        <dt>${t('bkp.when')}</dt><dd>${dateShort(e.date)}, ${hours(e.start, e.end)}</dd>
        ${e.venue ? html`<dt>${t('sev.venue')}</dt><dd>${e.venue}</dd>` : ''}
        <dt>${t('sev.price')}</dt><dd>${e.price ? money(e.price) : t('sev.free')}</dd>
        <dt>${t('sev.places')}</dt><dd>${e.capacity ? t('sev.taken_of_line', { taken: e.taken, capacity: e.capacity }) : t('sev.taken', { count: e.taken })}</dd></dl>
      ${e.with ? html`<p>${ownWords(e, 'with')}</p>` : ''}
      <p>${facts(placesLine(e))}</p>
      ${e.blurb ? html`<p><strong>${e.blurb}</strong></p>` : ''}
      ${e.description ? html`<p>${e.description}</p>` : ''}
      ${e.pay ? html`<p class="help">${e.public_open ? '' : html`<strong>${t('sev.public_off')}</strong> `}${!e.price ? '' : e.pay.ways.length ? t('sev.pay_methods', { methods: e.pay.ways.map((m) => t(OFFERED[m])).join(', ') }) : t('sev.no_way')}
        ${e.pay_choice.filter((m) => e.price && !e.pay.ways.includes(m)).map((m) => ` ${t('sev.way_missing', { way: t(OFFERED[m]) })}`)}</p>` : ''}
      ${shared || gate ? html`<p class="links">${shared ? html`<a href="${publicLink(e.id)}" target="_blank" rel="noopener noreferrer">${t('sev.public_link')}</a>
        <button type="button" class="btn btn-small" data-act="copy-link">${t('sev.copy_link')}</button>
        <a href="#/event-print?id=${e.id}">${t('nav.event_print')}</a>` : ''}
        ${gate ? html`<a href="#/gate?event=${e.id}">${t('nav.gate')}</a>` : ''}</p>` : ''}
      ${e.photo ? html`<img class="event-photo" data-role="event-photo" alt="" width="1500" height="1000" hidden>` : ''}
      ${manage && open ? html`<p class="help">${t('sev.photo_help')}</p><div class="form-actions">
        <button type="button" class="btn" data-act="edit">${t('common.edit')}</button>
        <label class="btn">${t(e.photo ? 'sev.change_photo' : 'sev.add_photo')}<input type="file" accept="image/*" data-role="photo" hidden></label>
        ${e.photo ? html`<button type="button" class="btn" data-act="photo-remove">${t('sev.photo_remove')}</button>` : ''}
        ${e.status === 'draft' ? html`<button type="button" class="btn btn-primary" data-act="status" data-status="published">${t('sev.publish')}</button>`
    : html`<button type="button" class="btn" data-act="status" data-status="draft">${t('sev.unpublish')}</button>
          <button type="button" class="btn" data-act="status" data-status="done">${t('sev.mark_done')}</button>`}
        <button type="button" class="btn btn-danger-quiet" data-act="cancel-event">${t('sev.cancel_event')}</button></div>` : ''}</section>
    <section class="panel"><h2 class="section-title">${t('sev.tasks')}</h2>
      ${e.tasks.length ? html`<ul class="home-lines">${e.tasks.map((x) => html`<li><span><a href="#/tasks">${x.title}</a></span>
        <span class="muted pairs"><span>${t('sev.task_line', { date: dateShort(x.due_date), who: ROLE[x.who] ? t(ROLE[x.who]) : x.who })}</span>${chip(t(x.status === 'done' ? 'sev.task_done' : 'sev.task_open'), x.status === 'done' ? 'ok' : 'muted')}</span></li>`)}</ul>` : emptyState(t('sev.no_tasks'))}</section>`;
}

// How a registration's ticket email stands, with "Send again".
function mailLine(r) {
  if (!confirmed(r) || !r.email) return '';
  return html`<span class="muted">${r.mail in MAIL ? t(MAIL[r.mail], { reason: r.mail_error }) : ''}</span> <button type="button" class="link-btn" data-act="resend" data-id="${r.id}">${t('sev.mail.again')}</button>`;
}

// An exceptional refund as it stands: a shareholder decides one asked by someone else.
function refundLine(r) {
  if (!(r.refund_state in REFUND)) return '';
  const mine = r.refund_state === 'requested' && can('acc.approve') && r.refund_by !== getState().meta.user.id;
  return html`<br><span class="muted">${t(REFUND[r.refund_state], { amount: r.refund_amount })}</span>
    ${r.refund_state === 'approved' ? html` <a href="#/pay?who=refund">${t('nav.pay')}</a>` : ''}
    ${mine ? html`<span class="check-actions"><button type="button" class="btn btn-small" data-act="refund-decide" data-decision="approve" data-id="${r.id}">${t('money.approve')}</button>
      <button type="button" class="btn btn-small btn-danger-quiet" data-act="refund-decide" data-decision="refuse" data-id="${r.id}">${t('sev.refund.refuse')}</button></span>` : ''}`;
}

// The registrations with their payments, to search; from the event's day, a
// tick for each one with a ticket that came.
function regsView(e) {
  const open = e.status === 'draft' || e.status === 'published';
  const tickets = e.registrations.filter(confirmed);
  const left = e.registrations.filter((r) => r.status === 'pending' || r.status === 'pay_at_shop').length;
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('sev.registrations')}</h2>
        ${open ? html`<button type="button" class="btn btn-primary" data-act="add-reg">${adds(t('sev.add_reg'))}</button>` : ''}</div>
      <p>${facts(placesLine(e))}</p>
      <p class="check-actions">${tickets.length ? html`<a class="btn btn-small" href="#/event-print?id=${e.id}">${t('tkt.print_all')}</a>` : ''}
        ${e.registrations.length ? html`<button type="button" class="btn btn-small" data-act="download" data-kind="pdf">${t('cust.pdf')}</button>
          <button type="button" class="btn btn-small" data-act="download" data-kind="xlsx">${t('rep.download')}</button>` : ''}
        ${e.came_open && tickets.some((r) => !r.came) ? html`<button type="button" class="btn btn-small" data-act="all-came">${t('sev.all_came')}</button>` : ''}</p>
      ${tickets.length && left ? html`<p class="help">${t('tkt.print_hint', { count: left })}</p>` : ''}
      ${e.registrations.length ? html`<div class="list-bar"><label class="search"><span class="visually-hidden">${t('sev.find_reg')}</span><input type="search" placeholder="${t('sev.find_reg')}" autocomplete="off" data-role="find"></label>
          ${e.came_open ? html`<label class="field-check"><input type="checkbox" data-role="not-came"> ${t('sev.not_came')}</label>` : ''}</div>
        <div class="list-body"><table class="table reg-rows"><thead><tr>
          <th scope="col">${t('users.name')}</th><th scope="col">${t('sev.seats')}</th><th scope="col">${t('sev.how_pay')}</th><th scope="col" class="nowrap">${t('money.field.amount')}</th><th scope="col">${t('money.field.state')}</th>
          ${e.came_open ? html`<th scope="col">${t('tkt.state.came')}</th>` : ''}<th scope="col"></th></tr></thead>
        <tbody>${e.registrations.map((r) => html`<tr data-reg="${r.id}" data-find="${`${r.name} ${r.code} ${r.phone} ${r.email} ${r.txn_id}`.toLowerCase()}" data-came="${confirmed(r) && !r.came ? 'no' : ''}">
          <td data-label="${t('users.name')}"><span><strong>${r.name}</strong><span class="muted pairs"><span>${t('sev.code_line', { code: r.code })}</span><span>${r.phone}</span>${r.email ? html`<span>${r.email}</span>` : ''}</span>${mailLine(r)}</span></td>
          <td data-label="${t('sev.seats')}" class="num reg-seats"><span>${r.seats}</span></td>
          <td data-label="${t('sev.how_pay')}" class="nowrap reg-how"><span>${t(METHOD[r.method])}${r.txn_id ? html`<br><span class="muted">${t('sev.txn')}</span><br><code>${r.txn_id}</code>` : ''}</span></td>
          <td data-label="${t('money.field.amount')}" class="num nowrap reg-amt${r.amount ? '' : ' is-none'}"><span>${r.amount ? money(r.amount) : ''}</span></td>
          <td data-label="${t('money.field.state')}"><span>${chip(t(REG[r.status][0], { amount: r.amount }), REG[r.status][1])}${r.status === 'pending' && r.hold_until ? html`<br><span class="muted">${t('sev.held_until', { time: dateShortTime(r.hold_until) })}</span>` : ''}${refundLine(r)}</span></td>
          ${e.came_open ? html`<td data-label="${t('tkt.state.came')}" class="reg-came"><span>${confirmed(r) ? html`<button type="button" class="gate-tick" data-act="came" data-id="${r.id}" aria-pressed="${r.came ? 'true' : 'false'}" aria-label="${t('gate.tick', { name: r.name })}"
            title="${r.came ? t('sev.came_by', { time: dateShortTime(r.came_at), name: r.came_by_name }) : ''}">✓</button>` : ''}</span></td>` : ''}
          <td><span class="check-actions">${['pending', 'pay_at_shop', 'expired', 'unchecked'].includes(r.status) ? html`<button type="button" class="btn btn-small" data-act="paid" data-id="${r.id}">${t(r.status === 'pay_at_shop' ? 'sev.take_payment' : 'sev.verify')}</button>` : ''}
            ${r.status === 'refund_due' ? html`<button type="button" class="btn btn-small btn-primary" data-act="refund" data-id="${r.id}">${t('sev.send_refund')}</button>` : ''}
            ${confirmed(r) ? html`<a class="btn btn-small" href="#/event-print?id=${e.id}&ticket=${r.id}">${t('tkt.print')}</a>` : ''}
            ${!['cancelled', 'expired', 'refund_due'].includes(r.status) ? html`<button type="button" class="btn btn-small btn-danger-quiet" data-act="cancel-reg" data-id="${r.id}">${t('sev.cancel_reg')}</button>` : ''}</span></td></tr>`)}</tbody></table></div>`
    : emptyState(t('sev.no_registrations'))}</section>`;
}

// The event's money: collected (by way of paying), waiting, refunded, what
// was spent on it (the entries marked "For event") and what it made or lost.
const WAY = { shop: 'sev.money.cash', bkash: 'sev.method.bkash', bank: 'sev.money.bank' };
const entryLine = (x) => html`<li><span><button type="button" class="link-btn" data-act="entry" data-id="${x.id}">${dateShort(x.date)} · ${[details(x), x.note].filter(Boolean).join(' · ')}</button>
  <br><span class="muted">${t('money.by_name', { name: x.entered_by_name })}</span></span><span class="amount">${money(x.amount)}</span></li>`;
const line = (label, value, sub = '') => html`<dt>${label}</dt><dd><strong>${facts(value)}</strong>${sub ? html`<span class="muted">${facts(sub)}</span>` : ''}</dd>`;

function moneyView(e, m) {
  const ways = Object.keys(WAY).filter((w) => m.collected[w]).map((w) => `${t(WAY[w])} ${money(m.collected[w])}`).join(' · ');
  const some = (x) => t('sev.money.count_amount', { count: x.count, amount: money(x.amount) });
  return html`<section class="panel"><h2 class="section-title">${t('sev.money.title', { title: e.title })}</h2>
      <dl class="details">
        ${line(t('sev.money.collected'), money(m.collected_total), ways)}
        ${line(t('sev.money.waiting'), m.waiting.count ? some(m.waiting) : t('sev.money.none'))}
        ${line(t('sev.money.refunded'), money(m.refunded))}
        ${m.to_refund.count ? line(t('sev.money.to_refund'), some(m.to_refund)) : ''}
        ${m.free ? line(t('sev.money.free'), m.free) : ''}
        ${m.other.length ? line(t('sev.money.other'), money(m.other_total)) : ''}
        ${line(t(m.all ? 'sev.money.spent' : 'sev.money.spent_mine'), money(m.spent))}
      </dl>
      ${m.all ? html`<p class="${m.result < 0 ? 'alert' : 'approval approval-final'}"><strong>${t(m.result < 0 ? 'sev.money.lost' : 'sev.money.made', { amount: money(Math.abs(m.result)) })}</strong></p>`
    : html`<p class="help">${t('sev.money.partial')}</p>`}
      <p>${facts(placesLine(e))}</p></section>
    <section class="panel"><div class="panel-head"><h2 class="section-title">${t('sev.money.spent')}</h2>
        ${m.can_add ? html`<a class="btn btn-primary" href="${payLink({ kind: 'expense', event_id: e.id })}">${adds(t('sev.money.add_cost'))}</a>` : ''}</div>
      ${m.costs.length ? html`<ul class="moves">${m.costs.map(entryLine)}</ul>` : emptyState(t('sev.money.no_costs'))}
      ${m.other.length ? html`<h3 class="section-title">${t('sev.money.other')}</h3><ul class="moves">${m.other.map(entryLine)}</ul>` : ''}
      ${m.all ? html`<p><a href="#/reports?report=events_result">${t('rep.title.events_result')}</a></p>` : ''}</section>`;
}

const VIEWS = { about: 'sev.tab.about', regs: 'sev.registrations', money: 'sev.tab.money' };

export const shopEventPage = {
  path: '/shop-event',
  title: 'nav.shop_event',
  mount(el, { query }) {
    let e = null;
    let m = null;
    // Those who run events get its registrations and its money, each on its own tab.
    const views = can('events.manage') ? Object.keys(VIEWS) : [];
    // From Search or a payment to check: the registration to show, once.
    let wanted = query.reg;
    let view = wanted ? 'regs' : views.includes(query.tab) ? query.tab : 'about';
    // What is typed to find a registration, and "not yet came": kept while the list is drawn again.
    const filter = { find: '', notCame: false };
    // The words the emails' title band was last drawn from here.
    let banded = '';
    function applyFilter() {
      const typed = latinDigits(filter.find).trim().toLowerCase();
      for (const row of el.querySelectorAll('tr[data-reg]')) row.hidden = (typed && !row.dataset.find.includes(typed)) || (filter.notCame && row.dataset.came !== 'no');
    }
    async function load() {
      try {
        e = (await read('shop_events.get', { id: query.id })).data;
        m = view === 'money' ? (await read('shop_events.money', { id: query.id })).data : null;
        render(el, html`${views.length ? html`<nav class="tabs">${views.map((k) => html`<button type="button" class="tab-link ${k === view ? 'is-current' : ''}" data-act="view" data-view="${k}" aria-pressed="${k === view}">${t(VIEWS[k])}</button>`)}</nav>` : ''}
          ${view === 'money' ? moneyView(e, m) : view === 'regs' ? regsView(e) : aboutView(e)}`);
        if (e.band && e.band.key !== banded && navigator.onLine) {
          banded = e.band.key;
          const shown = e;
          pageAt('/event-print').then((page) => page.band(shown.id, shown.band)).then(({ data }) => { shown.version = data.version; }).catch(() => {});
        }
        const shown = el.querySelector('[data-role="event-photo"]');
        if (shown) read('files.get', { id: e.photo_id }).then(({ data }) => { shown.src = dataUrl(data.mime, data.data); shown.hidden = false; }).catch(() => {});
        const find = el.querySelector('[data-role="find"]');
        if (find) find.value = filter.find;
        const notCame = el.querySelector('[data-role="not-came"]');
        if (notCame) notCame.checked = filter.notCame;
        applyFilter();
        const row = wanted && el.querySelector(`[data-reg="${wanted}"]`);
        wanted = '';
        if (row) row.scrollIntoView({ block: 'center' });
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const reg = (btn) => e.registrations.find((r) => r.id === btn.dataset.id);
    const onInput = (ev) => {
      if (ev.target.dataset.role !== 'find') return;
      filter.find = ev.target.value;
      applyFilter();
    };
    const onChange = async (ev) => {
      if (ev.target.dataset.role === 'not-came') {
        filter.notCame = ev.target.checked;
        return applyFilter();
      }
      if (ev.target.dataset.role !== 'photo' || !ev.target.files[0]) return null;
      try {
        await cropPhoto(ev.target.files[0], (bytes) => write('shop_events.photo', { id: e.id, name: 'event.jpg', mime: 'image/jpeg', data: toBase64(bytes) }).then(() => {
          toast(t('sev.photo_saved'));
          load();
        }).catch((err) => toast(errorText(err), 'error')));
      } catch (err) {
        toast(errorText(err), 'error');
      }
      return null;
    };
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    const off = on(el, 'click', {
      view: (ev, btn) => {
        view = btn.dataset.view;
        keepInAddress('tab', view);
        load();
      },
      // A tick: this registration came (or, tapped again, didn't).
      came: (ev, btn) => {
        btn.disabled = true;
        write('registrations.came', { id: btn.dataset.id, came: btn.getAttribute('aria-pressed') !== 'true' }).catch((err) => toast(errorText(err), 'error')).then(load);
      },
      'all-came': async (ev, btn) => {
        const count = e.registrations.filter((r) => confirmed(r) && !r.came).length;
        if (await confirmDialog({ title: t('sev.all_came'), body: t('sev.all_came_ask', { count }), ok: t('sev.all_came') })) tapWrite(btn, () => write('registrations.came', { event_id: e.id, came: true }), load);
      },
      resend: (ev, btn) => tapWrite(btn, () => write('registrations.resend', { id: btn.dataset.id }), (reply) => {
        toast(t(reply.data.mail === 'sent' ? 'sev.mail.sent' : 'sev.mail.waiting'));
        load();
      }),
      'refund-decide': (ev, btn) => tapWrite(btn, () => write('registrations.refund_decide', { id: btn.dataset.id, decision: btn.dataset.decision }), load),
      entry: (ev, btn) => openEntry(btn.dataset.id, load),
      edit: () => Promise.all([pageAt('/shop-events'), read('event_types.list')]).then(([page, { data }]) => page.edit(e, data, load)).catch((err) => toast(errorText(err), 'error')),
      status: (ev, btn) => tapWrite(btn, () => write('shop_events.status', { id: e.id, status: btn.dataset.status, reason: null }), () => {
        toast(t('setup.saved'));
        load();
      }),
      'cancel-event': () => {
        const dialog = formDialog(t('sev.cancel_event'), formView({ submit: t('sev.cancel_event'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true, help: t('sev.cancel_help') }] }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['shop_events.status'].schema, busyLabel: t('common.saving'),
          mapValues: (v) => ({ id: e.id, status: 'cancelled', reason: v.reason }),
          onSubmit: (v) => write('shop_events.status', v),
          onSaved: () => {
            dialog.close();
            load();
          },
        });
      },
      'photo-remove': (ev, btn) => tapWrite(btn, () => write('shop_events.photo_remove', { id: e.id })).then(load),
      'copy-link': async () => {
        await navigator.clipboard.writeText(publicLink(e.id));
        toast(t('sev.link_copied'));
      },
      'add-reg': () => addRegistration(e, load),
      // Made and kept on the server (sensitive), then opened.
      download: (ev, btn) => openStoredFile(write('shop_events.export', { id: e.id }).then((reply) => reply.data[btn.dataset.kind])),
      paid: (ev, btn) => moneyStep('registrations.paid', reg(btn), load),
      'cancel-reg': (ev, btn) => cancelStep(reg(btn), load),
      refund: (ev, btn) => moneyStep('registrations.refund', reg(btn), load),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      el.removeEventListener('change', onChange);
      el.removeEventListener('input', onInput);
    };
  },
};
