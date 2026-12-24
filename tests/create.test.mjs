// Create PDF, used the way a visitor uses it.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { createApp } from '../server/server.mjs';
import { layouts, madeFor, fitting, measure, toItems, patterns, PAPERS } from '../src/layouts.mjs';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
const dir = mkdtempSync(join(tmpdir(), 'pdftools-')), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
let home, browser, context, photo, made = 0;
const problems = [], requests = [];
const text = (bytes) => { const f = join(dir, `out-${++made}.pdf`); writeFileSync(f, bytes); return execFileSync('pdftotext', ['-layout', f, '-']).toString(); };

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 800 } });
  context.setDefaultTimeout(15000);
  await context.route(/googletagmanager|google-analytics/, (r) => r.abort()); // tests are not visits
  context.on('request', (r) => { if (!/^(blob|data):|googletagmanager|google-analytics/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith(home))) requests.push(r.url()); });
  context.on('weberror', (e) => problems.push(String(e.error())));
  const p = await context.newPage(); // a wide picture: red on the left, green in the middle, blue on the right
  await p.setViewportSize({ width: 600, height: 200 });
  await p.setContent('<body style="margin:0;height:200px;background:linear-gradient(90deg,#f00 0 33.4%,#0a0 33.4% 66.6%,#00f 66.6%)">');
  photo = join(dir, 'photo.png');
  await p.screenshot({ path: photo });
  await p.close();
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

const ready = (page) => page.waitForSelector('.studio[data-ready=true]');
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: join(shots, `${name}.png`) }); } };
async function first(own = context) {
  const page = await own.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) problems.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`${home}/create-pdf`);
  await page.waitForSelector('.layouts .item');
  return page;
}
const start = async (name) => { const page = await first(); await page.click(`.layouts [aria-label="${name}"]`); await ready(page); return page; };
async function save(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
  await page.waitForSelector('.result:not([hidden])');
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()), says: await page.textContent('.result') };
}
const colour = (page, fx, fy) => page.evaluate(([x, y]) => { const c = document.querySelector('.studio > canvas'); return [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data].slice(0, 3); }, [fx, fy]);

test('ready-made layouts stay on the page at every size', () => {
  for (const [paper, , a, b] of PAPERS) for (const [w, t] of [[a, b], [b, a]]) {
    assert.ok(fitting(w, t).length, paper);
    for (const l of fitting(w, t)) for (const p of madeFor(l, w, t).pages) for (const it of p.items) {
      const top = it.type === 'text' ? it.y - it.runs[0].s.size : it.y, end = it.type === 'text' ? it.y + (it.runs[0].t.split('\n').length - 1) * it.gap * it.runs[0].s.size : it.y + it.h;
      assert.ok(it.x >= -0.1 && it.x + it.w <= w + 0.1 && top >= -1 && end <= t + 0.1 && it.w > 0, `${l.id} on ${paper} ${w > t ? 'sideways' : ''}: ${JSON.stringify(it)}`);
    }
  }
  assert.equal(new Set(layouts.map((l) => l.id)).size, layouts.length);
});

test('boxes of a layout never overlap and fill the page', () => {
  for (const [name, make] of patterns) {
    const { boxes } = measure(make(), 600, 800, 40, 10);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01, name);
    assert.ok(Math.abs(Math.max(...boxes.map((b) => b.x + b.w)) - 560) < 0.01 && Math.abs(Math.max(...boxes.map((b) => b.y + b.h)) - 760) < 0.01, name);
    assert.equal(toItems(make(), 600, 800, 40, 10).length, boxes.length);
  }
});

test('fill in an invoice: example words are not saved', async () => {
  const page = await start('Invoice');
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  await page.click('.sample:has-text("Your business")');
  await page.keyboard.type('Green Garden Shop');
  await page.keyboard.press('Escape');
  await ready(page);
  await page.fill('[name=title]', 'Bill 7/2026');
  await shot(page, 'create-invoice');
  const out = await save(page), t = text(out.bytes);
  assert.equal(out.name, 'Bill 7 2026.pdf');
  assert.match(t, /INVOICE/);
  assert.match(t, /Green Garden Shop/);
  assert.doesNotMatch(t, /Item or service|Customer name|0\.00|Click/);
  assert.match(out.says, /example texts were left out/);
  await page.close();
});

