// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '@/store/game';
import { CHAPTERS } from '@/curriculum';
import { predict } from '@/engine/predictor';
import { changes } from '@/engine/git';

const g = () => useGame.getState();

function resetToChapter(i: number) {
  useGame.setState({ history: [], drill: null, pause: null, scenario: null, concepts: [], progress: { ...g().progress, completed: [], snapshots: {} } });
  g().enterChapter(i);
}

/** 把对白读完并进入下一步（只有步骤完成时才会推进） */
function advance() {
  const before = g().progress.step;
  for (let i = 0; i < 10 && g().progress.step === before; i++) g().continueStory();
}

function preview(action: string, ok = true) {
  g().onPreviewMessage({ type: 'action', action, ok, changed: ok, todos: ok ? JSON.stringify([{ id: 1, text: 'x', done: false }]) : null });
}

describe('序章流程', () => {
  beforeEach(() => resetToChapter(0));

  it('运行 → 完成 → 改标题 → 预测 → 保存，逐步推进且不能靠连续点下一步通关', () => {
    expect(g().progress.chapter).toBe(0);
    expect(g().progress.step).toBe(0);
    g().continueStory();
    g().continueStory();
    expect(g().progress.step).toBe(0);
    expect(g().progress.stepDone).toBe(false);
    g().run();
    expect(g().progress.stepDone).toBe(true);
    g().continueStory();
    expect(g().progress.step).toBe(1);
    preview('add');
    preview('complete');
    preview('delete');
    expect(g().progress.stepDone).toBe(true);
    expect(g().world.tests.some((t) => t.result === 'pass')).toBe(true);
    g().continueStory();
    expect(g().progress.step).toBe(2);
    g().openFile('index.html');
    g().editBuffer('index.html', g().world.machines.home.repo!.worktree['index.html'].replace('<title>待办清单', '<title>网页标题'));
    expect(g().progress.stepDone).toBe(false);
    g().editBuffer('index.html', g().world.machines.home.repo!.worktree['index.html'].replace('>待办清单</h1>', '>我的作品</h1>'));
    expect(g().progress.stepDone).toBe(true);
    g().continueStory();
    expect(g().progress.step).toBe(3);
    g().answer('p4', 0);
    expect(g().progress.stepDone).toBe(false);
    g().toggleSidebar(true, 'power');
    expect(g().progress.stepDone).toBe(true);
    g().continueStory();
    expect(g().progress.step).toBe(4);
    g().run();
    g().saveFile();
    expect(g().progress.stepDone).toBe(false);
    g().run();
    expect(g().progress.stepDone).toBe(true);
    expect(g().concepts).toContain('save');
    g().continueStory();
    expect(g().ui.modal).toBe('complete');
    expect(g().progress.completed).toContain('prologue');
    g().nextChapter();
    expect(g().progress.chapter).toBe(1);
  });

  it('未保存的输入在停电侧栏预测中显示为会丢失', () => {
    g().openFile('index.html');
    g().editBuffer('index.html', 'changed');
    const p = predict(g().world);
    expect(p.power.find((f) => f.id === 'p-unsaved-index.html')).toBeTruthy();
    expect(p.headline).toContain('没保存');
  });
});

describe('第 1 章：AI 改坏 → 教学重置 → 建立档案室', () => {
  beforeEach(() => resetToChapter(1));

  it('添加报错被记录为测试失败，教学重置恢复文件', () => {
    g().run();
    preview('add', false);
    expect(g().progress.stepDone).toBe(true);
    expect(g().world.tests.some((t) => t.result === 'fail')).toBe(true);
    advance();
    expect(g().progress.step).toBe(1);
    g().aiRequest('fix-add');
    g().run();
    preview('complete', false);
    advance();
    expect(g().progress.step).toBe(2);
    g().openWindow('explorer');
    advance();
    expect(g().progress.step).toBe(3);
    g().copyFolder();
    g().copyFolder();
    g().copyFolder();
    expect(g().world.machines.home.copies.length).toBe(3);
    advance();
    expect(g().progress.step).toBe(4);
    const before = g().world.machines.home.repo!.worktree['app.js'];
    g().teachingReset();
    const after = g().world.machines.home.repo!.worktree['app.js'];
    expect(after).not.toBe(before);
    expect(g().world.machines.home.repo!.worktree['index.html']).toContain('task-input');
    expect(g().world.machines.home.copies.length).toBe(0);
    advance();
    expect(g().progress.step).toBe(5);
    g().openWindow('git');
    g().init();
    expect(g().world.machines.home.repo!.initialized).toBe(true);
    expect(g().progress.stepDone).toBe(true);
    expect(g().concepts).toContain('repository');
  });
});

