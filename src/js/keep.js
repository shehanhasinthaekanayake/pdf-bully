// Lets a PDF made in the editor be edited as before when it is opened again.
//
// Each page that has something of the editor on it carries a note (PieceInfo, the place PDF has for this) with the parts of
// the page, the things on it, and the page as it is without them. The note counts only while the page looks the way it was saved.
// It must never tell more than the page itself does: no cut-off sides of pictures, nothing that was erased, no older words.
// All other tools throw the note away when they open the PDF, see note.js.
import { PDFArray, PDFDict, PDFName, PDFString, decodePDFRawStream, degrees } from '@cantoo/pdf-lib';
import { applyItems, boxOf, isEmpty } from './words.js';
import { contentsOf, sight } from './content.js';
import { OURS, PIECE, forget, pagesOf } from './note.js';

const N = (s) => PDFName.of(s);
const HIDDEN = new Set(['id', 'page', 'v', 'url', 'bytes', 'whole', 'start', 'cuts', 'origin']);

const dateOf = (d) => PDFString.fromDate(d);
const noteOf = (page) => { try { const n = page.node.lookup(PIECE)?.lookup?.(OURS)?.lookup?.(N('Private')); return n instanceof PDFDict ? n : null; } catch { return null; } };
const annots = (page) => { const a = page.node.lookup(N('Annots')); return a instanceof PDFArray ? a.asArray() : []; };
const contentRefs = (page) => { const c = page.node.get(N('Contents')), a = page.doc.context.lookup(c); return a instanceof PDFArray ? a.asArray() : c ? [c] : []; };

/** A short sign of what is on a page. It changes when another program changes the page. */
function signOf(doc, page) {
  const data = contentsOf(doc, page.node), s = sight(page, 0), turned = page.getRotation().angle % 180 !== 0;
  let a = 0x811c9dc5, b = 5381;
  for (const v of data) { if (v === 10 || v === 13 || v === 32) continue; a = Math.imul(a ^ v, 16777619); b = (Math.imul(b, 33) + v) | 0; }
  return [a >>> 0, b >>> 0, Math.round(turned ? s.height : s.width), Math.round(turned ? s.width : s.height)].join('.');
}

const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const isOwn = (it) => !it.origin && !it.cuts && !['gone', 'erase', 'drawing'].includes(it.type);

/**
 * Puts the things of the editor on a page, with a note about them where that is possible.
 * things: what gets painted. all: also the empty boxes. grid: the parts of the page, or null.
 */
export async function applyKept(doc, page, things, all, grid) {
  const own = things.filter(isOwn), base = things.filter((i) => !isOwn(i)), kept = all.filter((i) => isOwn(i) && (own.includes(i) || isEmpty(i)));
  const wide = (it) => sight(page, it.turn).width;
  // What was already in the PDF is painted first. When that would change what covers what, the page is saved without a note.
  const mixed = base.some((b) => b.type !== 'gone' && b.below === undefined && things.slice(0, things.indexOf(b)).some((o) => isOwn(o) && o.type !== 'mark' && (o.turn !== b.turn || over(boxOf(o, wide(o)), boxOf(b, wide(b))))));
  if (mixed || (!own.length && !grid?.list?.length)) { if (things.length) await applyItems(doc, page, things); return; }
  if (base.length) await applyItems(doc, page, base);
  const { context } = doc, before = { contents: contentRefs(page), resources: page.node.Resources() ?? context.obj({}), annots: annots(page) };
  if (own.length) await applyItems(doc, page, own, null, { apart: true });
  const images = [], pictures = new Map();
  const items = kept.map((it) => {
    const out = Object.fromEntries(Object.entries(it).filter(([k]) => !HIDDEN.has(k)));
    out.n = it.id;
    if (it.type === 'image') { // only the part of the picture that can be seen
      const ref = doc.editorThings.get(it.bytes);
      if (!pictures.has(ref)) { pictures.set(ref, images.length); images.push(ref); }
      out.picture = pictures.get(ref);
      out.cut = !!it.whole;
    }
    return out;
  });
  const had = new Set(before.annots), data = { v: 1, sign: signOf(doc, page), angle: page.getRotation().angle, items, grid: grid ? { turn: grid.turn, list: grid.list } : null };
  const json = context.register(context.flateStream(new TextEncoder().encode(JSON.stringify(data))));
  const note = context.obj({ Data: json, Contents: before.contents, Resources: before.resources, Images: images, Links: annots(page).filter((a) => !had.has(a)) });
  const when = context.obj({});
  const stamp = page.doc.getModificationDate?.() ?? new Date();
  when.set(N('LastModified'), dateOf(stamp));
  when.set(N('Private'), note);
  const now = page.node.lookup(PIECE), piece = now instanceof PDFDict ? now.clone() : context.obj({});
  piece.set(OURS, when);
  page.node.set(PIECE, piece);
  page.node.set(N('LastModified'), dateOf(stamp));
}

