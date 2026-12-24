// Packs the Chrome extension. Run: npm run extension. The result is extension/pdf-bully.zip, ready for the Chrome Web Store.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { zipSync } from 'fflate';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const out = 'extension/dist/';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const f of ['manifest.json', 'background.js', 'page.html', 'page.css']) await cp(`extension/src/${f}`, out + f);
await build({ entryPoints: ['extension/src/page.js'], bundle: true, minify: true, legalComments: 'eof', format: 'iife', outfile: `${out}page.js`, target: 'chrome110', logLevel: 'warning' });

const icon = await readFile('src/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome') });
for (const size of [16, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon}`);
  await writeFile(`${out}icon-${size}.png`, await page.screenshot({ omitBackground: true }));
  await page.close();
}
await browser.close();
const files = {};
for (const f of await readdir(out)) files[f] = await readFile(out + f);
await writeFile('extension/pdf-bully.zip', zipSync(files));
console.log(`Packed ${Object.keys(files).length} files into extension/pdf-bully.zip`);
