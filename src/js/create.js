// Create PDF: choose a page size and a layout, or start with a page to divide. Everything after that happens in the editor (studio.js).
import { PDFDocument } from '@cantoo/pdf-lib';
import { h, field } from './dom.js';
import { save } from './ops.js';
import { openView } from './view.js';
import { layout as linesOf } from './words.js';
import { builtIn, cssFamily, recall } from './type.js';
import { UserError } from './errors.js';
import { section } from './parts.js';
import { PAPERS, MM, fitting, madeFor, blank } from '../layouts.mjs';

// ---------- layouts the visitor saved, kept in their browser ----------

const store = (mode, work) => new Promise((resolve, reject) => {
  const no = () => reject(new UserError('Your layouts cannot be saved here. Check that this is not a private window.'));
  let ask;
  try { ask = indexedDB.open('create-pdf', 1); } catch { no(); return; }
  ask.onupgradeneeded = () => ask.result.createObjectStore('layouts', { keyPath: 'id', autoIncrement: true });
  ask.onerror = no;
  ask.onsuccess = () => {
    const db = ask.result, t = db.transaction('layouts', mode), got = work(t.objectStore('layouts'));
    t.oncomplete = () => { db.close(); resolve(got.result); };
    t.onerror = t.onabort = () => { db.close(); no(); };
  };
});
export const keepLayout = (l) => store('readwrite', (s) => s.add(l));
const kept = () => store('readonly', (s) => s.getAll()).catch(() => []);
const forget = (id) => store('readwrite', (s) => s.delete(id));

/** The PDF that a layout starts from: empty pages of the right size. */
export async function emptyPdf(l) {
  const doc = await PDFDocument.create();
  for (const p of l.pages) doc.addPage([p.width, p.height]);
  const bytes = await save(doc), view = await openView(bytes);
  return { file: { name: `${l.name}.pdf`, size: bytes.length }, bytes, view, count: l.pages.length, close: () => view.loadingTask.destroy() };
}

// ---------- small pictures of layouts ----------

const NS = 'http://www.w3.org/2000/svg';
const draw = (tag, props, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, v); el.append(...kids); return el; };
function sketch(p) {
  const turned = (p.turn ?? 0) % 180 !== 0, svg = draw('svg', { viewBox: `0 0 ${p.width} ${p.height}`, class: 'sketch', 'aria-hidden': 'true', style: `aspect-ratio: ${p.width} / ${p.height}; ${p.width > p.height ? 'width: 100%' : 'height: 100%'}` });
  svg.append(draw('rect', { width: p.width, height: p.height, fill: '#fff' }));
  for (const it of turned ? [] : p.items) {
    if (it.type === 'slot') svg.append(draw('rect', { x: it.x, y: it.y, width: it.w, height: it.h, class: `slotted ${it.takes}` }));
    else if (it.type === 'shape' && it.shape === 'ellipse') svg.append(draw('ellipse', { cx: it.x + it.w / 2, cy: it.y + it.h / 2, rx: it.w / 2, ry: it.h / 2, fill: it.fill || 'none', stroke: it.color, 'stroke-width': it.width }));
    else if (it.type === 'shape') svg.append(it.shape === 'rect' ? draw('rect', { x: it.x, y: it.y, width: it.w, height: it.h, fill: it.fill || 'none', stroke: it.color, 'stroke-width': it.width }) : draw('line', { x1: it.x, y1: it.y, x2: it.x + it.w, y2: it.y + it.h, stroke: it.color, 'stroke-width': it.width }));
    else if (it.type === 'image') svg.append(draw('rect', { x: it.x, y: it.y, width: it.w, height: it.h, fill: '#9fb6cd' }));
    else if (it.type === 'text') for (const l of linesOf(it, p.width).lines) for (const part of l.parts) if (part.text.trim()) svg.append(draw('text', { x: it.x + part.x, y: it.y + l.y, fill: part.s.color, 'font-size': part.s.size, 'font-weight': part.s.bold ? 700 : 400, 'font-style': part.s.italic ? 'italic' : 'normal', 'font-family': cssFamily(part.s.family) }, part.text));
  }
  return svg;
}

// ---------- the first screen ----------

