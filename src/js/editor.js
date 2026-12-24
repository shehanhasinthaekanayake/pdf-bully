// The page you can put things on. Sign, Edit, Redact, Crop and Fill form all use it.
// Every item keeps its place in points from the top left of the page as the visitor sees it.
import { h, iconButton } from './dom.js';
import { drawPage } from './view.js';
import { canvasFont, itemize, settle, useFont } from './type.js';

export const FONT = 'Arial, Helvetica, "Liberation Sans", "Noto Sans", system-ui, sans-serif';
const ruler = document.createElement('canvas').getContext('2d');

export function textSize(text, size) {
  ruler.font = `100px ${FONT}`;
  const lines = text.split('\n');
  return { w: Math.max(size * 0.6, ...lines.map((l) => ruler.measureText(l).width * size / 100)), h: lines.length * size * 1.2 };
}

export function pageEditor(state, stage, { draw = null, onSelect = () => {}, onPage = () => {}, single = false }) {
  const items = [];
  let page = 1, dims = null, chosen = null, ticket = 0;
  const sheet = h('div', { className: 'sheet' });
  const label = h('span', { role: 'status' });
  const back = iconButton('back', 'Previous page', () => show(page - 1)), next = iconButton('next', 'Next page', () => show(page + 1));
  if (state.doc.count > 1) stage.append(h('div', { className: 'pager acts' }, back, label, next));
  stage.append(sheet);

  const unit = () => sheet.clientWidth / dims.width; // screen pixels in one point
  const changed = () => state.changed();

  function place(item) {
    const { el } = item;
    Object.assign(el.style, { left: `${(item.x / dims.width) * 100}%`, top: `${(item.y / dims.height) * 100}%`, width: `${(item.w / dims.width) * 100}%`, height: `${(item.h / dims.height) * 100}%` });
    if (item.type === 'text') Object.assign(item.input.style, { fontSize: `${item.size * unit()}px`, color: item.color });
  }

  function choose(item) {
    if (chosen === item) return;
    chosen?.el.classList.remove('chosen');
    chosen = item;
    item?.el.classList.add('chosen');
    onSelect(item);
  }

  function clamp(item) {
    item.w = Math.min(item.w, dims.width);
    item.h = Math.min(item.h, dims.height);
    item.x = Math.max(0, Math.min(item.x, dims.width - item.w));
    item.y = Math.max(0, Math.min(item.y, dims.height - item.h));
  }

  function drag(e, item, resize) {
    if (e.button) return;
    e.stopPropagation();
    choose(item);
    const from = { x: e.clientX, y: e.clientY, ix: item.x, iy: item.y, w: item.w, h: item.h };
    const typing = e.target === item.input;
    let moved = false;
    if (!typing) e.preventDefault();
    const move = (m) => {
      const dx = (m.clientX - from.x) / unit(), dy = (m.clientY - from.y) / unit();
      if (!moved && Math.hypot(dx, dy) * unit() < 5) return;
      moved = true;
      if (typing) item.input.blur();
      if (resize) {
        item.w = Math.max(8, Math.min(from.w + dx, dims.width - item.x));
        item.h = item.keep ? (item.w * from.h) / from.w : Math.max(8, Math.min(from.h + dy, dims.height - item.y));
      } else { item.x = from.ix + dx; item.y = from.iy + dy; }
      clamp(item);
      place(item);
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      if (moved) changed();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  }

  function fit(item) {
    Object.assign(item, textSize(item.input.value || ' ', item.size));
    item.w += item.size * 0.3;
    if (item.el.isConnected) place(item);
  }

  function build(item) {
    const el = h('div', { className: `thing ${item.type}`, tabIndex: item.type === 'text' ? -1 : 0, role: 'group', 'aria-label': item.name });
    item.el = el;
    if (item.type === 'text') {
      item.input = h('textarea', { value: item.text, rows: 1, spellcheck: false, 'aria-label': 'Text on the page', oninput: () => { item.text = item.input.value; fit(item); changed(); }, onfocus: () => choose(item) });
      el.append(item.input);
    }
    if (item.type === 'image') el.append(h('img', { src: item.url, alt: '' }));
    if (item.type === 'ink') { el.innerHTML = `<svg viewBox="0 0 ${item.w} ${item.h}" preserveAspectRatio="none"><path d="${item.path}" stroke="${item.color}" stroke-width="${item.width}"/></svg>`; }
    if (item.fill) el.style.background = item.fill;
    if (item.blend) el.style.mixBlendMode = 'multiply';
    if (item.border) el.style.border = `2px solid ${item.border}`;
    el.append(iconButton('remove', `Remove ${item.name}`, () => remove(item)));
    if (item.type !== 'text' && item.type !== 'ink') el.append(h('span', { className: 'grip', onpointerdown: (e) => drag(e, item, true) }));
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('button, .grip')) drag(e, item, false); });
    el.addEventListener('focus', () => choose(item));
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      const step = e.shiftKey ? 10 : 2;
      const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (by) { item.x += by[0]; item.y += by[1]; clamp(item); place(item); changed(); e.preventDefault(); }
      if (e.key === 'Delete' || e.key === 'Backspace') { remove(item); e.preventDefault(); }
    });
  }

  function add(item) {
    if (single) for (const old of [...items]) remove(old);
    item.page ??= page;
    if (item.type === 'text') { item.text ??= ''; Object.assign(item, { w: 1, h: 1 }); }
    items.push(item);
    build(item);
    if (item.type === 'text') fit(item);
    if (item.x === undefined) { item.x = (dims.width - item.w) / 2; item.y = Math.max(0, (dims.height - item.h) / 2 + (items.length % 5) * 14); }
    if (item.page === page) { clamp(item); sheet.append(item.el); place(item); }
    choose(item);
    if (item.type === 'text') item.input.focus();
    changed();
    return item;
  }

  function remove(item) {
    items.splice(items.indexOf(item), 1);
    item.el.remove();
    if (chosen === item) choose(null);
    changed();
  }

  async function show(n) {
    if (n < 1 || n > state.doc.count) return;
    const mine = ++ticket;
    page = n;
    label.textContent = `Page ${n} of ${state.doc.count}`;
    back.disabled = n === 1;
    next.disabled = n === state.doc.count;
    choose(null);
    const base = (await state.doc.view.getPage(n)).getViewport({ scale: 1 });
    const canvas = await drawPage(state.doc.view, n, { width: Math.min(1600, 1.5 * Math.max(700, stage.clientWidth)) });
    if (mine !== ticket) return;
    dims = { width: base.width, height: base.height };
    // Tall pages are narrowed so a whole page fits on the screen.
    sheet.style.maxWidth = `${Math.min(900, Math.max(320, innerHeight * 0.95) * (dims.width / dims.height))}px`;
    sheet.replaceChildren(canvas, ...items.filter((i) => i.page === n).map((i) => i.el));
    items.filter((i) => i.page === n).forEach((i) => { clamp(i); place(i); });
    await onPage(n, dims, sheet);
  }

  // Drawing on an empty part of the page: a box, or a pen line.
  let mode = draw;
  sheet.addEventListener('pointerdown', (e) => {
    if (!dims || e.button || e.target.closest('.thing, input, select, textarea')) return;
    choose(null);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!mode) return;
    e.preventDefault();
    const r = sheet.getBoundingClientRect();
    const at = (m) => [Math.max(0, Math.min(dims.width, (m.clientX - r.left) / unit())), Math.max(0, Math.min(dims.height, (m.clientY - r.top) / unit()))];
    const [x, y] = at(e);
    const points = [[x, y]];
    const ghost = h('div', { className: `ghost ${mode.type}` });
    if (mode.type === 'ink') ghost.innerHTML = `<svg viewBox="0 0 ${dims.width} ${dims.height}"><path stroke="${mode.make().color}" stroke-width="${mode.make().width}"/></svg>`;
    sheet.append(ghost);
    const pct = (v, all) => `${(v / all) * 100}%`;
    const move = (m) => {
      const p = at(m);
      points.push(p);
      if (mode.type === 'ink') ghost.querySelector('path').setAttribute('d', `M${points.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}`);
      else Object.assign(ghost.style, { left: pct(Math.min(x, p[0]), dims.width), top: pct(Math.min(y, p[1]), dims.height), width: pct(Math.abs(p[0] - x), dims.width), height: pct(Math.abs(p[1] - y), dims.height) });
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      ghost.remove();
      const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
      const pad = mode.type === 'ink' ? mode.make().width : 0;
      const box = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad };
      if (mode.type === 'ink') {
        if (points.length < 3) return;
        box.w = Math.max(...xs) + pad - box.x; box.h = Math.max(...ys) + pad - box.y;
        box.path = `M${points.map((q) => `${(q[0] - box.x).toFixed(1)} ${(q[1] - box.y).toFixed(1)}`).join('L')}`;
      } else {
        const last = points.at(-1);
        Object.assign(box, { x: Math.min(x, last[0]), y: Math.min(y, last[1]), w: Math.abs(last[0] - x), h: Math.abs(last[1] - y) });
        if (box.w < 4 || box.h < 4) return;
      }
      add({ ...mode.make(), type: mode.type, ...box });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  });

  const setMode = (m) => { mode = m; sheet.classList.toggle('drawing', !!m); };
  setMode(draw);
  const watch = new ResizeObserver(() => { if (dims) items.filter((i) => i.page === page && i.el.isConnected).forEach(place); });
  watch.observe(sheet);
  const ready = show(1);
  return { items, add, remove, show, setMode, ready, refresh: (i) => { if (i.type === 'text') fit(i); else place(i); }, get page() { return page; }, get dims() { return dims; }, get chosen() { return chosen; } };
}

