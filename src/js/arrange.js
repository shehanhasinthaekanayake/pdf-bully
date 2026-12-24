// Works out what a page is made of (headings, text, lists, tables, pictures, columns) and moves whole sections around.
// Nothing here touches the screen or the PDF: it takes things with places and gives back things with new places.
import { boxOf, layout, runsOf, textOf } from './words.js';

const LIST = /^([•●▪■◦○‣⁃∙·*–—−‐‑\ue000-\uf8ff\-]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])(\s|$)/, DOT = /^([•●▪■◦○‣⁃∙·*–—−‐‑\ue000-\uf8ff\-]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s*$/;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const right = (b) => b.x + b.w, low = (b) => b.y + b.h;
const over = (a, b) => Math.min(right(a), right(b)) - Math.max(a.x, b.x), overY = (a, b) => Math.min(low(a), low(b)) - Math.max(a.y, b.y);
const inside = (a, b, by = 2) => a.x >= b.x - by && a.y >= b.y - by && right(a) <= right(b) + by && low(a) <= low(b) + by;
export function around(list) { const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y)); return { x, y, w: Math.max(...list.map(right)) - x, h: Math.max(...list.map(low)) - y }; }
export const NAMES = { title: 'Title', heading: 'Heading', text: 'Text', list: 'List', table: 'Table', image: 'Picture', caption: 'Caption', drawing: 'Drawing', line: 'Line', box: 'Box', slot: 'Empty box', header: 'Page header', footer: 'Page footer' };

// ---------- finding the sections ----------

const sizeOf = (t) => Math.max(...t.now.runs.map((r) => r.s.size));
let boldPage = false;
const heavy = (t) => t.now.runs.every((r) => r.s.bold || !r.t.trim());

