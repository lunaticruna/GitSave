// World 构造与剧情用的辅助函数（在草稿 World 上原地修改）。

import type { Author, ChatWho, Commit, FileMap, Machine, Meta, World } from './types';
import { MAIN, changes, commitIndex, fetchFromRemote, initRepo, mergeBranch, pushToRemote, stageFiles, cloneRemote, writeFiles } from './git';
import { buildProject } from '@/data/project';

export function newMachine(id: string, label: string): Machine {
  return { id, label, repo: null, editor: { open: null, buffers: {} }, todos: [], lastRun: null, copies: [], lastFetch: null };
}

export function createWorld(): World {
  const home = newMachine('home', '我的电脑');
  home.repo = initRepo(buildProject());
  home.repo.initialized = false;
  return {
    clock: 0,
    seq: 0,
    at: 'home',
    machines: { home, other: null },
    remote: {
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
    },
    friend: { name: '朋友', repo: null },
    tests: [],
    chat: [],
    nextChatId: 1,
    aiOffers: [],
    log: [],
    flags: {},
  };
}

export function meta(w: World): Meta {
  return { time: w.clock, nextSeq: () => ++w.seq };
}

export function tick(w: World): void {
  w.clock += 1;
}

export function say(w: World, who: ChatWho, text: string): void {
  w.chat.push({ id: w.nextChatId++, who, text, time: w.clock });
}

export function machineOf(w: World): Machine {
  return w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
}

/** 在某台机器上写入文件（可选）并提交全部改动 */
export function commitAll(w: World, m: Machine, message: string, author: Author, files?: FileMap): Commit | null {
  if (!m.repo) m.repo = initRepo();
  m.repo.initialized = true;
  if (files) m.repo = writeFiles(m.repo, files);
  // 和存档管理器的“全选”保持一致：已忽略的新文件不能被剧情自动收进历史。
  const { unstaged, untracked } = changes(m.repo);
  m.repo = stageFiles(m.repo, [...unstaged, ...untracked].map((s) => s.path));
  const r = commitIndex(m.repo, message, author, meta(w));
  if (!r.ok) return null;
  m.repo = r.value.repo;
  return r.value.commit;
}

/** 建立一个已初始化的档案室并提交若干版本 */
export function setupProject(w: World, variants: FileMap[], messages: string[], authors: Author[]): Machine {
  const m = w.machines.home;
  m.repo = initRepo();
  let last: Commit | null = null;
  variants.forEach((files, i) => {
    last = commitAll(w, m, messages[i] ?? `版本 ${i + 1}`, authors[i] ?? 'player', files);
  });
  void last;
  return m;
}

export function publishAll(w: World, branch = MAIN): void {
  const m = machineOf(w);
  if (!m.repo) return;
  const id = m.repo.branches[branch];
  if (!id) return;
  const commits: Record<string, Commit> = {};
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    const c = m.repo!.commits[cur];
    if (!c || commits[cur]) continue;
    commits[cur] = c;
    for (const p of c.parents) stack.push(p);
  }
  w.remote = { ...w.remote, exists: true, branches: { ...w.remote.branches, [branch]: id }, commits: { ...w.remote.commits, ...commits }, defaultBranch: w.remote.exists ? w.remote.defaultBranch : branch };
  m.repo.tracking[`origin/${branch}`] = id;
  m.repo.upstream[branch] = `origin/${branch}`;
  m.repo.remotes.origin = { name: 'origin', url: `https://github.com/${w.remote.owner}/${w.remote.name}.git` };
  m.lastFetch = w.clock;
}

export function friendClone(w: World): void {
  if (!w.remote.exists) return;
  w.friend.repo = cloneRemote(w.remote);
}

/** 朋友在自己的电脑上提交并上传（先取回最新，避免被拒绝） */
export function friendCommitAndPush(w: World, message: string, files: FileMap | ((cur: FileMap) => FileMap), branch = MAIN): Commit | null {
  if (!w.remote.exists) return null;
  if (!w.friend.repo) friendClone(w);
  friendPull(w, branch);
  const fr = w.friend.repo!;
  if (!fr.branches[branch]) {
    const baseId = fr.branches[w.remote.defaultBranch];
    if (!baseId) return null;
    fr.branches[branch] = baseId;
  }
  fr.HEAD = branch;
  fr.worktree = { ...fr.commits[fr.branches[branch]].files };
  fr.index = { ...fr.worktree };
  const next = typeof files === 'function' ? files(fr.worktree) : { ...fr.worktree, ...files };
  const friendMachine: Machine = { ...newMachine('friend', '朋友的电脑'), repo: fr };
  const c = commitAll(w, friendMachine, message, 'friend', next);
  w.friend.repo = friendMachine.repo;
  if (!c) return null;
  const pushed = pushToRemote(w.friend.repo!, w.remote, branch);
  w.remote = pushed.remote;
  w.friend.repo = pushed.repo;
  return c;
}

/** 朋友取回最新内容 */
export function friendPull(w: World, branch = MAIN): void {
  if (!w.friend.repo || !w.remote.exists) return;
  const fr = w.friend.repo;
  fr.HEAD = branch;
  const got = fetchFromRemote(fr, w.remote).repo;
  const tmp = { ...got, branches: { ...got.branches, __r: w.remote.branches[branch] } };
  const m = mergeBranch(tmp, '__r', 'friend', meta(w), { labels: { ours: branch, theirs: `origin/${branch}` } });
  const repo = m.kind === 'error' || m.kind === 'uptodate' ? got : m.repo;
  const { __r, ...rest } = repo.branches;
  w.friend.repo = { ...repo, branches: rest, HEAD: branch };
}

export function recordTest(w: World, hash: string, result: 'pass' | 'fail', detail: string): void {
  w.tests.push({ hash, result, detail, at: w.clock });
}

export function applyFlag(w: World, key: string, value: string | number | boolean): void {
  w.flags[key] = value;
}

export function bumpFlag(w: World, key: string): number {
  const cur = typeof w.flags[key] === 'number' ? (w.flags[key] as number) : 0;
  w.flags[key] = cur + 1;
  return cur + 1;
}
