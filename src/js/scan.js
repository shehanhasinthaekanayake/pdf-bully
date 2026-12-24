// Measures how readable a scan is: is it straight, bright and sharp enough? And straightens crooked pages.
import { OPS, Util } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { drawPage } from './view.js';
import { toBlob, bytesOf } from './dom.js';

// From our own tests (see src/guides.mjs): one degree lost no words, two degrees lost 18 of 228. Below 150 dpi small print suffers.
export const LIMITS = { tilt: 1.5, dpi: 140, dark: 0.55, soft: 0.2 };

/** Dots per inch of the largest picture on the page, or null when the page is not a scan. */
async function sharpness(page) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const { width, height } = page.getViewport({ scale: 1 });
  let m = [1, 0, 0, 1, 0, 0], best = null;
  const stack = [];
  fnArray.forEach((op, i) => {
    const a = argsArray[i];
    if (op === OPS.save) stack.push(m);
    else if (op === OPS.restore) m = stack.pop() ?? m;
    else if (op === OPS.transform) m = Util.transform(m, a);
    else if (op === OPS.paintFormXObjectBegin) { stack.push(m); if (a[0]) m = Util.transform(m, a[0]); }
    else if (op === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if ((op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject) && (a[1] ?? a[0]?.width)) {
      const wide = Math.hypot(m[0], m[1]), tall = Math.hypot(m[2], m[3]), area = (wide * tall) / (width * height);
      if (area > 0.4 && (!best || area > best.area)) best = { area, dpi: Math.round((a[1] ?? a[0].width) / (wide / 72)) };
    }
  });
  return best?.dpi ?? null;
}

function grey(canvas) {
  const { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height), out = new Uint8Array(width * height);
  for (let i = 0, k = 0; i < data.length; i += 4) out[k++] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8;
  return { data: out, width, height };
}

/** The paper colour in each part of the page: the brightest tenth of its dots. */
function paper({ data, width, height }, cols = 8, rows = 11) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const hist = new Uint32Array(256);
    let n = 0;
    for (let y = Math.floor((r * height) / rows); y < Math.floor(((r + 1) * height) / rows); y++) for (let x = Math.floor((c * width) / cols); x < Math.floor(((c + 1) * width) / cols); x++) { hist[data[y * width + x]]++; n++; }
    let v = 255;
    for (let seen = 0; v > 0; v--) { seen += hist[v]; if (seen > n * 0.1) break; }
    out.push(v);
  }
  return { cells: out, cols, rows, at: (x, y) => out[Math.min(rows - 1, Math.floor((y * rows) / height)) * cols + Math.min(cols - 1, Math.floor((x * cols) / width))] };
}

/** Dots that are much darker than the paper around them. */
function ink(g, bright) {
  const xs = [], ys = [];
  const edgeX = g.width * 0.03, edgeY = g.height * 0.03;
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (x > edgeX && x < g.width - edgeX && y > edgeY && y < g.height - edgeY && g.data[y * g.width + x] < bright.at(x, y) * 0.7) { xs.push(x); ys.push(y); }
  const step = Math.max(1, Math.floor(xs.length / 30000));
  return { xs: xs.filter((_, i) => i % step === 0), ys: ys.filter((_, i) => i % step === 0), share: xs.length / g.data.length };
}

/** How clearly the ink falls into rows when the page is turned by some degrees. */
function rows({ xs, ys }, degrees, size) {
  const a = (degrees * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), hist = new Float64Array(size * 3);
  for (let i = 0; i < xs.length; i++) hist[Math.round(ys[i] * c - xs[i] * s) + size]++;
  let sum = 0;
  for (let i = 1; i < hist.length; i++) sum += (hist[i] - hist[i - 1]) ** 2;
  return sum;
}
function bestTurn(points, size) {
  let best = { angle: 0, score: -1 };
  const look = (from, to, by) => { for (let d = from; d <= to + 1e-9; d += by) { const score = rows(points, d, size); if (score > best.score) best = { angle: d, score }; } };
  look(-15, 15, 0.5);
  look(best.angle - 0.5, best.angle + 0.5, 0.1);
  return best;
}

