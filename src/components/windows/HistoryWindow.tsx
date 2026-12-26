import { useMemo, useState } from 'react';
import { RotateCcw, History as HistoryIcon, Undo2, GitMerge } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld, AUTHOR_NAME, fileIcon } from '../utils';
import { useGame } from '@/store/game';
import { activeMachine } from '@/engine/predictor';
import { allCommitsSorted, reachable, headId } from '@/engine/git';
import { DiffView } from '../ui/DiffView';
import { Term } from '../ui/Term';

const LANE_COLORS = ['#0f8b8d', '#d98c2b', '#3b82c4', '#6b8e23', '#c94f5d', '#7c5cbf'];

export function HistoryWindow() {
  const w = useActiveWorld();
  const g = useGame();
  const m = activeMachine(w);
  const repo = m.repo;
  const [selected, setSelected] = useState<string | null>(null);
  const friendRepo = w.friend.repo;

  const layout = useMemo(() => {
    if (!repo?.initialized) return null;
    const commits = allCommitsSorted(repo);
    const byId = new Map(commits.map((c) => [c.id, c]));
    const laneOf = new Map<string, number>();
    const tips: string[] = [];
    for (const c of commits) {
      let lane = 0;
      while (lane < tips.length) {
        const tip = tips[lane];
        if (!tip || !byId.has(tip) || reachable(repo, c.id).has(tip)) break;
        lane++;
      }
      laneOf.set(c.id, lane);
      tips[lane] = c.id;
    }
    const lanes = Math.max(1, tips.length);
    const x = (id: string) => 28 + (laneOf.get(id) ?? 0) * 30;
    const y = (id: string) => 26 + (byId.get(id)?.seq ? commits.findIndex((c) => c.id === id) * 36 : 0);
    const msgCount = new Map<string, number>();
    for (const c of commits) msgCount.set(c.message, (msgCount.get(c.message) ?? 0) + 1);
    const firstSeqByMsg = new Map<string, number>();
    for (const c of commits) if (!firstSeqByMsg.has(c.message)) firstSeqByMsg.set(c.message, c.seq);
    return { commits, byId, laneOf, lanes, x, y, rebased: (c: { id: string; message: string; seq: number }) => (msgCount.get(c.message) ?? 0) > 1 && firstSeqByMsg.get(c.message) !== c.seq };
  }, [repo]);

  if (!repo?.initialized || !layout) {
    return (
      <Window id="history">
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 p-4 text-center text-ink-3">
          <HistoryIcon size={28} />
          {repo ? '还没有存档。创建第一个存档后，这里会出现历史图。' : '这台电脑上还没有项目。'}
        </div>
      </Window>
    );
  }

  const { commits, byId, x, y, lanes, rebased } = layout;
  const head = headId(repo);
  const sel = selected ? byId.get(selected) ?? null : null;
  const width = 28 + lanes * 30 + 170;
  const height = commits.length * 36 + 50;
  const markers: { id: string; label: string; kind: 'local' | 'head' | 'remote' | 'friend'; yy: number }[] = [];
  for (const [b, id] of Object.entries(repo.branches)) if (byId.has(id)) markers.push({ id, label: b, kind: b === repo.HEAD ? 'head' : 'local', yy: 0 });
  for (const [t, id] of Object.entries(repo.tracking)) if (byId.has(id) && !markers.some((mk) => mk.id === id && mk.label === t)) markers.push({ id, label: t, kind: 'remote', yy: 0 });
  if (friendRepo) for (const [b, id] of Object.entries(friendRepo.branches)) if (byId.has(id)) markers.push({ id, label: `朋友的 ${b}`, kind: 'friend', yy: 0 });
  const byNode = new Map<string, typeof markers>();
  for (const mk of markers) byNode.set(mk.id, [...(byNode.get(mk.id) ?? []), mk]);

  return (
    <Window id="history">
      <div className="flex h-full min-h-[400px] flex-col md:flex-row">
        <div className="min-h-0 flex-1 overflow-auto p-2" data-testid="history-graph">
          <svg width={Math.max(width, 360)} height={height} role="img" aria-label="历史图：每个圆点是一个存档，线表示父节点关系">
            {commits.flatMap((c) =>
              c.parents.map((p) => {
                const pc = byId.get(p);
                if (!pc) return null;
                const x1 = x(p);
                const y1 = y(p);
                const x2 = x(c.id);
                const y2 = y(c.id);
                const color = LANE_COLORS[(layout.laneOf.get(c.id) ?? 0) % LANE_COLORS.length];
                return <path key={`${p}-${c.id}`} d={`M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`} stroke={color} strokeWidth={2} fill="none" opacity={0.8} />;
              }),
            )}
            {commits.map((c) => {
              const cx = x(c.id);
              const cy = y(c.id);
              const isHead = c.id === head;
              const isMerge = c.parents.length > 1;
              const color = LANE_COLORS[(layout.laneOf.get(c.id) ?? 0) % LANE_COLORS.length];
              const mks = byNode.get(c.id) ?? [];
              return (
                <g key={c.id} onClick={() => setSelected(c.id)} className="cursor-pointer" data-testid={`node-${c.seq}`} role="button" aria-label={`存档 #${c.seq} ${c.message}`}>
                  {isMerge && <circle cx={cx} cy={cy} r={13} fill="none" stroke="#d98c2b" strokeWidth={2} strokeDasharray="3 2" />}
                  <circle cx={cx} cy={cy} r={9} fill={color} stroke={selected === c.id ? '#2b2f36' : '#fffdf9'} strokeWidth={selected === c.id ? 3 : 2} />
                  <text x={cx} y={cy + 4} textAnchor="middle" fontSize={9} fill="#fff" fontWeight={700}>
                    {c.seq}
                  </text>
                  <text x={cx - 14} y={cy + 4} textAnchor="end" fontSize={10} fill="#5b6470">
                    {isHead ? 'HEAD ●' : ''}
                  </text>
                  {mks.map((mk, i) => (
                    <g key={mk.label}>
                      <rect x={cx + 14} y={cy - 8 + i * 15} width={mk.label.length * 6.6 + 10} height={14} rx={7} fill={mk.kind === 'head' ? '#0b6a6c' : mk.kind === 'local' ? '#0f8b8d' : mk.kind === 'friend' ? '#fff4e0' : '#fff'} stroke={mk.kind === 'remote' || mk.kind === 'friend' ? (mk.kind === 'friend' ? '#d98c2b' : '#0f8b8d') : 'none'} strokeDasharray={mk.kind === 'remote' || mk.kind === 'friend' ? '3 2' : undefined} />
                      <text x={cx + 19} y={cy + 3 + i * 15} fontSize={9.5} fill={mk.kind === 'friend' ? '#a16212' : mk.kind === 'remote' ? '#0b6a6c' : '#fff'} fontWeight={600}>
                        {mk.label}
                      </text>
                    </g>
                  ))}
                  {rebased(c) && (
                    <text x={cx + 8} y={cy - 10} fontSize={11} fill="#7c5cbf" fontWeight={700}>
                      ′
                    </text>
                  )}
                  {isMerge && (
                    <text x={cx} y={cy + 22} textAnchor="middle" fontSize={9} fill="#a16212">
                      汇合节点（两个父节点）
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mt-1 flex flex-wrap gap-2 px-1 text-[11px] text-ink-2">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-full bg-accent" /> 存档（Commit）
            </span>
            <span className="flex items-center gap-1">
              <span className="rounded bg-accent px-1.5 py-0 text-[10px] text-white">本地路线</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="rounded border border-dashed border-accent bg-white px-1.5 py-0 text-[10px] text-accent-dark">origin/main</span> 上次查到的云端情况
            </span>
            <span className="flex items-center gap-1">
              <span className="rounded border border-dashed border-amber bg-amber-soft px-1.5 py-0 text-[10px] text-amber">朋友的 main</span> 朋友电脑上的位置
            </span>
            <span>
              <span className="text-[#7c5cbf]">′</span> Rebase 后换了新编号的提交
            </span>
            <span>圆圈外的虚线环 = 汇合节点</span>
          </div>
        </div>
        <div className="w-full shrink-0 border-t border-paper-2 bg-paper-2/30 md:w-[300px] md:border-l md:border-t-0" data-testid="commit-detail">
          {sel ? (
            <div className="space-y-2 p-2.5">
              <div className="text-[11px] text-ink-3">
                <span className="font-mono">#{sel.seq}</span> · <span className="font-mono">{sel.id.slice(0, 8)}</span> · {AUTHOR_NAME[sel.author]} · 父节点：{sel.parents.length ? sel.parents.map((p) => `#${byId.get(p)?.seq ?? '?'}`).join(' + ') : '无（第一个存档）'}
              </div>
              <div className="text-[13.5px] font-semibold">{sel.message}</div>
              <div className="flex flex-wrap gap-1">
                {repo.branches[repo.HEAD] && reachable(repo, repo.branches[repo.HEAD]).has(sel.id) && (
                  <button type="button" className="btn btn-sm" onClick={() => g.confirm({ title: `创建抵消存档（Revert）？`, body: `会在末尾追加一个新存档来抵消「${sel.message}」，旧记录仍在。`, impact: Object.keys(sel.files), confirmLabel: '创建抵消存档', onConfirm: () => g.revert(sel.id) })} data-testid="revert-button">
                    <RotateCcw size={12} /> <Term k="revert" />
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={() => g.confirm({ title: '把工作台恢复到这个存档？', body: '工作台文件会变成这个存档里的内容；未存档的修改会丢。历史和路线不会改变。真实软件里对应 checkout / restore 指定文件。', impact: Object.keys(sel.files), confirmLabel: '恢复工作台', danger: true, onConfirm: () => g.restoreCommit(sel.id) })} data-testid="restore-button">
                  <Undo2 size={12} /> 恢复工作台到此存档
                </button>
              </div>
              <div className="text-[11.5px] text-ink-2">
                这个存档里的文件（{Object.keys(sel.files).length}）：
              </div>
              <ul className="space-y-1">
                {Object.keys(sel.files)
                  .sort()
                  .map((p) => {
                    const parentFiles = sel.parents[0] ? byId.get(sel.parents[0])?.files ?? {} : {};
                    const changed = parentFiles[p] !== sel.files[p];
                    return (
                      <li key={p} className="card p-0">
                        <details>
                          <summary className={`flex cursor-pointer items-center gap-1.5 px-2 py-1 font-mono text-[12px] ${changed ? 'text-ink' : 'text-ink-3'}`}>
                            {fileIcon(p)} {p} {changed && <span className="ml-auto text-[10.5px] text-accent-dark">有改动</span>}
                          </summary>
                          <DiffView a={parentFiles[p]} b={sel.files[p]} />
                        </details>
                      </li>
                    );
                  })}
              </ul>
              {sel.parents.length > 1 && (
                <div className="callout callout-warn flex items-start gap-1 text-[12px]">
                  <GitMerge size={13} className="mt-0.5" /> 这是一个汇合节点：它有两个父节点，把两条路线的成果接到了一起。
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 text-[12px] text-ink-3">点一个存档查看说明、文件和差异。</div>
          )}
        </div>
      </div>
    </Window>
  );
}
