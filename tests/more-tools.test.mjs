// The tools for comparing, printing and laying out pages, used the way a visitor does.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument, PDFName, PDFHexString, StandardFonts, degrees, rgb, cmyk } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { createApp } from '../server/server.mjs';
import { diff } from '../src/js/diff.js';
import { grayCommands } from '../src/js/gray-commands.js';
import * as sheets from '../src/js/sheets.js';
import { textPdf, picturePdf, formPdf } from './make-fixtures.mjs';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
const dir = mkdtempSync(join(tmpdir(), 'pdfmore-'));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
let made = 0;
const put = (name, bytes) => { const p = join(dir, `${++made}-${name}`); writeFileSync(p, bytes); return p; };
let browser, context, home;
const problems = [];

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1000 } });
  context.on('weberror', (e) => problems.push(String(e.error())));
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function openTool(slug, ...paths) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${slug}: ${m.text()}`); });
  await page.goto(`${home}/${slug}`);
  await page.setInputFiles('input[type=file]', paths);
  await page.waitForSelector('.work, .drop .error:not(:empty)');
  return page;
}
async function go(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
  const bytes = readFileSync(await d.path());
  await page.waitForSelector('.result:not([hidden])');
  return { name: d.suggestedFilename(), bytes, note: await page.textContent('.result') };
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(900); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } };
const load = (b) => PDFDocument.load(b, { updateMetadata: false });

/** The words on each page, read by the website's own PDF to text tool. */
async function words(bytes) {
  const page = await openTool('pdf-to-text', put('read.pdf', bytes));
  await page.click('button.main[type=submit]');
  await page.waitForSelector('textarea:not([hidden])');
  const t = await page.inputValue('textarea');
  await page.close();
  return t.split('\n\n').map((s) => s.replace(/\s+/g, ' ').trim());
}

/** Draws every page with the PDF to JPG tool. look(data, width, height) runs on each page's pixels. */
async function pixels(bytes, name) {
  const page = await openTool('pdf-to-jpg', put('draw.pdf', bytes));
  await page.check('[value=png]');
  await page.selectOption('[name=dpi]', '96');
  const out = (await go(page)).bytes;
  const pngs = out[0] === 0x50 ? Object.values(unzipSync(out)) : [out];
  if (shots && name) pngs.forEach((p, i) => writeFileSync(join(shots, `out-${name}-${i + 1}.png`), p));
  const read = await page.evaluate(async (all) => Promise.all(all.map(async (b64) => {
    const bmp = await createImageBitmap(await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = `data:image/png;base64,${b64}`; }));
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let colour = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, dark = 0;
    for (let i = 0; i < d.length; i += 4) {
      const lo = Math.min(d[i], d[i + 1], d[i + 2]);
      if (lo < 200) { dark++; const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    // Counted over 6 by 6 squares, because Windows gives the edges of black letters a faint colour that evens out.
    for (let y = 0; y + 6 <= c.height; y += 6) for (let x = 0; x + 6 <= c.width; x += 6) {
      const sum = [0, 0, 0];
      for (let v = y; v < y + 6; v++) for (let u = x; u < x + 6; u++) for (let k = 0; k < 3; k++) sum[k] += d[(v * c.width + u) * 4 + k];
      if ((Math.max(...sum) - Math.min(...sum)) / 36 > 40) colour += 36;
    }
    return { width: c.width, height: c.height, colour, dark, box: [x0 / c.width, y0 / c.height, x1 / c.width, y1 / c.height] };
  })), pngs.map((p) => Buffer.from(p).toString('base64')));
  await page.close();
  return read;
}

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} should be near ${b}`);

test('diff finds the smallest change', () => {
  const get = (x, y) => { const r = diff(x.split(' '), y.split(' ')); return [[...r.removed].sort((a, b) => a - b), [...r.added].sort((a, b) => a - b)]; };
  assert.deepEqual(get('a b c d', 'a b c d'), [[], []]);
  assert.deepEqual(get('pay 500 on the day', 'pay 700 on the last day'), [[1], [1, 4]]);
  assert.deepEqual(get('the cat the dog the', 'the dog the'), [[1, 2], []].map((x) => x));
  assert.deepEqual(get('a', 'b'), [[0], [0]]);
  for (let round = 0; round < 300; round++) { // what is left over must always match
    const make = () => Array.from({ length: Math.floor(Math.random() * 30) }, () => 'abcdefgh'[Math.floor(Math.random() * 8)]);
    const a = make(), b = make(), { removed, added } = diff(a, b);
    assert.deepEqual(a.filter((_, i) => !removed.has(i)), b.filter((_, i) => !added.has(i)));
  }
});

