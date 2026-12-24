// Checks the sums in invoices and quotations. No page elements in here, so it can be tested on its own.
import { segments } from './layout.js';

const MONEY = '(?:[$€£¥₹]|rs\\.?|lkr|usd|eur|gbp|inr|aud|cad|sgd|aed|රු\\.?|ரூ\\.?)';
const FORM = new RegExp(`^(\\()?\\s*([-+−])?\\s*(?:${MONEY})?\\s*([-−])?\\s*(\\d[\\d.,]*)\\s*(%|/[-=]|${MONEY}|[a-z]{1,6}\\.?)?\\s*(\\))?$`, 'i');

/** Reads "Rs. 1,250.00", "(50.00)", "18%", "1.250,00" or "3 hrs". */
export function amount(text) {
  const m = FORM.exec(text.trim());
  if (!m || !!m[1] !== !!m[6]) return null;
  let n = m[4], dec = 0;
  if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(n) || /^\d+(\.\d+)?$/.test(n)) { n = n.replace(/,/g, ''); } else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(n) || /^\d+,\d{1,2}$/.test(n)) n = n.replace(/\./g, '').replace(',', '.'); else return null;
  if (/^0\d/.test(n) || n.length > 15) return null;
  dec = n.includes('.') ? n.length - n.indexOf('.') - 1 : 0;
  const tail = m[5] ?? '';
  return { value: (m[1] || m[2] === '-' || m[2] === '−' || m[3] ? -1 : 1) * Number(n), dec, percent: tail === '%', unit: /^[a-z]/i.test(tail) && !new RegExp(`^${MONEY}$`, 'i').test(tail) };
}

const TOTAL = /^(?:[\p{L}\p{M}&-]+\.?\s+){0,3}(?:sub-?\s?total|total|balance|amount due|amount payable|net amount|gross amount|net pay|net salary|gross pay|gross salary|එකතුව|මුළු එකතුව|මුළු මුදල|மொத்தம்|மொத்த தொகை)(?:\s+[\p{L}\p{M}.&-]+){0,4}$/iu;
const MINUS = /\b(discount|rebate|less|paid|payment|advance|deposit|credit|received|refund)\b|වට්ටම|தள்ளுபடி/iu;
const PLUS = /\b(tax|vat|gst|cgst|sgst|igst|hst|pst|nbt|sscl|levy|cess|service charge|shipping|delivery|freight|handling|postage|transport|surcharge|tip|gratuity)\b|බදු|வரி/iu;
const SIGNED = /\bround(ing|ed)?\b|\badjustment\b/i;
const ASIDE = /\btaxable\b|\bincluded\b|\bincludes\b|\bin words\b/i;
const OLD = /\b(opening|previous|brought|last|b\/f)\b/i;

export function kindOf(label) {
  const t = label.replace(/\([^)]*\)/g, ' ').replace(/\d+(?:\.\d+)?\s*%/g, ' ').replace(new RegExp(`(^|\\s)${MONEY}(?=\\s|$)`, 'gi'), ' ').replace(/[:@.=*]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60) return 'item';
  if (ASIDE.test(t)) return 'aside';
  if (OLD.test(t)) return 'item';
  if (TOTAL.test(t)) {
    if (/\b(incl|including|inc|excl|excluding|ex|before|after|with|without|due|payable)\b/i.test(t)) return 'total';
    if (MINUS.test(t)) return 'minus';
    return PLUS.test(t) ? 'plus' : 'total';
  }
  if (t.split(' ').length > 5) return 'item';
  return SIGNED.test(t) ? 'signed' : MINUS.test(t) ? 'minus' : PLUS.test(t) ? 'plus' : 'item';
}

const end = (s) => s.x + s.w;
const textOf = (s) => s.runs.map((r) => r.text).join('').trim();

/** Splits a piece again where a number and its neighbour stand in two narrow columns. */
function pieces(s) {
  const out = [[]];
  s.runs.forEach((r, i) => {
    const next = s.runs.slice(i + 1).map((q) => q.text).join('').trim(), before = out.at(-1).map((q) => q.text).join('').trim();
    if (!r.text.trim() && r.w > s.size * 0.5 && before && next && (amount(before) || amount(s.runs[i + 1].text))) out.push([]); else out.at(-1).push(r);
  });
  if (out.length === 1) return [s];
  return out.filter((runs) => runs.length).map((runs) => ({ ...s, runs, x: runs[0].x, w: runs.at(-1).x + runs.at(-1).w - runs[0].x }));
}

