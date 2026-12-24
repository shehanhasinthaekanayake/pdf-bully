// The server: Office conversion, its safety checks, and paid access against a stand-in for Paddle.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { settings } from '../src/settings.mjs';
import { posts } from '../src/blog.mjs';
import { createApp } from '../server/server.mjs';
import { createPaid } from '../server/paid.mjs';
import { createAccounts } from '../server/accounts.mjs';
import { createFiles } from '../server/files.mjs';
import { createDb } from '../server/db.mjs';
import { freshDb } from './database.mjs';
import { saving } from '../src/limits.mjs';

const read = (n) => readFileSync(`tests/samples/${n}`);
const servers = [];
async function run(options = {}) {
  const app = createApp({ siteUrl: '', dataDir: mkdtempSync(join(tmpdir(), 'pdfdata-')), db: createDb({ url: '' }), ...options });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  servers.push(app.server);
  const base = `http://localhost:${app.server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', body, headers: { Origin: base, ...headers } });
  return { ...app, base, post };
}
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));
const left = () => readdirSync(tmpdir()).filter((n) => n.startsWith('pdf-tools-'));
const rezip = (name, change) => { const z = unzipSync(read(name)); change(z); return Buffer.from(zipSync(z)); };

test('serves pages, and nothing outside the site folder', async () => {
  const { base } = await run();
  assert.equal((await fetch(`${base}/`)).status, 200);
  for (const p of ['/..%2f.env.example', '/%2e%2e/package.json', '/..%5cx', '/server/paid.mjs', '/x']) assert.equal((await fetch(base + p)).status, 404, p);
  for (const [from, to] of [['/merge-pdf.html', '/merge-pdf'], ['/images-to-pdf', '/jpg-to-pdf'], ['/merge-pdf/', '/merge-pdf'], ['/index.html', '/']]) {
    const r = await fetch(base + from, { redirect: 'manual' });
    assert.deepEqual([r.status, r.headers.get('location')], [301, to]);
  }
  assert.match(await (await fetch(`${base}/merge-pdf`)).text(), /<h1>Merge PDF files/);
  assert.equal((await (await fetch(`${base}/sitemap.xml`)).text()).match(/<loc>/g).length, 93 + (settings.blogOnline ? posts.length + 1 : 0));
  const wrongHost = await new Promise((r) => { import('node:http').then(({ get }) => get({ port: new URL(base).port, host: '127.0.0.1', headers: { Host: 'evil.example' } }, r)); });
  assert.equal(wrongHost.statusCode, 421);
});

test('refuses files it should not convert', async () => {
  const { post, base } = await run();
  const status = async (body, headers) => (await post('/api/convert/word-to-pdf', body, headers)).status;
  assert.equal(await status(read('report.docx'), { Origin: 'https://evil.example' }), 403);
  assert.equal((await fetch(`${base}/api/convert/word-to-pdf`, { method: 'POST', body: 'x' })).status, 403);
  assert.equal(await status(Buffer.alloc(500, 1)), 415);
  assert.equal(await status(read('sheet.xlsx')), 415);
  assert.equal(await status(Buffer.alloc(10 * 1024 * 1024 + 1)), 413);
  assert.equal(await status(rezip('report.docx', (z) => { z['word/vbaProject.bin'] = strToU8('x'); })), 415);
  assert.equal(await status(rezip('report.docx', (z) => { z['word/_rels/document.xml.rels'] = strToU8(strFromU8(z['word/_rels/document.xml.rels']).replace('</Relationships>', '<Relationship Id="z9" Type="http://x/image" Target="http://127.0.0.1:1/a.png" TargetMode="External"/></Relationships>')); })), 422);
  assert.equal(await status(rezip('report.docx', (z) => { z['word/document.xml'] = strToU8(strFromU8(z['word/document.xml']).replace('<w:body>', '<w:body><w:p><w:r><w:instrText> INCLUDEPICTURE "http://127.0.0.1:1/a.png" </w:instrText></w:r></w:p>')); })), 422);
  const formula = rezip('sheet.xlsx', (z) => { const k = Object.keys(z).find((n) => /sheet1\.xml$/.test(n)); z[k] = strToU8(strFromU8(z[k]).replace('<sheetData>', '<sheetData><row r="1"><c r="Z1"><f>_xlfn.WEBSERVICE("http://127.0.0.1:1/f")</f></c></row>')); });
  assert.equal((await post('/api/convert/excel-to-pdf', formula)).status, 422);
  assert.equal(await status(rezip('report.docx', (z) => { z['big.bin'] = new Uint8Array(310e6); })), 422);
  assert.deepEqual(left(), []);
});

test('converts Word, Excel and PowerPoint, deletes the files, and counts uses', async (t) => {
  const { post, office } = await run();
  if (!office) return t.skip('LibreOffice is not installed');
  const files = [['word', 'report.docx'], ['excel', 'sheet.xlsx'], ['powerpoint', 'deck.pptx']];
  await Promise.all(files.map(async ([tool, name]) => {
    const res = await post(`/api/convert/${tool}-to-pdf`, read(name));
    assert.equal(res.status, 200);
    assert.equal(Buffer.from(await res.arrayBuffer()).toString('latin1', 0, 5), '%PDF-');
  }));
  assert.deepEqual(left(), []);
  const broken = rezip('sheet.xlsx', (z) => { z['xl/workbook.xml'] = strToU8('<a'); });
  await Promise.all(Array.from({ length: 7 }, () => post('/api/convert/excel-to-pdf', broken).then((r) => r.arrayBuffer())));
  assert.equal((await post('/api/convert/excel-to-pdf', broken)).status, 429);
  assert.deepEqual(left(), []);
});

// ---------- payments ----------
const DAY = 86400e3;
function fakePaddle() {
  const db = { asked: [], down: false, transactions: {}, subscriptions: {}, adjustments: [],
    prices: { pri_y: { unit_price: { amount: '1900', currency_code: 'USD' }, billing_cycle: null }, pri_m: { unit_price: { amount: '300', currency_code: 'USD' }, billing_cycle: { interval: 'month' } } } };
  const fetch = async (url, o = {}) => {
    const u = new URL(url), [, kind, id] = u.pathname.split('/');
    db.asked.push(u.host + u.pathname);
    assert.equal(o.headers.Authorization, 'Bearer key');
    if (db.down) throw new Error('offline');
    let data = kind === 'adjustments' ? db.adjustments : db[kind]?.[id];
    if (u.pathname.endsWith('/portal-sessions')) data = { urls: { general: { overview: 'https://paddle.example/portal' } } };
    return new Response(JSON.stringify(data ? { data } : { error: { code: 'not_found' } }), { status: data ? 200 : 404 });
  };
  return { db, fetch };
}
const env = { PADDLE_ENV: 'sandbox', PADDLE_API_KEY: 'key', PADDLE_CLIENT_TOKEN: 'test_abc', PADDLE_PRICE_YEAR: 'pri_y', PADDLE_PRICE_MONTH: 'pri_m', PADDLE_WEBHOOK_SECRET: 'whsec' };
const txn = `txn_${'a1'.repeat(13)}`;
const sale = (o = {}) => ({ id: txn, status: 'completed', customer_id: 'ctm_1', billed_at: new Date().toISOString(), items: [{ price: { id: 'pri_y' } }], ...o });
async function shop(extra = {}) {
  const paddle = fakePaddle(), clock = { t: Date.now() }, dataDir = mkdtempSync(join(tmpdir(), 'pdfdata-')), pg = await freshDb(dataDir);
  const make = () => createPaid({ db: pg, env: { ...env, ...extra }, fetch: paddle.fetch, now: () => clock.t });
  const accounts = createAccounts({ db: pg, now: () => clock.t });
  const site = await run({ db: pg, paid: make(), accounts, dataDir });
  const json = async (path, data, cookie) => { const r = await site.post(path, JSON.stringify(data), cookie ? { Cookie: cookie } : {}); return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], full: r.headers.get('set-cookie'), ...(await r.json()) }; };
  const plan = async (cookie) => (await fetch(`${site.base}/api/plan`, { headers: { Cookie: cookie ?? '' } })).json();
  /** Makes an account, and a payment that was started from it. */
  const customer = async (email, o = {}) => {
    const { cookie, status } = await json('/api/account/signup', { email, password: 'correct horse' });
    assert.equal(status, 200);
    const { id } = (await plan(cookie)).account;
    return { cookie, id, pay: (more = {}) => { paddle.db.transactions[txn] = sale({ custom_data: { account: id }, ...o, ...more }); } };
  };
  return { ...site, ...paddle, pg, clock, dataDir, make, json, plan, customer };
}

test('without Paddle settings, payments are off and the tools still work', async () => {
  const { base, post } = await run({ paid: createPaid({ db: null, env: {} }) });
  assert.deepEqual(await (await fetch(`${base}/api/plan`)).json(), { open: false, google: false, account: null, access: null });
  assert.equal((await post('/api/paid/claim', JSON.stringify({ transaction: txn }))).status, 401);
  await assert.rejects(createPaid({ db: null, env: {} }).claim('a', { transaction: txn }), { status: 503 });
  assert.match(createPaid({ db: null, env: { ...env, PADDLE_ENV: 'live' } }).status(), /off.*live/);
});

test('accounts: sign up, log in, change the password, log out', async () => {
  const s = await shop();
  const go = (path, data, cookie) => s.json(`/api/account/${path}`, data, cookie);
  assert.equal((await go('signup', { email: 'nope', password: 'correct horse' })).status, 400);
  assert.equal((await go('signup', { email: 'a@example.com', password: 'short' })).status, 400);
  assert.equal((await go('signup', { email: { a: 1 }, password: ['12345678'] })).status, 400);
  const made = await go('signup', { email: ' Ann@Example.com ', password: 'correct horse' });
  assert.equal(made.email, 'ann@example.com');
  assert.match(made.full, /^login=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Lax/);
  assert.equal((await go('signup', { email: 'ann@example.com', password: 'another one' })).status, 409);
  const stored = JSON.stringify([await s.pg.ask('select * from accounts'), await s.pg.ask('select * from logins')]);
  assert.match(stored, /ann@example\.com/);
  assert.ok(!stored.includes('correct horse') && !stored.includes(made.cookie.slice(6)), 'neither the password nor the cookie is stored');
  assert.equal((await go('login', { email: 'ann@example.com', password: 'wrong horse' })).status, 401);
  assert.equal((await go('login', { email: 'bob@example.com', password: 'correct horse' })).status, 401);
  const second = await go('login', { email: 'ANN@example.com', password: 'correct horse' });
  assert.equal((await s.plan(second.cookie)).account.email, 'ann@example.com');
  assert.equal((await fetch(`${s.base}/api/account/login`, { method: 'POST', body: '{}', headers: { Origin: 'https://evil.example' } })).status, 403);
  // Changing the password logs out everywhere else.
  assert.equal((await go('password', { old: 'correct horse', password: 'battery staple' })).status, 401);
  assert.equal((await go('password', { old: 'x', password: 'battery staple' }, made.cookie)).status, 403);
  const changed = await go('password', { old: 'correct horse', password: 'battery staple' }, made.cookie);
  assert.equal(changed.status, 200);
  assert.equal((await s.plan(second.cookie)).account, null);
  assert.ok((await s.plan(changed.cookie)).account);
  assert.match((await go('logout', {}, changed.cookie)).full, /^login=; .*Max-Age=0/);
  assert.equal((await s.plan(changed.cookie)).account, null, 'an old cookie stops working after logging out');
  // The owner's command works while the website runs.
  const owner = createAccounts({ db: s.pg.again() });
  const given = await owner.resetPassword('ann@example.com');
  assert.equal((await go('login', { email: 'ann@example.com', password: 'battery staple' })).status, 401);
  const last = await go('login', { email: 'ann@example.com', password: given });
  assert.equal(last.status, 200);
  s.clock.t += 61 * DAY;
  assert.equal((await s.plan(last.cookie)).account, null, 'a login ends by itself');
  await owner.remove('ann@example.com');
  assert.equal((await go('login', { email: 'ann@example.com', password: given })).status, 401);
});

test('accounts and payments from the old files are taken in once', async () => {
  const s = await shop(), day = new Date(s.clock.t - 5 * DAY).toISOString(), id = 'c0a80101-0000-4000-8000-000000000001';
  await s.json('/api/account/signup', { email: 'ann@example.com', password: 'correct horse' });
  const [ann] = await s.pg.ask('select salt, hash from accounts');
  // The same account, as the website kept it before.
  const dataDir = mkdtempSync(join(tmpdir(), 'pdfdata-')), old = await freshDb(dataDir), token = 'ab'.repeat(32), mark = createHash('sha256').update(token).digest('hex');
  writeFileSync(join(dataDir, 'accounts.json'), JSON.stringify([{ id, email: 'ann@example.com', ...ann, created: day, logins: [{ mark, until: s.clock.t + 9 * DAY }] }, { id: id.replace(/1$/, '2'), email: 'bob@gmail.com', google: '77', created: day, logins: [] }]));
  writeFileSync(join(dataDir, 'customers-sandbox.json'), JSON.stringify([{ transaction: txn, account: id, subscription: null, customer: 'ctm_1', plan: 'year', repeats: false, until: s.clock.t + 90 * DAY, checked: s.clock.t, stale: false }]));
  const site = (db) => run({ db, dataDir, accounts: createAccounts({ db }), paid: createPaid({ db, env, fetch: s.fetch }) });
  const plan = async (base) => (await fetch(`${base}/api/plan`, { headers: { Cookie: `login=${token}` } })).json();
  const [one, two] = await Promise.all([site(old), site(old.again())]); // two at the same time take them in only once
  for (const got of await Promise.all([plan(one.base), plan(two.base)])) assert.deepEqual([got.account, got.access?.repeats], [{ id, email: 'ann@example.com', password: true }, false]);
  assert.equal((await one.post('/api/account/login', JSON.stringify({ email: 'ann@example.com', password: 'correct horse' }))).status, 200);
  await createAccounts({ db: old }).remove('bob@gmail.com');
  const later = old.again();
  assert.deepEqual((await later.ask('select email from accounts')).map((a) => a.email), ['ann@example.com'], 'a deleted account does not come back after a restart');
});

test('without the database the tools go on, and only accounts say they are not available', async () => {
  const db = createDb({ url: 'postgres://nobody@127.0.0.1:9/none', dataDir: tmpdir() }), Cookie = `login=${'ab'.repeat(32)}`;
  const { base, post } = await run({ db, accounts: createAccounts({ db }), paid: createPaid({ db, env }) });
  assert.match(await (await fetch(`${base}/api/plan.js`, { headers: { Cookie } })).text(), /"paid":false/);
  assert.equal((await fetch(`${base}/edit-pdf`)).status, 200);
  assert.equal((await fetch(`${base}/api/health`)).status, 503);
  const r = await post('/api/account/login', JSON.stringify({ email: 'ann@example.com', password: 'correct horse' }));
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /^Accounts are not available right now/);
  // Paddle sends a notice again if it did not get through.
  const body = JSON.stringify({ event_type: 'transaction.completed', data: { id: txn } }), ts = Math.floor(Date.now() / 1000);
  assert.equal((await post('/api/paddle/webhook', body, { 'Paddle-Signature': `ts=${ts};h1=${createHmac('sha256', 'whsec').update(`${ts}:${body}`).digest('hex')}` })).status, 503);
});

test('password guessing is slowed down', async () => {
  const s = await shop();
  const tries = [];
  for (let i = 0; i < 31; i++) tries.push((await s.json('/api/account/signup', { email: `x${i}@example.com`, password: 'short' })).status);
  assert.deepEqual([tries[29], tries[30]], [400, 429]);
});

test('a real payment turns the plan on, and only for the account that paid', async () => {
  const s = await shop();
  const offer = await s.plan();
  assert.equal(offer.items.length, 2);
  assert.equal(offer.token, undefined, 'the payment window cannot be opened without an account');
  assert.equal((await s.json('/api/paid/claim', { transaction: txn })).status, 401);
  const ann = await s.customer('ann@example.com'), bob = await s.customer('bob@example.com');
  const mine = await s.plan(ann.cookie);
  assert.equal(mine.token, 'test_abc');
  assert.ok(!JSON.stringify(mine).includes('"key":"key"') && !JSON.stringify(mine).includes('whsec') && !JSON.stringify(mine).includes('hash'));
  const claim = (c) => s.json('/api/paid/claim', { transaction: txn }, c.cookie);
  assert.equal((await claim(ann)).status, 404, 'unknown payment');
  ann.pay({ status: 'draft' });
  assert.equal((await claim(ann)).status, 404, 'not paid');
  ann.pay({ items: [{ price: { id: 'pri_other' } }] });
  assert.equal((await claim(ann)).status, 404, 'a different product');
  ann.pay({ custom_data: null });
  assert.equal((await claim(ann)).status, 404, 'a payment without an account');
  ann.pay();
  assert.equal((await claim(bob)).status, 404, 'someone else');
  const got = await claim(ann);
  assert.equal(got.status, 200);
  assert.ok(Math.abs(got.until - Date.now() - 365 * DAY) < DAY);
  assert.equal((await s.plan(ann.cookie)).access.repeats, false);
  assert.equal((await s.plan(bob.cookie)).access, null);
  assert.match(await (await fetch(`${s.base}/api/plan.js`, { headers: { Cookie: ann.cookie } })).text(), /"paid":true/);
  assert.ok(s.db.asked.every((a) => a.startsWith('sandbox-api.paddle.com')));
  // Another device, and after a restart.
  const other = await s.json('/api/account/login', { email: 'ann@example.com', password: 'correct horse' });
  assert.ok((await s.plan(other.cookie)).access);
  assert.ok(await s.make().current(ann.id));
  assert.equal((await s.json('/api/paid/manage', {}, ann.cookie)).url, 'https://paddle.example/portal');
  assert.equal((await s.json('/api/paid/manage', {}, bob.cookie)).status, 403);
  assert.equal((await s.json('/api/paid/manage', {})).status, 401);
  // Paid limit for uploads: 11 MB is over the free limit but fine here (then refused as not a Word file).
  if (s.office) assert.equal((await s.post('/api/convert/word-to-pdf', Buffer.alloc(11 * 1024 * 1024), { Cookie: ann.cookie })).status, 415);
  s.clock.t += 366 * DAY;
  assert.equal(await s.make().current(ann.id), null, 'ends after 12 months');
});

test('a payment notice turns the plan on even if the customer closed the page', async () => {
  const s = await shop();
  const ann = await s.customer('ann@example.com');
  ann.pay();
  const body = JSON.stringify({ event_type: 'transaction.completed', data: { id: txn } }), ts = Math.floor(Date.now() / 1000);
  const h1 = createHmac('sha256', 'whsec').update(`${ts}:${body}`).digest('hex');
  assert.equal((await fetch(`${s.base}/api/paddle/webhook`, { method: 'POST', body, headers: { 'Paddle-Signature': `ts=${ts};h1=${h1}` } })).status, 200);
  await new Promise((r) => setTimeout(r, 200));
  assert.ok((await s.plan(ann.cookie)).access);
});

test('refund notice ends access; forged and old notices do nothing', async () => {
  const s = await shop();
  const ann = await s.customer('ann@example.com'), { cookie } = ann;
  ann.pay();
  assert.equal((await s.json('/api/paid/claim', { transaction: txn }, cookie)).status, 200);
  s.db.adjustments.push({ status: 'approved', action: 'refund', type: 'full' });
  const body = JSON.stringify({ event_type: 'adjustment.updated', data: { id: 'adj_1', transaction_id: txn } });
  const sign = (secret, ts) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`;
  const ts = Math.floor(Date.now() / 1000);
  const notice = (h) => fetch(`${s.base}/api/paddle/webhook`, { method: 'POST', body, headers: h ? { 'Paddle-Signature': h } : {} }).then((r) => r.status);
  assert.equal(await notice(), 401);
  assert.equal(await notice(sign('wrong', ts)), 401);
  assert.equal(await notice(sign('whsec', ts - 4000)), 401);
  assert.ok((await s.plan(cookie)).access);
  assert.equal(await notice(sign('whsec', ts)), 200);
  assert.equal((await s.plan(cookie)).access, null);
});