test('colour commands become grey and nothing else changes', () => {
  const run = (s) => Buffer.from(grayCommands(Buffer.from(s, 'latin1'), (n) => ({ DeviceRGB: 'rgb', C1: 'cmyk' })[n] ?? null)).toString('latin1');
  assert.equal(run('1 0 0 rg 0 0 10 10 re f'), '0.2990 g 0 0 10 10 re f');
  assert.equal(run('0 0 0 1 K S'), '0.0000 G S');
  assert.equal(run('(1 0 0 rg \\) x) Tj [(a) -20 (b)] TJ'), '(1 0 0 rg \\) x) Tj [(a) -20 (b)] TJ');
  assert.equal(run('/C1 cs 0 0 0 0 sc f'), '0 g 1.0000 g f');
  assert.equal(run('q /DeviceRGB CS 0 1 0 SCN Q /P1 scn'), 'q 0 G 0.5870 G Q /P1 scn');
  const inline = 'q BI /W 1 /H 1 /CS /RGB /BPC 8 ID 1 0 0 rg EI Q 0 0 1 rg';
  assert.equal(run(inline), inline.replace('0 0 1 rg', '0.1140 g'));
});

async function letter(lines, extra = 0) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.TimesRoman);
  const page = doc.addPage([595, 842]);
  lines.forEach((l, i) => page.drawText(l, { x: 60, y: 760 - i * 28, size: 16, font }));
  for (let i = 0; i < extra; i++) doc.addPage([595, 842]).drawText(`Annex ${i + 1} stays the same`, { x: 60, y: 760, size: 16, font });
  return doc;
}

test('compare marks what changed', async () => {
  const old = await letter(['Rental agreement', 'The rent is 45000 rupees each month', 'It is due on the first day'], 2);
  const now = await letter(['Rental agreement', 'The rent is 52000 rupees each month', 'It is always due on the first day'], 2);
  now.getPage(2).drawRectangle({ x: 100, y: 300, width: 200, height: 100, color: rgb(0, 0, 0.6) });
  const a = put('old.pdf', await old.save()), b = put('new.pdf', await now.save());
  let page = await openTool('compare-pdf', a);
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  await page.setInputFiles('input[type=file]', b);
  await page.waitForSelector('.item:nth-child(2) canvas');
  const out = await go(page);
  assert.match(out.note, /1 word removed and 2 words added/);
  assert.match(out.note, /look is different on page 3/);
  await page.waitForSelector('.pair:nth-of-type(1) canvas');
  await shot(page, 'compare');
  assert.equal((await load(out.bytes)).getPageCount(), 2, 'only changed pages are shown');
  const seen = await words(out.bytes);
  assert.match(seen[0], /45000[\s\S]*52000/);
  const [first] = await pixels(out.bytes, 'compare');
  assert.ok(first.colour > 300, 'the changed words are coloured');
  page = await openTool('compare-pdf', a, a);
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.result:not([hidden])');
  assert.match(await page.textContent('.result'), /No changes found/);
  page = await openTool('compare-pdf', a, put('photo.pdf', await (async () => { const d = await PDFDocument.create(); d.addPage(); return d.save(); })()));
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.panel .error:not(:empty)');
  assert.match(await page.textContent('.panel .error'), /No words found/);
});

test('compare copes with turned pages and different lengths', async () => {
  const a = put('a.pdf', await textPdf(2, { rotate: 90 })), b = put('b.pdf', await textPdf(3, { rotate: 90 }));
  const page = await openTool('compare-pdf', a, b);
  const out = await go(page);
  assert.match(out.note, /0 words removed and 2 words added.*2 pages and the second has 3/);
  const [p] = await pixels(out.bytes, 'compare-turned');
  assert.ok(p.colour > 100);
});

