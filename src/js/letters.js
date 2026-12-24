// The letters page: fill in the boxes, see the letter, save it as a PDF.
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { LANGUAGES, fields, letters, greeting, closing } from '../letters.mjs';
import { h, field, toBlob, bytesOf } from './dom.js';

const app = document.getElementById('letters');
const W = 595.28, H = 841.89, EDGE = 64, SIZE = 11.5, LINE = 17.5, GAP = 9;
const FACE = '"Nirmala UI", "Noto Sans Sinhala", "Noto Sans Tamil", "Sinhala Sangam MN", "Tamil Sangam MN", Arial, sans-serif';
const typed = {}; // kept when the visitor changes the letter or the language
let lang = 'en', letter = letters.find((l) => `#${l.id}` === location.hash) ?? letters[0];
// Sinhala and Tamil stay off the live website until lettersChecked in settings.mjs is true.
const languages = LANGUAGES.filter(([l]) => l === 'en' || app.dataset.checked === 'true' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
typed.date = new Date().toLocaleDateString('en-GB').replaceAll('/', '.');

/** The letter as blocks of text: { text, bold, after }. */
function blocks() {
  const t = letter[lang], put = (s) => s.replace(/\{(\w+)\}/g, (_, k) => typed[k]?.trim() || '................');
  return [
    { text: [typed.name?.trim() || '................', typed.address?.trim()].filter(Boolean).join('\n'), after: 2 },
    { text: `${fields.date[lang]}: ${typed.date?.trim() || '................'}`, after: 2 },
    { text: typed.to?.trim() || '................', after: 2 },
    { text: greeting[lang], after: 1 }, { text: t.subject, bold: true, after: 1 },
    ...t.body.map((s) => ({ text: put(s), after: 1 })),
    { text: closing[lang], after: 5 }, { text: '................................', after: 0 }, { text: typed.name?.trim() || '', after: 0 },
  ];
}

/** Breaks the letter into lines and pages. wide(text, bold) gives a width in points. */
function lay(wide) {
  const pages = [[]], room = W - 2 * EDGE;
  let y = EDGE;
  const add = (text, bold) => { if (y + LINE > H - EDGE) { pages.push([]); y = EDGE; } pages.at(-1).push({ text, bold, x: EDGE, y: y + SIZE }); y += LINE; };
  for (const b of blocks()) {
    for (const part of b.text.split('\n')) {
      let line = '';
      for (let word of part.split(/\s+/)) {
        if (line && wide(`${line} ${word}`, b.bold) > room) { add(line, b.bold); line = ''; }
        // A word wider than the page, such as a long web address, is cut.
        while (!line && wide(word, b.bold) > room) { let n = word.length - 1; while (n > 1 && wide(word.slice(0, n), b.bold) > room) n--; add(word.slice(0, n), b.bold); word = word.slice(n); }
        line = line ? `${line} ${word}` : word;
      }
      add(line, b.bold);
    }
    y += b.after * GAP;
  }
  return pages;
}

const font = (bold, k = 1) => `${bold ? 700 : 400} ${SIZE * k}px ${FACE}`;
const ruler = document.createElement('canvas').getContext('2d');
const onScreen = (text, bold) => { ruler.font = font(bold, 10); return ruler.measureText(text).width / 10; };

function draw(lines, scale) {
  const canvas = h('canvas', { width: Math.round(W * scale), height: Math.round(H * scale) }), g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#111';
  for (const l of lines) { g.font = font(l.bold, scale); g.fillText(l.text, l.x * scale, l.y * scale); }
  return canvas;
}

async function makePdf() {
  const doc = await PDFDocument.create();
  doc.setTitle(letter[lang].subject);
  const plain = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const known = new Set(plain.getCharacterSet());
  if (blocks().every((b) => [...b.text].every((c) => c === '\n' || known.has(c.codePointAt(0))))) {
    for (const lines of lay((t, b) => (b ? bold : plain).widthOfTextAtSize(t, SIZE))) {
      const page = doc.addPage([W, H]);
      for (const l of lines) page.drawText(l.text, { x: l.x, y: H - l.y, size: SIZE, font: l.bold ? bold : plain });
    }
  } else {
    // PDF fonts for Sinhala and Tamil need joined letters that the PDF library cannot make, so these are saved as sharp pictures.
    for (const lines of lay(onScreen)) doc.addPage([W, H]).drawImage(await doc.embedPng(await bytesOf(await toBlob(draw(lines, 300 / 72), 'image/png'))), { x: 0, y: 0, width: W, height: H });
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

const preview = h('div', { className: 'preview' }), form = h('form', { className: 'panel', noValidate: true }), status = h('p', { className: 'status', role: 'status' });
const show = () => {
  status.textContent = '';
  const words = blocks().map((b) => b.text).join('\n');
  preview.replaceChildren(...lay(onScreen).map((lines, i) => { const c = draw(lines, 2); c.setAttribute('role', 'img'); c.setAttribute('aria-label', i ? `Page ${i + 1}` : words); return c; }));
};

function boxes() {
  const input = (key) => {
    const f = fields[key], common = { name: key, value: typed[key] ?? '', lang, autocomplete: { name: 'name', address: 'street-address' }[key] ?? 'off', oninput: (e) => { typed[key] = e.target.value; show(); } };
    return field(f[lang], f.lines ? h('textarea', { ...common, rows: f.lines, maxLength: 1500 }) : h('input', { ...common, maxLength: 200 }));
  };
  const pick = (label, value, options, set) => field(label, h('select', { onchange: (e) => { set(e.target.value); boxes(); show(); } }, options.map(([v, text]) => h('option', { value: v, selected: v === value }, text))));
  form.replaceChildren(
    pick('Language', lang, languages, (v) => { lang = v; }),
    pick('Letter', letter.id, letters.map((l) => [l.id, lang === 'en' ? l.en.name : `${l[lang].name} (${l.en.name})`]), (v) => { letter = letters.find((l) => l.id === v); }),
    ...['name', 'address', 'to', 'date', ...letter.fields].map(input),
    h('button', { className: 'main', type: 'submit' }, 'Save as PDF'), status);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const url = URL.createObjectURL(await makePdf());
    const a = h('a', { href: url, download: `letter-${letter.id}-${lang}.pdf` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const empty = blocks().some((b) => /\.{16}(?!\.)/.test(b.text) && !/^\.{32}$/.test(b.text));
    status.textContent = `Done. Your letter was downloaded.${empty ? ' Some boxes were empty, so the letter has dots in those places.' : ''}`;
  } catch (err) { console.error(err); status.textContent = 'Something went wrong, so nothing was saved. Refresh and try again.'; }
});

app.replaceChildren(h('div', { className: 'work' }, h('div', { className: 'stage' }, preview), form));
boxes();
show();
