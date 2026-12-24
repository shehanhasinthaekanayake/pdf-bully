// The redaction test: gives out a PDF with three secrets, and looks for them in the redacted copy that comes back.
import { PDFDocument, PDFName, PDFString, PDFRawStream, StandardFonts, decodePDFRawStream, rgb } from '@cantoo/pdf-lib';
import { h } from './dom.js';

const N = (s) => PDFName.of(s);
// Letters that no other part of a PDF would hold by chance.
export const SECRETS = [
  { id: 'text', word: 'ZQ-7301-4482', name: 'The account number', where: 'typed on the page' },
  { id: 'form', word: 'ZQ-9055-1277', name: 'The customer number', where: 'in a form box' },
  { id: 'stamp', word: 'ZQ-6188-3064', name: 'The reference on the stamp', where: 'in a drawing' },
];
export const TITLE = 'ZQ-2477-1950';

export async function testPdf() {
  const doc = await PDFDocument.create(), c = doc.context;
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [a, b] = [doc.addPage([595, 842]), doc.addPage([595, 842])];
  const line = (page, text, y, o = {}) => page.drawText(text, { x: 60, y, size: 12, font, ...o });
  line(a, 'Redaction test, page 1', 770, { size: 20, font: bold });
  line(a, 'Black out the three numbers that start with ZQ. Leave everything else as it is.', 742);
  line(a, 'Account number', 680, { font: bold }); line(a, SECRETS[0].word, 680, { x: 220, size: 14 });
  line(a, 'Customer number', 620, { font: bold });
  line(a, 'Reference on the stamp', 560, { font: bold });
  line(a, 'This sentence should still be readable afterwards.', 480);
  line(b, 'Redaction test, page 2', 770, { size: 20, font: bold });
  line(b, 'Nothing on this page is private. Do not change it.', 742);
  line(b, 'Back to page 1', 700, { color: rgb(0.1, 0.3, 0.6) });

  const form = doc.getForm();
  const one = form.createTextField('customer.number'); one.setText(SECRETS[1].word); one.addToPage(a, { x: 216, y: 610, width: 170, height: 26, font, borderWidth: 1 });
  const two = form.createTextField('customer.town'); two.setText('Kandy'); two.addToPage(b, { x: 60, y: 620, width: 170, height: 26, font, borderWidth: 1 });
  form.updateFieldAppearances(font);

  const inner = await PDFDocument.create(), stampFont = await inner.embedFont(StandardFonts.HelveticaBold);
  const stamp = inner.addPage([170, 34]);
  stamp.drawRectangle({ x: 1, y: 1, width: 168, height: 32, borderWidth: 2, borderColor: rgb(0.7, 0.1, 0.1) });
  stamp.drawText(SECRETS[2].word, { x: 24, y: 11, size: 16, font: stampFont, color: rgb(0.7, 0.1, 0.1) });
  const [drawing] = await doc.embedPdf(await inner.save());
  a.drawPage(drawing, { x: 216, y: 546 });
  await doc.flush();

  // Page 2 leads back to page 1 in the ways that real files do: a link, a shared list of pictures and a form group.
  b.node.Resources().set(N('XObject'), a.node.Resources().get(N('XObject')));
  b.node.addAnnot(c.register(c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [58, 694, 150, 714], Border: [0, 0, 0], Dest: [a.ref, 'Fit'] })));
  doc.setTitle(`Statement ${TITLE}`);
  return doc.save({ updateFieldAppearances: false });
}

const hex = (s) => [...s].map((x) => x.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();
const latin = new TextDecoder('latin1');
/** Pieces of one word are often stored apart, with small moves between them: [(ZQ-7) -20 (301)] TJ. */
const joined = (s) => s.replace(/\[((?:\s*(?:\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>|-?[\d.]+))*)\s*\]\s*TJ/g, (_, body) => {
  let out = '';
  for (const [, plain, code] of body.matchAll(/\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]*)>/g)) out += plain !== undefined ? hex(plain.replace(/\\(.)/g, '$1')) : code.replace(/\s/g, '').toUpperCase();
  return ` ${out} `;
});

