// Cuts one PDF into a file for each person, bill or certificate, and names each file from the words in a box.
// No page elements in here, so it can be tested on its own.

/** The words of one page that lie inside the box, read line by line. box: parts of the page, from 0 to 1. */
export function textIn(words, box, page) {
  const inside = [];
  for (const w of words) {
    const b = w.boxes[0], last = w.boxes.at(-1);
    const x = (Math.min(b.x, last.x) + Math.max(b.x + b.w, last.x + last.w)) / 2 / page.width, y = (b.y + b.h / 2) / page.height;
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) inside.push({ text: w.text, x: b.x, y: b.y + b.h / 2, h: b.h });
  }
  const lines = [];
  for (const w of inside.sort((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && w.y - line.y < Math.max(line.h, w.h) * 0.5) line.words.push(w); else lines.push({ y: w.y, h: w.h, words: [w] });
  }
  return lines.map((l) => l.words.sort((a, b) => a.x - b.x).map((w) => w.text).join(' ')).join(' ').trim();
}

/** "Name: Kasun" on every page becomes "Kasun". */
export function withoutLabel(texts) {
  const parts = texts.map((t) => /^([^:]{1,30}):\s*(.+)$/.exec(t));
  const label = parts.find(Boolean)?.[1];
  return label && texts.every((t, i) => !t || parts[i]?.[1] === label) ? texts.map((t, i) => (t ? parts[i][2].trim() : t)) : texts;
}

const key = (t) => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** how: 'change' starts a file when the name changes, 'same' collects each name from the whole PDF, 'every' makes one file for each page. */
export function group(texts, how) {
  const out = [], byName = new Map();
  texts.forEach((text, i) => {
    const k = key(text), last = out.at(-1);
    if (how === 'every') { out.push({ name: text, pages: [i] }); return; }
    if (!k && last) { (how === 'same' ? out.find((g) => g.pages.includes(i - 1)) : last).pages.push(i); return; }
    const old = how === 'same' ? byName.get(k) : last && key(last.name) === k ? last : null;
    if (old) { old.pages.push(i); return; }
    const g = { name: text, pages: [i] };
    out.push(g);
    byName.set(k, g);
  });
  return out;
}

/** Leaves out what computers do not allow in file names. */
export function fileName(text) {
  let t = [...text.normalize('NFC').replace(/[\\/|]+/g, '-').replace(/[:*?"<>\u0000-\u001f\u007f\ufffd]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 90).join('').replace(/^[. ]+|[. ]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t)) t += '-1';
  return t;
}

/** Makes sure that no two files get the same name. */
export function unique(names) {
  const used = new Set();
  return names.map((name) => {
    let t = name, n = 2;
    while (used.has(t.toLowerCase())) t = `${name} (${n++})`;
    used.add(t.toLowerCase());
    return t;
  });
}

/** [0, 1, 2, 5] -> "1-3, 6" */
export function ranges(pages) {
  const out = [];
  for (const p of pages) {
    const last = out.at(-1);
    if (last && last[1] === p - 1) last[1] = p; else out.push([p, p]);
  }
  return out.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}-${b + 1}`)).join(', ');
}
