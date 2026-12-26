// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest';
import { activeMachine } from '@/engine/predictor';
import { useGame } from '@/store/game';

const g = () => useGame.getState();
const home = () => g().world.machines.home;
const saved = () => JSON.parse(localStorage.getItem('gitsave-save-v1')!).state;

beforeEach(() => g().clearProgress());

it('回溯同时还原任务和项目，再次进入 Pull 时朋友仍会上传更新', () => {
  g().enterChapter(5);
  g().answer('ch05q1', 0);
  const original = g().world;
  g().push();
  const afterPush = g().world;
  const advance = () => {
    for (let i = 0; i < 10 && g().progress.step === 0; i++) g().continueStory();
    expect(g().progress.step).toBe(1);
    expect(g().world.remote.branches.main).not.toBe(home().repo!.branches.main);
  };
  advance();
  g().rewind();
  expect(g().progress).toMatchObject({ step: 0, stepDone: true });
  expect(g().world.remote).toEqual(afterPush.remote);
  advance();
  g().rewind();
  g().rewind();
  expect(g().progress).toMatchObject({ step: 0, stepDone: false });
  expect(g().world).toEqual(original);
  expect(g().concepts).not.toContain('push');
});

it('演练期间操作文件、切换窗口及答题都不会推进或写回主线', () => {
  g().enterChapter(5);
  const original = g();
  g().drillStart('ai');
  g().drillRun();
  g().answer('ch05q1', 0);
  g().continueStory();
  g().push();
  g().openFile('app.js');
  g().editBuffer('app.js', '仅在演练');
  g().saveFile();
  expect(activeMachine(g().drill!.world).repo!.worktree['app.js']).toBe('仅在演练');
  expect(saved()).toMatchObject({ world: original.world, progress: original.progress, windows: original.windows });
  g().drillEnd();
  expect(g().history).toEqual(original.history);
  expect(g().world).toEqual(original.world);
  expect(g().focused).toBe(original.focused);
});

it('演练结果按事故发生时判定，之后手动改回文件不能改变得分', () => {
  g().startScenario('drill-challenge');
  const before = home().repo!.worktree['app.js'];
  g().drillStart('disk');
  const item = g().drill!.items.find(i => i.path === 'app.js')!;
  g().drillSetGuess(item.id, false);
  g().drillRun();
  g().editBuffer('app.js', before);
  g().saveFile();
  g().drillResult();
  expect(g().drill!.results!.find(r => r.item.id === item.id)).toMatchObject({
    guessed: false, outcome: { survived: false },
  });
});

it('事故挑战只计算已模拟并查看结果的不同事故，空进空出不能过关', () => {
  g().startScenario('drill-challenge');
  expect(g().scenario).toEqual({ id: 'drill-challenge', done: false });
  g().drillStart('power');
  g().drillResult();
  g().drillEnd();
  g().drillStart('disk');
  g().drillRun();
  g().drillEnd();
  expect(g().world.flags.drillDone).toBeUndefined();
  for (const kind of ['ai', 'ai', 'friend', 'power', 'disk'] as const) {
    expect(g().scenario!.done).toBe(false);
    g().drillStart(kind);
    g().drillRun();
    g().drillResult();
    g().drillEnd();
  }
  expect(g().scenario!.done).toBe(true);
  expect(g().world.flags.drillDone).toBe(4);
});

it('切换多个沙盒后能返回同一任务、编辑内容和回溯记录，刷新也保留暂停的剧情', () => {
  g().enterChapter(2);
  g().openFile('style.css');
  const before = home().editor.buffers['style.css'];
  g().editBuffer('style.css', '未保存的草稿');
  const story = g();
  g().startScenario('push-vs-pull-a');
  g().push();
  expect(g().scenario!.done).toBe(true);
  g().startScenario('drill-challenge');
  expect(saved().storySession.world.machines.home.editor.buffers['style.css']).toBe('未保存的草稿');
  g().resumeStory();
  expect(g().mode).toBe('story');
  expect(g().world).toEqual(story.world);
  expect(g().progress).toEqual(story.progress);
  expect(g().focused).toBe('editor');
  expect(g().unlockedWindows).toEqual(story.unlockedWindows);
  expect(g().storySession).toBeNull();
  g().rewind();
  expect(home().editor.buffers['style.css']).toBe(before);
});

it('重开本章需要确认，取消不会丢失当前进度', () => {
  g().run();
  g().restartChapter();
  expect(g().ui.dialog?.confirmLabel).toBe('确认重开');
  g().closeDialog();
  expect(g().progress.stepDone).toBe(true);
  g().restartChapter();
  g().ui.dialog!.onConfirm();
  expect(g().progress.stepDone).toBe(false);
  expect(g().history).toHaveLength(0);
  expect(g().ui.dialog).toBeNull();
});

it('预览使用运行时的文件，换电脑、重跑或演练后拒绝上一实例的消息', () => {
  g().enterChapter(4);
  g().run();
  const first = g().ui.runKey;
  const script = home().repo!.worktree['app.js'];
  g().editBuffer('app.js', '修改后的程序');
  g().saveFile();
  expect(home().lastRun!.files!['app.js']).toBe(script);
  g().switchMachine('other');
  g().run();
  expect(g().world.machines.other!.lastRun).toBeNull();
  g().switchMachine('home');
  g().onPreviewMessage({ type: 'error', message: '迟到的报错' }, first);
  expect(g().ui.previewError).toBeNull();
  const second = g().ui.runKey;
  g().run();
  g().onPreviewMessage({ type: 'action', action: 'add', ok: true, changed: true }, second);
  expect(home().lastRun!.actions.add).toBeUndefined();
  g().drillStart('power');
  const copy = g().ui.runKey;
  g().drillEnd();
  g().onPreviewMessage({ type: 'error', message: '副本报错' }, copy);
  expect(g().ui.previewError).toBeNull();
});

