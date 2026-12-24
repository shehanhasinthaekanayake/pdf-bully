// A box of text on the page that can be typed in, where each part keeps its own style.
import { h } from './dom.js';
import { charsOf, cssOf, runsOf } from './words.js';

const ruler = document.createElement('canvas').getContext('2d');

export function richBox(item, { onInput, onRange }) {
  const box = h('div', { className: 'words', spellcheck: false, role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text on the page' });
  let styles = [], unit = 1, last = null, keep = item.runs.at(-1).s;

  function css(span, s) {
    const c = cssOf(s, item.origin?.fonts);
    Object.assign(span.style, { ...c, fontSize: `${s.size * unit}px`, color: s.void ? 'transparent' : s.color, letterSpacing: s.wide ? `${(s.wide - 0.26) * s.size * unit}px` : s.track ? `${s.track * s.size * unit}px` : '', textDecoration: [s.under && 'underline', s.strike && 'line-through'].filter(Boolean).join(' '), textDecorationColor: [s.under, s.strike].find((v) => typeof v === 'string') ?? '', backgroundColor: s.light ?? '' });
  }
  function render() {
    styles = [];
    const kids = item.runs.map((r) => { const span = h('span', {}, r.t); span.dataset.s = styles.push(r.s) - 1; css(span, r.s); return span; });
    if (item.runs.at(-1)?.t.endsWith('\n')) { const br = h('br'); br.dataset.end = ''; kids.at(-1).append(br); }
    box.replaceChildren(...kids);
  }
  /** Reads back what is in the box, whatever the browser did while typing. */
  function read() {
    const chars = [], used = new Set(), bare = new Map();
    // Only the first space of a tab stop is wide, not what is typed next to it.
    const plain = (s) => { if (!bare.has(s)) { const { wide, ...rest } = s; bare.set(s, rest); } return bare.get(s); };
    const visit = (node, s) => {
      if (node.nodeType === 3) { for (const ch of node.data.replace(/\u00a0/g, ' ').replace(/\r/g, '')) for (const c of ch.split('')) { chars.push({ ch: c, s: s.wide && (c !== ' ' || used.has(s)) ? plain(s) : s }); if (s.wide && c === ' ') used.add(s); } return; }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'BR') { if (node.dataset.end === undefined && !(node === box.lastChild && !chars.length)) chars.push({ ch: '\n', s }); return; }
      const mine = node.dataset.s === undefined ? s : styles[node.dataset.s] ?? s;
      for (const k of node.childNodes) visit(k, mine);
    };
    visit(box, keep);
    item.runs = chars.length ? runsOf(chars) : [{ t: '', s: keep }];
    keep = item.runs.at(-1).s;
  }
  const offsetOf = (node, at) => {
    const r = document.createRange();
    r.selectNodeContents(box);
    r.setEnd(node, at);
    const part = r.cloneContents();
    let n = 0;
    const count = (k) => { if (k.nodeType === 3) n += k.data.length; else if (k.tagName === 'BR') n += k.dataset.end === undefined ? 1 : 0; else k.childNodes.forEach(count); };
    part.childNodes.forEach(count);
    return n;
  };
  function range() {
    const s = getSelection();
    if (!s.rangeCount || !box.contains(s.anchorNode) || !box.contains(s.focusNode)) return null;
    const a = offsetOf(s.anchorNode, s.anchorOffset), b = offsetOf(s.focusNode, s.focusOffset);
    return [Math.min(a, b), Math.max(a, b)];
  }
  const spot = (n) => {
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let node, end = null;
    while ((node = walk.nextNode())) { if (n <= node.data.length) return [node, n]; n -= node.data.length; end = node; }
    return end ? [end, end.data.length] : [box, 0];
  };
  function select(a, b = a) {
    box.focus({ preventScroll: true });
    const s = getSelection();
    s.setBaseAndExtent(...spot(a), ...spot(b));
    last = [a, b];
  }
  function put(text) {
    const [a, b] = range() ?? last ?? [0, 0], chars = charsOf(item.runs), { wide, ...s } = chars[a - 1]?.s ?? chars[a]?.s ?? keep;
    chars.splice(a, b - a, ...text.split('').map((ch) => ({ ch, s })));
    item.runs = chars.length ? runsOf(chars) : [{ t: '', s: keep }];
    render();
    select(a + text.length);
    onInput();
  }
  /** Changes the style of the chosen words, or of all the text when no words are chosen. */
  function style(change) {
    const part = last && last[1] > last[0] ? last : null, focused = document.activeElement === box;
    const chars = charsOf(item.runs);
    const fresh = new Map(), next = (s) => { if (!fresh.has(s)) fresh.set(s, change(s)); return fresh.get(s); };
    if (chars.length) item.runs = runsOf(chars.map((c, i) => (!part || (i >= part[0] && i < part[1]) ? { ch: c.ch, s: next(c.s) } : c)));
    else item.runs = [{ t: '', s: next(keep) }];
    keep = item.runs.at(-1).s;
    render();
    if (focused && last) select(...last);
    onInput();
  }
  const watch = () => { const r = range(); if (r) { last = r; onRange?.(); } };
  box.addEventListener('focus', () => document.addEventListener('selectionchange', watch));
  box.addEventListener('blur', () => document.removeEventListener('selectionchange', watch));
  box.addEventListener('input', () => { read(); onInput(); });
  box.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') { e.preventDefault(); put('\n'); }
    if (/^format|^history/.test(e.inputType)) e.preventDefault();
  });
  box.addEventListener('paste', (e) => { e.preventDefault(); put(e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')); });
  box.addEventListener('drop', (e) => e.preventDefault());

  return {
    box, render, select, style, range,
    /** The style at the cursor, for the buttons at the side. */
    now() { const chars = charsOf(item.runs); return chars[last && last[1] > last[0] ? last[0] : Math.max(0, (last?.[0] ?? 1) - 1)]?.s ?? keep; },
    get chosen() { return !!last && last[1] > last[0]; },
    editable(on) { box.contentEditable = on ? 'true' : 'false'; if (!on) last = null; },
    /** Back to typing where the visitor was. */
    resume() { const end = charsOf(item.runs).length; select(...(last ?? [end, end])); },
    forget() { last = null; },
    /** Sizes the letters to the screen and puts the first line exactly where the PDF has it. */
    place(size, l, room) {
      unit = size;
      box.querySelectorAll('span[data-s]').forEach((span) => css(span, styles[span.dataset.s]));
      const first = item.runs[0].s, c = cssOf(first, item.origin?.fonts);
      ruler.font = `${c.fontStyle} ${c.fontWeight} ${l.max * unit}px ${c.fontFamily}`;
      const m = ruler.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent, tall = l.lead * unit;
      Object.assign(box.style, { fontFamily: c.fontFamily, fontSize: `${l.max * unit}px`, lineHeight: `${tall}px`, marginTop: `${l.up * unit - ((tall - up - down) / 2 + up)}px`,
        width: item.w ? `${item.w * unit + 1}px` : 'max-content', maxWidth: `${(item.w ?? room) * unit + 1}px`, minWidth: `${l.max * 0.5 * unit}px`, textAlign: item.auto ? 'start' : item.align, textIndent: `${(item.indent ?? 0) * unit}px` });
    },
  };
}