/** A pad to write a signature on. Gives a see-through PNG cut to the ink, or null when empty. */
export function signaturePad() {
  const canvas = h('canvas', { className: 'pad', width: 900, height: 340, 'aria-label': 'Draw your signature here', role: 'img' });
  const g = canvas.getContext('2d');
  let used = false, last = null;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height)]; };
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); last = at(e); });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    for (const m of e.getCoalescedEvents?.() ?? [e]) {
      const p = at(m);
      Object.assign(g, { lineWidth: 6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#14263a' });
      g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke();
      last = p;
    }
    used = true;
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { last = null; });
  return { canvas, clear() { g.clearRect(0, 0, canvas.width, canvas.height); used = false; }, get: () => (used ? trim(canvas) : null) };
}

export async function writtenName(name, family) {
  if (family) { await useFont(family); await settle(() => itemize(name, { family })); }
  const c = h('canvas', { width: 1400, height: 400 });
  const g = c.getContext('2d');
  g.font = family ? canvasFont({ family }, 150) : '150px "Segoe Script", "Brush Script MT", "Snell Roundhand", "Apple Chancery", "URW Chancery L", cursive';
  g.fillStyle = '#14263a';
  g.textBaseline = 'middle';
  g.fillText(name, 40, 200, 1320);
  return trim(c);
}

function trim(canvas) {
  const { width, height } = canvas;
  const d = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let x1 = width, y1 = height, x2 = 0, y2 = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (d[(y * width + x) * 4 + 3] > 20) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
  if (x2 <= x1) return null;
  const out = h('canvas', { width: x2 - x1 + 9, height: y2 - y1 + 9 });
  out.getContext('2d').drawImage(canvas, 4 - x1, 4 - y1);
  return out;
}
