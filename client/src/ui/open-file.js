// Opening a stored file (the server decides who may) in a new tab: the
// browser shows a PDF or picture, or saves anything else.

import { read } from '../core/api.js';
import { dataUrl } from './files.js';
import { errorText } from './form.js';
import { toast } from './toast.js';

export async function openStoredFile(id) {
  const tab = window.open('', '_blank');
  try {
    const { data } = await read('files.get', { id });
    tab.location.href = dataUrl(data.mime, data.data);
  } catch (err) {
    tab.close();
    toast(errorText(err), 'error');
  }
}
