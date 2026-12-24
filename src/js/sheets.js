// Tools that lay pages out in a new way. Bytes in, bytes out, like ops.js.
import { PDFDocument, PDFDict, PDFHexString, PDFName, PDFNumber, PDFArray, PDFPage, PDFString, StandardFonts, BlendMode, degrees, rgb } from '@cantoo/pdf-lib';
import { open, visible, save, finish, special, hex, copyInto, cropPage, flattenPages } from './ops.js';
import { UserError } from './errors.js';

const N = (s) => PDFName.of(s);
export const SIZES = { a3: [841.89, 1190.55], a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };

/** Turns pages into pictures of themselves that can be drawn on another page. Empty pages give null. */
async function embed(doc, pages) {
  const full = pages.filter((p) => p.node.Contents());
  const made = full.length ? await doc.embedPages(full, full.map((p) => { const b = p.getCropBox(); return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }; })) : [];
  const all = new Map(full.map((p, i) => [p, made[i]]));
  return pages.map((p) => all.get(p) ?? null);
}

/** Draws a page as the reader sees it, with its bottom left corner at x, y and k times its own size. */
function place(target, picture, view, x, y, k) {
  if (!picture) return;
  const box = view.turn % 180 ? { w: view.height, h: view.width } : { w: view.width, h: view.height };
  const [dx, dy] = view.turn === 90 ? [0, box.w] : view.turn === 180 ? [box.w, box.h] : view.turn === 270 ? [box.h, 0] : [0, 0];
  target.drawPage(picture, { x: x + dx * k, y: y + dy * k, xScale: k, yScale: k, rotate: degrees(-view.turn) });
}

const GRIDS = { 2: [[2, 1], [1, 2]], 4: [[2, 2]], 6: [[3, 2], [2, 3]], 9: [[3, 3]] };

/** Several pages on each sheet, for printing. */
export async function perSheet(bytes, { count = 2, paper = 'a4', frame = false, only }) {
  const src = await open(bytes);
  let pages = src.getPages();
  if (only) pages = pages.slice(0, count);
  flattenPages(src);
  await src.flush();
  const out = await PDFDocument.create();
  const pictures = await embed(out, pages);
  const views = pages.map(visible);
  const edge = 20, gap = 10;
  // Of the ways to lay out the sheet, take the one that shows the first page largest.
  let best = null;
  for (const sheet of [SIZES[paper], [...SIZES[paper]].reverse()]) {
    for (const [cols, rows] of GRIDS[count]) {
      const w = (sheet[0] - edge * 2 - gap * (cols - 1)) / cols, h = (sheet[1] - edge * 2 - gap * (rows - 1)) / rows;
      const k = Math.min(w / views[0].width, h / views[0].height);
      if (!best || k > best.k + 1e-6) best = { sheet, cols, w, h, k };
    }
  }
  for (let i = 0; i < pages.length; i += count) {
    const sheet = out.addPage(best.sheet);
    for (let n = i; n < Math.min(i + count, pages.length); n++) {
      const v = views[n], col = (n - i) % best.cols, row = Math.floor((n - i) / best.cols);
      const k = Math.min(best.w / v.width, best.h / v.height);
      const x = edge + col * (best.w + gap) + (best.w - v.width * k) / 2;
      const y = best.sheet[1] - edge - row * (best.h + gap) - best.h + (best.h - v.height * k) / 2;
      place(sheet, pictures[n], v, x, y, k);
      if (frame) sheet.drawRectangle({ x, y, width: v.width * k, height: v.height * k, borderColor: rgb(0.45, 0.45, 0.45), borderWidth: 0.6 });
    }
  }
  return save(out);
}

/** Puts every page on paper of one size. Links, notes and form boxes move with the page. */
export async function resize(bytes, { paper = 'a4', direction = 'auto', margin = 0, only }) {
  const doc = await open(bytes);
  const pages = only ? only.map((i) => doc.getPage(i)) : doc.getPages();
  const pictures = await embed(doc, pages);
  await doc.flush();
  pages.forEach((page, i) => {
    const view = visible(page), box = page.getCropBox();
    const wide = direction === 'auto' ? view.width > view.height : direction === 'wide';
    const seen = wide ? [...SIZES[paper]].reverse() : SIZES[paper];
    const [W, H] = view.turn % 180 ? [seen[1], seen[0]] : seen; // the page's own directions, before it is turned
    const k = Math.min((W - margin * 2) / box.width, (H - margin * 2) / box.height);
    const x = (W - box.width * k) / 2, y = (H - box.height * k) / 2;
    if (pictures[i]) {
      page.node.delete(N('Contents'));
      page.node.set(N('Resources'), doc.context.obj({ Font: {}, XObject: {}, ExtGState: {} }));
      const fresh = PDFPage.of(page.node, page.ref, doc);
      fresh.drawPage(pictures[i], { x, y, xScale: k, yScale: k });
    }
    page.setMediaBox(0, 0, W, H);
    page.setCropBox(0, 0, W, H);
    for (const key of ['TrimBox', 'BleedBox', 'ArtBox', 'UserUnit']) page.node.delete(N(key));
    moveNotes(page, (px, py) => [(px - box.x) * k + x, (py - box.y) * k + y]);
  });
  return finish(doc, only);
}

