// GitSave 引擎类型：所有状态都是可 JSON 序列化的纯数据。

export type FileMap = Record<string, string>;
export type Author = 'player' | 'ai' | 'friend';

export interface Commit {
  /** 短编号（由内容哈希得到，Rebase 后会得到新编号） */
  id: string;
  /** 教学用的递增序号（#1、#2……） */
  seq: number;
  message: string;
  author: Author;
  time: number;
  parents: string[];
  /** 不可变快照：完整文件内容 */
  files: FileMap;
}

export interface Remote {
  name: string;
  url: string;
}

export interface StashEntry {
  id: string;
  message: string;
  baseCommit: string | null;
  worktree: FileMap;
  index: FileMap;
  time: number;
  includesUntracked: boolean;
}

export interface ProgressOriginal {
  branch: string;
  head: string | null;
  worktree: FileMap;
  index: FileMap;
}

export interface RebaseQueueItem {
  message: string;
  author: Author;
  files: FileMap;
  parentFiles: FileMap;
}

export interface MergeProgress {
  kind: 'merge' | 'rebase';
  /** 对方路线名（rebase 时为被重放的路线名） */
  theirs: string;
  /** 界面显示用，例如 origin/main */
  theirsLabel: string;
  /** 对方提交编号 */
  theirsCommit: string | null;
  conflicts: string[];
  resolved: Record<string, string>;
  original: ProgressOriginal;
  base: string | null;
  onto: string | null;
  queue: RebaseQueueItem[];
  current: { message: string; author: Author } | null;
  doneMessages: string[];
}

export interface RepoState {
  initialized: boolean;
  worktree: FileMap;
  index: FileMap;
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  HEAD: string;
  remotes: Record<string, Remote>;
  /** 远程跟踪引用：origin/main -> commit id（上次 Fetch/Pull/Push 时看到的情况） */
  tracking: Record<string, string>;
  /** 本地分支 -> 上游跟踪引用 */
  upstream: Record<string, string>;
  stashes: StashEntry[];
  inProgress: MergeProgress | null;
}

export interface FileStatus {
  path: string;
  staged: 'added' | 'modified' | 'deleted' | null;
  unstaged: 'modified' | 'deleted' | null;
  untracked: boolean;
  ignored: boolean;
  conflicted: boolean;
}

export interface Todo {
  id: number;
  text: string;
  done: boolean;
}

export interface TestRecord {
  /** 被测试内容的哈希（工作台文件） */
  hash: string;
  result: 'pass' | 'fail';
  detail: string;
  at: number;
}

export interface IssueComment {
  author: 'player' | 'friend' | 'ai';
  text: string;
  time: number;
}

export type IssueKind = 'bug' | 'feature' | 'enhancement' | 'discussion';

export interface Issue {
  id: number;
  title: string;
  body: string;
  acceptance: string;
  labels: string[];
  assignee: 'player' | 'friend' | null;
  state: 'open' | 'closed';
  comments: IssueComment[];
  kind: IssueKind | null;
}

export interface Review {
  author: 'player' | 'friend';
  state: 'changes_requested' | 'approved' | 'commented';
  text: string;
  time: number;
}

export interface PullRequest {
  id: number;
  title: string;
  body: string;
  head: string;
  base: string;
  state: 'open' | 'merged' | 'closed';
  reviews: Review[];
  author: 'player' | 'friend';
  linkedIssue: number | null;
  /** 创建时 head 分支指向的提交 */
  headAtCreate: string;
}

export interface RemoteRepo {
  owner: string;
  name: string;
  exists: boolean;
  branches: Record<string, string>;
  commits: Record<string, Commit>;
  defaultBranch: string;
  visibility: 'public' | 'private';
  friendAccess: boolean;
  issues: Issue[];
  pullRequests: PullRequest[];
  nextIssue: number;
  nextPr: number;
}

export interface EditorState {
  open: string | null;
  /** 尚未保存到磁盘的编辑缓冲 */
  buffers: Record<string, string>;
}

export interface Machine {
  id: string;
  label: string;
  repo: RepoState | null;
  editor: EditorState;
  /** 浏览器里的待办数据（不在项目文件里） */
  todos: Todo[];
  /** 最近一次运行应用的记录 */
  lastRun: { hash: string; files?: FileMap; actions: Record<string, { ok: boolean; error?: string }> } | null;
  copies: string[];
  /** 上次检查云端（Fetch/Pull/Push）的游戏时钟 */
  lastFetch: number | null;
}

export type ChatWho = 'ai' | 'player' | 'friend' | 'guide' | 'system';

export interface ChatMessage {
  id: number;
  who: ChatWho;
  text: string;
  time: number;
}

export interface LogEntry {
  time: number;
  skill: string;
  detail: string;
}

export interface World {
  clock: number;
  seq: number;
  at: 'home' | 'other';
  machines: { home: Machine; other: Machine | null };
  remote: RemoteRepo;
  friend: { name: string; repo: RepoState | null };
  tests: TestRecord[];
  chat: ChatMessage[];
  nextChatId: number;
  aiOffers: string[];
  log: LogEntry[];
  flags: Record<string, string | number | boolean>;
}

export interface Meta {
  time: number;
  /** Only called when constructing a commit. Fast-forward and rejected actions consume no numbers. */
  nextSeq: () => number;
}
