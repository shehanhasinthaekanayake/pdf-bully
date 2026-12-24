// Works out headings, paragraphs, lists, columns and tables from the letters and lines on a page.
// No page elements in here, so it can be tested on its own. All positions are in points from the top left.

const BULLET = /^[•●▪■◦○‣⁃∙·*–—-](?=\s|$)/;
const NUMBERED = /^(\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])(?=\s|$)/;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const right = (s) => s.x + s.w;
const textOf = (s) => s.runs.map((r) => r.text).join('');

/** Joins runs that sit next to each other into segments, split wherever there is a wide gap. */
export function segments(runs) {
  const rows = [];
  for (const r of runs.filter((r) => r.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.findLast((q) => Math.abs(q.y - r.y) < Math.max(q.size, r.size) * 0.35);
    if (row) { row.runs.push(r); row.size = Math.max(row.size, r.size); } else rows.push({ y: r.y, size: r.size, runs: [r] });
  }
  const first = split(rows, () => false);
  // Where several rows start a piece at the same place, that place is a column, even across a narrow gap.
  const starts = new Map();
  for (const s of first) { const k = Math.round(s.x); starts.set(k, (starts.get(k) ?? 0) + 1); }
  const popular = (x) => [-1, 0, 1].reduce((n, d) => n + (starts.get(Math.round(x) + d) ?? 0), 0) >= 3;
  return split(rows, popular);
}

function split(rows, column) {
  const out = [];
  for (const row of rows) {
    let seg = null, lead = null;
    for (const r of row.runs.sort((a, b) => a.x - b.x)) {
      const gap = seg ? r.x - right(seg) : 0;
      const marker = seg && seg === lead && (BULLET.test(textOf(seg)) || NUMBERED.test(textOf(seg))) && textOf(seg).trim().length < 6;
      if (!seg || (gap > Math.max(9, r.size * 1.25) && !(marker && gap < r.size * 3)) || (gap > r.size * 0.45 && !marker && column(r.x)) || gap < -r.size * 2) {
        seg = { x: r.x, w: r.w, y: r.y, size: r.size, runs: [] };
        out.push(seg);
        lead ??= seg;
      } else if (gap > r.size * 0.12 && !/\s$/.test(textOf(seg)) && !/^\s/.test(r.text)) seg.runs.push({ ...r, text: ' ', w: gap });
      seg.runs.push(r);
      seg.w = Math.max(right(seg), right(r)) - seg.x;
      if (r.size > seg.size) { seg.size = r.size; seg.y = r.y; }
    }
  }
  return out;
}

// ---------- tables drawn with lines ----------

function cluster(values, near = 3) {
  const out = [];
  for (const v of [...values].sort((a, b) => a - b)) if (!out.length || v - out.at(-1) > near) out.push(v);
  return out;
}

export function ruledTables(rules) {
  const hs = rules.filter((r) => r.y1 === r.y2 && r.x2 - r.x1 > 4), vs = rules.filter((r) => r.x1 === r.x2 && r.y2 - r.y1 > 4);
  const all = [...hs, ...vs];
  if (all.length > 6000) return [];
  const group = all.map((_, i) => i);
  const find = (i) => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
  hs.forEach((h, i) => vs.forEach((v, j) => {
    if (v.x1 > h.x1 - 3 && v.x1 < h.x2 + 3 && h.y1 > v.y1 - 3 && h.y1 < v.y2 + 3) group[find(i)] = find(hs.length + j);
  }));
  const parts = new Map();
  all.forEach((r, i) => { const k = find(i); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(r); });
  const tables = [];
  for (const part of parts.values()) {
    const h = part.filter((r) => r.y1 === r.y2), v = part.filter((r) => r.x1 === r.x2);
    const xs = cluster(v.map((r) => r.x1)), ys = cluster(h.map((r) => r.y1));
    if (xs.length < 3 || ys.length < 3) continue;
    const vAt = (x, y) => v.some((r) => Math.abs(r.x1 - x) <= 3 && r.y1 - 2 <= y && r.y2 + 2 >= y);
    const hAt = (y, x) => h.some((r) => Math.abs(r.y1 - y) <= 3 && r.x1 - 2 <= x && r.x2 + 2 >= x);
    const mid = (a, i) => (a[i] + a[i + 1]) / 2;
    const cells = [], taken = new Set();
    for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < xs.length - 1; j++) {
      if (taken.has(`${i},${j}`)) continue;
      let cs = 1, rs = 1;
      while (j + cs < xs.length - 1 && !taken.has(`${i},${j + cs}`) && !vAt(xs[j + cs], mid(ys, i))) cs++;
      const open = (row) => Array.from({ length: cs }, (_, k) => k).every((k) => !taken.has(`${row},${j + k}`) && !hAt(ys[row], mid(xs, j + k)))
        && Array.from({ length: cs - 1 }, (_, k) => k + 1).every((k) => !vAt(xs[j + k], mid(ys, row)));
      while (i + rs < ys.length - 1 && open(i + rs)) rs++;
      for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) taken.add(`${i + a},${j + b}`);
      cells.push({ row: i, col: j, rowSpan: rs, colSpan: cs, x: xs[j], y: ys[i], w: xs[j + cs] - xs[j], h: ys[i + rs] - ys[i], segs: [] });
    }
    tables.push({ xs, ys, cells, x: xs[0], y: ys[0], w: xs.at(-1) - xs[0], h: ys.at(-1) - ys[0] });
  }
  return tables;
}

