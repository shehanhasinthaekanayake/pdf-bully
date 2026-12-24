// Split and name, colour pages, old Sinhala and Tamil fonts, missing pages and totals: the thinking, and then the way a visitor uses them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument, PDFName, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { fromUnicode as toFm } from 'legacy-fonts-to-unicode/fmabhaya';
import { fromUnicode as toBamini } from 'legacy-fonts-to-unicode/bamini';
import { createApp } from '../server/server.mjs';
import { withoutLabel, group, fileName, unique, ranges } from '../src/js/names.js';
import { convert, guess } from '../src/js/old-fonts.js';
import { numbers, gaps } from '../src/js/page-order.js';
import { amount, checkTotals, kindOf } from '../src/js/totals.js';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
const dir = mkdtempSync(join(tmpdir(), 'pdfrare-'));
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

async function openTool(slug, path) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${slug}: ${m.text()}`); });
  await page.goto(`${home}/${slug}`);
  await page.setInputFiles('input[type=file]', path);
  await page.waitForSelector('.work, .drop .error:not(:empty)');
  return page;
}
const ready = (page) => page.waitForSelector('button.main[type=submit]:enabled', { timeout: 30000 });
async function go(page) {
  await ready(page);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
  const bytes = readFileSync(await d.path());
  await page.waitForSelector('.result:not([hidden])');
  return { name: d.suggestedFilename(), bytes, note: await page.textContent('.result') };
}
async function look(page) {
  await ready(page);
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.result:not([hidden])', { timeout: 60000 });
  return { note: await page.textContent('.result'), list: await page.locator('.findings li > p').allTextContents() };
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(900); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } };
const load = (b) => PDFDocument.load(b, { updateMetadata: false });
async function build(pages, size = [595, 842]) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const draw of pages) { const p = doc.addPage(size); draw(p, (text, x, y, s = 11, more) => p.drawText(text, { x, y, size: s, font, ...more }), font); }
  return doc.save();
}

/** Drags a box on the page picture. Places are parts of the page from 0 to 1. */
async function box(page, x1, y1, x2, y2) {
  await page.waitForSelector('.sheet canvas');
  await page.locator('.sheet').scrollIntoViewIfNeeded();
  const r = await page.locator('.sheet').boundingBox();
  await page.mouse.move(r.x + r.width * x1, r.y + r.height * y1);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * x2, r.y + r.height * y2, { steps: 4 });
  await page.mouse.up();
}

// ---------- the thinking ----------

test('names: groups, labels and safe file names', () => {
  assert.deepEqual(withoutLabel(['Name: Kasun', 'Name: Nimali Perera', '']), ['Kasun', 'Nimali Perera', '']);
  assert.deepEqual(withoutLabel(['Dr: Kasun', 'Nimali']), ['Dr: Kasun', 'Nimali']);
  const texts = ['', 'A', 'a', '', 'B', 'A'];
  assert.deepEqual(group(texts, 'change').map((g) => g.pages), [[0], [1, 2, 3], [4], [5]]);
  assert.deepEqual(group(texts, 'same').map((g) => g.pages), [[0], [1, 2, 3, 5], [4]]);
  assert.equal(group(texts, 'every').length, 6);
  assert.equal(fileName(' INV/2026:001*? '), 'INV-2026 001');
  assert.equal(fileName('con'), 'con-1');
  assert.equal(fileName('../../x'), '-..-x');
  assert.equal(fileName('නිමල් පෙරේරා.'), 'නිමල් පෙරේරා');
  assert.deepEqual(unique(['A', 'a', 'A', 'A (2)']), ['A', 'a (2)', 'A (3)', 'A (2) (2)']);
  assert.equal(ranges([0, 1, 2, 5]), '1-3, 6');
});

test('old fonts: known words, and guessing the kind', () => {
  assert.equal(convert('Y%S ,xld', 'fm'), 'ශ්‍රී ලංකා');
  assert.equal(convert('jkf;', 'bamini').length > 0, true);
  assert.equal(convert('jkpo;', 'bamini'), 'தமிழ்');
  assert.equal(convert([...'Y%S'].map((c) => String.fromCharCode(c.charCodeAt(0) + 0xf000)).join(''), 'fm'), 'ශ්‍රී');
  const si = 'ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය අධ්‍යාපන අමාත්‍යාංශය පාසල් ළමුන් සඳහා නව චක්‍රලේඛය නිකුත් කරයි', ta = 'இலங்கை கல்வி அமைச்சு பாடசாலை மாணவர்களுக்கான புதிய சுற்றறிக்கை வெளியிடப்பட்டுள்ளது';
  assert.equal(convert(toFm(si), 'fm'), si.normalize('NFC'));
  assert.equal(convert(toBamini(ta), 'bamini'), ta.normalize('NFC'));
  assert.equal(guess('ABCDEF+FMAbhaya', 'x'), 'fm');
  assert.equal(guess('DL-Manel-bold.', 'x'), 'dl');
  assert.equal(guess('Bamini', 'x'), 'bamini');
  assert.equal(guess('T1', toFm(si)), 'fm');
  assert.equal(guess('T1', toBamini(ta)), 'bamini');
  assert.equal(guess('Arial', 'The invoice for McDonald, e.g. iPhone 5s, was sent to info@example.com; please see www.example.com/a?b=c for the price.'), 'none');
  assert.equal(guess('Times', 'Ministry of Education circular number 12 of 2026 to all principals'), 'none');
});

const sheet = (n, more = []) => ({ width: 600, height: 800, words: [...(n === null ? [] : [{ text: String(n), x: 290, y: 770, w: 12, h: 10 }]), { text: '2026', x: 500, y: 20, w: 30, h: 10 }, { text: '17', x: 200, y: 400, w: 12, h: 10 }, ...more] });
const found = (list) => gaps(numbers(list.map((n) => sheet(n)))).map((p) => p.text);
test('page numbers: gaps, order, covers and numbers that are not page numbers', () => {
  assert.deepEqual(found([1, 2, 3, 4, 5]), []);
  assert.deepEqual(found([1, 2, 4, 5, 6]), ['Page 3 is missing.']);
  assert.deepEqual(found([1, 2, 5, 6, 7]), ['Pages 3 and 4 are missing.']);
  assert.deepEqual(found([null, null, 1, 2, 3, 4]), []);
  assert.deepEqual(found([null, 2, 3, 4]), []);
  assert.deepEqual(found([3, 4, 5, 6]), ['The first number is 3, so 2 pages before it may be missing.']);
  assert.deepEqual(found([1, 2, null, 4, 5]), []);
  assert.deepEqual(found([1, 2, null, 5, 6]), ['A page may be missing between number 2 and number 5.']);
  assert.deepEqual(found([1, 2, 4, 3, 5, 6]), ['Page number 3 comes after 4, so it is in the wrong place.']);
  assert.deepEqual(found([null, null, null, null]), []);
  const of = (n) => ({ width: 600, height: 800, words: ['Page', n, 'of', 6].map((t, i) => ({ text: String(t), x: 250 + i * 30, y: 770, w: 20, h: 10 })) });
  assert.deepEqual(gaps(numbers([1, 2, 3, 4].map(of))).map((p) => p.text), ['The pages say there are 6, but the last number is 4.']);
});

test('totals: reading amounts and labels', () => {
  for (const [t, v] of [['Rs. 1,250.00', 1250], ['1,500/=', 1500], ['(50.00)', -50], ['-20', -20], ['1.250,50 €', 1250.5], ['12,50', 12.5], ['$1,000', 1000], ['3 hrs', 3], ['12,50,000.00', 1250000]]) assert.equal(amount(t)?.value, v, t);
  for (const t of ['2026-12-23', '10/5', 'INV001', '0771234567', '12.5.2026', 'abc', '']) assert.equal(amount(t), null, t);
  for (const [t, k] of [['Subtotal', 'total'], ['Grand Total (LKR)', 'total'], ['VAT 18%', 'plus'], ['Discount 10%', 'minus'], ['Balance due', 'total'], ['Total incl. VAT', 'total'], ['Less: Advance', 'minus'], ['Total discount', 'minus'], ['Garden work', 'item'], ['Opening balance', 'item'], ['Taxable amount', 'aside']]) assert.equal(kindOf(t), k, t);
});

const run = (text, x, y, w = text.length * 5.5) => ({ text, x, y, w, size: 10 });
const bill = (rows) => [{ runs: rows.flatMap((r, i) => r.map((t, c) => { const w = t.length * 5.5; return t && run(t, c ? [0, 330, 420, 540][c] - w : 50, 100 + i * 20, w); }).filter(Boolean)) }];
const HEAD = ['Description', 'Qty', 'Price', 'Amount'];
const wrong = (rows) => { const r = checkTotals(bill(rows)); return [r.count, ...r.wrong.map((w) => `${w.label}:${w.shown}>${w.expected}`)]; };
test('totals: right and wrong sums', () => {
  const good = [['Invoice No', '', '', '1005'], HEAD, ['Paint', '4', '1,250.00', '5,000.00'], ['Brushes', '10', '85.50', '855.00'], ['Labour', '2', '3,000.00', '6,000.00'], ['Subtotal', '', '', '11,855.00'], ['Discount 10%', '', '', '-1,185.50'], ['VAT 18%', '', '', '1,920.51'], ['Total', '', '', '12,590.01']];
  assert.deepEqual(wrong(good), [7]);
  const change = (row, col, v) => good.map((r, i) => (i === row ? r.map((c, k) => (k === col ? v : c)) : r));
  assert.deepEqual(wrong(change(3, 3, '885.00')), [7, 'Brushes:885.00>855.00', 'Subtotal:11,855.00>11,885.00']);
  assert.deepEqual(wrong(change(8, 3, '12,950.01')), [7, 'Total:12,950.01>12,590.01']);
  assert.deepEqual(wrong(change(7, 3, '1,820.51'))[1], 'VAT 18%:1,820.51>1,920.51');
  // Only descriptions and amounts, with a paid part.
  assert.deepEqual(wrong([['Item', '', '', 'Amount'], ['Design', '', '', '500'], ['Hosting', '', '', '120'], ['Total', '', '', '620'], ['Paid', '', '', '200'], ['Balance due', '', '', '420']]), [2]);
  assert.deepEqual(wrong([['Item', '', '', 'Amount'], ['Design', '', '', '500'], ['Hosting', '', '', '120'], ['Total', '', '', '620'], ['Paid', '', '', '200'], ['Balance due', '', '', '440']]), [2, 'Balance due:440>420']);
  // A payslip: gross less deductions.
  assert.deepEqual(wrong([['Earnings', '', '', 'Amount'], ['Basic', '', '', '80,000.00'], ['Overtime', '', '', '12,500.00'], ['Gross pay', '', '', '92,500.00'], ['EPF', '', '', '6,400.00'], ['Loan', '', '', '5,000.00'], ['Total deductions', '', '', '11,400.00'], ['Net pay', '', '', '81,100.00']]), [3]);
  assert.deepEqual(wrong([['A letter with', '', '', '2026'], ['no sums', '', '', '17']]), [0]);
});

// ---------- the way a visitor uses them ----------

test('split and name: one box, a file for each person', async () => {
  const people = ['Kasun Perera', 'Kasun Perera', 'Nimali Silva', null, 'A/B Holdings', 'Kasun Perera'];
  const file = put('payslips.pdf', await build(people.map((name, i) => (p, t) => { t('Payslip', 50, 780, 20); if (name) t(`Name: ${name}`, 50, 740, 12); t(`Net pay ${1000 + i}`, 50, 500); })));
  const page = await openTool('split-and-name-pdf', file);
  assert.match(await page.textContent('.panel'), /Drag a box round the name/);
  await box(page, 0.05, 0.1, 0.6, 0.135);
  await ready(page);
  await page.waitForSelector('.names li');
  assert.deepEqual(await page.locator('.names input').evaluateAll((a) => a.map((i) => i.value)), ['Kasun Perera', 'Nimali Silva', 'A-B Holdings', 'Kasun Perera (2)']);
  assert.deepEqual(await page.locator('.names li span').allTextContents(), ['pages 1-2', 'pages 3-4', 'page 5', 'page 6']);
  await shot(page, 'split-and-name');
  await page.check('[value=same]');
  await page.waitForFunction(() => document.querySelectorAll('.names li').length === 3);
  await page.fill('[name=extra]', 'March 2026');
  await page.locator('.names input').nth(1).fill('Nimali S');
  const { name, bytes, note } = await go(page);
  assert.match(name, /payslips-by-name\.zip$/);
  const files = unzipSync(bytes);
  assert.deepEqual(Object.keys(files), ['Kasun Perera March 2026.pdf', 'Nimali S March 2026.pdf', 'A-B Holdings March 2026.pdf']);
  assert.deepEqual(await Promise.all(Object.values(files).map(async (f) => (await load(f)).getPageCount())), [3, 2, 1]);
  assert.match(note, /1 page had no words in the box/);
  await box(page, 0.6, 0.6, 0.9, 0.7);
  await page.waitForSelector('.panel .error:not(:empty)');
  assert.match(await page.textContent('.panel .error'), /no words in this box/);
  await page.close();
});

test('colour pages: finds them, counts the cost, and keeps sheets together', async () => {
  const black = (p, t) => { for (let i = 0; i < 30; i++) t('Plain black words on a page, nothing else to see here.', 50, 780 - i * 20); };
  const logo = (p, t) => { black(p, t); p.drawRectangle({ x: 500, y: 790, width: 30, height: 30, color: rgb(0.8, 0.1, 0.1) }); };
  const chart = (p, t) => { black(p, t); p.drawRectangle({ x: 50, y: 50, width: 400, height: 250, color: rgb(0.1, 0.4, 0.8) }); };
  const file = put('report.pdf', await build([black, chart, black, black, logo, black, black]));
  const page = await openTool('find-colour-pages', file);
  await ready(page);
  const names = async () => (await page.locator('.name').allTextContents()).map((t) => (/, colour/.test(t) ? 'C' : '-')).join('');
  assert.equal(await names(), '-C--C--');
  await page.fill('[name=colour]', '40');
  await page.fill('[name=plain]', '5');
  assert.match(await page.textContent('.sums'), /2 colour pages, 5 black and white.*Colour: 2, 5.*Cost: 105\.00.*280\.00, so you save 175\.00/);
  await page.selectOption('[name=least]', 'some');
  assert.equal(await names(), '-C-----');
  await page.click('.thumb >> nth=4');
  assert.equal(await names(), '-C--C--');
  await page.check('[name=both]');
  assert.match(await page.textContent('.sums'), /Colour: 1-2, 5-6/);
  assert.equal(await page.locator('.name').first().textContent(), 'Page 1, goes with page 2');
  await shot(page, 'colour-pages');
  const files = unzipSync((await go(page)).bytes);
  assert.deepEqual(await Promise.all(Object.entries(files).map(async ([n, f]) => [n.replace(/^\d+-/, ''), (await load(f)).getPageCount()])), [['report-colour.pdf', 4], ['report-black-and-white.pdf', 3]]);
  await page.close();
  const none = await openTool('find-colour-pages', put('plain.pdf', await build([black, black])));
  assert.match((await look(none)).note, /No page has colour/);
  await none.close();
});

/** Pages as pictures, like a scan. tint colours the paper. */
async function scan(pages, tint = '#fff') {
  const p = await browser.newPage({ viewport: { width: 900, height: 1270 } }), doc = await PDFDocument.create();
  for (const { html, turn = 0 } of pages) {
    await p.setContent(`<body style="margin:0;background:${tint}"><div style="box-sizing:border-box;width:900px;height:1270px;padding:80px;font:24px/1.6 Georgia;position:relative;transform:rotate(${turn}deg)">${html}</div>`);
    doc.addPage([595, 842]).drawImage(await doc.embedJpg(await p.screenshot({ type: 'jpeg', quality: 85 })), { x: 0, y: 0, width: 595, height: 842 });
  }
  await p.close();
  return doc.save();
}

test('colour pages: old yellow paper in a scan is not colour', async () => {
  const words = '<p>The minutes of the meeting were read and approved by all members present.</p>'.repeat(6);
  const page = await openTool('find-colour-pages', put('yellow.pdf', await scan([{ html: words }, { html: `${words}<div style="width:200px;height:200px;background:#1c5fc4"></div>` }], '#f3e6c4')));
  await ready(page);
  assert.deepEqual(await page.locator('.name').allTextContents(), ['Page 1, black and white', 'Page 2, colour']);
  await page.close();
});

/** Text stored the way old fonts store it. The font is only named like the old one. */
async function oldFont(lines) {
  const doc = await PDFDocument.create(), page = doc.addPage([595, 842]);
  const fonts = new Map();
  for (const [i, [name, text]] of lines.entries()) {
    if (!fonts.has(name)) fonts.set(name, await doc.embedFont(StandardFonts.TimesRoman, { customName: name }));
    page.drawText(text, { x: 50, y: 780 - i * 24, size: 12, font: fonts.get(name) });
  }
  await doc.flush();
  let n = 0;
  for (const f of fonts.keys()) { const font = [...doc.context.enumerateIndirectObjects()].filter(([, o]) => o.get?.(PDFName.of('Type')) === PDFName.of('Font'))[n++][1]; font.set(PDFName.of('BaseFont'), PDFName.of(f)); }
  return doc.save();
}

test('old fonts: Sinhala, Tamil and English in one PDF', async () => {
  const si = 'ශ්‍රී ලංකා අධ්‍යාපන අමාත්‍යාංශය', ta = 'இலங்கை கல்வி அமைச்சு';
  const page = await openTool('fix-sinhala-tamil-fonts', put('circular.pdf', await oldFont([['ABCDEF+FMAbhaya', toFm(si)], ['Bamini', toBamini(ta)], ['Times-Roman', 'Circular No. 12 of 2026']])));
  await ready(page);
  assert.deepEqual(await page.locator('.fonts > label small').allTextContents(), [si, ta]);
  await shot(page, 'old-fonts');
  await page.click('button.main[type=submit]');
  await page.waitForSelector('textarea:not([hidden])');
  assert.equal(await page.inputValue('textarea'), `${si}\n${ta}\nCircular No. 12 of 2026`);
  await shot(page, 'old-fonts-done');
  await page.selectOption('.fonts > label:first-of-type select', 'none');
  await page.click('button.main[type=submit]');
  await page.waitForFunction((t) => document.querySelector('textarea').value.startsWith(t), toFm(si));
  await page.close();
  const plain = await openTool('fix-sinhala-tamil-fonts', put('english.pdf', await build([(p, t) => t('A normal English letter with nothing to fix in it.', 50, 700)])));
  await plain.waitForSelector('.fonts select');
  assert.match(await plain.textContent('.fonts'), /did not find old/);
  assert.equal(await plain.isDisabled('button.main[type=submit]'), true);
  await plain.close();
});

const chapters = ['Rice is grown in two seasons each year in most dry zone districts of the island.', 'The harbour was made deeper so that larger ships could enter at any hour.', 'Tea factories in the hills buy green leaf from thousands of small growers.', 'Students travel by train because the coastal line runs close to the campus.', 'A new bridge over the river cut the journey to the hospital by half an hour.', 'Fishermen check the weather report before they leave the beach at night.'];

test('missing pages: a PDF with text', async () => {
  const at = (n, i, more = {}) => (p, t) => { t(chapters[i], 50, 700); t(`${n}`, 295, 30); if (more.rotate) p.setRotation(degrees(more.rotate)); };
  const page = await openTool('find-missing-pages', put('book.pdf', await build([at(1, 0), at(2, 1), at(2, 1), at(5, 2), at(6, 3, { rotate: 180 }), () => {}, at(8, 4)])));
  const { note, list } = await look(page);
  assert.deepEqual(list, ['Page 3 of the file looks like a repeat of page 2.', 'Pages 3 and 4 are missing.', 'Page 5 of the file is upside down.', 'Page 6 of the file is empty.']);
  assert.match(note, /4 things to check/);
  await shot(page, 'missing-pages');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=Save with pages the right way up')]);
  assert.deepEqual((await load(readFileSync(await d.path()))).getPages().map((p) => p.getRotation().angle), [0, 0, 0, 0, 0, 0, 0]);
  await page.close();
});

test('missing pages: a scan', async () => {
  const leaf = (n, i, turn) => ({ turn, html: `${`<p>${chapters[i]}</p>`.repeat(3)}<p>${chapters[(i + 2) % 6]}</p><div style="position:absolute;bottom:50px;left:0;width:100%;text-align:center">${n}</div>` });
  const page = await openTool('find-missing-pages', put('scan.pdf', await scan([leaf(1, 0), leaf(2, 1), leaf(4, 2), leaf(5, 3, 180), leaf(5, 3), leaf(6, 4)])));
  const { note, list } = await look(page);
  assert.match(note, /read on 6 of 6 pages/);
  assert.deepEqual(list, ['Page 3 is missing.', 'Page 4 of the file is upside down.', 'Page 5 of the file looks like a repeat of page 4.']);
  await page.close();
  const good = await openTool('find-missing-pages', put('good.pdf', await scan([leaf(1, 0), leaf(2, 1), leaf(3, 2)])));
  assert.match((await look(good)).note, /No problems found.*read on 3 of 3/);
  await good.close();
});

test('totals: marks the wrong sums on a copy', async () => {
  const table = (rows) => build([(p, t, font) => {
    t('Invoice', 50, 780, 22); t('Date 23.12.2026', 50, 755);
    rows.forEach((r, i) => r.forEach((c, k) => { if (c) t(c, k ? [0, 330, 430, 545][k] - font.widthOfTextAtSize(c, 11) : 50, 700 - i * 22); }));
    t('Thank you for your business. Payment within 30 days.', 50, 80);
  }]);
  const rows = [HEAD, ['Cement bags', '12', '2,150.00', '25,800.00'], ['Steel bars', '8', '1,900.00', '15,200.00'], ['Transport to site', '1', '4,500.00', '4,500.00'], ['Subtotal', '', '', '45,500.00'], ['VAT 18%', '', '', '8,190.00'], ['Total', '', '', 'Rs. 54,690.00']];
  const page = await openTool('check-invoice-totals', put('bill.pdf', await table(rows)));
  const { bytes, note } = await go(page);
  assert.match(note, /1 sum to check.*6 sums checked/);
  assert.deepEqual(await page.locator('.findings li').allTextContents(), ['Page 1, Total: it says 54,690.00, but the sum is 53,690.00. That is 1,000.00 off.']);
  assert.equal((await load(bytes)).getPageCount(), 1);
  await shot(page, 'totals');
  await page.close();
  rows[6][3] = 'Rs. 53,690.00';
  const right = await openTool('check-invoice-totals', put('right.pdf', await table(rows)));
  assert.match((await look(right)).note, /All 6 sums are right/);
  await right.close();
  const letter = await openTool('check-invoice-totals', put('letter.pdf', await build([(p, t) => { t('Dear Sir, the total is known to all.', 50, 700); t('Call 0771234567 before 17 May 2026', 50, 680); }])));
  assert.match((await look(letter)).note, /No sums found/);
  await letter.close();
});

test('scans get a helpful message, and phones have no sideways scrolling', async () => {
  const picture = put('picture.pdf', await scan([{ html: '<p>Total 500</p>' }]));
  for (const slug of ['check-invoice-totals', 'split-and-name-pdf', 'fix-sinhala-tamil-fonts']) {
    const page = await openTool(slug, picture);
    if (slug === 'split-and-name-pdf') await box(page, 0.1, 0.1, 0.5, 0.3);
    if (slug === 'check-invoice-totals') { await ready(page); await page.click('button.main[type=submit]'); }
    await page.waitForSelector('.panel .error:not(:empty)');
    assert.match(await page.textContent('.panel .error'), /probably a scan/);
    await page.close();
  }
  const file = put('phone.pdf', await build([(p, t) => t('Name One', 50, 780), (p, t) => t('Name Two', 50, 780)]));
  for (const slug of ['split-and-name-pdf', 'find-colour-pages', 'fix-sinhala-tamil-fonts', 'find-missing-pages', 'check-invoice-totals']) {
    const page = await openTool(slug, file);
    await page.setViewportSize({ width: 375, height: 760 });
    if (slug === 'split-and-name-pdf') { await box(page, 0.02, 0.03, 0.6, 0.12); await page.waitForSelector('.names li'); }
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
    await shot(page, `phone-${slug}`);
    await page.close();
  }
  assert.deepEqual(problems, []);
});