async function colourful() {
  const doc = await PDFDocument.create(), { context } = doc;
  const jpg = await doc.embedJpg(Buffer.from(await browserJpeg(), 'base64'));
  const page = doc.addPage([400, 500]);
  page.drawText('Red words stay words', { x: 40, y: 450, size: 24, color: rgb(0.9, 0.1, 0.1) });
  page.drawRectangle({ x: 40, y: 380, width: 100, height: 40, color: cmyk(0.9, 0.1, 0, 0) });
  page.drawImage(jpg, { x: 40, y: 200, width: 150, height: 150 });
  const palette = context.register(context.flateStream(Uint8Array.of(0, 1, 2, 3), { Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, BitsPerComponent: 8, ColorSpace: ['Indexed', 'DeviceRGB', 3, PDFHexString.of('ff000000ff000000ffffff00')] }));
  const { pushGraphicsState: q, popGraphicsState: Q, concatTransformationMatrix: cm, drawObject } = await import('@cantoo/pdf-lib');
  page.pushOperators(q(), cm(100, 0, 0, 100, 230, 200), drawObject(page.node.newXObject('Pal', palette)), Q());
  const inner = await PDFDocument.create();
  inner.addPage([100, 100]).drawCircle({ x: 50, y: 50, size: 40, color: rgb(0.1, 0.7, 0.2) });
  page.drawPage((await doc.embedPdf(await inner.save()))[0], { x: 230, y: 60 });
  // A colour blend, which has to become a picture.
  const second = doc.addPage([400, 500]);
  second.drawText('Blend page', { x: 40, y: 450, size: 24 });
  const shade = context.register(context.obj({ ShadingType: 2, ColorSpace: 'DeviceRGB', Coords: [0, 0, 400, 0], Function: { FunctionType: 2, Domain: [0, 1], C0: [1, 0, 0], C1: [0, 0, 1], N: 1 } }));
  second.node.Resources().set(PDFName.of('Shading'), context.obj({ S1: shade }));
  second.node.addContentStream(context.register(context.flateStream('q 0 0 400 300 re W n /S1 sh Q')));
  return doc.save();
}
const browserJpeg = async () => {
  const page = await context.newPage();
  const b = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#d62'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#26d'; g.fillRect(50, 50, 100, 100); return c.toDataURL('image/jpeg', 0.95).split(',')[1]; });
  await page.close();
  return b;
};

test('black and white takes out every colour', async () => {
  const src = await colourful();
  const before = await pixels(src, 'colour');
  assert.ok(before[0].colour > 5000 && before[1].colour > 5000);
  const small = await PDFDocument.create();
  small.addPage([300, 300]).drawText('small red words', { x: 40, y: 150, size: 11, color: rgb(0.9, 0.1, 0.1) });
  assert.ok((await pixels(await small.save()))[0].colour > 100, 'this check notices even small red words');
  const page = await openTool('black-and-white-pdf', put('colour.pdf', src));
  await page.waitForSelector('.preview canvas');
  await shot(page, 'black-and-white');
  const out = await go(page);
  assert.match(out.note, /1 page had to be saved as a picture/);
  const now = await pixels(out.bytes, 'grey');
  assert.deepEqual(now.map((p) => p.colour), [0, 0]);
  assert.ok(now[0].dark > before[0].dark * 0.4, 'the page is not empty');
  assert.match((await words(out.bytes))[0], /Red words stay words/);
  const photo = await go(await openTool('black-and-white-pdf', put('photo.pdf', await picturePdf(600))));
  assert.doesNotMatch(photo.note, /picture/);
  assert.equal((await pixels(photo.bytes))[0].colour, 0);
});

test('several pages on a sheet', async () => {
  let page = await openTool('pages-per-sheet', put('seven.pdf', await textPdf(7)));
  await page.waitForSelector('.preview canvas');
  await page.check('[value="4"]');
  await page.check('[name=frame]');
  await shot(page, 'per-sheet');
  const out = await go(page);
  assert.match(out.note, /7 pages on 2 sheets/);
  const doc = await load(out.bytes);
  assert.deepEqual(doc.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]), [[595, 842], [595, 842]]);
  assert.deepEqual((await words(out.bytes)).map((t) => t.match(/\d+/g).join()), ['1,2,3,4', '5,6,7']);
  await pixels(out.bytes, 'per-sheet');
  const two = await load(await sheets.perSheet(await textPdf(2), { count: 2 }));
  assert.ok(two.getPage(0).getWidth() > two.getPage(0).getHeight(), 'two upright pages go on a sideways sheet');
  const filled = await PDFDocument.load(await formPdf());
  filled.getForm().getTextField('name').setText('Nimal Perera');
  assert.match((await words(await sheets.perSheet(await filled.save(), { count: 2 })))[0], /Nimal Perera/, 'form answers are kept');
});

