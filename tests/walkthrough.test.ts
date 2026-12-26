// @vitest-environment jsdom
// 全章节通关测试：按提示词第 5 节的脚本，用 store API 走通每一章每一步。
// 目的：保证没有死路、每步的完成条件都能通过预期操作达成、章节能收尾。

import { beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '@/store/game';
import { CHAPTERS } from '@/curriculum';
import { changes, headCommit } from '@/engine/git';

const g = () => useGame.getState();

function enter(i: number) {
  useGame.setState({ history: [], drill: null, pause: null, scenario: null, concepts: [], quiz: { answered: 0, correct: 0, recent: [] }, progress: { ...g().progress, completed: [], checkpoints: [], paused: [], snapshots: {}, answered: {}, feedback: null } });
  g().enterChapter(i);
}

/** 读完对白并进入下一步（停在新的步骤上，即使它一进入就完成）；要求当前步骤已完成 */
function go() {
  expect(g().progress.stepDone, `步骤「${CHAPTERS[g().progress.chapter].steps[g().progress.step]?.id}」应已完成`).toBe(true);
  const start = g().progress.step;
  for (let i = 0; i < 20 && g().progress.step === start && g().ui.modal !== 'complete' && g().ui.modal !== 'report'; i++) g().continueStory();
  expect(g().progress.step !== start || g().ui.modal === 'complete' || g().ui.modal === 'report', '应进入下一步（或到达章末）').toBe(true);
}

function justRead() {
  for (let i = 0; i < 10; i++) g().continueStory();
}

function preview(action: string, ok = true) {
  g().onPreviewMessage({ type: 'action', action, ok, changed: action === 'cancelClear' ? !ok : ok, todos: JSON.stringify([{ id: 1, text: 'x', done: false }]) });
}

function fullTest(extra: string[] = []) {
  g().run();
  preview('add');
  preview('complete');
  preview('delete');
  for (const a of extra) preview(a, true);
}

function stageAll() {
  const w = g().world;
  const m = w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
  const r = m.repo!;
  const cs = changes(r);
  const paths = [...cs.staged, ...cs.unstaged, ...cs.untracked.filter((s) => !s.ignored)].map((s) => s.path);
  g().stage([...new Set(paths)]);
}

function edit(file: string, fn: (content: string) => string) {
  const w = g().world;
  const m = w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
  g().openFile(file);
  g().editBuffer(file, fn(m.repo!.worktree[file] ?? ''));
  g().saveFile(file);
}

describe('全章节通关', () => {
  beforeEach(() => enter(0));

  it('序章', () => {
    g().run();
    go();
    preview('add');
    preview('complete');
    preview('delete');
    go();
    edit('index.html', (c) => c.replace('>待办清单</h1>', '>我的作品</h1>'));
    go();
    g().answer('p4', 0);
    g().toggleSidebar(true, 'power');
    go();
    g().saveFile();
    g().run();
    go();
    expect(g().ui.modal).toBe('complete');
    g().nextChapter();
    expect(g().progress.chapter).toBe(1);
  });

  it('01 怎么连添加按钮都坏了', () => {
    enter(1);
    g().run();
    preview('add', false);
    go();
    g().aiRequest('fix-add');
    g().run();
    preview('complete', false);
    go();
    g().openWindow('explorer');
    go();
    g().copyFolder();
    g().copyFolder();
    g().copyFolder();
    go();
    g().teachingReset();
    go();
    g().openWindow('git');
    g().init();
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('02 给今天的成果留个存档', () => {
    enter(2);
    edit('style.css', (c) => c.replace('#fffaf0', '#eef5ff'));
    edit('style.css', (c) => c.replace('#eef5ff', '#ddffed'));
    go();
    stageAll();
    g().commit('可以添加和删除任务了');
    go();
    g().openWindow('history');
    go();
    g().toggleSidebar(true);
    g().toggleExpanded('ai');
    g().toggleExpanded('disk');
    go();
    g().answer('ch02q', 1);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('02 从只保存一份 CSS 到补齐应用，无须重开', () => {
    enter(2);
    edit('style.css', (c) => c + '\n/* 只加注释 */');
    edit('style.css', (c) => c.replace('#fffaf0', '#eef5ff'));
    g().saveFile();
    expect(g().progress.stepDone).toBe(false);
    edit('style.css', (c) => c.replace('#eef5ff', '#ddffed'));
    go();
    g().stage(['style.css']);
    g().commit('只提交一部分');
    expect(g().progress.stepDone).toBe(false);
    g().stage(['index.html', 'app.js']);
    g().commit('补上网页和脚本');
    expect(g().progress.stepDone).toBe(true);
  });

  it('03 AI 还顺手改了什么', () => {
    enter(3);
    g().aiRequest('filter-sneaky');
    go();
    g().viewDiff('index.html');
    go();
    g().stage(['app.js', 'style.css']);
    g().commit('增加只看未完成功能');
    go();
    g().answer('ch03q1', 1);
    go();
    g().answer('ch03q2', 0);
    edit('style.css', (c) => c + '\n/* A */');
    g().stage(['style.css']);
    edit('style.css', (c) => c + '\n/* B */');
    const stagedBefore = g().world.machines.home.repo!.index['style.css'];
    expect(stagedBefore.includes('/* A */')).toBe(true);
    expect(stagedBefore.includes('/* B */')).toBe(false);
    g().commit('只收 A');
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('04 新电脑上怎么是空的', () => {
    enter(4);
    g().answer('ch04q', 1);
    g().toggleSidebar(true, 'disk');
    go();
    g().switchMachine('other');
    go();
    g().switchMachine('home');
    g().publish();
    go();
    g().switchMachine('other');
    g().cloneRemoteRepo();
    g().run();
    go();
    g().answer('ch04q2', 0);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('05 到底往哪边送', () => {
    enter(5);
    g().answer('ch05q1', 0);
    g().pull();
    expect(g().progress.stepDone).toBe(false);
    g().push();
    go();
    g().answer('ch05q2', 0);
    g().pull();
    go();
    g().fetch();
    g().toggleSidebar(true);
    go();
    g().push();
    expect(g().progress.stepDone).toBe(false);
    g().pull();
    fullTest();
    g().push();
    go();
    g().syncDrillAnswer(true, 'push', 0);
    g().syncDrillAnswer(true, 'push', 0);
    expect(g().world.flags.scenarioOk).toBe(1);
    expect(g().progress.stepDone).toBe(false);
    g().syncDrillAnswer(true, 'pull', 1);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('05 先推送不能跳过测试，补测同一存档可以继续', () => {
    enter(5);
    g().push();
    go();
    const repo = () => g().world.machines.home.repo!;
    expect(repo().worktree['app.js']).not.toContain("input.value = ''");
    g().pull();
    expect(repo().worktree['app.js']).toContain("input.value = ''");
    go();
    const css = repo().worktree['style.css'];
    g().fetch();
    expect(repo().worktree['style.css']).toBe(css);
    g().toggleSidebar(true);
    go();
    g().push();
    g().pull();
    expect(repo().worktree['style.css']).not.toBe(css);
    g().push();
    expect(g().progress.stepDone).toBe(false);
    fullTest();
    expect(g().progress.stepDone).toBe(true);
  });

  it('06 放心试，别动正式版', () => {
    enter(6);
    g().createBranch('feature/dark-mode');
    go();
    g().aiRequest('dark-good');
    stageAll();
    g().commit('增加深色模式');
    go();
    g().switchBranch('main');
    g().run();
    g().switchBranch('feature/dark-mode');
    g().run();
    go();
    g().push('feature/dark-mode');
    go();
    g().webSwitchBranch('feature/dark-mode');
    go();
    g().answer('ch06q', 1);
    g().switchBranch('main');
    expect(g().progress.stepDone).toBe(false);
    stageAll();
    g().commit('按钮颜色');
    g().switchBranch('main');
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('07 两份成果我都想要', () => {
    enter(7);
    g().answer('ch07q1', 0);
    g().merge('feature/quick-fix');
    go();
    g().aiRequest('fix-delete');
    stageAll();
    g().commit('修好删除功能');
    g().push();
    go();
    g().switchBranch('feature/dark-mode');
    g().aiRequest('finish-dark');
    stageAll();
    g().commit('深色模式完成');
    g().push('feature/dark-mode');
    go();
    g().answer('ch07q2', 1);
    g().switchBranch('main');
    g().merge('feature/dark-mode');
    go();
    fullTest(['theme']);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('08 朋友留了一张委托单', () => {
    enter(8);
    g().createIssue({ title: '一键清除已完成任务', body: '', acceptance: '', kind: 'feature' });
    go();
    g().updateIssue(1, { title: '一键清除已完成任务', body: '点按钮后已完成的任务消失', acceptance: '未完成的不受影响' });
    go();
    g().issueLabel(1, 'enhancement');
    g().issueAssign(1, 'player');
    g().issueComment(1, '这周做');
    go();
    g().run();
    go();
    g().answer('ch08q', 0);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('09 AI 说做完了，可以直接收下吗', () => {
    enter(9);
    g().createBranch('feature/filter');
    go();
    g().aiRequest('implement-filter');
    stageAll();
    g().commit('实现只看未完成');
    g().push('feature/filter');
    go();
    // 说明里写 Closes #1 → 自动关联委托单（与 GitHub 一致）
    g().createPr({ title: '只看未完成任务', body: 'Closes #1', base: 'main', head: 'feature/filter', linkedIssue: null });
    expect(g().world.remote.pullRequests[0].linkedIssue).toBe(1);
    go();
    g().requestReview(1);
    expect(g().world.remote.pullRequests[0].reviews[0].state).toBe('changes_requested');
    g().setGithubTab('files');
    go();
    g().aiRequest('fix-review');
    stageAll();
    g().commit('修复筛选刷新');
    g().push('feature/filter');
    go();
    g().requestReview(1);
    g().approvePr(1);
    expect(g().progress.stepDone).toBe(false);
    // 切到审查者视角后，玩家扮演朋友可以批准
    g().setWebPersona('friend');
    g().approvePr(1);
    expect(g().world.remote.pullRequests[0].reviews.some((r) => r.state === 'approved')).toBe(true);
    g().setWebPersona('player');
    fullTest();
    g().mergePr(1);
    go();
    g().answer('ch09q', 1);
    g().toggleSidebar(true);
    g().switchBranch('main');
    g().pull();
    go();
    expect(g().world.remote.issues[0].state).toBe('closed');
    expect(g().ui.modal).toBe('complete');
  });

  it('10 同一个地方，听谁的', () => {
    enter(10);
    edit('index.html', (c) => c.replace('<h1 id="app-title">待办清单</h1>', '<h1 id="app-title">我的小计划</h1>'));
    stageAll();
    g().commit('标题改为我的小计划');
    go();
    g().push();
    expect(g().progress.stepDone).toBe(false);
    g().pull();
    expect(g().progress.stepDone).toBe(true);
    go();
    const r = g().world.machines.home.repo!;
    expect(r.inProgress?.conflicts).toContain('index.html');
    g().resolveConflict('index.html', r.inProgress!.original.worktree['index.html'] ?? '', 'ours');
    for (const c of r.inProgress!.conflicts) if (c !== 'index.html') g().resolveConflict(c, r.commits[r.inProgress!.original.head!].files[c] ?? '', 'ours');
    go();
    g().continueMerge();
    g().run();
    go();
    expect(g().ui.modal).toBe('complete');
    expect(g().world.machines.home.repo!.worktree['index.html']).toContain('我的小计划');
  });

  it('11 还有救吗', () => {
    enter(11);
    g().viewDiff('style.css');
    g().discard(['style.css']);
    go();
    g().run();
    preview('add');
    preview('delete', false);
    g().revert(headCommit(g().world.machines.home.repo!)!.id);
    expect(g().progress.stepDone).toBe(true);
    go();
    g().answer('ch11q', 1);
    g().createBranch('fix/delete-button');
    g().aiRequest('fix-delete');
    stageAll();
    g().commit('修复删除按钮');
    g().push('fix/delete-button');
    g().createPr({ title: '修复删除按钮', body: '', base: 'main', head: 'fix/delete-button', linkedIssue: null });
    g().requestReview(1);
    fullTest();
    g().mergePr(1);
    go();
    g().switchBranch('main');
    g().pull();
    go();
    expect(g().world.machines.home.repo!.worktree['README.md']).toContain('待待清单');
    edit('app.js', (c) => c.replace('\n', '\nconsole.log("调试中");\n'));
    g().stash(false);
    go();
    edit('README.md', (c) => c.replace('待待清单', '待办清单'));
    stageAll();
    g().commit('修正错别字');
    g().push();
    g().stashPop();
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('12 修一座桥，还是换个起点', () => {
    enter(12);
    g().merge('main');
    go();
    g().switchBranch('rebase-demo');
    g().rebase('main');
    go();
    g().answer('ch12q1', 0);
    go();
    g().openWindow('history');
    g().answer('ch12q2', 1);
    go();
    expect(g().ui.modal).toBe('complete');
  });

  it('13 差点把秘密发出去了', () => {
    enter(13);
    g().aiRequest('env-demo');
    g().openWindow('git');
    go();
    g().answer('ch13q', 1);
    edit('.gitignore', (c) => c + '.env\n');
    g().stage(['app.js', '.gitignore']);
    g().commit('接入示例配置（忽略 .env）');
    go();
    g().untrack(['.env.local']);
    g().commit('移出跟踪 .env.local');
    go();
    const r = g().world.machines.home.repo!;
    expect(r.worktree['.env.local']).toBeTruthy();
    expect(headCommit(r)!.files['.env.local']).toBeUndefined();
    expect(g().ui.modal).toBe('complete');
  });

  it('13 忽略规则末尾没有换行，剧情也不能把 .env 拼成别的文件名', () => {
    enter(13);
    g().aiRequest('env-demo');
    g().viewDiff('.env');
    go();
    edit('.gitignore', (c) => c + '.env');
    g().stage(['.gitignore']);
    g().commit('只提交规则');
    expect(g().progress.stepDone).toBe(false);
    g().stage(['app.js']);
    g().commit('补上脚本');
    go();
    const repo = g().world.machines.home.repo!;
    expect(changes(repo).ignored.map((s) => s.path)).toContain('.env');
    expect(headCommit(repo)!.files['.env']).toBeUndefined();
    expect(headCommit(repo)!.files['.env.local']).toBeTruthy();
  });

  it('毕业前误点 AI 不应在空电脑上生成半份工程，仍可正常取得项目', () => {
    enter(14);
    g().aiRequest('clear-done-v1');
    g().aiRequest('explain-status');
    expect(g().world.machines.other?.repo).toBeNull();
    expect(g().progress.checkpoints).toEqual([]);
    g().cloneRemoteRepo();
    g().run();
    expect(g().progress.checkpoints).toContain('g1');
  });

  it('毕业挑战 · 今天你负责（含两次随机暂停）', () => {
    enter(14);
    expect(g().settings.uiMode).toBe('real');
    expect(g().progress.checkpoints.length).toBe(0);
    g().cloneRemoteRepo();
    g().run();
    g().viewIssue(1);
    g().pull();
    g().createBranch('feature/clear-done');
    expect(g().ui.modal).toBe('pause');
    g().pauseAnswer(0, 0);
    g().pauseContinue();
    g().aiRequest('clear-done-v1');
    g().viewDiff('app.js');
    edit('.gitignore', (c) => c + '.env\n');
    g().stage(['index.html', 'style.css', 'app.js', '.gitignore']);
    g().commit('实现清除已完成');
    expect(g().ui.modal).toBe('pause');
    g().pauseContinue();
    g().push('feature/clear-done');
    g().createPr({ title: '一键清除已完成任务', body: 'Closes #1', base: 'main', head: 'feature/clear-done', linkedIssue: 1 });
    g().requestReview(1);
    expect(g().world.remote.pullRequests[0].reviews[0].state).toBe('changes_requested');
    g().aiRequest('clear-done-undo');
    stageAll();
    g().commit('加确认和撤销');
    g().push('feature/clear-done');
    g().requestReview(1);
    expect(g().world.remote.pullRequests[0].reviews.some((r) => r.state === 'approved')).toBe(true);
    g().run();
    preview('add');
    preview('complete');
    preview('delete');
    preview('clear');
    preview('cancelClear');
    preview('undoClear');
    g().mergePr(1);
    g().switchBranch('main');
    g().pull();
    const cps = g().progress.checkpoints;
    const missing = CHAPTERS[14].steps.filter((s) => !cps.includes(s.id)).map((s) => s.id);
    expect(cps, `未完成的验收项：${missing.join(',')}`).toHaveLength(13);
    expect(g().ui.modal).toBe('report');
    expect(g().world.log.length).toBeGreaterThan(10);
    expect(g().world.machines.other!.repo!.worktree['index.html']).toContain('confirm-bar');
    expect(g().world.machines.other!.repo!.worktree['app.js']).toContain("'confirm-yes'");
  });
});

describe('不能靠连续点“继续”通关', () => {
  it('每一步都需要实际操作', () => {
    enter(0);
    for (let i = 0; i < 30; i++) g().continueStory();
    expect(g().progress.step).toBe(0);
    expect(g().progress.stepDone).toBe(false);
    enter(3);
    for (let i = 0; i < 30; i++) g().continueStory();
    expect(g().progress.step).toBe(0);
    expect(g().progress.stepDone).toBe(false);
    void justRead;
  });
});