/** Every line on a page as { page, y, texts, nums }. */
function linesOf(runs, page) {
  const lines = [];
  for (const s of segments(runs).flatMap(pieces).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const old = lines.at(-1);
    const line = old && Math.abs(old.y - s.y) < s.size * 0.4 ? old : null;
    const row = line ?? { page, y: s.y, texts: [], nums: [] };
    if (!line) lines.push(row);
    const text = textOf(s), n = amount(text);
    const place = { x: s.x, w: s.w, y: s.y, size: s.size, text };
    if (n) { row.nums.push({ ...place, ...n }); continue; }
    // "Total 1,250.00" written close together
    const cut = /^(.*[^\d\s.,(+−-])\s+(\S+(?:\s*%)?)$/.exec(text), part = cut && amount(cut[2]);
    if (part && !part.percent && !part.unit && kindOf(cut[1]) !== 'item' && (part.dec || /,/.test(cut[2]) || kindOf(cut[1]) === 'total')) {
      const w = s.w * (cut[2].length / text.length);
      row.texts.push({ ...place, w: s.w - w - s.size * 0.3, text: cut[1] });
      row.nums.push({ ...place, x: end(s) - w, w, text: cut[2], ...part });
    } else row.texts.push(place);
  }
  for (const l of lines) { l.texts.sort((a, b) => a.x - b.x); l.nums.sort((a, b) => a.x - b.x); }
  return lines;
}

/** Numbers that stand above each other are one column. */
function columnsOf(lines) {
  const cols = [];
  for (const line of lines) for (const n of line.nums) {
    if (n.percent) continue;
    let best = null, most = 0;
    for (const c of cols) {
      const shared = Math.min(end(n), c.x2) - Math.max(n.x, c.x1), fit = Math.abs(end(n) - c.right) < 3 ? 2 : shared / Math.min(n.w, c.x2 - c.x1);
      if (fit > 0.5 && fit > most) { best = c; most = fit; }
    }
    if (!best) cols.push(best = { x1: n.x, x2: end(n), right: end(n) });
    best.x1 = Math.min(best.x1, n.x); best.x2 = Math.max(best.x2, end(n));
    n.col = best;
  }
  return cols.sort((a, b) => a.x1 - b.x1);
}

const near = (a, b, room) => Math.abs(a - b) <= room + 1e-9;
/** How far a printed number may be off because it was rounded. */
const slack = (n) => (n.dec >= 2 ? 0.011 : n.dec === 1 ? 0.051 : 0.501);

/** Finds "quantity x price = amount" and the lines where that is not true. */
function multiply(lines, cols) {
  const rows = lines.map((l) => ({ l, at: new Map(l.nums.filter((n) => n.col).map((n) => [n.col, n])), rates: l.nums.filter((n) => n.percent).map((n) => n.value) }))
    .filter((r) => r.at.size >= 3);
  const fits = (r, [a, b, c]) => {
    const [q, p, t] = [r.at.get(a), r.at.get(b), r.at.get(c)];
    const full = q.value * p.value, room = slack(t) + (p.dec >= 2 ? Math.abs(q.value) * 0.5 * 10 ** -p.dec : 0);
    const others = [...r.at].filter(([k]) => ![a, b, c].includes(k)).map(([, n]) => n.value);
    return [full, ...r.rates.flatMap((x) => [full * (1 - x / 100), full * (1 + x / 100)]), ...others.flatMap((x) => [full - x, full + x, full * (1 - x / 100), full * (1 + x / 100)])].some((v, i) => near(v, t.value, i ? room + 0.01 : room));
  };
  let best = null;
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) for (let k = j + 1; k < cols.length; k++) {
    const three = [cols[i], cols[j], cols[k]];
    const own = rows.filter((r) => three.every((c) => r.at.has(c)));
    if (!own.length) continue;
    const right = own.filter((r) => fits(r, three));
    const real = right.filter((r) => r.at.get(three[0]).value !== 1 && r.at.get(three[1]).value !== 1).length;
    if (right.length * 2 >= own.length && real + right.length * 0.1 > (best?.score ?? 0)) best = { three, own, right, score: real + right.length * 0.1 };
  }
  if (!best) return { count: 0, wrong: [], items: new Set(), price: null };
  const [a, b, c] = best.three;
  return {
    count: best.own.length, items: new Set(best.own.map((r) => r.l)), price: b,
    wrong: best.own.filter((r) => !best.right.includes(r)).map((r) => ({ page: r.l.page, num: r.at.get(c), shown: r.at.get(c), expected: r.at.get(a).value * r.at.get(b).value, label: r.l.texts[0]?.text ?? '', why: `${r.at.get(a).text} × ${r.at.get(b).text}` })),
  };
}

const sum = (a) => a.reduce((n, v) => n + v, 0);