/** Where the words sit on the page, for a page turned each way. */
test('turned pages stay the right way up', async () => {
  for (const turn of [0, 90, 180, 270]) {
    const src = await textPdf(1, { rotate: turn });
    const [was] = await pixels(src);
    const [now] = await pixels(await sheets.resize(src, { paper: 'a4' }), `resize-${turn}`);
    const [w, h] = turn % 180 ? [842, 595] : [595, 842];
    near(now.width, (w * 96) / 72, 2); near(now.height, (h * 96) / 72, 2);
    // Fitted into the middle, so work out where the box should land.
    const k = Math.min(w / was.width, h / was.height), dx = (1 - (was.width * k) / w) / 2, dy = (1 - (was.height * k) / h) / 2;
    was.box.forEach((v, i) => near(now.box[i], i % 2 ? dy + (v * was.height * k) / h : dx + (v * was.width * k) / w, 0.012, `turn ${turn}, side ${i}:`));
    const [one] = await pixels(await sheets.perSheet(src, { count: 2 }), `sheet-${turn}`);
    assert.ok(one.dark > 200, `turn ${turn} is on the sheet`);
    const r = (b, p) => ((b[2] - b[0]) * p.width) / ((b[3] - b[1]) * p.height);
    near(r(one.box, one), r(was.box, was), r(was.box, was) * 0.12, `turn ${turn} keeps its shape and direction:`);
  }
});

test('change size keeps form boxes and links in place', async () => {
  const out = await load(await sheets.resize(await formPdf(), { paper: 'a4', margin: 0 }));
  const was = (await load(await formPdf())).getForm().getTextField('name').acroField.getWidgets()[0].getRectangle();
  const r = out.getForm().getTextField('name').acroField.getWidgets()[0].getRectangle();
  const k = Math.min(595.28 / 400, 841.89 / 500);
  near(r.width, was.width * k, 0.5); near(r.x, was.x * k + (595.28 - 400 * k) / 2, 0.5); near(r.y, was.y * k + (841.89 - 500 * k) / 2, 0.5);
  const page = await openTool('change-page-size', put('three.pdf', await textPdf(3)));
  await page.selectOption('[name=paper]', 'letter');
  await page.selectOption('[name=direction]', 'wide');
  await page.waitForSelector('.preview canvas');
  await shot(page, 'page-size');
  const done = await load((await go(page)).bytes);
  assert.deepEqual(done.getPages().map((p) => [p.getWidth(), p.getHeight()]), [[792, 612], [792, 612], [792, 612]]);
  const blank = await PDFDocument.create(); blank.addPage([300, 300]);
  assert.equal((await load(await sheets.resize(await blank.save(), {}))).getPageCount(), 1, 'an empty page works');
});

test('header and footer', async () => {
  const page = await openTool('header-and-footer', put('three.pdf', await textPdf(3)));
  await page.waitForSelector('.preview canvas');
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.panel .error:not(:empty)');
  await page.fill('[name=top]', 'Super QA');
  await page.fill('[name=bottom]', 'රහස්‍ය');
  await page.selectOption('[name=date]', 'top-right');
  await page.check('[name=skipFirst]');
  await shot(page, 'header');
  const out = await go(page);
  const t = await words(out.bytes);
  assert.doesNotMatch(t[0], /Super/);
  assert.match(t[1], /Super QA/); assert.match(t[2], new RegExp(String(new Date().getFullYear())));
  await pixels(out.bytes, 'header');
  const [turned] = await pixels(await sheets.headerFooter(await textPdf(1, { rotate: 90 }), { items: [{ text: 'Top words here', position: 'top-center' }] }), 'header-turned');
  assert.ok(turned.box[1] < 0.1, 'the header is at the top as the reader sees it');
  const long = await pixels(await sheets.headerFooter(await textPdf(1), { items: [{ text: 'long words '.repeat(18), position: 'top-left' }], size: 14 }));
  assert.ok(long[0].box[2] < 0.95, 'long text fits');
});

test('split pages in half', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]).drawText('Cover', { x: 40, y: 200, size: 20 });
  for (const turn of [0, 90, 180, 270]) {
    const size = turn % 180 ? [400, 600] : [600, 400];
    const p = doc.addPage(size);
    p.setRotation(degrees(turn));
    const { visible } = await import('../src/js/ops.js'), v = visible(p);
    for (const [t, x] of [['Left', 100], ['Right', 400]]) p.drawText(t, { ...v.at(x, 200), size: 20, rotate: degrees(turn) });
  }
  const src = put('book.pdf', await doc.save());
  const page = await openTool('split-pages-in-half', src);
  await page.waitForSelector('.preview canvas');
  await page.check('[name=skipFirst]');
  await shot(page, 'half');
  const out = await go(page);
  const got = await load(out.bytes);
  assert.equal(got.getPageCount(), 9);
  const seen = await pixels(out.bytes, 'half');
  seen.slice(1).forEach((p, i) => { near(p.width, 400, 2); near(p.height, 533, 2); near(p.box[0], 1 / 3, 0.03, `page ${i + 2}`); });
  const widths = seen.slice(1).map((p) => p.box[2] - p.box[0]);
  widths.forEach((w, i) => assert.ok(i % 2 ? w > widths[i - 1] : true, '"Left" comes before the wider "Right"'));
  const flipped = await pixels(await sheets.halve(readFileSync(src), { lastFirst: true, skipFirst: true }));
  assert.ok(flipped[1].box[2] - flipped[1].box[0] > flipped[2].box[2] - flipped[2].box[0], 'right half first');
  const form = await load(await sheets.halve(await formPdf(), { across: true }));
  assert.deepEqual(form.getPages().map((p) => p.node.Annots().size()), [3, 0], 'form boxes stay with their half');
});