/** things: [{ key, kind: 'text' | 'image' | 'drawing' | 'mark', now, box, bits }]. Gives [{ id, type, things, box }]. plan: how the visitor grouped them before. */
export function sections(things, page, plan) {
  const made = [], left = new Map(things.map((t) => [t.key, t]));
  const make = (type, list) => { if (!list.length) return; for (const t of list) left.delete(t.key); made.push({ id: list[0].key, type, things: list }); };
  for (const g of plan ?? []) { const list = g.keys.map((k) => left.get(k)).filter(Boolean); if (list.length) { make(g.type, list); made.at(-1).id = g.id; } }
  const of = (kind) => [...left.values()].filter((t) => t.kind === kind), texts = () => of('text');
  const body = common(things.filter((t) => t.kind === 'text'));
  const area = page.width * page.height;
  { const n = [0, 0]; for (const t of texts()) for (const q of t.now.runs) n[q.s.bold ? 1 : 0] += q.t.length; boldPage = n[1] > n[0]; }
  for (const d of of('drawing')) if ((d.now.origin?.drawing.blank && d.box.w * d.box.h > 60) || d.box.w * d.box.h > area * 0.5 || (d.now.fill && (d.box.w * d.box.h > area * 0.25 || d.box.h > page.height * 0.6))) left.delete(d.key); // backgrounds stay where they are

  // Lines and boxes that touch belong together.
  const groups = [];
  for (const d of of('drawing')) {
    const near = groups.filter((g) => d.bits.some((b) => g.bits.some((c) => over(b, c) > -2.5 && overY(b, c) > -2.5)));
    const g = { things: [d], bits: [...d.bits] };
    for (const o of near) { g.things.push(...o.things); g.bits.push(...o.bits); groups.splice(groups.indexOf(o), 1); }
    groups.push(g);
  }
  // Tables with only level lines: the same line again and again.
  const levels = groups.filter((g) => around(g.bits).h < 3 && around(g.bits).w > 60).sort((a, b) => around(a.bits).y - around(b.bits).y);
  for (let i = 0; i < levels.length; i++) {
    const a = around(levels[i].bits), same = [levels[i]];
    for (const l of levels.slice(i + 1)) {
      const b = around(l.bits), y = around(same.at(-1).bits).y;
      if (Math.abs(b.x - a.x) > 4 || Math.abs(b.w - a.w) > 6) continue;
      const between = rowsOf(texts().filter((t) => t.box.y > y - 3 && low(t.box) < b.y + 3 && over(t.box, a) > 0));
      if (between.length && between.every((r) => r.length > 1 || (between.length === 1 && b.y - y < 3.5 * body))) same.push(l); else break;
    }
    if (same.length < 2) continue;
    const b = around(same.flatMap((l) => l.bits)), above = rowsOf(texts().filter((t) => inside(t.box, { ...b, y: b.y - 2.2 * body, h: 2.2 * body }, 4))).at(-1);
    if (above?.length > 1) { b.h += b.y - around(above.map((t) => t.box)).y; b.y = around(above.map((t) => t.box)).y; }
    const rows = rowsOf(texts().filter((t) => inside(t.box, b, 4)));
    if (rows.length < 2 || rows.filter((r) => r.length > 1).length < rows.length * 0.6 || rows.flat().some((t) => t.box.h > b.h * 0.6)) continue;
    const all = { things: same.flatMap((l) => l.things), bits: same.flatMap((l) => l.bits), top: b };
    for (const l of same) { groups.splice(groups.indexOf(l), 1); if (l !== levels[i]) levels.splice(levels.indexOf(l), 1); }
    groups.push(all);
  }
  const loose = [];
  for (const g of groups.sort((a, b) => around(b.bits).w * around(b.bits).h - around(a.bits).w * around(a.bits).h)) {
    const list = g.things.filter((t) => left.has(t.key));
    if (!list.length) continue;
    const b = g.top ?? around(g.bits), held = [...texts(), ...of('image')].filter((t) => inside(t.box, b, 3)), rows = rowsOf(held.filter((t) => t.kind === 'text'));
    const flat = g.bits.filter((q) => q.h < 3 && q.w > 8).length, tall = g.bits.filter((q) => q.w < 3 && q.h > 5).length, cells = g.bits.filter((q) => q.w > 12 && q.h > 7 && q.w * q.h < b.w * b.h * 0.8).length;
    if (b.w * b.h > area * 0.6) { list.forEach((t) => left.delete(t.key)); continue; } // a border round the whole page
    if (held.length > 1 && rows.length > 1 && ((flat > 2 && (tall > 1 || rows.some((r) => r.length > 1))) || cells >= 4 || (flat > 1 && rows.filter((r) => r.length > 1).length > 1))) make('table', [...list, ...held]);
    else if (held.length && b.h > 8) make(cells + flat + tall > 8 && b.h > 60 ? 'drawing' : 'box', [...list, ...held]);
    else if (b.h < 4 || b.w < 4) loose.push(list);
    else if (held.length || list.length > 2 || b.w * b.h > 150) make('drawing', list); else loose.push(list);
  }

  // Tables without lines: rows of short pieces that stand under each other.
  let run = [];
  const close = () => { if (run.length > 2 || (run.length === 2 && run.every((r) => r.length > 2))) make('table', run.flat()); run = []; };
  for (const row of rowsOf(texts().filter((t) => t.now.w === null || t.box.h > 0))) {
    const cells = row.length > 1 && row.every((t) => layoutLines(t) === 1) && !DOT.test(textOf(row[0].now)) && row.every((t) => t.box.w < page.width * 0.5);
    const last = run.at(-1), tidy = last && row.filter((t) => last.some((o) => lined(o.box, t.box))).length >= Math.min(2, row.length) && row[0].box.y - low(last[0].box) < 2.2 * body;
    if (!cells) close(); else if (!last || tidy) run.push(row); else { close(); run.push(row); }
  }
  close();

  // Lists, and lines that follow each other.
  let now = null;
  const counted = (e) => /\d|^\(?[a-z]/i.test(textOf(e.part[0].now)[0] ?? ''), end = () => { if (now?.type === 'list' && !boldPage && rowsOf(now.things.filter((t) => t.kind === 'text')).length === 1 && now.things.every((t) => t.kind === 'text' && heavy(t))) now.type = 'heading'; if (now) make(now.type, now.things); now = null; };
  const rows = rowsOf(texts());
  // Reading down each column in turn, so that two columns are not mixed.
  const lanes = [];
  for (const row of rows) for (const part of bulleted(row)) {
    const b = around(part.map((t) => t.box)), lane = lanes.find((l) => { const o = l.at(-1).box; return over(o, b) > 0.4 * Math.min(o.w, b.w) && b.y - o.y > 0 && b.y - low(o) < 2.5 * body; });
    const e = { part, box: b, size: Math.max(...part.map(sizeOf)), list: LIST.test(textOf(part[0].now)) && !(part.length === 1 && sizeOf(part[0]) > body * 1.12) };
    // Some files draw their bullets as small round shapes.
    for (const d of [...loose, ...of('image').map((t) => [t])].filter((l) => l.length === 1 && l[0].box.w < (l[0].kind === 'image' ? 3 : 0.9) * e.size && l[0].box.h < (l[0].kind === 'image' ? 1.7 : 0.9) * e.size && b.x - right(l[0].box) > 0 && b.x - right(l[0].box) < 4 * e.size && overY(l[0].box, { ...b, h: Math.min(b.h, 1.3 * e.size) }) > 0)) { if (loose.includes(d)) loose.splice(loose.indexOf(d), 1); else left.delete(d[0].key); part.push(...d); e.list = true; }
    if (lane) lane.push(e); else lanes.unshift([e]);
  }
  for (const lane of lanes) {
    let was = null;
    for (const e of lane) {
      const near = was && e.box.y - low(was.box) < 0.9 * e.size, head = !e.list && isHead(e.part[0], body);
      if (e.list) { if (now?.type === 'list' && counted(e) === counted(was) && e.box.y - low(was.box) < 1.6 * e.size && Math.abs(e.size - was.size) < 1) now.things.push(...e.part); else { end(); now = { type: 'list', things: [...e.part] }; } }
      else if (now?.type === 'list' && near && e.box.x > now.things[0].box.x + 4) now.things.push(...e.part);
      else if (now?.type === 'text' && near && !head && now.short && layoutLines(e.part[0]) === 1 && Math.abs(e.size - was.size) < 0.5 && lined(e.box, was.box)) now.things.push(...e.part);
      else { end(); now = { type: head ? 'heading' : 'text', things: [...e.part], short: layoutLines(e.part[0]) === 1 }; }
      was = e;
    }
    end();
  }
  for (const t of of('image')) make(t.now.type === 'slot' ? 'slot' : 'image', [t]);
  measure(made);
  // A thin line close under or over some words belongs to them. Others are lines of their own.
  for (const list of loose) {
    const b = around(list.map((t) => t.box)), owner = made.filter((s) => !['image', 'line'].includes(s.type) && over(s.box, b) > 0.5 * Math.min(s.box.w, b.w)).map((s) => ({ s, gap: Math.max(b.y - low(s.box), s.box.y - low(b)) })).filter((o) => o.gap < 0.75 * body).sort((x, y) => x.gap - y.gap)[0]?.s;
    if (owner) { for (const t of list) left.delete(t.key); owner.things.unshift(...list); owner.box = around([owner.box, b]); } else make('line', list);
  }
  measure(made);
  for (const t of of('mark')) {
    const thin = t.box.h < 4 || t.box.w < 4, reach = { x: t.box.x - 1, y: t.box.y - 1, w: t.box.w + 2, h: t.box.h + 2 }, touching = (q) => Math.max(0, over(q.box, reach)) * Math.max(0, overY(q.box, reach));
    let owner = made.filter((q) => touching(q) > 0).sort((a, b) => touching(b) - touching(a))[0];
    if (!owner && thin) owner = made.filter((q) => !['image', 'slot', 'line'].includes(q.type) && over(q.box, t.box) > 0.5 * Math.min(q.box.w, t.box.w)).map((q) => ({ q, gap: Math.max(t.box.y - low(q.box), q.box.y - low(t.box)) })).filter((o) => o.gap < 0.75 * body).sort((a, b) => a.gap - b.gap)[0]?.q;
    if (owner) { owner.things.push(t); left.delete(t.key); } else make(thin ? 'line' : 'drawing', [t]);
    measure([owner ?? made.at(-1)]);
  }
  measure(made);
  // Things that lie over each other, such as words on a picture, stay together.
  if (!plan) for (let i = 0; i < made.length; i++) for (let k = 0; k < made.length; k++) {
    const a = made[i], b = made[k];
    if (!a || !b || a === b || a.box.w * a.box.h < b.box.w * b.box.h || over(a.box, b.box) <= 0 || overY(a.box, b.box) <= 0 || over(a.box, b.box) * overY(a.box, b.box) < 0.3 * b.box.w * b.box.h) continue;
    a.things.push(...b.things);
    a.box = around([a.box, b.box]);
    made.splice(k, 1);
    i = -1;
    break;
  }
  // The coloured row at the top of a table is part of it.
  if (!plan) for (const t of made.filter((s) => s.type === 'table')) {
    const top = made.find((s) => s.type === 'box' && Math.abs(s.box.x - t.box.x) < 6 && Math.abs(s.box.w - t.box.w) < 12 && t.box.y - low(s.box) > -3 && t.box.y - low(s.box) < 1.2 * body && s.things.filter((q) => q.kind === 'text').length > 1 && rowsOf(s.things.filter((q) => q.kind === 'text')).length === 1);
    if (top) { t.things.unshift(...top.things); t.box = around([t.box, top.box]); made.splice(made.indexOf(top), 1); }
  }
  if (!plan) name(made, page, body);
  return made;
}
const measure = (list) => { for (const s of list) { const solid = s.things.filter((t) => t.kind !== 'mark'); s.box = around((solid.length ? solid : s.things).map((t) => t.box)); } };
const layoutLines = (t) => Math.round((t.box.h - sizeOf(t) * 1.2) / (t.now.gap * sizeOf(t))) + 1;
const lined = (a, b) => Math.abs(a.x - b.x) < 3 || Math.abs(right(a) - right(b)) < 3 || Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < 3;
const isHead = (t, body) => { const words = textOf(t.now).trim(); return words.length < 140 && layoutLines(t) < 4 && (sizeOf(t) > body * 1.12 || (!boldPage && heavy(t) && layoutLines(t) === 1 && !/[.,;]$/.test(words))); };
function common(texts) { const n = new Map(); for (const t of texts) for (const r of t.now.runs) n.set(r.s.size, (n.get(r.s.size) ?? 0) + r.t.length); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11; }
/** Pieces of text whose first lines stand at the same height. */
function rowsOf(texts) {
  const rows = [];
  for (const t of [...texts].sort((a, b) => a.now.y - b.now.y)) { const r = rows.at(-1); if (r && t.now.y - r[0].now.y < 0.35 * sizeOf(t)) r.push(t); else rows.push([t]); }
  return rows.map((r) => r.sort((a, b) => a.box.x - b.box.x));
}
/** Keeps a bullet with the words after it, and everything else apart. */
function bulleted(row) {
  const out = [];
  for (const t of row) { const p = out.at(-1); if (p && p.length === 1 && DOT.test(textOf(p[0].now)) && t.box.x - right(p[0].box) < 4 * sizeOf(t)) p.push(t); else out.push([t]); }
  return out;
}
function name(list, page, body) {
  const order = [...list].sort((a, b) => a.box.y - b.box.y);
  for (const s of list) {
    const size = Math.max(0, ...s.things.filter((t) => t.kind === 'text').map(sizeOf)), slim = s.box.h < 3.2 * body && size <= body * 1.05 && !['table', 'image', 'list'].includes(s.type);
    if (s.box.w > page.width * 0.97 && s.box.y < page.height * 0.02 && s.box.h < page.height * 0.4) s.type = 'header'; // a band from edge to edge
    else if (s.box.w > page.width * 0.97 && low(s.box) > page.height * 0.98 && s.box.h < page.height * 0.4) s.type = 'footer';
    else if (slim && low(s.box) < page.height * 0.075) s.type = 'header';
    else if (slim && s.box.y > page.height * 0.915) s.type = 'footer';
    else if (s.type === 'text' && s.box.h < 4 * body && list.some((p) => (p.type === 'image' || p.type === 'drawing') && s.box.y - low(p.box) > -3 && s.box.y - low(p.box) < 1.8 * body && over(p.box, s.box) > 0.6 * s.box.w)) s.type = 'caption';
  }
  const heads = order.filter((s) => s.type === 'heading'), big = heads.length ? Math.max(...heads.map((s) => sizeOf(s.things.find((t) => t.kind === 'text')))) : 0;
  const first = heads[0];
  if (first && sizeOf(first.things.find((t) => t.kind === 'text')) === big && big > body * 1.4 && first.box.y < page.height * 0.4) first.type = 'title';
}

// ---------- how the sections stand on the page ----------

const slice = (list, a, len) => {
  const out = [];
  for (const s of [...list].sort((p, q) => p.box[a] - q.box[a])) { const g = out.at(-1), tol = Math.min(6, 0.35 * s.box[len]); if (g && s.box[a] < g.end - tol) { g.list.push(s); g.end = Math.max(g.end, s.box[a] + s.box[len]); } else out.push({ list: [s], end: s.box[a] + s.box[len] }); }
  return out.map((g) => g.list);
};
const reach = (list) => around(list.map((s) => s.box));

/** A stack of { gap, sec | cols | pile }, from top to bottom. */
function stackUp(list, x, w, top) {
  const rows = slice(list, 'y', 'h').map((g) => { if (g.length === 1) return { list: g }; const cols = slice(g, 'x', 'w'); return cols.length > 1 ? { list: g, cols } : { list: g, pile: true }; });
  const fit = (a, b) => a.length === b.length && a.every((c, i) => i === a.length - 1 || Math.max(right(reach(c)), right(reach(b[i]))) < Math.min(reach(a[i + 1]).x, reach(b[i + 1]).x) - 2);
  const merged = [];
  rows.forEach((row, n) => {
    const last = merged.at(-1);
    if (last?.cols && row.cols && fit(last.cols, row.cols)) { last.cols = last.cols.map((c, i) => [...c, ...row.cols[i]]); last.list.push(...row.list); return; }
    if (last?.cols && !row.cols && !row.pile) {
      const b = row.list[0].box, i = last.cols.findIndex((c, k) => b.x >= reach(c).x - 4 && right(b) <= (last.cols[k + 1] ? reach(last.cols[k + 1]).x - 2 : x + w + 4)), next = rows.slice(n + 1).find((r) => r.cols || r.list[0].box.w > w * 0.7);
      const goesOn = next?.cols && fit(last.cols, next.cols), full = row.list[0].type === 'text' && i >= 0 && b.w > reach(last.cols[i]).w * 0.8 && b.w < w * 0.7;
      if (i > 0 || (i === 0 && (goesOn || full))) { last.cols[i].push(row.list[0]); last.list.push(row.list[0]); return; }
    }
    merged.push(row);
  });
  const stack = [];
  let y = top;
  for (const row of merged) {
    const b = reach(row.list), e = { gap: b.y - y };
    if (row.cols) {
      const at = row.cols.map(reach);
      e.cols = row.cols.map((c, i) => { const half = (k) => (at[k + 1].x - right(at[k]) > 30 ? (at[k + 1].x + right(at[k])) / 2 : null), cx = i ? (half(i - 1) ?? at[i].x - 12) + 12 : Math.min(x, at[0].x), end = i < at.length - 1 ? (half(i) ?? right(at[i]) + 12) - 12 : Math.max(x + w, right(at[i])); return stackUp(c, cx, end - cx, b.y); });
    } else if (row.pile) e.pile = row.list; else [e.sec] = row.list;
    stack.push(e);
    y = low(b);
  }
  return { x, w, top, stack };
}

/** Everything needed to change a page: the sections, and how they stand. */
export function arrange(things, page, plan) {
  const all = sections(things, page, plan), flow = all.filter((s) => s.type !== 'header' && s.type !== 'footer');
  if (!flow.length) return { secs: all, root: null, page, bottom: page.height };
  const b = reach(flow), foot = Math.min(page.height, ...all.filter((s) => s.type === 'footer').map((s) => s.box.y - 6));
  const x = Math.max(0, Math.min(b.x, page.width * 0.2)), end = Math.max(right(b), page.width - Math.max(x, 20)) > page.width ? right(b) : right(b) > page.width * 0.6 ? right(b) : page.width - x;
  return { secs: all, root: stackUp(flow, x, end - x, b.y), page, bottom: Math.max(Math.min(page.low ?? 0, page.height), Math.min(foot, page.height - Math.min(24, Math.max(6, page.height - low(b))))) };
}
export function* each(node) { for (const e of node?.stack ?? []) { if (e.cols) for (const c of e.cols) yield* each(c); else yield { e, node, list: e.pile ?? [e.sec] }; } }
export const placeOf = (model, id) => { for (const p of each(model.root)) if (p.list.some((s) => s.id === id)) return p; return null; };
const parentOf = (node, col) => { for (const e of node.stack) if (e.cols) { if (e.cols.includes(col)) return { node, e }; for (const c of e.cols) { const p = parentOf(c, col); if (p) return p; } } return null; };
export const inOrder = (model) => [...each(model.root)].flatMap((p) => p.list);
export const columnsOf = (model) => Math.max(1, ...(model.root?.stack ?? []).map((e) => e.cols?.length ?? 1));

// ---------- changing the size of a section ----------

const boxed = (t, page) => { t.box = boxOf(t.now, page.width); return t; };
function shift(sec, dx, dy) {
  if (!dx && !dy) return;
  for (const t of sec.things) { t.now = { ...t.now, x: t.now.x + dx, y: t.now.y + dy, ...(t.now.rects ? { rects: t.now.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })) } : {}) }; t.box = { ...t.box, x: t.box.x + dx, y: t.box.y + dy }; }
  sec.box = { ...sec.box, x: sec.box.x + dx, y: sec.box.y + dy };
}
const grow = (now, k) => ({ ...now, runs: now.runs.map((r) => ({ t: r.t, s: { ...r.s, size: Math.round(r.s.size * k * 100) / 100 } })), indent: (now.indent ?? 0) * k, ...(now.right !== undefined ? { right: now.right * k } : {}) });