it('云端没有新内容时不播放下载动画，确有新记录时区分 Fetch 和 Pull', () => {
  g().startScenario('push-vs-pull-a');
  g().pull();
  expect(g().ui.flash?.action).toBeUndefined();
  g().fetch();
  expect(g().ui.flash?.action).toBeUndefined();
  g().startScenario('push-vs-pull-b');
  g().fetch();
  expect(g().ui.flash?.action).toBe('fetch');
  g().pull();
  expect(g().ui.flash?.action).toBe('pull');
});

it('拉取与临时收起会刷新干净的编辑器，但不会清空未保存的草稿', () => {
  g().startScenario('push-vs-pull-b');
  g().openFile('app.js');
  g().pull();
  const disk = home().repo!.worktree['app.js'];
  expect(home().editor.buffers['app.js']).toBe(disk);
  g().editBuffer('app.js', '已保存');
  g().saveFile();
  g().editBuffer('index.html', '未保存');
  g().stash(false);
  expect(home().editor.buffers['app.js']).toBe(disk);
  expect(home().editor.buffers['index.html']).toBe('未保存');
});

it('保存后立刻继续编辑，回溯一次只撤销新的输入', () => {
  g().openFile('style.css');
  g().editBuffer('style.css', '第一版');
  g().saveFile();
  g().editBuffer('style.css', '第二版');
  g().rewind();
  expect(home().editor.buffers['style.css']).toBe('第一版');
  expect(home().repo!.worktree['style.css']).toBe('第一版');
});

it('毕业挑战暂停题根据云端真实历史判定，未发布的新路线也能找回共有存档', () => {
  g().enterChapter(14);
  g().cloneRemoteRepo();
  g().run();
  g().viewIssue(1);
  g().createBranch('feature/clear-done');
  expect(g().pause?.questions.find(q => q.kind === 'disk')?.answer).toBe(0);
  expect(g().pause?.questions.find(q => q.kind === 'friend')?.answer).toBe(0);
  g().pauseOpenDrill('friend');
  g().drillRun();
  g().drillEnd();
  expect(g().ui.modal).toBe('pause');
});

it('云端拒绝的上传、没有项目时的暂存不会写成已完成的操作', () => {
  g().enterChapter(14);
  g().stage(['app.js']);
  expect(g().world.log.some(e => e.skill === 'stage')).toBe(false);
  g().enterChapter(5);
  g().answer('ch05q1', 0);
  g().push();
  for (let i = 0; i < 10 && g().progress.step === 0; i++) g().continueStory();
  g().push();
  expect(g().world.log.filter(e => e.skill === 'push')).toHaveLength(1);
});

it('第 1 章旧存档在刷新后修复原版监听器，保留待办和未保存草稿', async () => {
  g().enterChapter(1);
  g().run();
  const initial = home().lastRun!.hash;
  g().onPreviewMessage({ type: 'action', action: 'add', ok: false, error: 'null' });
  g().continueStory();
  g().continueStory();
  g().aiRequest('fix-add');
  g().run();
  const fixed = home().lastRun!.files!['app.js'];
  expect(home().lastRun!.hash).not.toBe(initial);

  const state = saved();
  expect(state.progress.step).toBe(1);
  const m = state.world.machines.home;
  const legacy = fixed.replace('list.addEventListener(', 'todoList.addEventListener(')
    .replace('todoList.map(', 'todos.map(');
  m.repo.worktree['app.js'] = legacy;
  m.lastRun.files['app.js'] = legacy;
  m.lastRun.hash = '811c9dc5';
  m.todos = [{ id: 1, text: '12111', done: false }];
  m.editor.buffers['app.js'] = legacy + '\n// 草稿';
  localStorage.setItem('gitsave-save-v1', JSON.stringify({ state, version: 1 }));
  await useGame.persist.rehydrate();

  expect(home().repo!.worktree['app.js']).toBe(fixed);
  expect(home().lastRun!.files!['app.js']).toBe(fixed);
  expect(home().editor.buffers['app.js']).toBe(legacy + '\n// 草稿');
  expect(home().todos).toEqual(m.todos);
  expect(g().progress).toMatchObject({ step: 1, stepDone: false });
  g().onPreviewMessage({ type: 'action', action: 'complete', ok: false, error: 'todoList is not defined' });
  expect(g().progress.stepDone).toBe(true);
});

it('第 1 章的旧存档恢复不能覆盖玩家自己保存过的脚本', async () => {
  g().enterChapter(1);
  g().openFile('app.js');
  const custom = "// 我的脚本\ntodoList.addEventListener('click', () => {});";
  g().editBuffer('app.js', custom);
  g().saveFile('app.js');
  await useGame.persist.rehydrate();
  expect(home().repo!.worktree['app.js']).toBe(custom);
  expect(g().world.flags.s2fix).toBeUndefined();
});
