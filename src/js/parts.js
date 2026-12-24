// Sections and parts: how a page is divided. Nothing here touches the screen; studio.js draws it and fills the parts.
//
// A section is { id, x, y, w, h, gap, root }. root is a part, or a split of parts:
//   part   { id, takes, fill, pad, at }        what goes in it, its background, the space inside, and where words stand in it
//   split  { id, dir: 'across' | 'down', kids: [parts or splits], share: [how much of the room each one gets], gap, fill }
//          a background of a split lies behind all its parts and the space between them
import { measureIn, patterns } from '../layouts.mjs';

const id = () => `p${Math.random().toString(36).slice(2, 10)}`;
const SMALL = 12; // points; a part never gets smaller
export const part = (takes = 'any', fill = null) => ({ id: id(), takes, fill });
const named = (node) => (node.dir ? { ...node, id: id(), kids: node.kids.map(named) } : { ...node, id: id() });
export const section = (box, gap = 14, root = part()) => ({ id: id(), ...box, gap, root });
/** The ready-made ways to divide a page or a part. */
export const ready = patterns.slice(1).map(([name, make]) => ({ name, make: () => named(make()) }));

/** Where the parts and the lines between them are. */
export const measure = (s) => measureIn(s.root, s, s.gap);
export const every = function* (node) { yield node; for (const k of node.kids ?? []) yield* every(k); };
/** Finds a part or a split. path: everything around it, from the outside in. */
export function find(list, want) {
  for (const section2 of list) {
    const go = (node, path) => { if (node.id === want) return { section: section2, node, path }; for (const k of node.kids ?? []) { const f = go(k, [...path, node]); if (f) return f; } return null; };
    const f = go(section2.root, []);
    if (f) return { ...f, parent: f.path.at(-1) ?? null };
  }
  return null;
}
export function boxOfNode(sec, node) {
  const all = measure(sec).boxes.filter((b) => [...every(node)].includes(b.node)), x = Math.min(...all.map((b) => b.x)), y = Math.min(...all.map((b) => b.y));
  return { x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y };
}
function replace(f, next) { if (f.parent) f.parent.kids[f.parent.kids.indexOf(f.node)] = next; else f.section.root = next; }

/** The background goes to the split around the part. The words keep their distance from its edge. */
function lift(node) { node.fill = null; if (!node.dir) node.pad ??= 10; }

