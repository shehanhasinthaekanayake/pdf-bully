// Works out greys, and rewrites the colour commands inside a page's drawing instructions.
export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// The printing-ink numbers are how dark each ink looks on paper.
export const lightness = { rgb: ([r, g, b]) => luma(r, g, b), cmyk: ([c, m, y, k]) => (1 - 0.49 * c) * (1 - 0.66 * m) * (1 - 0.14 * y) * (1 - k) };
export const PARTS = { rgb: 3, cmyk: 4 };

const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const STOP = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));

/** Rewrites the colour commands in drawing instructions. spaceNamed(name) gives the kind of a named colour space. */
export function grayCommands(data, spaceNamed) {
  const out = [];
  const enc = new TextEncoder();
  let kept = 0, i = 0, args = [], now = { fill: 'gray', line: 'gray' };
  const saved = [];
  const swap = (from, to, text) => { out.push(data.subarray(kept, from), enc.encode(text)); kept = to; };
  while (i < data.length) {
    const c = data[i];
    if (SPACE.has(c)) { i++; continue; }
    if (c === 37) { while (i < data.length && data[i] !== 10 && data[i] !== 13) i++; continue; }
    const start = i;
    if (c === 40) { // text in brackets
      let depth = 0;
      do { if (data[i] === 92) i++; else if (data[i] === 40) depth++; else if (data[i] === 41) depth--; i++; } while (depth && i < data.length);
      args.push({ start }); continue;
    }
    if (c === 60 && data[i + 1] !== 60) { while (i < data.length && data[i] !== 62) i++; i++; args.push({ start }); continue; }
    if (c === 47) { i++; while (i < data.length && !SPACE.has(data[i]) && !STOP.has(data[i])) i++; args.push({ start, name: String.fromCharCode(...data.subarray(start + 1, i)) }); continue; }
    if (STOP.has(c)) { i++; args.push({ start }); continue; }
    while (i < data.length && !SPACE.has(data[i]) && !STOP.has(data[i])) i++;
    const word = String.fromCharCode(...data.subarray(start, i));
    if (/^[+-]?[\d.]/.test(word) || /^[+-]/.test(word)) { args.push({ start, value: parseFloat(word) || 0 }); continue; }
    if (word === 'true' || word === 'false' || word === 'null') { args.push({ start }); continue; }
    if (word === 'BI') { // a small picture written inside the instructions: step over it
      while (i < data.length && !(data[i] === 73 && data[i + 1] === 68 && SPACE.has(data[i - 1]) && SPACE.has(data[i + 2]))) i++;
      i += 3;
      while (i < data.length && !(data[i] === 69 && data[i + 1] === 73 && SPACE.has(data[i - 1]) && (i + 2 >= data.length || SPACE.has(data[i + 2])) && data.subarray(i + 2, i + 12).every((x) => x < 128 && (x > 31 || SPACE.has(x))))) i++;
      i += 2; args = []; continue;
    }
    const numbers = args.map((x) => x.value);
    const gray = (kind, to) => {
      if (numbers.length !== PARTS[kind] || numbers.some((v) => v === undefined)) return;
      swap(args[0].start, i, `${Math.max(0, Math.min(1, lightness[kind](numbers))).toFixed(4)} ${to}`);
    };
    if (word === 'q') saved.push({ ...now });
    else if (word === 'Q') now = saved.pop() ?? now;
    else if (word === 'rg') { gray('rgb', 'g'); now.fill = 'gray'; }
    else if (word === 'RG') { gray('rgb', 'G'); now.line = 'gray'; }
    else if (word === 'k') { gray('cmyk', 'g'); now.fill = 'gray'; }
    else if (word === 'K') { gray('cmyk', 'G'); now.line = 'gray'; }
    else if (word === 'g') now.fill = 'gray';
    else if (word === 'G') now.line = 'gray';
    else if (word === 'cs' || word === 'CS') {
      const kind = args.length ? spaceNamed(args.at(-1).name) : null;
      now[word === 'cs' ? 'fill' : 'line'] = kind;
      if (PARTS[kind]) swap(args.at(-1).start, i, word === 'cs' ? '0 g' : '0 G');
    } else if (word === 'sc' || word === 'scn') { if (PARTS[now.fill]) gray(now.fill, 'g'); }
    else if (word === 'SC' || word === 'SCN') { if (PARTS[now.line]) gray(now.line, 'G'); }
    args = [];
  }
  out.push(data.subarray(kept));
  const all = new Uint8Array(out.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of out) { all.set(p, at); at += p.length; }
  return all;
}
