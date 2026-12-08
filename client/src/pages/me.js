// My settings: language, theme and accent colour, notifications and
// reminders, and what Home shows (kept with the person, so they follow them
// to any device), and changing the password.

import { html, render } from '../ui/html.js';
import { bindForm, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { getLang, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can, device, getState, setState } from '../core/state.js';
import { applyLook } from '../core/look.js';
import { mountSessions } from '../ui/sessions.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { SETTINGS } from '../../../shared/schema/settings.js';
import { headed } from '../ui/tip.js';

function displayForm(settings) {
  return formView({
    submit: t('common.save'),
    values: settings,
    fields: [
      { name: 'lang', label: t('me.language'), type: 'select', required: true, options: [{ value: 'en', label: 'English' }, { value: 'bn', label: 'বাংলা' }] },
      {
        name: 'theme', label: t('me.theme'), type: 'select', required: true,
        options: [
          { value: 'system', label: t('me.theme_system') },
          { value: 'light', label: t('me.theme_light') },
          { value: 'dark', label: t('me.theme_dark') },
        ],
      },
      { name: 'accent', label: t('me.accent'), type: 'color', required: true, help: t('me.accent_help') },
    ],
  });
}

const choicesOf = (key) => Object.entries(SETTINGS[key].choices).map(([value, label]) => ({ value, label: t(label) }));

// Email (new notifications every hour, and for shareholders the daily
// warnings and the month's reports), the parts muted, and task reminders.
function notifyForm(settings) {
  return formView({
    submit: t('common.save'),
    values: { email: settings['notify.email'], enabled: settings['notify.email_enabled'], muted: settings['notify.muted'], remind_hours: String(settings['tasks.remind_hours']) },
    fields: [
      { name: 'enabled', label: t('me.notify_daily'), type: 'checkbox', help: t(getState().meta.user.level >= 3 ? 'me.notify_email_help' : 'me.notify_staff_help') },
      { name: 'email', label: t('me.notify_email'), inputmode: 'email' },
      { name: 'muted', label: t('me.notify_muted'), type: 'checks', options: choicesOf('notify.muted'), help: t('me.notify_muted_help') },
      { name: 'remind_hours', label: t('me.remind_hours'), inputmode: 'numeric', help: t('me.remind_hours_help') },
    ],
  });
}

// Home: the sections hidden, and the punch buttons (for people who punch).
function homeForm(settings) {
  return formView({
    submit: t('common.save'),
    values: { hidden: settings['home.hidden'], controls: settings['attendance.home_controls'] },
    fields: [
      { name: 'hidden', label: t('me.home_hidden'), type: 'checks', options: choicesOf('home.hidden') },
      ...(getState().meta.staff ? [{ name: 'controls', label: t('me.home_controls'), type: 'checkbox' }] : []),
    ],
  });
}

function passwordForm() {
  return formView({
    submit: t('me.change_password'),
    fields: [
      { name: 'current', label: t('me.current_password'), type: 'password', autocomplete: 'current-password', required: true },
      { name: 'next', label: t('me.new_password'), type: 'password', help: t('setup.password_help'), autocomplete: 'new-password', required: true },
    ],
  });
}

// My details: the staff number, and phone, email and address; a change
// waits for a manager.
function detailsView(d) {
  return html`<details class="panel fold" data-fold="details"><summary><h2 class="section-title">${t('me.details')}</h2></summary>
    ${d.number ? html`<p style="margin-bottom:var(--space-4)">${t('me.staff_number', { number: d.number })}</p>` : ''}
    ${d.waiting ? html`<p class="notice notice-warn">${t('me.details_waiting')}</p>` : ''}
    ${d.rejected ? html`<p class="notice">${t('me.details_rejected', { note: d.rejected.decide_note })}</p>` : ''}
    ${d.allowed ? formView({
      submit: t('me.details_send'),
      values: d.waiting || d,
      fields: [
        { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
        { name: 'email', label: t('shop.email'), inputmode: 'email' },
        { name: 'address', label: t('hr.address'), type: 'textarea' },
      ],
    }) : html`<p class="muted">${t('me.details_ask')}</p>`}
    ${headed(t('me.extras'), t('me.extras_help'), true)}
    <div data-slot="extras">${formView({
    submit: t('common.save'), values: d,
    fields: [
      { name: 'phone2', label: t('hr.phone2'), inputmode: 'tel' },
      { name: 'skills', label: t('hr.skills'), type: 'textarea' },
      { name: 'languages', label: t('hr.languages') },
      { name: 'computer_skills', label: t('hr.computer_skills') },
    ],
  })}</div></details>`;
}

function mountDetails(slot) {
  const draw = (d) => {
    render(slot, detailsView(d));
    // Second phone and skills: saved at once.
    bindForm(slot.querySelector('[data-slot="extras"] form.form'), {
      schema: ACTIONS['staff.my_extras'].schema,
      busyLabel: t('common.saving'),
      onSubmit: (v) => write('staff.my_extras', v),
      onSaved: () => toast(t('me.saved')),
    });
    // The contact details form comes first, when changes are allowed.
    const form = d.allowed ? slot.querySelector('form.form') : null;
    if (!form) return;
    bindForm(form, {
      schema: ACTIONS['staff.my_details.save'].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, email: v.email || null }),
      onSubmit: (v) => write('staff.my_details.save', v, { label: t('me.details') }),
      onSaved: (reply) => {
        toast(t(reply.status === 'queued' ? 'me.details_queued' : 'me.details_sent'));
        read('staff.my_details').then((r) => draw(r.data));
      },
    });
  };
  read('staff.my_details').then((r) => draw(r.data)).catch(() => render(slot, ''));
}