test('a renewing plan follows Paddle, survives an outage, and ends after cancelling', async () => {
  const s = await shop();
  const ends = (d) => ({ current_billing_period: { ends_at: new Date(s.clock.t + d * DAY).toISOString() } });
  const ann = await s.customer('ann@example.com');
  ann.pay({ subscription_id: 'sub_1', items: [{ price: { id: 'pri_m' } }] });
  s.db.subscriptions.sub_1 = ends(30);
  assert.equal((await s.json('/api/paid/claim', { transaction: txn }, ann.cookie)).status, 200);
  const plan = async () => { const p = await s.paid.current(ann.id); return { access: p }; };
  assert.equal((await plan()).access.repeats, true);
  s.db.subscriptions.sub_1 = { ...ends(30), scheduled_change: { action: 'cancel' } };
  assert.equal((await s.paid.current(ann.id, true)).repeats, false, 'cancelled, and on until the period ends');
  s.clock.t += 32 * DAY;
  s.db.subscriptions.sub_1 = ends(28);
  assert.ok((await plan()).access, 'renewed');
  s.clock.t += 5 * DAY;
  s.db.down = true;
  assert.ok((await plan()).access, 'still on while Paddle is down');
  s.db.down = false;
  s.clock.t += 40 * DAY;
  s.db.subscriptions.sub_1 = { current_billing_period: null, canceled_at: new Date(s.clock.t - DAY).toISOString() };
  assert.equal((await plan()).access, null);
});

