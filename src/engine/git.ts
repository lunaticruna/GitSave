// 模拟 Git 引擎：纯函数，所有操作返回新的 RepoState，不修改入参。
// 覆盖 init/status/add/restore/commit/branch/switch/merge/rebase/revert/stash/clone/fetch/pull/push，
// 以及快进、三方合并、冲突、非快进推送拒绝、切换时的覆盖保护。

import type { Author, Commit, FileMap, FileStatus, Meta, RemoteRepo, RepoState, StashEntry } from './types';
import { hashFiles, hashStr, isEqualFiles } from './hash';
import { isIgnored, parseIgnore } from './gitignore';
import { mergeFileMaps } from './merge3';

export const MAIN = 'main';
export const ORIGIN = 'origin';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const err = <T>(error: string): Result<T> => ({ ok: false as const, error });

export function emptyRepo(): RepoState {
  return {
    initialized: false,
    worktree: {},
    index: {},
    commits: {},
    branches: {},
    HEAD: MAIN,
    remotes: {},
    tracking: {},
    upstream: {},
    stashes: [],
    inProgress: null,
  };
}

export function initRepo(files: FileMap = {}): RepoState {
  return { ...emptyRepo(), initialized: true, worktree: { ...files } };
}

export function headId(repo: RepoState): string | null {
  return repo.branches[repo.HEAD] ?? null;
}

export function headCommit(repo: RepoState): Commit | null {
  const id = headId(repo);
  return id ? (repo.commits[id] ?? null) : null;
}

export function headFiles(repo: RepoState): FileMap {
  return headCommit(repo)?.files ?? {};
}

export function branchFiles(repo: RepoState, branch: string): FileMap {
  const id = repo.branches[branch];
  return id ? (repo.commits[id]?.files ?? {}) : {};
}

export function effectiveIndex(repo: RepoState): FileMap {
  return repo.inProgress ? { ...repo.index, ...repo.inProgress.resolved } : repo.index;
}

export function status(repo: RepoState): FileStatus[] {
  if (!repo.initialized) {
    return Object.keys(repo.worktree).map((p) => ({ path: p, staged: null, unstaged: null, untracked: true, ignored: false, conflicted: false }));
  }
  const head = headFiles(repo);
  const idx = effectiveIndex(repo);
  const patterns = parseIgnore(repo.worktree['.gitignore']);
  const paths = [...new Set([...Object.keys(repo.worktree), ...Object.keys(idx), ...Object.keys(head)])].sort();
  return paths.map((p) => {
    const h = head[p];
    const i = idx[p];
    const w = repo.worktree[p];
    const inH = h !== undefined;
    const inI = i !== undefined;
    const inW = w !== undefined;
    const conflicted = !!repo.inProgress && repo.inProgress.conflicts.includes(p) && repo.inProgress.resolved[p] === undefined;
    // 与 git status 一致：未合并（冲突）的路径单独标为 Unmerged，不再同时报告为“准备区删除/工作台修改”
    const staged: FileStatus['staged'] = conflicted ? null : !inI && inH ? 'deleted' : inI && !inH ? 'added' : inI && inH && i !== h ? 'modified' : null;
    const unstaged: FileStatus['unstaged'] = conflicted ? null : inI && !inW ? 'deleted' : inI && inW && w !== i ? 'modified' : null;
    const untracked = !inI && inW && !conflicted;
    const ignored = untracked && isIgnored(p, patterns);
    return { path: p, staged, unstaged, untracked, ignored, conflicted };
  });
}

export interface ChangeSets {
  all: FileStatus[];
  staged: FileStatus[];
  unstaged: FileStatus[];
  untracked: FileStatus[];
  ignored: FileStatus[];
  conflicted: FileStatus[];
  dirty: boolean;
}

export function changes(repo: RepoState): ChangeSets {
  const all = status(repo);
  const staged = all.filter((s) => s.staged);
  const unstaged = all.filter((s) => s.unstaged);
  const untracked = all.filter((s) => s.untracked && !s.ignored);
  const ignored = all.filter((s) => s.ignored);
  const conflicted = all.filter((s) => s.conflicted);
  return { all, staged, unstaged, untracked, ignored, conflicted, dirty: staged.length + unstaged.length + untracked.length > 0 };
}

/* ---------- 提交构造 ---------- */

function makeCommit(
  repo: RepoState,
  files: FileMap,
  message: string,
  author: Author,
  parents: string[],
  meta: Meta,
): { repo: RepoState; commit: Commit } {
  const seq = meta.nextSeq();
  const id = hashStr([message, parents.join(','), author, meta.time, seq, hashFiles(files)].join('|'));
  const commit: Commit = { id, seq, message, author, time: meta.time, parents, files: { ...files } };
  return { repo: { ...repo, commits: { ...repo.commits, [id]: commit } }, commit };
}

/* ---------- 可达性 ---------- */

export function reachable(repo: RepoState, id: string | null): Set<string> {
  const seen = new Set<string>();
  if (!id) return seen;
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    const c = repo.commits[cur];
    if (!c) continue;
    seen.add(cur);
    for (const p of c.parents) stack.push(p);
  }
  return seen;
}

