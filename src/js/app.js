import { zipSync } from 'fflate';
import * as ops from './ops.js';
import * as sheets from './sheets.js';
import { compress, compressTo, extractImages } from './compress.js';
import { blackAndWhite } from './gray.js';
import { compare } from './compare.js';
import { openView, drawPage, pageText, script } from './view.js';
import { h, iconButton, toBlob, bytesOf, field, select, radios, check } from './dom.js';
import { pageEditor, signaturePad, writtenName } from './editor.js';
import { studio } from './studio.js';
import * as type from './type.js';
import { fontField, fontPicker } from './fontpicker.js';
import { rareTools } from './rare.js';
import { firstScreen, emptyPdf, askLayout, keepLayout } from './create.js';
import { readScan, LANGUAGES } from './ocr.js';
import { inspect, report } from './safety.js';
import { measure, verdict, straightened, LIMITS } from './scan.js';
import { UserError } from './errors.js';
import { showAd } from './ads.js';
import { limits, over, describe } from '../limits.mjs';
import { drop, hand, line as phone, waiting } from './carry.js';
const app = document.getElementById('app');

// ---------- small helpers ----------

const size = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const base = (name) => name.replace(/\.[^.]+$/, '') || 'document';
const slug = app.dataset.tool;
const pdf = (name, bytes) => ({ name, blob: new Blob([bytes], { type: 'application/pdf' }) });
const paint = () => new Promise((r) => setTimeout(r, 20)); // lets the page redraw before heavy work

function save({ name, blob }) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function zip(files, name) {
  const used = {};
  for (const f of files) used[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  return { name, blob: new Blob([zipSync(used)], { type: 'application/zip' }) };
}

function message(e) {
  if (e?.friendly) return e.message;
  console.error(e);
  return 'Something went wrong with this file, so nothing was saved. Refresh and try again, or try another PDF.';
}

// ---------- reading files ----------

const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

async function loadPdf(file, { edit }) {
  if (!isPdf(file)) throw new UserError(`"${file.name}" is not a PDF.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = await openView(bytes);
  if (edit && await view.getPermissions()) {
    await view.loadingTask.destroy();
    throw new UserError(`"${file.name}" is protected against changes. If you know its password, use the Unlock PDF tool first.`);
  }
  return { file, bytes, view, count: view.numPages, close: () => view.loadingTask.destroy() };
}

/** Phone photos store "this way up" as a note in the file, which PDFs ignore. */
function jpegTurned(b) {
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const len = (b[i + 2] << 8) | b[i + 3];
    if (b[i + 1] === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
      const t = i + 10, v = new DataView(b.buffer, b.byteOffset), le = b[t] === 0x49;
      const dir = t + v.getUint32(t + 4, le);
      for (let k = 0, n = v.getUint16(dir, le); k < n; k++) {
        const e = dir + 2 + k * 12;
        if (v.getUint16(e, le) === 0x112) return v.getUint16(e + 8, le) > 1;
      }
      return false;
    }
    i += 2 + len;
  }
  return false;
}

async function loadImage(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch {
    URL.revokeObjectURL(url);
    throw new UserError(`"${file.name}" could not be opened as a picture. Save it as JPG or PNG and try again.`);
  }
  let type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : null;
  let turned = false;
  try { turned = type === 'jpg' && jpegTurned(bytes); } catch { turned = true; }
  if (!type || turned) {
    // Redraw anything a PDF cannot hold directly. PNG keeps see-through areas.
    const s = Math.min(1, 8000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = h('canvas', { width: Math.round(img.naturalWidth * s) || 1, height: Math.round(img.naturalHeight * s) || 1 });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    type = turned ? 'jpg' : 'png';
    bytes = new Uint8Array(await (await toBlob(canvas, turned ? 'image/jpeg' : 'image/png', 0.92)).arrayBuffer());
  }
  img.alt = '';
  return { file, bytes, type, img, close: () => URL.revokeObjectURL(url) };
}

// ---------- page and file pictures ----------

let drawing = Promise.resolve();
const watcher = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    watcher.unobserve(e.target);
    drawing = drawing.then(e.target.draw).catch(() => {}); // one at a time keeps large PDFs smooth
  }
}, { rootMargin: '400px' });

function lazyPage(box, doc, number, width = 260) {
  box.draw = async () => {
    if (!box.isConnected) return;
    box.prepend(await drawPage(doc.view, number, { width }));
  };
  watcher.observe(box);
}

function sortable(list, moved) {
  list.classList.add('sortable');
  list.addEventListener('pointerdown', (down) => {
    const item = down.target.closest('.item');
    if (down.pointerType === 'touch' || down.button !== 0 || !item || down.target.closest('.acts')) return;
    down.preventDefault();
    let active = false;
    const move = (e) => {
      if (!active && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
      active = true;
      item.classList.add('dragging');
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.item');
      if (!over || over === item || over.parentNode !== list) return;
      const r = over.getBoundingClientRect();
      const items = [...list.children];
      const forward = items.indexOf(over) > items.indexOf(item);
      // Wait until the pointer passes the middle, or neighbours flicker back and forth.
      if (forward ? e.clientX > r.left + r.width / 2 || e.clientY > r.bottom - 20 : e.clientX < r.left + r.width / 2 || e.clientY < r.top + 20) over[forward ? 'after' : 'before'](item);
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      item.classList.remove('dragging');
      if (active) moved();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  });
}

function shift(item, by, moved) {
  const other = by < 0 ? item.previousElementSibling : item.nextElementSibling;
  if (!other) return;
  other[by < 0 ? 'before' : 'after'](item);
  moved();
}

/** Shows files as cards that can be put in order. state.items follows the order on screen. */
function fileCards(state, stage) {
  const list = h('ul', { className: 'grid' });
  const sync = () => { state.items = [...list.children].map((el) => el.item); state.changed(); };
  const add = (item) => {
    const box = h('div', { className: 'thumb' });
    const el = h('li', { className: 'item' }, box,
      h('p', { className: 'name', title: item.file.name }, item.file.name, item.count ? ` (${plural(item.count, 'page')})` : ''),
      h('div', { className: 'acts' },
        iconButton('back', `Move ${item.file.name} earlier`, (e) => { shift(el, -1, sync); e.currentTarget.focus(); }),
        iconButton('next', `Move ${item.file.name} later`, (e) => { shift(el, 1, sync); e.currentTarget.focus(); }),
        iconButton('remove', `Remove ${item.file.name}`, () => { el.remove(); item.close(); sync(); if (!state.items.length) start(); })));
    el.item = item;
    list.append(el);
    if (item.view) lazyPage(box, item, 1); else box.append(item.img);
  };
  sortable(list, sync);
  stage.append(list);
  return { add: (items) => { items.forEach(add); sync(); } };
}

/** mode: 'show' is view only, 'pick' and 'drop' select pages, 'turn' rotates on click, 'all' has every control. */
function pageCards(state, stage, mode) {
  const list = h('ul', { className: 'grid' });
  const refresh = () => {
    [...list.children].forEach((el) => {
      const { page } = el;
      const canvasTurn = ((page.turn % 360) + 360) % 360;
      el.thumb.classList.toggle('side', canvasTurn % 180 === 90);
      const canvas = el.thumb.querySelector('canvas');
      if (canvas) canvas.style.transform = `rotate(${page.turn}deg)`;
      if (mode === 'pick' || mode === 'drop') {
        el.dataset.on = page.on ? (mode === 'pick' ? 'keep' : 'remove') : '';
        el.thumb.setAttribute('aria-pressed', page.on);
      }
    });
    state.pages = [...list.children].map((el) => el.page);
    state.changed();
  };
  for (let i = 0; i < state.doc.count; i++) {
    const page = { index: i, turn: 0, on: false };
    const label = `Page ${i + 1}`;
    const turn = () => { page.turn += 90; refresh(); };
    const thumb = mode === 'all' || mode === 'show' ? h('div', { className: 'thumb' })
      : h('button', { type: 'button', className: 'thumb', 'aria-label': mode === 'turn' ? `Turn page ${i + 1}` : label, onclick: mode === 'turn' ? turn : () => { page.on = !page.on; refresh(); } });
    const el = h('li', { className: 'item' }, thumb, h('p', { className: 'name' }, label), mode === 'all' && h('div', { className: 'acts' },
      iconButton('back', `Move page ${i + 1} earlier`, (e) => { shift(el, -1, refresh); e.currentTarget.focus(); }),
      iconButton('next', `Move page ${i + 1} later`, (e) => { shift(el, 1, refresh); e.currentTarget.focus(); }),
      iconButton('turn', `Turn page ${i + 1}`, turn),
      iconButton('remove', `Remove page ${i + 1}`, () => { el.remove(); refresh(); })));
    Object.assign(el, { page, thumb });
    list.append(el);
    lazyPage(thumb, state.doc, i + 1);
    const { draw } = thumb;
    thumb.draw = async () => { await draw(); const c = thumb.querySelector('canvas'); if (c) c.style.transform = `rotate(${page.turn}deg)`; };
  }
  if (mode === 'all') sortable(list, refresh);
  stage.append(list);
  refresh();
  return { refresh };
}

/** Runs the real tool on page one or two and shows what comes out. */
function livePreview(state, stage, form, make, caption) {
  const box = h('div', { className: 'preview' });
  stage.append(box);
  let ticket = 0, timer;
  const update = async () => {
    const mine = ++ticket;
    try {
      const { bytes, page } = await make();
      const view = await openView(bytes);
      const canvas = await drawPage(view, 1, { width: 900 });
      await view.loadingTask.destroy();
      if (mine === ticket) box.replaceChildren(canvas, h('p', {}, caption ?? `Preview of page ${page}`));
    } catch (e) {
      if (mine === ticket) box.replaceChildren(h('p', {}, message(e)));
    }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(update, 250); state.stale(); };
  form.addEventListener('input', later);
  update();
}

// ---------- the tools ----------
// setup(state, stage, form) builds the screen; run(state, values, say) returns { files, note }.

const pageTool = (mode) => (state, stage) => { state.cards = pageCards(state, stage, mode); };
const PAPERS = [['a4', 'A4'], ['letter', 'US Letter'], ['legal', 'US Legal'], ['a3', 'A3'], ['a5', 'A5']];
const exactlyTwo = (verb) => (state) => (state.items.length === 2 || (state.items.length < 2 ? `Add one more PDF to ${verb}.` : `Remove files until two are left to ${verb}.`));
const picked = (state) => state.pages.filter((p) => p.on).length;

const showPages = (state, stage) => { pageCards(state, stage, 'show'); };

/** The Word, Excel and PowerPoint writer is large, so it is only loaded when someone uses it. */
async function office() { await script('office.js'); return window.pdfToolsOffice; }

async function addPicture(state, file, name, most = 220) {
  const pic = await loadImage(file);
  const w = Math.min(most, pic.img.naturalWidth * 0.75);
  state.editor.add({ type: 'image', name, bytes: pic.bytes, kind: pic.type, url: pic.img.src, keep: true, w, h: (w * pic.img.naturalHeight) / pic.img.naturalWidth });
}

function textStage(state, stage) {
  state.text = h('textarea', { readOnly: true, hidden: true, 'aria-label': 'Text from the PDF' });
  state.show = h('div');
  stage.append(state.text, state.show);
  pageCards(state, state.show, 'show');
}

function textResult(state, pages, note) {
  const text = pages.join('\n\n');
  state.text.value = text;
  state.text.hidden = false;
  state.show.hidden = true;
  return { quiet: true, files: [{ name: `${base(state.doc.file.name)}.txt`, blob: new Blob(['\ufeff', text], { type: 'text/plain' }) }], note,
    extra: h('button', { type: 'button', onclick: async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(text); } catch { state.text.select(); document.execCommand('copy'); }
      b.textContent = 'Copied';
    } }, 'Copy text') };
}

/** These need LibreOffice, so the file goes to the server. */
function officeToPdf(type, name) {
  return {
    raw: true, button: 'Convert to PDF', accept: `.${type}`, noun: `a ${name} file`,
    test: (f) => { if (!new RegExp(`\\.${type}$`, 'i').test(f.name)) throw new UserError(`"${f.name}" is not a ${type.toUpperCase()} file. Open it in ${name} and save it as ${type.toUpperCase()} first.`); },
    setup(state, stage) { stage.append(h('div', { className: 'preview' }, h('p', {}, 'We convert your file and delete it straight after.'))); },
    async run(state, v, say) {
      say('Converting your file');
      let res;
      try { res = await fetch(`/api/convert/${slug}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: state.doc.bytes }); } catch { throw new UserError('We could not connect. Check your internet and try again.'); }
      if (!res.ok) throw new UserError((await res.json().catch(() => null))?.error ?? 'This file could not be converted. Try again.');
      return { files: [{ name: `${base(state.doc.file.name)}.pdf`, blob: await res.blob() }] };
    },
  };
}

