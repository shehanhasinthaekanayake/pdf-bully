// Makes src/fonts.json, the list of fonts visitors can search. Run "npm run fonts" to pick up new fonts, then "npm run build".
// Only fonts from the open Google Fonts collection with an OFL, Apache or Ubuntu licence are listed. All three allow use in PDFs and on websites.
import { writeFile } from 'node:fs/promises';

const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'font-list' } });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return JSON.parse((await res.text()).replace(/^\)\]\}'/, ''));
};
const [{ familyMetadataList: all }, ...folders] = await Promise.all([get('https://fonts.google.com/metadata/fonts'), ...['ofl', 'apache', 'ufl'].map((d) => get(`https://api.github.com/repos/google/fonts/git/trees/main:${d}`))]);
const licence = new Map();
folders.forEach(({ tree }, i) => { for (const f of tree) licence.set(f.path, 'oau'[i]); });

const KIND = { 'Sans Serif': 's', Serif: 'r', Monospace: 'm', Handwriting: 'h', Display: 'd' };
// Scripts the collection does not name for these fonts.
const SCRIPT = { 'Noto Serif Myanmar': 'Mymr', 'Noto Sans Cypro Minoan': 'Cpmn', 'Noto Sans Old Hungarian': 'Hung', 'Noto Sans Caucasian Albanian': 'Aghb', 'Noto Serif Khitan Small Script': 'Kits', 'Noto Sans SignWriting': 'Sgnw', 'Noto Sans Nushu': 'Nshu', 'Noto Sans Elymaic': 'Elym', 'Noto Sans Pau Cin Hau': 'Pauc', 'Noto Sans Lycian': 'Lyci' };
const near = (list, want) => [...list].sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
const list = [], left = [];
for (const f of all.sort((a, b) => a.popularity - b.popularity)) {
  if (f.colorCapabilities?.length) continue; // PDFs cannot hold coloured letters as a font
  const from = licence.get(f.family.toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (!from || f.isOpenSource === false) { left.push(f.family); continue; }
  // The weight used for normal, bold, italic and bold italic. 0 means the font does not have it.
  const upright = Object.keys(f.fonts).filter((k) => !k.endsWith('i')).map(Number), slanted = Object.keys(f.fonts).filter((k) => k.endsWith('i')).map(parseFloat);
  const pick = (have) => { const plain = near(have, 400) ?? 0, bold = near(have.filter((w) => w >= 600 && w > plain), 700) ?? 0; return [plain, bold]; };
  list.push([f.family, KIND[f.category] ?? 's', from, [...pick(upright), ...pick(slanted)], f.subsets.filter((s) => s !== 'menu').join(' '), f.primaryScript || SCRIPT[f.family] || '']);
}
await writeFile('src/fonts.json', `[\n${list.map((f) => JSON.stringify(f)).join(',\n')}\n]\n`);
console.log(`${list.length} fonts listed. Left out, because no open licence was found: ${left.join(', ') || 'none'}`);
