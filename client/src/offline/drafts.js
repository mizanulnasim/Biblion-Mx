// Drafts: what is typed in a long form is kept on this phone until the form
// is saved or started again, so an interruption loses nothing. A draft is
// one person's, for one form and what that form is about (its day, kind or
// task). It lives with the phone's copies of lists, which are removed when
// the person signs out; it is never sent to the server. Only the long entry
// forms keep one: nothing from signing in or from Setup is ever kept.

import { idbStore } from './idb.js';
import { draftKey, isFresh } from './draft-rules.js';
import { html, render } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateShortTime } from '../core/format.js';
import { getState } from '../core/state.js';
import { hasUnsavedChanges, keepsChanges, markDirty, reloadPage } from '../core/router.js';

// So long after the last key, what is typed is kept.
const WAIT_MS = 500;

// The draft of the form at `path` drawn in `el`, about `about` ({name: value}).
//   load()      what was kept (the form's own state), or null; when there
//               is some, a line above the form says so and offers "Start again"
//   watch(get)  keeps get() a moment after each change while the form has
//               unsaved changes; leaving the page then asks nothing
//   clear()     the form was saved
//   stop()      the page is left: what is still to keep is kept now
export function formDraft(el, path, about) {
  const store = idbStore('cache');
  const userId = getState().meta.user.id;
  const key = draftKey(userId, path, about);
  let timer = 0;
  let read = null;
  const keep = async () => {
    clearTimeout(timer);
    timer = 0;
    if (read && hasUnsavedChanges(el)) await store.put({ key, user_id: userId, data: read(), saved_at: Date.now() });
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(keep, WAIT_MS);
  };
  const clear = () => {
    clearTimeout(timer);
    timer = 0;
    return store.remove(key);
  };
  // A phone may close the page without a word once it is out of sight.
  const onHide = () => {
    if (document.hidden) keep();
  };
  return {
    async load() {
      const draft = await store.get(key);
      if (!draft) return null;
      if (!isFresh(draft, Date.now())) {
        await clear();
        return null;
      }
      const note = document.createElement('p');
      note.className = 'notice';
      render(note, html`<span>${t('draft.carried_on', { time: dateShortTime(new Date(draft.saved_at).toISOString()) })}</span>
        <button type="button" class="btn btn-small">${t('draft.start_again')}</button>`);
      note.querySelector('button').addEventListener('click', async () => {
        for (const form of el.querySelectorAll('form')) markDirty(form, false);
        await clear();
        reloadPage();
      });
      el.before(note);
      return draft.data;
    },
    watch(get) {
      read = get;
      for (const type of ['input', 'change', 'click']) el.addEventListener(type, later);
      document.addEventListener('visibilitychange', onHide);
      keepsChanges(el, keep);
    },
    clear,
    stop() {
      document.removeEventListener('visibilitychange', onHide);
      if (timer) keep();
    },
  };
}

// For a form whose fields are its whole state: what is typed in it, by
// field name, and the same put back into a form drawn afresh.
export const typedIn = (form) => Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value]));

export function putBack(form, typed) {
  for (const input of form.elements) {
    if (!(input.name in typed)) continue;
    if (input.type === 'checkbox') input.checked = typed[input.name];
    else input.value = typed[input.name];
  }
}