/** A line drawn under some words becomes their underline, so that it stays with them when the text runs differently. */
function underline(sec, page) {
  for (const d of sec.things) {
    if (d.kind !== 'drawing' || d.gone || d.box.h > 2.5) continue;
    for (const t of sec.things) {
      if (t.kind !== 'text' || d.box.x < t.box.x - 3 || right(d.box) > right(t.box) + 3) continue;
      const chars = t.now.runs.flatMap((r) => [...Array(r.t.length)].map((_, i) => ({ ch: r.t[i], s: r.s })));
      let n = 0, hit = false;
      if (layout(t.now, page.width).lines.some((l) => l.parts.some((p) => p.level % 2 === 1))) continue; // read from right to left
      for (const l of layout(t.now, page.width).lines) for (const p of l.parts) {
        while (n < chars.length && chars[n].ch !== p.text[0]) n++;
        const down = d.box.y - (t.now.y + l.y);
        if (down > 0 && down < 0.3 * p.s.size) { const each = p.w / p.text.length; for (let i = 0; i < p.text.length; i++) { const mid = t.now.x + p.x + each * (i + 0.5); if (mid > d.box.x && mid < right(d.box) && chars[n + i]) { chars[n + i].s = { ...chars[n + i].s, under: true }; hit = true; } } }
        n += p.text.length;
      }
      if (!hit) continue;
      t.now = { ...t.now, runs: runsOf(chars) };
      d.gone = true;
      break;
    }
  }
}

