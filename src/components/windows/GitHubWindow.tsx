import { useState } from 'react';
import { Globe, Lock, Plus, CheckCircle2, XCircle, MessageSquare, User, Tag, GitPullRequestArrow, GitMerge, Eye, FileDiff, UserCheck, ChevronDown } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld, fileIcon, AUTHOR_NAME } from '../utils';
import { useGame } from '@/store/game';
import type { Commit } from '@/engine/types';
import { DiffView } from '../ui/DiffView';
import { splitLines } from '@/engine/diff';
import { hashFiles } from '@/engine/hash';

type IssueKind = 'bug' | 'feature' | 'enhancement' | 'discussion';
const KIND_LABEL: Record<IssueKind, string> = { bug: '缺陷 bug', feature: '需求 feature', enhancement: '改进 enhancement', discussion: '讨论 discussion' };
const LABEL_COLORS = ['enhancement', 'bug', 'help wanted', 'good first issue', 'discussion'];

export function resolveMarkers(text: string, choice: 'ours' | 'theirs'): string {
  const lines = splitLines(text);
  const out: string[] = [];
  let mode: 'none' | 'ours' | 'theirs' = 'none';
  for (const l of lines) {
    if (l.startsWith('<<<<<<<')) {
      mode = 'ours';
      continue;
    }
    if (l === '=======' && mode === 'ours') {
      mode = 'theirs';
      continue;
    }
    if (l.startsWith('>>>>>>>') && mode === 'theirs') {
      mode = 'none';
      continue;
    }
    if (mode === 'none' || mode === choice) out.push(l);
  }
  return out.join('\n') + (text.endsWith('\n') ? '\n' : '');
}

/** 两份路线在云端的共同起点（沿第一父节点找第一个公共提交）；目标路线没有新进展时就是它的末尾 */
function mergeBaseCommit(remote: { branches: Record<string, string>; commits: Record<string, Commit> }, head: string, base: string): Commit | null {
  const headId = remote.branches[head];
  const baseId = remote.branches[base];
  if (!baseId) return null;
  const ancestors = new Set<string>();
  let c = headId ? remote.commits[headId] : null;
  while (c && !ancestors.has(c.id)) {
    ancestors.add(c.id);
    c = c.parents[0] ? remote.commits[c.parents[0]] : null;
  }
  let b: Commit | null = remote.commits[baseId] ?? null;
  const seen = new Set<string>();
  while (b && !ancestors.has(b.id) && !seen.has(b.id)) {
    seen.add(b.id);
    b = b.parents[0] ? remote.commits[b.parents[0]] : null;
  }
  return b ?? remote.commits[baseId] ?? null;
}

