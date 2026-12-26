// 「如果现在停电了？」预测器：只读派生逻辑，输入 World，输出可解释的结论。
// 每条结论都包含：结果 + 文件/存档名 + 原因 + 可选行动。
// 玩家可见的“上次检查结果”（远程跟踪引用）与演练里的全知结果是分开的。

import type { Commit, FileStatus, Machine, RepoState, World } from './types';
import {
  MAIN,
  ORIGIN,
  changes,
  commitsBetween,
  findKnownGood,
  emptyRepo,
  outgoingCommits,
  headCommit,
  headFiles,
  headId,
  reachable,
  syncState,
  testResultFor,
  versionFiles,
} from './git';
import { hashFiles } from './hash';

export function activeMachine(w: World): Machine {
  return w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
}

export type Tone = 'ok' | 'warn' | 'info' | 'action';
export type ActionKind = 'save' | 'commit' | 'push' | 'fetch' | 'pull' | 'publish' | 'test' | 'restore' | 'clone' | 'stage' | 'switch' | 'resolve' | 'discard' | 'gitignore';

export interface PredAction {
  label: string;
  kind: ActionKind;
  detail?: string;
}

export interface Finding {
  id: string;
  tone: Tone;
  text: string;
  evidence: string;
  reason: string;
  files?: string[];
  action?: PredAction;
}

export interface Prediction {
  headline: string;
  tone: Tone;
  assumptions: string[];
  power: Finding[];
  disk: Finding[];
  ai: Finding[];
  friend: Finding[];
  sync: { ahead: number; behind: number; diverged: boolean; checked: boolean };
  lastChecked: string | null;
  actions: PredAction[];
  /** 四个常见检查的通过情况（用于顶部一句话） */
  checks: { id: string; label: string; done: boolean }[];
}

export const ASSUMPTIONS = [
  '模拟编辑器关闭了自动保存：只在编辑器里输入、还没保存的内容，重启后会丢失。',
  '断电后硬盘完好：已经写进文件、准备区和存档库的内容都还在。真实软件的自动恢复、写入中断和硬件损坏可能改变结果。',
  '这里的“云端”是模拟的 GitHub，朋友是否可见取决于项目权限和他打开的路线。',
];

const fmt = (c: Commit | null) => (c ? `#${c.seq}「${c.message}」` : '（空）');

function listNames(paths: string[], max = 4): string {
  const shown = paths.slice(0, max).map((p) => `「${p}」`).join('、');
  return paths.length > max ? `${shown} 等 ${paths.length} 个文件` : shown;
}

function pushAction(detail: string): PredAction {
  return { label: '查看准备上传的内容', kind: 'push', detail };
}

export function unsavedBuffers(m: Machine): string[] {
  const disk = m.repo?.worktree ?? {};
  return Object.keys(m.editor.buffers).filter((f) => m.editor.buffers[f] !== disk[f]);
}

/** 仅换机、演练和判题使用真实远端。日常同步提示仍读取上次查询记录。 */
function remoteHistory(world: World): Set<string> {
  const remote = world.remote;
  if (!remote.exists) return new Set();
  const repo = { ...emptyRepo(), commits: remote.commits };
  return new Set(Object.values(remote.branches).flatMap((tip) => [...reachable(repo, tip)]));
}

export function remoteHasCommit(world: World, id: string): boolean {
  return remoteHistory(world).has(id);
}

function sensitive(path: string): boolean {
  return /(^|\/)\.env(?:\.|$)|secret|password|(?:^|[._/-])key(?:[._-]|$)/i.test(path);
}

