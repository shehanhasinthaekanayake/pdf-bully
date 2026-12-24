// Takes the colour out of a PDF. Text stays text. A page that cannot be changed that way becomes a picture.
import { PDFName, PDFRawStream, PDFArray, PDFDict, PDFNumber, PDFString, PDFHexString, PDFRef, decodePDFRawStream } from '@cantoo/pdf-lib';
import { open, save, replacePages } from './ops.js';
import { grayCommands, lightness, luma, PARTS } from './gray-commands.js';
import { decode } from './compress.js';
import { openView, drawPage } from './view.js';
import { toBlob, bytesOf } from './dom.js';

const N = (s) => PDFName.of(s);

/** 'rgb', 'cmyk' or 'gray', or null for kinds this cannot change directly. */
function kindOf(context, value) {
  const cs = context.lookup(value);
  if (cs === N('DeviceRGB') || cs === N('RGB')) return 'rgb';
  if (cs === N('DeviceCMYK') || cs === N('CMYK')) return 'cmyk';
  if (cs === N('DeviceGray') || cs === N('G')) return 'gray';
  if (!(cs instanceof PDFArray)) return null;
  const name = cs.lookup(0);
  if (name === N('CalRGB')) return 'rgb';
  if (name === N('CalGray')) return 'gray';
  if (name === N('ICCBased')) return { 1: 'gray', 3: 'rgb', 4: 'cmyk' }[cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.()] ?? null;
  return null;
}

const namer = (context, resources) => (name) => {
  if (name === undefined) return null;
  const own = resources?.lookup?.(N('ColorSpace'));
  return kindOf(context, (own instanceof PDFDict && own.get(N(name))) || N(name));
};

/** Changes a list of colours, which some pictures use, to greys. */
function grayPalette(context, dict) {
  const cs = dict.lookup(N('ColorSpace'));
  if (!(cs instanceof PDFArray) || cs.lookup(0) !== N('Indexed')) return false;
  const kind = kindOf(context, cs.get(1));
  if (!PARTS[kind]) return kind === 'gray';
  const table = cs.lookup(3);
  const data = table instanceof PDFString || table instanceof PDFHexString ? table.asBytes() : table instanceof PDFRawStream ? decodePDFRawStream(table).decode() : null;
  if (!data) return false;
  const n = PARTS[kind], out = new Uint8Array(Math.floor(data.length / n));
  for (let i = 0; i < out.length; i++) out[i] = Math.round(lightness[kind]([...data.subarray(i * n, i * n + n)].map((v) => v / 255)) * 255);
  dict.set(N('ColorSpace'), context.obj([N('Indexed'), N('DeviceGray'), cs.get(2), PDFHexString.of([...out].map((v) => v.toString(16).padStart(2, '0')).join(''))]));
  return true;
}

async function grayPicture(context, ref, stream) {
  const { dict } = stream;
  if (dict.lookup(N('ImageMask'))?.asBoolean?.() || kindOf(context, dict.get(N('ColorSpace'))) === 'gray' || grayPalette(context, dict)) return;
  const width = dict.lookup(N('Width'))?.asNumber?.(), height = dict.lookup(N('Height'))?.asNumber?.();
  if (kindOf(context, dict.get(N('ColorSpace'))) !== 'rgb' || !width || !height || width * height > 60e6 || dict.lookup(N('BitsPerComponent'))?.asNumber?.() !== 8
    || dict.get(N('Decode')) || dict.lookup(N('Mask')) instanceof PDFArray || dict.lookup(N('SMask'))?.dict?.get(N('Matte'))) return;
  const bitmap = await decode(context, stream, width, height, 3);
  if (!bitmap) return;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const px = grayPixels(g);
  const photo = dict.lookup(N('Filter')) === N('DCTDecode') || dict.lookup(N('Filter'))?.lookup?.(0) === N('DCTDecode');
  let next;
  if (photo) {
    g.putImageData(px, 0, 0);
    next = PDFRawStream.of(dict.clone(context), await bytesOf(await toBlob(canvas, 'image/jpeg', 0.88)));
    next.dict.set(N('Filter'), N('DCTDecode'));
    next.dict.set(N('ColorSpace'), N('DeviceRGB')); // browsers always write three-channel JPEGs
  } else {
    const one = new Uint8Array(width * height);
    for (let i = 0; i < one.length; i++) one[i] = px.data[i * 4];
    next = packed(context, one, dict);
    next.dict.set(N('ColorSpace'), N('DeviceGray'));
  }
  next.dict.delete(N('DecodeParms'));
  canvas.width = canvas.height = 0;
  context.assign(ref, next);
}

function grayPixels(g) {
  const px = g.getImageData(0, 0, g.canvas.width, g.canvas.height), d = px.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.round(luma(d[i], d[i + 1], d[i + 2]));
  return px;
}