export function GitHubWindow() {
  const w = useActiveWorld();
  const g = useGame();
  const tab = useGame((s) => s.ui.webTab);
  const persona = useGame((s) => s.ui.webPersona);
  const remote = w.remote;
  const access = remote.visibility === 'public' || remote.friendAccess;
  const [showNewIssue, setShowNewIssue] = useState(false);
  const [showNewPr, setShowNewPr] = useState(false);

  const body = !remote.exists ? (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <span className="text-4xl">404</span>
      <div className="font-semibold">这个项目还不存在</div>
      <div className="max-w-[360px] text-[12.5px] text-ink-2">先在有项目的电脑上打开存档管理器，点「Publish repository」发布到 GitHub。</div>
    </div>
  ) : persona === 'friend' && !access ? (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center" data-testid="friend-404">
      <Lock size={28} className="text-rose" />
      <div className="font-semibold">404 · 找不到这个项目</div>
      <div className="max-w-[360px] text-[12.5px] text-ink-2">朋友没有访问权限：即使项目已上传，他也看不到。要让他可见，需要在项目设置里添加协作者，或把项目设为公开。</div>
    </div>
  ) : (
    <>
      <nav className="flex shrink-0 items-center gap-1 border-b border-paper-3 px-3" role="tablist" aria-label="GitHub 标签">
        <TabBtn id="code" label="Code" active={tab === 'code'} onClick={() => g.setWebTab('code')} />
        <TabBtn id="issues" label="Issues" count={remote.issues.filter((i) => i.state === 'open').length} active={tab === 'issues'} onClick={() => g.setWebTab('issues')} />
        <TabBtn id="pulls" label="Pull requests" count={remote.pullRequests.filter((p) => p.state === 'open').length} active={tab === 'pulls'} onClick={() => g.setWebTab('pulls')} />
        <span className="ml-auto text-[11px] text-ink-3">{remote.visibility === 'private' ? '私有' : '公开'} · {remote.friendAccess ? '朋友有权限' : '朋友无权限'}</span>
      </nav>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {tab === 'code' && <CodeTab />}
        {tab === 'issues' && <IssuesTab showNew={showNewIssue} setShowNew={setShowNewIssue} />}
        {tab === 'pulls' && <PullsTab showNew={showNewPr} setShowNew={setShowNewPr} />}
      </div>
    </>
  );

  return (
    <Window
      id="github"
      toolbar={
        <>
          <Globe size={13} className="text-ink-3" />
          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-ink-2">github.com/{remote.owner}/{remote.name}</span>
          <div className="ml-2 flex items-center rounded-md border border-paper-3 bg-white p-0.5 text-[11px]" role="group" aria-label="查看身份">
            <button type="button" className={`flex items-center gap-1 rounded px-2 py-0.5 ${persona === 'player' ? 'bg-accent text-white' : 'text-ink-2'}`} onClick={() => g.setWebPersona('player')} aria-pressed={persona === 'player'}>
              <User size={11} /> 我
            </button>
            <button type="button" className={`flex items-center gap-1 rounded px-2 py-0.5 ${persona === 'friend' ? 'bg-amber text-white' : 'text-ink-2'}`} onClick={() => g.setWebPersona('friend')} aria-pressed={persona === 'friend'} data-testid="persona-friend">
              <User size={11} /> 以朋友的身份查看
            </button>
          </div>
        </>
      }
    >
      <div className="flex h-full min-h-[460px] flex-col">{body}</div>
    </Window>
  );
}

