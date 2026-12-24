// Turns text into placed letter shapes with HarfBuzz, and cuts fonts down to the letters used.
// Loaded only when someone needs a font that is not built into every PDF reader. Bundled into assets/shaper.js.
import shapeCode from 'harfbuzzjs/dist/harfbuzz.wasm';
import cutCode from 'harfbuzzjs/dist/harfbuzz-subset.wasm';
import bidiFactory from 'bidi-js';
import { unzlibSync } from 'fflate';

const bidi = bidiFactory();
const tag = (s) => ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;

/** Direction of each letter: { levels, paragraphs }. Odd levels run from right to left. */
export const directions = (text, base) => bidi.getEmbeddingLevels(text, base);
export const mirrored = (ch) => bidi.getMirroredCharacter(ch) ?? ch;

let hb, cutter;
export async function start() {
  if (hb) return;
  let memory;
  const grow = (want) => { try { memory.grow(Math.ceil((Math.max(want, memory.buffer.byteLength * 1.2) - memory.buffer.byteLength) / 65536)); return 1; } catch { return 0; } };
  const env = { _emscripten_runtime_keepalive_clear() {}, _abort_js() { throw new Error('The font could not be used.'); }, _setitimer_js: () => 0, emscripten_resize_heap: (n) => grow(n >>> 0) };
  const [a, b] = await Promise.all([WebAssembly.instantiate(shapeCode, { env, wasi_snapshot_preview1: { proc_exit() {} } }), WebAssembly.instantiate(cutCode, {})]);
  memory = a.instance.exports.memory;
  a.instance.exports.__wasm_call_ctors();
  b.instance.exports._initialize?.();
  cutter = b.instance.exports;
  hb = a.instance.exports;
}
const put = (lib, bytes) => { const p = lib.malloc(bytes.length); new Uint8Array(lib.memory.buffer).set(bytes, p); return p; };

/** A font made ready for shaping. bytes: a plain TrueType or OpenType file. */
export function openFont(bytes) {
  const at = put(hb, bytes), blob = hb.hb_blob_create(at, bytes.length, 1, 0, 0), face = hb.hb_face_create(blob, 0), font = hb.hb_font_create(face), upem = hb.hb_face_get_upem(face);
  hb.hb_font_set_scale(font, upem, upem);
  const set = hb.hb_set_create(), can = new Set(), room = hb.malloc(4096);
  hb.hb_face_collect_unicodes(face, set);
  for (let last = -1; ;) {
    const n = hb.hb_set_next_many(set, last, room, 1024);
    for (const c of new Uint32Array(hb.memory.buffer, room, n)) can.add(c);
    if (n < 1024) break;
    last = new Uint32Array(hb.memory.buffer, room, n)[n - 1];
  }
  hb.free(room);
  hb.hb_set_destroy(set);
  // Old symbol fonts keep their letters in a private place, which HarfBuzz also finds under the normal letters.
  for (const c of [...can]) if (c >= 0xf020 && c <= 0xf0ff) can.add(c - 0xf000);
  return { font, upem, can };
}

/** Gives glyphs from left to right: [{ g, at, w, dx, dy }]. `at` is the place in the text, sizes are parts of the text size. */
export function shape({ font, upem }, text, backwards, before = '', after = '') {
  const all = before + text + after, words = new Uint8Array(new Uint16Array([...Array(all.length).keys()].map((i) => all.charCodeAt(i))).buffer);
  const at = put(hb, words), buffer = hb.hb_buffer_create();
  hb.hb_buffer_add_utf16(buffer, at, all.length, before.length, text.length);
  hb.hb_buffer_guess_segment_properties(buffer);
  hb.hb_buffer_set_direction(buffer, backwards ? 5 : 4);
  hb.hb_shape(font, buffer, 0, 0);
  const n = hb.hb_buffer_get_length(buffer), info = hb.hb_buffer_get_glyph_infos(buffer, 0), place = hb.hb_buffer_get_glyph_positions(buffer, 0);
  const I = new Uint32Array(hb.memory.buffer, info, n * 5), P = new Int32Array(hb.memory.buffer, place, n * 5), out = [];
  for (let i = 0; i < n; i++) out.push({ g: I[i * 5], at: I[i * 5 + 2] - before.length, w: P[i * 5] / upem, dx: P[i * 5 + 2] / upem, dy: P[i * 5 + 3] / upem });
  hb.hb_buffer_destroy(buffer);
  hb.free(at);
  return out;
}
export const advance = ({ font, upem }, g) => hb.hb_font_get_glyph_h_advance(font, g) / upem;

