// Serves the website, converts Office files with LibreOffice, and handles paid access.
// Uses only what comes with Node.js. Start it with "npm start", or "npm run dev" while changing things.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tools } from '../src/tools.mjs';
import { guides } from '../src/guides.mjs';
import { posts } from '../src/blog.mjs';
import { jobs, articles } from '../src/landing.mjs';
import { spanish } from '../src/spanish.mjs';
import { limits, over } from '../src/limits.mjs';
import { BUILT_FOR, settings } from '../src/settings.mjs';
import { convert, findOffice, checkFile, cleanUp, Problem } from './office.mjs';
import { createPaid } from './paid.mjs';
import { createAccounts, LOGIN_DAYS } from './accounts.mjs';
import { createGoogle } from './google.mjs';
import { createFonts } from './fonts.mjs';
import { createFiles } from './files.mjs';
import { databaseFrom } from './db.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const env = process.env;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png' };
// Old addresses that now have a new one.
const MOVED = { '/images-to-pdf': '/jpg-to-pdf', '/pdf-to-images': '/pdf-to-jpg', '/plans': '/pricing', '/index': '/', '/merge-pdf-without-limit': '/merge-pdf' };
const OFFICE = { 'word-to-pdf': 'docx', 'excel-to-pdf': 'xlsx', 'powerpoint-to-pdf': 'pptx' };

