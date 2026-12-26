// 可玩的事故演练：在 World 的隔离副本上模拟事故，结果从实际恢复出来的文件/提交得出。
// “回到演练前”是游戏才有的教学能力，真实电脑没有。

import type { Commit, World } from './types';
import { activeMachine, remoteHasCommit, unsavedBuffers } from './predictor';
import { changes, cloneRemote, headId, reachable, writeFiles, testResultFor } from './git';
import { hashFiles } from './hash';
import { breakAppJs } from '@/data/project';
import { newMachine } from './world';

export type DrillKind = 'power' | 'disk' | 'ai' | 'friend';
export type ItemKind = 'buffer' | 'file' | 'untracked' | 'ignored' | 'commit' | 'todo' | 'stash' | 'friendlocal';

export interface DrillItem {
  id: string;
  kind: ItemKind;
  label: string;
  hint: string;
  path?: string;
  /** 创建题目时固定内容，避免后续把换机取回的旧文件当成原来的修改。 */
  original?: string;
  staged?: boolean;
  commitId?: string;
  branch?: string;
}

export interface DrillOutcome {
  /** null 表示证据不足，不能按猜错计分。 */
  survived: boolean | null;
  note: string;
}

export const DRILL_KINDS: DrillKind[] = ['power', 'disk', 'ai', 'friend'];

export const DRILL_INFO: Record<DrillKind, { title: string; short: string; question: string; intro: string; realWorld: string }> = {
  power: {
    title: '突然停电，重启这台电脑',
    short: '停电重启',
    question: '重启后，下面哪些东西还在？',
    intro: '假设：编辑器关闭了自动保存；断电后硬盘完好，已写入的文件仍在。',
    realWorld: '真实软件的自动恢复可能找回部分未保存的输入；正在保存时断电也可能损坏文件。',
  },
  disk: {
    title: '硬盘坏了，换一台电脑',
    short: '换电脑',
    question: '在新电脑上从模拟 GitHub 重新取得项目后，哪些东西还能回来？',
    intro: '假设没有其它备份，只能从模拟 GitHub 重新 Clone。不会偷偷带入本机文件。',
    realWorld: '真实环境里可能还有其它备份、同事电脑上的副本或部署平台的产物。',
  },
  ai: {
    title: 'AI 把文件改坏了',
    short: 'AI 改坏',
    question: 'AI 把 app.js 改坏了。恢复到哪个存档之后，应用还能正常使用？还有哪些东西会失去？',
    intro: '演练会在隔离副本上让 AI 真的改坏 app.js，你可以实际恢复到某个存档并运行验证。',
    realWorld: '“能用的版本”取决于测试记录；最新提交不一定可用。恢复会用存档覆盖工作台，未存档的修改会丢。',
  },
  friend: {
    title: '朋友打开 GitHub 和他的电脑',
    short: '朋友视角',
    question: '朋友能看到哪些存档？他电脑上的版本更新了吗？',
    intro: '这是一个观察演练：结果按项目权限、云端路线和朋友电脑的实际状态判断。',
    realWorld: '真实 GitHub 上，可见性由权限决定，对方电脑的版本取决于他最后一次 Pull 的时间。',
  },
};

const fmt = (c: Commit | null) => (c ? `#${c.seq}「${c.message}」` : '（空）');

