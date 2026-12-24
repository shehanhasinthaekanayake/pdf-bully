// PDF operations. No page elements in here: bytes in, bytes out.
import { PDFDocument, PDFDict, PDFName, PDFOperator, PDFRef, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, StandardFonts, BlendMode, LineCapStyle, TextRenderingMode, degrees, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject } from '@cantoo/pdf-lib';
import { UserError } from './errors.js';
import { copyPages } from './copy.js';
import { forget } from './note.js';

export { UserError };

const LOAD = { updateMetadata: false };

/** raw: with the notes of the editor still in it, see keep.js. */
export async function open(bytes, password, { raw = false } = {}) {
  try {
    const doc = await PDFDocument.load(bytes, password ? { ...LOAD, password } : LOAD);
    return raw ? doc : forget(doc);
  } catch (e) {
    if (/password/i.test(e?.message) && password) throw new UserError('That password did not open this PDF. Check it and try again.');
    if (/encrypted/i.test(e?.message)) throw new UserError('This PDF is protected. Use the Unlock PDF tool first, then come back here.');
    throw new UserError('This PDF could not be read. It may be damaged.');
  }
}

export const save = (doc) => { doc.typeFinish?.(); return doc.save({ useObjectStreams: true, updateFieldAppearances: false }); };

export async function copyInto(target, source, indices) {
  const pages = await copyPages(target, source, indices);
  for (const p of pages) target.addPage(p);
  return pages;
}

export async function merge(files) {
  const out = await PDFDocument.create();
  for (const bytes of files) {
    const src = await open(bytes);
    await copyInto(out, src, src.getPageIndices());
  }
  return save(out);
}

/** plan: [{ index, turn }] in the wanted order; turn is extra clockwise degrees. */
export async function arrange(bytes, plan) {
  if (!plan.length) throw new UserError('Keep at least one page.');
  const src = await open(bytes);
  const sameOrder = plan.length === src.getPageCount() && plan.every((p, i) => p.index === i);
  let doc = src;
  if (!sameOrder) {
    // Copying to a new file means removed pages are really gone, not just hidden.
    doc = await PDFDocument.create();
    await copyInto(doc, src, plan.map((p) => p.index));
  }
  doc.getPages().forEach((page, i) => {
    const turn = plan[i].turn || 0;
    if (turn) page.setRotation(degrees((((page.getRotation().angle + turn) % 360) + 360) % 360));
  });
  return save(doc);
}

/** groups: arrays of page indexes. Returns one PDF per group. */
export async function split(bytes, groups, onStep = () => {}) {
  const src = await open(bytes);
  const out = [];
  for (const [i, group] of groups.entries()) {
    onStep(i + 1, groups.length);
    const doc = await PDFDocument.create();
    await copyInto(doc, src, group);
    out.push(await save(doc));
  }
  return out;
}

