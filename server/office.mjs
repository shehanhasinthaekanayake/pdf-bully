// Turns Word, Excel and PowerPoint files into PDF with LibreOffice.
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** An error whose message is written for the visitor. */
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const PREFIX = 'pdf-tools-';
const SECONDS = Number(process.env.CONVERT_SECONDS) || 60;

export function findOffice() {
  const places = [process.env.SOFFICE,
    ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map((p) => join(p, 'LibreOffice', 'program', 'soffice.com')),
    '/usr/bin/soffice', '/usr/local/bin/soffice', '/opt/libreoffice/program/soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  return places.find((p) => p && existsSync(p)) ?? null;
}

/** Removes anything left behind if the computer was switched off during a conversion. */
export async function cleanUp() {
  for (const name of await readdir(tmpdir()).catch(() => [])) if (name.startsWith(PREFIX)) await rm(join(tmpdir(), name), { recursive: true, force: true }).catch(() => {});
}

const PARTS = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' };
const NAMES = { docx: 'Word (.docx)', xlsx: 'Excel (.xlsx)', pptx: 'PowerPoint (.pptx)' };

/** Office files are ZIP files. This reads the list inside and refuses anything odd before LibreOffice sees it. */
export function checkFile(file, kind) {
  const wrong = () => new Problem(415, `This is not a ${NAMES[kind]} file. Older or password-protected files need to be saved as ${NAMES[kind]} first.`);
  const odd = () => new Problem(422, 'This file is damaged or too complex to convert.');
  const outside = () => new Problem(422, 'This file loads pictures or data from somewhere else. Put them inside the file itself, then try again.');
  if (file.length < 100 || file.readUInt32LE(0) !== 0x04034b50) throw wrong();
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 22 > file.length) throw odd();
  const count = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16), total = 0, found = false;
  if (count > 5000) throw odd();
  for (let i = 0; i < count; i++) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== 0x02014b50) throw odd();
    const method = file.readUInt16LE(at + 10), packed = file.readUInt32LE(at + 20), full = file.readUInt32LE(at + 24);
    const n = file.readUInt16LE(at + 28), start = file.readUInt32LE(at + 42);
    const name = file.toString('utf8', at + 46, at + 46 + n);
    at += 46 + n + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
    total += full;
    if (total > 300e6 || (method !== 0 && method !== 8)) throw odd();
    if (name === PARTS[kind]) found = true;
    if (/vbaProject\.bin$/i.test(name)) throw new Problem(415, 'This file contains macros. Save it without macros and try again.');
    if (start + 30 > file.length || file.readUInt32LE(start) !== 0x04034b50) throw odd();
    const from = start + 30 + file.readUInt16LE(start + 26) + file.readUInt16LE(start + 28);
    const part = file.subarray(from, from + packed);
    let data = part;
    // Unpacking with a ceiling catches files that claim to be small but are not.
    if (method === 8) try { data = inflateRawSync(part, { maxOutputLength: Math.max(1, full) }); } catch { throw odd(); }
    // Fields and formulas that fetch things from the internet.
    if (/^(word|xl)\/.*\.xml$/i.test(name) && /\bWEBSERVICE\s*\(|\bINCLUDE(PICTURE|TEXT)\b[^<]*(:\/\/|\\\\)/i.test(data.toString('utf8'))) throw outside();
    if (/\.rels$/i.test(name)) for (const tag of data.toString('utf8').match(/<[^>]*TargetMode\s*=\s*["']External["'][^>]*>/gi) ?? []) {
      if (!/Type\s*=\s*["'][^"']*\/hyperlink["']/i.test(tag)) throw outside();
    }
  }
  if (!found) throw wrong();
}

// A fresh LibreOffice profile for each file: no macros, no links to outside, and a dead proxy so it cannot reach the network.
const SETTINGS = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${[
    ['Common/Security/Scripting', 'MacroSecurityLevel', 3], ['Common/Security/Scripting', 'DisableMacrosExecution', true],
    ['Common/Security/Scripting', 'DisableActiveContent', true], ['Common/Security/Scripting', 'BlockUntrustedRefererLinks', true],
    ['Writer/Content/Update', 'Link', 0], ['Calc/Content/Update', 'Link', 2],
    ['Calc/Formula/Load', 'OOXMLRecalcMode', 1],
  ].map(([p, k, v]) => `<item oor:path="/org.openoffice.Office.${p}"><prop oor:name="${k}" oor:op="fuse"><value>${v}</value></prop></item>`).join('\n')}
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetProxyType" oor:op="fuse"><value>2</value></prop></item>
${['HTTP', 'HTTPS'].map((p) => `<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInet${p}ProxyName" oor:op="fuse"><value>127.0.0.1</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInet${p}ProxyPort" oor:op="fuse"><value>9</value></prop></item>`).join('\n')}
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetNoProxy" oor:op="fuse"><value></value></prop></item>
</oor:items>`;

function stop(child) {
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already finished */ }
}

export async function convert(office, file, kind) {
  const dir = await mkdtemp(join(tmpdir(), PREFIX));
  try {
    await mkdir(join(dir, 'profile', 'user'), { recursive: true });
    await writeFile(join(dir, 'profile', 'user', 'registrymodifications.xcu'), SETTINGS);
    await writeFile(join(dir, `file.${kind}`), file);
    const dead = 'http://127.0.0.1:9';
    const keep = Object.fromEntries(['PATH', 'SystemRoot', 'windir', 'LANG', 'ProgramFiles', 'COMSPEC'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
    await new Promise((done, fail) => {
      const child = spawn(office, [`-env:UserInstallation=${pathToFileURL(join(dir, 'profile')).href}`, '--headless', '--norestore', '--nolockcheck', '--nodefault', '--convert-to', 'pdf', '--outdir', dir, join(dir, `file.${kind}`)], {
        cwd: dir, stdio: 'ignore', detached: process.platform !== 'win32', windowsHide: true,
        // Payment keys and other settings of this server are not passed on.
        env: { ...keep, HOME: dir, USERPROFILE: dir, APPDATA: dir, LOCALAPPDATA: dir, TMP: dir, TEMP: dir, TMPDIR: dir, http_proxy: dead, https_proxy: dead, HTTP_PROXY: dead, HTTPS_PROXY: dead, no_proxy: '' },
      });
      const timer = setTimeout(() => { stop(child); fail(new Problem(422, 'This file took too long to convert. Try a smaller or simpler one.')); }, SECONDS * 1000);
      child.on('error', (e) => { clearTimeout(timer); fail(e); });
      child.on('exit', () => { clearTimeout(timer); done(); });
    });
    return await readFile(join(dir, 'file.pdf')).catch(() => { throw new Problem(422, 'This file could not be converted. It may be damaged.'); });
  } finally {
    // The upload and the result are deleted whether or not it worked.
    await rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }).catch((e) => console.error('Could not delete a temporary folder:', e.message));
  }
}