/** Keeps only the given glyphs, under the numbers they already have. Gives null when the font cannot be cut. */
export function cut(bytes, glyphs) {
  const c = cutter, at = put(c, bytes), blob = c.hb_blob_create(at, bytes.length, 1, 0, 0), face = c.hb_face_create(blob, 0), input = c.hb_subset_input_create_or_fail();
  const set = c.hb_subset_input_glyph_set(input);
  for (const g of glyphs) c.hb_set_add(set, g);
  const drop = c.hb_subset_input_set(input, 3); // tables to leave out: a PDF only needs the shapes
  for (const t of ['GSUB', 'GPOS', 'GDEF', 'name', 'DSIG', 'STAT', 'BASE', 'MATH', 'COLR', 'CPAL', 'SVG ', 'CBDT', 'CBLC', 'sbix', 'kern', 'morx', 'mort', 'feat', 'vhea', 'vmtx', 'VORG']) c.hb_set_add(drop, tag(t) | 0);
  c.hb_subset_input_set_flags(input, 0x1 | 0x2 | 0x40); // no hinting, keep glyph numbers, keep the shape of an empty first glyph
  c.hb_subset_input_pin_all_axes_to_default(input, face);
  const made = c.hb_subset_or_fail(face, input);
  let out = null;
  if (made) {
    const result = c.hb_face_reference_blob(made), n = c.hb_blob_get_length(result), from = c.hb_blob_get_data(result, 0);
    if (n) out = new Uint8Array(c.memory.buffer).slice(from, from + n);
    c.hb_blob_destroy(result);
    c.hb_face_destroy(made);
  }
  c.hb_subset_input_destroy(input);
  c.hb_face_destroy(face);
  c.hb_blob_destroy(blob);
  c.free(at);
  return out;
}

// ---------- font files ----------

const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const word = (b, i) => String.fromCharCode(...b.subarray(i, i + 4));

/** The parts of a font file: a map from name to bytes. */
export function tables(bytes, from = 0) {
  const v = view(bytes), out = new Map();
  for (let i = 0, n = v.getUint16(from + 4); i < n; i++) { const e = from + 12 + i * 16, start = v.getUint32(e + 8); out.set(word(bytes, e), bytes.subarray(start, start + v.getUint32(e + 12))); }
  return out;
}
function assemble(kind, parts) {
  const list = [...parts].sort((a, b) => (a[0] < b[0] ? -1 : 1)), n = list.length;
  const out = new Uint8Array(12 + n * 16 + list.reduce((t, [, b]) => t + ((b.length + 3) & ~3), 0)), v = view(out);
  const top = 2 ** Math.floor(Math.log2(n)) * 16;
  v.setUint32(0, kind); v.setUint16(4, n); v.setUint16(6, top); v.setUint16(8, Math.log2(top / 16)); v.setUint16(10, n * 16 - top);
  let at = 12 + n * 16;
  list.forEach(([name, b], i) => {
    const e = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[e + k] = name.charCodeAt(k);
    out.set(b, at);
    let sum = 0;
    for (let k = at; k < at + b.length; k += 4) sum = (sum + v.getUint32(k)) >>> 0;
    v.setUint32(e + 4, sum); v.setUint32(e + 8, at); v.setUint32(e + 12, b.length);
    at += (b.length + 3) & ~3;
  });
  return out;
}

/** Opens TTF, OTF, TTC, WOFF and WOFF2 files and gives a plain font file, or null when it is not a font. */
export async function plainFont(bytes, unpackWoff2) {
  try {
    let kind = word(bytes, 0);
    if (kind === 'wOF2') { bytes = new Uint8Array(await unpackWoff2(bytes)); kind = word(bytes, 0); }
    if (kind === 'ttcf') { const from = view(bytes).getUint32(12); return assemble(view(bytes).getUint32(from), tables(bytes, from)); }
    if (kind === 'wOFF') {
      const v = view(bytes), parts = new Map();
      for (let i = 0; i < v.getUint16(12); i++) {
        const e = 44 + i * 20, at = v.getUint32(e + 4), packed = v.getUint32(e + 8), full = v.getUint32(e + 12), b = bytes.subarray(at, at + packed);
        parts.set(word(bytes, e), packed < full ? unzlibSync(b) : b);
      }
      return assemble(v.getUint32(4), parts);
    }
    if (kind !== 'OTTO' && kind !== 'true' && view(bytes).getUint32(0) !== 0x10000) return null;
    const t = tables(bytes);
    return t.has('cmap') && t.has('head') && t.has('hmtx') ? bytes.slice() : null;
  } catch { return null; }
}