const TOOLS = {
  'merge-pdf': {
    many: true, edit: true, button: 'Merge PDFs',
    setup(state, stage) { state.cards = fileCards(state, stage); },
    ready: (state) => state.items.length > 1 || 'Add at least one more PDF to merge.',
    async run(state) { return { files: [pdf('merged.pdf', await ops.merge(state.items.map((i) => i.bytes)))] }; },
  },
  'split-pdf': {
    edit: true, button: 'Split PDF',
    setup(state, stage, form) {
      const ranges = field('Pages for each file', h('input', { name: 'ranges', placeholder: '1-3, 4-6', autocomplete: 'off' }), 'Put a comma between files.');
      const every = field('Pages in each file', h('input', { name: 'every', type: 'number', min: 1, value: 1 }));
      every.hidden = true;
      form.append(radios('how', 'How to split', [['ranges', 'By page range'], ['every', 'Every few pages']], 'ranges'), ranges, every);
      form.addEventListener('change', () => { const e = form.elements.how.value === 'every'; every.hidden = !e; ranges.hidden = e; });
      pageCards(state, stage, 'show');
    },
    async run(state, v, say) {
      const { count, file, bytes } = state.doc;
      const every = Math.floor(Number(v.every));
      if (v.how === 'every' && !(every >= 1)) throw new UserError('Type how many pages go in each file, starting from 1.');
      const groups = v.how === 'every' ? ops.chunk(count, every) : ops.parseRanges(v.ranges, count);
      const made = await ops.split(bytes, groups, (i, n) => say(`Making file ${i} of ${n}`));
      const pad = String(groups.length).length;
      const files = made.map((b, i) => {
        const g = groups[i], from = g[0] + 1, to = g.at(-1) + 1;
        return pdf(`${String(i + 1).padStart(pad, '0')}-${base(file.name)}-page${from === to ? `-${from}` : `s-${from}-${to}`}.pdf`, b);
      });
      return { files, zipName: `${base(file.name)}-split.zip` };
    },
  },
  'extract-pdf-pages': {
    edit: true, button: 'Extract pages', setup: pageTool('pick'),
    ready: (state) => picked(state) > 0 || 'Click the pages you want to keep.',
    label: (state) => (picked(state) ? `Extract ${plural(picked(state), 'page')}` : 'Extract pages'),
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-pages.pdf`, await ops.arrange(state.doc.bytes, state.pages.filter((p) => p.on)))] }; },
  },
  'delete-pdf-pages': {
    edit: true, button: 'Delete pages', setup: pageTool('drop'),
    ready: (state) => (picked(state) === state.pages.length ? 'Keep at least one page.' : picked(state) > 0 || 'Click the pages you want to remove.'),
    label: (state) => (picked(state) ? `Delete ${plural(picked(state), 'page')}` : 'Delete pages'),
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-shorter.pdf`, await ops.arrange(state.doc.bytes, state.pages.filter((p) => !p.on)))] }; },
  },
  'reorder-pdf-pages': {
    edit: true, button: 'Save new order', setup: pageTool('all'),
    ready: (state) => state.pages.length > 0 || 'Every page is removed. Choose the PDF again to start over.',
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-reordered.pdf`, await ops.arrange(state.doc.bytes, state.pages))] }; },
  },
  'rotate-pdf': {
    edit: true, button: 'Save rotated PDF',
    setup(state, stage, form) {
      const all = (by) => () => { state.pages.forEach((p) => { p.turn += by; }); state.cards.refresh(); };
      form.append(h('button', { type: 'button', onclick: all(90) }, 'Turn all right'), h('button', { type: 'button', onclick: all(-90) }, 'Turn all left'));
      state.cards = pageCards(state, stage, 'turn');
    },
    ready: (state) => state.pages.some((p) => p.turn % 360) || 'Click a page to turn it.',
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-rotated.pdf`, await ops.arrange(state.doc.bytes, state.pages))] }; },
  },
  'jpg-to-pdf': {
    many: true, images: true, button: 'Make PDF',
    setup(state, stage, form) {
      form.append(field('Page size', select('paper', [['fit', 'Same as each picture'], ['a4', 'A4'], ['letter', 'US Letter']], 'fit')),
        field('Border', select('margin', [['0', 'None'], ['20', 'Small'], ['50', 'Large']], '0')));
      state.cards = fileCards(state, stage);
    },
    ready: (state) => state.items.length > 0,
    async run(state, v) { return { files: [pdf('images.pdf', await ops.imagesToPdf(state.items, { paper: v.paper, margin: Number(v.margin) }))] }; },
  },
  'pdf-to-jpg': {
    button: 'Convert to images',
    setup(state, stage, form) {
      form.append(radios('type', 'Picture type', [['jpg', 'JPG', 'Smaller files'], ['png', 'PNG', 'Sharper text and lines']], 'jpg'),
        field('Sharpness', select('dpi', [['96', 'Screen (96 dpi)'], ['150', 'Good (150 dpi)'], ['300', 'Print (300 dpi)']], '150')));
      pageCards(state, stage, 'show');
    },
    async run(state, v, say) {
      const { view, count, file } = state.doc;
      const pad = String(count).length, files = [];
      for (let n = 1; n <= count; n++) {
        say(`Converting page ${n} of ${count}`);
        const canvas = await drawPage(view, n, { scale: v.dpi / 72, background: true });
        const blob = await toBlob(canvas, v.type === 'png' ? 'image/png' : 'image/jpeg', 0.9);
        canvas.width = canvas.height = 0;
        files.push({ name: `${base(file.name)}-page-${String(n).padStart(pad, '0')}.${v.type}`, blob });
      }
      return { files, zipName: `${base(file.name)}-images.zip` };
    },
  },
  'pdf-to-text': {
    button: 'Get text', setup: textStage,
    async run(state, v, say) {
      const { view, count } = state.doc;
      const pages = [];
      for (let n = 1; n <= count; n++) { say(`Reading page ${n} of ${count}`); pages.push(await pageText(view, n)); }
      if (!pages.some(Boolean)) throw new UserError('No text found. This PDF is probably a scan, so use Scan to text instead.');
      const empty = pages.filter((p) => !p).length;
      return textResult(state, pages, empty ? `${plural(empty, 'page')} had no text to read.` : '');
    },
  },
  'compress-pdf': {
    edit: true, button: 'Compress PDF',
    setup(state, stage, form) {
      form.append(radios('level', 'How much', [['light', 'A little', 'Pictures stay clear for printing'], ['medium', 'Balanced', 'Good for email and screens'], ['strong', 'As small as possible', 'Pictures lose visible detail'], ['size', 'Under a size limit', 'For forms that only accept small files']], app.dataset.size ? 'size' : 'medium'));
      // Counted in thousands, so the file also passes where 1 KB means 1,024 bytes.
      const sizes = [[100e3, '100 KB'], [200e3, '200 KB'], [300e3, '300 KB'], [500e3, '500 KB'], [1e6, '1 MB'], [2e6, '2 MB'], [5e6, '5 MB'], [10e6, '10 MB']];
      const limit = field('Smaller than', select('size', sizes.map(([n, name]) => [String(n), name]), app.dataset.size || '1000000'));
      const swap = () => { limit.hidden = form.elements.level.value !== 'size'; };
      limit.hidden = !app.dataset.size;
      form.append(limit);
      form.addEventListener('change', swap);
      pageCards(state, stage, 'show');
    },
    async run(state, v, say) {
      const { bytes, file } = state.doc;
      const step = (i, n) => say(`Shrinking picture ${i} of ${n}`);
      if (v.level === 'size') {
        const max = Number(v.size);
        if (bytes.length <= max) throw new UserError('This PDF is already smaller than that.');
        const made = await compressTo(bytes, max, step);
        if (!made.fits && made.bytes.length > bytes.length * 0.98) throw new UserError('This PDF has no pictures that can be made smaller, so it cannot get under that size. Remove pages or split it instead.');
        return { files: [pdf(`${base(file.name)}-smaller.pdf`, made.bytes)], title: made.fits ? '' : 'It is smaller now, but not under your limit.',
          note: `${size(bytes.length)} before, ${size(made.bytes.length)} now. ${made.fits ? (made.blurred ? 'To get there we had to blur the pictures a lot, and small letters may be lost. If you cannot read it, use fewer pages.' : 'Check that you can still read everything.') : 'This is as small as we can make it. Remove pages or split it to get further.'}` };
      }
      const out = await compress(bytes, v.level, step);
      if (out.bytes.length > bytes.length * 0.98) {
        throw new UserError(out.images ? 'This PDF is already about as small as this setting can make it.' : 'This PDF has no pictures to shrink, so it is already about as small as it can be.');
      }
      return { files: [pdf(`${base(file.name)}-smaller.pdf`, out.bytes)], note: `${size(bytes.length)} before, ${size(out.bytes.length)} now. That is ${Math.round((1 - out.bytes.length / bytes.length) * 100)}% smaller.` };
    },
  },
  'add-page-numbers': {
    edit: true, button: 'Add numbers',
    setup(state, stage, form) {
      form.append(
        field('Position', select('position', [['bottom-center', 'Bottom middle'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-center', 'Top middle'], ['top-right', 'Top right'], ['top-left', 'Top left']], 'bottom-center')),
        field('Style', select('style', [['n', '1'], ['page', 'Page 1'], ['of', '1 of 10']], 'n')), fontField(),
        field('Start from', h('input', { name: 'start', type: 'number', value: 1, min: 0 })),
        field('Text size', select('size', [['9', 'Small'], ['11', 'Medium'], ['14', 'Large']], '11')),
        state.doc.count > 1 && check('skipFirst', 'Leave the first page without a number'));
      state.options = (v) => ({ ...v, start: Math.floor(Number(v.start)) || 0, size: Number(v.size), skipFirst: !!v.skipFirst });
      livePreview(state, stage, form, async () => {
        const o = state.options(state.values());
        return { page: o.skipFirst ? 2 : 1, bytes: await ops.pageNumbers(state.doc.bytes, { ...o, only: [o.skipFirst ? 1 : 0] }, type) };
      });
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-numbered.pdf`, await ops.pageNumbers(state.doc.bytes, state.options(v), type))] }; },
  },
  'watermark-pdf': {
    edit: true, button: 'Add watermark',
    setup(state, stage, form) {
      form.append(
        field('Text', h('input', { name: 'text', value: 'DRAFT', maxLength: 80, autocomplete: 'off' })), fontField({ bold: true }),
        radios('slant', 'Direction', [['yes', 'Corner to corner'], ['no', 'Straight across']], 'yes'),
        field('Size', h('input', { name: 'scale', type: 'range', min: 0.2, max: 1, step: 0.05, value: 0.7 })),
        field('Strength', h('input', { name: 'opacity', type: 'range', min: 0.05, max: 1, step: 0.05, value: 0.25 })),
        field('Colour', h('input', { name: 'color', type: 'color', value: '#808080' })));
      state.options = (v) => ({ ...v, slant: v.slant === 'yes', scale: Number(v.scale), opacity: Number(v.opacity) });
      livePreview(state, stage, form, async () => ({ page: 1, bytes: await ops.watermark(state.doc.bytes, { ...state.options(state.values()), only: [0] }, type) }));
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-watermarked.pdf`, await ops.watermark(state.doc.bytes, state.options(v), type))] }; },
  },
  'protect-pdf': {
    edit: true, button: 'Protect PDF',
    setup(state, stage, form) {
      form.append(field('Password', h('input', { name: 'password', type: 'password', autocomplete: 'new-password' })), field('Same password again', h('input', { name: 'again', type: 'password', autocomplete: 'new-password' })));
      pageCards(state, stage, 'show');
    },
    async run(state, v) {
      if (v.password !== v.again) throw new UserError('The two passwords are different. Type them again.');
      return { files: [pdf(`${base(state.doc.file.name)}-protected.pdf`, await ops.protect(state.doc.bytes, v.password))], note: 'Check that the new file opens with your password before you delete the original.' };
    },
  },
  'unlock-pdf': {
    raw: true, button: 'Unlock PDF',
    setup(state, stage, form) {
      form.append(field('Password for this PDF', h('input', { name: 'password', type: 'password', autocomplete: 'off' })));
      stage.append(h('div', { className: 'preview' }, h('p', {}, 'Type the password to unlock this file.')));
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-unlocked.pdf`, await ops.unlock(state.doc.bytes, v.password))] }; },
  },
  'pdf-to-word': {
    button: 'Convert to Word', setup: showPages,
    async run(state, v, say) { return { files: [{ name: `${base(state.doc.file.name)}.docx`, blob: await (await office()).toWord(state.doc.view, say) }], note: 'Look it over against the PDF. Complex pages may need tidying up.' }; },
  },
  'pdf-to-excel': {
    button: 'Convert to Excel',
    setup(state, stage, form) { form.append(radios('kind', 'Save as', [['xlsx', 'Excel (XLSX)'], ['csv', 'CSV', 'Plain values for other programs']], 'xlsx')); showPages(state, stage); },
    async run(state, v, say) {
      const name = base(state.doc.file.name);
      const out = await (await office()).toExcel(state.doc.view, say, { csv: v.kind === 'csv' });
      const note = `${plural(out.tables, 'table')} found. Check the numbers against the PDF.`;
      if (!out.csv) return { files: [{ name: `${name}.xlsx`, blob: out.blob }], note };
      return { files: out.csv.map((c) => ({ name: `${name}-${c.name.toLowerCase().replace(/ /g, '-')}.csv`, blob: new Blob([c.text], { type: 'text/csv' }) })), zipName: `${name}-tables.zip`, note };
    },
  },
  'pdf-to-powerpoint': {
    button: 'Convert to PowerPoint', setup: showPages,
    async run(state, v, say) { return { files: [{ name: `${base(state.doc.file.name)}.pptx`, blob: await (await office()).toPowerPoint(state.doc.view, say) }] }; },
  },
  'extract-images': {
    edit: true, button: 'Extract images', setup: showPages,
    async run(state, v, say) {
      const { files, skipped } = await extractImages(state.doc.bytes, (i, n) => say(`Saving picture ${i} of ${n}`));
      if (!files.length) throw new UserError(skipped ? 'The pictures in this PDF are stored in a way this tool cannot save. Use PDF to JPG to save whole pages.' : 'There are no pictures in this PDF.');
      return { files: files.map((f, i) => ({ name: `${base(state.doc.file.name)}-image-${String(i + 1).padStart(String(files.length).length, '0')}.${f.type}`, blob: f.blob })), zipName: `${base(state.doc.file.name)}-images.zip`,
        note: `${plural(files.length, 'picture')} saved.${skipped ? ` ${skipped} could not be saved, so use PDF to JPG for those pages.` : ''}` };
    },
  },
  'word-to-pdf': officeToPdf('docx', 'Word'),
  'excel-to-pdf': officeToPdf('xlsx', 'Excel'),
  'powerpoint-to-pdf': officeToPdf('pptx', 'PowerPoint'),
  'scan-to-text': {
    button: 'Read text',
    setup(state, stage, form) { form.append(field('Language of the text', select('lang', LANGUAGES, 'eng'))); textStage(state, stage); },
    async run(state, v, say) {
      const pages = [];
      await readScan(state.doc.view, v.lang, say, (n, { text }) => { pages.push(text); });
      if (!pages.some(Boolean)) throw new UserError('No words found. Check that the right language is chosen and the scan is the right way up.');
      return textResult(state, pages, 'Check names and numbers, because scans are easy to misread.');
    },
  },
  'searchable-pdf': {
    edit: true, button: 'Make searchable',
    setup(state, stage, form) { form.append(field('Language of the text', select('lang', LANGUAGES.filter(([l]) => !['hin', 'sin', 'tam'].includes(l)), 'eng'))); showPages(state, stage); },
    async run(state, v, say) {
      const words = [];
      await readScan(state.doc.view, v.lang, say, (n, page) => { words.push(page.words); });
      const total = words.flat().length;
      if (!total) throw new UserError('No words found. Check that the right language is chosen and the scan is the right way up.');
      const { bytes, missed } = await ops.addWords(state.doc.bytes, words);
      return { files: [pdf(`${base(state.doc.file.name)}-searchable.pdf`, bytes)], note: `${plural(total - missed, 'word')} added.` };
    },
  },
  'pdf-safety-check': {
    button: 'Check PDF',
    setup(state, stage) { state.show = h('div', { className: 'findings' }); state.pagesBox = h('div'); stage.append(state.show, state.pagesBox); showPages(state, state.pagesBox); },
    async run(state, v, say) {
      const lines = report(await inspect(state.doc, say)), look = lines.filter((l) => l.bad).length;
      state.show.replaceChildren(h('ul', {}, lines.map((l) => h('li', { className: ['fine', 'look', 'fix'][l.bad] }, h('strong', {}, l.title), l.text && h('p', {}, l.text), l.link && h('a', { href: l.link[0] }, l.link[1])))),
        h('p', { className: 'status' }, 'This list cannot tell whether something you can see on a page is private. Read the pages once more yourself.'));
      return { files: [], title: look ? `${plural(look, 'thing')} to look at.` : 'Nothing found.', note: look ? 'See the list. Your PDF was not changed.' : 'None of the things we check for are in this PDF.', async after() { state.show.scrollIntoView({ block: 'nearest' }); } };
    },
  },
  'scan-checker': {
    button: 'Check scan',
    setup(state, stage) { state.cards = pageCards(state, stage, 'show'); state.stage = stage; },
    async run(state, v, say) {
      const found = [], cards = [...state.stage.querySelectorAll('.item')];
      for (let n = 1; n <= state.doc.count; n++) {
        say(`Checking page ${n} of ${state.doc.count}`);
        const m = await measure(state.doc.view, n), says = verdict(m);
        found.push(m);
        cards[n - 1].dataset.scan = says.ok ? 'good' : 'bad';
        cards[n - 1].querySelector('.name').replaceChildren(h('strong', {}, `Page ${n}`), ` ${says.note}`);
      }
      if (!found.some((m) => m.scan)) return { files: [], title: 'This PDF is not a scan.', note: 'Its words can already be selected and copied, so there is nothing to scan again.' };
      const bad = cards.filter((c) => c.dataset.scan === 'bad').length;
      const tilted = found.map((m, i) => (m.scan && !m.empty && !m.side && Math.abs(m.tilt) >= 0.7 ? i : -1)).filter((i) => i >= 0);
      const must = tilted.filter((i) => Math.abs(found[i].tilt) >= LIMITS.tilt);
      const fix = tilted.length > 0 && h('button', { type: 'button', async onclick(e) {
        const button = e.currentTarget;
        button.disabled = true;
        try {
          const made = new Map();
          for (const [k, i] of tilted.entries()) { say(`Straightening page ${k + 1} of ${tilted.length}`); made.set(i, await straightened(state.doc.view, i + 1, found[i])); }
          save(pdf(`${base(state.doc.file.name)}-straight.pdf`, await ops.replacePages(state.doc.bytes, made)));
          say('Your straightened PDF was downloaded.');
        } catch (err) { say(''); state.fail(message(err)); } finally { button.disabled = false; }
      } }, `Straighten ${plural(tilted.length, 'crooked page')}`);
      return { files: [], title: bad ? `${plural(bad, 'page')} may be hard to read.` : 'All pages look good to read.',
        note: bad ? (must.length === bad ? 'You can straighten them here.' : 'See the note under each page.') : tilted.length ? 'Some lean a little. You can straighten them if you like.' : '', extra: fix || undefined };
    },
  },
  'flatten-pdf': {
    edit: true, button: 'Flatten PDF', setup: showPages,
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-flat.pdf`, await ops.flatten(state.doc.bytes))] }; },
  },
  'edit-pdf': {
    edit: true, button: 'Save PDF', wide: true,
    ready: (state) => state.studio?.changed() || '',
    changed(state) { state.studio?.edited(); },
    setup(state, stage, form) {
      state.studio = studio(state, stage, form, { loadImage, loadPdf, message, sortable });
      return state.studio.ready;
    },
    async run(state, v, say) { return { files: [pdf(`${base(state.doc.file.name)}-edited.pdf`, await state.studio.finish(say))] }; },
  },
  // The same editor as Edit PDF, started from a layout instead of a file.
  'create-pdf': {
    edit: true, button: 'Save PDF', wide: true, begins: true,
    ready: (state) => state.studio?.changed() || '',
    changed(state) { state.studio?.edited(); },
    setup(state, stage, form) {
      state.begin = state.doc.begin;
      state.askLayout = () => askLayout((e) => state.fail(message(e)));
      const words = check('', 'Keep my words and pictures in it'), name = h('input', { value: 'My layout', maxLength: 60, autocomplete: 'off' }), said = h('p', { className: 'status', role: 'status' });
      words.firstChild.checked = true;
      const keep = async () => { try { await keepLayout(await state.studio.layoutNow(name.value.trim() || 'My layout', words.firstChild.checked)); said.textContent = 'Saved. You find it under "Your layouts" when you make your next PDF.'; } catch (e) { state.fail(message(e)); } };
      state.studio = studio(state, stage, form, { loadImage, loadPdf, message, sortable });
      form.append(h('details', { className: 'keep' }, h('summary', {}, 'Save as a layout'), field('Name', name), words, h('button', { type: 'button', onclick: keep }, 'Save layout'), said),
        field('File name', h('input', { name: 'title', value: base(state.doc.file.name), maxLength: 100, autocomplete: 'off' })));
      return state.studio.ready;
    },
    async run(state, v, say) {
      const left = state.studio.left(), name = v.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() || 'My PDF';
      return { files: [pdf(`${name}.pdf`, await state.studio.finish(say))], note: left ? `${left === 1 ? 'One empty box or example text was' : left + ' empty boxes and example texts were'} left out.` : '' };
    },
  },
  'sign-pdf': {
    edit: true, button: 'Save signed PDF', heavy: true,
    ready: (state) => state.editor?.items.length > 0 || 'Add your signature to the page first.',
    setup(state, stage, form) {
      const pad = signaturePad();
      const typed = h('input', { name: 'typed', placeholder: 'Your name', autocomplete: 'off', maxLength: 60 });
      const penFont = fontPicker({ value: '', extra: [['', 'Handwriting']], onpick() {} });
      const file = h('input', { type: 'file', accept: 'image/*' });
      const ways = { draw: h('div', { className: 'signbox' }, pad.canvas, h('button', { type: 'button', onclick: pad.clear }, 'Clear')), type: h('div', { className: 'signbox typed' }, field('Type your name', typed), penFont.el), file: field('Picture of your signature', file) };
      const how = radios('how', 'Your signature', [['draw', 'Draw it'], ['type', 'Type it'], ['file', 'Use a picture']], 'draw');
      const swap = () => { for (const [k, el] of Object.entries(ways)) el.hidden = form.elements.how.value !== k; };
      const put = async () => {
        try {
          const kind = form.elements.how.value;
          if (kind === 'file') {
            if (!file.files.length) throw new UserError('Choose a picture of your signature first.');
            return await addPicture(state, file.files[0], 'signature', 160);
          }
          const canvas = kind === 'draw' ? pad.get() : typed.value.trim() ? await writtenName(typed.value.trim(), penFont.value) : null;
          if (!canvas) throw new UserError(kind === 'draw' ? 'Draw your signature in the box first.' : 'Type your name first.');
          const blob = await toBlob(canvas, 'image/png');
          const w = Math.min(160, (60 * canvas.width) / canvas.height);
          state.editor.add({ type: 'image', name: 'signature', bytes: await bytesOf(blob), kind: 'png', url: URL.createObjectURL(blob), keep: true, w, h: (w * canvas.height) / canvas.width });
        } catch (e) { state.fail(message(e)); }
      };
      form.append(how, ...Object.values(ways), h('button', { type: 'button', onclick: put }, 'Add to page'),
        h('button', { type: 'button', onclick: () => state.editor.add({ type: 'text', name: 'date', text: new Date().toLocaleDateString(), size: 12, color: '#14263a' }) }, 'Add today\u2019s date'));
      form.addEventListener('change', swap);
      state.editor = pageEditor(state, stage, {});
      setTimeout(swap);
      return state.editor.ready;
    },
    async run(state) { return { files: [pdf(`${base(state.doc.file.name)}-signed.pdf`, await ops.stamp(state.doc.bytes, state.editor.items, type))] }; },
  },
  'redact-pdf': {
    edit: true, button: 'Redact PDF', heavy: true,
    ready: (state) => state.editor?.items.length > 0 || 'Drag a box over what you want to hide.',
    label: (state) => (state.editor?.items.length ? `Redact ${plural(state.editor.items.length, 'area')}` : 'Redact PDF'),
    setup(state, stage) { state.editor = pageEditor(state, stage, { draw: { type: 'box', make: () => ({ name: 'black box', fill: '#000000' }) } }); return state.editor.ready; },
    async run(state, v, say) {
      const numbers = [...new Set(state.editor.items.map((i) => i.page))].sort((a, b) => a - b);
      const made = new Map();
      for (const [i, n] of numbers.entries()) {
        say(`Blacking out page ${i + 1} of ${numbers.length}`);
        const p = (await state.doc.view.getPage(n)).getViewport({ scale: 1 });
        const canvas = await drawPage(state.doc.view, n, { scale: 200 / 72, background: true });
        const g = canvas.getContext('2d'), k = canvas.width / p.width;
        g.fillStyle = '#000';
        for (const b of state.editor.items.filter((b) => b.page === n)) g.fillRect(Math.floor(b.x * k), Math.floor(b.y * k), Math.ceil(b.w * k) + 1, Math.ceil(b.h * k) + 1);
        made.set(n - 1, { jpg: await bytesOf(await toBlob(canvas, 'image/jpeg', 0.9)), width: p.width, height: p.height });
        canvas.width = canvas.height = 0;
      }
      return { files: [pdf(`${base(state.doc.file.name)}-redacted.pdf`, await ops.replacePages(state.doc.bytes, made, { strict: true }))], note: 'Open the new file and check every page before you share it.' };
    },
  },
  'crop-pdf': {
    edit: true, button: 'Crop PDF', heavy: true,
    ready: (state) => state.editor?.items.length > 0 || 'Drag a box around the part to keep.',
    setup(state, stage, form) {
      if (state.doc.count > 1) form.append(radios('which', 'Crop', [['all', 'Every page'], ['one', 'Only the page with the box']], 'all'));
      state.editor = pageEditor(state, stage, { single: true, draw: { type: 'box', make: () => ({ name: 'crop box', border: '#174f8a' }) } });
      return state.editor.ready;
    },
    async run(state, v) {
      const [b] = state.editor.items;
      const p = (await state.doc.view.getPage(b.page)).getViewport({ scale: 1 });
      return { files: [pdf(`${base(state.doc.file.name)}-cropped.pdf`, await ops.crop(state.doc.bytes, { x: b.x / p.width, y: b.y / p.height, w: b.w / p.width, h: b.h / p.height }, v.which === 'one' ? [b.page - 1] : null))] };
    },
  },
  'fill-pdf-form': {
    edit: true, button: 'Save form', heavy: true,
    ready: (state) => (state.fields ? state.fields.length > 0 || 'This PDF has no form boxes. Use Edit PDF to type on it instead.' : false),
    async setup(state, stage, form) {
      form.append(fontField(), check('lock', 'Lock my answers so they cannot be changed'));
      const values = new Map();
      state.answers = values;
      const fields = await ops.readForm(state.doc.bytes);
      state.editor = pageEditor(state, stage, {
        onPage(n, dims, sheet) {
          for (const f of fields.filter((f) => f.page === n)) {
            const now = values.has(f.name) ? values.get(f.name) : f.value;
            const set = (v) => { values.set(f.name, v); state.changed(); };
            const common = { className: 'answer', title: f.name, 'aria-label': f.name };
            let el;
            if (f.type === 'text') el = h(f.lines ? 'textarea' : 'input', { ...common, value: now ?? '', ...(f.max ? { maxLength: f.max } : {}), oninput: (e) => set(e.target.value) });
            else if (f.type === 'check') el = h('input', { ...common, type: 'checkbox', checked: !!now, onchange: (e) => set(e.target.checked) });
            else if (f.type === 'radio') el = h('input', { ...common, type: 'radio', checked: now === f.option, 'aria-label': `${f.name}: ${f.option}`, onchange: () => { set(f.option); for (const o of sheet.querySelectorAll('.answer[type=radio]')) if (o.title === f.name && o !== el) o.checked = false; } });
            else el = h('select', { ...common, onchange: (e) => set(e.target.value) }, ['', ...f.options].map((o) => h('option', { value: o, selected: o === now }, o)));
            Object.assign(el.style, { left: `${(f.x / dims.width) * 100}%`, top: `${(f.y / dims.height) * 100}%`, width: `${(f.w / dims.width) * 100}%`, height: `${(f.h / dims.height) * 100}%`, fontSize: `${Math.max(9, Math.min(f.lines ? 12 : f.h * 0.65, 16) * (sheet.clientWidth / dims.width))}px` });
            sheet.append(el);
          }
        },
      });
      state.fields = fields;
      await state.editor.ready;
      state.changed();
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-filled.pdf`, await ops.fillForm(state.doc.bytes, state.answers, !!v.lock, type, v.font))] }; },
  },
  'compare-pdf': {
    many: true, edit: true, button: 'Compare', noun: 'two PDFs',
    setup(state, stage, form) {
      form.append(h('p', { className: 'status' }, 'Put the older version first. Drag the files, or use the arrows, to swap them.'));
      state.cards = fileCards(state, stage);
      state.show = h('div', { className: 'changes' });
      stage.append(state.show);
    },
    ready: exactlyTwo('compare'),
    changed(state) { state.show?.replaceChildren(); state.closeChanges?.(); state.closeChanges = null; },
    async run(state, v, say) {
      const [one, two] = state.items;
      const { bytes, note, pages } = await compare(one, two, say);
      if (!bytes) return { files: [], title: 'No changes found.', note };
      return { files: [pdf(`${base(two.file.name)}-changes.pdf`, bytes)], title: 'Changes found. Your file was downloaded.', note, async after() {
        const view = await openView(bytes);
        state.closeChanges = () => view.loadingTask.destroy();
        state.show.replaceChildren(h('p', {}, h('mark', { className: 'gone' }, 'Red'), ' was removed. ', h('mark', { className: 'added' }, 'Green'), ' was added.'), ...pages.map((n, i) => {
          const box = h('div', { className: 'pair', role: 'img', 'aria-label': `Page ${n} of both PDFs, side by side` });
          lazyPage(box, { view }, i + 1, 1400);
          return box;
        }));
        state.show.scrollIntoView({ block: 'start' });
      } };
    },
  },
  'mix-pdf': {
    many: true, edit: true, button: 'Mix PDFs', noun: 'two PDFs',
    setup(state, stage, form) {
      form.append(h('p', { className: 'status' }, 'Put the front sides first.'),
        radios('order', 'The second PDF is', [['same', 'In the normal order', 'Its first page belongs after page 1'], ['back', 'Back to front', 'Its last page belongs after page 1. This happens when you turn the whole stack over to scan the backs']], 'same'));
      state.cards = fileCards(state, stage);
    },
    ready: exactlyTwo('mix'),
    async run(state, v) {
      const [a, b] = state.items;
      const extra = Math.abs(a.count - b.count);
      return { files: [pdf('mixed.pdf', await sheets.mix(a.bytes, b.bytes, { backwards: v.order === 'back' }))],
        note: extra ? `One PDF has ${plural(extra, 'more page')} than the other, so check that no page is missing.` : '' };
    },
  },
  'black-and-white-pdf': {
    edit: true, button: 'Remove colour',
    setup(state, stage, form) {
      livePreview(state, stage, form, async () => {
        const one = await ops.arrange(state.doc.bytes, [{ index: 0 }]);
        const view = await openView(one);
        try { return { page: 1, bytes: (await blackAndWhite(one, view)).bytes }; } finally { await view.loadingTask.destroy(); }
      });
    },
    async run(state, v, say) {
      const { bytes, pictures } = await blackAndWhite(state.doc.bytes, state.doc.view, say);
      return { files: [pdf(`${base(state.doc.file.name)}-black-and-white.pdf`, bytes)], note: pictures ? `${plural(pictures, 'page')} had to be saved as ${pictures === 1 ? 'a picture' : 'pictures'}, so text there can no longer be selected.` : '' };
    },
  },
  'pages-per-sheet': {
    edit: true, button: 'Make sheets',
    setup(state, stage, form) {
      form.append(radios('count', 'Pages on each sheet', [['2', '2 pages'], ['4', '4 pages'], ['6', '6 pages'], ['9', '9 pages']], '2'),
        field('Paper', select('paper', PAPERS, 'a4')), check('frame', 'Draw a line around each page'));
      state.options = (v) => ({ count: Number(v.count), paper: v.paper, frame: !!v.frame });
      livePreview(state, stage, form, async () => ({ page: 1, bytes: await sheets.perSheet(state.doc.bytes, { ...state.options(state.values()), only: true }) }), 'Preview of the first sheet');
    },
    async run(state, v) {
      const o = state.options(v), n = Math.ceil(state.doc.count / o.count);
      return { files: [pdf(`${base(state.doc.file.name)}-${o.count}-per-sheet.pdf`, await sheets.perSheet(state.doc.bytes, o))], note: `${plural(state.doc.count, 'page')} on ${plural(n, 'sheet')}.` };
    },
  },
  'change-page-size': {
    edit: true, button: 'Change size',
    setup(state, stage, form) {
      form.append(field('New size', select('paper', PAPERS, 'a4')),
        field('Direction', select('direction', [['auto', 'Same as each page'], ['tall', 'Upright'], ['wide', 'Sideways']], 'auto')),
        field('White edge', select('margin', [['0', 'None'], ['20', 'Small'], ['50', 'Large']], '0')));
      state.options = (v) => ({ paper: v.paper, direction: v.direction, margin: Number(v.margin) });
      livePreview(state, stage, form, async () => ({ page: 1, bytes: await sheets.resize(state.doc.bytes, { ...state.options(state.values()), only: [0] }) }));
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-${v.paper}.pdf`, await sheets.resize(state.doc.bytes, state.options(v)))] }; },
  },
  'header-and-footer': {
    edit: true, button: 'Add to pages',
    setup(state, stage, form) {
      const side = (name, value) => select(name, [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']], value);
      form.append(field('Text at the top', h('input', { name: 'top', maxLength: 200, autocomplete: 'off', placeholder: 'Company name' })), field('Where at the top', side('topSide', 'left')),
        field('Text at the bottom', h('input', { name: 'bottom', maxLength: 200, autocomplete: 'off' })), field('Where at the bottom', side('bottomSide', 'center')),
        fontField(), field('Date', select('date', [['', 'No date'], ['top-left', 'Top left'], ['top-center', 'Top middle'], ['top-right', 'Top right'], ['bottom-left', 'Bottom left'], ['bottom-center', 'Bottom middle'], ['bottom-right', 'Bottom right']], '')),
        field('Text size', select('size', [['9', 'Small'], ['11', 'Medium'], ['14', 'Large']], '11')),
        state.doc.count > 1 && check('skipFirst', 'Leave the first page as it is'));
      state.options = (v) => ({ size: Number(v.size), font: v.font, skipFirst: !!v.skipFirst, items: [{ text: v.top, position: `top-${v.topSide}` }, { text: v.bottom, position: `bottom-${v.bottomSide}` },
        ...(v.date ? [{ text: new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), position: v.date }] : [])] });
      livePreview(state, stage, form, async () => {
        const o = state.options(state.values()), n = o.skipFirst ? 1 : 0;
        return { page: n + 1, bytes: o.items.some((i) => i.text.trim()) ? await sheets.headerFooter(state.doc.bytes, { ...o, only: [n] }, type) : await ops.arrange(state.doc.bytes, [{ index: n }]) };
      });
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-with-text.pdf`, await sheets.headerFooter(state.doc.bytes, state.options(v), type))] }; },
  },
  'split-pages-in-half': {
    edit: true, button: 'Split in half',
    setup(state, stage, form) {
      form.append(radios('cut', 'Cut', [['down', 'Left and right'], ['across', 'Top and bottom']], 'down'),
        radios('first', 'Which half comes first', [['a', 'Left or top'], ['b', 'Right or bottom', 'For books that read from right to left']], 'a'),
        state.doc.count > 1 && check('skipFirst', 'Leave the first page whole'));
      const box = h('div', { className: 'preview' });
      stage.append(box);
      let ticket = 0;
      const show = async () => {
        const mine = ++ticket, v = state.values(), n = v.skipFirst ? 2 : 1;
        const canvas = await drawPage(state.doc.view, n, { width: 900 });
        if (mine !== ticket) return;
        const g = canvas.getContext('2d'), { width: w, height: t } = canvas;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.strokeStyle = '#a3231f'; g.lineWidth = 5; g.setLineDash([18, 12]);
        g.beginPath();
        if (v.cut === 'across') { g.moveTo(0, t / 2); g.lineTo(w, t / 2); } else { g.moveTo(w / 2, 0); g.lineTo(w / 2, t); }
        g.stroke();
        box.replaceChildren(canvas, h('p', {}, `Page ${n} will be cut along the red line`));
      };
      const safely = () => show().catch((e) => state.fail(message(e)));
      form.addEventListener('change', safely);
      return safely();
    },
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-single-pages.pdf`, await sheets.halve(state.doc.bytes, { across: v.cut === 'across', lastFirst: v.first === 'b', skipFirst: !!v.skipFirst }))] }; },
  },
  'edit-pdf-details': {
    edit: true, button: 'Save PDF',
    async setup(state, stage, form) {
      pageCards(state, stage, 'show');
      const now = await sheets.readDetails(state.doc.bytes);
      const inputs = [['title', 'Title'], ['author', 'Author'], ['subject', 'Subject'], ['keywords', 'Keywords']].map(([name, label]) => [h('input', { name, value: now[name], maxLength: 500, autocomplete: 'off' }), label]);
      const wipe = check('wipe', 'Also remove the dates and the name of the program that made this PDF');
      form.append(...inputs.map(([input, label]) => field(label, input)), wipe,
        h('button', { type: 'button', onclick: () => { for (const [input] of inputs) input.value = ''; wipe.querySelector('input').checked = true; state.stale(); } }, 'Clear all'));
      state.known = true;
      state.changed();
    },
    ready: (state) => !!state.known,
    async run(state, v) { return { files: [pdf(`${base(state.doc.file.name)}-details.pdf`, await sheets.writeDetails(state.doc.bytes, v, !!v.wipe))] }; },
  },
};

