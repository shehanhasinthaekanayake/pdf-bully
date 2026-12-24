// Reads words from pictures of pages with Tesseract, inside the browser.
import { script, drawPage } from './view.js';
import { UserError } from './errors.js';
import { toBlob, bytesOf } from './dom.js';

export const LANGUAGES = [['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['por', 'Portuguese'], ['hin', 'Hindi'], ['sin', 'Sinhala'], ['tam', 'Tamil']];

// Runs inside the worker, after the Tesseract code.
function inside() {
  let api, core;
  self.onmessage = async ({ data }) => {
    try {
      if (data.lang) {
        core = await self.TesseractCore({ TesseractProgress() {}, print() {}, printErr() {} });
        core.FS.writeFile(`${data.lang}.traineddata`, data.file);
        api = new core.TessBaseAPI();
        if (api.Init(null, data.lang, 1) === -1) throw new Error('language did not load');
        api.SetVariable('tessedit_pageseg_mode', '3');
        self.postMessage({ ok: true });
        return;
      }
      if (data.mode) { api.SetVariable('tessedit_pageseg_mode', data.mode); api.SetVariable('tessedit_char_whitelist', data.only ?? ''); }
      core.FS.writeFile('/input', data.image);
      if (api.SetImageFile(1, 0) === 1) throw new Error('picture did not load');
      api.Recognize(null);
      self.postMessage({ text: api.GetUTF8Text(), tsv: api.GetTSVText(0) });
    } catch (e) { self.postMessage({ error: String(e?.message ?? e) }); }
  };
}

/**
 * Paints out the long straight lines on a page, such as the borders of a table. The text reader takes cells with lines around them
 * for pictures and gives nonsense. In Hindi a line runs along the top of every word, so only much longer ones count. Where a letter touches a line, that part of the line stays. dpi: dots per inch of the canvas.
 */
export function clearLines(canvas, dpi, lang) {
  const { width: w, height: h } = canvas, g = canvas.getContext('2d'), image = g.getImageData(0, 0, w, h), px = image.data;
  const ink = new Uint8Array(w * h), gone = new Uint8Array(w * h), long = Math.round(dpi * (lang === 'hin' ? 2.5 : 0.6)), thick = Math.max(4, Math.round(dpi * 0.035));
  for (let i = 0, o = 0; i < ink.length; i++, o += 4) if (px[o] * 0.3 + px[o + 1] * 0.59 + px[o + 2] * 0.11 < 190) ink[i] = 1;
  // One pass looks along the rows, the other along the columns. step: to the next dot along the line. side: to the dot next to it.
  const pass = (lines, length, step, side) => {
    for (let l = 1; l < lines - 1; l++) {
      for (let k = 0, from = -1; k <= length; k++) {
        const i = l * side + k * step;
        // Looking one dot to each side as well keeps a slightly crooked line in one piece.
        if (k < length && (ink[i] || ink[i - side] || ink[i + side])) { if (from < 0) from = k; continue; }
        if (from >= 0 && k - from >= long) {
          for (let c = from; c < k; c++) {
            let a = l, b = l;
            const at = c * step;
            while (a > 0 && l - a <= thick && ink[(a - 1) * side + at]) a--;
            while (b < lines - 1 && b - l <= thick && ink[(b + 1) * side + at]) b++;
            if (b - a < thick) for (let q = a; q <= b; q++) gone[q * side + at] = 1;
          }
        }
        from = -1;
      }
    }
  };
  pass(h, w, 1, w);
  pass(w, h, w, 1);
  // Where two lines cross, a dot is left. It goes too, or it is read as a 1 or a full stop.
  for (let i = w; i < gone.length - w; i++) {
    if (gone[i] !== 1) continue;
    for (const start of [i - 1, i + 1, i - w, i + w]) {
      if (!ink[start] || gone[start]) continue;
      const dot = [start], limit = thick * thick * 2;
      gone[start] = 2;
      for (let k = 0; k < dot.length && dot.length <= limit; k++) for (const j of [dot[k] - 1, dot[k] + 1, dot[k] - w, dot[k] + w]) if (ink[j] && !gone[j]) { gone[j] = 2; dot.push(j); }
      for (const j of dot) gone[j] = dot.length <= limit ? 3 : 0;
    }
  }
  // The colour of the paper, for each small square of the page, because a scan is seldom white or evenly lit.
  const size = 64, across = Math.ceil(w / size), paper = new Float64Array(across * Math.ceil(h / size) * 4);
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = y * w + x;
      if (ink[i]) continue;
      const t = ((y / size | 0) * across + (x / size | 0)) * 4;
      paper[t] += px[i * 4]; paper[t + 1] += px[i * 4 + 1]; paper[t + 2] += px[i * 4 + 2]; paper[t + 3]++;
    }
  }
  let any = false;
  // The soft edge of a line goes with it.
  for (let i = 0; i < gone.length; i++) {
    if (!gone[i]) continue;
    any = true;
    for (const j of [i, i - 1, i + 1, i - 2, i + 2, i - w, i + w, i - 2 * w, i + 2 * w]) {
      if (j < 0 || j >= gone.length || (ink[j] && !gone[j])) continue;
      const t = (((j / w | 0) / size | 0) * across + ((j % w) / size | 0)) * 4, n = paper[t + 3];
      for (let c = 0; c < 3; c++) px[j * 4 + c] = n ? paper[t + c] / n : 255;
    }
  }
  if (any) g.putImageData(image, 0, 0);
  return canvas;
}