// ---------- paragraphs ----------

/** Turns segments (one per line, top to bottom) into paragraphs. */
export function paragraphs(segs, { left, width, body }) {
  const out = [];
  let prev = null;
  for (const seg of segs) {
    const text = textOf(seg).trim();
    const mark = BULLET.exec(text) ?? NUMBERED.exec(text);
    const list = !mark || mark[0].length === text.length ? null : BULLET.test(text) ? 'bullet' : 'number';
    const p = out.at(-1);
    const gap = prev ? seg.y - prev.y : 0;
    const reached = prev && right(prev) > left + width - Math.max(width * 0.22, 12) || (p && p.centred && Math.abs(seg.x + seg.w / 2 - left - width / 2) < 4);
    const sameSize = prev && Math.abs(seg.size - prev.size) < prev.size * 0.12;
    const sameWeight = prev && allBold(seg) === allBold(prev) || !allBold(prev ?? seg);
    const inset = p && Math.abs(seg.x - (p.list ? p.textX : p.lines.length > 1 ? p.x : seg.x)) < Math.max(4, seg.size * 0.6);
    const indented = p && !p.list && p.lines.length > 0 && seg.x - p.x > seg.size * 0.9 && !p.centred;
    if (p && !list && sameSize && sameWeight && gap > 0 && gap < seg.size * 1.75 && (!p.pitch || gap < p.pitch * 1.25) && reached && (inset || p.centred) && !indented) {
      p.lines.push(seg);
      p.pitch = gap;
      p.x = Math.min(p.x, p.list ? p.x : seg.x);
      p.right = Math.max(p.right, right(seg));
    } else {
      const middle = seg.x + seg.w / 2 - left - width / 2;
      const slack = width - seg.w;
      const centred = !list && slack > width * 0.08 && Math.abs(middle) < Math.max(3, width * 0.012) && seg.x - left > 12;
      const atRight = !list && !centred && seg.x - left > width * 0.4 && Math.abs(left + width - right(seg)) < 4;
      out.push({ type: 'para', lines: [seg], x: seg.x, right: right(seg), y: seg.y, size: seg.size, gap: Math.max(0, gap - seg.size * 1.2), list, centred, atRight, textX: list ? markerEnd(seg) : seg.x });
    }
    prev = seg;
  }
  for (const p of out) {
    p.left = p.x - left;
    p.runs = joinLines(p.lines, p.list);
    const length = p.runs.reduce((n, r) => n + r.text.length, 0);
    if (!p.list && length < 160 && p.lines.length < 4 && (p.size > body * 1.15 || (p.size >= body * 1.02 && p.lines.every(allBold) && length < 90))) p.heading = true;
  }
  return out;
}

const allBold = (s) => s.runs.every((r) => r.bold || !r.text.trim());

function markerEnd(seg) {
  let seen = 0;
  for (const r of seg.runs) {
    seen += r.text.trim().length;
    const t = textOf(seg).trim();
    const m = (BULLET.exec(t) ?? NUMBERED.exec(t))[0].length;
    if (r.text.trim() && seen > m) {
      const lead = r.text.length - r.text.trimStart().length;
      return seen - r.text.trim().length >= m ? r.x : r.x + (r.w * (m + 1 + lead)) / r.text.length;
    }
  }
  return seg.x + seg.size * 1.5;
}

