// Looks for things in a PDF that the sender may not know about. Nothing in here changes the file.
import { drawPage, openView } from './view.js';
import { open, save } from './ops.js';

const ruler = document.createElement('canvas').getContext('2d');
ruler.font = '100px Arial, Helvetica, sans-serif';

/** Words on a page with the box they cover on the drawn picture. Slanted text is left out. */
async function wordsOn(page, scale) {
  const port = page.getViewport({ scale });
  const { items } = await page.getTextContent();
  const words = [];
  for (const it of items) {
    if (!it.str?.trim()) continue;
    const [a, b, , , e, f] = it.transform;
    const long = Math.hypot(a, b) || 1, ux = a / long, uy = b / long, tall = it.height || long;
    if (Math.min(Math.abs(ux), Math.abs(uy)) > 0.02) continue;
    const wide = (t) => ruler.measureText(t).width, total = wide(it.str) || 1;
    for (const m of it.str.matchAll(/\S+/g)) {
      if (!/[\p{L}\p{N}]/u.test(m[0])) continue;
      const from = (wide(it.str.slice(0, m.index)) / total) * it.width, to = from + (wide(m[0]) / total) * it.width, in_ = (to - from) * 0.12;
      const [x1, y1, x2, y2] = [...port.convertToViewportPoint(e + ux * (from + in_) - uy * tall * 0.05, f + uy * (from + in_) + ux * tall * 0.05),
        ...port.convertToViewportPoint(e + ux * (to - in_) - uy * tall * 0.6, f + uy * (to - in_) + ux * tall * 0.6)];
      words.push({ text: m[0], x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x1 - x2), h: Math.abs(y1 - y2) });
    }
  }
  return words;
}

/** True when the box holds one flat colour, so nobody can see letters there. */
function flat({ data, width, height }, box) {
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y)), x1 = Math.min(width, Math.ceil(box.x + box.w)), y1 = Math.min(height, Math.ceil(box.y + box.h));
  const low = [255, 255, 255], high = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0, i = (y * width + x) * 4; c < 3; c++) { const v = data[i + c]; if (v < low[c]) low[c] = v; if (v > high[c]) high[c] = v; }
  return Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) < 10;
}

/** Words that were cropped away but are still in the file. pdf.js skips those, so this looks at a copy with very large pages. */
async function wordsOutside({ view, bytes, count }) {
  const found = [];
  let wide;
  try {
    const doc = await open(bytes);
    for (const p of doc.getPages()) { const b = p.getMediaBox(), box = [b.x - 5000, b.y - 5000, b.width + 10000, b.height + 10000]; p.setMediaBox(...box); p.setCropBox(...box); }
    wide = await openView(await save(doc));
  } catch { return found; } // protected against changes, so its pages cannot be opened up
  try {
    for (let n = 1; n <= count; n++) {
      const [x0, y0, x1, y1] = (await view.getPage(n)).view, words = [];
      for (const it of (await (await wide.getPage(n)).getTextContent()).items) {
        if (!/[\p{L}\p{N}]/u.test(it.str ?? '')) continue;
        const [a, b, , , e, f] = it.transform, long = Math.hypot(a, b) || 1, tall = it.height || long;
        const x = e + (a / long) * (it.width / 2) - (b / long) * tall * 0.3, y = f + (b / long) * (it.width / 2) + (a / long) * tall * 0.3;
        if (x < x0 || x > x1 || y < y0 || y > y1) words.push(...it.str.trim().split(/\s+/));
      }
      if (words.length) found.push({ page: n, words });
    }
  } finally { await wide.loadingTask.destroy(); }
  return found;
}

/** Whether a JPEG's notes say where the photo was taken. Looks through the whole file for them. */
export function photoPlaces(b) {
  let found = 0;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = b.indexOf(0x45); i >= 0 && i < b.length - 20; i = b.indexOf(0x45, i + 1)) {
    if (b[i + 1] !== 0x78 || b[i + 2] !== 0x69 || b[i + 3] !== 0x66 || b[i + 4] || b[i + 5]) continue; // "Exif", then two zeros
    const t = i + 6, le = b[t] === 0x49;
    try {
      if (v.getUint16(t + 2, le) !== 42) continue;
      const entries = (dir) => Array.from({ length: Math.min(200, v.getUint16(dir, le)) }, (_, k) => dir + 2 + k * 12);
      const gps = entries(t + v.getUint32(t + 4, le)).find((e) => v.getUint16(e, le) === 0x8825);
      // 2 and 4 are the latitude and longitude. Some phones leave an empty list, which gives nothing away.
      if (gps && entries(t + v.getUint32(gps + 8, le)).some((e) => v.getUint16(e, le) === 2 && v.getUint32(t + v.getUint32(e + 8, le) + 4, le))) found++;
    } catch { /* damaged notes: nothing to read */ }
  }
  return found;
}

const NOTES = new Set(['Text', 'FreeText', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'Caret', 'Ink', 'Stamp']);

