import { describe, expect, it } from 'vitest';
import type { World } from '@/engine/types';
import {
  MAIN,
  changes,
  checkoutCommitFiles,
  cloneRemote,
  commitIndex,
  continueMerge,
  createBranch,
  discardChanges,
  discardFiles,
  fetchFromRemote,
  headCommit,
  headFiles,
  initRepo,
  mergeBranch,
  mergeOnRemote,
  pullFromRemote,
  pushToRemote,
  rebaseBranch,
  resolveConflict,
  revertCommit,
  stageFiles,
  stashPop,
  stashPush,
  switchBranch,
  writeFiles,
  findKnownGood,
} from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import { mergeText } from '@/engine/merge3';
import { buildProject, DEMO_ENV } from '@/data/project';
import { createWorld, commitAll, publishAll, friendClone, friendCommitAndPush, meta } from '@/engine/world';import { predict } from '@/engine/predictor';
import { applyDisaster, drillItems, itemOutcome, DRILL_KINDS } from '@/engine/drill';
import { diffLines } from '@/engine/diff';

const V1 = buildProject();
const V2 = buildProject({ dark: true });
const V3 = buildProject({ dark: true, title: '我的小计划' });

function base(opts: { commits?: number; remote?: boolean; friend?: boolean; access?: boolean } = {}): World {
  const w = createWorld();
  const variants = [V1, V2, V3].slice(0, opts.commits ?? 2);
  w.machines.home.repo = initRepo();
  variants.forEach((files, i) => commitAll(w, w.machines.home, `版本${i + 1}`, 'player', files));
  if (opts.remote) publishAll(w);
  if (opts.friend) friendClone(w);
  if (opts.access === false) w.remote.friendAccess = false;
  return w;
}

function repo(w: World) {
  const r = w.machines.home.repo!;
  return r;
}

describe('status / 准备区与工作区分离', () => {
  it('未跟踪文件与已忽略文件分别标注', () => {
    let w = base({ commits: 1 });
    let r = repo(w);
    r = writeFiles(r, { '草稿.txt': 'x', '.env': DEMO_ENV });
    r = writeFiles(r, { '.gitignore': r.worktree['.gitignore'] + '.env\n' });
    const cs = changes(r);
    expect(cs.untracked.map((s) => s.path)).toEqual(['草稿.txt']);
    expect(cs.ignored.map((s) => s.path)).toContain('.env');
    expect(cs.unstaged.map((s) => s.path)).toContain('.gitignore');
    w.machines.home.repo = r;
  });

  it('暂存 A 后又改成 B 并保存：提交只记录 A，B 留在工作台；上传后换机能拿到 A', () => {
    const w = base({ commits: 1, remote: true });
    let r = repo(w);
    const a = V1['style.css'] + '\n/* A */\n';
    const b = V1['style.css'] + '\n/* B */\n';
    r = writeFiles(r, { 'style.css': a });
    r = stageFiles(r, ['style.css']);
    r = writeFiles(r, { 'style.css': b });
    let cs = changes(r);
    expect(cs.staged.map((s) => s.path)).toEqual(['style.css']);
    expect(cs.unstaged.map((s) => s.path)).toEqual(['style.css']);
    const c = commitIndex(r, '版本 A', 'player', meta(w));
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    r = c.value.repo;
    expect(r.commits[c.value.commit.id].files['style.css']).toBe(a);
    expect(r.worktree['style.css']).toBe(b);
    cs = changes(r);
    expect(cs.staged).toHaveLength(0);
    expect(cs.unstaged.map((s) => s.path)).toEqual(['style.css']);
    // 上传后换机
    const pushed = pushToRemote(r, w.remote, MAIN);
    expect(pushed.ok).toBe(true);
    const clone = cloneRemote(pushed.remote);
    expect(clone.worktree['style.css']).toBe(a);
    expect(clone.worktree['style.css']).not.toBe(b);
  });
});

