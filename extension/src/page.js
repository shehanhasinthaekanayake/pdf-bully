// The page of the extension. It uses the same code as the website, packed into the extension, and asks no server for anything.
import { zipSync } from 'fflate';
import * as ops from '../../src/js/ops.js';

const form = document.querySelector('form'), list = document.querySelector('#list'), picker = document.querySelector('#files');
const go = form.querySelector('[type=submit]'), status = document.querySelector('#status'), pages = document.querySelector('#pages');
const JOBS = {
  merge: { button: 'Merge PDFs', least: 2, many: true, accept: '.pdf,application/pdf' },
  split: { button: 'Split PDF', least: 1, accept: '.pdf,application/pdf', ask: 'Pages for each new file, with a comma between files' },
  delete: { button: 'Remove pages', least: 1, accept: '.pdf,application/pdf', ask: 'Pages to remove' },
  pictures: { button: 'Make PDF', least: 1, many: true, accept: '.jpg,.jpeg,.png,image/jpeg,image/png' },
};
let files = [];
const job = () => JOBS[form.elements.job.value];
const base = (name) => name.replace(/\.[^.]+$/, '') || 'document';
const read = async (f) => new Uint8Array(await f.arrayBuffer());

function draw() {
  const { least, button, many, accept, ask } = job();
  picker.multiple = !!many;
  picker.accept = accept;
  pages.hidden = !ask;
  if (ask) pages.querySelector('span').textContent = ask;
  go.textContent = button;
  go.disabled = files.length < least;
  list.replaceChildren(...files.map((f, i) => {
    const li = document.createElement('li'), name = document.createElement('span');
    name.textContent = f.name;
    const act = (text, label, run, off) => { const b = document.createElement('button'); Object.assign(b, { type: 'button', textContent: text, title: label, disabled: !!off, onclick: () => { run(); draw(); } }); b.setAttribute('aria-label', `${label}: ${f.name}`); return b; };
    li.append(name, ...(many ? [act('↑', 'Move up', () => files.splice(i - 1, 2, files[i], files[i - 1]), !i), act('↓', 'Move down', () => files.splice(i, 2, files[i + 1], files[i]), i === files.length - 1)] : []), act('✕', 'Remove', () => files.splice(i, 1)));
    return li;
  }));
}

function add(more) {
  const { many, accept } = job(), kinds = accept.split(',');
  const good = more.filter((f) => kinds.some((k) => (k[0] === '.' ? f.name.toLowerCase().endsWith(k) : f.type === k)));
  status.textContent = good.length < more.length ? 'Some files were left out, because they are the wrong kind for this.' : '';
  files = many ? [...files, ...good] : good.slice(0, 1);
  draw();
}

function save(name, bytes, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type })), a = document.createElement('a');
  Object.assign(a, { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const run = {
  async merge() { save('merged.pdf', await ops.merge(await Promise.all(files.map(read)))); },
  async split() {
    const bytes = await read(files[0]), count = (await ops.open(bytes)).getPageCount(), groups = ops.parseRanges(form.elements.pages.value, count);
    const made = await ops.split(bytes, groups), name = (g) => `${base(files[0].name)}-${g[0] + 1}${g.length > 1 ? `-${g.at(-1) + 1}` : ''}`;
    if (made.length === 1) return save(`${name(groups[0])}.pdf`, made[0]);
    save(`${base(files[0].name)}-split.zip`, zipSync(Object.fromEntries(made.map((b, i) => [`${String(i + 1).padStart(2, '0')}-${name(groups[i])}.pdf`, [b, { level: 0 }]]))), 'application/zip');
  },
  async delete() {
    const bytes = await read(files[0]), count = (await ops.open(bytes)).getPageCount(), gone = new Set(ops.parseRanges(form.elements.pages.value, count).flat());
    save(`${base(files[0].name)}-shorter.pdf`, await ops.arrange(bytes, Array.from({ length: count }, (_, index) => ({ index })).filter((p) => !gone.has(p.index))));
  },
  async pictures() {
    const all = [];
    for (const f of files) { // drawn again, so that phone photos are the right way up
      const bitmap = await createImageBitmap(f).catch(() => { throw new ops.UserError(`"${f.name}" could not be opened as a picture.`); });
      const canvas = document.createElement('canvas'), s = Math.min(1, 8000 / Math.max(bitmap.width, bitmap.height)), png = f.type === 'image/png';
      canvas.width = Math.round(bitmap.width * s); canvas.height = Math.round(bitmap.height * s);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      all.push({ type: png ? 'png' : 'jpg', bytes: await read(await new Promise((r) => canvas.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.92))) });
    }
    save('pictures.pdf', await ops.imagesToPdf(all, {}));
  },
};

form.addEventListener('change', (e) => { if (e.target.name === 'job') { files = []; status.textContent = ''; form.elements.pages.value = ''; draw(); } });
picker.addEventListener('change', () => { add([...picker.files]); picker.value = ''; });
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); add([...e.dataTransfer.files]); });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  go.disabled = true;
  status.textContent = 'Working…';
  try { await run[form.elements.job.value](); status.textContent = 'Done. Your file was downloaded.'; } catch (err) {
    if (!err?.friendly) console.error(err);
    status.textContent = err?.friendly ? err.message : 'Something went wrong with this file, so nothing was saved.';
  } finally { go.disabled = files.length < job().least; }
});
draw();