/** What a font file says about itself. */
export function about(bytes) {
  const t = tables(bytes), names = {}, name = t.get('name'), os2 = t.get('OS/2'), head = view(t.get('head')), hhea = t.get('hhea') && view(t.get('hhea')), upem = head.getUint16(18) || 1000;
  if (name) {
    const v = view(name), text = v.getUint16(4);
    for (let i = 0; i < v.getUint16(2); i++) {
      const e = 6 + i * 12, platform = v.getUint16(e), language = v.getUint16(e + 4), id = v.getUint16(e + 6), from = text + v.getUint16(e + 10), b = name.subarray(from, from + v.getUint16(e + 8));
      if (![1, 2, 6, 16, 17].includes(id)) continue;
      let s = '';
      if (platform === 1) s = String.fromCharCode(...b); else for (let k = 0; k + 1 < b.length; k += 2) s += String.fromCharCode((b[k] << 8) | b[k + 1]);
      const good = platform === 3 && language === 0x409 ? 3 : platform === 3 ? 2 : 1;
      if (s.trim() && !(names[id]?.good >= good)) names[id] = { s: s.trim(), good };
    }
  }
  const o = os2 && view(os2), allow = o ? o.getUint16(8) : 0, style = names[17]?.s ?? names[2]?.s ?? '', select = o ? o.getUint16(62) : 0;
  return {
    family: names[16]?.s ?? names[1]?.s ?? '', script: (names[6]?.s ?? 'Font').replace(/[^\w-]/g, '') || 'Font',
    weight: (o && o.getUint16(4)) || (head.getUint16(44) & 1 ? 700 : 400), bold: !!(select & 32) || /\b(bold|black|heavy)\b/i.test(style), italic: !!(select & 1) || !!(head.getUint16(44) & 2) || /italic|oblique/i.test(style),
    // The maker can forbid putting the font into documents, or forbid shortening it.
    barred: (allow & 0xf) === 2 || !!(allow & 0x200), whole: !!(allow & 0x100),
    up: (hhea?.getInt16(4) ?? upem * 0.9) / upem, down: (hhea?.getInt16(6) ?? -upem * 0.2) / upem, box: [36, 38, 40, 42].map((i) => head.getInt16(i) / upem), lean: t.get('post') ? view(t.get('post')).getInt32(4) / 65536 : 0,
    kind: t.has('glyf') ? 'glyf' : t.has('CFF ') ? 'cff' : 'other',
  };
}

/** The outlines inside an OpenType font, and the number each glyph goes by there. Null means they are the same. */
export function outlines(bytes) {
  const b = tables(bytes).get('CFF '), v = view(b);
  const index = (at) => {
    const n = v.getUint16(at);
    if (!n) return { items: [], end: at + 2 };
    const size = b[at + 2], off = (i) => { let x = 0; for (let k = 0; k < size; k++) x = x * 256 + b[at + 3 + i * size + k]; return x; }, base = at + 2 + (n + 1) * size;
    return { items: Array.from({ length: n }, (_, i) => [base + off(i), base + off(i + 1)]), end: base + off(n) };
  };
  const top = index(index(b[2]).end), dict = new Map();
  for (let [i, end] = top.items[0], args = []; i < end;) {
    const c = b[i++];
    if (c === 28) { args.push(v.getInt16(i)); i += 2; } else if (c === 29) { args.push(v.getInt32(i)); i += 4; } else if (c === 30) { while ((b[i] & 15) !== 15 && b[i] >> 4 !== 15) i++; i++; args.push(0); }
    else if (c >= 32 && c <= 246) args.push(c - 139); else if (c >= 247 && c <= 250) args.push((c - 247) * 256 + b[i++] + 108); else if (c >= 251 && c <= 254) args.push(-(c - 251) * 256 - b[i++] - 108);
    else { dict.set(c === 12 ? 1200 + b[i++] : c, args); args = []; }
  }
  if (!dict.has(1230)) return { data: b, names: null };
  const count = v.getUint16(dict.get(17)[0]), names = [0];
  let at = dict.get(15)?.[0] ?? 0;
  if (at < 3) return { data: b, names: null };
  const format = b[at++];
  while (names.length < count) {
    const first = v.getUint16(at);
    at += 2;
    if (!format) { names.push(first); continue; }
    const more = format === 1 ? b[at] : v.getUint16(at);
    at += format;
    for (let k = 0; k <= more && names.length < count; k++) names.push(first + k);
  }
  return { data: b, names };
}
window.pdfToolsShaper = { start, openFont, shape, advance, cut, plainFont, about, outlines, directions, mirrored };