describe('同步方向', () => {
  it('Push 之后云端更新，电脑原件仍在', () => {
    const w = base({ commits: 2, remote: true });
    commitAll(w, w.machines.home, '新功能', 'player', { 'app.js': V1['app.js'] + '\n// x\n' });
    let r = repo(w);
    const before = { ...r.worktree };
    const local = headCommit(r)!.id;
    const pushed = pushToRemote(r, w.remote, MAIN);
    expect(pushed.ok).toBe(true);
    expect(pushed.remote.branches[MAIN]).toBe(local);
    expect(pushed.repo.worktree).toEqual(before);
    expect(pushed.repo.worktree['app.js']).toBe(r.worktree['app.js']);
  });

  it('Fetch 只更新“上次查到的云端情况”，工作台不动', () => {
    const w = base({ commits: 2, remote: true });
    const before = { ...repo(w).worktree };
    const beforeHead = headCommit(repo(w))!.id;
    friendCommitAndPush(w, '朋友的修复', { 'app.js': V2['app.js'] + '\n// fix\n' });
    const f = fetchFromRemote(repo(w), w.remote);
    expect(f.updated).toEqual([MAIN]);
    expect(f.repo.tracking['origin/main']).toBe(w.remote.branches[MAIN]);
    expect(f.repo.worktree).toEqual(before);
    expect(headCommit(f.repo)!.id).toBe(beforeHead);
    const p = predict({ ...w, machines: { ...w.machines, home: { ...w.machines.home, repo: f.repo } } });
    expect(p.sync.behind).toBe(1);
    expect(p.friend.find((x) => x.id === 'f-behind')).toBeTruthy();
  });

  it('Pull 快进后工作台更新到云端版本', () => {
    const w = base({ commits: 2, remote: true });
    const friendCommit = friendCommitAndPush(w, '朋友的修复', { 'app.js': V2['app.js'] + '\n// fix\n' });
    const pulled = pullFromRemote(repo(w), w.remote, 'player', meta(w));
    expect(pulled.kind).toBe('ff');
    if (pulled.kind !== 'ff') return;
    expect(friendCommit?.seq).toBe(3);
    expect(w.seq).toBe(3);
    expect(pulled.repo.worktree['app.js']).toContain('// fix');
    expect(pulled.repo.commits[pulled.commit.id]).toBeTruthy();
    expect(friendCommit).toBeTruthy();
  });

  it('分叉时推送被拒绝；先整合再推送成功', () => {
    const w = base({ commits: 2, remote: true });
    commitAll(w, w.machines.home, '我的本地提交', 'player', { 'README.md': 'local\n' });
    friendCommitAndPush(w, '朋友的提交', { 'app.js': V2['app.js'] + '\n// friend\n' });
    let r = repo(w);
    const rejected = pushToRemote(r, w.remote, MAIN);
    expect(rejected.ok).toBe(false);
    if (rejected.ok) return;
    expect(rejected.reason).toBe('non-ff');
    expect(w.remote.branches[MAIN]).not.toBe(headCommit(r)!.id);
    const pulled = pullFromRemote(r, w.remote, 'player', meta(w));
    expect(pulled.kind).toBe('merge');
    if (pulled.kind !== 'merge') return;
    expect(pulled.commit.parents).toHaveLength(2);
    const pushed = pushToRemote(pulled.repo, w.remote, MAIN);
    expect(pushed.ok).toBe(true);
    expect(pushed.remote.branches[MAIN]).toBe(pulled.commit.id);
  });

  it('云端合并后本机尚未拉取：云端已更新，本机正式版仍旧', () => {
    const w = base({ commits: 2, remote: true });
    const created = createBranch(repo(w), 'feature/x');
    if (!created.ok) return;
    w.machines.home.repo = created.value;
    commitAll(w, w.machines.home, '功能', 'player', { 'app.js': V2['app.js'] + '\n// feature\n' });
    const featureHead = headCommit(repo(w))!.id;
    const back = switchBranch(repo(w), MAIN);
    if (!back.ok) return;
    w.machines.home.repo = back.value;
    const localMain = headCommit(back.value)!.id;
    // 云端：朋友在 main 上推了一个提交，功能分支也被上传，然后在网页上合并
    friendCommitAndPush(w, '朋友的改动', { 'README.md': 'friend\n' });
    w.remote.branches['feature/x'] = featureHead;
    w.remote.commits[featureHead] = repo(w).commits[featureHead];
    const merged = mergeOnRemote(w.remote, 'feature/x', MAIN, 'player', meta(w), 'Merge pull request #1');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.kind).toBe('merge');
    w.remote = merged.value.remote;
    expect(w.remote.branches[MAIN]).not.toBe(localMain);
    expect(repo(w).branches[MAIN]).toBe(localMain);
    expect(w.remote.commits[w.remote.branches[MAIN]].files['app.js']).toContain('// feature');
    expect(repo(w).worktree['app.js']).not.toContain('// feature');
    // 本机没 Fetch 过：预测器只能说“上次检查”的旧情况
    const p = predict(w);
    expect(p.sync.behind).toBe(0);
    expect(p.lastChecked).toBe('刚刚');
    expect(p.friend.find((f) => f.id === 'f-local')?.text ?? '').toContain('朋友的');
    // Fetch 之后才能看到云端的真实进展
    const f = fetchFromRemote(repo(w), w.remote);
    const p2 = predict({ ...w, machines: { ...w.machines, home: { ...w.machines.home, repo: f.repo } } });
    expect(p2.sync.behind).toBe(3);
    expect(p2.sync.diverged).toBe(false);
  });
});