const jobOf = (files) => ({ files: files.length, pages: files.reduce((n, f) => n + (f.count ?? 0), 0), bytes: files.reduce((n, f) => n + f.file.size, 0) });
Object.assign(TOOLS, rareTools({ pdf, base, plural, message, pageCards, lazyPage, textStage, textResult, save, type, fits: (state) => !over(slug, jobOf([state.doc]), account()) }));

// ---------- the screen ----------

const tool = TOOLS[slug];
const account = () => (window.pdfToolsPlan?.paid ? 'paid' : 'free');
let current = null, asked = false;

const picker = h('input', { type: 'file', multiple: !!tool.many, accept: tool.accept ?? (tool.images ? 'image/*' : 'application/pdf,.pdf'), hidden: true });
picker.addEventListener('change', () => { take([...picker.files]); picker.value = ''; });
document.body.append(picker);

const noun = tool.noun ? tool.noun : tool.images ? 'pictures' : tool.many ? 'PDFs' : 'a PDF';

function start(problem = '') {
  current?.close();
  current = null;
  if (tool.accept && !window.pdfToolsPlan?.office) {
    app.replaceChildren(h('div', { className: 'drop' }, h('p', {}, asked ? 'This tool is not available right now. All the other tools work.' : 'Getting ready…')));
    return;
  }
  if (tool.begins) {
    const fail = (e, el = app.querySelector('.begin .error')) => { if (el) el.textContent = message(e); else console.error(e); };
    const open = async (begin) => { try { work([Object.assign(await emptyPdf(begin), { begin })]); } catch (e) { fail(e); } };
    firstScreen(app, { open, fail, problem, limit: `Free up to ${describe(limits[slug][account()])}` }).catch(fail);
    return;
  }
  app.replaceChildren(h('div', { className: 'drop' },
    h('button', { type: 'button', className: 'main', onclick: () => picker.click() }, `Choose ${noun}`),
    h('p', {}, `or drop ${tool.many ? 'them' : 'it'} here`),
    h('p', { className: 'limit' }, `${account() === 'paid' ? 'Your plan covers' : 'Free up to'} ${describe(limits[slug][account()], tool.images ? 'pictures' : 'files')}`),
    h('p', { className: 'error', role: 'alert' }, problem)));
}

