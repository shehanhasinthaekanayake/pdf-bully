// Edit PDF, used the way a visitor uses it.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument, PDFName, PDFString, StandardFonts, decodePDFRawStream } from '@cantoo/pdf-lib';
import { arrange, merge } from '../src/js/ops.js';
import { createApp } from '../server/server.mjs';
import { textPdf, picturePdf, scanPdf } from './make-fixtures.mjs';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
let home;
const dir = mkdtempSync(join(tmpdir(), 'pdftools-'));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const put = (name, bytes) => { writeFileSync(join(dir, name), bytes); return join(dir, name); };
let made = 0;
const text = (bytes) => execFileSync('pdftotext', ['-layout', put(`out-${++made}.pdf`, bytes), '-']).toString();
const pagesOf = (t) => [...t.matchAll(/Page (\d+)/g)].map((m) => Number(m[1]));

/** Two pages that share one header, with a hidden copy of some words and a group that is never closed. */
async function sharedPdf() {
  const doc = await PDFDocument.create(), { context: c } = doc, font = await doc.embedFont(StandardFonts.TimesRoman);
  const header = c.register(c.flateStream('BT /F1 18 Tf 20 60 Td (Shared header) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 400, 100], Matrix: [1, 0, 0, 1, 30, 400], Resources: { Font: { F1: font.ref } } }));
  for (let i = 1; i <= 2; i++) {
    const { node } = doc.addPage([500, 600]);
    node.set(PDFName.of('Resources'), c.obj({ Font: { F1: font.ref }, XObject: { Fm: header } }));
    node.set(PDFName.of('Contents'), c.register(c.flateStream(`q /Fm Do q 0.5 0 0 0.5 0 0 cm /Span <</ActualText (Hidden copy ${i})>> BDC BT /F1 40 Tf 60 TL 100 500 Td (Line one ${i}) Tj (Line two) ' ET EMC`)));
  }
  return doc.save();
}

let browser, context, files;
const requests = [], problems = [];

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1100 } });
  await context.route(/googletagmanager|google-analytics/, (r) => r.abort()); // tests are not visits
  context.on('request', (r) => { if (!/^(blob|data):|googletagmanager|google-analytics/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith(home))) requests.push(`${r.method()} ${r.url()}`); });
  context.on('weberror', (e) => problems.push(String(e.error())));
  files = {
    three: put('three.pdf', await textPdf(3)), side: put('side.pdf', await textPdf(1, { rotate: 90 })), scan: put('scan.pdf', await scanPdf(browser)),
    photo: put('photo.pdf', await picturePdf()), shared: put('shared.pdf', await sharedPdf()), long: put('long.pdf', await textPdf(60)), report: join(import.meta.dirname, 'samples/report.pdf'),
  };
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function openTool(slug, ...paths) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) problems.push(`${slug}: ${m.text()}`); });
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



const ready = (page) => page.waitForSelector('.studio[data-ready=true]');
const start = async (file) => { const page = await openTool('edit-pdf', file); await ready(page); return page; };
const pick = async (page, words) => { await page.click(`.spot[aria-label*="${words}"]`); await ready(page); };
const done = async (page) => { await page.keyboard.press('Escape'); await ready(page); };
const tool = (page, name) => page.click(`.tools button:has-text("${name}")`);
const place = async (page, x, y) => { const s = await page.locator('.studio').boundingBox(); return [s.x + x * s.width, s.y + y * s.height]; };
const drag = async (page, x1, y1, x2, y2) => {
  await page.mouse.move(...await place(page, x1, y1));
  await page.mouse.down();
  await page.mouse.move(...await place(page, x2, y2), { steps: 8 });
  await page.mouse.up();
  await ready(page);
};

test('change words that are already there', async () => {
  const page = await start(files.report);
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  await pick(page, 'Quarterly report');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Yearly report 2027');
  await done(page);
  await pick(page, 'Costs were lower');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type(' The team was pleased with this.');
  await done(page);
  await shot(page, 'edit-words');
  const out = text((await go(page)).bytes);
  assert.match(out, /Yearly report 2027/);
  assert.doesNotMatch(out, /Quarterly/);
  assert.match(out, /considerably\. The team\s+was pleased with this\./);
  assert.match(out, /Desk lamp\s+12\s+\$240\.00/);
});

test('looking without changing anything leaves nothing to save', async () => {
  const page = await start(files.report);
  await pick(page, 'Summary');
  await done(page);
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  assert.equal(await page.locator('.thing').count(), 0);
});

test('style for some of the words only', async () => {
  const page = await start(files.three);
  await pick(page, 'Page 1');
  await page.keyboard.press('Home');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.click('[title=Bold]');
  await page.click('[aria-label="Colour #c62828"]');
  await done(page);
  const out = (await go(page)).bytes;
  assert.match(text(out), /Page 1/);
  const names = (await PDFDocument.load(out)).context.enumerateIndirectObjects().map(([, o]) => String(o.get?.(PDFName.of('BaseFont')) ?? ''));
  assert.ok(names.includes('/Helvetica-Bold'));
});

test('a header shared by two pages changes on one page only, and hidden copies of old words go', async () => {
  const page = await start(files.shared);
  await pick(page, 'Shared header');
  await page.keyboard.press('End');
  await page.keyboard.type(' ONE');
  await done(page);
  await pick(page, 'Line one');
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await done(page);
  const [one, two] = text((await go(page)).bytes).split('\f');
  assert.match(one, /Shared header ONE/);
  assert.match(one, /Line one 1!/);
  assert.doesNotMatch(one, /Hidden copy/);
  assert.match(two, /Shared header\s/);
  assert.doesNotMatch(two, /ONE/);
});