function TabBtn({ id, label, count, active, onClick }: { id: string; label: string; count?: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12.5px] ${active ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`} data-testid={`tab-${id}`}>
      {id === 'issues' && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
      {id === 'pulls' && <GitPullRequestArrow size={13} />}
      {id === 'code' && <span className="font-mono text-[11px]">&lt;/&gt;</span>}
      {label}
      {count !== undefined && <span className="rounded-full bg-paper-2 px-1.5 text-[10.5px] text-ink-2">{count}</span>}
    </button>
  );
}

function CodeTab() {
  const w = useActiveWorld();
  const g = useGame();
  const branch = useGame((s) => s.ui.webBranch);
  const remote = w.remote;
  const branches = Object.keys(remote.branches);
  const current = branch && remote.branches[branch] ? branch : remote.defaultBranch;
  const headId = remote.branches[current];
  const head = headId ? remote.commits[headId] : null;
  const files = head?.files ?? {};
  // 每个文件最近一次改动的提交
  const lastChange: Record<string, string> = {};
  let cur = head;
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    const parentFiles = cur.parents[0] ? remote.commits[cur.parents[0]]?.files ?? {} : {};
    for (const p of Object.keys(cur.files)) if (lastChange[p] === undefined && cur.files[p] !== parentFiles[p]) lastChange[p] = `#${cur.seq} ${cur.message}`;
    cur = cur.parents[0] ? remote.commits[cur.parents[0]] : null;
  }
  const commits: typeof remote.commits[string][] = [];
  cur = head;
  const guard2 = new Set<string>();
  while (cur && !guard2.has(cur.id) && commits.length < 30) {
    guard2.add(cur.id);
    commits.push(cur);
    cur = cur.parents[0] ? remote.commits[cur.parents[0]] : null;
  }
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <div data-testid="github-code">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative">
          <select className="input w-auto" value={current} onChange={(e) => g.webSwitchBranch(e.target.value)} aria-label="切换分支" data-testid="web-branch">
            {branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <span className="rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-[11.5px] font-mono text-accent-dark">{branches.length ? `${branches.length} branches` : 'no branches'}</span>
        <span className="text-[11.5px] text-ink-3">这是云端内容，不是你电脑里的。网页默认显示正式版 {remote.defaultBranch}。</span>
        <span className="flex items-center gap-1 rounded-md border border-paper-3 bg-white px-2 py-1 text-[11.5px]" data-testid="access-panel">
          ⚙ Settings · 朋友权限：
          {remote.visibility === 'public' ? (
            <span className="text-olive">公开项目，任何人可见</span>
          ) : remote.friendAccess ? (
            <>
              <span className="text-olive">已授权</span>
              <button type="button" className="btn btn-sm" onClick={() => g.setFriendAccess(false)} data-testid="revoke-access">
                撤销
              </button>
            </>
          ) : (
            <>
              <span className="text-rose">无权访问（404）</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => g.setFriendAccess(true)} data-testid="grant-access">
                添加协作者
              </button>
            </>
          )}
        </span>
      </div>
      {!head ? (
        <div className="text-[12.5px] text-ink-2">这条路线上还没有提交。</div>
      ) : (
        <>
          <div className="mb-1 text-[12px] text-ink-2">
            <span className="font-mono text-[11px] text-ink-3">#{head.seq}</span> {head.message} · {AUTHOR_NAME[head.author]}
          </div>
          <div className="card mb-2 p-0">
            <div className="flex items-center gap-3 border-b border-paper-2 px-3 py-1.5 text-[11.5px] text-ink-2">
              <span className="font-semibold text-ink">
                <GitPullRequestArrow size={12} className="mr-1 inline" />
                {commits.length} commits
              </span>
              <span>{Object.keys(files).length} files</span>
            </div>
            <ul>
              {Object.keys(files)
                .sort()
                .map((p) => (
                  <li key={p} className="border-b border-paper-2 last:border-b-0">
                    <button type="button" className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] hover:bg-accent-soft/40" onClick={() => setExpanded(expanded === p ? null : p)}>
                      <span>{fileIcon(p)}</span>
                      <span className="font-mono">{p}</span>
                      <span className="ml-auto truncate text-[11px] text-ink-3">{lastChange[p]}</span>
                    </button>
                    {expanded === p && <pre className="mono max-h-64 overflow-auto border-t border-paper-2 bg-paper-2/40 px-3 py-2 whitespace-pre">{p === 'README.md' ? files[p] : files[p]}</pre>}
                  </li>
                ))}
            </ul>
          </div>
          <details className="card" open>
            <summary className="cursor-pointer text-[12px] font-semibold">Commits（最近 {commits.length} 个）</summary>
            <ul className="mt-1.5 space-y-1">
              {commits.map((c) => (
                <li key={c.id} className="flex items-center gap-2 text-[12px]">
                  <span className="font-mono text-[11px] text-ink-3">#{c.seq}</span>
                  <span className="min-w-0 flex-1 truncate">{c.message}</span>
                  <span className="text-[11px] text-ink-3">{AUTHOR_NAME[c.author]}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

function IssuesTab({ showNew, setShowNew }: { showNew: boolean; setShowNew: (v: boolean) => void }) {
  const w = useActiveWorld();
  const g = useGame();
  const current = useGame((s) => s.ui.webIssue);
  const issue = w.remote.issues.find((i) => i.id === current);
  const [form, setForm] = useState({ title: '', body: '', acceptance: '', kind: 'feature' as IssueKind });
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ body: '', acceptance: '', title: '' });
  const issues = w.remote.issues;
  if (issue) {
    return (
      <div data-testid="issue-detail">
        <button type="button" className="chip mb-2" onClick={() => g.setWebIssue(null)}>
          ← 所有 Issues
        </button>
        <div className="mb-1 flex items-center gap-2 text-[11px] text-ink-3">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${issue.state === 'open' ? 'bg-olive' : 'bg-rose'}`}>{issue.state === 'open' ? 'Open' : 'Closed'}</span>
          <span>
            #{issue.id} · {issue.kind ? KIND_LABEL[issue.kind] : '未分类'}
          </span>
        </div>
        <h3 className="text-[16px] font-semibold">{issue.title}</h3>
        <div className="mt-2 grid grid-cols-[1fr_150px] gap-3">
          <div className="min-w-0">
            <div className="card mb-2">
              {editing ? (
                <form
                  className="space-y-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    g.updateIssue(issue.id, editForm);
                    setEditing(false);
                  }}
                >
                  <input className="input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} aria-label="标题" data-testid="issue-edit-title" />
                  <textarea className="input" rows={3} value={editForm.body} onChange={(e) => setEditForm({ ...editForm, body: e.target.value })} placeholder="需求描述 / 复现步骤" aria-label="需求描述" data-testid="issue-edit-body" />
                  <textarea className="input" rows={2} value={editForm.acceptance} onChange={(e) => setEditForm({ ...editForm, acceptance: e.target.value })} placeholder="完成条件（怎样算做完）" aria-label="完成条件" data-testid="issue-edit-acceptance" />
                  <div className="flex gap-1">
                    <button type="submit" className="btn btn-primary btn-sm" data-testid="issue-edit-save">
                      保存
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
                      取消
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="whitespace-pre-wrap text-[13px]">{issue.body || <span className="text-ink-3">（还没有描述）</span>}</div>
                  {issue.acceptance && (
                    <div className="mt-2 rounded-md bg-olive-soft p-2 text-[12.5px]">
                      <strong>完成条件：</strong>
                      {issue.acceptance}
                    </div>
                  )}
                  <button type="button" className="btn btn-sm mt-2" onClick={() => { setEditForm({ body: issue.body, acceptance: issue.acceptance, title: issue.title }); setEditing(true); }} data-testid="issue-edit">
                    ✏️ 编辑需求与完成条件
                  </button>
                </>
              )}
            </div>
            {issue.comments.map((c, i) => (
              <div key={i} className="card mb-1.5 flex gap-2 p-2">
                <span className={`avatar h-6 w-6 text-[10px] ${c.author === 'friend' ? 'bg-amber text-white' : c.author === 'ai' ? 'bg-accent text-white' : 'bg-ink text-white'}`}>{AUTHOR_NAME[c.author].slice(0, 1)}</span>
                <div className="min-w-0 flex-1 text-[12.5px]">
                  <span className="mr-1 text-[11px] text-ink-3">{AUTHOR_NAME[c.author]}</span>
                  {c.text}
                </div>
              </div>
            ))}
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                g.issueComment(issue.id, comment);
                setComment('');
              }}
            >
              <input className="input" placeholder="写一条评论…" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="评论" data-testid="issue-comment-input" />
              <button type="submit" className="btn btn-sm" data-testid="issue-comment-submit">
                <MessageSquare size={12} /> 评论
              </button>
            </form>
          </div>
          <aside className="space-y-2 text-[12px]">
            <div>
              <div className="mb-0.5 flex items-center gap-1 font-semibold text-ink-2">
                <Tag size={12} /> Labels
              </div>
              <div className="flex flex-wrap gap-1">
                {issue.labels.map((l) => (
                  <span key={l} className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] text-accent-dark">
                    {l}
                  </span>
                ))}
              </div>
              <select
                className="input mt-1"
                value=""
                onChange={(e) => {
                  if (e.target.value) g.issueLabel(issue.id, e.target.value);
                }}
                aria-label="添加标签"
                data-testid="issue-label-select"
              >
                <option value="">+ 添加标签…</option>
                {LABEL_COLORS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-0.5 flex items-center gap-1 font-semibold text-ink-2">
                <User size={12} /> Assignees
              </div>
              {issue.assignee && <span className="mr-1 rounded-full bg-paper-2 px-2 py-0.5 text-[11px]">{AUTHOR_NAME[issue.assignee]}</span>}
              <div className="mt-1 flex gap-1">
                <button type="button" className="btn btn-sm" onClick={() => g.issueAssign(issue.id, 'player')} data-testid="issue-assign-me">
                  指派给我
                </button>
                <button type="button" className="btn btn-sm" onClick={() => g.issueAssign(issue.id, 'friend')} data-testid="issue-assign-friend">
                  指派朋友
                </button>
              </div>
            </div>
            <div>
              <div className="mb-0.5 font-semibold text-ink-2">类型</div>
              <select className="input" value={issue.kind ?? ''} onChange={(e) => g.issueKind(issue.id, e.target.value as IssueKind)} aria-label="类型" data-testid="issue-kind">
                {(Object.keys(KIND_LABEL) as IssueKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className={`btn w-full ${issue.state === 'open' ? 'btn-danger' : ''}`} onClick={() => (issue.state === 'open' ? g.issueClose(issue.id) : g.issueReopen(issue.id))} data-testid="issue-toggle">
              {issue.state === 'open' ? <XCircle size={13} /> : <CheckCircle2 size={13} />}
              {issue.state === 'open' ? 'Close issue' : 'Reopen issue'}
            </button>
            <p className="text-[11px] text-ink-3">完成验收后才关闭；写完委托单不会自动增加功能。</p>
          </aside>
        </div>
      </div>
    );
  }
  return (
    <div data-testid="issues-list">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[14px] font-semibold">Issues</h3>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNew(!showNew)} data-testid="new-issue">
          <Plus size={13} /> New issue
        </button>
      </div>
      {showNew && (
        <form
          className="card mb-3 space-y-1.5"
          data-testid="new-issue-form"
          onSubmit={(e) => {
            e.preventDefault();
            g.createIssue(form);
            setForm({ title: '', body: '', acceptance: '', kind: 'feature' });
            setShowNew(false);
          }}
        >
          <input className="input" placeholder="标题" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Issue 标题" data-testid="issue-title" />
          <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as IssueKind })} aria-label="类型">
            {(Object.keys(KIND_LABEL) as IssueKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <textarea className="input" rows={3} placeholder="需求描述 / 复现步骤" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-label="需求描述" data-testid="issue-body" />
          <textarea className="input" rows={2} placeholder="完成条件（怎样算做完）" value={form.acceptance} onChange={(e) => setForm({ ...form, acceptance: e.target.value })} aria-label="完成条件" data-testid="issue-acceptance" />
          <div className="flex justify-end gap-1">
            <button type="button" className="btn btn-sm" onClick={() => setShowNew(false)}>
              取消
            </button>
            <button type="submit" className="btn btn-primary btn-sm" data-testid="issue-submit">
              Submit new issue
            </button>
          </div>
        </form>
      )}
      {issues.length === 0 && <div className="text-[12.5px] text-ink-3">还没有委托单。</div>}
      <ul className="space-y-1.5">
        {issues.map((i) => (
          <li key={i.id}>
            <button type="button" className="card flex w-full items-center gap-2 px-3 py-2 text-left hover:border-accent/50" onClick={() => g.viewIssue(i.id)} data-testid={`issue-${i.id}`}>
              {i.state === 'open' ? <CheckCircle2 size={14} className="shrink-0 text-olive" /> : <XCircle size={14} className="shrink-0 text-rose" />}
              <span className="min-w-0 flex-1">
                <span className="text-[13px] font-medium">{i.title}</span>
                <span className="ml-1.5 text-[11px] text-ink-3">#{i.id}</span>
                {i.labels.map((l) => (
                  <span key={l} className="ml-1 rounded-full bg-accent-soft px-1.5 py-0 text-[10.5px] text-accent-dark">
                    {l}
                  </span>
                ))}
                <span className="block text-[11px] text-ink-3">{i.kind ? KIND_LABEL[i.kind] : '未分类'} · opened by 你</span>
              </span>
              <ChevronDown size={14} className="text-ink-3" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PullsTab({ showNew, setShowNew }: { showNew: boolean; setShowNew: (v: boolean) => void }) {
  const w = useActiveWorld();
  const g = useGame();
  const current = useGame((s) => s.ui.webPr);
  const newOpen = useGame((s) => s.ui.newPrOpen);
  const githubTab = useGame((s) => s.ui.githubTab);
  const persona = useGame((s) => s.ui.webPersona);
  const pr = w.remote.pullRequests.find((p) => p.id === current);
  const branches = Object.keys(w.remote.branches);
  const [form, setForm] = useState({ title: '', body: '', base: w.remote.defaultBranch, head: '', linked: true });
  const [comment, setComment] = useState('');
  const [compare, setCompare] = useState<{ base: string; head: string } | null>(null);

  if (pr) {
    const headId = w.remote.branches[pr.head];
    const headFiles = headId ? w.remote.commits[headId]?.files ?? {} : {};
    // 与 GitHub 的 Files changed 一致：比较“共同起点 → 成果路线”，而不是目标路线的当前末尾
    const baseCommit = mergeBaseCommit(w.remote, pr.head, pr.base);
    const baseFiles = baseCommit?.files ?? {};
    const approved = pr.reviews.some((r) => r.state === 'approved');
    const changesRequested = pr.reviews.some((r) => r.state === 'changes_requested');
    const paths = [...new Set([...Object.keys(headFiles), ...Object.keys(baseFiles)])].sort();
    const tested = w.tests.some((t) => t.result === 'pass' && t.hash === hashFiles(headFiles));
    const commitCount = (() => {
      const ids = new Set<string>();
      let x = headId ? w.remote.commits[headId] : null;
      while (x && x.id !== (baseCommit?.id ?? null) && !ids.has(x.id)) {
        ids.add(x.id);
        x = x.parents[0] ? w.remote.commits[x.parents[0]] : null;
      }
      return ids.size;
    })();
    return (
      <div data-testid="pr-detail">
        <button type="button" className="chip mb-2" onClick={() => g.setWebPr(null)}>
          ← 所有 Pull requests
        </button>
        <div className="mb-1 flex items-center gap-2 text-[11px]">
          <span className={`rounded-full px-2 py-0.5 font-semibold text-white ${pr.state === 'open' ? 'bg-olive' : pr.state === 'merged' ? 'bg-olive' : 'bg-rose'}`}>{pr.state === 'open' ? 'Open' : pr.state === 'merged' ? 'Merged' : 'Closed'}</span>
          <span className="text-ink-3">#{pr.id}</span>
        </div>
        <h3 className="text-[16px] font-semibold">{pr.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-1 text-[12px]">
          <span className="font-mono">{pr.author === 'player' ? '你' : '朋友'}</span>
          <span>wants to merge</span>
          <span className="rounded bg-accent-soft px-1.5 font-mono text-accent-dark">{pr.head}</span>
          <span>into</span>
          <span className="rounded bg-paper-2 px-1.5 font-mono">{pr.base}</span>
          <span className="text-ink-3">· {commitCount} commits · {paths.filter((p) => headFiles[p] !== baseFiles[p]).length} files changed</span>
          {pr.linkedIssue && <span className="text-ink-3">· 关联 #{pr.linkedIssue}</span>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="relative flex rounded-md border border-paper-3 bg-white p-0.5" role="tablist">
            {(['conversation', 'files'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={githubTab === t} className={`rounded px-3 py-1 text-[12px] ${githubTab === t ? 'bg-accent text-white' : 'text-ink-2 hover:bg-paper-2'}`} onClick={() => g.setGithubTab(t)} data-testid={`pr-tab-${t}`}>
                {t === 'conversation' ? 'Conversation' : `Files changed (${paths.filter((p) => headFiles[p] !== baseFiles[p]).length})`}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => g.setGithubTab('files')}>
            <FileDiff size={12} /> Files changed
          </button>
        </div>
        {githubTab === 'files' ? (
          <div className="mt-2 space-y-2" data-testid="pr-files">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-3">
              <span>对比：{pr.base} ← {pr.head}（共同起点 {baseCommit ? '#' + baseCommit.seq : '无'}）</span>
              {pr.state === 'open' && (
                <span className="ml-auto flex items-center gap-1">
                  {persona !== 'friend' && <span className="text-ink-3">切换到“以朋友的身份查看”才能审查</span>}
                  <button type="button" className="btn btn-sm" disabled={persona !== 'friend'} onClick={() => g.requestReview(pr.id, 'approve')} data-testid="review-approve" title={persona !== 'friend' ? '切换到“以朋友的身份查看”才能审查' : '审查者：批准这些改动'}>
                    <UserCheck size={12} /> Review changes · Approve
                  </button>
                  <button type="button" className="btn btn-sm" disabled={persona !== 'friend'} onClick={() => g.requestReview(pr.id, 'changes')} data-testid="review-request-changes" title="审查者：要求修改">
                    Request changes
                  </button>
                </span>
              )}
            </div>
            {paths
              .filter((p) => headFiles[p] !== baseFiles[p])
              .map((p) => (
                <div key={p} className="card p-0">
                  <div className="border-b border-paper-2 px-3 py-1.5 font-mono text-[12px]">
                    {fileIcon(p)} {p}
                  </div>
                  <DiffView a={baseFiles[p]} b={headFiles[p]} />
                </div>
              ))}
          </div>
        ) : (
          <div className="mt-2 space-y-2" data-testid="pr-conversation">
            {pr.body && (
              <div className="card text-[13px] whitespace-pre-wrap">
                {pr.body.split('\n').map((l, i) => (
                  <div key={i}>{/closes?\s+#\d+/i.test(l) ? <span className="text-olive">{l}（合并后自动关闭）</span> : l}</div>
                ))}
              </div>
            )}
            {pr.reviews.map((r, i) => (
              <div key={i} className={`card flex gap-2 border-l-4 ${r.state === 'approved' ? 'border-olive' : r.state === 'changes_requested' ? 'border-rose' : 'border-paper-3'}`}>
                <span className={`avatar h-6 w-6 text-[10px] ${r.author === 'friend' ? 'bg-amber text-white' : 'bg-ink text-white'}`}>{AUTHOR_NAME[r.author].slice(0, 1)}</span>
                <div className="min-w-0 flex-1 text-[12.5px]">
                  <span className="mr-1 text-[11px] text-ink-3">
                    {AUTHOR_NAME[r.author]} · {r.state === 'approved' ? '批准' : r.state === 'changes_requested' ? '要求修改' : '评论'}
                  </span>
                  {r.text}
                </div>
              </div>
            ))}
            {pr.state === 'open' && (
              <>
                <form
                  className="flex gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    g.prComment(pr.id, comment);
                    setComment('');
                  }}
                >
                  <input className="input" placeholder="回复审查…" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="评论" />
                  <button type="submit" className="btn btn-sm">
                    Comment
                  </button>
                </form>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-sm" disabled={persona === 'friend'} title={persona === 'friend' ? '你现在扮演审查者：直接在 Files changed 里 Approve 或 Request changes' : '请朋友审查'} onClick={() => g.requestReview(pr.id)} data-testid="request-review">
                    <UserCheck size={13} /> Request review（请朋友审查）
                  </button>
                  <button type="button" className="btn btn-sm" disabled={pr.author === 'player' && persona !== 'friend'} title={pr.author === 'player' && persona !== 'friend' ? '作者不能批准自己的申请' : '审查者：批准'} onClick={() => g.approvePr(pr.id)} data-testid="approve-pr">
                    Approve
                  </button>
                  {pr.author === 'player' && persona !== 'friend' && <span className="text-[11px] text-ink-3">作者不能批准自己的申请（切换到“以朋友的身份查看”可扮演审查者）</span>}
                  <button type="button" className="btn btn-primary btn-sm" disabled={!approved} title={approved ? (tested ? '' : '合并前先在本地运行完整验收') : '需要审查者批准后才能合并'} onClick={() => g.mergePr(pr.id)} data-testid="merge-pr">
                    <GitMerge size={13} /> Merge pull request
                  </button>
                  {!approved && <span className="text-[11px] text-amber">{changesRequested ? '朋友要求修改：修复后推到同一条路线，PR 会自动更新' : '等朋友批准后才能合并'}</span>}
                </div>
              </>
            )}
            {pr.state === 'merged' && <div className="callout callout-ok">已合并到 {pr.base}。别忘了更新你电脑上的 {pr.base}：切换过去 Pull origin。</div>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-testid="pulls-list">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[14px] font-semibold">Pull requests</h3>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setShowNew(!showNew); if (newOpen) g.setNewPrOpen(false); }} data-testid="new-pr">
          <Plus size={13} /> New pull request
        </button>
      </div>
      {(showNew || newOpen) && (
        <form
          className="card mb-3 space-y-1.5"
          data-testid="new-pr-form"
          onSubmit={(e) => {
            e.preventDefault();
            g.createPr({ title: form.title, body: form.body, base: form.base, head: form.head, linkedIssue: form.linked ? w.remote.issues.find((i) => i.state === 'open')?.id ?? null : null });
            setForm({ title: '', body: '', base: w.remote.defaultBranch, head: '', linked: true });
            setShowNew(false);
            g.setNewPrOpen(false);
          }}
        >
          <div className="text-[12px] text-ink-2">方向：base 是目标路线（收进哪里），compare 是你的成果路线（从哪来）。</div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[11.5px]">
              base（目标）
              <select className="input" value={form.base} onChange={(e) => { setForm({ ...form, base: e.target.value }); setCompare(null); }} data-testid="pr-base">
                {branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11.5px]">
              compare（来源）
              <select className="input" value={form.head} onChange={(e) => { setForm({ ...form, head: e.target.value }); setCompare(null); }} data-testid="pr-head">
                <option value="">选择…</option>
                {branches
                  .filter((b) => b !== form.base)
                  .map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {form.head && (
            <button type="button" className="chip" onClick={() => setCompare({ base: form.base, head: form.head })}>
              <Eye size={11} /> 预览 Files changed
            </button>
          )}
          {compare && (
            <div className="space-y-1.5 rounded-md bg-paper-2/40 p-2">
              {(() => {
                const h = w.remote.commits[w.remote.branches[compare.head]]?.files ?? {};
                const b = mergeBaseCommit(w.remote, compare.head, compare.base)?.files ?? {};
                return [...new Set([...Object.keys(h), ...Object.keys(b)])]
                  .filter((p) => h[p] !== b[p])
                  .map((p) => (
                    <div key={p} className="card p-0">
                      <div className="border-b border-paper-2 px-2 py-1 font-mono text-[11.5px]">{p}</div>
                      <DiffView a={b[p]} b={h[p]} />
                    </div>
                  ));
              })()}
            </div>
          )}
          <input className="input" placeholder="标题" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="PR 标题" data-testid="pr-title" />
          <textarea className="input" rows={3} placeholder="说明：做了什么、怎么测试的。写 Closes #1 可以关联委托单" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-label="PR 说明" data-testid="pr-body" />
          <label className="flex items-center gap-1 text-[11.5px]">
            <input type="checkbox" checked={form.linked} onChange={(e) => setForm({ ...form, linked: e.target.checked })} /> 自动关联第一个未完成的 Issue（合并后关闭）
          </label>
          <div className="flex justify-end gap-1">
            <button type="button" className="btn btn-sm" onClick={() => { setShowNew(false); g.setNewPrOpen(false); }}>
              取消
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!form.head} data-testid="pr-submit">
              Create pull request
            </button>
          </div>
        </form>
      )}
      {w.remote.pullRequests.length === 0 && <div className="text-[12.5px] text-ink-3">还没有 Pull Request。Push 一条功能路线后，在这里发起。</div>}
      <ul className="space-y-1.5">
        {w.remote.pullRequests.map((p) => (
          <li key={p.id}>
            <button type="button" className="card flex w-full items-center gap-2 px-3 py-2 text-left hover:border-accent/50" onClick={() => g.setWebPr(p.id)} data-testid={`pr-${p.id}`}>
              <GitPullRequestArrow size={14} className={p.state === 'open' ? 'text-olive' : 'text-ink-3'} />
              <span className="min-w-0 flex-1">
                <span className="text-[13px] font-medium">{p.title}</span>
                <span className="ml-1.5 text-[11px] text-ink-3">#{p.id}</span>
                <span className="block text-[11px] text-ink-3">
                  <span className="font-mono">{p.head}</span> → <span className="font-mono">{p.base}</span> · {p.state === 'open' ? 'Open' : p.state === 'merged' ? 'Merged' : 'Closed'}
                  {p.reviews.some((r) => r.state === 'approved') && ' · 已批准'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
