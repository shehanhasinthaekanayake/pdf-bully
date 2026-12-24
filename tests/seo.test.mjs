// What search engines see: every tool page has its own text, valid facts and working links.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { get } from 'node:http';
import { tools } from '../src/tools.mjs';
import { seo } from '../src/seo.mjs';
import { createApp } from '../server/server.mjs';

const live = 'https://pdf.example';
const servers = [];
async function run(siteUrl) {
  const { server } = createApp({ siteUrl, office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  const port = server.address().port, host = siteUrl ? new URL(siteUrl).host : `localhost:${port}`;
  return (path) => new Promise((done, fail) => get({ port, host: '127.0.0.1', path, headers: { Host: host } }, async (res) => {
    const parts = []; for await (const p of res) parts.push(p);
    const data = Buffer.concat(parts);
    done({ status: res.statusCode, headers: res.headers, data, text: data.toString() });
  }).on('error', fail));
}
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));
const one = (html, re) => { const all = [...html.matchAll(re)]; assert.equal(all.length, 1, `${re} found ${all.length} times`); return all[0][1]; };
const words = (html) => html.replace(/<[^>]+>/g, ' ').toLowerCase().match(/[a-z0-9]+/g);

test('every tool has its own text of a good length', () => {
  assert.deepEqual(Object.keys(seo).sort(), tools.map((t) => t.slug).sort());
  for (const key of ['title', 'description', 'heading', 'how']) assert.equal(new Set(Object.values(seo).map((s) => s[key])).size, tools.length, `two pages share a ${key}`);
  const sentences = new Map();
  for (const [slug, s] of Object.entries(seo)) {
    assert.ok(s.title.length >= 25 && s.title.length <= 45, `${slug}: title has ${s.title.length} letters`);
    assert.ok(s.description.length >= 70 && s.description.length <= 160, `${slug}: description has ${s.description.length} letters`);
    assert.ok(!/["<>&]/.test(s.title + s.description), slug);
    assert.ok(s.related.length === 6 && new Set(s.related).size === 6 && !s.related.includes(slug), `${slug}: related`);
    for (const [, text] of [...s.about, ...s.faq]) { assert.ok(!sentences.has(text), `${slug} repeats ${sentences.get(text)}`); sentences.set(text, slug); }
  }
  for (const t of tools) assert.ok(Object.values(seo).filter((s) => s.related.includes(t.slug)).length >= 2, `${t.slug} is linked from fewer than two tools`);
});

test('no technical wording that customers do not need', () => {
  for (const [slug, s] of Object.entries(seo)) assert.doesNotMatch(JSON.stringify(s), /on your device|browser|\bserver|upload|LibreOffice (?!Writer|Calc)|AES|Tesseract/i, slug);
});

test('pages, facts, pictures and links, at the live address', async () => {
  const ask = await run(live);
  const known = new Map();
  const works = async (path) => { if (!known.has(path)) known.set(path, (await ask(path)).status); return known.get(path); };
  for (const t of tools) {
    const { status, text: html } = await ask(`/${t.slug}`), url = `${live}/${t.slug}`;
    assert.equal(status, 200);
    assert.doesNotMatch(html, /localhost|undefined|noindex/, t.slug);
    assert.equal(one(html, /<h1>(.*?)<\/h1>/g), seo[t.slug].heading);
    assert.ok(one(html, /<title>(.*?)<\/title>/g).startsWith(seo[t.slug].title));
    assert.equal(one(html, /<link rel="canonical" href="(.*?)">/g), url);
    assert.equal(one(html, /<meta name="description" content="(.*?)">/g), seo[t.slug].description);
    const graph = JSON.parse(one(html, /<script type="application\/ld\+json">(.*?)<\/script>/gs))['@graph'];
    assert.deepEqual(graph.map((g) => g['@type']), ['WebApplication', 'BreadcrumbList', 'Organization']);
    assert.equal(graph[0].url, url);
    assert.equal(graph[0].offers.price, 0);
    const picture = await ask(new URL(one(html, /<meta property="og:image" content="(.*?)">/g)).pathname);
    assert.equal(picture.headers['content-type'], 'image/png', t.slug);
    assert.deepEqual([picture.data.readUInt32BE(16), picture.data.readUInt32BE(20)], [1200, 630]);
    assert.ok(words(html.slice(html.indexOf('<main'), html.indexOf('</main>'))).length > 250, `${t.slug} says too little`);
    for (const [, path] of html.matchAll(/<a [^>]*href="(\/[^"#]*)/g)) assert.equal(await works(path), 200, `${t.slug} links to ${path}`);
  }
});

test('the list for search engines, and what they may read', async () => {
  const ask = await run(live);
  const list = [...(await ask('/sitemap.xml')).text.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  for (const t of tools) assert.ok(list.includes(`${live}/${t.slug}`), t.slug);
  assert.ok(!list.some((l) => l.endsWith('/account')));
  assert.match((await ask('/account')).text, /<meta name="robots" content="noindex">/);
  assert.match((await ask('/robots.txt')).text, /Allow: \/api\/plan\.js\nDisallow: \/api\/\nSitemap: https:\/\/pdf\.example\/sitemap\.xml/);
  assert.equal((await ask('/nothing-here')).status, 404);
});

test('on this computer the local address is used', async () => {
  const { text } = await (await run(''))('/merge-pdf');
  assert.match(one(text, /<link rel="canonical" href="(.*?)">/g), /^http:\/\/localhost:\d+\/merge-pdf$/);
});
