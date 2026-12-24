// Reading and drawing PDFs with pdf.js, set up so it also works from a double-clicked file.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { UserError } from './errors.js';

// The Office converters are loaded only when needed and borrow this copy.
globalThis.pdfToolsPdfjs = { OPS: pdfjs.OPS, Util: pdfjs.Util };

const here = new URL('.', document.currentScript.src).href;
const scripts = new Map();

export function script(name) {
  if (!scripts.has(name)) {
    scripts.set(name, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = here + name;
      s.onload = resolve;
      s.onerror = () => { scripts.delete(name); reject(new UserError('Part of this page did not load. Refresh and try again.')); };
      document.head.append(s);
    }));
  }
  return scripts.get(name);
}

const PACKS = { cMapUrl: 'cmaps.js', standardFontDataUrl: 'fonts.js', wasmUrl: 'wasm.js' };

class LocalData {
  async fetch({ kind, filename }) {
    await script(PACKS[kind]);
    const text = window.pdfToolsData?.[filename];
    if (!text) throw new Error(`Missing ${filename}`);
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  }
}

let worker;
async function getWorker() {
  if (!worker) {
    await script('pdf-worker.js');
    // A worker started from a blob is allowed on file:// pages, where a worker file is not.
    const url = URL.createObjectURL(new Blob([window.pdfToolsWorker], { type: 'text/javascript' }));
    worker = new pdfjs.PDFWorker({ port: new Worker(url) });
  }
  return worker;
}

export async function openView(bytes) {
  const task = pdfjs.getDocument({
    data: bytes.slice(), worker: await getWorker(), BinaryDataFactory: LocalData, useWorkerFetch: false,
    cMapUrl: 'local/', standardFontDataUrl: 'local/', wasmUrl: 'local/', disableWorkerRendering: true, isEvalSupported: false, verbosity: 0,
  });
  try {
    return await task.promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new UserError('This PDF has a password. Use the Unlock PDF tool first, then come back here.');
    if (e?.friendly) throw e;
    throw new UserError('This file could not be opened as a PDF. It may be damaged or a different kind of file.');
  }
}

/** Draws one page. Give either a width in pixels or a scale (1 = 72 dots per inch).
 * background: keep drawing when the visitor switches to another tab, where browsers pause normal drawing.
 * turn: extra clockwise degrees.
 * even: draw letters without the faint colour that Windows puts on their edges, for when colours are checked. */
export async function drawPage(view, number, { width, scale, turn = 0, background = false, even = false }) {
  const page = await view.getPage(number);
  const rotation = (page.rotate + turn) % 360, base = page.getViewport({ scale: 1, rotation });
  let k = scale ?? width / base.width;
  // Browsers refuse very large canvases, so hold the size to what they accept.
  k = Math.min(k, 8000 / Math.max(base.width, base.height), Math.sqrt(40e6 / (base.width * base.height)));
  const viewport = page.getViewport({ scale: k, rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  if (even) canvas.getContext('2d'); // a canvas that may be see-through gets plain letters
  await page.render({ canvas, viewport, background: '#ffffff', intent: background ? 'print' : 'display' }).promise;
  page.cleanup();
  return canvas;
}

export async function pageText(view, number) {
  const page = await view.getPage(number);
  const { items } = await page.getTextContent();
  let out = '';
  for (const item of items) if (item.str !== undefined) out += item.str + (item.hasEOL ? '\n' : '');
  page.cleanup();
  return out.trim();
}