const part = (page, n) => page.locator('.part').nth(n);
const settled = async (page) => { await page.waitForTimeout(120); await ready(page); };
const pull = async (page, el, dx, dy) => { const b = await el.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 6 }); await page.mouse.up(); await settled(page); };

test('divide a page: split, drag, exact size, undo, colour, words, save as a layout', async () => {
  const page = await start('Make your own layout');
  assert.equal(await page.locator('.part').count(), 1);
  assert.equal(await page.isDisabled('[title=Undo]'), true);
  await page.click('[aria-label="Split above and below: 2 parts"]');
  await settled(page);
  await part(page, 1).click();
  await page.click('.quick [title="Split side by side"]');
  await settled(page);
  assert.equal(await page.locator('.part').count(), 3);
  await page.click('[title=Undo]');
  await settled(page);
  assert.equal(await page.locator('.part').count(), 2);
  await page.click('[title=Redo]');
  await settled(page);
  await part(page, 1).click();
  await page.fill('label:has-text("Width in mm") input', '50');
  await page.keyboard.press('Tab');
  await settled(page);
  assert.match(await part(page, 1).textContent(), /50 × \d+ mm/);
  await pull(page, page.locator('.bar.across'), 100, 0);
  assert.doesNotMatch(await part(page, 1).textContent(), /^50/);
  await part(page, 1).click();
  await page.click('[aria-label="Background #174f8a"]');
  await settled(page);
  await page.click('.props >> text="Middle"');
  await settled(page);
  await page.click('.quick [title=Write]');
  await page.keyboard.type('White words on blue');
  await page.keyboard.press('Escape');
  await ready(page);
  await shot(page, 'create-own');
  const words = await page.locator('.thing.text').boundingBox(), blue = await page.locator('.thing.shape').boundingBox();
  assert.ok(Math.abs(words.y + words.height / 2 - blue.y - blue.height / 2) < 4);
  assert.match(await page.locator('.thing.text span').first().evaluate((e) => e.style.color), /255, 255, 255/);

  // Two parts change places, and what is in them goes along.
  await page.click('.tools button:has-text("Divide page")');
  await settled(page);
  const a = await part(page, 1).boundingBox(), b = await part(page, 2).boundingBox();
  await page.mouse.move(a.x + 12, a.y + 60);
  await page.mouse.down();
  await page.mouse.move(b.x + 40, b.y + 60, { steps: 6 });
  await page.mouse.up();
  await settled(page);
  assert.ok((await page.locator('.thing.text').boundingBox()).x > b.x - 60);
  await shot(page, 'create-divide');

  // It can be saved and divided further next time.
  await page.click('.keep summary');
  await page.fill('.keep label:has-text("Name") input', 'Divided');
  await page.click('.keep >> text="Save layout"');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('.keep [role=status]').textContent));
  const out = await save(page);
  assert.match(text(out.bytes), /White words/);
  await page.close();
  const again = await first();
  await again.click('.layouts [aria-label="Divided"]');
  await ready(again);
  await again.click('.tools button:has-text("Divide page")');
  await settled(again);
  assert.equal(await again.locator('.part').count(), 3);
  await part(again, 0).click();
  await again.click('[aria-label="Split side by side: 3 parts"]');
  await settled(again);
  assert.equal(await again.locator('.part').count(), 5);
  assert.equal(await again.locator('.thing.text').count(), 1);
  await again.close();
});