test('mix fronts and backs', async () => {
  const fronts = put('fronts.pdf', await textPdf(3, { word: 'Front' })), backs = put('backs.pdf', await textPdf(3, { word: 'Back' }));
  const page = await openTool('mix-pdf', fronts, backs);
  await shot(page, 'mix');
  assert.equal((await words((await go(page)).bytes)).join(), 'Front 1,Back 1,Front 2,Back 2,Front 3,Back 3');
  await page.check('[value=back]');
  assert.equal((await words((await go(page)).bytes)).join(), 'Front 1,Back 3,Front 2,Back 2,Front 3,Back 1');
  await page.setInputFiles('input[type=file]', backs);
  await page.waitForSelector('.item:nth-child(3)');
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  const uneven = await openTool('mix-pdf', fronts, put('one.pdf', await textPdf(1, { word: 'Back' })));
  assert.match((await go(uneven)).note, /2 more pages/);
});

test('file details', async () => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Body');
  doc.setTitle('Old title'); doc.setAuthor('Secret Author'); doc.setProducer('Secret Program');
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(doc.context.stream('<x:xmpmeta>Secret Author</x:xmpmeta>', { Type: 'Metadata', Subtype: 'XML' })));
  const src = put('details.pdf', await doc.save({ useObjectStreams: false }));
  let page = await openTool('edit-pdf-details', src);
  await page.waitForSelector('[name=title]');
  assert.equal(await page.inputValue('[name=author]'), 'Secret Author');
  await page.fill('[name=title]', 'නව Title');
  await shot(page, 'details');
  let now = await load((await go(page)).bytes);
  assert.deepEqual([now.getTitle(), now.getAuthor(), now.getProducer()], ['නව Title', 'Secret Author', 'Secret Program']);
  page = await openTool('edit-pdf-details', src);
  await page.click('text=Clear all');
  const out = (await go(page)).bytes;
  now = await load(out);
  assert.deepEqual([now.getTitle(), now.getAuthor(), now.getProducer(), now.getCreationDate()], [undefined, undefined, undefined, undefined]);
  const plain = Buffer.from(await now.save({ useObjectStreams: false })).toString('latin1');
  assert.doesNotMatch(plain, /Secret|xmpmeta/);
  assert.ok(!plain.includes(Buffer.from('Secret', 'utf16le').swap16().toString('hex').toUpperCase()));
});

test('a real report goes through every new tool', async () => {
  const report = new URL('./samples/report.pdf', import.meta.url), file = put('report.pdf', readFileSync(report));
  const total = (await load(readFileSync(report))).getPageCount();
  const want = { 'black-and-white-pdf': total, 'pages-per-sheet': Math.ceil(total / 2), 'change-page-size': total, 'header-and-footer': total, 'split-pages-in-half': total * 2, 'edit-pdf-details': total, 'mix-pdf': total * 2 };
  for (const [slug, count] of Object.entries(want)) {
    const page = await openTool(slug, ...(slug === 'mix-pdf' ? [file, file] : [file]));
    if (slug === 'header-and-footer') await page.fill('[name=top]', 'Super QA');
    const out = await go(page);
    assert.equal((await load(out.bytes)).getPageCount(), count, slug);
    if (shots) { console.log(slug, out.note, out.bytes.length); await pixels(out.bytes, `report-${slug}`); }
    await page.close();
  }
  const page = await openTool('compare-pdf', file, file);
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.result:not([hidden])');
  assert.match(await page.textContent('.result'), /No changes found/);
});

test('new pages fit a phone, and nothing breaks', async () => {
  const one = put('one.pdf', await textPdf(2));
  for (const slug of ['compare-pdf', 'header-and-footer', 'pages-per-sheet', 'edit-pdf-details']) {
    const page = await openTool(slug, ...(slug === 'compare-pdf' ? [one, one] : [one]));
    await page.setViewportSize({ width: 375, height: 760 });
    await shot(page, `phone-${slug}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
  }
  assert.deepEqual(problems, []);
});
