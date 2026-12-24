// Fonts for text that is put into a PDF: finds them, loads them, picks one for every letter, and places the shapes.
// Built-in fonts cover plain Latin text. Everything else is shaped with a real font, which is then stored in the PDF.
import { PDFDocument, PDFName, PDFOperator, PDFString, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import { script } from './view.js';
import { h, toBlob, bytesOf } from './dom.js';
import { UserError } from './errors.js';

export const FAMILIES = {
  sans: { name: 'Arial', css: 'Arial, Helvetica, "Liberation Sans", "Noto Sans", system-ui, sans-serif', files: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], like: ['Arimo', 'Noto Sans'] },
  serif: { name: 'Times', css: '"Times New Roman", Times, "Liberation Serif", "Noto Serif", serif', files: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], like: ['Tinos', 'Noto Serif'] },
  mono: { name: 'Courier', css: '"Courier New", Courier, "Liberation Mono", monospace', files: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'], like: ['Cousine', 'Noto Sans Mono'] },
};

// ---------- the built-in fonts ----------

const plain = new Map();
let ready;
export function builtIn() {
  ready ??= (async () => {
    const doc = await PDFDocument.create();
    for (const [key, f] of Object.entries(FAMILIES)) for (const [i, file] of f.files.entries()) {
      const font = await doc.embedFont(StandardFonts[file]);
      plain.set(key + i, { file, font, can: new Set(font.getCharacterSet()), width: new Map() });
    }
  })();
  return ready;
}
const slotOf = (s) => (s.bold ? 1 : 0) + (s.italic ? 2 : 0);
/** Which built-in family is closest to a font: sans, serif or mono. */
export const kindOf = (family) => (FAMILIES[family] ? family : stores.get(family)?.kind ?? 'sans');
export const builtInFor = (s) => plain.get(kindOf(s.family) + slotOf(s));
export function builtInWidth(f, ch) {
  if (!f.width.has(ch)) f.width.set(ch, f.font.widthOfTextAtSize(ch, 1000) / 1000);
  return f.width.get(ch);
}

// ---------- the list of fonts ----------

let shaper, waiting, version = 0;
const catalogue = new Map(); // name -> { name, kind, weights, scripts, script }
/** Loads the list of fonts and the part that shapes text. */
export function openFonts() {
  waiting ??= Promise.all([script('font-list.js'), script('shaper.js').then(() => window.pdfToolsShaper.start())]).then(() => {
    for (const [name, look, , weights, scripts, main] of window.pdfToolsData['font-list']) catalogue.set(name, { name, look, weights, scripts, main });
    shaper = window.pdfToolsShaper;
    version++;
  }).catch((e) => { waiting = null; throw e; });
  return waiting;
}

const simple = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
// Well-known fonts that may not be shared, and free ones made to look alike or serve the same language.
const LOOKALIKE = { arial: 'sans', helvetica: 'sans', timesnewroman: 'serif', times: 'serif', couriernew: 'mono', courier: 'mono', calibri: 'Carlito', cambria: 'Caladea', georgia: 'Gelasio', comicsans: 'Comic Neue', comicsansms: 'Comic Neue', segoeui: 'Selawik', garamond: 'EB Garamond', futura: 'Jost', baskerville: 'Libre Baskerville', bodoni: 'Bodoni Moda', franklingothic: 'Libre Franklin', gillsans: 'Lato', brushscript: 'Yesteryear', iskoolapota: 'Noto Sans Sinhala', nirmalaui: 'Noto Sans Sinhala', latha: 'Noto Sans Tamil', bamini: 'Noto Sans Tamil', mangal: 'Noto Sans Devanagari', msgothic: 'Noto Sans JP', yugothic: 'Noto Sans JP', simsun: 'Noto Serif SC', microsoftyahei: 'Noto Sans SC', malgungothic: 'Noto Sans KR', traditionalarabic: 'Noto Naskh Arabic', simplifiedarabic: 'Noto Naskh Arabic', leelawadee: 'Noto Sans Thai' };
const LANGUAGE = { hindi: 'devanagari', marathi: 'devanagari', nepali: 'devanagari', sanskrit: 'devanagari', urdu: 'arabic', persian: 'arabic', farsi: 'arabic', pashto: 'arabic', kurdish: 'arabic', punjabi: 'gurmukhi', odia: 'oriya', assamese: 'bengali', bangla: 'bengali', russian: 'cyrillic', ukrainian: 'cyrillic', bulgarian: 'cyrillic', serbian: 'cyrillic', amharic: 'ethiopic', tigrinya: 'ethiopic', burmese: 'myanmar', cambodian: 'khmer', laotian: 'lao', chinese: 'chinese', yiddish: 'hebrew', dhivehi: 'thaana', berber: 'tifinagh' };

