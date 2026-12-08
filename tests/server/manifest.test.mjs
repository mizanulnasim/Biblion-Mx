// The Apps Script manifest lists its permissions one by one, so every Google
// service the server uses must have its permission there, or Google refuses
// the call once deployed (the hourly job could not be made without one).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SERVER = new URL('../../server/', import.meta.url).pathname;
const NEEDS = {
  SpreadsheetApp: 'https://www.googleapis.com/auth/spreadsheets',
  DriveApp: 'https://www.googleapis.com/auth/drive',
  'Drive.': 'https://www.googleapis.com/auth/drive',
  DocumentApp: 'https://www.googleapis.com/auth/documents',
  UrlFetchApp: 'https://www.googleapis.com/auth/script.external_request',
  MailApp: 'https://www.googleapis.com/auth/script.send_mail',
  GmailApp: 'https://mail.google.com/',
  ScriptApp: 'https://www.googleapis.com/auth/script.scriptapp',
};

const code = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const file = path.join(dir, e.name);
  if (e.isDirectory()) return code(file);
  return e.name.endsWith('.js') ? [fs.readFileSync(file, 'utf8')] : [];
}).join('\n');

test('every Google service the server calls has its permission in the manifest', () => {
  const scopes = JSON.parse(fs.readFileSync(path.join(SERVER, 'appsscript.json'), 'utf8')).oauthScopes;
  const source = code(SERVER);
  for (const [service, scope] of Object.entries(NEEDS)) {
    if (new RegExp(`\\b${service.replace('.', '\\.')}`).test(source)) assert.ok(scopes.includes(scope), `${service} needs ${scope}`);
  }
});