/** Gives a section another width. Text runs on over more or fewer lines, pictures keep their shape, and table columns share the room. */
export function fit(sec, w, page) {
  const b = sec.box, k = w / b.w;
  if (Math.abs(w - b.w) < 0.3 || b.w < 1) return;
  if (!['table', 'image', 'slot', 'drawing', 'line'].includes(sec.type)) underline(sec, page);
  const texts = sec.things.filter((t) => t.kind === 'text'), rows = [];
  for (const t of sec.things.filter((q) => q.kind !== 'drawing' && q.kind !== 'mark').sort((p, q) => p.box.y - q.box.y)) { const r = rows.at(-1); if (r && t.box.y < r.low - 3) { r.list.push(t); r.low = Math.max(r.low, low(t.box)); } else rows.push({ list: [t], y: t.box.y, low: low(t.box) }); }
  if (sec.type === 'image' || sec.type === 'slot' || sec.type === 'drawing' || sec.type === 'line') {
    const ky = sec.type === 'line' || sec.type === 'slot' ? 1 : k;
    for (const t of sec.things) {
      const n = t.kind === 'text' ? grow(t.now, k) : { ...t.now, w: t.now.w * k, h: t.now.h * ky };
      if (t.kind === 'text' && n.w) n.w *= k;
      n.x = b.x + (t.now.x - b.x) * k; n.y = b.y + (t.now.y - b.y) * ky;
      if (n.rects) n.rects = n.rects.map((r) => ({ x: b.x + (r.x - b.x) * k, y: b.y + (r.y - b.y) * ky, w: r.w * k, h: r.h * ky }));
      t.now = n;
      boxed(t, page);
    }
    sec.box = around(sec.things.map((t) => t.box));
    return;
  }
  const old = new Map(sec.things.map((t) => [t, t.box])), dw = w - b.w;
  if (sec.type === 'table') {
    const slots = new Map();
    for (const t of texts) {
      const n = (f) => texts.filter((o) => Math.abs(f(o.box) - f(t.box)) < 1.6).length, l = n((q) => q.x), r = n(right), c = n((q) => q.x + q.w / 2), how = r > l && r >= c ? 1 : c > l ? 0.5 : 0;
      const beside = texts.filter((o) => o !== t && overY(o.box, t.box) > 2);
      const room = how === 0 ? Math.min(right(b), ...beside.map((o) => o.box.x).filter((x) => x > t.box.x + 1)) - t.box.x : how === 1 ? right(t.box) - Math.max(b.x, ...beside.map((o) => right(o.box)).filter((x) => x < t.box.x + 1)) : 2 * Math.min(right(b) - t.box.x - t.box.w / 2, t.box.x + t.box.w / 2 - b.x);
      slots.set(t, { how, room });
    }
    const f = k < 1 ? Math.max(0.45, Math.min(1, ...texts.filter((t) => t.now.w === null).map((t) => ((slots.get(t).room - 2) * k) / t.box.w))) : 1;
    for (const t of texts) {
      const { how } = slots.get(t), anchor = t.box.x + t.box.w * how, to = b.x + (anchor - b.x) * k;
      if (f < 1) t.now = grow(t.now, f);
      if (t.now.w !== null) t.now = { ...t.now, w: t.now.w * k };
      boxed(t, page);
      t.now = { ...t.now, x: t.now.x + to - (t.box.x + t.box.w * how) };
      boxed(t, page);
    }
    for (const t of sec.things) if (t.kind === 'image') { const s = Math.min(1, k); t.now = { ...t.now, x: b.x + (t.now.x - b.x) * k, w: t.now.w * s, h: t.now.h * s }; boxed(t, page); }
  } else {
    for (const t of texts) {
      const n = { ...t.now }, mid = Math.abs(t.box.x + t.box.w / 2 - b.x - b.w / 2) < 2 && t.box.w < b.w * 0.95, end = right(b) - right(t.box) < 2 && t.box.x - b.x > b.w * 0.3 && sec.things.length > 1;
      if (n.w !== null) n.w = Math.max(sizeOf(t) * 2, n.w + dw);
      else if (mid) { if (t.box.w > w) { n.x = b.x; n.w = w; n.align = 'center'; } else n.x += dw / 2; } else if (end) n.x += dw;
      else if (right(t.box) > b.x + w + 0.3) n.w = Math.max(sizeOf(t) * 2, b.x + w - n.x);
      if (n.right !== undefined && n.w !== null) n.auto = true; // keeps to its own side when it runs from right to left
      t.now = n;
      boxed(t, page);
    }
    for (const t of sec.things) if (t.kind === 'image' && t.box.w > b.w * 0.3) { const s = Math.min(1, k); t.now = { ...t.now, x: b.x + (t.now.x - b.x) * Math.min(1, k), w: t.now.w * s, h: t.now.h * s }; boxed(t, page); }
  }
  // Rows that became taller push what is under them down, and lines and boxes stretch along.
  const grown = [];
  let more = 0;
  for (const r of rows) {
    const h = Math.max(...r.list.map((t) => low(t.box) - Math.min(0, t.box.y - old.get(t).y) - r.y)), by = h - (r.low - r.y);
    for (const t of r.list) if (more) { t.now = { ...t.now, y: t.now.y + more }; boxed(t, page); }
    more += by;
    grown.push([r.low, more]);
  }
  const y2 = (y) => { let m = 0; for (const [at, by] of grown) if (at <= y + 1.5) m = by; return y + m; };
  for (const t of sec.things) {
    if (t.kind !== 'drawing' && t.kind !== 'mark') continue;
    const o = old.get(t), wide = sec.type === 'table' || o.w > b.w * 0.55, nx = sec.type === 'table' ? b.x + (o.x - b.x) * k : o.x, nw = sec.type === 'table' ? (o.w < 3 ? o.w : o.w * k) : wide ? Math.max(1, o.w + dw) : Math.min(o.w, w), top = y2(o.y);
    if (t.kind === 'mark') { const dx = nx - o.x, dy = top - o.y; t.now = { ...t.now, x: t.now.x + dx, y: t.now.y + dy, ...(t.now.rects ? { rects: t.now.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })) } : {}) }; t.box = { ...o, x: nx, y: top }; continue; }
    t.now = { ...t.now, x: nx, y: top, w: nw, h: o.h < 3 ? o.h : Math.max(1, y2(low(o)) - top) };
    t.box = { x: t.now.x, y: t.now.y, w: t.now.w, h: t.now.h };
  }
  const solid = around(sec.things.filter((t) => t.kind !== 'mark').map((t) => t.box));
  sec.box = { ...solid, x: Math.min(b.x, solid.x) };
}
/** Makes the letters or the picture of a section smaller. */
function shrink(sec, k, page) {
  if (sec.type === 'table' || sec.type === 'image' || sec.type === 'drawing') { fit(sec, sec.box.w * k, page); return; }
  const w = sec.box.w, texts = sec.things.filter((t) => t.kind === 'text');
  for (const t of texts) { const y = t.box.y; t.now = grow(t.now, k); boxed(t, page); t.now = { ...t.now, y: t.now.y + (b0(sec) + (y - b0(sec)) * k) - t.box.y }; boxed(t, page); }
  for (const t of sec.things) if (t.kind === 'drawing') { const o = t.box; t.now = { ...t.now, y: b0(sec) + (o.y - b0(sec)) * k, h: o.h < 3 ? o.h : o.h * k }; t.box = { ...o, y: t.now.y, h: t.now.h }; }
  sec.box = { ...around(sec.things.map((t) => t.box)), w };
}
const b0 = (sec) => sec.box.y;