/** How quickly letters go from paper to ink, from 0 (smeared) to 1 (sharp). */
function crispness(g, bright) {
  const steps = [];
  for (let y = 2; y < g.height - 2; y += 2) for (let x = 2; x < g.width - 2; x++) {
    const i = y * g.width + x, d = Math.abs(g.data[i + 1] - g.data[i - 1]) / Math.max(40, bright.at(x, y));
    if (d > 0.06) steps.push(d);
  }
  if (steps.length < 200) return 1;
  steps.sort((a, b) => a - b);
  return steps[Math.floor(steps.length * 0.95)];
}

/** Measures one page: { scan, empty, tilt, side, dpi, dark, crisp }. tilt is in degrees, clockwise. */
export async function measure(view, number) {
  const page = await view.getPage(number);
  const dpi = await sharpness(page);
  if (!dpi) return { scan: false };
  const base = page.getViewport({ scale: 1 });
  const small = grey(await drawPage(view, number, { width: base.width > base.height ? 1100 : 800, background: true }));
  const bright = paper(small), points = ink(small, bright), size = Math.max(small.width, small.height) + 2;
  if (points.xs.length < 300) return { scan: true, empty: true, dpi };
  const flat = bestTurn(points, size), up = bestTurn({ xs: points.ys, ys: points.xs }, size);
  const large = grey(await drawPage(view, number, { scale: Math.min(150, dpi) / 72, background: true }));
  const cells = [...bright.cells].sort((a, b) => a - b), top = cells[Math.floor(cells.length * 0.9)];
  return { scan: true, dpi, side: up.score > flat.score * 1.3, tilt: Math.round(flat.angle * 10) / 10, dark: cells[3] / Math.max(1, top), dim: top, crisp: crispness(large, paper(large)) };
}

/** What to tell the visitor about a page: { ok, words: [short, long] }. */
export function verdict(m) {
  if (!m.scan) return { ok: true, note: 'Not a scan. Its words can be read as they are.' };
  if (m.empty) return { ok: true, note: 'Almost empty.' };
  const wrong = [];
  if (m.side) wrong.push('It lies on its side.');
  else if (Math.abs(m.tilt) >= LIMITS.tilt) wrong.push(`Crooked by ${Math.abs(m.tilt).toFixed(1)} degrees.`);
  if (m.dark < LIMITS.dark) wrong.push('Part of it is too dark.');
  else if (m.dim < 110) wrong.push('The whole page is too dark.');
  if (m.dpi < LIMITS.dpi) wrong.push(`Not sharp enough: ${m.dpi} dpi. Use 200.`);
  else if (m.crisp < LIMITS.soft) wrong.push('It is blurry.');
  return wrong.length ? { ok: false, note: wrong.join(' ') } : { ok: true, note: `Good to read. Straight, ${m.dpi} dpi.` };
}

/** A picture of the page turned back by its tilt, for ops.replacePages. */
export async function straightened(view, number, m) {
  const page = (await view.getPage(number)).getViewport({ scale: 1 });
  const from = await drawPage(view, number, { scale: Math.max(150, Math.min(300, m.dpi)) / 72, background: true });
  const to = document.createElement('canvas');
  to.width = from.width; to.height = from.height;
  const g = to.getContext('2d');
  // The corners that open up get the colour of the paper.
  const small = document.createElement('canvas');
  small.width = small.height = 24;
  small.getContext('2d').drawImage(from, 0, 0, 24, 24);
  const d = small.getContext('2d').getImageData(0, 0, 24, 24).data, dots = Array.from({ length: 576 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  g.fillStyle = `rgb(${dots[460].join()})`;
  g.fillRect(0, 0, to.width, to.height);
  g.translate(to.width / 2, to.height / 2);
  g.rotate((-m.tilt * Math.PI) / 180);
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, -from.width / 2, -from.height / 2);
  return { jpg: await bytesOf(await toBlob(to, 'image/jpeg', 0.9)), width: page.width, height: page.height };
}