export const mePage = {
  path: '/me',
  title: 'nav.me',
  mount(el) {
    const keep = (reply) => {
      setState({ meta: reply.data });
      device.set('meta', reply.data);
      toast(t('me.saved'));
    };
    const draw = () => {
      // Each part folds; what was open stays open when the page is drawn again.
      const shown = [...el.querySelectorAll('details.fold')];
      const open = new Set(shown.length ? shown.filter((d) => d.open).map((d) => d.dataset.fold) : ['display']);
      render(el, html`
        <details class="panel fold" data-fold="display" ${open.has('display') ? 'open' : ''}><summary><h2 class="section-title">${t('me.display')}</h2></summary><div data-slot="display">${displayForm(getState().meta.settings)}</div></details>
        <details class="panel fold" data-fold="notify" ${open.has('notify') ? 'open' : ''}><summary><h2 class="section-title">${t('me.notify')}</h2></summary><div data-slot="notify">${notifyForm(getState().meta.settings)}</div></details>
        <details class="panel fold" data-fold="home" ${open.has('home') ? 'open' : ''}><summary><h2 class="section-title">${t('me.home')}</h2></summary><div data-slot="home">${homeForm(getState().meta.settings)}</div></details>
        ${can('self.staff') ? html`<div data-slot="details"></div>` : ''}
        <details class="panel fold" data-fold="signins" ${open.has('signins') ? 'open' : ''}><summary><h2 class="section-title">${t('signins.title')}</h2></summary><div data-slot="signins"></div></details>
        <details class="panel fold" data-fold="password" ${open.has('password') ? 'open' : ''}><summary><h2 class="section-title">${t('me.password')}</h2></summary>
          ${can('me.password') ? html`<div data-slot="password">${passwordForm()}</div>` : html`<p>${t('me.password_ask')}</p>`}</details>`);

      bindForm(el.querySelector('[data-slot="display"] form'), {
        schema: ACTIONS['me.settings'].schema,
        busyLabel: t('common.saving'),
        onSubmit: (values) => write('me.settings', values),
        onSaved: (reply) => {
          const meta = reply.data;
          setState({ meta });
          device.set('meta', meta);
          applyLook(meta.settings);
          if (meta.settings.lang !== getLang()) {
            // The app starts again in the new language.
            device.set('lang', meta.settings.lang);
            location.reload();
            return;
          }
          toast(t('me.saved'));
        },
      });

      bindForm(el.querySelector('[data-slot="notify"] form'), {
        schema: ACTIONS['me.notify'].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ email: v.email || null, enabled: Boolean(v.enabled), muted: v.muted || [], remind_hours: v.remind_hours || null }),
        onSubmit: (values) => write('me.notify', values),
        onSaved: keep,
      });

      bindForm(el.querySelector('[data-slot="home"] form'), {
        schema: ACTIONS['me.settings'].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ 'home.hidden': v.hidden || [], 'attendance.home_controls': getState().meta.staff ? Boolean(v.controls) : null }),
        onSubmit: (values) => write('me.settings', values),
        onSaved: keep,
      });

      if (can('self.staff')) mountDetails(el.querySelector('[data-slot="details"]'));
      mountSessions(el.querySelector('[data-slot="signins"]'));

      // Only for people allowed to change their own password.
      const pw = el.querySelector('[data-slot="password"] form');
      if (!pw) return;
      bindForm(pw, {
        schema: ACTIONS['auth.password'].schema,
        busyLabel: t('common.saving'),
        onSubmit: (values) => write('auth.password', values),
        onSaved: () => {
          pw.reset();
          toast(t('me.password_changed'));
        },
      });
    };
    draw();
  },
};
