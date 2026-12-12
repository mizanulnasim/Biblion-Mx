// QR codes (ISO/IEC 18004), written for the app (no outside code): text as
// bytes (UTF-8), error correction level M (about 15% of the code can be
// damaged or covered), versions 1 to 10 (up to 213 bytes, plenty for a
// link). qrMatrix(text) gives the grid of dark (true) and light modules,
// without the quiet zone (leave 4 modules of white around it).

// Per version: data codewords, error-correction codewords per block, and
// the blocks' data lengths (level M).
const VERSIONS = [
  null,
  { ec: 10, blocks: [16] },
  { ec: 16, blocks: [28] },
  { ec: 26, blocks: [44] },
  { ec: 18, blocks: [32, 32] },
  { ec: 24, blocks: [43, 43] },
  { ec: 16, blocks: [27, 27, 27, 27] },
  { ec: 18, blocks: [31, 31, 31, 31] },
  { ec: 22, blocks: [38, 38, 39, 39] },
  { ec: 22, blocks: [36, 36, 36, 37, 37] },
  { ec: 26, blocks: [43, 43, 43, 43, 44] },
];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

// Arithmetic in GF(256) with the polynomial x⁸ + x⁴ + x³ + x² + 1.
const EXP = new Array(512);
const LOG = new Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

// The Reed-Solomon error-correction codewords of one block.
function correction(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i += 1) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rest = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const f = rest[i];
    if (f) gen.forEach((g, j) => { rest[i + j] ^= mul(g, f); });
  }
  return rest.slice(data.length);
}

// The message: mode, length, the bytes, terminator and padding, split into
// blocks with their correction, interleaved.
function codewords(bytes, version) {
  const v = VERSIONS[version];
  const total = v.blocks.reduce((s, b) => s + b, 0);
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < total; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks = [];
  let at = 0;
  for (const size of v.blocks) {
    blocks.push(data.slice(at, at + size));
    at += size;
  }
  const ecs = blocks.map((b) => correction(b, v.ec));
  const out = [];
  for (let i = 0; i < Math.max(...v.blocks); i += 1) blocks.forEach((b) => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < v.ec; i += 1) ecs.forEach((e) => out.push(e[i]));
  return out;
}

