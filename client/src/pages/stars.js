// Biblion Stars: managers and staff ranked together for a month, by points
// for tasks done (more on time), working days (on time or late, absences
// taken away) and reviews; badges and tiers; the months kept with their
// winners, and a shareholder deciding a winner's reward.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { count, money, monthLabel } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const TIER = { gold: 'stars.tier.gold', silver: 'stars.tier.silver', bronze: 'stars.tier.bronze' };
const BADGE = {
  perfect_attendance: 'stars.badge.perfect_attendance', on_time_ace: 'stars.badge.on_time_ace', top_review: 'stars.badge.top_review', task_master: 'stars.badge.task_master',
};
const DECISION = { recognition: 'stars.decision.recognition', bonus: 'stars.decision.bonus', gift: 'stars.decision.gift' };

// A board this long gets a search of its own, as other lists do.
const FIND_FROM = 8;

// A row's fold spans the name and the points: its arrow at the row's end.
function rowView(r) {
  return html`<li class="star-row ${r.rank <= 3 && r.total ? `podium-${r.rank}` : ''}">
    <span class="star-rank">${count(r.rank)}</span>
    <div class="star-who"><strong>${r.name}</strong>
      <div class="star-badges">${r.position ? html`<span class="muted">${r.position}</span>` : ''}${r.manager ? chip(t('stars.manager'), 'muted') : ''}${r.tier ? html`<span class="tier tier-${r.tier}">${t(TIER[r.tier])}</span>` : ''}${r.badges.map((b) => chip(t(BADGE[b]), 'ok'))}</div></div>
    <span class="star-points">${t('stars.points', { count: r.total })}</span>
    <details style="grid-column:2/-1"><summary>${t('stars.how')}</summary>
        <dl class="slip">
          <dt>${t('stars.part.tasks', { count: r.counts.tasks })}</dt><dd>${count(r.parts.tasks)}</dd>
          <dt>${t('stars.part.on_time', { count: r.counts.on_time })}</dt><dd>${count(r.parts.on_time)}</dd>
          <dt>${t('stars.part.attendance', { present: r.counts.present, late: r.counts.late, absent: r.counts.absent })}</dt><dd>${count(r.parts.attendance)}</dd>
          <dt>${t('stars.part.reviews')}</dt><dd>${count(r.parts.reviews)}</dd>
        </dl></details>
  </li>`;
}

function view(d) {
  const w = d.weights;
  return html`
    ${d.can_decide ? html`<p class="notice notice-warn">${t('stars.decide_notice')} <button type="button" class="btn btn-small" data-act="decide">${t('stars.decide')}</button></p>` : ''}
    <section class="panel"><div class="panel-head"><h2 class="section-title">${icon('star')} ${t('stars.title', { month: monthLabel(d.month) })}</h2>
        ${d.live ? chip(t('stars.live'), 'ok') : chip(t('stars.final'), 'muted')}</div>
      <div class="list-bar">${d.board.length >= FIND_FROM ? html`<label class="search"><input type="search" data-role="find" placeholder="${t('stars.find')}" aria-label="${t('stars.find')}"></label>` : ''}
        <label class="field-inline">${t('hr.month')} <input type="month" value="${d.month}" data-role="month"></label></div>
      ${d.board.length ? html`<ol class="star-board">${d.board.map(rowView)}</ol>` : emptyState(t('stars.empty'))}
      <p class="help">${t('stars.rules', w)}</p></section>
    ${d.months.length ? html`<section class="panel"><h2 class="section-title">${t('stars.past')}</h2><ul class="home-lines">${d.months.map((m) => html`<li>
      <span class="pairs"><a href="#/stars?month=${m.month}">${monthLabel(m.month)}</a>${m.winner ? html`<strong>${t('stars.won_by', { name: m.winner })}</strong>` : html`<span>${t('stars.no_winner')}</span>`}</span>
      ${m.decision ? html`<span class="muted">${facts(`${t('stars.given', { what: t(DECISION[m.decision]) })}${m.amount ? ` · ${money(m.amount)}` : ''}${m.note ? ` · ${m.note}` : ''}`)}</span>` : ''}</li>`)}</ul></section>` : ''}`;
}

// A shareholder decides what the month's winner gets.
function decide(month, onDone) {
  const dialog = formDialog(t('stars.decide'), formView({
    submit: t('common.save'),
    values: { decision: 'recognition' },
    fields: [
      { name: 'decision', label: t('stars.decision'), type: 'select', required: true, options: Object.keys(DECISION).map((k) => ({ value: k, label: t(DECISION[k]) })) },
      { name: 'amount', label: t('stars.bonus_amount'), inputmode: 'decimal', help: t('stars.bonus_help') },
      { name: 'note', label: t('money.field.note'), help: t('stars.note_help') },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['stars.decide'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ month, decision: v.decision, amount: v.decision === 'bonus' ? v.amount || null : null, note: v.note || null }),
    onSubmit: (v) => write('stars.decide', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

export const starsPage = {
  path: '/stars',
  title: 'nav.stars',
  mount(el, { query }) {
    let data = null;
    async function load() {
      try {
        data = (await read('stars.board', query.month ? { month: query.month } : {})).data;
        render(el, view(data));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const onChange = (e) => {
      if (e.target.dataset.role === 'month' && e.target.value) location.hash = `#/stars?month=${e.target.value}`;
    };
    // What is typed hides the people whose name lacks it.
    const onFind = (e) => {
      if (e.target.dataset.role !== 'find') return;
      const words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
      for (const row of el.querySelectorAll('.star-row')) row.hidden = !words.every((w) => row.querySelector('strong').textContent.toLowerCase().includes(w));
    };
    el.addEventListener('change', onChange);
    el.addEventListener('input', onFind);
    const off = on(el, 'click', { decide: () => decide(data.month, load) });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      el.removeEventListener('change', onChange);
      el.removeEventListener('input', onFind);
    };
  },
};
