// Changing an entry saved on this phone (rulebook 18.4): its own screen
// opens filled in (?edit=<op_id>), and saving sends it with the same
// operation id. Sent, it leaves the phone; still offline, it replaces the
// saved one; either way the server applies it once.

import { queueItems, removeItem } from './api.js';

// The saved entry being changed, or null.
export async function savedItem(query) {
  if (!query.edit) return null;
  return (await queueItems()).find((i) => i.op_id === query.edit && i.status !== 'sending') || null;
}

// After a save from an edit: a reply the server took removes it here.
export async function doneEditing(item, reply) {
  if (item && reply.status !== 'queued') await removeItem(item.op_id);
}

// Payload values as a form's text values.
export const asText = (v) => (v === null || v === undefined ? '' : String(v));
