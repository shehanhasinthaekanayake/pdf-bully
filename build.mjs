// Builds the website into site/. Run: npm run build
import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile, copyFile } from 'node:fs/promises';
import { tools } from './src/tools.mjs';
import { home, toolPage, plansPage, accountPage, terms, privacy, refunds, lost, about, contact, guidesPage, guidePage, lettersPage, publisher, jobPage, articlePage, comparePage, leakTestPage, embedPage, embedTool, EMBEDS, spanishPages, blogPage, postPage } from './src/pages.mjs';
import { guides } from './src/guides.mjs';
import { posts } from './src/blog.mjs';
import { jobs, articles } from './src/landing.mjs';
import { settings } from './src/settings.mjs';

const lib = 'node_modules/pdfjs-dist/';
const out = 'site/assets/';
await rm('site', { recursive: true, force: true });
await mkdir(out, { recursive: true });

const common = { bundle: true, minify: true, legalComments: 'none', logLevel: 'warning', target: ['chrome110', 'firefox115', 'safari16.4'] };
await build({ ...common, entryPoints: ['src/js/app.js'], format: 'iife', outfile: `${out}app.js`, define: { 'import.meta.url': '""' }, external: ['module', 'fs', 'url'] });
await build({ ...common, entryPoints: ['src/js/office.js'], format: 'iife', outfile: `${out}office.js`, external: ['module', 'fs', 'url', 'node:*'] });
// The WOFF2 opener carries its own code but asks for it with fetch, which tool pages do not allow, and only shares itself in Node. This changes both.
const ownCode = {
  name: 'own-code',
  setup: (b) => b.onLoad({ filter: /decompress_binding\.js$/ }, async ({ path }) => {
    const text = await readFile(path, 'utf8'), ask = 'if(!wasmBinary&&(ENVIRONMENT_IS_WEB||ENVIRONMENT_IS_WORKER))';
    if (text.split(ask).length !== 2) throw new Error('wawoff2 has changed. Update the change in build.mjs.');
    return { contents: `${text.replace(ask, 'if(false)')}\nmodule.exports = Module;`, loader: 'js' };
  }),
};
await build({ ...common, plugins: [ownCode], entryPoints: ['src/js/shaper.js', 'src/js/woff2.js'], format: 'iife', outdir: out, loader: { '.wasm': 'binary' }, external: ['module', 'fs', 'url', 'path', 'node:*'] });
const fontList = await readFile('src/fonts.json', 'utf8');
await writeFile(`${out}font-list.js`, `window.pdfToolsData=Object.assign(window.pdfToolsData||{},{"font-list":${JSON.stringify(JSON.parse(fontList))}});`);
await build({ ...common, entryPoints: ['src/js/plans.js', 'src/js/account.js', 'src/js/home.js', 'src/js/guide.js', 'src/js/letters.js', 'src/js/leak-test.js', 'src/js/es.js'], format: 'iife', outdir: out });
await build({ ...common, entryPoints: ['src/site.css'], outfile: `${out}site.css`, loader: { '.woff2': 'dataurl' } });

// PDFs can say which letters a drawing of text stands for (ActualText). pdf.js skips that, which turns
// digits from some fonts into junk, so this adds it to the part that reads text.
let source = await readFile(`${lib}legacy/build/pdf.worker.mjs`, 'utf8');
const patch = (find, add) => {
  if (source.split(find).length !== 2) throw new Error('pdf.js changed, so the ActualText patch in build.mjs needs updating.');
  source = source.replace(find, () => find + add);
};
const swapIn = (find, text) => {
  if (source.split(find).length !== 2) throw new Error('pdf.js changed, so the ActualText patch in build.mjs needs updating.');
  source = source.replace(find, () => text);
};
// A letter made of several shapes names itself with a short ActualText. It takes the place of the first shape, and the word stays in one piece.
swapIn(`const glyph = glyphs[i];
        const {
          category
        } = glyph;
        if (category.isInvisibleFormatMark)`, `let glyph = glyphs[i];
        if (self.saying?.task === textContent && !(glyph.unicode === " " && self.saying.used)) {
          const { text, used } = self.saying;
          if (!glyph.width) { // a mark above or below: only the pen moves
            const move = textState.charSpacing + (i + 1 === ii ? extraSpacing : 0);
            if (move && !font.vertical) textState.translateTextMatrix(move * textState.textHScale, 0);
            continue;
          }
          self.saying.used = true;
          glyph = { unicode: used ? "" : text, width: glyph.width, vmetric: glyph.vmetric, isSpace: false, category: { isInvisibleFormatMark: false, isWhitespace: false, isZeroWidthDiacritic: false } };
        }
        const { category } = glyph;
        if (category.isInvisibleFormatMark)`);