export function isAncestor(repo: RepoState, a: string, b: string): boolean {
  return reachable(repo, b).has(a);
}

export function mergeBase(repo: RepoState, a: string | null, b: string | null): string | null {
  if (!a || !b) return null;
  if (a === b) return a;
  const ancestorsA = reachable(repo, a);
  const seen = new Set<string>();
  const queue = [b];
  while (queue.length) {
    const cur = queue.shift()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    if (ancestorsA.has(cur)) return cur;
    const c = repo.commits[cur];
    if (c) for (const p of c.parents) queue.push(p);
  }
  return null;
}

/** 在 to 可达、但 from 不可达的提交，按 seq 升序 */
export function commitsBetween(repo: RepoState, from: string | null, to: string | null): Commit[] {
  const toSet = reachable(repo, to);
  const fromSet = reachable(repo, from);
  return [...toSet]
    .filter((id) => !fromSet.has(id))
    .map((id) => repo.commits[id])
    .filter(Boolean)
    .sort((x, y) => x.seq - y.seq);
}

/** 某提交之前的线性历史（只沿第一父节点），用于历史列表 */
export function linearLog(repo: RepoState, from: string | null, limit = 50): Commit[] {
  const out: Commit[] = [];
  let cur: string | null = from;
  while (cur && out.length < limit) {
    const c = repo.commits[cur];
    if (!c) break;
    out.push(c);
    cur = c.parents[0] ?? null;
  }
  return out;
}

/** 所有分支（含远程跟踪）可达的提交，按 seq 升序，用于绘图 */
export function allCommitsSorted(repo: RepoState, extraRefs: string[] = []): Commit[] {
  const ids = new Set<string>();
  for (const id of Object.values(repo.branches)) for (const x of reachable(repo, id)) ids.add(x);
  for (const id of Object.values(repo.tracking)) for (const x of reachable(repo, id)) ids.add(x);
  for (const id of extraRefs) for (const x of reachable(repo, id)) ids.add(x);
  return [...ids].map((id) => repo.commits[id]).filter(Boolean).sort((a, b) => a.seq - b.seq);
}

export function label(c: Commit | null): string {
  return c ? `#${c.seq}` : '#?';
}

/* ---------- 工作台 ---------- */

function rebaseWorktree(
  repo: RepoState,
  oldHead: FileMap,
  newFiles: FileMap,
): { worktree: FileMap; index: FileMap; clash: string[] } {
  const worktree: FileMap = { ...newFiles };
  const index: FileMap = { ...newFiles };
  const clash: string[] = [];
  const paths = new Set([...Object.keys(repo.worktree), ...Object.keys(repo.index), ...Object.keys(oldHead)]);
  for (const p of paths) {
    const wt = repo.worktree[p];
    const ix = repo.index[p];
    const oh = oldHead[p];
    const nf = newFiles[p];
    const wtDirty = wt !== oh;
    const ixDirty = ix !== oh;
    if (!wtDirty && !ixDirty) continue;
    if (oh === nf) {
      if (wt !== undefined) worktree[p] = wt;
      else delete worktree[p];
      if (ix !== undefined) index[p] = ix;
      else delete index[p];
    } else {
      if (wtDirty && wt !== nf) clash.push(p);
      if (ixDirty && ix !== nf && !clash.includes(p)) clash.push(p);
    }
  }
  return { worktree, index, clash };
}

export function stageFiles(repo: RepoState, paths: string[]): RepoState {
  const index = { ...repo.index };
  for (const p of paths) {
    if (p in repo.worktree) index[p] = repo.worktree[p];
    else delete index[p];
  }
  return { ...repo, index };
}

export function unstageFiles(repo: RepoState, paths: string[]): RepoState {
  const head = headFiles(repo);
  const index = { ...repo.index };
  for (const p of paths) {
    if (p in head) index[p] = head[p];
    else delete index[p];
  }
  return { ...repo, index };
}

/** git restore <paths>：只把工作台文件恢复成准备区（index）里的版本，不动准备区 */
export function discardFiles(repo: RepoState, paths: string[]): RepoState {
  const worktree = { ...repo.worktree };
  for (const p of paths) {
    if (p in repo.index) worktree[p] = repo.index[p];
    else if (repo.inProgress?.original.worktree[p] !== undefined) worktree[p] = repo.inProgress.original.worktree[p];
  }
  return { ...repo, worktree };
}

/**
 * GitHub Desktop 的 "Discard changes"：先取消暂存再恢复工作台（git reset HEAD -- <paths> + git checkout -- <paths>），
 * 所以准备区里的那部分也会一起放弃；从未进入任何存档的新文件会直接从磁盘删除。
 */
export function discardChanges(repo: RepoState, paths: string[]): RepoState {
  const head = headFiles(repo);
  const worktree = { ...repo.worktree };
  const index = { ...repo.index };
  for (const p of paths) {
    if (p in head) {
      worktree[p] = head[p];
      index[p] = head[p];
    } else {
      delete worktree[p];
      delete index[p];
    }
  }
  return { ...repo, worktree, index };
}

export function deleteFiles(repo: RepoState, paths: string[]): RepoState {
  const worktree = { ...repo.worktree };
  for (const p of paths) delete worktree[p];
  return { ...repo, worktree };
}

