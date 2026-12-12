// Recruitment and onboarding (rulebook 16.8). Applicants move through the
// stages new, screening, interview, reference check, selected, approved,
// onboarding and hired (or rejected or withdrawn, with a reason), each move
// kept with who, when and a note. Approving is a shareholder's decision
// and sets the offer (salary, start date). Onboarding makes a draft staff
// record and starts its checklist: the steps from Settings and the
// documents needed at onboarding; activating the record hires them.
// Interviews (scores and a recommendation) and reference checks are
// optional records on the applicant. A CV can be uploaded and read: by
// Google's free reading, or by Gemini when the tick on that upload allows
// it; what is read is offered as suggestions for the standard form.
// Applicants' names and phones are for recruitment.manage only.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { saveSetting, setting } from '../kernel/settings.js';
import { page } from '../kernel/paging.js';
import { checklist, defineChecklist } from '../kernel/steps.js';
import { askGemini } from '../kernel/gemini.js';
import { readText } from '../platform.js';
import { newStaff } from './staff.js';
import { placeStored, storeFile } from './files.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
const ORDER = ['new', 'screening', 'interview', 'reference_check', 'selected', 'approved', 'onboarding', 'hired'];
const OPEN = ORDER.slice(0, 7);
// The standard form, filled by management (from the CV where it helps).
const FORM = ['education', 'experience', 'current_job', 'skills', 'languages', 'expected_salary', 'available_from'];

// Where an applicant can go: any later stage up to selected; approved only
// once selected; onboarding once approved; hired only by activating their
// record. Rejected or withdrawn from any open stage.
function nextOf(stage) {
  if (!OPEN.includes(stage)) return [];
  const i = ORDER.indexOf(stage);
  const ahead = i < 4 ? ORDER.slice(i + 1, 5) : { selected: ['approved'], approved: ['onboarding'], onboarding: [] }[stage];
  return [...ahead, ...(stage === 'onboarding' ? ['withdrawn'] : ['rejected', 'withdrawn'])];
}

const named = (db, table, id) => (id && db.get(table, id) ? db.get(table, id).name : '');

function applicantView(db, a, users) {
  const by = (id) => (users.get(id) || { display_name: '' }).display_name;
  return {
    id: a.id, version: a.version, name: a.name, phone: a.phone, email: a.email, blood_group: a.blood_group, position: a.position,
    vacancy_id: a.vacancy_id || '', vacancy: named(db, 'Vacancies', a.vacancy_id), source: a.source, notes: a.notes, stage: a.stage,
    history: a.history || [], offer_salary: a.offer_salary, start_date: a.start_date, staff_id: a.staff_id,
    ...Object.fromEntries(FORM.map((k) => [k, a[k] ?? ''])),
    interviews: (a.interviews || []).map((x) => ({ ...x, by: by(x.by) })), references: (a.references || []).map((x) => ({ ...x, by: by(x.by) })),
    cv_file_id: a.cv_file_id || '', cv_ai: Boolean(a.cv_ai), cv_suggest: a.cv_suggest || null,
    next: nextOf(a.stage), created_at: a.created_at,
  };
}

const FILTER = { open: (a) => OPEN.includes(a.stage), hired: (a) => a.stage === 'hired', rejected: (a) => a.stage === 'rejected', withdrawn: (a) => a.stage === 'withdrawn' };

// What the list's search looks through (Search everything uses it too).
export const applicantText = (a) => `${a.name} ${a.phone} ${a.email} ${a.position} ${a.source}`;

function list(ctx, query) {
  const { db } = ctx;
  let rows = db.all('Applicants');
  if (query.stage) rows = rows.filter(FILTER[query.stage]);
  const result = page(rows, query, applicantText);
  const users = new Map(db.all('Users').map((u) => [u.id, u]));
  return {
    ...result,
    items: result.items.map((a) => applicantView(db, a, users)),
    vacancies: db.all('Vacancies').filter((v) => v.status === 'active').map((v) => ({ id: v.id, name: v.name, designation: named(db, 'Designations', v.designation_id) })),
    can_approve: ctx.level >= 3,
  };
}