// BCH codes for the format (level M, mask) and version information.
function bch(value, poly, bitsOf) {
  let rest = value << (bitsOf(poly) - 1);
  while (bitsOf(rest) >= bitsOf(poly)) rest ^= poly << (bitsOf(rest) - bitsOf(poly));
  return (value << (bitsOf(poly) - 1)) | rest;
}
const bitLength = (n) => (n ? 32 - Math.clz32(n) : 0);

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// The fixed patterns and the data, before masking; `fixed` marks what the
// mask must not touch.
function layout(version, data) {
  const size = 17 + 4 * version;
  const dark = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, on) => {
    dark[r][c] = on;
    fixed[r][c] = true;
  };
  // Finder patterns with their white separators.
  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = fr + r;
        const cc = fc + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(rr, cc, ring !== 2 && ring !== 4);
      }
    }
  }
  // Timing patterns.
  for (let i = 8; i < size - 8; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // Alignment patterns (not over the finders).
  const at = ALIGN[version];
  const last = at[at.length - 1];
  for (const r of at) {
    for (const c of at) {
      if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr += 1) for (let dc = -2; dc <= 2; dc += 1) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  }
  // Reserved for the format information, and the dark module.
  for (let i = 0; i < 9; i += 1) {
    if (!fixed[8][i]) set(8, i, false);
    if (!fixed[i][8]) set(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    set(8, size - 1 - i, false);
    set(size - 1 - i, 8, false);
  }
  set(size - 8, 8, true);
  // The version information (version 7 and above).
  if (version >= 7) {
    const info = bch(version, 0x1f25, bitLength);
    for (let i = 0; i < 18; i += 1) {
      const on = ((info >>> i) & 1) === 1;
      set(size - 11 + (i % 3), Math.floor(i / 3), on);
      set(Math.floor(i / 3), size - 11 + (i % 3), on);
    }
  }
  // The data, in two-module columns, zigzagging up and down from the right.
  let bit = 0;
  const total = data.length * 8;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (fixed[r][c]) continue;
        dark[r][c] = bit < total && ((data[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1;
        bit += 1;
      }
    }
  }
  return { size, dark, fixed };
}

// The format information (level M = 00, the mask) around the finders.
function format(grid, mask) {
  const { size, dark } = grid;
  const info = bch(mask, 0x537, bitLength) ^ 0x5412;
  const bitAt = (i) => ((info >>> i) & 1) === 1;
  // First copy: down column 8 and along row 8 by the top-left finder.
  for (let i = 0; i <= 5; i += 1) dark[i][8] = bitAt(i);
  dark[7][8] = bitAt(6);
  dark[8][8] = bitAt(7);
  dark[8][7] = bitAt(8);
  for (let i = 9; i < 15; i += 1) dark[8][14 - i] = bitAt(i);
  // Second copy: along row 8 at the right, then up column 8 at the bottom.
  for (let i = 0; i < 8; i += 1) dark[8][size - 1 - i] = bitAt(i);
  for (let i = 8; i < 15; i += 1) dark[size - 15 + i][8] = bitAt(i);
  dark[size - 8][8] = true;
}

// How hard a masked code is to read (lower is better): runs, blocks,
// finder-like patterns, and the balance of dark and light.
function penalty({ size, dark }) {
  let score = 0;
  const line = (get) => {
    for (let a = 0; a < size; a += 1) {
      let run = 1;
      for (let b = 1; b <= size; b += 1) {
        if (b < size && get(a, b) === get(a, b - 1)) run += 1;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      for (let b = 0; b + 11 <= size; b += 1) {
        const p = Array.from({ length: 11 }, (_, k) => get(a, b + k));
        const core = p[0] && !p[1] && p[2] && p[3] && p[4] && !p[5] && p[6];
        if (core && !p[7] && !p[8] && !p[9] && !p[10]) score += 40;
        const back = !p[0] && !p[1] && !p[2] && !p[3] && p[4] && !p[5] && p[6] && p[7] && p[8] && !p[9] && p[10];
        if (back) score += 40;
      }
    }
  };
  line((r, c) => dark[r][c]);
  line((c, r) => dark[r][c]);
  let count = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (dark[r][c]) count += 1;
      if (r + 1 < size && c + 1 < size) {
        const v = dark[r][c];
        if (dark[r][c + 1] === v && dark[r + 1][c] === v && dark[r + 1][c + 1] === v) score += 3;
      }
    }
  }
  score += Math.floor(Math.abs((count * 20) / (size * size) - 10)) * 10;
  return score;
}

// The text as UTF-8 bytes, worked out here: the server (Apps Script) has no
// TextEncoder.
function utf8(text) {
  const bytes = [];
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return bytes;
}

export function qrMatrix(text) {
  const bytes = utf8(text);
  const version = VERSIONS.findIndex((v) => v && v.blocks.reduce((s, b) => s + b, 0) * 8 >= 4 + (bytes.length > 255 ? 16 : 8) + bytes.length * 8);
  if (version < 1) throw new Error('QR: text too long');
  const data = codewords(bytes, version);
  let best = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const grid = layout(version, data);
    for (let r = 0; r < grid.size; r += 1) {
      for (let c = 0; c < grid.size; c += 1) if (!grid.fixed[r][c] && MASKS[mask](r, c)) grid.dark[r][c] = !grid.dark[r][c];
    }
    format(grid, mask);
    const score = penalty(grid);
    if (!best || score < best.score) best = { score, dark: grid.dark };
  }
  return best.dark;
}
