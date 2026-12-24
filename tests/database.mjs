// A Postgres server only for the tests: made in a temporary folder, on its own port, and thrown away afterwards.
// It never touches the database in .env. Needs the programs of Postgres on this computer (PG_BIN says where, if they are not found).
import { after } from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createDb } from '../server/db.mjs';
const { Client } = createRequire(import.meta.url)('../server/pg.cjs');

const exe = process.platform === 'win32' ? '.exe' : '';
const places = [process.env.PG_BIN, ...['C:/Program Files/PostgreSQL', '/usr/lib/postgresql'].flatMap((d) => (existsSync(d) ? readdirSync(d).sort((a, b) => b - a).map((v) => join(d, v, 'bin')) : [])), '/usr/bin', '/usr/local/bin'];
const bin = places.find((p) => p && existsSync(join(p, `initdb${exe}`)));
if (!bin) throw new Error('These tests need Postgres on this computer. Install it, or set PG_BIN to the folder with initdb.');

const folder = mkdtempSync(join(tmpdir(), 'pdfdb-')), open = [];
execFileSync(join(bin, `initdb${exe}`), ['-D', folder, '-U', 'tester', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync'], { stdio: 'ignore' });
const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => r(p)); }); });
const server = spawn(join(bin, `postgres${exe}`), ['-D', folder, '-p', String(port), '-h', '127.0.0.1', '-c', 'fsync=off', '-c', 'unix_socket_directories='], { stdio: 'ignore', windowsHide: true });
const address = (name) => `postgres://tester@127.0.0.1:${port}/${name}`;
const client = async (name) => { const c = new Client({ connectionString: address(name) }); c.on('error', () => {}); await c.connect(); return c; };
let owner = null;
for (let i = 0; !owner; i++) { try { owner = await client('postgres'); } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 100)); } }
after(async () => {
  await Promise.all(open.map((d) => d.close()));
  const gone = new Promise((r) => server.on('exit', r));
  await owner.end();
  execFileSync(join(bin, `pg_ctl${exe}`), ['stop', '-D', folder, '-m', 'fast'], { stdio: 'ignore' });
  await gone;
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

let count = 0;
/** A new, empty database. "again" opens the same one a second time, as after a restart. */
export async function freshDb(dataDir) {
  const name = `test${++count}`;
  await owner.query(`create database ${name}`);
  const again = () => { const db = createDb({ url: address(name), dataDir }); open.push(db); return db; };
  return Object.assign(again(), { again });
}
