// "Save a paper" on the real server bundle, with made-up papers and mail:
// what the rules decide, who may open a private paper, Gemini only with a
// yes, renewal reminders, letters to answer, renewed papers, the original's
// place and the pin, and papers forwarded by email.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const at = (s, local) => { s.state.now = Date.parse(`${local}+06:00`); };

// A photo whose text the stand-in "reads".
function photo(s, who, name, text) {
  s.state.ocr[name] = text;
  return s.call(who, 'intake.upload', { name, mime: 'image/jpeg', data: b64(`jpeg bytes of ${name}`) }).data;
}

const licence = (year, no = '04-118726') => `Northtown City Office\nTRADE LICENCE\nLicence No: ${no}\nDate of issue: 1 July ${year - 1}\nValid until 30 June ${year}`;
const NOTICE = 'Office of the Tax Circle 9\nRef: TC9/2026/441\nDate: 7 December 2026\nNOTICE\nYou are asked to submit the papers within 15 days of this letter.';
const BILL = 'Fresh Dairy\nMemo No: 5521\nDate 21/11/2026\nMilk 10 x 90 = 900\nGrand Total 900';
const ownerTasks = (s) => s.call(s.owner, 'tasks.mine').data.items;
const search = (s, who, q) => s.call(who, 'search.all', { q }).data.groups.flatMap((g) => g.items.map((i) => i.title));

function day(s) {
  const d = shop();
  at(d, s);
  return d;
}

test('one step: a bill is prepared and waits for Confirm; a licence is filed at once with what the rules read', () => {
  const s = day('2026-12-08T10:00:00');
  const bill = photo(s, s.owner, 'bill.jpg', BILL);
  assert.deepEqual([bill.data.status, bill.data.kind, bill.data.amount], ['ready', 'vendor_bill', 900]);
  assert.equal(s.call(s.owner, 'money.list', {}).data.items.length, 0);
  const up = photo(s, s.owner, 'licence.jpg', licence(2027));
  const f = up.data.file;
  assert.deepEqual([up.data.status, f.kind, f.title, f.doc_no, f.doc_date, f.party, f.expires_on, f.sensitive, f.owners_only],
    ['confirmed', 'licence', 'Trade licence', '04-118726', '2026-07-01', 'Northtown City Office', '2027-06-30', true, true]);
  // The reminders to come: 30 and 7 days before.
  assert.deepEqual(up.data.reminders, ['2027-05-31', '2027-06-23']);
  // Named and placed in Drive by its kind and year.
  assert.equal(s.call(s.owner, 'files.get', { id: f.id }).data.name, '2026-07-01_LEGAL_LICENCE_04118726_NorthtownCityOffice.jpg');
});

test('a private paper is for shareholders only: list, search, open, email, its upload and its tasks', () => {
  const s = day('2026-12-08T10:00:00');
  const up = photo(s, s.manager, 'notice.jpg', NOTICE);
  // The uploader is told it is saved, and its kind, and no more.
  assert.deepEqual(up.data, { status: 'confirmed', kind: 'govt_letter', mime: 'image/jpeg', thumb: '' });
  const f = s.call(s.owner, 'files.list', {}).data.items[0];
  assert.deepEqual([f.title, f.owners_only, f.reply_by], ['Notice from Office of the Tax Circle 9', true, '2026-12-22']);
  for (const who of [s.manager, s.staff]) {
    assert.equal(s.call(who, 'files.get', { id: f.id }).error.code, 'NOT_FOUND');
    assert.equal(s.call(who, 'files.list', {}).data.items.length, 0);
    assert.deepEqual(search(s, who, 'notice'), []);
    assert.deepEqual(search(s, who, 'tax circle'), []);
  }
  assert.equal(s.call(s.manager, 'files.email', { id: f.id, to: 'someone@example.com' }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.manager, 'files.update', { id: f.id, title: 'Mine' }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.manager, 'files.remove', { id: f.id, reason: 'x' }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.manager, 'intake.get', { id: up.record_id }).error.code, 'NOT_FOUND');
  assert.equal(s.call(s.manager, 'intake.kind', { id: up.record_id, kind: 'expense' }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.manager, 'intake.list', { status: 'done' }).data.items.length, 0);
  // The same file again doesn't point a manager to the upload.
  assert.deepEqual(photo(s, s.manager, 'notice.jpg', NOTICE).error.fields.data, { code: 'val.file_exists', params: { id: '' } });
  // The task made for it names the paper: not for a manager who sees everyone's tasks.
  assert.equal(s.call(s.manager, 'tasks.list', { date: '2026-12-22' }).data.items.length, 0);
  assert.deepEqual(search(s, s.manager, 'reply'), []);
  // A shareholder finds and opens it; each opening is logged.
  assert.deepEqual(search(s, s.owner, 'tax circle').includes('Notice from Office of the Tax Circle 9'), true);
  assert.equal(s.call(s.owner, 'files.get', { id: f.id }).data.mime, 'image/jpeg');
  const log = s.call(s.owner, 'audit.list', { q: 'open', limit: 100 }).data.items;
  assert.ok(log.some((a) => a.action === 'open' && a.record_id === f.id));
});

