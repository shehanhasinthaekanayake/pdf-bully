// Fonts and languages, used the way a visitor uses them. Needs the internet the first time, to get the fonts.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { arrange } from '../src/js/ops.js';
import { createApp } from '../server/server.mjs';
import { createFonts } from '../server/fonts.mjs';
import { textPdf } from './make-fixtures.mjs';

const compress = createRequire(import.meta.url)('wawoff2/compress.js');
const dir = mkdtempSync(join(tmpdir(), 'pdffonts-')), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp({ siteUrl: '', office: null, dataDir: process.env.FONT_CACHE || dir });
const put = (name, bytes) => { writeFileSync(join(dir, name), bytes); return join(dir, name); };
const arimo = readFileSync('node_modules/@expo-google-fonts/arimo/400Regular/Arimo_400Regular.ttf');
let browser, context, home, one, form;
const outside = [], problems = [];

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1000 } });
  await context.route(/googletagmanager|google-analytics/, (r) => r.abort()); // tests are not visits
  context.on('request', (r) => { if (!/^(blob|data):|googletagmanager|google-analytics/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith(home))) outside.push(r.url()); });
  context.on('weberror', (e) => problems.push(String(e.error())));
  one = put('one.pdf', await textPdf(1));
  const doc = await PDFDocument.create(), page = doc.addPage([400, 300]), f = doc.getForm();
  f.createTextField('name').addToPage(page, { x: 30, y: 220, width: 300, height: 26 });
  const notes = f.createTextField('notes');
  notes.enableMultiline();
  notes.addToPage(page, { x: 30, y: 60, width: 300, height: 120 });
  form = put('form.pdf', await doc.save());
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function open(slug, file) {
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) problems.push(`${slug}: ${m.text()}`); });
  await page.goto(`${home}/${slug}`);
  await page.setInputFiles('input[type=file]', file);
  await page.waitForSelector('.work');
  return page;
}
async function go(page) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('button.main[type=submit]')]);
  return readFileSync(await d.path());
}
/** Words and font names in a PDF. */
async function look(bytes) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }), view = await task.promise, { items } = await (await view.getPage(1)).getTextContent();
  const doc = await PDFDocument.load(bytes), names = new Set();
  for (const [, o] of doc.context.enumerateIndirectObjects()) { const n = o.get?.(PDFName.of('BaseFont')); if (n) names.add(String(n).replace(/^\/([A-Z]{6}\+)?/, '')); }
  await task.destroy();
  return { text: items.map((i) => i.str).join(' '), names: [...names] };
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(600); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } };
async function pick(page, words, name) {
  await page.click('.fontpick input[role=combobox]');
  await page.fill('.fontpick input[role=combobox]', words);
  await page.click(`.fontlist [role=option]:has(span:text-is("${name}")), .fontlist [role=option]:has(span:has-text("${name}"))`);
  await page.waitForFunction((n) => document.querySelector('.fontpick input[role=combobox]').value === n && !document.querySelector('.fontpick .status').textContent, name);
}
const has = (names, want) => assert.ok(names.some((n) => n.includes(want)), `${want} in ${names}`);

test('header and footer takes a searched font and other languages', async () => {
  const page = await open('header-and-footer', one);
  await pick(page, 'lobster', 'Lobster');
  await page.fill('[name=top]', 'Lovely title');
  await page.fill('[name=bottom]', 'ශ්‍රී ලංකාව');
  await shot(page, 'header');
  const { text, names } = await look(await go(page));
  assert.match(text, /Lovely title/);
  has(names, 'Lobster');
  has(names, 'NotoSansSinhala');
  assert.match(text, /ශ්‍රී\s+ලං\s*කා\s*ව/);
  await page.close();
});

test('watermark, page numbers and forms', async () => {
  const mark = await open('watermark-pdf', one);
  await mark.fill('[name=text]', 'مسودة');
  await shot(mark, 'watermark');
  has((await look(await go(mark))).names, 'NotoSansArabic');
  const numbers = await open('add-page-numbers', one);
  await pick(numbers, 'Merriweather', 'Merriweather');
  has((await look(await go(numbers))).names, 'Merriweather');
  const fill = await open('fill-pdf-form', form);
  await fill.waitForSelector('.answer');
  await fill.fill('.answer[title=name]', 'வணக்கம் Kumar');
  await fill.fill('.answer[title=notes]', 'שלום עולם, זה טקסט ארוך שצריך לעבור לשורה הבאה כדי להיכנס לתיבה\nSecond line');
  const bytes = await go(fill);
  if (shots) writeFileSync(join(shots, 'form.pdf'), bytes);
  const { names } = await look(bytes);
  has(names, 'NotoSansTamil');
  has(names, 'NotoSansHebrew');
  assert.equal((await PDFDocument.load(bytes)).getForm().getTextField('name').getText(), 'வணக்கம் Kumar');
  for (const p of [mark, numbers, fill]) await p.close();
});