export function drillItems(world: World, kind: DrillKind): DrillItem[] {
  const m = activeMachine(world);
  const repo = m.repo;
  const items: DrillItem[] = [];
  const unsaved = unsavedBuffers(m);
  const cs = repo ? changes(repo) : null;
  const savedUncommitted = cs ? cs.unstaged.map((s) => s.path) : [];
  const untracked = cs ? cs.untracked.map((s) => s.path) : Object.keys(repo?.worktree ?? {});
  const ignored = cs ? cs.ignored.map((s) => s.path) : [];
  const staged = cs?.staged.map((s) => s.path) ?? [];
  const dirty = [...new Set([...savedUncommitted, ...staged])];

  if (kind === 'friend') {
    const access = world.remote.visibility === 'public' || world.remote.friendAccess;
    if (repo?.initialized) {
      const seen = new Set<string>();
      for (const id of Object.values(repo.branches)) {
        for (const c of [...reachable(repo, id)].map((x) => repo.commits[x]).filter(Boolean).sort((a, b) => a.seq - b.seq)) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          items.push({ id: `see-${c.id}`, kind: 'commit', label: `朋友能在 GitHub 网页上看到 ${fmt(c)}`, hint: access ? '看它有没有上传到云端' : '先看权限', commitId: c.id });
        }
      }
      for (const [b, id] of Object.entries(repo.branches)) {
        items.push({ id: `fl-${b}`, kind: 'friendlocal', label: `朋友电脑上的「${b}」已经包含 ${fmt(repo.commits[id])}`, hint: '看他有没有 Pull', branch: b, commitId: id });
      }
    }
    if (m.todos.length) items.push({ id: 'todo', kind: 'todo', label: `你输入的 ${m.todos.length} 条待办，朋友能看到`, hint: '待办存在哪里？' });
    if (!items.length) items.push({ id: 'none', kind: 'commit', label: '这台电脑上还没有任何存档', hint: '还没有可比较的内容', commitId: undefined });
    return items;
  }

  if (kind === 'ai') {
    if (repo?.initialized && headId(repo)) {
      const seen = new Set<string>();
      const queue = [headId(repo)!];
      const list: Commit[] = [];
      while (queue.length) {
        const id = queue.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const c = repo.commits[id];
        if (!c) continue;
        list.push(c);
        for (const p of c.parents) queue.push(p);
      }
      list.sort((a, b) => b.seq - a.seq);
      for (const c of list.slice(0, 6)) {
        items.push({ id: `c-${c.id}`, kind: 'commit', label: `恢复到 ${fmt(c)} 后，应用能正常添加、完成、删除`, hint: '哪个版本有测试通过记录？', commitId: c.id });
      }
    }
    if (dirty.length) items.push({ id: 'dirty', kind: 'file', label: `还没存档的修改（${dirty.join('、')}）在恢复后还能保留`, hint: '恢复会用存档覆盖工作台' });
    if (!items.length) items.push({ id: 'none', kind: 'commit', label: '这台电脑上还没有任何存档和修改', hint: 'AI 改坏就没有可恢复的版本', commitId: undefined });
    return items;
  }

  for (const f of unsaved) items.push({ id: `buf-${f}`, kind: 'buffer', label: `编辑器里「${f}」未保存的输入`, hint: '输入只在编辑器里，还是已经写进文件？', path: f });
  for (const f of savedUncommitted) {
    const original = repo?.worktree[f];
    items.push({ id: `file-${f}`, kind: 'file', label: original === undefined ? `工作台中删除「${f}」的操作` : `已保存到「${f}」的修改（还没存档）`, hint: '保存在硬盘 ≠ 进入存档', path: f, original });
  }
  for (const f of staged) {
    const original = repo?.index[f];
    items.push({ id: `stage-${f}`, kind: 'file', label: original === undefined ? `准备区中删除「${f}」的操作` : `准备区里「${f}」的这一版内容`, hint: '准备区和工作台里的内容可能不同', path: f, original, staged: true });
  }
  for (const f of untracked) items.push({ id: `un-${f}`, kind: 'untracked', label: `新文件「${f}」（未跟踪）`, hint: '它进入过存档吗？', path: f });
  if (kind === 'disk') for (const f of ignored) items.push({ id: `ig-${f}`, kind: 'ignored', label: `被忽略的文件「${f}」`, hint: '忽略规则让它不进存档；这可能是对的', path: f });
  if (repo?.initialized) {
    const seen = new Set<string>();
    const commits: Commit[] = [];
    for (const id of Object.values(repo.branches)) {
      for (const c of [...reachable(repo, id)].map((x) => repo.commits[x]).filter(Boolean)) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        commits.push(c);
      }
    }
    commits.sort((a, b) => a.seq - b.seq);
    for (const c of commits) items.push({ id: `c-${c.id}`, kind: 'commit', label: `存档 ${fmt(c)}`, hint: '它有没有上传到云端？', commitId: c.id });
  }
  if (m.todos.length) items.push({ id: 'todo', kind: 'todo', label: `浏览器里的 ${m.todos.length} 条待办`, hint: '待办数据存在哪里？' });
  if (repo?.stashes.length) for (const s of repo.stashes) items.push({ id: `st-${s.id}`, kind: 'stash', label: `临时收纳（Stash）「${s.message}」`, hint: 'Stash 存在哪里？' });
  if (!items.length) items.push({ id: 'none', kind: 'file', label: '这台电脑上没有任何内容', hint: '先做出点东西再来演练', commitId: undefined });
  return items;
}