function moveNotes(page, to) {
  const { context } = page.doc;
  const done = new Set();
  const move = (list) => {
    const v = list.asArray().map((n) => context.lookup(n));
    if (v.length % 2 || !v.every((n) => n instanceof PDFNumber)) return;
    for (let i = 0; i < v.length; i += 2) to(v[i].asNumber(), v[i + 1].asNumber()).forEach((n, j) => list.set(i + j, PDFNumber.of(n)));
  };
  for (const ref of page.node.Annots()?.asArray() ?? []) {
    const a = context.lookup(ref);
    if (!(a instanceof PDFDict) || done.has(a)) continue;
    done.add(a);
    for (const key of ['Rect', 'QuadPoints', 'Vertices', 'L', 'CL']) { const l = a.lookup(N(key)); if (l instanceof PDFArray) move(l); }
    const ink = a.lookup(N('InkList'));
    if (ink instanceof PDFArray) for (let i = 0; i < ink.size(); i++) if (ink.lookup(i) instanceof PDFArray) move(ink.lookup(i));
  }
}

/** Text at the top and bottom of pages. items: [{ text, position: 'top-left' }] */
export async function headerFooter(bytes, { items, size = 11, skipFirst = false, only, font: family }, type) {
  const spots = new Map();
  for (const { text, position } of items) if (text.trim()) spots.set(position, [...(spots.get(position) ?? []), text.trim()]);
  if (!spots.size) throw new UserError('Type some text for the top or bottom of the page first.');
  const doc = await open(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ready = [];
  for (const [position, parts] of spots) {
    const text = parts.join('   ');
    if (!special(type, font, family, text)) ready.push({ position, text, w: font.widthOfTextAtSize(text, size) });
    else { const line = await type.setLine(text, { family }); ready.push({ position, line, w: line.w * size }); }
  }
  const margin = 28;
  for (const [i, page] of doc.getPages().entries()) {
    if (skipFirst && i === 0) continue;
    const view = visible(page), rotate = degrees(view.turn);
    for (const it of ready) {
      const [vertical, side] = it.position.split('-');
      const k = Math.min(1, (view.width - margin * 2) / it.w); // long text shrinks to fit the page
      const w = it.w * k;
      const x = side === 'left' ? margin : side === 'right' ? view.width - margin - w : (view.width - w) / 2;
      const y = vertical === 'top' ? view.height - margin - size * 0.7 : margin;
      if (it.line) await type.drawLine(doc, page, it.line, { ...view.at(x, y), size: size * k, angle: view.turn });
      else page.drawText(it.text, { ...view.at(x, y), size: size * k, font, color: rgb(0.1, 0.1, 0.1), rotate });
    }
  }
  return finish(doc, only);
}

/** Cuts each page down the middle into two pages. */
export async function halve(bytes, { across = false, lastFirst = false, skipFirst = false }) {
  const doc = await open(bytes);
  const pages = doc.getPages();
  if (skipFirst && pages.length === 1) throw new UserError('This PDF has only one page, so untick the box that leaves the first page whole.');
  const halves = across ? [{ x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 1, h: 0.5 }] : [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }];
  if (lastFirst) halves.reverse();
  for (let i = pages.length - 1; i >= (skipFirst ? 1 : 0); i--) {
    const page = pages[i], node = page.node.clone(), notes = page.node.Annots()?.asArray() ?? [];
    const second = PDFPage.of(node, doc.context.register(node), doc);
    doc.insertPage(i + 1, second);
    [page, second].forEach((p, n) => {
      cropPage(p, halves[n]);
      if (!notes.length) return;
      const b = p.getCropBox();
      // A note goes with the half that holds its middle.
      p.node.set(N('Annots'), doc.context.obj(notes.filter((ref) => {
        const r = doc.context.lookup(ref)?.lookup?.(N('Rect'))?.asRectangle?.();
        if (!r) return false;
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        return x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height;
      })));
    });
  }
  return save(doc);
}

