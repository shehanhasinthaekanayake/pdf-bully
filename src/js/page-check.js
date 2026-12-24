// Goes through a PDF and collects what page-order.js needs: the words, a small picture, and which way up each page is.
import { drawPage } from './view.js';
import { wordsOn } from './compare.js';
import { openReader } from './ocr.js';
import { candidates, numbers, gaps, repeats } from './page-order.js';

const { Util } = globalThis.pdfToolsPdfjs; // set by view.js

/** Turns a word's box together with its page. */
const turned = (w, turn, { width, height }) => (turn === 180 ? { ...w, x: width - w.x - w.w, y: height - w.y - w.h } : turn === 90 ? { ...w, x: height - w.y - w.h, y: w.x, w: w.h, h: w.w } : turn === 270 ? { ...w, x: w.y, y: width - w.x - w.w, w: w.h, h: w.w } : w);
const sizeOf = (page, turn) => (turn % 180 ? { width: page.height, height: page.width } : page);

/** How far a page has to be turned so that most of its text can be read. */
async function textTurn(view, n) {
  const page = await view.getPage(n), port = page.getViewport({ scale: 1 });
  const letters = { 0: 0, 90: 0, 180: 0, 270: 0 };
  let all = 0;
  for (const it of (await page.getTextContent()).items) {
    const c = it.str?.replace(/\s/g, '').length;
    if (!c) continue;
    const [a, b] = Util.transform(port.transform, it.transform);
    letters[(((Math.round((Math.atan2(b, a) * 2) / Math.PI) * 90) % 360) + 360) % 360] += c;
    all += c;
  }
  const [way, most] = Object.entries(letters).sort((a, b) => b[1] - a[1])[0];
  return all > 20 && most > all * 0.8 ? (360 - Number(way)) % 360 : 0;
}

function lookOf(canvas) {
  const small = document.createElement('canvas');
  small.width = 48; small.height = 64;
  const g = small.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, 48, 64);
  const d = g.getImageData(0, 0, 48, 64).data;
  return Array.from({ length: 48 * 64 }, (_, i) => (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3);
}

/** Nothing but paper: looks at small squares inside the edges, where scanners leave shadows. */
function isBlank(canvas) {
  const { width, height } = canvas, x0 = Math.round(width * 0.05), y0 = Math.round(height * 0.04), w = width - 2 * x0, h = height - 2 * y0;
  const d = canvas.getContext('2d').getImageData(x0, y0, w, h).data, side = 4, light = [];
  for (let y = 0; y + side <= h; y += side) for (let x = 0; x + side <= w; x += side) {
    let s = 0;
    for (let v = y; v < y + side; v++) for (let u = x; u < x + side; u++) { const i = (v * w + u) * 4; s += d[i] + d[i + 1] + d[i + 2]; }
    light.push(s / (3 * side * side));
  }
  const paper = [...light].sort((a, b) => a - b)[light.length >> 1];
  return light.filter((v) => Math.abs(v - paper) > 28).length < light.length * 0.0004;
}

const weight = (words) => words.reduce((n, w) => n + (w.sure > 60 && w.text.length > 1 ? w.text.length : 0), 0);

/** Finds short pieces of text that stand alone near the top and bottom, and reads each one by itself. */
async function edgeNumbers(reader, view, n, turn) {
  const canvas = await drawPage(view, n, { scale: 300 / 72, turn, background: true }), k = 300 / 72, g = canvas.getContext('2d');
  const { width, height } = canvas, tall = Math.round(height * 0.12), side = Math.round(width * 0.04), out = [];
  for (const top of [height - tall, 0]) {
    const d = g.getImageData(0, top, width, tall).data, rows = [];
    const dark = (x, y) => { const i = (y * width + x) * 4; return d[i] + d[i + 1] + d[i + 2] < 420; };
    for (let y = 0; y < tall; y++) {
      let ink = false;
      for (let x = side; x < width - side && !ink; x++) ink = dark(x, y);
      const last = rows.at(-1);
      if (ink) { if (last && y - last[1] < 6) last[1] = y; else rows.push([y, y]); }
    }
    for (const [y1, y2] of rows) {
      const h = y2 - y1 + 1;
      if (h < 12 || h > 130) continue;
      const parts = [];
      for (let x = side; x < width - side; x++) {
        let ink = false;
        for (let y = y1; y <= y2 && !ink; y++) ink = dark(x, y);
        const last = parts.at(-1);
        if (ink) { if (last && x - last[1] < h * 0.9) last[1] = x; else parts.push([x, x]); }
      }
      if (parts.length > 6) continue;
      for (const [x1, x2] of parts) {
        const w = x2 - x1 + 1;
        if (w > h * 12) continue;
        const read = async (zoom, only) => {
          const cut = document.createElement('canvas'), c = cut.getContext('2d');
          cut.width = Math.round(w * zoom) + 80; cut.height = Math.round(h * zoom) + 50;
          c.fillStyle = '#fff'; c.fillRect(0, 0, cut.width, cut.height);
          c.imageSmoothingQuality = 'high';
          c.drawImage(canvas, x1 - 4, top + y1 - 4, w + 8, h + 8, 40 - 4 * zoom, 25 - 4 * zoom, (w + 8) * zoom, (h + 8) * zoom);
          return (await reader.line(cut, only)).split(/\s+/).filter(Boolean);
        };
        const put = (words) => words.forEach((text, i) => out.push({ text, x: (x1 + (w * i) / words.length) / k, y: (top + y1) / k, w: w / words.length / k, h: h / k, sure: 50 }));
        const words = await read(1);
        if (w > h * 2) { if (words.some((t) => /\d/.test(t))) put(words); continue; }
        // A lone digit is easy to misread, so it is read at several sizes. Later the reading that fits the pages around it wins.
        const seen = new Set([words.join('').replace(/^\D+|\D+$/g, '')]);
        for (const zoom of [1, 0.7, 1.4, 0.55]) seen.add((await read(zoom, '0123456789')).join(''));
        for (const t of seen) if (/^\d{1,4}$/.test(t)) put([t]);
      }
    }
  }
  canvas.width = canvas.height = 0;
  return out;
}

