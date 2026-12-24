// Opens the website the way a visitor does and uses the tools.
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
import { textPdf, picturePdf } from './make-fixtures.mjs';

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

test('home page links to every tool', async () => {
  const page = await context.newPage();
  await page.goto(home);
  await shot(page, 'home');
  const links = await page.$$eval('.group:not(.reading) li a', (a) => a.map((x) => x.href));
  assert.equal(links.length, 45);
  for (const l of links) { await page.goto(l); await page.waitForSelector('.drop p, .layouts .item'); }
  for (const old of ['images-to-pdf', 'pdf-to-images']) { await page.goto(`${home}/${old}.html`); await page.waitForSelector('.drop button'); }
  await page.close();
});

test('the two editors stand at the top of the front page', async () => {
  const page = await openTool('index');
  for (const slug of ['edit-pdf', 'create-pdf']) { const b = await page.locator(`.big a[href="/${slug}"]`).boundingBox(); assert.ok(b.y < 400 && b.width > 300 && b.height > 200, slug); }
  await page.click('.big a[href="/create-pdf"]');
  await page.waitForURL(/create-pdf$/);
});

test('search on the front page', async () => {
  const page = await openTool('index');
  await page.fill('#find', 'combine');
  assert.deepEqual(await page.$$eval('.group:not(.reading) li:not([hidden]) strong', (x) => x.map((e) => e.textContent)), ['Merge PDF']);
  await page.fill('#find', 'zzz');
  await page.waitForSelector('#none:not([hidden])');
  await page.fill('#find', 'pdf to word');
  await page.keyboard.press('Enter');
  await page.waitForURL(/pdf-to-word$/);
});

test('merge, with reorder and remove', async () => {
  const page = await openTool('merge-pdf', files.three);
  assert.equal(await page.isDisabled('button.main[type=submit]'), true);
  await page.setInputFiles('input[type=file]', [files.two, files.three]);
  await page.waitForSelector('.item:nth-child(3) canvas');
  await page.click('.item:nth-child(3) [title^=Remove]');
  await page.click('.item:nth-child(2) [title*=earlier]');
  await shot(page, 'merge');
  const out = await go(page);
  assert.match(text(out.bytes), /Other 1[\s\S]*Other 2[\s\S]*Page 1[\s\S]*Page 3/);
});

test('split by range and by count', async () => {
  const page = await openTool('split-pdf', files.three);
  await page.fill('[name=ranges]', '1-9');
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.error:not(:empty)');
  await page.fill('[name=ranges]', '1-2, 3');
  let zip = unzipSync((await go(page)).bytes);
  assert.deepEqual(Object.values(zip).map((b) => pagesOf(text(b))), [[1, 2], [3]]);
  await page.check('[value=every]');
  zip = unzipSync((await go(page)).bytes);
  assert.equal(Object.keys(zip).length, 3);
});

test('extract, delete, reorder and rotate', async () => {
  let page = await openTool('extract-pdf-pages', files.three);
  await page.click('.item:nth-child(2) .thumb');
  assert.deepEqual(pagesOf(text((await go(page)).bytes)), [2]);
  page = await openTool('delete-pdf-pages', files.three);
  await page.click('.item:nth-child(2) .thumb');
  await shot(page, 'delete');
  const cut = (await go(page)).bytes;
  assert.deepEqual(pagesOf(text(cut)), [1, 3]);
  page = await openTool('reorder-pdf-pages', files.three);
  await page.waitForSelector('.item:nth-child(3) canvas');
  const a = await (await page.$('.item:nth-child(1) .thumb')).boundingBox(), c = await (await page.$('.item:nth-child(3) .thumb')).boundingBox();
  await page.mouse.move(a.x + 40, a.y + 40);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width - 10, c.y + 60, { steps: 12 });
  await page.mouse.up();
  await shot(page, 'reorder');
  assert.deepEqual(pagesOf(text((await go(page)).bytes)), [2, 3, 1]);
  page = await openTool('rotate-pdf', files.three);
  await page.click('.item:nth-child(1) .thumb');
  await page.click('text=Turn all right');
  await shot(page, 'rotate');
  const turned = await PDFDocument.load((await go(page)).bytes);
  assert.deepEqual(turned.getPages().map((p) => p.getRotation().angle), [180, 90, 90]);
});

