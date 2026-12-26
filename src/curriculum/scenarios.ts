// 自由沙盒场景：每个场景都有明确目标，用于复练、辨析练习验证和毕业报告里的“可重练场景”。

import type { ScenarioDef } from './types';
import { createWorld, commitAll, publishAll, friendClone, friendCommitAndPush, say, newMachine, recordTest } from '@/engine/world';
import { buildProject } from '@/data/project';
import { C } from './cond';
import { createBranch, switchBranch, writeFiles } from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import { MAIN } from '@/engine/git';

const V1 = buildProject();
const V2 = buildProject({ dark: true });
const V3 = buildProject({ dark: true, title: '我的小计划' });

function fresh(): World {
  const w = createWorld();
  w.remote = { ...w.remote, exists: false };
  return w;
}

function withProject(w: World, n: number): World {
  w.machines.home.repo = { ...w.machines.home.repo!, initialized: true };
  [V1, V2, V3].slice(0, n).forEach((files, i) => commitAll(w, w.machines.home, `版本${i + 1}`, 'player', files));
  return w;
}

import type { World } from '@/engine/types';

const PRACTICE: Record<string, ScenarioDef> = {
  'save-vs-commit': {
    id: 'save-vs-commit',
    title: 'Save 还是 Commit？',
    brief: '工作台干净、历史为空。验证：为当前能用的版本创建一条可命名的历史记录。',
    build: () => withProject(fresh(), 0),
    goal: '为当前版本创建一次存档（Commit）。观察 History 里出现了什么。',
    done: C.commit(),
    hint: '打开存档管理器 → 勾选文件 → 写说明 → 创建存档',
  },
  'commit-vs-push': {
    id: 'commit-vs-push',
    title: 'Commit 还是 Push？',
    brief: '本地有 1 个存档，云端还没有项目。验证：让朋友在 GitHub 上看到它。',
    build: () => {
      const w = withProject(fresh(), 1);
      return w;
    },
    goal: '发布到 GitHub，让朋友能在网页上看到这个存档。',
    done: C.or(C.publish(), C.push()),
    hint: '存档管理器顶部 → 发布到 GitHub（Publish repository）',
  },
  'push-vs-pull-a': {
    id: 'push-vs-pull-a',
    title: '谁有新东西？（我）',
    brief: '你比云端多 1 个存档。验证：选对方向把新记录送上去。',
    build: () => {
      const w = withProject(fresh(), 1);
      publishAll(w);
      friendClone(w);
      commitAll(w, w.machines.home, '本地新功能', 'player', V2);
      return w;
    },
    goal: '把本地新存档送到云端。试试点错方向（Pull）会发生什么。',
    done: C.push(MAIN, true),
    hint: '电脑在下、云端在上；你有新东西 → 向上送',
  },
  'push-vs-pull-b': {
    id: 'push-vs-pull-b',
    title: '谁有新东西？（朋友）',
    brief: '朋友上传了修复，你本地落后。验证：取回并整合到当前路线。',
    build: () => {
      const w = withProject(fresh(), 1);
      publishAll(w);
      friendClone(w);
      friendCommitAndPush(w, '修复添加按钮', { 'app.js': V1['app.js'] + '\n// fix\n' });
      return w;
    },
    goal: '让当前路线拿到朋友的修复，并运行应用确认。',
    done: C.pull('ff'),
    hint: '朋友有新东西 → 向下取并整合（Pull）',
  },
  'fetch-vs-pull': {
    id: 'fetch-vs-pull',
    title: 'Fetch 还是 Pull？',
    brief: '朋友上传了新内容。验证：只检查云端，不改变当前应用。',
    build: () => {
      const w = withProject(fresh(), 1);
      publishAll(w);
      friendClone(w);
      friendCommitAndPush(w, '新功能', { 'app.js': V1['app.js'] + '\n// new\n' });
      return w;
    },
    goal: '只更新「上次查到的云端情况」，工作台文件保持不变。',
    done: C.fetch(),
    hint: '存档管理器 → Fetch origin；对比停电侧栏里“上次检查”的变化',
  },
  'clone-vs-pull': {
    id: 'clone-vs-pull',
    title: 'Clone 还是 Pull？',
    brief: '你换了一台新电脑，上面什么都没有。验证：第一次取得项目。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      const other = newMachine('other', '新电脑');
      w.machines.other = other;
      w.at = 'other';
      return w;
    },
    goal: '在新电脑上取得项目（连同历史），然后运行应用。',
    done: C.clone(),
    hint: '存档管理器 → Clone repository',
  },
  'branch-vs-fork': {
    id: 'branch-vs-fork',
    title: 'Branch 还是 Fork？',
    brief: '你有项目的写权限。验证：在同一个仓库里开一条实验路线。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      return w;
    },
    goal: '从 main 创建一条新路线（名字随意），观察历史图里两枚标记指向同一个存档。',
    done: C.branch(),
    hint: '存档管理器 → Branch → New branch',
  },
  'merge-vs-rebase': {
    id: 'merge-vs-rebase',
    title: 'Merge 还是 Rebase？',
    brief: '两条路线各有独立进展。验证：把 feature 合并进 main 并得到汇合节点。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      const c = createBranch(w.machines.home.repo!, 'feature/x');
      if (c.ok) {
        w.machines.home.repo = c.value;
        commitAll(w, w.machines.home, '实验功能', 'player', { 'README.md': 'feature\n' });
        const back = switchBranch(w.machines.home.repo!, MAIN);
        if (back.ok) w.machines.home.repo = back.value;
        commitAll(w, w.machines.home, '主线修复', 'player', { 'app.js': V2['app.js'] + '\n// main\n' });
      }
      return w;
    },
    goal: '站在 main 上，把 feature/x 合并进来，确认历史里多了一个有两个父节点的汇合点。',
    done: C.merge('feature/x', 'merge'),
    hint: '先确认 Current Branch 是 main，再 Branch → Merge into current branch',
  },
  'pr-flow': {
    id: 'pr-flow',
    title: '发起 Pull Request',
    brief: '功能路线已上传。验证：发起 PR 并选对来源与目标。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      const c = createBranch(w.machines.home.repo!, 'feature/x');
      if (c.ok) {
        w.machines.home.repo = c.value;
        commitAll(w, w.machines.home, '实验功能', 'player', { 'README.md': 'feature\n' });
        const back = switchBranch(w.machines.home.repo!, MAIN);
        if (back.ok) w.machines.home.repo = back.value;
      }
      w.remote.branches['feature/x'] = w.machines.home.repo!.branches['feature/x'];
      w.remote.commits = { ...w.remote.commits, ...w.machines.home.repo!.commits };
      return w;
    },
    goal: '在 GitHub 网页发起 Pull Request：来源 feature/x → 目标 main。',
    done: C.pr('create'),
    hint: 'GitHub 网页 → Pull requests → New pull request；注意 base 与 head 的方向',
  },
  'issue-flow': {
    id: 'issue-flow',
    title: '写一张委托单',
    brief: '项目已发布到 GitHub。验证：用 Issue 描述需求。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      return w;
    },
    goal: '在 GitHub 网页新建一个 Issue，写清需求与完成条件。',
    done: C.issue('create'),
    hint: 'GitHub 网页 → Issues → New issue',
  },
  'restore-vs-revert-a': {
    id: 'restore-vs-revert-a',
    title: '放弃未提交的错误修改',
    brief: 'AI 改坏了 style.css（未提交），同时 README.md 有一处正确的修改。验证：只放弃指定文件。',
    build: () => {
      const w = withProject(fresh(), 2);
      w.machines.home.repo = writeFiles(w.machines.home.repo!, { 'style.css': V2['style.css'] + '\nbody { display: none; }\n', 'README.md': '# 我的待办清单\n\n改了说明。\n' });
      say(w, 'ai', '我把整体样式“优化”了一下，你看看？');
      return w;
    },
    goal: '查看 style.css 的差异，然后只放弃 style.css 的修改，保留 README.md 的修改。',
    done: (w, e) => e.type === 'discard' && e.files.includes('style.css') && !!w.machines.home.repo!.index['README.md'] && w.machines.home.repo!.worktree['README.md'] !== w.machines.home.repo!.index['README.md'],
    hint: 'Changes 里点 style.css 看差异 → 右键或“放弃修改”；不要动 README.md',
  },
  'restore-vs-revert-b': {
    id: 'restore-vs-revert-b',
    title: '抵消已提交的错误',
    brief: '最新存档 #3 把应用改坏了。验证：用 Revert 追加抵消存档并确认旧记录仍在。',
    build: () => {
      const w = withProject(fresh(), 2);
      const good = w.machines.home.repo!;
      recordTest(w, hashFiles(good.worktree), 'pass', '添加、完成、删除都正常');
      commitAll(w, w.machines.home, '“优化”样式', 'ai', { 'style.css': V2['style.css'] + '\nbody { display: none; }\n' });
      return w;
    },
    goal: '在 History 里对最新存档执行 Revert，确认历史里旧记录仍在、末尾多了一个抵消存档。',
    done: C.revert(),
    hint: 'History → 点最新的存档 → Revert',
  },
  'tag-release': {
    id: 'tag-release',
    title: 'Tag 与 Release',
    brief: '版本准备好了。验证：分清 Git 里的 Tag 和 GitHub 上的 Release。',
    build: () => withProject(fresh(), 2),
    goal: '打开图鉴，阅读 Tag 与 Release 两张卡片。',
    done: C.openWindow('encyclopedia'),
    hint: '顶栏 → 图鉴 → 搜索 Release',
  },
  'friend-access': {
    id: 'friend-access',
    title: '朋友无权访问私有项目',
    brief: '项目已上传，但是私有且没有给朋友权限。验证：上传 ≠ 朋友可见。',
    build: () => {
      const w = withProject(fresh(), 2);
      publishAll(w);
      w.remote.friendAccess = false;
      say(w, 'friend', '你发的链接我打不开，显示 404。');
      return w;
    },
    goal: '让朋友能打开这个私有项目（提示：GitHub 网页 → Code 标签右侧的 Settings）。然后打开停电侧栏确认“朋友能看到吗”。',
    done: C.web('access', 'grant'),
    hint: '先“以朋友的身份查看”看看 404；回到“我”，点「添加协作者」',
  },
};