async function unpack(text) {
  const gz = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Starts the text reader. Close it when done. */
export async function openReader(lang, say = () => {}) {
  say('Getting ready');
  await Promise.all([script('ocr-core.js'), script(`ocr-${lang}.js`)]);
  const file = await unpack(window.pdfToolsData[`${lang}.gz`]);
  const url = URL.createObjectURL(new Blob([window.pdfToolsOcr, `;(${inside})();`], { type: 'text/javascript' }));
  const worker = new Worker(url);
  const ask = (message, move) => new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
    worker.onerror = (e) => reject(new Error(e.message || 'text reader stopped'));
    worker.postMessage(message, move);
  });
  const close = () => { worker.terminate(); URL.revokeObjectURL(url); };
  try { await ask({ lang, file }); } catch (e) { close(); throw e; }
  return {
    close, ask,
    /** The words on one page, with how sure the reader is of each (0 to 100). turn: extra clockwise degrees. */
    async page(view, n, turn = 0) {
      const page = await view.getPage(n), base = page.getViewport({ scale: 1, rotation: (page.rotate + turn) % 360 });
      const canvas = await drawPage(view, n, { scale: Math.min(200 / 72, 4200 / Math.max(base.width, base.height)), turn, background: true });
      const k = canvas.width / base.width;
      const image = await bytesOf(await toBlob(clearLines(canvas, k * 72, lang), 'image/png'));
      canvas.width = canvas.height = 0;
      const { tsv } = await ask({ image, mode: '3' }, [image.buffer]);
      return tsv.split('\n').map((l) => l.split('\t')).filter((c) => c[0] === '5' && c[11]?.trim() && Number(c[10]) > 20)
        .map((c) => ({ text: c[11].trim(), x: c[6] / k, y: c[7] / k, w: c[8] / k, h: c[9] / k, sure: Number(c[10]) }));
    },
    /** One short line of text, cut out as its own picture. only: the letters it may contain. */
    async line(canvas, only) {
      const image = await bytesOf(await toBlob(canvas, 'image/png'));
      return (await ask({ image, mode: '7', only }, [image.buffer])).text.trim();
    },
  };
}

/** Calls onPage(number, { text, words }) for each page. Word boxes are in points from the top left. */
export async function readScan(view, lang, say, onPage) {
  let reader;
  try {
    reader = await openReader(lang, say);
    for (let n = 1; n <= view.numPages; n++) {
      say(`Reading page ${n} of ${view.numPages}`);
      const base = (await view.getPage(n)).getViewport({ scale: 1 });
      // About 300 dots per inch, which the text reader is trained for.
      const canvas = await drawPage(view, n, { scale: Math.min(300 / 72, 4200 / Math.max(base.width, base.height)), background: true });
      const k = canvas.width / base.width;
      const image = await bytesOf(await toBlob(clearLines(canvas, k * 72, lang), 'image/png'));
      canvas.width = canvas.height = 0;
      let { text, tsv } = await reader.ask({ image }, [image.buffer]);
      // The Sinhala and Tamil readers put an unseen sign after many letters. The words look right with it, but a search does not find them.
      if (lang === 'sin' || lang === 'tam') [text, tsv] = [text, tsv].map((t) => t.replaceAll('\u200c', ''));
      const words = tsv.split('\n').map((l) => l.split('\t')).filter((c) => c[0] === '5' && c[11]?.trim() && Number(c[10]) > 20)
        .map((c) => ({ text: c[11].trim(), x: c[6] / k, y: c[7] / k, w: c[8] / k, h: c[9] / k, line: c.slice(1, 5).join('.') }));
      await onPage(n, { text: text.trim(), words });
    }
  } catch (e) {
    if (e.friendly) throw e;
    console.error(e);
    throw new UserError('Reading stopped, probably because the scan is too big. Try fewer pages.');
  } finally {
    reader?.close();
  }
}