describe('第 2 章：第一次提交', () => {
  beforeEach(() => resetToChapter(2));

  it('保存两次 → 提交 → 历史 → 三段事故 → 验收', () => {
    g().openFile('style.css');
    g().editBuffer('style.css', g().world.machines.home.repo!.worktree['style.css'].replace('#fffaf0', '#eef5ff'));
    g().saveFile();
    g().editBuffer('style.css', g().world.machines.home.repo!.worktree['style.css'].replace('#eef5ff', '#ddffed'));
    g().saveFile();
    expect(g().progress.stepDone).toBe(true);
    advance();
    expect(g().progress.step).toBe(1);
    g().stage(['style.css', 'index.html', 'app.js']);
    expect(g().progress.stepDone).toBe(false);
    g().commit('可以添加和删除任务了');
    expect(g().progress.stepDone).toBe(true);
    expect(g().concepts).toContain('commit');
    advance();
    expect(g().progress.step).toBe(2);
    g().openWindow('history');
    expect(g().progress.stepDone).toBe(true);
    advance();
    expect(g().progress.step).toBe(3);
    g().toggleSidebar(true);
    for (const s of ['ai', 'disk']) g().toggleExpanded(s);
    expect(g().progress.stepDone).toBe(true);
    advance();
    expect(g().progress.step).toBe(4);
    g().answer('ch02q', 0);
    expect(g().progress.stepDone).toBe(false);
    g().answer('ch02q', 1);
    expect(g().progress.stepDone).toBe(true);
    g().continueStory();
    expect(g().ui.modal).toBe('complete');
  });
});

describe('第 5 章：方向选错时的反馈', () => {
  beforeEach(() => resetToChapter(5));

  it('预览里“没变化也没报错”的操作不计入验收，也不算失败；报错才记失败', () => {
    resetToChapter(0);
    g().run();
    g().onPreviewMessage({ type: 'action', action: 'add', ok: true, changed: false, todos: null });
    expect(g().world.tests.some((t) => t.result === 'fail')).toBe(false);
    expect(g().world.machines.home.lastRun?.actions.add).toBeUndefined();
    g().onPreviewMessage({ type: 'action', action: 'add', ok: false, error: 'TypeError: x', changed: false, todos: null });
    expect(g().world.tests.some((t) => t.result === 'fail')).toBe(true);
    expect(g().world.machines.home.lastRun?.actions.add?.ok).toBe(false);
  });
});

describe('审查者视角：结论按审查者的选择给出', () => {
  beforeEach(() => resetToChapter(9));

  it('作者请求审查时朋友按内容判定；审查者视角下 Approve / Request changes 按选择执行', () => {
    g().createBranch('feature/filter');
    g().aiRequest('implement-filter');
    const r0 = useGame.getState().world.machines.home.repo!;
    g().stage([...new Set([...changes(r0).staged, ...changes(r0).unstaged].map((s) => s.path))]);
    g().commit('实现只看未完成');
    // 直接构造已推送的路线与 PR（这里只验证审查逻辑）
    const w = useGame.getState().world;
    w.remote.branches['feature/filter'] = w.machines.home.repo!.branches['feature/filter'];
    w.remote.commits = { ...w.remote.commits, ...w.machines.home.repo!.commits };
    useGame.setState({ world: w });
    g().push('feature/filter');
    g().createPr({ title: '只看未完成任务', body: 'Closes #1', base: 'main', head: 'feature/filter', linkedIssue: null });
    g().requestReview(1);
    expect(g().world.remote.pullRequests[0].reviews.at(-1)?.state).toBe('changes_requested');
    g().setWebPersona('friend');
    g().requestReview(1, 'approve');
    expect(g().world.remote.pullRequests[0].reviews.at(-1)?.state).toBe('approved');
    g().requestReview(1, 'changes');
    expect(g().world.remote.pullRequests[0].reviews.at(-1)?.state).toBe('changes_requested');
    g().setWebPersona('player');
  });
});

describe('第 5 章：方向选错时的反馈（原）', () => {
  beforeEach(() => resetToChapter(5));

  it('先 Pull 得到解释，再 Push 才完成', () => {
    expect(CHAPTERS[5].steps[0].dialogue.length).toBeGreaterThan(0);
    g().answer('ch05q1', 0);
    expect(g().progress.feedback?.kind).not.toBe('wrong');
    g().pull();
    expect(g().progress.stepDone).toBe(false);
    expect(g().progress.feedback?.kind).toBe('wrong');
    expect(g().progress.feedback?.text).toContain('朋友依然看不到');
    g().push();
    expect(g().progress.stepDone).toBe(true);
    expect(g().concepts).toContain('push');
    void advance;
  });
});

describe('事故演练隔离', () => {
  beforeEach(() => resetToChapter(4));

  it('演练不改变主进度，结果来自实际恢复的文件', () => {
    const before = JSON.stringify(g().world);
    g().drillStart('disk');
    expect(g().drill?.phase).toBe('guess');
    expect(g().drill?.items.length).toBeGreaterThan(0);
    g().drillRun();
    expect(g().drill?.phase).toBe('ran');
    expect(JSON.stringify(g().world)).toBe(before);
    g().drillResult();
    expect(g().drill?.phase).toBe('result');
    expect(g().drill?.results?.length).toBe(g().drill?.items.length);
    g().drillEnd();
    expect(g().drill).toBeNull();
    const parsed = JSON.parse(before) as { machines: { home: { repo: { branches: { main: string } } } } };
    expect(g().world.machines.home.repo!.branches.main).toBe(parsed.machines.home.repo.branches.main);
  });
});
