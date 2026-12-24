// The screens of five less common tools: split and name, colour pages, old Sinhala and Tamil fonts, missing pages, and totals.
import { openView } from './view.js';
import * as ops from './ops.js';
import { h, field, select, radios, check } from './dom.js';
import { pageEditor } from './editor.js';
import { wordsOn } from './compare.js';
import { textIn, withoutLabel, group, fileName, unique, ranges } from './names.js';
import { colourOf, sort } from './colour-pages.js';
import { readPieces, guess, convert, fix, KINDS } from './old-fonts.js';
import { checkPages } from './page-check.js';
import { checkTotals } from './totals.js';
import { extract } from './extract.js';
import { LANGUAGES } from './ocr.js';
import { UserError } from './errors.js';

const SCAN = 'No text found. This PDF is probably a scan, so use Make scan searchable on it first.';

/** help: what app.js shares with these tools. */
export function rareTools({ pdf, base, plural, message, pageCards, lazyPage, textStage, textResult, save, fits, type }) {
  /** Starts slow reading once, as soon as the file is within the limit. It stops when the visitor picks another file. */
  function begin(state, work) {
    if (state.begun || !fits(state)) return;
    state.begun = true;
    let stopped = false;
    const { closeChanges } = state;
    state.closeChanges = () => { stopped = true; closeChanges?.(); };
    work(() => stopped).catch((e) => { if (!stopped) { state.say(''); state.fail(message(e)); } });
  }

  const list = (state, rows) => rows.map(({ text, pages }) => {
    const pics = pages.map((i) => { const box = h('div', { className: 'thumb', role: 'img', 'aria-label': `Page ${i + 1} of the file` }); lazyPage(box, state.doc, i + 1); return h('div', { className: 'item' }, box, h('p', { className: 'name' }, `Page ${i + 1} of the file`)); });
    return h('li', {}, h('p', {}, text), h('div', { className: 'pics' }, pics));
  });

  // ---------- split and name ----------

  function showNames(state) {
    const { cut } = state;
    state.inputs = cut.map((g) => h('input', { value: g.title, maxLength: 120, autocomplete: 'off', spellcheck: false, 'aria-label': `Name of the file with ${g.pages.length > 1 ? 'pages' : 'page'} ${ranges(g.pages)}`, oninput: state.stale }));
    state.names.replaceChildren(...(cut.length ? [h('h2', {}, plural(cut.length, 'file')), h('p', {}, 'Check the names. You can change any of them.'),
      h('ol', {}, cut.map((g, i) => h('li', {}, state.inputs[i], h('span', {}, `${g.pages.length > 1 ? 'pages' : 'page'} ${ranges(g.pages)}`))))] : []));
  }

  async function readNames(state, how) {
    const mine = state.ticket = (state.ticket ?? 0) + 1;
    const [b] = state.editor.items;
    state.cut = null;
    if (!b) { state.names.replaceChildren(); state.changed(); return; }
    const { view, count } = state.doc;
    const first = (await view.getPage(b.page)).getViewport({ scale: 1 });
    const box = { x: b.x / first.width, y: b.y / first.height, w: b.w / first.width, h: b.h / first.height };
    state.words ??= [];
    const texts = [];
    let letters = 0;
    for (let n = 1; n <= count; n++) {
      if (!state.words[n]) {
        if (n % 5 === 1) state.say(`Reading page ${n} of ${count}`);
        const { width, height } = (await view.getPage(n)).getViewport({ scale: 1 });
        state.words[n] = { width, height, list: await wordsOn(view, n) };
      }
      if (mine !== state.ticket) return;
      letters += state.words[n].list.length;
      texts.push(textIn(state.words[n].list, box, state.words[n]));
    }
    if (!letters) throw new UserError(SCAN);
    const names = withoutLabel(texts);
    if (!names.some(Boolean)) throw new UserError('There are no words in this box. Draw it again round a name or number.');
    const groups = group(names, how), titles = unique(groups.map((g) => fileName(g.name) || `page ${ranges(g.pages.slice(0, 1))}`));
    groups.forEach((g, i) => { g.title = titles[i]; });
    state.cut = groups;
    state.empty = names.filter((t) => !t).length;
    showNames(state);
    state.changed();
  }

  // ---------- colour pages ----------

  const money = (n) => n.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const price = (v) => { const n = Number(String(v ?? '').replace(/,/g, '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
  const chosen = (state) => sort(state.pages.map((p) => p.on), !!state.values().both);

  function showColour(state) {
    if (!state.shares) return;
    const names = state.cards.names ??= [...state.grid.querySelectorAll('.name')];
    const moved = new Set(chosen(state).colour);
    state.pages.forEach((p, i) => { const partner = !p.on && moved.has(i) ? `goes with page ${i % 2 ? i : i + 2}` : null; names[i].textContent = `Page ${i + 1}, ${partner ?? (p.on ? 'colour' : 'black and white')}`; });
    const v = state.values(), { colour, plain } = chosen(state), [a, b] = [price(v.colour), price(v.plain)];
    const rows = [h('p', {}, h('strong', {}, `${plural(colour.length, 'colour page')}, ${plain.length} black and white.`)), colour.length ? h('p', {}, `Colour: ${ranges(colour)}`) : null];
    if (a || b) {
      const both = colour.length * a + plain.length * b, all = state.doc.count * a;
      rows.push(h('p', {}, `Cost: ${money(both)}`));
      if (all > both) rows.push(h('p', {}, `All in colour would be ${money(all)}, so you save ${money(all - both)}.`));
    }
    state.sums.replaceChildren(...rows.filter(Boolean));
  }

  return {
    'split-and-name-pdf': {
      edit: true, button: 'Split and name',
      label: (state) => (state.cut?.length > 1 ? `Make ${state.cut.length} files` : 'Split and name'),
      setup(state, stage, form) {
        form.append(h('p', { className: 'status' }, 'Drag a box round the name or number. Make it wide enough for the longest one.'),
          radios('how', 'Start a new file', [['change', 'When the name changes', 'Pages that follow with the same name, or no name, stay together'], ['same', 'For each name', 'Also collects pages that are not next to each other'], ['every', 'On every page']], 'change'),
          field('Add to every file name', h('input', { name: 'extra', maxLength: 60, autocomplete: 'off', placeholder: 'March 2026' }), 'You can leave this empty.'));
        const again = () => { state.at = null; state.changed(); };
        form.addEventListener('change', (e) => { if (e.target.name === 'how') again(); });
        const place = h('div');
        state.names = h('div', { className: 'names' });
        stage.append(place, state.names);
        state.editor = pageEditor(state, place, { single: true, draw: { type: 'box', make: () => ({ name: 'name box', border: '#174f8a' }) } });
        state.closeChanges = () => { state.ticket = -1e9; };
        return state.editor.ready;
      },
      ready: (state) => (!state.editor?.items.length ? 'Drag a box round the name on one page.' : state.cut ? true : 'Reading the names…'),
      changed(state) {
        if (!state.editor || !fits(state)) return;
        const [b] = state.editor.items, { how } = state.values();
        const at = b ? [b.page, b.x, b.y, b.w, b.h, how].join() : '';
        if (at === (state.at ?? '')) return;
        state.at = at;
        state.cut = null;
        readNames(state, how).catch((e) => { state.names.replaceChildren(); state.say(''); state.fail(message(e)); });
      },
      async run(state, v, say) {
        const extra = v.extra.trim();
        const names = unique(state.cut.map((g, i) => fileName(`${state.inputs[i].value.trim() || g.title}${extra ? ` ${extra}` : ''}`) || g.title));
        const parts = await ops.split(state.doc.bytes, state.cut.map((g) => g.pages), (i, n) => say(`Making file ${i} of ${n}`));
        return { files: parts.map((bytes, i) => pdf(`${names[i]}.pdf`, bytes)), zipName: `${base(state.doc.file.name)}-by-name.zip`,
          note: `${plural(parts.length, 'file')} made.${state.empty ? ` ${plural(state.empty, 'page')} had no words in the box, so check ${state.empty === 1 ? 'it' : 'them'}.` : ''}` };
      },
    },

    'find-colour-pages': {
      edit: true, button: 'Save as two files',
      setup(state, stage, form) {
        const number = (name) => h('input', { name, inputMode: 'decimal', maxLength: 12, autocomplete: 'off' });
        form.append(field('What counts as colour', select('least', [['any', 'Any colour'], ['some', 'More than a small logo'], ['much', 'Large coloured areas']], 'any')),
          state.doc.count > 1 && check('both', 'Printing on both sides of the paper'),
          h('div', { className: 'pair2' }, field('Price of a colour page', number('colour')), field('Price of a black and white page', number('plain'))));
        state.sums = h('div', { className: 'sums', role: 'status' });
        state.grid = h('div');
        stage.append(state.sums, h('p', { className: 'status' }, 'Pages with a blue frame go in the colour file. Press a page to change it.'), state.grid);
        state.cards = pageCards(state, state.grid, 'pick');
        state.mark = () => { const least = { any: 0, some: 0.01, much: 0.1 }[state.values().least]; state.pages.forEach((p, i) => { p.on = state.shares[i] > least; }); state.cards.refresh(); };
        form.addEventListener('input', (e) => { if (!state.shares) return; if (e.target.name === 'least') state.mark(); else showColour(state); });
      },
      ready: (state) => (state.shares ? true : 'Looking for colour…'),
      changed(state) {
        if (!state.grid) return;
        showColour(state);
        begin(state, async (stopped) => {
          const { view, count } = state.doc, shares = [];
          for (let n = 1; n <= count; n++) {
            state.say(`Looking at page ${n} of ${count}`);
            shares.push(await colourOf(view, n));
            if (stopped()) return;
          }
          state.shares = shares;
          state.mark();
        });
      },
      async run(state) {
        const { colour, plain } = chosen(state), name = base(state.doc.file.name);
        if (!colour.length || !plain.length) return { files: [], title: colour.length ? 'Every page has colour.' : 'No page has colour.', note: 'There is nothing to separate, so you can print the whole PDF one way.' };
        const [a, b] = await ops.split(state.doc.bytes, [colour, plain]);
        return { files: [pdf(`${name}-colour.pdf`, a), pdf(`${name}-black-and-white.pdf`, b)], zipName: `${name}-for-printing.zip`, note: `${plural(colour.length, 'page')} in the colour file and ${plain.length} in the other.` };
      },
    },

    'fix-sinhala-tamil-fonts': {
      button: 'Convert text',
      setup(state, stage, form) {
        state.fonts = h('div', { className: 'fonts' });
        form.append(state.fonts);
        textStage(state, stage);
      },
      ready: (state) => (!state.kinds ? 'Looking at the letters…' : [...state.kinds.values()].some((k) => k !== 'none') || 'Choose the kind of letters first.'),
      changed(state) {
        if (!state.fonts) return;
        begin(state, async (stopped) => {
          const { fonts, pages } = await readPieces(state.doc.view, state.say, stopped);
          if (stopped()) return;
          if (!fonts.size) throw new UserError('No text found. This PDF is probably a scan, so use Scan to text instead.');
          state.pieces = pages;
          state.kinds = new Map([...fonts].map(([name, text]) => [name, guess(name, text)]));
          const row = ([name, text]) => {
            const sample = h('small', {}), pick = select('', KINDS, state.kinds.get(name));
            pick.removeAttribute('name');
            const show = () => { sample.textContent = [...convert(text, pick.value).replace(/\s+/g, ' ').trim()].slice(0, 70).join(''); };
            pick.addEventListener('change', () => { state.kinds.set(name, pick.value); show(); state.changed(); });
            show();
            return h('label', { className: 'field' }, name, pick, sample);
          };
          const old = [...fonts].filter(([n]) => state.kinds.get(n) !== 'none'), rest = [...fonts].filter(([n]) => state.kinds.get(n) === 'none');
          state.fonts.replaceChildren(h('p', { className: 'status' }, old.length ? 'Check that the small sample under each font reads correctly. If not, choose another kind.' : 'We did not find old Sinhala or Tamil letters. If the text looks wrong when you copy it, choose the kind here.'), ...old.map(row),
            ...(rest.length ? [old.length ? h('details', {}, h('summary', {}, 'Other fonts in this PDF'), ...rest.map(row)) : h('div', {}, rest.map(row))] : []));
          state.changed();
        });
      },
      async run(state) {
        const pages = fix(state.pieces, state.kinds);
        return textResult(state, pages, 'Read it through once against the PDF, above all names and numbers.');
      },
    },

    'find-missing-pages': {
      edit: true, button: 'Check pages',
      setup(state, stage, form) {
        form.append(field('Language of the text', select('lang', LANGUAGES, 'eng'), 'Only matters for scans.'));
        state.show = h('div', { className: 'changes' });
        state.grid = h('div');
        stage.append(state.show, state.grid);
        state.cards = pageCards(state, state.grid, 'show');
      },
      changed(state) { state.show?.replaceChildren(); if (state.grid) state.grid.hidden = false; },
      async run(state, v, say) {
        const { list: found, numbered, turns } = await checkPages(state.doc.view, v.lang, say);
        const seen = numbered ? `Page numbers were read on ${numbered} of ${plural(state.doc.count, 'page')}.` : 'No page numbers were found, so missing pages could not be checked. Repeated, upside-down and empty pages were.';
        const fixable = turns.some(Boolean);
        return { files: [], title: found.length ? `${plural(found.length, 'thing')} to check.` : 'No problems found.', note: seen,
          extra: fixable ? h('button', { type: 'button', onclick: async (e) => {
            const b = e.currentTarget;
            b.disabled = true;
            try { save(pdf(`${base(state.doc.file.name)}-turned.pdf`, await ops.arrange(state.doc.bytes, turns.map((turn, index) => ({ index, turn }))))); } catch (err) { state.fail(message(err)); }
            b.disabled = false;
          } }, 'Save with pages the right way up') : null,
          after() { if (!found.length) return; state.show.replaceChildren(h('ol', { className: 'findings' }, list(state, found))); state.grid.hidden = true; state.show.scrollIntoView({ block: 'nearest' }); } };
      },
    },

    'check-invoice-totals': {
      edit: true, button: 'Check the sums',
      setup(state, stage) {
        state.show = h('div', { className: 'changes' });
        state.grid = h('div');
        stage.append(state.show, state.grid);
        pageCards(state, state.grid, 'show');
      },
      changed(state) { state.show?.replaceChildren(); if (state.grid) state.grid.hidden = false; state.closeChanges?.(); state.closeChanges = null; },
      async run(state, v, say) {
        const { view, count } = state.doc, pages = [];
        for (let n = 1; n <= count; n++) {
          say(`Reading page ${n} of ${count}`);
          const page = await view.getPage(n);
          pages.push(await extract(page));
          page.cleanup();
        }
        if (!pages.some((p) => p.runs.some((r) => r.text.trim()))) throw new UserError(SCAN);
        const { count: sums, wrong } = checkTotals(pages);
        if (!sums) return { files: [], title: 'No sums found to check.', note: 'This works best with a list that has amounts under each other and a total below them.' };
        if (!wrong.length) return { files: [], title: sums === 1 ? 'The sum is right.' : `All ${sums} sums are right.`, note: 'Sums that we could not recognise are not counted.' };
        const items = wrong.flatMap((w) => {
          const p = pages[w.page - 1], size = 8, text = `Should be ${w.expected}`, wide = text.length * size * 0.52 + 6;
          const beside = p.width - (w.x + w.w) > wide + 10, x = beside ? w.x + w.w + 6 : Math.max(2, w.x + w.w - wide), y = beside ? w.y + (w.h - size * 1.4) / 2 : Math.min(p.height - size * 1.6, w.y + w.h + 2);
          return [{ type: 'box', page: w.page, x: w.x - 3, y: w.y - 1, w: w.w + 6, h: w.h + 2, border: '#c62828' }, { type: 'box', page: w.page, x, y, w: wide, h: size * 1.5, fill: '#fdeceb' }, { type: 'text', page: w.page, x: x + 2, y: y + 1, size, color: '#a3231f', text }];
        });
        const bytes = await ops.stamp(state.doc.bytes, items, type);
        return { files: [pdf(`${base(state.doc.file.name)}-checked.pdf`, bytes)], title: `${plural(wrong.length, 'sum')} to check. Your marked copy was downloaded.`, note: `${plural(sums, 'sum')} checked.`, async after() {
          const marked = await openView(bytes);
          state.closeChanges = () => marked.loadingTask.destroy();
          state.show.replaceChildren(h('ol', { className: 'findings' }, wrong.map((w) => h('li', {}, h('p', {}, `Page ${w.page}${w.label ? `, ${w.label}` : ''}: it says ${w.shown}, but ${w.why ? `${w.why} is` : 'the sum is'} ${w.expected}. That is ${w.off} off.`)))),
            ...[...new Set(wrong.map((w) => w.page))].map((n) => { const box = h('div', { className: 'pair', role: 'img', 'aria-label': `Page ${n} with the wrong sums marked` }); lazyPage(box, { view: marked }, n, 1400); return box; }));
          state.grid.hidden = true;
          state.show.scrollIntoView({ block: 'nearest' });
        } };
      },
    },
  };
}
