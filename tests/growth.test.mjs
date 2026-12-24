// The pages for one job, comparisons, the redaction test, tools inside other websites, Spanish and the extension.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { createApp } from '../server/server.mjs';
import { textPdf } from './make-fixtures.mjs';
import { jobs, articles } from '../src/landing.mjs';
import { spanish } from '../src/spanish.mjs';
import { EMBEDS } from '../src/pages.mjs';
import { testPdf, search, SECRETS } from '../src/js/leak-test.js';

const app = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
let home, browser, context, scans = {};
const problems = [];
const pdfFile = (name, bytes) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(600); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }); } };

before(async () => {
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  home = `http://localhost:${app.server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1000 } });
  await context.route(/googletagmanager|google-analytics|googlesyndication|doubleclick/, (r) => r.abort());
  context.on('weberror', (e) => problems.push(String(e.error())));
  // Pages like an office scanner makes them: A4 at 200 dpi, small letters, paper grain.
  const page = await context.newPage();
  const picture = Buffer.from(await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1654; c.height = 2339;
    const x = c.getContext('2d'); x.fillStyle = '#f7f5ef'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#222'; x.font = '30px Arial';
    for (let i = 0; i < 48; i++) x.fillText(`Line ${i} of a scanned letter with ordinary words in it and a number ${i * 7919}`, 150, 180 + i * 42);
    const d = x.getImageData(0, 0, c.width, c.height); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const n = ((s >> 16) % 13) - 6; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }), 'base64');
  await page.close();
  for (const n of [1, 2, 10, 40]) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < n; i++) { const img = await doc.embedJpg(picture); doc.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 }); }
    scans[n] = Buffer.from(await doc.save());
  }
});
after(async () => { await browser?.close(); app.server.closeAllConnections(); app.server.close(); });

async function openAt(path, ...files) {
  const page = await context.newPage();
  await page.goto(home + path);
  if (files.length) { await page.waitForSelector('.drop button'); await page.setInputFiles('input[type=file]', files); await page.waitForSelector('.work'); }
  return page;
}
async function press(page, where = page) {
  const [d] = await Promise.all([page.waitForEvent('download'), where.locator('button.main[type=submit]').click()]);
  const bytes = readFileSync(await d.path());
  await where.locator('.result:not([hidden])').waitFor();
  return { name: d.suggestedFilename(), bytes };
}

for (const [path, pages, max] of [['compress-pdf-to-100kb', 1, 100e3], ['compress-pdf-to-200kb', 2, 200e3], ['compress-pdf-to-1mb', 10, 1e6]]) {
  test(`${path} keeps under its limit`, async (t) => {
    const page = await openAt(`/${path}`, pdfFile('scan.pdf', scans[pages]));
    assert.equal(await page.inputValue('[name=size]'), String(max));
    const out = await press(page);
    t.diagnostic(`${pages} pages: ${scans[pages].length} -> ${out.bytes.length}`);
    assert.ok(out.bytes.length <= max, `${out.bytes.length}`);
    assert.equal((await PDFDocument.load(out.bytes)).getPageCount(), pages);
    if (shots) writeFileSync(join(shots, `${path}.pdf`), out.bytes);
    await shot(page, path);
    await page.close();
  });
}

test('a limit that cannot be reached is said plainly', async () => {
  let page = await openAt('/compress-pdf-to-100kb', pdfFile('long.pdf', scans[10]));
  const out = await press(page);
  assert.ok(out.bytes.length <= 100e3);
  assert.match(await page.textContent('.result'), /small letters may be lost/);
  if (shots) writeFileSync(join(shots, 'ten-100kb.pdf'), out.bytes);
  await page.selectOption('[name=size]', '100000');
  await page.setInputFiles('input[type=file]', pdfFile('longer.pdf', scans[40]));
  await page.waitForFunction(() => document.querySelector('.fileline strong')?.textContent === 'longer.pdf');
  const big = await press(page);
  assert.ok(big.bytes.length > 100e3 && big.bytes.length < scans[40].length);
  assert.match(await page.textContent('.result'), /not under your limit/);
  await page.close();
  page = await openAt('/compress-pdf', pdfFile('text.pdf', await textPdf(2)));
  assert.ok(await page.isHidden('[name=size]'));
  await page.check('[name=level][value=size]');
  assert.ok(await page.isVisible('[name=size]'));
  await page.click('button.main[type=submit]');
  assert.match(await page.textContent('.work .error:not(:empty)'), /already smaller/);
  await page.close();
});

test('the redaction test finds every secret in the file it gives out', async () => {
  const out = await search(await testPdf());
  assert.deepEqual([...out.found].sort(), ['form', 'stamp', 'text', 'title']);
  assert.equal(out.unread, 0);
});

test('the redaction test: a hidden secret is reported, our Redact PDF is clean', async () => {
  const page = await openAt('/redaction-test');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#leak-test button')]);
  const sample = readFileSync(await d.path());
  // A box drawn on top, the way a careless program does it.
  const fake = await PDFDocument.load(sample);
  fake.getPage(0).drawRectangle({ x: 200, y: 540, width: 200, height: 160 });
  await page.setInputFiles('#redacted', pdfFile('fake.pdf', await fake.save()));
  await page.waitForSelector('.leaks h3');
  assert.match(await page.textContent('.leaks h3'), /3 of 3/);
  await shot(page, 'redaction-test');

  const tool = await openAt('/redact-pdf', pdfFile('redaction-test.pdf', sample));
  await tool.waitForSelector('.sheet canvas');
  const b = await tool.locator('.sheet').boundingBox(), at = (x, y) => [b.x + (x / 595) * b.width, b.y + (y / 842) * b.height];
  await tool.mouse.move(...at(205, 140)); await tool.mouse.down(); await tool.mouse.move(...at(420, 310), { steps: 5 }); await tool.mouse.up();
  const clean = await press(tool);
  await page.setInputFiles('#redacted', pdfFile('clean.pdf', clean.bytes));
  await page.waitForFunction(() => /None of the three/.test(document.querySelector('.leaks h3')?.textContent));
  const { found } = await search(clean.bytes);
  for (const s of SECRETS) assert.ok(!found.has(s.id), s.id);
  await tool.close(); await page.close();
});

test('every new page opens, is listed for search engines and has working links', async () => {
  const map = await (await fetch(`${home}/sitemap.xml`)).text();
  const paths = [...jobs, ...articles].map((x) => x.path).concat('compare', 'redaction-test', 'embed', 'es', spanish.map((s) => `es/${s.path}`));
  const seen = new Map(), titles = new Set(), abouts = new Set();
  for (const path of paths) {
    const res = await fetch(`${home}/${path}`), html = await res.text();
    assert.equal(res.status, 200, path);
    assert.ok(map.includes(`/${path}<`), `${path} is not in the sitemap`);
    assert.equal(html.match(/<h1[ >]/g)?.length, 1, path);
    const title = /<title>(.*?)<\/title>/.exec(html)[1], about = /name="description" content="(.*?)"/.exec(html)[1];
    assert.ok(!titles.has(title) && !abouts.has(about), `${path} repeats a title or description`);
    titles.add(title); abouts.add(about);
    assert.ok(about.length >= 70 && about.length <= 160, `${path}: description has ${about.length}`);
    assert.match(html, path.startsWith('es') ? /<html lang="es">/ : /<html lang="en">/);
    assert.ok(!/undefined|\[object|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), path);
    for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) seen.set(m[1], path);
  }
  const broken = (await Promise.all([...seen].map(async ([link, from]) => ((await fetch(home + link)).status === 200 ? '' : `${link} on ${from}`)))).filter(Boolean);
  assert.deepEqual(broken, []);
});

test('English and Spanish pages name each other', async () => {
  for (const s of spanish) {
    const [en, es] = await Promise.all([`/${s.tool}`, `/es/${s.path}`].map(async (p) => (await fetch(home + p)).text()));
    for (const html of [en, es]) { assert.match(html, new RegExp(`hreflang="es" href="[^"]*/es/${s.path}"`)); assert.match(html, new RegExp(`hreflang="en" href="[^"]*/${s.tool}"`)); }
  }
});

test('tools can be shown inside another website, other pages cannot', async () => {
  for (const p of ['/', '/account', '/pricing', '/merge-pdf', '/embed']) assert.equal((await fetch(home + p)).headers.get('x-frame-options'), 'SAMEORIGIN', p);
  for (const slug of EMBEDS) { const r = await fetch(`${home}/embed/${slug}`); assert.equal(r.headers.get('x-frame-options'), null); assert.ok(!/google/i.test(await r.text()), slug); }
  const other = createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(`<h1>School</h1><iframe src="${home}/embed/merge-pdf" width="900" height="700"></iframe>`); });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${other.address().port}/`);
  const frame = page.frameLocator('iframe');
  await frame.locator('.drop button').waitFor();
  await frame.locator('input[type=file]').setInputFiles([pdfFile('a.pdf', await textPdf(2)), pdfFile('b.pdf', await textPdf(1))]);
  await frame.locator('.work').waitFor();
  assert.equal((await PDFDocument.load((await press(page, frame)).bytes)).getPageCount(), 3);
  await shot(page, 'embed');
  await page.close(); other.closeAllConnections(); other.close();
});

