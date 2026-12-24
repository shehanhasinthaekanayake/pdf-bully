import { UserError } from './errors.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

const ICONS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', turn: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4', remove: 'M6 6l12 12M18 6 6 18',
};
export function iconButton(icon, label, onclick) {
  const b = h('button', { type: 'button', title: label, 'aria-label': label, onclick });
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  return b;
}

export const toBlob = (canvas, type, quality) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new UserError('This page is too large to save this sharp. Try a lower sharpness.'))), type, quality));

export const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

export const field = (label, input, hint) => h('label', { className: 'field' }, label, input, hint && h('small', {}, hint));
export const select = (name, options, value) => h('select', { name }, options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));
export const radios = (name, title, options, value) => h('fieldset', {}, h('legend', {}, title), options.map(([v, text, hint]) =>
  h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value }), h('span', {}, text, hint && h('small', {}, hint)))));
export const check = (name, text) => h('label', { className: 'check' }, h('input', { type: 'checkbox', name }), text);