/** One list of styled runs. Lines are joined with a space, and words split by a hyphen are joined back. */
function joinLines(lines, list) {
  const runs = [];
  lines.forEach((line, i) => {
    line.runs.forEach((r, k) => {
      let { text } = r;
      if (i && !k) {
        const last = runs.at(-1);
        text = text.trimStart();
        if (/\p{Ll}-$/u.test(last.text) && /^\p{Ll}/u.test(text)) last.text = last.text.slice(0, -1);
        else if (!/\s$/.test(last.text) && !/[\u3040-\u9fff]$/.test(last.text)) last.text += ' ';
      }
      const last = runs.at(-1);
      const same = last && (!r.text.trim() || (last.bold === r.bold && last.italic === r.italic && last.color === r.color && last.font === r.font && Math.abs(last.size - r.size) < 0.6));
      if (same) last.text += text; else runs.push({ text, bold: !!r.bold, italic: !!r.italic, size: r.size, color: r.color, font: r.font });
    });
  });
  if (runs.length) {
    runs[0].text = runs[0].text.trimStart();
    if (list) {
      let cut = (BULLET.exec(runs.map((r) => r.text).join('')) ?? NUMBERED.exec(runs.map((r) => r.text).join('')))[0].length;
      let marker = '';
      while (cut && runs.length) {
        marker += runs[0].text.slice(0, cut);
        const n = Math.min(cut, runs[0].text.length);
        runs[0].text = runs[0].text.slice(n);
        cut -= n;
        if (!runs[0].text) runs.shift();
      }
      while (runs.length && !runs[0].text.trim()) runs.shift();
      if (runs.length) runs[0].text = runs[0].text.trimStart();
      runs.marker = marker;
    }
    if (runs.length) runs.at(-1).text = runs.at(-1).text.trimEnd();
  }
  return runs;
}

// ---------- columns and tables without lines ----------

function spans(segs, gap) {
  const out = [];
  for (const s of [...segs].sort((a, b) => a.x - b.x)) {
    const last = out.at(-1);
    if (last && s.x < last[1] + gap) last[1] = Math.max(last[1], right(s)); else out.push([s.x, right(s)]);
  }
  return out;
}

/** Looks for running text set in two columns and gives the part of the page where it happens. */
function gutter(segs, left, width) {
  let best = null;
  for (let x = left + width * 0.25; x < left + width * 0.75; x += 3) {
    const blockers = segs.filter((s) => s.x < x + 4 && right(s) > x - 4).map((s) => s.y).sort((a, b) => a - b);
    const edges = [-Infinity, ...blockers, Infinity];
    for (let i = 0; i + 1 < edges.length; i++) {
      const open = segs.filter((s) => s.y > edges[i] + 1 && s.y < edges[i + 1] - 1).sort((p, q) => p.y - q.y);
      // An empty strip across both sides ends the columns.
      const bands = [];
      for (const s of open) if (bands.length && s.y - bands.at(-1).at(-1).y < s.size * 2.3) bands.at(-1).push(s); else bands.push([s]);
      for (const inside of bands) {
        const L = inside.filter((s) => right(s) <= x), R = inside.filter((s) => s.x >= x);
        if (L.length < 4 || R.length < 4 || (best && inside.length <= best.count)) continue;
        const good = (side) => {
          const extent = Math.max(...side.map(right)) - Math.min(...side.map((s) => s.x));
          return extent > width * 0.2 && median(side.map((s) => s.w)) > extent * 0.6 && median(side.map((s) => textOf(s).length)) > 22;
        };
        if (good(L) && good(R)) best = { x, count: inside.length, top: inside[0].y, bottom: inside.at(-1).y };
      }
    }
  }
  return best;
}

