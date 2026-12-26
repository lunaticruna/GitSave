import type { Author, World } from '@/engine/types';
import type { DrillKind } from '@/engine/drill';

export type WindowId = 'preview' | 'chat' | 'explorer' | 'editor' | 'git' | 'github' | 'history' | 'encyclopedia' | 'quiz' | 'cheatsheet';

export const ALL_WINDOWS: WindowId[] = ['preview', 'chat', 'editor', 'explorer', 'git', 'history', 'github', 'encyclopedia', 'quiz', 'cheatsheet'];

export type MergeResultKind = 'ff' | 'merge' | 'conflict' | 'uptodate' | 'error';

/** 所有玩家操作都会产生一个事件，供课程状态机判定 */
export type ActionEvent =
  | { type: 'edit'; file: string }
  | { type: 'save'; file: string }
  | { type: 'openFile'; file: string }
  | { type: 'openWindow'; window: WindowId }
  | { type: 'stage'; files: string[] }
  | { type: 'unstage'; files: string[] }
  | { type: 'discard'; files: string[] }
  | { type: 'delete'; files: string[] }
  | { type: 'commit'; id: string; message: string; files: string[]; author: Author }
  | { type: 'init' }
  | { type: 'branch'; name: string }
  | { type: 'switch'; from: string; to: string; ok: boolean }
  | { type: 'merge'; branch: string; result: MergeResultKind; error?: string }
  | { type: 'conflictResolve'; path: string; choice: 'ours' | 'theirs' | 'custom' }
  | { type: 'mergeDone'; kind: 'merge' | 'rebase' }
  | { type: 'abort' }
  | { type: 'rebase'; onto: string; result: 'ok' | 'conflict' | 'uptodate' | 'moved' | 'error' }
  | { type: 'revert'; id: string }
  | { type: 'stash'; includesUntracked: boolean }
  | { type: 'stashPop'; ok: boolean }
  | { type: 'fetch'; updated: string[] }
  | { type: 'pull'; result: MergeResultKind; error?: string }
  | { type: 'push'; branch: string; ok: boolean; reason?: string }
  | { type: 'publish' }
  | { type: 'clone'; ok: boolean }
  | { type: 'untrack'; files: string[] }
  | { type: 'restoreCommit'; id: string }
  | { type: 'run'; hash: string }
  | { type: 'preview'; action: string; ok: boolean }
  | { type: 'test'; result: 'pass' | 'fail' }
  | { type: 'blackout'; section?: string }
  | { type: 'drillGuess'; kind: DrillKind; correct: number; total: number }
  | { type: 'drillRun'; kind: DrillKind }
  | { type: 'drillEnd'; kind: DrillKind }
  | { type: 'answer'; qid: string; choice: number; correct: boolean }
  | { type: 'aiRequest'; prompt: string }
  | { type: 'chat'; text: string }
  | { type: 'issue'; action: 'create' | 'label' | 'assign' | 'comment' | 'close' | 'reopen' | 'edit' | 'kind' | 'view'; ok?: boolean }
  | { type: 'pr'; action: 'create' | 'requestReview' | 'review' | 'approve' | 'merge' | 'close' | 'comment'; ok?: boolean }
  | { type: 'web'; action: 'switchBranch' | 'persona' | 'tab' | 'access'; value?: string }
  | { type: 'viewDiff'; file: string }
  | { type: 'switchMachine'; to: 'home' | 'other' }
  | { type: 'copyFolder' }
  | { type: 'teachingReset' }
  | { type: 'quiz'; pair: string; correct: boolean }
  | { type: 'scenario'; id: string; action: string; correct: boolean }
  | { type: 'rewind' }
  | { type: 'pauseAnswer'; kind: DrillKind; correct: boolean }
  | { type: 'continue' };

export type Cond = (w: World, e: ActionEvent) => boolean;
export type Tracker = (w: World, e: ActionEvent) => void;

export type Speaker = 'ai' | 'friend' | 'guide';

export interface Line {
  who: Speaker;
  text: string;
}

export interface QuestionDef {
  id: string;
  prompt: string;
  options: string[];
  /** 正确选项下标；allowAny 为 true 时不扣分、不强制重答 */
  answer: number;
  allowAny?: boolean;
  explain: string;
  wrongExplain?: string;
}

export interface StepDef {
  id: string;
  title: string;
  objective: string;
  dialogue: Line[];
  task: string;
  hints: [string, string, string];
  question?: QuestionDef;
  /** 随机场景复练：需要答对几次 */
  syncDrill?: number;
  /** 进入步骤时对世界做的初始设置（initialState） */
  setup?: (w: World) => void;
  /** 这一步会打开/需要的窗口（availableActions 的入口） */
  open?: WindowId[];
  /** 成功后重播的图鉴动画 */
  animation?: string;
  done: Cond;
  track?: Tracker;
  wrong?: { when: Cond; text: string }[];
  concepts?: string[];
  success?: string;
  summary?: string;
}

export interface ChapterDef {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  optional?: boolean;
  /** 自由流程：步骤是验收清单，不要求按顺序 */
  freeFlow?: boolean;
  /** 完成第 N 个检查点后插入“随机暂停”预测（毕业挑战用） */
  pauseAt?: number[];
  /** 进入本章时默认的语言模式 */
  uiMode?: 'novice' | 'bilingual' | 'real';
  unlockWindows: WindowId[];
  buildWorld: () => World;
  steps: StepDef[];
}

export interface AiPromptDef {
  id: string;
  label: string;
  /** 返回 null 表示可以执行，否则返回拒绝原因 */
  requires?: (w: World) => string | null;
  run: (w: World) => void;
}

export interface ScenarioDef {
  id: string;
  title: string;
  brief: string;
  build: () => World;
  goal: string;
  done: Cond;
  hint?: string;
}
