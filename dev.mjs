// For making changes: builds the website, starts it, and does both again whenever a file is saved. Run: npm run dev
import { spawn } from 'node:child_process';
import { existsSync, watch } from 'node:fs';

if (!existsSync('node_modules/esbuild')) {
  console.log('Run "npm install" first. To only run the website, use "npm start", which needs no install.');
  process.exit(1);
}

let site = null, timer = null, busy = false, again = false;
const run = (file) => spawn(process.execPath, [file], { stdio: 'inherit' });

async function restart() {
  if (busy) { again = true; return; }
  busy = true;
  const ok = await new Promise((done) => run('build.mjs').on('exit', (code) => done(code === 0)));
  if (ok) {
    if (site && site.exitCode === null) await new Promise((done) => { site.on('exit', done); site.kill(); });
    site = run('server/server.mjs');
  }
  busy = false;
  if (again) { again = false; restart(); }
}

for (const dir of ['src', 'server']) watch(dir, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(restart, 200); });
process.on('SIGINT', () => { site?.kill(); process.exit(0); });
process.on('SIGTERM', () => { site?.kill(); process.exit(0); });
restart();