test('text, marks, shapes, link, erase, then undo everything', async () => {
  const page = await start(files.three);
  await tool(page, 'Add text');
  await page.mouse.click(...await place(page, 0.2, 0.4));
  await page.keyboard.type('Hello note');
  await page.keyboard.press('Enter');
  await page.keyboard.type('සිංහල line');
  await done(page);
  await tool(page, 'Highlight');
  await drag(page, 0.1, 0.15, 0.6, 0.15);
  await tool(page, 'Draw');
  await drag(page, 0.2, 0.7, 0.8, 0.8);
  await tool(page, 'Shapes');
  await page.click('text="Arrow"');
  await drag(page, 0.8, 0.5, 0.6, 0.6);
  await tool(page, 'Link');
  await drag(page, 0.2, 0.36, 0.5, 0.42);
  await page.fill('.props input', 'example.com');
  await tool(page, 'Erase');
  await drag(page, 0.05, 0.08, 0.7, 0.2);
  await page.setInputFiles('[aria-label="Picture to add"]', { name: 'dot.png', mimeType: 'image/png', buffer: await page.locator('.studio canvas').screenshot() });
  await page.waitForSelector('.thing.image');
  await ready(page);
  assert.equal(await page.locator('.thing').count(), 6, 'the highlight on the erased words went with them');
  await shot(page, 'edit-things');
  const { bytes } = await go(page), out = text(bytes);
  assert.match(out, /Hello note/);
  assert.match(out, /line/);
  assert.deepEqual(pagesOf(out), [2, 3], 'the erased words are gone');
  const links = (await PDFDocument.load(bytes)).getPage(0).node.Annots().asArray();
  assert.equal(links.length, 1);
  for (let i = 0; i < 20 && await page.isEnabled('[title=Undo]'); i++) { await page.click('[title=Undo]'); await ready(page); }
  assert.equal(await page.locator('.thing').count(), 0);
  assert.equal(await page.locator('.spot:visible').count(), 1);
  await page.click('[title=Redo]');
  await ready(page);
  assert.equal(await page.locator('.thing').count(), 1);
});

test('erasing is final: nothing moves the erased area or brings back what was under it, except Undo', async () => {
  const at = (l) => l.evaluate((e) => e.getAttribute('style'));
  let page = await start(files.three);
  await tool(page, 'Add text');
  await page.mouse.click(...await place(page, 0.2, 0.5));
  await page.keyboard.type('Secret note');
  await done(page);
  await tool(page, 'Erase');
  await drag(page, 0.05, 0.08, 0.7, 0.2);
  await drag(page, 0.1, 0.42, 0.7, 0.56);
  await page.click('[aria-label="Colour of the last erased area #000000"]');
  await ready(page);
  assert.equal(await page.locator('.thing.erase').count(), 2);
  assert.equal(await page.locator('.thing.text').count(), 0, 'a note that is wholly erased is gone');
  const was = await at(page.locator('.thing.erase').last());
  await tool(page, 'Change');
  await drag(page, 0.3, 0.5, 0.6, 0.8);
  await drag(page, 0.3, 0.14, 0.6, 0.7);
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.chosen, .thing.erase :is(.handle, .grip)').count(), 0);
  assert.deepEqual([await at(page.locator('.thing.erase').last()), await page.locator('.thing.erase').count()], [was, 2]);
  await shot(page, 'edit-erased');
  // New words on top can still be changed.
  await tool(page, 'Add text');
  await page.mouse.click(...await place(page, 0.3, 0.15));
  await page.keyboard.type('Instead');
  await done(page);
  await page.mouse.click(...await place(page, 0.32, 0.15));
  assert.equal(await page.locator('.thing.text.chosen').count(), 1);
  await done(page);
  const out = text((await go(page)).bytes);
  assert.match(out, /Instead/);
  assert.doesNotMatch(out, /Secret/);
  assert.deepEqual(pagesOf(out), [2, 3]);
  for (let i = 0; i < 3; i++) { await page.click('[title=Undo]'); await ready(page); }
  assert.equal(await page.locator('.thing.text').count(), 1, 'Undo brings the note back');
  // A picture that is partly erased stays where it is. One that is wholly erased is taken out.
  page = await start(files.photo);
  const b = await page.locator('.spot.picture').boundingBox(), box = async (x1, y1, x2, y2) => { await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); await ready(page); };
  await tool(page, 'Erase');
  await box(b.x - 8, b.y - 8, b.x + b.width / 2, b.y + b.height + 8);
  await tool(page, 'Change');
  await box(b.x + b.width * 0.8, b.y + b.height / 2, b.x + b.width * 0.8 + 60, b.y + b.height / 2 - 60);
  assert.equal(await page.locator('.thing').count(), 1, 'the picture did not come along');
  await page.click('[title=Undo]');
  await ready(page);
  assert.equal(await page.locator('.spot.picture:visible').count(), 1);
  await tool(page, 'Erase');
  await box(b.x - 8, b.y - 8, b.x + b.width + 8, b.y + b.height + 8);
  page = await start(put('no-picture.pdf', (await go(page)).bytes));
  assert.equal(await page.locator('.spot.picture').count(), 0, 'the saved page has no picture any more');
});