/** Splits a part in two or more. What was in it stays in the first one. */
export function split(list, want, dir, count = 2) {
  const f = find(list, want), more = Array.from({ length: count - 1 }, () => part(f.node.dir ? 'any' : f.node.takes)), fill = f.node.fill ?? null;
  if (fill) lift(f.node);
  for (const m of more) { if (f.node.pad !== undefined) m.pad = f.node.pad; if (f.node.at) m.at = f.node.at; }
  if (f.parent?.dir === dir && !fill) {
    const i = f.parent.kids.indexOf(f.node), each = f.parent.share[i] / count;
    f.parent.share.splice(i, 1, ...Array(count).fill(each));
    f.parent.kids.splice(i + 1, 0, ...more);
  } else replace(f, { id: id(), dir, kids: [f.node, ...more], share: Array(count).fill(1 / count), fill });
  return want;
}
/** Divides a part in rows and columns, close together, like a table. The columns of all rows keep the same widths. */
export function table(list, want, cols, rows) {
  const line = (kids, dir, more) => (kids.length === 1 ? kids[0] : { id: id(), dir, gap: 4, kids, share: kids.map(() => 1 / kids.length), ...more });
  return shape(list, want, () => line(Array.from({ length: rows }, () => line(Array.from({ length: cols }, () => part()), 'across')), 'down', { table: true }));
}
/** After a change in one row of a table the other rows follow. */
function level(list, node) {
  const up = find(list, node.id).parent;
  if (up?.table) for (const k of up.kids) if (k.dir === node.dir && k.kids.length === node.kids.length) k.share = [...node.share];
}
/** Divides a part in a ready-made way. What was in it stays in the first part. */
export function shape(list, want, make) {
  const f = find(list, want), next = make(), first = [...every(next)].find((n) => !n.dir);
  if (f.node.fill && next.dir) { next.fill = f.node.fill; lift(f.node); for (const n of every(next)) if (!n.dir) n.pad ??= 10; }
  if (!f.node.dir) { const takes = f.node.takes === 'any' ? first.takes : f.node.takes; Object.assign(first, f.node, { takes }); }
  replace(f, next);
  return first.id;
}
/** Takes a part out. The one next to it gets its room. */
export function remove(list, want) {
  const f = find(list, want);
  if (!f.parent) { list.splice(list.indexOf(f.section), 1); return null; }
  const { parent } = f, i = parent.kids.indexOf(f.node), share = parent.share[i], next = parent.kids[i ? i - 1 : 1];
  parent.kids.splice(i, 1);
  parent.share.splice(i, 1);
  parent.share[Math.max(0, i - 1)] += share;
  if (parent.kids.length === 1) { // one left, so the split goes away and may join the split around it
    const [only] = parent.kids, up = f.path.at(-2);
    only.fill ??= parent.fill ?? null;
    if (!up) f.section.root = only;
    else if (only.dir === up.dir && !only.fill) { const j = up.kids.indexOf(parent), s = up.share[j]; up.kids.splice(j, 1, ...only.kids); up.share.splice(j, 1, ...only.share.map((v) => v * s)); } else up.kids[up.kids.indexOf(parent)] = only;
  }
  return [...every(next)].find((n) => !n.dir).id;
}
/** Sets the width or height of a part, taking the room from the one next to it. Says whether that was possible. */
export function resize(list, want, dir, long) {
  const f = find(list, want), chain = [...f.path, f.node];
  for (let k = chain.length - 1; k > 0; k--) {
    const up = chain[k - 1];
    if (up.dir !== dir) continue;
    if (up.table || f.path[k - 2]?.table) { // in a table all the others give or get their part
      const i = up.kids.indexOf(chain[k]), { room } = measure(f.section).bars.find((b) => b.node === up), least = Math.min(SMALL / room, 0.5 / up.kids.length), v = Math.max(least, Math.min(1 - least * (up.kids.length - 1), long / room)), rest = 1 - up.share[i];
      up.share = up.share.map((s, n) => (n === i ? v : (s / rest) * (1 - v)));
      level(list, up);
      return true;
    }
    const i = up.kids.indexOf(chain[k]), j = i + 1 < up.kids.length ? i + 1 : i - 1, { room } = measure(f.section).bars.find((b) => b.node === up), both = up.share[i] + up.share[j], least = Math.min(SMALL / room, both / 3);
    up.share[i] = Math.max(least, Math.min(both - least, long / room));
    up.share[j] = both - up.share[i];
    level(list, up);
    return true;
  }
  return false;
}
/** Moves the line after part n of a split. at: the new place of its middle, in points from where the split begins. */
export function slide(list, want, n, at) {
  const { section: s, node } = find(list, want), bar = measure(s).bars.find((b) => b.node === node && b.n === n), gap = node.gap ?? s.gap;
  const before = node.share.slice(0, n).reduce((t, v) => t + v, 0), both = node.share[n] + node.share[n + 1], least = Math.min(SMALL / bar.room, both / 3);
  node.share[n] = Math.max(least, Math.min(both - least, (at - gap * (n + 0.5)) / bar.room - before));
  node.share[n + 1] = both - node.share[n];
  level(list, node);
}
export function even(list, want) { const { node } = find(list, want); if (node.dir) { node.share = node.kids.map(() => 1 / node.kids.length); level(list, node); } }
/** Puts what is in one part, with its background, in the place of another. */
export function trade(list, a, b) {
  const f = find(list, a), g = find(list, b), was = { ...f.node };
  for (const [to, from] of [[f.node, { ...g.node }], [g.node, was]]) { for (const k of Object.keys(to)) delete to[k]; Object.assign(to, from); }
}

