// Recruitment: applicants by stage (the standard form, the CV and what
// reading it found, interviews, reference checks, moving them on), the
// onboarding checklists of new people, and Settings → Onboarding.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, errorBox, facts } from '../ui/feedback.js';
import { mountList } from '../ui/list.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { dateShort, dateShortTime, money } from '../core/format.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { tips } from '../ui/tip.js';

const STAGE = {
  new: ['jobs.stage.new', 'muted'], screening: ['jobs.stage.screening', 'muted'], interview: ['jobs.stage.interview', 'warn'],
  reference_check: ['jobs.stage.reference_check', 'warn'], selected: ['jobs.stage.selected', 'warn'], approved: ['jobs.stage.approved', 'ok'],
  onboarding: ['jobs.stage.onboarding', 'ok'], hired: ['jobs.stage.hired', 'ok'], rejected: ['jobs.stage.rejected', 'danger'], withdrawn: ['jobs.stage.withdrawn', 'muted'],
};
const MOVE = {
  screening: 'jobs.move.screening', interview: 'jobs.move.interview', reference_check: 'jobs.move.reference_check', selected: 'jobs.move.selected',
  approved: 'jobs.move.approved', onboarding: 'jobs.move.onboarding', rejected: 'jobs.move.rejected', withdrawn: 'jobs.move.withdrawn',
};
const MODE = { in_person: 'jobs.mode.in_person', phone: 'jobs.mode.phone', video: 'jobs.mode.video' };
const ADVICE = { hire: 'jobs.advice.hire', maybe: 'jobs.advice.maybe', no: 'jobs.advice.no' };
const OUTCOME = { positive: 'jobs.outcome.positive', mixed: 'jobs.outcome.mixed', negative: 'jobs.outcome.negative', no_answer: 'jobs.outcome.no_answer' };
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const SCORE = { skills: 'jobs.score.skills', communication: 'jobs.score.communication', attitude: 'jobs.score.attitude' };
const SCALE = { 1: 'reviews.scale.1', 2: 'reviews.scale.2', 3: 'reviews.scale.3', 4: 'reviews.scale.4', 5: 'reviews.scale.5' };
const SUGGEST_LABEL = {
  name: 'users.name', email: 'shop.email', phone: 'setup.phone', education: 'jobs.f.education', experience: 'jobs.f.experience',
  current_job: 'jobs.f.current_job', skills: 'hr.skills', languages: 'hr.languages', expected_salary: 'jobs.f.expected_salary',
};
const stageChip = (s) => chip(t(STAGE[s][0]), STAGE[s][1]);
const options = (map) => Object.keys(map).map((k) => ({ value: k, label: t(map[k]) }));
const scores = (i) => Object.keys(SCORE).map((k) => `${t(SCORE[k])} ${i[k]}`).join(' · ');

function recordsView(a) {
  return html`
    <h3 class="section-title">${t('jobs.cv')}</h3>
    ${a.cv_file_id ? html`<p><button type="button" class="link-btn" data-act="open-cv">${t('jobs.open_cv')}</button>${a.cv_ai ? html` <span class="muted">${t('jobs.cv_read_ai')}</span>` : ''}</p>` : ''}
    ${a.cv_suggest && Object.keys(a.cv_suggest).length ? html`<div class="notice"><p>${t('jobs.cv_found')}</p><dl class="details">${Object.entries(a.cv_suggest).map(([k, v]) => html`<dt>${t(SUGGEST_LABEL[k])}</dt><dd>${v}</dd>`)}</dl>
      <button type="button" class="btn btn-small" data-act="use-cv">${t('jobs.use_cv')}</button></div>` : ''}
    <div class="field"><label class="btn">${t(a.cv_file_id ? 'jobs.replace_cv' : 'jobs.add_cv')}<input type="file" accept="image/*,application/pdf" data-role="cv" hidden></label>
      <div class="tip-row"><label class="field-check"><input type="checkbox" data-role="cv-ai"> ${t('jobs.cv_ai')}</label>${tips(t('jobs.cv_ai_help'))}</div></div>
    <h3 class="section-title">${t('jobs.interviews')}</h3>
    ${a.interviews.length ? html`<dl class="details">${a.interviews.map((i) => html`<dt>${dateShort(i.at)}</dt>
      <dd>${i.interviewers ? t('jobs.interview_by', { mode: t(MODE[i.mode]), names: i.interviewers }) : t(MODE[i.mode])}<br><strong>${t('jobs.advice_was', { advice: t(ADVICE[i.recommendation]) })}</strong>
        <br><span class="muted">${facts(scores(i))}</span>${i.note ? html`<span class="muted">${i.note}</span>` : ''}</dd>`)}</dl>` : ''}
    <button type="button" class="btn btn-small" data-act="interview">${adds(t('jobs.add_interview'), true)}</button>
    <h3 class="section-title">${t('jobs.references')}</h3>
    ${a.references.length ? html`<dl class="details">${a.references.map((r) => html`<dt>${dateShort(r.at)}</dt>
      <dd><strong>${r.referee}</strong>${r.relation ? ` (${r.relation})` : ''}${r.phone ? html` <span class="muted">${t('jobs.ref_phone', { phone: r.phone })}</span>` : ''}
        <br>${t('jobs.ref_said', { outcome: t(OUTCOME[r.outcome]) })}${r.note ? html`<br><span class="muted">${r.note}</span>` : ''}</dd>`)}</dl>` : ''}
    <button type="button" class="btn btn-small" data-act="reference">${adds(t('jobs.add_reference'), true)}</button>
    <h3 class="section-title">${t('jobs.history')}</h3><dl class="details">${a.history.map((h) => html`<dt>${dateShortTime(h.at)}</dt>
      <dd>${stageChip(h.stage)} <span class="muted">${t('jobs.moved_by', { name: h.by })}</span>${h.note ? html`<br>“${h.note}”` : ''}</dd>`)}</dl>`;
}

