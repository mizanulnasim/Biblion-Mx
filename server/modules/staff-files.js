// One staff member's record in full (rulebook 16.1): the profile, what a
// draft still needs, probation decisions, the documents by category (each
// new one replacing the earlier, which is kept as a version), and the
// photo for the record and the ID card. Documents follow the library's
// rules: a sensitive category opens only for those who may see it.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { logOpen } from '../kernel/opened.js';
import { setting } from '../kernel/settings.js';
import { missingDetails, staffView } from './staff.js';
import { mayOpen } from './file-access.js';
import { placeStored, storeFile } from './files.js';
import { checklist } from '../kernel/steps.js';
import { staffExtras } from './hr-records.js';

const fieldError = (field, code) => new AppError('VALIDATION', {}, { [field]: { code, params: {} } });
const named = (db, table, id) => (id ? (db.get(table, id) || { name: '' }).name : '');

function documents(ctx, s) {
  const { db } = ctx;
  const cats = new Map(db.all('Doc_Categories').map((c) => [c.id, c]));
  return db.all('Files').filter((f) => (f.record_ids || []).includes(s.id) && (f.status === 'active' || f.status === 'replaced') && f.kind !== 'staff_photo' && mayOpen(ctx, f))
    .map((f) => ({
      id: f.id, name: f.name, mime: f.mime, category_id: f.category_id || '', category: (cats.get(f.category_id) || { name: f.title || '' }).name,
      doc_date: f.doc_date || '', expires_on: f.expires_on || '', note: f.note || '', sensitive: Boolean(f.sensitive), current: f.status === 'active', created_at: f.created_at,
    }))
    .sort((a, b) => a.category.localeCompare(b.category) || (a.created_at < b.created_at ? 1 : -1));
}

function onboardingDocsMissing(db, staffId) {
  const o = db.all('Onboarding').find((x) => x.staff_id === staffId && x.status === 'open');
  return o ? checklist(db, 'onboarding', o.id).filter((step) => step.required && step.state === 'todo').map((step) => step.label) : [];
}

function get(ctx, { id }) {
  const { db } = ctx;
  const s = db.get('Staff', id);
  if (!s) throw new AppError('NOT_FOUND');
  const users = new Map(db.all('Users').map((u) => [u.id, u]));
  const view = staffView(ctx, s, users);
  if (ctx.can('staff.identity')) logOpen(ctx, 'Staff', s.id, s.name);
  return {
    ...view,
    department: named(db, 'Departments', s.department_id), designation: named(db, 'Designations', s.designation_id),
    employment_type: named(db, 'Employment_Types', s.employment_type_id), supervisor: named(db, 'Staff', s.supervisor_id),
    missing: missingDetails(s),
    // Documents needed at onboarding not yet in the file (rulebook 16.8).
    docs_missing: onboardingDocsMissing(db, s.id),
    // What they hold, and (for those who keep them) incidents and training naming them.
    ...(ctx.can('staff.edit') ? staffExtras(db, s.id) : { assets: staffExtras(db, s.id).assets, incidents: [], trainings: [] }),
    probation: (s.probation || []).map((p) => ({ ...p, by: (users.get(p.by) || { display_name: '' }).display_name })),
    documents: documents(ctx, s),
    // The ID card's valid-until (from the setting, counted from today).
    card_years: setting(db, 'staff.card_years'),
    shop: setting(db, 'shop.name'),
  };
}

// A document of a category: kept on the record; one of the same category
// before it is kept as an earlier version.
function addDocument(ctx, input) {
  const { db } = ctx;
  const s = db.get('Staff', input.staff_id);
  if (!s) throw new AppError('NOT_FOUND');
  const cat = db.get('Doc_Categories', input.category_id);
  if (!cat) throw fieldError('category_id', 'val.required');
  const file = storeFile(ctx, input, 'HR', [s.id]);
  for (const old of db.all('Files').filter((f) => f.id !== file.id && f.status === 'active' && f.category_id === cat.id && (f.record_ids || []).includes(s.id))) {
    db.update('Files', old, { status: 'replaced' });
  }
  const name = placeStored(file, 'staff_doc', { date: input.doc_date || file.created_at.slice(0, 10), party: s.name });
  db.update('Files', file, {
    name, kind: 'staff_doc', category_id: cat.id, sensitive: Boolean(cat.sensitive), title: cat.name, doc_date: input.doc_date || '', expires_on: input.expires_on || '', note: input.note || '',
  });
  return saved(file.id);
}

// The record's photo (also the ID card's): a picture kept on the record.
function setPhoto(ctx, input) {
  const { db } = ctx;
  const s = db.get('Staff', input.id);
  if (!s) throw new AppError('NOT_FOUND');
  if (!/^image\/(jpeg|png|webp)$/.test(input.mime)) throw fieldError('data', 'val.photo_only');
  const file = storeFile(ctx, input, 'HR', [s.id]);
  const earlier = s.photo_id ? db.get('Files', s.photo_id) : null;
  if (earlier && earlier.status === 'active') db.update('Files', earlier, { status: 'replaced' });
  const name = placeStored(file, 'staff_doc', { party: s.name, no: 'photo' });
  db.update('Files', file, { name, kind: 'staff_photo', title: 'Photo', thumb: input.thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(input.thumb) ? input.thumb : '' });
  db.update('Staff', s, { photo_id: file.id });
  return saved(s.id, { photo_id: file.id });
}

// The document categories to file a staff paper under.
function categories(ctx) {
  return { items: ctx.db.all('Doc_Categories').filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name, name_bn: c.name_bn, has_expiry: Boolean(c.has_expiry) })) };
}

export const STAFF_FILE_HANDLERS = {
  'staff.get': get,
  'staff.doc_categories': categories,
  'staff.doc.add': addDocument,
  'staff.photo': setPhoto,
};