function flow(segs, box, body, rules) {
  if (!segs.length) return [];
  const cut = gutter(segs, box.left, box.width);
  if (cut) {
    const inside = (s) => s.y >= cut.top - 1 && s.y <= cut.bottom + 1;
    const part = (test, b = box) => flow(segs.filter(test), b, body, rules);
    const L = segs.filter((s) => inside(s) && s.x < cut.x), R = segs.filter((s) => inside(s) && s.x >= cut.x);
    const area = (side) => { const l = Math.min(...side.map((s) => s.x)); return { left: l, width: Math.max(...side.map(right)) - l }; };
    const first = flow(L, area(L), body, rules), second = flow(R, area(R), body, rules);
    // A sentence that runs from one column into the next stays one paragraph.
    const [a, b] = [first.at(-1), second[0]];
    if (a?.type === 'para' && b?.type === 'para' && !a.heading && !b.heading && !b.list && Math.abs(a.size - b.size) < 0.6 && a.runs.length && /^\p{Ll}/u.test(b.runs[0]?.text ?? '') && !/[.!?:]$/.test(a.runs.at(-1).text)) {
      a.runs.at(-1).text += ' ';
      a.runs.push(...b.runs);
      second.shift();
    }
    return [...part((s) => s.y < cut.top - 1), ...first, ...second, ...part((s) => s.y > cut.bottom + 1)];
  }
  const lines = [];
  for (const s of [...segs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = lines.at(-1);
    if (l && Math.abs(l.y - s.y) < s.size * 0.35) l.segs.push(s); else lines.push({ y: s.y, segs: [s] });
  }
  const out = [];
  let plain = [];
  const flush = () => { if (plain.length) out.push(...paragraphs(plain, { ...box, body })); plain = []; };
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].segs.length < 2) { plain.push(...lines[i].segs); continue; }
    let j = i, cols = spans(lines[i].segs, 6);
    const taken = [...lines[i].segs];
    while (j + 1 < lines.length) {
      const next = lines[j + 1];
      const size = next.segs[0].size;
      if (next.y - lines[j].y > Math.max(size * 3.6, 32)) break;
      const now = spans([...taken, ...next.segs], 6);
      if (now.length < cols.length) break;
      cols = now;
      taken.push(...next.segs);
      j++;
    }
    const pitch = median(lines.slice(i, j + 1).map((l, k, a) => (k ? l.y - a[k - 1].y : 0)).slice(1));
    // A lone line under the table is normally the next paragraph, not another row.
    while (j > i && lines[j].segs.length < 2 && (lines[j].y - lines[j - 1].y > pitch * 1.15 || lines[j].segs[0].size > median(taken.map((s) => s.size)) * 1.1)) j--;
    const used = lines.slice(i, j + 1);
    if (used.filter((l) => l.segs.length > 1).length < 2) {
      // Text pushed to both edges of one line, such as a name and a date.
      const [first, ...rest] = lines[i].segs;
      flush();
      const p = paragraphs([first], { ...box, body })[0];
      p.tabs = rest.map((s) => ({ x: s.x - box.left, runs: joinLines([s]) }));
      p.heading = false;
      out.push(p);
      continue;
    }
    flush();
    cols = spans(used.flatMap((l) => l.segs), 6);
    const rows = [];
    // Lines ruled under each row say exactly where rows end.
    const [from, to] = [cols[0][0], cols.at(-1)[1]];
    const cuts = cluster(rules.filter((r) => r.y1 > used[0].y && r.y1 < used.at(-1).y && Math.min(r.x2, to) - Math.max(r.x1, from) > (to - from) * 0.6).map((r) => r.y1));
    const byRule = cuts.length > 1;
    used.forEach((l, k) => {
      const cells = cols.map(() => []);
      for (const s of l.segs) cells[cols.findIndex((c) => s.x >= c[0] - 1 && s.x <= c[1])].push(s);
      const gap = k ? l.y - used[k - 1].y : 0;
      // A line that skips the first column and sits close under the last one is wrapped text.
      const wrapped = byRule ? k > 0 && !cuts.some((y) => y > used[k - 1].y && y < l.y) : rows.length && gap < pitch * 0.85 && l.segs.length < cols.length || (rows.length && !cells[0].length && gap < l.segs[0].size * 1.45);
      if (wrapped) cells.forEach((c, n) => rows.at(-1)[n].push(...c)); else rows.push(cells);
    });
    for (let c = cols.length - 1; c >= 0; c--) if (rows.every((r) => !r[c].some((q) => textOf(q).trim()))) { cols.splice(c, 1); rows.forEach((r) => r.splice(c, 1)); }
    const xs = [cols[0][0], ...cols.slice(1).map((c, n) => (cols[n][1] + c[0]) / 2), cols.at(-1)[1]];
    out.push(makeTable({
      xs, y: used[0].y, ruled: false,
      cells: rows.flatMap((r, row) => r.map((s, col) => ({ row, col, rowSpan: 1, colSpan: 1, x: xs[col], y: r.flat()[0]?.y ?? 0, h: 0, w: xs[col + 1] - xs[col], segs: s, pad: 0 }))),
      rows: rows.length,
    }, body));
    i = j;
  }
  flush();
  return out;
}