const ready = (page) => page.waitForSelector('.studio[data-ready=true]', { timeout: 60000 });
test('the editor types in a searched font, in any language, and can change it again', async () => {
  const page = await open('edit-pdf', one);
  await ready(page);
  await page.click('.tools button:has-text("Add text")');
  const s = await page.locator('.studio').boundingBox();
  await page.mouse.click(s.x + s.width * 0.3, s.y + s.height * 0.5);
  await pick(page, 'pacifico', 'Pacifico');
  await page.keyboard.type('Hello ');
  await page.keyboard.insertText('مرحبا بالعالم');
  await page.waitForTimeout(1500);
  await shot(page, 'editor');
  await page.keyboard.press('Escape');
  await ready(page);
  await shot(page, 'editor-after');
  const bytes = await go(page), { names } = await look(bytes);
  has(names, 'Pacifico');
  has(names, 'NotoSansArabic');
  await page.close();

  // Another tool takes out the note of the editor, so the words are read from the page itself.
  const again = await open('edit-pdf', put('again.pdf', await arrange(bytes, [{ index: 0, turn: 0 }])));
  await ready(again);
  const said = await again.locator('.spot.text').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  assert.ok(said.some((t) => t.includes('مرحبا بالعالم')), String(said));
  await again.click('.spot[aria-label*="مرحبا"]');
  await ready(again);
  await again.keyboard.press('End');
  await again.keyboard.insertText(' جديد');
  await again.waitForTimeout(1500);
  await again.keyboard.press('Escape');
  await ready(again);
  await shot(again, 'editor-again');
  await go(again);
  await again.close();
});

test('long Sinhala and Tamil text in a narrow column is one paragraph, also without the note of the editor', async () => {
  const words = ['මෙම උත්සවයට ඔබ සැම සාදරයෙන් පිළිගනිමු. තේ දලු නෙළන අයුරු බලන්න. අලුත් තේ කෝප්පයක රස බලන්න.', 'தேயிலை திருவிழாவிற்கு உங்களை அன்புடன் வரவேற்கிறோம். குடும்பத்துடன் வாருங்கள்.'];
  const page = await open('edit-pdf', one), rest = async () => { await page.waitForTimeout(200); await ready(page); };
  await ready(page);
  await page.click('text="Add blank page"');
  await rest();
  await page.click('.tools button:has-text("Divide page")');
  await page.click('text="Divide the whole page"');
  await rest();
  await page.click('[aria-label="Split side by side: 2 parts"]');
  await rest();
  for (const [i, t] of words.entries()) {
    await page.locator('.part').nth(i).dblclick();
    await page.keyboard.insertText(t);
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await rest();
    await page.click('.tools button:has-text("Divide page")');
    await rest();
  }
  const plain = await arrange(await go(page), [{ index: 1, turn: 0 }]);
  await page.close();
  const again = await open('edit-pdf', put('columns.pdf', plain));
  await ready(again);
  const said = await again.locator('.spot.text').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  assert.deepEqual(said.map((t) => t.replace('Change: ', '')), words.map((t) => t.slice(0, 80)));
  await again.close();
});

test('Arabic, Hebrew and Urdu words stay whole when a saved PDF is opened again', async () => {
  for (const words of ['اللغة العربية (جميلة) لا إله', 'یہ اردو ہے جی', 'שָׁלוֹם עולם טוב']) {
    const page = await open('header-and-footer', one);
    await page.fill('[name=top]', words);
    const again = await open('edit-pdf', put('right.pdf', await go(page)));
    await ready(again);
    const said = await again.locator('.spot.text').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
    assert.ok(said.some((t) => t.includes(words)), String(said));
    await page.close();
    await again.close();
  }
});