describe('分支、合并、变基、回退', () => {
  it('分支从同一节点出发，切换保护会覆盖的修改', () => {
    const w = base({ commits: 2, remote: true });
    const created = createBranch(repo(w), 'feature/dark-mode');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    w.machines.home.repo = created.value;
    let r = created.value;
    expect(r.branches['feature/dark-mode']).toBe(r.branches[MAIN]);
    commitAll(w, w.machines.home, '改标题', 'player', V3);
    r = repo(w);
    expect(headCommit(r)!.message).toBe('改标题');
    const dirty = writeFiles(r, { 'app.js': r.worktree['app.js'] + '\n// dirty\n' });
    const refused = switchBranch(dirty, MAIN);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toContain('覆盖');
    const clean = switchBranch(r, MAIN);
    expect(clean.ok).toBe(true);
    if (clean.ok) {
      expect(clean.value.worktree['app.js']).toBe(V2['app.js']);
      expect(headCommit(clean.value)!.message).toBe('版本2');
    }
  });

  it('Revert 追加抵消提交，旧记录仍在', () => {
    const w = base({ commits: 2 });
    const bad = commitAll(w, w.machines.home, '改坏的版本', 'ai', { 'app.js': 'throw new Error("x")' })!;
    const r = repo(w);
    const rv = revertCommit(r, bad.id, 'player', meta(w));
    expect(rv.ok).toBe(true);
    if (!rv.ok) return;
    expect(rv.value.repo.commits[bad.id]).toBeTruthy();
    expect(rv.value.commit.message).toContain('Revert');
    expect(rv.value.repo.worktree['app.js']).toBe(V2['app.js']);
    expect(rv.value.repo.branches[MAIN]).toBe(rv.value.commit.id);
  });

  it('Rebase 给独有修改新编号，最终文件与 Merge 相同', () => {
    const w = base({ commits: 2 });
    let r = repo(w);
    const br = createBranch(r, 'feature');
    if (!br.ok) return;
    commitAll(w, w.machines.home, '我的功能', 'player', { 'README.md': 'feature\n' });
    commitAll(w, w.machines.home, '我的功能2', 'player', { 'README.md': 'feature2\n' });
    const featureId = headCommit(repo(w))!.id;
    const sw = switchBranch(repo(w), MAIN);
    if (!sw.ok) return;
    w.machines.home.repo = sw.value;
    commitAll(w, w.machines.home, '主线修复', 'player', { 'app.js': V2['app.js'] + '\n// main\n' });
    const mainId = headCommit(repo(w))!.id;
    // Merge 副本
    const swFeature = switchBranch(repo(w), 'feature');
    if (!swFeature.ok) return;
    const mergeRepo = swFeature.value;
    const merged = mergeBranch(mergeRepo, MAIN, 'player', meta(w));
    expect(merged.kind).toBe('merge');
    if (merged.kind !== 'merge') return;
    const rebased = rebaseBranch(mergeRepo, MAIN, meta(w));
    expect(rebased.kind).toBe('ok');
    if (rebased.kind !== 'ok') return;
    expect(rebased.commits.map((c) => c.message)).toEqual(['我的功能', '我的功能2']);
    expect(new Set(rebased.commits.map((c) => c.seq)).size).toBe(2);
    expect(new Set(rebased.commits.map((c) => c.id)).has(featureId)).toBe(false);
    expect(headCommit(rebased.repo)!.files['README.md']).toBe(merged.commit.files['README.md']);
    expect(headCommit(rebased.repo)!.files['app.js']).toBe(merged.commit.files['app.js']);
    expect(headCommit(rebased.repo)!.parents).toHaveLength(1);
    expect(rebased.repo.branches[MAIN]).toBe(mainId);
  });

  it('冲突：并排展示并解决后继续完成合并', () => {
    const w = base({ commits: 2, remote: true });
    const ours = buildProject({ dark: true, title: '我的小计划' });
    commitAll(w, w.machines.home, '我的标题', 'player', ours);
    friendCommitAndPush(w, '朋友的标题', buildProject({ dark: true, title: '今日任务' }));
    const pulled = pullFromRemote(repo(w), w.remote, 'player', meta(w));
    expect(pulled.kind).toBe('conflict');
    if (pulled.kind !== 'conflict') return;
    expect(pulled.conflicts).toContain('index.html');
    expect(pulled.repo.worktree['index.html']).toContain('<<<<<<<');
    let r = resolveConflict(pulled.repo, 'index.html', buildProject({ dark: true, title: '今天的小计划' })['index.html']);
    for (const c of pulled.conflicts) if (c !== 'index.html') r = resolveConflict(r, c, ours[c]);
    const cont = commitIndex(r, 'x', 'player', meta(w));
    expect(cont.ok).toBe(false); // 仍处于合并中，需走 continueMerge
    const done = continueMerge(r, '合并标题', 'player', meta(w));
    expect(done.ok).toBe(true);
    if (done.ok) expect(headFiles(done.value.repo)['index.html']).toContain('今天的小计划');
  });

  it('Stash 默认不收未跟踪文件；取回后修改回到工作台、不恢复准备区状态；新文件回来时已放进准备区', () => {
    const w = base({ commits: 1 });
    let r = repo(w);
    r = writeFiles(r, { 'app.js': r.worktree['app.js'] + '\n// half\n', '新文件.txt': 'new' });
    r = stageFiles(r, ['app.js']);
    const st = stashPush(r, 'half', false, w.clock);
    expect(st.ok).toBe(true);
    if (!st.ok) return;
    expect(st.value.repo.worktree['app.js']).toBe(V1['app.js']);
    expect(st.value.repo.worktree['新文件.txt']).toBe('new');
    expect(st.value.entry.includesUntracked).toBe(false);
    const pop = stashPop(st.value.repo);
    expect(pop.ok).toBe(true);
    if (!pop.ok) return;
    expect(pop.value.worktree['app.js']).toContain('// half');
    // git stash pop 的默认行为：之前放进准备区的修改取回后是“工作台修改”，不再是准备区内容
    const cs = changes(pop.value);
    expect(cs.staged.map((s) => s.path)).toEqual([]);
    expect(cs.unstaged.map((s) => s.path)).toEqual(['app.js']);
    // 含未跟踪文件收纳时，新文件取回后以“已放进准备区”的形式回来（与 git stash pop 一致）
    const withNew = writeFiles(st.value.repo, { '新文件.txt': 'new' });
    const st3 = stashPush(withNew, 'all', true, 3);
    if (!st3.ok) return;
    expect(st3.value.repo.worktree['新文件.txt']).toBeUndefined();
    const pop3 = stashPop(st3.value.repo);
    if (!pop3.ok) return;
    expect(pop3.value.worktree['新文件.txt']).toBe('new');
    expect(changes(pop3.value).staged.map((s) => s.path)).toEqual(['新文件.txt']);
  });

  it('合并冲突时保留未提交的本地修改；冲突标记使用 HEAD', () => {
    const w = base({ commits: 1 });
    const br = createBranch(repo(w), 'feature');
    if (!br.ok) return;
    w.machines.home.repo = br.value;
    commitAll(w, w.machines.home, '朋友改标题', 'friend', { 'index.html': V1['index.html'].replace('待办清单', '今日任务') });
    const back = switchBranch(repo(w), MAIN);
    if (!back.ok) return;
    w.machines.home.repo = back.value;
    commitAll(w, w.machines.home, '我改标题', 'player', { 'index.html': V1['index.html'].replace('待办清单', '我的小计划') });
    // 一处未提交、与冲突无关的本地修改
    w.machines.home.repo = writeFiles(w.machines.home.repo!, { 'README.md': 'local uncommitted\n' });
    const m = mergeBranch(repo(w), 'feature', 'player', meta(w));
    expect(m.kind).toBe('conflict');
    if (m.kind !== 'conflict') return;
    expect(m.conflicts).toEqual(['index.html']);
    expect(m.repo.worktree['README.md']).toBe('local uncommitted\n');
    expect(changes(m.repo).unstaged.map((s) => s.path)).toEqual(['README.md']);
    // 冲突文件在 status 里是“未合并”，不再同时报成“准备区删除”
    expect(changes(m.repo).conflicted.map((s) => s.path)).toEqual(['index.html']);
    expect(changes(m.repo).staged).toEqual([]);
    expect(m.repo.worktree['index.html']).toContain('<<<<<<< HEAD');
    expect(m.repo.worktree['index.html']).toContain('>>>>>>> feature');
    // 与冲突文件相关的本地修改会被拒绝（真实 Git：Your local changes would be overwritten by merge）
    const w2 = base({ commits: 1 });
    const b2 = createBranch(repo(w2), 'feature');
    if (!b2.ok) return;
    w2.machines.home.repo = b2.value;
    commitAll(w2, w2.machines.home, '朋友改标题', 'friend', { 'index.html': V1['index.html'].replace('待办清单', '今日任务') });
    const back2 = switchBranch(w2.machines.home.repo!, MAIN);
    if (!back2.ok) return;
    w2.machines.home.repo = back2.value;
    commitAll(w2, w2.machines.home, '我改标题', 'player', { 'index.html': V1['index.html'].replace('待办清单', '我的小计划') });
    w2.machines.home.repo = writeFiles(w2.machines.home.repo!, { 'index.html': 'totally local\n' });
    const m2 = mergeBranch(w2.machines.home.repo!, 'feature', 'player', meta(w2));
    expect(m2.kind).toBe('error');
  });

  it('Discard changes（GitHub Desktop 语义）：取消暂存 + 恢复工作台；新文件直接删除', () => {
    const w = base({ commits: 1 });
    let r = repo(w);
    r = writeFiles(r, { 'style.css': r.worktree['style.css'] + '\n/* A */\n' });
    r = stageFiles(r, ['style.css']);
    r = writeFiles(r, { 'style.css': r.worktree['style.css'] + '\n/* B */\n', '草稿.txt': 'draft' });
    let cs = changes(r);
    expect(cs.staged.map((s) => s.path)).toEqual(['style.css']);
    expect(cs.unstaged.map((s) => s.path)).toEqual(['style.css']);
    // 命令行 git restore <file>：只恢复工作台，准备区里的 A 保留
    const restored = discardFiles(r, ['style.css']);
    expect(restored.worktree['style.css']).toBe(restored.index['style.css']);
    expect(changes(restored).staged.map((s) => s.path)).toEqual(['style.css']);
    // GitHub Desktop 的 Discard changes：准备区里的那部分也一起放弃
    const d = discardChanges(r, ['style.css', '草稿.txt']);
    expect(d.worktree['style.css']).toBe(V1['style.css']);
    expect(d.index['style.css']).toBe(V1['style.css']);
    cs = changes(d);
    expect(cs.staged).toEqual([]);
    expect(cs.unstaged).toEqual([]);
    expect(cs.untracked).toEqual([]);
    expect(d.worktree['草稿.txt']).toBeUndefined();
  });

  it('GitHub 网页合并 PR 总是产生合并提交（即使能快进）', () => {
    const w = base({ commits: 1, remote: true });
    const baseHead = repo(w).branches[MAIN];
    commitAll(w, w.machines.home, '功能', 'player', { 'README.md': 'feature\n' });
    const featureHead = headCommit(repo(w))!.id;
    w.remote.branches['feature/x'] = featureHead;
    w.remote.commits[featureHead] = repo(w).commits[featureHead];
    const merged = mergeOnRemote(w.remote, 'feature/x', MAIN, 'player', meta(w), 'Merge pull request #1 from player/feature/x');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.kind).toBe('merge');
    expect(merged.value.commit?.parents).toEqual([baseHead, featureHead]);
  });
});

