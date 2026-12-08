// Match a statement (rulebook 6.14): a bank, bKash or Nagad statement's
// PDF or photo read into lines, for the person to check and match. (A CSV
// or Excel download is read on the phone.) Google's text reading first;
// Gemini only when that reading leaves fewer than 2 lines or more than a
// third unsure, there is a key and the reading setting allows it, and the
// person said yes with this very call (logged in the activity log).
// Reading keeps nothing.

import { AppError } from '../../shared/contract/errors.js';
import { readStatement } from '../../shared/money/statement.js';
import { askGemini, hasGeminiKey } from '../kernel/gemini.js';
import { setting } from '../kernel/settings.js';
import { base64ToBytes, readBytesText } from '../platform.js';

const STATEMENT_ASK = 'Read this bank, bKash or Nagad statement. Reply with JSON only: {"lines":[{"date":"YYYY-MM-DD","amount":number,"details":"","ref":""}]}, '
  + 'one for each transaction, the amount negative for money out. Leave out opening and closing balances and totals. Use "" when not shown.';

// Gemini's answer as statement lines (what isn't a dated amount is left out).
const aiLines = (answer) => (Array.isArray(answer && answer.lines) ? answer.lines : [])
  .filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.date) && typeof l.amount === 'number' && l.amount)
  .map((l) => ({ date: l.date, amount: Math.round(l.amount * 100) / 100, note: String(l.details || '').slice(0, 300), ref: String(l.ref || '').slice(0, 60), unsure: false }));

function read(ctx, { name, mime, data, consent }) {
  const { db } = ctx;
  let text = '';
  try {
    text = readBytesText(base64ToBytes(data), mime, name);
  } catch (err) {
    // Not readable: no lines, and Gemini may be offered.
  }
  const { lines } = readStatement(text);
  const unsure = lines.filter((l) => l.unsure).length;
  const canAi = hasGeminiKey() && setting(db, 'intake.ai') !== 'never' && (lines.length < 2 || unsure * 3 > lines.length);
  if (!consent) return { lines, can_ai: canAi };
  if (!canAi) throw new AppError('CONFLICT', { by: '' });
  db.insert('Audit_Log', {
    user_id: ctx.user.id, user_name: ctx.user.display_name, action: 'gemini', table_name: 'Statements', record_id: '', before: null, after: null, reason: name, op_id: '',
  });
  const found = aiLines(askGemini(db, { mime, data }, STATEMENT_ASK));
  return { lines: found.length ? found : lines, can_ai: false, ai_read: found.length > 0 };
}

export const STATEMENT_HANDLERS = {
  'statements.read': read,
};
