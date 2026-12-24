// Turns text typed with old Sinhala and Tamil fonts into normal text.
// Those fonts store Latin letters and only draw them as Sinhala or Tamil, so copied text looks like nonsense.
import { toUnicode as sinhala } from 'legacy-fonts-to-unicode/fmabhaya';
import { toUnicode as tamil } from 'legacy-fonts-to-unicode/bamini';

export const KINDS = [['none', 'Leave as it is'], ['fm', 'Sinhala, FM fonts (FM Abhaya)'], ['dl', 'Sinhala, DL fonts (DL Manel)'], ['bamini', 'Tamil, Bamini']];

// DL fonts use the same keys as FM fonts, except for these.
const DL = { '&': ')', ')': '-', '+': '"', '=': '}', '©': 'rH', 'µ': 'oH', 'Æ': '¨', 'Ë': '~', 'Ì': 'Ë', 'Î': 'Ð', 'Ó': 'Ò', 'Û': '`.', 'û': 'Ù', 'ü': 'ã', 'ã': 'vS', '„': 'Ô', '‰': 'ý', '–': 'Ê', '™': 'û' };

/** Word sometimes stores these letters 0xF000 places higher. */
const lower = (s) => s.replace(/[\uf020-\uf0ff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xf000));

export function convert(text, kind) {
  const t = lower(text);
  if (kind === 'fm') return sinhala(t);
  if (kind === 'dl') return sinhala(t.replace(/[&)+=©µÆËÌÎÓÛûüã„‰–™]/g, (c) => DL[c]));
  if (kind === 'bamini') return tamil(t);
  return text;
}

const SI = { sign: /[\u0dca\u0dcf-\u0ddf\u0df2\u0df3]/, letter: /[\u0d85-\u0dc6]/, first: /[\u0d85-\u0d96]/ }, TA = { sign: /[\u0bbe-\u0bcd]/, letter: /[\u0b85-\u0bb9]/, first: /[\u0b85-\u0b94]/ };

/** Part of the letters that cannot be right: a sign with no letter before it, a letter that only starts words in the middle of one, or Latin left over. */
export function faults(text, kind) {
  const { sign, letter, first } = kind === 'bamini' ? TA : SI;
  let bad = 0, all = 0, before = '';
  for (const c of text) {
    if (sign.test(c)) { all++; if (!letter.test(before)) bad++; } else if (letter.test(c)) { all++; if (first.test(c) && (letter.test(before) || sign.test(before))) bad++; } else if (/[A-Za-z\[\]{}\\^_`~]/.test(c)) { all++; bad++; }
    if (c !== '\u200d') before = c;
  }
  return all ? bad / all : 1;
}

/** Guesses how a font stores its letters, from its name and then from what was typed with it. */
export function guess(name, text) {
  const n = name.replace(/^[A-Z]{6}\+/, '').replace(/[\s_-]/g, '');
  if (/^fm[a-z]/i.test(n)) return 'fm';
  if (/^dl[a-z]/i.test(n)) return 'dl';
  if (/^baa?mini/i.test(n)) return 'bamini';
  const t = lower(text);
  const words = t.split(/\s+/).filter((w) => w.length > 2 && !/^[\d.,:/()-]+$/.test(w));
  if (words.length < 4) return 'none';
  // Normal writing seldom has a capital or a sign in the middle of a word.
  const odd = words.filter((w) => /[a-z][A-Z;%=<>\[\]\\|~^`*+].|[a-z][.,][a-z]|^[;,.%\[][a-zA-Z]/.test(w)).length;
  if (odd / words.length < 0.4) return 'none';
  const [a, b] = [faults(convert(t, 'fm'), 'fm'), faults(convert(t, 'bamini'), 'bamini')];
  if (Math.min(a, b) > 0.12 || Math.abs(a - b) < 0.04) return 'none';
  return a < b ? 'fm' : 'bamini';
}

/** Reads every page as pieces of text that share a font. Returns { fonts: Map(name -> sample), pages: [[{ font, text }]] } */
export async function readPieces(view, say, stopped = () => false) {
  const fonts = new Map(), pages = [];
  for (let n = 1; n <= view.numPages && !stopped(); n++) {
    say(`Reading page ${n} of ${view.numPages}`);
    const page = await view.getPage(n);
    await page.getOperatorList(); // loads the fonts, which is where their names are
    const { items } = await page.getTextContent({ disableNormalization: true });
    const names = new Map(), pieces = [];
    for (const it of items) {
      if (it.str === undefined) continue;
      if (!names.has(it.fontName)) {
        let name = '';
        try { const f = page.commonObjs.get(it.fontName); name = f?.name || (/^g_d\d/.test(f?.loadedName ?? 'g_d0') ? '' : f.loadedName); } catch { /* not loaded: treated as a font without a name */ }
        names.set(it.fontName, name.replace(/^[A-Z]{6}\+/, '') || 'Font without a name');
      }
      const last = pieces.at(-1), blank = !it.str.trim(), font = blank && last ? last.font : names.get(it.fontName);
      const text = it.str + (it.hasEOL ? '\n' : '');
      if (!blank) { const old = fonts.get(font) ?? ''; if (old.length < 4000) fonts.set(font, old + text); }
      if (last?.font === font) last.text += text; else pieces.push({ font, text });
    }
    page.cleanup();
    pages.push(pieces);
  }
  return { fonts, pages };
}

export const fix = (pages, kinds) => pages.map((pieces) => pieces.map((p) => convert(p.text, kinds.get(p.font) ?? 'none')).join('').replace(/[ \t]+\n/g, '\n').trim());
