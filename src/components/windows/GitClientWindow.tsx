import { useState } from 'react';
import { ArrowUp, GitBranch, GitMerge, GitPullRequestArrow, Layers, Upload, Download, Search, RotateCcw, Undo2, Archive, Eye, PackageOpen, Plus, AlertTriangle, Check } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { activeMachine, describeStatus } from '@/engine/predictor';
import { changes, commitsBetween, headCommit, headFiles, headId, linearLog, syncState, unresolved, MAIN } from '@/engine/git';
import { Term } from '../ui/Term';
import { AUTHOR_NAME } from '../utils';

type Menu = null | 'branch' | 'merge' | 'rebase' | 'stash' | 'newbranch';

export function fileDiffFor(repo: NonNullable<ReturnType<typeof activeMachine>['repo']>, path: string): { a: string | undefined; b: string | undefined; title: string } {
  const cs = changes(repo);
  const s = cs.all.find((x) => x.path === path);
  const head = headFiles(repo);
  if (s?.conflicted || repo.inProgress?.conflicts.includes(path)) return { a: head[path], b: repo.worktree[path], title: '冲突文件（含 <<<<<<< 标记）' };
  if (s?.staged && !s?.unstaged) return { a: head[path], b: repo.index[path], title: '准备区 vs 上次存档' };
  if (s?.staged && s?.unstaged) return { a: repo.index[path], b: repo.worktree[path], title: '工作台 vs 准备区（准备区里是较早的版本）' };
  if (s?.unstaged) return { a: repo.index[path], b: repo.worktree[path], title: '工作台 vs 上次存档' };
  if (s?.untracked) return { a: undefined, b: repo.worktree[path], title: '新文件' };
  return { a: head[path], b: repo.worktree[path], title: '无变化' };
}