async function readTurned(reader, view, n, page) {
  const at = (turn) => reader.page(view, n, turn);
  let best = { turn: 0, words: await at(0) };
  const first = weight(best.words);
  const letters = best.words.reduce((s, w) => s + w.text.length, 0);
  if (first < 40 || first < letters * 0.6) {
    for (const turn of [180, 90, 270]) {
      const words = await at(turn);
      if (weight(words) > weight(best.words)) best = { turn, words };
    }
    if (best.turn && (weight(best.words) < 12 || weight(best.words) < first * 2)) best = { turn: 0, words: await at(0) };
  }
  // A lone number is easy to miss, so the top and bottom edges are read again when no number was found.
  if (!candidates({ ...sizeOf(page, best.turn), words: best.words }).length) {
    best.words.push(...await edgeNumbers(reader, view, n, best.turn));
  }
  return best;
}

export async function checkPages(view, lang, say) {
  const pages = [];
  let reader = null;
  try {
    for (let n = 1; n <= view.numPages; n++) {
      say(`Checking page ${n} of ${view.numPages}`);
      const { width, height } = (await view.getPage(n)).getViewport({ scale: 1 });
      const canvas = await drawPage(view, n, { width: 500, background: true });
      const page = { width, height, look: lookOf(canvas), blank: isBlank(canvas), scan: false, turn: 0, words: [] };
      canvas.width = canvas.height = 0;
      const words = (await wordsOn(view, n)).map((w) => ({ text: w.text, ...w.boxes[0] }));
      if (words.length) {
        page.turn = await textTurn(view, n);
        page.words = words.map((w) => turned(w, page.turn, page));
      } else if (!page.blank) {
        reader ??= await openReader(lang, say);
        say(`Checking page ${n} of ${view.numPages}`);
        page.scan = true;
        Object.assign(page, await readTurned(reader, view, n, page));
      }
      pages.push(page);
    }
  } finally { reader?.close(); }
  const found = numbers(pages.map((p) => ({ ...sizeOf(p, p.turn), words: p.words })));
  const list = gaps(found);
  for (const [a, b] of repeats(pages, found)) list.push({ text: `Page ${b + 1} of the file looks like a repeat of page ${a + 1}.`, pages: [a, b] });
  const seen = new Map();
  found.forEach((f, i) => { if (f) seen.set(f.value, [...(seen.get(f.value) ?? []), i]); });
  for (const [value, at] of seen) if (at.length > 1 && !list.some((p) => /repeat/.test(p.text) && at.includes(p.pages[1]))) list.push({ text: `Page number ${value} is used ${at.length === 2 ? 'twice' : `${at.length} times`}, on different pages.`, pages: at });
  pages.forEach((p, i) => {
    if (p.turn === 180) list.push({ text: `Page ${i + 1} of the file is upside down.`, pages: [i] });
    else if (p.turn) list.push({ text: `Page ${i + 1} of the file is on its side.`, pages: [i] });
    if (p.blank && !p.words.length) list.push({ text: `Page ${i + 1} of the file is empty.`, pages: [i] });
  });
  return { list: list.sort((a, b) => a.pages.at(-1) - b.pages.at(-1)), numbered: found.filter(Boolean).length, turns: pages.map((p) => p.turn) };
}