test('move, copy and delete a picture that is already there', async () => {
  const page = await start(files.photo);
  const b = await page.locator('.spot.picture').boundingBox();
  await page.mouse.move(b.x + 30, b.y + 30);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y - 10, { steps: 5 });
  await page.mouse.up();
  await ready(page);
  const { bytes } = await go(page);
  assert.match(text(bytes), /Caption stays text/);
  assert.ok(bytes.length < readFileSync(files.photo).length * 1.2, 'the picture is not stored twice');
  await page.click('.thing.image');
  await page.click('.props >> text="Delete"');
  await ready(page);
  assert.equal(await page.locator('.thing.image').count(), 0);
  assert.equal(await page.locator('.spot.picture:visible').count(), 0);
});

test('find and replace on every page', async () => {
  const page = await start(files.three);
  await tool(page, 'Find');
  await page.fill('.props input >> nth=0', 'page');
  await page.click('text="Find next"');
  await page.waitForSelector('text="1 of 3"');
  await page.fill('.props input >> nth=1', 'Sheet');
  await page.click('text="Replace all"');
  await page.waitForSelector('text="3 replaced on 3 pages."');
  await ready(page);
  const out = text((await go(page)).bytes);
  assert.deepEqual([...out.matchAll(/Sheet (\d)/g)].map((m) => m[1]), ['1', '2', '3']);
  assert.doesNotMatch(out, /Page/);
});

test('pages: move, turn, copy, delete, blank and from another PDF', async () => {
  const page = await start(files.three);
  await page.click('.now [title="Move page later"]');
  await page.click('.now [title="Copy page"]');
  await ready(page);
  await pick(page, 'Page 1');
  await page.keyboard.press('End');
  await page.keyboard.type('00');
  await done(page);
  await page.click('.now [title="Turn page"]');
  await ready(page);
  await page.click('text="Add blank page"');
  await ready(page);
  await page.setInputFiles('[aria-label="PDF to add"]', files.side);
  await page.waitForFunction(() => document.querySelectorAll('.strip li').length === 6);
  await ready(page);
  await page.click('.strip li:nth-child(6) .thumb');
  await ready(page);
  await page.click('.now [title="Delete page"]');
  await ready(page);
  await shot(page, 'edit-pages');
  const { bytes } = await go(page), out = text(bytes);
  assert.deepEqual(pagesOf(out), [2, 1, 100, 1]);
  assert.deepEqual((await PDFDocument.load(bytes)).getPages().map((p) => p.getRotation().angle), [0, 0, 90, 0, 90]);
});

test('sideways pages can be turned upright and changed', async () => {
  const page = await start(files.side);
  assert.equal(await page.locator('.spot').count(), 0);
  assert.match(await page.textContent('.hint'), /sideways/);
  for (let i = 0; i < 3; i++) { await page.click('.now [title="Turn page"]'); await ready(page); }
  await pick(page, 'Page 1');
  await page.keyboard.press('End');
  await page.keyboard.type('5');
  await done(page);
  const { bytes } = await go(page);
  assert.deepEqual(pagesOf(text(bytes)), [15]);
  assert.equal((await PDFDocument.load(bytes)).getPage(0).getRotation().angle, 0);
});

test('a scan explains itself, and signing works on it', async () => {
  const page = await start(files.scan);
  assert.match(await page.textContent('.hint'), /scan/);
  await tool(page, 'Sign');
  await page.click('text="Add to page"');
  await page.waitForSelector('.error:not(:empty)');
  await page.fill('.props input', 'Sam Perera');
  await page.click('text="Add typed name"');
  await page.waitForSelector('.thing.image');
  await go(page);
});

test('free for long files too, and it fits a phone', async () => {
  const page = await start(files.long);
  await pick(page, 'Page 1');
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await done(page);
  assert.equal(await page.isVisible('.upgrade'), false);
  assert.equal(pagesOf(text((await go(page)).bytes)).length, 60);
  await page.setViewportSize({ width: 375, height: 760 });
  await shot(page, 'edit-phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('text="Pages"');
  assert.equal(await page.isVisible('.strip'), true);
});

test('fills the window and stays still, and Close brings the page back', async () => {
  const page = await start(files.three);
  for (const [width, height] of [[1366, 620], [1920, 950], [900, 700], [375, 667]]) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(150);
    const seen = await page.evaluate(() => {
      const box = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
      return { work: box('.work'), save: box('.panel .main'), desk: box('.desk'), y: scrollY, still: getComputedStyle(document.documentElement).overflowY };
    });
    assert.deepEqual(seen.work, [0, 0, width, height]);
    assert.equal(seen.still, 'hidden');
    assert.ok(seen.save[3] <= height && seen.desk[3] <= height && seen.desk[3] - seen.desk[1] > 200, JSON.stringify(seen));
  }
  await pick(page, 'Page 1');
  await page.keyboard.type('x');
  await done(page);
  page.once('dialog', (d) => d.dismiss());
  await page.click('text="Close"');
  assert.equal(await page.locator('.studio').count(), 1);
  page.once('dialog', (d) => d.accept());
  await page.click('text="Close"');
  await page.waitForSelector('.drop');
  assert.equal(await page.isVisible('.help'), true);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
});

const section = (page, name, n = 0) => page.locator(`.sec[aria-label^="${name}"]`).nth(n);
const slide = async (page, label, value) => {
  await page.locator(`label:has-text("${label}") input`).evaluate((el, v) => { el.value = v; for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); }, value);
  await page.waitForTimeout(100);
  await ready(page);
};
const carry = async (page, from, to, x, y) => {
  const a = await from.boundingBox(), b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + Math.min(8, a.height / 2));
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  await ready(page);
};