/** Which secrets are anywhere in the file. pages: how many it has. unread: parts we could not open. */
export async function search(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const found = new Set();
  let unread = 0;
  const words = [...SECRETS.map((s) => [s.id, s.word]), ['title', TITLE]];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    let s = o.toString();
    if (o instanceof PDFRawStream) {
      s = o.dict.toString();
      const kind = String(o.dict.get(N('Filter')) ?? '');
      if (!/DCT|JPX|JBIG2|CCITT/.test(kind)) try { s += joined(latin.decode(decodePDFRawStream(o).decode())); } catch { unread++; }
    }
    const big = s.toUpperCase();
    for (const [id, w] of words) if (big.includes(w) || big.includes(hex(w)) || big.includes([...w].map((x) => `00${hex(x)}`).join(''))) found.add(id);
  }
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  if (info && (String(info).toUpperCase().includes(TITLE) || String(doc.getTitle() ?? '').includes(TITLE))) found.add('title');
  return { found, unread, pages: doc.getPageCount() };
}

const box = typeof document === 'undefined' ? null : document.getElementById('leak-test');
if (box) {
  const answer = h('div', { role: 'status', className: 'leaks' });
  const picker = h('input', { type: 'file', accept: 'application/pdf,.pdf', id: 'redacted' });
  const get = h('button', { type: 'button', className: 'main', onclick: async () => {
    const url = URL.createObjectURL(new Blob([await testPdf()], { type: 'application/pdf' }));
    const a = h('a', { href: url, download: 'redaction-test.pdf' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } }, 'Download the test PDF');
  const tell = (...parts) => answer.replaceChildren(...parts);
  const check = async (file) => {
    if (!file) return;
    tell(h('p', {}, 'Looking through the file…'));
    let out;
    try { out = await search(new Uint8Array(await file.arrayBuffer())); } catch { return tell(h('p', { className: 'error' }, 'This file could not be opened as a PDF. If it has a password, save it without one and try again.')); }
    const left = SECRETS.filter((s) => out.found.has(s.id));
    tell(
      h('h3', {}, left.length ? `${left.length} of 3 numbers can still be recovered` : 'None of the three numbers was found'),
      h('ul', {}, SECRETS.map((s) => h('li', {}, h('strong', {}, `${s.name}, ${s.where}: `), out.found.has(s.id) ? 'still in the file' : 'not found')),
        h('li', {}, h('strong', {}, 'The title stored with the file: '), out.found.has('title') ? 'still there. It holds a number too, which most people forget.' : 'removed')),
      h('p', {}, left.length ? 'Did you cover all three? If you did, the program only hid them. Someone with PDF software can get them back.'
        : 'Now look at the page itself as well. We search what is stored in the file, and cannot see whether the boxes cover the right places.'),
      ...(out.unread ? [h('p', {}, `${out.unread} part${out.unread === 1 ? '' : 's'} of the file could not be read, so something could be hidden there.`)] : []),
      ...(out.pages !== 2 ? [h('p', {}, `The test PDF has 2 pages, but this file has ${out.pages}. Is it the right one?`)] : []));
  };
  picker.addEventListener('change', () => { check(picker.files[0]); picker.value = ''; });
  box.replaceChildren(h('ol', {},
    h('li', {}, h('p', {}, 'Download our PDF. It has two pages and three made-up numbers.'), get),
    h('li', {}, h('p', {}, 'Black out the three numbers on page 1, in the program you want to test. Save the new file.')),
    h('li', {}, h('label', { htmlFor: 'redacted' }, 'Choose the redacted file'), picker, h('p', { className: 'small' }, 'It is checked on your computer and is not uploaded.'))), answer);
}
