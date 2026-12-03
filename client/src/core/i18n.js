// Messages by stable id, in the person's language (shared/lib/messages.js
// for the placeholders and digits).

import { digitsFor, formatMessage } from '../../../shared/lib/messages.js';

let lang = 'en';
let messages = {};

export function localDigits(text) {
  return digitsFor(lang, text);
}

export function getLang() {
  return lang;
}

// What is written in Bangla beside the English (`key`_bn: a name, a title,
// an address), where the app is in Bangla and it is written.
export function ownWords(of, key) {
  return (lang === 'bn' && of[`${key}_bn`]) || of[key];
}

async function fetchJson(file) {
  const res = await fetch(file);
  if (!res.ok) throw new Error(`locale ${file}`);
  return res.json();
}

// A page's own messages ({en, bn} files), loaded with its code; kept, and
// loaded again in the other language when it changes.
const pageFiles = new Set();

export async function loadPageStrings(files) {
  if (!files || pageFiles.has(files)) return;
  Object.assign(messages, await fetchJson(files[lang]));
  pageFiles.add(files);
}

export async function loadLang(next) {
  const files = (window.BIBLION_BUILD || {}).locales || {};
  const [core, ...pages] = await Promise.all([fetchJson(files[next]), ...[...pageFiles].map((f) => fetchJson(f[next]))]);
  messages = Object.assign(core, ...pages);
  lang = next;
  // The service worker keeps the pages and this language's messages for
  // offline use (client/sw.js).
  if (navigator.serviceWorker) navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.postMessage({ lang: next }));
  document.documentElement.lang = next;
  document.body.classList.toggle('bn', next === 'bn');
}

export function t(id, params = {}) {
  const template = messages[id];
  return template === undefined ? id : formatMessage(lang, template, params);
}
