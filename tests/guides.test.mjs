// The guides, About and Contact pages: real text, valid facts, working links and pictures.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tools } from '../src/tools.mjs';
import { seo } from '../src/seo.mjs';
import { guides } from '../src/guides.mjs';
import { settings } from '../src/settings.mjs';
import { createApp } from '../server/server.mjs';

const { server } = createApp({ siteUrl: '', office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const home = `http://localhost:${server.address().port}`;
after(() => { server.closeAllConnections(); server.close(); });
const ask = async (path) => { const res = await fetch(home + path); return { status: res.status, type: res.headers.get('content-type'), text: await res.text() }; };
const main = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const words = (html) => html.replace(/<[^>]+>/g, ' ').match(/[A-Za-z0-9]+/g).length;

test('titles and descriptions fit and are not shared', () => {
  const all = [...Object.values(seo), ...guides];
  for (const key of ['title', 'description']) assert.equal(new Set(all.map((x) => x[key])).size, all.length, key);
  for (const g of guides) {
    assert.ok(g.title.length >= 25 && g.title.length <= 45, `${g.slug}: title has ${g.title.length} letters`);
    assert.ok(g.description.length >= 70 && g.description.length <= 160, `${g.slug}: description has ${g.description.length} letters`);
    assert.ok(!/["<>&]/.test(g.title + g.description), g.slug);
    for (const slug of g.tools) assert.ok(tools.some((t) => t.slug === slug), `${g.slug}: ${slug}`);
    assert.doesNotMatch(JSON.stringify(g), /on your device|\bserver|upload|LibreOffice|AES|Tesseract|—/i, g.slug);
  }
});

test('every guide has enough text, and its links and pictures work', async () => {
  const known = new Map();
  const works = async (path) => { if (!known.has(path)) known.set(path, (await ask(path)).status); return known.get(path); };
  const map = (await ask('/sitemap.xml')).text;
  for (const path of ['/guides', '/about', '/contact', ...guides.map((g) => `/guides/${g.slug}`)]) {
    const { status, text } = await ask(path);
    assert.equal(status, 200, path);
    assert.doesNotMatch(text, settings.legalName ? /undefined|noindex|\[your/ : /undefined|noindex/, path);
    assert.ok(map.includes(`<loc>${home}${path}</loc>`), `${path} is not in the sitemap`);
    assert.match(text, new RegExp(`<link rel="canonical" href="${home}${path}">`));
    JSON.parse(text.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    if (path.startsWith('/guides/')) assert.ok(words(main(text)) > 500, `${path} has ${words(main(text))} words`);
    for (const [, to] of text.matchAll(/<a [^>]*href="(\/[^"#]*)/g)) assert.equal(await works(to), 200, `${path} links to ${to}`);
    for (const [, to] of text.matchAll(/<img src="([^"]*)/g)) assert.equal((await ask(to)).type, 'image/png', to);
  }
});

test('no empty advertisement boxes, and none on pages that are mostly links', async () => {
  for (const path of ['/', '/guides', '/about', '/contact', '/account', '/nothing-here']) assert.doesNotMatch((await ask(path)).text, /class="ad"/, path);
  for (const path of ['/merge-pdf', `/guides/${guides[0].slug}`]) assert.doesNotMatch((await ask(path)).text, /class="adspace"(?! data-client="ca-pub-\d{16}" data-unit="\d{10}")/, path);
});
