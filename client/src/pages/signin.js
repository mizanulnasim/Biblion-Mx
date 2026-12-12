// Sign-in, and the one-time first-owner setup shown before anyone exists.

import { html, render } from '../ui/html.js';
import { formView, bindForm } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { write } from '../core/api.js';
import { device } from '../core/state.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

function frame(title, intro, form) {
  return html`
    <div class="auth">
      <div class="auth-card">
        <img class="auth-logo" src="assets/biblion-logo.png" alt="Biblion">
        <h1 class="auth-title">${title}</h1>
        ${intro ? html`<p class="muted">${intro}</p>` : ''}
        ${form}
      </div>
    </div>`;
}

// This device: a random id the app keeps, and what it is ("Phone · Chrome")
// for Active sign-ins.
function thisDevice() {
  let id = device.get('deviceId');
  if (!id) {
    id = crypto.randomUUID();
    device.set('deviceId', id);
  }
  const ua = navigator.userAgent;
  const kind = /Mobi|Android|iPhone/.test(ua) ? t('signin.phone') : /iPad|Tablet/.test(ua) ? t('signin.tablet') : t('signin.computer');
  const browser = (/(Edg|OPR|Firefox|Chrome|Safari)\//.exec(ua) || [])[1] || '';
  return { device_id: id, device: [kind, { Edg: 'Edge', OPR: 'Opera' }[browser] || browser].filter(Boolean).join(' · ') };
}

export function showSignIn(root, { onSignedIn }) {
  render(root, frame(t('signin.title'), '', formView({
    submit: t('signin.submit'),
    fields: [
      { name: 'username', label: t('signin.username'), autocomplete: 'username', required: true },
      { name: 'password', label: t('signin.password'), type: 'password', autocomplete: 'current-password', required: true },
    ],
    // An owner's new device: the code emailed to them.
    extra: html`<div class="field" data-role="code" hidden><label for="f-code">${t('signin.code')}</label>
      <input id="f-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><p class="field-error" id="f-code-err"></p></div>`,
  })));
  const form = root.querySelector('form');
  bindForm(form, {
    schema: ACTIONS['auth.login'].schema,
    busyLabel: t('signin.busy'),
    guard: false,
    mapValues: (v) => ({ username: v.username, password: v.password, ...(v.code ? { code: v.code.trim() } : {}) }),
    onSubmit: async (values) => {
      const reply = await write('auth.login', { ...values, ...thisDevice() });
      if (reply.status === 'rejected' && reply.error.code === 'DEVICE_CODE') {
        const box = form.querySelector('[data-role=code]');
        box.hidden = false;
        box.querySelector('input').focus();
      }
      return reply;
    },
    onSaved: (reply) => onSignedIn(reply.data),
  });
}

// A temporary password (set by an owner) is replaced before anything else;
// someone with a staff record can set their punch PIN here too.
export function showFirstPassword(root, { meta, onDone }) {
  render(root, frame(t('first.title'), t('first.intro'), formView({
    submit: t('first.submit'),
    fields: [
      { name: 'next', label: t('me.new_password'), type: 'password', help: t('setup.password_help'), autocomplete: 'new-password', required: true },
      ...(meta.staff ? [{ name: 'pin', label: t('first.pin'), type: 'password', inputmode: 'numeric', autocomplete: 'off', help: t('first.pin_help') }] : []),
    ],
  })));
  bindForm(root.querySelector('form'), {
    schema: ACTIONS['auth.first_password'].schema,
    busyLabel: t('common.saving'),
    guard: false,
    mapValues: (v) => ({ next: v.next, pin: v.pin || null }),
    onSubmit: (values) => write('auth.first_password', values),
    onSaved: () => onDone(),
  });
}

export function showSetup(root, { onDone }) {
  render(root, frame(t('setup.title'), t('setup.intro'), formView({
    submit: t('setup.submit'),
    fields: [
      { name: 'code', label: t('setup.code'), help: t('setup.code_help'), required: true },
      { name: 'display_name', label: t('setup.name'), autocomplete: 'name', required: true },
      { name: 'username', label: t('signin.username'), help: t('setup.username_help'), autocomplete: 'username', required: true },
      { name: 'password', label: t('signin.password'), type: 'password', help: t('setup.password_help'), autocomplete: 'new-password', required: true },
    ],
  })));
  bindForm(root.querySelector('form'), {
    schema: ACTIONS['setup.owner'].schema,
    busyLabel: t('setup.busy'),
    guard: false,
    onSubmit: (values) => write('setup.owner', values),
    onSaved: () => onDone(),
  });
}