/** Puts a section into a column of another width. */
function adapt(sec, was, node, page, always = false) {
  const share = sec.box.w / was.w, off = sec.box.x - was.x, middle = Math.abs(off + sec.box.w / 2 - was.w / 2) < 4 && share < 0.95, edge = off > 20 && Math.abs(off + sec.box.w - was.w) < 4;
  const words = ['text', 'list', 'box', 'heading', 'title', 'caption'].includes(sec.type), flows = words && sec.things.some((t) => t.kind === 'text' && t.now.w !== null);
  if (Math.abs(was.w - node.w) > 1) {
    if (words && (flows ? share > 0.75 || always : sec.box.w > node.w)) fit(sec, node.w, page);
    else if (['line', 'table', 'slot'].includes(sec.type) ? share > 0.9 : false) fit(sec, node.w, page);
    else if (sec.box.w > node.w) fit(sec, node.w, page);
  }
  const room = Math.max(0, node.w - sec.box.w);
  shift(sec, node.x + (middle ? room / 2 : edge ? room : Math.min(Math.max(0, off), room)) - sec.box.x, 0);
}
function resize(node, x, w, page) {
  const was = { x: node.x, w: node.w }, k = w / was.w;
  node.x = x;
  node.w = w;
  for (const e of node.stack) {
    if (e.cols) { for (const c of e.cols) resize(c, x + (c.x - was.x) * k, c.w * k, page); continue; }
    for (const s of e.pile ?? [e.sec]) adapt(s, was, node, page);
  }
}

