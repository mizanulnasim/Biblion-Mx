// Opening a stored file (the server decides who may): a PDF or picture in
// a new tab, anything else saved under its own name.

import { read } from '../core/api.js';
import { dataUrl } from './files.js';
import { errorText } from './form.js';
import { toast } from './toast.js';
import { t } from '../core/i18n.js';

// id: the file's id, or a promise of it (a file made on the click): the
// tab opens at once, on the click, so the browser doesn't block it.
export async function openStoredFile(id) {
  const tab = window.open('', '_blank');
  // Blocked by the browser: say how to allow it, and save the file instead.
  if (!tab) toast(t('files.allow_popups'), 'error');
  try {
    const { data } = await read('files.get', { id: await id });
    const url = dataUrl(data.mime, data.data);
    if (tab && /^(application\/pdf|image\/)/.test(data.mime)) {
      tab.location.href = url;
      return;
    }
    // Anything else (or with no tab) is saved, under its own name.
    if (tab) tab.close();
    const a = document.createElement('a');
    a.href = url;
    a.download = data.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    if (tab) tab.close();
    toast(errorText(err), 'error');
  }
}
