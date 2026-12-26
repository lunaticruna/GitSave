// @vitest-environment jsdom
// GitSave 412b631 | 用复审时发现的反例验证教学结果。
import { expect, it } from 'vitest';
import { useGame } from '@/store/game';
import { changes, headCommit } from '@/engine/git';
import { activeMachine } from '@/engine/predictor';

const g = () => useGame.getState();
const repo = () => activeMachine(g().world).repo!;
const snapshot = () => headCommit(repo())!.files;
function advance() {
  const before = g().progress.step;
  expect(g().progress.stepDone).toBe(true);
  for (let i = 0; i < 10 && g().progress.step === before && !g().ui.modal; i++) g().continueStory();
  expect(g().progress.step).toBe(before + 1);
}
function append(file: string, text: string) {
  g().openFile(file);
  g().editBuffer(file, repo().worktree[file] + text);
  g().saveFile(file);
}
function envLesson() {
  g().enterChapter(13);
  g().aiRequest('env-demo');
  g().openWindow('git');
  advance();
  g().answer('ch13q', 1);
}
it('R01 演练中操作不能替主线通关或覆盖主线', () => {
  g().enterChapter(5);
  g().answer('ch05q1', 0);
  const before = g().world;
  g().drillStart('ai');
  g().drillRun();
  g().push();
  g().drillEnd();
  expect.soft(g().progress.stepDone).toBe(false);
  expect.soft(g().world.remote.branches.main).toBe(before.remote.branches.main);
  expect(repo().worktree['app.js'] === before.machines.home.repo!.worktree['app.js']).toBe(true);
});
it('R02 换机后同名旧文件不等于找回未提交的新内容', () => {
  g().enterChapter(13);
  g().aiRequest('env-demo');
  const original = repo().worktree['app.js'];
  g().drillStart('disk');
  g().drillRun();
  g().drillResult();
  const d = g().drill!;
  expect(activeMachine(d.world).repo!.worktree['app.js'] === original).toBe(false);
  expect(d.results!.find(r => r.item.path === 'app.js')!.outcome.survived).toBe(false);
});
it('R03 朋友与云端同为 #2，均不含未推送的 #3', () => {
  g().enterChapter(5);
  g().drillStart('friend');
  g().drillRun();
  g().drillResult();
  const r = g().drill!.results!.find(x => x.item.kind === 'friendlocal' && x.item.branch === 'main')!;
  expect(r.item.commitId).toBe(repo().branches.main);
  expect(r.outcome.survived).toBe(false);
});
it('R04 第 13 章正确路径不应把已排除的 .env 带回任何存档', () => {
  envLesson();
  append('.gitignore', '.env\n');
  g().stage(['app.js', '.gitignore']);
  g().commit('接入示例配置（忽略 .env）');
  expect(snapshot()['.env']).toBeUndefined();
  advance();
  g().untrack(['.env.local']);
  g().commit('移出跟踪 .env.local');
  expect(g().progress.stepDone).toBe(true);
  expect(snapshot()['.env.local']).toBeUndefined();
  expect(Object.values(repo().commits).filter(c => '.env' in c.files).map(c => c.message)).toEqual([]);
});
it('R05 注释不是忽略规则，单交注释不应宣称已提交功能', () => {
  envLesson();
  append('.gitignore', '# .env\n');
  g().stage(['.gitignore']);
  g().commit('只写了一行注释');
  expect(changes(repo()).untracked.some(c => c.path === '.env')).toBe(true);
  expect(g().progress.stepDone).toBe(false);
});
it('R06 第 3 章不能放行引用了不存在的筛选控件的提交', () => {
  g().enterChapter(3);
  g().aiRequest('filter-sneaky');
  advance();
  g().viewDiff('index.html');
  advance();
  g().stage(['app.js', 'style.css']);
  g().commit('增加只看未完成功能');
  const html = new DOMParser().parseFromString(snapshot()['index.html'], 'text/html');
  const missing = snapshot()['app.js'].includes('filters.addEventListener') && !html.querySelector('.filters');
  expect(g().progress.stepDone && missing).toBe(false);
});
it('R07 第 2 章两次保存原文不能算两次改色', () => {
  g().enterChapter(2);
  g().openFile('style.css');
  g().saveFile('style.css');
  g().saveFile('style.css');
  expect(g().progress.stepDone).toBe(false);
});
it('R08 只提交 CSS 时不应宣称可以恢复整个应用', () => {
  g().enterChapter(2);
  g().openFile('style.css');
  for (const color of ['#eef5ff', '#ccdddd']) {
    g().editBuffer('style.css', repo().worktree['style.css'].replace(/--bg: #[a-f0-9]+;/, '--bg: ' + color + ';'));
    g().saveFile('style.css');
  }
  advance();
  g().stage(['style.css']);
  g().commit('可以添加和删除任务了');
  expect(!g().progress.stepDone || ['index.html', 'style.css', 'app.js'].every(f => !!snapshot()[f])).toBe(true);
});
it('R09 若回溯后仍在 Pull 任务，朋友的更新必须还在', () => {
  g().enterChapter(5);
  g().answer('ch05q1', 0);
  g().push();
  advance();
  const update = g().world.remote.branches.main;
  expect(update).not.toBe(repo().branches.main);
  g().rewind();
  expect(g().progress.step === 0 || g().world.remote.branches.main === update).toBe(true);
});

// 这里注入模拟预览事件，仅验证 store 的验收判定。浏览器交互另测。
function graduation(link: boolean) {
  g().enterChapter(14);
  g().cloneRemoteRepo();
  g().run();
  g().viewIssue(1);
  g().pull();
  g().pauseContinue();
  g().createBranch('feature/clear-done');
  g().aiRequest('clear-done-v1');
  g().viewDiff('app.js');
  append('.gitignore', '.env\n');
  g().pauseContinue();
  g().stage(['index.html', 'style.css', 'app.js', '.gitignore']);
  g().commit('实现清除已完成');
  g().push('feature/clear-done');
  g().createPr({ title: '一键清除已完成任务', body: link ? 'Closes #1' : '', base: 'main', head: 'feature/clear-done', linkedIssue: link ? 1 : null });
}
it('R10 关联任务不能被空 PR 说明及空关联满足', () => {
  graduation(false);
  expect(g().progress.checkpoints).not.toContain('g10');
});
it('R11 远程合并后仅切 main 不能毕业，更新后才可以', () => {
  graduation(true);
  g().requestReview(1);
  g().aiRequest('clear-done-undo');
  const cs = changes(repo());
  g().stage([...cs.unstaged, ...cs.untracked.filter(c => !c.ignored)].map(c => c.path));
  g().commit('增加确认和撤销');
  g().push('feature/clear-done');
  g().requestReview(1);
  g().run();
  for (const action of ['add','complete','delete','cancelClear','clear','undoClear']) {
    g().onPreviewMessage({type:'action', action, ok:true, changed:action !== 'cancelClear'});
  }
  g().mergePr(1);
  expect(g().world.remote.pullRequests[0].state).toBe('merged');
  g().switchBranch('main');
  expect(repo().branches.main).not.toBe(g().world.remote.branches.main);
  expect.soft(g().progress.checkpoints).not.toContain('g13');
  expect.soft(g().ui.modal).not.toBe('report');
  g().pull();
  expect(g().progress.checkpoints).toHaveLength(13);
  expect(repo().branches.main).toBe(g().world.remote.branches.main);
});