swapIn(`case OPS.beginMarkedContentProps:
            flushTextContentItem();`, `case OPS.beginMarkedContentProps:
            {
              const t = args[1] instanceof Dict ? args[1].get("ActualText") : null, text = typeof t === "string" ? stringToPDFString(t) : "";
              if (!includeMarkedContent && text && text.length < 65 && /[^\\u0000-\\u02ff]/.test(text)) {
                self.saying = { task: textContent, text: /[\\u0590-\\u08ff\\ufb1d-\\ufdff\\ufe70-\\ufefc]/.test(text) ? [...text.trimEnd()].reverse().join("") : text.trimEnd() || text, used: false };
                (self.spokenAs ??= []).push({ small: true });
                break;
              }
            }
            flushTextContentItem();
            (self.spokenAs ??= []).push({ task: textContent, items: textContent.items, from: textContent.items.length, text: args[1] instanceof Dict ? args[1].get("ActualText") : null });`);
swapIn(`case OPS.endMarkedContent:
            flushTextContentItem();`, `case OPS.endMarkedContent:
            if (self.spokenAs?.at(-1)?.small) { self.spokenAs.pop(); if (self.saying && !self.saying.used) ensureTextContentItem().str.push(self.saying.text); self.saying = null; break; }
            flushTextContentItem();
            {
              const s = self.spokenAs?.pop();
              if (typeof s?.text === "string" && s.text && s.task === textContent) {
                const own = textContent.items.slice(s.items === textContent.items ? s.from : 0).filter((i) => i.str?.trim());
                own.forEach((i, k) => { i.str = k ? "" : stringToPDFString(s.text); });
                if (own.length > 1) own[0].width = Math.max(own[0].width, own.at(-1).transform[4] + own.at(-1).width - own[0].transform[4]);
              }
            }`);
patch(`case OPS.beginMarkedContent:
            flushTextContentItem();`, `
            (self.spokenAs ??= []).push(null);`);
const worker = await build({ ...common, stdin: { contents: source, resolveDir: `${lib}legacy/build`, loader: 'js' }, format: 'iife', write: false, define: { 'import.meta.url': '""' }, external: ['module', 'fs', 'url'] });
await writeFile(`${out}pdf-worker.js`, `window.pdfToolsWorker=${JSON.stringify(worker.outputFiles[0].text)};`);

// Fonts, character maps and picture decoders, as scripts because file:// pages cannot fetch files.
for (const [name, dir, match] of [['cmaps', 'cmaps', /\.bcmap$/], ['fonts', 'standard_fonts', /\.pfb$/], ['wasm', 'wasm', /^(openjpeg|jbig2|qcms_bg)\.wasm$/]]) {
  const data = {};
  for (const f of (await readdir(lib + dir)).filter((f) => match.test(f))) data[f] = await readFile(`${lib}${dir}/${f}`, 'base64');
  if (name === 'fonts') {
    // pdf.js ships an old GPL copy of Liberation Sans. Arimo is the same design with the same widths, under an open font licence.
    for (const [want, have] of [['Regular', '400Regular'], ['Bold', '700Bold'], ['Italic', '400Regular_Italic'], ['BoldItalic', '700Bold_Italic']]) {
      data[`LiberationSans-${want}.ttf`] = await readFile(`node_modules/@expo-google-fonts/arimo/${have}/Arimo_${have}.ttf`, 'base64');
    }
  }
  await writeFile(`${out}${name}.js`, `window.pdfToolsData=Object.assign(window.pdfToolsData||{},${JSON.stringify(data)});`);
}

// The text reader for scans: the program, and one file for each language.
await writeFile(`${out}ocr-core.js`, `window.pdfToolsOcr=${JSON.stringify(await readFile('node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'utf8'))};`);
for (const lang of ['eng', 'spa', 'fra', 'deu', 'por', 'hin', 'sin', 'tam']) {
  const data = await readFile(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, 'base64');
  await writeFile(`${out}ocr-${lang}.js`, `window.pdfToolsData=Object.assign(window.pdfToolsData||{},{"${lang}.gz":"${data}"});`);
}

