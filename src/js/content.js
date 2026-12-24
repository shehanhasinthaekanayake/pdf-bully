// Reads the drawing instructions of a page, finds the letters and pictures in them, and takes chosen ones out.
// Letters are known by their place in the instructions, so exactly the chosen ones are removed and nothing else moves.
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFStream, decodePDFRawStream } from '@cantoo/pdf-lib';
import { UserError } from './errors.js';

export const N = (s) => PDFName.of(s);
const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const STOP = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
const enc = new TextEncoder();
const latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
export const hexOf = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Numbers in PDF may not use the short form 1e-7. */
export const num = (v) => { const s = (Math.abs(v) < 1e-6 ? 0 : v).toFixed(5); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };

/** a then b, both as [a b c d e f]. */
export const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
export const inverse = ([a, b, c, d, e, f]) => { const k = a * d - b * c; return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]; };
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Splits drawing instructions into steps: { op, args, start, end }. */
export function steps(data) {
  const out = [];
  let i = 0, args = [], start = -1;
  const word = () => { const s = i; while (i < data.length && !SPACE.has(data[i]) && !STOP.has(data[i])) i++; return latin(data.subarray(s, i)); };
  const string = () => {
    const b = [];
    let depth = 1;
    i++;
    while (i < data.length) {
      let c = data[i++];
      if (c === 92) {
        c = data[i++];
        const plain = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c];
        if (plain !== undefined) b.push(plain);
        else if (c >= 48 && c <= 55) { let v = c - 48; for (let k = 0; k < 2 && data[i] >= 48 && data[i] <= 55; k++) v = v * 8 + data[i++] - 48; b.push(v & 255); }
        else if (c === 13) { if (data[i] === 10) i++; } else if (c !== 10) b.push(c);
        continue;
      }
      if (c === 40) depth++;
      if (c === 41 && !--depth) break;
      b.push(c);
    }
    return Uint8Array.from(b);
  };
  const hex = () => {
    let s = '';
    i++;
    while (i < data.length && data[i] !== 62) { const c = String.fromCharCode(data[i++]); if (/[0-9a-f]/i.test(c)) s += c; }
    i++;
    if (s.length % 2) s += '0';
    return Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
  };
  // Returns undefined at the end of a list, or { word } for a command.
  const value = () => {
    while (i < data.length) {
      const c = data[i];
      if (SPACE.has(c)) { i++; continue; }
      if (c === 37) { while (i < data.length && data[i] !== 10 && data[i] !== 13) i++; continue; }
      break;
    }
    if (i >= data.length) return undefined;
    const c = data[i], from = i;
    if (c === 40) return { from, bytes: string() };
    if (c === 60 && data[i + 1] === 60) {
      i += 2;
      const dict = {};
      for (let k = value(); k && !k.close; k = value()) { const v = value(); if (!v || v.close) break; if (k.name !== undefined) dict[k.name] = v; }
      return { from, dict };
    }
    if (c === 60) return { from, bytes: hex() };
    if (c === 62 && data[i + 1] === 62) { i += 2; return { from, close: true }; }
    if (c === 91) { i++; const list = []; for (let v = value(); v && !v.close; v = value()) list.push(v); return { from, list }; }
    if (c === 93) { i++; return { from, close: true }; }
    if (c === 47) { i++; return { from, name: word().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) }; }
    if (STOP.has(c)) { i++; return { from, junk: true }; }
    const w = word();
    if (/^[+-]?[\d.]/.test(w) || /^[+-]/.test(w)) return { from, value: parseFloat(w.replace(/^--/, '-')) || 0 };
    if (w === 'true' || w === 'false' || w === 'null') return { from, junk: true };
    return { from, word: w };
  };
  for (;;) {
    const v = value();
    if (!v) break;
    if (start < 0) start = v.from;
    if (v.word === undefined) { args.push(v); continue; }
    if (v.word === 'BI') { // a small picture written inside the instructions: step over it
      while (i < data.length && !(data[i] === 73 && data[i + 1] === 68 && SPACE.has(data[i - 1]) && SPACE.has(data[i + 2]))) i++;
      i += 3;
      while (i < data.length && !(data[i] === 69 && data[i + 1] === 73 && SPACE.has(data[i - 1]) && (i + 2 >= data.length || SPACE.has(data[i + 2])) && data.subarray(i + 2, i + 12).every((x) => x < 128 && (x > 31 || SPACE.has(x))))) i++;
      i += 2;
    }
    out.push({ op: v.word, args, start, end: Math.min(i, data.length) });
    args = [];
    start = -1;
  }
  return out;
}

