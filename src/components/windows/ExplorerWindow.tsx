import { FolderOpen, Copy, RotateCcw, Trash2, Database, FilePlus, Layers } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { activeMachine, describeStatus } from '@/engine/predictor';
import { changes, headFiles } from '@/engine/git';
import { fileIcon, timeLabel } from '../utils';

export function ExplorerWindow() {
  const w = useActiveWorld();
  const openFile = useGame((s) => s.openFile);
  const copyFolder = useGame((s) => s.copyFolder);
  const teachingReset = useGame((s) => s.teachingReset);
  const confirm = useGame((s) => s.confirm);
  const deleteFiles = useGame((s) => s.deleteFiles);
  const untrack = useGame((s) => s.untrack);
  const m = activeMachine(w);
  const repo = m.repo;
  const files = repo?.worktree ?? {};
  const cs = repo?.initialized ? changes(repo) : null;
  const statusOf = (p: string) => {
    if (!cs) return { label: '还没有档案室', cls: 'text-ink-3' };
    const s = cs.all.find((x) => x.path === p);
    if (!s) return { label: '已存档 · 无变化', cls: 'text-olive' };
    const d = describeStatus(s);
    return { label: d, cls: s.conflicted ? 'text-rose' : s.ignored ? 'text-ink-3' : s.staged ? 'text-accent-dark' : 'text-amber' };
  };
  const canReset = typeof w.flags.chapterFiles === 'string';
  const entries = Object.keys(files).sort();
  return (
    <Window
      id="explorer"
      toolbar={
        <>
          <button type="button" className="btn btn-sm" onClick={copyFolder} title="复制整个文件夹（老办法）">
            <Copy size={13} /> 复制一份文件夹
          </button>
          {canReset && (
            <button type="button" className="btn btn-sm btn-danger" onClick={() => confirm({ title: '教学重置（仅本游戏）', body: '把文件和副本恢复到本章开始的状态。这是游戏才有的教学能力，真实电脑没有。', impact: [...entries, ...m.copies], confirmLabel: '执行教学重置', danger: true, onConfirm: teachingReset })}>
              <RotateCcw size={13} /> 教学重置（仅本游戏）
            </button>
          )}
        </>
      }
    >
      <div className="@container flex h-full min-h-[320px] flex-col @sm:flex-row">
        <nav className="hidden w-40 shrink-0 flex-col gap-0.5 border-r border-paper-2 bg-paper-2/40 p-2 text-[12px] @sm:flex" aria-label="位置">
          <div className="font-semibold text-ink-2">📜 此电脑</div>
          <div className="pl-3 text-ink-2">💼 工作室</div>
          <div className="pl-6 font-semibold text-accent-dark">📁 待办清单</div>
          <div className="mt-3 border-t border-paper-3 pt-2 text-[11px] text-ink-3">当前电脑：{m.label}</div>
          <div className="mt-1 text-[11px] text-ink-3">
            <Database size={11} className="mr-0.5 inline" /> 浏览器数据：{m.todos.length} 条待办（不在文件夹里）
          </div>
        </nav>
        <div className="min-w-0 flex-1 overflow-auto p-2">
          <table className="w-full text-[12.5px]" data-testid="file-list">
            <thead className="text-left text-[11px] text-ink-3">
              <tr>
                <th className="pb-1 font-medium">名称</th>
                <th className="pb-1 font-medium">状态</th>
                <th className="hidden pb-1 font-medium @md:table-cell">修改时间</th>
                <th className="pb-1" />
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-ink-3">
                    这个文件夹是空的。{w.remote.exists ? '在存档管理器里 Clone repository 取得项目。' : ''}
                  </td>
                </tr>
              )}
              {entries.map((p) => {
                const st = statusOf(p);
                const untracked = cs?.untracked.some((s) => s.path === p);
                const tracked = !!m.repo?.initialized && (m.repo.index[p] !== undefined || headFiles(m.repo)[p] !== undefined);
                return (
                  <tr key={p} className="group border-t border-paper-2 hover:bg-accent-soft/40">
                    <td className="py-1.5 pr-2">
                      <button type="button" className="flex items-center gap-1.5 font-mono text-[12px] hover:text-accent-dark" onClick={() => openFile(p)} onDoubleClick={() => openFile(p)}>
                        <span>{fileIcon(p)}</span> {p}
                      </button>
                    </td>
                    <td className={`py-1.5 pr-2 text-[11.5px] ${st.cls}`}>{st.label}</td>
                    <td className="hidden py-1.5 pr-2 text-[11px] text-ink-3 @md:table-cell tabular">{timeLabel(w.clock)}</td>
                    <td className="py-1.5 text-right">
                      {tracked && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm opacity-0 group-hover:opacity-100 focus:opacity-100"
                          title="保留本地文件，但不再进入任何存档（git rm --cached）。已被跟踪的文件不受 .gitignore 影响，需要这样做。"
                          aria-label={`移出跟踪 ${p}`}
                          data-testid={`untrack-${p}`}
                          onClick={() => confirm({ title: `把 ${p} 移出跟踪？`, body: '本地文件会保留，但不再进入任何存档（git rm --cached）。下一次提交会记录“删除”。如果它是密钥：历史里的旧存档仍然包含它，真实密钥一旦泄漏应立即撤销或轮换。', impact: [p], confirmLabel: '移出跟踪', onConfirm: () => untrack([p]) })}
                        >
                          <Layers size={13} /> 移出跟踪
                        </button>
                      )}
                      {untracked && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="删除文件"
                          aria-label={`删除 ${p}`}
                          onClick={() => confirm({ title: `删除 ${p}？`, body: '文件会从文件夹里移除，无法恢复（它没有进入任何存档）。', impact: [p], confirmLabel: '删除', danger: true, onConfirm: () => deleteFiles([p]) })}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {m.copies.length > 0 && (
            <div className="mt-3 rounded-md border border-amber/40 bg-amber-soft p-2 text-[12px]" data-testid="copies">
              <div className="mb-1 flex items-center gap-1 font-semibold text-amber">
                <FilePlus size={12} /> 文件夹副本（{m.copies.length}）
              </div>
              <ul className="grid grid-cols-2 gap-x-3">
                {m.copies.map((c, i) => (
                  <li key={i} className="flex items-center gap-1 text-ink-2">
                    <FolderOpen size={12} /> {c}
                  </li>
                ))}
              </ul>
              <div className="mt-1 text-ink-3">哪一份还能用？说不清。</div>
            </div>
          )}
        </div>
      </div>
    </Window>
  );
}
