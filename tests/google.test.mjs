// Logging in with Google, against a stand-in for Google.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/server.mjs';
import { createAccounts } from '../server/accounts.mjs';
import { createGoogle } from '../server/google.mjs';
import { createPaid } from '../server/paid.mjs';
import { freshDb } from './database.mjs';

const env = { GOOGLE_CLIENT_ID: 'us', GOOGLE_CLIENT_SECRET: 'shh' };
const open = [];
after(() => open.forEach((s) => { s.closeAllConnections(); s.close(); }));

async function run(settings = env) {
  const fake = { person: { sub: '1', email: 'ann@gmail.com', email_verified: true }, change: {}, sent: null };
  const fetch = async (url, o) => {
    assert.equal(url, 'https://oauth2.googleapis.com/token');
    fake.sent = Object.fromEntries(o.body);
    const claims = { iss: 'https://accounts.google.com', aud: 'us', exp: Date.now() / 1000 + 3600, nonce: fake.nonce, ...fake.person, ...fake.change };
    return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` });
  };
  const dataDir = mkdtempSync(join(tmpdir(), 'pdfdata-')), db = await freshDb(dataDir);
  const app = createApp({ siteUrl: '', dataDir, office: null, db, paid: createPaid({ db, env: {} }), accounts: createAccounts({ db }), google: createGoogle({ env: settings, fetch }) });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  open.push(app.server);
  const base = `http://localhost:${app.server.address().port}`;
  const get = (path, cookie = '') => globalThis.fetch(base + path, { redirect: 'manual', headers: { Cookie: cookie } });
  const cookies = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]);
  const begin = async (buy = '') => {
    const r = await get(`/api/account/google${buy}`), to = new URL(r.headers.get('location')).searchParams;
    fake.nonce = to.get('nonce');
    return { to, kept: cookies(r)[0] };
  };
  const login = async ({ also = '', buy } = {}) => {
    const { to, kept } = await begin(buy), r = await get(`/api/account/google/back?code=c&state=${to.get('state')}`, `${kept}; ${also}`);
    return { to: r.headers.get('location'), query: to, cookie: cookies(r).find((c) => c.startsWith('login=')) };
  };
  const post = (path, data) => globalThis.fetch(base + path, { method: 'POST', headers: { Origin: base }, body: JSON.stringify(data) });
  const plan = async (cookie) => (await get('/api/plan', cookie)).json();
  return { base, fake, get, begin, login, post, plan };
}

test('off without Google settings', async () => {
  const s = await run({});
  assert.equal((await s.get('/api/account/google')).status, 404);
  assert.equal((await s.plan()).google, false);
});

test('makes an account, and finds it again even if the email address changed', async () => {
  const s = await run();
  const first = await s.login();
  assert.equal(first.to, '/account');
  assert.equal(first.query.get('redirect_uri'), `${s.base}/api/account/google/back`);
  assert.equal(createHash('sha256').update(s.fake.sent.code_verifier).digest('base64url'), first.query.get('code_challenge'));
  const { account } = await s.plan(first.cookie);
  assert.deepEqual([account.email, account.password], ['ann@gmail.com', false]);
  s.fake.person.email = 'new@gmail.com';
  const again = await s.login({ buy: '?buy' });
  assert.equal(again.to, '/pricing');
  assert.equal((await s.plan(again.cookie)).account.id, account.id);
  for (const password of ['', 'whatever 1']) assert.equal((await s.post('/api/account/login', { email: 'ann@gmail.com', password })).status, 401, 'no password to log in with');
});

test('refuses logins that are not ours', async () => {
  const s = await run();
  const { to, kept } = await s.begin();
  const back = async (q, c) => { const r = await s.get(`/api/account/google/back?${q}`, c); return [r.headers.get('location'), r.headers.getSetCookie().some((x) => x.startsWith('login='))]; };
  assert.deepEqual(await back(`code=c&state=${to.get('state')}`, ''), ['/account?problem=google', false], 'another browser');
  assert.deepEqual(await back('code=c&state=wrong', kept), ['/account?problem=google', false]);
  assert.deepEqual(await back('error=access_denied', kept), ['/account?problem=stopped', false]);
  for (const change of [{ aud: 'them' }, { iss: 'https://evil.example' }, { exp: 1 }, { nonce: 'x' }, { sub: undefined }]) {
    s.fake.change = change;
    assert.equal((await s.login()).to, '/account?problem=google', JSON.stringify(change));
  }
  s.fake.change = { email_verified: false };
  assert.equal((await s.login()).to, '/account?problem=email');
});

test('an existing password account with the same address', async () => {
  const s = await run();
  const signUp = async (email) => (await s.post('/api/account/signup', { email, password: 'correct horse' })).headers.get('set-cookie').split(';')[0];
  const enter = async (email) => (await s.post('/api/account/login', { email, password: 'correct horse' })).status;
  // Someone who may not own the address made it: Google wins, and they are shut out.
  const stranger = await signUp('ann@gmail.com'), mine = await s.login();
  assert.equal(mine.to, '/account?linked');
  assert.ok((await s.plan(mine.cookie)).account);
  assert.equal((await s.plan(stranger)).account, null);
  assert.equal(await enter('ann@gmail.com'), 401);
  // Google does not run this mailbox, so the password is still needed.
  s.fake.person = { sub: '2', email: 'bob@example.com', email_verified: true };
  const bob = await signUp('bob@example.com');
  assert.equal((await s.login()).to, '/account?problem=password');
  // Already logged in with the password: both ways work from now on.
  assert.equal((await s.login({ also: bob })).to, '/account');
  assert.equal((await s.login()).to, '/account');
  assert.equal(await enter('bob@example.com'), 200);
});

test('in a browser: the button, a problem, and logging in', async () => {
  const { chromium } = await import('playwright-core');
  const s = await run();
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  try {
    const page = await browser.newPage();
    let answer = 'error=access_denied';
    // Stands in for Google's page: comes straight back with an answer.
    await page.route(/\/api\/account\/google(\?buy)?$/, async (r) => {
      const res = await r.fetch({ maxRedirects: 0 }), q = new URL(res.headers().location).searchParams;
      s.fake.nonce = q.get('nonce');
      await r.fulfill({ contentType: 'text/html', headers: { 'Set-Cookie': res.headers()['set-cookie'] }, body: `<script>location.href='${q.get('redirect_uri')}?${answer}&state=${q.get('state')}'</script>` });
    });
    const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) }); };
    await page.goto(`${s.base}/account?buy`);
    await page.click('text="Continue with Google"');
    await page.waitForSelector('text="You did not finish logging in with Google."');
    await shot('google-button');
    answer = 'code=c';
    await page.click('text="Continue with Google"');
    await page.waitForURL('**/pricing');
    await page.goto(`${s.base}/account`);
    await page.waitForSelector('text="You log in with Google."');
    await shot('google-inside');
  } finally { await browser.close(); }
});