test('layout: finds the sections, and looking changes nothing', async () => {
  const page = await start(files.report);
  await tool(page, 'Layout');
  const names = await page.locator('.sec .tag').allTextContents();
  for (const n of ['Title', 'Heading', 'Text', 'List', 'Table', 'Picture']) assert.ok(names.includes(n), n);
  await section(page, 'Table').click();
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  assert.equal(await page.locator('.notice').count(), 0);
});

test('layout: a table moves with its lines, and the rest makes room', async () => {
  const page = await start(files.report);
  await tool(page, 'Layout');
  await carry(page, section(page, 'Table'), section(page, 'Heading: Summary'), 0.5, 0.1);
  await shot(page, 'edit-layout');
  const out = text((await go(page)).bytes);
  assert.ok(out.indexOf('Desk lamp') < out.indexOf('Summary') && out.indexOf('Quarterly report') < out.indexOf('Desk lamp'));
  assert.match(out, /Desk lamp\s+12\s+\$240\.00/);
  assert.equal(out.match(/Desk lamp/g).length, 1);
  await page.click('[title=Undo]');
  await ready(page);
  assert.equal(await page.isDisabled('[title=Undo]'), true);
});

test('layout: side by side, narrower, columns, delete', async () => {
  const page = await start(files.report);
  await tool(page, 'Layout');
  await carry(page, section(page, 'Picture'), section(page, 'Text: The project'), 0.96, 0.5);
  const a = await section(page, 'Picture').boundingBox(), b = await section(page, 'Text: The project').boundingBox();
  assert.ok(a.x > b.x + b.width && Math.abs(a.y - b.y) < 4);
  await page.keyboard.press('Escape');
  await page.click('.props >> text="Two"');
  await page.waitForTimeout(100);
  await ready(page);
  assert.equal(await page.getAttribute('.props button:has-text("Two")', 'aria-pressed'), 'true');
  await section(page, 'List').click();
  await page.keyboard.press('Delete');
  await ready(page);
  const out = text((await go(page)).bytes);
  assert.doesNotMatch(out, /Confirm the budget/);
  for (const w of ['Quarterly report', 'Summary', 'planned', 'Desk lamp', 'centred caption']) assert.ok(out.includes(w), w);
});

test('layout: what does not fit can be squeezed or go to a new page', async () => {
  const page = await start(files.report);
  await tool(page, 'Layout');
  await slide(page, 'Space between', 2.5);
  await slide(page, 'Space between', 1.8);
  await section(page, 'Heading: Summary').click();
  await slide(page, 'Space above', 110);
  assert.equal(await page.isVisible('.notice'), true);
  await page.click('text="Make it fit"');
  await page.waitForTimeout(100);
  await ready(page);
  assert.equal(await page.locator('.notice').count(), 0);
  await page.click('[title=Undo]');
  await ready(page);
  await page.click('text="Move the rest to a new page"');
  await page.waitForFunction(() => document.querySelectorAll('.strip li').length === 3);
  await ready(page);
  const parts = text((await go(page)).bytes).split('\f');
  assert.match(parts[0], /Quarterly report/);
  assert.doesNotMatch(parts[0], /centred caption/);
  assert.match(parts[1], /centred caption/);
  assert.doesNotMatch(parts[1], /Quarterly report/);
});

test('layout: works on a new page with added things', async () => {
  const page = await start(files.three);
  await page.click('text="Add blank page"');
  await ready(page);
  for (const [y, t] of [[0.2, 'First words'], [0.4, 'Second words']]) { await tool(page, 'Add text'); await page.mouse.click(...await place(page, 0.2, y)); await page.keyboard.type(t); await done(page); }
  await tool(page, 'Layout');
  await section(page, 'Text: Second').click();
  await page.click('text="Move up"');
  await page.waitForTimeout(100);
  await ready(page);
  const out = text((await go(page)).bytes).split('\f')[1];
  assert.ok(out.indexOf('Second words') < out.indexOf('First words'));
});

test('layout: website links go along, sections join and split, and turned pages work', async () => {
  const doc = await PDFDocument.create(), font = await doc.embedFont('Helvetica'), p = doc.addPage([400, 500]);
  p.drawText('First paragraph of the page', { x: 40, y: 440, size: 12, font });
  p.drawText('Open the website here', { x: 40, y: 380, size: 12, font });
  p.drawText('Last paragraph of the page', { x: 40, y: 320, size: 12, font });
  p.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [40, 376, 160, 392], Border: [0, 0, 0], A: { S: 'URI', URI: PDFString.of('https://example.com/') } }))]));
  const page = await start(put('link.pdf', await doc.save()));
  await tool(page, 'Layout');
  assert.equal(await page.locator('.sec').count(), 3);
  await section(page, 'Text: Open').click();
  await page.click('text="Move up"');
  await page.waitForTimeout(100);
  await ready(page);
  const { bytes } = await go(page), rect = (await PDFDocument.load(bytes)).getPage(0).node.Annots().lookup(0).lookup(PDFName.of('Rect')).asArray().map((n) => n.asNumber());
  assert.ok(rect[1] > 425 && rect[3] < 460, String(rect));
  await page.close();

  const again = await start(put('link2.pdf', await doc.save()));
  await tool(again, 'Layout');
  await section(again, 'Text: First').click();
  await again.click('text="Join with next"');
  await again.waitForTimeout(100);
  await ready(again);
  assert.equal(await again.locator('.sec').count(), 2);
  await again.click('text="Split up"');
  await again.waitForTimeout(100);
  await ready(again);
  assert.equal(await again.locator('.sec').count(), 3);
  await again.click('.strip [title^="Turn"]');
  await ready(again);
  await tool(again, 'Layout');
  assert.ok(await again.locator('.sec').count() <= 3);
});

