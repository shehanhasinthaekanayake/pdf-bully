// The Postgres database: accounts, logins, payments and the list of saved PDFs. DATABASE_URL in .env says where it is.
// If it cannot be reached, only accounts and payments stop working. The tools go on.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Problem } from './office.mjs';
const { Pool } = createRequire(import.meta.url)('./pg.cjs');

const TABLES = `
create table if not exists accounts (
  id uuid primary key, email text not null unique, google text unique, salt text, hash text, created timestamptz not null default now());
create table if not exists logins (
  mark text primary key, account uuid not null references accounts on delete cascade, until timestamptz not null);
create index if not exists logins_account on logins (account);
create table if not exists payments (
  mode text not null, transaction text not null, account text, subscription text, customer text, plan text,
  repeats boolean not null default false, until timestamptz not null, checked timestamptz, stale boolean not null default false,
  primary key (mode, transaction));
create index if not exists payments_account on payments (account);
create index if not exists payments_subscription on payments (subscription);
create table if not exists saved_pdfs (
  id uuid primary key, account uuid not null references accounts on delete cascade, name text not null, bytes bigint not null, saved timestamptz not null);
create index if not exists saved_pdfs_account on saved_pdfs (account);
create table if not exists moved (what text primary key, at timestamptz not null default now());`;

const REST = 10e3; // after a failed try, how long visitors get an answer at once instead of waiting for another one
const down = () => new Problem(503, 'Accounts are not available right now. The tools still work. Try again in a few minutes.');
const sql = (e) => /^(?=.*\d)[0-9A-Z]{5}$/.test(e.code ?? '') && !/^(08|28|3D|53|57)/.test(e.code); // the question was wrong, not the connection

export function createDb({ url, dataDir, through = null }) {
  let pool = null, begun = null, rest = 0;

  async function connect() {
    if (!pool) {
      const to = new URL(url);
      // "require" means a secret connection without checking who answers, as in Postgres' own programs.
      const ssl = ['require', 'prefer'].includes(to.searchParams.get('sslmode')) && { rejectUnauthorized: false };
      if (ssl) to.searchParams.delete('sslmode');
      if (through) Object.assign(to, await through(to.hostname, to.port || 5432));
      pool = new Pool({ connectionString: to.href, ...(ssl && { ssl }), max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 60e3, query_timeout: 15e3 });
      pool.on('error', (e) => console.error('Database:', e.message)); // a connection that was not in use broke; the next question opens a new one
    }
    return pool.connect();
  }

  async function transaction(work) {
    const client = await connect();
    let broken = null;
    try {
      await client.query('begin');
      const out = await work(async (text, values) => (await client.query(text, values)).rows);
      await client.query('commit');
      return out;
    } catch (e) {
      await client.query('rollback').catch((err) => { broken = err; });
      throw e;
    } finally { client.release(broken ?? undefined); }
  }

  /** Makes the tables, and takes in the accounts and payments that were kept in files before 2026-12-24. The files stay as they are. */
  const begin = () => transaction(async (ask) => {
    await ask('select pg_advisory_xact_lock(84201224)');
    await ask(TABLES);
    const done = new Set((await ask('select what from moved')).map((r) => r.what));
    const old = (name) => { const file = join(dataDir, name); return !done.has(name) && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; };
    const finish = async (name, n) => { await ask('insert into moved (what) values ($1)', [name]); console.log(`Database: took in ${n} from ${name}.`); };
    const accounts = old('accounts.json');
    if (accounts) {
      for (const a of accounts) {
        await ask('insert into accounts (id, email, google, salt, hash, created) values ($1, $2, $3, $4, $5, $6)', [a.id, a.email, a.google ?? null, a.salt ?? null, a.hash ?? null, a.created]);
        for (const l of a.logins ?? []) await ask('insert into logins (mark, account, until) values ($1, $2, $3)', [l.mark, a.id, new Date(l.until)]);
      }
      await finish('accounts.json', accounts.length);
    }
    for (const mode of ['live', 'sandbox']) {
      const payments = old(`customers-${mode}.json`);
      if (!payments) continue;
      for (const r of payments) await ask('insert into payments (mode, transaction, account, subscription, customer, plan, repeats, until, checked, stale) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
        [mode, r.transaction, r.account ?? null, r.subscription ?? null, r.customer ?? null, r.plan ?? null, !!r.repeats, new Date(r.until ?? 0), r.checked ? new Date(r.checked) : null, !!r.stale]);
      await finish(`customers-${mode}.json`, payments.length);
    }
  });

  async function safely(work) {
    if (!url || Date.now() < rest) throw down();
    try {
      begun ??= begin();
      await begun.catch((e) => { begun = null; throw e; });
      return await work();
    } catch (e) {
      if (e instanceof Problem || (begun && sql(e))) throw e;
      if (Date.now() >= rest) console.error(new Date().toISOString(), 'Database:', e.message || e.code);
      rest = Date.now() + REST;
      throw down();
    }
  }

  return {
    ask: (text, values) => safely(async () => (await pool.query(text, values)).rows),
    /** Several questions that all count, or none of them. */
    together: (work) => safely(() => transaction(work)),
    status: () => (url ? safely(async () => { await pool.query('select 1'); return 'connected'; }).catch(() => 'NOT connected, so accounts and payments do not work') : Promise.resolve('off, because DATABASE_URL in .env is empty, so accounts and payments do not work')),
    close: () => pool?.end(),
  };
}

/** For a PC that the database does not let in: goes through the server of the website, with ssh. */
export function tunnel(server, key) {
  let ready = null;
  return (host, port) => (ready ??= (async () => {
    const { spawn } = await import('node:child_process'), { connect, createServer } = await import('node:net');
    const own = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => r(p)); }); });
    const ssh = spawn('ssh', ['-N', '-i', key, '-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=30', '-L', `127.0.0.1:${own}:${host}:${port}`, server], { stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true });
    let gone = false;
    ssh.on('exit', () => { gone = true; ready = null; }).on('error', () => { gone = true; });
    process.on('exit', () => ssh.kill());
    for (let i = 0; i < 60 && !gone; i++) {
      if (await new Promise((r) => { const s = connect(own, '127.0.0.1', () => { s.destroy(); r(true); }).on('error', () => r(false)); })) return { hostname: '127.0.0.1', port: String(own) };
      await new Promise((r) => setTimeout(r, 250));
    }
    ssh.kill();
    ready = null;
    throw new Error(`could not go through ${server}`);
  })());
}

/** The database that .env asks for. */
export const databaseFrom = (env, dataDir) => createDb({ url: env.DATABASE_URL || '', dataDir, through: env.DATABASE_TUNNEL ? tunnel(env.DATABASE_TUNNEL, env.DATABASE_TUNNEL_KEY || join(env.USERPROFILE || env.HOME || '', '.ssh', 'pdfbully')) : null });
