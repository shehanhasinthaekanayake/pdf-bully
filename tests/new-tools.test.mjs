// The tools added in version 2, used the way a visitor uses them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { createApp } from '../server/server.mjs';
import { textPdf, picturePdf, formPdf, scanPdf } from './make-fixtures.mjs';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
let home;
const dir = mkdtempSync(join(tmpdir(), 'pdftools-'));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const put = (name, bytes) => { writeFileSync(join(dir, name), bytes); return join(dir, name); };
let made = 0;
const text = (bytes) => execFileSync('pdftotext', ['-layout', put(`out-${++made}.pdf`, bytes), '-']).toString();
const pagesOf = (t) => [...t.matchAll(/Page (\d+)/g)].map((m) => Number(m[1]));

let browser, context, files;
const requests = [], problems = [];

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1100 } });
  context.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith(home))) requests.push(`${r.method()} ${r.url()}`); });
  context.on('weberror', (e) => problems.push(String(e.error())));
  files = {
    form: put('form.pdf', await formPdf()), scan: put('scan.pdf', await scanPdf(browser)), big: put('big.pdf', await textPdf(31)),
    three: put('three.pdf', await textPdf(3)), two: put('two.pdf', await textPdf(2, { word: 'Other' })),
    side: put('side.pdf', await textPdf(2, { rotate: 90 })), photo: put('photo.pdf', await picturePdf()), bad: put('bad.pdf', Buffer.from('not a pdf')),
  };
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function openTool(slug, ...paths) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${slug}: ${m.text()}`); });
  await page.goto(`${home}/${slug === 'index' ? '' : slug}`);
  if (paths.length) {
    await page.setInputFiles('input[type=file]', paths);
    await page.waitForSelector('.work, .drop .error:not(:empty)');
  }
  return page;
}
async function go(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
  const bytes = readFileSync(await d.path());
  await page.waitForSelector('.result:not([hidden])');
  return { name: d.suggestedFilename(), bytes };
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(700); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } };


const dragOn = async (page, x1, y1, x2, y2) => {
  const s = await page.locator('.sheet').boundingBox();
  await page.mouse.move(s.x + x1 * s.width, s.y + y1 * s.height);
  await page.mouse.down();
  await page.mouse.move(s.x + x2 * s.width, s.y + y2 * s.height, { steps: 8 });
  await page.mouse.up();
};
const draw = (bytes, name) => { if (shots) execFileSync('pdftoppm', ['-r', '60', '-png', put(`${name}.pdf`, bytes), join(shots, `out-${name}`)]); };
/** Average brightness of a part of page 1, from 0 (black) to 255. */
const shade = (bytes, x, y, w, h) => {
  const raw = execFileSync('pdftoppm', ['-r', '72', '-gray', '-f', '1', '-l', '1', '-x', x, '-y', y, '-W', w, '-H', h, put(`shade-${++made}.pdf`, bytes)].map(String));
  const px = raw.subarray(raw.length - w * h);
  return px.reduce((a, b) => a + b, 0) / px.length;
};

test('sign: draw and type', async () => {
  const page = await openTool('sign-pdf', files.three);
  await page.waitForSelector('.sheet canvas');
  await page.click('text="Add to page"');
  await page.waitForSelector('.error:not(:empty)');
  const pad = await page.locator('.pad').boundingBox();
  await page.mouse.move(pad.x + 20, pad.y + 30); await page.mouse.down();
  await page.mouse.move(pad.x + 150, pad.y + 70, { steps: 8 }); await page.mouse.up();
  await page.click('text="Add to page"');
  await page.check('[value=type]');
  await page.fill('[name=typed]', 'Sam Perera');
  await page.click('text="Add to page"');
  await page.click('text=/Add today/');
  assert.equal(await page.locator('.thing').count(), 3);
  await shot(page, 'sign');
  const before = shade(readFileSync(files.three), 0, 200, 400, 250);
  const out = (await go(page)).bytes;
  draw(out, 'sign');
  assert.ok(shade(out, 0, 200, 400, 250) < before - 0.2, 'ink is on the page');
});

test('redact removes the text itself and leaves other pages alone', async () => {
  const page = await openTool('redact-pdf', files.three);
  await page.waitForSelector('.sheet canvas');
  await dragOn(page, 0.05, 0.08, 0.7, 0.2);
  await shot(page, 'redact');
  const out = (await go(page)).bytes;
  draw(out, 'redact');
  assert.deepEqual(pagesOf(text(out)), [2, 3]);
  assert.ok(!Buffer.from(await (await PDFDocument.load(out)).save({ useObjectStreams: false })).includes('Page 1'));
  assert.ok(shade(out, 40, 60, 200, 40) < 5, 'the box is black');
});

test('crop', async () => {
  const page = await openTool('crop-pdf', files.three);
  await page.waitForSelector('.sheet canvas');
  await dragOn(page, 0.1, 0.1, 0.6, 0.5);
  const doc = await PDFDocument.load((await go(page)).bytes);
  for (const p of doc.getPages()) { const b = p.getCropBox(); assert.ok(Math.abs(b.width - 200) < 4 && Math.abs(b.height - 240) < 4, JSON.stringify(b)); }
});

test('fill and flatten a form', async () => {
  const page = await openTool('fill-pdf-form', files.form);
  await page.waitForSelector('.answer');
  await page.fill('.answer[title=name]', 'Kamala Silva');
  await page.check('.answer[title=agree]');
  await page.selectOption('.answer[title=city]', 'Kandy');
  await shot(page, 'form');
  const out = (await go(page)).bytes;
  draw(out, 'form');
  const form = (await PDFDocument.load(out)).getForm();
  assert.equal(form.getTextField('name').getText(), 'Kamala Silva');
  assert.equal(form.getCheckBox('agree').isChecked(), true);
  assert.deepEqual(form.getDropdown('city').getSelected(), ['Kandy']);
  const flat = await openTool('flatten-pdf', put('filled.pdf', out));
  const done = (await go(flat)).bytes;
  assert.equal((await PDFDocument.load(done)).getForm().getFields().length, 0);
  assert.match(text(done), /Kamala Silva/);
  const none = await openTool('fill-pdf-form', files.three);
  await none.waitForSelector('text=/no form boxes/');
});

test('extract images', async () => {
  const page = await openTool('extract-images', files.photo);
  const out = await go(page);
  assert.match(out.name, /\.png$/);
  assert.equal(out.bytes.readUInt32BE(16), 1500);
  const none = await openTool('extract-images', files.three);
  await none.click('button.main[type=submit]');
  await none.waitForSelector('.error:not(:empty)');
});

test('PDF to Word, Excel, CSV and PowerPoint', async () => {
  const src = resolve('tests/samples/report.pdf');
  const [word, sheet, csv, slides] = await Promise.all(['pdf-to-word', 'pdf-to-excel', 'csv', 'pdf-to-powerpoint'].map(async (slug) => {
    const page = await openTool(slug === 'csv' ? 'pdf-to-excel' : slug, src);
    if (slug === 'csv') await page.check('[value=csv]');
    return go(page);
  }));
  assert.ok(unzipSync(word.bytes)['word/document.xml'].length > 2000);
  assert.ok(Object.keys(unzipSync(sheet.bytes)).some((n) => /worksheets\/sheet1/.test(n)));
  assert.match(csv.name, /\.(csv|zip)$/);
  assert.ok(Object.keys(unzipSync(slides.bytes)).filter((n) => /slides\/slide\d+\.xml$/.test(n)).length === 2);
});

test('a scan of a table with lines around the cells is read', async () => {
  const rows = [['12.01.2027', '288521', '84,500.00'], ['13.01.2027', '644347', '6,250.75'], ['14.01.2027', '175133', '1,942.30'], ['15.01.2027', '900685', '30,018.60']];
  const page = await context.newPage();
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.setContent(`<style>body{margin:80px;font:26px "Liberation Sans",Arial}td{border:2px solid #444;padding:10px 14px}</style><p>Statement</p><table style="border-collapse:collapse;width:100%">${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`);
  const doc = await PDFDocument.create(), image = await doc.embedPng(await page.screenshot());
  await page.close();
  doc.addPage([595, 432]).drawImage(image, { x: 0, y: 0, width: 595, height: 432 });
  const read = await openTool('scan-to-text', put('table.pdf', await doc.save()));
  await read.click('button.main[type=submit]');
  await read.waitForSelector('textarea:not([hidden])', { timeout: 60000 });
  const found = (await read.inputValue('textarea')).split(/\s+/);
  for (const cell of rows.flat()) assert.ok(found.includes(cell), `${cell} was not read: ${found.join(' ')}`);
  await read.close();
});

