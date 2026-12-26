// 游戏状态：所有窗口读取同一份 World；每个操作 → 引擎纯函数 → 事件 → 课程状态机。
// 事故演练在 World 的隔离副本（drill.world）内执行；预测器只读。

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FileMap, Machine, World } from '@/engine/types';
import {
  MAIN,
  abortInProgress,
  changes,
  checkoutCommitFiles,
  cloneRemote,
  commitIndex,
  continueMerge,
  createBranch,
  deleteFiles,
  discardChanges,
  fetchFromRemote,
  headCommit,
  headId,
  initRepo,
  mergeBranch,
  mergeOnRemote,
  pullFromRemote,
  publishToRemote,
  pushToRemote,
  rebaseBranch,
  resolveConflict,
  revertCommit,
  stageFiles,
  stashPop,
  stashPush,
  switchBranch,
  unstageFiles,
  untrackFiles,
  validBranchName,
  versionFiles,
  type MergeOutcome,
} from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import { activeMachine, remoteHasCommit, unsavedBuffers } from '@/engine/predictor';
import { applyDisaster, describeSnapshot, drillItems, itemOutcome, type DrillItem, type DrillKind, type DrillOutcome } from '@/engine/drill';
import { newMachine, say, meta } from '@/engine/world';
import { AI_PROMPTS } from '@/curriculum/prompts';
import { restoreChapterOne } from '@/curriculum/chapters/chapters-a';
import { CHAPTERS, SCENARIOS, type ActionEvent, type ChapterDef, type StepDef, type WindowId } from '@/curriculum';
import { GLOSSARY_MAP } from '@/data/glossary';
import type { UiMode } from '@/data/labels';

export type Zone = 'cloud' | 'tracking' | 'worktree' | 'stage' | 'history' | 'friend';

export type ModalName = 'map' | 'complete' | 'settings' | 'pause' | 'report';

export interface Flash {
  action?: ActionEvent['type'];
  key: number;
  zones: Zone[];
  unchanged?: { zone: Zone; text: string };
}

export interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'warn' | 'info';
}

export interface DialogState {
  title: string;
  body: string;
  impact?: string[];
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface Progress {
  chapter: number;
  step: number;
  stepDone: boolean;
  line: number;
  hints: number;
  completed: string[];
  checkpoints: string[];
  paused: number[];
  snapshots: Record<string, World>;
  feedback: { kind: 'success' | 'wrong' | 'info'; text: string; step?: string } | null;
  answered: Record<string, boolean>;
}

export interface DrillState {
  origin: WorkspaceSnapshot;
  kind: DrillKind;
  phase: 'guess' | 'ran' | 'result';
  guess: Record<string, boolean>;
  world: World;
  before: ReturnType<typeof describeSnapshot>;
  items: DrillItem[];
  results?: { item: DrillItem; outcome: DrillOutcome; guessed: boolean | undefined }[];
}

export interface PauseQuestion {
  kind: DrillKind;
  prompt: string;
  options: [string, string];
  answer: 0 | 1;
  explain: string;
  choice?: number;
}

export interface PauseState {
  index: number;
  questions: PauseQuestion[];
  drillKind: DrillKind | null;
}

export interface UiState {
  previewError: string | null;
  runKey: number;
  toasts: Toast[];
  flash: Flash | null;
  dialog: DialogState | null;
  modal: ModalName | null;
  diffFile: string | null;
  conflictOpen: boolean;
  webTab: 'code' | 'issues' | 'pulls';
  webBranch: string | null;
  webPersona: 'player' | 'friend';
  webIssue: number | null;
  webPr: number | null;
  newPrOpen: boolean;
  githubTab: 'conversation' | 'files';
  nextToastId: number;
  lastEditAt: number;
}

// 撤销与暂停剧情都需要项目和任务处在同一时刻。窗口只保存可恢复的数据，不保存弹框回调。
type WorkspaceSnapshot = Pick<GameStore, 'windows' | 'focused'> & {
  navigation: Pick<UiState, 'webTab' | 'webBranch' | 'webPersona' | 'webIssue' | 'webPr' | 'newPrOpen' | 'githubTab'>;
};
type RestorePoint = WorkspaceSnapshot & Pick<GameStore, 'world' | 'progress' | 'scenario' | 'pause' | 'concepts'>;

function workspace(st: GameStore): WorkspaceSnapshot {
  const { webTab, webBranch, webPersona, webIssue, webPr, newPrOpen, githubTab } = st.ui;
  return { windows: st.windows, focused: st.focused, navigation: { webTab, webBranch, webPersona, webIssue, webPr, newPrOpen, githubTab } };
}

function snapshot(st: GameStore): RestorePoint {
  return {
    ...(st.drill?.origin ?? workspace(st)), world: st.world, progress: st.progress,
    scenario: st.scenario, pause: st.pause, concepts: st.concepts,
  };
}

export interface GameStore {
  settings: { uiMode: UiMode; reduceMotion: boolean; sidebarPinned: boolean };
  mode: 'story' | 'sandbox';
  world: World;
  history: RestorePoint[];
  storySession: RestorePoint | null;
  storyHistory: RestorePoint[];
  progress: Progress;
  windows: Record<WindowId, boolean>;
  focused: WindowId;
  unlockedWindows: WindowId[];
  concepts: string[];
  sidebar: { open: boolean; tab: 'predict' | 'drill'; expanded: Record<string, boolean> };
  drill: DrillState | null;
  scenario: { id: string; done: boolean } | null;
  pause: PauseState | null;
  quiz: { answered: number; correct: number; recent: string[] };
  ui: UiState;

  boot: () => void;
  enterChapter: (i: number) => void;
  restartChapter: () => void;
  nextChapter: () => void;
  continueStory: () => void;
  revealHint: () => void;
  answer: (qid: string, choice: number) => void;
  rewind: () => void;
  closeModal: () => void;
  openModal: (name: ModalName) => void;

  openWindow: (id: WindowId) => void;
  closeWindow: (id: WindowId) => void;
  toggleWindow: (id: WindowId) => void;
  toggleSidebar: (open?: boolean, section?: string) => void;
  setSidebarTab: (tab: 'predict' | 'drill') => void;
  toggleExpanded: (key: string) => void;

  openFile: (file: string) => void;
  editBuffer: (file: string, content: string) => void;
  saveFile: (file?: string) => void;
  closeFile: (file: string) => void;
  run: () => void;
  onPreviewMessage: (msg: { type: string; key?: string; value?: string | null; message?: string; action?: string; ok?: boolean; error?: string; todos?: string | null; changed?: boolean }, runKey?: number) => void;

  stage: (files: string[]) => void;
  unstage: (files: string[]) => void;
  discard: (files: string[]) => void;
  deleteFiles: (files: string[]) => void;
  untrack: (files: string[]) => void;
  commit: (message: string) => void;
  init: () => void;
  createBranch: (name: string) => void;
  switchBranch: (name: string) => void;
  merge: (branch: string) => void;
  resolveConflict: (path: string, content: string, choice: 'ours' | 'theirs' | 'custom') => void;
  continueMerge: () => void;
  abortMerge: () => void;
  rebase: (onto: string) => void;
  revert: (id: string) => void;
  stash: (includeUntracked: boolean) => void;
  stashPop: (id?: string) => void;
  fetch: () => void;
  pull: () => void;
  push: (branch?: string) => void;
  publish: () => void;
  cloneRemoteRepo: () => void;
  restoreCommit: (id: string) => void;

  switchMachine: (to: 'home' | 'other') => void;
  copyFolder: () => void;
  teachingReset: () => void;
  aiRequest: (promptId: string) => void;
  chat: (text: string) => void;

  createIssue: (input: { title: string; body: string; acceptance: string; kind: 'bug' | 'feature' | 'enhancement' | 'discussion' }) => void;
  updateIssue: (id: number, input: { title: string; body: string; acceptance: string }) => void;
  issueKind: (id: number, kind: 'bug' | 'feature' | 'enhancement' | 'discussion') => void;
  issueLabel: (id: number, label: string) => void;
  issueAssign: (id: number, who: 'player' | 'friend') => void;
  issueComment: (id: number, text: string) => void;
  issueClose: (id: number) => void;
  issueReopen: (id: number) => void;
  viewIssue: (id: number) => void;
  createPr: (input: { title: string; body: string; base: string; head: string; linkedIssue: number | null }) => void;
  requestReview: (prId: number, verdict?: 'approve' | 'changes') => void;
  approvePr: (prId: number) => void;
  mergePr: (prId: number) => void;
  prComment: (prId: number, text: string) => void;
  webSwitchBranch: (b: string) => void;
  setWebTab: (tab: UiState['webTab']) => void;
  setWebPersona: (p: 'player' | 'friend') => void;
  setWebIssue: (id: number | null) => void;
  setWebPr: (id: number | null) => void;
  setNewPrOpen: (open: boolean) => void;
  setGithubTab: (tab: UiState['githubTab']) => void;
  setFriendAccess: (ok: boolean) => void;
  viewDiff: (file: string) => void;
  closeDiff: () => void;
  setConflictOpen: (open: boolean) => void;

  drillStart: (kind: DrillKind) => void;
  drillSetGuess: (id: string, keep: boolean) => void;
  drillRun: () => void;
  drillResult: () => void;
  drillEnd: () => void;
  drillRestore: (commitId: string) => void;

