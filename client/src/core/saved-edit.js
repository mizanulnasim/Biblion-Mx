// Changing an entry saved on this phone (rulebook 18.4): its own screen
// opens filled in (?edit=<op_id>), and saving sends it with the same
// operation id. The entry is held back from sending meanwhile. Sent, it
// leaves the phone; still offline, it replaces the saved one in its place
// in line; either way the server applies it once.

import { claimItem, removeItem } from './api.js';
import { t } from './i18n.js';
import { toast } from '../ui/toast.js';

// The saved entry being changed, or null. One already sent (or being sent)
// isn't opened as a blank form: the person goes back to the list.
export async function savedItem(query) {
  if (!query.edit) return null;
  const item = await claimItem(query.edit);
  if (!item) {
    toast(t('err.already_sent'), 'error', { next: true });
    location.hash = '#/saved';
  }
  return item;
}

// After a save from an edit: a reply the server took removes it here.
export async function doneEditing(item, reply) {
  if (item && reply.status !== 'queued') await removeItem(item.op_id);
}

// Payload values as a form's text values.
export const asText = (v) => (v === null || v === undefined ? '' : String(v));