test('a letter with a reply day makes a task for the shareholders, due that day, with the paper', () => {
  const s = day('2026-12-08T10:00:00');
  const up = photo(s, s.owner, 'notice.jpg', NOTICE);
  assert.deepEqual(up.data.task, { title: 'Reply to: Notice from Office of the Tax Circle 9', due_date: '2026-12-22' });
  // They are told at once (a task shows only near its day).
  // The day is stored as a day, so each reader sees it in their own language.
  const told = s.call(s.owner, 'notify.list', {}).data.items.find((n) => n.text.t === 'ntf.paper_reply');
  assert.deepEqual(told.text.p.date, { d: '2026-12-22' });
  at(s, '2026-12-22T09:00:00');
  const task = ownerTasks(s).find((t) => t.title.startsWith('Reply to'));
  assert.deepEqual([task.due_date, task.role, task.guide], ['2026-12-22', 'owner', [up.data.file.id]]);
});

test('what the rules cannot tell is kept "to sort" with their guess; choosing a kind files it, or makes it an entry', () => {
  const s = day('2026-12-08T10:00:00');
  const up = photo(s, s.manager, 'blurry.jpg', 'something about a loan');
  assert.deepEqual(up.data, { status: 'to_sort', kind: '', mime: 'image/jpeg', thumb: '', guess: 'bank_paper', can_ai: false });
  const listed = s.call(s.manager, 'files.list', { linked: 'to_sort' }).data.items;
  assert.deepEqual(listed.map((f) => [f.to_sort, f.guess, f.doc_id]), [[true, 'bank_paper', up.record_id]]);
  assert.equal(s.call(s.manager, 'intake.list', { status: 'open' }).data.items.length, 1);
  // Its details wait until it has a kind.
  assert.equal(s.call(s.manager, 'files.update', { id: listed[0].id, title: 'A loan paper' }).data.error.code, 'CONFLICT');
  // "Anything else": filed, and still open to those who handle uploads.
  const kept = s.call(s.manager, 'intake.kind', { id: up.record_id, kind: 'other' }).data.data;
  assert.deepEqual([kept.status, kept.file.kind, kept.file.to_sort, kept.file.owners_only], ['confirmed', 'other', false, false]);
  // A filed paper given an entry's kind becomes a prepared entry.
  const entry = s.call(s.manager, 'intake.kind', { id: up.record_id, kind: 'expense' }).data.data;
  assert.deepEqual([entry.status, entry.kind], ['ready', 'expense']);
  assert.equal(s.call(s.manager, 'files.list', {}).data.items[0].kind, 'expense');
  // A private kind: filed, and from then on for shareholders only.
  const filed = s.call(s.manager, 'intake.kind', { id: up.record_id, kind: 'bank_paper' }).data.data;
  assert.deepEqual(filed, { status: 'confirmed', kind: 'bank_paper', mime: 'image/jpeg', thumb: '' });
  assert.equal(s.call(s.manager, 'files.list', {}).data.items.length, 0);
  assert.equal(s.call(s.owner, 'files.list', {}).data.items[0].kind, 'bank_paper');
});