export function applyDisaster(world: World, kind: DrillKind): World {
  const w: World = structuredClone(world);
  const key = w.at === 'other' && w.machines.other ? 'other' : 'home';
  const machine = w.machines[key]!;
  if (kind === 'power') {
    machine.editor = { open: null, buffers: {} };
    w.flags.drillNote = '编辑器重新打开，恢复了上一次保存的文件。';
  } else if (kind === 'disk') {
    const fresh = newMachine('home', '新电脑');
    if (w.remote.exists) {
      fresh.repo = cloneRemote(w.remote);
      fresh.lastFetch = w.clock;
      w.flags.drillNote = '在新电脑上从模拟 GitHub Clone 了项目。';
    } else {
      w.flags.drillNote = '云端没有项目：新电脑上什么也没有。';
    }
    w.at = 'home';
    w.machines = { home: fresh, other: null };
  } else if (kind === 'ai') {
    const m = machine;
    if (m.repo) {
      const cur = m.repo.worktree['app.js'] ?? '';
      m.repo = writeFiles(m.repo, { 'app.js': breakAppJs(cur) });
      if (m.editor.buffers['app.js'] !== undefined) delete m.editor.buffers['app.js'];
      w.flags.drillNote = 'AI 直接改写了磁盘上的 app.js（已保存）。';
    } else {
      w.flags.drillNote = '这台电脑上没有项目文件，AI 无从改坏。';
    }
  } else {
    w.flags.drillNote = '观察演练：什么都没有改变。';
  }
  return w;
}

