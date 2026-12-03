// Files on the phone before upload: photos made smaller, several photos
// joined into one PDF, and the bytes turned into text for the request.

const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

export function isImage(file) {
  return /^image\//.test(file.type);
}

async function bytesOf(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

// A photo at most 1600 px on its longer side, as JPEG: {bytes, width, height}.
export async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  return { bytes: await bytesOf(blob), width, height };
}

// A small JPEG picture of a photo (160 px), as a data URL, for the library.
export async function thumbOf(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}

// A4 pages (in points) holding pictures, each at {x, y, w, h}, and thin
// lines [x1, y1, x2, y2] (cutting marks); the app's own small writer. A
// picture is a JPEG, or what its `kind` says (the PDF words for its colours
// and packing); the same picture placed many times is kept once.
export function pdfPages(pages) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (chunk) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (n, body, stream) => {
    offsets[n] = length;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) {
      push('stream\n');
      push(stream);
      push('\nendstream\n');
    }
    push('endobj\n');
  };
  const f = (n) => n.toFixed(2);
  push('%PDF-1.4\n');
  // Each page: its page object and its contents; then every picture, once.
  const pictures = new Map();
  for (const im of pages.flatMap((page) => page.images)) if (!pictures.has(im.bytes)) pictures.set(im.bytes, { im, n: 3 + 2 * pages.length + pictures.size });
  const next = 3 + 2 * pages.length + pictures.size;
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  pages.forEach((page, i) => {
    const n = 3 + 2 * i;
    const used = [...new Set(page.images.map((im) => pictures.get(im.bytes).n))];
    const draw = [
      ...page.images.map((im) => `q ${f(im.w)} 0 0 ${f(im.h)} ${f(im.x)} ${f(im.y)} cm /Im${pictures.get(im.bytes).n} Do Q`),
      ...(page.lines || []).map(([x1, y1, x2, y2]) => `0.3 w ${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S`),
    ].join('\n');
    const content = enc.encode(draw);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << ${used.map((x) => `/Im${x} ${x} 0 R`).join(' ')} >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${content.length} >>`, content);
  });
  for (const { im, n } of pictures.values()) {
    object(n, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} ${im.kind || '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'} /Length ${im.bytes.length} >>`, im.bytes);
  }
  const xref = length;
  push(`xref\n0 ${next}\n0000000000 65535 f \n`);
  for (let n = 1; n < next; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// An A4 page in points.
export const A4 = Object.freeze({ w: 595.28, h: 841.89 });

// One A4 PDF with a JPEG photo on each page, fitted with a margin.
export function photosToPdf(photos) {
  const margin = 24;
  return pdfPages(photos.map((p) => {
    const scale = Math.min((A4.w - 2 * margin) / p.width, (A4.h - 2 * margin) / p.height);
    const w = p.width * scale;
    const h = p.height * scale;
    return { images: [{ ...p, x: (A4.w - w) / 2, y: (A4.h - h) / 2, w, h }] };
  }));
}

export async function fileBytes(file) {
  return bytesOf(file);
}

export function toBase64(bytes) {
  let text = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) text += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(text);
}

// A link the browser can show (an image, a PDF) for base64 data.
export function dataUrl(mime, base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

// Files shared into the app from another app (Android Share), kept by the
// service worker until the upload page picks them up.
export async function takeSharedFiles() {
  if (!('caches' in window)) return [];
  const cache = await caches.open('bm-shared');
  const files = [];
  for (const request of await cache.keys()) {
    const res = await cache.match(request);
    files.push(new File([await res.blob()], decodeURIComponent(res.headers.get('X-Name') || 'shared'), { type: res.headers.get('Content-Type') || '' }));
    await cache.delete(request);
  }
  return files;
}

// Files dropped anywhere on the app wait here for the upload page.
let dropped = [];

export function holdDropped(files) {
  dropped = [...files];
}

export function takeDropped() {
  const files = dropped;
  dropped = [];
  return files;
}