test('Gemini reads a paper only when asked, with a yes each time; the use is logged and the key never shown', () => {
  const s = day('2026-12-08T10:00:00');
  const up = photo(s, s.owner, 'faded.jpg', 'faded words');
  assert.equal(up.data.can_ai, false);
  // No key: not offered, and refused.
  assert.equal(s.call(s.owner, 'intake.read_ai', { id: up.record_id, consent: true }).data.error.code, 'CONFLICT');
  setSettings(s, 'reading', { 'intake.gemini_key': 'secret-key-123' });
  s.state.fetch['https://generativelanguage.googleapis.com/'] = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({ kind: 'insurance', title: 'Fire insurance policy', number: 'FP-77', party: 'Made-up Insurance', expires_on: '2027-03-31', date: '2026-04-01' }) }] } }],
  };
  assert.equal(s.call(s.owner, 'intake.result', { id: up.record_id }).data.can_ai, true);
  // Nothing was sent by the upload itself, and nothing goes without the yes.
  const sent = () => s.call(s.owner, 'audit.list', { q: 'gemini' }).data.items.filter((a) => a.action === 'gemini');
  assert.equal(s.call(s.owner, 'intake.read_ai', { id: up.record_id }).data.error.fields.consent.code, 'val.required');
  assert.equal(s.call(s.owner, 'intake.read_ai', { id: up.record_id, consent: false }).data.error.fields.consent.code, 'val.required');
  assert.equal(sent().length, 0);
  const read = s.call(s.owner, 'intake.read_ai', { id: up.record_id, consent: true }).data;
  assert.deepEqual([read.data.ai_read, read.data.status, read.data.file.kind, read.data.file.title, read.data.file.doc_no, read.data.file.expires_on],
    [true, 'confirmed', 'insurance', 'Fire insurance policy with Made-up Insurance', 'FP-77', '2027-03-31']);
  assert.deepEqual(sent().map((a) => [a.table_name, a.record_id]), [['Files', read.data.file.id]]);
  assert.ok(!JSON.stringify([read, s.call(s.owner, 'audit.list', { q: 'gemini' }).data, s.call(s.owner, 'intake.get', { id: up.record_id }).data]).includes('secret-key-123'));
  // A paper already told what it is can't be sent.
  assert.equal(s.call(s.owner, 'intake.read_ai', { id: up.record_id, consent: true }).data.error.code, 'CONFLICT');
  // An answer that names no kind leaves the paper to sort.
  s.state.fetch['https://generativelanguage.googleapis.com/'] = { candidates: [{ content: { parts: [{ text: '{"kind":"a mystery"}' }] } }] };
  const other = photo(s, s.owner, 'faded2.jpg', 'more faded words');
  const still = s.call(s.owner, 'intake.read_ai', { id: other.record_id, consent: true }).data.data;
  assert.deepEqual([still.ai_read, still.status], [false, 'to_sort']);
});