test('scan to text and searchable scan', async () => {
  const [read, find] = await Promise.all([openTool('scan-to-text', files.scan), openTool('searchable-pdf', files.scan)]);
  await read.click('button.main[type=submit]');
  await Promise.all([read.waitForSelector('textarea:not([hidden])', { timeout: 60000 }), (async () => {
    const [d] = await Promise.all([find.waitForEvent('download', { timeout: 60000 }), find.click('button.main[type=submit]')]);
    assert.match(text(readFileSync(await d.path())), /Invoice[\s\S]*4512/);
  })()]);
  assert.match(await read.inputValue('textarea'), /Invoice[\s\S]*4512/);
});

test('free limits stop a job that is too big and say what to do', async () => {
  const page = await openTool('pdf-to-word', files.big);
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  assert.match(await page.textContent('.upgrade'), /31 pages.*30/);
  await shot(page, 'limit');
  await page.setInputFiles('input[type=file]', files.three);
  await page.waitForSelector('button.main[type=submit]:enabled');
});

test('Office tools say so when LibreOffice is missing', async () => {
  const page = await openTool('word-to-pdf');
  await page.waitForSelector('text=/not available right now/');
  assert.doesNotMatch(await page.textContent('body'), /LibreOffice|server|\$\{/);
});

test('editor fits a phone screen', async () => {
  for (const slug of ['edit-pdf', 'sign-pdf', 'pricing']) {
    const page = await openTool(slug, ...(slug === 'pricing' ? [] : [files.three]));
    await page.setViewportSize({ width: 375, height: 760 });
    await shot(page, `phone-${slug}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
  }
});

test('nothing went over the network', () => { assert.deepEqual(requests, []); assert.deepEqual(problems, []); });
