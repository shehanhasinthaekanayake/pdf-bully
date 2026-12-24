// Pulls letters, lines and pictures with their positions out of a PDF page.
const { OPS, Util } = globalThis.pdfToolsPdfjs; // set by view.js

const SHOW = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
const PAINT_IMAGE = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintInlineImageXObjectGroup, OPS.paintImageXObjectRepeat]);
const STROKE = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

function familyOf(name = '', generic = '') {
  const n = name.replace(/^[A-Z]{6}\+/, '');
  for (const [test, family] of [[/calibri|carlito/i, 'Calibri'], [/cambria|caladea/i, 'Cambria'], [/times|liberationserif|tinos/i, 'Times New Roman'], [/courier|mono|consol/i, 'Courier New'], [/georgia/i, 'Georgia'], [/verdana|dejavusans/i, 'Verdana'], [/tahoma/i, 'Tahoma'], [/segoe/i, 'Segoe UI'], [/arial|helvetica|liberationsans|arimo/i, 'Arial']]) if (test.test(n)) return family;
  return generic === 'serif' ? 'Times New Roman' : generic === 'monospace' ? 'Courier New' : 'Arial';
}

export async function extract(page) {
  const viewport = page.getViewport({ scale: 1 });
  const [content, list] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
  const { width, height } = viewport;
  const fonts = new Map();
  const font = (id) => {
    if (!fonts.has(id)) {
      let f = null;
      try { f = page.commonObjs.get(id); } catch { /* not loaded: use plain defaults */ }
      const name = f?.name ?? '';
      fonts.set(id, { bold: !!(f?.bold || f?.black || /bold|black|heavy|semibd/i.test(name)), italic: !!(f?.italic || /italic|oblique/i.test(name)), font: familyOf(name, content.styles[id]?.fontFamily) });
    }
    return fonts.get(id);
  };
  const runs = [];
  let slanted = 0;
  for (const item of content.items) {
    if (!item.str) continue;
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, item.transform);
    if (Math.abs(Math.atan2(b, a)) > 0.05) { slanted += item.str.trim().length; continue; }
    const size = Math.hypot(c, d);
    if (size < 1 || x > width || y < 0 || y > height + size || x + item.width < 0) continue;
    runs.push({ text: item.str.replace(/\s/g, ' '), x, y, w: item.width, size, ...font(item.fontName) });
  }

  const rules = [], drawings = [], pictures = [], dots = [];
  let m = viewport.transform;
  const stack = [];
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const box = (points) => { const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
  const rule = (p, q) => {
    if (Math.abs(p[1] - q[1]) < 1) { const y = (p[1] + q[1]) / 2; rules.push({ x1: Math.min(p[0], q[0]), x2: Math.max(p[0], q[0]), y1: y, y2: y }); }
    else if (Math.abs(p[0] - q[0]) < 1) { const x = (p[0] + q[0]) / 2; rules.push({ y1: Math.min(p[1], q[1]), y2: Math.max(p[1], q[1]), x1: x, x2: x }); }
  };
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i], args = list.argsArray[i];
    if (op === OPS.save) stack.push(m);
    else if (op === OPS.restore) m = stack.pop() ?? m;
    else if (op === OPS.transform) m = Util.transform(m, args);
    else if (op === OPS.paintFormXObjectBegin) { stack.push(m); if (args[0]) m = Util.transform(m, args[0]); }
    else if (op === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (PAINT_IMAGE.has(op)) pictures.push(box([at(0, 0), at(1, 0), at(0, 1), at(1, 1)]));
    else if (op === OPS.shadingFill) continue;
    else if (op === OPS.constructPath) {
      const [paint, [d]] = args;
      if (paint === OPS.endPath || !d?.length) continue;
      const stroked = STROKE.has(paint);
      let start = null, p = null, slants = 0, curves = 0, sub = [];
      const points = [];
      const finish = () => {
        if (!stroked && sub.length) {
          const b = box(sub);
          if (b.h < 2.6 && b.w > 4) rule([b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2]);
          else if (b.w < 2.6 && b.h > 4) rule([b.x + b.w / 2, b.y], [b.x + b.w / 2, b.y + b.h]);
        }
        sub = [];
      };
      const line = (q) => {
        if (Math.abs(p[0] - q[0]) > 1.5 && Math.abs(p[1] - q[1]) > 1.5) slants++;
        if (stroked) rule(p, q);
      };
      for (let k = 0; k < d.length;) {
        const code = d[k++];
        if (code === 4) { if (start && p) line(start); p = start; continue; }
        const n = code === 2 ? 6 : code === 3 ? 4 : 2;
        const q = at(d[k + n - 2], d[k + n - 1]);
        k += n;
        if (code === 0) { finish(); start = q; } else if (code === 1) line(q); else curves++;
        p = q;
        points.push(q);
        sub.push(q);
      }
      finish();
      const b = box(points);
      if (!stroked && curves > 1 && slants === 0 && b.w > 1.5 && b.w < 9 && Math.abs(b.w - b.h) < 0.6) dots.push(b);
      if ((slants > 2 || curves > 8) && b.w * b.h < width * height * 0.8) drawings.push(b);
    }
  }
  // Browsers draw list bullets as small circles instead of letters.
  for (const b of dots.slice(0, 500)) {
    const next = runs.find((r) => !r.drawn && r.x > b.x + b.w && r.x - b.x < r.size * 2.5 && b.y + b.h / 2 < r.y && b.y + b.h / 2 > r.y - r.size);
    if (next && !runs.some((r) => r.drawn !== true && r.x < b.x && r.x + r.w > b.x - next.size && Math.abs(r.y - next.y) < 2)) runs.push({ ...next, text: '•', x: b.x, w: b.w, drawn: true });
  }
  return { width, height, runs, rules, slanted, figures: figures(pictures, drawings, runs, width, height) };
}