export function writeFiles(repo: RepoState, files: FileMap): RepoState {
  return { ...repo, worktree: { ...repo.worktree, ...files } };
}

/** 保留本地文件、移出跟踪（git rm --cached） */
export function untrackFiles(repo: RepoState, paths: string[]): RepoState {
  const index = { ...repo.index };
  for (const p of paths) delete index[p];
  return { ...repo, index };
}

export function commitIndex(repo: RepoState, message: string, author: Author, meta: Meta): Result<{ repo: RepoState; commit: Commit }> {
  if (!repo.initialized) return err('这个文件夹还没有建立档案室（Repository）');
  if (repo.inProgress) return err('先完成正在进行的合并');
  if (!message.trim()) return err('请写一句存档说明，方便以后找到它');
  const head = headFiles(repo);
  if (isEqualFiles(repo.index, head)) return err('准备区是空的：先勾选要存档的文件');
  const parent = headId(repo);
  const { repo: r2, commit } = makeCommit(repo, repo.index, message.trim(), author, parent ? [parent] : [], meta);
  return ok({ repo: { ...r2, branches: { ...r2.branches, [repo.HEAD]: commit.id } }, commit });
}

/** 把工作台与准备区都恢复到某个提交的文件（保留其它提交与分支） */
export function checkoutCommitFiles(repo: RepoState, commitId: string, paths?: string[]): RepoState {
  const c = repo.commits[commitId];
  if (!c) return repo;
  const worktree = { ...repo.worktree };
  const index = { ...repo.index };
  const targets = paths ?? [...new Set([...Object.keys(c.files), ...Object.keys(worktree)])];
  for (const p of targets) {
    const inC = p in c.files;
    const tracked = p in index || p in headFiles(repo);
    if (inC) {
      worktree[p] = c.files[p];
      index[p] = c.files[p];
    } else if (tracked || paths?.includes(p)) {
      delete worktree[p];
      delete index[p];
    }
  }
  return { ...repo, worktree, index, inProgress: null };
}

/* ---------- 分支 ---------- */

const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export function validBranchName(name: string): string | null {
  const n = name.trim();
  if (!n) return '路线名不能为空';
  if (!BRANCH_RE.test(n)) return '路线名只能包含字母、数字、/、-、_、.';
  if (n.includes('..') || n.endsWith('/') || n.endsWith('.lock')) return '路线名格式不正确';
  return null;
}

export function createBranch(repo: RepoState, name: string): Result<RepoState> {
  const v = validBranchName(name);
  if (v) return err(v);
  if (repo.branches[name]) return err(`已经有一条叫「${name}」的路线了`);
  if (repo.inProgress) return err('先完成正在进行的合并');
  const id = headId(repo);
  if (!id) return err('还没有任何存档：先创建一次存档，才能从这里分出新路线');
  return ok({ ...repo, branches: { ...repo.branches, [name]: id }, HEAD: name });
}

export function switchBranch(repo: RepoState, name: string): Result<RepoState> {
  if (!repo.branches[name]) return err(`没有叫「${name}」的路线`);
  if (repo.inProgress) return err('先完成正在进行的合并');
  if (repo.HEAD === name) return ok(repo);
  const oldHead = headFiles(repo);
  const target = repo.commits[repo.branches[name]].files;
  const rb = rebaseWorktree(repo, oldHead, target);
  if (rb.clash.length) {
    return err(`切换会覆盖你还没存档的修改：${rb.clash.join('、')}。先把它们存档（Commit）或放弃（Discard），再切换。`);
  }
  return ok({ ...repo, HEAD: name, worktree: rb.worktree, index: rb.index });
}

/* ---------- 合并 ---------- */

export type MergeOutcome =
  | { kind: 'error'; error: string }
  | { kind: 'uptodate'; repo: RepoState }
  | { kind: 'ff'; repo: RepoState; commit: Commit }
  | { kind: 'merge'; repo: RepoState; commit: Commit }
  | { kind: 'conflict'; repo: RepoState; conflicts: string[] };

export interface MergeOptions {
  message?: string;
  labels?: { ours: string; theirs: string };
  /** 像 GitHub 网页的 "Create a merge commit"：即使能快进也产生合并提交（git merge --no-ff） */
  noFf?: boolean;
}