// Licence texts that must travel with the site.
const licences = [];
for (const name of ['@cantoo/pdf-lib', 'culori', 'fflate', 'html-entities', 'node-html-better-parser', 'tslib', 'pdfjs-dist', 'docx', 'pptxgenjs', 'jszip', 'write-excel-file', 'legacy-fonts-to-unicode', 'tesseract.js-core', 'harfbuzzjs', 'bidi-js', 'wawoff2', '@fontsource-variable/atkinson-hyperlegible-next', '@expo-google-fonts/arimo']) {
  const dir = `node_modules/${name}/`;
  const info = JSON.parse(await readFile(`${dir}package.json`, 'utf8'));
  const file = (await readdir(dir)).find((f) => /^licen[sc]e/i.test(f));
  if (!file) throw new Error(`No licence text found for ${name}`);
  licences.push(`${name} ${info.version} (${info.license})\n\n${await readFile(dir + file, 'utf8')}`);
}
licences.push(`legacy-fonts-to-unicode notices\n\n${await readFile('node_modules/legacy-fonts-to-unicode/NOTICE', 'utf8')}`);
licences.push(`Tesseract language data (Apache-2.0), packaged by @tesseract.js-data (MIT)\n\nMade by Google and the Tesseract project: https://github.com/tesseract-ocr/tessdata_best\nThe Apache 2.0 licence text is the one printed above for tesseract.js-core.`);
for (const [dir, files] of [['cmaps', ['LICENSE']], ['standard_fonts', ['LICENSE_FOXIT']], ['wasm', ['LICENSE_OPENJPEG', 'LICENSE_PDFJS_OPENJPEG', 'LICENSE_JBIG2', 'LICENSE_PDFJS_JBIG2', 'LICENSE_QCMS', 'LICENSE_PDFJS_QCMS']]]) {
  for (const f of files) licences.push(`pdf.js data: ${dir}/${f}\n\n${await readFile(`${lib}${dir}/${f}`, 'utf8')}`);
}
licences.push(`Fonts that visitors can search\n\nThey come from the Google Fonts collection (https://github.com/google/fonts). Each one belongs to its makers, who are named inside the font file.\n${Object.entries({ o: 'SIL Open Font License 1.1 (https://openfontlicense.org)', a: 'Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)', u: 'Ubuntu Font Licence 1.0 (https://ubuntu.com/legal/font-licence)' }).map(([k, name]) => `\n${name}:\n${JSON.parse(fontList).filter((f) => f[2] === k).map((f) => f[0]).sort().join(', ')}\n`).join('')}`);
await writeFile(`${out}licences.txt`, `This site uses the open-source software listed below.\n\n${licences.join(`\n\n${'='.repeat(72)}\n\n`)}`);
await copyFile('src/icon.svg', `${out}icon.svg`);
// Pictures shown when someone shares a link. "npm run share" makes them again after a tool is added or renamed.
await cp('src/share', `${out}share`, { recursive: true });
await cp('src/guides', `${out}guides`, { recursive: true });
await cp('src/blog', `${out}blog`, { recursive: true });
for (const dir of ['guides', 'blog', 'compare', 'embed', 'es']) await mkdir(`site/${dir}`, { recursive: true });

const pages = { index: home(), pricing: plansPage(), account: accountPage(), terms: terms(), privacy: privacy(), refunds: refunds(), about: about(), contact: contact(), guides: guidesPage(), letters: lettersPage(), 404: lost() };
for (const t of tools) pages[t.slug] = toolPage(t);
for (const g of guides) pages[`guides/${g.slug}`] = guidePage(g);
pages.blog = blogPage();
for (const p of posts) pages[`blog/${p.slug}`] = postPage(p);
for (const j of jobs) pages[j.path] = jobPage(j);
for (const a of articles) pages[a.path] = articlePage(a);
for (const slug of EMBEDS) pages[`embed/${slug}`] = embedTool(slug);
Object.assign(pages, { compare: comparePage(), 'redaction-test': leakTestPage(), embed: embedPage() }, spanishPages());
for (const [name, html] of Object.entries(pages)) await writeFile(`site/${name}.html`, html);
// Tells advertisers that Google may sell this website's ad space.
if (publisher) await writeFile('site/ads.txt', `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`);
console.log(`Built ${tools.length} tools and ${Object.keys(pages).length - tools.length} other pages into site/`);
if (!settings.blogOnline) console.log('The blog is only on this computer, at /blog. To put it online, set blogOnline in src/settings.mjs.');
const empty = ['legalName', 'contactEmail', 'country'].filter((k) => !settings[k]);
if (!settings.lettersChecked) console.log('Before going online, have the Sinhala and Tamil letters in src/letters.mjs checked, then set lettersChecked in src/settings.mjs. Until then visitors only get English.');
if (empty.length) console.log(`Before going online, fill in ${empty.join(', ')} in src/settings.mjs.`);