// ---------- opening again ----------

async function pictureOf(context, ref) {
  const s = context.lookup(ref), d = s.dict, filter = d.lookup(N('Filter')), width = d.lookup(N('Width')).asNumber(), height = d.lookup(N('Height')).asNumber();
  if (filter === N('DCTDecode')) return { bytes: s.contents.slice(), kind: 'jpg', width, height };
  if (d.lookup(N('BitsPerComponent')).asNumber() !== 8 || d.lookup(N('ColorSpace')) !== N('DeviceRGB')) throw new Error('picture');
  const rgb = decodePDFRawStream(s).decode(), m = d.lookup(N('SMask')), alpha = m ? decodePDFRawStream(m).decode() : null, out = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) { out.data[i * 4] = rgb[i * 3]; out.data[i * 4 + 1] = rgb[i * 3 + 1]; out.data[i * 4 + 2] = rgb[i * 3 + 2]; out.data[i * 4 + 3] = alpha ? alpha[i] : 255; }
  const c = Object.assign(document.createElement('canvas'), { width, height });
  c.getContext('2d').putImageData(out, 0, 0);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'png', width, height };
}

/**
 * Finds the pages that can be edited as before and takes the things of the editor off them.
 * Gives null, or a list with for each page null or { turn, items, grid }. The document is changed.
 */
export async function takeBack(doc) {
  const out = [];
  for (const page of pagesOf(doc)) {
    out.push(null);
    const note = noteOf(page);
    if (!note) continue;
    try {
      const { context } = doc, data = JSON.parse(new TextDecoder().decode(decodePDFRawStream(note.lookup(N('Data'))).decode()));
      if (data.v !== 1 || data.sign !== signOf(doc, page)) continue;
      const contents = note.lookup(N('Contents'), PDFArray).asArray(), resources = note.lookup(N('Resources'), PDFDict), links = new Set(note.lookup(N('Links'), PDFArray).asArray());
      const images = [];
      for (const ref of note.lookup(N('Images'), PDFArray).asArray()) images.push(await pictureOf(context, ref));
      const items = data.items.map(({ picture, cut, ...it }) => {
        if (it.type !== 'image') return it;
        const { bytes, kind, width, height } = images[picture];
        return { ...it, bytes, kind, ...(cut ? { whole: { bytes, kind, width, height } } : {}) };
      });
      const rest = annots(page).filter((a) => !links.has(a)), turn = page.getRotation().angle - data.angle; // also when another program turned the page
      page.node.set(N('Contents'), context.obj(contents));
      page.node.set(N('Resources'), resources);
      if (rest.length) page.node.set(N('Annots'), context.obj(rest)); else page.node.delete(N('Annots'));
      page.setRotation(degrees((((data.angle % 360) + 360) % 360)));
      out[out.length - 1] = { items, grid: data.grid, turn: ((turn % 360) + 360) % 360 };
    } catch (e) { console.warn(e); }
  }
  const any = out.some(Boolean);
  forget(doc);
  return any ? out : null;
}
