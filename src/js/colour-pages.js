// Finds which pages have colour on them, and works out what printing them costs.
import { drawPage } from './view.js';

const { OPS, Util } = globalThis.pdfToolsPdfjs; // set by view.js
const IMAGES = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject]);

/** True when one picture covers nearly the whole page, as in a scan. */
async function isScan(page) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const { width, height } = page.getViewport({ scale: 1, rotation: 0 });
  let m = [1, 0, 0, 1, 0, 0];
  const saved = [];
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i], args = argsArray[i];
    if (op === OPS.save) saved.push(m);
    else if (op === OPS.restore) m = saved.pop() ?? m;
    else if (op === OPS.transform) m = Util.transform(m, args);
    else if (op === OPS.paintFormXObjectBegin) { saved.push(m); if (args[0]) m = Util.transform(m, args[0]); }
    else if (op === OPS.paintFormXObjectEnd) m = saved.pop() ?? m;
    else if (IMAGES.has(op) && Math.abs(m[0] * m[3] - m[1] * m[2]) > width * height * 0.8) return true;
  }
  return false;
}

/** How much of a picture is coloured, from 0 to 1. It looks at small squares, so a stray dot does not count. */
export function share(d, width, height, scan = false, side = 6) {
  const squares = [];
  for (let y = 0; y + side <= height; y += side) {
    for (let x = 0; x + side <= width; x += side) {
      let r = 0, g = 0, b = 0;
      for (let v = y; v < y + side; v++) for (let i = (v * width + x) * 4, end = i + side * 4; i < end; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = side * side;
      squares.push([r / n, g / n, b / n]);
    }
  }
  if (!squares.length) return 0;
  let tint = [1, 1, 1], limit = 14;
  if (scan) {
    // Old paper is yellow and scanners add a tint. That is not printed colour, so the paper counts as white.
    const light = squares.filter((s) => Math.min(...s) > 150);
    limit = 28;
    if (light.length > squares.length * 0.3) {
      const mid = [0, 1, 2].map((c) => light.map((s) => s[c]).sort((p, q) => p - q)[light.length >> 1]);
      const top = Math.max(...mid);
      if (top - Math.min(...mid) < 60) tint = mid.map((v) => top / v);
    }
  }
  let count = 0;
  for (const s of squares) {
    const c = s.map((v, i) => v * tint[i]);
    if (Math.max(...c) - Math.min(...c) > limit) count++;
  }
  return count / squares.length;
}

export async function colourOf(view, n) {
  const scan = await isScan(await view.getPage(n));
  const canvas = await drawPage(view, n, { width: 600, background: true, even: true });
  const { width, height } = canvas;
  const s = share(canvas.getContext('2d').getImageData(0, 0, width, height).data, width, height, scan);
  canvas.width = canvas.height = 0;
  return s;
}

/** colour: true or false for each page. both: keep the two sides of a sheet together. Gives page indexes. */
export function sort(colour, both) {
  const out = { colour: [], plain: [] };
  colour.forEach((c, i) => {
    const other = i % 2 ? i - 1 : i + 1;
    (c || (both && colour[other]) ? out.colour : out.plain).push(i);
  });
  return out;
}