test('saved PDFs: only the owner gets them, they can be replaced and deleted, and there is a limit', async () => {
  const s = await shop(), ann = await s.customer('ann@example.com'), bob = await s.customer('bob@example.com');
  const pdf = (text, size = 0) => Buffer.concat([Buffer.from(`%PDF-1.7\n${text}`), Buffer.alloc(size)]);
  const save = async (who, body, query = {}, headers = {}) => { const r = await s.post(`/api/saved?${new URLSearchParams(query)}`, body, { ...(who && { Cookie: who.cookie }), ...headers }); return { status: r.status, ...(await r.json()) }; };
  const get = (path, who) => fetch(s.base + path, { headers: { Cookie: who?.cookie ?? '' } });
  const list = async (who) => (await (await get('/api/saved', who)).json()).files;
  assert.deepEqual([(await save(null, pdf('x'))).status, (await get('/api/saved')).status, (await s.json('/api/saved/delete', { id: 'x' })).status], [401, 401, 401]);
  assert.equal((await save(ann, pdf('x'), {}, { Origin: 'https://evil.example' })).status, 403, 'other websites cannot save here');
  assert.equal((await save(ann, 'hello')).status, 400);
  const one = await save(ann, pdf('one'), { name: '../සිංහල "a"\u202e.pdf' });
  assert.deepEqual([one.status, one.name], [200, '.. සිංහල a']);
  const back = await get(`/api/saved/${one.id}`, ann);
  assert.deepEqual([await back.text(), back.headers.get('cache-control')], ['%PDF-1.7\none', 'no-store']);
  assert.match(back.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''[\w.%-]+\.pdf$/);
  // Nobody else, and no way around it.
  for (const [who, code] of [[bob, 404], [null, 401]]) assert.equal((await get(`/api/saved/${one.id}`, who)).status, code);
  for (const id of [`../${ann.id}/${one.id}`, `..%2f${ann.id}%2f${one.id}`, 'list.json', '']) assert.notEqual((await get(`/api/saved/${id}`, bob)).headers.get('content-type'), 'application/pdf', id);
  await s.json('/api/saved/delete', { id: one.id }, bob.cookie);
  assert.notEqual((await save(bob, pdf('mine now'), { id: one.id })).id, one.id);
  // Saving again replaces it.
  assert.equal((await save(ann, pdf('two'), { id: one.id, name: 'Two' })).id, one.id);
  assert.deepEqual((await list(ann)).map((f) => f.name), ['Two']);
  assert.equal(await (await get(`/api/saved/${one.id}`, ann)).text(), '%PDF-1.7\ntwo');
  // Limits. A PDF that does not fit leaves nothing behind, also when its size was not told.
  const files = createFiles({ db: s.pg, dataDir: s.dataDir }), big = pdf('', saving.free.mb * 1024 * 1024);
  assert.equal((await save(ann, big)).status, 413);
  await assert.rejects(files.save(ann.id, [big], { level: 'free' }), { status: 413 });
  for (let i = 1; i < saving.free.files; i++) assert.equal((await save(ann, pdf('n'))).status, 200);
  assert.equal((await save(ann, pdf('n'))).status, 409);
  assert.equal((await save(ann, pdf('three'), { id: one.id })).status, 200, 'replacing still works when it is full');
  await assert.rejects(createFiles({ db: s.pg, dataDir: s.dataDir, spare: 1e18 }).save(bob.id, [pdf('n')], { level: 'free' }), { status: 503 });
  const folder = join(s.dataDir, 'saved', ann.id);
  assert.equal(readdirSync(folder).length, saving.free.files);
  // Deleting takes the file off the disk.
  assert.equal((await s.json('/api/saved/delete', { id: one.id }, ann.cookie)).status, 200);
  assert.equal((await get(`/api/saved/${one.id}`, ann)).status, 404);
  assert.ok(!existsSync(join(folder, `${one.id}.pdf`)));
  files.clear(ann.id);
  assert.ok(!existsSync(folder) && (await list(bob)).length === 1);
});

