// Forms: fields drawn from a list, checked with the same rules the server
// uses, errors marked on each field, a busy submit button, and a message
// that stays when saving fails. Edited forms are reported to the router, so
// leaving the page asks first.

import { html } from './html.js';
import { t } from '../core/i18n.js';
import { cameFrom, goBack, markDirty } from '../core/router.js';
import { validate } from '../../../shared/lib/validate.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { ApiError } from '../core/api.js';
import { toast } from './toast.js';
import { tips } from './tip.js';

const optionView = (o, value) => html`<option value="${o.value}" ${String(o.value) === String(value ?? '') ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}>${o.label}</option>`;

function controlView(f, id, value, describedBy, values) {
  if (f.type === 'select') {
    return html`<select id="${id}" name="${f.name}" aria-describedby="${describedBy}">
      ${f.placeholder ? html`<option value="" ${value ? '' : 'selected'}>${f.placeholder}</option>` : ''}
      ${f.groups
        ? f.groups.map((g) => html`<optgroup label="${g.label}">${g.options.map((o) => optionView(o, value))}</optgroup>`)
        : f.options.map((o) => optionView(o, value))}
    </select>`;
  }
  if (f.type === 'textarea') {
    return html`<textarea id="${id}" name="${f.name}" rows="2" aria-describedby="${describedBy}">${value ?? ''}</textarea>`;
  }
  if (f.type === 'checkbox') {
    return html`<input id="${id}" name="${f.name}" type="checkbox" ${value ? 'checked' : ''} aria-describedby="${describedBy}">`;
  }
  // Any of the options; the value is the list of those ticked. An option's
  // own fields sit under it, shown while it is ticked.
  if (f.type === 'checks') {
    return html`<div class="checks" role="group" id="${id}" aria-describedby="${describedBy}">${f.options.map((o) => html`<label class="field-check">
      <input type="checkbox" name="${f.name}" value="${o.value}" ${(value || []).includes(o.value) ? 'checked' : ''}> ${o.label}</label>
      ${o.fields ? html`<div class="checks-under">${o.fields.map((x) => fieldView(x, values[x.name]))}</div>` : ''}`)}</div>`;
  }
  return html`<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${value ?? ''}"
    ${f.inputmode ? html`inputmode="${f.inputmode}"` : ''} ${f.accept ? html`accept="${f.accept}"` : ''}
    autocomplete="${f.autocomplete || 'off'}" ${f.required ? 'required' : ''} aria-describedby="${describedBy}">`;
}

// field: {name, label, type: text|password|date|select|textarea|checkbox|checks|color|file (with accept),
//         options:[{value,label,disabled}] or groups:[{label, options}],
//         placeholder (an empty first choice), help (behind an (i)), autocomplete, inputmode, required}
// values: the form's, for the fields under a ticked option (type checks).
export function fieldView(f, value, values = {}) {
  const id = `f-${f.name}`;
  const describedBy = `${f.help ? `${id}-help ` : ''}${id}-err`;
  const control = controlView(f, id, value, describedBy, values);
  // The help waits behind an (i) after the label, and opens under the field.
  const [about, help] = f.help ? tips(f.help, `${id}-help`) : ['', ''];
  if (f.type === 'checkbox') {
    return html`<div class="field field-check">
      <div class="tip-row"><label for="${id}">${control} ${f.label}</label>${about}</div>
      ${help}
      <p class="field-error" id="${id}-err"></p>
    </div>`;
  }
  return html`<div class="field">
    <div><label for="${id}">${f.label}${f.required ? '' : html` <span class="optional">${t('form.optional')}</span>`}</label>${about}</div>
    ${control}
    ${help}
    <p class="field-error" id="${id}-err"></p>
  </div>`;
}

// `extra` is drawn after the fields (for example the approval notice).
// A field that is {group, fields} (and a line of help, if given) is those fields folded away under
// the group's name: open only when one of them is filled in. One that is
// {section, fields} is those fields under a heading, always open.
export function formView({ fields, values = {}, submit, extra = '' }) {
  const one = (f) => fieldView(f, values[f.name], values);
  return html`<form class="form" novalidate>
    ${fields.map((f) => (f.section ? html`<fieldset class="panel"><legend class="section-title">${f.section}</legend>${f.fields.map(one)}</fieldset>` : f.group ? html`<details class="fold" ${f.fields.some((x) => values[x.name]) ? 'open' : ''}><summary>${f.group}</summary>${f.help ? html`<p class="help">${f.help}</p>` : ''}${f.fields.map(one)}</details>` : one(f)))}
    ${extra}
    <div class="form-error" role="alert"></div>
    <div class="form-actions"><button type="submit" class="btn btn-primary">${submit}</button></div>
  </form>`;
}

