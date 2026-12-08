// A task's photo is made smaller on the phone before it is sent: about
// 1,600 px on its longer side, as JPEG at quality 0.8, the way up it was
// taken. The browser's picture tools are made up here.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shrinkPhoto } from '../../client/src/ui/files.js';

// A made-up photo of a size; `known` says whether the browser knows the
// orientation option.
function browser(width, height, known = true) {
  const seen = { options: [], drawn: null, type: '', quality: 0 };
  globalThis.createImageBitmap = async (file, options) => {
    seen.options.push(options);
    if (options && !known) throw new TypeError('Unknown option');
    return { width, height };
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ drawImage: (bitmap, x, y, w, h) => { seen.drawn = [w, h]; } }),
      toBlob: (done, type, quality) => {
        Object.assign(seen, { type, quality });
        done({ arrayBuffer: async () => new ArrayBuffer(3) });
      },
    }),
  };
  return seen;
}

test('a large photo is made 1,600 px on its longer side, as JPEG at 0.8, turned the way it was taken', async () => {
  const seen = browser(4000, 3000);
  const photo = await shrinkPhoto({ type: 'image/jpeg' });
  assert.deepEqual([photo.width, photo.height], [1600, 1200]);
  assert.deepEqual(seen.drawn, [1600, 1200]);
  assert.deepEqual([seen.type, seen.quality], ['image/jpeg', 0.8]);
  assert.deepEqual(seen.options, [{ imageOrientation: 'from-image' }]);
  // Upright: the longer side is still the one made 1,600 px.
  browser(3000, 4000);
  const tall = await shrinkPhoto({ type: 'image/jpeg' });
  assert.deepEqual([tall.width, tall.height], [1200, 1600]);
});

test('a small photo keeps its size; a browser without the option still makes it', async () => {
  browser(800, 600);
  const small = await shrinkPhoto({ type: 'image/png' });
  assert.deepEqual([small.width, small.height], [800, 600]);
  const seen = browser(3200, 1600, false);
  const photo = await shrinkPhoto({ type: 'image/jpeg' });
  assert.deepEqual([photo.width, photo.height], [1600, 800]);
  assert.deepEqual(seen.options, [{ imageOrientation: 'from-image' }, undefined]);
});
