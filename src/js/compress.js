// Makes a PDF smaller by re-saving its pictures. Text and drawings are not touched.
import { PDFName, PDFRawStream, PDFArray, PDFNumber, PDFDict, decodePDFRawStream } from '@cantoo/pdf-lib';
import { open } from './ops.js';

export const LEVELS = {
  light: { side: 2600, quality: 0.8 },
  medium: { side: 1700, quality: 0.68 },
  strong: { side: 1100, quality: 0.5 },
};

const N = (s) => PDFName.of(s);

export function channels(context, value) {
  const cs = context.lookup(value);
  if (cs === N('DeviceRGB')) return 3;
  if (cs === N('DeviceGray')) return 1;
  if (cs instanceof PDFArray) {
    const kind = cs.lookup(0);
    if (kind === N('CalRGB')) return 3;
    if (kind === N('CalGray')) return 1;
    if (kind === N('ICCBased')) {
      const n = cs.lookup(1)?.dict?.lookup(N('N'));
      return n instanceof PDFNumber ? n.asNumber() : 0;
    }
  }
  return 0; // CMYK, indexed and spot colours are left as they are
}

/** Drops EXIF and colour-profile blocks so the browser decodes the plain pixels, as a PDF reader does. */
export function plainJpeg(bytes) {
  const parts = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    if (marker === 0xda) break;
    const end = i + 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    if (marker !== 0xe1 && marker !== 0xe2) parts.push(bytes.subarray(i, end));
    i = end;
  }
  parts.push(bytes.subarray(i));
  return new Blob(parts, { type: 'image/jpeg' });
}

/** Reverses the PNG row filters that many PDF writers use. */
export function unpredict(data, width, height, n) {
  const row = width * n;
  const out = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const raw = data[y * (row + 1) + 1 + x];
      const a = x >= n ? out[y * row + x - n] : 0;
      const b = y ? out[(y - 1) * row + x] : 0;
      const c = x >= n && y ? out[(y - 1) * row + x - n] : 0;
      let p = 0;
      if (filter === 1) p = a;
      else if (filter === 2) p = b;
      else if (filter === 3) p = (a + b) >> 1;
      else if (filter === 4) {
        const e = a + b - c, da = Math.abs(e - a), db = Math.abs(e - b), dc = Math.abs(e - c);
        p = da <= db && da <= dc ? a : db <= dc ? b : c;
      }
      out[y * row + x] = raw + p;
    }
  }
  return out;
}

export async function decode(context, stream, width, height, n) {
  const { dict } = stream;
  let filter = dict.lookup(N('Filter'));
  if (filter instanceof PDFArray) {
    if (filter.size() !== 1) return null;
    filter = filter.lookup(0);
  }
  if (filter === N('DCTDecode')) {
    const bitmap = await createImageBitmap(plainJpeg(stream.contents), { colorSpaceConversion: 'none' });
    return bitmap.width === width && bitmap.height === height ? bitmap : null;
  }
  if (filter !== N('FlateDecode')) return null;
  let parms = dict.lookup(N('DecodeParms'));
  if (parms instanceof PDFArray) parms = parms.lookup(0);
  const num = (key, fallback) => (parms instanceof PDFDict && parms.lookup(N(key)) instanceof PDFNumber ? parms.lookup(N(key)).asNumber() : fallback);
  const predictor = num('Predictor', 1);
  // The library may or may not undo the filter itself, so the length decides.
  let data = decodePDFRawStream(PDFRawStream.of(dict, stream.contents)).decode();
  const plain = width * height * n;
  if (predictor >= 10 && data.length >= plain + height) {
    if (num('Colors', 1) !== n || num('Columns', 1) !== width) return null;
    data = unpredict(data, width, height, n);
  } else if (predictor === 2) return null;
  if (data.length < plain) return null;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, o = 0; o < rgba.length; i += n, o += 4) {
    rgba[o] = data[i]; rgba[o + 1] = data[n === 3 ? i + 1 : i]; rgba[o + 2] = data[n === 3 ? i + 2 : i]; rgba[o + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, width, height));
}

// Each step is smaller and less clear than the one before.
const STEPS = [LEVELS.light, LEVELS.medium, { side: 1400, quality: 0.6 }, LEVELS.strong, { side: 900, quality: 0.42 }, { side: 700, quality: 0.35 }, { side: 520, quality: 0.3 }, { side: 380, quality: 0.25 }];

