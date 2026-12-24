// The safety check, the scan checker and the letters, used the way a visitor does.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, degrees } from '@cantoo/pdf-lib';
import { createApp } from '../server/server.mjs';
import { letters, fields, LANGUAGES } from '../src/letters.mjs';
import { formPdf, textPdf } from './make-fixtures.mjs';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
const dir = mkdtempSync(join(tmpdir(), 'pdfcheck-'));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
let made = 0, browser, context, home;
const put = (name, bytes) => { const p = join(dir, `${++made}-${name}`); writeFileSync(p, bytes); return p; };
const problems = [];
before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1000 } });
  context.on('weberror', (e) => problems.push(String(e.error())));
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function check(slug, file) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${slug}: ${m.text()}`); });
  await page.goto(`${home}/${slug}`);
  await page.setInputFiles('input[type=file]', file);
  await page.click('button.main[type=submit]:enabled');
  await page.waitForSelector('.result:not([hidden])', { timeout: 60000 });
  return page;
}
const findings = async (file) => { const page = await check('pdf-safety-check', file); const list = await page.$$eval('.findings li:not(.fine)', (x) => x.map((e) => e.textContent)); return { page, list, all: list.join('\n') }; };
async function lines(draw, size = [595, 842]) {
  const doc = await PDFDocument.create({ updateMetadata: false }), font = await doc.embedFont(StandardFonts.Helvetica), page = doc.addPage(size);
  page.drawText('Account number: 8801 2245 9173 today', { x: 60, y: 700, size: 14, font });
  page.drawText('Everyone may read this line', { x: 60, y: 660, size: 14, font });
  await draw?.(page, doc, font);
  return put('lines.pdf', await doc.save());
}

test('safety check: a normal page has nothing to report', async () => {
  const { list, page } = await findings(await lines());
  assert.deepEqual(list, []);
  assert.match(await page.textContent('.result'), /Nothing found/);
  const busy = await lines((p, d, font) => { // coloured backgrounds, light text, highlights and turned pages are all readable
    p.drawRectangle({ x: 40, y: 500, width: 400, height: 60, color: rgb(0.1, 0.2, 0.5) });
    p.drawText('White on blue is fine', { x: 60, y: 525, size: 12, font, color: rgb(1, 1, 1) });
    p.drawText('Pale grey is fine', { x: 60, y: 470, size: 9, font, color: rgb(0.8, 0.8, 0.8) });
    p.drawRectangle({ x: 55, y: 655, width: 200, height: 18, color: rgb(1, 1, 0), opacity: 0.4 });
    p.drawText('ill 1 l I', { x: 60, y: 440, size: 8, font });
    p.setRotation(degrees(90));
  });
  assert.deepEqual((await findings(busy)).list, []);
});

test('safety check: hidden words', async () => {
  const box = (color) => (p) => p.drawRectangle({ x: 162, y: 694, width: 118, height: 20, color });
  for (const color of [rgb(0, 0, 0), rgb(1, 1, 1)]) {
    const { all, page } = await findings(await lines(box(color)));
    assert.match(all, /3 words can still be copied/);
    assert.match(all, /Page 1\. Hidden there: “8801 2245 9173”/);
    if (shots) await page.screenshot({ path: join(shots, 'safety.png'), fullPage: true });
  }
  const white = await findings(await lines((p, d, font) => p.drawText('secret note', { x: 60, y: 300, size: 12, font, color: rgb(1, 1, 1) })));
  assert.match(white.all, /2 words can still be copied[\s\S]*secret note/);
  const cropped = await findings(await lines((p) => p.setCropBox(0, 600, 595, 85)));
  assert.match(cropped.all, /outside the edge[\s\S]*8801/);
});

test('safety check: a redacted page is clean', async () => {
  const page = await context.newPage();
  await page.goto(`${home}/redact-pdf`);
  await page.setInputFiles('input[type=file]', await lines());
  await page.waitForSelector('.sheet canvas');
  await page.waitForTimeout(400);
  const b = await (await page.$('.sheet')).boundingBox();
  await page.mouse.move(b.x + b.width * 0.27, b.y + b.height * 0.145);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.18, { steps: 6 });
  await page.mouse.up();
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
  assert.doesNotMatch((await findings(await d.path().then((p) => put('red.pdf', readFileSync(p))))).all, /can still be copied/);
});

/** A small JPEG whose notes hold a place (or an empty place). */
async function photo(place) {
  const page = await browser.newPage({ viewport: { width: 60, height: 40 } });
  const jpg = await page.screenshot({ type: 'jpeg' });
  await page.close();
  const t = Buffer.alloc(120);
  t.write('II', 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
  t.writeUInt16LE(1, 8); t.writeUInt16LE(0x8825, 10); t.writeUInt16LE(4, 12); t.writeUInt32LE(1, 14); t.writeUInt32LE(26, 18);
  t.writeUInt16LE(1, 26); t.writeUInt16LE(2, 28); t.writeUInt16LE(5, 30); t.writeUInt32LE(3, 32); t.writeUInt32LE(60, 36);
  for (let i = 0; i < 3; i++) { t.writeUInt32LE(place ? 6 + i : 0, 60 + i * 8); t.writeUInt32LE(place ? 1 : 0, 64 + i * 8); }
  const notes = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]), head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(notes.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), head, notes, jpg.subarray(2)]);
}

test('safety check: names, comments, files, photos, forms and empty pages', async () => {
  const file = await lines(async (p, d) => {
    d.setTitle('Salary draft'); d.setAuthor('Kamala Perera');
    const { context: c } = d;
    p.node.set(PDFName.of('Annots'), c.obj([c.register(c.obj({ Type: 'Annot', Subtype: 'Text', Rect: [300, 500, 320, 520], T: PDFString.of('Nimal'), Contents: PDFString.of('Is this too low?') }))]));
    await d.attach(Buffer.from('hello'), 'prices.txt', { mimeType: 'text/plain' });
    p.drawImage(await d.embedJpg(await photo(true)), { x: 60, y: 100, width: 60, height: 40 });
    d.addPage([595, 842]);
  });
  const { all, page } = await findings(file);
  assert.match(all, /Title: Salary draft\. Author: Kamala Perera/);
  assert.match(all, /1 comment or mark[\s\S]*Nimal[\s\S]*Is this too low\?/);
  assert.match(all, /1 file attached[\s\S]*prices\.txt/);
  assert.match(all, /1 photo may show where/);
  assert.match(all, /1 empty page[\s\S]*Page 2/);
  if (shots) { await page.screenshot({ path: join(shots, 'safety-many.png'), fullPage: true }); await page.setViewportSize({ width: 375, height: 760 }); await page.screenshot({ path: join(shots, 'safety-phone.png'), fullPage: true }); }
  assert.doesNotMatch((await findings(await lines(async (p, d) => p.drawImage(await d.embedJpg(await photo(false)), { x: 60, y: 100, width: 60, height: 40 })))).all, /photo/);
  const form = await PDFDocument.load(await formPdf());
  assert.doesNotMatch((await findings(put('empty-form.pdf', await form.save()))).all, /Form answers/);
  form.getForm().getTextField('name').setText('Kamala');
  assert.match((await findings(put('form.pdf', await form.save()))).all, /Form answers can still be changed/);
});

const LETTER = ['Dear Ms Fernando,', 'Thank you for asking us to repair the roof of the community hall.', 'The north side is in good condition, but 38 tiles are cracked.', 'We suggest replacing the broken tiles before the rain starts.', 'Our price is 86,500 rupees, which includes the delivery.', 'Please send the signed page back to the office by Friday.', 'Yours sincerely,', 'Kamala Perera'];
async function scans(list) {
  const doc = await PDFDocument.create();
  for (const { tilt = 0, extra = '', style = '', k = 2 } of list) {
    const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: k });
    await page.setContent(`<body style="margin:0;background:#fbfaf6;overflow:hidden"><div style="width:794px;height:1123px;box-sizing:border-box;padding:90px;font:19px/1.7 Georgia;transform:rotate(${tilt}deg);${style}">${LETTER.concat(LETTER).map((l) => `<p>${l}</p>`).join('')}</div>${extra}`);
    const img = await doc.embedJpg(await page.screenshot({ type: 'jpeg', quality: 85 }));
    await page.close();
    doc.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  }
  return put('scan.pdf', await doc.save());
}

test('scan checker: finds the bad pages and only those', async () => {
  const page = await check('scan-checker', await scans([{}, { tilt: 3 }, { tilt: -6 }, { tilt: 90 }, { extra: '<div style="position:fixed;inset:0;background:linear-gradient(115deg,transparent 35%,#000c 75%)"></div>' }, { k: 0.9 }, { style: 'filter:blur(3px)' }, { style: 'color:#888' }]));
  const notes = await page.$$eval('.item .name', (x) => x.map((e) => e.textContent));
  [/Good to read/, /Crooked by (2\.9|3\.0|3\.1) degrees/, /Crooked by (5\.9|6\.0|6\.1) degrees/, /on its side/, /too dark/, /Not sharp enough: 8\d dpi/, /blurry/, /Good to read/].forEach((re, i) => assert.match(notes[i], re, `page ${i + 1}: ${notes.join(' | ')}`));
  if (shots) await page.screenshot({ path: join(shots, 'scan-check.png'), fullPage: true });
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=/^Straighten 2 crooked pages/')]);
  const fixed = put('straight.pdf', readFileSync(await d.path()));
  assert.equal((await PDFDocument.load(readFileSync(fixed))).getPageCount(), 8);
  const again = await (await check('scan-checker', fixed)).$$eval('.item .name', (x) => x.map((e) => e.textContent));
  assert.match(again[1], /Good to read/);
  assert.match(again[2], /Good to read/);
  assert.match(await (await check('scan-checker', put('text.pdf', await textPdf(2)))).textContent('.result'), /not a scan/);
});

test('letters: every language has every part', () => {
  for (const l of letters) {
    for (const [lang] of LANGUAGES) {
      assert.ok(l[lang].name && l[lang].subject && l[lang].body.length >= 4, `${l.id} ${lang}`);
      const used = l[lang].body.join(' ').match(/\{(\w+)\}/g).map((s) => s.slice(1, -1));
      assert.deepEqual([...used].sort(), [...l.fields].sort(), `${l.id} ${lang}`);
    }
    for (const f of l.fields) for (const [lang] of LANGUAGES) assert.ok(fields[f][lang], `${f} ${lang}`);
  }
});

test('letters: fill in and save', async () => {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`letters: ${m.text()}`); });
  await page.goto(`${home}/letters#school`);
  assert.equal(await page.$$eval('#letters select >> nth=0', (x) => x[0].options.length), 3);
  await page.fill('[name=name]', 'Kamala Perera');
  await page.fill('[name=child]', 'Nimal Perera');
  assert.match(await page.getAttribute('.preview canvas', 'aria-label'), /Name of my child: Nimal Perera/);
  const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main')]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };
  const en = await save();
  assert.equal(en.name, 'letter-school-en.pdf');
  assert.match(await page.textContent('.status'), /Some boxes were empty/);
  assert.equal((await PDFDocument.load(en.bytes)).getPageCount(), 1);
  assert.deepEqual((await findings(put('letter.pdf', en.bytes))).list.filter((l) => !/details about you/.test(l)), []);
  for (const lang of ['si', 'ta']) {
    await page.selectOption('#letters select >> nth=0', lang);
    assert.equal(await page.inputValue('[name=child]'), 'Nimal Perera', 'typed words stay');
    const out = await save();
    assert.equal((await PDFDocument.load(out.bytes)).getPageCount(), 1);
    assert.ok(out.bytes.length > 20000 && out.bytes.length < 600000, `${lang}: ${out.bytes.length}`);
    if (shots) { writeFileSync(join(shots, `letter-${lang}.pdf`), out.bytes); await page.screenshot({ path: join(shots, `letter-${lang}.png`), fullPage: true }); }
  }
  await page.fill('[name=reason]', 'ශාලාව '.repeat(240));
  assert.ok(await page.locator('.preview canvas').count() >= 2, 'a long letter gets a second page');
  await page.setViewportSize({ width: 375, height: 760 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (shots) await page.screenshot({ path: join(shots, 'letter-phone.png') });
});

test('nothing went wrong in the pages', () => assert.deepEqual(problems, []));