function editApplicant(a, data, onDone) {
  const moves = a ? a.next.filter((n) => n !== 'approved' || data.can_approve) : [];
  const values = a ? { ...a, expected_salary: a.expected_salary ? String(a.expected_salary) : '' } : {};
  const dialog = formDialog(a ? a.name : t('jobs.add'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
      { name: 'email', label: t('shop.email'), type: 'email' },
      { name: 'blood_group', label: t('hr.blood_group'), type: 'select', placeholder: t('money.choose'), options: BLOOD.map((b) => ({ value: b, label: b })), help: t('jobs.blood_help') },
      ...(data.vacancies.length ? [{ name: 'vacancy_id', label: t('jobs.vacancy'), type: 'select', placeholder: t('jobs.no_vacancy'), options: data.vacancies.map((v) => ({ value: v.id, label: v.name })) }] : []),
      { name: 'position', label: t('jobs.position'), help: data.vacancies.length ? t('jobs.position_help') : '' },
      { name: 'source', label: t('jobs.source'), help: t('jobs.source_help') },
      { name: 'education', label: t('jobs.f.education') },
      { name: 'experience', label: t('jobs.f.experience'), type: 'textarea' },
      { name: 'current_job', label: t('jobs.f.current_job') },
      { name: 'skills', label: t('hr.skills') },
      { name: 'languages', label: t('hr.languages') },
      { name: 'expected_salary', label: t('jobs.f.expected_salary'), inputmode: 'decimal' },
      { name: 'available_from', label: t('jobs.f.available_from'), type: 'date' },
      { name: 'notes', label: t('jobs.notes'), type: 'textarea' },
    ],
    extra: a ? html`${recordsView(a)}${moves.length ? html`<div class="form-actions">${moves.map((n) => html`<button type="button" class="btn" data-move="${n}">${t(MOVE[n])}</button>`)}</div>` : ''}` : '',
  }));
  const form = dialog.querySelector('form.form');
  bindForm(form, {
    schema: ACTIONS['applicants.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: a ? a.id : null, version: a ? a.version : null, vacancy_id: v.vacancy_id || null, blood_group: v.blood_group || null, available_from: v.available_from || null }),
    onSubmit: (v) => write('applicants.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
  if (!a) return;
  const again = () => {
    dialog.close();
    onDone();
  };
  dialog.addEventListener('click', (e) => {
    const move = e.target.closest('[data-move]');
    const act = e.target.closest('[data-act]');
    if (move) {
      dialog.close();
      moveDialog(a, move.dataset.move, onDone);
    } else if (act && act.dataset.act === 'use-cv') {
      for (const [k, v] of Object.entries(a.cv_suggest)) if (form.elements[k]) form.elements[k].value = v;
    } else if (act && act.dataset.act === 'open-cv') {
      openStoredFile(a.cv_file_id);
    } else if (act && act.dataset.act === 'interview') {
      dialog.close();
      interviewDialog(a, onDone);
    } else if (act && act.dataset.act === 'reference') {
      dialog.close();
      referenceDialog(a, onDone);
    }
  });
  dialog.addEventListener('change', (e) => {
    if (e.target.dataset.role !== 'cv' || !e.target.files[0]) return;
    const file = e.target.files[0];
    const label = e.target.closest('label');
    label.setAttribute('aria-busy', 'true');
    toast(t('jobs.reading_cv'));
    (async () => {
      try {
        const image = file.type.startsWith('image/');
        const bytes = image ? (await shrinkPhoto(file)).bytes : new Uint8Array(await file.arrayBuffer());
        const reply = await write('applicants.cv', {
          id: a.id, name: image ? 'cv.jpg' : file.name, mime: image ? 'image/jpeg' : file.type, data: toBase64(bytes), ai_ok: dialog.querySelector('[data-role="cv-ai"]').checked,
        });
        if (reply.status !== 'saved') {
          const first = Object.values(reply.error.fields || {})[0];
          toast(first ? t(first.code, first.params) : t('err.server'), 'error');
          return;
        }
        toast(t(Object.keys(reply.data.suggest).length ? 'jobs.cv_read' : 'jobs.cv_kept'));
        again();
      } catch (err) {
        toast(errorText(err), 'error');
      } finally {
        label.removeAttribute('aria-busy');
      }
    })();
  });
}

// What each move asks for: the offer's salary and start date when
// approving; a reason when turning someone down or they withdraw.
function moveDialog(a, stage, onDone) {
  const fields = [];
  if (stage === 'approved') {
    fields.push(
      { name: 'offer_salary', label: t('hr.salary'), inputmode: 'decimal', required: true },
      { name: 'start_date', label: t('jobs.start_date'), type: 'date', required: true },
    );
  }
  const needsNote = stage === 'rejected' || stage === 'withdrawn';
  fields.push({ name: 'note', label: t(needsNote ? 'hr.fix_reason' : 'jobs.note'), type: 'textarea', required: needsNote });
  const dialog = formDialog(`${a.name} · ${t(MOVE[stage])}`, formView({
    submit: t(MOVE[stage]),
    values: { offer_salary: a.offer_salary ? String(a.offer_salary) : a.expected_salary ? String(a.expected_salary) : '', start_date: a.start_date || a.available_from },
    fields,
    extra: stage === 'onboarding' ? html`<p class="help">${t('jobs.onboarding_help', { salary: money(a.offer_salary || 0) })}</p>` : '',
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['applicants.stage'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ id: a.id, stage, note: v.note || null, offer_salary: v.offer_salary || null, start_date: v.start_date || null }),
    onSubmit: (v) => write('applicants.stage', v),
    onSaved: (reply) => {
      dialog.close();
      const opens = stage === 'onboarding' && reply.data.staff_id;
      toast(t('setup.saved'), 'info', { next: Boolean(opens) });
      if (opens) location.hash = `#/staff/one?id=${reply.data.staff_id}`;
      else onDone();
    },
  });
}

function interviewDialog(a, onDone) {
  const score = (name) => ({ name, label: t(SCORE[name]), type: 'select', required: true, placeholder: t('money.choose'), options: Object.keys(SCALE).map((n) => ({ value: n, label: t(SCALE[n]) })) });
  const dialog = formDialog(`${a.name} · ${t('jobs.add_interview')}`, formView({
    submit: t('common.save'),
    values: { at: new Date().toISOString().slice(0, 10), mode: 'in_person' },
    fields: [
      { name: 'at', label: t('jobs.interview_on'), type: 'date', required: true },
      { name: 'mode', label: t('jobs.mode'), type: 'select', required: true, options: options(MODE) },
      { name: 'interviewers', label: t('jobs.interviewers') },
      score('skills'), score('communication'), score('attitude'),
      { name: 'recommendation', label: t('jobs.recommendation'), type: 'select', required: true, placeholder: t('money.choose'), options: options(ADVICE) },
      { name: 'note', label: t('jobs.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['applicants.interview'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: a.id, skills: Number(v.skills) || null, communication: Number(v.communication) || null, attitude: Number(v.attitude) || null }),
    onSubmit: (v) => write('applicants.interview', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

function referenceDialog(a, onDone) {
  const dialog = formDialog(`${a.name} · ${t('jobs.add_reference')}`, formView({
    submit: t('common.save'),
    fields: [
      { name: 'referee', label: t('jobs.referee'), required: true },
      { name: 'relation', label: t('jobs.relation') },
      { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
      { name: 'outcome', label: t('jobs.outcome'), type: 'select', required: true, placeholder: t('money.choose'), options: options(OUTCOME) },
      { name: 'note', label: t('jobs.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['applicants.reference'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: a.id }),
    onSubmit: (v) => write('applicants.reference', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

// Documents needed at onboarding are done by adding them to the staff
// file; the other steps are ticked here.
function onboardingView(items) {
  if (!items.length) return '';
  return html`<section class="panel"><h2 class="section-title">${t('jobs.onboarding')}</h2>
    <ul class="waiting-list">${items.map((o) => html`<li class="check-item">
      <span class="pairs"><a href="#/staff/one?id=${o.staff.id}"><strong>${o.staff.name}</strong></a><span class="muted">${o.staff.position}</span></span>
      <span class="pairs muted"><span>${t(o.facts.sign_in ? 'jobs.fact.sign_in_yes' : 'jobs.fact.sign_in_no')}</span><span>${t(o.facts.pin ? 'jobs.fact.pin_yes' : 'jobs.fact.pin_no')}</span></span>
      ${o.steps.map((s) => (s.doc ? html`<label class="field-check"><input type="checkbox" disabled ${s.state === 'done' ? 'checked' : ''}> ${t('jobs.doc_needed', { name: s.label })}</label>`
    : html`<label class="field-check"><input type="checkbox" data-ob="${o.id}" data-step="${s.id}" ${s.state === 'done' ? 'checked' : ''}>
        ${s.label}${s.state === 'done' ? html` <span class="muted">${t('jobs.done_by', { name: s.by, time: dateShortTime(s.at) })}</span>` : ''}</label>`))}
      <a class="btn btn-small" href="#/staff/one?id=${o.staff.id}">${t('jobs.to_activate')}</a>
    </li>`)}</ul></section>`;
}

export const recruitmentPage = {
  path: '/recruitment',
  title: 'nav.recruitment',
  perm: 'recruitment.manage',
  mount(el) {
    render(el, html`<div class="onboarding-slot"></div><section class="panel"><div class="panel-head"><h2 class="section-title">${t('jobs.applicants')}</h2>
      <a href="#/recruitment/vacancies">${t('lists.vacancies')}</a></div><div class="applicants"></div></section>`);
    const slot = el.querySelector('.onboarding-slot');
    let data = { vacancies: [], can_approve: false };
    async function loadOnboarding() {
      try {
        render(slot, onboardingView((await read('onboarding.list')).data.items));
      } catch (err) {
        render(slot, errorBox(errorText(err), true));
      }
    }
    const reload = () => {
      list.reload();
      loadOnboarding();
    };
    const list = mountList(el.querySelector('.applicants'), {
      key: 'applicants',
      action: 'applicants.list',
      area: 'hr',
      searchLabel: t('jobs.search'),
      tools: html`<button type="button" class="btn btn-primary" data-act="add">${adds(t('jobs.add'))}</button>`,
      empty: t('jobs.none'),
      emptySearch: t('list.no_match'),
      filters: [{ name: 'stage', label: t('jobs.all_stages'), options: [
        { value: 'open', label: t('jobs.open') }, { value: 'hired', label: t('jobs.stage.hired') },
        { value: 'rejected', label: t('jobs.stage.rejected') }, { value: 'withdrawn', label: t('jobs.stage.withdrawn') }] }],
      initial: { stage: 'open' },
      onData: (d) => {
        data = d;
      },
      columns: [
        { label: t('users.name'), cell: (a) => html`<strong>${a.name}</strong>` },
        { label: t('jobs.position'), cell: (a) => a.position },
        { label: t('setup.phone'), cell: (a) => a.phone, kind: 'nowrap' },
        { label: t('jobs.stage'), cell: (a) => stageChip(a.stage), kind: 'nowrap' },
        { label: t('jobs.source'), cell: (a) => a.source },
      ],
      onRow: (a) => editApplicant(a, data, reload),
    });
    const offAdd = on(el.querySelector('.panel-head'), 'click', { add: () => editApplicant(null, data, reload) });
    const onTick = async (e) => {
      const box = e.target;
      if (!box.dataset.ob) return;
      await tapWrite(box, () => write('steps.tick', { list: 'onboarding', ref: box.dataset.ob, step: box.dataset.step, done: box.checked }));
      loadOnboarding();
    };
    el.addEventListener('change', onTick);
    const offArea = onArea('hr', loadOnboarding);
    loadOnboarding();
    return () => {
      list.destroy();
      offArea();
      offAdd();
      el.removeEventListener('change', onTick);
    };
  },
};

const STEP_ROWS = 15;

export const settingsOnboardingPage = {
  path: '/settings/onboarding',
  title: 'nav.settings_onboarding',
  perm: 'setup.hr',
  mount(el) {
    render(el, html`<div aria-busy="true"></div>`);
    read('settings.onboarding').then(({ data }) => {
      const values = {};
      data.steps.forEach((s, i) => {
        values[`s_${i}`] = s;
      });
      const fields = Array.from({ length: STEP_ROWS }, (x, i) => ({ name: `s_${i}`, label: t('jobs.step', { n: i + 1 }) }));
      render(el, html`<section class="panel"><p class="help">${t('jobs.steps_help')}</p>${formView({ submit: t('common.save'), values, fields })}</section>`);
      bindForm(el.querySelector('form'), {
        schema: ACTIONS['settings.onboarding.save'].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ steps: Array.from({ length: STEP_ROWS }, (x, i) => ({ label: v[`s_${i}`] })).filter((s) => s.label) }),
        onSubmit: (v) => write('settings.onboarding.save', v),
        onSaved: () => toast(t('setup.saved')),
      });
    }).catch((err) => render(el, errorBox(errorText(err), true)));
  },
};