/** The clearest version that fits into max bytes. fits is false when even the smallest one is larger. blurred: small letters are probably lost. */
export async function compressTo(bytes, max, onStep = () => {}) {
  let best = null, last = null;
  for (let i = 0; i < STEPS.length; i++) {
    const out = await compress(bytes, STEPS[i], onStep);
    if (!best || out.bytes.length < best.bytes.length) best = out;
    const blurred = STEPS[i].side < 900;
    if (out.bytes.length <= max) {
      // One more try, halfway back to the last one that was too big. It is often clearer and still fits.
      if (last) {
        const half = { side: Math.round((last.side + STEPS[i].side) / 2), quality: (last.quality + STEPS[i].quality) / 2 };
        const more = await compress(bytes, half, onStep);
        if (more.bytes.length <= max) return { ...more, fits: true, blurred: half.side < 900 };
      }
      return { ...out, fits: true, blurred };
    }
    last = STEPS[i];
    if (!out.images) break;
    // Far too big: leave out a step, or a long scan takes very long.
    if (out.bytes.length > max * 4 && i + 2 < STEPS.length) i++;
  }
  return { ...best, fits: false, blurred: true };
}

/** level: 'light', 'medium', 'strong', or { side, quality }. */
export async function compress(bytes, level, onStep = () => {}) {
  const { side, quality } = LEVELS[level] ?? level;
  const doc = await open(bytes);
  const { context } = doc;
  const images = [], masks = new Set();
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.lookup(N('Subtype')) !== N('Image')) continue;
    images.push([ref, obj]);
    for (const key of ['SMask', 'Mask']) if (obj.dict.get(N(key))) masks.add(obj.dict.get(N(key)));
  }
  let changed = 0;
  for (const [i, [ref, stream]] of images.entries()) {
    onStep(i + 1, images.length);
    const { dict } = stream;
    const width = dict.lookup(N('Width'))?.asNumber?.(), height = dict.lookup(N('Height'))?.asNumber?.();
    const n = channels(context, dict.get(N('ColorSpace')));
    const mask = dict.lookup(N('SMask'));
    if (masks.has(ref) || !width || !height || width * height > 60e6 || (n !== 1 && n !== 3) || stream.contents.length < 8000
      || dict.lookup(N('BitsPerComponent'))?.asNumber?.() !== 8 || dict.get(N('Decode'))
      || dict.lookup(N('Mask')) instanceof PDFArray || mask?.dict?.get(N('Matte'))) continue;
    let bitmap = null;
    try { bitmap = await decode(context, stream, width, height, n); } catch { /* unreadable picture: keep the original */ }
    if (!bitmap) continue;
    const s = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * s));
    canvas.height = Math.max(1, Math.round(height * s));
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
    const size = [canvas.width, canvas.height];
    canvas.width = canvas.height = 0;
    if (!blob || blob.size > stream.contents.length * 0.9) continue;
    const next = dict.clone(context);
    next.set(N('Filter'), N('DCTDecode'));
    next.delete(N('DecodeParms'));
    next.set(N('Width'), PDFNumber.of(size[0]));
    next.set(N('Height'), PDFNumber.of(size[1]));
    next.set(N('ColorSpace'), N('DeviceRGB')); // browsers always write three-channel JPEGs
    context.assign(ref, PDFRawStream.of(next, new Uint8Array(await blob.arrayBuffer())));
    changed++;
  }
  return { bytes: await doc.save({ useObjectStreams: true, updateFieldAppearances: false }), images: images.length, changed };
}

const SKIP_FILTERS = new Set(['CCITTFaxDecode', 'JBIG2Decode', 'LZWDecode']);

/** Saves every picture inside the PDF. JPEGs come out exactly as stored. */
export async function extractImages(bytes, onStep = () => {}) {
  const doc = await open(bytes);
  const { context } = doc;
  const images = [], masks = new Set();
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.lookup(N('Subtype')) !== N('Image')) continue;
    images.push([ref, obj]);
    for (const key of ['SMask', 'Mask']) if (obj.dict.get(N(key))) masks.add(obj.dict.get(N(key)));
  }
  const real = images.filter(([ref]) => !masks.has(ref));
  const files = [];
  let skipped = 0;
  for (const [i, [, stream]] of real.entries()) {
    onStep(i + 1, real.length);
    const { dict } = stream;
    let filter = dict.lookup(N('Filter'));
    if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : null;
    if (filter === N('DCTDecode')) { files.push({ type: 'jpg', blob: new Blob([stream.contents], { type: 'image/jpeg' }) }); continue; }
    if (filter === N('JPXDecode')) { files.push({ type: 'jp2', blob: new Blob([stream.contents]) }); continue; }
    const width = dict.lookup(N('Width'))?.asNumber?.(), height = dict.lookup(N('Height'))?.asNumber?.();
    const n = channels(context, dict.get(N('ColorSpace')));
    let bitmap = null;
    if ((n === 1 || n === 3) && dict.lookup(N('BitsPerComponent'))?.asNumber?.() === 8 && width * height < 60e6 && !(filter && SKIP_FILTERS.has(filter.decodeText()))) {
      try { bitmap = await decode(context, stream, width, height, n); } catch { /* counted below */ }
    }
    if (!bitmap) { skipped++; continue; }
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    files.push({ type: 'png', blob: await new Promise((r) => canvas.toBlob(r, 'image/png')) });
    canvas.width = canvas.height = 0;
  }
  return { files, skipped };
}
