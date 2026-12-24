// Finds skipped page numbers and repeated pages. No page elements in here, so it can be tested on its own.

const NUMBER = /^[-–—(\[|]*(\d{1,4})[-–—)\]|.]*$/;

/** Numbers near the top or bottom edge that could be the page number. page: { width, height, words: [{ text, x, y, w, h }] } */
export function candidates(page) {
  const out = [];
  const edge = page.words.map((w) => ({ ...w, mid: (w.y + w.h / 2) / page.height })).filter((w) => w.mid < 0.13 || w.mid > 0.87);
  edge.forEach((w, i) => {
    const pair = /^(\d{1,4})\/(\d{1,4})$/.exec(w.text), m = pair ?? NUMBER.exec(w.text);
    if (!m || Number(m[1]) < 1) return;
    const line = edge.filter((o) => Math.abs(o.mid - w.mid) * page.height < Math.max(o.h, w.h) * 0.6).sort((a, b) => a.x - b.x);
    const at = line.indexOf(w), before = line[at - 1]?.text ?? '', after = line[at + 1]?.text ?? '';
    if (/^(of|\/)$/i.test(before) && line[at - 2] && /\d/.test(line[at - 2].text)) return; // the total in "3 of 12"
    const total = pair ? Number(pair[2]) : /^(of|\/)$/i.test(after) && /^\d{1,4}\W?$/.test(line[at + 2]?.text ?? '') ? parseInt(line[at + 2].text, 10) : null;
    out.push({ value: Number(m[1]), total, y: w.mid, x: (w.x + w.w / 2) / page.width, sure: (/^(page|pg\.?|p\.?|පිටුව|பக்கம்)$/i.test(before) ? 2 : 0) + (total ? 2 : 0) + (line.length === 1 ? 1 : 0), i });
  });
  return out;
}

/** Picks one number for each page so that together they count up. Returns [{ value, total } | null] */
export function numbers(pages) {
  const all = pages.map(candidates);
  // A year or a phone number in a heading is the same on every page.
  const times = new Map();
  for (const list of all) for (const v of new Set(list.map((c) => c.value))) times.set(v, (times.get(v) ?? 0) + 1);
  const most = Math.max(2, pages.length * 0.15);
  const lists = all.map((l) => l.filter((c) => times.get(c.value) <= most));
  const nodes = [];
  lists.forEach((list, page) => {
    for (const c of list) {
      const node = { ...c, page, score: c.sure * 0.5, from: null };
      for (let k = nodes.length - 1; k >= 0 && nodes[k].page >= page - 15; k--) {
        const p = nodes[k];
        if (p.page === page) continue;
        const dv = c.value - p.value, di = page - p.page;
        const step = dv === di ? 4 : dv > di && dv - di <= 20 ? 1 : dv <= di && dv >= -20 ? 0.5 : -4;
        const place = Math.abs(p.y - c.y) < 0.04 ? 1 : -2;
        const score = p.score + step + place + c.sure * 0.5;
        if (score > node.score) { node.score = score; node.from = p; }
      }
      nodes.push(node);
    }
  });
  const out = pages.map(() => null);
  const chain = [];
  for (let n = nodes.reduce((a, b) => (!a || b.score > a.score ? b : a), null); n; n = n.from) chain.unshift(n);
  const steps = chain.slice(1).filter((c, i) => c.value - chain[i].value === c.page - chain[i].page).length;
  if (chain.length >= 3 && steps >= (chain.length - 1) * 0.4) for (const c of chain) out[c.page] = c;
  return out;
}

const listed = (a) => (a.length === 1 ? `Page ${a[0]} is` : `Pages ${a.slice(0, -1).join(', ')} and ${a.at(-1)} are`);

/** What is wrong with the numbers. found: from numbers(). Each problem: { text, pages: [index] } */
export function gaps(found) {
  const seq = found.map((f, page) => f && { ...f, page }).filter(Boolean);
  const out = [];
  if (!seq.length) return out;
  const have = new Set(seq.map((s) => s.value));
  let top = null;
  for (const s of seq) {
    if (!top) {
      const short = s.value - 1 - s.page;
      if (short > 0) out.push({ text: `The first number is ${s.value}, so ${short === 1 ? 'a page' : `${short} pages`} before it may be missing.`, pages: [s.page] });
      top = s;
      continue;
    }
    const between = s.page - top.page - 1; // pages without a number
    if (s.value > top.value) {
      const lost = [];
      for (let v = top.value + 1; v < s.value; v++) if (!have.has(v)) lost.push(v);
      if (lost.length > between) {
        out.push(between ? { text: `${lost.length - between === 1 ? 'A page' : `${lost.length - between} pages`} may be missing between number ${top.value} and number ${s.value}.`, pages: [top.page, s.page] }
          : { text: `${lost.length > 8 ? `Pages ${lost[0]} to ${lost.at(-1)} are` : listed(lost)} missing.`, pages: [top.page, s.page] });
      }
      top = s;
    } else if (s.value === top.value) top = s;
    else if (!seq.some((o) => o.page < s.page && o.value === s.value)) {
      out.push({ text: `Page number ${s.value} comes after ${top.value}, so it is in the wrong place.`, pages: [top.page, s.page] });
    }
  }
  const totals = seq.map((s) => s.total).filter(Boolean);
  const total = totals.length >= seq.length * 0.6 && totals.every((t) => t === totals[0]) ? totals[0] : null;
  if (total && top.value < total && found.length - 1 - top.page < total - top.value) out.push({ text: `The pages say there are ${total}, but the last number is ${top.value}.`, pages: [top.page] });
  return out;
}

const triples = (words) => { const s = new Set(); for (let i = 0; i + 2 < words.length; i++) s.add(words.slice(i, i + 3).join(' ')); return s; };
export function alike(a, b) {
  if (!a.size || !b.size) return 0;
  let same = 0;
  for (const t of a) if (b.has(t)) same++;
  return same / (a.size + b.size - same);
}

/** pages: [{ words, scan, blank, look }] where look is a small grey picture. Gives pairs of [earlier, later]. */
export function repeats(pages, found) {
  const plain = pages.map((p) => p.words.map((w) => w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean));
  const sets = plain.map(triples), exact = plain.map((w) => w.join(' '));
  const out = [];
  for (let b = 1; b < pages.length; b++) {
    if (pages[b].blank) continue;
    for (let a = 0; a < b; a++) {
      if (pages[a].blank) continue;
      if (found[a] && found[b] && found[a].value !== found[b].value) continue;
      const few = Math.min(plain[a].length, plain[b].length) < 12;
      const off = () => { let n = 0; const p = pages[a].look, q = pages[b].look; if (p.length !== q.length) return 99; for (let i = 0; i < p.length; i++) n += Math.abs(p[i] - q[i]); return n / p.length; };
      const same = pages[a].scan || pages[b].scan ? (few ? off() < 2 && Math.abs(plain[a].length - plain[b].length) < 3 : alike(sets[a], sets[b]) > 0.6) : exact[a] === exact[b] && off() < 1;
      if (same) { out.push([a, b]); break; }
    }
  }
  return out;
}