test('the Spanish tools speak Spanish from start to end', async () => {
  const english = /\b(the|your|you|file|files|page|pages|choose|drop|download|picture|pictures|smaller|before|working|free)\b/i;
  const jpg = { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await (async () => { const p = await context.newPage(); const s = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 300; c.getContext('2d').fillRect(9, 9, 90, 90); return c.toDataURL('image/jpeg').split(',')[1]; }); await p.close(); return s; })(), 'base64') };
  for (const s of spanish) {
    const files = s.tool === 'jpg-to-pdf' ? [jpg] : s.tool === 'merge-pdf' ? [pdfFile('uno.pdf', await textPdf(2)), pdfFile('dos.pdf', await textPdf(1))] : [pdfFile('uno.pdf', s.tool === 'compress-pdf' ? scans[2] : await textPdf(3))];
    const page = await openAt(`/es/${s.path}`);
    await page.waitForSelector('.drop button');
    const words = async (when) => { const t = await page.$eval('#app', (el) => [el.innerText, ...[...el.querySelectorAll('[title],[aria-label]')].flatMap((e) => [e.title, e.getAttribute('aria-label') ?? ''])].join('\n').replace(/^\S+\.(pdf|zip)\b.*$/gm, '')); assert.ok(!english.test(t), `${s.path}, ${when}: ${t.split('\n').filter((l) => english.test(l)).join(' | ')}`); };
    await words('start');
    await page.setInputFiles('input[type=file]', files);
    await page.waitForSelector('.work');
    await words('open');
    if (s.tool === 'split-pdf') await page.fill('[name=ranges]', '1-2, 3');
    if (s.tool === 'redact-pdf') { await page.waitForSelector('.sheet canvas'); const b = await page.locator('.sheet').boundingBox(); await page.mouse.move(b.x + 40, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 120, { steps: 4 }); await page.mouse.up(); await words('box'); }
    await press(page);
    await words('done');
    await shot(page, `es-${s.path}`);
    await page.close();
  }
});