export function mergeBranch(repo: RepoState, branch: string, author: Author, meta: Meta, opts: MergeOptions = {}): MergeOutcome {
  if (!repo.initialized) return { kind: 'error', error: '这个文件夹还没有建立档案室' };
  if (repo.inProgress) return { kind: 'error', error: '先完成正在进行的合并' };
  const theirsId = repo.branches[branch];
  if (!theirsId) return { kind: 'error', error: `没有叫「${branch}」的路线` };
  const oursId = headId(repo);
  const theirs = repo.commits[theirsId];
  // 真实 Git 的冲突标记：<<<<<<< HEAD / >>>>>>> <对方路线>
  const labels = opts.labels ?? { ours: 'HEAD', theirs: branch };
  if (!oursId) {
    const rb = rebaseWorktree(repo, {}, theirs.files);
    if (rb.clash.length) return { kind: 'error', error: `合并会覆盖你还没存档的修改：${rb.clash.join('、')}` };
    return { kind: 'ff', repo: { ...repo, branches: { ...repo.branches, [repo.HEAD]: theirsId }, worktree: rb.worktree, index: rb.index }, commit: theirs };
  }
  const ours = repo.commits[oursId];
  const baseId = mergeBase(repo, oursId, theirsId);
  if (baseId === theirsId) return { kind: 'uptodate', repo };
  if (baseId === oursId && !opts.noFf) {
    const rb = rebaseWorktree(repo, ours.files, theirs.files);
    if (rb.clash.length) return { kind: 'error', error: `合并会覆盖你还没存档的修改：${rb.clash.join('、')}。先存档或放弃这些修改。` };
    return { kind: 'ff', repo: { ...repo, branches: { ...repo.branches, [repo.HEAD]: theirsId }, worktree: rb.worktree, index: rb.index }, commit: theirs };
  }
  const base = repo.commits[baseId!].files;
  const { files, conflicts } = mergeFileMaps(base, ours.files, theirs.files, labels);
  if (conflicts.length) {
    // 与真实 Git 一致：本地未提交修改若会被合并覆盖，先拒绝；否则把它们带到合并后的工作台
    const rb = rebaseWorktree(repo, ours.files, files);
    if (rb.clash.length) return { kind: 'error', error: `合并会覆盖你还没存档的修改：${rb.clash.join('、')}。先存档或放弃这些修改。` };
    const worktree: FileMap = { ...rb.worktree };
    const index: FileMap = { ...rb.index };
    for (const c of conflicts) {
      worktree[c] = files[c];
      delete index[c];
    }
    const inProgress = {
      kind: 'merge' as const,
      theirs: branch,
      theirsLabel: labels.theirs,
      theirsCommit: theirsId,
      conflicts,
      resolved: {} as Record<string, string>,
      original: { branch: repo.HEAD, head: oursId, worktree: { ...repo.worktree }, index: { ...repo.index } },
      base: baseId,
      onto: null,
      queue: [],
      current: null,
      doneMessages: [] as string[],
    };
    return { kind: 'conflict', repo: { ...repo, worktree, index, inProgress }, conflicts };
  }
  const rb = rebaseWorktree(repo, ours.files, files);
  if (rb.clash.length) return { kind: 'error', error: `合并会覆盖你还没存档的修改：${rb.clash.join('、')}。先存档或放弃这些修改。` };
  const base2: RepoState = { ...repo, worktree: rb.worktree, index: rb.index };
  const message = opts.message ?? `Merge branch '${branch}' into ${repo.HEAD}`;
  const { repo: r2, commit } = makeCommit(base2, files, message, author, [oursId, theirsId], meta);
  return { kind: 'merge', repo: { ...r2, branches: { ...r2.branches, [repo.HEAD]: commit.id } }, commit };
}

export function resolveConflict(repo: RepoState, path: string, content: string): RepoState {
  if (!repo.inProgress) return repo;
  const resolved = { ...repo.inProgress.resolved, [path]: content };
  return {
    ...repo,
    worktree: { ...repo.worktree, [path]: content },
    inProgress: { ...repo.inProgress, resolved },
  };
}

export function unresolved(repo: RepoState): string[] {
  if (!repo.inProgress) return [];
  return repo.inProgress.conflicts.filter((p) => repo.inProgress!.resolved[p] === undefined);
}

/** 冲突全部解决后，完成合并（创建有两个父节点的提交） */
export function continueMerge(repo: RepoState, message: string | undefined, author: Author, meta: Meta): Result<{ repo: RepoState; commit: Commit | null }> {
  const p = repo.inProgress;
  if (!p) return err('没有正在进行的合并');
  if (unresolved(repo).length) return err(`还有 ${unresolved(repo).length} 个文件没有决定用哪个版本`);
  const index = { ...repo.index, ...p.resolved };
  if (p.kind === 'merge') {
    const msg = message?.trim() || `Merge branch '${p.theirsLabel}' into ${p.original.branch}`;
    const { repo: r2, commit } = makeCommit({ ...repo, index, worktree: { ...repo.worktree } }, index, msg, author, [p.original.head!, p.theirsCommit!], meta);
    return ok({ repo: { ...r2, inProgress: null, branches: { ...r2.branches, [p.original.branch]: commit.id } }, commit });
  }
  // rebase：提交当前这一步，然后继续重放队列
  let cur: RepoState = { ...repo, index, worktree: { ...repo.worktree, ...index } };
  if (p.current) {
    const { repo: r2, commit } = makeCommit(cur, index, p.current.message, p.current.author, [p.onto!], meta);
    cur = { ...r2, branches: { ...r2.branches, [p.original.branch]: commit.id }, inProgress: { ...p, doneMessages: [...p.doneMessages, p.current.message], onto: commit.id } };
  }
  return continueReplay(cur, meta);
}