function add(lines, col, items) {
  const wrong = [];
  let count = 0, heading = null, list, all, last, before, alt, change, changes, totals;
  const clear = () => { list = []; all = []; last = before = alt = null; change = 0; changes = 0; totals = []; };
  clear();
  for (const line of lines) {
    if (!line.nums.length && line.texts.length > 1 && line.texts.some((t) => Math.min(end(t), col.x2) - Math.max(t.x, col.x1) > 0 && t.text.length < 30)) {
      const name = line.texts.map((t) => t.text).join('|');
      if (name !== heading) { heading = name; clear(); }
      continue;
    }
    const n = line.nums.find((x) => x.col === col);
    if (!n || n.unit) continue;
    const label = line.texts.filter((t) => t.x < n.x).at(-1)?.text ?? '';
    const kind = items.has(line) ? 'item' : kindOf(label);
    if (kind === 'aside') continue;
    if (kind === 'item') {
      // A number with no words beside it that equals the sum above it is a total.
      if (!label && list.length > 1 && near(sum(list), n.value, slack(n))) { count++; before = last; last = alt = n.value; totals.push(n.value); list = []; change = 0; changes = 0; continue; }
      list.push(n.value); all.push(n.value);
      continue;
    }
    if (kind !== 'total') {
      const rate = line.nums.find((x) => x.percent)?.value ?? (/(\d+(?:\.\d+)?)\s*%/.exec(label)?.[1] && Number(/(\d+(?:\.\d+)?)\s*%/.exec(label)[1]));
      const size = Math.abs(n.value);
      if (rate) {
        const bases = [last === null ? null : last + sum(list) + change, last === null ? null : last + sum(list), last, sum(all) + change, sum(all)].filter((v) => v);
        const due = bases.flatMap((v) => [(v * rate) / 100, (v * rate) / (100 + rate)]);
        if (due.some((v) => near(v, size, slack(n) + 0.005))) count++;
        else if (bases.length && (heading || all.length > 1)) { count++; const v = (bases[0] * rate) / 100; wrong.push({ page: line.page, num: n, shown: n, expected: v, label, why: `${rate}% of ${show(bases[0], 2)}` }); }
      }
      change += kind === 'signed' ? n.value : kind === 'minus' ? -size : size;
      changes++;
      continue;
    }
    const some = sum(list), room = slack(n);
    const sure = [], maybe = [];
    if (last === null) { if (list.length) { sure.push(some + change); maybe.push(some); } }
    else {
      if (list.length || changes) sure.push(last + some + change);
      if (list.length) maybe.push(some + change, some);
      maybe.push(last, sum(all) + change, sum(totals), before === null ? NaN : before - last, before === null ? NaN : before + last, alt + some + change, alt);
    }
    if (!heading) for (let k = 1; k < list.length - 1; k++) maybe.push(sum(list.slice(k)) + (last ?? 0) + change, sum(list.slice(k)) + change);
    if ([...sure, ...maybe].some((v) => near(v, n.value, room))) { count++; alt = n.value; }
    else if (sure.length && (heading ? list.length || changes : list.length > 1 || (last !== null && changes))) {
      const expected = [...sure, ...(list.length ? maybe.slice(0, 1) : [])].reduce((a, b) => (Math.abs(b - n.value) < Math.abs(a - n.value) ? b : a));
      count++;
      wrong.push({ page: line.page, num: n, shown: n, expected, label, why: '' });
      alt = expected;
    } else alt = n.value;
    before = last; last = n.value; totals.push(n.value); list = []; change = 0; changes = 0;
  }
  return { count, wrong };
}

export const show = (v, dec) => v.toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: Math.max(dec, 2) });

/** pages: [{ runs }] from extract(). Returns { count, wrong: [{ page, x, y, w, h, label, shown, expected, why }] } */
export function checkTotals(pages) {
  const lines = pages.flatMap((p, i) => linesOf(p.runs, i + 1));
  const cols = columnsOf(lines);
  const times = multiply(lines, cols);
  let { count } = times;
  const wrong = [...times.wrong];
  for (const col of cols) {
    if (col === times.price) continue;
    const r = add(lines, col, times.items);
    count += r.count;
    for (const w of r.wrong) wrong.push(w);
  }
  return {
    count,
    wrong: wrong.sort((a, b) => a.page - b.page || a.num.y - b.num.y).map(({ page, num, expected, label, why }) => {
      const dec = Math.max(num.dec, 0);
      return { page, x: num.x, y: num.y - num.size * 0.9, w: num.w, h: num.size * 1.2, label: label.replace(/[:\s]+$/, ''), shown: show(num.value, dec), expected: show(Math.round(expected * 100) / 100, dec), off: show(Math.abs(Math.round((num.value - expected) * 100) / 100), dec), why };
    }),
  };
}