test('the extension works with no internet', { skip: !existsSync('extension/dist/page.js') && 'run npm run extension first' }, async () => {
  const page = await context.newPage(), asked = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith('http://ext.test/')) asked.push(r.url()); });
  await page.route('http://ext.test/**', (r) => r.fulfill({ path: resolve('extension/dist', new URL(r.request().url()).pathname.slice(1)) }));
  await page.goto('http://ext.test/page.html');
  const run = async (job, files, pages) => {
    await page.check(`[value=${job}]`);
    await page.setInputFiles('#files', files);
    if (pages) await page.fill('[name=pages]', pages);
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('[type=submit]')]);
    return readFileSync(await d.path());
  };
  const count = async (b) => (await PDFDocument.load(b)).getPageCount();
  const three = pdfFile('three.pdf', await textPdf(3)), two = pdfFile('two.pdf', await textPdf(2));
  assert.equal(await count(await run('merge', [three, two])), 5);
  assert.deepEqual(Object.keys(unzipSync(await run('split', [three], '1-2, 3'))), ['01-three-1-2.pdf', '02-three-3.pdf']);
  assert.equal(await count(await run('delete', [three], '2')), 2);
  const png = { name: 'a.png', mimeType: 'image/png', buffer: await page.screenshot() };
  assert.equal(await count(await run('pictures', [png, png])), 2);
  await shot(page, 'extension');
  assert.deepEqual(asked, []);
  await page.close();
});

test('no page reported an error', () => assert.deepEqual(problems, []));

test('the page that moved leads to its new address', async () => {
  const res = await fetch(`${home}/merge-pdf-without-limit`, { redirect: 'manual' });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/merge-pdf');
  assert.doesNotMatch(await (await fetch(`${home}/sitemap.xml`)).text(), /without-limit/);
});