test('boxes: picture fills it or is shown whole, and an emptied box comes back', async () => {
  const page = await start('Photo page');
  const pick = async (n) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click(`.slot button >> nth=${n}`)]); await c.setFiles(photo); await page.waitForSelector('.thing.image.chosen'); };
  await pick(1); // the lower left box
  await page.keyboard.press('Escape');
  await ready(page);
  assert.equal(await page.locator('.thing.slot').count(), 4);
  const wide = await page.locator('.thing.image').boundingBox();
  await page.click('.thing.image');
  await page.click('text=Whole picture');
  await page.waitForFunction((w) => { const r = document.querySelector('.thing.image').getBoundingClientRect(); return Math.abs(r.width / r.height - 3) < 0.05; }, wide.width);
  await page.click('text=Fill the box');
  await page.waitForFunction((h) => Math.abs(document.querySelector('.thing.image').getBoundingClientRect().height - h) < 2, wide.height);
  await shot(page, 'create-photos');
  await page.keyboard.press('Escape');
  await ready(page);
  const [r, g] = await colour(page, 0.28, 0.67); // the middle of the picture is still in the middle
  assert.ok(g > 120 && r < 60, `${r} ${g}`);
  await page.click('.thing.image');
  await page.click('.props button:has-text("Delete")');
  assert.equal(await page.locator('.thing.slot').count(), 5);
  await page.click('[aria-label=Undo]');
  await ready(page);
  assert.equal(await page.locator('.thing.image').count(), 1);
  await page.close();
});

test('an empty box: move it, resize it, start typing, leave it empty again', async () => {
  const page = await start('Newsletter');
  const s = page.locator('.thing.slot >> nth=1'), b = await s.boundingBox();
  await s.scrollIntoViewIfNeeded();
  const now = await s.boundingBox();
  await page.mouse.move(now.x + 12, now.y + 12);
  await page.mouse.down();
  await page.mouse.move(now.x + 12, now.y - 28, { steps: 5 });
  await page.mouse.up();
  const moved = await page.locator('.thing.slot.chosen').boundingBox();
  assert.ok(Math.abs(moved.y - now.y + 40) < 3 && Math.abs(moved.width - b.width) < 1, JSON.stringify([now, moved]));
  await page.keyboard.type('Hi');
  assert.equal(await page.locator('.thing.text.chosen').textContent(), 'Hi');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await ready(page);
  assert.equal(await page.locator('.thing.slot').count(), 2);
  await page.close();
});

test('a coloured background stays behind the words when it is chosen', async () => {
  const page = await start('Flyer');
  await page.click('.sample:has-text("Big news")');
  await page.keyboard.type('OPEN DAY');
  await page.keyboard.press('Escape');
  await ready(page);
  await page.mouse.click(...await page.locator('.studio').boundingBox().then((r) => [r.x + 8, r.y + 200]));
  await page.waitForSelector('.thing.back.chosen');
  await ready(page);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.thing.back.chosen .art').evaluate((e) => getComputedStyle(e).opacity), '0');
  await page.click('.dots [title="#ffb3d1"]');
  await ready(page);
  await page.waitForFunction(() => { const c = document.querySelector('.studio > canvas'); return c.getContext('2d').getImageData(4, 4, 1, 1).data[2] > 180; });
  await page.click('.thing.text:has-text("OPEN DAY")');
  await page.waitForSelector('.thing.text.chosen');
  await page.keyboard.press('Escape');
  await ready(page);
  assert.match(text((await save(page)).bytes), /OPEN DAY/);
  await page.close();
});