describe('停电预测器', () => {
  it('只读：预测不改变世界', () => {
    const w = base({ commits: 2, remote: true });
    const snapshot = JSON.stringify(w);
    predict(w);
    expect(JSON.stringify(w)).toBe(snapshot);
  });

  it('输入了新标题尚未保存：重启丢失新输入，原文件保留', () => {
    const w = base({ commits: 1 });
    w.machines.home.editor = { open: 'index.html', buffers: { 'index.html': V1['index.html'].replace('待办清单', '新标题') } };
    const p = predict(w);
    const lost = p.power.find((f) => f.id === 'p-unsaved-index.html');
    expect(lost).toBeTruthy();
    expect(lost!.text).toContain('index.html');
    expect(w.machines.home.repo!.worktree['index.html']).toBe(V1['index.html']);
  });

  it('已保存未提交：重启仍在，换机无法从云端找回', () => {
    const w = base({ commits: 1, remote: true });
    let r = repo(w);
    r = writeFiles(r, { 'style.css': r.worktree['style.css'] + '\n/* saved */\n' });
    w.machines.home.repo = r;
    const p = predict(w);
    expect(p.power.find((f) => f.id === 'p-saved')?.tone).toBe('ok');
    expect(p.disk.find((f) => f.id === 'd-saved')?.tone).toBe('warn');
  });

  it('本地多一次提交未上传：本机可找到，朋友网页看不到', () => {
    const w = base({ commits: 2, remote: true, friend: true });
    const c = commitAll(w, w.machines.home, '增加深色模式', 'player', V3)!;
    const p = predict(w);
    expect(p.sync.ahead).toBe(1);
    expect(p.friend.find((f) => f.id === 'f-ahead')?.text).toContain(`#${c.seq}`);
    expect(p.disk.find((f) => f.id === 'd-localonly')).toBeTruthy();
  });

  it('功能分支已上传尚未合并：换机可取得功能分支，正式版仍旧', () => {
    const w = base({ commits: 2, remote: true });
    const created = createBranch(repo(w), 'feature/dark-mode');
    if (!created.ok) return;
    w.machines.home.repo = created.value;
    commitAll(w, w.machines.home, '深色模式', 'player', V3);
    const pushed = pushToRemote(repo(w), w.remote, 'feature/dark-mode');
    expect(pushed.ok).toBe(true);
    w.remote = pushed.remote;
    w.machines.home.repo = pushed.repo;
    const p = predict(w);
    expect(p.friend.find((f) => f.id === 'f-default')).toBeTruthy();
    const clone = cloneRemote(w.remote);
    expect(clone.branches['feature/dark-mode']).toBeTruthy();
    expect(clone.commits[clone.branches[MAIN]].files['index.html']).toBe(V2['index.html']);
    expect(clone.commits[clone.branches['feature/dark-mode']].files['index.html']).toBe(V3['index.html']);
  });

  it('朋友上传后我只做了 Fetch：已查到新记录，运行效果没变', () => {
    const w = base({ commits: 2, remote: true });
    friendCommitAndPush(w, '朋友的修复', { 'app.js': V2['app.js'] + '\n// fix\n' });
    const f = fetchFromRemote(repo(w), w.remote);
    w.machines.home.repo = f.repo;
    const p = predict(w);
    expect(p.sync.behind).toBe(1);
    expect(p.sync.ahead).toBe(0);
    expect(w.machines.home.repo!.worktree['app.js']).toBe(V2['app.js']);
  });

  it('双方提交数相同但内容分叉：提示两边都有独立修改', () => {
    const w = base({ commits: 2, remote: true });
    commitAll(w, w.machines.home, '我的', 'player', { 'README.md': 'me\n' });
    friendCommitAndPush(w, '朋友的', { 'app.js': V2['app.js'] + '\n// friend\n' });
    const f = fetchFromRemote(repo(w), w.remote);
    w.machines.home.repo = f.repo;
    const p = predict(w);
    expect(p.sync.ahead).toBe(1);
    expect(p.sync.behind).toBe(1);
    expect(p.sync.diverged).toBe(true);
    expect(p.friend.find((x) => x.id === 'f-diverged')).toBeTruthy();
    expect(p.headline).toContain('两边都有新修改');
  });

  it('新存档测试失败旧存档通过：指向上次验收通过的版本并保留故障说明', () => {
    const w = base({ commits: 2, remote: true });
    const good = headCommit(repo(w))!;
    w.tests.push({ hash: hashFiles(good.files), result: 'pass', detail: '添加、完成、删除都正常', at: 1 });
    const bad = commitAll(w, w.machines.home, '增加深色模式', 'ai', buildProject({ dark: true, brokenAdd: true }))!;
    w.tests.push({ hash: hashFiles(bad.files), result: 'fail', detail: '添加按钮报错 TypeError', at: 2 });
    const p = predict(w);
    const goodFinding = p.ai.find((f) => f.id === 'ai-good');
    expect(goodFinding?.text).toContain(`#${good.seq}`);
    expect(p.ai.find((f) => f.id === 'ai-headfail')?.text).toContain('TypeError');
    expect(findKnownGood(repo(w), w.tests)!.id).toBe(good.id);
  });

  it('未跟踪 / 忽略文件 / Stash 分别标注本机独有，且不建议上传密钥', () => {
    const w = base({ commits: 2, remote: true });
    let r = repo(w);
    r = writeFiles(r, { '草稿.txt': 'x', '.env': DEMO_ENV, '.gitignore': r.worktree['.gitignore'] + '.env\n' });
    r = stageFiles(r, ['.gitignore']);
    const c = commitIndex(r, '忽略 env', 'player', meta(w));
    if (c.ok) r = c.value.repo;
    const st = stashPush(writeFiles(r, { 'app.js': r.worktree['app.js'] + '\n// s\n' }), 'wip', false, w.clock);
    if (st.ok) r = st.value.repo;
    w.machines.home.repo = r;
    const p = predict(w);
    expect(p.disk.find((f) => f.id === 'd-untracked')?.files).toContain('草稿.txt');
    expect(p.disk.find((f) => f.id === 'd-ignored')?.text).toContain('妥善保管');
    expect(p.disk.find((f) => f.id === 'd-ignored')?.action).toBeUndefined();
    expect(p.disk.find((f) => f.id === 'd-stash')).toBeTruthy();
    const allActions = JSON.stringify(p.actions);
    expect(allActions).not.toMatch(/上传.*\.env|\.env.*上传/);
  });

  it('朋友无权访问私有项目：即使已上传也不能宣称朋友可见', () => {
    const w = base({ commits: 2, remote: true, access: false });
    const p = predict(w);
    expect(p.friend.find((f) => f.id === 'f-noaccess')).toBeTruthy();
    expect(p.friend.find((f) => f.id === 'f-web')).toBeUndefined();
    const items = drillItems(w, 'friend');
    const after = applyDisaster(w, 'friend');
    const seeFirst = items.find((i) => i.kind === 'commit');
    if (seeFirst) expect(itemOutcome(seeFirst, after, 'friend').survived).toBe(false);
  });
});

