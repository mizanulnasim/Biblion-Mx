// The activity log: every change, who made it and when. Read-only.

import { html } from '../ui/html.js';
import { mountList } from '../ui/list.js';
import { formDialog } from '../ui/dialog.js';
import { t } from '../core/i18n.js';
import { dateShort, dateShortTime, dateTime } from '../core/format.js';
import { read } from '../core/api.js';

const ACTION_LABELS = {
  'setup.owner': 'activity.do.setup',
  'auth.login': 'activity.do.login',
  'auth.logout': 'activity.do.logout',
  'auth.password': 'activity.do.password',
  'me.settings': 'activity.do.settings',
  'users.save': 'activity.do.user_save',
  open: 'activity.do.open',
  gemini: 'activity.do.gemini',
};

// A change with no wording of its own is named from its code: what it is
// about (the code's first word), then what was done (its last).
const ON = {
  list: 'activity.on.list', settings: 'activity.on.settings', setup: 'activity.on.setup', auth: 'activity.on.auth', sessions: 'activity.on.sessions',
  me: 'activity.on.me', notify: 'activity.on.notify', users: 'activity.on.users', roles: 'activity.on.roles', saved: 'activity.on.saved',
  backup: 'activity.on.backup', archive: 'activity.on.archive', cleanup: 'activity.on.cleanup', job: 'activity.on.job', month: 'activity.on.month',
  shares: 'activity.on.shares', shareholders: 'activity.on.shareholders', money: 'activity.on.money', claims: 'activity.on.claims',
  shift: 'activity.on.shift', books: 'activity.on.books', start: 'activity.on.start', intake: 'activity.on.intake', files: 'activity.on.files',
  stars: 'activity.on.stars', event_types: 'activity.on.event_types', shop_events: 'activity.on.shop_events',
  registrations: 'activity.on.registrations', gate: 'activity.on.gate', public: 'activity.on.public', promotions: 'activity.on.promotions',
  customers: 'activity.on.customers', members: 'activity.on.members', loyalty: 'activity.on.loyalty', bookings: 'activity.on.bookings',
  cafe: 'activity.on.cafe', closing: 'activity.on.closing', steps: 'activity.on.steps', staff: 'activity.on.staff',
  attendance: 'activity.on.attendance', checks: 'activity.on.checks', rota: 'activity.on.rota', holidays: 'activity.on.holidays',
  leave: 'activity.on.leave', payroll: 'activity.on.payroll', salary: 'activity.on.salary', tasks: 'activity.on.tasks', reports: 'activity.on.reports',
  separation: 'activity.on.separation', letters: 'activity.on.letters', docs: 'activity.on.docs', reviews: 'activity.on.reviews',
  staff_records: 'activity.on.staff_records', incidents: 'activity.on.incidents', trainings: 'activity.on.trainings',
  applicants: 'activity.on.applicants', onboarding: 'activity.on.onboarding',
};
const DID = {
  save: 'activity.did.save', remove: 'activity.did.remove', cancel: 'activity.did.cancel', decide: 'activity.did.decide', add: 'activity.did.add',
  close: 'activity.did.close', confirm: 'activity.did.confirm', withdraw: 'activity.did.withdraw', approve: 'activity.did.approve',
  reject: 'activity.did.reject', reopen: 'activity.did.reopen', complete: 'activity.did.complete', adjust: 'activity.did.adjust',
  start: 'activity.did.start', send: 'activity.did.send', pay: 'activity.did.pay', issue: 'activity.did.issue', fix: 'activity.did.fix',
  punch: 'activity.did.punch', restore: 'activity.did.restore', reset: 'activity.did.reset', backup: 'activity.did.backup',
  apply: 'activity.did.apply', update: 'activity.did.update', create: 'activity.did.create', removed: 'activity.did.remove',
  submit: 'activity.did.send', email: 'activity.did.send', now: 'activity.did.backup', photo_remove: 'activity.did.remove',
  accept: 'activity.did.approve', change: 'activity.did.update', set: 'activity.did.save', record: 'activity.did.save', new: 'activity.did.create',
  register: 'activity.did.add',
};

function actionName(code) {
  if (ACTION_LABELS[code]) return t(ACTION_LABELS[code]);
  const words = code.split('.');
  const on = ON[words[0]];
  const did = words.length > 1 && DID[words[words.length - 1]];
  if (!on) return code;
  return did ? t('activity.do.of', { thing: t(on), what: t(did) }) : t(on);
}

const TABLE_LABELS = { Users: 'activity.table.users', Files: 'activity.table.files', Payslips: 'activity.table.payslips', Staff: 'activity.table.staff' };

// A table with no name in words is left to its record's code.
const tableName = (key) => (TABLE_LABELS[key] ? t(TABLE_LABELS[key]) : '');

function changeText(value) {
  if (value === null || value === undefined || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function showEntry(entry) {
  const fields = Object.keys(entry.after || {});
  formDialog(actionName(entry.action), html`
    <dl class="details">
      <dt>${t('activity.when')}</dt><dd>${dateTime(entry.at)}</dd>
      <dt>${t('activity.who')}</dt><dd>${entry.user_name}</dd>
      <dt>${t('activity.record')}</dt><dd><span>${tableName(entry.table_name)}</span> <code>${entry.record_id}</code></dd>
      ${entry.reason ? html`<dt>${t('activity.reason')}</dt><dd>${entry.reason}</dd>` : ''}
    </dl>
    ${fields.length ? html`<table class="table changes">
      <thead><tr><th scope="col">${t('activity.field')}</th><th scope="col">${t('activity.before')}</th><th scope="col">${t('activity.after')}</th></tr></thead>
      <tbody>${fields.map((f) => html`<tr>
        <td data-label="${t('activity.field')}" class="code">${f}</td>
        <td data-label="${t('activity.before')}">${changeText(entry.before ? entry.before[f] : null)}</td>
        <td data-label="${t('activity.after')}">${changeText(entry.after[f])}</td>
      </tr>`)}</tbody>
    </table>` : ''}`);
}

export const activityPage = {
  path: '/activity',
  title: 'nav.activity',
  perm: 'audit.view',
  mount(el) {
    let list = null;
    let gone = false;
    // The archives (older activity moved to Drive) are a filter: none
    // chosen is the log itself.
    read('audit.archives').then(({ data }) => data, () => []).then((archives) => {
      if (gone) return;
      list = mountList(el, {
        key: 'activity',
        action: 'audit.list',
        area: 'core',
        filters: archives.length ? [{
          name: 'archive', label: t('activity.recent'),
          options: archives.map((a) => ({ value: a.id, label: t('activity.archived', { from: dateShort(a.from, true), to: dateShort(a.to, true), count: a.rows }) })),
        }] : [],
        searchLabel: t('activity.search'),
        empty: t('activity.empty'),
        emptySearch: t('list.no_match'),
        columns: [
          { label: t('activity.when'), cell: (a) => dateShortTime(a.at), kind: 'nowrap' },
          { label: t('activity.who'), cell: (a) => a.user_name },
          { label: t('activity.what'), cell: (a) => html`<span title="${a.action}">${actionName(a.action)}</span>` },
          { label: t('activity.record'), cell: (a) => html`${tableName(a.table_name)} <code>${a.record_id}</code>`, kind: 'code' },
        ],
        onRow: showEntry,
      });
    });
    return () => {
      gone = true;
      if (list) list.destroy();
    };
  },
};