/** "1-3, 5, 8-" -> [[0,1,2],[4],[7,...]] */
export function parseRanges(text, count) {
  const parts = text.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) throw new UserError('Type the pages you want, for example 1-3, 5, 8-10.');
  return parts.map((part) => {
    const m = /^(\d+)(?:\s*[-–]\s*(\d*))?$/.exec(part);
    if (!m) throw new UserError(`"${part}" is not a page range. Use a form like 1-3, 5, 8-10.`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : m[2] === '' ? count : Number(m[2]);
    if (from < 1 || to > count) throw new UserError(`"${part}" is outside this PDF, which has ${count} page${count === 1 ? '' : 's'}.`);
    if (to < from) throw new UserError(`"${part}" runs backwards. Put the smaller page number first.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  });
}

export function chunk(count, size) {
  const out = [];
  for (let i = 0; i < count; i += size) out.push(Array.from({ length: Math.min(size, count - i) }, (_, k) => i + k));
  return out;
}

const PAPER = { a4: [595.28, 841.89], letter: [612, 792] };

/** images: [{ bytes, type: 'jpg' | 'png' }] */
export async function imagesToPdf(images, { paper = 'fit', margin = 0 }) {
  const doc = await PDFDocument.create();
  for (const image of images) {
    const img = image.type === 'png' ? await doc.embedPng(image.bytes) : await doc.embedJpg(image.bytes);
    if (paper === 'fit') {
      // 96 pixels to the inch, held to a size every PDF reader accepts.
      const s = Math.min(0.75, 14000 / Math.max(img.width, img.height));
      const w = img.width * s, h = img.height * s;
      doc.addPage([w + margin * 2, h + margin * 2]).drawImage(img, { x: margin, y: margin, width: w, height: h });
    } else {
      const size = img.width > img.height ? [...PAPER[paper]].reverse() : PAPER[paper];
      const s = Math.min((size[0] - margin * 2) / img.width, (size[1] - margin * 2) / img.height);
      const w = img.width * s, h = img.height * s;
      doc.addPage(size).drawImage(img, { x: (size[0] - w) / 2, y: (size[1] - h) / 2, width: w, height: h });
    }
  }
  return save(doc);
}

/**
 * Pages can carry a rotation flag and a crop box. This gives the size the
 * reader sees, and turns a point on that visible page into page coordinates.
 */
export function visible(page) {
  const box = page.getCropBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const side = turn === 90 || turn === 270;
  return {
    turn,
    width: side ? box.height : box.width,
    height: side ? box.width : box.height,
    at(x, y) {
      const [px, py] = turn === 90 ? [box.width - y, x]
        : turn === 180 ? [box.width - x, box.height - y]
        : turn === 270 ? [y, box.height - x]
        : [x, y];
      return { x: box.x + px, y: box.y + py };
    },
  };
}

export function hex(color) {
  const n = parseInt(color.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Says whether text needs more than the fonts every PDF reader has. type: the functions in type.js, which only work in a browser. */
export const special = (type, font, family, text) => !!type && ((family && family !== 'sans') || !known(font, text));

/** pages: optional list of page indexes to keep, used for the preview. */
export async function pageNumbers(bytes, { position = 'bottom-center', start = 1, style = 'n', skipFirst = false, size = 11, only, font: family }, type) {
  const doc = await open(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const last = start + pages.length - 1 - (skipFirst ? 1 : 0);
  const [vertical, horizontal] = position.split('-');
  for (const [i, page] of pages.entries()) {
    if (skipFirst && i === 0) continue;
    const n = start + i - (skipFirst ? 1 : 0);
    const label = style === 'page' ? `Page ${n}` : style === 'of' ? `${n} of ${last}` : String(n);
    const view = visible(page);
    const line = special(type, font, family, label) && await type.setLine(label, { family });
    const w = line ? line.w * size : font.widthOfTextAtSize(label, size);
    const margin = 28;
    const x = horizontal === 'left' ? margin : horizontal === 'right' ? view.width - margin - w : (view.width - w) / 2;
    const y = vertical === 'top' ? view.height - margin - size * 0.7 : margin;
    if (line) await type.drawLine(doc, page, line, { ...view.at(x, y), size, angle: view.turn });
    else page.drawText(label, { ...view.at(x, y), size, font, color: rgb(0.1, 0.1, 0.1), rotate: degrees(view.turn) });
  }
  return finish(doc, only);
}

export async function watermark(bytes, { text, color = '#808080', opacity = 0.25, slant = true, scale = 0.7, only, font: family }, type) {
  if (!text.trim()) throw new UserError('Type the watermark text first.');
  const doc = await open(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const line = special(type, font, family, text) && await type.setLine(text, { family, color, bold: true, soft: true });
  const w100 = line ? line.w * 100 : font.widthOfTextAtSize(text, 100), h100 = 72;
  for (const page of doc.getPages()) {
    const view = visible(page);
    const angle = slant ? Math.atan2(view.height, view.width) : 0;
    const room = slant ? Math.hypot(view.width, view.height) * 0.85 : view.width * 0.92;
    const k = Math.min((room * scale) / w100, (view.height * 0.5) / h100);
    const w = w100 * k, h = h100 * k;
    // Start point that puts the middle of the text on the middle of the page.
    const x = view.width / 2 - (w / 2) * Math.cos(angle) + (h / 2) * Math.sin(angle);
    const y = view.height / 2 - (w / 2) * Math.sin(angle) - (h / 2) * Math.cos(angle);
    const place = { ...view.at(x, y), opacity, rotate: degrees((angle * 180) / Math.PI + view.turn) };
    if (line) await type.drawLine(doc, page, line, { ...view.at(x, y), size: 100 * k, angle: (angle * 180) / Math.PI + view.turn, opacity });
    else page.drawText(text, { ...place, size: 100 * k, font, color: hex(color) });
  }
  return finish(doc, only);
}

export async function finish(doc, only) {
  if (!only) return save(doc);
  doc.typeFinish?.();
  await doc.flush();
  const out = await PDFDocument.create();
  await copyInto(out, doc, only);
  return save(out);
}

export async function protect(bytes, password) {
  if (!password) throw new UserError('Type a password first.');
  const doc = await open(bytes);
  doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256', permissions: { printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } });
  return save(doc);
}

export async function unlock(bytes, password) {
  if (!password) throw new UserError('Type the password for this PDF.');
  let locked = true;
  try { await PDFDocument.load(bytes, LOAD); locked = false; } catch { /* protected, as expected */ }
  if (!locked) throw new UserError('This PDF has no password, so there is nothing to unlock.');
  const doc = await open(bytes, password);
  // The old index and lock records can be left behind, and some programs would then still see the file as locked.
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj.dict;
    if (!dict) continue;
    const oldIndex = dict.get(PDFName.of('Type')) === PDFName.of('XRef');
    const oldLock = dict.get(PDFName.of('Filter')) === PDFName.of('Standard') && dict.has(PDFName.of('O')) && dict.has(PDFName.of('U'));
    if (oldIndex || oldLock) doc.context.delete(ref);
  }
  return save(doc);
}

// ---------- putting things on pages ----------

export const known = (font, text) => { const set = new Set(font.getCharacterSet()); return [...text].every((c) => c === '\n' || set.has(c.codePointAt(0))); };

/** items: text, image, box and ink, placed in points from the top left of the visible page. */
export async function stamp(bytes, items, type) {
  const doc = await open(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const embedded = new Map();
  for (const it of items) {
    const page = pages[it.page - 1];
    const view = visible(page);
    const rotate = degrees(view.turn);
    const corner = (x, y) => view.at(x, view.height - y); // y counted down from the top
    if (it.type === 'box') {
      page.drawRectangle({ ...corner(it.x, it.y + it.h), width: it.w, height: it.h, rotate, ...(it.fill ? { color: hex(it.fill) } : {}), ...(it.border ? { borderColor: hex(it.border), borderWidth: 1.5 } : {}), ...(it.blend ? { blendMode: BlendMode.Multiply } : {}) });
    } else if (it.type === 'image') {
      if (!embedded.has(it.bytes)) embedded.set(it.bytes, it.kind === 'jpg' ? await doc.embedJpg(it.bytes) : await doc.embedPng(it.bytes));
      page.drawImage(embedded.get(it.bytes), { ...corner(it.x, it.y + it.h), width: it.w, height: it.h, rotate });
    } else if (it.type === 'ink') {
      page.drawSvgPath(it.path, { ...corner(it.x, it.y), rotate, borderColor: hex(it.color), borderWidth: it.width, borderLineCap: LineCapStyle.Round });
    } else if (it.type === 'text') {
      for (const [n, line] of it.text.split('\n').entries()) {
        if (!line.trim()) continue;
        const top = it.y + n * it.size * 1.2;
        if (!special(type, font, it.font, line)) page.drawText(line, { ...corner(it.x + it.size * 0.1, top + it.size * 0.95), size: it.size, font, color: hex(it.color), rotate });
        else {
          await type.drawLine(doc, page, await type.setLine(line, { family: it.font, color: it.color }), { ...corner(it.x + it.size * 0.1, top + it.size * 0.95), size: it.size, angle: view.turn });
        }
      }
    }
  }
  return save(doc);
}

/** box: { x, y, w, h } from the top left. pages: indexes to crop, or all of them. */
export async function crop(bytes, box, only) {
  const doc = await open(bytes);
  doc.getPages().forEach((page, i) => {
    if (!only || only.includes(i)) cropPage(page, box);
  });
  return save(doc);
}

export function cropPage(page, box) {
  const view = visible(page);
  // The same share of each page, so mixed page sizes work.
  const x = box.x * view.width, y = box.y * view.height, w = box.w * view.width, h = box.h * view.height;
  const a = view.at(x, view.height - y), b = view.at(x + w, view.height - y - h);
  const r = [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
  page.setMediaBox(...r);
  page.setCropBox(...r);
  for (const key of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(key));
}

/** pictures: Map of page index -> { jpg, width, height }. Those pages are replaced by their picture.
 * strict: make no file at all when it might still hold a page that was replaced. For Redact PDF. */
export async function replacePages(bytes, pictures, { strict = false } = {}) {
  const src = await open(bytes);
  const out = await PDFDocument.create();
  const others = await copyPages(out, src, src.getPageIndices().filter((i) => !pictures.has(i)), { strict });
  for (let i = 0; i < src.getPageCount(); i++) {
    const pic = pictures.get(i);
    if (pic) out.addPage([pic.width, pic.height]).drawImage(await out.embedJpg(pic.jpg), { x: 0, y: 0, width: pic.width, height: pic.height });
    else out.addPage(others.shift());
  }
  return save(out);
}

/** Puts unseen words over a scan so it can be searched and copied. Returns how many words could not be added. */
export async function addWords(bytes, wordsByPage) {
  const doc = await open(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let missed = 0;
  doc.getPages().forEach((page, i) => {
    const view = visible(page);
    for (const w of wordsByPage[i] ?? []) {
      if (!known(font, w.text)) { missed++; continue; }
      const size = Math.max(1, (w.w / font.widthOfTextAtSize(w.text, 100)) * 100);
      page.drawText(`${w.text} `, { ...view.at(w.x, view.height - (w.y + w.h * 0.8)), size: Math.min(size, w.h * 2.2), font, rotate: degrees(view.turn), renderMode: TextRenderingMode.Invisible });
    }
  });
  return { bytes: await save(doc), missed };
}

// ---------- forms ----------

export async function readForm(bytes) {
  const doc = await open(bytes);
  const pages = doc.getPages();
  const fields = [];
  for (const f of doc.getForm().getFields()) {
    const type = f instanceof PDFTextField ? 'text' : f instanceof PDFCheckBox ? 'check' : f instanceof PDFRadioGroup ? 'radio' : f instanceof PDFDropdown || f instanceof PDFOptionList ? 'choice' : null;
    if (!type || f.isReadOnly()) continue;
    const options = type === 'radio' || type === 'choice' ? f.getOptions() : [];
    f.acroField.getWidgets().forEach((widget, n) => {
      const page = pages.findIndex((p) => p.ref === widget.P() || p.node.Annots()?.asArray().includes(doc.context.getObjectRef(widget.dict)));
      if (page < 0) return;
      const r = widget.getRectangle();
      const back = toVisible(pages[page], r);
      let value;
      try { value = type === 'text' ? f.getText() ?? '' : type === 'check' ? f.isChecked() : type === 'radio' ? f.getSelected() : f.getSelected()[0] ?? ''; } catch { value = ''; }
      fields.push({ name: f.getName(), type, page: page + 1, ...back, value, options, option: options[n], lines: type === 'text' && f.isMultiline(), max: type === 'text' ? f.getMaxLength() : undefined });
    });
  }
  return fields;
}

function toVisible(page, r) {
  const box = page.getCropBox(), view = visible(page);
  const flip = (x, y) => {
    const px = x - box.x, py = y - box.y;
    const [vx, vy] = view.turn === 90 ? [py, box.width - px] : view.turn === 180 ? [box.width - px, box.height - py] : view.turn === 270 ? [box.height - py, px] : [px, py];
    return [vx, view.height - vy];
  };
  const [a, b] = [flip(r.x, r.y), flip(r.x + r.width, r.y + r.height)];
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
}

export async function fillForm(bytes, values, lock, type, family) {
  const doc = await open(bytes);
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [name, value] of values) {
    const f = form.getField(name);
    if (typeof value === 'string' && value && f instanceof PDFTextField && special(type, font, family, value)) { await writeAnswer(doc, form, f, value, font, type, family); continue; }
    if (typeof value === 'string' && f instanceof PDFTextField && !known(font, value)) throw new UserError(`The form cannot hold some letters in "${value.slice(0, 40)}". Leave that box empty and use Edit PDF to type it on the page.`);
    if (f instanceof PDFTextField) f.setText(value || undefined);
    else if (f instanceof PDFCheckBox) { if (value) f.check(); else f.uncheck(); }
    else if (value) f.select(value); else f.clear();
  }
  form.updateFieldAppearances(font);
  return lock ? flattenDoc(doc) : save(doc);
}

/** Fills a text box with letters or a font that the usual form text cannot show. */
async function writeAnswer(doc, form, f, value, font, type, family) {
  const look = f.acroField.getDefaultAppearance(), looks = f.acroField.getWidgets().map((w) => w.getDefaultAppearance());
  f.setText(undefined);
  f.defaultUpdateAppearances(font); // keeps the background and the edge of the box
  if (look) f.acroField.setDefaultAppearance(look); // an empty box makes it choose a huge letter size
  f.acroField.getWidgets().forEach((w, i) => { if (looks[i]) w.setDefaultAppearance(looks[i]); });
  f.setText(value);
  form.markFieldAsClean(f.ref);
  const wanted = Number(/([\d.]+)\s+Tf/.exec(looks[0] ?? look ?? '')?.[1]) || 0, many = f.isMultiline();
  for (const widget of f.acroField.getWidgets()) {
    const box = widget.getRectangle(), turn = widget.getAppearanceCharacteristics()?.getRotation() ?? 0, side = turn % 180 !== 0;
    const w = side ? box.height : box.width, h = side ? box.width : box.height, room = Math.max(4, w - 4), set = (t) => type.setLine(t, { family });
    const wrap = async (size) => {
      const out = [];
      for (const part of value.split('\n')) {
        let line = '';
        const ends = type.gaps(part), bits = [];
        for (let i = 0, from = 0; i < part.length; i++) if (i + 1 === part.length || part[i] === ' ' || ends.has(i + 1)) { bits.push(part.slice(from, i + 1)); from = i + 1; }
        for (const bit of bits) { if (line && (await set((line + bit).trimEnd())).w * size > room) { out.push(line.trimEnd()); line = ''; } line += bit; }
        out.push(line.trimEnd());
      }
      return out;
    };
    let size = wanted || (many ? 12 : Math.min(h * 0.62, 14)), lines = many ? await wrap(size) : [value.replace(/\n/g, ' ')];
    const auto = !wanted || (many && wanted > 12 && lines.length * size * 1.25 > h - 4); // a very large size that cuts the answer off is no use
    if (auto && wanted && many) lines = await wrap(size = 12);
    while (many && auto && size > 5 && lines.length * size * 1.25 > h - 4) lines = await wrap(size -= 0.5);
    const made = await Promise.all(lines.map(set));
    if (!many && !wanted) size = Math.max(4, Math.min(size, room / Math.max(0.1, made[0].w)));
    const stream = doc.context.lookup(widget.getNormalAppearance()), { dict } = stream;
    const things = dict.lookupMaybe(PDFName.of('Resources'), PDFDict) ?? doc.context.obj({}), names = new Map();
    dict.set(PDFName.of('Resources'), things);
    const add = (kind, ref) => {
      if (names.has(ref)) return names.get(ref);
      const group = things.lookupMaybe(PDFName.of(kind), PDFDict) ?? doc.context.obj({}), name = `T${names.size}`;
      things.set(PDFName.of(kind), group);
      group.set(PDFName.of(name), ref);
      names.set(ref, name);
      return name;
    };
    let code = `/Tx BMC q 1 1 ${Math.max(1, w - 2)} ${Math.max(1, h - 2)} re W n`;
    if (turn) code = `q ${turn === 90 ? `0 1 -1 0 ${box.width} 0` : turn === 180 ? `-1 0 0 -1 ${box.width} ${box.height}` : `0 -1 1 0 0 ${box.height}`} cm ${code}`;
    for (const [i, line] of made.entries()) {
      const place = f.getAlignment() || (line.rtl ? 2 : 0), wide = line.w * size;
      code += `\n${await type.lineCode(doc, line, { x: place === 1 ? (w - wide) / 2 : place === 2 ? w - 2 - wide : 2, y: many ? h - 3 - size - i * size * 1.25 : (h - size * 0.72) / 2, size }, add)}`;
    }
    stream.push(PDFOperator.of('EMC', [`${code}\nQ`]));
    if (turn) stream.push(PDFOperator.of('Q'));
  }
}

/** Draws form fields, notes and stamps into the page so they can no longer be changed. */
export async function flatten(bytes) {
  const doc = await open(bytes);
  const some = doc.getPages().some((p) => p.node.Annots()?.asArray().some((a) => doc.context.lookup(a)?.get?.(PDFName.of('Subtype')) !== PDFName.of('Link')));
  if (!some) throw new UserError('This PDF has no form fields or notes, so it is already flat.');
  return flattenDoc(doc);
}

async function flattenDoc(doc) {
  flattenPages(doc);
  return save(doc);
}

export function flattenPages(doc) {
  const { context } = doc;
  const n = (s) => PDFName.of(s);
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    const stay = [];
    for (const ref of annots.asArray()) {
      const a = context.lookup(ref);
      if (!(a instanceof PDFDict)) continue;
      const kind = a.lookup(n('Subtype'));
      if (kind === n('Link')) { stay.push(ref); continue; }
      const flags = a.lookup(n('F'))?.asNumber?.() ?? 0;
      if (kind === n('Popup') || flags & 2 || flags & 32) continue; // hidden on the page, so nothing to draw
      let look = a.lookup(n('AP'))?.get?.(n('N'));
      if (context.lookup(look) instanceof PDFDict) look = context.lookup(look).get(a.lookup(n('AS')) ?? n('Off'));
      const stream = context.lookup(look);
      const rect = a.lookup(n('Rect'))?.asRectangle?.();
      const bbox = stream?.dict?.lookup(n('BBox'))?.asRectangle?.();
      if (!rect || !bbox) continue;
      if (!(look instanceof PDFRef)) look = context.register(stream);
      stream.dict.set(n('Subtype'), n('Form'));
      const m = stream.dict.lookup(n('Matrix'))?.asArray?.().map((v) => v.asNumber()) ?? [1, 0, 0, 1, 0, 0];
      const xs = [], ys = [];
      for (const [x, y] of [[bbox.x, bbox.y], [bbox.x + bbox.width, bbox.y], [bbox.x, bbox.y + bbox.height], [bbox.x + bbox.width, bbox.y + bbox.height]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); }
      const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
      if (!w || !h) continue;
      const sx = rect.width / w, sy = rect.height / h;
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx, 0, 0, sy, rect.x - x0 * sx, rect.y - y0 * sy), drawObject(page.node.newXObject('Flat', look)), popGraphicsState());
    }
    page.node.set(n('Annots'), context.obj(stay));
  }
  doc.catalog.delete(n('AcroForm'));
}
