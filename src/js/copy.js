// Copies some pages of a PDF to another one, without anything that belongs to the pages left behind.
//
// A page can lead to other pages: through links, form boxes in the same group, or a list of pictures that
// all pages share. A plain copy follows those and takes the other pages along, unseen but still in the file.
// Here every reference goes through keep(), which decides what may come. The first PDF is never changed.
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFObjectCopier, PDFPage, PDFPageLeaf, PDFRawStream, PDFStream, PDFString, decodePDFRawStream } from '@cantoo/pdf-lib';
import { UserError } from './errors.js';

const N = (name) => PDFName.of(name);
// The parts of a resource list that can hold something to see or read.
const LISTS = ['XObject', 'Pattern', 'Shading', 'ExtGState', 'Properties'].map(N);

const contentOf = (s) => new TextDecoder('latin1').decode(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getUnencodedContents());
const namesIn = (content) => new Set([...content.matchAll(/\/([^\x00\t\n\f\r ()<>[\]{}/%]+)/g)].map((m) => N(m[1])));

/**
 * strict: stop when the drawing of a page cannot be read, because then it is not known which pictures are its own.
 * Returns the new pages, not yet added to the target.
 */
export async function copyPages(target, source, indices, { strict = false } = {}) {
  const all = source.getPages(), wanted = new Set(indices);
  if (all.every((_, i) => wanted.has(i))) return target.copyPages(source, indices);
  await source.flush();

  const context = source.context;
  const get = (o) => context.lookup(o);
  const dictOf = (o) => (o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null);
  const listOf = (o) => { const a = get(o); return a instanceof PDFArray ? a.asArray() : []; };
  const ready = new Map(); // object in the source -> what to copy in its place

  // ---------- only the pictures, patterns and so on that are used ----------

  function trimmed(resources, content) {
    const from = get(resources);
    if (!(from instanceof PDFDict)) return resources;
    const used = new Set(), seen = new Set();
    const read = (text) => {
      const fresh = [...namesIn(text)].filter((n) => !used.has(n));
      fresh.forEach((n) => used.add(n));
      // A drawing without a list of its own uses the list of the page.
      for (const key of [N('XObject'), N('Pattern'), N('Font')]) {
        const list = get(from.get(key));
        if (list instanceof PDFDict) for (const n of fresh) {
          const o = get(list.get(n));
          if (!o || seen.has(o) || dictOf(o)?.get(N('Resources'))) continue;
          seen.add(o);
          const inner = drawing(o);
          if (inner) read(inner());
        }
      }
    };
    read(content);
    const to = from.clone();
    for (const key of LISTS) {
      const list = get(from.get(key));
      if (!(list instanceof PDFDict)) continue;
      const less = list.clone();
      for (const n of list.keys()) if (!used.has(n)) less.delete(n);
      to.set(key, less);
    }
    return to;
  }

  /** For things that are drawn with a resource list: a function that gives their drawing instructions. */
  function drawing(o) {
    const d = dictOf(o);
    if (o instanceof PDFStream) return d.get(N('Subtype')) === N('Form') || get(d.get(N('PatternType')))?.asNumber?.() === 1 ? () => contentOf(o) : null;
    if (d?.get(N('Subtype')) !== N('Type3')) return null;
    const shapes = get(d.get(N('CharProcs')));
    return () => (shapes instanceof PDFDict ? shapes.values().map((v) => contentOf(get(v))).join('\n') : '');
  }

  function trim(resources, content) {
    try { return trimmed(resources, content()); } catch (e) {
      if (strict) throw new UserError('Part of this PDF could not be read, so we cannot be sure that everything private would be removed. No file was made.');
      return resources;
    }
  }

  // ---------- the pages that stay ----------

  const boxes = new Set(); // form boxes and notes on these pages
  const groups = new Set(); // the form fields those boxes belong to
  const leaves = new Map();
  for (const i of wanted) {
    const old = all[i].node, page = old.clone();
    page.delete(N('B')); // the chain of an article runs over many pages
    page.delete(N('PieceInfo')); // private data of the program that made the PDF, which can hold the whole document
    const resources = old.Resources();
    if (resources) {
      page.set(N('Resources'), trim(resources, () => {
        const c = get(old.get(N('Contents')));
        return (c instanceof PDFArray ? c.asArray().map(get) : [c]).filter((s) => s instanceof PDFStream).map(contentOf).join('\n');
      }));
    }
    for (const a of listOf(old.get(N('Annots')))) {
      const box = get(a);
      if (!(box instanceof PDFDict)) continue;
      boxes.add(box);
      for (let up = get(box.get(N('Parent'))); up instanceof PDFDict && !up.get(N('Subtype')) && !groups.has(up); up = get(up.get(N('Parent')))) groups.add(up);
    }
    leaves.set(old, page);
  }

  // ---------- what may come along ----------

  function decide(o) {
    if (o instanceof PDFPageLeaf) return undefined; // pages that stay are handed out before this is asked
    const d = dictOf(o);
    if (!d) return o;
    const type = d.get(N('Type')), has = (key) => d.get(N(key)) !== undefined;
    if (o instanceof PDFDict) {
      if (boxes.has(o)) return o;
      if (groups.has(o)) {
        if (!has('Kids')) return o;
        const group = o.clone(), kids = context.obj([]);
        for (const k of listOf(o.get(N('Kids')))) if (boxes.has(get(k)) || groups.has(get(k))) kids.push(k);
        group.set(N('Kids'), kids);
        return group;
      }
      if ([N('Page'), N('Pages'), N('Catalog'), N('StructTreeRoot'), N('StructElem'), N('Outlines')].includes(type)) return undefined;
      if (has('Rect') && has('Subtype')) return undefined; // a box or note on another page
      const title = get(d.get(N('T')));
      if (has('Kids') || has('FT') || (!has('S') && (title instanceof PDFString || title instanceof PDFHexString) && has('Parent'))) return undefined; // a form field of another page
      if (has('S') && has('P') && !has('Subtype')) return undefined; // the reading structure, which can hold the words
      if (has('P') && has('R') && has('N') && has('V')) return undefined; // an article
    }
    const draws = has('Resources') && drawing(o);
    if (!draws) return o;
    const resources = trim(d.get(N('Resources')), draws);
    if (o instanceof PDFDict) { const font = o.clone(); font.set(N('Resources'), resources); return font; }
    const copy = o instanceof PDFRawStream ? PDFRawStream.of(o.dict.clone(), o.contents) : o.clone();
    copy.dict.set(N('Resources'), resources);
    return copy;
  }

  function keep(ref) {
    const o = get(ref);
    if (!o) return undefined;
    if (!ready.has(o)) ready.set(o, decide(o));
    return ready.get(o);
  }

  const copier = PDFObjectCopier.for({ lookup: keep }, target.context);
  // Links between pages that stay lead to the new pages.
  const refs = indices.map(() => target.context.nextRef());
  indices.forEach((i, at) => { if (indices.indexOf(i) === at) copier.traversedObjects.set(all[i].ref, refs[at]); });
  return indices.map((i, at) => {
    const node = copier.copy(leaves.get(all[i].node));
    target.context.assign(refs[at], node);
    return PDFPage.of(node, refs[at], target);
  });
}
