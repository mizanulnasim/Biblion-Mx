// Asking Gemini about a stored file, or one sent with the request as
// base64 `data` (rulebook 14.2). The key is kept only in
// Script Properties and never leaves the server; the model is chosen in
// Setup, with a fallback when it doesn't answer. Returns the JSON answer,
// or null when there is no key or no usable answer.

import { bytesToBase64, fileBytes, getProp, postJson } from '../platform.js';
import { setting } from './settings.js';

const GEMINI = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
// Tried when the chosen model doesn't answer (renamed, or busy).
const FALLBACK_MODEL = 'gemini-flash-lite-latest';

// Whether there is a key (the reading is offered only then).
export const hasGeminiKey = () => Boolean(getProp('GEMINI_KEY'));

export function askGemini(db, file, prompt) {
  const key = getProp('GEMINI_KEY');
  if (!key) return null;
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: file.mime, data: file.data || bytesToBase64(fileBytes(file.drive_id)) } }, { text: prompt }] }],
    generationConfig: { response_mime_type: 'application/json' },
  };
  for (const model of [...new Set([setting(db, 'intake.gemini_model'), FALLBACK_MODEL])]) {
    try {
      const res = postJson(`${GEMINI(model)}?key=${encodeURIComponent(key)}`, body);
      if (res.status === 200) return JSON.parse(res.body.candidates[0].content.parts[0].text);
    } catch (err) {
      // Not reached, or an answer that isn't JSON: the next model, or none.
    }
  }
  return null;
}