const decoded = (stream) => (stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream instanceof PDFStream ? stream.getUnencodedContents?.() ?? stream.getContents() : new Uint8Array());

export function contentsOf(doc, node) {
  const c = doc.context.lookup(node.get(N('Contents')));
  const parts = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : c ? [c] : [];
  try {
    const all = parts.map(decoded), out = new Uint8Array(all.reduce((n, p) => n + p.length + 1, 0));
    let at = 0;
    for (const p of all) { out.set(p, at); at += p.length; out[at++] = 10; }
    return out;
  } catch { throw new UserError('This page is stored in a way the editor cannot change.'); }
}

const child = (dict, kind, name) => { try { return dict?.lookupMaybe(N(kind), PDFDict)?.lookup(N(name)); } catch { return undefined; } };
const childRef = (dict, kind, name) => { try { return dict?.lookupMaybe(N(kind), PDFDict)?.get(N(name)); } catch { return undefined; } };
const numbers = (a) => (a instanceof PDFArray ? a.asArray().map((v, i) => a.lookup(i)?.asNumber?.() ?? 0) : null);

/** Size and direction of a page as the visitor sees it. `to` turns page places into points from the top left, `from` does the opposite. */
export function sight(page, extra = 0) {
  const c = page.getCropBox(), m = page.getMediaBox();
  let x = Math.max(c.x, m.x), y = Math.max(c.y, m.y), w = Math.min(c.x + c.width, m.x + m.width) - x, h = Math.min(c.y + c.height, m.y + m.height) - y;
  if (w <= 0 || h <= 0) ({ x, y, width: w, height: h } = m);
  const turn = (((page.getRotation().angle + extra) % 360) + 360) % 360;
  const to = turn === 90 ? [0, 1, 1, 0, -y, -x] : turn === 180 ? [-1, 0, 0, 1, x + w, -y] : turn === 270 ? [0, -1, -1, 0, y + h, x + w] : [1, 0, 0, -1, -x, y + h];
  const side = turn % 180 === 90;
  return { turn, width: side ? h : w, height: side ? w : h, to, from: inverse(to) };
}

function spokenText(b) {
  if (!b || b[0] !== 0xfe || b[1] !== 0xff || b.length > 130) return null;
  let text = '';
  for (let i = 2; i + 1 < b.length; i += 2) text += String.fromCharCode((b[i] << 8) | b[i + 1]);
  return /[^\u0000-\u02ff]/.test(text) ? { text } : null;
}

/**
 * Walks through a page. shown(n) gives what pdf.js knows about the n-th piece of text: { glyphs, color, font }.
 * Gives letters and pictures with their positions in page space, and `parts`, the instructions by path.
 */