  startScenario: (id: string) => void;
  resumeStory: () => void;
  syncDrillAnswer: (correct: boolean, action: string, scene: number) => void;
  quizAnswer: (id: string, correct: boolean) => void;
  pauseAnswer: (qi: number, choice: number) => void;
  pauseOpenDrill: (kind: DrillKind) => void;
  pauseContinue: () => void;

  setUiMode: (m: UiMode) => void;
  setReduceMotion: (b: boolean) => void;
  toggleSidebarPinned: () => void;
  clearProgress: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  confirm: (d: DialogState) => void;
  closeDialog: () => void;
}

const BASE_WINDOWS: WindowId[] = ['preview', 'chat', 'editor', 'explorer'];
export const ALL_WINDOWS: WindowId[] = ['preview', 'chat', 'editor', 'explorer', 'git', 'history', 'github', 'encyclopedia', 'quiz', 'cheatsheet'];

/** 会写进能力报告的操作 */
const LOGGED_SKILLS = new Set<string>(['save', 'stage', 'commit', 'push', 'pull', 'fetch', 'branch', 'switch', 'merge', 'mergeDone', 'rebase', 'revert', 'stash', 'stashPop', 'clone', 'publish', 'discard', 'untrack', 'pr', 'issue', 'test', 'conflictResolve', 'restoreCommit', 'init']);

function logSkill(w: World, e: ActionEvent) {
  if (!LOGGED_SKILLS.has(e.type) || ('ok' in e && e.ok === false)) return;
  if ('result' in e && (e.result === 'error' || e.result === 'conflict' || e.result === 'fail')) return;
  // 报告里的 PR 统计发起次数，审查评论单独留在对话里，合并 PR 算一次合并。
  if (e.type === 'pr' && e.action !== 'create' && e.action !== 'merge') return;
  const skill = (e.type === 'pr' && e.action === 'merge') ? 'merge' : e.type === 'mergeDone' ? e.kind : e.type;
  w.log.push({ time: w.clock, skill, detail: e.type === 'commit' ? e.message : '' });
}

export const SKILL_LABEL: Record<string, string> = {
  run: '运行应用', save: '保存文件', stage: '暂存 Stage', commit: '提交 Commit', push: '推送 Push', pull: '拉取 Pull', fetch: '获取 Fetch',
  branch: '新建分支 Branch', switch: '切换分支 Switch', merge: '合并 Merge', rebase: '变基 Rebase', revert: '还原 Revert', stash: '临时收起 Stash', stashPop: '取回 Stash',
  clone: '克隆 Clone', publish: '发布 Publish', discard: '放弃修改 Discard', untrack: '移出跟踪', pr: 'Pull Request', issue: 'Issue', test: '测试验收', conflictResolve: '解决冲突', restoreCommit: '恢复到存档',
};

export const unlockedUpTo = (chapterIndex: number): WindowId[] => {
  const set = new Set<WindowId>(BASE_WINDOWS);
  for (let i = 0; i <= chapterIndex && i < CHAPTERS.length; i++) for (const w of CHAPTERS[i].unlockWindows) set.add(w);
  return [...set];
};

function flashFor(e: ActionEvent): Flash | null {
  const completed = (e.type !== 'fetch' || e.updated.length > 0) &&
    (e.type !== 'pull' || e.result === 'ff' || e.result === 'merge');
  const f = (zones: Zone[], unchanged?: [Zone, string]): Flash => ({ action: completed ? e.type : undefined, key: Date.now() + Math.random(), zones, unchanged: unchanged ? { zone: unchanged[0], text: unchanged[1] } : undefined });
  switch (e.type) {
    case 'save': return f(['worktree'], ['history', '历史没变：保存不创建存档']);
    case 'stage': return f(['stage'], ['worktree', '工作台文件没变，只是被选中放进准备区']);
    case 'unstage': return f(['stage']);
    case 'discard': return f(['worktree'], ['history', '历史没变']);
    case 'commit': return f(['stage', 'history'], ['cloud', '云端没变：存档只在这台电脑里']);
    case 'push': return e.ok ? f(['cloud'], ['worktree', '电脑里的原件仍在']) : null;
    case 'fetch': return f(['tracking'], ['worktree', e.updated.length ? '工作台没变：只更新了“上次查到的云端情况”' : '云端没有新记录，工作台没变']);
    case 'pull':
      if (e.result === 'error') return null;
      if (e.result === 'uptodate') return f(['tracking'], ['worktree', '没有新记录要拉取，工作台没变']);
      if (e.result === 'conflict') return f(['tracking', 'worktree'], ['history', '还有冲突待解决，尚未创建合并存档']);
      return f(['tracking', 'history', 'worktree'], ['cloud', '云端没变']);
    case 'branch': return f(['history'], ['worktree', '工作台没变：只是多了一条路线标记']);
    case 'switch': return e.ok ? f(['history', 'worktree'], ['cloud', '云端没变']) : null;
    case 'merge': return e.result === 'error' ? null : f(['history', 'worktree'], ['cloud', '云端没变，对方路线也没变']);
    case 'rebase': return e.result === 'ok' ? f(['history', 'worktree'], ['cloud', '云端没变']) : null;
    case 'revert': return f(['history', 'worktree'], ['history', '旧记录仍在，只是末尾多了一个抵消存档']);
    case 'stash': return f(['worktree'], ['history', '历史没变：Stash 不进入历史']);
    case 'stashPop': return e.ok ? f(['worktree']) : null;
    case 'clone': return e.ok ? f(['worktree', 'history']) : null;
    case 'publish': return f(['cloud'], ['worktree', '工作台没变']);
    default: return null;
  }
}

function currentStep(st: GameStore): { ch: ChapterDef; step: StepDef } | null {
  const ch = CHAPTERS[st.progress.chapter];
  if (!ch) return null;
  const step = ch.steps[st.progress.step];
  return step ? { ch, step } : null;
}

/** “随机暂停”用的三道预测题（停电重启 / 硬盘损坏 / 朋友打开网页） */
function buildPauseQuestions(world: World): PauseQuestion[] {
  const m = activeMachine(world);
  const repo = m.repo;
  const unsaved = unsavedBuffers(m);
  const cs = repo ? changes(repo) : null;
  const saved = cs ? cs.unstaged.map((s) => s.path) : [];
  const head = repo ? headCommit(repo) : null;
  const pushed = !!head && remoteHasCommit(world, head.id);
  const access = world.remote.visibility === 'public' || world.remote.friendAccess;
  const qs: PauseQuestion[] = [];
  if (unsaved.length) qs.push({ kind: 'power', prompt: `停电重启后，「${unsaved[0]}」里未保存的输入还在吗？`, options: ['还在', '不在'], answer: 1, explain: '只在编辑器里的输入重启后会丢；文件里仍是上一次保存的版本。' });
  else if (saved.length) qs.push({ kind: 'power', prompt: `停电重启后，「${saved[0]}」已保存但未提交的修改还在吗？`, options: ['还在', '不在'], answer: 0, explain: '已经写进文件的修改在硬盘上，重启不丢。没提交不等于断电就丢。' });
  else if (head) qs.push({ kind: 'power', prompt: `停电重启后，存档 #${head.seq} 还在吗？`, options: ['还在', '不在'], answer: 0, explain: '存档写在电脑硬盘的存档库里，断电不影响。' });
  else qs.push({ kind: 'power', prompt: '停电重启后，你输入的待办数据还在吗？', options: ['还在', '不在'], answer: 0, explain: '待办存在这台电脑的浏览器里，重启不丢；但换电脑就看不到。' });
  if (head && !world.remote.exists) qs.push({ kind: 'disk', prompt: '硬盘坏了换电脑，能找回你的存档吗？', options: ['能', '不能'], answer: 1, explain: '云端还没有项目，什么都找不回。' });
  else if (head && !pushed) qs.push({ kind: 'disk', prompt: `硬盘坏了换电脑，能从云端找回存档 #${head.seq} 吗？`, options: ['能', '不能'], answer: 1, explain: '它还没上传，只在这台电脑里。' });
  else if (head) qs.push({ kind: 'disk', prompt: `硬盘坏了换电脑，能从云端找回存档 #${head.seq} 吗？`, options: ['能', '不能'], answer: 0, explain: '它已上传，Clone 后会回来。' });
  else qs.push({ kind: 'disk', prompt: '硬盘坏了换电脑，没存档的文件能找回吗？', options: ['能', '不能'], answer: 1, explain: '没有进入存档的文件没有任何副本。' });
  if (!access) qs.push({ kind: 'friend', prompt: '朋友打开 GitHub，能看到这个项目吗？', options: ['能', '不能'], answer: 1, explain: '朋友没有访问权限，即使已上传也只会看到 404。' });
  else if (head && !pushed) qs.push({ kind: 'friend', prompt: `朋友打开 GitHub，能看到存档 #${head.seq} 吗？`, options: ['能', '不能'], answer: 1, explain: '它还没上传，网页上没有。' });
  else if (head) qs.push({ kind: 'friend', prompt: `朋友打开 GitHub，能看到存档 #${head.seq} 吗？`, options: ['能', '不能'], answer: 0, explain: '有一条云端路线包含这个存档，朋友有访问权限。' });
  else qs.push({ kind: 'friend', prompt: '朋友打开 GitHub，能看到你输入的待办吗？', options: ['能', '不能'], answer: 1, explain: '待办只存在你的浏览器里。' });
  return qs;
}

const initialProgress = (): Progress => ({ chapter: 0, step: 0, stepDone: false, line: 0, hints: 0, completed: [], checkpoints: [], paused: [], snapshots: {}, feedback: null, answered: {} });
const initialUi = (): UiState => ({ previewError: null, runKey: 0, toasts: [], flash: null, dialog: null, modal: null, diffFile: null, conflictOpen: false, webTab: 'code', webBranch: null, webPersona: 'player', webIssue: null, webPr: null, newPrOpen: false, githubTab: 'conversation', nextToastId: 1, lastEditAt: 0 });
const emptyWindows = (): Record<WindowId, boolean> => ({ preview: false, chat: false, editor: false, explorer: false, git: false, history: false, github: false, encyclopedia: false, quiz: false, cheatsheet: false });

function restoreUI(st: GameStore, point: WorkspaceSnapshot): UiState {
  return { ...initialUi(), ...point.navigation, runKey: st.ui.runKey + 1, nextToastId: st.ui.nextToastId };
}

function addHistory(st: GameStore) {
  return [snapshot(st), ...st.history].slice(0, 60);
}

export const useGame = create<GameStore>()(
  persist(
    (set, get) => {
      const toast = (text: string, tone: Toast['tone'] = 'info') => {
        const ui = get().ui;
        const id = ui.nextToastId;
        set({ ui: { ...ui, toasts: [...ui.toasts.slice(-3), { id, text, tone }], nextToastId: id + 1 } });
        if (typeof window !== 'undefined') window.setTimeout(() => set({ ui: { ...get().ui, toasts: get().ui.toasts.filter((t) => t.id !== id) } }), 4500);
      };
      const fail = (text: string) => toast(text, 'warn');

      /** 先在独立副本上做课程判定，再一次性发布世界、进度和界面，避免观察到半步状态。 */
      const evaluate = (w: World, event: ActionEvent, changes: Partial<GameStore>) => {
        const st = get();
        const flash = flashFor(event);
        const patch: Partial<GameStore> = { ...changes, world: w };
        if (flash) patch.ui = { ...(patch.ui ?? st.ui), flash };
        if (st.mode === 'sandbox' && st.scenario) {
          const def = SCENARIOS[st.scenario.id];
          if (def && !st.scenario.done && def.done(w, event)) {
            patch.scenario = { ...st.scenario, done: true };
          }
          set(patch);
          return;
        }
        if (st.mode !== 'story') {
          set(patch);
          return;
        }
        const cur = currentStep(st);
        if (!cur) {
          set(patch);
          return;
        }
        const { ch, step } = cur;
        const prog = st.progress;
        logSkill(w, event);
        // 先让追踪器记录（例如“先 A 再 B”），再判断完成条件
        if (ch.freeFlow) for (const s of ch.steps) s.track?.(w, event);
        else step.track?.(w, event);
        let feedback = prog.feedback;
        let newConcepts: string[] = [];
        if (ch.freeFlow) {
          const done = new Set(prog.checkpoints);
          for (const s of ch.steps) {
            if (!done.has(s.id) && s.done(w, event)) {
              done.add(s.id);
              if (s.concepts) newConcepts.push(...s.concepts);
              feedback = { kind: 'success', text: `✓ ${s.title}`, step: s.id };
            }
          }
          patch.progress = { ...prog, checkpoints: [...done], feedback };
          const count = done.size;
          const trigger = (ch.pauseAt ?? []).findIndex((n) => prog.checkpoints.length < n && n <= count);
          if (trigger >= 0 && !prog.paused.includes(trigger)) {
            patch.pause = { index: trigger, questions: buildPauseQuestions(w), drillKind: null };
            patch.progress = { ...patch.progress, paused: [...prog.paused, trigger] };
            patch.ui = { ...(patch.ui ?? get().ui), modal: 'pause' };
          }
          if (count >= ch.steps.length && prog.checkpoints.length < ch.steps.length) {
            if (!prog.completed.includes(ch.id)) patch.progress = { ...patch.progress, completed: [...prog.completed, ch.id] };
            patch.ui = { ...(patch.ui ?? get().ui), modal: 'report' };
          }
        } else if (!prog.stepDone) {
          if (step.done(w, event)) {
            patch.progress = { ...prog, stepDone: true, feedback: { kind: 'success', text: step.success ?? '做得好！', step: step.id } };
            if (step.concepts) newConcepts = step.concepts;
            say(w, 'guide', step.success ?? '做得好！');
          } else {
            const wrong = step.wrong?.find((x) => x.when(w, event));
            if (wrong) {
              feedback = { kind: 'wrong', text: wrong.text, step: step.id };
              patch.progress = { ...prog, feedback };
              say(w, 'guide', wrong.text);
            }
          }
        }
        const fresh = newConcepts.filter((c) => !st.concepts.includes(c));
        if (fresh.length) {
          patch.concepts = [...st.concepts, ...fresh];
          const ui = patch.ui ?? get().ui;
          const names = fresh.map((c) => GLOSSARY_MAP[c]?.en ?? c).join('、');
          patch.ui = { ...ui, toasts: [...ui.toasts, { id: ui.nextToastId, text: `图鉴解锁：${names}`, tone: 'info' }], nextToastId: ui.nextToastId + 1 };
        }
        set(patch);
      };

      /** 统一的世界变更入口：克隆 → 修改 → 记录历史 → 事件 → 课程判定 */
      const apply = (fn: (w: World) => ActionEvent | void | false, eventArg?: ActionEvent, opts?: { noTick?: boolean; noHistory?: boolean }) => {
        const st = get();
        const inDrill = !!st.drill;
        const current = inDrill ? st.drill!.world : st.world;
        const w: World = structuredClone(current);
        if (!opts?.noTick) w.clock += 1;
        // 回调只返回业务事件。所有课程判定必须在演练分流后执行。
        const outcome = fn(w);
        if (outcome === false) return;
        const event = outcome || eventArg;
        const uiPatch: Partial<UiState> = {};
        if (w.at !== current.at || event?.type === 'run' || event?.type === 'teachingReset' || (event?.type === 'clone' && event.ok)) {
          uiPatch.runKey = st.ui.runKey + 1;
          uiPatch.previewError = null;
        }
        if (inDrill) {
          set({ drill: { ...st.drill!, world: w }, ui: { ...get().ui, ...uiPatch } });
          return;
        }
        // 仅合并同一文件上的连续输入。保存后立刻打字也要能撤销回保存的时刻。
        const mergeEdits = event?.type === 'edit' && activeMachine(current).editor.open === event.file && Date.now() - st.ui.lastEditAt < 1500;
        uiPatch.lastEditAt = event?.type === 'edit' ? Date.now() : 0;
        // fn 可能已经弹出提示，合并最新的 UI。
        const patch: Partial<GameStore> = { ui: { ...get().ui, ...uiPatch } };
        if (!opts?.noHistory && !mergeEdits) patch.history = addHistory(st);
        if (event) evaluate(w, event, patch);
        else set({ ...patch, world: w });
      };

      /** 只在有项目的机器上操作 */
      const withRepo = (fn: (w: World, m: Machine, repo: NonNullable<Machine['repo']>) => ActionEvent | void, onMissing = '这台电脑上还没有项目') => (w: World) => {
        const m = activeMachine(w);
        if (!m.repo) {
          fail(onMissing);
          return false as const;
        }
        return fn(w, m, m.repo);
      };

      const mergeOutcome = (w: World, m: Machine, o: MergeOutcome & { fetched?: string[] }, source: 'merge' | 'pull') => {
        if (o.kind === 'error') {
          fail(o.error);
          return { result: 'error' as const, error: o.error };
        }
        m.repo = o.repo;
        if (o.kind === 'uptodate') toast(source === 'pull' ? '已是最新：云端没有新内容' : '对方路线已经包含在当前路线里', 'info');
        if (o.kind === 'ff') toast(source === 'pull' ? `快进：当前路线前进到 #${o.commit.seq}「${o.commit.message}」` : `快进合并：标记前进到 #${o.commit.seq}`, 'ok');
        if (o.kind === 'merge') toast(`合并完成：新增汇合节点 #${o.commit.seq}`, 'ok');
        if (o.kind === 'conflict') toast(`有 ${o.conflicts.length} 个文件需要你决定用哪个版本`, 'warn');
        return { result: o.kind };
      };

      const syncEditorBuffers = (m: Machine) => {
        // 要与操作前的磁盘比较。切分支或 AI 改写后，原来干净的编辑器也会与新磁盘不同。
        const before = activeMachine(activeWorld(get()));
        const dirty = new Set(before.id === m.id ? unsavedBuffers(before) : []);
        for (const f of Object.keys(m.editor.buffers)) {
          if (dirty.has(f)) continue;
          if (m.repo?.worktree[f] !== undefined) m.editor.buffers[f] = m.repo.worktree[f];
          else delete m.editor.buffers[f];
        }
      };

      const openWindowsFor = (step: StepDef | undefined) => {
        const st = get();
        const wins = { ...st.windows };
        for (const id of step?.open ?? []) if (st.unlockedWindows.includes(id)) wins[id] = true;
        const focus = step?.open?.find((id) => st.unlockedWindows.includes(id));
        set({ windows: wins, focused: (focus ?? st.focused) as WindowId });
      };

      const applyStepSetup = (ch: ChapterDef, idx: number) => {
        const st = get();
        const step = ch.steps[idx];
        const w = structuredClone(st.world);
        w.clock += 1;
        if (step.setup) step.setup(w);
        step.track?.(w, { type: 'continue' });
        if (step.dialogue.length) say(w, step.dialogue[0].who, step.dialogue[0].text);
        const firstOpen = step.open?.includes('github');
        const defaultTab: UiState['webTab'] = ch.id === 'ch08' ? 'issues' : ch.id === 'ch09' || ch.id === 'ch11' ? (idx >= 2 ? 'pulls' : 'code') : ch.id === 'grad' ? 'issues' : 'code';
        set({ world: w, ui: { ...get().ui, webIssue: null, webPr: null, webTab: firstOpen ? defaultTab : get().ui.webTab, webBranch: null } });
        set({ progress: { ...get().progress, line: step.dialogue.length ? 1 : 0 } });
        openWindowsFor(step);
        // 步骤自动打开的窗口也算“已打开”（避免玩家为了完成“打开历史窗口”去点任务栏反而把它关掉）
        for (const id of step.open ?? []) {
          if (get().unlockedWindows.includes(id)) apply(() => {}, { type: 'openWindow', window: id }, { noTick: true, noHistory: true });
        }
        // 停电侧栏若已经打开：把当前展开的段落记为“看过”，避免依赖侧栏的步骤卡住
        const sb = get().sidebar;
        if (sb.open) {
          const expanded = Object.keys(sb.expanded).filter((k) => sb.expanded[k]);
          for (const s of expanded.length ? expanded : ['power']) apply(() => {}, { type: 'blackout', section: s }, { noTick: true, noHistory: true });
        }
      };

      const enterChapter = (i: number) => {
        const ch = CHAPTERS[i];
        if (!ch) return;
        const st = get();
        const w = ch.buildWorld();
        const windows = emptyWindows();
        windows.preview = true;
        windows.chat = true;
        const progress: Progress = { ...initialProgress(), chapter: i, completed: st.progress.completed };
        set({
          mode: 'story',
          storySession: null, storyHistory: [],
          world: w,
          history: [],
          progress,
          unlockedWindows: unlockedUpTo(i),
          windows,
          focused: 'preview',
          drill: null,
          scenario: null,
          pause: null,
          ui: { ...initialUi(), runKey: st.ui.runKey + 1, nextToastId: st.ui.nextToastId },
          sidebar: { ...st.sidebar, open: st.settings.sidebarPinned, tab: 'predict' },
          settings: { ...st.settings, uiMode: ch.uiMode ?? (i === 0 ? 'novice' : st.settings.uiMode) },
        });
        applyStepSetup(ch, 0);
      };

      const finishChapter = (ch: ChapterDef) => {
        const st = get();
        if (!st.progress.completed.includes(ch.id)) set({ progress: { ...st.progress, completed: [...st.progress.completed, ch.id] } });
        set({ ui: { ...get().ui, modal: 'complete' } });
      };

      const continueEvent = { type: 'continue' as const };

      return {
        settings: { uiMode: 'novice', reduceMotion: false, sidebarPinned: false },
        mode: 'story',
        world: { clock: 0, seq: 0, at: 'home', machines: { home: newMachine('home', '我的电脑'), other: null }, remote: { owner: 'player', name: 'todo-studio', exists: false, branches: {}, commits: {}, defaultBranch: MAIN, visibility: 'private', friendAccess: true, issues: [], pullRequests: [], nextIssue: 1, nextPr: 1 }, friend: { name: '朋友', repo: null }, tests: [], chat: [], nextChatId: 1, aiOffers: [], log: [], flags: {} },
        history: [],
        storySession: null, storyHistory: [],
        progress: initialProgress(),
        windows: { ...emptyWindows(), preview: true, chat: true },
        focused: 'preview',
        unlockedWindows: [...BASE_WINDOWS],
        concepts: [],
        sidebar: { open: false, tab: 'predict', expanded: { power: true } },
        drill: null,
        scenario: null,
        pause: null,
        quiz: { answered: 0, correct: 0, recent: [] },
        ui: initialUi(),

        boot: () => {
          const st = get();
          if (!CHAPTERS[st.progress.chapter] || !st.world || st.world.machines?.home?.repo === null) enterChapter(0);
          else if (st.pause) set({ ui: { ...st.ui, modal: 'pause' } });
        },
        enterChapter,
        restartChapter: () => {
          const chapter = get().progress.chapter;
          get().confirm({
            title: '重新开始本章？',
            body: '这会清除本章内的修改和当前步骤，已完成章节与图鉴会保留。',
            confirmLabel: '确认重开', danger: true,
            onConfirm: () => {
              enterChapter(chapter);
              toast('已回到本章起点（教学用：重开本章）', 'info');
            },
          });
        },
        nextChapter: () => {
          const st = get();
          set({ ui: { ...st.ui, modal: null } });
          const next = st.progress.chapter + 1;
          if (CHAPTERS[next]) enterChapter(next);
          else enterChapter(0);
        },
        continueStory: () => {
          const st = get();
          if (st.mode !== 'story') return;
          if (st.drill) return fail('先回到演练前，再继续剧情。');
          const cur = currentStep(st);
          if (!cur) return;
          const { ch, step } = cur;
          const prog = st.progress;
          if (prog.line < step.dialogue.length) {
            const line = step.dialogue[prog.line];
            apply((w) => say(w, line.who, line.text), continueEvent, { noTick: true, noHistory: true });
            set({ progress: { ...get().progress, line: prog.line + 1 } });
            return;
          }
          if (ch.freeFlow || !prog.stepDone) return;
          const nextIdx = prog.step + 1;
          if (nextIdx >= ch.steps.length) {
            finishChapter(ch);
            return;
          }
          set({ history: addHistory(st), progress: { ...prog, step: nextIdx, stepDone: false, line: 0, hints: 0, feedback: null } });
          applyStepSetup(ch, nextIdx);
        },
        revealHint: () => get().mode === 'story' && !get().drill && set({ progress: { ...get().progress, hints: Math.min(3, get().progress.hints + 1) } }),
        answer: (qid, choice) => {
          if (get().mode !== 'story') return;
          if (get().drill) return fail('先回到演练前，再回答剧情问题。');
          const cur = currentStep(get());
          if (!cur || !cur.step.question || cur.step.question.id !== qid) return;
          const q = cur.step.question;
          const correct = choice === q.answer;
          const accepted = correct || !!q.allowAny;
          apply((w) => {
            if (accepted) w.flags[`answered:${qid}`] = true;
            say(w, 'guide', q.explain);
          }, { type: 'answer', qid, choice, correct: accepted }, { noHistory: true });
          set({ progress: { ...get().progress, feedback: accepted ? get().progress.feedback : { kind: 'wrong', text: `「${q.options[choice]}」—— ${q.wrongExplain ?? q.explain}` } } });
        },
        rewind: () => {
          const st = get();
          if (!st.history.length || st.drill) return;
          const { navigation, ...prev } = st.history[0];
          const ui = restoreUI(st, { ...prev, navigation });
          set({ ...prev, history: st.history.slice(1), ui: { ...ui, modal: prev.pause ? 'pause' : null } });
          toast('已回到上一步（教学用时间回溯：真实 Git 没有这个按钮）', 'info');
        },
        closeModal: () => set({ ui: { ...get().ui, modal: null } }),
        openModal: (name) => set({ ui: { ...get().ui, modal: name } }),

        openWindow: (id) => {
          const st = get();
          if (!st.unlockedWindows.includes(id) && st.mode !== 'sandbox' && id !== 'cheatsheet') {
            toast('这个窗口还没解锁：跟着剧情往下走', 'info');
            return;
          }
          set({ windows: { ...st.windows, [id]: true }, focused: id });
          apply(() => {}, { type: 'openWindow', window: id }, { noTick: true, noHistory: true });
        },
        closeWindow: (id) => {
          const st = get();
          const open = Object.entries(st.windows).filter(([k, v]) => v && k !== id).map(([k]) => k as WindowId);
          set({ windows: { ...st.windows, [id]: false }, focused: st.focused === id ? (open[0] ?? 'preview') : st.focused });
        },
        toggleWindow: (id) => {
          const st = get();
          if (st.windows[id] && st.focused === id) get().closeWindow(id);
          else get().openWindow(id);
        },
        toggleSidebar: (open?, section?) => {
          const st = get();
          const nextOpen = open ?? !st.sidebar.open;
          const expanded = section ? { ...st.sidebar.expanded, [section]: true } : st.sidebar.expanded;
          set({ sidebar: { ...st.sidebar, open: nextOpen, tab: st.drill ? 'drill' : st.sidebar.tab, expanded } });
          if (nextOpen) {
            const sections = section ? [section] : Object.keys(expanded).filter((k) => expanded[k]);
            for (const s of sections.length ? sections : ['power']) apply(() => {}, { type: 'blackout', section: s }, { noTick: true, noHistory: true });
          }
        },
        setSidebarTab: (tab) => set({ sidebar: { ...get().sidebar, tab, open: true } }),
        toggleExpanded: (key) => {
          const st = get();
          const next = !st.sidebar.expanded[key];
          set({ sidebar: { ...st.sidebar, expanded: { ...st.sidebar.expanded, [key]: next } } });
          if (next) apply(() => {}, { type: 'blackout', section: key }, { noTick: true, noHistory: true });
        },

        openFile: (file) => {
          const st = get();
          set({ windows: { ...st.windows, editor: true }, focused: 'editor' });
          apply((w) => {
            const m = activeMachine(w);
            m.editor.open = file;
            if (m.editor.buffers[file] === undefined) {
              const disk = m.repo?.worktree[file];
              m.editor.buffers[file] = disk ?? '';
            }
          }, { type: 'openFile', file }, { noTick: true, noHistory: true });
        },
        editBuffer: (file, content) => {
          apply((w) => {
            const m = activeMachine(w);
            m.editor.open = file;
            m.editor.buffers[file] = content;
          }, { type: 'edit', file }, { noTick: true });
        },
        saveFile: (file) => {
          const st = get();
          const world = st.drill ? st.drill!.world : st.world;
          const m0 = activeMachine(world);
          const f = file ?? m0.editor.open;
          if (!f || m0.editor.buffers[f] === undefined) return;
          apply((w) => {
            const m = activeMachine(w);
            const repo = m.repo ?? (m.repo = initRepo());
            repo.worktree = { ...repo.worktree, [f]: m.editor.buffers[f] };
          }, { type: 'save', file: f });
          toast(`已保存 ${f}（写进电脑里的文件）`, 'ok');
        },
        closeFile: (file) => {
          const st = get();
          const m0 = activeMachine(st.drill ? st.drill!.world : st.world);
          const doClose = () =>
            apply((w) => {
              const m = activeMachine(w);
              delete m.editor.buffers[file];
              if (m.editor.open === file) m.editor.open = Object.keys(m.editor.buffers)[0] ?? null;
            }, { type: 'openFile', file }, { noTick: true, noHistory: true });
          if (unsavedBuffers(m0).includes(file)) {
            get().confirm({ title: `关闭 ${file}？`, body: '这个文件有未保存的输入。关闭会丢失它们。', impact: [`${file} 里未保存的输入`], confirmLabel: '关闭并丢弃输入', danger: true, onConfirm: doClose });
          } else doClose();
        },
        run: () => {
          const m = activeMachine(activeWorld(get()));
          if (!m.repo) return fail('这台电脑还没有项目。先在存档管理器里取得项目，再运行。');
          const hash = hashFiles(versionFiles(m.repo));
          const { 'index.html': html, 'app.js': js, 'style.css': css } = m.repo.worktree;
          apply((w) => {
            // 仅保留可运行文件，避免把 .env 等本地配置复制到预览快照。
            activeMachine(w).lastRun = { hash, files: { 'index.html': html, 'app.js': js, 'style.css': css }, actions: {} };
          }, { type: 'run', hash });
          const unsaved = unsavedBuffers(m);
          if (unsaved.length) toast(`运行的是磁盘上的文件；${unsaved.join('、')} 有未保存的输入`, 'warn');
        },
        onPreviewMessage: (msg, runKey) => {
          const st = get();
          const source = activeMachine(activeWorld(st));
          if ((runKey !== undefined && runKey !== st.ui.runKey) || !source.repo || !source.lastRun) return;
          if (msg.type === 'storage') {
            apply((w) => {
              const m = activeMachine(w);
              try {
                m.todos = msg.value ? (JSON.parse(msg.value) as Machine['todos']) : [];
              } catch {
                m.todos = [];
              }
            }, undefined, { noTick: true, noHistory: true });
            return;
          }
          if (msg.type === 'error') {
            set({ ui: { ...get().ui, previewError: msg.message ?? '应用出错' } });
            return;
          }
          if (msg.type === 'action' && msg.action) {
            const action = msg.action;
            const errored = msg.ok === false;
            const changed = !!msg.changed;
            if (action === 'theme' || action === 'clearRequest') {
              // 不改变待办数据的操作：只记录事件，不计入验收
              apply(() => {}, { type: 'preview', action, ok: !errored }, { noTick: true, noHistory: true });
              if (msg.error) set({ ui: { ...get().ui, previewError: `${ACTION_NAMES[action] ?? action}操作失败：${msg.error}` } });
              return;
            }
            // 与真实测试一致：只有“真的做了这件事”才计入验收。
            // 没报错也没改变数据（输入框为空就点添加、没有已完成任务就点清除）不算失败，也不算通过。
            const ok = !errored && (action === 'cancelClear' ? !changed : changed);
            if (!errored && !changed && action !== 'cancelClear') {
              toast(`${ACTION_NAMES[action] ?? action}：没有发生变化（例如输入框是空的，或没有已完成的任务）`, 'info');
              return;
            }
            let testResult: 'pass' | 'fail' | null = null;
            apply((w) => {
              const m = activeMachine(w);
              if (!m.lastRun) return;
              m.lastRun.actions[action] = { ok, error: msg.error };
              const required = String(w.flags.requiredActions ?? 'add,complete,delete').split(',');
              const acts = m.lastRun.actions;
              const hadFail = Object.values(acts).some((a) => !a.ok);
              const pass = required.every((a) => acts[a]?.ok);
              const h = m.lastRun.hash;
              if (pass && !hadFail) {
                if (!w.tests.some((t) => t.hash === h && t.result === 'pass')) {
                  w.tests.push({ hash: h, result: 'pass', detail: '验收通过', at: w.clock });
                  say(w, 'ai', '验收通过 ✓ 这个版本可以放心存档。');
                }
                testResult = 'pass';
              } else if (!ok) {
                w.tests.push({ hash: h, result: 'fail', detail: `${ACTION_NAMES[action] ?? action}操作报错：${msg.error ?? '没有改变数据'}`, at: w.clock });
                testResult = 'fail';
              }
            }, { type: 'preview', action, ok });
            if (testResult) apply(() => {}, { type: 'test', result: testResult }, { noTick: true, noHistory: true });
            if (!ok) set({ ui: { ...get().ui, previewError: `${ACTION_NAMES[action] ?? action}操作失败：${msg.error ?? '没有改变数据'}` } });
          }
        },

        stage: (files) => apply(withRepo((_w, m, repo) => { m.repo = stageFiles(repo, files); }), { type: 'stage', files }),
        unstage: (files) => apply(withRepo((_w, m, repo) => { m.repo = unstageFiles(repo, files); }), { type: 'unstage', files }),
        discard: (files) =>
          apply(
            withRepo((_w, m, repo) => {
              // 与 GitHub Desktop 的 "Discard changes" 一致：取消暂存 + 恢复工作台；新文件直接删除
              m.repo = discardChanges(repo, files);
              for (const f of files) if (m.editor.buffers[f] !== undefined) delete m.editor.buffers[f];
            }),
            { type: 'discard', files },
          ),
        deleteFiles: (files) =>
          apply(withRepo((_w, m, repo) => { m.repo = deleteFiles(repo, files); for (const f of files) delete m.editor.buffers[f]; }), { type: 'delete', files }),
        untrack: (files) => apply(withRepo((_w, m, repo) => { m.repo = untrackFiles(repo, files); }), { type: 'untrack', files }),
        commit: (message) => {
          apply(
            withRepo((w, m, repo) => {
              if (!repo.initialized) return fail('这个文件夹还没有建立档案室');
              if (repo.inProgress) return fail('先完成正在进行的合并');
              const staged = changes(repo).staged.map((s) => s.path);
              const r = commitIndex(repo, message, 'player', meta(w));
              if (!r.ok) return fail(r.error);
              m.repo = r.value.repo;
              toast(`存档 #${r.value.commit.seq}「${r.value.commit.message}」已创建，只在这台电脑里`, 'ok');
              return { type: 'commit', id: r.value.commit.id, message, files: staged, author: 'player' };
            }),
          );
        },
        init: () =>
          apply(
            withRepo((_w, m, repo) => {
              repo.initialized = true;
              m.repo = { ...repo, initialized: true };
              say(_w, 'ai', '档案室建好了！现在可以创建第一个存档了。');
              toast('已建立项目档案室（Repository）', 'ok');
            }, '这个文件夹里还没有文件'),
            { type: 'init' },
          ),
        createBranch: (name) => {
          const v = validBranchName(name);
          if (v) return fail(v);
          apply(
            withRepo((w, m, repo) => {
              const r = createBranch(repo, name);
              if (!r.ok) return fail(r.error);
              m.repo = r.value;
              toast(`已从 #${headCommit(r.value)?.seq} 创建路线 ${name} 并切换过去`, 'ok');
              return { type: 'branch', name };
            }),
          );
        },
        switchBranch: (name) =>
          apply(
            withRepo((w, m, repo) => {
              const from = repo.HEAD;
              const r = switchBranch(repo, name);
              if (!r.ok) {
                fail(r.error);
                return { type: 'switch', from, to: name, ok: false };
              }
              m.repo = r.value;
              syncEditorBuffers(m);
              toast(`已切换到 ${name}`, 'ok');
              return { type: 'switch', from, to: name, ok: true };
            }),
          ),
        merge: (branch) =>
          apply(
            withRepo((w, m, repo) => {
              const o = mergeBranch(repo, branch, 'player', meta(w));
              const res = mergeOutcome(w, m, o, 'merge');
              syncEditorBuffers(m);
              return { type: 'merge', branch, result: res.result, error: 'error' in res ? res.error : undefined };
            }),
          ),
        resolveConflict: (path, content, choice) =>
          apply(withRepo((_w, m, repo) => { m.repo = resolveConflict(repo, path, content); if (m.editor.buffers[path] !== undefined) m.editor.buffers[path] = content; }), { type: 'conflictResolve', path, choice }),
        continueMerge: () =>
          apply(
            withRepo((w, m, repo) => {
              const kind = repo.inProgress?.kind ?? 'merge';
              const r = continueMerge(repo, undefined, 'player', meta(w));
              if (!r.ok) return fail(r.error);
              m.repo = r.value.repo;
              syncEditorBuffers(m);
              toast(r.value.commit ? `合并完成：汇合节点 #${r.value.commit.seq}` : 'Rebase 完成', 'ok');
              return { type: 'mergeDone', kind };
            }),
          ),
        abortMerge: () =>
          apply(
            withRepo((w, m, repo) => {
              m.repo = abortInProgress(repo);
              syncEditorBuffers(m);
              toast('已放弃合并，回到合并前', 'info');
              return { type: 'abort' };
            }),
          ),
        rebase: (onto) =>
          apply(
            withRepo((w, m, repo) => {
              const r = rebaseBranch(repo, onto, meta(w));
              if (r.kind === 'error') {
                fail(r.error);
                return { type: 'rebase', onto, result: 'error' };
              }
              m.repo = r.repo;
              syncEditorBuffers(m);
              if (r.kind === 'conflict') toast('Rebase 遇到冲突，请先解决', 'warn');
              else toast(r.kind === 'ok' ? `Rebase 完成：${r.commits.length} 个提交换了新起点` : r.kind === 'moved' ? '当前路线已前进到目标路线' : '已经是最新', 'ok');
              return { type: 'rebase', onto, result: r.kind };
            }),
          ),
        revert: (id) =>
          apply(
            withRepo((w, m, repo) => {
              const r = revertCommit(repo, id, 'player', meta(w));
              if (!r.ok) return fail(r.error);
              m.repo = r.value.repo;
              syncEditorBuffers(m);
              toast(`已创建抵消存档 #${r.value.commit.seq}，旧记录仍在`, 'ok');
              return { type: 'revert', id };
            }),
          ),
        stash: (includeUntracked) =>
          apply(
            withRepo((_w, m, repo) => {
              const r = stashPush(repo, `WIP on ${repo.HEAD}`, includeUntracked, _w.clock);
              if (!r.ok) return fail(r.error);
              m.repo = r.value.repo;
              syncEditorBuffers(m);
              toast(`已临时收起（${r.value.entry.message}）${includeUntracked ? '，包含未跟踪文件' : '，未跟踪文件没收进去'}`, 'ok');
              return { type: 'stash', includesUntracked: includeUntracked };
            }),
          ),
        stashPop: (id) =>
          apply(
            withRepo((_w, m, repo) => {
              const r = stashPop(repo, id);
              if (!r.ok) {
                fail(r.error);
                return { type: 'stashPop', ok: false };
              }
              m.repo = r.value;
              syncEditorBuffers(m);
              toast('已取回临时收起的修改', 'ok');
              return { type: 'stashPop', ok: true };
            }),
          ),
        fetch: () =>
          apply(
            withRepo((w, m, repo) => {
              if (!w.remote.exists) return fail('云端还没有这个项目');
              const f = fetchFromRemote(repo, w.remote);
              m.repo = f.repo;
              m.lastFetch = w.clock;
              toast(f.updated.length ? `已检查云端：${f.updated.join('、')} 有新记录。工作台没变。` : '已检查云端：没有新记录', 'info');
              return { type: 'fetch', updated: f.updated };
            }),
          ),
        pull: () =>
          apply(
            withRepo((w, m, repo) => {
              const o = pullFromRemote(repo, w.remote, 'player', meta(w));
              const res = mergeOutcome(w, m, o, 'pull');
              if (o.kind !== 'error') m.lastFetch = w.clock;
              syncEditorBuffers(m);
              return { type: 'pull', result: res.result, error: 'error' in res ? res.error : undefined };
            }),
          ),
        push: (branch) =>
          apply(
            withRepo((w, m, repo) => {
              const b = branch ?? repo.HEAD;
              if (!w.remote.exists) {
                get().confirm({ title: '云端还没有项目', body: `要先发布到 GitHub，才能上传「${b}」。`, confirmLabel: '发布到 GitHub', onConfirm: () => get().publish() });
                return;
              }
              const r = pushToRemote(repo, w.remote, b);
              if (!r.ok) {
                const reason = r.reason === 'non-ff' ? '推送被拒绝：云端有你没有的新记录。先 Pull origin 取回整合，再 Push。' : r.reason === 'no-branch' ? '本地没有这条路线' : '先完成正在进行的合并';
                fail(reason);
                return { type: 'push', branch: b, ok: false, reason: r.reason };
              }
              m.repo = r.repo;
              w.remote = r.remote;
              m.lastFetch = w.clock;
              toast(`已上传 ${b} 的副本到云端。电脑里的原件仍在。`, 'ok');
              return { type: 'push', branch: b, ok: true };
            }),
          ),
        publish: () =>
          apply(
            withRepo((w, m, repo) => {
              if (!headId(repo)) return fail('还没有任何存档：先创建一次存档再发布');
              const r = publishToRemote(repo, w.remote, repo.HEAD);
              m.repo = r.repo;
              w.remote = r.remote;
              m.lastFetch = w.clock;
              toast(`已发布到 GitHub：${w.remote.owner}/${w.remote.name}（${repo.HEAD}）`, 'ok');
              return { type: 'publish' };
            }),
          ),
        cloneRemoteRepo: () =>
          apply((w) => {
            const m = activeMachine(w);
            if (!w.remote.exists) {
              fail('云端没有项目：先在旧电脑上发布（Publish）');
              return { type: 'clone', ok: false };
            }
            m.repo = cloneRemote(w.remote);
            m.lastFetch = w.clock;
            m.copies = [];
            m.lastRun = null;
            toast('已取得项目（Clone）：文件和历史都回来了', 'ok');
            return { type: 'clone', ok: true };
          }),
        restoreCommit: (id) =>
          apply(
            withRepo((_w, m, repo) => {
              m.repo = checkoutCommitFiles(repo, id);
              syncEditorBuffers(m);
              toast(`已把工作台恢复到存档 #${repo.commits[id]?.seq}`, 'ok');
              return { type: 'restoreCommit', id };
            }),
          ),

        switchMachine: (to) =>
          apply((w) => {
            if (to === 'other' && !w.machines.other) w.machines.other = newMachine('other', '新电脑');
            w.at = to;
            return { type: 'switchMachine', to };
          }),
        copyFolder: () =>
          apply((w) => {
            const m = activeMachine(w);
            const names = ['项目_新版2', '项目_最终版', '项目_真的最终版', '项目_最终版_这次是真的'];
            m.copies.push(names[Math.min(m.copies.length, names.length - 1)]);
            return { type: 'copyFolder' };
          }),
        teachingReset: () =>
          apply((w) => {
            const m = activeMachine(w);
            const saved = w.flags.chapterFiles;
            if (typeof saved !== 'string') return fail('这一章没有可恢复的起点');
            const files = JSON.parse(saved) as FileMap;
            if (m.repo) m.repo = { ...m.repo, worktree: { ...files }, index: {} };
            m.copies = [];
            m.editor = { open: null, buffers: {} };
            m.todos = [];
            m.lastRun = null;
            toast('教学重置完成：文件回到本章开始的状态（仅本游戏）', 'ok');
            return { type: 'teachingReset' };
          }),
        aiRequest: (promptId) => {
          const def = AI_PROMPTS[promptId];
          if (!def) return;
          const st = get();
          const world0 = st.drill ? st.drill!.world : st.world;
          const refused = def.requires?.(world0) ?? null;
          apply((w) => {
            say(w, 'player', def.label);
            if (refused) return say(w, 'ai', refused);
            def.run(w);
            syncEditorBuffers(activeMachine(w));
          }, refused ? undefined : { type: 'aiRequest', prompt: promptId });
          toast(refused ?? 'AI 已修改文件（已保存到磁盘）', refused ? 'warn' : 'ok');
        },
        chat: (text) => {
          const t = text.trim();
          if (!t) return;
          const offers = (get().drill ? get().drill!.world : get().world).aiOffers;
          const hit = offers.map((id) => AI_PROMPTS[id]).find((p) => p && (p.label.includes(t) || t.split(/\s+/).some((k) => k.length >= 2 && p.label.includes(k))));
          if (hit) return get().aiRequest(hit.id);
          apply((w) => {
            say(w, 'player', t);
            say(w, 'ai', '这个我还不确定怎么做。你可以点下面的建议按钮，或者把需求写得更具体一点。');
          }, { type: 'chat', text: t });
        },

        createIssue: (input) =>
          apply((w) => {
            if (!w.remote.exists) return fail('云端还没有项目，不能建委托单');
            const id = w.remote.nextIssue;
            w.remote.issues.push({ id, title: input.title.trim() || '（无标题）', body: input.body, acceptance: input.acceptance, labels: [], assignee: null, state: 'open', comments: [], kind: input.kind });
            w.remote.nextIssue = id + 1;
            say(w, 'friend', `收到 Issue #${id}！写清楚完成条件我就能验收。`);
            toast(`Issue #${id} 已创建`, 'ok');
            return { type: 'issue', action: 'create', ok: true };
          }),
        updateIssue: (id, input) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue) return;
            issue.title = input.title.trim() || issue.title;
            issue.body = input.body;
            issue.acceptance = input.acceptance;
            toast('委托单已更新', 'ok');
            return { type: 'issue', action: 'edit', ok: true };
          }),
        viewIssue: (id) => {
          const st = get();
          set({ ui: { ...st.ui, webIssue: id, webTab: 'issues', webPr: null }, windows: { ...st.windows, github: true }, focused: 'github' });
          apply(() => {}, { type: 'issue', action: 'view', ok: true }, { noTick: true, noHistory: true });
        },
        issueKind: (id, kind) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue) return;
            issue.kind = kind;
            return { type: 'issue', action: 'kind', ok: true };
          }),
        issueLabel: (id, label) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue || issue.labels.includes(label)) return;
            issue.labels.push(label);
            return { type: 'issue', action: 'label', ok: true };
          }),
        issueAssign: (id, who) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue) return;
            issue.assignee = who;
            return { type: 'issue', action: 'assign', ok: true };
          }),
        issueComment: (id, text) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue || !text.trim()) return;
            issue.comments.push({ author: 'player', text: text.trim(), time: w.clock });
            return { type: 'issue', action: 'comment', ok: true };
          }),
        issueClose: (id) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue) return;
            issue.state = 'closed';
            return { type: 'issue', action: 'close', ok: true };
          }),
        issueReopen: (id) =>
          apply((w) => {
            const issue = w.remote.issues.find((i) => i.id === id);
            if (!issue) return;
            issue.state = 'open';
            return { type: 'issue', action: 'reopen', ok: true };
          }),
        createPr: (input) =>
          apply((w) => {
            if (!w.remote.exists) return fail('云端还没有项目');
            const headCommitId = w.remote.branches[input.head];
            const baseCommitId = w.remote.branches[input.base];
            if (!headCommitId || !baseCommitId) return fail('云端找不到这两条路线：先 Push 你的路线');
            const id = w.remote.nextPr;
            // 与 GitHub 一致：说明里的 "Closes #N" 会关联委托单，合并后自动关闭
            const closes = input.body.match(/\bcloses?\s+#(\d+)/i);
            const linked = closes ? Number(closes[1]) : input.linkedIssue;
            w.remote.pullRequests.push({ id, title: input.title.trim() || `Merge ${input.head} into ${input.base}`, body: input.body, head: input.head, base: input.base, state: 'open', reviews: [], author: 'player', linkedIssue: linked, headAtCreate: headCommitId });
            w.remote.nextPr = id + 1;
            const reversed = input.base !== MAIN;
            say(w, 'friend', reversed ? `PR #${id}：方向好像反了？base 应该是 main，compare 才是你的路线。` : `PR #${id} 收到，我来审查。`);
            toast(reversed ? 'PR 已创建，但方向反了：base 应该是 main' : `PR #${id} 已创建`, reversed ? 'warn' : 'ok');
            return { type: 'pr', action: 'create', ok: !reversed };
          }),
        requestReview: (prId, verdict) => {
          const st = get();
          const world = st.drill ? st.drill!.world : st.world;
          const pr = world.remote.pullRequests.find((p) => p.id === prId);
          if (!pr) return;
          const headCommitId = world.remote.branches[pr.head];
          const files = headCommitId ? (world.remote.commits[headCommitId]?.files ?? {}) : {};
          const filterBuggy = (files['app.js'] ?? '').includes('不重新渲染整个列表');
          const clearNoUndo = (files['index.html'] ?? '').includes('clear-done-btn') && !(files['app.js'] ?? '').includes("'confirm-yes'");
          // 没有指定结论时由朋友按内容判定；审查者视角下点 Approve / Request changes 则尊重他的选择
          const approved = verdict ? verdict === 'approve' : !filterBuggy && !clearNoUndo;
          const text = approved
            ? '看过 Files changed，这次没问题。批准！'
            : filterBuggy
              ? 'Files changed 里发现：勾选完成后，在「未完成」视图里那条任务还留着。请修一下。'
              : clearNoUndo
                ? 'Files changed 里发现：清除后没有办法取消，手滑就完了。要求修改。'
                : '审查者要求修改：请在对话里说明想改哪里。';
          apply((w) => {
            const p = w.remote.pullRequests.find((x) => x.id === prId)!;
            p.reviews.push({ author: 'friend', state: approved ? 'approved' : 'changes_requested', text, time: w.clock });
            say(w, 'friend', text);
            return { type: 'pr', action: approved ? 'approve' : 'requestReview', ok: true };
          });
          toast(approved ? '朋友批准了这个 PR' : '朋友要求修改', approved ? 'ok' : 'warn');
        },
        approvePr: (prId) => {
          const st = get();
          const pr = (st.drill ? st.drill!.world : st.world).remote.pullRequests.find((p) => p.id === prId);
          // 作者不能批准自己的申请；切到“以朋友的身份查看”后，玩家扮演审查者，可以批准
          if (pr && pr.author === 'player' && st.ui.webPersona !== 'friend') {
            toast('作者不能批准自己的申请。请朋友（审查者）来批准：点 Request review，或切换到“以朋友的身份查看”。', 'warn');
            apply(() => {}, { type: 'pr', action: 'approve', ok: false }, { noTick: true, noHistory: true });
            return;
          }
          apply((w) => {
            const p = w.remote.pullRequests.find((x) => x.id === prId)!;
            p.reviews.push({ author: 'friend', state: 'approved', text: '批准。', time: w.clock });
            return { type: 'pr', action: 'approve', ok: true };
          });
        },
        mergePr: (prId) =>
          apply((w) => {
            const pr = w.remote.pullRequests.find((p) => p.id === prId);
            if (!pr || pr.state !== 'open') return;
            if (!pr.reviews.some((r) => r.state === 'approved')) return fail('还没有批准：请先请朋友审查并批准');
            const headCommitId = w.remote.branches[pr.head];
            const headFiles = headCommitId ? (w.remote.commits[headCommitId]?.files ?? {}) : {};
            const tested = w.tests.some((t) => t.result === 'pass' && t.hash === hashFiles(headFiles));
            if (!tested) {
              say(w, 'friend', '等一下，你测试过这个版本吗？合并前先运行一次完整验收。');
              return fail('这个版本还没有测试通过记录：先运行应用做一次完整验收');
            }
            const m = mergeOnRemote(w.remote, pr.head, pr.base, 'player', meta(w), `Merge pull request #${pr.id} from ${w.remote.owner}/${pr.head}`);
            if (!m.ok) return fail(m.error);
            if (m.value.kind === 'conflict') return fail('云端合并遇到冲突：请先在本地 Pull 整合后再推送');
            w.remote = m.value.remote;
            pr.state = 'merged';
            if (pr.linkedIssue) {
              const issue = w.remote.issues.find((i) => i.id === pr.linkedIssue);
              if (issue && issue.state === 'open') {
                issue.state = 'closed';
                issue.comments.push({ author: 'player', text: `已通过 PR #${pr.id} 完成，关闭。`, time: w.clock });
              }
            }
            say(w, 'friend', `PR #${pr.id} 已合并。记得更新你电脑上的 main。`);
            toast(`PR #${pr.id} 已合并到 ${pr.base}${pr.linkedIssue ? `，Issue #${pr.linkedIssue} 自动关闭` : ''}`, 'ok');
            return { type: 'pr', action: 'merge', ok: true };
          }),
        prComment: (prId, text) =>
          apply((w) => {
            const pr = w.remote.pullRequests.find((p) => p.id === prId);
            if (!pr || !text.trim()) return;
            pr.reviews.push({ author: 'player', state: 'commented', text: text.trim(), time: w.clock });
            return { type: 'pr', action: 'comment', ok: true };
          }),
        webSwitchBranch: (b) => {
          set({ ui: { ...get().ui, webBranch: b } });
          apply(() => {}, { type: 'web', action: 'switchBranch', value: b }, { noTick: true, noHistory: true });
        },
        setWebTab: (tab) => {
          set({ ui: { ...get().ui, webTab: tab } });
          apply(() => {}, { type: 'web', action: 'tab', value: tab }, { noTick: true, noHistory: true });
        },
        setWebPersona: (p) => {
          set({ ui: { ...get().ui, webPersona: p } });
          apply(() => {}, { type: 'web', action: 'persona', value: p }, { noTick: true, noHistory: true });
        },
        setWebIssue: (id) => set({ ui: { ...get().ui, webIssue: id, webTab: 'issues', newPrOpen: false } }),
        setWebPr: (id) => set({ ui: { ...get().ui, webPr: id, webTab: 'pulls', newPrOpen: false } }),
        setNewPrOpen: (open) => set({ ui: { ...get().ui, newPrOpen: open, webTab: 'pulls', webPr: null } }),
        setGithubTab: (tab) => {
          set({ ui: { ...get().ui, githubTab: tab } });
          apply(() => {}, { type: 'web', action: 'tab', value: tab }, { noTick: true, noHistory: true });
        },
        setFriendAccess: (ok) =>
          apply((w) => {
            w.remote.friendAccess = ok;
            say(w, 'friend', ok ? '现在我能打开你的项目了。' : '我打不开这个项目了（404）。');
            toast(ok ? '已给朋友访问权限' : '已撤销朋友的访问权限', ok ? 'ok' : 'warn');
            return { type: 'web', action: 'access', value: ok ? 'grant' : 'revoke' };
          }),
        viewDiff: (file) => {
          set({ ui: { ...get().ui, diffFile: file } });
          apply(() => {}, { type: 'viewDiff', file }, { noTick: true, noHistory: true });
        },
        closeDiff: () => set({ ui: { ...get().ui, diffFile: null } }),
        setConflictOpen: (open) => set({ ui: { ...get().ui, conflictOpen: open } }),

        drillStart: (kind) => {
          const st = get();
          // 每种事故从同一份真实现场出发。切换演练不会把上一个事故带过去。
          const origin = st.drill?.origin ?? workspace(st);
          const items = drillItems(st.world, kind);
          set({
            drill: { origin, kind, phase: 'guess', guess: {}, world: structuredClone(st.world), before: describeSnapshot(st.world), items },
            sidebar: { ...st.sidebar, open: true, tab: 'drill' },
            ui: restoreUI(st, origin),
          });
        },
        drillSetGuess: (id, keep) => {
          const st = get();
          if (!st.drill || st.drill.phase !== 'guess') return;
          set({ drill: { ...st.drill, guess: { ...st.drill.guess, [id]: keep } } });
        },
        drillRun: () => {
          const st = get();
          const d = st.drill;
          if (!d || d.phase !== 'guess') return;
          const after = applyDisaster(d.world, d.kind);
          // 在出事的一刻冻结结果，之后在副本里尝试修复不影响本次判题。
          const results = d.items.map(item => ({ item, outcome: itemOutcome(item, after, d.kind), guessed: d.guess[item.id] }));
          set({
            drill: { ...d, results, world: after, phase: 'ran' },
            ui: { ...st.ui, runKey: st.ui.runKey + 1, previewError: null },
          });
        },
        drillResult: () => {
          const st = get();
          const d = st.drill;
          if (!d || d.phase !== 'ran' || !d.results) return;
          const kinds = new Set(String(st.world.flags.drillKinds ?? '').split(',').filter(Boolean));
          kinds.add(d.kind);
          // 只将已查看的事故类型记入挑战记录，不发送副本中的业务事件。
          const world = { ...st.world, flags: { ...st.world.flags, drillKinds: [...kinds].join(','), drillDone: kinds.size } };
          const drill: DrillState = { ...d, phase: 'result' };
          if (st.mode === 'sandbox') {
            const scored = d.results.filter(r => r.guessed !== undefined && r.item.id !== 'none' && r.outcome.survived !== null);
            evaluate(world, { type: 'drillGuess', kind: d.kind, correct: scored.filter(r => r.guessed === r.outcome.survived).length, total: scored.length }, { drill });
          } else set({ world, drill });
        },
        drillEnd: () => {
          const st = get();
          if (!st.drill) return;
          const origin = st.drill.origin;
          set({
            drill: null, windows: origin.windows, focused: origin.focused,
            sidebar: { ...st.sidebar, tab: 'predict', open: st.settings.sidebarPinned },
            ui: { ...restoreUI(st, origin), modal: st.pause ? 'pause' : null },
          });
          toast('已回到演练前（教学能力：真实电脑没有这个按钮）', 'info');
        },
        drillRestore: (commitId) => {
          const st = get();
          if (!st.drill) return;
          const w = structuredClone(st.drill.world);
          const m = activeMachine(w);
          if (!m.repo?.commits[commitId]) return fail('演练副本里找不到这个存档。');
          m.repo = checkoutCommitFiles(m.repo, commitId);
          syncEditorBuffers(m);
          set({ drill: { ...st.drill, world: w } });
          toast(`演练副本：工作台已恢复到存档 #${m.repo?.commits[commitId]?.seq ?? '?'}`, 'ok');
        },

        startScenario: (id) => {
          const def = SCENARIOS[id];
          if (!def) return fail('未找到这个场景，请重新选择。');
          const st = get();
          set({
            storySession: st.mode === 'story' ? snapshot(st) : st.storySession,
            storyHistory: st.mode === 'story' ? st.history : st.storyHistory,
            mode: 'sandbox', world: def.build(), history: [], scenario: { id, done: false }, drill: null, pause: null,
            unlockedWindows: [...ALL_WINDOWS], windows: { ...emptyWindows(), preview: true, git: true }, focused: 'git',
            ui: { ...initialUi(), runKey: st.ui.runKey + 1, nextToastId: st.ui.nextToastId },
            sidebar: { ...st.sidebar, open: true, tab: 'predict' },
          });
          toast(`场景：${def.title}`, 'info');
        },
        resumeStory: () => {
          const st = get();
          if (!st.storySession) return;
          const { navigation, ...saved } = st.storySession;
          const ui = restoreUI(st, { ...saved, navigation });
          set({
            ...saved, mode: 'story', storySession: null, storyHistory: [], history: st.storyHistory, drill: null,
            unlockedWindows: unlockedUpTo(saved.progress.chapter), ui: { ...ui, modal: saved.pause ? 'pause' : null },
            sidebar: { ...st.sidebar, open: st.settings.sidebarPinned, tab: 'predict' },
          });
        },
        syncDrillAnswer: (correct, action, scene) => {
          const st = get();
          if (st.drill || st.mode !== 'story' || !currentStep(st)?.step.syncDrill || st.progress.stepDone) return;
          const solved = String(st.world.flags.syncSolved ?? '').split(',').filter(Boolean);
          if (solved.includes(String(scene))) return;
          apply((w) => {
            if (!correct) return;
            w.flags.syncSolved = [...solved, scene].join(',');
            w.flags.scenarioOk = Number(w.flags.scenarioOk ?? 0) + 1;
          }, { type: 'scenario', id: 'sync', action, correct });
        },
        quizAnswer: (id, correct) => {
          if (get().drill) return;
          const q = get().quiz;
          set({ quiz: { answered: q.answered + 1, correct: q.correct + (correct ? 1 : 0), recent: [id, ...q.recent].slice(0, 50) } });
          apply(() => {}, { type: 'quiz', pair: id, correct }, { noTick: true, noHistory: true });
        },
        pauseAnswer: (qi, choice) => {
          const st = get();
          if (!st.pause || st.drill || !st.pause.questions[qi]) return;
          const qs = st.pause.questions.map((x, i) => (i === qi ? { ...x, choice } : x));
          set({ pause: { ...st.pause, questions: qs } });
          apply(() => {}, { type: 'pauseAnswer', kind: st.pause.questions[qi].kind, correct: choice === st.pause.questions[qi].answer }, { noTick: true, noHistory: true });
        },
        pauseOpenDrill: (kind) => {
          const st = get();
          if (!st.pause) return;
          set({ pause: { ...st.pause, drillKind: kind }, ui: { ...st.ui, modal: null } });
          get().drillStart(kind);
        },
        pauseContinue: () => {
          if (get().drill) get().drillEnd();
          set({ pause: null, ui: { ...get().ui, modal: null } });
          toast('继续挑战！', 'info');
        },

        setUiMode: (m) => set({ settings: { ...get().settings, uiMode: m } }),
        setReduceMotion: (b) => set({ settings: { ...get().settings, reduceMotion: b } }),
        toggleSidebarPinned: () => set({ settings: { ...get().settings, sidebarPinned: !get().settings.sidebarPinned } }),
        clearProgress: () => {
          set({ mode: 'story', history: [], progress: initialProgress(), unlockedWindows: [...BASE_WINDOWS], concepts: [], drill: null, scenario: null, pause: null, quiz: { answered: 0, correct: 0, recent: [] }, ui: { ...initialUi(), runKey: get().ui.runKey, nextToastId: get().ui.nextToastId }, sidebar: { open: false, tab: 'predict', expanded: { power: true } } });
          enterChapter(0);
          toast('进度已清空，回到序章', 'info');
        },
        toast,
        confirm: (d) => set({ ui: { ...get().ui, dialog: d } }),
        closeDialog: () => set({ ui: { ...get().ui, dialog: null } }),
      };
    },
    {
      name: 'gitsave-save-v1',
      version: 1,
      merge: (saved, current) => {
        const state = { ...current, ...(saved as Partial<GameStore>) };
        const story = state.mode === 'story' ? state : state.storySession;
        if (story && CHAPTERS[story.progress.chapter]?.id === 'ch01') {
          restoreChapterOne(story.world, story.progress.step);
        }
        return state;
      },
      partialize: (s) => ({
        settings: s.settings,
        mode: s.mode,
        world: s.world,
        progress: s.progress,
        storySession: s.storySession,
        windows: s.drill?.origin.windows ?? s.windows,
        focused: s.drill?.origin.focused ?? s.focused,
        unlockedWindows: s.unlockedWindows,
        concepts: s.concepts,
        scenario: s.scenario,
        pause: s.pause,
        quiz: s.quiz,
      }),
    },
  ),
);

export function activeWorld(st: GameStore): World {
  return st.drill ? st.drill.world : st.world;
}

const ACTION_NAMES: Record<string, string> = { add: '添加', complete: '完成', delete: '删除', clear: '清除已完成', cancelClear: '取消清除', undoClear: '撤销清除', theme: '切换主题' };
