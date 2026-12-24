// The font box: type a name or a language to find a font, or add a font file.
import { h } from './dom.js';
import { FAMILIES, addFonts, canLookInComputer, findFonts, fontName, installedFonts, recall, removeFont, useFont, useInstalled } from './type.js';

let count = 0;
/** onpick(key) runs once the font is ready. extra: choices shown first, as [key, name]. style(): what the font will be used for. */
export function fontPicker({ value = 'sans', onpick, extra = [], style = () => ({}), label = 'Font' }) {
  const id = `fonts-${++count}`, named = (key) => extra.find(([k]) => k === key)?.[1] ?? fontName(key);
  const input = h('input', { type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: false, 'aria-expanded': false, 'aria-controls': id, 'aria-autocomplete': 'list', 'aria-label': label, value: named(value), placeholder: 'Type a font or language' });
  const list = h('ul', { id, role: 'listbox', 'aria-label': 'Fonts' }), say = h('p', { className: 'status', role: 'status' }), bad = h('p', { className: 'error', role: 'alert' });
  const file = h('input', { type: 'file', multiple: true, hidden: true, accept: '.ttf,.otf,.ttc,.woff,.woff2', 'aria-label': 'Font file to add' });
  const hold = (e) => e.preventDefault(); // keeps the cursor in the box while a choice is clicked
  const addB = h('button', { type: 'button', onpointerdown: hold, onclick: () => file.click() }, 'Add a font file');
  const localB = canLookInComputer() && h('button', { type: 'button', onpointerdown: hold, onclick: () => work(async () => { say.textContent = 'Looking for your fonts. This can take a moment.'; const names = await installedFonts(); local = new Set(names); await show(input.value === named(value) ? '' : input.value); input.focus(); }) }, 'Show fonts on this computer');
  const pop = h('div', { className: 'fontlist', hidden: true }, list, h('div', { className: 'acts2' }, addB, localB));
  const el = h('div', { className: 'field fontpick' }, h('span', {}, label), input, pop, say, bad, file);
  let local = null, ticket = 0, now = -1, busy = false;

  const close = () => { pop.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  function mark(n) {
    const all = [...list.querySelectorAll('[role=option]')];
    all[now]?.setAttribute('aria-selected', 'false');
    now = all.length ? (n + all.length) % all.length : -1;
    if (now < 0) return;
    all[now].setAttribute('aria-selected', 'true');
    all[now].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', all[now].id);
  }
  async function show(text) {
    const mine = ++ticket;
    pop.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    bad.textContent = '';
    try {
      await recall();
      const found = await findFonts(text), want = text.trim().toLowerCase();
      if (mine !== ticket) return;
      const rows = [...extra.filter(([, n]) => n.toLowerCase().includes(want)).map(([key, name]) => ({ key, name })), ...found.list.filter((f) => f.own || FAMILIES[f.key])];
      if (local) rows.push(...[...local].filter((n) => n.toLowerCase().includes(want)).slice(0, want ? 40 : 400).map((name) => ({ key: `computer:${name}`, name, note: 'On this computer' })));
      if (found.alike) rows.push({ ...found.alike, note: `Looks like or replaces ${text.trim()}` });
      rows.push(...found.list.filter((f) => !f.own && !FAMILIES[f.key]));
      now = -1;
      list.replaceChildren(...rows.map((f, i) => h('li', { role: 'option', id: `${id}-${i}`, 'aria-selected': false, onpointerdown: hold, onclick: () => pick(f.key) }, h('span', {}, f.name, f.note && h('small', {}, f.note)),
        f.own && h('button', { type: 'button', 'aria-label': `Remove ${f.name}`, onpointerdown: hold, onclick: async (e) => { e.stopPropagation(); await removeFont(f.key); show(text); } }, 'Remove'))));
      if (!rows.length) list.append(h('li', { className: 'none' }, `No font found for "${text.trim()}". If you have it as a file, add it here.`));
      else if (want) mark(0);
    } catch (e) { if (mine === ticket) fail(e); }
  }
  const fail = (e) => { if (!e?.friendly) console.error(e); bad.textContent = e?.friendly ? e.message : 'The fonts could not be loaded. Check your internet and try again.'; };
  async function work(run) {
    if (busy) return;
    busy = true;
    bad.textContent = '';
    try { await run(); } catch (e) { fail(e); } finally { busy = false; say.textContent = ''; }
  }
  const settleOn = (key) => { value = key; input.value = named(key); close(); };
  function pick(key) {
    return work(async () => {
      close();
      if (key.startsWith('computer:')) { say.textContent = `Getting ${key.slice(9)}…`; key = await useInstalled(key.slice(9)); } else if (!extra.some(([k]) => k === key)) { say.textContent = `Getting ${named(key)}…`; await useFont(key, style()); }
      settleOn(key);
      onpick(key);
    }).then(() => { if (bad.textContent) input.value = named(value); });
  }
  input.addEventListener('focus', () => { input.select(); if (pop.hidden) show(''); });
  input.addEventListener('click', () => { if (pop.hidden) show(''); });
  input.addEventListener('input', (e) => { e.stopPropagation(); show(input.value); });
  input.addEventListener('blur', () => { close(); input.value = named(value); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (pop.hidden) show(''); else mark(now + (e.key === 'ArrowDown' ? 1 : now < 0 ? 0 : -1)); }
    if (e.key === 'Enter') { e.preventDefault(); const o = list.querySelectorAll('[role=option]')[now]; if (!pop.hidden && o) o.click(); }
    if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); e.preventDefault(); close(); input.value = named(value); }
  });
  for (const type of ['input', 'change']) file.addEventListener(type, (e) => e.stopPropagation());
  file.addEventListener('change', () => { const files = [...file.files]; file.value = ''; if (files.length) work(async () => { say.textContent = 'Adding your font…'; const { key, problem } = await addFonts(files); settleOn(key); onpick(key); if (problem) throw problem; }); });
  recall().then(() => { if (document.activeElement !== input) input.value = named(value); });
  return { el, set(key) { value = key; if (document.activeElement !== input) input.value = named(key); }, get value() { return value; } };
}

/** The same box for a form: the choice is sent along as `font`. */
export function fontField(style) {
  const kept = h('input', { type: 'hidden', name: 'font', value: 'sans' });
  const picker = fontPicker({ style, onpick(key) { kept.value = key; kept.dispatchEvent(new Event('input', { bubbles: true })); } });
  picker.el.append(kept);
  return picker.el;
}