test('layout: works on pages made with Create PDF', async () => {
  const page = await context.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(`${home}/create-pdf`);
  await page.click('.layouts [aria-label="Invoice"]');
  await ready(page);
  await tool(page, 'Layout');
  const table = section(page, 'Table'), was = await table.boundingBox();
  assert.match(await table.getAttribute('aria-label'), /Description/);
  await carry(page, table, section(page, 'Text: Your business'), 0.5, 0.1);
  const now = await table.boundingBox();
  assert.ok(now.y < was.y - 50 && now.width < was.width * 0.7);
  await page.click('[title=Undo]');
  await ready(page);
  assert.ok(Math.abs((await table.boundingBox()).width - was.width) < 2);
  await page.close();
});

test('divide: sections beside what is already on a page, freed by hand, and turned pages', async () => {
  const page = await start(files.report);
  await tool(page, 'Divide page');
  assert.equal(await page.isDisabled('[title=Undo]'), true);
  await page.click('text="Add a section in the empty space"');
  await page.waitForTimeout(100);
  await ready(page);
  await page.click('.props [aria-label="Three columns"]');
  await page.waitForTimeout(100);
  await ready(page);
  assert.equal(await page.locator('.part').count(), 3);
  await page.locator('.part').nth(1).dblclick();
  await page.keyboard.type('Middle part');
  await done(page);
  const was = await page.locator('.thing.text').boundingBox();
  await page.mouse.move(was.x + 20, was.y + 8);
  await page.mouse.down();
  await page.mouse.move(was.x + 60, was.y - 60, { steps: 6 });
  await page.mouse.up();
  await done(page);
  assert.equal(await page.locator('.thing.slot').count(), 3, 'an empty box takes its place');
  await shot(page, 'edit-divide');
  await tool(page, 'Divide page');
  await page.locator('.name2').click();
  await page.click('text="Remove this section"');
  await page.waitForTimeout(100);
  await ready(page);
  assert.equal(await page.locator('.part').count(), 0);
  const out = text((await go(page)).bytes);
  assert.ok(out.includes('Middle part') && out.includes('Quarterly report') && out.includes('Desk lamp'));
  await page.close();

  const other = await start(files.three);
  await other.click('text="Add blank page"');
  await ready(other);
  await tool(other, 'Layout');
  await other.click('.props >> text="Divide page"');
  await other.click('text="Divide the whole page"');
  await other.waitForTimeout(100);
  await ready(other);
  await other.click('.strip li.now [title="Turn page"]');
  await ready(other);
  assert.match(await other.textContent('.props'), /Turn the page back/);
  for (let i = 0; i < 3; i++) { await other.click('.strip li.now [title="Turn page"]'); await ready(other); }
  assert.equal(await other.locator('.part').count(), 1);
  await other.click('.strip li.now [title="Copy page"]');
  await other.waitForTimeout(150);
  await ready(other);
  assert.equal(await other.locator('.part').count(), 1);
  await other.close();
});

test('divide: a small section on a big one can be chosen, moved and filled, and lies on top', async () => {
  const page = await start(files.three);
  const go2 = async () => { await page.waitForTimeout(150); await ready(page); };
  const pull = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up(); await go2(); };
  const box = (sel) => page.locator(sel).boundingBox(), big = '.part[aria-label^="Section 1"]', little = '.part[aria-label^="Section 2"]';
  await page.click('text="Add blank page"');
  await go2();
  await tool(page, 'Divide page');
  await page.click('text="Divide the whole page"');
  await go2();
  await page.click('text="Add a box on top"');
  await go2();
  let b;
  // Dragging the box itself moves it. It does not change places with the big one.
  b = await box(little);
  await pull([b.x + 15, b.y + 15], [b.x - 85, b.y + 75]);
  const s = await box(little), g = await box(big);
  assert.ok(s.y > g.y && s.x > g.x && s.x + s.width < b.x + b.width - 50 && s.width === b.width, JSON.stringify([s, g]));
  await page.mouse.click(g.x + g.width - 30, s.y + 20);
  await go2();
  assert.equal(await page.locator(big).getAttribute('aria-pressed'), 'true');
  await page.click('[aria-label="Background #174f8a"]');
  await go2();
  await page.mouse.click(s.x + 20, s.y + 20);
  await go2();
  assert.equal(await page.locator(little).getAttribute('aria-pressed'), 'true');
  await page.click('[aria-label="Background #ffd84a"]');
  await go2();
  await shot(page, 'edit-nested');

  // Under Change the same: first the big one, then the small one on it.
  await tool(page, 'Change');
  await go2();
  const slots = page.locator('.thing.slot');
  await page.mouse.click(g.x + g.width - 30, s.y + 20);
  await go2();
  assert.equal(await slots.nth(0).evaluate((e) => e.classList.contains('chosen')), true);
  await page.mouse.click(s.x + 4, s.y + 4);
  await go2();
  assert.equal(await slots.nth(1).evaluate((e) => e.classList.contains('chosen')), true);
  await page.mouse.click(g.x + g.width - 30, s.y + 20);
  await go2();
  await slots.nth(1).locator('[title=Write]').click();
  await page.keyboard.type('In the small one');
  await done(page);
  // Also when the big one holds a picture and that is chosen.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), slots.nth(0).locator('[title="Add picture"]').click()]);
  await chooser.setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: await page.locator('.studio canvas').first().screenshot() });
  await go2();
  await done(page);
  await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2);
  await go2();
  const w = await box('.thing.text');
  await page.mouse.click(w.x + 12, w.y + w.height / 2);
  await go2();
  assert.equal(await page.locator('.thing.text.chosen').count(), 1);
  const order = await page.evaluate(() => [...document.querySelectorAll('.thing')].filter((e) => !e.classList.contains('chosen')).map((e) => ['shape', 'image', 'text'].find((k) => e.classList.contains(k))));
  assert.deepEqual(order, ['shape', 'image', 'shape'], 'the small yellow box lies over the picture');
  await shot(page, 'edit-nested-2');
  assert.ok(text((await go(page)).bytes).includes('In the small one'));
  await page.close();
});