function continueReplay(repo: RepoState, meta: Meta): Result<{ repo: RepoState; commit: Commit | null }> {
  let cur = repo;
  let p = cur.inProgress!;
  while (p.queue.length) {
    const item = p.queue[0];
    const ontoFiles = cur.commits[p.onto!].files;
    const { files, conflicts } = mergeFileMaps(item.parentFiles, ontoFiles, item.files, { ours: 'HEAD', theirs: p.theirsLabel });
    if (conflicts.length) {
      return ok({
        commit: null,
        repo: {
          ...cur,
          worktree: { ...cur.worktree, ...files },
          index: { ...ontoFiles, ...files },
          inProgress: { ...p, queue: p.queue.slice(1), current: { message: item.message, author: item.author }, conflicts, resolved: {} },
        },
      });
    }
    const { repo: r2, commit } = makeCommit({ ...cur, worktree: files, index: files }, files, item.message, item.author, [p.onto!], meta);
    cur = {
      ...r2,
      branches: { ...r2.branches, [p.original.branch]: commit.id },
      inProgress: { ...p, queue: p.queue.slice(1), doneMessages: [...p.doneMessages, item.message], onto: commit.id },
    };
    p = cur.inProgress!;
  }
  const files = headFiles(cur);
  return ok({ commit: null, repo: { ...cur, worktree: { ...files }, index: { ...files }, inProgress: null } });
}

export function abortInProgress(repo: RepoState): RepoState {
  const p = repo.inProgress;
  if (!p) return repo;
  const branches = { ...repo.branches };
  if (p.original.head) branches[p.original.branch] = p.original.head;
  return { ...repo, HEAD: p.original.branch, branches, worktree: { ...p.original.worktree }, index: { ...p.original.index }, inProgress: null };
}

function cleanWorktree(repo: RepoState): string | null {
  if (repo.inProgress) return '先完成正在进行的合并';
  const cs = changes(repo);
  if (cs.staged.length || cs.unstaged.length) return '工作台有还没存档的修改，Rebase 前先存档（Commit）或临时收起（Stash）';
  return null;
}

export type RebaseOutcome =
  | { kind: 'error'; error: string }
  | { kind: 'uptodate'; repo: RepoState }
  | { kind: 'moved'; repo: RepoState }
  | { kind: 'ok'; repo: RepoState; commits: Commit[] }
  | { kind: 'conflict'; repo: RepoState; conflicts: string[] };

export function rebaseBranch(repo: RepoState, onto: string, meta: Meta): RebaseOutcome {
  if (!repo.initialized) return { kind: 'error', error: '这个文件夹还没有建立档案室' };
  const dirty = cleanWorktree(repo);
  if (dirty) return { kind: 'error', error: dirty };
  const ontoId = repo.branches[onto];
  if (!ontoId) return { kind: 'error', error: `没有叫「${onto}」的路线` };
  const oursId = headId(repo);
  if (!oursId) return { kind: 'error', error: '当前路线还没有存档' };
  const baseId = mergeBase(repo, oursId, ontoId);
  if (baseId === oursId) {
    const rb = rebaseWorktree(repo, headFiles(repo), repo.commits[ontoId].files);
    if (rb.clash.length) return { kind: 'error', error: `会覆盖你的修改：${rb.clash.join('、')}` };
    return { kind: 'moved', repo: { ...repo, branches: { ...repo.branches, [repo.HEAD]: ontoId }, worktree: rb.worktree, index: rb.index } };
  }
  if (baseId === ontoId) return { kind: 'uptodate', repo };
  // 线性历史限制
  const chain: Commit[] = [];
  let cur: string | null = oursId;
  while (cur && cur !== baseId) {
    const c: Commit | undefined = repo.commits[cur];
    if (!c) return { kind: 'error', error: '历史记录不完整' };
    if (c.parents.length > 1) return { kind: 'error', error: '这个模拟器只支持线性历史的 Rebase；含合并节点的路线请改用 Merge' };
    chain.unshift(c);
    cur = c.parents[0] ?? null;
  }
  if (chain.length > 12) return { kind: 'error', error: '要重放的提交超过 12 个，超出本模拟器支持范围' };
  const queue = chain.map((c) => ({ message: c.message, author: c.author, files: c.files, parentFiles: repo.commits[c.parents[0]]?.files ?? {} }));
  const inProgress = {
    kind: 'rebase' as const,
    theirs: repo.HEAD,
    theirsLabel: repo.HEAD,
    theirsCommit: oursId,
    conflicts: [] as string[],
    resolved: {} as Record<string, string>,
    original: { branch: repo.HEAD, head: oursId, worktree: { ...repo.worktree }, index: { ...repo.index } },
    base: baseId,
    onto: ontoId,
    queue,
    current: null,
    doneMessages: [] as string[],
  };
  let r: RepoState = { ...repo, branches: { ...repo.branches, [repo.HEAD]: ontoId }, inProgress };
  const res = continueReplay(r, meta);
  if (!res.ok) return { kind: 'error', error: res.error };
  r = res.value.repo;
  if (r.inProgress) return { kind: 'conflict', repo: r, conflicts: r.inProgress.conflicts };
  return { kind: 'ok', repo: r, commits: commitsBetween(r, ontoId, headId(r)) };
}

