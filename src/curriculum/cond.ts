// 课程条件助手：用可读的组合描述“什么算完成”。
// 所有判断都基于实际项目状态或动作产生的结果，不数点击次数。

import type { World } from '@/engine/types';
import type { ActionEvent, Cond, Tracker } from './types';
import { changes, headCommit, headFiles, MAIN, syncState } from '@/engine/git';
import { activeMachine, unsavedBuffers } from '@/engine/predictor';
import { hashFiles } from '@/engine/hash';
import { testResultFor } from '@/engine/git';

export const C = {
  run: (): Cond => (_w, e) => e.type === 'run',
  preview: (action: string, ok = true): Cond => (_w, e) => e.type === 'preview' && e.action === action && e.ok === ok,
  edit: (file?: string): Cond => (_w, e) => e.type === 'edit' && (!file || e.file === file),
  save: (file?: string): Cond => (_w, e) => e.type === 'save' && (!file || e.file === file),
  openFile: (file?: string): Cond => (_w, e) => e.type === 'openFile' && (!file || e.file === file),
  openWindow: (id: string): Cond => (_w, e) => e.type === 'openWindow' && e.window === id,
  stage: (): Cond => (_w, e) => e.type === 'stage',
  discard: (file?: string): Cond => (_w, e) => e.type === 'discard' && (!file || e.files.includes(file)),
  commit: (pred?: (w: World, e: Extract<ActionEvent, { type: 'commit' }>) => boolean): Cond => (w, e) => e.type === 'commit' && (!pred || pred(w, e)),
  init: (): Cond => (_w, e) => e.type === 'init',
  branch: (name?: string): Cond => (_w, e) => e.type === 'branch' && (!name || e.name === name),
  switch: (to?: string, ok = true): Cond => (_w, e) => e.type === 'switch' && e.ok === ok && (!to || e.to === to),
  merge: (branch: string, result?: string): Cond => (_w, e) => e.type === 'merge' && e.branch === branch && (!result || e.result === result),
  mergeAny: (result?: string): Cond => (_w, e) => e.type === 'merge' && (!result || e.result === result),
  conflictResolve: (): Cond => (_w, e) => e.type === 'conflictResolve',
  mergeDone: (): Cond => (_w, e) => e.type === 'mergeDone',
  abort: (): Cond => (_w, e) => e.type === 'abort',
  rebase: (result?: string): Cond => (_w, e) => e.type === 'rebase' && (!result || e.result === result),
  revert: (): Cond => (_w, e) => e.type === 'revert',
  stash: (): Cond => (_w, e) => e.type === 'stash',
  stashPop: (): Cond => (_w, e) => e.type === 'stashPop' && e.ok,
  fetch: (): Cond => (_w, e) => e.type === 'fetch',
  pull: (result?: string): Cond => (_w, e) => e.type === 'pull' && (!result || e.result === result),
  push: (branch?: string, ok = true): Cond => (_w, e) => e.type === 'push' && e.ok === ok && (!branch || e.branch === branch),
  publish: (): Cond => (_w, e) => e.type === 'publish',
  clone: (): Cond => (_w, e) => e.type === 'clone' && e.ok,
  untrack: (): Cond => (_w, e) => e.type === 'untrack',
  restoreCommit: (): Cond => (_w, e) => e.type === 'restoreCommit',
  test: (result: 'pass' | 'fail' = 'pass'): Cond => (_w, e) => e.type === 'test' && e.result === result,
  blackout: (section?: string): Cond => (_w, e) => e.type === 'blackout' && (!section || e.section === section),
  drillRun: (kind?: string): Cond => (_w, e) => e.type === 'drillRun' && (!kind || e.kind === kind),
  drillEnd: (kind?: string): Cond => (_w, e) => e.type === 'drillEnd' && (!kind || e.kind === kind),
  answer: (qid: string): Cond => (_w, e) => e.type === 'answer' && e.qid === qid && e.correct,
  answerAny: (qid: string): Cond => (_w, e) => e.type === 'answer' && e.qid === qid,
  aiRequest: (id: string): Cond => (_w, e) => e.type === 'aiRequest' && e.prompt === id,
  issue: (action: string): Cond => (_w, e) => e.type === 'issue' && e.action === action && (e.ok ?? true),
  pr: (action: string): Cond => (_w, e) => e.type === 'pr' && e.action === action && (e.ok ?? true),
  web: (action: string, value?: string): Cond => (_w, e) => e.type === 'web' && e.action === action && (value === undefined || e.value === value),
  viewDiff: (file?: string): Cond => (_w, e) => e.type === 'viewDiff' && (!file || e.file === file),
  switchMachine: (to: string): Cond => (_w, e) => e.type === 'switchMachine' && e.to === to,
  copyFolder: (): Cond => (_w, e) => e.type === 'copyFolder',
  teachingReset: (): Cond => (_w, e) => e.type === 'teachingReset',
  scenarioDone: (n: number): Cond => (w) => ((w.flags.scenarioOk as number) ?? 0) >= n,
  flag: (key: string, expected: string | number | boolean = true): Cond => (w) => w.flags[key] === expected,
  flagGte: (key: string, n: number): Cond => (w) => typeof w.flags[key] === 'number' && (w.flags[key] as number) >= n,
  and: (...cs: Cond[]): Cond => (w, e) => cs.every((c) => c(w, e)),
  or: (...cs: Cond[]): Cond => (w, e) => cs.some((c) => c(w, e)),
  not: (c: Cond): Cond => (w, e) => !c(w, e),
  onBranch: (name: string): Cond => (w) => activeMachine(w).repo?.HEAD === name,
  /** 工作台与 HEAD 一致且 HEAD 内容有测试通过记录 */
  headTestedPass: (): Cond => (w) => {
    const r = activeMachine(w).repo;
    if (!r) return false;
    const h = headCommit(r);
    if (!h) return false;
    if (hashFiles(r.worktree) !== hashFiles(h.files)) return false;
    return testResultFor(w.tests, hashFiles(h.files)) === 'pass';
  },
  cleanWorktree: (): Cond => (w) => {
    const r = activeMachine(w).repo;
    if (!r) return false;
    const cs = changes(r);
    return !cs.staged.length && !cs.unstaged.length && unsavedBuffers(activeMachine(w)).length === 0;
  },
  synced: (branch = MAIN): Cond => (w) => {
    const r = activeMachine(w).repo;
    if (!r) return false;
    const s = syncState(r, branch);
    return s.hasUpstream && s.ahead === 0 && s.behind === 0;
  },
  remoteMerged: (head: string, base = MAIN): Cond => (w) => {
    const pr = w.remote.pullRequests.find((p) => p.head === head && p.base === base);
    return !!pr && pr.state === 'merged';
  },
  worktreeContains: (file: string, text: string): Cond => (w) => (activeMachine(w).repo?.worktree[file] ?? '').includes(text),
  headContains: (file: string, text: string): Cond => (w) => {
    const r = activeMachine(w).repo;
    return r ? (headFiles(r)[file] ?? '').includes(text) : false;
  },
  fileStatus: (file: string, pred: 'staged' | 'unstaged' | 'untracked' | 'clean' | 'ignored'): Cond => (w) => {
    const r = activeMachine(w).repo;
    if (!r) return false;
    const cs = changes(r);
    const s = cs.all.find((x) => x.path === file);
    if (!s) return pred === 'clean';
    switch (pred) {
      case 'staged':
        return !!s.staged;
      case 'unstaged':
        return !!s.unstaged;
      case 'untracked':
        return s.untracked && !s.ignored;
      case 'ignored':
        return s.ignored;
      case 'clean':
        return !s.staged && !s.unstaged && !s.untracked;
    }
  },
};

