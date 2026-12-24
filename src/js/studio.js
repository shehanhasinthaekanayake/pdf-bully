// The Edit PDF screen. What is on the page is always the real result: after each change the page is made again and drawn.
// Only the thing being edited lies on top of it until the visitor is done with it.
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import { h, toBlob, bytesOf, field, check } from './dom.js';
import { openView, drawPage } from './view.js';
import { open, save } from './ops.js';
import { copyPages } from './copy.js';
import { applyKept, takeBack } from './keep.js';
import { apply, sight } from './content.js';
import { applyItems, boxOf, charsOf, isEmpty, layout, letterBoxes, markLine, outline, plainStyle, readPage, runsOf, svgPath, textOf, webAddress } from './words.js';
import { richBox } from './rich.js';
import { builtIn, fontName, onFonts, recall, useFont } from './type.js';
import { fontPicker } from './fontpicker.js';
import * as arr from './arrange.js';
import * as cells from './parts.js';
import { MM } from '../layouts.mjs';
import { signaturePad, writtenName } from './editor.js';
import { UserError } from './errors.js';

const ICON = {
  edit: 'M5 3l5.5 16 2.3-6.7L19.5 10z', text: 'M5 7V5h14v2M12 5v14M9 19h6', picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.2v.1', sign: 'M3 17c3-8 6-10 6-6s-3 8-1 8 3-5 5-5 0 4 2 4 2-2 6-2M3 21h18',
  mark: 'M9 14l8-9 3 3-8 9H9zM4 20h16', draw: 'M4 20l1-5L16 4l4 4L9 19z', shape: 'M4 4h9v9H4zM20 15.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0', erase: 'M9 19l-5-5 9-9 7 7-7 7zM8 10l7 7M9 19h11', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21', undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10H8', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h6', less: 'M5 12h14', more: 'M5 12h14M12 5v14',
  turn: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  layout: 'M4 4h16v4H4zM4 11h7v9H4zM14 11h6v9h-6z', divide: 'M4 4h16v16H4zM4 10h16M12 10v10', across: 'M4 5h16v14H4zM12 5v14', downward: 'M4 5h16v14H4zM4 12h16', left: 'M4 6h16M4 12h10M4 18h13', center: 'M4 6h16M7 12h10M5 18h14', right: 'M4 6h16M10 12h10M7 18h13',
};
const pic = (name) => { const s = h('span', { className: 'pic', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[name]}"/></svg>`; return s; };
const small = (icon, label, onclick) => h('button', { type: 'button', title: label, 'aria-label': label, onclick }, pic(icon));

const TOOLS = [['edit', 'Change', 'Click any words or picture on the page to change them.'], ['text', 'Add text', 'Click the page where the text should go.'], ['picture', 'Picture', ''], ['sign', 'Sign', ''],
  ['divide', 'Divide page', 'Click a part to split it or fill it. Drag the lines to change the sizes.'], ['layout', 'Layout', 'Drag a section to move it. The rest makes room.'],
  ['mark', 'Highlight', 'Drag over the words.'], ['draw', 'Draw', 'Draw on the page.'], ['shape', 'Shapes', 'Drag on the page to draw the shape.'], ['erase', 'Erase', 'Drag a box over what you want to remove.'], ['link', 'Link', 'Drag a box over the part that should open a website.'], ['find', 'Find', '']];
const MARKS = ['#ffe45c', '#a8ec9a', '#9fd8ff', '#ffb3d1', '#ffc680'], INKS = ['#14263a', '#1a56c4', '#c62828', '#1b7f3b', '#ffffff'];
const DRAGGED = new Set(['mark', 'draw', 'shape', 'erase', 'link']);
const NAMES = { text: 'text', image: 'picture', mark: 'highlight', ink: 'drawing', shape: 'shape', erase: 'erased area', link: 'link', slot: 'empty box' };
const SLOTS = { any: 'Empty box', heading: 'Heading', text: 'Text', picture: 'Picture' };
/** A filled shape stays behind the words on it while it is being moved. */
const isBack = (it) => (it?.type === 'image' && it.below !== undefined) || it?.type === 'shape' && !!it.fill && (it.shape === 'rect' || it.shape === 'ellipse');

export function studio(state, stage, form, { loadImage, loadPdf, message, sortable }) {
  const sources = [{ bytes: state.doc.bytes, view: state.doc.view }];
  let pages = Array.from({ length: state.doc.count }, (_, index) => ({ id: index + 1, src: 0, index, turn: 0 })), items = [];
  let page = pages[0], tool = 'edit', chosen = null, about = null, ids = pages.length, version = 0, zoom = 1, canvas = null, ticket = 0;
  // Layouts from Create PDF: { v, name, pages: [{ width, height, turn, items }] }, see layouts.mjs.
  const unpack = (it) => ({ ...it, id: ++ids, v: ++version, ...(it.type === 'image' ? { url: URL.createObjectURL(new Blob([it.bytes])) } : {}), ...(it.whole ? { whole: { ...it.whole, url: URL.createObjectURL(new Blob([it.whole.bytes])) } } : {}) });
  const furnish = (list, plan) => plan.pages.forEach((q, i) => { list[i].turn = q.turn ?? 0; if (q.grid) list[i].grid = { ...q.grid, v: ++version }; items.push(...q.items.map((it) => ({ ...unpack(it), page: list[i].id, turn: it.turn ?? q.turn ?? 0 }))); });
  if (state.begin) { sources[0].blank = true; furnish(pages, state.begin); }
  /** A PDF that was made here before: its pages get their parts and things back. */
  async function takenBack(src) {
    const doc = await open(sources[src].bytes, null, { raw: true }), found = await takeBack(doc);
    if (!found || off.signal.aborted) return null;
    const bytes = await save(doc), fonts = new Map(found.flatMap((f) => f?.items ?? []).flatMap((it) => it.runs ?? []).map((r) => [`${r.s.family}${!!r.s.bold}${!!r.s.italic}`, r.s])), missing = new Set();
    if ([...fonts.values()].some((s) => s.family?.startsWith('own:'))) await recall();
    await Promise.all([...fonts.values()].map((s) => useFont(s.family, s).catch(() => missing.add(fontName(s.family)))));
    sources[src] = { ...sources[src], bytes, view: await openView(bytes) };
    if (missing.size) state.fail(`This PDF uses a font that is not here: ${[...missing].join(', ')}. Its words are shown in another font. Add the font to get the same look.`);
    return found;
  }
  /** Puts those things on their pages. */
  function giveBack(list, found) {
    list.forEach((p, i) => {
      const f = found[i];
      if (!f) return;
      const row = [...f.items].sort((a, b) => a.n - b.n), id = new Map(row.map((it) => [it.n, ++ids]));
      p.turn = f.turn;
      items.push(...f.items.map(({ n, ...it }) => { const next = { ...unpack(it), id: id.get(n), page: p.id }; if (next.host) next.host = { ...next.host, v: next.v }; return next; }));
      if (f.grid) p.grid = { turn: f.grid.turn, v: ++version, list: f.grid.list.map((s) => ({ ...s, born: Math.max(0, ...row.filter((it) => it.n <= (s.born ?? 0)).map((it) => id.get(it.n))) })) };
    });
  }
  const parts = new Map(); // item id -> { el, rich }
  const pen = plainStyle(), brush = { mark: 'light', markColor: MARKS[0], color: '#c62828', width: 2, shape: 'rect', fill: false, fillColor: '#ffe45c' };
  const off = new AbortController(), listen = (target, type, run) => target.addEventListener(type, run, { signal: off.signal });
  const fail = (e) => state.fail(message(e));
  const safely = (run) => async (...a) => { try { await run(...a); } catch (e) { fail(e); } };

  // ---------- the screen ----------
  const buttons = {}, hint = h('p', { className: 'hint', role: 'status' });
  const bar = h('div', { className: 'tools', role: 'toolbar', 'aria-label': 'Editing tools' }, TOOLS.map(([k, name]) => (buttons[k] = h('button', { type: 'button', 'aria-pressed': false, onclick: () => use(k) }, pic(k), h('span', {}, name)))));
  const undoB = small('undo', 'Undo', () => step(-1)), redoB = small('redo', 'Redo', () => step(1)), size = h('button', { type: 'button', title: 'Fit the page', onclick: () => setZoom(1) }, '100%');
  const where = h('span', { className: 'where' }), side = h('div', { className: 'side' });
  const pagesB = h('button', { type: 'button', className: 'flip', 'aria-expanded': false, onclick: () => pagesB.setAttribute('aria-expanded', side.classList.toggle('open')) }, 'Pages');
  const second = h('div', { className: 'second' }, h('div', { className: 'set' }, undoB, redoB, pagesB), hint, h('div', { className: 'set' }, where, small('less', 'Smaller', () => setZoom(zoom / 1.25)), size, small('more', 'Larger', () => setZoom(zoom * 1.25))));
  const strip = h('ol', { className: 'strip', 'aria-label': 'Pages' }), sheet = h('div', { className: 'sheet studio' }), spots = h('div', { className: 'spots' }), desk = h('div', { className: 'desk' }, sheet);
  const pdfPicker = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, 'aria-label': 'PDF to add' }), imagePicker = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Picture to add' });
  const adders = h('div', { className: 'adders' }, h('button', { type: 'button', onclick: () => addBlank() }, 'Add blank page'), state.askLayout && h('button', { type: 'button', onclick: () => addLayout() }, 'Add a layout'), h('button', { type: 'button', onclick: () => pdfPicker.click() }, 'Add a PDF'));
  stage.append(h('div', { className: 'bars' }, bar, second), h('div', { className: 'bench' }, side, desk), pdfPicker, imagePicker);
  side.append(strip, adders);
  const panel = h('div', { className: 'props' });
  form.append(panel);

  const mine = () => items.filter((i) => i.page === page.id);
  const base = () => sight(about.page, 0);
  const sizeAt = (turn) => { const s = base(); return turn % 180 ? { width: s.height, height: s.width } : { width: s.width, height: s.height }; };
  const unit = () => sheet.clientWidth / about.width;
  const touch = (it) => { it.v = ++version; };

  // ---------- reading pages ----------
  const lib = (src) => (sources[src].lib ??= open(sources[src].bytes));
  const known = new Map();
  function look(p) {
    const key = `${p.src}:${p.index}:${p.turn}`;
    if (!known.has(key)) known.set(key, (async () => {
      await builtIn();
      const doc = await lib(p.src), found = { page: doc.getPage(p.index) };
      try { return Object.assign(found, await readPage(doc, sources[p.src].view, p.index, p.turn)); } catch (e) {
        console.error(e);
        const s = sight(found.page, p.turn);
        return Object.assign(found, { width: s.width, height: s.height, letters: [], blocks: [], pictures: [], fonts: new Map(), closed: true });
      }
    })());
    return known.get(key);
  }
  const alone = new Map();
  async function single(p) {
    const key = `${p.src}:${p.index}`;
    if (!alone.has(key)) {
      if (alone.size > 5) alone.delete(alone.keys().next().value);
      const doc = await PDFDocument.create(), [one] = await doc.copyPages(await lib(p.src), [p.index]);
      doc.addPage(one);
      alone.set(key, await save(doc));
    }
    return alone.get(key);
  }

  // ---------- drawing the page with every change in it ----------
  async function made(p, list, width, hold = null) {
    list = list.filter((i) => !isEmpty(i));
    if (!list.length) return drawPage(sources[p.src].view, p.index + 1, { width, turn: p.turn });
    const doc = await open(await single(p));
    await applyItems(doc, doc.getPage(0), list, hold);
    const view = await openView(await save(doc));
    try { return await drawPage(view, 1, { width, turn: p.turn }); } finally { await view.loadingTask.destroy(); }
  }
  let lifted = null; // a picture under the words of the page, while it is dragged
  let baking = false, again = false, baked = new Map();
  async function bake() {
    if (baking) { again = true; return; }
    baking = true;
    try {
      do {
        again = false;
        const p = page, hold = isBack(chosen) && chosen !== lifted ? null : chosen, all = mine(), low = tool === 'divide' ? all.findIndex((i) => i.cell) : -1, list = low < 0 ? all : all.filter((i, n) => n < low || i.type === 'drawing' || i.type === 'gone'); // the parts are shown live while the page is being divided
        const now = new Map(list.filter((i) => i !== hold && !isEmpty(i)).map((i) => [i.id, i.v]));
        const width = Math.min(2400, sheet.clientWidth * Math.max(1.5, devicePixelRatio || 1));
        const next = await made(p, list, width, hold);
        if (off.signal.aborted) return;
        if (p !== page) { again = true; continue; }
        baked = now;
        if (canvas) canvas.replaceWith(next); else sheet.prepend(next);
        canvas = next;
        sheet.dataset.ready = String(!again);
        refresh();
        if (list.length < all.length && all.some((i) => i.cell && !isEmpty(i))) thumb(p, await made(p, all, 300)); else if (!hold || isEmpty(hold)) thumb(p, next);
        fontsCame();
      } while (again);
    } finally { baking = false; }
  }
  const draw = () => { sheet.dataset.ready = 'false'; bake().catch(fail); };
  /** A font can arrive after its words were given their place. Then the parts are looked at again. */
  let tall = new Map();
  function fontsCame() {
    if (tool !== 'divide' || !about) { tall = new Map(); return; }
    const now = new Map(mine().filter((i) => i.cell && i.type === 'text').map((i) => [i.id, [i.v, boxOf(i, about.width).h]]));
    const other = [...now].some(([id, [v, t]]) => { const was = tall.get(id); return was && was[0] === v && Math.abs(was[1] - t) > 0.5; });
    tall = now;
    if (other) { follow2(grid()); paintParts(); renderPanel(); }
  }

  const keysOf = (o) => (o.cuts ?? []).map((c) => `${c.path}|${c.op}|${c.i}`);
  function claimed(erased = true) {
    const all = new Set();
    for (const it of mine()) {
      if (!erased && it.cuts) continue;
      for (const k of [...keysOf(it), ...keysOf(it.origin ?? {})]) all.add(k); for (const o of [it.origin?.picture ?? it.origin?.drawing, ...(it.origin?.rules ?? [])]) if (o) all.add(`${o.path}|${o.op}`); }
    return all;
  }
  // Erasing is final: the erased area cannot be moved, and neither can what is partly under it, because that would bring it back.
  const meets = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1.5;
  const holds = (a, b) => b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h + 1;
  /** The same place seen with the page turned another way. */
  function across(b, from, to) {
    if (from === to) return b;
    const a = sight(about.page, from).from, z = sight(about.page, to).to, [p, q] = [[b.x, b.y], [b.x + b.w, b.y + b.h]].map((c) => apply(z, ...apply(a, ...c)));
    return { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
  }
  /** Leaves out the erased part of a picture or drawing for good, also when it gets another place later. */
  const pierce = (it, w) => { it.holes = [...(it.holes ?? []), [(w.x - it.x) / (it.w || 1), (w.y - it.y) / (it.h || 1), w.w / (it.w || 1), w.h / (it.h || 1), w.color]]; };
  /** Where an item really shows something. A text box can be much wider than its words. */
  function inked(it) {
    const width = sizeAt(it.turn).width;
    if (it.type === 'mark') return it.rects;
    if (it.type !== 'text') return [boxOf(it, width)];
    const l = layout(it, width), top = it.y - l.up;
    return l.lines.flatMap((n, i) => (n.parts.length ? [{ x: it.x + Math.min(...n.parts.map((p) => p.x)), y: top + i * l.lead, w: Math.max(...n.parts.map((p) => p.x + p.w)) - Math.min(...n.parts.map((p) => p.x)), h: l.max }] : []));
  }
  function refresh() {
    const all = claimed(), list = mine(), wiped = list.filter((i) => i.type === 'erase').map((i) => across(i, i.turn, page.turn));
    for (const s of spots.children) s.hidden = s.keys.some((k) => all.has(k)) || (s.classList.contains('picture') && wiped.some((w) => meets(w, s.box)));
    for (const [n, it] of list.entries()) { const p = parts.get(it.id); if (p) p.el.inert = it.type === 'erase' || holey(it) || list.some((w, k) => k > n && w.type === 'erase' && inked(it).some((b) => meets(across(w, w.turn, it.turn), b))); }
    for (const it of list) parts.get(it.id)?.el.classList.toggle('baked', (it !== chosen || isBack(it)) && baked.get(it.id) === it.v);
  }

  const pct = (el, b, d) => Object.assign(el.style, { left: `${(b.x / d.width) * 100}%`, top: `${(b.y / d.height) * 100}%`, width: `${(b.w / d.width) * 100}%`, height: `${(b.h / d.height) * 100}%` });
  const layers = new Map();
  /** Things stay the way they were put when the visitor turns the page, so each direction has its own layer. */
  function layer(turn) {
    if (!layers.has(turn)) {
      const d = sizeAt(turn), rel = (page.turn - turn + 360) % 360, el = h('div', { className: 'layer' });
      Object.assign(el.style, { width: `${(d.width / about.width) * 100}%`, height: `${(d.height / about.height) * 100}%`, transform: `translate(-50%, -50%) rotate(${rel}deg)` });
      layers.set(turn, el);
      sheet.append(el);
    }
    return layers.get(turn);
  }
  /** Turns a place on the screen into points on the page, in the direction of an item. */
  function at(e, turn = page.turn) {
    const r = sheet.getBoundingClientRect(), d = sizeAt(turn), a = (-((page.turn - turn + 360) % 360) * Math.PI) / 180, u = unit();
    const x = (e.clientX - r.left - r.width / 2) / u, y = (e.clientY - r.top - r.height / 2) / u;
    return [x * Math.cos(a) - y * Math.sin(a) + d.width / 2, x * Math.sin(a) + y * Math.cos(a) + d.height / 2];
  }

  async function show(p) {
    const mineNow = ++ticket;
    choose(null, false);
    page = p;
    sheet.dataset.ready = 'false';
    [...strip.children].forEach((li, i) => li.classList.toggle('now', pages[i] === p));
    where.textContent = `Page ${pages.indexOf(p) + 1} of ${pages.length}`;
    const seen = await look(p);
    if (mineNow !== ticket || off.signal.aborted) return;
    about = seen;
    layers.clear();
    parts.clear();
    baked = new Map();
    canvas = null;
    fit();
    spots.replaceChildren(...[...about.pictures.map((b) => spot(b, 'picture')), ...about.blocks.map((b) => spot(b, 'text'))]);
    sheet.replaceChildren(spots);
    for (const it of mine()) build(it);
    refresh();
    say();
    if (tool === 'layout') frames();
    if (tool === 'divide') plating();
    if (tool !== 'find') renderPanel(); // its answer line stays
    draw();
    strip.children[pages.indexOf(p)]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function fit() {
    const room = desk.clientWidth - 32, tall = Math.max(420, desk.clientHeight - 32) * (about.width / about.height);
    const width = Math.max(240, Math.min(room, Math.max(tall, Math.min(room, 760)))) * zoom;
    sheet.style.width = `${width}px`;
    sheet.style.aspectRatio = `${about.width} / ${about.height}`;
    size.textContent = `${Math.round(zoom * 100)}%`;
  }
  function setZoom(z) { queueMicrotask(() => { if (tool === 'divide' && about) paintParts(); }); zoom = Math.max(0.5, Math.min(4, z)); if (Math.abs(zoom - 1) < 0.05) zoom = 1; if (!about) return; fit(); placeAll(); draw(); }
  const placeAll = () => { for (const it of mine()) place(it); };
  let wide = 0;
  const resized = new ResizeObserver(() => { if (about && tool === 'divide') requestAnimationFrame(float); if (!about || Math.abs(desk.clientWidth - wide) < 2) return; wide = desk.clientWidth; fit(); placeAll(); });
  resized.observe(desk);
  const stopFonts = onFonts(() => { if (about && canvas) { placeAll(); draw(); } });

  // ---------- things on the page ----------
  function spot(b, kind) {
    const el = h('div', { className: `spot ${kind}`, tabIndex: 0, role: 'button', 'aria-label': kind === 'text' ? `Change: ${textOf(b).slice(0, 80)}` : 'Change picture' });
    pct(el, b.box ?? b, about);
    el.keys = kind === 'text' ? keysOf(b) : [`${b.path}|${b.op}`];
    el.box = b.box ?? b;
    el.take = () => { const it = take(b, kind); parts.get(it.id).rich?.select(textOf(it).length); };
    el.addEventListener('pointerdown', (e) => { if (!e.button && tool === 'edit') { e.preventDefault(); e.stopPropagation(); drag(e, take(b, kind), false, true); } });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const it = take(b, kind); parts.get(it.id).rich?.select(0, textOf(it).length); } });
    return el;
  }
  const mark = (it) => JSON.stringify([it.below, it.type, it.runs, it.x, it.y, it.w, it.h, it.align, it.alpha]);
  const untouched = (it) => it.start !== undefined && it.start === mark(it);
  /** The words of the page without the letters that were erased, which only keep their room. */
  function voided(b) {
    const keys = new Set(mine().flatMap((i) => (i.cuts?.length ? keysOf(i) : [])));
    if (!keysOf(b).some((k) => keys.has(k))) return b;
    const was = new Set(about.letters.filter((l) => keys.has(`${l.cut.path}|${l.cut.op}|${l.cut.i}`)));
    const near = [...was], hit = new Set(letterBoxes({ ...b, type: 'text', origin: b }, about.width).filter((l) => near.some((o) => Math.min(o.x + o.w, l.x + l.w) - Math.max(o.x, l.x) > 0.5 * Math.min(l.w, o.w) && Math.abs(o.y + o.h / 2 - l.y - l.h / 2) < 0.5 * l.h)).map((l) => l.i));
    return hit.size ? { ...b, runs: runsOf(charsOf(b.runs).map((c, i) => (hit.has(i) ? { ch: c.ch, s: { ...c.s, void: true } } : c))) } : b;
  }
  const holey = (it) => !!it.holes || (it.type === 'text' && it.runs.some((r) => r.s.void));
  /** Makes something that is already in the PDF into a thing that can be changed. */
  function fromPage(b, kind, p = page) {
    const it = kind === 'text' ? { type: 'text', runs: b.runs, x: b.x, y: b.y, w: b.w, indent: b.indent, gap: b.gap, align: b.align, ...(b.right !== undefined ? { right: b.right } : {}), origin: b }
      : kind === 'drawing' ? { type: 'drawing', x: b.x, y: b.y, w: b.w, h: b.h, origin: { drawing: b, box: { x: b.x, y: b.y, w: b.w, h: b.h } } }
      : { type: 'image', x: b.x, y: b.y, w: b.w, h: b.h, keep: true, origin: { picture: b, box: { x: b.x, y: b.y, w: b.w, h: b.h } } };
    Object.assign(it, { id: ++ids, page: p.id, turn: p.turn });
    if (kind !== 'text' && p === page) for (const w of mine()) if (w.type === 'erase') { const o = across(w, w.turn, p.turn); if (meets(o, it)) pierce(it, { ...o, color: w.color }); }
    it.start = mark(it);
    touch(it);
    return it;
  }
  function take(b, kind) {
    const it = fromPage(b, kind), low = kind === 'picture' && b.top !== null;
    if (low) { it.below = b.top; it.start = mark(it); }
    if (kind === 'text') { it.took = absorb(it); it.start = mark(it); }
    const k = canvas.width / about.width, bits = kind === 'text' ? null : h('canvas', { width: Math.max(1, Math.round(b.w * k)), height: Math.max(1, Math.round(b.h * k)) });
    const g = canvas.getContext('2d'), area = b.box ?? b;
    if (bits) { bits.getContext('2d').drawImage(canvas, b.x * k, b.y * k, b.w * k, b.h * k, 0, 0, bits.width, bits.height); it.origin.url = bits.toDataURL(); }
    const behind = around(area);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = behind; // a quick cover until the page is drawn again without it
    if (!low) g.fillRect(area.x * k, area.y * k, area.w * k, area.h * k);
    items.push(it);
    build(it);
    choose(it);
    if (low && [...about.letters, ...about.pictures, ...(about.drawings ?? [])].some((o) => o !== b && meets(o, b))) clear(it).catch(fail);
    return it;
  }
  /** A picture of the page without the words that are printed on it. */
  async function lone(it, width) {
    const doc = await open(await single(page));
    await applyItems(doc, doc.getPage(0), [{ ...it, ...it.origin.box, alpha: undefined }], null, { only: true });
    const view = await openView(await save(doc)), b = it.origin.box;
    try {
      const all = await drawPage(view, 1, { width, turn: it.turn }), k = all.width / sizeAt(it.turn).width, c = h('canvas', { width: Math.max(1, Math.round(b.w * k)), height: Math.max(1, Math.round(b.h * k)) });
      c.getContext('2d').drawImage(all, b.x * k, b.y * k, b.w * k, b.h * k, 0, 0, c.width, c.height);
      return c;
    } finally { await view.loadingTask.destroy(); }
  }
  async function clear(it) {
    it.origin = { ...it.origin, url: (await lone(it, canvas.width)).toDataURL() };
    const img = parts.get(it.id)?.el.querySelector('img');
    if (img) img.src = it.origin.url;
  }
  /** Marks on some words become part of those words, so that they stay with them. Gives the marks as they were. */
  function absorb(it) {
    const was = [], width = sizeAt(it.turn).width;
    let spots2 = null, chars = null;
    for (const m of mine()) {
      if (m.type !== 'mark' || m.turn !== it.turn) continue;
      const rest = [];
      let hit = false;
      for (const r of m.rects) {
        spots2 ??= letterBoxes(it, width);
        const on = spots2.filter((l) => l.x + l.w / 2 > r.x && l.x + l.w / 2 < r.x + r.w && Math.abs(l.y + l.h / 2 - r.y - r.h / 2) < 0.45 * Math.max(l.h, r.h));
        if (!on.length) { rest.push(r); continue; }
        chars ??= charsOf(it.runs);
        hit = true;
        const { kind, color: value } = m;
        for (const l of on) if (chars[l.i]) chars[l.i] = { ch: chars[l.i].ch, s: { ...chars[l.i].s, [kind]: value } };
        const a = Math.min(...on.map((l) => l.x)), z = Math.max(...on.map((l) => l.x + l.w)), size = on[0].h;
        if (a - r.x > size) rest.push({ ...r, w: a - r.x });
        if (r.x + r.w - z > size) rest.push({ ...r, x: z, w: r.x + r.w - z });
      }
      if (!hit) continue;
      was.push(m);
      drop(m);
      if (!rest.length) { items = items.filter((i) => i !== m); continue; }
      const x = Math.min(...rest.map((r) => r.x)), y = Math.min(...rest.map((r) => r.y)), next = { ...m, rects: rest, x, y, w: Math.max(...rest.map((r) => r.x + r.w)) - x, h: Math.max(...rest.map((r) => r.y + r.h)) - y };
      touch(next);
      items = items.map((i) => (i === m ? next : i));
      build(next);
    }
    if (chars) { it.runs = runsOf(chars); touch(it); }
    return was.length ? was : undefined;
  }
  /** Puts the marks back when the visitor only looked at the words. */
  const unabsorbed = (list) => { const back = list.filter(untouched).flatMap((i) => i.took ?? []), ids2 = new Set(back.map((i) => i.id)); return [...list.filter((i) => !untouched(i) && !ids2.has(i.id)), ...back]; };
  /** The commonest colour around a part of the page. */
  function around(b) {
    if (!canvas) return '#ffffff';
    const k = canvas.width / about.width, x = Math.max(0, Math.floor(b.x * k) - 3), y = Math.max(0, Math.floor(b.y * k) - 3), w = Math.min(canvas.width - x, Math.ceil(b.w * k) + 6), t = Math.min(canvas.height - y, Math.ceil(b.h * k) + 6);
    if (w < 1 || t < 1) return '#ffffff';
    const g = canvas.getContext('2d'), n = new Map();
    for (const [u, v, a, c] of [[x, y, w, 1], [x, y + t - 1, w, 1], [x, y, 1, t], [x + w - 1, y, 1, t]]) {
      const d = g.getImageData(u, v, a, c).data;
      for (let i = 0; i < d.length; i += 4) { const q = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; n.set(q, (n.get(q) ?? 0) + 1); }
    }
    return `#${[...n].sort((a, c) => c[1] - a[1])[0][0].toString(16).padStart(6, '0')}`;
  }

  function build(it) {
    if (it.type === 'gone' || it.type === 'drawing') return;
    const el = h('div', { className: `thing ${it.type}${it.origin ? ' first' : ''}`, tabIndex: it.type === 'text' ? -1 : 0, inert: it.type === 'erase', role: 'group', 'aria-label': NAMES[it.type] }), p = { el };
    parts.set(it.id, p);
    if (it.type === 'slot') el.append(slotFace(it));
    else if (it.type === 'text') {
      p.rich = richBox(it, { onInput() { touch(it); place(it); later(); if (chosen === it) syncText(); }, onRange() { if (chosen === it) syncText(); } });
      p.rich.render();
      el.append(p.rich.box);
    } else if (it.type === 'image') el.append(h('img', { src: it.origin ? it.origin.url ?? '' : it.url, alt: '', draggable: false }));
    else p.art = el.appendChild(h('div', { className: 'art' }));
    const still = it.type === 'mark' || it.type === 'erase';
    if (!still) el.append(h('span', { className: 'handle', title: 'Move', onpointerdown: (e) => drag(e, it) }, pic('move')));
    if (!still) el.append(h('span', { className: 'grip', title: it.type === 'text' ? 'Change the width' : 'Change the size', onpointerdown: (e) => drag(e, it, true) }));
    el.addEventListener('pointerdown', (e) => {
      if (e.button || tool !== 'edit' || e.target.closest('.handle, .grip')) return;
      e.stopPropagation();
      if (it.type === 'text' && chosen === it) return; // choosing words with the mouse
      e.preventDefault();
      drag(e, it);
    });
    layer(it.turn).append(el);
    place(it);
  }
  function place(it) {
    const p = parts.get(it.id);
    if (!p) return;
    const d = sizeAt(it.turn), b = boxOf(it, d.width);
    pct(p.el, b, d);
    p.el.classList.toggle('sample', it.type === 'text' && isEmpty(it));
    if (it.type === 'slot') p.el.classList.toggle('tight', Math.min(b.w, b.h * 1.8) * unit() < 90);
    p.el.classList.toggle('back', isBack(it));
    p.el.classList.toggle('fixed', !!it.cell && (it.type === 'slot' || it.type === 'shape')); // stays where its part is
    p.el.classList.toggle('edge', b.x * unit() < 28); // no room for the handle on the left
    if (it.type === 'text') p.rich.place(unit(), layout(it, d.width), d.width - it.x - 2);
    if (it.alpha !== undefined) p.el.style.opacity = it.alpha;
    if (p.art) {
      const view = `<svg viewBox="${b.x} ${b.y} ${Math.max(b.w, 0.1)} ${Math.max(b.h, 0.1)}" preserveAspectRatio="none">`;
      const line = (more) => `<path d="${svgPath(outline(it))}" stroke="${it.color}" stroke-width="${it.width}" stroke-linecap="${it.shape === 'rect' ? 'butt' : 'round'}" stroke-linejoin="${it.shape === 'rect' ? 'miter' : 'round'}" fill="${more}"/>`;
      p.art.innerHTML = it.type === 'erase' ? `<div style="background:${it.color}"></div>` : it.type === 'link' ? '' : it.type === 'mark'
        ? `${view}${it.rects.map((r) => { const l = markLine(it.kind, r); return it.kind === 'light' ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${it.color}"/>` : `<path d="M${r.x} ${l.y}h${r.w}" stroke="${it.color}" stroke-width="${l.w}"/>`; }).join('')}</svg>`
        : view + line((it.shape === 'rect' || it.shape === 'ellipse') && it.fill ? it.fill : 'none') + '</svg>';
      p.el.classList.toggle('light', it.type === 'mark' && it.kind === 'light');
    }
  }
  function clamp(it) {
    const d = sizeAt(it.turn), b = boxOf(it, d.width);
    if (it.type !== 'text') { it.w = Math.min(it.w, d.width); it.h = Math.min(it.h, d.height); }
    it.x += Math.max(0, -b.x) - Math.max(0, Math.min(b.x, b.x + b.w - d.width));
    it.y += Math.max(0, -b.y) - Math.max(0, Math.min(b.y, b.y + b.h - d.height));
  }

  function drag(e, it, resize = false, taken = false) {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    // What is chosen lies in front. A second click takes what is really on top there.
    const ups = mine(), under = document.elementsFromPoint(e.clientX, e.clientY).map((o) => o.closest?.('.thing')).map((o) => o && ups.find((i) => parts.get(i.id)?.el === o)).find((i) => i && i !== it && ups.indexOf(i) > ups.indexOf(it));
    const was = chosen === it && !taken, from = at(e, it.turn), old = { x: it.x, y: it.y, w: it.type === 'text' ? boxOf(it, sizeAt(it.turn).width).w : it.w, h: it.h }, sx = e.clientX, sy = e.clientY;
    choose(it);
    let moved = false, goal = false;
    follow((m) => {
      if (!moved && Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
      if (it.type === 'mark' || (it.cell && it.type === 'slot')) return;
      if (it.cell) letGo(it);
      delete it.host;
      if (!moved && it.below !== undefined) { lifted = it; parts.get(it.id).el.classList.add('lifted'); draw(); }
      moved = true;
      const [x, y] = at(m, it.turn), dx = x - from[0], dy = y - from[1], d = sizeAt(it.turn);
      if (resize && it.type === 'text') it.w = Math.max(20, Math.min(old.w + dx, d.width - it.x));
      else if (resize) {
        it.w = Math.max(6, Math.min(old.w + dx, d.width - it.x));
        it.h = it.keep && !m.shiftKey ? (it.w * old.h) / old.w : Math.max(old.h < 2 ? old.h : 2, Math.min(old.h + dy, d.height - it.y));
      } else { it.x = old.x + dx; it.y = old.y + dy; clamp(it); }
      if (snapping(it, m)) { if (resize) { if (it.type !== 'text') catchCorner(it); } else catchAll(it, [x, y]); goal = resize ? null : [x, y]; showGoal(it, goal, resize); } else { goal = false; hideAim(); }
      touch(it);
      place(it);
      if (isBack(it)) refresh();
    }, () => {
      hideAim();
      if (lifted === it) { lifted = null; parts.get(it.id)?.el.classList.remove('lifted'); }
      if (moved) {
        if (page.grid) {
          follow2(grid());
          if (goal !== false && !(goal && moveIn(it, goal))) join(it, goal, { shift: !resize });
          choose(it);
          parts.get(it.id).el.parentNode.append(parts.get(it.id).el);
        }
        commit();
        if (isBack(it) || it.cell) draw();
        if (page.grid) renderPanel();
      }
      else if (was && !resize && under) { choose(under); if (under.type === 'slot' && under.takes !== 'picture' && under.takes !== 'any') write(under); }
      else if (was && !resize && (it.type === 'mark' || it.type === 'link') && document.elementsFromPoint(sx, sy).some((o) => o.take)) document.elementsFromPoint(sx, sy).find((o) => o.take).take(); // the words under a mark or a link
      else if (it.type === 'slot' && !resize && (it.takes === 'text' || it.takes === 'heading')) write(it);
      else if (it.type === 'text' && !resize && !was && isEmpty(it)) parts.get(it.id).rich.select(0, textOf(it).length); // typing replaces the example
      else if (it.type === 'text' && !resize && !was) {
        const { rich } = parts.get(it.id), c = document.caretPositionFromPoint?.(sx, sy), r = c ? null : document.caretRangeFromPoint?.(sx, sy);
        const node = c?.offsetNode ?? r?.startContainer, n = c?.offset ?? r?.startOffset;
        rich.select(textOf(it).length);
        if (node && rich.box.contains(node)) getSelection().collapse(node, n);
      } else if (it.type !== 'text') parts.get(it.id)?.el.focus({ preventScroll: true });
    });
  }
  function follow(move, end) {
    const stop = new AbortController(), o = { signal: stop.signal };
    const done = (e) => { stop.abort(); end(e); };
    addEventListener('pointermove', move, o);
    addEventListener('pointerup', done, o);
    addEventListener('pointercancel', done, o);
  }

  function choose(it, redraw = true) {
    if (chosen === it) return;
    const before = chosen;
    chosen = null;
    if (before) {
      const p = parts.get(before.id);
      p?.el.classList.remove('chosen');
      p?.rich?.editable(false);
      if (document.activeElement && p?.el.contains(document.activeElement)) document.activeElement.blur();
      if (before.cell && before.type === 'text' && textOf(before).trim()) { const f = cells.find(grid(), before.cell); if (f) seat(before, cells.measure(f.section).boxes.find((b) => b.node === f.node)); }
      if (before.type === 'text' && before.slot && !textOf(before).trim()) emptied(before);
      else if (untouched(before)) { for (const m of before.took ?? []) { discard(m); drop(m); items = items.filter((i) => i.id !== m.id); items.push(m); build(m); } discard(before); }
      else if ((before.type === 'text' && !before.origin && !textOf(before).trim())) discard(before);
      else if (before.type === 'text' && !textOf(before).trim()) { before.type = 'gone'; touch(before); drop(before); }
      stack();
      commit();
    }
    chosen = it;
    if (it) {
      const p = parts.get(it.id);
      p.el.classList.add('chosen');
      if (!isBack(it) && it.type !== 'slot') p.el.parentNode.append(p.el);
      p.rich?.editable(true);
    }
    refresh();
    renderPanel();
    if (redraw && (before || it)) draw();
  }
  const drop = (it) => { parts.get(it.id)?.el.remove(); parts.delete(it.id); };
  function discard(it) { items = items.filter((i) => i !== it); drop(it); }
  function remove(it) {
    if (it.cell && it.type === 'slot') { chosen = null; divide((l) => { cells.remove(l, it.cell); }); return; }
    if (chosen === it) { chosen = null; parts.get(it.id)?.el.classList.remove('chosen'); }
    drop(it);
    if (it.origin) { it.type = 'gone'; touch(it); } else if (it.slot) emptied(it); else items = items.filter((i) => i !== it);
    commit();
    refresh();
    renderPanel();
    draw();
  }
  function add(it, stay = false) {
    Object.assign(it, { id: ++ids, page: page.id, turn: page.turn });
    touch(it);
    items.push(it);
    if (it.type !== 'mark') clamp(it);
    build(it);
    if (snapping(it)) join(it, null, { shift: it.type !== 'ink' });
    if (stay) draw(); else { use('edit'); choose(it); }
    if (it.type !== 'text' || textOf(it)) commit();
    return it;
  }
  /** Marks words. Words that can be typed in take the mark along. */
  function markWords(t) {
    Object.assign(t, { id: ++ids, page: page.id, turn: page.turn });
    touch(t);
    items.push(t);
    for (const it of mine()) if (it.type === 'text' && it.turn === page.turn && !isEmpty(it)) { const v = it.v; absorb(it); if (it.v !== v) { parts.get(it.id)?.rich.render(); place(it); } }
    if (items.includes(t)) build(t);
    commit();
    draw();
  }
  /** Erases a part of the page. What lies wholly in it is taken out, and the rest of it is covered. */
  function wipe(it) {
    const all = claimed();
    for (const b of about.pictures) if (holds(it, b.box ?? b) && !all.has(`${b.path}|${b.op}`)) items.push(Object.assign(fromPage(b, 'picture'), { type: 'gone' }));
    for (const o of mine()) {
      if (['gone', 'erase', 'slot'].includes(o.type)) continue;
      const shown = inked(o), w = across(it, page.turn, o.turn);
      if (!shown.some((b) => meets(w, b) || holds(w, b))) continue;
      if (!shown.every((b) => holds(w, b))) { // the part of it that is erased is gone for good, wherever the rest goes
        if (o.type === 'text') {
          const hit = new Set(letterBoxes(o, sizeAt(o.turn).width).filter((l) => l.x + l.w / 2 > w.x && l.x + l.w / 2 < w.x + w.w && l.y + l.h * 0.55 > w.y && l.y + l.h * 0.55 < w.y + w.h).map((l) => l.i));
          if (hit.size) { o.runs = runsOf(charsOf(o.runs).map((c, i) => (hit.has(i) ? { ch: c.ch, s: { ...c.s, void: true } } : c))); parts.get(o.id)?.rich.render(); }
        } else if (o.type !== 'link') pierce(o, { ...w, color: it.color });
        touch(o);
        continue;
      }
      drop(o);
      if (o.origin) { o.type = 'gone'; touch(o); } else if (o.slot) emptied(o); else items = items.filter((i) => i !== o);
    }
    add(it, true);
    refresh();
    renderPanel();
  }
  const fontless = (s) => { const { font, ink, stretch, slant, heavy, link, ...rest } = s; return rest; };
  const copyOf = (it) => {
    const next = { ...it };
    for (const k of ['start', 'took', 'below', 'cuts', 'host', ...(it.cell ? ['cell', 'slot'] : [])]) delete next[k];
    if (it.type === 'text') { next.runs = it.runs.map((r) => ({ t: r.t, s: fontless(r.s) })); delete next.origin; }
    return next;
  };
  let clip = null;
  async function duplicate(it) {
    if (it.type === 'mark') return;
    const next = copyOf(it);
    if (it.origin && it.type === 'image') {
      // A second copy of a picture from the page, taken at good sharpness.
      const c = await lone(it, sizeAt(it.turn).width * 3);
      const blob = await toBlob(c, 'image/png');
      Object.assign(next, { bytes: await bytesOf(blob), kind: 'png', url: URL.createObjectURL(blob) });
      delete next.origin;
    }
    next.x += 14;
    next.y += 14;
    add(next);
  }

  // ---------- layouts from Create PDF ----------
  /** Puts things on the screen in the order they have in the PDF. */
  function stack() {
    // Empty boxes keep their places in the row, the smaller ones above the bigger ones.
    const row = mine(), free = row.filter((i) => i.type === 'slot' && !i.cell).sort((a, b) => b.w * b.h - a.w * a.h);
    for (const one of row) { const it = one.type === 'slot' && !one.cell ? free.shift() : one; const el = parts.get(it.id)?.el; el?.parentNode.append(el); } }
  function reorder(it, front) {
    const rest = items.filter((i) => i !== it);
    items = front ? [...rest, it] : [it, ...rest];
    if (it.origin?.picture) { if (!front && it.origin.picture.top !== null) it.below = it.origin.picture.top; else delete it.below; }
    touch(it);
    choose(null);
    stack();
    commit();
    draw();
  }
  const order = (it) => h('div', { className: 'pair2' }, h('button', { type: 'button', onclick: () => reorder(it, false) }, 'To the back'), h('button', { type: 'button', onclick: () => reorder(it, true) }, 'To the front'));
  function slotFace(it) {
    const ask = (name, icon, run) => h('button', { type: 'button', title: name, 'aria-label': name, onpointerdown: (e) => { if (tool === 'edit') e.stopPropagation(); }, onclick: run }, pic(icon), h('span', {}, name));
    return h('div', { className: 'face' }, it.takes === 'text' || it.takes === 'heading' ? h('span', {}, it.takes === 'heading' ? 'Click to write a heading' : 'Click to write') : [
      it.takes === 'any' && ask('Write', 'text', () => write(it)), ask('Add picture', 'picture', () => { replacing = it; imagePicker.click(); })]);
  }
  /** Puts something else in the place of a box, at the same height in the pile. */
  function swap(old, next) {
    Object.assign(next, { id: ++ids, page: old.page, turn: old.turn, ...(old.cell ? { cell: old.cell } : {}), ...(old.host ? { host: old.host } : {}) });
    touch(next);
    if (chosen === old) { chosen = null; parts.get(old.id)?.el.classList.remove('chosen'); }
    items = items.map((i) => (i === old ? next : i));
    drop(old);
    if (next.page === page.id) build(next);
    return next;
  }
  const slotOf = (it) => ({ x: it.x, y: it.y, w: it.w, h: it.h, takes: it.takes });
  /** The colour, or black or white when it could not be read on what lies behind the box. */
  const light = (c) => [0.2126, 0.7152, 0.0722].reduce((t, k, n) => { const v = parseInt(c.slice(1 + n * 2, 3 + n * 2), 16) / 255; return t + k * (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  function readable(color, it) {
    const b = boxOf(it, sizeAt(it.turn).width), x = b.x + b.w / 2, y = b.y + b.h / 2, under = mine().findLast((i) => i !== it && i.turn === it.turn && (isBack(i) || i.type === 'image') && x > i.x && x < i.x + i.w && y > i.y && y < i.y + i.h);
    if (under?.type === 'image' || !/^#[0-9a-f]{6}$/i.test(color ?? '')) return color;
    const ground = under ? light(under.fill) : 1;
    return color !== '#000000' && contrast(light(color), ground) >= 3 ? color : contrast(1, ground) >= 4.5 ? '#ffffff' : '#000000';
  }
  function write(it, first = '') {
    const heading = it.takes === 'heading', size2 = heading ? Math.max(9, Math.min(28, it.h * 0.55)) : 12, pad = Math.min(4, it.w * 0.05);
    const next = swap(it, { type: 'text', runs: [{ t: first, s: { ...pen, color: readable('#000000', it), bold: heading, italic: false, size: Math.round(size2) } }], x: it.x + pad, y: it.y + pad + Math.round(size2) * 0.95, w: it.w - 2 * pad, indent: 0, gap: heading ? 1.15 : 1.35, align: 'left', slot: slotOf(it) });
    if (next.cell) { const f = cells.find(grid(), next.cell); if (f) seat(next, cells.measure(f.section).boxes.find((b) => b.node === f.node)); }
    stack();
    choose(next);
    parts.get(next.id).rich.select(first.length);
    return next;
  }
  /** What was in a box is gone, so the empty box comes back. */
  function emptied(it) { swap(it, { type: 'slot', ...it.slot }); stack(); }
  /** Puts a picture in a box: the whole picture, or cut so that it fills the box. */
  async function fitted(whole, box, fill) {
    const { w, h: t } = box, have = whole.width / whole.height, want = w / t;
    if (!fill || Math.abs(have / want - 1) < 0.01) { const k = fill ? null : Math.min(w / whole.width, t / whole.height); return { bytes: whole.bytes, kind: whole.kind, url: whole.url, ...(k ? { x: box.x + (w - whole.width * k) / 2, y: box.y + (t - whole.height * k) / 2, w: whole.width * k, h: whole.height * k } : { x: box.x, y: box.y, w, h: t, ratio: want }) }; }
    const img = new Image();
    img.src = whole.url;
    await img.decode();
    const cw = have > want ? whole.height * want : whole.width, ch = have > want ? whole.height : whole.width / want, k = Math.min(1, 5000 / Math.max(cw, ch)), c = h('canvas', { width: Math.max(1, Math.round(cw * k)), height: Math.max(1, Math.round(ch * k)) });
    c.getContext('2d').drawImage(img, (whole.width - cw) / 2, (whole.height - ch) / 2, cw, ch, 0, 0, c.width, c.height);
    const blob = await toBlob(c, whole.kind === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
    return { bytes: await bytesOf(blob), kind: whole.kind, url: URL.createObjectURL(blob), x: box.x, y: box.y, w, h: t, ratio: want };
  }
  async function fillSlot(it, p) {
    const whole = { bytes: p.bytes, kind: p.type, url: p.img.src, width: p.img.naturalWidth, height: p.img.naturalHeight }, box = it.slot ?? slotOf(it), fill = it.fills ?? (it.takes !== 'any' || !!it.cell), made2 = await fitted(whole, box, fill);
    if (!items.includes(it)) return;
    const next = swap(it, { type: 'image', keep: true, whole, slot: box, fills: fill, ...made2 });
    stack();
    if (tool === 'divide') { commit(); paintParts(); renderPanel(); draw(); return; }
    choose(next);
    commit();
    draw();
  }
  const fitting = (it) => choice([[true, 'Fill the box'], [false, 'Whole picture']], it.fills, safely(async (fills) => {
    const box = it.fills ? { ...it.slot, x: it.x, y: it.y, w: it.w, h: it.h } : { ...it.slot, x: it.x + it.w / 2 - it.slot.w / 2, y: it.y + it.h / 2 - it.slot.h / 2 };
    const next = await fitted(it.whole, box, fills);
    if (!items.includes(it)) return;
    change(it, { ...next, fills, slot: box });
    const img = parts.get(it.id)?.el.querySelector('img');
    if (img) img.src = it.url;
    commit();
  }));
  const addLayout = safely(async () => {
    const plan = await state.askLayout();
    if (!plan) return;
    const doc = await PDFDocument.create();
    for (const q of plan.pages) doc.addPage([q.width, q.height]);
    const bytes = await save(doc), src = sources.push({ bytes, view: await openView(bytes), blank: true }) - 1, list = plan.pages.map((q, index) => ({ id: ++ids, src, index, turn: 0 }));
    choose(null, false);
    furnish(list, plan);
    insert(list, page);
  });
  /** The pages as a layout that can be saved. words: keep what was written, or leave empty boxes in its place. */
  async function layoutNow(name, words) {
    choose(null);
    const out = [], plainKeys = ['family', 'bold', 'italic', 'size', 'color', 'under', 'strike'];
    for (const p of pages) {
      if (!sources[p.src].blank) throw new UserError('Pages that come from another PDF cannot be part of a layout. Delete them first, or save this as a PDF.');
      const { width, height } = await look({ ...p, turn: 0 }), list = [];
      for (const it of items.filter((i) => i.page === p.id && !i.origin && i.type !== 'gone' && i.type !== 'drawing')) {
        const { id, page: on, v, url, start, cuts, origin, whole, ...rest } = it;
        if (it.type === 'text') rest.runs = it.runs.map((r) => ({ t: r.t, s: Object.fromEntries(plainKeys.filter((k) => r.s[k] !== undefined).map((k) => [k, r.s[k]])) }));
        if (it.type === 'image' && it.cell && whole) { const { url: gone, ...bare } = whole; rest.whole = bare; } else if (it.type === 'image') { delete rest.fills; if (whole) delete rest.slot; }
        if (words || !['text', 'image'].includes(it.type) || isEmpty(it)) { list.push(rest); continue; }
        const d = it.turn % 180 ? { width: height } : { width }, b = boxOf(it, d.width), size2 = it.type === 'text' && it.runs[0].s.size;
        list.push({ type: 'slot', ...(it.cell ? { cell: it.cell } : {}), turn: it.turn, takes: it.type === 'image' ? 'picture' : size2 >= 18 ? 'heading' : 'text', ...(it.slot ? { x: it.slot.x, y: it.slot.y, w: it.slot.w, h: it.slot.h } : { x: b.x, y: b.y, w: Math.max(20, b.w), h: Math.max(10, b.h) }) });
      }
      out.push({ width, height, turn: p.turn, items: list, ...(p.grid ? { grid: { turn: p.grid.turn, list: p.grid.list } } : {}) });
    }
    return { v: 1, name, pages: out };
  }

  // ---------- undo ----------
  const clone = (it) => ({ ...it });
  const picture = () => ({ pages: pages.map((p) => ({ ...p })), items: unabsorbed(items).map(clone) });
  const nameOf = (s) => `${s.pages.map((p) => `${p.id}.${p.turn}.${p.plan?.v ?? 0}.${p.grid?.v ?? 0}`)}/${s.items.map((i) => `${i.id}.${i.v}`)}`;
  let past = [picture()], here = 0, timer = 0;
  function commit() {
    clearTimeout(timer);
    timer = 0;
    if (about) for (const it of mine()) if (it.host && it.host.v !== it.v) remember(it);
    const now = picture();
    if (nameOf(now) !== nameOf(past[here])) { past = [...past.slice(Math.max(0, here - 150), here + 1), now]; here = past.length - 1; }
    undoB.disabled = here === 0;
    redoB.disabled = here === past.length - 1;
    state.changed();
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(commit, 500); state.stale(); };
  function step(by) {
    choose(null, false);
    commit();
    if (!past[here + by]) return;
    const before = past[here], s = past[here += by], on = (q, id) => q.items.filter((i) => i.page === id).map((i) => `${i.id}.${i.v}`).join();
    pages = s.pages.map((p) => ({ ...p }));
    items = s.items.map(clone);
    commit();
    drawStrip();
    // Go to where something changed, so the visitor sees what was undone.
    const now = pages.find((p) => p.id === page.id), other = pages.find((p) => on(before, p.id) !== on(s, p.id));
    show(now && (!other || on(before, now.id) !== on(s, now.id)) ? now : other ?? pages[0]).catch(fail);
  }

  // ---------- pages ----------
  const thumbs = new Map();
  let queue = Promise.resolve();
  const thumbKey = (p) => `${p.id}:${p.turn}`;
  function thumb(p, big) {
    widths.set(p.id, about.width);
    const k = 150 / Math.max(big.width, big.height), c = h('canvas', { width: Math.max(1, Math.round(big.width * k * 1.5)), height: Math.max(1, Math.round(big.height * k * 1.5)) }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(big, 0, 0, c.width, c.height);
    hollow(p, c);
    thumbs.set(thumbKey(p), c);
    strip.children[pages.indexOf(p)]?.querySelector('.thumb').replaceChildren(c);
  }
  /** Marks the empty boxes and example words on the small picture of a page. */
  function hollow(p, c) {
    for (const it of items) {
      if (it.page !== p.id || it.turn !== p.turn || !isEmpty(it)) continue;
      const s = it.pageWidth ?? widths.get(p.id), g = c.getContext('2d');
      if (!s) return;
      const k = c.width / s, b = boxOf(it, s);
      g.fillStyle = '#174f8a2e';
      if (it.type === 'slot') { g.fillRect(b.x * k, b.y * k, b.w * k, b.h * k); continue; }
      const l = layout(it, s);
      for (const n of l.lines) g.fillRect((it.x + n.x) * k, (it.y + n.y - l.max * 0.6) * k, n.w * k, Math.max(1, l.max * 0.55 * k));
    }
  }
  const widths = new Map();
  const seen = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      const { page: p } = e.target.parentNode;
      queue = queue.then(async () => { if (!off.signal.aborted && e.target.isConnected && !thumbs.has(thumbKey(p))) { const c = await made(p, items.filter((i) => i.page === p.id), 160); if (!thumbs.has(thumbKey(p))) { widths.set(p.id, (await look(p)).width); hollow(p, c); thumbs.set(thumbKey(p), c); e.target.replaceChildren(c); } } }).catch(() => {});
    }
  }, { rootMargin: '300px' });
  function drawStrip() {
    strip.replaceChildren(...pages.map((p, i) => {
      const box = h('button', { type: 'button', className: 'thumb', 'aria-label': `Go to page ${i + 1}`, onclick: () => { if (page !== p) show(p).catch(fail); } });
      const li = h('li', { className: `item${p === page ? ' now' : ''}` }, box, h('p', { className: 'name' }, String(i + 1)), h('div', { className: 'acts' },
        small('up', 'Move page earlier', () => movePage(p, -1)), small('down', 'Move page later', () => movePage(p, 1)), small('turn', 'Turn page', () => turnPage(p)), small('copy', 'Copy page', () => copyPage(p)), small('bin', 'Delete page', () => deletePage(p))));
      li.page = p;
      const c = thumbs.get(thumbKey(p));
      if (c) box.append(c); else seen.observe(box);
      return li;
    }));
    where.textContent = `Page ${pages.indexOf(page) + 1} of ${pages.length}`;
  }
  sortable(strip, () => { pages = [...strip.children].map((li) => li.page); commit(); drawStrip(); });
  function movePage(p, by) { const i = pages.indexOf(p), j = i + by; if (j < 0 || j >= pages.length) return; [pages[i], pages[j]] = [pages[j], pages[i]]; commit(); drawStrip(); strip.children[j].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function turnPage(p) { choose(null, false); p.turn = (p.turn + 90) % 360; commit(); drawStrip(); show(p).catch(fail); }
  function insert(list, after) { choose(null, false); pages.splice(pages.indexOf(after) + 1, 0, ...list); commit(); drawStrip(); show(list[0]).catch(fail); }
  function copyPage(p) {
    choose(null, false);
    const next = { ...p, id: ++ids };
    items.push(...items.filter((i) => i.page === p.id).map((i) => ({ ...i, id: ++ids, page: next.id })));
    insert([next], p);
  }
  function deletePage(p) {
    if (pages.length === 1) { state.fail('Keep at least one page.'); return; }
    choose(null, false);
    const i = pages.indexOf(p);
    pages = pages.filter((q) => q !== p);
    items = items.filter((it) => it.page !== p.id);
    commit();
    drawStrip();
    if (p === page) show(pages[Math.min(i, pages.length - 1)]).catch(fail);
  }
  const addBlank = safely(async () => {
    const doc = await PDFDocument.create();
    doc.addPage([about.width, about.height]);
    const bytes = await save(doc);
    insert([{ id: ++ids, src: sources.push({ bytes, view: await openView(bytes), blank: true }) - 1, index: 0, turn: 0 }], page);
  });
  listen(pdfPicker, 'change', safely(async () => {
    const [file] = pdfPicker.files;
    pdfPicker.value = '';
    if (!file) return;
    const doc = await loadPdf(file, { edit: true }), src = sources.push({ bytes: doc.bytes, view: doc.view }) - 1, list = Array.from({ length: doc.count }, (_, index) => ({ id: ++ids, src, index, turn: 0 }));
    const found = await takenBack(src);
    if (found) { choose(null, false); giveBack(list, found); }
    insert(list, page);
  }));

  // ---------- tools ----------
  function say() {
    hint.textContent = about?.closed && tool === 'edit' ? 'The words on this page cannot be changed, but you can add to it.' : about?.scan && tool === 'edit' ? 'This page is a scan. Use Erase to remove words and Add text to write new ones.' : about?.sideways && tool === 'edit' ? 'These words are sideways. Turn the page to change them.' : TOOLS.find(([k]) => k === tool)[2];
  }
  function use(k) {
    if (k === 'picture') { replacing = null; imagePicker.click(); return; }
    const was = tool;
    tool = k;
    if (k !== 'edit') choose(null);
    frames();
    plating();
    if (about && (was === 'divide') !== (k === 'divide') && mine().some((i) => i.cell)) { refresh(); draw(); }
    for (const [name, b] of Object.entries(buttons)) b.setAttribute('aria-pressed', name === k);
    sheet.dataset.tool = k;
    say();
    renderPanel();
  }
  let replacing = null;
  async function placeImage(file) {
    const p = await loadImage(file), d = { width: about.width, height: about.height }, ratio = p.img.naturalHeight / p.img.naturalWidth;
    const look2 = { type: 'image', bytes: p.bytes, kind: p.type, url: p.img.src, keep: true };
    const old = replacing;
    replacing = null;
    if (old && items.includes(old) && (old.type === 'slot' || (old.whole && old.slot))) { await fillSlot(old, p); return; }
    if (old && items.includes(old)) {
      const { x, y, w, below } = old, box = { x, y, w, h: w * ratio };
      remove(old);
      add({ ...look2, ...box, ...(below !== undefined ? { below, cuts: [] } : {}) }); // under the words, as the old one was
      return;
    }
    const free = snapOn && !old && part && inside(part);
    if (free?.type === 'slot' && free.takes !== 'heading' && free.takes !== 'text') { use('edit'); await fillSlot(free, p); return; }
    const w = Math.min(d.width * 0.5, (d.height * 0.5) / ratio, p.img.naturalWidth * 0.75);
    add({ ...look2, x: (d.width - w) / 2, y: (d.height - w * ratio) / 2, w, h: w * ratio });
  }
  listen(imagePicker, 'change', safely(async () => { const [file] = imagePicker.files; imagePicker.value = ''; if (file) await placeImage(file); }));

  function newText(x, y, runs = [{ t: '', s: { ...pen } }]) {
    const it = add({ type: 'text', runs, x, y, w: null, indent: 0, gap: 1.2, align: 'left', auto: true });
    parts.get(it.id).rich.select(textOf(it).length);
    return it;
  }

  /** Rows of letters, for marking words the way a marker pen would. */
  let rowsNow = null;
  function rows() {
    if (rowsNow) return rowsNow;
    const out = [], all = claimed(), width = about.width;
    const now = [...about.letters.filter((l) => !all.has(`${l.cut.path}|${l.cut.op}|${l.cut.i}`)), ...mine().filter((i) => i.type === 'text' && i.turn === page.turn && !isEmpty(i)).flatMap((i) => { const c = charsOf(i.runs); return letterBoxes(i, width).filter((l) => !c[l.i]?.s.void); })];
    for (const l of now.sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
      const mid = l.y + l.h / 2, r = out.findLast((q) => Math.abs(q.mid - mid) < 0.3 * Math.min(q.h, l.h));
      if (r) { r.letters.push(l); r.y = Math.min(r.y, l.y); r.h = Math.max(r.h, l.y + l.h - r.y); } else out.push({ mid, y: l.y, h: l.h, letters: [l] });
    }
    rowsNow = out.flatMap((r) => {
      const parts2 = [];
      for (const l of r.letters.sort((a, b) => a.x - b.x)) { const p = parts2.at(-1); if (p && l.x - p.r < r.h * 1.3) { p.letters.push(l); p.r = Math.max(p.r, l.x + l.w); } else parts2.push({ y: r.y, h: r.h, x: l.x, r: l.x + l.w, letters: [l] }); }
      return parts2;
    });
    return rowsNow;
  }
  function marked(p, q) {
    const near = ([x, y]) => { let best = null, far = 1e9; for (const r of rows()) { const dx = Math.max(r.x - x, 0, x - r.r), dy = Math.max(r.y - y, 0, y - r.y - r.h), d = Math.hypot(dx, dy * 2); if (d < far && d < r.h * 1.5) { far = d; best = r; } } return best; };
    const snap = (r, from, to) => { const ls = r.letters.filter((l) => l.x + l.w * 0.5 > from && l.x + l.w * 0.5 < to); if (!ls.length) return null; const x = Math.min(...ls.map((l) => l.x)); return { x, y: r.y, w: Math.max(...ls.map((l) => l.x + l.w)) - x, h: r.h }; };
    let a = near(p), b = near(q);
    if (!a) return null;
    b ??= a;
    if (a === b || Math.abs(a.y - b.y) < a.h * 0.5) return [...new Set([a, b])].map((r) => snap(r, Math.min(p[0], q[0]), Math.max(p[0], q[0]))).filter(Boolean);
    if (a.y > b.y) { [a, b] = [b, a]; [p, q] = [q, p]; }
    const mid = rows().filter((r) => r !== a && r !== b && r.y > a.y + a.h * 0.5 && r.y < b.y - b.h * 0.5 && r.x < Math.max(a.r, b.r) && r.r > Math.min(a.x, b.x));
    return [snap(a, p[0], 1e9), ...mid.map((r) => snap(r, -1e9, 1e9)), snap(b, -1e9, q[0])].filter(Boolean);
  }

  listen(sheet, 'pointerdown', (e) => {
    if (!about || !canvas || e.button) return;
    if (tool === 'text') { e.preventDefault(); const [x, y] = at(e), f = snapOn && !e.shiftKey && cells.partAt(grid(), [x, y]), it = f && !taken(f.node.id) && inside(f.node.id); if (it?.type === 'slot') { use('edit'); write(it); } else newText(x, y + pen.size * 0.3); return; }
    if (!DRAGGED.has(tool)) { if (e.target === sheet || e.target === canvas || e.target.closest('.spots, .layer') === e.target) choose(null); return; }
    e.preventDefault();
    rowsNow = null;
    const kind = tool, hold = ([x, y]) => [Math.max(0, Math.min(about.width, x)), Math.max(0, Math.min(about.height, y))];
    const catching = snapOn && !e.shiftKey && grid().length > 0 && (kind === 'shape' || kind === 'link');
    const start = catching ? catchPoint(hold(at(e))) : hold(at(e)), points = [start], ghost = h('div', { className: 'ghosts' });
    sheet.append(ghost);
    const boxed = () => { const p = points.at(-1); return { x: Math.min(start[0], p[0]), y: Math.min(start[1], p[1]), w: Math.abs(p[0] - start[0]), h: Math.abs(p[1] - start[1]) }; };
    const thing = () => {
      if (kind === 'draw') {
        const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(Math.max(...xs) - x, 0.1), t = Math.max(Math.max(...ys) - y, 0.1);
        return { type: 'ink', x, y, w, h: t, points: points.map((p) => [(p[0] - x) / w, (p[1] - y) / t]), color: brush.color, width: brush.width };
      }
      if (kind === 'shape') { const p = points.at(-1), line = brush.shape === 'line' || brush.shape === 'arrow'; return { type: 'shape', shape: brush.shape, ...boxed(), ...(line ? { flipX: p[0] < start[0], flipY: p[1] < start[1] } : {}), color: brush.color, width: brush.width, fill: brush.fill ? brush.fillColor : null }; }
      if (kind === 'mark') {
        const rects = marked(start, points.at(-1)) ?? (brush.mark === 'light' ? [boxed()] : []);
        if (!rects.length) return null;
        const x = Math.min(...rects.map((r) => r.x)), y = Math.min(...rects.map((r) => r.y));
        return { type: 'mark', kind: brush.mark, rects, color: brush.mark === 'light' ? brush.markColor : brush.color, x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
      }
      return null;
    };
    follow((m) => {
      for (const c of (kind === 'draw' && m.getCoalescedEvents?.().length ? m.getCoalescedEvents() : [m])) { const p = catching && !m.shiftKey ? catchPoint(hold(at(c))) : hold(at(c)); if (kind !== 'draw' || Math.hypot(p[0] - points.at(-1)[0], p[1] - points.at(-1)[1]) > 0.8) points.push(p); }
      if (catching) showGoal({ type: kind, ...boxed(), shape: brush.shape }, null, true);
      if (kind === 'erase' || kind === 'link') { const el = h('div', { className: 'ghost' }); pct(el, boxed(), about); ghost.replaceChildren(el); return; }
      const t = thing();
      ghost.innerHTML = !t ? '' : `<svg viewBox="0 0 ${about.width} ${about.height}">${t.type === 'mark' ? t.rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${t.color}" opacity=".5"/>`).join('') : `<path d="${svgPath(outline(t))}" stroke="${t.color}" stroke-width="${t.width}" stroke-linecap="round" stroke-linejoin="round" fill="${t.fill || 'none'}"/>`}</svg>`;
    }, () => {
      ghost.remove();
      hideAim();
      let b = boxed();
      const under = catching && b.w < 4 && b.h < 4 ? cells.partAt(grid(), at(e)) : null; // a click puts it in the whole part
      if (kind === 'draw') { if (points.length > 1) add(thing(), true); return; }
      if (kind === 'mark') { const t = points.length > 1 && (b.w > 2 || b.h > 2) ? thing() : null; if (t) markWords(t); return; }
      if (kind === 'shape') {
        let t = thing();
        if (under) t = { ...t, ...filling(t, under.box, start), flipX: false, flipY: false };
        else if (b.w < 4 && b.h < 4) t = { ...t, w: brush.shape === 'tick' || brush.shape === 'cross' ? 14 : 90, h: brush.shape === 'tick' || brush.shape === 'cross' ? 14 : 60, flipX: false, flipY: false };
        add(t);
        return;
      }
      if (under && kind === 'link') b = under.box;
      if (b.w < 3 || b.h < 3) return;
      if (kind === 'link') { add({ type: 'link', ...b, url: '' }); panel.querySelector('input')?.focus(); return; }
      const cuts = about.letters.filter((l) => l.x + l.w / 2 > b.x && l.x + l.w / 2 < b.x + b.w && l.y + l.h * 0.55 > b.y && l.y + l.h * 0.55 < b.y + b.h).map((l) => l.cut);
      wipe({ type: 'erase', ...b, color: around(b), cuts });
    });
  });

  // ---------- keys ----------
  const typing = (t) => t.closest?.('input, textarea, select, [contenteditable=true]');
  listen(window, 'keydown', (e) => {
    const cmd = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), field2 = typing(e.target), words = field2?.classList.contains('words');
    if (cmd && (key === 'z' || key === 'y') && (!field2 || words)) { e.preventDefault(); step(key === 'y' || e.shiftKey ? 1 : -1); return; }
    if (cmd && key === 'f') { e.preventDefault(); use('find'); panel.querySelector('input')?.focus(); return; }
    if (tool === 'layout' && !field2 && layoutKey(e)) return;
    if (tool === 'divide' && !field2 && divideKey(e)) return;
    if (e.key === 'Escape') { if (chosen) choose(null); else if (tool !== 'edit') use('edit'); return; }
    if (words && cmd && (key === 'b' || key === 'i' || key === 'u')) { e.preventDefault(); flip({ b: 'bold', i: 'italic', u: 'under' }[key]); return; }
    if (field2 && field2.type !== 'range' && field2.type !== 'checkbox') return;
    if (cmd && key === 'v' && clip) { e.preventDefault(); const c = { ...clip }; c.x += 14; c.y += 14; clip = c; add({ ...c }); return; }
    if (!chosen || (!stage.contains(e.target) && e.target !== document.body)) return;
    if (cmd && key === 'c' && !(chosen.origin && chosen.type === 'image')) { clip = copyOf(chosen); return; }
    if (cmd && key === 'd') { e.preventDefault(); duplicate(chosen).catch(fail); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(chosen); return; }
    if (chosen.type === 'slot' && chosen.takes !== 'picture' && !cmd && !e.altKey && !e.target.closest?.('button') && (e.key === 'Enter' || e.key.length === 1)) { e.preventDefault(); write(chosen, e.key === 'Enter' ? '' : e.key); commit(); return; }
    const n = e.shiftKey ? 10 : 1, by = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (by && chosen.type !== 'mark' && !(chosen.cell && chosen.type === 'slot')) { e.preventDefault(); if (chosen.cell) { letGo(chosen); follow2(grid()); } chosen.x += by[0]; chosen.y += by[1]; clamp(chosen); touch(chosen); if (snapOn && page.grid) join(chosen, null, { shift: false }); place(chosen); later(); if (isBack(chosen)) draw(); }
  });
  listen(window, 'beforeunload', (e) => { if (here > 0 && !saved) e.preventDefault(); });
  let saved = false;

  // ---------- the panel at the side ----------
  const color = (label, value, set, list = INKS) => {
    const own = h('input', { type: 'color', value, 'aria-label': `${label}: any colour`, oninput: () => { set(own.value); sync(own.value); } });
    const dots = list.map((c) => { const b = h('button', { type: 'button', className: 'dot', title: c, 'aria-label': `${label} ${c}`, onpointerdown: (e) => e.preventDefault(), onclick: () => { own.value = c; set(c); sync(c); } }); b.style.background = c; b.color = c; return b; });
    const sync = (v) => dots.forEach((b) => b.setAttribute('aria-pressed', b.color === v.toLowerCase()));
    sync(value);
    const el = h('div', { className: 'field' }, h('span', {}, label), h('div', { className: 'dots' }, dots, own));
    el.sync = (v) => { own.value = v; sync(v); };
    return el;
  };
  const slider = (label, o, value, set) => field(label, h('input', { type: 'range', ...o, value, oninput: (e) => set(Number(e.target.value)) }));
  const change = (it, more) => { Object.assign(it, more); touch(it); place(it); later(); if (isBack(it)) draw(); };
  const both = (it) => h('div', { className: 'pair2' }, it.type !== 'mark' && h('button', { type: 'button', onclick: () => duplicate(it).catch(fail) }, 'Copy'), h('button', { type: 'button', onclick: () => remove(it) }, 'Delete'));

  let textBits = null;
  /** Finds the bold or italic sister of a font that is already in the PDF. */
  function sister(it, s, want) {
    const fonts = it.origin?.fonts, f = s.font && fonts?.get(s.font), plain = (n) => n.replace(/[-,\s]?(bold|italic|oblique|regular|roman|semibold|black|heavy|medium|it|mt|ps)+/gi, '').toLowerCase();
    if (!f) return null;
    for (const [key, o] of fonts) if (o !== f && plain(o.title) === plain(f.title) && !!o.bold === want.bold && !!o.italic === want.italic && [...textOf(it)].every((c) => /\s/.test(c) || o.can.has(c))) return key;
    return null;
  }
  function restyle(change2) {
    const it = chosen?.type === 'text' ? chosen : null;
    if (!it) { Object.assign(pen, change2({ ...pen })); syncText(); return; }
    parts.get(it.id).rich.style((s) => { const n = change2({ ...s }); if (!it.origin) for (const k of ['family', 'size', 'color', 'bold', 'italic']) if (n[k] !== s[k]) pen[k] = n[k]; return n; });
    commit();
    syncText();
  }
  function flip(what) {
    const on = !(chosen?.type === 'text' ? parts.get(chosen.id).rich.now() : pen)[what];
    restyle((s) => {
      if (what === 'under' || what === 'strike') return { ...s, [what]: on };
      const want = { bold: !!s.bold, italic: !!s.italic, [what]: on }, key = chosen && sister(chosen, s, want), { font, stretch, slant, heavy, ...rest } = s;
      return { ...rest, ...want, ...(key ? { font: key } : {}) };
    });
  }
  function syncText() {
    if (!textBits?.el.isConnected) return;
    const s = chosen?.type === 'text' ? parts.get(chosen.id).rich.now() : pen, { family, sizeIn, toggles, ink, aligns } = textBits;
    family.set(s.font ? 'same' : s.family);
    if (document.activeElement !== sizeIn) sizeIn.value = Math.round(s.size * 10) / 10;
    for (const [k, b] of Object.entries(toggles)) b.setAttribute('aria-pressed', !!s[k]);
    ink.sync(s.color);
    for (const [k, b] of Object.entries(aligns)) b.setAttribute('aria-pressed', (chosen?.align ?? 'left') === k);
  }
  function textPanel(it) {
    const stay = { onpointerdown: (e) => e.preventDefault() }; // keeps the chosen words chosen
    const old = it?.origin?.runs[0].s;
    const family = fontPicker({ value: old ? 'same' : pen.family, extra: old ? [['same', 'PDF font']] : [], style: () => (it ? parts.get(it.id)?.rich.now() : pen) ?? pen, onpick: (key) => { if (it && chosen !== it) return; restyle((s) => { const { font, stretch, slant, heavy, ...rest } = s; return key === 'same' ? { ...rest, font: old.font, family: old.family, bold: old.bold, italic: old.italic, stretch: old.stretch, slant: old.slant } : { ...rest, family: key }; }); if (it) parts.get(it.id)?.rich.resume(); } });
    const sizeIn = h('input', { type: 'number', min: 4, max: 300, step: 'any', 'aria-label': 'Text size', oninput: () => { const v = Number(sizeIn.value); if (v >= 3 && v <= 300) restyle((s) => ({ ...s, size: v })); } });
    const toggles = {}, aligns = {};
    for (const [k, t, name] of [['bold', 'B', 'Bold'], ['italic', 'I', 'Italic'], ['under', 'U', 'Underline'], ['strike', 'S', 'Strike through']]) toggles[k] = h('button', { type: 'button', className: `t-${k}`, title: name, 'aria-label': name, ...stay, onclick: () => flip(k) }, t);
    if (it) for (const [k, name] of [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']]) aligns[k] = h('button', { type: 'button', title: name, 'aria-label': name, ...stay, onclick: () => { if (it.w === null) it.w = boxOf(it, sizeAt(it.turn).width).w; change(it, { align: k, auto: false }); commit(); syncText(); } }, pic(k));
    const ink = color('Colour', '#000000', (c) => restyle((s) => { const { ink: was, ...rest } = s; return { ...rest, color: c }; }));
    const el = h('div', { className: 'props' }, h('div', { className: 'pair2 fonts' }, family.el, field('Size', sizeIn)), h('div', { className: 'toggles' }, Object.values(toggles)), it && h('div', { className: 'toggles' }, Object.values(aligns)), ink,
      it?.runs.some((r) => r.s.light) && h('button', { type: 'button', ...stay, onclick: () => { restyle(({ light, ...s }) => s); renderPanel(); } }, 'Remove highlight'),
      it && h('p', { className: 'status' }, 'Choose some of the words to change only those.'), it && both(it));
    textBits = { el, family, sizeIn, toggles, aligns, ink };
    return el;
  }
  const choice = (list, value, set) => { const el = h('div', { className: 'toggles wide' }, list.map(([k, t]) => { const b = h('button', { type: 'button', 'aria-pressed': k === value, onclick: () => { for (const o of el.children) o.setAttribute('aria-pressed', o === b); set(k); } }, t); return b; })); return el; };
  const thickness = (v, set) => slider('Thickness', { min: 0.5, max: 14, step: 0.5 }, v, set);
  const see = (it) => slider('Strength', { min: 0.1, max: 1, step: 0.05 }, it.alpha ?? 1, (v) => change(it, { alpha: v }));

  const PANELS = {
    text: () => [textPanel(null)],
    mark: () => {
      const inks = color('Colour', brush.mark === 'light' ? brush.markColor : brush.color, (c) => { brush[brush.mark === 'light' ? 'markColor' : 'color'] = c; }, brush.mark === 'light' ? MARKS : INKS);
      return [choice([['light', 'Highlight'], ['under', 'Underline'], ['strike', 'Strike out']], brush.mark, (k) => { brush.mark = k; renderPanel(); }), inks];
    },
    draw: () => [color('Colour', brush.color, (c) => { brush.color = c; }), thickness(brush.width, (v) => { brush.width = v; })],
    shape: () => {
      const fill = color('Fill colour', brush.fillColor, (c) => { brush.fillColor = c; }, MARKS), box = check('', 'Fill the shape'), closed = brush.shape === 'rect' || brush.shape === 'ellipse';
      box.firstChild.checked = brush.fill;
      box.firstChild.onchange = (e) => { brush.fill = e.target.checked; fill.hidden = !brush.fill; };
      fill.hidden = !brush.fill;
      return [choice([['rect', 'Box'], ['ellipse', 'Circle'], ['line', 'Line'], ['arrow', 'Arrow'], ['tick', 'Tick'], ['cross', 'Cross']], brush.shape, (k) => { brush.shape = k; renderPanel(); }), color('Colour', brush.color, (c) => { brush.color = c; }), thickness(brush.width, (v) => { brush.width = v; }), ...(closed ? [box, fill] : [])];
    },
    sign: () => {
      const pad = signaturePad(), penFont = fontPicker({ value: '', extra: [['', 'Handwriting']], onpick() {} }), typed = h('input', { placeholder: 'Your name', autocomplete: 'off', maxLength: 60 });
      const put = (get) => safely(async () => {
        const c = await get();
        if (!c) throw new UserError('Draw your signature or type your name first.');
        const blob = await toBlob(c, 'image/png'), w = Math.min(160, (60 * c.width) / c.height), t = (w * c.height) / c.width;
        state.fail('');
        const f = snapOn && part && cells.find(grid(), part), box = f && cells.boxOfNode(f.section, f.node), k = box ? Math.min(1, box.w / w, box.h / t) : 1;
        add({ type: 'image', bytes: await bytesOf(blob), kind: 'png', url: URL.createObjectURL(blob), keep: true, sign: true, ...(box ? { x: box.x + (box.w - w * k) / 2, y: box.y + (box.h - t * k) / 2 } : { x: (about.width - w) / 2, y: about.height * 0.6 }), w: w * k, h: t * k });
      });
      return [h('div', { className: 'signbox' }, h('span', { className: 'label' }, 'Draw your signature'), pad.canvas, h('div', { className: 'pair2' }, h('button', { type: 'button', onclick: pad.clear }, 'Clear'), h('button', { type: 'button', onclick: put(() => pad.get()) }, 'Add to page'))),
        field('Or type your name', typed), penFont.el, h('button', { type: 'button', onclick: put(() => (typed.value.trim() ? writtenName(typed.value.trim(), penFont.value) : null)) }, 'Add typed name'),
        h('button', { type: 'button', onclick: () => newText(about.width * 0.6, about.height * 0.75, [{ t: new Date().toLocaleDateString(), s: { ...pen, size: 12 } }]) }, 'Add today\u2019s date')];
    },
    erase: () => {
      const last = mine().findLast((i) => i.type === 'erase');
      return [h('p', { className: 'status' }, 'An erased area stays where it is. Press Undo to bring it back.'),
        last && color('Colour of the last erased area', last.color, (c) => { if (items.includes(last)) { change(last, { color: c }); draw(); } }, ['#ffffff', '#000000']), h('p', { className: 'status' }, 'For private details, use ', h('a', { href: '/redact-pdf', target: '_blank' }, 'Redact PDF'), '.')];
    },
    find: () => finder(),
    layout: () => layoutPanel(),
    divide: () => dividePanel(),
    edit: () => [h('p', { className: 'status' }, about?.scan ? 'This page is a scan, so its words are part of a picture.' : 'Click any words or picture on the page. You can type, move, resize or delete.')],
  };
  const FOR = {
    text: (it) => [textPanel(it)],
    slot: (it) => [h('p', { className: 'status' }, it.cell ? 'An empty part is not saved in the PDF.' : 'An empty box is not saved in the PDF. Drag it to move it, or drag the dot to change its size.'),
      it.cell ? h('button', { type: 'button', onclick: () => { part = it.cell; use('divide'); } }, 'Change its size or split it') : field('What goes in it', h('select', { onchange: (e) => { change(it, { takes: e.target.value }); parts.get(it.id).el.querySelector('.face').replaceWith(slotFace(it)); commit(); renderPanel(); } }, Object.entries(SLOTS).map(([k, name]) => h('option', { value: k, selected: k === it.takes }, k === 'any' ? 'Anything' : name)))),
      h('div', { className: 'pair2' }, it.takes !== 'picture' && h('button', { type: 'button', onclick: () => write(it) }, 'Write'), (it.takes === 'any' || it.takes === 'picture') && h('button', { type: 'button', onclick: () => { replacing = it; imagePicker.click(); } }, 'Add picture')), !it.cell && both(it)],
    image: (it) => [it.whole && it.slot && fitting(it), see(it), h('button', { type: 'button', onclick: () => { replacing = it; imagePicker.click(); } }, 'Change picture'), !it.origin && h('button', { type: 'button', onclick: safely(() => spin(it)) }, 'Turn'), order(it), both(it)],
    mark: (it) => [color('Colour', it.color, (c) => change(it, { color: c }), it.kind === 'light' ? MARKS : INKS), both(it)],
    ink: (it) => [color('Colour', it.color, (c) => change(it, { color: c })), thickness(it.width, (v) => change(it, { width: v })), both(it)],
    shape: (it) => {
      const closed = it.shape === 'rect' || it.shape === 'ellipse', box = check('', 'Fill the shape'), fill = color('Fill colour', it.fill || brush.fillColor, (c) => change(it, { fill: c }), MARKS);
      box.firstChild.checked = !!it.fill;
      fill.hidden = !it.fill;
      box.firstChild.onchange = (e) => { change(it, { fill: e.target.checked ? brush.fillColor : null }); fill.hidden = !it.fill; };
      return [color('Colour', it.color, (c) => change(it, { color: c })), thickness(it.width, (v) => change(it, { width: v })), ...(closed ? [box, fill] : []), see(it), order(it), both(it)];
    },
    link: (it) => {
      const input = h('input', { type: 'text', inputMode: 'url', placeholder: 'example.com', autocomplete: 'off', value: it.typed ?? '' }), bad = h('p', { className: 'status' });
      input.oninput = () => { const url = webAddress(input.value) ?? ''; bad.textContent = input.value.trim() && !url ? 'This does not look like a web address yet.' : ''; change(it, { url, typed: input.value }); };
      return [field('Website or email address', input), bad, both(it)];
    },
  };
  function renderPanel() {
    textBits = null;
    const section = tool === 'layout' && model?.secs.find((q) => q.id === picked), title = tool === 'divide' ? (part ? names(grid()).get(part) : 'Divide page') : section ? arr.NAMES[section.type] : chosen ? { text: isEmpty(chosen) ? 'Example words' : 'Text', slot: SLOTS[chosen.takes], image: 'Picture', mark: 'Marked words', ink: 'Drawing', shape: 'Shape', erase: 'Erased area', link: 'Link' }[chosen.type] : TOOLS.find(([k]) => k === tool)[1];
    panel.replaceChildren(h('h2', {}, title), ...(chosen ? FOR[chosen.type](chosen) : PANELS[tool]?.() ?? []).filter(Boolean));
    const bits = snapField();
    if (bits) panel.append(...bits);
    syncText();
  }
  async function spin(it) {
    const img = new Image();
    img.src = it.url;
    await img.decode();
    const c = h('canvas', { width: img.naturalHeight, height: img.naturalWidth }), g = c.getContext('2d');
    g.translate(c.width, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(img, 0, 0);
    const blob = await toBlob(c, it.kind === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
    if (it.cell) letGo(it);
    delete it.whole; // a turned picture no longer follows its box
    change(it, { bytes: await bytesOf(blob), url: URL.createObjectURL(blob), x: it.x + (it.w - it.h) / 2, y: it.y + (it.h - it.w) / 2, w: it.h, h: it.w });
    clamp(it);
    place(it);
    parts.get(it.id).el.querySelector('img').src = it.url;
    commit();
  }

  // ---------- layout ----------
  let model = null, picked = null;
  const board = h('div', { className: 'frames' }), dropLine = h('div', { className: 'dropline', hidden: true });
  const room = { on: true }; // whether the rest of the page makes room
  /** What stands on the page now, whether it was in the PDF or added later. */
  function things() {
    const all = claimed(false), out = [], sheetSize = { width: about.width, height: about.height };
    const put = (key, kind, now, more) => { const box = boxOf(now, about.width); out.push({ key, kind, now, box, ...more }); };
    const keyOf = (kind, b) => (kind === 'text' ? keysOf(b)[0] : `${b.path}|${b.op}`);
    for (const b of about.drawings ?? []) if (!b.rule && !all.has(keyOf('drawing', b))) put(keyOf('drawing', b), 'drawing', fresh(b, 'drawing'), { src: b, bits: b.bits });
    for (const b of about.pictures) if (!all.has(keyOf('picture', b))) put(keyOf('picture', b), 'image', fresh(b, 'picture'), { src: b });
    for (const b of [...about.blocks, ...(about.odd ?? [])]) { if (!keysOf(b).length || keysOf(b).some((k) => all.has(k))) continue; const now = voided(b); if (now === b || now.runs.some((r) => !r.s.void && r.t.trim())) put(keyOf('text', b), 'text', { ...fresh(b, 'text'), runs: now.runs }, { src: b }); }
    for (const it of mine()) {
      if (it.turn !== page.turn || it.type === 'gone' || it.type === 'erase' || (it.type === 'text' && !textOf(it).trim())) continue;
      const o = it.origin, kind = it.type === 'text' ? 'text' : it.type === 'image' || it.type === 'slot' ? 'image' : it.type === 'drawing' || (it.type === 'shape' && it.w >= 0 && it.h >= 0) ? 'drawing' : 'mark', d = o?.drawing;
      const bits = d?.bits.map((q) => ({ x: it.x + ((q.x - o.box.x) * it.w) / (o.box.w || 1), y: it.y + ((q.y - o.box.y) * it.h) / (o.box.h || 1), w: o.box.w > 0.01 ? (q.w * it.w) / o.box.w : q.w, h: o.box.h > 0.01 ? (q.h * it.h) / o.box.h : q.h })) ?? (kind === 'drawing' ? [{ x: it.x, y: it.y, w: it.w, h: it.h }] : undefined);
      put(o ? keyOf(d ? 'drawing' : it.type === 'text' ? 'text' : 'picture', d ?? o.picture ?? o) : `i${it.id}`, kind, it, { it, bits });
    }
    return { list: out, sheetSize };
  }
  /** The same as fromPage, but only to measure with. */
  const fresh = (b, kind) => (kind === 'text' ? { type: 'text', runs: b.runs, x: b.x, y: b.y, w: b.w, indent: b.indent, gap: b.gap, align: b.align, ...(b.right !== undefined ? { right: b.right } : {}), origin: b } : { type: kind === 'drawing' ? 'drawing' : 'image', x: b.x, y: b.y, w: b.w, h: b.h, origin: { [kind]: b, box: { x: b.x, y: b.y, w: b.w, h: b.h } } });
  const read = () => { const { list, sheetSize } = things(); sheetSize.low = about.low ?? 0; const m = arr.arrange(list, sheetSize, page.plan?.turn === page.turn ? page.plan.groups : null); about.low ??= m.root ? arr.lowest(m) : 0; return m; };

  function frames() {
    board.remove();
    if (tool !== 'layout' || !about) { model = null; return; }
    model = read();
    if (!model.secs.some((s) => s.id === picked)) picked = null;
    sheet.append(board);
    paintFrames(model);
  }
  function paintFrames(m, plain = false) {
    const focus = board.contains(document.activeElement);
    board.replaceChildren(dropLine, ...[...m.secs].sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h).map((s) => {
      const el = h('div', { className: `sec${s.id === picked ? ' on' : ''}${s.box.y + s.box.h > m.bottom + 1 && !['header', 'footer'].includes(s.type) ? ' out' : ''}`, tabIndex: 0, role: 'button', 'aria-pressed': s.id === picked, 'aria-label': `${arr.NAMES[s.type]}: ${s.things.filter((t) => t.kind === 'text').map((t) => textOf(t.now)).join(' ').slice(0, 80)}` },
        h('span', { className: 'tag' }, arr.NAMES[s.type]), s.id === picked && h('span', { className: 'grip', title: 'Change the width', onpointerdown: (e) => stretch(e, s) }));
      pct(el, { x: s.box.x - 3, y: s.box.y - 2, w: s.box.w + 6, h: s.box.h + 4 }, about);
      el.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('.grip')) carry(e, s); });
      el.addEventListener('dblclick', () => { use('edit'); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(s.id); } });
      return el;
    }));
    if (focus && !plain) board.querySelector('.on')?.focus({ preventScroll: true });
  }
  function pick(id) { picked = id; paintFrames(model); renderPanel(); }
  const tell = (m) => (m.root && arr.lowest(m) > m.bottom + 1);

  /** Tries a change on a fresh copy of the page and gives back the result. */
  function attempt(run, settle = room.on) { const m = read(); if (!m.root) return m; run(m); if (settle) arr.settle(m); return m; }
  function preview(run, settle) { paintFrames(attempt(run, settle), true); }
  /** Makes the change real. */
  function perform(run, settle) { keep(run ? attempt(run, settle) : read()); }
  /** Lines and pictures of the page go under the words, in the order the page paints them, and nothing goes under an erased part. */
  const rank = (i) => { const o = i.origin?.drawing ?? i.origin?.picture; return i.type === 'gone' || i.type === 'erase' ? 0 : o ? 2 - 1 / (1 + o.n) : 3; };
  function keep(m, gone = []) {
    const before = model ?? read(), old = new Map(before.secs.flatMap((s) => s.things.map((t) => [t.key, t])));
    const g = canvas.getContext('2d'), k = canvas.width / about.width, shots = [], covers = [];
    const same = (t) => { const o = old.get(t.key); return o && !t.gone && ['x', 'y', 'w', 'h', 'indent', 'align', 'runs'].every((q) => (typeof t.now[q] === 'number' && typeof o.now[q] === 'number' ? Math.abs(t.now[q] - o.now[q]) < 0.02 : (t.now[q] ?? null) === (o.now[q] ?? null) || (q === 'runs' && JSON.stringify(t.now.runs) === JSON.stringify(o.now.runs)))); };
    const jobs = [...m.secs.filter((s) => s.things.some((t) => !same(t))).map((s) => ({ s, gone: false })), ...gone.map((s) => ({ s, gone: true }))];
    for (const { s } of jobs) { const b = arr.around(s.things.map((t) => (old.get(t.key) ?? t).box)); covers.push([b, around(b)]); for (const t of s.things) if (t.kind === 'image' && !t.it) { const q = old.get(t.key).box, c = h('canvas', { width: Math.max(1, Math.round(q.w * k)), height: Math.max(1, Math.round(q.h * k)) }); c.getContext('2d').drawImage(canvas, q.x * k, q.y * k, q.w * k, q.h * k, 0, 0, c.width, c.height); shots.push([t.key, c.toDataURL()]); } }
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const [b, c] of covers) { g.fillStyle = c; g.fillRect((b.x - 1) * k, (b.y - 1) * k, (b.w + 2) * k, (b.h + 2) * k); } // a quick cover until the page is drawn again
    const urls = new Map(shots), first = new Map(jobs.flatMap(({ s }) => s.things.filter((t) => !t.it).map((t) => [t, fromPage(t.src, t.kind === 'image' ? 'picture' : t.kind)]))); // before anything moves, so that each knows what was erased of it
    for (const { s, gone: away } of jobs) for (const t of s.things) {
      let it = t.it;
      if (!it) {
        it = first.get(t);
        if (urls.has(t.key)) it.origin.url = urls.get(t.key);
        const n = items.findIndex((i) => i.page === page.id && rank(i) > rank(it));
        if (n < 0) items.push(it); else items.splice(n, 0, it);
      }
      if (it.slot) it.slot = { ...it.slot, x: it.slot.x + t.now.x - it.x, y: it.slot.y + t.now.y - it.y, ...(it.type === 'text' && t.now.w ? { w: it.slot.w + t.now.w - it.w } : {}) }; // its box goes with it
      for (const q of ['x', 'y', 'w', 'h', 'indent', 'align', 'auto', 'right', 'runs', 'rects']) if (t.now[q] !== undefined) it[q] = t.now[q];
      if (it.below !== undefined) { delete it.below; items = items.filter((i) => i !== it); const n = items.findIndex((i) => i.page === page.id && rank(i) > rank(it)); if (n < 0) items.push(it); else items.splice(n, 0, it); }
      delete it.start; // even when it stays in place, it must be drawn above lines that moved
      if (away) { if (it.origin || it.cuts) { it.type = 'gone'; drop(it); } else discard(it); }
      touch(it);
      const p = parts.get(it.id);
      if (t.gone) it.type = 'gone';
      if (away || t.gone) continue;
      if (p) { p.rich?.render(); place(it); } else build(it);
    }
    // The cover over an erased part is not needed once all that was under it has moved, and would only be in the way.
    if (jobs.length && !about.more) {
      const all = claimed(false), left = [...about.pictures, ...(about.drawings ?? [])].filter((b) => !all.has(`${b.path}|${b.op}`)), took = [...first.values()].filter((i) => i.holes).map((i) => i.origin.box);
      for (const w of mine()) if (w.type === 'erase' && w.turn === page.turn && took.some((b) => meets(w, b)) && !left.some((b) => meets(w, b))) { w.type = 'gone'; touch(w); drop(w); }
    }
    ungrid();
    page.plan = { v: ++version, turn: page.turn, groups: arr.planOf(m.secs.filter((s) => !gone.includes(s))) };
    refresh();
    commit();
    draw();
    frames();
    renderPanel();
  }

  /** Dragging a section. A line shows where it will land. */
  function carry(e, s) {
    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType === 'touch' && picked !== s.id) { follow(() => {}, (u) => { if (u.type === 'pointerup') pick(s.id); }); return; } // the first touch chooses, so that a finger can still scroll
    if (picked !== s.id) pick(s.id);
    const from = at(e), sx = e.clientX, sy = e.clientY, k = canvas.width / about.width, fixed = !room.on || ['header', 'footer'].includes(s.type) || model.root === null;
    let ghost = null, goal = null, dx = 0, dy = 0;
    follow((m) => {
      if (!ghost) {
        if (Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
        const b = s.box, c = h('canvas', { className: 'lifted', width: Math.max(1, Math.round((b.w + 6) * k)), height: Math.max(1, Math.round((b.h + 4) * k)) });
        c.getContext('2d').drawImage(canvas, (b.x - 3) * k, (b.y - 2) * k, c.width, c.height, 0, 0, c.width, c.height);
        ghost = c;
        board.append(c);
        board.classList.add('busy');
      }
      const [x, y] = at(m);
      dx = Math.max(-s.box.x, Math.min(x - from[0], about.width - s.box.x - s.box.w));
      dy = Math.max(-s.box.y, Math.min(y - from[1], about.height - s.box.y - s.box.h));
      pct(ghost, { x: s.box.x + dx - 3, y: s.box.y + dy - 2, w: s.box.w + 6, h: s.box.h + 4 }, about);
      const edge = desk.getBoundingClientRect();
      if (m.clientY > edge.bottom - 40) desk.scrollBy(0, 14); else if (m.clientY < edge.top + 40) desk.scrollBy(0, -14);
      if (!fixed) { goal = landing(x, y, s.id); dropLine.hidden = !goal; if (goal) pct(dropLine, goal.line, about); }
    }, (u) => {
      ghost?.remove();
      dropLine.hidden = true;
      board.classList.remove('busy');
      if (!ghost || u.type === 'pointercancel') return;
      if (fixed) perform((m) => { const q = m.secs.find((o) => o.id === s.id); for (const t of q.things) t.now = { ...t.now, x: t.now.x + dx, y: t.now.y + dy, ...(t.now.rects ? { rects: t.now.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })) } : {}) }; }, false);
      else if (goal) perform((m) => arr.move(m, s.id, goal.id, goal.side));
    });
  }
  function landing(x, y, id) {
    // Right above or below columns there is a place across the whole width.
    for (const [i, e] of model.root.stack.entries()) {
      if (!e.cols) continue;
      const b = arr.around(e.cols.flatMap((c) => [...arr.each(c)]).flatMap((p) => p.list).map((s) => s.box)), top = Math.abs(y - b.y + 3) < 7;
      if (top || Math.abs(y - b.y - b.h - 5) < 9) return { id: i, side: top ? 'before' : 'after', line: { x: model.root.x, y: top ? b.y - 6 : b.y + b.h + 4, w: model.root.w, h: 3 } };
    }
    const list = [...arr.each(model.root)].flatMap((p) => p.list.map((s) => ({ s, node: p.node })));
    const far = ({ s, node }) => Math.hypot(Math.max(node.x - x, 0, x - node.x - node.w), Math.max(s.box.y - y, 0, y - s.box.y - s.box.h));
    const best = list.sort((a, b) => far(a) - far(b))[0];
    if (!best || best.s.id === id) return null;
    const { s, node } = best, b = s.box, part = (x - node.x) / node.w, within = y > b.y && y < b.y + b.h;
    if (within && node.w > 170 && (part < (b.h > 30 ? 0.17 : 0.06) || part > (b.h > 30 ? 0.83 : 0.94))) return { id: s.id, side: part < 0.5 ? 'left' : 'right', line: { x: part < 0.5 ? node.x - 4 : node.x + node.w + 1, y: b.y, w: 3, h: b.h } };
    const above = y < b.y + b.h / 2;
    return { id: s.id, side: above ? 'before' : 'after', line: { x: node.x, y: above ? b.y - 5 : b.y + b.h + 2, w: node.w, h: 3 } };
  }
  function stretch(e, s) {
    e.preventDefault();
    e.stopPropagation();
    const [from] = at(e);
    let w = null;
    follow((m) => { w = s.box.w + at(m)[0] - from; preview((q) => arr.widen(q, s.id, w)); }, () => { if (w !== null) perform((q) => arr.widen(q, s.id, w)); });
  }
  function nudge(by) {
    const p = arr.placeOf(model, picked);
    if (!p) return;
    const list = arr.inOrder(model), other = list[list.findIndex((s) => s.id === picked) + by];
    if (other) perform((m) => arr.move(m, picked, other.id, by < 0 ? 'before' : 'after'));
  }
  function removeSection() { const s = model.secs.find((q) => q.id === picked); if (!s) return; picked = null; const m = attempt((q) => arr.drop(q, s.id)); m.secs = m.secs.filter((q) => q.id !== s.id); keep(m, [s]); }
  function layoutKey(e) {
    if (!picked || e.ctrlKey || e.metaKey) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSection(); return true; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? -1 : 1); return true; }
    if (e.key === 'Escape') { pick(null); return true; }
    return false;
  }
  function regroup(change2) { const groups = change2(arr.planOf(model.secs)); page.plan = { v: ++version, turn: page.turn, groups }; commit(); frames(); renderPanel(); }
  /** What does not fit goes to a new page after this one: a copy of the page on which only that part is left. */
  function overflow() {
    const out = [...arr.each(model.root)].flatMap((p) => { const i = p.node.stack.indexOf(p.e), first = p.node.stack.findIndex((e) => e.cols || (e.pile ?? [e.sec]).some((s) => s.box.y + s.box.h > model.bottom + 1)); return first >= 0 && i >= first ? p.list : []; });
    if (!out.length || out.length === model.secs.length) { state.fail('This section is taller than the page. Make it narrower or smaller first.'); return; }
    ungrid();
    const up = Math.min(...out.map((s) => s.box.y)) - model.root.top, ids2 = new Set(out.map((s) => s.id)), next = { ...page, id: ++ids }, rest = [];
    next.plan = { v: ++version, turn: page.turn, groups: arr.planOf(out) };
    for (const s of model.secs) for (const t of s.things) {
      const it = { ...(t.it ?? fromPage(t.src, t.kind === 'image' ? 'picture' : t.kind)), id: ++ids, page: next.id, v: ++version };
      delete it.start;
      delete it.below;
      if (ids2.has(s.id)) { it.y -= up; if (it.rects) it.rects = it.rects.map((r) => ({ ...r, y: r.y - up })); } else if (it.origin || it.cuts) it.type = 'gone'; else continue;
      if (t.key.startsWith('i')) next.plan.groups.forEach((g) => { g.keys = g.keys.map((q) => (q === t.key ? `i${it.id}` : q)); });
      rest.push(it);
    }
    const listed = new Set(model.secs.flatMap((s) => s.things.map((t) => t.it)));
    for (const it of mine()) if ((it.type === 'gone' || it.type === 'erase') && !listed.has(it)) rest.unshift({ ...it, id: ++ids, page: next.id });
    items.push(...rest.sort((a, b) => rank(a) - rank(b)));
    for (const s of out) for (const t of s.things) { const it = t.it ?? fromPage(t.src, t.kind === 'image' ? 'picture' : t.kind); if (!t.it) items.push(it); if (it.origin || it.cuts) { it.type = 'gone'; delete it.start; touch(it); drop(it); } else discard(it); }
    page.plan = { v: ++version, turn: page.turn, groups: arr.planOf(model.secs.filter((s) => !ids2.has(s.id))) };
    pages.splice(pages.indexOf(page) + 1, 0, next);
    commit();
    drawStrip();
    show(page).catch(fail);
  }
  /** A slider that shows its effect while it is dragged and applies it once it is let go. */
  function live(label, o, value, run) { return field(label, h('input', { type: 'range', ...o, value, oninput: (e) => { const v = Number(e.target.value); preview((m) => run(m, v), true); }, onchange: (e) => { const v = Number(e.target.value); perform((m) => run(m, v), true); } })); }
  function layoutPanel() {
    if (!model?.secs.length) return [h('p', { className: 'status' }, about?.scan ? 'This page is a scan, so it is one picture and has no sections to move.' : 'This page is empty. Divide it into sections first.'), !about?.scan && h('button', { type: 'button', onclick: () => use('divide') }, 'Divide page')];
    const s = model.secs.find((q) => q.id === picked), out = [], button = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t);
    if (tell(model)) out.push(h('div', { className: 'notice', role: 'status' }, h('p', {}, h('strong', {}, 'The page is too full.'), ' The part marked red does not fit.'), button('Make it fit', () => { const m = arr.squeeze(read); if (m) keep(m); else state.fail('There is too much here for one page. Move the rest to a new page.'); }), button('Move the rest to a new page', overflow)));
    const roomBox = check('', 'Let the rest make room');
    roomBox.firstChild.checked = room.on;
    roomBox.firstChild.onchange = (e) => { room.on = e.target.checked; };
    if (!s) {
      const now = arr.columnsOf(model);
      out.push(h('p', { className: 'status' }, summary()));
      if (model.root) out.push(h('div', { className: 'field' }, h('span', {}, 'Columns'), choice([[1, 'One'], [2, 'Two'], [3, 'Three']], now, (n) => perform((m) => arr.columns(m, n), true))),
        live('Space between sections', { min: 0.2, max: 2.5, step: 0.05 }, 1, (m, v) => arr.loosen(m, v)), live('Side margins', { min: 10, max: Math.round(about.width * 0.25), step: 1 }, Math.round(model.root.x), (m, v) => arr.margins(m, v)));
      out.push(roomBox);
      return out;
    }
    const p = arr.placeOf(model, s.id), list = arr.inOrder(model), i = list.indexOf(s), beside = p && arr.besides(model, s.id);
    if (p) {
      out.push(h('div', { className: 'pair2' }, button('Move up', () => nudge(-1), { disabled: i <= 0 }), button('Move down', () => nudge(1), { disabled: i === list.length - 1 })),
        h('div', { className: 'toggles' }, ['left', 'center', 'right'].map((k) => h('button', { type: 'button', title: { left: 'Left', center: 'Middle', right: 'Right' }[k], 'aria-label': { left: 'Left', center: 'Middle', right: 'Right' }[k], onclick: () => perform((m) => arr.put(m, s.id, k)) }, pic(k)))),
        live('Width', { min: 30, max: Math.round(about.width - s.box.x - 4), step: 1 }, Math.round(s.box.w), (m, v) => arr.widen(m, s.id, v)));
      if (beside) out.push(live('Column width', { min: 0.15, max: 0.85, step: 0.01 }, beside.share, (m, v) => arr.share(m, s.id, v)));
      out.push(live('Space above', { min: 0, max: 120, step: 1 }, Math.max(0, Math.round(p.e.gap)), (m, v) => arr.space(m, s.id, v)));
      const next = list[i + 1];
      out.push(h('div', { className: 'pair2' }, next && button('Join with next', () => regroup((g) => { const a = g.find((q) => q.id === s.id), b = g.find((q) => q.id === next.id); return g.filter((q) => q !== b).map((q) => (q === a ? { ...a, type: a.type === b.type ? a.type : 'box', keys: [...a.keys, ...b.keys] } : q)); })),
        s.things.length > 1 && button('Split up', () => regroup((g) => g.flatMap((q) => (q.id !== s.id ? [q] : s.things.map((t) => ({ id: t.key, type: t.kind === 'text' ? 'text' : t.kind === 'image' ? 'image' : 'drawing', keys: [t.key] }))))))));
    }
    out.push(h('div', { className: 'pair2' }, button('Change words', () => { use('edit'); const t = s.things.find((q) => q.kind === 'text'); if (!t) return; if (t.it) choose(items.find((q) => q.id === t.it.id)); else choose(take(t.src, 'text')); }, { disabled: !s.things.some((t) => t.kind === 'text') }), button('Delete', removeSection)), roomBox);
    return out;
  }
  function summary() {
    const n = new Map(), many = { title: 'titles', heading: 'headings', text: 'texts', list: 'lists', table: 'tables', image: 'pictures', caption: 'captions', drawing: 'drawings', line: 'lines', box: 'boxes', slot: 'empty boxes' };
    for (const s of model.secs) if (many[s.type]) n.set(s.type, (n.get(s.type) ?? 0) + 1);
    return `Found ${[...n].map(([k, c]) => `${c} ${c === 1 ? arr.NAMES[k].toLowerCase() : many[k]}`).join(', ')}. Click one to change it, or drag it to a new place.`;
  }

  // ---------- dividing the page ----------
  // page.grid: { v, turn, list: [sections] }, see parts.js. Things in a part carry its id in `cell`.
  let part = null, mark2 = null, loose = null;
  /** The sections from the lowest to the highest: a smaller one always lies on a bigger one, so each can be clicked. */
  const rising = (list) => [...list].sort((a, b) => b.w * b.h - a.w * a.h);
  const plates = h('div', { className: 'frames plates' }), guide = h('div', { className: 'snapline', hidden: true });
  const grid = (p = page) => (p.grid?.turn === p.turn ? p.grid.list : []);
  const padOf = (node) => node.pad ?? (node.fill ? 10 : 4);
  const inside = (id) => mine().find((i) => i.cell === id && i.type !== 'shape' && i.type !== 'gone');
  const FILLS = [null, '#eef2f6', '#ffd84a', '#174f8a', '#14263a', '#fbf6ec'], KINDS = [['any', 'Anything'], ['heading', 'Heading'], ['text', 'Text'], ['picture', 'Picture'], ['none', 'Nothing']];
  const reset = (it, more) => { if (Object.entries(more).every(([k, v]) => it[k] === v || (typeof v === 'number' && Math.abs(it[k] - v) < 0.01))) return; Object.assign(it, more); touch(it); place(it); };
  /** Puts what is in a part in its place. */
  function seat(it, b) {
    const { node } = b, box = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (it.type === 'slot') { reset(it, { ...box, takes: node.takes === 'none' ? 'any' : node.takes }); return; }
    it.slot = { ...box, takes: node.takes === 'none' ? 'any' : node.takes };
    if (it.type === 'text') {
      const pad = Math.min(padOf(node), b.w * 0.25, b.h * 0.25);
      reset(it, { x: b.x + pad, w: b.w - 2 * pad });
      const t = boxOf(it, about.width), free = b.h - 2 * pad - t.h;
      reset(it, { y: b.y + pad + (it.y - t.y) + (free > 0 ? free * { top: 0, middle: 0.5, bottom: 1 }[node.at ?? 'top'] : 0) });
    } else if (it.whole && it.fills) reset(it, box);
    else { const [w, t] = it.whole ? [it.whole.width, it.whole.height] : [it.w, it.h], k = Math.min(b.w / w, b.h / t); reset(it, { x: b.x + (b.w - w * k) / 2, y: b.y + (b.h - t * k) / 2, w: w * k, h: t * k }); }
  }
  /** Puts something new on the page, under the thing that is given or on top. */
  function lay(it, under) {
    Object.assign(it, { id: ++ids, page: page.id, turn: page.turn });
    touch(it);
    const n = items.indexOf(under);
    if (n < 0) items.push(it); else items.splice(n, 0, it);
    build(it);
  }
  /** Makes the things on the page follow the sections: every part has its box or what was put in it, and its background. */
  function follow2(list) {
    const known = new Set(), first = items.findIndex((i) => i.cell && i.page === page.id), under = first < 0 ? null : items.slice(0, first);
    const behind = (node, b) => {
      const back = mine().find((i) => i.cell === node.id && i.type === 'shape'), look2 = { x: b.x, y: b.y, w: b.w, h: b.h, color: node.fill, fill: node.fill };
      if (!node.fill) { if (back) discard(back); } else if (back) reset(back, look2); else lay({ type: 'shape', shape: 'rect', width: 0, cell: node.id, ...look2 }, mine().find((i) => i.cell && !(i.type === 'shape')));
    };
    for (const s of rising(list)) { for (const node of cells.every(s.root)) if (node.dir && node.fill) { known.add(node.id); behind(node, cells.boxOfNode(s, node)); } for (const b of cells.measure(s).boxes) {
      const { node } = b;
      known.add(node.id);
      let it = inside(node.id);
      if (it?.type === 'slot' && node.takes === 'none') { discard(it); it = null; }
      if (it) seat(it, b); else if (node.takes !== 'none') lay({ type: 'slot', x: b.x, y: b.y, w: b.w, h: b.h, takes: node.takes, cell: node.id });
      behind(node, b);
    } }
    for (const it of mine()) if (it.cell && !known.has(it.cell)) discard(it);
    for (const it of mine()) {
      if (!it.host || it.type === 'gone' || it.turn !== page.turn) continue;
      const f = cells.find(list, it.host.id);
      if (!f) { join(it, null, { shift: false }, list); continue; }
      const now = boxOf(it, about.width), b = cells.boxOfNode(f.section, f.node), to = cells.goWith(it.host, b, { keep: it.keep, rigid: it.type === 'text' });
      if (it.type === 'text') { const q = cells.fitIn({ ...to, w: now.w, h: now.h }, b); reset(it, { x: it.x + q.x - now.x, y: it.y + q.y - now.y }); } else reset(it, to);
      it.host = { ...it.host, v: it.v };
    }
    // Section by section, so that a small section on a big one also lies over what is in the big one.
    const order2 = [...known], held = items.filter((i) => i.cell && i.page === page.id), rest = items.filter((i) => !held.includes(i) && i !== loose);
    held.sort((a, b) => order2.indexOf(a.cell) - order2.indexOf(b.cell) || (b.type === 'shape') - (a.type === 'shape'));
    const n = under ? rest.filter((i) => under.includes(i)).length : rest.length;
    // What was put on a section before a box was laid over it stays under that box.
    for (const it of rest.filter((i) => i.host)) {
      const row = rising(list), own = row.indexOf(cells.find(list, it.host.id)?.section), b = boxOf(it, about.width);
      const over = row.find((s, k) => k > own && (s.born ?? 0) >= it.id && b.x < s.x + s.w && s.x < b.x + b.w && b.y < s.y + s.h && s.y < b.y + b.h);
      const k = over ? held.findIndex((i) => cells.find([over], i.cell ?? '')) : -1;
      if (k >= 0 && rest.indexOf(it) >= n) { held.splice(k, 0, it); rest.splice(rest.indexOf(it), 1); }
    }
    items = [...rest.slice(0, n), ...held, ...rest.slice(n), ...(loose && items.includes(loose) ? [loose] : [])];
    loose = null;
    stack();
  }
  /** Pictures that fill their part are cut again when its form has changed. */
  async function recut() {
    for (const it of mine()) {
      if (!it.cell || it.type !== 'image' || !it.whole || !it.fills || Math.abs((it.ratio ?? 0) - it.w / it.h) < 0.01) continue;
      const next = await fitted(it.whole, it.slot, true);
      if (!items.includes(it) || it.w !== next.w || it.h !== next.h) continue;
      Object.assign(it, next);
      touch(it);
      const img = parts.get(it.id)?.el.querySelector('img');
      if (img) img.src = it.url;
    }
  }
  /** Changes the sections. run gets a copy of them, and may say which part to choose next. */
  function divide(run) {
    const list = structuredClone(grid()), next = run(list);
    if (next !== undefined) part = next;
    settle2(list);
    const el = plates.querySelector('.part.on, .ring');
    if (!el) return;
    const r = el.getBoundingClientRect(), d = desk.getBoundingClientRect(); // only when next to nothing of it is in sight
    if (Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top) < Math.min(r.height, 80)) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); float(); }
  }
  function settle2(list) {
    if (list.length) page.grid = { v: ++version, turn: page.turn, list }; else delete page.grid;
    follow2(list);
    paintParts();
    renderPanel();
    recut().then(() => { commit(); draw(); }).catch(fail);
  }
  // ---------- everything else on a divided page finds its place too ----------
  let snapOn = true;
  const aim = h('div', { className: 'aim' }), lines = [h('div', { className: 'snapline across' }), h('div', { className: 'snapline' })];
  const isLine = (it) => it.type === 'ink' || (it.type === 'shape' && (it.shape === 'line' || it.shape === 'arrow'));
  const isSmall = (it) => it.type === 'shape' && (it.shape === 'tick' || it.shape === 'cross');
  const snapping = (it, e) => snapOn && !e?.shiftKey && grid().length > 0 && !it.cell && it.turn === page.turn && !['mark', 'erase', 'gone', 'slot', 'drawing'].includes(it.type);
  const hideAim = () => { aim.remove(); for (const l of lines) l.remove(); };
  /** The nearest line of the layout to one of the places, as how far to go there. */
  function nearest(across, places, at = null) {
    const out = [];
    for (const s of grid()) for (const b of cells.measure(s).boxes) out.push(...(across ? [b.x, b.x + b.w] : [b.y, b.y + b.h]).map((v) => [v, false]));
    const b = at && cells.partAt(grid(), at)?.box;
    if (b) out.push([across ? b.x + b.w / 2 : b.y + b.h / 2, true]);
    let best = null;
    for (const [v, mid] of out) for (const p of places) { if (p.mid !== undefined && p.mid !== mid) continue; const by = v - p.v; if (Math.abs(by) < 11 / unit() && (!best || Math.abs(by) < Math.abs(best.by) - 0.01)) best = { by, v }; }
    const line = lines[across ? 0 : 1];
    if (best) { pct(line, across ? { x: best.v, y: 0, w: 0, h: about.height } : { x: 0, y: best.v, w: about.width, h: 0 }, about); sheet.append(line); } else line.remove();
    return best?.by ?? 0;
  }
  function catchAll(it, at) {
    const b = boxOf(it, about.width), three = (v, long) => [{ v, mid: false }, { v: v + long, mid: false }, { v: v + long / 2, mid: true }];
    it.x += nearest(true, three(b.x, b.w), at);
    it.y += nearest(false, three(b.y, b.h), at);
  }
  function catchCorner(it) {
    const mid = [it.x + it.w / 2, it.y + it.h / 2], dx = nearest(true, [{ v: it.x + it.w }], mid), dy = nearest(false, [{ v: it.y + it.h }], mid);
    if (!it.keep) { it.w = Math.max(2, it.w + dx); it.h = Math.max(it.h < 2 ? it.h : 2, it.h + dy); return; }
    const k = dx ? (it.w + dx) / it.w : dy ? (it.h + dy) / it.h : 1;
    it.w *= k;
    it.h *= k;
  }
  const catchPoint = ([x, y]) => [x + nearest(true, [{ v: x }], [x, y]), y + nearest(false, [{ v: y }], [x, y])];
  const hostOf = (it, at, list = grid()) => cells.hostFor(list, boxOf(it, about.width), isLine(it) ? { exact: true } : { at });
  /** Whether shapes or drawings lie on a part already, as on a map. Words then stay where they are put. */
  const taken = (id, but) => mine().some((i) => i !== but && i.host?.id === id && i.type !== 'link' && i.type !== 'gone');
  /** An empty part that takes this thing as what is in it. */
  function opening(it, at) {
    if (!at || it.origin || (it.type !== 'text' && it.type !== 'image') || (it.type === 'image' && !it.whole && it.sign)) return null;
    const f = cells.partAt(grid(), at), was = f && inside(f.node.id);
    return f && !taken(f.node.id, it) && (!was || was === it || was.type === 'slot') && f.node.takes !== 'none' && (it.type === 'text' ? textOf(it).trim() && f.node.takes !== 'picture' : f.node.takes === 'any' || f.node.takes === 'picture') ? f : null;
  }
  function showGoal(it, at) {
    const f = opening(it, at) ?? hostOf(it, at);
    if (!f) { aim.remove(); return; }
    pct(aim, f.box, about);
    sheet.append(aim);
  }
  /** Words or a picture dropped on an empty part become what is in it. */
  function moveIn(it, at) {
    const f = opening(it, at);
    if (!f) return false;
    const was = inside(f.node.id);
    if (was) discard(was);
    delete it.host;
    it.cell = f.node.id;
    if (it.type === 'image') {
      const img = parts.get(it.id).el.querySelector('img');
      it.whole ??= { bytes: it.bytes, kind: it.kind, url: it.url, width: img.naturalWidth, height: img.naturalHeight };
      it.fills ??= true;
    }
    touch(it);
    follow2(grid());
    recut().then(() => { commit(); draw(); }).catch(fail);
    return true;
  }
  function remember(it, f = cells.find(grid(), it.host.id)) {
    if (!f) return;
    const { x, y, w, h: t } = boxOf(it, about.width);
    it.host = { id: f.node.id, v: it.v, box: cells.boxOfNode(f.section, f.node), was: { x, y, w, h: t } };
  }
  /** Gives a thing its part. shift: it is brought inside that part. */
  function join(it, at = null, { shift = true } = {}, list = grid()) {
    delete it.host;
    const f = hostOf(it, at, list);
    if (!f) return;
    if (shift && !isLine(it)) {
      const b = boxOf(it, about.width), to = cells.fitIn(b, f.box, it.keep || isSmall(it));
      if (it.type === 'text') { if (it.w && it.w > f.box.w) it.w = f.box.w; it.x += to.x - b.x; it.y += to.y - b.y; } else Object.assign(it, to);
      touch(it);
      place(it);
    }
    const { x, y, w, h: t } = boxOf(it, about.width);
    it.host = { id: f.node.id, v: it.v, box: f.box, was: { x, y, w, h: t } };
  }
  /** The place of a shape that takes a whole part. */
  function filling(it, b, at = null) {
    if (isSmall(it)) { const long = Math.min(at ? 14 : 1e4, b.w, b.h); return at ? { x: at[0] - long / 2, y: at[1] - long / 2, w: long, h: long } : { x: b.x + (b.w - long) / 2, y: b.y + (b.h - long) / 2, w: long, h: long }; }
    if (at && isLine(it)) return { x: b.x, y: b.y + b.h / 2, w: b.w, h: 0.1 };
    if (it.keep || it.type === 'ink') { const k = Math.min(b.w / it.w, b.h / it.h); return { x: b.x + (b.w - it.w * k) / 2, y: b.y + (b.h - it.h * k) / 2, w: it.w * k, h: it.h * k }; }
    const i = it.type === 'shape' ? Math.min(it.width / 2, 2.5) : 0; // the line stays inside too
    return { x: b.x + i, y: b.y + i, w: Math.max(1, b.w - 2 * i), h: Math.max(1, b.h - 2 * i) };
  }
  /** The part of the panel about the layout, for things that lie on it. */
  function snapField() {
    if (!about || !grid().length || !(chosen ? !chosen.cell && !['mark', 'erase', 'slot'].includes(chosen.type) : ['shape', 'draw', 'link', 'text', 'sign'].includes(tool))) return null;
    const button = (t, onclick) => h('button', { type: 'button', onclick }, t), box = check('', 'Snap to the layout'), it = chosen, f = it?.host && cells.find(grid(), it.host.id), put = (run) => () => { const b = cells.boxOfNode(f.section, f.node); Object.assign(it, run(b)); touch(it); place(it); remember(it); commit(); draw(); };
    box.firstChild.checked = snapOn;
    box.title = 'Hold Shift to place one thing freely';
    box.firstChild.onchange = (e) => { snapOn = e.target.checked; };
    const middle = (b) => { const o = boxOf(it, about.width); return { x: it.x + b.x + b.w / 2 - o.x - o.w / 2, y: it.y + b.y + b.h / 2 - o.y - o.h / 2 }; };
    return [f && h('div', { className: 'pair2' }, it.type !== 'text' && button('Fill the part', put((b) => filling(it, b))), button('Middle of the part', put(middle))), box].filter(Boolean);
  }
  /** What is moved by hand is no longer held by its part, and an empty box takes its place. */
  function letGo(it) { delete it.cell; delete it.slot; loose = it; }
  /** Moving things with Layout ends the sections. The things themselves stay. */
  function ungrid() { if (!page.grid) return; delete page.grid; for (const it of mine()) { delete it.cell; delete it.host; } }

  const mm = (n) => Math.round(n / MM);
  function names(list) { const out = new Map(); list.forEach((s, i) => { let n = 0; for (const node of cells.every(s.root)) out.set(node.id, node.dir ? (node === s.root ? `Section ${i + 1}` : node.dir === 'across' ? 'Side by side' : 'Above and below') : (node === s.root ? `Section ${i + 1}` : `Part ${++n}`)); }); return out; }
  function plating() {
    plates.remove();
    if (tool !== 'divide' || !about) return;
    for (const it of mine()) if (it.cell) parts.get(it.id)?.rich?.render(); // what was typed gets its own look again
    sheet.append(plates);
    paintParts();
  }
  function paintParts(list = grid(), moving = false) {
    const focus = plates.contains(document.activeElement), called = names(list), top = [], tabs = [], u = unit();
    let out = top;
    const names3 = [];
    if (part && !cells.find(list, part)) part = null;
    for (const s of rising(list)) {
      out = [];
      const { boxes, bars } = cells.measure(s);
      for (const b of boxes) {
        const it = inside(b.node.id), on = b.node.id === part, full = it?.type === 'text' && boxOf(it, about.width).h > b.h + 2;
        const el = h('div', { className: `part${on ? ' on' : ''}${full ? ' out' : ''}`, tabIndex: 0, role: 'button', 'aria-pressed': on, 'aria-label': `${called.get(b.node.id)}: ${!it ? 'nothing' : it.type === 'slot' ? 'empty' : it.type === 'text' ? textOf(it).slice(0, 60) : 'picture'}` }, h('span', { className: 'tag' }, `${mm(b.w)} × ${mm(b.h)} mm`), it?.type === 'slot' && it.takes !== 'any' && h('span', { className: 'for' }, SLOTS[it.takes]));
        el.cell = b.node.id;
        pct(el, b, about);
        el.addEventListener('pointerdown', (e) => { if (!e.button) grabPart(e, b, s); });
        el.addEventListener('keydown', (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (on && e.key === 'Enter') fillPart(b.node.id); else pickPart(b.node.id); } });
        out.push(el);
      }
      for (const b of bars) {
        const across = b.dir === 'across', grab = Math.max(16 / u, across ? b.w : b.h), el = h('div', { className: `bar ${b.dir}`, title: 'Drag to change the size. Double-click for equal sizes.' });
        pct(el, across ? { ...b, x: b.x + b.w / 2 - grab / 2, w: grab } : { ...b, y: b.y + b.h / 2 - grab / 2, h: grab }, about);
        el.addEventListener('pointerdown', (e) => { if (!e.button) slideBar(e, b); });
        out.push(el);
      }
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const t = 12 / u, el = h('div', { className: `brink at-${side}`, title: 'Drag to change the section' });
        pct(el, side === 'left' || side === 'right' ? { x: side === 'left' ? s.x - t : s.x + s.w, y: s.y, w: t, h: s.h } : { x: s.x, y: side === 'top' ? s.y - t : s.y + s.h, w: s.w, h: t }, about);
        el.addEventListener('pointerdown', (e) => { if (!e.button) drawSide(e, s, side); });
        out.push(el);
      }
      const name = h('button', { type: 'button', className: `name2${s.root.id === part ? ' on' : ''}`, title: 'Drag to move the section', onclick: () => pickPart(s.root.id) }, pic('move'), called.get(s.root.id).startsWith('Section') ? called.get(s.root.id) : '');
      // Labels that would hide each other stand side by side.
      const tab = { x: s.x * u, y: s.y * u, w: name.textContent ? 92 : 30 };
      for (let hit; (hit = tabs.find((o) => Math.abs(o.y - tab.y) < 26 && tab.x < o.x + o.w && o.x < tab.x + tab.w));) tab.x = hit.x + hit.w + 1;
      tabs.push(tab);
      Object.assign(name.style, { left: `${(tab.x / u / about.width) * 100}%`, ...(s.y * u > 26 ? { bottom: `${(1 - s.y / about.height) * 100}%` } : { top: `${(s.y / about.height) * 100}%` }) });
      name.addEventListener('pointerdown', (e) => { if (!e.button) moveSection(e, s); });
      top.push(h('div', { className: 'level' }, ...out));
      names3.push(name);
    }
    out = top;
    out.push(...names3);
    const now = part && cells.find(list, part);
    if (now) {
      const b = cells.boxOfNode(now.section, now.node);
      if (now.node.dir) { const el = h('div', { className: 'ring' }); pct(el, b, about); out.push(el); }
      if (!moving) {
        const quick = h('div', { className: 'quick', role: 'toolbar', 'aria-label': 'This part' }, small('across', 'Split side by side', () => divide((l) => cells.split(l, part, 'across'))), small('downward', 'Split above and below', () => divide((l) => cells.split(l, part, 'down'))),
          !now.node.dir && small('text', 'Write', () => fillPart(part, 'text')), !now.node.dir && small('picture', 'Add picture', () => fillPart(part, 'picture')), small('bin', 'Remove this part', cutOut));
        const wide = now.node.dir ? 110 : 178, left = Math.max(2, Math.min(sheet.clientWidth - wide - 2, (b.x + b.w / 2) * u - wide / 2));
        Object.assign(quick.style, { left: `${left}px` });
        quick.under = b;
        const next = now.node.dir ? null : cells.measure(now.section).boxes.find((o) => o.node !== now.node && o.y >= b.y + b.h - 1 && o.x < b.x + b.w && o.x + o.w > b.x);
        if (next && next.h * u < 110) quick.under = { ...b, h: now.section.y + now.section.h - b.y }; // small parts below would be hidden by it
        quick.room = now.section.root === now.node || b.y + b.h > now.section.y + now.section.h - 2 ? 16 : 4; // leaves the edge of the section free
        out.push(quick);
      }
    }
    plates.replaceChildren(guide, ...(mark2 ? [mark2] : []), ...out);
    for (const i of mine()) if (i.cell && i.type === 'text') tall.set(i.id, [i.v, boxOf(i, about.width).h]);
    float();
    if (focus) plates.querySelector('.part.on, .name2.on')?.focus({ preventScroll: true });
  }
  /** Keeps the small toolbar under its part, or in sight when the part goes on below. */
  function float() {
    const el = plates.querySelector('.quick');
    if (!el) return;
    const b = el.under, u = unit(), seenTo = desk.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top, low = Math.min(sheet.clientHeight, Math.max(seenTo, b.y * u + 90)) - 46;
    const want = (b.y + b.h) * u + el.room, above = b.y * u - 68;
    el.style.top = `${want > low && b.h * u < 130 && above > 0 ? above : Math.min(want, low)}px`; // never on a small box itself
  }
  listen(desk, 'scroll', float);
  function pickPart(id) { part = id; paintParts(); renderPanel(); }
  function cutOut() { if (part) divide((l) => cells.remove(l, part)); }
  /** Goes to writing or to a picture in a part. */
  function fillPart(id, want) {
    let it = inside(id);
    if (!it) { divide((l) => { cells.find(l, id).node.takes = 'any'; }); it = inside(id); }
    if (want && it.type !== 'slot' && it.type !== (want === 'text' ? 'text' : 'image')) { emptied(it); it = inside(id); }
    if (it.type === 'image' || want === 'picture' || (it.type === 'slot' && it.takes === 'picture')) { replacing = it; imagePicker.click(); return; }
    use('edit');
    if (it.type === 'slot') write(it); else { choose(it); parts.get(it.id).rich.select(textOf(it).length); }
  }
  /** Places where a line likes to stop: the edges and the middle of the page, and the lines of other sections. */
  function stops(across, but) {
    const long = across ? about.width : about.height, out = [0, 15 * MM, long / 2, long - 15 * MM, long];
    for (const s of grid()) { if (s.id === but) continue; for (const b of cells.measure(s).boxes) out.push(...(across ? [b.x, b.x + b.w] : [b.y, b.y + b.h])); out.push(...(across ? [s.x - s.gap, s.x + s.w + s.gap] : [s.y - s.gap, s.y + s.h + s.gap])); }
    return out.filter((v) => v >= 0 && v <= long + 0.01);
  }
  function snap(v, list, across, free) {
    const near = free ? undefined : list.filter((s) => Math.abs(s - v) < 6 / unit()).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
    if (near !== undefined) { guide.hidden = false; guide.className = `snapline ${across ? 'across' : ''}`; pct(guide, across ? { x: near, y: 0, w: 0, h: about.height } : { x: 0, y: near, w: about.width, h: 0 }, about); }
    return near ?? v;
  }
  /** Something that changes the sections while it is dragged. run gets a fresh copy of them each time. */
  function dragging(e, run, click) {
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, [fx, fy] = at(e);
    let list = null;
    follow((m) => {
      if (!list && Math.hypot(m.clientX - sx, m.clientY - sy) < 4) return;
      list = structuredClone(grid());
      guide.hidden = true;
      const [x, y] = at(m);
      run(list, x - fx, y - fy, m.shiftKey);
      follow2(list);
      paintParts(list, true);
    }, (u) => { guide.hidden = true; if (list) settle2(u.type === 'pointercancel' ? structuredClone(grid()) : list); else click?.(); });
  }
  let tapped = 0, lastTap = {};
  function slideBar(e, b) {
    const across = b.dir === 'across', { section: s } = cells.find(grid(), b.node.id), box = cells.boxOfNode(s, b.node), from = across ? box.x : box.y, mid = across ? b.x + b.w / 2 : b.y + b.h / 2, gap = across ? b.w : b.h;
    const [p, q] = [b.n, b.n + 1].map((n) => cells.boxOfNode(s, b.node.kids[n])), low = across ? p.x : p.y, high = across ? q.x + q.w : q.y + q.h, list = [...[1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4].map((k) => low + (high - low) * k), ...stops(across, s.id).flatMap((v) => [v + gap / 2, v - gap / 2])];
    dragging(e, (l, dx, dy, free) => cells.slide(l, b.node.id, b.n, snap(mid + (across ? dx : dy), list, across, free) - from), () => { if (e.timeStamp - tapped < 400) divide((l) => { cells.even(l, b.node.id); }); tapped = e.timeStamp; });
  }
  function drawSide(e, s, side) {
    const across = side === 'left' || side === 'right', far = side === 'right' || side === 'bottom', list = stops(across, s.id), long = across ? about.width : about.height;
    dragging(e, (l, dx, dy, free) => {
      const q = l.find((o) => o.id === s.id), a = across ? s.x : s.y, b = a + (across ? s.w : s.h), v = snap(Math.max(0, Math.min(long, (far ? b : a) + (across ? dx : dy))), list, across, free);
      const [x, y] = far ? [a, Math.max(a + 24, v)] : [Math.min(b - 24, v), b];
      Object.assign(q, across ? { x, w: y - x } : { y: x, h: y - x });
    });
  }
  function moveSection(e, s, tap = () => pickPart(s.root.id)) {
    dragging(e, (l, dx, dy, free) => {
      const q = l.find((o) => o.id === s.id), to = (a, long, room2, list, across) => { const v = Math.max(0, Math.min(room2 - long, a)), one = snap(v, list, across, free); return one !== v ? one : snap(v + long, list, across, free) - long; };
      q.x = Math.max(0, Math.min(about.width - s.w, to(s.x + dx, s.w, about.width, stops(true, s.id), true)));
      q.y = Math.max(0, Math.min(about.height - s.h, to(s.y + dy, s.h, about.height, stops(false, s.id), false)));
    }, tap);
  }
  /** A click chooses a part. Dragging it onto another part changes their places. */
  function grabPart(e, b, s) {
    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType === 'touch' && part !== b.node.id) { follow(() => {}, (u) => { if (u.type === 'pointerup') pickPart(b.node.id); }); return; }
    const tap = () => { if (lastTap.id === b.node.id && e.timeStamp - lastTap.at < 400) { lastTap = {}; fillPart(b.node.id); } else { lastTap = { id: b.node.id, at: e.timeStamp }; pickPart(b.node.id); plates.querySelector('.part.on')?.focus({ preventScroll: true }); } };
    if (s.root === b.node) { moveSection(e, s, tap); return; } // a section that is not split moves as a whole
    const sx = e.clientX, sy = e.clientY;
    let goal = null, on = false;
    follow((m) => {
      if (!on && Math.hypot(m.clientX - sx, m.clientY - sy) < 6) return;
      on = true;
      const over = document.elementsFromPoint(m.clientX, m.clientY).find((o) => o.cell && o.cell !== b.node.id);
      goal = over?.cell ?? null;
      for (const o of plates.querySelectorAll('.part')) { o.classList.toggle('goal', o === over); o.classList.toggle('held', o.cell === b.node.id); }
    }, (u) => {
      if (!on) tap(); else if (goal && u.type === 'pointerup') divide((l) => { cells.trade(l, b.node.id, goal); return b.node.id; }); else paintParts();
    });
  }
  plates.addEventListener('pointerdown', (e) => {
    if (e.button || e.target !== plates) return;
    e.preventDefault();
    if (page.grid && page.grid.turn !== page.turn) return;
    const [fx, fy] = at(e), xs = stops(true), ys = stops(false), x1 = snap(fx, xs, true), y1 = snap(fy, ys, false);
    let box = null;
    mark2 = h('div', { className: 'part on' });
    plates.append(mark2);
    follow((m) => {
      guide.hidden = true;
      const [px, py] = at(m), x2 = snap(Math.max(0, Math.min(about.width, px)), xs, true, m.shiftKey), y2 = snap(Math.max(0, Math.min(about.height, py)), ys, false, m.shiftKey);
      box = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
      pct(mark2, box, about);
    }, (u) => {
      guide.hidden = true;
      mark2.remove();
      mark2 = null;
      if (u.type === 'pointerup' && box && box.w > 20 && box.h > 14) divide((l) => { const s = cells.section(box, 6 * MM); s.born = ids; l.push(s); return s.root.id; }); else pickPart(null);
    });
  });
  /** The tallest empty stretch of the page. */
  function space() {
    const edge = 15 * MM, boxes = [...things().list.map((t) => t.box), ...grid()].sort((a, b) => a.y - b.y);
    let y = edge, best = { y, h: 0 };
    for (const b of [...boxes, { y: about.height - edge + 12, h: 0 }]) { if (b.y - 12 - y > best.h) best = { y, h: b.y - 12 - y }; y = Math.max(y, b.y + b.h + 12); }
    return { x: edge, y: best.y, w: about.width - 2 * edge, h: best.h };
  }
  /** Words that can no longer be read on the new background of their part turn black or white. */
  function recolour(id) {
    const node = cells.find(grid(), id)?.node;
    if (!node) return;
    let any = false;
    for (const k of cells.every(node)) {
      const it = inside(k.id);
      if (it?.type !== 'text') continue;
      it.runs = it.runs.map((r) => { const color = readable(r.s.color, it); if (color === r.s.color) return r; any = true; return { ...r, s: { ...r.s, color } }; });
      if (any) { touch(it); parts.get(it.id).rich.render(); }
    }
    if (any) { commit(); draw(); }
  }
  /** Makes the letters smaller, all by the same amount, until the words fit their part. */
  function shrink(it, b) {
    const { node } = cells.find(grid(), it.cell), pad = Math.min(padOf(node), b.w * 0.25, b.h * 0.25), was = it.runs;
    for (let k = 0.97; k > 0.2 && boxOf(it, about.width).h > b.h - 2 * pad; k -= 0.03) { it.runs = was.map((r) => ({ ...r, s: { ...r.s, size: Math.round(r.s.size * k * 10) / 10 } })); touch(it); }
    parts.get(it.id).rich.render();
    place(it);
    settle2(structuredClone(grid()));
  }
  /** Puts a small section on what is there: in the middle of the given part, or of what is in sight. */
  function onTop(on) {
    const u = unit(), d = desk.getBoundingClientRect(), g = sheet.getBoundingClientRect(), sees = { x: 0, w: about.width, y: Math.max(0, (d.top - g.top) / u), h: 0 };
    sees.h = Math.min(about.height, (d.bottom - g.top) / u) - sees.y;
    const o = on ?? sees, y = Math.max(o.y, sees.y), tall = Math.min(o.y + o.h, sees.y + sees.h) - y, [top2, high] = tall > 30 ? [y, tall] : [o.y, o.h];
    const w = Math.max(24, Math.min(60 * MM, o.w * 0.6)), t = Math.max(24, Math.min(40 * MM, high * 0.6));
    let x = o.x + (o.w - w) / 2, y2 = top2 + (high - t) / 2;
    while (grid().some((s) => Math.abs(s.x - x) < 4 && Math.abs(s.y - y2) < 4) && y2 + t + 14 < about.height) { x += 14; y2 += 14; } // never exactly on another one
    x = Math.max(0, Math.min(about.width - w, x));
    y2 = Math.max(0, Math.min(about.height - t, y2));
    divide((l) => { const s = cells.section({ x, y: y2, w, h: t }, 6 * MM); s.born = ids; l.push(s); return s.root.id; });
  }
  function divideKey(e) {
    if (!part || e.ctrlKey || e.metaKey) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); cutOut(); return true; }
    if (e.key === 'Escape') { pickPart(cells.find(grid(), part).parent?.id ?? null); return true; }
    return false;
  }
  function idea(r, onclick) {
    const el = h('button', { type: 'button', className: 'idea', title: r.name, 'aria-label': r.name, onclick }), b = cells.measure(cells.section({ x: 2, y: 2, w: 40, h: 52 }, 3, r.make())).boxes;
    el.innerHTML = `<svg viewBox="0 0 44 56" aria-hidden="true"><rect class="paper" x=".5" y=".5" width="43" height="55" rx="2"/>${b.map((q) => `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="1"/>`).join('')}</svg>`;
    return el;
  }
  const ideas = (run) => h('div', { className: 'field' }, h('span', {}, 'Ready-made'), h('div', { className: 'ideas' }, cells.ready.map((r) => idea(r, () => run(r.make)))));
  function dividePanel() {
    const button = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t), note = (...t) => h('p', { className: 'status' }, ...t);
    if (!about) return [];
    if (page.grid && page.grid.turn !== page.turn) return [note('Turn the page back to change its sections.')];
    const list = grid(), now = part && cells.find(list, part), free = space();
    if (!now) {
      const whole = { x: 15 * MM, y: 15 * MM, w: about.width - 30 * MM, h: about.height - 30 * MM }, bare = !things().list.length, begin = (box, make) => divide((l) => { const s = cells.section(box, 6 * MM); s.born = ids; l.push(s); return make ? cells.shape(l, s.root.id, make) : s.root.id; });
      if (Math.min(about.width, about.height) < 250) Object.assign(whole, { x: 14, y: 14, w: about.width - 28, h: about.height - 28 });
      if (bare) return [note('Start with one section and split it, or pick a ready-made one. You can also drag on the page to draw a section.'), button('Divide the whole page', () => begin(whole), { className: 'main' }), ideas((make) => begin(whole, make))];
      return [note(list.length ? 'Click a part to split it, fill it or change its size. Drag the lines to move them. Drag on an empty place to draw one more section.' : 'Drag on an empty place on the page to draw a section. Then split it into parts and fill them.'), free.h > 40 && button('Add a section in the empty space', () => begin(free)), list.length > 0 && button('Add a box on top', () => onTop())];
    }
    const { node, section: s, path } = now, b = cells.boxOfNode(s, node), called = names(list), it = node.dir ? null : inside(node.id), alter = (more) => { divide((l) => { Object.assign(cells.find(l, node.id).node, more); }); if ('fill' in more) recolour(node.id); };
    const cut = (dir, name) => h('div', { className: 'field' }, h('span', {}, name), h('div', { className: 'toggles' }, [2, 3, 4].map((n) => button(String(n), () => divide((l) => cells.split(l, node.id, dir, n)), { 'aria-label': `${name}: ${n} parts` }))));
    const sized = (name, dir, long) => { const able = node === s.root || path.some((q) => q.dir === dir); return able && field(name, h('input', { type: 'number', min: 5, step: 1, value: mm(long), onchange: (e) => { const v = Number(e.target.value) * MM; if (v > 0) divide((l) => { const f = cells.find(l, node.id); if (f.parent) cells.resize(l, node.id, dir, v); else if (dir === 'across') { f.section.w = Math.max(24, Math.min(v, about.width)); f.section.x = Math.min(f.section.x, about.width - f.section.w); } else { f.section.h = Math.max(24, Math.min(v, about.height)); f.section.y = Math.min(f.section.y, about.height - f.section.h); } }); } })); };
    const gapped = (who, value, set) => field(who, h('input', { type: 'range', min: 0, max: 60, step: 1, value: Math.round(value), oninput: (e) => { const l = structuredClone(grid()); set(l, Number(e.target.value)); follow2(l); paintParts(l, true); }, onchange: (e) => divide((l) => { set(l, Number(e.target.value)); }) }));
    const out = [path.length > 0 && h('div', { className: 'path' }, path.map((q) => button(called.get(q.id), () => pickPart(q.id))))];
    if (it?.type === 'text' && boxOf(it, about.width).h > b.h + 2) out.push(h('div', { className: 'notice', role: 'status' }, h('p', {}, h('strong', {}, 'The words do not fit.'), ' Make this part bigger or the letters smaller.'), button('Make the letters fit', () => shrink(it, b))));
    out.push(cut('across', 'Split side by side'), cut('down', 'Split above and below'));
    if (!node.dir) out.push(h('div', { className: 'pair2' }, button(it?.type === 'text' ? 'Change words' : 'Write', () => fillPart(node.id, 'text')), button(it?.type === 'image' ? 'Change picture' : 'Add picture', () => fillPart(node.id, 'picture'))));
    if (!node.dir) {
      const num = (name, v) => h('input', { type: 'number', min: 1, max: 12, value: v, 'aria-label': name }), cols = num('Columns', 3), rows = num('Rows', 4), n = (i) => Math.max(1, Math.min(12, Math.round(Number(i.value)) || 1));
      out.push(h('div', { className: 'field' }, h('span', {}, 'Table: columns and rows'), h('div', { className: 'grid2' }, cols, rows, button('Make', () => { if (n(cols) * n(rows) > 1) divide((l) => cells.table(l, node.id, n(cols), n(rows))); }))));
    }
    out.push(h('div', { className: 'pair2' }, sized('Width in mm', 'across', b.w), sized('Height in mm', 'down', b.h)));
    const paint = h('input', { type: 'color', value: node.fill ?? '#ffffff', 'aria-label': 'Any colour', onchange: (e) => alter({ fill: e.target.value }) });
    const colours = h('div', { className: 'field' }, h('span', {}, 'Background'), h('div', { className: 'dots' }, FILLS.map((c) => { const d = h('button', { type: 'button', className: `dot${c ? '' : ' none'}`, 'aria-label': c ? `Background ${c}` : 'No background', title: c ?? 'None', 'aria-pressed': (node.fill ?? null) === c, onclick: () => alter({ fill: c }) }); if (c) d.style.background = c; return d; }), paint));
    out.push(colours);
    if (node.dir) {
      out.push(gapped('Space between', node.gap ?? s.gap, (l, v) => { const f = cells.find(l, node.id); f.node.gap = v; if (f.node.table) for (const k of f.node.kids) if (k.dir) k.gap = v; }), button('Make them equal', () => divide((l) => { cells.even(l, node.id); })),
        button(node.dir === 'across' ? 'Put them above each other' : 'Put them side by side', () => alter({ dir: node.dir === 'across' ? 'down' : 'across' })));
    } else {
      if (!it || it.type === 'slot') out.push(field('What goes in it', h('select', { onchange: (e) => alter({ takes: e.target.value }) }, KINDS.map(([k, name]) => h('option', { value: k, selected: k === node.takes }, name)))));
      if (it?.type === 'image' && it.whole) out.push(choice([[true, 'Fill the part'], [false, 'Whole picture']], it.fills, safely(async (fills) => { Object.assign(it, { fills }, await fitted(it.whole, it.slot, fills)); touch(it); const img = parts.get(it.id)?.el.querySelector('img'); if (img) img.src = it.url; settle2(structuredClone(grid())); })));
      if (it?.type !== 'image') out.push(h('div', { className: 'field' }, h('span', {}, 'Words stand at the'), choice([['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], node.at ?? 'top', (k) => alter({ at: k }))), gapped('Space inside', padOf(node), (l, v) => { cells.find(l, node.id).node.pad = v; }));
      out.push(ideas((make) => divide((l) => cells.shape(l, node.id, make))));
    }
    out.push(button('Add a box on top', () => onTop(b)), button(path.length ? 'Remove this part' : 'Remove this section', cutOut));
    return out;
  }

  // ---------- find and replace ----------
  const search = { text: '', next: '', exact: false, at: -1 };
  function finder() {
    const result = h('p', { className: 'status', role: 'status' });
    const find = h('input', { value: search.text, autocomplete: 'off', oninput: () => { search.text = find.value; search.at = -1; result.textContent = ''; } }), next = h('input', { value: search.next, autocomplete: 'off', oninput: () => { search.next = next.value; } });
    const exact = check('', 'Match capital letters');
    exact.firstChild.checked = search.exact;
    exact.firstChild.onchange = (e) => { search.exact = e.target.checked; search.at = -1; };
    const go = safely(async () => {
      const all = await matches();
      if (!all.length) { result.textContent = search.text ? 'Not found.' : ''; return; }
      search.at = (search.at + 1) % all.length;
      const m = all[search.at];
      if (m.page !== page) await show(m.page);
      sheet.querySelector('.found')?.remove();
      const el = h('div', { className: 'found' });
      const d = sizeAt(m.turn);
      pct(el, m.it ? boxOf(m.it, d.width) : m.block.box, d);
      layer(m.turn).append(el);
      el.scrollIntoView({ block: 'center', inline: 'center' });
      result.textContent = `${search.at + 1} of ${all.length}`;
    });
    find.onkeydown = next.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    const swap = (only) => safely(async () => {
      const all = await matches(), list = only ? all.slice(Math.max(0, search.at), Math.max(0, search.at) + 1) : all;
      if (!list.length) { result.textContent = search.text ? 'Not found.' : ''; return; }
      const made = new Map();
      for (const m of [...list].reverse()) {
        const key = m.it ?? m.block;
        if (!made.has(key)) { const it = m.it ?? fromPage(m.block, 'text', m.page); if (!m.it) { items.push(it); if (m.page === page) absorb(it); } made.set(key, it); }
        const it = made.get(key), chars = charsOf(it.runs), s = chars[m.at].s;
        chars.splice(m.at, search.text.length, ...search.next.split('').map((ch) => ({ ch, s })));
        it.runs = chars.length ? runsOf(chars) : [{ t: '', s }];
        if (!textOf(it).trim() && it.origin) it.type = 'gone';
        touch(it);
      }
      const places = new Set(list.map((m) => m.page));
      for (const p of places) if (p !== page) thumbs.delete(thumbKey(p));
      search.at = only ? search.at - 1 : -1;
      commit();
      await show(places.has(page) ? page : list[0].page);
      result.textContent = `${list.length} replaced${places.size > 1 ? ` on ${places.size} pages` : ''}.`;
    });
    return [field('Find', find), field('Replace with', next), exact, h('button', { type: 'button', onclick: go }, 'Find next'), h('div', { className: 'pair2' }, h('button', { type: 'button', onclick: swap(true) }, 'Replace'), h('button', { type: 'button', onclick: swap(false) }, 'Replace all')), result];
  }
  async function matches() {
    const out = [], fold = (t) => (search.exact ? t : t.replace(/[A-Z\u00c0-\u00de]/g, (c) => c.toLowerCase())), want = fold(search.text);
    if (!want) return out;
    for (const p of pages) {
      const a = await look(p), own2 = items.filter((i) => i.page === p.id), taken = new Set(own2.flatMap((i) => [...keysOf(i), ...keysOf(i.origin ?? {})]));
      const units = [...a.blocks.filter((b) => !keysOf(b).some((k) => taken.has(k))).map((block) => ({ block, turn: p.turn, y: block.y, text: textOf(block) })), ...own2.filter((i) => i.type === 'text').map((it) => ({ it, turn: it.turn, y: it.y, text: textOf(it) }))].sort((u, v) => u.y - v.y);
      for (const u of units) { if (u.it?.runs.some((r) => r.s.void)) continue; const t = fold(u.text); for (let i = t.indexOf(want); i >= 0; i = t.indexOf(want, i + want.length)) out.push({ ...u, page: p, at: i }); }
    }
    return out;
  }

  // ---------- saving ----------
  const real = () => items.filter((i) => !untouched(i) && !isEmpty(i) && !(i.type === 'link' && !i.url) && !(i.type === 'text' && !i.origin && !textOf(i).trim()));
  async function finish(say2) {
    choose(null);
    commit();
    const list = real(), plain = pages.length === state.doc.count && pages.every((p, i) => p.src === 0 && p.index === i);
    let doc, sheets;
    if (plain) { doc = await open(sources[0].bytes); sheets = doc.getPages(); } else {
      doc = await PDFDocument.create();
      const copies = new Map();
      for (const src of new Set(pages.map((p) => p.src))) { const use2 = pages.filter((p) => p.src === src), made = await copyPages(doc, await open(sources[src].bytes), use2.map((p) => p.index)); use2.forEach((p, i) => copies.set(p, made[i])); }
      sheets = pages.map((p) => doc.addPage(copies.get(p)));
    }
    for (const [i, p] of pages.entries()) {
      const its = list.filter((it) => it.page === p.id);
      if (its.length) { say2(`Saving page ${i + 1} of ${pages.length}`); }
      await applyKept(doc, sheets[i], its, items.filter((it) => it.page === p.id && (it.type !== 'link' || it.url)), p.grid);
      if (p.turn) sheets[i].setRotation(degrees((sheets[i].getRotation().angle + p.turn) % 360));
    }
    const bytes = await save(doc);
    saved = true;
    return bytes;
  }

  part = state.begin?.divide ?? null;
  use(part ? 'divide' : 'edit');
  undoB.disabled = redoB.disabled = true;
  drawStrip();
  const ready = (async () => {
    const found = state.begin ? null : await takenBack(0).catch((e) => { console.warn(e); return null; });
    if (off.signal.aborted) return;
    if (found) { giveBack(pages, found); past = [picture()]; here = 0; drawStrip(); }
    await show(page);
  })();
  return {
    ready, finish, layoutNow,
    /** How many empty boxes and example words are left. */
    left: () => items.filter(isEmpty).length,
    /** A picture file dropped on the page goes into the box under it. */
    async dropped(file, x, y) {
      const el = document.elementsFromPoint(x, y).map((e) => e.closest?.('.thing')).find(Boolean), it = mine().find((i) => parts.get(i.id)?.el === el);
      replacing = it && (it.type === 'slot' || it.whole) ? it : null;
      await placeImage(file);
    },
    changed: () => past.length > 1 && here > 0,
    edited() { saved = false; },
    kept() { saved = true; },
    unsaved: () => here > 0 && !saved,
    close() { off.abort(); stopFonts(); resized.disconnect(); seen.disconnect(); sources.slice(1).forEach((s) => s.view.loadingTask.destroy()); },
  };
}