export function itemOutcome(item: DrillItem, after: World, kind: DrillKind): DrillOutcome {
  const m = activeMachine(after);
  const repo = m.repo;
  const access = after.remote.visibility === 'public' || after.remote.friendAccess;
  if (item.id === 'none') return { survived: null, note: '没有可比较的内容，请先准备好项目再试。' };
  switch (item.kind) {
    case 'buffer':
      return { survived: false, note: kind === 'disk' ? '丢了：它从未写进硬盘，更不会出现在别的电脑。' : '丢了：只在编辑器里，重启后消失。文件里仍是上一次保存的版本。' };
    case 'file': {
      if (kind === 'ai') return { survived: false, note: '恢复会用存档里的文件覆盖工作台，未存档的修改会丢。' };
      const path = item.path!;
      if (kind === 'power') {
        const recovered = item.staged ? repo?.index : repo?.worktree;
        return recovered && recovered[path] === item.original
          ? { survived: true, note: item.staged ? '还在：准备区也保存在硬盘上。' : '还在：改动已经写进电脑的文件。' }
          : { survived: false, note: '重启后没有找到这次改动。' };
      }
      if (item.original === undefined) return { survived: false, note: '未提交的删除操作没有记录在云端。' };
      // 只检查换机后实际取回的历史，并用题目中的事前内容做比较。
      const match = Object.values(repo?.commits ?? {}).find((c) => c.files[path] === item.original);
      return match
        ? { survived: true, note: `能从存档 ${fmt(match)} 找到相同内容。准备区和未提交状态本身不会跟过来。` }
        : { survived: false, note: '取回的存档中没有这次改动。能看到同名文件，也可能只是旧版。' };
    }
    case 'untracked':
      return kind === 'power' ? { survived: true, note: '还在：文件已写入磁盘。' } : { survived: false, note: '没回来：未跟踪文件不在任何存档里，Clone 不会带上它。' };
    case 'ignored':
      return { survived: false, note: '没回来：.gitignore 让它不进入存档，这是对的。它只在本机，需单独妥善保管；换机后请用安全方式重新配置。' };
    case 'commit': {
      if (!item.commitId) return { survived: false, note: '没有存档可比较。' };
      if (kind === 'power') return { survived: true, note: '还在：存档写在电脑硬盘的存档库里。' };
      if (kind === 'disk') {
        const ok = !!repo?.commits[item.commitId];
        return ok ? { survived: true, note: '回来了：它在云端某条路线的历史里。' } : { survived: false, note: '丢了：这个存档从未上传，只在那块坏掉的硬盘上。' };
      }
      if (kind === 'ai') {
        const c = repo?.commits[item.commitId];
        const r = c ? testResultFor(after.tests, hashFiles(c.files)) : null;
        if (!c) return { survived: false, note: '找不到这个存档。' };
        if (r === 'pass') return { survived: true, note: `可用：${fmt(c)} 的内容有测试通过记录。恢复后运行应用，添加、完成、删除都正常。` };
        if (r === 'fail') return { survived: false, note: `不可用：${fmt(c)} 有测试失败记录。` };
        return { survived: null, note: `不确定：${fmt(c)} 没有测试记录，不能默认它可用。` };
      }
      const uploaded = remoteHasCommit(after, item.commitId);
      return uploaded && access
        ? { survived: true, note: '能看到：它在云端路线里，朋友有访问权限。' }
        : { survived: false, note: !access && uploaded ? '看不到：朋友没有这个私有项目的访问权限（即使已上传）。' : '看不到：它没有上传到云端。' };
    }
    case 'todo':
      return kind === 'power' ? { survived: true, note: '还在：待办存在这台电脑的浏览器里。' } : kind === 'friend' ? { survived: false, note: '看不到：待办只存在你的浏览器里，不在项目文件里。' } : { survived: false, note: '丢了：待办数据只存在那台电脑的浏览器里，和 GitHub 无关。' };
    case 'stash':
      return kind === 'power' ? { survived: true, note: '还在：Stash 保存在电脑的存档库里。' } : { survived: false, note: '丢了：Stash 只在本机，没有上传这一说。' };
    case 'friendlocal': {
      const fr = after.friend.repo;
      const branch = item.branch ?? 'main';
      const fb = fr?.branches[branch];
      const fc = fb ? fr?.commits[fb] : null;
      if (!fr) return { survived: false, note: '朋友电脑上还没有这个项目。' };
      if (!fc) return { survived: false, note: `朋友电脑上没有「${branch}」这条路线。` };
      const contains = !!item.commitId && reachable(fr, fb!).has(item.commitId);
      return {
        survived: contains,
        note: `朋友的「${branch}」当前是 ${fmt(fc)}，这条路线的历史里${contains ? '包含' : '没有'}你问的存档。`,
      };
    }
    default:
      return { survived: false, note: '' };
  }
}

export function describeSnapshot(world: World): { files: string[]; buffers: string[]; commits: string[]; todos: number; branches: string[] } {
  const m = activeMachine(world);
  const repo = m.repo;
  return {
    files: Object.keys(repo?.worktree ?? {}),
    buffers: unsavedBuffers(m),
    commits: repo?.initialized ? Object.values(repo.commits).map((c) => `#${c.seq} ${c.message}`).sort() : [],
    todos: m.todos.length,
    branches: repo?.initialized ? Object.entries(repo.branches).map(([b, id]) => `${b} → #${repo.commits[id]?.seq ?? '?'}`) : [],
  };
}