async function read(files) {
  const good = [], bad = [];
  for (const file of files) {
    try {
      if (tool.images) good.push(await loadImage(file));
      else if (tool.raw) {
        if (tool.test) tool.test(file); else if (!isPdf(file)) throw new UserError(`"${file.name}" is not a PDF.`);
        good.push({ file, bytes: new Uint8Array(await file.arrayBuffer()), close() {} });
      } else good.push(await loadPdf(file, tool));
    } catch (e) { bad.push(files.length > 1 && !message(e).includes(file.name) ? `${file.name}: ${message(e)}` : message(e)); }
  }
  return { good, problem: bad.join(' ') };
}

let busy = false;
async function take(files, at) {
  if (!files.length || busy) return;
  if (tool.begins) { // there is no file to open, but a picture can be dropped on the page
    if (current?.studio) try { await current.studio.dropped(files[0], at.clientX, at.clientY); } catch (e) { current.fail(message(e)); }
    return;
  }
  busy = true;
  try {
    if (!tool.many) files = files.slice(0, 1);
    if (!current) app.querySelector('.drop p').textContent = 'Opening…';
    else current.say('Opening…');
    const { good, problem } = await read(files);
    if (current && tool.many) {
      current.cards.add(good);
      current.say('');
      current.fail(problem);
    } else if (good.length) {
      current?.close();
      work(good.map((d) => Object.assign(d, { mine: files[0].mine })));
      current.fail(problem);
    } else if (current) { current.say(''); current.fail(problem); } else start(problem);
  } finally { busy = false; }
}

