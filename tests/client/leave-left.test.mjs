// Home's leave chip: leave left in half days, rounded down, in both languages.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const core = (lang) => JSON.parse(readFileSync(new URL(`../../locales/${lang}/core.json`, import.meta.url), 'utf8'));
const files = { en: core('en'), bn: core('bn') };
globalThis.window = { BIBLION_BUILD: { locales: { en: 'en', bn: 'bn' } } };
globalThis.document = { documentElement: {}, body: { classList: { toggle() {} } } };
globalThis.fetch = async (name) => ({ ok: true, json: async () => files[name] });

const { loadLang, t } = await import('../../client/src/core/i18n.js');

// The same rounding as Home: whole half days, never below none.
const chip = (days) => {
  const halves = Math.max(0, Math.floor(days * 2));
  return t('home.leave_left', { halves, whole: Math.floor(halves / 2), half: halves % 2 ? '½' : '' });
};

test('English: half days rounded down', async () => {
  await loadLang('en');
  assert.equal(chip(2.7), '2½ days of leave left');
  assert.equal(chip(3.2), '3 days of leave left');
  assert.equal(chip(1.4), '1 day of leave left');
  assert.equal(chip(0.6), '½ day of leave left');
  assert.equal(chip(0.3), 'No leave left');
  assert.equal(chip(-2), 'No leave left');
});

test('Bangla: Bangla digits and the half', async () => {
  await loadLang('bn');
  assert.equal(chip(12.5), '১২½ দিন ছুটি বাকি');
  assert.equal(chip(0.5), 'আধা দিন ছুটি বাকি');
  assert.equal(chip(0), 'কোনো ছুটি বাকি নেই');
});