// ---------- things that lie on a part: shapes, drawings, links, signatures ----------
// Such a thing has `host`: { id, v, box: the part then, was: the thing then }. When the part changes, the thing goes with it.
const has = (b, [x, y]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const within = (b, o) => { const w = Math.max(o.w, 1), t = Math.max(o.h, 1); return (Math.max(0, Math.min(b.x + b.w, o.x + w) - Math.max(b.x, o.x)) * Math.max(0, Math.min(b.y + b.h, o.y + t) - Math.max(b.y, o.y))) / (w * t); };
const byTop = (list) => [...list].sort((a, b) => a.w * a.h - b.w * b.h);
/** The part under a point, on the topmost section there. */
export function partAt(list, point) {
  for (const s of byTop(list)) if (has(s, point)) { const b = measure(s).boxes.find((o) => has(o, point)); return b ? { node: b.node, section: s, box: { x: b.x, y: b.y, w: b.w, h: b.h } } : null; }
  return null;
}
/** The part, or the group of parts, that a thing with this box belongs to. at: the pointer, when the thing is carried there. */
export function hostFor(list, o, { at = null, exact = false } = {}) {
  const mid = [o.x + o.w / 2, o.y + o.h / 2];
  for (const s of byTop(list)) {
    if (!has(s, at ?? mid)) continue;
    const all = measure(s).boxes, first = all.find((b) => has(b, at ?? mid)) ?? [...all].sort((a, b) => within(b, o) - within(a, o))[0], f = find([s], first.node.id);
    for (const node of [f.node, ...[...f.path].reverse()]) {
      const box = boxOfNode(s, node);
      if (at ? o.w * o.h <= 2.5 * box.w * box.h : within(box, o) >= (exact ? 0.97 : 0.7)) return { node, section: s, box };
    }
  }
  return null;
}
/** Moves a thing inside a box, and makes it smaller when it is too big for it. */
export function fitIn(o, b, keep = false) {
  let { w, h: t } = o;
  if (keep) { const k = Math.min(1, b.w / w, b.h / t); w *= k; t *= k; } else { w = Math.min(w, b.w); t = Math.min(t, b.h); }
  return { x: Math.max(b.x, Math.min(o.x, b.x + b.w - w)), y: Math.max(b.y, Math.min(o.y, b.y + b.h - t)), w, h: t };
}
/** Where a thing goes when its part is now b: what filled the part still fills it, what stood at an edge or in the middle still stands there. */
export function goWith(host, b, { keep = false, rigid = false } = {}) {
  const { box: p, was: o } = host, near = 3;
  const fills = (a, long) => a[0] <= Math.max(near, long * 0.12) && a[1] <= Math.max(near, long * 0.12), wide = fills([o.x - p.x, p.x + p.w - o.x - o.w], p.w), high = fills([o.y - p.y, p.y + p.h - o.y - o.h], p.h);
  const k = rigid ? 1 : keep && (wide || high) ? Math.min(b.w / p.w, b.h / p.h) : Math.min(1, b.w / p.w, b.h / p.h);
  const go = (from, long, size, to, room, full) => {
    const a = from - to.old, z = to.old + long - from - size;
    if (full && !keep && !rigid) return [to.now + a, Math.max(1, room - a - z)];
    const s = size * k;
    if (full) return [to.now + (room - s) / 2, s];
    if (Math.abs(a - z) <= near) return [to.now + (room - s) / 2, s];
    if (a > near && Math.abs(z) <= near) return [to.now + room - z - s, s];
    return [to.now + a * k, s]; // all other things keep their distance from the top left, so a drawing stays together
  };
  const [x, w] = go(o.x, p.w, o.w, { old: p.x, now: b.x }, b.w, wide), [y, t] = go(o.y, p.h, o.h, { old: p.y, now: b.y }, b.h, high);
  return { x, y, w, h: t };
}