test('save a layout, use it again, add it as a page, delete it', async () => {
  const own = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 800 } });
  let page = await first(own);
  await page.click('[aria-label="Letter"]');
  await ready(page);
  await page.click('.sample:has-text("Your name") >> nth=0');
  await page.keyboard.type('Nimal Perera');
  await page.keyboard.press('Escape');
  await ready(page);
  const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('.slot button >> nth=0')]);
  await c.setFiles(photo);
  await page.waitForSelector('.thing.image');
  await page.keyboard.press('Escape');
  await page.click('text=Save as a layout');
  await page.fill('.keep input:not([type=checkbox])', 'My letterhead');
  await page.click('text=Save layout');
  await page.waitForSelector('.keep :text("Saved.")');
  await page.fill('.keep input:not([type=checkbox])', 'Only boxes');
  await page.uncheck('.keep input[type=checkbox]');
  await page.click('text=Save layout');
  await page.waitForTimeout(300);
  await page.close();
  page = await first(own);
  await page.waitForSelector('text=Your layouts');
  await shot(page, 'create-saved');
  await page.click('[aria-label="My letterhead"]');
  await ready(page);
  assert.equal(await page.locator('.thing.image').count(), 1);
  assert.equal(await page.inputValue('[name=title]'), 'My letterhead');
  await page.click('text=Add a layout');
  await page.click('dialog [aria-label="Only boxes"]');
  await page.waitForFunction(() => /2 of 2/.test(document.querySelector('.where').textContent));
  await ready(page);
  assert.equal(await page.locator('.thing.image').count(), 0);
  assert.equal(await page.locator('.thing.slot').count(), 3); // the name, the logo and the signature
  await page.click('.thing.slot >> nth=0');
  await page.keyboard.type('Second page');
  await page.keyboard.press('Escape');
  await ready(page);
  await shot(page, 'create-two');
  const out = await save(page), t = text(out.bytes);
  assert.match(t, /Nimal Perera[\s\S]*Second page/);
  assert.equal((await PDFDocument.load(out.bytes)).getPageCount(), 2);
  await page.close();
  page = await first(own);
  await page.click('[aria-label="Delete Only boxes"]');
  await page.waitForSelector('[aria-label="Delete Only boxes"]', { state: 'detached' });
  assert.equal(await page.locator('[aria-label="My letterhead"]').count(), 1);
  await own.close();
});

test('a saved layout keeps a font the visitor added', async () => {
  const own = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 800 } });
  let page = await first(own);
  await page.click('[aria-label="Letter"]');
  await ready(page);
  await page.click('.sample:has-text("Your name") >> nth=0');
  await page.setInputFiles('.fontpick input[type=file]', 'node_modules/@expo-google-fonts/arimo/400Regular/Arimo_400Regular.ttf');
  await page.waitForFunction(() => document.querySelector('.fontpick input[role=combobox]')?.value === 'Arimo');
  await page.keyboard.type('Nimal Perera');
  await page.keyboard.press('Escape');
  await ready(page);
  await page.click('text=Save as a layout');
  await page.click('text=Save layout');
  await page.waitForSelector('.keep :text("Saved.")');
  await page.close();
  page = await first(own);
  await page.click('[aria-label="My layout"]');
  await ready(page);
  await page.click('.sample >> nth=0');
  await page.keyboard.type('More words');
  await page.keyboard.press('Escape');
  await ready(page);
  await shot(page, 'create-own-font');
  const { bytes } = await save(page), names = (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().map(([, o]) => String(o.get?.(PDFName.of('BaseFont')) ?? ''));
  assert.ok(names.some((n) => /Arimo/.test(n)), String(names));
  assert.match(text(bytes), /Nimal Perera/);
  await own.close();
});

test('blank page of an own size, and a dropped picture', async () => {
  const page = await first();
  await page.selectOption('label:has-text("Page size") select', 'own');
  await page.fill('label:has-text("Width in mm") input', '100');
  await page.fill('label:has-text("Height in mm") input', '50');
  await page.click('[aria-label="Blank page"]');
  await ready(page);
  const data = await page.evaluateHandle((b) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'photo.png', { type: 'image/png' })); return d; }, readFileSync(photo, 'base64'));
  await page.dispatchEvent('.studio', 'drop', { dataTransfer: data, clientX: 600, clientY: 400 });
  await page.waitForSelector('.thing.image');
  const out = await save(page), { width, height } = (await PDFDocument.load(out.bytes)).getPage(0).getSize();
  assert.ok(Math.abs(width - 283.46) < 0.1 && Math.abs(height - 141.73) < 0.1);
  await page.close();
});

test('fits a phone', async () => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(`${home}/create-pdf`);
  await page.waitForSelector('.layouts .item');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  await shot(page, 'create-phone-1');
  await page.click('[aria-label="Make your own layout"]');
  await ready(page);
  await page.click('.quick [title="Split above and below"]');
  await settled(page);
  assert.equal(await page.locator('.part').count(), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 375);
  await shot(page, 'create-phone-2');
  await page.click('.tools button:has-text("Change")');
  await settled(page);
  await shot(page, 'create-phone-3');
  await page.close();
});

test('nothing was sent anywhere and nothing went wrong', () => { assert.deepEqual(requests, []); assert.deepEqual(problems, []); });