export function walk(doc, page, shown = () => null) {
  const parts = new Map(), letters = [], pictures = [], drawings = [];
  let count = 0, painted = 0;
  const visit = (path, data, resources, ctm, state, depth) => {
    const list = steps(data);
    parts.set(path, { data, list, resources });
    let s = { font: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0, tr: 0, fill: { ops: '0 g' }, stroke: { ops: '0 G' }, line: {}, gs: null, clip: null, ...state, ctm }, tm = [1, 0, 0, 1, 0, 0], tlm = tm, points = [], bits = [], from = -1, clipping = false;
    const saved = [], said = [];
    const next = (x, y) => { tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; };
    const mark = (...xy) => { for (let k = 0; k + 1 < xy.length; k += 2) { const p = apply(s.ctm, xy[k], xy[k + 1]); points.push(p); bits.at(-1)?.push(p); } };
    const begin = (index) => { if (from < 0) from = index; bits.push([]); };
    const show = (index, items) => {
      const known = shown(count++);
      const codes = items.reduce((n, it) => n + (it.bytes?.length ?? 0), 0), glyphs = known?.glyphs;
      const width = glyphs?.length ? codes / glyphs.length : 0;
      if (width !== 1 && width !== 2) return;
      let g = 0;
      for (const it of items) {
        if (it.value !== undefined) { tm = mul([1, 0, 0, 1, (-it.value / 1000) * s.size * s.th, 0], tm); continue; }
        for (let k = 0; it.bytes && k + width <= it.bytes.length; k += width, g++) {
          const glyph = glyphs[g], code = it.bytes.slice(k, k + width);
          const w0 = glyph.width * known.unit, gap = s.tc + (width === 1 && code[0] === 32 ? s.tw : 0);
          let spoken = said.findLast((v) => v);
          if (spoken?.used && glyph.unicode === ' ' && spoken.used.ch.endsWith(' ')) { spoken.used.ch = spoken.used.ch.trimEnd(); spoken = null; } // the name of the letter also holds the space after it
          letters.push({ path, op: index, i: g, ch: spoken ? (spoken.used ? '' : spoken.text) : glyph.unicode, ...(spoken ? { spoken } : {}), code, em: w0, bytes: width, skip: s.size ? -(w0 + gap / s.size) * 1000 : 0,
            m: mul([s.size * s.th, 0, 0, s.size, 0, s.rise], mul(tm, s.ctm)), font: s.font, tr: s.tr, fill: s.fill, color: known.color, css: known.font, vertical: known.vertical });
          if (spoken) spoken.used ||= letters.at(-1);
          tm = mul([1, 0, 0, 1, (w0 * s.size + gap) * s.th, 0], tm);
        }
      }
    };
    list.forEach(({ op, args, start }, index) => {
      const n = args.map((a) => a.value ?? 0), last = args.at(-1);
      switch (op) {
        // A few shapes that together stand for a letter say so in ActualText.
        case 'BDC': said.push(spokenText(args[1]?.dict?.ActualText?.bytes)); break;
        case 'BMC': said.push(null); break;
        case 'EMC': said.pop(); break;
        case 'q': saved.push(s); s = { ...s }; break;
        case 'Q': s = saved.pop() ?? s; break;
        case 'cm': s.ctm = mul(n, s.ctm); break;
        case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf': s.font = { path, name: args[0]?.name }; s.size = n[1] ?? 0; break;
        case 'gs': { const f = child(resources, 'ExtGState', last?.name)?.lookupMaybe?.(N('Font'), PDFArray); if (f) { s.font = null; s.size = f.lookup(1)?.asNumber?.() ?? 0; } s.gs = { path, name: last?.name }; break; }
        case 'Tc': s.tc = n[0]; break;
        case 'Tw': s.tw = n[0]; break;
        case 'Tz': s.th = n[0] / 100; break;
        case 'TL': s.tl = n[0]; break;
        case 'Ts': s.rise = n[0]; break;
        case 'Tr': s.tr = n[0]; break;
        case 'Td': next(n[0], n[1]); break;
        case 'TD': s.tl = -n[1]; next(n[0], n[1]); break;
        case 'Tm': tm = tlm = n; break;
        case 'T*': next(0, -s.tl); break;
        case 'Tj': show(index, args); break;
        case 'TJ': show(index, args[0]?.list ?? []); break;
        case "'": next(0, -s.tl); show(index, args); break;
        case '"': s.tw = n[0]; s.tc = n[1]; next(0, -s.tl); show(index, args.slice(2)); break;
        case 'g': case 'rg': case 'k': s.fill = { ops: `${n.map(num).join(' ')} ${op}` }; break;
        case 'cs': s.fill = { path, space: last?.name, set: '' }; break;
        case 'sc': case 'scn': if (s.fill?.space) s.fill = last?.name === undefined ? { ...s.fill, set: `${n.map(num).join(' ')} ${op}` } : null; break;
        case 'G': case 'RG': case 'K': s.stroke = { ops: `${n.map(num).join(' ')} ${op}` }; break;
        case 'CS': s.stroke = { path, space: last?.name, set: '' }; break;
        case 'SC': case 'SCN': if (s.stroke?.space) s.stroke = last?.name === undefined ? { ...s.stroke, set: `${n.map(num).join(' ')} ${op}` } : null; break;
        case 'w': case 'J': case 'j': case 'M': case 'd': s.line = { ...s.line, [op]: op === 'd' ? `[${(args[0]?.list ?? []).map((v) => num(v.value ?? 0)).join(' ')}] ${num(n[1] ?? 0)} d` : `${num(n[0] ?? 0)} ${op}`, ...(op === 'w' ? { width: n[0] ?? 1 } : {}) }; break;
        case 'm': begin(index); mark(...n); break;
        case 'l': mark(...n); break;
        case 'c': case 'v': case 'y': mark(...n); break;
        case 're': begin(index); mark(n[0], n[1], n[0] + n[2], n[1], n[0], n[1] + n[3], n[0] + n[2], n[1] + n[3]); break;
        case 'W': case 'W*': clipping = true; break;
        case 'n': case 'f': case 'F': case 'f*': case 'S': case 's': case 'B': case 'B*': case 'b': case 'b*':
          if (clipping && points.length) {
            const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), c = s.clip ?? [-1e9, -1e9, 1e9, 1e9];
            s.clip = [Math.max(c[0], Math.min(...xs)), Math.max(c[1], Math.min(...ys)), Math.min(c[2], Math.max(...xs)), Math.min(c[3], Math.max(...ys))];
          }
          if (op !== 'n' && points.length && from >= 0) {
            const paints = { fill: /[fFbB]/.test(op), stroke: /[sSbB]/.test(op) };
            drawings.push({ path, op: index, n: ++painted, bits, m: s.ctm, clip: s.clip, ...paints, inks: [s.fill, s.stroke], line: s.line, gs: s.gs, fixed: clipping || (paints.fill && !s.fill) || (paints.stroke && !s.stroke), text: latin(data.subarray(list[from].start, start)), paint: op });
          }
          points = []; bits = []; from = -1; clipping = false; break;
        case 'Do': {
          const x = child(resources, 'XObject', last?.name), kind = x?.dict?.lookup(N('Subtype'));
          if (kind === N('Image')) pictures.push({ path, op: index, n: ++painted, name: last.name, m: s.ctm, clip: s.clip, fill: s.fill });
          else if (kind === N('Form') && depth < 8) {
            const inner = mul(numbers(x.dict.lookup(N('Matrix'))) ?? [1, 0, 0, 1, 0, 0], s.ctm);
            let data2;
            try { data2 = decoded(x); } catch { data2 = new Uint8Array(); }
            visit(`${path}/${index}`, data2, x.dict.lookupMaybe(N('Resources'), PDFDict) ?? resources, inner, s, depth + 1);
          }
          break;
        }
        default:
      }
    });
  };
  visit('p', contentsOf(doc, page.node), page.node.Resources(), [1, 0, 0, 1, 0, 0], {}, 0);
  const cuts = parts.get('p').list.some(({ op, args }) => op === 'Tr' && args[0]?.value > 3); // letters used as a stencil need the whole page in one piece
  for (const p of pictures) p.top = cuts ? null : Number(p.path.split('/')[1] ?? p.op);
  return { parts, letters, pictures, drawings, shows: count };
}