function save(ctx, input) {
  const { db } = ctx;
  const vacancy = input.vacancy_id ? db.get('Vacancies', input.vacancy_id) : null;
  if (input.vacancy_id && !vacancy) throw fieldError('vacancy_id', 'val.not_found');
  const position = input.position || (vacancy ? vacancy.name : '');
  if (!position) throw fieldError('position', 'val.required');
  const fields = {
    name: input.name, phone: (input.phone || '').replace(/[^\d+]/g, ''), position, vacancy_id: vacancy ? vacancy.id : '', source: input.source || '', notes: input.notes || '',
    email: input.email || '', blood_group: input.blood_group || '',
    ...Object.fromEntries(FORM.map((k) => [k, input[k] ?? (k === 'expected_salary' ? null : '')])),
  };
  if (!input.id) {
    const row = db.insert('Applicants', {
      ...fields, stage: 'new', history: [{ stage: 'new', at: db.nowIso, by: ctx.user.display_name, note: '' }],
      offer_salary: null, start_date: '', staff_id: '', interviews: [], references: [], cv_file_id: '', cv_ai: false, cv_suggest: null,
    });
    return saved(row.id);
  }
  const row = db.get('Applicants', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Applicants', row, fields, input.version);
  return saved(row.id);
}

// The documents needed at onboarding, as checklist steps done once the
// staff record has a current one of that category.
const neededDocs = (db) => db.all('Doc_Categories').filter((c) => c.status === 'active' && c.onboarding);

defineChecklist('onboarding', {
  perm: 'recruitment.manage',
  steps(db, id) {
    const o = db.get('Onboarding', id);
    if (!o) return [];
    const files = db.all('Files').filter((f) => f.status === 'active' && (f.record_ids || []).includes(o.staff_id));
    return [
      ...o.steps.map((label, i) => ({ id: String(i), label, manual: true })),
      ...neededDocs(db).map((c) => ({ id: `doc:${c.id}`, label: c.name, doc: true, state: files.some((f) => f.category_id === c.id) ? 'done' : 'todo' })),
    ];
  },
  // Only the documents marked needed block activating the record.
  required: (db) => new Set(neededDocs(db).map((c) => `doc:${c.id}`)),
  locked: (db, id) => (db.get('Onboarding', id) || {}).status !== 'open',
  after(ctx, id) {
    return { finished: checklist(ctx.db, 'onboarding', id).every((s) => s.state === 'done') };
  },
});

// Moves an applicant on. Approving needs a shareholder, with the offer's
// salary and start date; onboarding makes the draft staff record (with
// what the applicant gave: phone, email, blood group) and its checklist.
function stage(ctx, input) {
  const { db } = ctx;
  const a = db.get('Applicants', input.id);
  if (!a) throw new AppError('NOT_FOUND');
  if (!nextOf(a.stage).includes(input.stage)) throw new AppError('CONFLICT', { by: '' });
  const patch = { stage: input.stage };
  if (input.stage === 'approved') {
    if (ctx.level < 3) throw new AppError('FORBIDDEN');
    if (!input.offer_salary) throw fieldError('offer_salary', 'val.required');
    if (!input.start_date) throw fieldError('start_date', 'val.required');
    Object.assign(patch, { offer_salary: input.offer_salary, start_date: input.start_date });
  }
  if ((input.stage === 'rejected' || input.stage === 'withdrawn') && !input.note) throw fieldError('note', 'val.required');
  if (input.stage === 'onboarding') {
    if (!ctx.can('staff.edit')) throw new AppError('FORBIDDEN');
    const vacancy = a.vacancy_id ? db.get('Vacancies', a.vacancy_id) : null;
    const staff = newStaff(db, {
      name: a.name, phone: a.phone, email: a.email || '', blood_group: a.blood_group || '', position: a.position, joined_on: a.start_date, status: 'draft', salary: a.offer_salary || 0,
      designation_id: vacancy ? vacancy.designation_id || '' : '', skills: a.skills || '', languages: a.languages || '',
    });
    patch.staff_id = staff.id;
    db.insert('Onboarding', { staff_id: staff.id, steps: setting(db, 'onboarding.steps'), status: 'open', done_at: '' });
    // The CV goes with them to their staff file.
    const cv = a.cv_file_id ? db.get('Files', a.cv_file_id) : null;
    if (cv) db.update('Files', cv, { record_ids: [...new Set([...(cv.record_ids || []), staff.id])] });
  }
  // Withdrawn while onboarding: the draft record and its checklist end.
  if (input.stage === 'withdrawn' && a.stage === 'onboarding') {
    const staff = db.get('Staff', a.staff_id);
    if (staff && staff.status === 'draft') db.update('Staff', staff, { status: 'left', left_on: db.nowIso.slice(0, 10) });
    const o = db.all('Onboarding').find((x) => x.staff_id === a.staff_id && x.status === 'open');
    if (o) db.update('Onboarding', o, { status: 'cancelled', done_at: db.nowIso });
  }
  if (input.note) db.setReason(input.note);
  patch.history = [...(a.history || []), { stage: input.stage, at: db.nowIso, by: ctx.user.display_name, note: input.note || '' }];
  db.update('Applicants', a, patch);
  return saved(a.id, { staff_id: patch.staff_id || '' });
}

// Optional records: an interview (time, mode, interviewers, a 1–5 score
// for each point, a recommendation) and a reference check (referee,
// outcome).
function addInterview(ctx, input) {
  const { db } = ctx;
  const a = db.get('Applicants', input.id);
  if (!a) throw new AppError('NOT_FOUND');
  const entry = {
    at: input.at, mode: input.mode, interviewers: input.interviewers || '', skills: input.skills, communication: input.communication, attitude: input.attitude,
    recommendation: input.recommendation, note: input.note || '', by: ctx.user.id,
  };
  db.update('Applicants', a, { interviews: [...(a.interviews || []), entry] });
  return saved(a.id);
}

function addReference(ctx, input) {
  const { db } = ctx;
  const a = db.get('Applicants', input.id);
  if (!a) throw new AppError('NOT_FOUND');
  const entry = { referee: input.referee, relation: input.relation || '', phone: input.phone || '', outcome: input.outcome, note: input.note || '', at: db.nowIso, by: ctx.user.id };
  db.update('Applicants', a, { references: [...(a.references || []), entry] });
  return saved(a.id);
}

const AI_CV = 'Read this CV. Reply with JSON only: {"name":"","email":"","phone":"","education":"","experience":"","current_job":"","skills":"","languages":"","expected_salary":number}. '
  + 'Keep each answer short (education: the highest; experience: years and where). Use "" or null when not shown.';
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

// What the free reading finds without Gemini: an email and a mobile number.
function plainSuggestions(text) {
  const flat = text.replace(/[\s-]/g, '');
  return { email: (text.match(EMAIL) || [''])[0], phone: (flat.match(PHONE) || [''])[0].replace(/^\+?88/, '') };
}

const SUGGESTED = ['name', 'email', 'phone', 'education', 'experience', 'current_job', 'skills', 'languages', 'expected_salary'];

// The CV, kept as uploaded (sensitive: staff papers rules), then read.
function uploadCv(ctx, input) {
  const { db } = ctx;
  const a = db.get('Applicants', input.id);
  if (!a) throw new AppError('NOT_FOUND');
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(input.mime)) throw fieldError('data', 'val.cv_type');
  const file = storeFile(ctx, input, 'HR', [a.id, ...(a.staff_id ? [a.staff_id] : [])]);
  let found = input.ai_ok ? askGemini(db, file, AI_CV) : null;
  if (!found) {
    let text = '';
    try {
      text = readText(file.drive_id, input.mime);
    } catch {
      // Not readable: no suggestions.
    }
    found = plainSuggestions(text);
  }
  const name = placeStored(file, 'cv', { date: file.created_at.slice(0, 10), party: a.name });
  // Filed under the staff papers' CV category when there is one, so it
  // counts for onboarding once they join.
  const category = db.all('Doc_Categories').find((c) => c.status === 'active' && /^cv$/i.test(String(c.name).trim()));
  db.update('Files', file, { name, kind: 'cv', title: 'CV', sensitive: true, category_id: category ? category.id : '' });
  const earlier = a.cv_file_id ? db.get('Files', a.cv_file_id) : null;
  if (earlier && earlier.status === 'active') db.update('Files', earlier, { status: 'replaced' });
  const suggest = Object.fromEntries(SUGGESTED.map((k) => [k, found[k] ?? '']).filter(([k, v]) => v !== '' && v !== null && String(v) !== String(a[k] ?? '')));
  if (suggest.expected_salary !== undefined) suggest.expected_salary = Number(suggest.expected_salary) || '';
  db.update('Applicants', db.get('Applicants', a.id), { cv_file_id: file.id, cv_ai: Boolean(input.ai_ok), cv_suggest: suggest });
  return saved(a.id, { suggest });
}