test('an added font file works, stays for the next visit and can be removed', async () => {
  const page = await open('header-and-footer', one);
  await page.fill('[name=top]', 'Own font');
  const extra = (process.env.MORE_FONTS ?? '').split(';').filter(Boolean);
  for (const file of [put('mine.woff2', await compress(arimo)), put('mine.ttf', arimo), ...extra]) {
    await page.setInputFiles('.fontpick input[type=file]', file);
    await page.waitForFunction(() => { const s = document.querySelector('.fontpick .status').textContent, e = document.querySelector('.fontpick .error').textContent; return e || (!s && document.querySelector('.fontpick input[role=combobox]').value !== 'Arial'); });
    assert.equal(await page.textContent('.fontpick .error'), '', file);
    const bytes = await go(page), { text, names } = await look(bytes);
    if (shots) writeFileSync(join(shots, `own-${file.split(/[\\/]/).at(-1)}.pdf`), bytes);
    assert.match(text, /Own font/);
    assert.ok(names.some((n) => !/Helvetica/.test(n)), String(names));
  }
  await page.setInputFiles('.fontpick input[type=file]', put('bad.ttf', Buffer.from('not a font at all, sorry')));
  await page.waitForSelector('.fontpick .error:text("not a font we can read")');
  const barred = Buffer.from(arimo), n = barred.readUInt16BE(4);
  for (let i = 0; i < n; i++) if (barred.toString('latin1', 12 + i * 16, 16 + i * 16) === 'OS/2') barred.writeUInt16BE(2, barred.readUInt32BE(12 + i * 16 + 8) + 8);
  await page.setInputFiles('.fontpick input[type=file]', put('barred.ttf', barred));
  await page.waitForSelector('.fontpick .error:text("does not allow")');
  await page.close();
  const next = await open('watermark-pdf', one);
  await next.click('.fontpick input[role=combobox]');
  await next.waitForSelector('.fontlist button:text("Remove")');
  await shot(next, 'list');
  await next.click('.fontlist button[aria-label="Remove Arimo"]');
  await next.waitForSelector('.fontlist button[aria-label="Remove Arimo"]', { state: 'detached' });
  await next.close();
});

test('searching by language and by a well-known name', async () => {
  const page = await open('watermark-pdf', one), names = () => page.locator('.fontlist [role=option] > span').allInnerTexts();
  const type = async (t) => { await page.fill('.fontpick input[role=combobox]', t); await page.waitForTimeout(400); return names(); };
  await page.click('.fontpick input[role=combobox]');
  assert.ok((await type('sinhala')).some((t) => t.startsWith('Noto Serif Sinhala')));
  assert.ok((await type('urdu')).some((t) => t.startsWith('Noto Nastaliq Urdu')));
  assert.ok((await type('calibri')).some((t) => t.startsWith('Carlito')));
  await type('zzzz');
  assert.match(await page.textContent('.fontlist .none'), /No font found for "zzzz"/);
  await page.close();
});

test('fonts installed on the computer', async () => {
  await context.grantPermissions(['local-fonts'], { origin: home });
  const page = await open('watermark-pdf', one);
  await page.click('.fontpick input[role=combobox]');
  if (!await page.locator('button:text("Show fonts on this computer")').count()) return page.close();
  await page.click('button:text("Show fonts on this computer")');
  await page.waitForFunction(() => /On this computer/.test(document.querySelector('.fontlist').textContent) || document.querySelector('.fontpick .error').textContent, null, { timeout: 90000 }); // Windows can take a while to list them
  assert.equal(await page.textContent('.fontpick .error'), '');
  if (process.platform === 'win32') {
    await page.fill('.fontpick input[role=combobox]', 'georgia');
    await page.click('.fontlist [role=option]:has(small:text-is("On this computer"))');
    await page.waitForFunction(() => document.querySelector('.fontpick input[role=combobox]').value === 'Georgia' && !document.querySelector('.fontpick .status').textContent);
    has((await look(await go(page))).names, 'Georgia');
  }
  await shot(page, 'computer');
  await page.setViewportSize({ width: 360, height: 700 });
  await page.click('.fontpick input[role=combobox]');
  await page.fill('.fontpick input[role=combobox]', 'tamil');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await shot(page, 'phone');
  await page.close();
});

test('sign with a typed name in a chosen font', async () => {
  const page = await open('sign-pdf', one);
  await page.check('input[value=type]');
  await page.fill('[name=typed]', 'සුනිල්');
  await pick(page, 'great vibes', 'Great Vibes');
  await page.click('button:text("Add to page")');
  await page.waitForSelector('.thing.image');
  await shot(page, 'sign');
  await go(page);
  await page.close();
});

test('the server only gives listed fonts and keeps them', async () => {
  let asked = 0;
  const get = async (url) => { asked++; return url.includes('css2') ? new Response("src: url(https://fonts.gstatic.com/s/x.ttf) format('truetype')") : new Response(new Uint8Array(500)); };
  const fonts = createFonts({ dataDir: mkdtempSync(join(tmpdir(), 'fontkeep-')), get });
  assert.ok(fonts.has('Lobster', '400') && !fonts.has('Lobster', '123') && !fonts.has('../x', '400') && !fonts.has('constructor', '400'));
  await fonts.script('Lobster', '400');
  assert.match(await fonts.script('Lobster', '400'), /^\(window\.pdfToolsFonts\?\?=\{\}\)\["Lobster\/400"\]="A+/);
  assert.equal(asked, 2);
  assert.equal((await fetch(`${home}/api/fonts/Nope/400.js`)).status, 404);
});

test('nothing went to another website and nothing broke', () => {
  assert.deepEqual(outside, []);
  assert.deepEqual(problems, []);
});
