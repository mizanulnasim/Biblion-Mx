// Dialogs use the native <dialog>: they stack, and Escape closes only the top one.
// Closing a dialog whose form has unsaved changes asks first.

import { html, render } from './html.js';
import { icon } from './icons.js';
import { t } from '../core/i18n.js';
import { isDirty, markDirty } from '../core/router.js';

function openDialog(content, { onClose } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  render(dialog, content);
  document.body.append(dialog);
  dialog.addEventListener('cancel', async (e) => {
    const form = dialog.querySelector('form:not([method="dialog"])');
    if (!form || !isDirty(form)) return;
    e.preventDefault();
    if (await confirmDialog({ title: t('guard.title'), body: t('guard.body'), ok: t('guard.leave'), tone: 'danger' })) {
      markDirty(form, false);
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    for (const form of dialog.querySelectorAll('form')) markDirty(form, false);
    dialog.remove();
    if (onClose) onClose(dialog.returnValue);
  });
  dialog.showModal();
  return dialog;
}

// Resolves true when the person confirms. A dangerous choice starts on
// Cancel, so a stray Enter doesn't confirm it.
export function confirmDialog({ title, body, ok, tone = 'primary' }) {
  return new Promise((resolve) => {
    openDialog(html`
      <form method="dialog" class="dialog-body">
        <h2 class="dialog-title">${title}</h2>
        <p>${body}</p>
        <div class="dialog-actions">
          <button class="btn" value="cancel" ${tone === 'danger' ? 'autofocus' : ''}>${t('common.cancel')}</button>
          <button class="btn btn-${tone}" value="ok" ${tone === 'danger' ? '' : 'autofocus'}>${ok}</button>
        </div>
      </form>`, { onClose: (value) => resolve(value === 'ok') });
  });
}

// "Enter your password again" before a risky action. Resolves to the
// password, or null when cancelled. wrong: the last one didn't match.
export function passwordDialog(wrong) {
  return new Promise((resolve) => {
    let typed = null;
    const dialog = openDialog(html`
      <form method="dialog" class="dialog-body">
        <h2 class="dialog-title">${t('reauth.title')}</h2>
        <p>${t(wrong ? 'reauth.wrong' : 'reauth.body')}</p>
        <div class="field"><label for="reauth-pw">${t('signin.password')}</label>
          <input id="reauth-pw" type="password" autocomplete="current-password" required></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-act="cancel">${t('common.cancel')}</button>
          <button class="btn btn-primary" value="ok">${t('reauth.ok')}</button>
        </div>
      </form>`, { onClose: (value) => resolve(value === 'ok' ? typed : null) });
    // Not a submit button: Enter in the password field confirms, never cancels.
    dialog.querySelector('[data-act=cancel]').addEventListener('click', () => dialog.close('cancel'));
    const input = dialog.querySelector('#reauth-pw');
    input.addEventListener('input', () => { typed = input.value; });
    input.focus();
  });
}

// A dialog holding a form: title, the form, and a close button.
export function formDialog(title, formContent) {
  const dialog = openDialog(html`
    <div class="dialog-body">
      <div class="dialog-head">
        <h2 class="dialog-title">${title}</h2>
        <button type="button" class="icon-btn" data-role="close" aria-label="${t('common.close')}">${icon('close')}</button>
      </div>
      ${formContent}
    </div>`);
  // Typing starts in the first field, not on the close button.
  const first = dialog.querySelector('.dialog-body input:not([type="hidden"]), .dialog-body select, .dialog-body textarea');
  if (first) first.focus();
  // The close button goes through the same check as Escape.
  dialog.querySelector('[data-role="close"]').addEventListener('click', () => {
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  });
  // A link to another page closes the dialog as it goes.
  dialog.addEventListener('click', (e) => {
    if (e.target.closest('a[href^="#"]')) dialog.close();
  });
  return dialog;
}