function makeTable(t, body) {
  const cells = t.cells.map((c) => {
    const segs = [...c.segs].sort((a, b) => (Math.abs(a.y - b.y) < a.size * 0.35 ? a.x - b.x : a.y - b.y));
    const lines = [];
    for (const s of segs) {
      const l = lines.at(-1);
      if (l && Math.abs(l.y - s.y) < s.size * 0.35) lines[lines.length - 1] = { ...l, runs: [...l.runs, { ...s.runs[0], text: ' ' }, ...s.runs], w: right(s) - l.x }; else lines.push(s);
    }
    const l = Math.min(...lines.map((s) => s.x)) - c.x, r = c.x + c.w - Math.max(...lines.map(right));
    const align = !lines.length || Math.abs(l - r) < 3 && l < 9 ? 'left' : t.ruled && Math.abs(l - r) < Math.max(3, c.w * 0.05) ? 'center' : t.ruled && r < 9 && l > r * 2 + 4 ? 'right' : 'left';
    return { ...c, segs: undefined, align, lines, paras: paragraphs(lines, { left: c.x, width: c.w, body }).map((p) => ({ ...p, heading: false })), text: lines.map((s) => textOf(s).trim()).join(' ').replace(/\s+/g, ' ') };
  });
  const cols = t.xs.length - 1;
  if (!t.ruled) for (let c = 0; c < cols; c++) {
    // Without lines, a column is right-aligned when its right edges line up better than its left ones.
    const own = cells.filter((x) => x.col === c && x.lines.length);
    const spread = (a) => Math.max(...a) - Math.min(...a);
    if (own.length > 1 && spread(own.map((x) => right(x.lines[0]))) + 2 < spread(own.map((x) => x.lines[0].x))) own.forEach((x) => { x.align = 'right'; });
  }
  return { type: 'table', ruled: t.ruled, y: t.y, x: t.xs[0], widths: t.xs.slice(1).map((x, i) => x - t.xs[i]), rows: t.rows, cells };
}

/** page: { width, height, runs, rules, figures } -> { blocks, left, width, body } */
export function readLayout(page) {
  const inBox = (s, b, pad = 1) => s.x + s.w / 2 > b.x - pad && s.x + s.w / 2 < b.x + b.w + pad && s.y - s.size * 0.3 > b.y - pad && s.y - s.size * 0.3 < b.y + b.h + pad;
  const figures = page.figures ?? [];
  let runs = page.runs.filter((r) => !figures.some((f) => f.text && inBox(r, f)));
  const sizes = new Map();
  for (const r of runs) { const k = Math.round(r.size * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + r.text.length); }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;

  const tables = [];
  for (const t of ruledTables(page.rules ?? [])) {
    const own = runs.filter((r) => inBox(r, t));
    // Split at cell edges first, so text in neighbouring cells is never joined.
    for (const c of t.cells) c.segs = segments(own.filter((r) => inBox(r, c, 0.01)));
    if (t.cells.length < 4 || t.cells.filter((c) => c.segs.length).length < t.cells.length * 0.3) continue;
    runs = runs.filter((r) => !own.includes(r));
    tables.push(makeTable({ ...t, ruled: true, rows: t.ys.length - 1 }, body));
  }
  const segs = segments(runs);
  const edges = [...segs.map((s) => s.x), ...tables.map((t) => t.x)];
  const left = edges.length ? Math.min(...edges) : 72;
  const end = Math.max(left + page.width * 0.4, ...segs.map(right), ...tables.map((t) => t.x + t.widths.reduce((a, b) => a + b, 0)));
  const box = { left, width: end - left };

  // Browsers draw the line under a row in one piece per cell, so join the pieces.
  const across = [];
  for (const r of (page.rules ?? []).filter((r) => r.y1 === r.y2).sort((a, b) => Math.round(a.y1) - Math.round(b.y1) || a.x1 - b.x1)) {
    const last = across.at(-1);
    if (last && Math.abs(last.y1 - r.y1) < 1.2 && r.x1 < last.x2 + 3) last.x2 = Math.max(last.x2, r.x2); else across.push({ ...r });
  }
  // Drawn tables and pictures cut the page into bands, and text flows inside each band.
  const solid = [...tables, ...figures.map((f) => ({ ...f, type: 'image' }))].sort((a, b) => a.y - b.y);
  const blocks = [];
  let rest = segs;
  for (const s of solid) {
    const above = rest.filter((q) => q.y < s.y + (s.type === 'image' ? 6 : 2));
    rest = rest.filter((q) => !above.includes(q));
    blocks.push(...flow(above, box, body, across), s);
  }
  blocks.push(...flow(rest, box, body, across));
  return { blocks, left, width: box.width, body };
}