test('renewal reminders: a task 30 days and 7 days before, once each; none for a paper replaced or removed', () => {
  const s = day('2027-05-01T10:00:00');
  // Sign-ins end over the weeks between: the owner signs in again on each day.
  const on = (local) => {
    at(s, local);
    s.owner = s.call(null, 'auth.login', { username: 'owner', password: 'owner-pass' }).data.data.token;
  };
  on('2027-05-01T10:00:00');
  const up = photo(s, s.owner, 'licence.jpg', licence(2027));
  const open = () => ownerTasks(s).filter((t) => t.status === 'open' && t.title.includes('expires'));
  assert.equal(s.server.job().papers_renewal, 0);
  on('2027-05-31T10:00:00');
  assert.equal(s.server.job().papers_renewal, 1);
  assert.equal(s.server.job().papers_renewal, 0);
  assert.deepEqual(open().map((t) => [t.title, t.role, t.due_date, t.guide]), [['Trade licence expires 30 Jun 2027', 'owner', '2027-05-31', [up.data.file.id]]]);
  on('2027-06-23T10:00:00');
  assert.equal(s.server.job().papers_renewal, 1);
  assert.equal(s.server.job().papers_renewal, 0);
  assert.equal(open().length, 2);
  // No notification beside the tasks (that reminder is the staff papers' own).
  assert.equal(s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.file_expiring').length, 0);
  // The renewed licence takes its place: the old one's tasks are done, and it is reminded no more.
  const next = photo(s, s.owner, 'licence-new.jpg', licence(2028));
  assert.equal(next.data.replaced, 1);
  assert.equal(open().length, 0);
  on('2027-06-29T10:00:00');
  assert.equal(s.server.job().papers_renewal, 0);
  // A paper saved with less than 30 days left gets the one reminder that is due; a removed one none.
  const late = photo(s, s.owner, 'fire.jpg', 'Fire licence\nLicence No: F-9\nValid until 5 July 2027');
  const gone = photo(s, s.owner, 'cert.jpg', 'Certificate\nCertificate No: C-1\nValid until 6 July 2027');
  assert.equal(s.call(s.owner, 'files.remove', { id: gone.data.file.id, reason: 'Saved by mistake' }).data.status, 'saved');
  assert.equal(s.server.job().papers_renewal, 1);
  assert.equal(s.server.job().papers_renewal, 0);
  assert.deepEqual(open().map((t) => t.guide), [[late.data.file.id]]);
});

test('a renewed paper takes the earlier one\'s place; the earlier copy is kept, and "Not the same paper" undoes it', () => {
  const s = day('2026-12-08T10:00:00');
  const old = photo(s, s.owner, 'licence-2026.jpg', licence(2026)).data.file;
  const up = photo(s, s.owner, 'licence-2027.jpg', licence(2027));
  assert.equal(up.data.replaced, 1);
  const list = () => s.call(s.owner, 'files.list', {}).data.items;
  assert.deepEqual(list().map((f) => [f.id, f.earlier.map((c) => [c.id, c.expires_on])]), [[up.data.file.id, [[old.id, '2026-06-30']]]]);
  // The earlier copy still opens; the same file can't come in again.
  assert.equal(s.call(s.owner, 'files.get', { id: old.id }).data.mime, 'image/jpeg');
  assert.equal(photo(s, s.owner, 'licence-2026.jpg', licence(2026)).error.fields.data.code, 'val.file_exists');
  // A different number but the same title: a licence is renewed, so it replaces too.
  const third = photo(s, s.owner, 'licence-2028.jpg', licence(2028, '04-200001'));
  assert.deepEqual(list()[0].earlier.map((c) => c.id).sort(), [old.id, up.data.file.id].sort());
  // Two different notices are two papers.
  photo(s, s.owner, 'n1.jpg', 'NOTICE\nRef: A/1\nGovernment of Madeupland');
  photo(s, s.owner, 'n2.jpg', 'NOTICE\nRef: A/2\nGovernment of Madeupland');
  assert.equal(list().length, 3);
  // Not the same paper: the copy is its own paper again.
  assert.equal(s.call(s.manager, 'files.not_same', { id: old.id }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.owner, 'files.not_same', { id: old.id }).data.status, 'saved');
  assert.equal(list().length, 4);
  assert.deepEqual(list().find((f) => f.id === third.data.file.id).earlier.map((c) => c.id), [up.data.file.id]);
  // Removing the newest brings its earlier copy back as the paper.
  s.call(s.owner, 'files.remove', { id: third.data.file.id, reason: 'Wrong scan' });
  assert.ok(list().some((f) => f.id === up.data.file.id));
});

test('where the original is kept, and pinned papers first', () => {
  const s = day('2026-12-08T10:00:00');
  const first = photo(s, s.owner, 'licence.jpg', licence(2027)).data.file;
  at(s, '2026-12-08T11:00:00');
  photo(s, s.owner, 'notice.jpg', NOTICE);
  const ids = () => s.call(s.owner, 'files.list', {}).data.items.map((f) => f.id);
  assert.equal(ids()[1], first.id);
  const saved = s.call(s.owner, 'files.update', { ...first, records: undefined, earlier: undefined, id: first.id, version: first.version, kind: 'licence', title: first.title, original_at: 'blue file, shelf 2', pinned: true });
  assert.equal(saved.data.status, 'saved');
  const now = s.call(s.owner, 'files.list', {}).data.items[0];
  assert.deepEqual([now.id, now.pinned, now.original_at, now.sensitive], [first.id, true, 'blue file, shelf 2', true]);
  // Found by where it is kept.
  assert.deepEqual(s.call(s.owner, 'files.list', { q: 'shelf' }).data.items.map((f) => f.id), [first.id]);
});

test('papers forwarded by email: off to start; then each labelled attachment goes the upload\'s way, once', () => {
  const s = day('2026-12-08T10:00:00');
  s.state.ocr['licence.pdf'] = licence(2027);
  s.state.ocr['bill.jpg'] = BILL;
  const attach = (name, mime) => ({ name, mime, data: b64(`bytes of ${name}`) });
  s.state.gmail = [
    { id: 'T1', labels: ['Biblion papers'], messages: [{ from: 'A Sender <sender@example.com>', attachments: [attach('licence.pdf', 'application/pdf'), attach('logo.gif', 'image/gif'), attach('bill.jpg', 'image/jpeg')] }] },
    { id: 'T2', labels: ['Other'], messages: [{ from: 'x@example.com', attachments: [attach('not-ours.pdf', 'application/pdf')] }] },
  ];
  assert.equal(s.server.job().papers_mail, 0);
  assert.equal(s.call(s.manager, 'settings.reading.save', { 'intake.mail': true }).error.code, 'FORBIDDEN');
  setSettings(s, 'reading', { 'intake.mail': true });
  assert.equal(s.server.job().papers_mail, 2);
  const owner = s.call(s.owner, 'files.list', {}).data.items;
  const paper = owner.find((f) => f.kind === 'licence');
  assert.deepEqual([paper.title, paper.by_email, paper.mail_from, paper.uploaded_by], ['Trade licence', true, 'sender@example.com', '']);
  // The bill waits for someone to confirm it; a manager sees it came by email, not from whom.
  const waiting = s.call(s.manager, 'intake.list', { status: 'open' }).data.items;
  assert.deepEqual(waiting.map((d) => [d.kind, d.status, d.uploaded_by]), [['vendor_bill', 'ready', '']]);
  const seen = s.call(s.manager, 'files.list', {}).data.items;
  assert.deepEqual(seen.map((f) => [f.by_email, f.mail_from]), [[true, '']]);
  assert.equal(s.call(s.owner, 'money.list', {}).data.items.length, 0);
  // The next run marks the thread as filed, and reads nothing twice.
  assert.equal(s.server.job().papers_mail, 0);
  assert.deepEqual(s.state.gmail.map((t) => t.labels), [['Biblion papers filed'], ['Other']]);
  assert.equal(s.server.job().papers_mail, 0);
  assert.equal(s.call(s.owner, 'files.list', {}).data.items.length, 2);
});

test('papers by email: ten attachments a run; the rest the next hour', () => {
  const s = day('2026-12-08T10:00:00');
  setSettings(s, 'reading', { 'intake.mail': true, 'intake.mail_label': 'Shop papers' });
  s.state.gmail = [{
    id: 'T1', labels: ['Shop papers'],
    messages: [{ from: 'sender@example.com', attachments: Array.from({ length: 12 }, (x, i) => ({ name: `page-${i}.txt`, mime: 'text/plain', data: b64(`Made-up page ${i}`) })) }],
  }];
  assert.equal(s.server.job().papers_mail, 10);
  assert.deepEqual(s.state.gmail[0].labels, ['Shop papers']);
  assert.equal(s.server.job().papers_mail, 2);
  assert.equal(s.server.job().papers_mail, 0);
  assert.deepEqual(s.state.gmail[0].labels, ['Shop papers filed']);
  assert.equal(s.call(s.owner, 'files.list', { limit: 100 }).data.items.length, 12);
});

test('papers attached in a form: kept until saved, then filed on the record; a kept paper attached later; private and staff papers stay put; unsaved ones cleared after a day', () => {
  const s = day('2026-12-08T10:00:00');
  const users = s.call(s.owner, 'users.list', {}).data.items;
  s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id, joined_on: '2026-01-01' });
  const stage = (who, name) => s.call(who, 'files.stage', { name, mime: 'image/jpeg', data: b64(`jpeg bytes of ${name}`) }).data;
  const receipt = stage(s.staff, 'receipt.jpg');
  assert.equal(receipt.data.same, false);
  // The same photo picked twice is kept once.
  assert.deepEqual([stage(s.staff, 'receipt.jpg').record_id, stage(s.staff, 'receipt.jpg').data.same], [receipt.record_id, true]);
  const claim = s.call(s.staff, 'claims.send', { date: '2026-12-08', category_id: s.ids.milk, amount: 120, note: 'Sugar' }).data.record_id;
  // Only the one who picked it links it.
  assert.equal(s.call(s.manager, 'files.link', { record_id: claim, files: [{ id: receipt.record_id }] }).data.error.fields['files.0.id'].code, 'val.not_found');
  assert.equal(s.call(s.staff, 'files.link', { record_id: claim, files: [{ id: receipt.record_id }] }).data.status, 'saved');
  assert.equal(s.call(s.staff, 'claims.mine').data.items[0].file_id, receipt.record_id);
  // Records to attach to: one's own claims; money entries only for those who enter money.
  assert.deepEqual(s.call(s.staff, 'files.choices', { kind: 'claim' }).data.items.map((r) => r.id), [claim]);
  assert.equal(s.call(s.staff, 'files.choices', { kind: 'money' }).error.code, 'FORBIDDEN');
  // A paper kept as "Anything else" is attached later from Documents.
  const kept = photo(s, s.manager, 'sugar-memo.jpg', 'a memo for sugar');
  const file = s.call(s.manager, 'intake.kind', { id: kept.record_id, kind: 'other' }).data.data.file;
  assert.equal(s.call(s.manager, 'files.choices', { kind: 'claim', file_id: file.id }).data.paper, file.title || file.name);
  assert.equal(s.call(s.manager, 'files.link', { record_id: claim, files: [{ id: file.id }] }).data.status, 'saved');
  const filedOn = (id) => s.call(s.owner, 'files.list', { limit: 100 }).data.items.find((f) => f.id === id).records.map((r) => [r.id, r.label]);
  assert.deepEqual(filedOn(file.id), [[claim, 'Sugar']]);
  // A shareholders' private paper: the manager can't attach it; a sensitive one (staff papers, licences) stays where it was filed.
  const bank = photo(s, s.manager, 'loan.jpg', 'something about a loan');
  s.call(s.manager, 'intake.kind', { id: bank.record_id, kind: 'bank_paper' });
  const bankFile = s.call(s.owner, 'files.list', {}).data.items.find((f) => f.kind === 'bank_paper');
  assert.equal(s.call(s.manager, 'files.link', { record_id: claim, files: [{ id: bankFile.id }] }).data.error.fields['files.0.id'].code, 'val.not_found');
  const staffPaper = photo(s, s.owner, 'licence.jpg', licence(2027)).data.file;
  assert.equal(s.call(s.owner, 'files.link', { record_id: claim, files: [{ id: staffPaper.id }] }).data.error.fields['files.0.id'].code, 'val.file_sensitive');
  // A photo picked in a form never saved is cleared by the hourly job after a day.
  const left = stage(s.staff, 'left.jpg').record_id;
  assert.equal(s.server.job().staged_files, 0);
  at(s, '2026-12-09T11:00:00');
  assert.equal(s.server.job().staged_files, 1);
  assert.equal(s.call(s.owner, 'files.get', { id: left }).error.code, 'NOT_FOUND');
  assert.deepEqual(filedOn(receipt.record_id), [[claim, 'Sugar']]);
});