export const SCENARIO_LIST = Object.values(PRACTICE);

export const DRILL_CHALLENGE: ScenarioDef = {
  id: 'drill-challenge',
  title: '事故挑战',
  brief: '带未保存输入、未提交修改和未上传存档的“危险状态”。用 ⚡ 侧栏预测，再用演练验证。',
  build: () => {
    const w = withProject(fresh(), 2);
    publishAll(w);
    friendClone(w);
    commitAll(w, w.machines.home, '本地新功能', 'player', V3);
    w.machines.home.repo = writeFiles(w.machines.home.repo!, { 'app.js': w.machines.home.repo!.worktree['app.js'] + '\n// 未提交\n' });
    w.machines.home.editor = { open: 'index.html', buffers: { 'index.html': w.machines.home.repo!.worktree['index.html'].replace('我的小计划', '没保存的标题') } };
    w.machines.home.todos = [{ id: 1, text: '测试待办', done: false }];
    say(w, 'ai', '我刚提交了一个新功能，还顺手改了 app.js。你编辑器里的标题还没保存哦。');
    return w;
  },
  goal: '分别预测“停电重启 / 换电脑 / AI 改坏 / 朋友视角”的结果，再用演练验证。',
  done: (w) => typeof w.flags.drillDone === 'number' && (w.flags.drillDone as number) >= 4,
  hint: '左侧 ⚡ 按钮 → 事故演练 → 四种各做一次',
};

// 事故挑战有独立入口，与自由沙盒共用启动和验收逻辑。
export const SCENARIOS: Record<string, ScenarioDef> = { ...PRACTICE, [DRILL_CHALLENGE.id]: DRILL_CHALLENGE };
