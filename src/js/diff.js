// Finds which words were removed and added between two lists of words.

/** Returns { removed, added }: sets of positions in a and b. */
export function diff(a, b) {
  const removed = new Set(), added = new Set();
  const work = [[0, a.length, 0, b.length]];
  while (work.length) {
    let [a0, a1, b0, b1] = work.pop();
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) { a0++; b0++; }
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) { a1--; b1--; }
    if (a0 === a1 || b0 === b1) {
      for (let i = a0; i < a1; i++) removed.add(i);
      for (let i = b0; i < b1; i++) added.add(i);
      continue;
    }
    const points = anchors(a, a0, a1, b, b0, b1);
    if (points.length) {
      let i = a0, j = b0;
      for (const [x, y] of points) { work.push([i, x, j, y]); i = x + 1; j = y + 1; }
      work.push([i, a1, j, b1]);
    } else shortest(a, a0, a1, b, b0, b1, removed, added);
  }
  return { removed, added };
}

/** Words that appear once on each side, in the longest run that keeps the same order. */
function anchors(a, a0, a1, b, b0, b1) {
  const seen = new Map();
  for (let i = a0; i < a1; i++) { const s = seen.get(a[i]); if (s) s.a = -1; else seen.set(a[i], { a: i, b: -2 }); }
  for (let j = b0; j < b1; j++) { const s = seen.get(b[j]); if (s) s.b = s.b === -2 ? j : -1; }
  const pairs = [...seen.values()].filter((s) => s.a >= 0 && s.b >= 0).sort((x, y) => x.a - y.a);
  const tails = [], before = [];
  pairs.forEach((p, n) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pairs[tails[mid]].b < p.b) lo = mid + 1; else hi = mid; }
    before[n] = lo ? tails[lo - 1] : -1;
    tails[lo] = n;
  });
  const out = [];
  for (let n = tails.at(-1) ?? -1; n >= 0; n = before[n]) out.push([pairs[n].a, pairs[n].b]);
  return out.reverse();
}

/** Exact answer for the small stretches left over. Very large ones are marked as fully changed. */
function shortest(a, a0, a1, b, b0, b1, removed, added) {
  const n = a1 - a0, m = b1 - b0;
  if (n * m > 4e6) {
    for (let i = a0; i < a1; i++) removed.add(i);
    for (let j = b0; j < b1; j++) added.add(j);
    return;
  }
  const w = m + 1, same = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) same[i * w + j] = a[a0 + i] === b[b0 + j] ? same[(i + 1) * w + j + 1] + 1 : Math.max(same[(i + 1) * w + j], same[i * w + j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[a0 + i] === b[b0 + j]) { i++; j++; }
    else if (same[(i + 1) * w + j] >= same[i * w + j + 1]) removed.add(a0 + i++);
    else added.add(b0 + j++);
  }
  while (i < n) removed.add(a0 + i++);
  while (j < m) added.add(b0 + j++);
}