export function createApp({ siteDir = join(root, 'site'), dataDir = env.DATA_DIR || join(root, 'data'), siteUrl = env.SITE_URL || '', behindProxy = !!env.BEHIND_PROXY, office = findOffice(), db = databaseFrom(env, dataDir), blogOnline = settings.blogOnline, paid = createPaid({ db, env }), accounts = createAccounts({ db }), google = createGoogle({ env }), fonts = createFonts({ dataDir }) } = {}) {
  const site = resolve(siteDir), files = createFiles({ db, dataDir });
  const own = siteUrl ? new URL(siteUrl).host : null;
  const uses = new Map(); // "what|who" -> times
  let running = 0;
  const waiting = [];

  const who = (req) => (behindProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || req.socket.remoteAddress;

  /** Counts a use and says whether it is still within the hourly number. */
  function allow(what, req, max, from = who(req)) {
    const key = `${what}|${from}`, hour = Date.now() - 3600e3;
    if (uses.size > 20000) for (const [k, v] of uses) if (v.at(-1) < hour) uses.delete(k);
    const times = (uses.get(key) ?? []).filter((t) => t > hour);
    if (times.length >= max) { uses.set(key, times); return false; }
    uses.set(key, [...times, Date.now()]);
    return true;
  }

  // One conversion at a time keeps a small server steady.
  async function turn(job) {
    if (running) {
      if (waiting.length >= 6) throw new Problem(503, 'Many people are converting files right now. Try again in a minute.');
      await new Promise((r) => waiting.push(r));
    }
    running++;
    try { return await job(); } finally { running--; waiting.shift()?.(); }
  }

  async function body(req, max) {
    if (Number(req.headers['content-length']) > max) throw new Problem(413, 'too big');
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > max) throw new Problem(413, 'too big');
      parts.push(part);
    }
    return Buffer.concat(parts);
  }

  const send = (res, status, data, type = 'application/json; charset=utf-8', headers = {}) => {
    const out = Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(out), 'Cache-Control': 'no-store', ...headers });
    res.end(out);
  };

  async function api(req, res, path) {
    if (path === '/api/paddle/webhook' && req.method === 'POST') {
      const raw = await body(req, 1024 * 1024);
      const ok = await paid.webhook(raw, req.headers['paddle-signature']);
      return send(res, ok ? 200 : 401, { ok });
    }
    const font = req.method === 'GET' && /^\/api\/fonts\/([^/]+)\/(\d{3}i?)\.js$/.exec(path);
    if (font) {
      if (!fonts.has(font[1], font[2])) throw new Problem(404, 'Not found.');
      if (!allow('font', req, 400)) throw new Problem(429, 'Too many fonts in one hour. Try again later.');
      const code = await fonts.script(font[1], font[2]).catch((e) => { console.error('Font:', e.message); throw new Problem(503, 'This font could not be loaded.'); });
      const small = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
      return send(res, 200, small ? gzipSync(code, { level: 4 }) : code, 'text/javascript; charset=utf-8', { 'Cache-Control': 'public, max-age=31536000, immutable', Vary: 'Accept-Encoding', ...(small ? { 'Content-Encoding': 'gzip' } : {}) });
    }
    if (path === '/api/health') { await db.ask('select 1'); return send(res, 200, { ok: true }); }
    let account = null, pass = null;
    try {
      account = await accounts.current(req);
      pass = await paid.current(account?.id);
    } catch (e) {
      // The tools go on without the database, with the free limits.
      if (e.status !== 503 || !(path === '/api/plan.js' || path.startsWith('/api/convert/'))) throw e;
    }
    if (path === '/api/plan.js') {
      const plan = { server: true, office: !!office, paid: !!pass, until: pass?.until ?? null };
      return send(res, 200, `window.pdfToolsPlan=${JSON.stringify(plan)};`, 'text/javascript; charset=utf-8');
    }
    if (path === '/api/plan' && req.method === 'GET') {
      // Buying needs an account, so the key that opens the payment window is only given to people who are logged in.
      const { token, ...offer } = await paid.offer();
      return send(res, 200, { ...offer, ...(account && token && { token }), google: google.on, account: account && { id: account.id, email: account.email, password: !!account.hash }, access: pass && { until: pass.until, repeats: pass.repeats } });
    }

    const secure = own && new URL(siteUrl).protocol === 'https:' ? '; Secure' : '';
    const cookie = (token, days) => ({ 'Set-Cookie': `login=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${secure}` });
    if (path.startsWith('/api/account/google') && req.method === 'GET') {
      if (!google.on) throw new Problem(404, 'Not found.');
      const query = new URL(req.url, 'http://x').searchParams, back = `${siteUrl ? new URL(siteUrl).origin : `http://${req.headers.host}`}/api/account/google/back`;
      const keep = (value, seconds) => `google=${value}; Path=/api/account/google; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`;
      const go = (to, cookies) => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store', 'Set-Cookie': cookies }); res.end(); };
      if (path === '/api/account/google') {
        if (!allow('google', req, 60)) return go('/account?problem=many', keep('', 0));
        const started = google.start(back, query.has('buy'));
        return go(started.url, keep(started.keep, 600));
      }
      if (path === '/api/account/google/back') {
        const kept = /(?:^|;\s*)google=([a-f0-9.]+)/.exec(req.headers.cookie ?? '')?.[1];
        const buy = kept?.endsWith('.1') ? '&buy' : '';
        try {
          if (query.get('error') === 'access_denied') return go(`/account?problem=stopped${buy}`, keep('', 0));
          if (!allow('google', req, 60)) return go(`/account?problem=many${buy}`, keep('', 0));
          const opened = await accounts.withGoogle(await google.finish(back, query, kept), account);
          return go(opened.replaced ? '/account?linked' : buy ? '/pricing' : '/account', [keep('', 0), cookie(opened.token, LOGIN_DAYS)['Set-Cookie']]);
        } catch (e) {
          if (!(e instanceof Problem)) console.error('Google login:', e.message);
          return go(`/account?problem=${e instanceof Problem ? e.message : 'google'}${buy}`, keep('', 0));
        }
      }
    }
    if (path.startsWith('/api/saved') && req.method === 'GET') {
      if (!account) throw new Problem(401, 'Log in first.');
      if (path === '/api/saved') return send(res, 200, await files.list(account.id, pass ? 'paid' : 'free'));
      if (!allow('saved', req, 300)) throw new Problem(429, 'Too many tries. Wait an hour and try again.');
      const file = await files.find(account.id, path.slice('/api/saved/'.length));
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': file.bytes, 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}.pdf` });
      createReadStream(file.path).on('error', (e) => { console.error('Saved PDF:', e.message); res.destroy(); }).pipe(res);
      return;
    }
    if (req.method !== 'POST') throw new Problem(404, 'Not found.');
    // Only our own pages may send anything here.
    const origin = req.headers.origin;
    if (!origin || new URL(origin).host !== (own ?? req.headers.host)) throw new Problem(403, 'This request did not come from the website.');

    if (path.startsWith('/api/convert/')) {
      const tool = path.slice('/api/convert/'.length);
      if (!Object.hasOwn(OFFICE, tool)) throw new Problem(404, 'Not found.');
      if (!office) throw new Problem(503, 'This tool is not available right now.');
      const level = pass ? 'paid' : 'free';
      const max = limits[tool][level];
      const file = await body(req, max.mb * 1024 * 1024).catch((e) => { throw e instanceof Problem ? new Problem(413, `This file is larger than ${max.mb} MB, the ${level} limit for this tool.`) : e; });
      if (over(tool, { bytes: file.length }, level)) throw new Problem(413, `This file is larger than ${max.mb} MB, the ${level} limit for this tool.`);
      checkFile(file, OFFICE[tool]);
      if (!allow('convert', req, max.perHour)) throw new Problem(429, `You have converted ${max.perHour} files in the last hour, which is the ${level} limit. Try again later.`);
      const pdf = await turn(() => { if (req.socket.destroyed) throw new Problem(499, 'closed'); return convert(office, file, OFFICE[tool]); });
      return send(res, 200, pdf, 'application/pdf');
    }
    if (path === '/api/saved') {
      const asked = new URL(req.url, 'http://x').searchParams, size = Number(req.headers['content-length']) || 0;
      try {
        if (!account) throw new Problem(401, 'Log in first.');
        if (!allow('save', req, 120)) throw new Problem(429, 'You have saved many PDFs in the last hour. Try again later.');
        return send(res, 200, await files.save(account.id, req, { id: asked.get('id'), name: asked.get('name'), size, level: pass ? 'paid' : 'free' }));
      } catch (e) {
        // A browser only shows our answer after it has sent everything, so the rest is taken in and thrown away.
        if (size && size < 64 * 1024 * 1024 && !req.destroyed && !req.complete) await new Promise((r) => { req.on('end', r).on('close', r).on('error', r).resume(); });
        throw e;
      }
    }
    const input = async () => { const data = JSON.parse((await body(req, 4096)).toString() || '{}'); return data && typeof data === 'object' ? data : {}; };
    if (path.startsWith('/api/account/')) {
      if (path === '/api/account/logout') { await accounts.logOut(req); return send(res, 200, { ok: true }, undefined, cookie('', 0)); }
      const work = { '/api/account/signup': (d) => accounts.signUp(d), '/api/account/login': (d) => accounts.logIn(d), '/api/account/password': (d) => accounts.changePassword(account.id, d) };
      if (!Object.hasOwn(work, path)) throw new Problem(404, 'Not found.');
      if (path === '/api/account/password' && !account) throw new Problem(401, 'Log in first.');
      const data = await input();
      // Slows down password guessing, from one place and against one customer.
      const target = account && path === '/api/account/password' ? account.email : String(data.email ?? '').trim().toLowerCase().slice(0, 254);
      if (!allow('account', req, 30) || !allow('account-email', req, 60, target)) throw new Problem(429, 'Too many tries. Wait an hour and try again.');
      const opened = await work[path](data);
      return send(res, 200, { email: opened.account.email }, undefined, cookie(opened.token, LOGIN_DAYS));
    }
    if (path === '/api/saved/delete') {
      if (!account) throw new Problem(401, 'Log in first.');
      await files.remove(account.id, String((await input()).id));
      return send(res, 200, { ok: true });
    }
    if (path.startsWith('/api/paid/')) {
      if (!account) throw new Problem(401, 'Log in first.');
      if (!allow('paid', req, 60)) throw new Problem(429, 'Too many tries. Wait an hour and try again.');
      if (path === '/api/paid/claim') return send(res, 200, await paid.claim(account.id, await input()));
      if (path === '/api/paid/manage') { if (!pass) throw new Problem(403, 'There is no active plan on this account.'); return send(res, 200, { url: await paid.portal(pass) }); }
    }
    throw new Problem(404, 'Not found.');
  }

  const packed = new Map(); // file and version -> gzipped copy, so pages load faster
  async function show(req, res, file, status, home) {
    const info = await stat(file).catch(() => null);
    const type = TYPES[extname(file)];
    if (!info?.isFile() || !type) return false;
    const html = extname(file) === '.html';
    const tag = `"${info.size}-${Math.round(info.mtimeMs)}${html ? `-${Buffer.from(home).toString('base64url')}` : ''}"`;
    if (status === 200 && req.headers['if-none-match'] === tag) { res.writeHead(304, { ETag: tag }); res.end(); return true; }
    let data = await readFile(file);
    // Search engines need full addresses, so the real one goes in here.
    if (html) data = Buffer.from(data.toString().replaceAll(BUILT_FOR, home));
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: tag, Vary: 'Accept-Encoding' };
    if (/\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && type !== 'image/png') {
      const key = file + tag;
      if (!packed.has(key)) {
        for (const k of packed.keys()) if (k.startsWith(`${file}"`)) packed.delete(k);
        packed.set(key, gzipSync(data));
      }
      data = packed.get(key);
      headers['Content-Encoding'] = 'gzip';
    }
    res.writeHead(status, { ...headers, 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
    return true;
  }

  async function page(req, res, path) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Problem(405, 'Not allowed.');
    const home = siteUrl ? new URL(siteUrl).origin : `http://${req.headers.host}`;
    if (path === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /api/plan.js\nDisallow: /api/\nSitemap: ${home}/sitemap.xml\n`, 'text/plain; charset=utf-8');
    if (path === '/sitemap.xml') {
      const list = ['', 'pricing', 'terms', 'privacy', 'refunds', 'about', 'contact', 'letters', 'guides', ...tools.map((t) => t.slug), ...guides.map((g) => `guides/${g.slug}`),
        'compare', 'redaction-test', 'embed', ...[...jobs, ...articles].map((x) => x.path), 'es', ...spanish.map((s) => `es/${s.path}`), ...(blogOnline ? ['blog', ...posts.map((p) => `blog/${p.slug}`)] : [])];
      return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((p) => `<url><loc>${home}/${p}</loc></url>`).join('\n')}\n</urlset>\n`, 'application/xml; charset=utf-8');
    }
    // Every page has one address: /merge-pdf, not /merge-pdf.html or /merge-pdf/.
    const plain = path.replace(/(\.html|\/)$/, '') || '/';
    const to = Object.hasOwn(MOVED, plain) ? MOVED[plain] : plain;
    if (to !== path && /^\/(?!\/)/.test(to)) { res.writeHead(301, { Location: encodeURI(to) }); return res.end(); }
    const file = resolve(site, `.${path === '/' ? '/index.html' : extname(path) ? path : `${path}.html`}`);
    // Until the blog is online, it can only be read on the owner's computer.
    const secret = !blogOnline && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(home) && [`${join(site, 'blog')}.html`, join(site, 'blog') + sep, join(site, 'assets', 'blog') + sep].some((p) => file.startsWith(p));
    if (!secret && file.startsWith(site + sep) && await show(req, res, file, 200, home)) return;
    if (!await show(req, res, join(site, '404.html'), 404, home)) throw new Problem(404, 'Not found.');
  }

  const server = createServer({ requestTimeout: 300e3, headersTimeout: 20e3 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    try {
      // On this computer only local names are answered, so other websites cannot reach it by a trick address.
      const host = String(req.headers.host ?? '');
      if (own ? host !== own : !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) throw new Problem(421, 'Wrong address.');
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (/[\0\\]/.test(path)) throw new Problem(404, 'Not found.');
      // These pages are made to be shown inside other websites. They have no login and no payments.
      if (/^\/embed\/[a-z-]+$/.test(path)) res.removeHeader('X-Frame-Options');
      await (path.startsWith('/api/') ? api(req, res, path) : page(req, res, path));
    } catch (e) {
      if (!(e instanceof Problem)) console.error(new Date().toISOString(), req.method, req.url, e?.message ?? e);
      const status = e instanceof Problem ? e.status : e instanceof SyntaxError || e instanceof URIError ? 400 : 500;
      if (res.headersSent) return res.destroy();
      if (!req.complete) res.setHeader('Connection', 'close');
      send(res, status, { error: e instanceof Problem ? e.message : 'Something went wrong. Try again.' });
    }
  });
  return { server, office, paid, accounts, google, db };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(env.PORT) || 8420;
  const address = `http://localhost:${port}`;
  const open = () => {
    if (!process.argv.includes('--open')) return;
    const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', address]] : process.platform === 'darwin' ? ['open', [address]] : ['xdg-open', [address]];
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  };
  if (!existsSync(join(root, 'site', 'index.html'))) { console.log('The website is not built yet. Run: npm install, then npm run build'); process.exit(1); }
  await cleanUp();
  const { server, office, paid, google, db } = createApp();
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`The website is already running at ${address}`);
    open();
  });
  // Only this computer can connect. A proxy on the same machine passes visitors on when it is online.
  server.listen(port, env.HOST || '127.0.0.1', async () => {
    console.log(`Website: ${address}\nWord, Excel and PowerPoint to PDF: ${office ? 'ready' : 'off until LibreOffice is installed (free, from https://www.libreoffice.org/download)'}\nPayments: ${paid.status()}\nGoogle login: ${google.status()}\nDatabase: connecting...\n\nKeep this window open while you use the website. Press Ctrl+C to stop.`);
    open();
    console.log(`Database: ${await db.status()}`);
  });
}