/** Gives a page or form its own copy of its resources, so that other pages sharing them are not touched. */
function own(context, dict, resources) {
  const mine = resources ? resources.clone(context) : context.obj({});
  dict.set(N('Resources'), mine);
  const groups = new Map();
  let made = 0;
  return (kind, thing) => {
    if (!groups.has(kind)) {
      const now = mine.lookup(N(kind));
      const g = now instanceof PDFDict ? now.clone(context) : context.obj({});
      mine.set(N(kind), g);
      groups.set(kind, g);
    }
    let key;
    do key = `Ed${++made}`; while (groups.get(kind).has(N(key)));
    groups.get(kind).set(N(key), thing);
    return key;
  };
}

/**
 * Takes letters and pictures out of a page, then lets draw() add new things on top.
 * cut: { letters: [{ path, op, i, skip, bytes }], pictures: [{ path, op }], drawings: [{ path, op }] }
 * draw: ({ add, find }) => instructions. add(kind, thing) gives a name for a font or picture; find(path, kind, name) looks up an original one.
 */
export function rewrite(doc, page, cut, draw, apart = false) {
  const { context } = doc;
  const { parts } = walk(doc, page);
  const gone = new Map(); // path -> op -> { bytes in one letter, skip: Map of letter -> space it took }, or 'all'
  const at = (path) => { if (!gone.has(path)) gone.set(path, new Map()); return gone.get(path); };
  for (const l of cut.letters) { const p = at(l.path); if (!p.has(l.op)) p.set(l.op, { bytes: l.bytes, skip: new Map() }); p.get(l.op).skip.set(l.i, l.skip); }
  for (const p of cut.pictures) at(p.path).set(p.op, 'all');
  for (const p of cut.drawings ?? []) at(p.path).set(p.op, 'paint');
  for (const path of [...gone.keys()]) for (let p = path; p.includes('/');) { p = p.slice(0, p.lastIndexOf('/')); at(p); }

  /** What a painting step leaves behind when it is painted in another piece of the page. Null: it does not paint. */
  const unpainted = (op, args) => (/^(f|F|f\*|S|s|B|B\*|b|b\*)$/.test(op) ? 'n ' : /^(Do|sh|BI|Tj|TJ|')$/.test(op) ? ' ' : op === '"' ? `${num(args[0].value)} Tw ${num(args[1].value)} Tc ` : null);
  const build = (path, add, after = -1, upto = Infinity) => {
    const { data, list } = parts.get(path), mine = gone.get(path) ?? new Map();
    const out = [];
    let kept = 0;
    const swap = (from, to, text) => { out.push(data.subarray(kept, from), enc.encode(text)); kept = to; };
    // Hidden copies of the words (ActualText) go too, or the old words could still be searched and copied.
    const spoken = new Set(), open = [];
    list.forEach(({ op, args }, index) => {
      if (op === 'BDC' || op === 'BMC') open.push({ index, args });
      else if (op === 'EMC') open.pop();
      else if (mine.has(index)) for (const o of open) spoken.add(o.index);
    });
    const whole = after < 0 && upto === Infinity, ends = new Map();
    if (!whole) { const now = []; list.forEach(({ op }, index) => { if (op === 'BDC' || op === 'BMC') now.push(index); else if (op === 'EMC' && now.length) ends.set(now.pop(), index); }); }
    list.forEach(({ op, args, start, end }, index) => {
      if (!whole) {
        const not = index <= after || index > upto ? unpainted(op, args) : null;
        if (not !== null) { swap(start, end, not); return; }
        if (op === 'BDC' && (index > upto || (ends.get(index) ?? Infinity) <= after)) { swap(start, end, '/Span BMC '); return; }
      }
      if (spoken.has(index) && op === 'BDC') {
        const d = args[1]?.dict;
        if (d?.ActualText || d?.Alt || d?.E) swap(start, end, `/${args[0]?.name ?? 'Span'} ${d.MCID?.value === undefined ? '<<>>' : `<</MCID ${d.MCID.value}>>`} BDC `);
        return;
      }
      const inner = `${path}/${index}`;
      if (op === 'Do' && gone.has(inner)) {
        const old = childOf(parts.get(path).resources, args.at(-1).name);
        const dict = old.dict.clone(context);
        for (const k of ['Filter', 'DecodeParms', 'Length']) dict.delete(N(k));
        const next = context.flateStream(build(inner, own(context, dict, parts.get(inner).resources)));
        for (const [k, v] of dict.entries()) next.dict.set(k, v);
        swap(start, end, `/${add('XObject', context.register(next))} Do `);
        return;
      }
      const cuts = mine.get(index);
      if (!cuts) return;
      if (cuts === 'all') { swap(start, end, ' '); return; }
      if (cuts === 'paint') { swap(start, end, 'n '); return; } // the shape is there but no longer painted
      const items = op === 'TJ' ? args[0]?.list ?? [] : op === '"' ? args.slice(2) : args;
      const width = cuts.bytes;
      let g = 0, tj = '';
      for (const it of items) {
        if (it.value !== undefined) { tj += ` ${num(it.value)}`; continue; }
        for (let k = 0; it.bytes && k + width <= it.bytes.length; k += width, g++) tj += cuts.skip.has(g) ? ` ${num(cuts.skip.get(g))}` : `<${hexOf(it.bytes.subarray(k, k + width))}>`;
      }
      const first = op === "'" ? 'T* ' : op === '"' ? `${num(args[0].value)} Tw ${num(args[1].value)} Tc T* ` : '';
      swap(start, end, `${first}[${tj}] TJ `);
    });
    out.push(data.subarray(kept));
    return joined(out);
  };
  const add = own(context, page.node, page.node.Resources());
  // Some files forget to close a group, which would shift everything drawn afterwards.
  let depth = 0, low = 0;
  for (const { op } of parts.get('p').list) { if (op === 'q') depth++; if (op === 'Q') { depth--; low = Math.min(low, depth); } }
  const find = (path, kind, name) => childRef(parts.get(path)?.resources, kind, name);
  const { text, inside = [] } = draw({ add, find });
  if (cut.only) { page.node.set(N('Contents'), context.register(context.flateStream(enc.encode(text)))); return; }
  if (apart) { // what was on the page stays in its own pieces, so that it can be found again
    const c = page.node.get(N('Contents')), old = context.lookup(c), piece = (t) => context.register(context.flateStream(enc.encode(t)));
    page.node.set(N('Contents'), context.obj([piece('q '.repeat(1 - low)), ...(old instanceof PDFArray ? old.asArray() : c ? [c] : []), piece(`\n${'Q '.repeat(1 + depth - low)}\n${text}`)]));
    return;
  }
  // A picture that was moved stays under the words that were printed on it. The page is then painted in pieces, with the picture in between.
  const pieces = [], open2 = `${'q '.repeat(1 - low)}\n`, close = `\n${'Q '.repeat(1 + depth - low)}\n`;
  let after = -1;
  for (const one of [...inside].sort((a, b) => a.op - b.op)) {
    if (one.op > after) { pieces.push(enc.encode(open2), build('p', add, after, one.op), enc.encode(close)); after = one.op; }
    pieces.push(enc.encode(`${one.text}\n`));
  }
  const all = joined([...pieces, enc.encode(open2), build('p', add, after), enc.encode(`${close}${text}`)]);
  page.node.set(N('Contents'), context.register(context.flateStream(all)));
}

const childOf = (resources, name) => child(resources, 'XObject', name);

function joined(list) {
  const all = new Uint8Array(list.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of list) { all.set(p, at); at += p.length; }
  return all;
}

// ---------- fonts ----------

/** What a font in the PDF can write: a map from letter to { code, em }. */
export function readFont(resources, name) {
  const font = child(resources, 'Font', name), can = new Map();
  if (!(font instanceof PDFDict)) return { can, name: '' };
  const title = String(font.lookup(N('BaseFont')) ?? '').replace(/^\//, '').replace(/^[A-Z]{6}\+/, '');
  try {
    const map = font.lookup(N('ToUnicode'));
    if (map) {
      const width = widths(font);
      for (const [code, bytes, text] of toUnicode(latin(decoded(map)))) {
        const em = width(code);
        if ([...text].length < 5 && text && em > 0 && !can.has(text)) can.set(text, { code: bytes, em });
      }
    }
  } catch { /* the letters seen on the page are still known */ }
  return { can, name: title };
}

function widths(font) {
  const list = (a) => (a instanceof PDFArray ? a.asArray().map((_, i) => a.lookup(i)) : []);
  if (font.lookup(N('Subtype')) !== N('Type0')) {
    if (font.lookup(N('Subtype')) === N('Type3')) return () => 0;
    const first = font.lookup(N('FirstChar'))?.asNumber?.() ?? 0, w = list(font.lookup(N('Widths')));
    return (c) => (w[c - first]?.asNumber?.() ?? 0) / 1000;
  }
  const inner = font.lookup(N('DescendantFonts'), PDFArray).lookup(0, PDFDict);
  if (font.lookup(N('Encoding')) !== N('Identity-H')) return () => 0;
  const plain = inner.lookup(N('DW'))?.asNumber?.() ?? 1000, w = list(inner.lookup(N('W'))), known = new Map();
  for (let i = 0; i < w.length;) {
    const a = w[i].asNumber();
    if (w[i + 1] instanceof PDFArray) { list(w[i + 1]).forEach((v, k) => known.set(a + k, v.asNumber())); i += 2; }
    else { const b = w[i + 1] instanceof PDFNumber ? w[i + 1].asNumber() : a, v = w[i + 2]?.asNumber?.() ?? plain; for (let c = a; c <= Math.min(b, a + 70000); c++) known.set(c, v); i += 3; }
  }
  return (c) => (known.get(c) ?? plain) / 1000;
}

function* toUnicode(text) {
  const bytes = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
  const read = (h) => { let s = ''; for (const u of h.match(/.{4}/g) ?? []) s += String.fromCharCode(parseInt(u, 16)); return s; };
  for (const [, block] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, a, b] of block.matchAll(/<\s*([0-9a-f]+)\s*>\s*<\s*([0-9a-f\s]+)>/gi)) yield [parseInt(a, 16), bytes(a), read(b.replace(/\s/g, ''))];
  for (const [, block] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, a, b, one, many] of block.matchAll(/<\s*([0-9a-f]+)\s*>\s*<\s*([0-9a-f]+)\s*>\s*(?:<\s*([0-9a-f\s]+)>|\[([^\]]*)\])/gi)) {
      const from = parseInt(a, 16), to = Math.min(parseInt(b, 16), from + 65535), list = many?.match(/<[^>]*>/g)?.map((h) => read(h.replace(/[<>\s]/g, '')));
      for (let c = from; c <= to; c++) {
        let t = list ? list[c - from] : read(one.replace(/\s/g, ''));
        if (!t) continue;
        if (!list && c > from) t = t.slice(0, -1) + String.fromCharCode(t.charCodeAt(t.length - 1) + c - from);
        yield [c, bytes(c.toString(16).padStart(a.length, '0')), t];
      }
    }
  }
}