/** Finds fonts by name or by language. Gives { list: [{ key, name, note }], alike } */
export async function findFonts(text, most = 60) {
  const want = simple(text), own = [...stores.values()].filter((s) => s.own);
  const mine = own.filter((s) => simple(s.name).includes(want)).map((s) => ({ key: s.key, name: s.name, own: true }));
  const basic = Object.entries(FAMILIES).filter(([, f]) => simple(f.name).includes(want)).map(([key, f]) => ({ key, name: f.name }));
  await openFonts();
  const tongue = LANGUAGE[want] ?? want, hits = [];
  for (const f of catalogue.values()) {
    const n = simple(f.name), at = n.indexOf(want), speaks = want.length > 2 && f.scripts.split(' ').some((s) => simple(s).startsWith(tongue));
    if (at >= 0 || speaks) hits.push([at < 0 ? (/^Noto/.test(f.name) ? 3 : 4) : n === want ? 0 : at ? 2 : 1, f]);
  }
  const alike = want && LOOKALIKE[want], swap = alike && !hits.some(([r]) => !r) ? { key: FAMILIES[alike] ? alike : `web:${alike}`, name: FAMILIES[alike]?.name ?? alike } : null;
  return { list: [...mine, ...basic, ...hits.sort((a, b) => a[0] - b[0]).slice(0, most).map(([, f]) => ({ key: `web:${f.name}`, name: f.name, note: noteOf(f) }))], alike: swap && (FAMILIES[swap.key] || catalogue.has(swap.name)) ? swap : null };
}
const SAID = { 'latin-ext': 0, 'cyrillic-ext': 0, 'greek-ext': 0, math: 0, symbols: 0, symbols2: 0, vietnamese: 0, menu: 0 };
const noteOf = (f) => { const l = f.scripts.split(' ').filter((s) => SAID[s] !== 0 && s !== 'latin').map((s) => s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())); return l.length > 3 ? `${l.slice(0, 3).join(', ')} and more` : l.join(', '); };
export const fontName = (key) => FAMILIES[key]?.name ?? stores.get(key)?.name ?? key.replace(/^\w+:/, '');

// ---------- loading ----------

const stores = new Map(); // key -> { key, name, kind, own, slots: [normal, bold, italic, both] }
const loading = new Map(), failed = new Map(), listeners = new Set();
/** Runs when a font has arrived, so that what is on screen can be drawn again. Gives a function that stops it. */
export const onFonts = (run) => { listeners.add(run); return () => listeners.delete(run); };

