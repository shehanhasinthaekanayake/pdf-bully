// Gives pages the fonts visitors pick. Each file is fetched once from Google Fonts by this server and then kept,
// so visitors never connect to Google and nothing about them is passed on.
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const MOST = 2 * 1024 ** 3; // stop keeping files after 2 GB
export function createFonts({ dataDir, get = fetch, list = JSON.parse(readFileSync(new URL('../src/fonts.json', import.meta.url), 'utf8')) }) {
  const dir = join(dataDir, 'fonts'), known = new Map(list.map(([name, , , weights]) => [name, new Set(weights.map((w, i) => `${w}${i > 1 ? 'i' : ''}`).filter((w) => !w.startsWith('0')))]));
  const busy = new Map();
  let used = null;

  async function fetched(name, style) {
    const weight = parseInt(style, 10), slanted = style.endsWith('i'), wait = () => ({ signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'font-cache' } });
    // Without a modern browser name, Google answers with one complete file instead of many small ones.
    const css = await get(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:${slanted ? `ital,wght@1,${weight}` : `wght@${weight}`}`, wait());
    if (!css.ok) throw new Error(`${css.status} for ${name}`);
    const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/.exec(await css.text())?.[1];
    if (!url) throw new Error(`No file for ${name}`);
    const res = await get(url, wait());
    if (!res.ok) throw new Error(`${res.status} for the file of ${name}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length < 100 || bytes.length > 40 * 1024 * 1024) throw new Error(`Strange size for ${name}`);
    return bytes;
  }

  return {
    has: (name, style) => !!known.get(name)?.has(style),
    /** Gives the font as a script, because the tool pages are not allowed to fetch anything. */
    async script(name, style) {
      const id = `${name}/${style}`, file = join(dir, `${createHash('sha256').update(id).digest('hex').slice(0, 32)}.ttf`);
      if (!busy.has(id)) busy.set(id, (async () => {
        const kept = await readFile(file).catch(() => null);
        if (kept) return kept;
        const bytes = await fetched(name, style);
        await mkdir(dir, { recursive: true });
        used ??= (await Promise.all((await readdir(dir)).map((f) => stat(join(dir, f)).then((s) => s.size, () => 0)))).reduce((a, b) => a + b, 0);
        if (used + bytes.length < MOST) { used += bytes.length; await writeFile(`${file}.part`, bytes); await rename(`${file}.part`, file); }
        return bytes;
      })().finally(() => busy.delete(id)));
      return `(window.pdfToolsFonts??={})[${JSON.stringify(id)}]="${(await busy.get(id)).toString('base64')}";`;
    },
  };
}