export function revertCommit(repo: RepoState, commitId: string, author: Author, meta: Meta): Result<{ repo: RepoState; commit: Commit }> {
  if (!repo.initialized) return err('这个文件夹还没有建立档案室');
  if (repo.inProgress) return err('先完成正在进行的合并');
  const c = repo.commits[commitId];
  if (!c) return err('找不到这个存档');
  const parentFiles = c.parents.length ? repo.commits[c.parents[0]].files : {};
  const current = headFiles(repo);
  const { files, conflicts } = mergeFileMaps(c.files, current, parentFiles, { ours: repo.HEAD, theirs: 'revert' });
  if (conflicts.length) return err(`抵消时会和当前内容冲突（${conflicts.join('、')}），本模拟器不支持带冲突的 Revert`);
  if (isEqualFiles(files, current)) return err('当前内容已经不包含那次修改，无需抵消');
  const rb = rebaseWorktree(repo, current, files);
  if (rb.clash.length) return err(`Revert 会覆盖你还没存档的修改：${rb.clash.join('、')}`);
  const message = `Revert "${c.message}"`;
  const parent = headId(repo);
  const { repo: r2, commit } = makeCommit({ ...repo, worktree: rb.worktree, index: { ...rb.index, ...files } }, { ...rb.index, ...files }, message, author, parent ? [parent] : [], meta);
  return ok({ repo: { ...r2, branches: { ...r2.branches, [repo.HEAD]: commit.id } }, commit });
}

/* ---------- Stash ---------- */

export function stashPush(repo: RepoState, message: string, includeUntracked: boolean, time: number): Result<{ repo: RepoState; entry: StashEntry }> {
  const headId_ = headId(repo);
  if (!headId_) return err('还没有存档，无法临时收纳');
  if (repo.inProgress) return err('先完成正在进行的合并');
  const head = headFiles(repo);
  const cs = changes(repo);
  const tracked = [...cs.staged, ...cs.unstaged];
  const untracked = includeUntracked ? cs.untracked : [];
  if (!tracked.length && !untracked.length) return err('没有可收纳的修改');
  const wt: FileMap = {};
  const ix: FileMap = {};
  for (const s of [...tracked, ...untracked]) {
    if (s.path in repo.worktree) wt[s.path] = repo.worktree[s.path];
    if (s.path in repo.index) ix[s.path] = repo.index[s.path];
  }
  const worktree = { ...repo.worktree };
  const index = { ...repo.index };
  for (const s of tracked) {
    if (s.path in head) {
      worktree[s.path] = head[s.path];
      index[s.path] = head[s.path];
    } else {
      delete worktree[s.path];
      delete index[s.path];
    }
  }
  for (const s of untracked) delete worktree[s.path];
  const entry: StashEntry = {
    id: `stash@{${repo.stashes.length}}`,
    message: message.trim() || `WIP on ${repo.HEAD}: ${headCommit(repo)!.message}`,
    baseCommit: headId_,
    worktree: wt,
    index: ix,
    time,
    includesUntracked: includeUntracked,
  };
  return ok({ repo: { ...repo, worktree, index, stashes: [entry, ...repo.stashes] }, entry });
}

/** 取回临时收纳（git stash pop 的默认行为：修改回到工作台，不恢复准备区状态；新建的文件会以“已放进准备区”的形式回来） */
export function stashPop(repo: RepoState, stashId?: string): Result<RepoState> {
  if (repo.inProgress) return err('先完成正在进行的合并');
  if (!repo.stashes.length) return err('没有临时收纳的修改');
  const idx = stashId ? repo.stashes.findIndex((s) => s.id === stashId) : 0;
  if (idx < 0) return err('找不到这份临时收纳');
  const entry = repo.stashes[idx];
  const base = entry.baseCommit ? (repo.commits[entry.baseCommit]?.files ?? {}) : {};
  const clash: string[] = [];
  const worktree = { ...repo.worktree };
  const index = { ...repo.index };
  for (const p of Object.keys(entry.worktree)) {
    const want = entry.worktree[p];
    const baseV = base[p];
    // 三方合并的简化判定：当前内容既不等于收纳时的基准，也不等于要取回的内容 → 冲突
    if (worktree[p] !== baseV && worktree[p] !== want) {
      clash.push(p);
      continue;
    }
    if (want !== undefined) {
      worktree[p] = want;
      // 收纳时的新文件（基准里没有）取回后仍显示为“已放进准备区”，与 git stash pop 一致
      if (baseV === undefined) index[p] = want;
    } else {
      delete worktree[p];
      if (baseV === undefined) delete index[p];
    }
  }
  if (clash.length) return err(`取回时会和当前修改冲突：${clash.join('、')}。先处理这些文件的修改`);
  return ok({ ...repo, worktree, index, stashes: repo.stashes.filter((_, i) => i !== idx) });
}

/* ---------- 远程 ---------- */

export function remoteUrl(remote: Pick<RemoteRepo, 'owner' | 'name'>): string {
  return `https://github.com/${remote.owner}/${remote.name}.git`;
}

export function emptyRemote(): RemoteRepo {
  return {
    owner: 'player',
    name: 'todo-studio',
    exists: false,
    branches: {},
    commits: {},
    defaultBranch: MAIN,
    visibility: 'private',
    friendAccess: true,
    issues: [],
    pullRequests: [],
    nextIssue: 1,
    nextPr: 1,
  };
}