test('saving from the editor to a new account, and opening it again', async () => {
  const { chromium } = await import('playwright-core');
  const s = await shop(), browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 850 } });
    await context.route(/google-analytics|googletagmanager|analytics\.google/, (r) => r.abort());
    const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${name}.png`) }); };
    const ready = (p) => p.waitForSelector('.studio[data-ready=true]');
    const page = await context.newPage(), problems = [];
    context.on('weberror', (e) => problems.push(e.error().message));
    await page.goto(`${s.base}/edit-pdf`);
    await page.setInputFiles('input[type=file]', 'tests/samples/report.pdf');
    await ready(page);
    await page.click('text="Add blank page"');
    await page.waitForTimeout(300);
    await ready(page);
    await page.click('.tools button:has-text("Divide page")');
    await page.click('text="Divide the whole page"');
    await page.click('[aria-label="Split side by side: 2 parts"]');
    await page.waitForTimeout(300);
    const press = async () => { const [tab] = await Promise.all([context.waitForEvent('page'), page.click('text="Save to my account"')]); return tab; };
    let tab = await press();
    await tab.waitForSelector('h2:text-is("Create an account")');
    assert.match(await tab.textContent('form'), /Create a free account to save report\.pdf/);
    await shot(tab, 'save-new-account'); await shot(page, 'save-editor');
    await tab.fill('[name=email]', 'ann@example.com');
    await tab.fill('[name=password]', 'correct horse');
    await tab.click('button.main');
    await tab.waitForSelector('.saved li');
    await page.waitForSelector('text="Saved to your account."');
    await shot(tab, 'save-list'); await shot(page, 'save-done');
    await tab.close();
    // Pressing it again replaces the same PDF, without asking anything.
    tab = await press();
    await tab.waitForSelector('text=/report\\.pdf is saved/');
    assert.equal(await tab.locator('.saved li').count(), 1);
    // It opens with its parts, and is saved in the same place again.
    await tab.click('[aria-label="Open report"]');
    await ready(tab);
    assert.equal(new URL(tab.url()).pathname + new URL(tab.url()).search, '/edit-pdf');
    await tab.locator('.strip .thumb').nth(1).click();
    await tab.waitForTimeout(300);
    await ready(tab);
    await tab.click('.tools button:has-text("Divide page")');
    await tab.waitForSelector('.part');
    assert.equal(await tab.locator('.part').count(), 2);
    assert.deepEqual(problems, []);
    // Logging out and deleting.
    await tab.close();
    tab = await context.newPage();
    await tab.goto(`${s.base}/account`);
    tab.on('dialog', (d) => d.accept());
    await tab.click('[aria-label="Delete report"]');
    await tab.waitForSelector('text=/Nothing saved yet/');
    await tab.click('text="Log out"');
    await tab.waitForSelector('h2:text-is("Log in")');
  } finally { await browser.close(); }
});

test('buying, in a browser, with a stand-in for the Paddle window', async () => {
  const { chromium } = await import('playwright-core');
  const s = await shop();
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  try {
    const page = await browser.newPage();
    await page.route('https://cdn.paddle.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.Paddle={Environment:{set(m){this.mode=m}},Initialize(o){this.o=o},Checkout:{open(c){window.opened=c;setTimeout(()=>Paddle.o.eventCallback({name:'checkout.completed',data:{transaction_id:'${txn}'}}),300)},close(){}}};` }));
    await page.goto(`${s.base}/pricing`);
    await page.waitForSelector('text="Test mode."');
    assert.match(await page.textContent('.prices'), /\$19[\s\S]*\$3/);
    const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`), fullPage: true }); };
    await shot('plans-logged-out');
    assert.equal(await page.locator('.prices button').count(), 0, 'nothing to buy without an account');
    await page.click('text="Log in to buy" >> nth=0');
    await page.waitForSelector('h2:text-is("Create an account")');
    await shot('account-create');
    await page.fill('[name=email]', 'ann@example.com');
    await page.fill('[name=password]', 'correct horse');
    await page.click('button.main');
    await page.waitForSelector('text="You are logged in as ann@example.com."');
    await shot('plans-open');
    await page.click('text="Buy 12 months"');
    const opened = await page.waitForFunction(() => window.opened).then((h) => h.jsonValue());
    assert.equal(opened.items[0].priceId, 'pri_y');
    s.db.transactions[txn] = sale({ custom_data: opened.customData });
    await page.waitForSelector('text="Plus is on"');
    assert.equal(opened.customer.email, 'ann@example.com');
    await shot('plans-owned');
    await page.goto(`${s.base}/${s.office ? 'word-to-pdf' : 'merge-pdf'}`);
    await page.waitForSelector('text=/Your plan covers/');
    await page.waitForFunction(() => document.querySelector('.ad')?.hidden ?? true);
    if (s.office) {
      await page.setInputFiles('input[type=file]', 'tests/samples/report.docx');
      const [d] = await Promise.all([page.waitForEvent('download'), page.click('button.main[type=submit]')]);
      assert.equal(d.suggestedFilename(), 'report.pdf');
    }
    await page.goto(`${s.base}/account`);
    await page.waitForSelector('text="Plus is on"');
    await page.click('summary');
    await shot('account-inside');
    await page.fill('[name=old]', 'correct horse');
    await page.fill('[name=password]', 'battery staple');
    await page.click('text="Change password" >> nth=1');
    await page.waitForSelector('text="Your password is changed."');
    await page.click('text="Log out"');
    await page.waitForSelector('h2:text-is("Log in")');
    await page.fill('[name=email]', 'ann@example.com');
    await page.fill('[name=password]', 'correct horse');
    await page.click('button.main');
    await page.waitForSelector('text="The email address or password is not right."');
    await page.setViewportSize({ width: 375, height: 740 });
    await shot('account-login-phone');
    await page.fill('[name=password]', 'battery staple');
    await page.click('button.main');
    await page.waitForSelector('text="Plus is on"');
  } finally { await browser.close(); }
});