/** One page from the first PDF, one from the second, and so on. */
export async function mix(first, second, { backwards = false } = {}) {
  const out = await PDFDocument.create();
  const [a, b] = [await open(first), await open(second)];
  const from = await out.copyPages(a, a.getPageIndices());
  const order = b.getPageIndices();
  const other = await out.copyPages(b, backwards ? order.reverse() : order);
  for (let i = 0; i < Math.max(from.length, other.length); i++) for (const list of [from, other]) if (list[i]) out.addPage(list[i]);
  return save(out);
}

const DETAILS = { title: 'Title', author: 'Author', subject: 'Subject', keywords: 'Keywords' };
const infoOf = (doc) => { const i = doc.context.lookup(doc.context.trailerInfo.Info); return i instanceof PDFDict ? i : null; };

export async function readDetails(bytes) {
  const info = infoOf(await open(bytes));
  const read = (key) => { const v = info?.lookup(N(key)); try { return v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : ''; } catch { return ''; } };
  return Object.fromEntries(Object.entries(DETAILS).map(([k, key]) => [k, read(key)]));
}

/** wipe: also forget the dates, the program that made the file and anything else noted about it. */
export async function writeDetails(bytes, values, wipe) {
  const doc = await open(bytes);
  const { context } = doc;
  let info = infoOf(doc);
  if (wipe || !info) {
    if (context.trailerInfo.Info && context.lookup(context.trailerInfo.Info)) context.delete(context.trailerInfo.Info);
    info = context.obj({});
    context.trailerInfo.Info = context.register(info);
  }
  for (const [k, key] of Object.entries(DETAILS)) {
    const text = (values[k] ?? '').trim();
    if (text) info.set(N(key), PDFHexString.fromText(text)); else info.delete(N(key));
  }
  // The same details are often kept a second time in another form, which would still show the old ones.
  const second = doc.catalog.get(N('Metadata'));
  doc.catalog.delete(N('Metadata'));
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj.dict;
    if (!dict) continue;
    if (ref === second || (wipe && dict.get(N('Type')) === N('Metadata'))) { context.delete(ref); continue; }
    if (wipe) for (const key of ['Metadata', 'PieceInfo', 'LastModified']) dict.delete(N(key));
  }
  return save(doc);
}

const MARKS = { old: '#ffb0a6', new: '#9fe3ac' };

/** Both versions side by side. pages: page numbers to show. marks: { old, new }, each a Map of page number -> boxes. */
export async function sideBySide(first, second, pages, marks) {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.HelveticaBold);
  const sides = [];
  for (const [name, bytes] of [['old', first], ['new', second]]) {
    const doc = await open(bytes);
    const use = pages.filter((n) => n <= doc.getPageCount()), list = use.map((n) => doc.getPage(n - 1));
    flattenPages(doc);
    await doc.flush();
    const pictures = await embed(out, list);
    sides.push({ name, at: new Map(use.map((n, i) => [n, { view: visible(list[i]), picture: pictures[i] }])) });
  }
  const W = 480, edge = 24, gap = 24, head = 30;
  for (const n of pages) {
    const tall = Math.max(...sides.map(({ at }) => (at.has(n) ? (W * at.get(n).view.height) / at.get(n).view.width : 0)));
    const sheet = out.addPage([edge * 2 + gap + W * 2, edge * 2 + head + tall]);
    sides.forEach(({ name, at }, s) => {
      const x = edge + s * (W + gap), top = edge + tall, page = at.get(n);
      const label = name === 'old' ? 'First PDF' : 'Second PDF';
      sheet.drawText(page ? `${label}, page ${n}` : `${label} has no page ${n}`, { x, y: top + 12, size: 13, font, color: rgb(0.1, 0.1, 0.1) });
      if (!page) return;
      const k = W / page.view.width, h = page.view.height * k;
      place(sheet, page.picture, page.view, x, top - h, k);
      for (const b of marks[name].get(n) ?? []) sheet.drawRectangle({ x: x + b.x * k, y: top - (b.y + b.h) * k, width: b.w * k, height: b.h * k, color: hex(MARKS[name]), blendMode: BlendMode.Multiply });
      sheet.drawRectangle({ x, y: top - h, width: W, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.6 });
    });
  }
  return save(out);
}