test('divide: one background behind a split box, readable words, tables that stay in line, and words made to fit', async () => {
  const page = await start(files.three);
  const go2 = async () => { await page.waitForTimeout(150); await ready(page); };
  const press = async (what) => { await page.click(what); await go2(); };
  const write = async (words) => { await page.locator('.panel button').filter({ hasText: /^Write$/ }).first().click(); await page.keyboard.type(words); await done(page); await tool(page, 'Divide page'); await go2(); };
  const pick = async (n) => { await page.locator('.part').nth(n).click({ position: { x: 8, y: 20 } }); await go2(); }, ink = (n) => page.locator('.thing.text span[data-s]').nth(n).evaluate((e) => e.style.color);
  await press('text="Add blank page"');
  await tool(page, 'Divide page');
  await press('text="Divide the whole page"');
  await press('[aria-label="Background #174f8a"]');
  await press('[aria-label="Split above and below: 2 parts"]');
  assert.equal(await page.locator('.thing.shape').count(), 1);
  await write('White on blue');
  assert.match(await ink(0), /255, 255, 255/);
  await pick(1);
  await press('[aria-label="Background #ffd84a"]');
  await write('Black on yellow, with enough words to go on for more than one line, and then some more words after that. ');
  assert.match(await ink(1), /rgb\(0, 0, 0\)/);
  await press('[aria-label="Background #14263a"]');
  assert.match(await ink(1), /255, 255, 255/);

  // The letters get smaller until they fit.
  await page.fill('label:has-text("Height in mm") input', '6');
  await page.keyboard.press('Tab');
  await go2();
  await press('text="Make the letters fit"');
  assert.equal(await page.locator('text="Make the letters fit"').count(), 0);

  await pick(0);
  await page.fill('[aria-label=Columns]', '3');
  await page.fill('[aria-label=Rows]', '4');
  await press('text="Make"');
  assert.equal(await page.locator('.part').count(), 13);
  await page.fill('label:has-text("Width in mm") input', '15');
  await page.keyboard.press('Tab');
  await go2();
  const boxes = await page.locator('.part').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.width)]));
  for (let i = 3; i < 12; i++) assert.deepEqual(boxes[i], boxes[i % 3], 'the columns of all rows are in line');
  assert.ok(Math.abs(boxes[1][1] - boxes[2][1]) <= 1);
  await shot(page, 'edit-table');
  await page.close();
});

test('divide: shapes, links, drawings and words find their place in a part and go along with it', async () => {
  const page = await start(files.three);
  const go2 = async () => { await page.waitForTimeout(150); await ready(page); };
  const press = async (what) => { await page.click(what); await go2(); };
  await press('text="Add blank page"');
  await tool(page, 'Divide page');
  await press('text="Divide the whole page"');
  await press('[aria-label="Split side by side: 2 parts"]');
  const box = (what) => page.locator(what).first().evaluate((e) => { const r = e.getBoundingClientRect(), s = document.querySelector('.sheet').getBoundingClientRect(); return [r.left - s.left, r.top - s.top, r.width, r.height]; });
  const [left, right] = [await box('.part'), await page.locator('.part').nth(1).evaluate((e) => { const r = e.getBoundingClientRect(), s = document.querySelector('.sheet').getBoundingClientRect(); return [r.left - s.left, r.top - s.top, r.width, r.height]; })];
  const close = (a, b, far = 2.5) => a.forEach((v, i) => assert.ok(b[i] === null || Math.abs(v - b[i]) <= far, `${a.map(Math.round)} should be ${b}`));
  const pull = async (x, y, x2, y2, free) => { const s = await page.locator('.sheet').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top]; }); await page.mouse.move(s[0] + x, s[1] + y); await page.mouse.down(); if (free) await page.keyboard.down('Shift'); await page.mouse.move(s[0] + (x + x2) / 2, s[1] + (y + y2) / 2); await page.mouse.move(s[0] + x2, s[1] + y2); const lit = await page.locator('.aim').count(); await page.mouse.up(); if (free) await page.keyboard.up('Shift'); await go2(); return lit; };

  // A box drawn nearly to the edges stands exactly on them.
  await tool(page, 'Shapes');
  assert.equal(await pull(left[0] + 6, left[1] + 5, left[0] + left[2] - 7, left[1] + 80), 1, 'the part lights up');
  close(await box('.thing.shape'), [left[0], left[1], left[2], 80], 6);
  // Carried to the other part it stays inside it. With Shift it goes anywhere.
  await pull(left[0] + 40, left[1], right[0] + 60, right[1] + 120);
  close(await box('.thing.shape'), [right[0], null, right[2], 80], 6);
  await pull(right[0] + 40, (await box('.thing.shape'))[1], right[0] - 10, right[1] + 160, true);
  assert.ok((await box('.thing.shape'))[0] < right[0] - 20);
  await page.click('[aria-label="Undo"]');
  await go2();
  close(await box('.thing.shape'), [right[0], null, right[2], 80], 6);

  // One click with Link takes the whole part, and it follows when the part gets smaller.
  await tool(page, 'Link');
  await pull(left[0] + 50, left[1] + 200, left[0] + 50, left[1] + 200);
  close(await box('.thing.link'), left);
  await tool(page, 'Divide page');
  await page.locator('.part').first().click({ position: { x: 8, y: 150 } });
  await page.fill('label:has-text("Width in mm") input', '25');
  await page.keyboard.press('Tab');
  await go2();
  const small = await box('.part');
  assert.ok(small[2] < left[2] - 10);
  close(await box('.thing.link'), small);

  // One click with Add text writes in the empty part.
  await tool(page, 'Add text');
  await pull(small[0] + 30, small[1] + 200, small[0] + 30, small[1] + 200);
  await page.keyboard.type('In the part');
  await done(page);
  close((await box('.thing.text')).slice(0, 2), small.slice(0, 2), 9);
  await page.close();
});

