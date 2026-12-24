// Turns the letters on a page into lines and paragraphs that can be edited, breaks text into lines, and draws edited things into a PDF.
import { PDFArray, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { N, apply, hexOf, mul, num, readFont, rewrite, sight, walk } from './content.js';
import { FAMILIES, JOINED, builtIn, builtInFor, cssFamily, drawnWord, fontIn, gaps, inOrder, itemize, kindOf, letters as clusters, levelsOf, settle, writeGlyphs } from './type.js';

const { OPS } = globalThis.pdfToolsPdfjs; // set by view.js

const familyOf = (title) => (/courier|mono|consol|typewriter|cmtt/i.test(title) ? 'mono' : /times|serif(?!.*sans)|roman|georgia|garamond|cambria|palatino|bookman|century|minion|caladea|tinos|^cm[rbt]|merriweather|playfair|baskerville|caslon|lora/i.test(title) && !/sans/i.test(title) ? 'serif' : 'sans');

/** Style of new text. `font` is only set for text that keeps a font of the PDF. */
export const plainStyle = (more) => ({ family: 'sans', bold: false, italic: false, size: 14, color: '#14263a', ...more });
export const cssOf = (s, fonts) => {
  let f = s.font && fonts?.get(s.font);
  // A PDF keeps only finished letter shapes. The browser cannot join those again (Sinhala, Tamil, Arabic), so a font that can is shown while writing.
  if (f && (f.joined ??= [...f.can?.keys() ?? []].some((k) => JOINED.test(k)))) f = null;
  return { fontFamily: f?.css ? `"${f.css}", ${cssFamily(s.family)}` : cssFamily(s.family), fontKerning: FAMILIES[s.family] ? 'none' : 'normal', fontVariantLigatures: FAMILIES[s.family] ? 'none' : 'normal', fontWeight: s.bold && !f?.css ? 700 : 400, fontStyle: s.italic && !f?.css ? 'italic' : 'normal' };
};

/** Finds the codes that write a word in a font of the PDF, or null when a letter is missing. */
function codesFor(font, word) {
  const out = [];
  for (let i = 0; i < word.length;) {
    let n = Math.min(4, word.length - i);
    while (n && !font.can.has(word.slice(i, i + n))) n--;
    if (!n) return null;
    out.push(font.can.get(word.slice(i, i + n)));
    i += n;
  }
  return out;
}

// ---------- reading a page ----------

async function shownBy(pg) {
  const list = await pg.getOperatorList({ annotationMode: 0 }), out = [], saved = [];
  let color = '#000000', font = null;
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i], args = list.argsArray[i];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) saved.push([color, font]);
    else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) [color, font] = saved.pop() ?? [color, font];
    else if (op === OPS.setFillRGBColor) color = typeof args[0] === 'string' ? args[0] : `#${[...args].slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    else if (op === OPS.setFont) [font] = args;
    else if (op === OPS.showText) {
      let f = null;
      try { f = pg.commonObjs.get(font); } catch { /* not loaded */ }
      out.push({ glyphs: args[0].filter((g) => typeof g === 'object' && g), color, font: f && !f.missingFile && !f.isType3Font ? font : null, vertical: !!f?.vertical, unit: f?.isType3Font ? f.fontMatrix?.[0] ?? 0.001 : 0.001 });
    }
  }
  return out;
}

/** Everything that can be clicked on a page: { width, height, blocks, pictures, letters }. turn: how far the visitor has turned it. */
export async function readPage(doc, view, index, turn = 0) {
  const page = doc.getPage(index), s = sight(page, turn), pg = await view.getPage(index + 1);
  const shown = await shownBy(pg);
  let w = walk(doc, page, (n) => shown[n]);
  if (w.shows !== shown.length) w = { ...w, letters: [] }; // the two readers disagree, so do not risk removing the wrong letters
  const fonts = new Map(), good = [], odd = [], letters = [];
  for (const l of w.letters) {
    const [a, b, c, d, x, y] = mul(l.m, s.to), across = Math.hypot(a, b);
    if (!across || !l.font?.name) continue;
    const corners = [[0, -0.22], [l.em, -0.22], [0, 0.78], [l.em, 0.78]].map(([u, v]) => [a * u + c * v + x, b * u + d * v + y]);
    const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
    const cut = { path: l.path, op: l.op, i: l.i, skip: l.skip, bytes: l.bytes };
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), cut };
    if (l.tr !== 3 && l.tr !== 7) letters.push(box); else { letters.push({ ...box, unseen: true }); continue; }
    const size = Math.abs(a * d - b * c) / across;
    const strange = (!l.ch && !l.spoken?.first) || /[\u0000-\u001f\ufffd\ue000-\uf8ff]/.test(l.ch);
    if (l.vertical || a <= 0 || Math.abs(b) > 0.02 * a || d >= 0 || size < 3 || size > 400 || x > s.width || x + l.em * across < 0 || y < 0 || y - size > s.height) continue;
    const key = `${l.font.path}|${l.font.name}`;
    if (!fonts.has(key)) {
      const f = readFont(w.parts.get(l.font.path).resources, l.font.name);
      fonts.set(key, { ...f, path: l.font.path, name: l.font.name, title: f.name, css: l.css, family: familyOf(f.name), bold: /bold|black|heavy|semibd|demi|^cmbx/i.test(f.name), italic: /italic|oblique|^cmti|^cmsl/i.test(f.name) });
    }
    // A sign without a known letter, such as a special bullet, can be moved but not typed over.
    const ch = strange ? String.fromCharCode(0xe000 + (l.code.reduce((n, v) => n * 256 + v, 0) % 0x1900)) : l.ch;
    if (!l.spoken) fonts.get(key).can.set(ch, { code: l.code, em: l.em });
    const slant = c / -d;
    if (l.spoken?.first) { // one more shape of a letter that is already there
      const f = l.spoken.first;
      if (l.em > 0 && !f.w) [f.x, f.w] = [x, l.em * across]; // dots can come before the letter they belong to
      else if (l.em > 0) f.w = Math.max(f.x + f.w, x + l.em * across) - f.x;
      f.codes.push({ code: l.code, em: l.em });
      (f.twins ??= []).push(cut);
      continue;
    }
    (strange ? odd : good).push({ ch: ch.replace(/\s/g, ' '), codes: [{ code: l.code, em: l.em }], x, y, w: l.em * across, size, cut, key, stretch: across / size, slant: Math.abs(slant) < 0.02 ? 0 : slant, color: l.color, ink: l.fill, heavy: l.tr === 2 });
    if (l.spoken && !strange) l.spoken.first = good.at(-1);
  }
  linksOn(doc, page, s, good);
  let more = [...w.parts.values()].some((p) => p.list.some(({ op }) => op === 'sh' || op === 'BI')); // whether the page shows things that are not in the lists below
  const pictures = [];
  for (const p of w.pictures) {
    const m = mul(p.m, s.to);
    const box = (pts) => { const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
    let b = box([[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => apply(m, u, v)));
    const edges = [[0, 0, s.width, s.height]];
    if (p.clip) edges.push(box([[p.clip[0], p.clip[1]], [p.clip[2], p.clip[3]], [p.clip[0], p.clip[3]], [p.clip[2], p.clip[1]]].map(([u, v]) => apply(s.to, u, v))));
    for (const e of edges) b = [Math.max(b[0], e[0]), Math.max(b[1], e[1]), Math.min(b[2], e[2]), Math.min(b[3], e[3])];
    const [x, y] = b, bw = b[2] - x, bh = b[3] - y;
    if (bw < 6 || bh < 6 || bw * bh > s.width * s.height * 0.85) { more ||= bw >= 6 && bh >= 6; continue; } // a whole-page scan or background is not a picture to move
    pictures.push({ x, y, w: bw, h: bh, m: p.m, path: p.path, op: p.op, n: p.n, top: p.top, name: p.name, fill: p.fill });
  }
  const drawings = [];
  for (const d of w.drawings) {
    if (d.fixed) { more = true; continue; }
    const far = mul(d.m, s.to), pen = d.stroke ? ((d.line.width ?? 1) * Math.sqrt(Math.abs(far[0] * far[3] - far[1] * far[2]))) / 2 : 0;
    const bits = d.bits.filter((b) => b.length).map((b) => { const q = b.map((p) => apply(s.to, ...p)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x = Math.min(...xs) - pen, y = Math.min(...ys) - pen; return { x, y, w: Math.max(...xs) + pen - x, h: Math.max(...ys) + pen - y }; });
    let clip = null;
    if (d.clip) { const a = apply(s.to, d.clip[0], d.clip[1]), b = apply(s.to, d.clip[2], d.clip[3]); clip = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; }
    const x = Math.max(clip?.x ?? 0, Math.min(...bits.map((b) => b.x))), y = Math.max(clip?.y ?? 0, Math.min(...bits.map((b) => b.y)));
    const bw = Math.min(clip ? clip.x + clip.w : s.width, Math.max(...bits.map((b) => b.x + b.w))) - x, bh = Math.min(clip ? clip.y + clip.h : s.height, Math.max(...bits.map((b) => b.y + b.h))) - y;
    if (!(bw >= 0 && bh >= 0) || bw * bh > s.width * s.height * 0.85) { more ||= bw * bh > 0 && !/^(1 g|1 1 1 rg)$/.test(d.inks[0]?.ops ?? ''); continue; }
    drawings.push({ ...d, x, y, w: bw, h: bh, bits, blank: !d.stroke && /^(1 g|1 1 1 rg|0 0 0 0 k)$/.test(d.inks[0]?.ops ?? '') });
  }
  for (const d of drawings) ruled(d, good);
  return { width: s.width, height: s.height, fonts, letters, pictures, drawings, more, odd: paragraphs(lines(odd, fonts), fonts), blocks: paragraphs(lines(good, fonts), fonts, [...drawings, ...pictures, ...odd.map((l) => ({ x: l.x, y: l.y - l.size, w: l.w, h: l.size }))]), scan: !letters.length && w.pictures.length > 0, sideways: !good.length && letters.length > 0 };
}

/** The letters that stand together over a line or a link, or nothing when it does not fit some words exactly. */
function wordsAt(box, letters, fits) {
  const on = letters.filter((l) => l.x + l.w / 2 > box.x && l.x + l.w / 2 < box.x + box.w && fits(l)).sort((a, b) => a.x - b.x);
  if (!on.some((l) => l.ch !== ' ')) return [];
  const near = 0.35 * on[0].size, end = Math.max(...on.map((l) => l.x + l.w));
  if (on.some((l, i) => i && (Math.abs(l.y - on[0].y) > 0.1 * l.size || l.x - on[i - 1].x - on[i - 1].w > l.size))) return [];
  return Math.abs(on[0].x - box.x) < near && Math.abs(end - box.x - box.w) < near ? on : [];
}
/** A line drawn close under some words, or through them, is part of those words, so that it goes along when they change. */
function ruled(d, letters) {
  if (d.bits.length !== 1 || d.h > 3 || d.w < 3) return;
  const mid = d.y + d.h / 2;
  for (const [kind, from, to] of [['under', 0.02, 0.32], ['strike', -0.36, -0.16]]) {
    const on = wordsAt(d, letters, (l) => d.h < 0.16 * l.size && mid - l.y > from * l.size && mid - l.y < to * l.size);
    if (!on.length || on.some((l) => l[kind])) continue;
    for (const l of on) l[kind] = d;
    d.rule = true;
    return;
  }
}
/** Tells letters which link of the page they carry. */
function linksOn(doc, page, s, letters) {
  const all = page.node.Annots();
  if (!(all instanceof PDFArray)) return;
  for (let i = 0; i < all.size(); i++) {
    const b = linkBox(all.lookup(i), s);
    if (b) for (const l of wordsAt(b, letters, (l2) => l2.y > b.y && l2.y - 0.3 * l2.size < b.y + b.h && b.h < 2 * l2.size)) l.link = i;
  }
}
function linkBox(a, s) {
  const r = a?.get?.(N('Subtype')) === N('Link') && a.lookup(N('Rect'));
  if (!(r instanceof PDFArray)) return null;
  const n = [0, 1, 2, 3].map((k) => r.lookup(k).asNumber()), p = apply(s.to, n[0], n[1]), q = apply(s.to, n[2], n[3]);
  return { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const round = (v, k = 100) => Math.round(v * k) / k;

function lines(letters, fonts) {
  const rows = [];
  for (const l of letters.sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && l.y - row.y < 0.2 * Math.min(row.size, l.size)) { row.letters.push(l); row.size = Math.max(row.size, l.size); } else rows.push({ y: l.y, size: l.size, letters: [l] });
  }
  const out = [];
  for (const row of rows) {
    const sorted = row.letters.sort((a, b) => a.x - b.x), parts = [];
    for (const l of sorted) {
      const part = parts.at(-1), before = part?.at(-1);
      // Some files print a letter twice to make it look bold.
      const twin = part?.slice(-3).find((o) => o.ch === l.ch && l.ch !== ' ' && Math.abs(o.x - l.x) < 0.2 * l.size && Math.abs(o.x - l.x) < 0.5 * l.w);
      if (twin) { (twin.twins ??= []).push(l.cut); continue; }
      const gap = before ? l.x - before.x - before.w : 0;
      if (!part || gap > Math.max(before.size, l.size) * 0.85) parts.push([l]); else part.push(l);
    }
    // Words pulled far apart to fill a line are still one line.
    const mark = parts.length > 4 && BULLET.test(`${parts[0].map((l) => l.ch).join('').trim()} `) ? parts.shift() : null;
    const words = parts.map((p) => p.map((l) => l.ch).join('').trim()), gaps2 = parts.slice(1).map((p, i) => p[0].x - parts[i].at(-1).x - parts[i].at(-1).w), usual = median(gaps2);
    if (parts.length > 3 && words.filter((w) => /^\p{Ll}+[,.;:]?$/u.test(w)).length > parts.length * 0.7 && usual < 5 * row.size && gaps2.every((g) => Math.abs(g - usual) < 0.4 * usual)) parts.splice(0, parts.length, parts.flat());
    if (mark) parts.unshift(mark);
    for (const part of parts) {
      while (part.at(-1)?.ch === ' ') part.pop();
      while (part[0]?.ch === ' ') part.shift();
      if (!part.length) continue;
      const gaps = [];
      part.forEach((l, i) => { const p = part[i - 1]; if (p && p.ch !== ' ' && l.ch !== ' ') gaps.push((l.x - p.x - p.w) / l.size); });
      const track = gaps.length > 3 ? median(gaps) : 0, chars = [], cuts = [], jumps = [];
      part.forEach((l, i) => {
        const p = part[i - 1], f = fonts.get(l.key);
        const s = { font: l.key, family: f.family, bold: f.bold, italic: f.italic, size: round(l.size), color: l.color, ...(l.ink ? { ink: l.ink } : {}), ...(Math.abs(l.stretch - 1) > 0.01 ? { stretch: round(l.stretch, 1000) } : {}), ...(l.slant ? { slant: round(l.slant, 1000) } : {}), ...(Math.abs(track) > 0.015 ? { track: round(track, 1000) } : {}), ...(l.heavy ? { heavy: true } : {}), ...(l.under ? { under: true } : {}), ...(l.strike ? { strike: true } : {}), ...(l.link !== undefined ? { link: l.link } : {}) };
        const gap = p ? (l.x - p.x - p.w) / l.size : 0;
        if (p && p.ch !== ' ' && l.ch !== ' ' && gap > track + 0.17) { const { under, strike, link, ...bare } = chars.at(-1).s; chars.push({ ch: ' ', s: under === s.under && strike === s.strike && link === s.link ? chars.at(-1).s : bare }); }
        if (l.ch !== ' ' && gap > track + 0.17 && chars.at(-1)?.ch === ' ') { const wide = round(gap + (p.ch === ' ' ? p.w / l.size : 0), 1000); if (wide > 0.45 || wide < 0.2) jumps.push([chars.length - 1, wide]); }
        chars.push({ ch: l.ch, s });
        cuts.push(l.cut, ...(l.twins ?? []));
      });
      // One or two uneven spaces are tab stops and keep their width. More than that is a line stretched to the edge.
      if (jumps.length < 3) for (const [n, wide] of jumps) chars[n] = { ch: ' ', s: { ...chars[n].s, wide } };
      const words = new Map(); // how the PDF wrote each word, for scripts where a letter has many shapes
      if (part.some((l) => JOINED.test(l.ch))) {
        const mixed = readingOrder(chars);
        chars.splice(0, chars.length, ...mixed.list);
        if (mixed.turned) jumps.length = 0;
        let word = [];
        const close = () => { if (word.length) words.set(`${word[0].key}|${readingOrder(word.map((l) => ({ ch: l.ch }))).list.map((c) => c.ch).join('')}`, word.flatMap((l) => l.codes)); word = []; };
        part.forEach((l, i) => { const p = part[i - 1]; if (l.ch === ' ' || (p && (l.key !== p.key || (l.x - p.x - p.w) / l.size > track + 0.17))) close(); if (l.ch !== ' ') word.push(l); });
        close();
      }
      const rules = [...new Set(part.flatMap((l) => [l.under, l.strike].filter(Boolean)))], end = part.at(-1), sizes = new Map();
      for (const l of part) sizes.set(round(l.size, 10), (sizes.get(round(l.size, 10)) ?? 0) + 1);
      const size = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
      out.push({ x: part[0].x, r: end.x + end.w, y: median(part.map((l) => l.y)), size, chars: chars.flatMap((c) => c.ch.split('').map((ch) => ({ ch, s: c.s }))), cuts, rules, words, look: `${part[0].key}|${part[0].color}` });
    }
  }
  return out;
}

const RIGHT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, LEFT = /[\p{L}\p{N}]/u;
/** Letters are read from left to right on the page. This puts Arabic, Hebrew and the like in the order they are typed. */
function readingOrder(list) {
  const side = list.map(({ ch }) => (/[\u0660-\u0669\u06f0-\u06f9]/.test(ch) ? 'L' : RIGHT.test(ch) ? 'R' : LEFT.test(ch) ? 'L' : ' '));
  const right = side.filter((s) => s === 'R').length;
  if (!right) return { list, turned: false };
  const flip = (a, want) => { // turns round each stretch that starts and ends with a wanted letter
    for (let i = 0; i < a.length; i++) {
      if (a[i].side !== want) continue;
      let end = i;
      for (let k = i; k < a.length && (a[k].side === want || a[k].side === ' '); k++) if (a[k].side === want) end = k;
      a.splice(i, end - i + 1, ...a.slice(i, end + 1).reverse());
      i = end;
    }
    return a;
  };
  const all = list.map((c, i) => ({ c, side: side[i] }));
  const out = right * 2 >= side.filter((s) => s === 'L').length ? flip(all.reverse(), 'L') : flip(all, 'R');
  // Brackets between such letters face the other way when typed.
  const near = (i, by) => { for (let k = i + by; out[k]; k += by) if (out[k].side !== ' ') return out[k].side; return null; };
  return { list: out.map((o, i) => { const at = o.side === ' ' ? '()[]{}<>\u00ab\u00bb'.indexOf(o.c.ch) : -1; return at < 0 || near(i, -1) === 'L' || near(i, 1) === 'L' ? o.c : { ...o.c, ch: '()[]{}<>\u00ab\u00bb'[at ^ 1] }; }), turned: true };
}

const BULLET = /^([•●▪■◦○‣⁃∙·*–—\-]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s/;

function paragraphs(all, fonts, signs = []) {
  const groups = [], open = [];
  const text = (l) => l.chars.map((c) => c.ch).join('');
  for (const l of all) l.item = signs.some((d) => d.w < 3 * l.size && d.h < 1.7 * l.size && l.x - d.x - d.w > 0 && l.x - d.x - d.w < 3 * l.size && d.y + d.h / 2 < l.y + 0.2 * l.size && d.y + d.h / 2 > l.y - l.size); // a drawn bullet stands before it
  for (const l of all.sort((a, b) => a.y - b.y || a.x - b.x)) {
    let best = null;
    for (const g of open) {
      const p = g.at(-1), gap = l.y - p.y, first = g.length === 1;
      if (Math.abs(p.size - l.size) > 0.05 * l.size || gap < 0.8 * l.size || gap > 1.65 * l.size) continue;
      if (!first && Math.abs(gap - (p.y - g.at(-2).y)) > 0.12 * l.size) continue;
      const near = 0.35 * l.size, left = first ? null : g[1].x;
      const lined = first ? Math.abs(l.x - p.x) < near || (l.x < p.x && p.x - l.x < 4 * l.size && l.r > p.x + 4 * l.size) || (BULLET.test(text(p)) && l.x > p.x && l.x - p.x < 3 * l.size) : Math.abs(l.x - left) < near;
      const middle = Math.abs((l.x + l.r) / 2 - (p.x + p.r) / 2) < near && Math.abs(l.x - p.x) > near && (first || g.middle);
      if (!(g.middle ? middle : lined || middle) || BULLET.test(text(l)) || l.item) continue;
      best = g;
      if (first) g.middle = middle && !lined;
      break;
    }
    if (best) best.push(l); else { const g = [l]; groups.push(g); open.push(g); }
    while (open.length && l.y - open[0].at(-1).y > 60) open.shift();
  }
  // A line that ends early was ended on purpose, so what follows is something else.
  const blocks = [];
  for (const g of groups) {
    const wide = Math.max(...g.map((l) => l.r - l.x)), right = Math.max(...g.map((l) => l.r));
    const filled = (p, l) => {
      const word = (text(l).split(' ')[0].length / l.chars.length) * (l.r - l.x);
      return g.middle ? p.r - p.x + word + 0.4 * l.size > wide - 0.6 * l.size : p.r + word + 0.4 * l.size > right - 0.6 * l.size;
    };
    // Sinhala, Tamil and many others have no small letters to show that a sentence goes on. There the whole group has to look like running text.
    const said = g.map(text), plain = g.length > 2 && said.filter((t) => /^[^\p{L}]*\p{Lo}/u.test(t)).length > 0.7 * g.length;
    const flows = plain && g.slice(1).filter((l, i) => filled(g[i], l)).length >= 0.6 * (g.length - 1) && (/\p{Lo}\p{M}*[.!?\u0964]/u.test(said.join(' ')) || said.join(' ').split(' ').length >= 2 * g.length);
    let now = [g[0]];
    for (const l of g.slice(1)) {
      const p = now.at(-1), full = filled(p, l);
      // Short lines under each other are lists or table cells, unless the sentence clearly goes on.
      const long = (p.r - p.x) / p.size > (flows ? 2.5 : /^\p{Ll}/u.test(text(l)) ? 6 : 15);
      if (full && long) now.push(l); else { blocks.push(block(now, g.middle, fonts)); now = [l]; }
    }
    blocks.push(block(now, g.middle, fonts));
  }
  return blocks;
}

function block(ls, middle, fonts) {
  const chars = [], breaks = [], rtl = ls.every((l) => RIGHT.test(l.chars.find((c) => RIGHT.test(c.ch) || LEFT.test(c.ch))?.ch ?? ''));
  for (const l of ls) {
    if (chars.length) {
      if (chars.at(-1).ch !== ' ' && !/[-\u00ad]/.test(chars.at(-1).ch)) chars.push({ ch: ' ', s: chars.at(-1).s });
      breaks.push(chars.length);
    }
    chars.push(...l.chars);
  }
  const many = ls.length > 1, rest = many ? ls.slice(1) : ls;
  const x = many && !middle ? Math.min(...rest.map((l) => l.x)) : Math.min(...ls.map((l) => l.x)), r = Math.max(...ls.map((l) => l.r));
  const size = Math.max(...chars.map((c) => c.s.size));
  const even = ls.length > 2 && ls.slice(0, -1).every((l) => r - l.r < 0.12 * ls[0].size);
  const gap = many ? (ls.at(-1).y - ls[0].y) / (ls.length - 1) / size : 1.2;
  return { runs: runsOf(chars), breaks, x, y: ls[0].y, w: many ? r - x + 0.01 : null, indent: many && !middle ? round(ls[0].x - x) : 0, gap: round(gap, 1000), align: middle ? 'center' : even ? 'justify' : 'left', cuts: ls.flatMap((l) => l.cuts), rules: ls.flatMap((l) => l.rules), fonts, words: new Map(ls.flatMap((l) => [...l.words])), ...(rtl && !many ? { right: r - x } : {}),
    box: { x: Math.min(...ls.map((l) => l.x)), y: ls[0].y - 0.95 * ls[0].size, w: r - Math.min(...ls.map((l) => l.x)), h: ls.at(-1).y - ls[0].y + 1.2 * ls[0].size } };
}

// ---------- text with styles ----------

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function runsOf(chars) {
  const out = [];
  for (const { ch, s } of chars) { const last = out.at(-1); if (last && same(last.s, s)) last.t += ch; else out.push({ t: ch, s }); }
  return out;
}
export const charsOf = (runs) => runs.flatMap((r) => Array.from({ length: r.t.length }, (_, i) => ({ ch: r.t[i], s: r.s })));
export const textOf = (item) => item.runs.map((r) => r.t).join('');

const shapeKey = (s) => [s.font, s.family, s.bold, s.italic, s.size, s.stretch, s.track].join();

/** Breaks the text of an item into lines. Lines the visitor did not touch keep the breaks they had. */
export function layout(item, pageWidth) {
  const chars = charsOf(item.runs), max = Math.max(...item.runs.map((r) => r.s.size), 1), lead = item.gap * max;
  const limit = item.w ?? Math.max(max * 2, pageWidth - item.x - 2);
  const fonts = item.origin?.fonts;
  const all = chars.map((c) => c.ch).join(''), levels = levelsOf(all), ends = gaps(all), odd = (i) => (levels?.[i] ?? 0) % 2 === 1;
  const level = (list, i) => { let at = i; for (const p of list) { p.level = levels?.[i] ?? 0; p.at = at; at += p.text.length; } return list; };
  let kept = [], sure = 0;
  if (item.origin && item.origin.w === item.w && item.origin.breaks) {
    const old = charsOf(item.origin.runs);
    while (sure < old.length && sure < chars.length && old[sure].ch === chars[sure].ch && (old[sure].s === chars[sure].s || shapeKey(old[sure].s) === shapeKey(chars[sure].s))) sure++;
    kept = item.origin.breaks.filter((b) => b < sure);
  }
  const piece = (s, text, space, backwards) => {
    if (space && s.wide) return [{ s, text, kind: 'gap', w: s.wide * s.size }];
    const font = s.font && fonts?.get(s.font), n = text.length, track = (s.track ?? 0) * s.size;
    if (font) {
      const codes = JOINED.test(text) ? item.origin.words?.get(`${s.font}|${text}`) : codesFor(font, text);
      if (codes) return [{ s, text, kind: 'pdf', codes, w: codes.reduce((t, c) => t + c.em, 0) * s.size * (s.stretch ?? 1) + track * n }];
      if (space) return [{ s, text, kind: 'gap', w: 0.26 * s.size * n + track * n }];
    }
    return itemize(text, s, backwards, all).map((p) => ({ ...p, s, w: p.w * s.size + (p.kind === 'own' ? track * p.text.length : 0) }));
  };
  const pieces = (from, to, space) => {
    const out = [];
    for (let i = from; i < to;) { let k = i + 1; while (k < to && chars[k].s === chars[i].s && levels?.[k] === levels?.[i]) k++; out.push(...level(piece(chars[i].s, all.slice(i, k), space, odd(i)), i)); i = k; }
    return out;
  };
  const total = (list) => list.reduce((t, p) => t + p.w, 0);
  const out = [];
  let line, begun = 0;
  const start = (first) => { line = { parts: [], w: 0, from: begun, indent: first ? item.indent ?? 0 : 0, wrapped: false }; out.push(line); };
  const put = (list) => { line.parts.push(...list); line.w += total(list); };
  start(true);
  let gap = null;
  for (let i = 0; i < chars.length;) {
    if (chars[i].ch === '\n') { gap = null; start(false); i++; begun = i; continue; }
    let k = i;
    const space = chars[i].ch === ' ';
    while (k < chars.length && chars[k].ch !== '\n' && (chars[k].ch === ' ') === space) { k++; if (!space && (chars[k - 1].ch === '-' || kept.includes(k) || ends.has(k))) break; }
    const list = pieces(i, k, space);
    if (space) { if (i === begun) put(list); else gap = list; i = k; continue; }
    const pastKept = k > sure, full = line.w + total(gap ?? []) + total(list) > limit - line.indent + 0.6;
    if (line.parts.length && (kept.includes(i) || (pastKept && full))) { line.wrapped = true; start(false); } else if (gap) put(gap);
    gap = null;
    if (total(list) > limit - line.indent && !line.parts.length && k - i > 1 && pastKept) { // one very long word
      for (let c = i, step; c < k; c += step) { step = clusters(all.slice(c, k))[0].length; const one = pieces(c, c + step, false); if (line.parts.length && line.w + total(one) > limit - line.indent) { line.wrapped = true; start(false); } put(one); }
    } else put(list);
    i = k;
  }
  if (gap) put(gap);
  const room = item.w ?? Math.max(...out.map((l) => l.w + l.indent), max * 0.5);
  out.forEach((l, n) => {
    const free = room - l.w - l.indent, first = l.from < all.length ? all.slice(l.from).split('\n', 1)[0] : '';
    const align = item.auto && RIGHT.test(/[\p{L}]/u.exec(first)?.[0] ?? '') ? 'right' : item.align;
    // A single line that runs from right to left keeps its right end where it was.
    let x = item.right !== undefined && item.w === null && item.align === 'left' ? item.right - l.w : l.indent + (align === 'center' ? free / 2 : align === 'right' ? free : 0);
    l.parts = inOrder(l.parts);
    const spaces = l.parts.filter((p) => p.text === ' ').length, extra = item.align === 'justify' && l.wrapped && spaces && free > -0.12 * max * spaces ? free / spaces : 0;
    l.x = x;
    l.y = n * lead;
    for (const p of l.parts) { p.x = x; x += p.w + (p.text === ' ' ? extra : 0); }
  });
  return { lines: out, w: room, h: (out.length - 1) * lead + max * 1.2, up: max * 0.95, lead, max };
}

/** Where an item sits on its page. Text is placed by its first baseline. */
export function boxOf(item, pageWidth) {
  if (item.type !== 'text') return { x: item.x, y: item.y, w: item.w, h: item.h };
  const l = layout(item, pageWidth), left = Math.min(0, ...l.lines.map((n) => n.x));
  return { x: item.x + left, y: item.y - l.up, w: l.w - left, h: l.h };
}

/** The place of each letter of an item on its page: [{ i, x, y, w, h, line }], for marking and erasing some of its words. */
export function letterBoxes(item, pageWidth) {
  const out = [], l = layout(item, pageWidth);
  l.lines.forEach((n, line) => {
    for (const p of n.parts) {
      const all = p.text.length, own = p.codes?.length === all ? p.codes.map((c) => c.em) : Array(all).fill(1), sum = own.reduce((t, v) => t + v, 0) || 1;
      let x = 0;
      for (let k = 0; k < all; k++) { const w = (own[k] / sum) * p.w; out.push({ i: p.at + k, x: item.x + p.x + (p.level % 2 ? p.w - x - w : x), y: item.y + n.y - 0.78 * p.s.size, w, h: p.s.size, line }); x += w; }
    }
  });
  return out;
}

// ---------- shapes, used on screen and in the PDF ----------

/** Gives lists of [letter, ...numbers] like an SVG path, in points on the page. */
export function outline(it) {
  const { x, y, w, h: t } = it, at = (u, v) => [x + (it.flipX ? 1 - u : u) * w, y + (it.flipY ? 1 - v : v) * t];
  if (it.type === 'ink') {
    const p = it.points.map(([u, v]) => [x + u * w, y + v * t]), out = [['M', ...p[0]]];
    for (let i = 1; i < p.length - 1; i++) {
      const from = i === 1 ? p[0] : [(p[i - 1][0] + p[i][0]) / 2, (p[i - 1][1] + p[i][1]) / 2], to = [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2];
      out.push(['C', ...[0, 1].map((k) => from[k] + (2 / 3) * (p[i][k] - from[k])), ...[0, 1].map((k) => to[k] + (2 / 3) * (p[i][k] - to[k])), ...to]);
    }
    out.push(['L', ...p.at(-1)]);
    return out;
  }
  if (it.shape === 'ellipse') {
    const k = 0.2239, c = (...v) => v.flatMap((_, i) => (i % 2 ? [] : at(v[i], v[i + 1])));
    return [['M', ...at(0.5, 0)], ['C', ...c(1 - k, 0, 1, k, 1, 0.5)], ['C', ...c(1, 1 - k, 1 - k, 1, 0.5, 1)], ['C', ...c(k, 1, 0, 1 - k, 0, 0.5)], ['C', ...c(0, k, k, 0, 0.5, 0)], ['Z']];
  }
  if (it.shape === 'tick') return [['M', ...at(0, 0.55)], ['L', ...at(0.36, 1)], ['L', ...at(1, 0)]];
  if (it.shape === 'cross') return [['M', ...at(0, 0)], ['L', ...at(1, 1)], ['M', ...at(1, 0)], ['L', ...at(0, 1)]];
  if (it.shape === 'line' || it.shape === 'arrow') {
    const a = at(0, 0), b = at(1, 1), out = [['M', ...a], ['L', ...b]];
    if (it.shape === 'arrow') {
      const turn = Math.atan2(b[1] - a[1], b[0] - a[0]), size = Math.min(8 + it.width * 3, Math.hypot(w, t) * 0.6);
      const wing = (d) => [b[0] - size * Math.cos(turn + d), b[1] - size * Math.sin(turn + d)];
      out.push(['M', ...wing(0.5)], ['L', ...b], ['L', ...wing(-0.5)]);
    }
    return out;
  }
  return [['M', x, y], ['L', x + w, y], ['L', x + w, y + t], ['L', x, y + t], ['Z']];
}
export const svgPath = (list) => list.map(([c, ...v]) => c + v.map((n) => n.toFixed(2)).join(' ')).join('');
const pdfPath = (list) => list.map(([c, ...v]) => `${v.map(num).join(' ')} ${{ M: 'm', L: 'l', C: 'c', Z: 'h' }[c]}`).join('\n');
const rgb = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
/** The lines under or through marked words. */
export const markLine = (kind, r) => ({ y: kind === 'under' ? r.y + r.h * 0.93 : r.y + r.h * 0.58, w: Math.max(0.7, r.h * 0.06) });

// ---------- putting everything into a PDF ----------

/** Empty boxes and example words of a layout: they show on the screen, but not in the PDF. */
export const isEmpty = (it) => it.type === 'slot' || (it.type === 'text' && it.sample !== undefined && textOf(it) === it.sample);

/** Changes one page. items are drawn in order, except the one in `hold`, which is only taken out (it is being edited on screen). */
export async function applyItems(doc, page, items, hold = null, { apart = false, only = false } = {}) {
  await builtIn();
  const shared = (doc.editorThings ??= new Map());
  const once = async (key, make) => { if (!shared.has(key)) shared.set(key, await make()); return shared.get(key); };
  const views = new Map(), look = (turn) => { if (!views.has(turn)) views.set(turn, sight(page, turn)); return views.get(turn); };
  const jobs = [];
  for (const it of items) {
    if (it === hold || it.type === 'gone' || isEmpty(it)) continue;
    const job = { it, s: look(it.turn) };
    if (it.type === 'text') {
      job.text = await settle(() => layout(it, job.s.width));
      for (const l of job.text.lines) for (const p of l.parts) {
        if (p.kind === 'own') p.ref = await once(builtInFor(p.s).file, async () => (await doc.embedFont(StandardFonts[builtInFor(p.s).file])).ref);
        if (p.kind === 'shaped') { p.use = fontIn(doc, p.face); p.ref = p.use.ref; }
        if (p.kind === 'drawn') { p.pic = await drawnWord(p, p.s); p.ref = await once(p.pic, async () => (await doc.embedPng(p.pic.png)).ref); }
      }
    }
    if (it.type === 'image' && !it.origin) job.ref = await once(it.bytes, async () => (it.kind === 'jpg' ? await doc.embedJpg(it.bytes) : await doc.embedPng(it.bytes)).ref);
    jobs.push(job);
  }
  const letters = items.flatMap((it) => it.cuts ?? it.origin?.cuts ?? []), pictures = items.flatMap((it) => (it.origin?.picture ? [it.origin.picture] : [])), drawings = items.flatMap((it) => (it.origin?.drawing ? [it.origin.drawing] : it.origin?.rules ?? []));
  if (!jobs.length && !letters.length && !pictures.length && !drawings.length) return;
  rewrite(doc, page, { letters, pictures, drawings, only }, ({ add, find }) => {
    const named = new Map(), name = (kind, thing) => { const k = `${kind}${thing}`; if (!named.has(k)) named.set(k, add(kind, thing)); return named.get(k); };
    const effect = (o) => { const k = JSON.stringify(o); if (!named.has(k)) named.set(k, add('ExtGState', doc.context.obj({ Type: 'ExtGState', ...o }))); return `/${named.get(k)} gs`; };
    const ink = (s) => {
      if (!s.ink) return `${rgb(s.color)} rg`;
      if (s.ink.ops) return s.ink.ops;
      const space = find(s.ink.path, 'ColorSpace', s.ink.space);
      return `/${space ? name('ColorSpace', space) : s.ink.space} cs ${s.ink.set}`;
    };
    const one = ({ it, s, text, ref }) => {
      const out = [`q ${s.from.map(num).join(' ')} cm`];
      for (const o of it.holes ?? []) if (o[4] && (it.type === 'image' || it.type === 'drawing' || it.fill)) { // what was erased keeps the colour it was given
        const x = Math.max(0, o[0]), y = Math.max(0, o[1]), r = Math.min(1, o[0] + o[2]), b = Math.min(1, o[1] + o[3]);
        if (r > x && b > y) out.push(`${rgb(o[4])} rg ${[it.x + x * it.w, it.y + y * it.h, (r - x) * it.w, (b - y) * it.h].map(num).join(' ')} re f 0 g`);
      }
      for (const o of it.holes ?? []) out.push(`-9999 -9999 29999 29999 re ${[it.x + o[0] * it.w, it.y + o[1] * it.h, o[2] * it.w, o[3] * it.h].map(num).join(' ')} re W* n`); // what was erased there
      if (it.alpha !== undefined && it.alpha < 1) out.push(effect({ ca: it.alpha, CA: it.alpha }));
      if (it.type === 'text') {
        const lit = markedParts(it, text);
        if (lit.length) out.push('q', effect({ BM: 'Multiply' }), ...lit.map((r) => `${rgb(r.color)} rg ${[r.x, r.y, r.w, r.h].map(num).join(' ')} re f`), 'Q');
        for (const l of text.lines) for (const p of l.parts) {
          const x = it.x + p.x, y = it.y + l.y, st = p.s;
          if (st.void) continue;
          if (p.kind === 'drawn') { const k = st.size; out.push(`q ${num(p.pic.w * k)} 0 0 ${num(-p.pic.h * k)} ${num(x - p.pic.left * k)} ${num(y + (p.pic.h - p.pic.up) * k)} cm /${name('XObject', p.ref)} Do Q`); }
          else if (p.kind === 'shaped') out.push(`q ${ink(st)} ${writeGlyphs(p.use, p, st.size, name('Font', p.ref), [1, 0, 0, -1, x, y], `${rgb(st.color)} rg`)} Q`);
          else if (p.kind !== 'gap') {
            const font = p.kind === 'pdf' ? it.origin.fonts.get(st.font) : null, stretch = font ? st.stretch ?? 1 : 1;
            const key = font ? name('Font', find(font.path, 'Font', font.name)) : name('Font', p.ref);
            const codes = font ? `<${p.codes.map((c) => hexOf(c.code)).join('')}>` : String(builtInFor(st).font.encodeText(p.show));
            out.push(`q ${ink(st)}${st.heavy && font ? ` ${rgb(st.color)} RG ${num(st.size * 0.03)} w 2 Tr` : ''} BT /${key} ${num(st.size)} Tf ${st.track ? `${num((st.track * st.size) / stretch)} Tc ` : ''}${num(stretch)} 0 ${num(font ? st.slant ?? 0 : 0)} -1 ${num(x)} ${num(y)} Tm ${codes} Tj ET Q`);
          }
          for (const [on, up] of [[st.under, -0.12], [st.strike, 0.28]]) if (on) out.push(`${rgb(typeof on === 'string' ? on : st.color)} rg ${num(x)} ${num(y - up * st.size)} ${num(p.w)} ${num(st.size * 0.06)} re f`);
        }
      } else if (it.type === 'drawing') {
        const { drawing: d, box: b } = it.origin, kx = b.w > 0.01 ? it.w / b.w : 1, ky = b.h > 0.01 ? it.h / b.h : 1;
        const set = d.gs && find(d.gs.path, 'ExtGState', d.gs.name), paint = (s2, op) => { if (s2.ops) return s2.ops; const space = find(s2.path, 'ColorSpace', s2.space); return `/${space ? name('ColorSpace', space) : s2.space} ${op} ${s2.set}`; };
        if (set) out.push(`/${name('ExtGState', set)} gs`);
        out.push(`${mul(mul(d.m, s.to), [kx, 0, 0, ky, it.x - b.x * kx, it.y - b.y * ky]).map(num).join(' ')} cm`, d.fill ? paint(d.inks[0], 'cs') : '', d.stroke ? paint(d.inks[1], 'CS') : '', ...['w', 'J', 'j', 'M', 'd'].map((k) => d.line[k] ?? ''), d.text, d.paint);
      } else if (it.type === 'image' && it.origin) {
        const { picture: p, box: b } = it.origin, k = [it.w / b.w, 0, 0, it.h / b.h, it.x - (b.x * it.w) / b.w, it.y - (b.y * it.h) / b.h];
        if (p.fill?.ops) out.push(p.fill.ops);
        out.push(`${[it.x, it.y, it.w, it.h].map(num).join(' ')} re W n ${mul(mul(p.m, s.to), k).map(num).join(' ')} cm /${name('XObject', find(p.path, 'XObject', p.name))} Do`);
      } else if (it.type === 'image') out.push(`${num(it.w)} 0 0 ${num(-it.h)} ${num(it.x)} ${num(it.y + it.h)} cm /${name('XObject', ref)} Do`);
      else if (it.type === 'erase') out.push(`${rgb(it.color)} rg ${[it.x, it.y, it.w, it.h].map(num).join(' ')} re f`);
      else if (it.type === 'mark') {
        if (it.kind === 'light') out.push(effect({ BM: 'Multiply' }), `${rgb(it.color)} rg`, ...it.rects.map((r) => `${[r.x, r.y, r.w, r.h].map(num).join(' ')} re f`));
        else out.push(`${rgb(it.color)} RG`, ...it.rects.map((r) => { const l = markLine(it.kind, r); return `${num(l.w)} w ${num(r.x)} ${num(l.y)} m ${num(r.x + r.w)} ${num(l.y)} l S`; }));
      } else if (it.type === 'shape' || it.type === 'ink') {
        const closed = it.shape === 'rect' || it.shape === 'ellipse', fill = closed && it.fill;
        out.push(`${rgb(it.color)} RG ${num(it.width)} w ${closed && it.shape === 'rect' ? '0 J 0 j' : '1 J 1 j'}${fill ? ` ${rgb(it.fill)} rg` : ''}`, pdfPath(outline(it)), fill ? (it.width ? 'B' : 'f') : it.width ? 'S' : 'n');
      }
      out.push('Q');
      return out.join('\n');
    };
    const inside = apart || only ? [] : jobs.filter(({ it }) => it.below !== undefined);
    return { text: jobs.filter((j) => !inside.includes(j)).map(one).join('\n'), inside: inside.map((j) => ({ op: j.it.below, text: one(j) })) };
  }, apart);
  if (only) return;
  moveLinks(doc, page, items, look);
  for (const { it, s } of jobs) {
    if (it.type !== 'link' || !it.url) continue;
    const a = apply(s.from, it.x, it.y), b = apply(s.from, it.x + it.w, it.y + it.h);
    const link = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], Border: [0, 0, 0], F: 4, A: { Type: 'Action', S: 'URI', URI: PDFString.of(it.url.replace(/([\\()])/g, '\\$1')) } }));
    const now = page.node.Annots();
    page.node.set(N('Annots'), doc.context.obj([...(now instanceof PDFArray ? now.asArray() : []), link]));
  }
}

/** The marked words of a text, as boxes behind them. */
function markedParts(it, text) {
  const out = [];
  for (const l of text.lines) for (const p of l.parts) {
    const { light, size } = p.s;
    if (!light || p.s.void) continue;
    const x = it.x + p.x, y = it.y + l.y - 0.78 * size, last = out.at(-1);
    if (last && last.l === l && last.color === light && last.h === size && x - last.x - last.w < size) last.w = x + p.w - last.x; else out.push({ l, color: light, x, y, w: p.w, h: size });
  }
  return out;
}

/** Links that are already in the PDF go along with the words or picture they lie on, and go away with them. */
function moveLinks(doc, page, items, look) {
  const now = page.node.Annots(), first = items.filter((it) => it.origin?.runs || it.origin?.picture), wiped = items.filter((it) => it.type === 'erase');
  if (!(now instanceof PDFArray) || !(first.length || wiped.length)) return;
  const { context } = doc, words = new Map(); // number of a link -> where its words are now
  for (const it of first) {
    if (!it.origin.runs) continue;
    for (const r of it.origin.runs) if (r.s.link !== undefined && !words.has(r.s.link)) words.set(r.s.link, []);
    if (it.type !== 'text') continue;
    const s = look(it.turn);
    for (const l of layout(it, s.width).lines) {
      let last = null;
      for (const p of l.parts) {
        const { link, size } = p.s;
        if (link === undefined || p.s.void || !words.has(link)) { last = null; continue; }
        const x = it.x + p.x;
        if (last?.link === link) last.b.w = x + p.w - last.b.x; else { last = { link, b: { x, y: it.y + l.y - 0.95 * size, w: p.w, h: 1.2 * size } }; words.get(link).push({ s, b: last.b }); }
      }
    }
  }
  const rect = ({ s, b }) => { const p = apply(s.from, b.x, b.y), q = apply(s.from, b.x + b.w, b.y + b.h); return context.obj([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]); };
  const list = now.asArray().flatMap((ref, i) => {
    const a = now.lookup(i), put = (to) => { const next = a.clone(context); next.set(N('Rect'), rect(to)); next.delete(N('QuadPoints')); return context.register(next); };
    if (words.has(i)) return words.get(i).map(put);
    if (a?.get?.(N('Subtype')) !== N('Link')) return [ref];
    for (const it of wiped) { const b = linkBox(a, look(it.turn)); if (b && b.x > it.x - 2 && b.y > it.y - 2 && b.x + b.w < it.x + it.w + 2 && b.y + b.h < it.y + it.h + 2) return []; }
    for (const it of first) {
      const s = look(it.turn), b = linkBox(a, s), o = it.origin.box;
      if (!b) break;
      const x = b.x + b.w / 2, y = b.y + b.h / 2;
      if (x < o.x || x > o.x + o.w || y < o.y || y > o.y + o.h) continue;
      if (it.origin.picture) { // only a link on the picture itself, not on words printed on it
        if (b.w * b.h < 0.6 * o.w * o.h) continue;
        if (it.type === 'gone') return [];
        const kx = it.w / o.w, ky = it.h / o.h;
        if (kx === 1 && ky === 1 && it.x === o.x && it.y === o.y) break;
        return [put({ s, b: { x: it.x + (b.x - o.x) * kx, y: it.y + (b.y - o.y) * ky, w: b.w * kx, h: b.h * ky } })];
      }
      if (it.type === 'gone') return [];
      const dx = it.x - it.origin.x, dy = it.y - it.origin.y;
      return [dx || dy ? put({ s, b: { ...b, x: b.x + dx, y: b.y + dy } }) : ref];
    }
    return [ref];
  });
  if (list.length) page.node.set(N('Annots'), context.obj(list)); else page.node.delete(N('Annots'));
}

/** Accepts what people type, such as example.com or name@example.com. Gives null for anything that is not a safe web or mail address. */
export function webAddress(text) {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(t)) return `mailto:${t}`;
  try {
    const u = new URL(/^(https?|mailto|tel):/i.test(t) ? t : `https://${t}`);
    return /^(https?:|mailto:|tel:)$/.test(u.protocol) && (u.protocol.startsWith('http') ? u.hostname.includes('.') : true) ? u.href : null;
  } catch { return null; }
}
