import type { ReactNode } from 'react';
import type { FileMap } from '@/engine/types';
import { diffLines, diffStat } from '@/engine/diff';

/** 带加减符号的差异视图：带 − 的是旧内容，带 + 的是新内容 */
export function DiffView({ a, b, context = 3 }: { a: string | undefined; b: string | undefined; context?: number }) {
  const lines = diffLines(a ?? '', b ?? '');
  const stat = diffStat(lines);
  const keep = new Set<number>();
  lines.forEach((l, i) => {
    if (l.type !== 'ctx') for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep.add(k);
  });
  if (keep.size === 0) {
    return (
      <div className="px-3 py-2 text-[12px] text-ink-3">
        内容相同，没有差异。
        {a === undefined && b !== undefined && '（旧版本没有这个文件）'}
      </div>
    );
  }
  const rows: ReactNode[] = [];
  let lastKept = -2;
  lines.forEach((l, i) => {
    if (!keep.has(i)) return;
    if (lastKept >= 0 && i > lastKept + 1) rows.push(<div key={`sep-${i}`} className="diff-ctx px-3 text-ink-3">···</div>);
    if (lastKept === -2 && i > 0) rows.push(<div key="sep-0" className="diff-ctx px-3 text-ink-3">···</div>);
    const cls = l.type === 'add' ? 'diff-add' : l.type === 'del' ? 'diff-del' : 'diff-ctx';
    rows.push(
      <div key={i} className={`${cls} flex py-px`}>
        <span className="diff-no">{l.type === 'add' ? l.b ?? '' : l.a ?? ''}</span>
        <span className="w-4 shrink-0 select-none text-center">{l.type === 'add' ? '+' : l.type === 'del' ? '−' : ' '}</span>
        <span className="whitespace-pre-wrap break-all pr-3">{l.text || ' '}</span>
      </div>,
    );
    lastKept = i;
  });
  return (
    <div className="mono w-full overflow-x-auto">
      <div className="mb-1 flex items-center gap-3 px-3 py-1 text-[11px] text-ink-3">
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-rose/70 align-middle" />−{stat.deletions}
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-olive/70 align-middle" />+{stat.additions}
        </span>
        <span>带 − 的是旧内容，带 + 的是新内容</span>
      </div>
      <pre className="m-0 whitespace-pre">{rows}</pre>
    </div>
  );
}

export function FileDiff({ base, files, path }: { base: FileMap; files: FileMap; path: string }) {
  return <DiffView a={base[path]} b={files[path]} />;
}