describe('事故演练', () => {
  it('演练在隔离副本上进行，不改变主进度；结果从恢复文件得出', () => {
    const w = base({ commits: 2, remote: true, friend: true });
    const local = commitAll(w, w.machines.home, '本地存档', 'player', { 'README.md': 'local\n' })!;
    w.machines.home.editor = { open: 'index.html', buffers: { 'index.html': 'edited' } };
    w.machines.home.todos.push({ id: 1, text: 't', done: false });
    const snapshot = JSON.stringify(w);
    for (const kind of DRILL_KINDS) {
      const after = applyDisaster(w, kind);
      expect(JSON.stringify(w)).toBe(snapshot);
      if (kind === 'disk') {
        const machine = after.machines.home;
        expect(machine.repo!.commits[local.id]).toBeUndefined();
        expect(machine.repo!.commits[Object.keys(machine.repo!.commits)[0]]).toBeTruthy();
        expect(machine.editor.buffers).toEqual({});
        expect(machine.todos).toEqual([]);
      }
      if (kind === 'power') {
        expect(after.machines.home.editor.buffers).toEqual({});
        expect(after.machines.home.repo!.worktree).toEqual(w.machines.home.repo!.worktree);
      }
    }
    const items = drillItems(w, 'disk');
    const after = applyDisaster(w, 'disk');
    const localItem = items.find((i) => i.commitId === local.id);
    expect(localItem).toBeTruthy();
    expect(itemOutcome(localItem!, after, 'disk').survived).toBe(false);
    const remoteItem = items.find((i) => i.commitId && i.commitId !== local.id);
    expect(itemOutcome(remoteItem!, after, 'disk').survived).toBe(true);
    const bufItem = items.find((i) => i.kind === 'buffer');
    expect(itemOutcome(bufItem!, after, 'power').survived).toBe(false);
  });

  it('AI 改坏演练：能从通过测试的存档恢复并得到可用文件', () => {
    const w = base({ commits: 2, remote: true });
    const good = headCommit(repo(w))!;
    w.tests.push({ hash: hashFiles(good.files), result: 'pass', detail: 'ok', at: 1 });
    const items = drillItems(w, 'ai');
    const after = applyDisaster(w, 'ai');
    expect(after.machines.home.repo!.worktree['app.js']).toContain('null');
    const goodItem = items.find((i) => i.commitId === good.id)!;
    expect(itemOutcome(goodItem, after, 'ai').survived).toBe(true);
    const restored = checkoutCommitFiles(after.machines.home.repo!, good.id);
    expect(restored.worktree).toEqual(good.files);
  });
});

describe('三方合并与差异', () => {
  it('同一行两边改成不同内容 → 冲突；不同行 → 自动合并', () => {
    const baseText = 'a\nb\nc\n';
    const c = mergeText(baseText, 'A\nb\nc\n', 'a\nb\nC\n', { ours: 'main', theirs: 'feature' });
    expect(c.hasConflict).toBe(false);
    expect(c.text).toBe('A\nb\nC\n');
    const d = mergeText(baseText, 'A\nb\nc\n', 'X\nb\nc\n', { ours: 'main', theirs: 'feature' });
    expect(d.hasConflict).toBe(true);
    expect(d.text).toContain('<<<<<<< main');
  });
  it('diff 带加减号', () => {
    const lines = diffLines('x\ny\n', 'x\nz\n');
    expect(lines.some((l) => l.type === 'del' && l.text === 'y')).toBe(true);
    expect(lines.some((l) => l.type === 'add' && l.text === 'z')).toBe(true);
  });
});