// ---------- what the visitor can do ----------

/** Puts everything under each other again. Gives the lowest point. */
export function settle(model) {
  const down = (node, top) => {
    let y = top;
    node.top = top;
    for (const e of node.stack) {
      y += e.gap;
      if (e.cols) { const start = y; y = Math.max(...e.cols.map((c) => down(c, start))); continue; }
      const list = e.pile ?? [e.sec], b = reach(list);
      for (const s of list) shift(s, 0, y - b.y);
      y += b.h;
    }
    return y;
  };
  return down(model.root, model.root.top);
}
export const lowest = (model) => (model.root ? Math.max(0, ...inOrder(model).map((s) => low(s.box))) : 0);
const usual = (model) => { const g = [...each(model.root)].map((p) => p.e.gap).filter((v) => v > 2 && v < 60); return g.length ? median(g) : 12; };

function lift(model, id) {
  const p = placeOf(model, id);
  if (!p) return null;
  const { node, e } = p, i = node.stack.indexOf(e), was = { x: node.x, w: node.w };
  const sec = p.list.find((s) => s.id === id);
  if (e.pile && e.pile.length > 1) { e.pile = e.pile.filter((s) => s !== sec); return { sec, was, gap: e.gap }; }
  node.stack.splice(i, 1);
  if (i === 0 && node.stack[0]) node.stack[0].gap = e.gap;
  return { sec, was, gap: i ? e.gap : null };
}
/** Takes away columns that became empty. */
function tidy(model, node = model.root) {
  for (let i = 0; i < node.stack.length; i++) {
    const e = node.stack[i];
    if (!e.cols) continue;
    e.cols.forEach((c) => tidy(model, c));
    const full = e.cols.filter((c) => c.stack.length);
    if (full.length === e.cols.length) continue;
    if (!full.length) { node.stack.splice(i--, 1); continue; }
    const x = e.cols[0].x, w = right(e.cols.at(-1)) - x, k = (w - 16 * (full.length - 1)) / full.reduce((n, c) => n + c.w, 0);
    let at = x;
    for (const c of full) { resize(c, at, c.w * k, model.page); at += c.w + 16; }
    if (full.length > 1) { e.cols = full; continue; }
    full[0].stack[0].gap = e.gap;
    node.stack.splice(i, 1, ...full[0].stack);
    i += full[0].stack.length - 1;
  }
}
/** side: before, after, left or right of the target. A number as the target means a whole row of columns. */
export function move(model, id, target, side) {
  if (id === target) return;
  const row = typeof target === 'number' && model.root.stack[target], taken = lift(model, id), p = row ? model.root.stack.includes(row) && { node: model.root, e: row, list: [] } : placeOf(model, target);
  if (!taken || !p) return;
  const { node, e } = p, i = node.stack.indexOf(e), head = (s) => (s && ['heading', 'title'].includes(s.type) ? s.box.h * 0.5 : 0), gap = Math.max(4, taken.gap > 2 ? taken.gap : usual(model), head(side === 'before' ? e.sec : taken.sec));
  if (side === 'left' || side === 'right') {
    const w = (node.w - 16) / 2, at = [{ x: node.x, w }, { x: node.x + w + 16, w }], old = { x: node.x, w: node.w }, mine = side === 'left' ? 0 : 1;
    const cols = at.map((c) => ({ ...c, stack: [] }));
    cols[mine].stack.push({ gap: 0, sec: taken.sec });
    cols[1 - mine].stack.push({ gap: 0, ...(e.pile ? { pile: e.pile } : { sec: e.sec }) });
    adapt(taken.sec, taken.was, cols[mine], model.page);
    for (const s of p.list) adapt(s, old, cols[1 - mine], model.page);
    node.stack[i] = { gap: e.gap, cols };
  } else {
    adapt(taken.sec, taken.was, node, model.page);
    if (side === 'before') { node.stack.splice(i, 0, { gap: e.gap, sec: taken.sec }); e.gap = gap; } else node.stack.splice(i + 1, 0, { gap, sec: taken.sec });
  }
  tidy(model);
}
export function drop(model, id) { lift(model, id); tidy(model); }
export function widen(model, id, w) {
  const p = placeOf(model, id), s = p?.list.find((q) => q.id === id), e = p && parentOf(model.root, p.node)?.e;
  if (e?.cols && e.cols.at(-1) !== p.node && s.box.x + w > p.node.x + p.node.w + 1) { // its column takes room from the others
    const total = e.cols.reduce((n, c) => n + c.w, 0), x = s.box.x - p.node.x, part = Math.min(0.85, (x + w) / total);
    share(model, id, part);
    w = Math.min(w, total * part - x);
  }
  if (s) fit(s, Math.max(24, Math.min(w, model.page.width - s.box.x - 4)), model.page);
}
export function space(model, id, gap) { const p = placeOf(model, id); if (p) p.e.gap = gap; }
export function put(model, id, side) {
  const p = placeOf(model, id), s = p.list.find((q) => q.id === id), words = !['table', 'image', 'slot', 'drawing', 'line', 'list', 'box'].includes(s.type);
  if (words) for (const t of s.things) if (t.kind === 'text') { t.now = { ...t.now, x: p.node.x, w: p.node.w, indent: side === 'left' ? t.now.indent : 0, align: side, auto: false }; boxed(t, model.page); }
  if (words) s.box = { ...around(s.things.map((t) => t.box)), x: p.node.x };
  else shift(s, p.node.x + (p.node.w - s.box.w) * { left: 0, center: 0.5, right: 1 }[side] - s.box.x, 0);
}
/** The columns a section stands in, if there are any: { count, share } where share is how wide its column is. */
export function besides(model, id) { const p = placeOf(model, id), up = p && parentOf(model.root, p.node); return up ? { count: up.e.cols.length, share: p.node.w / up.e.cols.reduce((n, c) => n + c.w, 0) } : null; }
export function share(model, id, part) {
  const p = placeOf(model, id), { e } = parentOf(model.root, p.node), total = e.cols.reduce((n, c) => n + c.w, 0), others = total - p.node.w, gaps = e.cols.slice(1).map((c, i) => c.x - e.cols[i].x - e.cols[i].w);
  let x = e.cols[0].x;
  e.cols.forEach((c, i) => { resize(c, x, c === p.node ? total * part : (c.w / others) * total * (1 - part), model.page); x += c.w + (gaps[i] ?? 0); });
}
export function columns(model, n) {
  const { root } = model, list = [...each(root)], keep = [];
  while (list[0]?.e.sec?.type === 'title') keep.push(list.shift());
  if (!list.length) return;
  const usualGap = usual(model), g = 20, w = (root.w - g * (n - 1)) / n, cols = Array.from({ length: n }, (_, i) => ({ x: root.x + i * (w + g), w, stack: [] }));
  let total = 0;
  for (const p of list) { for (const s of p.list) adapt(s, { x: p.node.x, w: p.node.w }, cols[0], model.page, true); p.h = reach(p.list).h; p.gap = Math.max(4, Math.min(p.e.gap, usualGap * 3)); total += p.h + p.gap; }
  let i = 0, y = 0;
  const goal = total / n;
  for (const [k, p] of list.entries()) {
    const head = p.e.sec?.type === 'heading' ? p.h + (list[k + 1]?.h ?? 0) * 0.5 : p.h / 2;
    if (cols[i].stack.length && i < n - 1 && y + p.gap + head > goal) { i++; y = 0; }
    const first = !cols[i].stack.length;
    cols[i].stack.push({ gap: first ? 0 : p.gap, ...(p.e.pile ? { pile: p.e.pile } : { sec: p.e.sec }) });
    for (const s of p.list) shift(s, cols[i].x - cols[0].x, 0);
    y += p.h + (first ? 0 : p.gap);
  }
  const start = keep.length ? Math.max(8, list[0].e.gap || usualGap) : 0;
  root.stack = [...keep.map((p) => p.e), ...(n === 1 ? cols[0].stack.map((e, k) => (k ? e : { ...e, gap: start })) : [{ gap: start, cols: cols.filter((c) => c.stack.length) }])];
  if (!keep.length) root.stack[0].gap = 0;
}
export function margins(model, side) { resize(model.root, side, model.page.width - side * 2, model.page); }
export function loosen(model, k) { const go = (node) => node.stack.forEach((e, i) => { if (i) e.gap *= k; e.cols?.forEach(go); }); go(model.root); }
/** Uses less space between sections, then smaller letters, until the page holds everything. make() gives a fresh model each time. */
export function squeeze(make) {
  for (const [gap, size] of [[0.85, 1], [0.7, 1], [0.55, 1], [0.55, 0.95], [0.5, 0.9], [0.5, 0.85], [0.45, 0.8], [0.4, 0.74], [0.4, 0.68], [0.35, 0.62]]) {
    const m = make();
    loosen(m, gap);
    if (size < 1) for (const s of inOrder(m)) shrink(s, size, m.page);
    settle(m);
    if (lowest(m) <= m.bottom + 0.5) return m;
  }
  return null;
}
export const planOf = (secs) => secs.map((s) => ({ id: s.id, type: s.type, keys: s.things.map((t) => t.key) }));
