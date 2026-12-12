// Other HR records (rulebook 16.9), all optional: incidents and customer
// complaints (what happened, who, how serious, what was done) and training
// sessions (title, date, trainer, who attended). Assets are a setup list
// (shared/lists/lists.js). Kept by those who edit staff records.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { page } from '../kernel/paging.js';

const fieldError = (field, code) => new AppError('VALIDATION', {}, { [field]: { code, params: {} } });

// The people chosen: staff records that exist, each once.
function peopleOf(db, list, field) {
  const ids = [...new Set((list || []).map((x) => x.id))];
  if (ids.some((id) => !db.get('Staff', id))) throw fieldError(field, 'val.not_found');
  return ids;
}

const staffNames = (db, ids) => ids.map((id) => ({ id, name: (db.get('Staff', id) || { name: '' }).name }));
const byDate = (r) => `${r.date} ${r.created_at}`;
// What each list's search looks through (Search everything uses them too).
export const incidentText = (db) => (r) => `${r.title} ${r.details} ${r.customer} ${r.actions} ${staffNames(db, r.staff_ids || []).map((p) => p.name).join(' ')}`;
export const trainingText = (r) => `${r.title} ${r.trainer} ${r.note}`;

function incidents(ctx, query) {
  const { db } = ctx;
  let rows = db.all('Incidents');
  if (query.kind) rows = rows.filter((r) => r.kind === query.kind);
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  const result = page(rows, query, incidentText(db), byDate);
  return {
    ...result,
    items: result.items.map((r) => ({
      id: r.id, version: r.version, date: r.date, kind: r.kind, title: r.title, details: r.details, customer: r.customer, severity: r.severity,
      actions: r.actions, status: r.status, staff: staffNames(db, r.staff_ids || []),
    })),
  };
}

function saveIncident(ctx, input) {
  const { db } = ctx;
  const fields = {
    date: input.date, kind: input.kind, title: input.title, details: input.details || '', customer: input.kind === 'complaint' ? input.customer || '' : '',
    severity: input.severity, actions: input.actions || '', status: input.status || 'open', staff_ids: peopleOf(db, input.staff, 'staff'),
  };
  if (!input.id) return saved(db.insert('Incidents', { ...fields, entered_by: ctx.user.id }).id);
  const row = db.get('Incidents', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Incidents', row, fields, input.version);
  return saved(row.id);
}

function trainings(ctx, query) {
  const { db } = ctx;
  const result = page(db.all('Trainings'), query, trainingText, byDate);
  return {
    ...result,
    items: result.items.map((r) => ({ id: r.id, version: r.version, date: r.date, title: r.title, trainer: r.trainer, note: r.note, attendees: staffNames(db, r.attendee_ids || []) })),
  };
}

function saveTraining(ctx, input) {
  const { db } = ctx;
  const fields = { date: input.date, title: input.title, trainer: input.trainer || '', note: input.note || '', attendee_ids: peopleOf(db, input.attendees, 'attendees') };
  if (!input.id) return saved(db.insert('Trainings', { ...fields, entered_by: ctx.user.id }).id);
  const row = db.get('Trainings', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Trainings', row, fields, input.version);
  return saved(row.id);
}

// For the staff page: what a person holds, and the incidents and training
// that name them.
export function staffExtras(db, staffId) {
  return {
    assets: db.all('Assets').filter((a) => a.status === 'active' && a.holder_id === staffId).map((a) => ({ id: a.id, name: a.name, serial: a.serial })),
    incidents: db.all('Incidents').filter((r) => (r.staff_ids || []).includes(staffId)).map((r) => ({ id: r.id, date: r.date, kind: r.kind, title: r.title, status: r.status })),
    trainings: db.all('Trainings').filter((r) => (r.attendee_ids || []).includes(staffId)).map((r) => ({ id: r.id, date: r.date, title: r.title })),
  };
}

export const HR_RECORD_HANDLERS = {
  'incidents.list': incidents,
  'incidents.save': saveIncident,
  'trainings.list': trainings,
  'trainings.save': saveTraining,
};
