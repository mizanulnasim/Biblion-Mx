// Deciding a request (rota, leave, a task check, an expense claim): accept
// at once, or ask for a note first and then decline.

import { formDialog } from '../ui/dialog.js';
import { bindForm, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { write } from '../core/api.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';

function rejectWithNote(action, id, onDone) {
  const dialog = formDialog(t('hr.reject'), formView({
    submit: t('hr.reject'),
    fields: [{ name: 'note', label: t('hr.reject_note'), type: 'textarea', required: true }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: { note: { ...ACTIONS[action].schema.note, required: true } },
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ id, decision: 'reject', note: v.note }),
    onSubmit: (v) => write(action, v),
    onSaved: () => {
      dialog.close();
      toast(t('hr.rejected'));
      onDone();
    },
  });
}

// btn: data-id and data-decision (accept or reject).
export async function decideRequest(action, btn, onDone) {
  if (btn.dataset.decision === 'reject') {
    rejectWithNote(action, btn.dataset.id, onDone);
    return;
  }
  const reply = await write(action, { id: btn.dataset.id, decision: 'accept' });
  if (reply.status === 'saved') {
    toast(t('hr.accepted'));
    onDone();
  } else if (reply.status === 'rejected') toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
}