test('a saved PDF comes back with its parts, unless something else changed it', async () => {
  const go2 = async (page) => { await page.waitForTimeout(150); await ready(page); };
  const page = await start(files.report);
  await pick(page, 'Quarterly report');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Yearly report');
  await done(page);
  await tool(page, 'Divide page');
  await page.click('text="Add a section in the empty space"');
  await go2(page);
  await page.click('[aria-label="Split side by side: 2 parts"]');
  await go2(page);
  await page.click('[aria-label="Background #ffd84a"]');
  await go2(page);
  await page.locator('.panel button, .props button').filter({ hasText: /^Write$/ }).first().click();
  await page.keyboard.type('Made in the first part');
  await done(page);
  const look = (p) => p.locator('.thing').evaluateAll((all) => all.map((e) => `${e.className.replace(/ (baked|chosen)/g, '')} ${['left', 'top', 'width', 'height'].map((k) => parseFloat(e.style[k]).toFixed(1))} ${e.textContent}`).sort());
  const parts = (await look(page)).filter((t) => !t.includes('Yearly')), first = (await go(page)).bytes;
  await page.close();
  assert.match(text(first), /Yearly report/);
  assert.doesNotMatch(text(first), /Quarterly report/);

  // Again and again the same, and what was typed can be changed.
  const second = await start(put('kept.pdf', first));
  assert.deepEqual(await look(second), parts);
  assert.equal(await second.isDisabled('[title=Undo]'), true);
  await tool(second, 'Divide page');
  assert.equal(await second.locator('.part').count(), 2);
  await second.locator('.part').first().dblclick();
  await second.keyboard.press('Control+a');
  await second.keyboard.type('Other words now');
  await done(second);
  await second.click('.strip li.now [title="Turn page"]');
  await ready(second);
  const again = (await go(second)).bytes;
  await second.close();
  assert.match(text(again), /Other words now/);
  assert.doesNotMatch(text(again), /first part/);
  assert.ok(again.length < first.length * 1.2, 'nothing old is left in the file');
  const third = await start(put('kept2.pdf', again));
  assert.equal((await look(third)).length, parts.length);
  for (let i = 0; i < 3; i++) { await third.click('.strip li.now [title="Turn page"]'); await ready(third); }
  await tool(third, 'Divide page');
  assert.equal(await third.locator('.part').count(), 2, 'also on a turned page');
  await third.close();

  // Changed by another program: shown as it is now.
  const doc = await PDFDocument.load(first);
  doc.getPage(0).drawText('Stamped elsewhere', { x: 60, y: 60, size: 12 });
  const other = await start(put('stamped.pdf', await doc.save()));
  assert.equal(await other.locator('.thing').count(), 0);
  assert.equal(await other.locator('.spot[aria-label*="Stamped elsewhere"]').count(), 1);
  assert.equal(await other.locator('.spot[aria-label*="Made in the first part"]').count(), 1);
  await other.close();

  // Other tools take the note out, with everything that only the note knew.
  assert.ok((await PDFDocument.load(first)).getPage(0).node.has(PDFName.of('PieceInfo')));
  for (const out of [await arrange(first, [{ index: 0, turn: 90 }]), await merge([first, first])]) {
    const clean = await PDFDocument.load(out);
    for (const p of clean.getPages()) assert.equal(p.node.has(PDFName.of('PieceInfo')), false);
    assert.equal(clean.context.enumerateIndirectObjects().some(([, o]) => { try { return Buffer.from(o.contents ? decodePDFRawStream(o).decode() : []).toString().includes('"sign"'); } catch { return false; } }), false);
  }
});

test('nothing goes over the network and nothing breaks', () => {
  assert.deepEqual(requests, []);
  assert.deepEqual(problems, []);
});