function storeFor(key) {
  if (stores.has(key)) return stores.get(key);
  const f = key.startsWith('web:') && catalogue.get(key.slice(4));
  if (!f) return null;
  const s = { key, name: f.name, kind: { r: 'serif', m: 'mono' }[f.look] ?? 'sans', slots: f.weights.map((w) => (w ? { weight: w } : null)) };
  stores.set(key, s);
  return s;
}
/** The best file of a family for a style, and what has to be imitated. */
function slotFor(store, s) {
  const { slots } = store, want = slotOf(s);
  for (const i of [want, want & 2 ? 2 : 0, want & 1, 0, 2, 1, 3]) if (slots[i]) return { i, thick: !!(want & 1) && !(i & 1), lean: !!(want & 2) && !(i & 2) };
  return null;
}
const NONE = 'This font cannot be used. Choose another font.';
function loadSlot(store, i) {
  const slot = store.slots[i], id = `${store.key}|${i}`;
  if (slot.face) return null;
  if (failed.has(id) && Date.now() - failed.get(id) < 60000) return null;
  if (!loading.has(id)) loading.set(id, (async () => {
    try {
      let bytes = slot.bytes;
      if (!bytes) {
        const name = `${encodeURIComponent(store.name)}/${slot.weight}${i > 1 ? 'i' : ''}`;
        await script(`../api/fonts/${name}.js`);
        const text = window.pdfToolsFonts?.[`${store.name}/${slot.weight}${i > 1 ? 'i' : ''}`];
        if (!text) throw new Error(`Missing ${name}`);
        bytes = await shaper.plainFont(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
        delete window.pdfToolsFonts[`${store.name}/${slot.weight}${i > 1 ? 'i' : ''}`];
        if (!bytes) throw new Error(`Not a font: ${name}`);
      }
      await addFace(store, i, bytes);
    } catch (e) { console.warn(e); failed.set(id, Date.now()); }
    loading.delete(id);
    version++;
    for (const run of listeners) run();
  })());
  return loading.get(id);
}
const quote = (name) => `"pdf ${name.replace(/["\\]/g, '')}"`;
async function addFace(store, i, bytes) {
  const info = shaper.about(bytes), made = shaper.openFont(bytes);
  const face = { ...made, bytes, info, id: `${store.key}|${i}`, names: info.kind === 'cff' ? shaper.outlines(bytes).names : null };
  const look = { weight: i & 1 ? '700' : '400', style: i & 2 ? 'italic' : 'normal' };
  // Letters that built-in fonts have keep them, so a font that only helps out is limited to the rest.
  const rest = [...made.can].filter((c) => !plain.get('sans0').can.has(c)).sort((a, b) => a - b), ranges = [];
  for (const c of rest) { const r = ranges.at(-1); if (r && c - r[1] <= 1) r[1] = c; else ranges.push([c, c]); }
  for (const [name, more] of [[store.name, {}], [`help ${store.name}`, ranges.length ? { unicodeRange: ranges.map(([a, b]) => `U+${a.toString(16)}-${b.toString(16)}`).join() } : null]]) {
    if (!more) continue;
    try { const f = new FontFace(quote(name).slice(1, -1), bytes.slice(), { ...look, ...more }); await f.load(); document.fonts.add(f); } catch (e) { console.warn(e); }
  }
  store.slots[i].face = face;
}

/** Gets a font ready, or tells the visitor why it cannot be used. */
export async function useFont(key, s = {}) {
  if (!key || FAMILIES[key]) return;
  await Promise.all([openFonts(), builtIn()]);
  const store = storeFor(key), slot = store && slotFor(store, s);
  if (!slot) throw new UserError(NONE);
  if (!store.slots[slot.i].face) { failed.delete(`${key}|${slot.i}`); await loadSlot(store, slot.i); }
  if (!store.slots[slot.i].face) throw new UserError(`${store.name} could not be loaded. Check your internet, or choose another font.`);
}

// ---------- fonts the visitor adds ----------

const keep = (mode, run) => new Promise((resolve) => {
  try {
    const ask = indexedDB.open('fonts', 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore('files');
    ask.onerror = () => resolve(null);
    ask.onsuccess = () => { const t = ask.result.transaction('files', mode), r = run(t.objectStore('files')); t.oncomplete = () => { ask.result.close(); resolve(r?.result); }; t.onerror = t.onabort = () => { ask.result.close(); resolve(null); }; };
  } catch { resolve(null); }
});
async function addOwn(bytes, label) {
  const good = await shaper.plainFont(bytes, async (b) => { await script('woff2.js'); return window.pdfToolsWoff2(b); });
  if (!good) throw new UserError(`"${label}" is not a font we can read. Use a TTF, OTF, WOFF or WOFF2 file.`);
  const info = shaper.about(good);
  if (info.barred) throw new UserError(`The maker of "${info.family || label}" does not allow it to be put into PDFs. Choose another font.`);
  if (info.kind === 'other') throw new UserError(`"${label}" is a kind of font that PDFs cannot hold. Choose another font.`);
  const name = info.family || label.replace(/\.[^.]+$/, ''), key = `own:${name}`;
  const store = stores.get(key) ?? { key, name, own: true, kind: /mono|courier|consol/i.test(name) ? 'mono' : /serif(?!.*sans)|times|roman/i.test(name) && !/sans/i.test(name) ? 'serif' : 'sans', slots: [null, null, null, null] };
  const i = (info.bold || info.weight >= 600 ? 1 : 0) + (info.italic ? 2 : 0), was = store.slots[i];
  store.slots[i] = { bytes: good };
  try { await addFace(store, i, good); } catch (e) { console.warn(e); store.slots[i] = was; throw new UserError(`"${label}" is not a font we can read. Use a TTF, OTF, WOFF or WOFF2 file.`); }
  stores.set(key, store);
  version++;
  return { key, id: `${name}|${i}`, bytes: good };
}
/** Adds font files. They stay available on the next visit. Gives the key of the last one. */
export async function addFonts(files) {
  await Promise.all([openFonts(), builtIn()]);
  let key = null, problem = null;
  for (const f of files) {
    try {
      const made = await addOwn(await bytesOf(f), f.name);
      key = made.key;
      await keep('readwrite', (s) => s.put(made.bytes, made.id));
    } catch (e) { problem = e; }
  }
  for (const run of listeners) run();
  if (!key) throw problem;
  return { key, problem };
}
export async function removeFont(key) {
  const name = stores.get(key)?.name;
  await keep('readwrite', (s) => { for (let i = 0; i < 4; i++) s.delete(`${name}|${i}`); });
  const store = stores.get(key);
  if (store) store.own = false; // text that already uses it keeps working
}
let recalled;
/** Brings back fonts that were added on an earlier visit. */
export function recall() {
  recalled ??= (async () => {
    const saved = await keep('readonly', (s) => s.getAll());
    if (!saved?.length) return;
    await Promise.all([openFonts(), builtIn()]);
    for (const b of saved) { try { await addOwn(b, 'font'); } catch (e) { console.warn(e); } }
  })().catch((e) => console.warn(e));
  return recalled;
}
export const canLookInComputer = () => 'queryLocalFonts' in window;
let installed;
/** Fonts installed on the visitor's computer. The browser asks the visitor first. */
export async function installedFonts() {
  if (!installed) {
    let all;
    try { all = await window.queryLocalFonts(); } catch { throw new UserError('Your browser did not give access to the fonts on your computer.'); }
    if (!all.length) throw new UserError('No fonts were shared. Allow access to fonts in your browser, or add a font file.');
    installed = new Map();
    for (const f of all) installed.set(f.family, [...(installed.get(f.family) ?? []), f]);
  }
  return [...installed.keys()].sort((a, b) => a.localeCompare(b));
}
export async function useInstalled(family) {
  await Promise.all([openFonts(), builtIn()]);
  const slots = new Map(), list = installed.get(family);
  for (const f of list) { const i = (/\bbold\b/i.test(f.style) && !/semi|extra|ultra|demi/i.test(f.style) ? 1 : 0) + (/italic|oblique/i.test(f.style) ? 2 : 0), usual = /^(regular|normal|book|roman|bold|italic|oblique|bold italic|bold oblique)$/i.test(f.style); if (!slots.has(i) || usual) slots.set(i, f); }
  let key = null, problem = null;
  for (const f of slots.values()) { try { ({ key } = await addOwn(await bytesOf(await f.blob()), f.family)); } catch (e) { problem = e; } }
  if (!key) throw problem;
  for (const run of listeners) run();
  return key;
}

// ---------- choosing a font for each letter ----------

const SKIP = /^[\p{Default_Ignorable_Code_Point}\p{Variation_Selector}]+$/u, SHARED = /^[\p{sc=Common}\p{sc=Inherited}]+$/u;
const EAST = /[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\p{sc=Bopo}\u3000-\u303f\uff00-\uffef]/u;
const PICTURE = /\p{Emoji_Presentation}|\p{Emoji}\ufe0f/u;
/** Letters that change shape or place next to each other, or run from right to left. */
export const JOINED = /[\u0590-\u109f\u1700-\u18af\u1900-\u1cff\ua800-\uabff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{11fff}\u{1e800}-\u{1eeff}]/u;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{10fff}\u{1e800}-\u{1eeff}]/u;
const parts = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const letters = (text) => (parts && /[^\u0020-\u02ff]/.test(text) ? [...parts.segment(text)].map((p) => p.segment) : [...text]);

let byScript = null;
const answers = new Map();
/** Fonts to try for a letter that the chosen font does not have, best first. */
function helpers(ch, kind, around) {
  if (EAST.test(ch)) {
    const all = around + ch, home = navigator.language ?? '';
    const where = /[\p{sc=Hira}\p{sc=Kana}]/u.test(all) ? 'JP' : /\p{sc=Hang}/u.test(all) ? 'KR' : /^ja/.test(home) ? 'JP' : /^ko/.test(home) ? 'KR' : /^zh-(tw|hk|hant)/i.test(home) ? 'TC' : 'SC';
    return [where, 'SC', 'TC', 'JP', 'KR'].map((w) => `${kind === 'serif' ? 'Noto Serif' : 'Noto Sans'} ${w}`);
  }
  const id = `${kind}${ch}`;
  if (!answers.has(id)) {
    if (!byScript) {
      const groups = new Map();
      for (const f of catalogue.values()) if (/^Noto/.test(f.name) && /^(?!Jpan|Kore|Han)\w{4}$/.test(f.main)) groups.set(f.main, [...(groups.get(f.main) ?? []), f.name]);
      byScript = [];
      for (const [code, names] of groups) { try { byScript.push([new RegExp(`\\p{scx=${code}}`, 'u'), names.sort((a, b) => a.length - b.length)]); } catch { /* this browser does not know the script */ } }
    }
    const { like } = FAMILIES[kind], out = [], first = String.fromCodePoint(ch.codePointAt(0));
    if (/[\p{sc=Latn}\p{sc=Grek}\p{sc=Cyrl}\p{sc=Common}\p{sc=Inherited}]/u.test(first)) out.push(...like);
    for (const [test, names] of byScript) if (test.test(first)) out.push(...names.filter((n) => /^Noto (Serif|Naskh)/.test(n) === (kind === 'serif')), ...names);
    if (/[\p{sc=Common}\p{sc=Inherited}]/u.test(first)) out.push('Noto Sans Symbols', 'Noto Sans Symbols 2', 'Noto Sans Math', 'Noto Music');
    answers.set(id, [...new Set([...out, 'Noto Sans'])].filter((n) => catalogue.has(n)).slice(0, 7));
  }
  return answers.get(id);
}

let missing = new Set();
const helping = { sans: new Set(), serif: new Set(), mono: new Set() };
const covers = (face, text) => [...text].every((c) => face.can.has(c.codePointAt(0)) || SKIP.test(c));
const need = (promise) => { if (promise) missing.add(promise); };

/** Splits text into parts that one font can write: [{ text, kind: 'own' | 'shaped' | 'drawn', w, ... }], in reading order. Widths are parts of the text size. */
const done = new Map();
let doneFor = -1;
export function itemize(text, s, backwards = false, around = '') {
  if (doneFor !== version || done.size > 5000) { done.clear(); doneFor = version; }
  const id = `${s.family}|${slotOf(s)}|${backwards}|${text}|${EAST.test(text) ? around : ''}`;
  if (done.has(id)) return done.get(id);
  const before = missing.size, out = work(text, s, backwards, around);
  if (missing.size === before) done.set(id, out);
  return out;
}
function work(text, s, backwards, around) {
  const kind = kindOf(s.family), base = builtInFor(s);
  let mine = null;
  if (!FAMILIES[s.family]) {
    if (!shaper) need(openFonts().catch(() => {}));
    else { const store = storeFor(s.family), slot = store && slotFor(store, s); if (slot) { const f = store.slots[slot.i]; if (f.face) mine = { ...slot, face: f.face }; else need(loadSlot(store, slot.i)); } }
  }
  const runs = [];
  const choose = (c, last) => {
    if (mine && covers(mine.face, c)) return mine;
    if (last?.face && SHARED.test(c) && covers(last.face, c)) return last;
    if (PICTURE.test(c)) return 'drawn';
    if ([...c].every((x) => base.can.has(x.codePointAt(0)))) return 'own';
    if (!shaper) { need(openFonts().catch(() => {})); return 'drawn'; }
    for (const name of helpers(c, kind, around + text)) {
      const store = storeFor(`web:${name}`), slot = store && slotFor(store, s), f = slot && store.slots[slot.i];
      if (!f) continue;
      if (f.face) { if (covers(f.face, c)) { helping[kind].add(store.name); return { ...slot, face: f.face }; } continue; }
      const wait = loadSlot(store, slot.i);
      if (wait) { need(wait); return 'drawn'; }
    }
    return 'drawn';
  };
  let lead = '';
  for (const c of letters(text)) {
    const last = runs.at(-1);
    if (SKIP.test(c)) { if (last) last.text += c; else lead += c; continue; }
    const use = choose(c, last?.use), face = use.face ?? use, kind2 = SHARED.test(c) ? null : JOINED.test(c);
    // One font can hold both Latin and, say, Sinhala letters. Each kind is shaped by its own rules, so they never share a part.
    if (last && (last.use.face ?? last.use) === face && (kind2 === null || last.joined === null || last.joined === kind2)) { last.text += c; last.joined ??= kind2; } else { runs.push({ use, text: lead + c, joined: kind2 }); lead = ''; }
  }
  let at = 0;
  return runs.map(({ use, text: t }) => {
    const from = at;
    at += t.length;
    if (use === 'own') return { text: t, kind: 'own', show: backwards ? [...t].reverse().map((c) => shaper?.mirrored(c) ?? c).join('') : t, w: [...t].reduce((n, c) => n + (base.can.has(c.codePointAt(0)) ? builtInWidth(base, c) : 0), 0) };
    if (use === 'drawn') { ruler.font = canvasFont(s, 100); return { text: t, kind: 'drawn', w: ruler.measureText(t).width / 100 }; }
    const glyphs = shaper.shape(use.face, t, backwards, text.slice(0, from), text.slice(at));
    return { text: t, kind: 'shaped', ...use, backwards, glyphs, w: glyphs.reduce((n, g) => n + g.w, 0) };
  });
}

/** Runs something that measures text again and again until every font it needs has arrived. */
export async function settle(run) {
  await builtIn();
  for (let i = 0; ; i++) {
    missing = new Set();
    const out = run();
    if (!missing.size || i > 12) return out;
    await Promise.all(missing);
  }
}

/** Direction of every letter, or null when all of it runs from left to right. */
export function levelsOf(text) {
  if (!RTL.test(text)) return null;
  if (!shaper) { need(openFonts().catch(() => {})); return null; }
  return shaper.directions(text).levels;
}
/** Puts the parts of one line in the order they appear on the page. Each has a `level`. */
export function inOrder(list) {
  const top = Math.max(0, ...list.map((p) => p.level ?? 0));
  if (!top) return list;
  const out = [...list];
  for (let n = top; n > 0; n--) for (let i = 0; i < out.length; i++) {
    if ((out[i].level ?? 0) < n) continue;
    let k = i;
    while (k < out.length && (out[k].level ?? 0) >= n) k++;
    out.splice(i, k - i, ...out.slice(i, k).reverse());
    i = k;
  }
  return out;
}

const EACH = /[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\u3000-\u303f\uff00-\uffef]/u, NOSPACE = /[\p{sc=Thai}\p{sc=Laoo}\p{sc=Khmr}\p{sc=Mymr}\p{sc=Talu}\p{sc=Lana}]+/gu;
const NOSTART = /[\u3001\u3002\uff0c\uff0e\uff1a\uff1b\uff1f\uff01\u300d\u300f\u3011\u3015\u3009\u300b\uff09\uff3d\uff5d\u30fc\u3005\u3041\u3043\u3045\u3047\u3049\u3063\u3083\u3085\u3087\u30a1\u30a3\u30a5\u30a7\u30a9\u30c3\u30e3\u30e5\u30e7,.!?:;)\]}%\u2019\u201d]/u, NOEND = /[\u300c\u300e\u3010\u3014\u3008\u300a\uff08\uff3b\uff5b([{\u2018\u201c]/u;
let splitter;
/** Places where a line may end in languages that do not put spaces between words. */
export function gaps(text) {
  const out = new Set();
  if (EACH.test(text)) { let at = 0, was = ''; for (const c of letters(text)) { if (was && (EACH.test(c) || EACH.test(was)) && !NOSTART.test(c) && !NOEND.test(was)) out.add(at); at += c.length; was = c; } }
  if (typeof Intl.Segmenter === 'function') for (const m of text.matchAll(NOSPACE)) { splitter ??= new Intl.Segmenter('th', { granularity: 'word' }); for (const w of splitter.segment(m[0])) if (w.index) out.add(m.index + w.index); }
  return out;
}

// ---------- on screen ----------

const ruler = document.createElement('canvas').getContext('2d');
export const cssFamily = (family) => { const kind = kindOf(family), help = [...helping[kind]].map((n) => quote(`help ${n}`)); return [...(FAMILIES[family] ? [] : [quote(fontName(family))]), ...help, FAMILIES[kind].css].join(', '); };
export const canvasFont = (s, px) => `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} ${px}px ${cssFamily(s.family)}`;

const pictures = new Map();
/** Letters that no font has, such as emoji, are drawn by the browser and placed as a sharp picture. */
export async function drawnWord(p, s) {
  const key = `${p.text}|${s.family}|${s.bold}|${s.italic}|${s.color}`;
  if (!pictures.has(key)) {
    const px = 160, g = h('canvas').getContext('2d');
    g.font = canvasFont(s, px);
    const m = g.measureText(p.text), left = Math.ceil(m.actualBoundingBoxLeft) + 4, up = Math.ceil(m.actualBoundingBoxAscent) + 4;
    g.canvas.width = left + Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + 4;
    g.canvas.height = up + Math.ceil(m.actualBoundingBoxDescent) + 4;
    g.font = canvasFont(s, px);
    g.fillStyle = s.color;
    g.fillText(p.text, left, up);
    pictures.set(key, { png: await bytesOf(await toBlob(g.canvas, 'image/png')), left: left / px, up: up / px, w: g.canvas.width / px, h: g.canvas.height / px });
  }
  return pictures.get(key);
}

// ---------- into the PDF ----------

const N = (s) => PDFName.of(s), hex4 = (n) => n.toString(16).padStart(4, '0'), utf16 = (t) => [...Array(t.length).keys()].map((i) => hex4(t.charCodeAt(i))).join('');
const num = (v) => { const s = (Math.abs(v) < 1e-6 ? 0 : v).toFixed(4); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };

/** Notes that a document uses a font. The font itself goes in when the document is saved, cut down to the letters used. */
export function fontIn(doc, face) {
  const all = (doc.typeFonts ??= new Map());
  if (!all.has(face.id)) { all.set(face.id, { face, ref: doc.context.nextRef(), said: new Map() }); doc.typeFinish = () => finishFonts(doc); }
  return all.get(face.id);
}
/** What a glyph is called when words are copied from the PDF. */
function plainName(face, g) {
  if (!face.nominal) { face.nominal = new Map(); for (const c of [...face.can].sort((a, b) => a - b)) { if (c >= 0xf000 && c < 0xf100) continue; for (const x of shaper.shape(face, String.fromCodePoint(c), false)) if (!face.nominal.has(x.g)) face.nominal.set(x.g, String.fromCodePoint(c)); } }
  return face.nominal.get(g);
}

/** Instructions that write a shaped part. m: where the text starts, as [a b c d x y] with the size left out. */
export function writeGlyphs(use, p, size, name, m, color) {
  const { face, said } = use, id = (g) => hex4(face.names ? face.names[g] : g);
  const ends = [...new Set(p.glyphs.map((g) => g.at))].sort((a, b) => a - b), groups = [];
  for (const g of p.glyphs) { const last = groups.at(-1); if (last && last[0].at === g.at) last.push(g); else groups.push([g]); }
  let out = '', list = '', rise = 0, off = 0; // off: how far the pen is from where the next glyph belongs
  const flush = () => { if (list) out += `[${list}] TJ `; list = ''; };
  const space = (group) => group?.length === 1 && Math.abs(group[0].dy - rise) < 1e-5 && p.text[group[0].at] === ' ' && (ends[ends.indexOf(group[0].at) + 1] ?? p.text.length) === group[0].at + 1;
  for (let n = 0; n < groups.length; n++) {
    const group = groups[n];
    const { at } = group[0];
    let text = p.text.slice(at, ends[ends.indexOf(at) + 1] ?? p.text.length).replace(/[\u200b\u2060\ufeff]/g, '');
    if (p.backwards && text.length === 1) text = shaper.mirrored(text); // brackets are named by how they look
    const alone = group.length === 1 && text && (said.get(group[0].g) ?? text) === text;
    if (alone) said.set(group[0].g, text);
    else {
      let left = text;
      for (const { g } of group) { if (said.has(g)) { left = left.replace(said.get(g), ''); continue; } const c = face.can.size < 3000 ? plainName(face, g) : undefined; if (c && left.includes(c)) { said.set(g, c); left = left.replace(c, ''); } }
      for (const { g } of group) if (!said.has(g)) { said.set(g, left || '\u200b'); left = ''; }
      flush();
      // A space right after a named letter belongs to it, because Chrome leaves out a space that stands alone there when words are copied.
      if (!p.backwards && space(groups[n + 1]) && !group.some((g) => Math.abs(g.dy - rise) > 1e-5)) { const [g] = groups[++n]; group.push(g); said.set(g.g, ' '); text += ' '; }
      out += `/Span <</ActualText <feff${utf16(text)}>>> BDC `;
    }
    for (const g of group) {
      if (Math.abs(g.dy - rise) > 1e-5) { flush(); rise = g.dy; out += `${num(rise * size)} Ts `; }
      const move = off + g.dx;
      if (Math.abs(move) > 1e-5) list += num(-move * 1000);
      list += `<${id(g.g)}>`;
      off = g.w - shaper.advance(face, g.g) - g.dx;
    }
    if (!alone) { flush(); out += 'EMC '; }
  }
  flush();
  const [a, b, c, d, x, y] = m, tilt = p.lean ? 0.21 : 0;
  return `BT /${name} ${num(size)} Tf ${p.thick ? `${color.replace(/rg$/, 'RG')} ${num(size * 0.03)} w 2 Tr ` : ''}${[a, b, c + tilt * a, d + tilt * b, x, y].map(num).join(' ')} Tm ${out}${rise ? '0 Ts ' : ''}ET`;
}

/** Puts the fonts into the document. Call before saving it or copying its pages. */
export function finishFonts(doc) {
  const { context } = doc;
  for (const { face, ref, said } of doc.typeFonts?.values() ?? []) {
    const { info, names } = face, glyphs = [...said.keys()].sort((a, b) => a - b), cid = (g) => (names ? names[g] : g);
    const small = info.whole ? null : shaper.cut(face.bytes, glyphs), bytes = small ?? face.bytes, cff = info.kind === 'cff';
    let seed = 0;
    for (const g of glyphs) seed = (seed * 31 + g + 7) >>> 0;
    const name = small ? `${[...Array(6).keys()].map((i) => String.fromCharCode(65 + (Math.floor(seed / 26 ** i) % 26))).join('')}+${info.script}` : info.script;
    const file = context.register(cff ? context.flateStream(shaper.outlines(bytes).data, { Subtype: 'CIDFontType0C' }) : context.flateStream(bytes, { Length1: bytes.length }));
    const k = (v) => Math.round(v * 1000);
    const about = context.register(context.obj({ Type: 'FontDescriptor', FontName: name, Flags: 4 | (info.italic ? 64 : 0), FontBBox: info.box.map(k), ItalicAngle: Math.round(info.lean), Ascent: k(info.up), Descent: k(info.down), CapHeight: k(info.up * 0.75), StemV: info.bold ? 140 : 80, [cff ? 'FontFile3' : 'FontFile2']: file }));
    const widths = glyphs.map((g) => [cid(g), Number((shaper.advance(face, g) * 1000).toFixed(3))]).sort((a, b) => a[0] - b[0]);
    const inner = context.register(context.obj({ Type: 'Font', Subtype: cff ? 'CIDFontType0' : 'CIDFontType2', BaseFont: name, CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: about, DW: 1000, W: widths.flatMap(([g, w]) => [g, [w]]), ...(cff ? {} : { CIDToGIDMap: 'Identity' }) }));
    const pairs = glyphs.map((g) => `<${hex4(cid(g))}> <${utf16(said.get(g))}>`), blocks = [];
    for (let i = 0; i < pairs.length; i += 100) blocks.push(`${Math.min(100, pairs.length - i)} beginbfchar\n${pairs.slice(i, i + 100).join('\n')}\nendbfchar`);
    const map = context.register(context.flateStream(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
    context.assign(ref, context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [inner], ToUnicode: map }));
  }
}

// ---------- one line of text, for the simpler tools ----------

/** Measures one line. The result can be drawn with drawLine. style: { family, bold, italic, color }. */
export async function setLine(text, style) {
  const s = { family: 'sans', color: '#1a1a1a', ...style };
  if (!FAMILIES[s.family]) await useFont(s.family, s);
  const list = await settle(() => {
    const levels = levelsOf(text), out = [];
    for (let i = 0; i < text.length;) { let k = i + 1; while (k < text.length && (levels?.[k] ?? 0) === (levels?.[i] ?? 0) && !(levels?.[i] % 2 && (text[k] === ' ') !== (text[i] === ' '))) k++; const level = levels?.[i] ?? 0; out.push(...itemize(text.slice(i, k), s, level % 2 === 1, text).map((p) => ({ ...p, level }))); i = k; }
    return inOrder(out);
  });
  let x = 0;
  for (const p of list) { p.x = x; x += p.w; if (p.kind === 'drawn') p.pic = await drawnWord(p, s); }
  if (s.soft) for (const p of list) p.thick = false; // a chosen font is not made bold when it has no bold
  return { parts: list, w: x, s, rtl: RTL.test(/\p{L}/u.exec(text)?.[0] ?? '') };
}
const colorOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Draws a line with its left end at x, y on the page (in PDF places). angle: degrees. */
export async function drawLine(doc, page, line, { x, y, size, angle = 0, opacity }) {
  const { s } = line, base = builtInFor(s), a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), shared = (doc.typeThings ??= new Map());
  const once = async (key, make) => { if (!shared.has(key)) shared.set(key, await make()); return shared.get(key); };
  const see = opacity === undefined ? {} : { opacity };
  for (const p of line.parts) {
    const at = { x: x + cos * p.x * size, y: y + sin * p.x * size };
    if (p.kind === 'own') { page.drawText(p.show, { ...at, size, font: await once(base.file, () => doc.embedFont(StandardFonts[base.file])), color: rgb(...colorOf(s.color)), rotate: degrees(angle), ...see }); continue; }
    if (p.kind === 'drawn') {
      const { pic } = p, dx = -pic.left * size, dy = (pic.up - pic.h) * size;
      page.drawImage(await once(pic, () => doc.embedPng(pic.png)), { x: at.x + cos * dx - sin * dy, y: at.y + sin * dx + cos * dy, width: pic.w * size, height: pic.h * size, rotate: degrees(angle), ...see });
      continue;
    }
    const use = fontIn(doc, p.face), key = page.node.newFontDictionary('Type', use.ref).asString().slice(1), color = `${colorOf(s.color).map(num).join(' ')} rg`;
    const gs = opacity === undefined ? '' : `/${page.node.newExtGState('Type', doc.context.obj({ Type: 'ExtGState', ca: opacity, CA: opacity })).asString().slice(1)} gs `;
    page.getContentStream().push(PDFOperator.of('Q', [`q ${gs}${color} ${writeGlyphs(use, p, size, key, [cos, sin, -sin, cos, at.x, at.y], color)}`]));
  }
}

/** The same line as instructions, for the inside of a form box. add(kind, ref) gives a name for a font or picture. */
export async function lineCode(doc, line, { x, y, size }, add) {
  const { s } = line, base = builtInFor(s), color = `${colorOf(s.color).map(num).join(' ')} rg`, out = [], shared = (doc.typeThings ??= new Map());
  const once = async (key, make) => { if (!shared.has(key)) shared.set(key, await make()); return shared.get(key); };
  for (const p of line.parts) {
    const at = x + p.x * size;
    if (p.kind === 'own') out.push(`q ${color} BT /${add('Font', (await once(base.file, () => doc.embedFont(StandardFonts[base.file]))).ref)} ${num(size)} Tf 1 0 0 1 ${num(at)} ${num(y)} Tm ${base.font.encodeText(p.show)} Tj ET Q`);
    else if (p.kind === 'drawn') { const { pic } = p, { ref } = await once(pic, () => doc.embedPng(pic.png)); out.push(`q ${num(pic.w * size)} 0 0 ${num(pic.h * size)} ${num(at - pic.left * size)} ${num(y + (pic.up - pic.h) * size)} cm /${add('XObject', ref)} Do Q`); }
    else { const use = fontIn(doc, p.face); out.push(`q ${color} ${writeGlyphs(use, p, size, add('Font', use.ref), [1, 0, 0, 1, at, y], color)} Q`); }
  }
  return out.join('\n');
}