const touch = (a, b, pad) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const join = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

function mergeAll(boxes, pad) {
  const out = [];
  for (let b of boxes) {
    for (let i = 0; i < out.length; i++) if (touch(out[i], b, pad)) { b = join(out.splice(i, 1)[0], b); i = -1; }
    out.push(b);
  }
  return out;
}

/** Pictures are kept as they are. Charts and other drawings are kept as one picture with their labels. */
function figures(pictures, drawings, runs, width, height) {
  const clip = (b) => { const x = Math.max(0, b.x), y = Math.max(0, b.y); return { ...b, x, y, w: Math.min(width, b.x + b.w) - x, h: Math.min(height, b.y + b.h) - y }; };
  const seen = pictures.map(clip).filter((b) => b.w > 8 && b.h > 8 && b.w * b.h < width * height * 0.85);
  const charts = drawings.length > 4000 ? [] : mergeAll(drawings, 12).filter((b) => b.w > 45 && b.h > 35).map((chart) => {
    let b = chart;
    for (const r of runs) {
      const t = { x: r.x, y: r.y - r.size * 0.8, w: r.w, h: r.size };
      if (r.w < 90 && r.size < 13 && touch(chart, t, 22) && t.y + t.h > chart.y - 6) b = join(b, t);
    }
    return clip({ x: b.x - 3, y: b.y - 3, w: b.w + 6, h: b.h + 6 });
  });
  const plain = seen.filter((p) => !charts.some((c) => touch(c, p, 0)));
  const merged = charts.map((c) => plain.concat(seen).filter((p) => touch(c, p, 0)).reduce(join, c));
  return [...mergeAll(plain, -1).map((b) => ({ ...b, text: false })), ...mergeAll(merged, 0).map((b) => ({ ...b, text: true }))];
}

/** Draws the page twice, with and without its letters, at the same scale. */
export async function pictures(page, scale) {
  const base = page.getViewport({ scale: 1 });
  const k = Math.min(scale, 5000 / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale: k });
  const draw = async (operationsFilter) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.getContext('2d', { willReadFrequently: true });
    await page.render({ canvas, viewport, background: '#ffffff', intent: 'print', operationsFilter }).promise;
    return canvas;
  };
  const full = await draw();
  const bare = await draw((i, ops) => !SHOW.has((ops ?? {}).fnArray?.[i]));
  return { full, bare, k };
}

const hex = (d, i) => [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
export const brightness = (c) => (parseInt(c.slice(0, 2), 16) * 299 + parseInt(c.slice(2, 4), 16) * 587 + parseInt(c.slice(4, 6), 16) * 114) / 1000;

/** Finds each run's colour by comparing the two pictures: the pixel that changed most is solid ink. */
export function addColours(runs, { full, bare, k }) {
  const a = full.getContext('2d'), b = bare.getContext('2d');
  for (const r of runs) {
    const x = Math.max(0, Math.floor(r.x * k)), y = Math.max(0, Math.floor((r.y - r.size * 0.8) * k));
    const w = Math.min(full.width - x, Math.ceil(Math.min(r.w, 60) * k)), h = Math.min(full.height - y, Math.ceil(r.size * k));
    r.color = '000000';
    if (r.drawn) continue;
    if (w < 1 || h < 1 || !r.text.trim()) continue;
    const p = a.getImageData(x, y, w, h).data, q = b.getImageData(x, y, w, h).data;
    let best = 60, i = -1;
    for (let n = 0; n < p.length; n += 4) {
      const diff = Math.abs(p[n] - q[n]) + Math.abs(p[n + 1] - q[n + 1]) + Math.abs(p[n + 2] - q[n + 2]);
      if (diff > best) { best = diff; i = n; }
    }
    if (i >= 0) { r.color = hex(p, i); r.behind = hex(q, i); }
  }
}

export function fillAt({ bare, k }, x, y) {
  const d = bare.getContext('2d').getImageData(Math.min(bare.width - 1, Math.max(0, Math.round(x * k))), Math.min(bare.height - 1, Math.max(0, Math.round(y * k))), 1, 1).data;
  return hex(d, 0);
}

export async function crop({ full, bare, k }, f) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(f.w * k));
  c.height = Math.max(1, Math.round(f.h * k));
  c.getContext('2d').drawImage(f.text ? full : bare, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, c.width, c.height);
  const jpg = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)), png = await new Promise((r) => c.toBlob(r, 'image/png'));
  const [type, blob] = png.size < jpg.size * 1.5 ? ['png', png] : ['jpg', jpg];
  return { type, data: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height };
}
