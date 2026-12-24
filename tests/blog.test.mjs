// The blog: real text, valid facts, working links, and out of sight on the live website until it is turned on.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tools } from '../src/tools.mjs';
import { seo } from '../src/seo.mjs';
import { guides } from '../src/guides.mjs';
import { posts } from '../src/blog.mjs';
import { createApp } from '../server/server.mjs';

const servers = [];
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));
async function run(siteUrl, blogOnline) {
  const { server } = createApp({ siteUrl, blogOnline, office: null, dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  const port = server.address().port, host = siteUrl ? new URL(siteUrl).host : `localhost:${port}`;
  return (path) => new Promise((done, fail) => get({ port, host: '127.0.0.1', path, headers: { Host: host } }, async (res) => {
    const parts = []; for await (const p of res) parts.push(p);
    done({ status: res.statusCode, type: res.headers['content-type'], text: Buffer.concat(parts).toString(), home: `http://${host}` });
  }).on('error', fail));
}
const words = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<[^>]+>/g, ' ').match(/[A-Za-z0-9]+/g).length;

test('posts have what search engines need, newest first', () => {
  const all = [...Object.values(seo), ...guides, ...posts];
  for (const key of ['title', 'description']) assert.equal(new Set(all.map((x) => x[key])).size, all.length, key);
  for (const p of posts) {
    assert.match(p.slug, /^[a-z0-9-]+$/);
    assert.ok(p.title.length >= 25 && p.title.length <= 45, `${p.slug}: title has ${p.title.length} letters`);
    assert.ok(p.description.length >= 70 && p.description.length <= 160, `${p.slug}: description has ${p.description.length} letters`);
    assert.ok(!/["<>&]/.test(p.title + p.description), p.slug);
    for (const d of [p.date, p.changed ?? p.date]) assert.equal(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10), d, p.slug);
    for (const slug of p.tools) assert.ok(tools.some((t) => t.slug === slug), `${p.slug}: ${slug}`);
  }
  assert.deepEqual(posts.map((p) => p.date), posts.map((p) => p.date).sort().reverse());
});

test('on this computer every post opens, and its links and pictures work', async () => {
  const ask = await run('', false), known = new Map();
  const works = async (path) => { if (!known.has(path)) known.set(path, (await ask(path)).status); return known.get(path); };
  for (const path of ['/blog', ...posts.map((p) => `/blog/${p.slug}`)]) {
    const { status, text, home } = await ask(path);
    assert.equal(status, 200, path);
    assert.doesNotMatch(text, /undefined|Invalid Date/, path);
    assert.ok(text.includes(`<link rel="canonical" href="${home}${path}">`), path);
    JSON.parse(text.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    if (path !== '/blog') assert.ok(words(text) > 400, `${path} has ${words(text)} words`);
    for (const [, to] of text.matchAll(/<a [^>]*href="(\/[^"#]*)/g)) assert.equal(await works(to), 200, `${path} links to ${to}`);
    for (const [, to] of text.matchAll(/<img src="([^"]*)/g)) assert.equal((await ask(to)).type, 'image/png', to);
  }
});

test('the live website shows the blog only when it is turned on', async () => {
  const paths = ['/blog', '/blog/', '/blog.html', '/x/..%2fblog', ...posts.map((p) => `/blog/${p.slug}`), '/assets/blog/marked-invoice.png'];
  const off = await run('https://pdf.example', false), on = await run('https://pdf.example', true);
  for (const path of paths) assert.ok([301, 404].includes((await off(path)).status), path);
  assert.doesNotMatch((await off('/sitemap.xml')).text, /\/blog/);
  assert.equal((await off('/guides')).status, 200);
  const map = (await on('/sitemap.xml')).text;
  for (const path of ['/blog', ...posts.map((p) => `/blog/${p.slug}`)]) {
    assert.equal((await on(path)).status, 200, path);
    assert.ok(map.includes(`<loc>https://pdf.example${path}</loc>`), path);
  }
});