/** Returns { covered, outside, notes, blank, filled, files, details, places }. */
export async function inspect({ view, bytes, count }, say) {
  const out = { covered: [], outside: await wordsOutside({ view, bytes, count }), notes: [], blank: [], filled: [], files: [], details: [], places: photoPlaces(bytes) };
  for (let n = 1; n <= count; n++) {
    say(`Checking page ${n} of ${count}`);
    const page = await view.getPage(n);
    const base = page.getViewport({ scale: 1 }), scale = Math.min(2.5, 3000 / Math.max(base.width, base.height));
    const words = await wordsOn(page, scale), marks = await page.getAnnotations();
    const canvas = await drawPage(view, n, { scale, background: true });
    const picture = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    canvas.width = canvas.height = 0;
    const covered = [];
    for (const w of words) {
      const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
      const inside = cx >= 0 && cy >= 0 && cx <= picture.width && cy <= picture.height;
      if (inside && w.h >= 2 && w.w >= 1 && flat(picture, w)) covered.push(w.text);
    }
    if (covered.length) out.covered.push({ page: n, words: covered });
    if (!words.length && flat(picture, { x: picture.width * 0.02, y: picture.height * 0.02, w: picture.width * 0.96, h: picture.height * 0.96 })) out.blank.push(n);
    for (const m of marks) {
      if (NOTES.has(m.subtype)) out.notes.push({ page: n, who: m.titleObj?.str?.trim() ?? '', text: m.contentsObj?.str?.trim() ?? '' });
      else if (m.subtype === 'Widget' && !m.readOnly && m.fieldType !== 'Sig' && !m.pushButton && String(m.fieldValue ?? '').trim() && String(m.fieldValue) !== 'Off') out.filled.push(n);
    }
  }
  const { info } = await view.getMetadata();
  for (const [key, label] of [['Title', 'Title'], ['Author', 'Author'], ['Subject', 'Subject'], ['Keywords', 'Keywords']]) if (String(info[key] ?? '').trim()) out.details.push([label, String(info[key]).trim()]);
  const day = /^D:(\d{4})(\d\d)(\d\d)/.exec(info.CreationDate ?? '');
  out.made = [info.Creator, info.Producer].map((s) => String(s ?? '').trim()).find(Boolean) ?? '';
  out.day = day ? new Date(+day[1], day[2] - 1, +day[3]).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const files = await view.getAttachments();
  out.files = files ? [...(files.values?.() ?? Object.values(files))].map((f) => f.filename ?? 'a file') : [];
  return out;
}

const listed = (a, most = 10) => { const u = [...new Set(a)]; return u.slice(0, most).join(', ').replace(/, ([^,]*)$/, u.length > most ? ', $1' : ' and $1') + (u.length > most ? ` and ${u.length - most} more` : ''); };
const pages = (a) => { const u = [...new Set(a)]; return `${u.length === 1 ? 'Page' : 'Pages'} ${listed(u)}`; };
const cut = (s, n = 90) => (s.length > n ? `${s.slice(0, n)}…` : s);
const quote = (found) => `“${cut(found.flatMap((p) => p.words).slice(0, 14).join(' '), 120)}”`;

/** Turns the findings into lines for the screen: { bad, title, text, link: [address, name] }. bad: 2 fix it, 1 have a look, 0 fine. */
export function report(r) {
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const line = (bad, title, text = '', link = null) => ({ bad, title, text, link });
  const count = (list) => list.reduce((n, p) => n + p.words.length, 0);
  return [
    r.covered.length ? line(2, `${plural(count(r.covered), 'word')} can still be copied, although nobody can see ${count(r.covered) === 1 ? 'it' : 'them'}`,
      `${pages(r.covered.map((p) => p.page))}. Hidden there: ${quote(r.covered)}. ${count(r.covered) === 1 ? 'It is' : 'They are'} under a box or picture, or in the same colour as the page.`, ['/redact-pdf', 'Black it out for good']) : line(0, 'No hidden words found under boxes'),
    r.outside.length ? line(2, `${plural(count(r.outside), 'word')} outside the edge of the page`, `${pages(r.outside.map((p) => p.page))}. For example: ${quote(r.outside)}. Cropping hides the edges but does not remove them. If you black out any spot on that page with Redact PDF, the page is saved again without them.`, ['/redact-pdf', 'Redact PDF']) : line(0, 'No words outside the edge of the page'),
    r.details.length ? line(1, 'The file carries details about you or your work', `${r.details.map(([k, v]) => `${k}: ${cut(v)}`).join('. ')}.`, ['/edit-pdf-details', 'Change or clear them']) : line(0, 'No title, author or keywords stored'),
    r.notes.length ? line(1, `${plural(r.notes.length, 'comment or mark', 'comments or marks')} on the pages`, [`${pages(r.notes.map((n) => n.page))}.`, r.notes.some((n) => n.who) && `Made by ${listed(r.notes.map((n) => n.who).filter(Boolean), 4)}.`, r.notes.some((n) => n.text) && `One says: “${cut(r.notes.find((n) => n.text).text)}”.`, 'If they are not meant for the other person, delete them in the program where they were made.'].filter(Boolean).join(' ')) : line(0, 'No comments'),
    r.files.length ? line(1, `${plural(r.files.length, 'file')} attached inside the PDF`, `${listed(r.files, 5)}. Whoever gets the PDF can open ${r.files.length === 1 ? 'it' : 'them'}.`) : line(0, 'No files attached inside'),
    r.places ? line(1, `${plural(r.places, 'photo')} may show where ${r.places === 1 ? 'it was' : 'they were'} taken`, 'Phones store the place inside the photo. To drop it, save the pages as pictures and make a new PDF from those.', ['/pdf-to-jpg', 'Save the pages as pictures']) : line(0, 'No photo locations found'),
    r.filled.length ? line(1, 'Form answers can still be changed', `${pages(r.filled)}. Anyone who gets the file can type something else.`, ['/flatten-pdf', 'Lock the answers']) : null,
    r.blank.length ? line(1, `${plural(r.blank.length, 'empty page')}`, `${pages(r.blank)}.`, ['/delete-pdf-pages', 'Delete pages']) : line(0, 'No empty pages'),
  ].filter(Boolean).sort((a, b) => b.bad - a.bad);
}
