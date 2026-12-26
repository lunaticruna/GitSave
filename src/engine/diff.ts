// 行级差异（LCS），用于带 +/− 符号的 Diff 展示。

export interface DiffLine {
  type: 'ctx' | 'add' | 'del';
  text: string;
  a?: number;
  b?: number;
}

export function splitLines(s: string): string[] {
  if (s === '') return [];
  const parts = s.replace(/\r\n/g, '\n').split('\n');
  if (parts[parts.length - 1] === '') parts.pop();
  return parts;
}

export function diffLines(aText: string, bText: string): DiffLine[] {
  const a = splitLines(aText);
  const b = splitLines(bText);
  const n = a.length;
  const m = b.length;
  if (n * m > 4_000_000) {
    return [
      ...a.map((text, i) => ({ type: 'del' as const, text, a: i + 1 })),
      ...b.map((text, j) => ({ type: 'add' as const, text, b: j + 1 })),
    ];
  }
  const dp: Uint16Array[] = [];
  for (let i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'ctx', text: a[i], a: i + 1, b: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i], a: i + 1 });
      i++;
    } else {
      out.push({ type: 'add', text: b[j], b: j + 1 });
      j++;
    }
  }
  while (i < n) {
    out.push({ type: 'del', text: a[i], a: i + 1 });
    i++;
  }
  while (j < m) {
    out.push({ type: 'add', text: b[j], b: j + 1 });
    j++;
  }
  return out;
}

export function diffStat(lines: DiffLine[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const l of lines) {
    if (l.type === 'add') additions++;
    else if (l.type === 'del') deletions++;
  }
  return { additions, deletions };
}

export function diffKind(a: string | undefined, b: string | undefined): 'added' | 'deleted' | 'modified' {
  if (a === undefined && b !== undefined) return 'added';
  if (a !== undefined && b === undefined) return 'deleted';
  return 'modified';
}
