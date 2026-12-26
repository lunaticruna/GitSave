// 三方合并（diff3 风格）。以“共同原文”为基准，分别比较两边的改动：
// - 只有一边改了：采用那一边
// - 两边改成相同内容：采用任一
// - 两边在同一处改成不同内容：冲突，用 <<<<<<< ======= >>>>>>> 标出

import type { FileMap } from './types';
import { splitLines } from './diff';

interface Change {
  baseStart: number;
  baseEnd: number;
  sideStart: number;
  sideEnd: number;
}

function changes(base: string[], side: string[]): Change[] {
  const n = base.length;
  const m = side.length;
  const dp: Uint16Array[] = [];
  for (let i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = base[i] === side[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: Change[] = [];
  let i = 0;
  let j = 0;
  let cur: Change | null = null;
  const flush = () => {
    if (cur) {
      out.push(cur);
      cur = null;
    }
  };
  while (i < n || j < m) {
    if (i < n && j < m && base[i] === side[j]) {
      flush();
      i++;
      j++;
    } else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) {
      if (!cur) cur = { baseStart: i, baseEnd: i, sideStart: j, sideEnd: j };
      cur.sideEnd = j + 1;
      j++;
    } else {
      if (!cur) cur = { baseStart: i, baseEnd: i, sideStart: j, sideEnd: j };
      cur.baseEnd = i + 1;
      i++;
    }
  }
  flush();
  return out;
}

function mapToSide(list: Change[], p: number): number {
  let offset = 0;
  for (const c of list) {
    if (c.baseEnd <= p) offset = c.sideEnd - c.baseEnd;
    else break;
  }
  return p + offset;
}

function overlaps(a: Change, b: Change): boolean {
  const aEmpty = a.baseStart === a.baseEnd;
  const bEmpty = b.baseStart === b.baseEnd;
  if (aEmpty && bEmpty) return a.baseStart === b.baseStart;
  if (aEmpty) return b.baseStart < a.baseStart && a.baseStart < b.baseEnd;
  if (bEmpty) return a.baseStart < b.baseStart && b.baseStart < a.baseEnd;
  return a.baseStart < b.baseEnd && b.baseStart < a.baseEnd;
}

export interface MergeTextResult {
  text: string;
  conflicts: number;
  hasConflict: boolean;
}

export function mergeText(baseText: string, oursText: string, theirsText: string, labels: { ours: string; theirs: string }): MergeTextResult {
  const B = splitLines(baseText);
  const O = splitLines(oursText);
  const T = splitLines(theirsText);
  const co = changes(B, O);
  const ct = changes(B, T);
  const all: { c: Change; side: 'o' | 't' }[] = [
    ...co.map((c) => ({ c, side: 'o' as const })),
    ...ct.map((c) => ({ c, side: 't' as const })),
  ].sort((x, y) => x.c.baseStart - y.c.baseStart || x.c.baseEnd - y.c.baseEnd);
  const out: string[] = [];
  let conflicts = 0;
  let i = 0;
  let pos = 0;
  while (i < all.length) {
    const first = all[i].c;
    let bs = first.baseStart;
    let be = first.baseEnd;
    i++;
    while (i < all.length && overlaps({ baseStart: bs, baseEnd: be, sideStart: 0, sideEnd: 0 }, all[i].c)) {
      bs = Math.min(bs, all[i].c.baseStart);
      be = Math.max(be, all[i].c.baseEnd);
      i++;
    }
    for (let k = pos; k < bs; k++) out.push(B[k]);
    const oS = mapToSide(co, bs);
    const oE = mapToSide(co, be);
    const tS = mapToSide(ct, bs);
    const tE = mapToSide(ct, be);
    const oursSeg = O.slice(oS, oE);
    const theirsSeg = T.slice(tS, tE);
    const baseSeg = B.slice(bs, be);
    const eq = (x: string[], y: string[]) => x.length === y.length && x.every((v, idx) => v === y[idx]);
    if (eq(oursSeg, theirsSeg)) out.push(...oursSeg);
    else if (eq(oursSeg, baseSeg)) out.push(...theirsSeg);
    else if (eq(theirsSeg, baseSeg)) out.push(...oursSeg);
    else {
      conflicts++;
      out.push(`<<<<<<< ${labels.ours}`, ...oursSeg, '=======', ...theirsSeg, `>>>>>>> ${labels.theirs}`);
    }
    pos = be;
  }
  for (let k = pos; k < B.length; k++) out.push(B[k]);
  const hadTrailingNewline = oursText.endsWith('\n') || theirsText.endsWith('\n');
  const text = out.length ? out.join('\n') + (hadTrailingNewline ? '\n' : '') : '';
  return { text, conflicts, hasConflict: conflicts > 0 };
}

/** 文件级三方合并 */
export function mergeFileMaps(base: FileMap, ours: FileMap, theirs: FileMap, labels: { ours: string; theirs: string }): { files: FileMap; conflicts: string[] } {
  const files: Record<string, string> = {};
  const conflicts: string[] = [];
  const paths = [...new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])].sort();
  for (const p of paths) {
    const b = base[p];
    const o = ours[p];
    const t = theirs[p];
    if (o === t) {
      if (o !== undefined) files[p] = o;
    } else if (b === o) {
      if (t !== undefined) files[p] = t;
    } else if (b === t) {
      if (o !== undefined) files[p] = o;
    } else if (b !== undefined && o !== undefined && t !== undefined) {
      const m = mergeText(b, o, t, labels);
      if (m.hasConflict) conflicts.push(p);
      files[p] = m.text;
    } else {
      conflicts.push(p);
      files[p] = o ?? t ?? '';
    }
  }
  return { files, conflicts };
}
