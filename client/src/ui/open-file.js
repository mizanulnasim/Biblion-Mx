// Opening a stored file (the server decides who may): a PDF or picture in
// a new tab, anything else saved under its own name.

import { read } from '../core/api.js';
import { dataUrl } from './files.js';
import { errorText } from './form.js';
import { toast } from './toast.js';

// id: the file's id, or a promise of it (a file made on the click): the
// tab opens at once, on the click, so the browser doesn't block it.
export async function openStoredFile(id) {
  const tab = window.open('', '_blank');
  try {
    const { data } = await read('files.get', { id: await id });
    const url = dataUrl(data.mime, data.data);
    if (/^(application\/pdf|image\/)/.test(data.mime)) {
      tab.location.href = url;
      return;
    }
    // Anything else is saved, under its own name.
    tab.close();
    const a = document.createElement('a');
    a.href = url;
    a.download = data.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    tab.close();
    toast(errorText(err), 'error');
  }
}