export function GitClientWindow() {
  const w = useActiveWorld();
  const m = activeMachine(w);
  const repo = m.repo;
  const g = useGame();
  const [menu, setMenu] = useState<Menu>(null);
  const [summary, setSummary] = useState('');
  const [desc, setDesc] = useState('');
  const [branchName, setBranchName] = useState('');
  const [target, setTarget] = useState('');
  const [includeUntracked, setIncludeUntracked] = useState(false);

  if (!repo) {
    return (
      <Window id="git" toolbar={w.remote.exists ? <button type="button" className="btn btn-primary btn-sm" onClick={g.cloneRemoteRepo} data-testid="clone-button"><Download size={13} /> <Term k="clone" /></button> : undefined}>
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 p-4 text-center">
          <PackageOpen size={28} className="text-ink-3" />
          <div className="font-semibold">这台电脑上还没有项目</div>
          <div className="max-w-[320px] text-[12.5px] text-ink-2">{w.remote.exists ? '云端有项目：点「Clone repository」把文件和历史一起取回来。' : '云端也还没有项目。回到有项目的电脑，先发布（Publish）到 GitHub。'}</div>
        </div>
      </Window>
    );
  }

  const cs = changes(repo);
  const sync = syncState(repo);
  const head = headCommit(repo);
  const syncList = [...cs.conflicted, ...cs.untracked, ...cs.unstaged, ...cs.staged].filter((s, i, arr) => arr.findIndex((x) => x.path === s.path) === i);
  const inProgress = repo.inProgress;
  const unresolvedFiles = unresolved(repo);
  const branches = Object.keys(repo.branches);
  const log = linearLog(repo, headId(repo), 30);
  const stashes = repo.stashes;
  const hasUpstream = sync.hasUpstream;
  const remotePr = w.remote.pullRequests.find((p) => p.head === repo.HEAD && p.state === 'open');

  const doCommit = () => {
    g.commit([summary.trim(), desc.trim()].filter(Boolean).join('\n\n'));
    setSummary('');
    setDesc('');
  };
  const toggleStage = (path: string, staged: boolean) => (staged ? g.unstage([path]) : g.stage([path]));
  const openDiff = (path: string) => g.viewDiff(path);

  const syncButtons = (
    <>
      {w.remote.exists && repo.initialized && (
        <>
          <button type="button" className="btn btn-sm bg-white/90" onClick={g.fetch} title="只更新“上次查到的云端情况”，工作台不动">
            <Term k="fetch" />
          </button>
          <button type="button" className="btn btn-sm bg-white/90" onClick={g.pull} disabled={!!inProgress} title="先检查云端，再整合到当前路线">
            <Download size={13} />
            <Term k="pull" />
            {sync.behind > 0 && <span className="rounded bg-amber px-1 text-[10px] text-white">↓{sync.behind}</span>}
          </button>
          {hasUpstream ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => g.push()} disabled={!!inProgress || (!sync.ahead && sync.behind === 0 && !remotePr)} title={sync.ahead ? '把本地提交的副本向上送到云端' : '没有待上传的存档'}>
              <ArrowUp size={13} />
              <Term k="push" />
              {sync.ahead > 0 && <span className="rounded bg-white/25 px-1 text-[10px]">↑{sync.ahead}</span>}
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => g.push()} disabled={!!inProgress}>
              <Upload size={13} /> <Term k="publish" /> <span className="text-[10px] opacity-80">branch</span>
            </button>
          )}
        </>
      )}
      {!w.remote.exists && repo.initialized && head && (
        <button type="button" className="btn btn-primary btn-sm" onClick={g.publish}>
          <Upload size={13} /> <Term k="publish" />
        </button>
      )}
      {w.remote.exists && hasUpstream && sync.ahead === 0 && repo.HEAD !== MAIN && !remotePr && !inProgress && (
        <button type="button" className="btn btn-sm bg-white/90" onClick={() => g.setNewPrOpen(true)} title="在 GitHub 网页上发起 Pull Request">
          <GitPullRequestArrow size={13} /> <span className="hidden xl:inline">Create Pull Request</span>
        </button>
      )}
    </>
  );

  return (
    <Window id="git">
      <div className="@container flex h-full min-h-[420px] flex-col">
        {/* 顶栏：Current Repository / Current Branch / 同步按钮 */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 bg-[#2f3a45] px-3 py-1.5 text-[12px] text-white">
          <span className="flex items-center gap-1.5 rounded bg-white/10 px-2 py-0.5 @max-[460px]:w-full" title="Current Repository">
            <GitBranch size={12} /> {w.remote.exists ? `${w.remote.owner}/${w.remote.name}` : repo.initialized ? '待办清单（未发布）' : '未建立档案室'}
          </span>
          {repo.initialized && (
            <div className="relative">
              <button type="button" className="flex items-center gap-1.5 rounded bg-white px-2 py-0.5 font-semibold text-ink" onClick={() => setMenu(menu === 'branch' ? null : 'branch')} aria-expanded={menu === 'branch'} data-testid="current-branch">
                <GitBranch size={12} className="text-accent" /> {g.settings.uiMode === 'novice' ? '切换或新建 · Current Branch' : 'Current Branch'}: <span className="max-w-[15ch] truncate font-mono" title={repo.HEAD}>{repo.HEAD}</span> <span className="text-[10px]">▾</span>
              </button>
              {menu === 'branch' && (
                <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-md border border-paper-3 bg-white p-2 text-ink shadow-lg" data-testid="branch-menu">
                  <div className="mb-1 text-[11px] font-semibold text-ink-3">切换路线（Switch）</div>
                  {branches.map((b) => (
                    <button key={b} type="button" className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-[12px] hover:bg-accent-soft ${b === repo.HEAD ? 'font-semibold text-accent-dark' : ''}`} onClick={() => { g.switchBranch(b); setMenu(null); }}>
                      <span className="font-mono">{b}</span>
                      <span className="text-[11px] text-ink-3">#{repo.commits[repo.branches[b]]?.seq}</span>
                    </button>
                  ))}
                  <div className="my-1 border-t border-paper-2" />
                  <div className="mb-1 text-[11px] font-semibold text-ink-3">新建路线（Branch）</div>
                  <form
                    className="flex gap-1 [&_input]:min-w-0 [&_button]:shrink-0"
                    onSubmit={(e) => {
                      e.preventDefault();
                      g.createBranch(branchName);
                      setBranchName('');
                      setMenu(null);
                    }}
                  >
                    <input className="input" placeholder="例如 feature/dark-mode" value={branchName} onChange={(e) => setBranchName(e.target.value)} aria-label="新路线名" data-testid="new-branch-name" />
                    <button type="submit" className="btn btn-primary btn-sm" data-testid="new-branch-submit">
                      <Plus size={12} /> <Term k="branch" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
          {repo.initialized && (
            <div className="flex flex-wrap items-center gap-1.5">{syncButtons}</div>
          )}
          {repo.initialized && (
            <div className="relative ml-auto flex items-center gap-1">
              <button type="button" className="rounded bg-white/10 px-2 py-0.5 hover:bg-white/20" onClick={() => setMenu(menu === 'merge' ? null : 'merge')} aria-expanded={menu === 'merge'}>
                {g.settings.uiMode === 'novice' ? '合并与变基 · Branch' : 'Branch'} ▾
              </button>
              {menu === 'merge' && (
                <div className="absolute right-0 top-full z-30 mt-1 w-80 rounded-md border border-paper-3 bg-white p-2 text-ink shadow-lg" data-testid="branch-actions">
                  <div className="mb-1 text-[11px] font-semibold text-ink-3">合并到当前路线（Merge into current branch）</div>
                  <div className="flex gap-1">
                    <select className="input" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="选择要合并的路线" data-testid="merge-target">
                      <option value="">选择路线…</option>
                      {branches.filter((b) => b !== repo.HEAD).map((b) => (
                        <option key={b} value={b}>
                          {b} (#{repo.commits[repo.branches[b]]?.seq})
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-primary btn-sm" disabled={!target} onClick={() => { g.merge(target); setTarget(''); setMenu(null); }} data-testid="merge-submit">
                      <GitMerge size={12} /> <Term k="merge" />
                    </button>
                  </div>
                  <div className="mt-2 mb-1 text-[11px] font-semibold text-ink-3">换起点（Rebase current branch onto…）</div>
                  <div className="flex gap-1">
                    <select className="input" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="选择新起点" data-testid="rebase-target">
                      <option value="">选择路线…</option>
                      {branches.filter((b) => b !== repo.HEAD).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-sm" disabled={!target} onClick={() => { g.rebase(target); setTarget(''); setMenu(null); }} data-testid="rebase-submit" title="只对还没共享的提交做；会给提交新编号">
                      <Term k="rebase" />
                    </button>
                  </div>
                  <div className="mt-2 border-t border-paper-2 pt-1 text-[11px] text-ink-3">Rebase 是可选进阶：已共享的提交不要随意改写。</div>
                </div>
              )}
              <button type="button" className="rounded bg-white/10 px-2 py-0.5 hover:bg-white/20" onClick={() => setMenu(menu === 'stash' ? null : 'stash')} aria-expanded={menu === 'stash'}>
                Stash ▾
              </button>
              {menu === 'stash' && (
                <div className="absolute right-0 top-full z-30 mt-1 w-72 rounded-md border border-paper-3 bg-white p-2 text-ink shadow-lg" data-testid="stash-menu">
                  <label className="mb-1 flex items-center gap-1 text-[11.5px]">
                    <input type="checkbox" checked={includeUntracked} onChange={(e) => setIncludeUntracked(e.target.checked)} /> 同时收纳未跟踪文件（默认不收）
                  </label>
                  <button type="button" className="btn btn-primary btn-sm w-full" onClick={() => { g.stash(includeUntracked); setMenu(null); }} disabled={!cs.staged.length && !cs.unstaged.length && !(includeUntracked && cs.untracked.length)} data-testid="stash-submit">
                    <Archive size={12} /> <Term k="stash" />
                  </button>
                  <div className="mt-2 text-[11px] font-semibold text-ink-3">已收纳（{stashes.length}）</div>
                  {stashes.length === 0 && <div className="text-[11px] text-ink-3">没有临时收纳的修改。</div>}
                  {stashes.map((s) => (
                    <div key={s.id} className="my-1 flex items-center justify-between gap-1 rounded border border-paper-2 px-2 py-1 text-[11.5px]">
                      <span className="min-w-0 truncate" title={s.message}>
                        {s.id} {s.includesUntracked ? '· 含未跟踪' : ''}
                      </span>
                      <button type="button" className="btn btn-sm" onClick={() => g.stashPop(s.id)} data-testid="stash-pop">
                        <Undo2 size={11} /> 取回
                      </button>
                    </div>
                  ))}
                  <div className="mt-1.5 border-t border-paper-2 pt-1 text-[10.5px] leading-snug text-ink-3">
                    取回（<span className="font-mono">git stash pop</span>）：修改回到工作台，准备区状态不会恢复；收纳时的新文件会以“已放进准备区”的形式回来。
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col @md:flex-row">
          {/* 左：Changes + 提交框 */}
          <div className="flex min-h-[340px] min-w-0 flex-1 basis-0 flex-col overflow-auto border-b border-paper-2 @md:border-b-0 @md:border-r">
            <div className="flex shrink-0 items-center gap-2 border-b border-paper-2 bg-paper-2/40 px-3 py-1.5 text-[12px] font-semibold">
              <Eye size={13} /> Changes <span className="text-ink-3">({syncList.length})</span>
              {inProgress && <span className="ml-auto text-rose">合并进行中</span>}
            </div>
            {!repo.initialized ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
                <div className="text-[12.5px] text-ink-2">这个文件夹还没有档案室（Repository）：改坏了没有可回退的存档。</div>
                <button type="button" className="btn btn-primary" onClick={g.init} data-testid="init-repo">
                  建立项目档案室 · Repository
                </button>
              </div>
            ) : (
              <>
                {inProgress && (
                  <div className="border-b border-amber/40 bg-amber-soft px-3 py-2 text-[12px]" data-testid="conflict-banner">
                    <div className="flex items-center gap-1 font-semibold text-amber">
                      <AlertTriangle size={13} /> {inProgress.kind === 'merge' ? `合并 ${inProgress.theirsLabel} 时有 ${unresolvedFiles.length} 个文件需要你决定` : `Rebase 进行中：还有 ${unresolvedFiles.length} 个冲突文件`}
                    </div>
                    <div className="mt-1 space-y-1">
                      {inProgress.conflicts.map((p) => {
                        const done = !unresolvedFiles.includes(p);
                        return (
                          <div key={p} className="flex items-center justify-between gap-2 rounded bg-white/70 px-2 py-1">
                            <span className="flex items-center gap-1 font-mono text-[12px]">
                              {done ? <Check size={12} className="text-olive" /> : <AlertTriangle size={12} className="text-rose" />} {p}
                              <span className="font-sans text-[11px] text-ink-3">{done ? '已决定' : '两边改了同一个地方'}</span>
                            </span>
                            {!done && (
                              <button type="button" className="btn btn-sm btn-primary" onClick={() => g.setConflictOpen(true)} data-testid="resolve-conflict">
                                解决冲突
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex gap-1">
                      <button type="button" className="btn btn-primary btn-sm" disabled={unresolvedFiles.length > 0} onClick={g.continueMerge} data-testid="continue-merge">
                        <GitMerge size={12} /> {inProgress.kind === 'merge' ? '完成合并' : '继续 Rebase'}
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => g.confirm({ title: '放弃这次合并？', body: '工作台和路线会回到合并前的样子，不会留下任何记录。', confirmLabel: '放弃合并', danger: true, onConfirm: g.abortMerge })}>
                        <RotateCcw size={12} /> 放弃合并
                      </button>
                    </div>
                  </div>
                )}

                <ul className="min-h-24 flex-1 overflow-auto p-1.5" data-testid="changes-list">
                  {syncList.length === 0 && <li className="px-2 py-4 text-center text-[12px] text-ink-3">没有改动。改点文件、保存后，它们会出现在这里。</li>}
                  {syncList.map((s) => {
                    const staged = !!s.staged && !s.conflicted;
                    const both = !!s.staged && !!s.unstaged;
                    return (
                      <li key={s.path} className="group flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-accent-soft/40" data-file={s.path} data-status={describeStatus(s)}>
                        <input type="checkbox" checked={staged} disabled={s.conflicted} onChange={() => toggleStage(s.path, staged)} aria-label={`勾选 ${s.path}`} title={s.conflicted ? '冲突文件：先决定用哪个版本，才能放进准备区' : staged ? '移出准备区（Unstage）' : '放进准备区（Stage）'} data-testid={`stage-${s.path}`} />
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openDiff(s.path)} data-testid={`diff-${s.path}`}>
                          <span className="font-mono text-[12px]">{s.path}</span>
                          <span className={`ml-1.5 text-[10.5px] ${s.conflicted ? 'text-rose' : s.untracked ? (s.ignored ? 'text-ink-3' : 'text-amber') : s.unstaged ? 'text-amber' : 'text-accent-dark'}`}>{describeStatus(s)}</span>
                        </button>
                        {s.conflicted && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => g.setConflictOpen(true)} data-testid={`resolve-${s.path}`}>
                            解决冲突
                          </button>
                        )}
                        {!s.conflicted && both && (
                          <button type="button" className="btn btn-ghost btn-sm hidden group-hover:flex" onClick={() => g.stage([s.path])} title="把工作台的新版本放进准备区">
                            更新准备区
                          </button>
                        )}
                        {!s.conflicted && !s.ignored && (
                          <button type="button" className="btn btn-ghost btn-sm hidden group-hover:flex" onClick={() => g.confirm({ title: `放弃 ${s.path} 的修改？`, body: s.untracked ? '这是从未进入任何存档的新文件：放弃会把它从文件夹里删除。' : '文件会恢复成上次存档的样子，准备区里的那部分也会一起放弃（与 GitHub Desktop 的 Discard changes 一致）。没存档的修改会丢。', impact: [s.path], confirmLabel: '放弃修改', danger: true, onConfirm: () => g.discard([s.path]) })} data-testid={`discard-${s.path}`}>
                            <RotateCcw size={12} /> <Term k="restore" />
                          </button>
                        )}
                        {!s.conflicted && !s.untracked && repo.initialized && (
                          <button type="button" className="btn btn-ghost btn-sm hidden group-hover:flex" onClick={() => g.confirm({ title: `把 ${s.path} 移出跟踪？`, body: '本地文件会保留，但不再进入任何存档（git rm --cached）。下一次提交会记录“删除”。', impact: [s.path], confirmLabel: '移出跟踪', onConfirm: () => g.untrack([s.path]) })} data-testid={`untrack-${s.path}`}>
                            <Layers size={12} /> 移出跟踪
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {cs.ignored.length > 0 && (
                    <li className="mt-1 px-2 text-[11px] text-ink-3">
                      被 .gitignore 忽略：{cs.ignored.map((s) => s.path).join('、')}（不进入存档）
                    </li>
                  )}
                </ul>

                <div className="shrink-0 border-t border-paper-2 p-2">
                  {cs.staged.length > 0 && (
                    <div className="mb-1.5 text-[11px] text-ink-2">
                      <span className="font-semibold">准备区（Staged changes）：</span>
                      {cs.staged.map((s) => s.path).join('、')}
                    </div>
                  )}
                  <div className="mb-1.5 rounded bg-paper-2/60 px-2 py-1 text-[12px] text-ink-2" data-testid="staging-note"><details><summary className="cursor-pointer">勾选后又改了文件，会存哪一版？</summary>
                    这里的勾选 = 把文件的<strong>当前版本</strong>放进准备区（相当于命令行 <span className="font-mono">git add</span>）：之后再编辑的内容会单独留在工作台，存档只收准备区里的版本。
                    <span className="text-ink-3"> GitHub Desktop 的勾选则是“提交时收进文件的最新内容”，不会保留较早的版本。</span></details>
                  </div>
                  <input className="input mb-1.5" placeholder="Summary（必填）：这次存档做了什么" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={72} aria-label="存档说明" data-testid="commit-summary" />
                  <textarea className="input mb-1.5" rows={2} placeholder="Description（可选）" value={desc} onChange={(e) => setDesc(e.target.value)} aria-label="存档描述" />
                  <button type="button" className="btn btn-primary w-full" disabled={!cs.staged.length || !summary.trim() || !!inProgress} onClick={doCommit} data-testid="commit-button">
                    <Term k="commit" branch={repo.HEAD} />
                  </button>
                  {cs.staged.length > 0 && !summary.trim() && <div className="mt-1 text-[11px] text-ink-3">写一句说明，以后才能找到这个版本。</div>}
                </div>
              </>
            )}
          </div>

          {/* 右：历史 */}
          <div className="flex min-h-0 min-w-0 flex-1 basis-0 flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b border-paper-2 bg-paper-2/40 px-3 py-1.5 text-[12px] font-semibold">
              <Search size={13} /> History
              <button type="button" className="chip ml-auto" onClick={() => g.openWindow('history')}>
                打开历史图
              </button>
            </div>
            <ul className="min-h-0 flex-1 overflow-auto p-1.5" data-testid="history-list">
              {log.length === 0 && <li className="px-2 py-4 text-center text-[12px] text-ink-3">还没有存档。</li>}
              {log.map((c) => (
                <li key={c.id} className="flex gap-2 rounded px-2 py-1.5 hover:bg-accent-soft/40">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-white">{c.author === 'ai' ? 'AI' : c.author === 'friend' ? '友' : '我'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px]">
                      <span className="mr-1 font-mono text-[11px] text-ink-3">#{c.seq}</span>
                      {c.message}
                      {c.parents.length > 1 && <span className="ml-1 rounded bg-amber-soft px-1 text-[10px] text-amber">汇合</span>}
                      {c.id === headId(repo) && <span className="ml-1 rounded bg-accent-soft px-1 text-[10px] text-accent-dark">当前位置</span>}
                    </div>
                    <div className="text-[10.5px] text-ink-3">
                      {AUTHOR_NAME[c.author]} · <span className="font-mono">{c.id.slice(0, 6)}</span> · {c.files && Object.keys(c.files).length} 个文件
                    </div>
                  </div>
                  {sync.trackingId && commitsBetween(repo, sync.trackingId, c.id).length === 1 && c.id === headId(repo) && sync.ahead > 0 && <span className="text-[10px] text-amber">未上传</span>}
                </li>
              ))}
            </ul>
            {stashes.length > 0 && <div className="shrink-0 border-t border-paper-2 px-3 py-1 text-[11px] text-ink-3">临时收纳（Stash）：{stashes.length} 份 · 在 Stash ▾ 菜单取回</div>}
          </div>
        </div>
      </div>
    </Window>
  );
}
