/**
 * Subsequence match with bonuses for word starts and runs, the behaviour people expect from a
 * command palette. Returns 0 when `query` is not a subsequence of `text`.
 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const t = text.toLowerCase();
  if (!q) return 1;
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return 0;
    const wordStart = found === 0 || /[\s\-_/.]/.test(t[found - 1]);
    run = found === ti ? run + 1 : 0;
    score += 1 + (wordStart ? 3 : 0) + run * 2 - Math.min(found - ti, 5) * 0.2;
    ti = found + 1;
  }
  return Math.max(score, 0.01);
}

export function rank<T>(query: string, items: T[], text: (item: T) => string): T[] {
  if (!query.trim()) return items;
  return items
    .map((item, idx) => ({ item, idx, s: fuzzyScore(query, text(item)) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.idx - b.idx)
    .map((r) => r.item);
}