test('PDF to images and back', async () => {
  let page = await openTool('pdf-to-jpg', files.three);
  await page.check('[value=png]');
  await page.selectOption('[name=dpi]', '96');
  const zip = unzipSync((await go(page)).bytes);
  assert.deepEqual(Object.keys(zip), ['three-page-1.png', 'three-page-2.png', 'three-page-3.png']);
  const png = put('one.png', Object.values(zip)[0]);
  assert.ok(Object.values(zip)[0].length > 1500, 'page picture is not blank');
  page = await openTool('jpg-to-pdf', png);
  const jpg = put('sideways.jpg', Buffer.from(await page.evaluate(() => {
    // A 300x200 photo whose EXIF note says "turn me 90 degrees".
    const c = document.createElement('canvas'); c.width = 300; c.height = 200;
    c.getContext('2d').fillRect(0, 0, 100, 200);
    const b = atob(c.toDataURL('image/jpeg').split(',')[1]);
    const exif = [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    return btoa(b.slice(0, 2) + String.fromCharCode(...exif) + b.slice(2));
  }), 'base64'));
  await page.setInputFiles('input[type=file]', jpg);
  await page.waitForSelector('.item:nth-child(2)');
  const sizes = (await PDFDocument.load((await go(page)).bytes)).getPages().map((p) => [p.getWidth() > p.getHeight(), p.getWidth()]);
  assert.deepEqual(sizes.map((s) => s[0]), [false, false], 'the turned photo comes out upright');
  await page.selectOption('[name=paper]', 'a4');
  assert.equal(Math.round((await PDFDocument.load((await go(page)).bytes)).getPage(0).getWidth()), 595);
  await shot(page, 'images');
});

test('PDF to text', async () => {
  const page = await openTool('pdf-to-text', files.three);
  await page.click('button.main[type=submit]');
  await page.waitForSelector('textarea:not([hidden])');
  assert.deepEqual(pagesOf(await page.inputValue('textarea')), [1, 2, 3]);
});

test('compress shrinks pictures and keeps text', async () => {
  let page = await openTool('compress-pdf', files.photo);
  const before = readFileSync(files.photo).length;
  const out = await go(page);
  await shot(page, 'compress');
  assert.ok(out.bytes.length < before * 0.7, `${before} -> ${out.bytes.length}`);
  assert.match(text(out.bytes), /Caption stays text/);
  put('small.pdf', out.bytes);
  if (shots) execFileSync('pdftoppm', ['-r', '50', '-png', join(dir, 'small.pdf'), join(shots, 'compressed')]);
  page = await openTool('compress-pdf', files.three);
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.error:not(:empty)');
});

test('page numbers and watermark, also on turned pages', async () => {
  for (const [name, file] of [['up', files.three], ['side', files.side]]) {
    let page = await openTool('add-page-numbers', file);
    await page.waitForSelector('.preview canvas');
    await page.selectOption('[name=style]', 'of');
    await page.selectOption('[name=position]', 'bottom-right');
    await page.selectOption('[name=size]', '14');
    if (name === 'up') { await page.check('[name=skipFirst]'); await shot(page, 'numbers'); }
    let out = (await go(page)).bytes;
    assert.match(text(out), name === 'up' ? /1 of 2[\s\S]*2 of 2/ : /1 of 2/);
    if (shots) execFileSync('pdftoppm', ['-r', '50', '-png', put('n.pdf', out), join(shots, `numbers-${name}`)]);
    page = await openTool('watermark-pdf', file);
    await page.waitForSelector('.preview canvas');
    if (name === 'side') await page.fill('[name=text]', 'පිටපත draft');
    else await shot(page, 'watermark');
    out = (await go(page)).bytes;
    if (name === 'side') assert.doesNotMatch(text(out), /\?/, 'letters outside the built-in font are drawn, not replaced');
    if (name === 'up') assert.match(text(out), /T\s+AF\s+DR/, 'slanted letters come out bottom to top');
    if (shots) execFileSync('pdftoppm', ['-r', '50', '-png', put('w.pdf', out), join(shots, `watermark-${name}`)]);
  }
});

test('protect, refuse, unlock', async () => {
  let page = await openTool('protect-pdf', files.three);
  await page.fill('[name=password]', 'secret');
  await page.fill('[name=again]', 'other');
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.error:not(:empty)');
  await page.fill('[name=again]', 'secret');
  const locked = put('locked.pdf', (await go(page)).bytes);
  assert.throws(() => execFileSync('pdftotext', [locked, '-'], { stdio: 'pipe' }));
  assert.match(execFileSync('pdftotext', ['-upw', 'secret', locked, '-']).toString(), /Page 3/);
  page = await openTool('merge-pdf', locked);
  assert.match(await page.textContent('.error'), /password/);
  page = await openTool('unlock-pdf', locked);
  await page.fill('[name=password]', 'nope');
  await page.click('button.main[type=submit]');
  await page.waitForSelector('.error:not(:empty)');
  await page.fill('[name=password]', 'secret');
  const opened = (await go(page)).bytes;
  assert.match(text(opened), /Page 3/);
  page = await openTool('rotate-pdf', put('opened.pdf', opened));
  assert.equal(await page.locator('.item').count(), 3, 'the unlocked file works in the other tools');
});

test('your own PDF (set SAMPLE to its path)', { skip: !process.env.SAMPLE }, async () => {
  const sample = resolve(process.env.SAMPLE);
  const total = (await PDFDocument.load(readFileSync(sample))).getPageCount();
  const words = text(readFileSync(sample)).replace(/\s/g, '').length;
  await Promise.all(['merge-pdf', 'add-page-numbers', 'watermark-pdf', 'compress-pdf', 'pdf-to-jpg', 'pdf-to-text'].map(async (slug) => {
    const page = await openTool(slug, ...(slug === 'merge-pdf' ? [sample, sample] : [sample]));
    if (slug === 'pdf-to-text') {
      await page.click('button.main[type=submit]');
      await page.waitForSelector('textarea:not([hidden])');
      const got = (await page.inputValue('textarea')).replace(/\s/g, '').length;
      return assert.ok(Math.abs(got - words) < words * 0.05, `text length ${got} of ${words}`);
    }
    if (slug === 'compress-pdf') {
      await page.click('button.main[type=submit]');
      await page.waitForSelector('.error:not(:empty), .result:not([hidden])');
      return console.log(slug, await page.textContent('.panel .error'), await page.textContent('.result'));
    }
    const out = (await go(page)).bytes;
    if (slug === 'pdf-to-jpg') return assert.equal(Object.keys(unzipSync(out)).length, total);
    assert.equal((await PDFDocument.load(out)).getPageCount(), slug === 'merge-pdf' ? total * 2 : total);
    assert.ok(text(out).replace(/\s/g, '').length >= words * (slug === 'merge-pdf' ? 1.95 : 0.98), slug);
    if (shots) execFileSync('pdftoppm', ['-r', '40', '-l', '3', '-png', put(`${slug}-own.pdf`, out), join(shots, `own-${slug}`)]);
  }));
});

test('a damaged file gets a readable message', async () => {
  const page = await openTool('rotate-pdf', files.bad);
  assert.match(await page.textContent('.error'), /could not be opened/);
});

test('fits a phone screen', async () => {
  for (const slug of ['index', 'reorder-pdf-pages', 'add-page-numbers']) {
    const page = await openTool(slug, ...(slug === 'index' ? [] : [files.three]));
    await page.setViewportSize({ width: 375, height: 760 });
    await shot(page, `phone-${slug}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
  }
});

test('nothing goes over the network, and sending is blocked', async () => {
  const page = await openTool('merge-pdf');
  const blocked = await page.evaluate(() => Promise.all(['https://example.com/', '/api/plan'].map((u) => fetch(u, { method: 'POST', body: 'x' }).then(() => false, () => true))));
  assert.deepEqual(blocked, [true, true], 'the browser stops this page from sending anything, even to our own server');
  assert.deepEqual(requests, []);
  assert.deepEqual(problems.filter((p) => !/Content Security Policy|violates/.test(p)), []);
});