/** A page as a website prints it: a picture with words on it, a link, an underline and a box with a border. */
async function gardenPdf() {
  const page = await context.newPage();
  await page.setContent(`<style>body{font:14px Georgia,serif;width:640px;margin:0}h1{font:700 28px Arial;margin:10px 0}.hero{position:relative}.hero b{position:absolute;left:30px;top:55px;font:700 26px Arial;color:#fff}.box{background:#e6f0fa;border:1px solid #88a;padding:12px}canvas{display:block;width:640px;height:150px}</style>
    <div class=hero><canvas width=640 height=150></canvas><b>Welcome all</b></div><h1>Garden plan</h1><p>Read more at <a href="https://example.com/garden">our website</a> before you <u>start planting</u> now.</p><div class=box>Water the beds.</div>
    <script>const g = document.querySelector('canvas').getContext('2d'); g.fillStyle = '#14532d'; g.fillRect(0, 0, 640, 150);</script>`);
  const bytes = await page.pdf({ format: 'A4', margin: { top: 40, left: 60 }, printBackground: true });
  await page.close();
  return put('garden.pdf', bytes);
}
/** Works in points of the page, as its first line of words is found. */
async function hands(page) {
  const s = await page.locator('.studio').boundingBox(), at = (x, y) => [s.x + (x / 595) * s.width, s.y + (y / 842) * s.height];
  const drag = async (a, b, c, d) => { await page.mouse.move(...at(a, b)); await page.mouse.down(); await page.mouse.move(...at((a + c) / 2, (b + d) / 2), { steps: 4 }); await page.mouse.move(...at(c, d), { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150); await page.waitForSelector('.studio[data-ready=true]'); };
  const place = async (el) => { const b = await el.boundingBox(); return { x: ((b.x - s.x) * 595) / s.width, y: ((b.y - s.y) * 842) / s.height, w: (b.width * 595) / s.width, h: (b.height * 842) / s.height }; };
  const spot = (words) => place(page.locator(`.spot[aria-label*="${words}"]`).first());
  const color = async (x, y) => page.evaluate(([u, v]) => { const c = document.querySelector('.studio canvas'); return [...c.getContext('2d').getImageData(Math.round(u * c.width), Math.round(v * c.height), 1, 1).data].slice(0, 3); }, [x / 595, y / 842]);
  return { drag, spot, color, tool: (n) => page.click(`.tools button:has-text("${n}")`), click: (x, y) => page.mouse.click(...at(x, y)) };
}
const linksOf = async (bytes) => { const a = (await PDFDocument.load(bytes)).getPage(0).node.Annots(); return a ? a.asArray().map((_, i) => a.lookup(i).lookup(PDFName.of('Rect')).asArray().map((n) => n.asNumber())) : []; };

test('words printed on a picture stay in sight when the picture is moved', async () => {
  const page = await start(await gardenPdf()), { drag, spot, color } = await hands(page), w = await spot('Welcome');
  const white = async () => { let n = 0; for (let x = w.x; x < w.x + w.w; x += 1) if ((await color(x, w.y + w.h * 0.55))[0] > 200) n++; return n; };
  const before = await white();
  assert.ok(before > 5);
  await drag(450, 60, 450, 70);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.waitForSelector('.studio[data-ready=true]');
  assert.ok((await white()) > before * 0.7, 'the words are still on the picture');
  assert.match(text((await go(page)).bytes), /Welcome all/);
});

test('a link, an underline and a highlight go along with their words', async () => {
  const file = await gardenPdf(), was = (await linksOf(readFileSync(file)))[0], page = await start(file), { drag, spot, color, tool, click } = await hands(page), t = await spot('Read more'), y = t.y + t.h / 2;
  await tool('Highlight');
  await drag(t.x - 5, y, t.x + 40, y);
  assert.equal(await page.locator('.thing.mark').count(), 1);
  await tool('Change');
  await click(t.x + 30, y);
  await click(t.x + 30, y); // the first click takes the mark, the second one the words under it
  assert.equal(await page.locator('.thing.mark').count(), 0, 'the mark is part of the words now');
  const h = await page.locator('.thing.chosen .handle').boundingBox(), u = (await page.locator('.studio').boundingBox()).width / 595;
  await page.mouse.move(h.x + 5, h.y + 5);
  await page.mouse.down();
  await page.mouse.move(h.x + 5, h.y + 5 + 300 * u, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.waitForSelector('.studio[data-ready=true]');
  for (let x = t.x; x < t.x + t.w; x += 6) for (let v = t.y; v < t.y + t.h + 2; v += 1) assert.deepEqual(await color(x, v), [255, 255, 255], 'nothing is left at the old place');
  assert.ok((await color(t.x + 12, t.y + 300 + t.h * 0.4))[2] < 160, 'the highlight is at the new place');
  const [now, ...more] = await linksOf((await go(page)).bytes);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(was[1] - now[1] - 300) < 4 && Math.abs(was[0] - now[0]) < 3 && Math.abs(was[2] - now[2]) < 3, `${was} ${now}`);
});

test('what was erased stays away after changing words, turning the page and Layout', async () => {
  let page = await start(await gardenPdf()), hand = await hands(page), t = await hand.spot('Garden plan');
  await hand.click(t.x + 20, t.y + t.h / 2);
  await page.keyboard.press('End');
  await page.keyboard.type(' secret');
  await page.keyboard.press('Escape');
  await hand.tool('Erase');
  await hand.drag(t.x + t.w * 1.02, t.y - 2, t.x + t.w * 2, t.y + t.h + 2);
  let out = text((await go(page)).bytes);
  assert.match(out, /Garden plan/);
  assert.doesNotMatch(out, /secret/);

  page = await start(await gardenPdf());
  hand = await hands(page);
  await hand.tool('Erase');
  await hand.drag(300, 20, 420, 160);
  await hand.tool('Layout');
  await page.waitForSelector('.sec');
  await hand.drag(460, 60, 460, 330);
  await page.waitForTimeout(300);
  await page.waitForSelector('.studio[data-ready=true]');
  const green = async (x) => { for (let y = 5; y < 800; y += 4) { const [r, g, b] = await hand.color(x, y); if (r < 60 && g > 60 && g < 110 && b < 80) return true; } return false; };
  assert.ok(await green(250), 'the picture is there');
  assert.ok(!(await green(360)), 'without the erased part');
  await hand.tool('Change');
  await page.click('.now [title^="Turn"]');
  await page.waitForTimeout(300);
  await page.waitForSelector('.studio[data-ready=true]');
  assert.equal(await page.locator('.spot.picture:visible').count(), 0, 'nor can it be moved after turning the page');
});
