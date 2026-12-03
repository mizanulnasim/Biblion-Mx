// Every opening of a sensitive record or file is logged (rulebook 4.3):
// who, when, what. Reads write this row; nothing else changes.

export function logOpen(ctx, table, recordId, what = '') {
  ctx.db.insert('Audit_Log', {
    user_id: ctx.user.id, user_name: ctx.user.display_name, action: 'open', table_name: table, record_id: recordId || '',
    before: null, after: null, reason: what, op_id: '',
  });
}