export function predict(world: World): Prediction {
  const m = activeMachine(world);
  const remote = world.remote;
  const repo = m.repo;
  const wtKeys = repo ? Object.keys(repo.worktree) : [];
  const cs = repo ? changes(repo) : null;
  const unsaved = unsavedBuffers(m);
  const savedUncommitted = cs ? cs.unstaged.map((s) => s.path) : [];
  const stagedPaths = cs ? cs.staged.map((s) => s.path) : [];
  const untracked = cs ? cs.untracked.map((s) => s.path) : wtKeys;
  const ignored = cs ? cs.ignored.map((s) => s.path) : [];
  const conflicted = cs ? cs.conflicted.map((s) => s.path) : [];
  const dirtyPaths = [...new Set([...savedUncommitted, ...stagedPaths, ...untracked, ...conflicted])];
  const head = repo ? headCommit(repo) : null;
  const branch = repo?.HEAD ?? MAIN;
  const sync = repo ? syncState(repo) : { ahead: 0, behind: 0, diverged: false, trackingId: null, hasUpstream: false };
  const knownGood = repo?.initialized ? findKnownGood(repo, world.tests) : null;
  const wtHash = repo ? hashFiles(versionFiles(repo)) : '';
  const hasRepo = !!repo?.initialized;
  const wtTest = repo ? testResultFor(world.tests, wtHash) : null;
  const headTest = head ? testResultFor(world.tests, hashFiles(head.files)) : null;
  const access = remote.visibility === 'public' || remote.friendAccess;
  const inProgress = !!repo?.inProgress;
  const cloudIds = remoteHistory(world);
  const localIds = new Set(repo ? Object.values(repo.branches).flatMap((tip) => [...reachable(repo, tip)]) : []);
  const localOnly = repo ? [...localIds].filter((id) => !cloudIds.has(id)).map((id) => repo.commits[id]) : [];
  const pendingSecrets = dirtyPaths.filter((p) => sensitive(p) && (repo?.index[p] !== undefined || untracked.includes(p)));
  const historySecrets = [...new Set(localOnly.flatMap((c) => Object.keys(c.files).filter(sensitive)))];
  const unlistedBranch = !!head && remote.exists && !sync.trackingId;

  const power: Finding[] = [];
  const disk: Finding[] = [];
  const ai: Finding[] = [];
  const friend: Finding[] = [];
  const actions: PredAction[] = [];

  /* ---------- 突然停电，重启这台电脑 ---------- */
  if (!m.repo && wtKeys.length === 0 && unsaved.length === 0) {
    power.push({ id: 'p-empty', tone: 'info', text: '这台电脑上还没有项目。', evidence: '文件夹是空的', reason: '还没有取得（Clone）或建立项目。', action: { label: '取得项目', kind: 'clone' } });
  }
  for (const f of unsaved) {
    power.push({
      id: `p-unsaved-${f}`,
      tone: 'warn',
      text: `重启后，「${f}」里没保存的输入会丢。`,
      evidence: `编辑器标签「${f}」上有圆点 ●`,
      reason: '这些字只存在于编辑器里，还没有写进电脑的文件。文件里仍是上一次保存的版本。',
      files: [f],
      action: { label: `保存 ${f}`, kind: 'save', detail: f },
    });
  }
  if (unsaved.length === 0 && m.repo) {
    power.push({ id: 'p-nounsaved', tone: 'ok', text: '编辑器里没有未保存的输入。', evidence: '没有任何标签带圆点', reason: '你看到的内容都已经写进文件。' });
  }
  if (savedUncommitted.length) {
    power.push({
      id: 'p-saved',
      tone: 'ok',
      text: `已保存的修改还在：${listNames(savedUncommitted)}。`,
      evidence: '文件已写入磁盘，之后的新输入仍可能没保存',
      reason: '没提交不等于断电就丢：只要保存过，文件就在硬盘里。',
      files: savedUncommitted,
      action: { label: '给这些修改创建存档', kind: 'commit' },
    });
  }
  if (untracked.length) {
    power.push({ id: 'p-untracked', tone: 'ok', text: `新文件还在：${listNames(untracked)}。`, evidence: '未跟踪文件已写入磁盘', reason: '它们在你的文件夹里，重启不会消失。', files: untracked });
  }
  if (stagedPaths.length) {
    power.push({ id: 'p-staged', tone: 'ok', text: `准备区里的 ${stagedPaths.length} 份内容也还在。`, evidence: '准备区记录已写入电脑的存档库', reason: '准备区（Stage）的内容不依赖编辑器。', files: stagedPaths });
  }
  if (head) {
    power.push({ id: 'p-commits', tone: 'ok', text: `全部本地存档都还在（${localIds.size} 个，当前 ${fmt(head)}）。`, evidence: '存档库在电脑硬盘里', reason: '存档（Commit）一旦创建就写在硬盘上，断电不影响。' });
  }
  if (m.todos.length) {
    power.push({ id: 'p-todos', tone: 'ok', text: `浏览器里的 ${m.todos.length} 条待办也还在。`, evidence: '待办数据存在这台电脑的浏览器里', reason: '它们不在项目文件里，和存档无关。' });
  }
  if (repo?.stashes.length) {
    power.push({ id: 'p-stash', tone: 'ok', text: `临时收纳（Stash）里的 ${repo.stashes.length} 份修改还在。`, evidence: repo.stashes.map((s) => s.id).join('、'), reason: 'Stash 也保存在电脑的存档库里。' });
  }
  if (!m.repo && unsaved.length === 0 && wtKeys.length > 0) {
    power.push({ id: 'p-norepo', tone: 'info', text: '文件还在，但这个文件夹没有档案室，没有可回退的存档。', evidence: '尚未建立 Repository', reason: '改坏的文件只能靠记忆恢复。' });
  }

  /* ---------- 硬盘坏了，换一台电脑 ---------- */
  if (!remote.exists) {
    const n = localIds.size;
    disk.push({
      id: 'd-noremote',
      tone: repo?.initialized ? 'warn' : 'info',
      text: repo?.initialized ? `云端还没有项目，换电脑什么都找不回：${n} 个存档和全部文件都只在这台电脑。` : '云端没有项目，文件夹也没有档案室：换电脑什么都找不回。',
      evidence: 'GitHub 上还没有这个项目',
      reason: '存档只写在你自己的硬盘里，没有上传就不会出现在别处。',
      action: repo?.initialized ? { label: '发布到 GitHub', kind: 'publish' } : { label: '建立档案室', kind: 'commit' },
    });
  } else if (!repo?.initialized) {
    disk.push({ id: 'd-clone', tone: 'info', text: '这台电脑还没取得项目，可从云端下载已上传的存档。', evidence: '这台电脑没有档案室', reason: '换机可以重新取得项目。', action: { label: '取得项目', kind: 'clone' } });
  } else {
    const remoteBranches = Object.keys(remote.branches);
    const recoverable: string[] = [];
    for (const b of remoteBranches) {
      const id = remote.branches[b];
      const c = remote.commits[id];
      if (c) recoverable.push(`${b} → ${fmt(c)}`);
    }
    disk.push({ id: 'd-recover', tone: 'ok', text: `可以从模拟 GitHub 找回：${recoverable.join('；') || '（云端没有路线）'}。`, evidence: `用 Clone 取得整个项目，云端每条路线的历史都会回来`, reason: '已上传的存档在云端有完整副本。' });
    if (localOnly.length) {
      disk.push({
        id: 'd-localonly',
        tone: 'warn',
        text: `只在这台电脑里的成果：${localOnly.map((c) => fmt(c)).join('、')}。换电脑后它们会消失。`,
        evidence: `${localOnly.length} 个存档还没有上传（Push）`,
        reason: '云端没有它们的副本，其它电脑无法取得。',
        action: localOnly.some((c) => reachable(repo, headId(repo)).has(c.id)) ? pushAction(localOnly.map(fmt).join('、')) : { label: '查看其他路线的存档', kind: 'switch' },
      });
    } else if (localIds.size) {
      disk.push({ id: 'd-upToDate', tone: 'ok', text: '所有存档都已在云端，换电脑都能找回。', evidence: '云端的历史里能找到这些存档，路线名可能不同', reason: '上传（Push）后云端有副本。' });
    }
  }
  if (unsaved.length) {
    disk.push({ id: 'd-unsaved', tone: 'warn', text: `没保存的输入会丢：${listNames(unsaved)}。`, evidence: '只在编辑器里', reason: '它们从未写进这台电脑的文件，更不会出现在其它电脑。', files: unsaved, action: { label: '先保存', kind: 'save' } });
  }
  if (pendingSecrets.length) {
    disk.push({ id: 'd-sensitive', tone: 'warn', text: `请先排除可能包含密钥的文件：${listNames(pendingSecrets)}。`, evidence: '这些文件尚未被安全排除', reason: '先取消勾选。未跟踪的文件可加入 .gitignore，已跟踪的文件要单独移出跟踪。请在本机妥善保管。', files: pendingSecrets });
  }
  if (historySecrets.length) {
    disk.push({ id: 'd-sensitive-history', tone: 'warn', text: `本机历史里有可能包含密钥的文件：${listNames(historySecrets)}。先不要上传。`, evidence: '即使最新存档已删除文件，也可能随旧存档上传', reason: '请先检查待上传的历史。真实密钥若已泄漏，立即撤销或轮换。', files: historySecrets });
  }
  for (const { id, files, state, label } of [
    { id: 'd-saved', files: savedUncommitted, state: repo?.worktree, label: '工作台' },
    { id: 'd-staged', files: stagedPaths, state: repo?.index, label: '准备区' },
  ]) {
    const backed = files.filter((f) => state?.[f] !== undefined && [...cloudIds].some((id) => remote.commits[id].files[f] === state[f]));
    const missing = files.filter((f) => !backed.includes(f));
    if (missing.length) disk.push({ id, tone: 'warn', text: `${label}里还没存档的改动无法从云端找回：${listNames(missing)}。`, evidence: '云端历史里没有这一版', reason: '换机只能找回已经上传的内容。', files: missing, action: { label: '检查要存档的修改', kind: 'commit' } });
    if (backed.length) disk.push({ id: `${id}-match`, tone: 'info', text: `${label}里的这份内容能从已有存档找回：${listNames(backed)}。`, evidence: '云端历史中有相同内容', reason: '准备区和未提交状态本身不会跟过来。', files: backed });
  }
  const ordinary = untracked.filter((p) => !sensitive(p));
  if (ordinary.length) {
    disk.push({ id: 'd-untracked', tone: 'warn', text: `未跟踪的文件不会跟过来：${listNames(ordinary)}。`, evidence: '当前未纳入版本管理', reason: 'Clone 只下载存档里有的文件。', files: ordinary, action: { label: '检查要存档的文件', kind: 'stage' } });
  }
  if (ignored.length) {
    const secret = ignored.filter(sensitive);
    disk.push({
      id: 'd-ignored',
      tone: secret.length ? 'info' : 'warn',
      text: secret.length
        ? `被忽略的敏感文件只在本机，需单独妥善保管：${listNames(secret)}。它们不会也不应该上传。`
        : `被 .gitignore 忽略的文件不会跟过来：${listNames(ignored)}。`,
      evidence: '.gitignore 规则生效',
      reason: secret.length ? '密钥和本地配置不应进入存档。真实密钥一旦泄漏应立即撤销或轮换；换机时请用安全方式重新配置。' : '忽略规则让它们不进入存档，换机后需要重新生成。',
      files: ignored,
    });
  }
  if (m.todos.length) {
    disk.push({ id: 'd-todos', tone: 'info', text: `浏览器里的 ${m.todos.length} 条待办不会跟过来。`, evidence: '待办数据不属于项目文件', reason: '它们存在这台电脑的浏览器里，和 GitHub 无关。' });
  }
  if (repo?.stashes.length) {
    disk.push({ id: 'd-stash', tone: 'warn', text: `临时收纳（Stash）里的 ${repo.stashes.length} 份修改只在本机。`, evidence: repo.stashes.map((s) => s.message).join('；'), reason: 'Stash 没有上传这一说，换电脑就没了。', action: { label: '取回并创建存档', kind: 'commit' } });
  }
  if (!repo?.initialized && wtKeys.length === 0 && !remote.exists) {
    disk.push({ id: 'd-empty', tone: 'info', text: '这台电脑上没有项目文件，也没有可找回的内容。', evidence: '文件夹为空', reason: '先取得（Clone）项目。' });
  }

  /* ---------- AI 把文件改坏了 ---------- */
  if (!repo?.initialized) {
    ai.push({ id: 'ai-norepo', tone: 'info', text: '还没有档案室，AI 改坏文件就没有可恢复的版本。', evidence: '尚未建立 Repository', reason: '没有存档就没有“回到上一个版本”。', action: { label: '建立档案室', kind: 'commit' } });
  } else if (!head) {
    ai.push({ id: 'ai-nocommit', tone: 'warn', text: '还没有任何存档，AI 改坏文件就没有可恢复的版本。', evidence: '历史为空', reason: '先给现在能用的版本创建一次存档。', action: { label: '创建第一个存档', kind: 'commit' } });
  } else if (knownGood) {
    ai.push({
      id: 'ai-good',
      tone: 'ok',
      text: `AI 再改坏，可以回到 ${fmt(knownGood)}。`,
      evidence: `存档 ${fmt(knownGood)} 的内容有测试通过记录`,
      reason: knownGood.id === head.id ? '这是你当前路线最新的存档，而且你亲自测试过添加、完成和删除。' : `这是最近一次通过测试的版本。比它更新的存档还没有通过测试，不能默认可用。`,
      action: { label: `查看 ${fmt(knownGood)}`, kind: 'restore', detail: knownGood.id },
    });
  } else {
    ai.push({ id: 'ai-none', tone: 'warn', text: '还没有任何存档通过测试，无法确定哪个版本可用。', evidence: '测试记录为空', reason: '建议先运行应用，做一次添加、完成、删除的完整测试，让当前版本留下通过记录。', action: { label: '运行并测试应用', kind: 'test' } });
  }
  if (head && headTest === 'fail') {
    const rec = [...world.tests].reverse().find((t) => t.hash === hashFiles(head.files) && t.result === 'fail');
    ai.push({ id: 'ai-headfail', tone: 'warn', text: `最新存档 ${fmt(head)} 没有通过测试：${rec?.detail ?? '测试失败'}。不要默认它是能用的版本。`, evidence: '测试记录：失败', reason: '存档存在不代表可用，要看它有没有通过验收。' });
  } else if (head && headTest === null && knownGood && knownGood.id !== head.id) {
    ai.push({ id: 'ai-headuntested', tone: 'info', text: `最新存档 ${fmt(head)} 还没有测试记录。`, evidence: '没有针对这个内容的测试', reason: '可以先运行应用测试它，通过后再放心让 AI 继续。', action: { label: '运行并测试', kind: 'test' } });
  }
  if (dirtyPaths.length) {
    ai.push({
      id: 'ai-dirty',
      tone: dirtyPaths.some((p) => /app\.js|style\.css|index\.html/.test(p)) ? 'warn' : 'info',
      text: `恢复到可用版本后，这些没有存档的修改会缺少完整记录：${listNames(dirtyPaths)}。`,
      evidence: '工作台 / 准备区有未提交内容',
      reason: '恢复只还原存档里的文件；没存档的修改只能靠编辑器里的记忆重做。',
      files: dirtyPaths,
      action: { label: '先为这些修改创建存档', kind: 'commit' },
    });
  }
  if (wtTest === 'pass' && head && wtHash !== hashFiles(head.files)) {
    ai.push({ id: 'ai-wtpass', tone: 'ok', text: '工作台当前版本测试通过，但还没存档。', evidence: '刚刚的测试记录', reason: '先存档，这个通过测试的版本才会进入历史。', action: { label: '为测试通过的版本创建存档', kind: 'commit' } });
  }
  if (repo?.initialized && head && !dirtyPaths.length && knownGood?.id === head.id) {
    ai.push({ id: 'ai-clean', tone: 'ok', text: '最新存档已通过验收。AI 改坏了存档中的文件，可以从这里恢复。', evidence: '没有未存档的修改', reason: '这是让 AI 大胆改动的最佳状态。' });
  }

  /* ---------- 朋友 ---------- */
  if (!access) {
    friend.push({ id: 'f-noaccess', tone: 'warn', text: '朋友无权访问这个私有项目。即使你已经上传，他打开 GitHub 也只会看到 404。', evidence: '项目可见性：私有，协作者名单里没有他', reason: '网页可见性由权限决定，和有没有上传无关。' });
  } else if (!remote.exists) {
    friend.push({ id: 'f-noremote', tone: 'info', text: '朋友打开 GitHub：找不到这个项目（还没有发布）。', evidence: '云端没有项目', reason: '需要先发布（Publish）到 GitHub，并给朋友访问权限。', action: { label: '发布到 GitHub', kind: 'publish' } });
  } else if (!repo?.initialized) {
    friend.push({ id: 'f-no-local', tone: 'info', text: '朋友有权限查看云端项目，这台电脑还没取得它。', evidence: '本机没有云端记录', reason: '先取得项目才能在本机比较版本。' });
  } else {
    const trackingId = sync.trackingId;
    const trackedCommit = trackingId ? repo?.commits[trackingId] ?? null : null;
    friend.push({
      id: 'f-web',
      tone: 'info',
      text: trackingId ? `朋友打开 GitHub，在 ${branch} 路线上看到的是 ${fmt(trackedCommit)}（上次检查时）。` : `上次检查时还没有「${branch}」这条路线。共同的存档仍可从其他已上传路线找到。`,
      evidence: trackingId ? `上次检查：${ORIGIN}/${branch} = #${trackedCommit?.seq}` : '没有上传记录',
      reason: '网页显示的是云端的内容，不是你电脑里的。',
      action: { label: '再查一次云端', kind: 'fetch' },
    });
    if (sync.ahead > 0 && repo) {
      const aheadCommits = outgoingCommits(repo);
      friend.push({
        id: 'f-ahead',
        tone: 'warn',
        text: `朋友还看不到 ${aheadCommits.length} 个新存档：${aheadCommits.map(fmt).join('、')}。`,
        evidence: `${aheadCommits.length} 个提交未上传`,
        reason: '它们只在你这台电脑里，网页上没有。',
        action: pushAction(aheadCommits.map(fmt).join('、')),
      });
    } else if (trackingId && !sync.behind) {
      friend.push({ id: 'f-uptodate', tone: 'ok', text: `你上传过的存档朋友都能在网页上看到（${branch} 已同步）。`, evidence: `${ORIGIN}/${branch} 与本地一致`, reason: '上传（Push）后云端才有副本。' });
    }
    if (branch !== remote.defaultBranch && trackingId) {
      const mainId = remote.branches[remote.defaultBranch];
      const mainC = mainId ? remote.commits[mainId] : null;
      friend.push({ id: 'f-default', tone: 'info', text: `注意：云端有「${branch}」路线，不代表正式版「${remote.defaultBranch}」已有这些功能。朋友打开网页默认看到 ${remote.defaultBranch}：${fmt(mainC)}。`, evidence: `正式版 ${remote.defaultBranch} = ${mainC ? '#' + mainC.seq : '空'}`, reason: '路线之间是独立的，要合并（Merge）后正式版才会更新。' });
    }
  }
  const friendRepo = world.friend.repo;
  if (!friendRepo) {
    friend.push({ id: 'f-noclone', tone: 'info', text: '朋友电脑上还没有这个项目。', evidence: '他还没有 Clone', reason: '他需要先 Clone 才能在自己电脑上运行。' });
  } else {
    const fb = friendRepo.branches[branch];
    const fc = fb ? friendRepo.commits[fb] : null;
    const remoteActual = remote.branches[branch];
    const upToDate = !!remoteActual && fb === remoteActual;
    friend.push({
      id: 'f-local',
      tone: upToDate ? 'ok' : 'warn',
      text: fc ? `朋友电脑上的「${branch}」：${fmt(fc)}${upToDate ? '，已是最新。' : '，还不是最新。'}` : `朋友电脑上没有「${branch}」这条路线。`,
      evidence: '朋友工作副本的实际状态',
      reason: upToDate ? '这条路线在两处指向同一个存档。' : !remoteActual ? '这条路线尚未发布，朋友不能从云端取得它。' : !fc ? '朋友可以先获取路线信息，再切换到这条路线。' : '网页和电脑各有自己的版本。朋友可以取回新内容并整合到电脑。',
    });
    if (branch !== remote.defaultBranch) {
      const fm = friendRepo.branches[remote.defaultBranch];
      const fmc = fm ? friendRepo.commits[fm] : null;
      friend.push({ id: 'f-localmain', tone: 'info', text: `朋友电脑上的正式版「${remote.defaultBranch}」：${fmt(fmc)}。`, evidence: '朋友工作副本', reason: '他电脑上的版本取决于他最后一次 Pull 的时间。' });
    }
  }
  if (world.friend.repo === null && remote.exists && access) {
    friend.push({ id: 'f-seeonly', tone: 'info', text: '朋友可以在网页上看到项目，但他电脑上还没有项目文件。', evidence: '未 Clone', reason: '网页可见和本地有文件是两回事。' });
  }
  if (world.friend.repo && access) {
    friend.push({ id: 'f-omniscient', tone: 'info', text: '“朋友电脑上的版本”是模拟器独有的全知视角。', evidence: '模拟器知道朋友工作副本的实际状态', reason: '真实项目里，朋友电脑上的版本只有他自己知道，你只能问他有没有 Pull。' });
  }
  if (m.todos.length) {
    friend.push({ id: 'f-todos', tone: 'info', text: `你输入的 ${m.todos.length} 条待办朋友看不到。`, evidence: '待办数据只存在你的浏览器里', reason: '它们不是项目文件，也不会随存档上传。' });
  }
  if (sync.behind > 0 && repo) {
    const behindCommits = commitsBetween(repo, headId(repo), sync.trackingId);
    friend.push({
      id: 'f-behind',
      tone: 'warn',
      text: `云端「${branch}」有 ${behindCommits.length} 条新记录你还没取回：${behindCommits.map(fmt).join('、')}。本机仍是 ${fmt(head)}。`,
      evidence: `${ORIGIN}/${branch} 比本地新 ${sync.behind} 个提交`,
      reason: '你上次检查（Fetch）时看到了它们，但当前路线还没有整合。',
      action: { label: '取回并整合', kind: 'pull' },
    });
  }
  if (sync.diverged) {
    friend.push({ id: 'f-diverged', tone: 'warn', text: '两边都有独立修改：你有未上传的存档，云端也有你没取回的存档。现在还不算同步。', evidence: `领先 ${sync.ahead}、落后 ${sync.behind}`, reason: '需要先取回并整合（Pull），测试后再上传（Push）。', action: { label: '先取回整合', kind: 'pull' } });
  }
  if (inProgress) {
    friend.push({ id: 'f-inprogress', tone: 'warn', text: '有合并/变基正在进行，先解决冲突并完成。', evidence: '进行中的合并', reason: '未完成的合并不会上传也不会影响云端。', action: { label: '去解决冲突', kind: 'resolve' } });
  }

  /* ---------- 汇总 ---------- */
  let headline = '上次检查时，当前路线与云端一致';
  let tone: Tone = 'ok';
  let best: { h: string; tn: Tone; p: number } = { h: headline, tn: tone, p: 99 };
  const consider = (h: string, t: Tone, p: number) => {
    if (p < best.p) best = { h, tn: t, p };
  };
  if (!repo || (!head && !wtKeys.length)) consider(remote.exists ? '这台电脑还没取得云端项目' : '这台电脑还没有项目', 'info', 3);
  if (hasRepo && !head && wtKeys.length) consider('还没创建第一个存档', 'warn', 3);
  if (pendingSecrets.length) consider('先检查可能含密钥的文件，别把它们收进存档', 'warn', 2);
  if (historySecrets.length) consider('历史中可能有密钥，请先检查，暂缓上传', 'warn', 2);
  if (unsaved.length) consider(`编辑器里有 ${unsaved.length} 个文件没保存`, 'warn', 1);
  if (inProgress) consider('有合并没完成，先决定用哪个版本', 'warn', 1);
  if (!repo?.initialized && (Object.keys(repo?.worktree ?? {}).length > 0 || unsaved.length)) consider('文件改坏就找不回来：还没有存档', 'warn', 2);
  if (repo?.initialized && !remote.exists && head) consider(`${localIds.size} 个存档只在这台电脑，云端还没有项目`, 'warn', 3);
  if (sync.diverged) consider('两边都有新修改，需要先整合', 'warn', 3);
  if (sync.behind > 0 && !sync.diverged) consider(`云端有 ${sync.behind} 条新记录还没取回`, 'info', 6);
  if (unlistedBranch && !sync.ahead) consider(`共同存档已上传，路线「${branch}」尚未发布`, 'info', 8);
  if (sync.ahead > 0 && !sync.diverged) consider(`${sync.ahead} 个存档还没上传，朋友看不到`, 'warn', 5);
  if (dirtyPaths.length && !(sync.ahead > 0) && !unsaved.length) consider(`${dirtyPaths.length} 个文件改好了，还没存档`, 'info', 7);
  if (head && headTest === 'fail') consider('最新存档没通过测试，别让 AI 在它上面继续改', 'warn', 4);
  headline = best.h;
  tone = best.tn;

  if (unsaved.length) actions.push({ label: '保存所有文件', kind: 'save' });
  if (stagedPaths.length) actions.push({ label: '创建存档', kind: 'commit' });
  if (dirtyPaths.length && !stagedPaths.length) actions.push({ label: '把改动放进准备区', kind: 'stage' });
  if (repo?.initialized && !remote.exists && head) actions.push({ label: '发布到 GitHub', kind: 'publish' });
  if (sync.ahead > 0 && !sync.diverged && remote.exists) actions.push(pushAction(`${sync.ahead} 个存档`));
  if (sync.behind > 0 && remote.exists) actions.push({ label: '取回并整合', kind: 'pull' });
  if (!repo && remote.exists) actions.push({ label: '取得项目', kind: 'clone' });
  if (unlistedBranch && !sync.ahead) actions.push({ label: '发布这条路线', kind: 'push' });
  if (repo?.initialized && remote.exists && !inProgress && sync.ahead === 0 && sync.behind === 0) actions.push({ label: '检查云端更新', kind: 'fetch' });
  if (repo?.initialized && !knownGood && head) actions.push({ label: '运行并测试当前版本', kind: 'test' });

  // 快捷操作和逐条建议必须使用相同的密钥保护规则，避免提示玩家误传。
  const safeAction = (action: PredAction) =>
    !(action.kind === 'clone' && !remote.exists) &&
    !(action.kind === 'publish' && !head) &&
    !(action.kind === 'stage' && !hasRepo) &&
    !(historySecrets.length && ['push', 'publish'].includes(action.kind)) &&
    !(pendingSecrets.length && ['stage', 'commit'].includes(action.kind));
  for (const finding of [...power, ...disk, ...ai, ...friend]) {
    if (finding.action && !safeAction(finding.action)) delete finding.action;
  }

  const lastChecked = m.lastFetch === null ? null : m.lastFetch === world.clock ? '刚刚' : `${world.clock - m.lastFetch} 步之前`;

  return {
    headline,
    tone,
    assumptions: ASSUMPTIONS,
    power,
    disk,
    ai,
    friend,
    sync: { ahead: sync.ahead, behind: sync.behind, diverged: sync.diverged, checked: m.lastFetch !== null },
    lastChecked,
    actions: actions.filter(safeAction),
    checks: [
      { id: 'saved', label: '没有未保存的输入', done: unsaved.length === 0 },
      { id: 'committed', label: '改动已存档', done: !!head && !dirtyPaths.length && !unsaved.length },
      { id: 'pushed', label: '存档已上传云端', done: localIds.size > 0 && localOnly.length === 0 },
      { id: 'tested', label: '当前工作台测试通过', done: wtTest === 'pass' },
    ],
  };
}

export function describeStatus(s: FileStatus): string {
  const parts: string[] = [];
  if (s.conflicted) return '冲突待解决（两边改了同一个地方）';
  if (s.staged) parts.push(`准备区：${s.staged === 'added' ? '新文件' : s.staged === 'deleted' ? '已删除' : '已修改'}`);
  if (s.unstaged) parts.push(s.unstaged === 'deleted' ? '工作台已删除' : '工作台有新修改');
  if (s.untracked) parts.push(s.ignored ? '被忽略' : '未跟踪');
  return parts.join(' · ') || '无变化';
}

export function worktreeFilesOf(repo: RepoState | null): Record<string, string> {
  return repo ? { ...headFiles(repo), ...repo.worktree } : {};
}