export function reachableCommits(repo: RepoState, id: string | null): Record<string, Commit> {
  const out: Record<string, Commit> = {};
  for (const x of reachable(repo, id)) {
    const c = repo.commits[x];
    if (c) out[x] = c;
  }
  return out;
}

export function fetchFromRemote(repo: RepoState, remote: RemoteRepo): { repo: RepoState; updated: string[] } {
  if (!remote.exists) return { repo, updated: [] };
  const tracking = { ...repo.tracking };
  const commits = { ...repo.commits, ...remote.commits };
  const updated: string[] = [];
  for (const [b, id] of Object.entries(remote.branches)) {
    if (tracking[`${ORIGIN}/${b}`] !== id) updated.push(b);
    tracking[`${ORIGIN}/${b}`] = id;
  }
  const remotes = { ...repo.remotes, [ORIGIN]: { name: ORIGIN, url: remoteUrl(remote) } };
  return { repo: { ...repo, tracking, commits, remotes }, updated };
}

export function pullFromRemote(repo: RepoState, remote: RemoteRepo, author: Author, meta: Meta, opts: MergeOptions = {}): MergeOutcome & { fetched: string[] } {
  const f = fetchFromRemote(repo, remote);
  if (!remote.exists) return { kind: 'error', error: '云端还没有这个项目', fetched: [] };
  const branch = repo.HEAD;
  if (!remote.branches[branch]) return { kind: 'error', error: `云端没有叫「${branch}」的路线`, fetched: f.updated };
  // 临时把远程跟踪引用当作分支进行合并
  const tmp: RepoState = { ...f.repo, branches: { ...f.repo.branches, [`__remote__`]: remote.branches[branch] } };
  const m = mergeBranch(tmp, '__remote__', author, meta, { ...opts, labels: { ours: 'HEAD', theirs: `${ORIGIN}/${branch}` } });
  const strip = (r: RepoState): RepoState => {
    const { __remote__, ...rest } = r.branches;
    return { ...r, branches: rest };
  };
  if (m.kind === 'error') return { ...m, fetched: f.updated };
  if (m.kind === 'uptodate') return { ...m, repo: strip(m.repo), fetched: f.updated };
  if (m.kind === 'ff') return { ...m, repo: strip(m.repo), fetched: f.updated };
  if (m.kind === 'merge') return { ...m, repo: strip(m.repo), fetched: f.updated };
  return { ...m, repo: { ...strip(m.repo), inProgress: m.repo.inProgress ? { ...m.repo.inProgress, theirsLabel: `${ORIGIN}/${branch}` } : null }, fetched: f.updated };
}

export function pushToRemote(repo: RepoState, remote: RemoteRepo, branch: string, force = false): { ok: boolean; repo: RepoState; remote: RemoteRepo; reason?: 'non-ff' | 'no-branch' | 'in-progress' } {
  const localId = repo.branches[branch];
  if (!localId) return { ok: false, repo, remote, reason: 'no-branch' };
  if (repo.inProgress) return { ok: false, repo, remote, reason: 'in-progress' };
  const remoteId = remote.branches[branch];
  if (remoteId && !force) {
    const knownLocally = repo.commits[remoteId];
    if (!knownLocally || !isAncestor(repo, remoteId, localId)) return { ok: false, repo, remote, reason: 'non-ff' };
  }
  const commits = { ...remote.commits, ...reachableCommits(repo, localId) };
  const newRemote: RemoteRepo = { ...remote, exists: true, branches: { ...remote.branches, [branch]: localId }, commits };
  const repo2: RepoState = {
    ...repo,
    remotes: { ...repo.remotes, [ORIGIN]: { name: ORIGIN, url: remoteUrl(remote) } },
    tracking: { ...repo.tracking, [`${ORIGIN}/${branch}`]: localId },
    upstream: { ...repo.upstream, [branch]: `${ORIGIN}/${branch}` },
  };
  return { ok: true, repo: repo2, remote: newRemote };
}

export function cloneRemote(remote: RemoteRepo, branch?: string): RepoState {
  const branches = { ...remote.branches };
  const commits: Record<string, Commit> = {};
  for (const id of Object.values(branches)) Object.assign(commits, reachableCommits({ ...emptyRepo(), commits: remote.commits }, id));
  const tracking: Record<string, string> = {};
  const upstream: Record<string, string> = {};
  for (const b of Object.keys(branches)) {
    tracking[`${ORIGIN}/${b}`] = branches[b];
    upstream[b] = `${ORIGIN}/${b}`;
  }
  const HEAD = branch && branches[branch] ? branch : remote.defaultBranch;
  const files = branches[HEAD] ? commits[branches[HEAD]].files : {};
  return {
    ...emptyRepo(),
    initialized: true,
    worktree: { ...files },
    index: { ...files },
    commits,
    branches,
    HEAD,
    remotes: { [ORIGIN]: { name: ORIGIN, url: remoteUrl(remote) } },
    tracking,
    upstream,
  };
}