function work(loaded) {
  const doc = loaded[0];
  const stage = h('div', { className: 'stage' });
  const options = h('div', { style: 'display:contents' });
  const button = h('button', { className: 'main', type: 'submit' }, tool.button);
  const status = h('p', { className: 'status', role: 'status' });
  const error = h('p', { className: 'error', role: 'alert' });
  const done = h('div', { className: 'result', hidden: true });
  const upgrade = h('div', { className: 'upgrade', hidden: true, role: 'status' });
  const keep = h('button', { type: 'button', className: 'tomine', hidden: true, onclick: () => toAccount() }, 'Save to my account');
  const form = h('form', { className: 'panel', noValidate: true }, options, upgrade, button, tool.wide && keep, status, error, done);
  let running = false, touched = 0;

  const state = {
    doc, items: [], pages: [], mine: doc.mine ?? null,
    say: (t) => { status.textContent = t; },
    fail: (t) => { error.textContent = t; },
    values: () => Object.fromEntries(new FormData(form)),
    close: () => { (tool.many ? state.items : [doc]).forEach((d) => d.close()); state.closeChanges?.(); state.studio?.close(); calls?.close(); },
    stale() { done.hidden = true; error.textContent = ''; },
    changed() {
      state.stale();
      if (!running) { tool.changed?.(state); touched++; }
      const files = tool.many ? state.items : [doc];
      const broken = over(slug, { files: files.length, pages: files.reduce((n, f) => n + (f.count ?? 0), 0), bytes: files.reduce((n, f) => n + f.file.size, 0) }, account());
      upgrade.hidden = !broken;
      if (broken) {
        const things = broken.what === 'files' && tool.images ? 'pictures' : broken.what;
        const paid = over(slug, { files: files.length, pages: files.reduce((n, f) => n + (f.count ?? 0), 0), bytes: files.reduce((n, f) => n + f.file.size, 0) }, 'paid');
        upgrade.replaceChildren(h('p', {}, h('strong', {}, `This job has ${broken.used} ${things}.`), ` The ${account() === 'paid' ? 'limit on your plan' : 'free limit'} for this tool is ${broken.max}.`),
          account() === 'free' && !paid ? h('p', {}, h('a', { href: '/pricing', target: '_blank' }, 'See the Plus plan'), slug === 'split-pdf' || !doc.count ? '' : [', or make the file smaller with ', h('a', { href: '/split-pdf' }, 'Split PDF'), '.']) : h('p', {}, 'Use a smaller file or fewer pages.'));
      }
      const ok = broken ? '' : tool.ready ? tool.ready(state) : true;
      button.dataset.ok = ok === true;
      button.disabled = keep.disabled = running || ok !== true;
      keep.hidden = !window.pdfToolsPlan?.server;
      button.textContent = tool.label ? tool.label(state) : tool.button;
      status.textContent = typeof ok === 'string' ? ok : '';
    },
  };
  current = state;

  const line = tool.many
    ? h('div', { className: 'fileline' }, h('p', {}, h('strong', {}, tool.images ? 'Your pictures' : 'Your PDFs')), h('div', {}, h('button', { type: 'button', onclick: () => picker.click() }, 'Add more'), h('button', { type: 'button', onclick: () => start() }, 'Clear')))
    : h('div', { className: 'fileline' }, h('p', {}, h('strong', {}, tool.begins ? 'New PDF' : doc.file.name), ' ', h('span', {}, tool.begins ? '' : [doc.count && plural(doc.count, 'page'), size(doc.file.size)].filter(Boolean).join(', '))), h('div', {}, !tool.begins && h('button', { type: 'button', onclick: () => picker.click() }, 'Choose another'),
      tool.wide && h('button', { type: 'button', onclick: () => { if (!state.studio?.unsaved() || confirm('Close without saving your changes?')) start(); } }, 'Close')));
  stage.append(line);
  app.replaceChildren(h('div', { className: tool.wide ? 'work wide' : 'work' }, stage, form));
  Promise.resolve(tool.setup(state, stage, proxyForm(form, options))).catch((e) => state.fail(message(e)));
  if (tool.many) state.cards.add(loaded);
  state.changed();
  options.addEventListener('input', state.stale);

  // The Account page does the saving, because this page cannot send anything anywhere. It opens in its own tab,
  // so someone without an account can make one there while the work stays open here.
  let calls = null;
  async function toAccount() {
    if (running) return;
    const ticket = crypto.randomUUID(), values = state.values(), tab = window.open(`/account?save=${ticket}`, '_blank');
    state.stale();
    if (!tab) { state.fail('Your browser stopped the page where your PDF is saved. Allow pop-ups for this website and try again.'); return; }
    running = true;
    button.disabled = keep.disabled = true;
    stage.inert = true;
    state.say('Working…');
    calls ??= phone();
    calls.onmessage = ({ data }) => {
      if (data.ticket !== ticket || !data.id) return;
      state.mine = data.id;
      if (touched === mark) state.studio.kept(); // nothing changed since, so leaving needs no warning
      state.say('');
      done.replaceChildren(h('p', {}, h('strong', {}, 'Saved to your account.')), h('p', {}, 'You find it under ', h('a', { href: '/account', target: '_blank' }, 'Account'), '.'));
      done.hidden = false;
    };
    let said = '', mark = -1;
    try {
      await paint();
      const out = await tool.run(state, values, state.say), { name, blob } = out.files[0];
      await hand('save', { ticket, name: state.mine || !tool.begins ? base(name).replace(/-edited$/, '') : base(name), blob, id: state.mine });
      said = 'Finish saving in the tab that just opened.';
    } catch (err) {
      state.fail(message(err));
      calls.postMessage({ ticket, stopped: 'Your PDF could not be made. Go back to the editor to see why.' });
    } finally {
      running = false;
      stage.inert = false;
      state.changed();
      mark = touched;
      if (error.textContent === '' && done.hidden) state.say(said);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (running) return;
    const values = state.values();
    running = true;
    button.disabled = keep.disabled = true;
    state.stale();
    state.say('Working…');
    stage.inert = true;
    try {
      await paint();
      const out = await tool.run(state, values, state.say);
      const file = out.files.length > 1 ? await zip(out.files, out.zipName) : out.files[0];
      if (file && !out.quiet) save(file);
      state.changed();
      done.replaceChildren(h('p', {}, h('strong', {}, out.title ? out.title : out.quiet ? 'Your text is ready.' : 'Done. Your file was downloaded.')),
        ...(file ? [h('p', {}, `${file.name} (${size(file.blob.size)})`)] : []), ...(out.note ? [h('p', {}, out.note)] : []), ...(out.extra ? [out.extra] : []),
        ...(file ? [h('button', { type: 'button', onclick: () => save(file) }, out.quiet ? 'Download text file' : 'Download again')] : []));
      done.hidden = false;
      await out.after?.();
    } catch (err) {
      state.say('');
      state.fail(message(err));
    } finally {
      running = false;
      stage.inert = false;
      button.disabled = keep.disabled = button.dataset.ok !== 'true';
      if (status.textContent === 'Working…') state.say('');
    }
  });
}

/** Tools add their fields above the button, but listen on the whole form. */
function proxyForm(form, options) {
  return { append: (...k) => options.append(...k.filter(Boolean)), addEventListener: (...a) => options.addEventListener(...a), get elements() { return form.elements; } };
}

for (const type of ['dragenter', 'dragover']) addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); app.classList.add('over'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) app.classList.remove('over'); });
addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); app.classList.remove('over'); take([...e.dataTransfer.files], e); });

// The one thing this page asks our server: which limits apply to you.
const ask = h('script', { src: '/api/plan.js' });
ask.onload = ask.onerror = () => { asked = true; if (!current) start(); else current.changed(); showAd(account() === 'paid'); };
document.head.append(ask);
start();

// A PDF from the Account page that is to be opened here.
if (slug === 'edit-pdf' && new URLSearchParams(location.search).has('saved')) {
  history.replaceState(null, '', '/edit-pdf');
  waiting('open').then(async (it) => {
    await drop('open');
    if (!it) return;
    const file = new File([it.blob], `${it.name}.pdf`, { type: 'application/pdf' }); file.mine = it.id;
    await take([file]);
  });
}