/** 把“先 A 再 B”记录在 flags 里 */
export const T = {
  count: (key: string): Tracker => (w) => {
    w.flags[key] = ((w.flags[key] as number) ?? 0) + 1;
  },
  set: (key: string, value: string | number | boolean = true): Tracker => (w) => {
    w.flags[key] = value;
  },
  when: (c: Cond, t: Tracker): Tracker => (w, e) => {
    if (c(w, e)) t(w, e);
  },
  all: (...ts: Tracker[]): Tracker => (w, e) => ts.forEach((t) => t(w, e)),
  previewAction: (key: string): Tracker => (w, e) => {
    if (e.type === 'preview' && e.ok) {
      const set = new Set(String(w.flags[key] ?? '').split(',').filter(Boolean));
      set.add(e.action);
      w.flags[key] = [...set].join(',');
    }
  },
  sawSection: (): Tracker => (w, e) => {
    if (e.type === 'blackout' && e.section) {
      const set = new Set(String(w.flags.sawSections ?? '').split(',').filter(Boolean));
      set.add(e.section);
      w.flags.sawSections = [...set].join(',');
    }
  },
  ranOnBranch: (): Tracker => (w, e) => {
    if (e.type === 'run') {
      const set = new Set(String(w.flags.ranOn ?? '').split(',').filter(Boolean));
      set.add(activeMachine(w).repo?.HEAD ?? '');
      w.flags.ranOn = [...set].join(',');
    }
  },
  afterEvent: (flag: string, c: Cond): Tracker => (w, e) => {
    if (c(w, e)) w.flags[flag] = true;
  },
};