export function publishToRemote(repo: RepoState, remote: RemoteRepo, branch: string): { repo: RepoState; remote: RemoteRepo } {
  const id = repo.branches[branch];
  const newRemote: RemoteRepo = {
    ...remote,
    exists: true,
    branches: id ? { [branch]: id } : {},
    commits: id ? reachableCommits(repo, id) : {},
    defaultBranch: remote.exists ? remote.defaultBranch : branch,
  };
  const repo2: RepoState = {
    ...repo,
    remotes: { ...repo.remotes, [ORIGIN]: { name: ORIGIN, url: remoteUrl(newRemote) } },
    tracking: id ? { ...repo.tracking, [`${ORIGIN}/${branch}`]: id } : repo.tracking,
    upstream: { ...repo.upstream, [branch]: `${ORIGIN}/${branch}` },
  };
  return { repo: repo2, remote: newRemote };
}

/** 远程仓库上的合并（GitHub 网页 Merge pull request） */
export function mergeOnRemote(remote: RemoteRepo, head: string, base: string, author: Author, meta: Meta, message: string): Result<{ remote: RemoteRepo; commit: Commit | null; kind: 'ff' | 'merge' | 'conflict' | 'uptodate' }> {
  const headId_ = remote.branches[head];
  const baseId_ = remote.branches[base];
  if (!headId_ || !baseId_) return err('找不到路线');
  const baseFiles = remote.commits[baseId_]?.files ?? {};
  const fake: RepoState = { ...emptyRepo(), initialized: true, commits: remote.commits, branches: { ...remote.branches }, HEAD: base, worktree: { ...baseFiles }, index: { ...baseFiles } };
  const m = mergeBranch(fake, head, author, meta, { message, labels: { ours: 'HEAD', theirs: head }, noFf: true });
  if (m.kind === 'error') return err(m.error);
  if (m.kind === 'conflict') return ok({ remote, commit: null, kind: 'conflict' });
  if (m.kind === 'uptodate') return ok({ remote, commit: null, kind: 'uptodate' });
  const newRemote: RemoteRepo = { ...remote, branches: m.repo.branches, commits: { ...remote.commits, ...m.repo.commits } };
  return ok({ remote: newRemote, commit: 'commit' in m ? m.commit : null, kind: m.kind });
}

/* ---------- 分支同步状态 ---------- */

export interface SyncState {
  ahead: number;
  behind: number;
  trackingId: string | null;
  hasUpstream: boolean;
  diverged: boolean;
}

/** 新路线尚无上游时，共同祖先可由其他已查到的云端路线取得。 */
export function outgoingCommits(repo: RepoState, branch = repo.HEAD): Commit[] {
  const upstream = repo.tracking[`${ORIGIN}/${branch}`];
  const commits = commitsBetween(repo, upstream ?? null, repo.branches[branch] ?? null);
  if (upstream) return commits;
  const known = new Set(Object.values(repo.tracking).flatMap((id) => [...reachable(repo, id)]));
  return commits.filter((c) => !known.has(c.id));
}

export function syncState(repo: RepoState, branch = repo.HEAD): SyncState {
  const trackingId = repo.tracking[`${ORIGIN}/${branch}`] ?? null;
  const localId = repo.branches[branch] ?? null;
  const hasUpstream = !!repo.upstream[branch] || !!trackingId;
  const ahead = outgoingCommits(repo, branch).length;
  const behind = commitsBetween(repo, localId, trackingId).length;
  return { ahead, behind, trackingId, hasUpstream, diverged: ahead > 0 && behind > 0 };
}

/** 建仓前用实际运行的三个文件区分版本。建仓后只跟踪可进入存档的文件。 */
export function versionFiles(repo: RepoState): FileMap {
  if (!repo.initialized) {
    return Object.fromEntries(['index.html', 'style.css', 'app.js']
      .filter(path => repo.worktree[path] !== undefined)
      .map(path => [path, repo.worktree[path]]));
  }
  const head = headFiles(repo);
  const out: FileMap = {};
  for (const p of new Set([...Object.keys(head), ...Object.keys(repo.index)])) {
    const w = repo.worktree[p];
    if (w !== undefined) out[p] = w;
  }
  return out;
}

export function testResultFor(tests: { hash: string; result: 'pass' | 'fail'; at: number }[], hash: string): 'pass' | 'fail' | null {
  let best: 'pass' | 'fail' | null = null;
  let at = -1;
  for (const t of tests) {
    if (t.hash === hash && t.at > at) {
      best = t.result;
      at = t.at;
    }
  }
  return best;
}

/** 最近一次通过测试的提交（沿当前路线），不会把最新提交自动当作可用版本 */
export function findKnownGood(repo: RepoState, tests: { hash: string; result: 'pass' | 'fail'; at: number }[]): Commit | null {
  const seen = new Set<string>();
  let queue = headId(repo) ? [headId(repo)!] : [];
  const ordered: Commit[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const c = repo.commits[id];
    if (!c) continue;
    ordered.push(c);
    for (const p of c.parents) queue.push(p);
  }
  ordered.sort((a, b) => b.seq - a.seq);
  for (const c of ordered) if (testResultFor(tests, hashFiles(c.files)) === 'pass') return c;
  return null;
}