// Approving is waiting for a shareholder (on Home and in notifications).
export function applicantsToApprove(ctx) {
  if (ctx.level < 3 || !ctx.can('recruitment.manage')) return [];
  return ctx.db.all('Applicants').filter((a) => a.stage === 'selected');
}

// Open onboarding, with what the app already knows about each new person.
function onboarding(ctx) {
  const { db } = ctx;
  const rows = db.all('Onboarding').filter((o) => o.status === 'open');
  return {
    items: rows.map((o) => {
      const staff = db.get('Staff', o.staff_id);
      return {
        id: o.id, version: o.version, steps: checklist(db, 'onboarding', o.id),
        staff: { id: staff.id, name: staff.name, position: staff.position, joined_on: staff.joined_on, status: staff.status },
        facts: { sign_in: Boolean(staff.user_id), pin: Boolean(staff.pin_hash) },
      };
    }),
  };
}

function readSettings(db) {
  return { steps: setting(db, 'onboarding.steps') };
}

function saveSettings(ctx, input) {
  saveSetting(ctx.db, 'onboarding.steps', input.steps.map((s) => s.label).filter(Boolean));
  return saved(null, readSettings(ctx.db));
}

export const RECRUITMENT_HANDLERS = {
  'applicants.list': list,
  'applicants.save': save,
  'applicants.stage': stage,
  'applicants.interview': addInterview,
  'applicants.reference': addReference,
  'applicants.cv': uploadCv,
  'onboarding.list': onboarding,
  'settings.onboarding': (ctx) => readSettings(ctx.db),
  'settings.onboarding.save': saveSettings,
};
