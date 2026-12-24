// Makes the pictures shown when someone shares a link, one for each tool, into src/share/.
// Also makes the logo pictures there, and src/icon.svg for the browser tab, from src/logo.mjs.
// Run "npm run share" after adding or renaming a tool. It needs Google Chrome, with CHROME set to its path.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { tools } from './src/tools.mjs';
import { seo } from './src/seo.mjs';
import { settings } from './src/settings.mjs';
import { logo, tile } from './src/logo.mjs';

const font = await readFile('node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2', 'base64');
const style = `<style>@font-face { font-family: A; font-weight: 200 800; src: url(data:font/woff2;base64,${font}) }
:root { --ink: #14263a; --marker: #ffd84a } * { margin: 0; box-sizing: border-box }
body { width: 1200px; height: 630px; padding: 80px; background: #eef2f6; color: var(--ink); font-family: A; display: grid; grid-template-columns: 1fr 330px; gap: 50px; align-items: center }
h1 { font-size: 84px; line-height: 1.05; letter-spacing: -.02em; font-weight: 750; text-wrap: balance } p { font-size: 36px; line-height: 1.35; margin-top: 28px; color: #51637a }
.brand { position: absolute; left: 80px; top: 56px; display: flex; align-items: center; gap: 16px; font-size: 38px; font-weight: 750 } .brand svg { width: 68px } body:has(.brand) { padding: 140px 80px 60px } .big svg { width: 330px; display: block }
.art { width: 330px; overflow: visible; fill: #fff; stroke: var(--ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round } .hi { fill: var(--marker) } .art path { fill: none } .mark { stroke-width: 2 }</style>`;
const words = (heading, line) => `<!doctype html>${style}<div><h1>${heading}</h1><p>${line}</p></div>`;
const draw = (heading, line, icon) => `${words(heading, line)}<svg class="art" viewBox="0 0 32 32">${icon}</svg><div class="brand">${logo}${settings.siteName}</div>`;

const jobs = [['home', `${words(settings.siteName, 'Free PDF tools to convert, edit, sign and merge. No sign-up needed.')}<div class="big">${logo}</div>`],
  ...tools.map((t) => [t.slug, draw(seo[t.slug].heading, t.short, t.icon)])];
await mkdir('src/share', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, html] of jobs) {
  await page.setContent(html);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Long headings get smaller until they fit under the logo.
    const h1 = document.querySelector('h1');
    for (let size = 84; h1.parentElement.offsetHeight > 430 && size > 50; size -= 2) h1.style.fontSize = `${size - 2}px`;
  });
  await page.screenshot({ path: `src/share/${name}.png` });
}
// The logo on its own: for search engines, and for a phone's home screen, which rounds the corners itself.
for (const [name, size, svg] of [['logo', 512, tile()], ['phone-icon', 180, tile(0, 0.76)]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<!doctype html><style>body { margin: 0 } svg { display: block; width: ${size}px }</style>${svg}`);
  await page.screenshot({ path: `src/share/${name}.png`, omitBackground: true });
}
await writeFile('src/icon.svg', `${tile(14, 0.9)}\n`);
await browser.close();
console.log(`Made ${jobs.length + 2} pictures in src/share/`);