/** A new compressed stream that keeps the other notes from the old one. */
function packed(context, data, dict) {
  const s = context.flateStream(data);
  for (const [key, value] of dict?.entries() ?? []) if (![N('Filter'), N('DecodeParms'), N('Length')].includes(key)) s.dict.set(key, value);
  return s;
}

async function convert(bytes, say) {
  const doc = await open(bytes);
  const { context } = doc;
  const objects = context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream);
  const pictures = objects.filter(([, o]) => o.dict.lookup(N('Subtype')) === N('Image'));
  for (const [i, [ref, stream]] of pictures.entries()) {
    say(`Changing picture ${i + 1} of ${pictures.length}`);
    try { await grayPicture(context, ref, stream); } catch { /* the check afterwards catches what is left */ }
  }
  for (const [ref, stream] of objects) {
    if (stream.dict.lookup(N('Subtype')) !== N('Form') && stream.dict.lookup(N('PatternType'))?.asNumber?.() !== 1) continue;
    try { context.assign(ref, packed(context, grayCommands(decodePDFRawStream(stream).decode(), namer(context, stream.dict.lookup(N('Resources')))), stream.dict)); } catch { /* as above */ }
  }
  const old = new Set();
  for (const page of doc.getPages()) {
    const raw = page.node.get(N('Contents')), contents = context.lookup(raw);
    try {
      const list = contents instanceof PDFArray ? contents.asArray() : contents ? [raw] : [];
      const parts = list.map((r) => decodePDFRawStream(context.lookup(r)).decode());
      if (parts.length) {
        const all = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
        let at = 0;
        for (const p of parts) { all.set(p, at); at += p.length; all[at++] = 10; }
        page.node.set(N('Contents'), context.register(packed(context, grayCommands(all, namer(context, page.node.Resources())))));
        for (const r of [raw, ...list]) if (r instanceof PDFRef) old.add(r);
      }
    } catch { /* as above */ }
    for (const r of page.node.Annots()?.asArray() ?? []) {
      const note = context.lookup(r);
      if (!(note instanceof PDFDict)) continue;
      for (const key of ['C', 'IC']) {
        const v = note.lookup(N(key));
        const kind = v instanceof PDFArray ? { 3: 'rgb', 4: 'cmyk' }[v.size()] : null;
        if (kind) note.set(N(key), context.obj([PDFNumber.of(lightness[kind](v.asArray().map((x) => context.lookup(x)?.asNumber?.() ?? 0)))]));
      }
    }
  }
  const used = new Set(doc.getPages().flatMap((p) => { const c = p.node.get(N('Contents')); return [c, ...(context.lookup(c) instanceof PDFArray ? context.lookup(c).asArray() : [])]; }));
  for (const r of old) if (!used.has(r)) context.delete(r);
  return save(doc);
}

/** True when a page still has colour, or no longer matches the original. */
function wrong(before, after) {
  if (before.width !== after.width || before.height !== after.height) return true;
  const [a, b] = [before, after].map((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
  let off = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(luma(a[i], a[i + 1], a[i + 2]) - luma(b[i], b[i + 1], b[i + 2])) > 70) off++;
  return coloured(b, after.width, after.height) || off > a.length / 4 / 400;
}

/** Looks at small squares, not dots, so a stray dot does not count. */
function coloured(d, width, height, side = 6) {
  for (let y = 0; y + side <= height; y += side) {
    for (let x = 0; x + side <= width; x += side) {
      const sum = [0, 0, 0];
      for (let v = y; v < y + side; v++) for (let u = x; u < x + side; u++) for (let c = 0; c < 3; c++) sum[c] += d[(v * width + u) * 4 + c];
      if ((Math.max(...sum) - Math.min(...sum)) / (side * side) > 14) return true;
    }
  }
  return false;
}

/** Returns { bytes, pictures }: pictures is how many pages had to become pictures. */
export async function blackAndWhite(bytes, view, say = () => {}) {
  const out = await convert(bytes, say);
  const now = await openView(out);
  const flat = new Map();
  try {
    for (let n = 1; n <= view.numPages; n++) {
      say(`Checking page ${n} of ${view.numPages}`);
      const [a, b] = [await drawPage(view, n, { width: 600, background: true, even: true }), await drawPage(now, n, { width: 600, background: true, even: true })];
      const bad = wrong(a, b);
      a.width = a.height = b.width = b.height = 0;
      if (!bad) continue;
      const p = (await view.getPage(n)).getViewport({ scale: 1 });
      const canvas = await drawPage(view, n, { scale: 200 / 72, background: true, even: true });
      const g = canvas.getContext('2d');
      g.putImageData(grayPixels(g), 0, 0);
      flat.set(n - 1, { jpg: await bytesOf(await toBlob(canvas, 'image/jpeg', 0.9)), width: p.width, height: p.height });
      canvas.width = canvas.height = 0;
    }
  } finally { await now.loadingTask.destroy(); }
  return { bytes: flat.size ? await replacePages(out, flat) : out, pictures: flat.size };
}