const last = { paper: 'a4', wide: false, width: 210, height: 297 }; // stays while the page is open
function paperSize() {
  const [, , a, b] = PAPERS.find(([k]) => k === last.paper) ?? [0, 0, last.width * MM, last.height * MM];
  if (last.paper === 'own') return [a, b];
  return last.wide ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
}
function paperFields(changed) {
  const size = h('select', { onchange: () => { last.paper = size.value; if (size.value === 'slide' || size.value === 'card') { last.wide = true; way.value = 'wide'; } own.hidden = size.value !== 'own'; wayField.hidden = !own.hidden; changed(); } }, [...PAPERS, ['own', 'Your own size']].map(([k, name]) => h('option', { value: k, selected: k === last.paper }, name)));
  const way = h('select', { onchange: () => { last.wide = way.value === 'wide'; changed(); } }, h('option', { value: 'tall', selected: !last.wide }, 'Upright'), h('option', { value: 'wide', selected: last.wide }, 'Sideways'));
  const number = (name, key) => field(name, h('input', { type: 'number', min: 30, max: 1500, value: last[key], oninput: (e) => { const v = Number(e.target.value); if (v >= 30 && v <= 1500) { last[key] = v; changed(); } } }));
  const own = h('div', { className: 'pair2', hidden: last.paper !== 'own' }, number('Width in mm', 'width'), number('Height in mm', 'height')), wayField = field('Direction', way);
  wayField.hidden = last.paper === 'own';
  return [field('Page size', size), wayField, own];
}

const card = (name, art, onclick, more) => h('li', { className: 'item' }, h('button', { type: 'button', className: 'thumb', 'aria-label': name, onclick }, art), h('p', { className: 'name' }, name), more);

/** A page that is one big part, ready to be divided in the editor. */
function divided(w, t) {
  const edge = Math.min(w, t) < 250 ? 14 : 15 * MM, box = { x: edge, y: edge, w: w - 2 * edge, h: t - 2 * edge }, s = section(box, 6 * MM), l = blank(w, t);
  Object.assign(l.pages[0], { items: [{ type: 'slot', ...box, takes: 'any', cell: s.root.id }], grid: { turn: 0, list: [s] } });
  return { ...l, divide: s.root.id };
}

/** Lists of layouts to pick from. pick gets a layout. own: starts a page to divide. */
async function shelves(pick, own, fail) {
  await builtIn();
  const ready = h('ul', { className: 'grid layouts' }), mine = h('ul', { className: 'grid layouts' }), saved = h('section', { hidden: true }, h('h2', {}, 'Your layouts'), mine);
  const fill = () => {
    const [w, t] = paperSize(), plus = h('span', { className: 'plus', 'aria-hidden': 'true' });
    plus.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 9h16M11 9v11"/></svg>';
    ready.replaceChildren(card('Blank page', sketch(blank(w, t).pages[0]), () => pick(blank(...paperSize()))), ...(own ? [card('Make your own layout', plus, own)] : []),
      ...fitting(w, t).map((l) => { const [a, b] = l.wide && last.paper !== 'own' ? [Math.max(w, t), Math.min(w, t)] : [w, t], made = madeFor(l, a, b); return card(l.name, sketch(made.pages[0]), () => pick(madeFor(l, a, b))); }));
  };
  const list = async () => {
    const all = await kept();
    if (JSON.stringify(all).includes('"own:')) await recall(); // fonts the visitor added
    saved.hidden = !all.length;
    mine.replaceChildren(...all.reverse().map((l) => card(l.name, sketch(l.pages[0]), () => pick(l), h('div', { className: 'acts' }, h('button', { type: 'button', className: 'plain', 'aria-label': `Delete ${l.name}`, onclick: async () => { if (!confirm(`Delete the layout "${l.name}"?`)) return; try { await forget(l.id); await list(); } catch (e) { fail(e); } } }, 'Delete')))));
  };
  fill();
  await list();
  return { fill, el: [saved, h('section', {}, h('h2', {}, 'Start with'), ready)] };
}

export async function firstScreen(app, { open, fail, limit, problem }) {
  const lists = await shelves(open, () => open(divided(...paperSize())), fail);
  app.replaceChildren(h('div', { className: 'begin' }, h('div', { className: 'papers' }, paperFields(lists.fill)), h('p', { className: 'error', role: 'alert' }, problem), ...lists.el, h('p', { className: 'limit' }, limit)));
}

/** A window over the editor for adding a page with a layout. Gives the layout, or null. */
export async function askLayout(fail) {
  const lists = await shelves((l) => { got = l; dialog.close(); }, null, fail);
  let got = null;
  const dialog = h('dialog', { className: 'pickone', 'aria-label': 'Add a page with a layout' }, h('div', { className: 'papers' }, paperFields(lists.fill), h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancel')), ...lists.el);
  document.body.append(dialog);
  dialog.showModal();
  await new Promise((r) => dialog.addEventListener('close', r, { once: true }));
  dialog.remove();
  return got;
}