// Marks each field with its error. Errors for fields not on the form are
// returned, so they can be shown in the form's message instead of lost.
function markFields(form, fields) {
  for (const el of form.querySelectorAll('.field-error')) el.textContent = '';
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  let first = null;
  const unplaced = [];
  for (const [name, err] of Object.entries(fields || {})) {
    // Boxes of one name (type checks): the first of them.
    const input = form.elements[name] instanceof RadioNodeList ? form.elements[name][0] : form.elements[name];
    const slot = form.querySelector(`#${CSS.escape(`f-${name}-err`)}`);
    if (!input || !slot) {
      unplaced.push(t(err.code, err.params));
      continue;
    }
    input.setAttribute('aria-invalid', 'true');
    slot.closest('details')?.setAttribute('open', '');
    slot.textContent = t(err.code, err.params);
    first = first || input;
  }
  if (first) first.focus();
  return { marked: Boolean(first), unplaced };
}

export function errorText(err) {
  if (err instanceof ApiError) return t(errorMessageId(err.code), err.params);
  return t('err.server');
}

// Turns a button off with a busy label while `work` runs, then back on.
export async function whileBusy(button, busyLabel, work) {
  const label = [...button.childNodes];
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    return await work();
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.replaceChildren(...label);
    }
  }
}

// A write behind one tap. The button is busy meanwhile, so a second tap
// sends nothing; a refusal or a failure is shown, never lost.
// send() resolves to the write's reply (or nothing, when it showed the
// outcome itself). onSaved(reply) runs after a saved reply, or one kept on
// this phone ('queued').
export function tapWrite(button, send, onSaved, busyLabel = t('common.saving')) {
  return whileBusy(button, busyLabel, async () => {
    try {
      const reply = await send();
      if (!reply) return;
      // What is wrong with the entry, when the server names it.
      const field = reply.status === 'rejected' && Object.values(reply.error.fields || {})[0];
      if (field) toast(t(field.code, field.params), 'error');
      else if (reply.status === 'rejected') toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
      else if (onSaved && (reply.status === 'saved' || reply.status === 'queued')) await onSaved(reply);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  });
}

// What a form holds now, by its fields' names.
export function typed(form) {
  const raw = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    // A box with its own value is one of a group of choices (type checks).
    if (el.type === 'checkbox' && el.value !== 'on') raw[el.name] = [...(raw[el.name] || []), ...(el.checked ? [el.value] : [])];
    else raw[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return raw;
}

// schema: the action's payload rules; only fields present in the form are
//   checked here, and the server checks everything again.
// onSubmit(values) returns a write reply or throws.
// onSaved(reply) runs after a saved reply, or one kept on this phone
// ('queued'). Any other status (a question the person closed) keeps the form.
// guard: false for forms that need no unsaved-changes warning (sign-in).
export function bindForm(form, { schema, busyLabel, onSubmit, onSaved, guard = true, mapValues = (v) => v }) {
  const errorSlot = form.querySelector('.form-error');
  const button = form.querySelector('[type="submit"]');
  if (guard) form.addEventListener('input', () => markDirty(form, true));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const raw = typed(form);
    const values = mapValues(raw);
    const checked = {};
    for (const key of Object.keys(schema)) if (key in raw) checked[key] = schema[key];
    errorSlot.textContent = '';
    const local = markFields(form, validate(checked, values).fields);
    if (local.marked || local.unplaced.length) {
      errorSlot.textContent = local.unplaced.join(' ');
      return;
    }
    await whileBusy(button, busyLabel || t('common.busy'), async () => {
      try {
        const reply = await onSubmit(values);
        if (reply.status === 'rejected') {
          const shown = markFields(form, reply.error.fields);
          errorSlot.textContent = shown.unplaced.length ? shown.unplaced.join(' ')
            : shown.marked ? '' : t(errorMessageId(reply.error.code), reply.error.params);
          return;
        }
        if (reply.status !== 'saved' && reply.status !== 'queued') return;
        markDirty(form, false);
        if (onSaved) await onSaved(reply);
      } catch (err) {
        errorSlot.textContent = errorText(err);
      }
    });
  });
}

// After a form saved: the message, and back to where the person came from
// (else to `fallback`, a path). False when the page stays as it is.
export function savedBack(text, fallback, tone) {
  toast(text, tone, { next: Boolean(cameFrom() || fallback) });
  return goBack(fallback);
}
