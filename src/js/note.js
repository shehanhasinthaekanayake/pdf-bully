// The note that the editor leaves on a page, so that the page can be edited as before when the PDF is opened again. See keep.js.
import { PDFArray, PDFDict, PDFName, PDFRef, PDFStream } from '@cantoo/pdf-lib';

export const OURS = PDFName.of('PDFBully'), PIECE = PDFName.of('PieceInfo');
export const pagesOf = (doc) => { try { return doc.getPages(); } catch { return []; } };

/** Takes out everything that nothing leads to any more, so that it is not left behind unseen in the file. */
function sweep(doc) {
  const { context } = doc, seen = new Set(), todo = Object.values(context.trailerInfo).filter(Boolean);
  while (todo.length) {
    const o = todo.pop();
    if (o instanceof PDFRef) { if (!seen.has(o.toString())) { seen.add(o.toString()); const t = context.lookup(o); if (t) todo.push(t); } } else if (o instanceof PDFArray) todo.push(...o.asArray()); else if (o instanceof PDFStream) todo.push(o.dict); else if (o instanceof PDFDict) todo.push(...o.values());
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref.toString())) context.delete(ref);
}
function drop(page) {
  const all = page.node.lookup(PIECE);
  if (!(all instanceof PDFDict) || !all.has(OURS)) return false;
  const rest = all.clone();
  rest.delete(OURS);
  if (rest.keys().length) page.node.set(PIECE, rest); else page.node.delete(PIECE);
  return true;
}
/** Throws the notes away. Every tool does this first. */
export function forget(doc) {
  let any = false;
  for (const p of pagesOf(doc)) { try { any = drop(p) || any; } catch { /* a note that cannot be read is no note */ } }
  if (any) sweep(doc);
  return doc;
}
