// Reading an Excel file (.xlsx) without a library, in the browser: the file
// is a zip of XML parts, each stored or deflated (inflated with the
// browser's own DecompressionStream). Returns the first sheet's rows as
// text cells (numbers as written, a day as Excel's day number).

const ZIP_END = 0x06054b50;
const ZIP_ENTRY = 0x02014b50;

// The zip's parts by name: {method, start, size}.
function parts(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== ZIP_END) end--;
  if (end < 0) throw new Error('not a zip');
  const out = {};
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0 && view.getUint32(at, true) === ZIP_ENTRY; i--) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const local = view.getUint32(at + 42, true);
    out[name] = { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true) };
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return out;
}

async function partText(bytes, part) {
  const raw = bytes.subarray(part.start, part.start + part.size);
  const plain = part.method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return new TextDecoder().decode(plain);
}

const unxml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (m, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]
  || String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))));
// The words in a string item: its <t> runs joined.
const words = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');
const columnOf = (ref) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function readXlsx(bytes) {
  const all = parts(bytes);
  const sheet = Object.keys(all).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.slice(19), 10) - parseInt(b.slice(19), 10))[0];
  if (!sheet) throw new Error('no sheet');
  const shared = all['xl/sharedStrings.xml'] ? [...(await partText(bytes, all['xl/sharedStrings.xml'])).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => words(m[1])) : [];
  return [...(await partText(bytes, all[sheet])).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells = [];
    for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (/\br="([A-Z]+\d+)"/.exec(c[1]) || [])[1];
      const type = (/\bt="(\w+)"/.exec(c[1]) || [])[1];
      const value = unxml((/<v>([\s\S]*?)<\/v>/.exec(c[2] || '') || [])[1] || '');
      cells[ref ? columnOf(ref) : cells.length] = type === 's' ? shared[Number(value)] || '' : type === 'inlineStr' ? words(c[2] || '') : value;
    }
    return Array.from(cells, (x) => x ?? '');
  });
}
