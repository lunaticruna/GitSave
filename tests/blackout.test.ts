import { expect, it } from 'vitest';
import { DRILL_CHALLENGE, SCENARIOS } from '@/curriculum';
import { applyDisaster, describeSnapshot, drillItems, itemOutcome } from '@/engine/drill';
import { checkoutCommitFiles, createBranch, stageFiles, syncState, writeFiles } from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import { activeMachine, predict, remoteHasCommit } from '@/engine/predictor';
import { commitAll, recordTest } from '@/engine/world';

it('新路线从已上传的节点出发，发布路线和上传新存档是两件事', () => {
  const w = SCENARIOS['branch-vs-fork'].build();
  const m = activeMachine(w);
  const branch = createBranch(m.repo!, 'feature/test');
  if (!branch.ok) throw Error(branch.error);
  m.repo = branch.value;
  expect(syncState(m.repo).ahead).toBe(0);
  expect(predict(w).headline).toContain('尚未发布');
  expect(predict(w).friend.some((f) => f.id === 'f-ahead')).toBe(false);
  expect(remoteHasCommit(w, m.repo.branches.main)).toBe(true);
  const local = commitAll(w, m, '新功能', 'player', { 'README.md': '实验' })!;
  expect(remoteHasCommit(w, local.id)).toBe(false);
  expect(predict(w).sync.ahead).toBe(1);
  expect(predict(w).friend.find((f) => f.id === 'f-ahead')?.text).toContain('新功能');
});

it('换机区分准备区和当前文件，以出事前内容核对所有实际取回的历史', () => {
  const w = SCENARIOS['branch-vs-fork'].build();
  const m = activeMachine(w);
  const path = 'app.js';
  const older = Object.values(w.remote.commits).find((c) => c.seq === 1)!;
  m.repo = stageFiles(writeFiles(m.repo!, { [path]: older.files[path] }), [path]);
  m.repo = writeFiles(m.repo, { [path]: '全新的修改' });
  const disk = applyDisaster(w, 'disk');
  expect(predict(w).disk.find((x) => x.id === 'd-staged-match')?.files).toContain(path);
  expect(predict(w).disk.find((x) => x.id === 'd-saved')?.files).toContain(path);
  const items = drillItems(w, 'disk').filter((i) => i.path === path);
  expect(items).toHaveLength(2);
  expect(itemOutcome(items.find((i) => i.staged)!, disk, 'disk').survived).toBe(true);
  expect(itemOutcome(items.find((i) => !i.staged)!, disk, 'disk').survived).toBe(false);
  expect(items.every((i) => itemOutcome(i, applyDisaster(w, 'power'), 'power').survived)).toBe(true);
});

it('朋友的路线在指定存档之后又更新，仍包含指定存档', () => {
  const w = SCENARIOS['push-vs-pull-b'].build();
  const item = drillItems(w, 'friend').find((i) => i.kind === 'friendlocal')!;
  expect(w.friend.repo!.branches.main).not.toBe(item.commitId);
  expect(itemOutcome(item, w, 'friend').survived).toBe(true);
});

it('AI 改坏后，未测试、测试通过和测试失败分别判定，记录绑定恢复版本', () => {
  const w = DRILL_CHALLENGE.build();
  const item = drillItems(w, 'ai').find((i) => i.commitId)!;
  const after = applyDisaster(w, 'ai');
  const m = activeMachine(after);
  expect(itemOutcome(item, after, 'ai').survived).toBeNull();
  m.repo = checkoutCommitFiles(m.repo!, item.commitId!);
  const hash = hashFiles(m.repo.worktree);
  recordTest(after, hash, 'pass', '通过');
  expect(itemOutcome(item, after, 'ai').survived).toBe(true);
  after.clock++;
  recordTest(after, hash, 'fail', '失败');
  expect(itemOutcome(item, after, 'ai').survived).toBe(false);
});

it('只读标签不计入未保存输入，空电脑不显示已存档或已同步', () => {
  const w = SCENARIOS['clone-vs-pull'].build();
  const p = predict(w);
  expect(p.headline).toContain('还没取得');
  expect(p.checks.some((c) => ['committed', 'pushed'].includes(c.id) && c.done)).toBe(false);
  w.at = 'home';
  const m = activeMachine(w);
  m.editor.buffers = { 'app.js': m.repo!.worktree['app.js'], 'README.md': '尚未保存' };
  expect(describeSnapshot(w).buffers).toEqual(['README.md']);
});

it('配置文件还没被忽略、已暂存或已进本机历史时都没有误导性的快捷操作', () => {
  const w = SCENARIOS['branch-vs-fork'].build();
  const m = activeMachine(w);
  m.repo = writeFiles(m.repo!, { '.env': 'DEMO_ONLY_NOT_A_KEY' });
  for (const staged of [false, true]) {
    if (staged) m.repo = stageFiles(m.repo, ['.env']);
    const p = predict(w);
    expect(p.disk.find((f) => f.id === 'd-sensitive')?.files).toEqual(['.env']);
    expect(p.actions.some((a) => ['stage', 'commit'].includes(a.kind))).toBe(false);
    expect([...p.disk, ...p.ai, ...p.power].some((f) => f.files?.includes('.env') && f.action)).toBe(false);
  }
  commitAll(w, m, '误存配置', 'ai');
  const p = predict(w);
  expect(p.disk.find((f) => f.id === 'd-sensitive-history')?.files).toEqual(['.env']);
  expect(p.actions.some((a) => a.kind === 'push')).toBe(false);
});
