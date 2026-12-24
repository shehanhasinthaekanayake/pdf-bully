// Compares the words of two PDFs, and how the pages look where the words are the same.
import { drawPage } from './view.js';
import { diff } from './diff.js';
import { sideBySide } from './sheets.js';
import { UserError } from './errors.js';

const ruler = document.createElement('canvas').getContext('2d');
ruler.font = '100px Arial, Helvetica, sans-serif';

/** Every word on a page, with the boxes it covers, in points from the top left. */
export async function wordsOn(view, number) {
  const page = await view.getPage(number);
  const port = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  const words = [];
  let word = null;
  for (const it of items) {
    if (it.str === undefined) continue;
    const [a, b, , , e, f] = it.transform;
    const long = Math.hypot(a, b) || 1, ux = a / long, uy = b / long, tall = it.height || long;
    const total = ruler.measureText(it.str).width || 1;
    for (const m of it.str.matchAll(/\s+|\S+/g)) {
      if (!m[0].trim()) { word = null; continue; }
      const from = (ruler.measureText(it.str.slice(0, m.index)).width / total) * it.width, to = (ruler.measureText(it.str.slice(0, m.index + m[0].length)).width / total) * it.width;
      const xs = [], ys = [];
      for (const [s, up] of [[from, -0.22], [to, -0.22], [from, 0.85], [to, 0.85]]) {
        const [x, y] = port.convertToViewportPoint(e + ux * s - uy * tall * up, f + uy * s + ux * tall * up);
        xs.push(x); ys.push(y);
      }
      const x = Math.min(...xs), y = Math.min(...ys);
      if (!word) words.push(word = { text: '', page: number, boxes: [] });
      word.text += m[0];
      word.boxes.push({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y });
    }
    if (it.hasEOL) word = null;
  }
  page.cleanup();
  return words;
}

async function looksDifferent(a, b, n) {
  const [p, q] = [await drawPage(a, n, { width: 500, background: true }), await drawPage(b, n, { width: 500, background: true })];
  let off = p.width !== q.width || p.height !== q.height;
  if (!off) {
    const [x, y] = [p, q].map((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
    let count = 0;
    for (let i = 0; i < x.length && count < 25; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 120) count++;
    off = count >= 25;
  }
  p.width = p.height = q.width = q.height = 0;
  return off;
}

const list = (pages) => { const few = pages.slice(0, 12); return `page${pages.length === 1 ? '' : 's'} ${few.join(', ').replace(/, ([^,]*)$/, ' and $1')}${pages.length > few.length ? ` and ${pages.length - few.length} more` : ''}`; };
const many = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

/** one and two: { file, bytes, view, count }. bytes is null when there is nothing to show. */
export async function compare(one, two, say) {
  const all = [];
  for (const doc of [one, two]) {
    const words = [];
    for (let n = 1; n <= doc.count; n++) { say(`Reading page ${n} of ${doc.count}`); for (const w of await wordsOn(doc.view, n)) words.push(w); }
    if (!words.length) throw new UserError(`No words found in "${doc.file.name}". It is probably a scan, so use Make scan searchable on it first.`);
    all.push(words);
  }
  const { removed, added } = diff(all[0].map((w) => w.text), all[1].map((w) => w.text));
  const marks = { old: new Map(), new: new Map() };
  for (const [side, words, set] of [['old', all[0], removed], ['new', all[1], added]]) {
    for (const i of set) { const w = words[i]; marks[side].set(w.page, [...(marks[side].get(w.page) ?? []), ...w.boxes]); }
  }
  const pages = new Set([...marks.old.keys(), ...marks.new.keys()]);
  const look = [];
  if (one.count === two.count) {
    for (let n = 1; n <= one.count; n++) {
      if (pages.has(n)) continue;
      say(`Comparing page ${n} of ${one.count}`);
      if (await looksDifferent(one.view, two.view, n)) look.push(n);
    }
  }
  const show = [...pages, ...look].sort((a, b) => a - b);
  const notes = [];
  if (removed.size || added.size) notes.push(`${many(removed.size, 'word')} removed and ${many(added.size, 'word')} added.`);
  if (look.length) notes.push(`The words are the same but the look is different on ${list(look)}.`);
  if (one.count !== two.count) notes.push(`The first PDF has ${many(one.count, 'page')} and the second has ${many(two.count, 'page')}.`);
  if (!show.length) return { bytes: null, note: notes.join(' '), pages: show };
  say('Marking the changes');
  return { bytes: await sideBySide(one.bytes, two.bytes, show, marks), note: notes.join(' '), pages: show };
}
