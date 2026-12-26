// 10 · 11 · 12 · 13 · 毕业挑战
import type { ChapterDef } from '../types';
import { C, T } from '../cond';
import { createWorld, commitAll, publishAll, friendClone, friendCommitAndPush, friendPull, newMachine, say, recordTest } from '@/engine/world';
import { buildProject, detectVariant, DEMO_ENV } from '@/data/project';
import { createBranch, switchBranch, writeFiles, MAIN, changes, versionFiles, stageFiles, testResultFor } from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import { activeMachine } from '@/engine/predictor';
import type { FileMap, PullRequest, World } from '@/engine/types';
import { isIgnored, parseIgnore } from '@/engine/gitignore';

const T1 = '待办清单';
const V1 = buildProject({ title: T1 });
const V2 = buildProject({ dark: true, title: T1 });
const V4 = buildProject({ dark: true, filter: 'ok', title: T1 });

function syncedBase(w: ReturnType<typeof createWorld>, variants: FileMap[], messages: string[], authors: ('player' | 'ai')[] = []) {
  w.machines.home.repo = { ...w.machines.home.repo!, initialized: true };
  variants.forEach((f, i) => commitAll(w, w.machines.home, messages[i] ?? `版本${i + 1}`, authors[i] ?? 'player', f));
  publishAll(w);
  friendClone(w);
  w.flags.requiredActions = 'add,complete,delete';
  return w;
}

const stillModified = (w: ReturnType<typeof createWorld>, file: string) => {
  const r = w.machines.home.repo!;
  return (r.worktree[file] ?? '') !== (r.commits[r.branches[r.HEAD]]?.files[file] ?? '');
};

export const CH10: ChapterDef = {
  id: 'ch10',
  title: '同一个地方，听谁的',
  subtitle: '冲突：并排展示、决定保留哪一方',
  minutes: 6,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2], ['可以添加和删除任务了', '增加深色模式']);
    w.aiOffers = ['explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '各改各的标题', objective: '制造一次双方都改同一处的分叉',
      dialogue: [
        { who: 'friend', text: '标题「待办清单」太普通了，我改成「今日任务」，待会推上去。' },
        { who: 'ai', text: '你想改成什么？' },
      ],
      task: '在编辑器里把 index.html 的 <h1> 标题改成「我的小计划」，保存，然后提交「标题改为我的小计划」。',
      hints: ['编辑器打开 index.html，改 <h1 id="app-title"> 里的文字，Ctrl+S', '存档管理器勾选 index.html', '说明「标题改为我的小计划」，创建存档'],
      open: ['editor', 'git'],
      done: C.commit((w, e) => e.files.includes('index.html') && (w.machines.home.repo?.commits[e.id]?.files['index.html'] ?? '').includes('我的小计划')),
      success: '你的存档里标题是「我的小计划」。朋友那边也改了同一个地方。',
    },
    {
      id: 's2', title: '推送被拒，拉取后停下', objective: '遇到冲突就停下来请玩家决定',
      dialogue: [{ who: 'friend', text: '我推上去了！' }],
      setup: (w) => {
        friendCommitAndPush(w, '标题改为今日任务', (cur) => ({ ...cur, 'index.html': cur['index.html'].replace(/<h1 id="app-title">[^<]*<\/h1>/, '<h1 id="app-title">今日任务</h1>') }));
      },
      task: '先试着 Push origin → 被拒绝后 Pull origin。这次 Git 停下来了。',
      hints: ['先 Push origin，看拒绝原因', '再 Pull origin', '存档管理器出现红色横幅：有文件需要你决定'],
      open: ['git'],
      done: C.pull('conflict'),
      wrong: [{ when: C.push(MAIN, false), text: '推送被拒绝：朋友改了同一个文件。先 Pull 看看能不能自动整合。' }],
      concepts: ['conflict'],
      animation: 'conflict',
      success: '两边改了同一行，Git 不知道听谁的，把决定权交给你。文件里出现了 <<<<<<< ======= >>>>>>> 标记。',
    },
    {
      id: 's3', title: '并排看，决定保留哪一方', objective: '并排展示共同原文和双方版本',
      dialogue: [{ who: 'ai', text: '我建议用「今日任务」，更简洁。不过你来决定。' }],
      question: { id: 'ch10q', prompt: '同一个地方，你想保留哪一方？', options: ['我的小计划', '今日任务', '自己写一个'], answer: 0, allowAny: true, explain: '没有标准答案：可以保留任意一方，也可以手写一个新的。AI 只能提建议，决定权在你。' },
      task: '在存档管理器点「解决冲突」：并排查看共同原文、我的版本、朋友的版本，然后选择保留哪一方（或自己写一个）。',
      hints: ['点横幅里的「解决冲突」', '三栏并排：左是共同原文，中是我的，右是朋友的', '选一个，或在上面的框里自己写，然后点「使用这个版本」'],
      open: ['git'],
      done: C.conflictResolve(),
      success: '你做了决定。接下来要“完成合并”，把这个决定变成一个汇合存档。',
    },
    {
      id: 's4', title: '完成合并并检查', objective: '继续完成合并并检查实际标题',
      dialogue: [{ who: 'friend', text: '合并完运行一下，看看实际标题是什么。' }],
      task: '回到存档管理器点「完成合并」创建汇合存档，然后运行应用确认实际标题。',
      hints: ['存档管理器横幅 → 完成合并', '历史图里多了一个汇合点', '运行应用，看页面上的标题'],
      open: ['git', 'preview'],
      track: T.all(T.when(C.mergeDone(), T.set('s10done')), T.when(C.run(), T.set('s10run'))),
      done: (w) => !!w.flags.s10done && !!w.flags.s10run,
      summary: '冲突不是错误，是 Git 在问“听谁的”。解决后继续完成合并。下一章：还有救吗？',
    },
  ],
};

export const CH11: ChapterDef = {
  id: 'ch11',
  title: '还有救吗',
  subtitle: 'Restore / Revert / 修复分支与 PR / Stash',
  minutes: 9,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2, V4], ['可以添加和删除任务了', '增加深色模式', '增加只看未完成功能']);
    const m = w.machines.home;
    // AI 早先“更新说明文档”时把标题写错了：为第 5、6 步的紧急任务埋下真实存在的错别字
    commitAll(w, m, '更新说明文档', 'ai', { ...m.repo!.worktree, 'README.md': m.repo!.worktree['README.md'].replace('# 待办清单', '# 待待清单') });
    recordTest(w, hashFiles(versionFiles(m.repo!)), 'pass', '添加、完成、删除都正常');
    w.aiOffers = ['break-delete', 'fix-delete', 'explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '未提交的错误改动', objective: '只放弃指定修改，保护其他文件',
      dialogue: [{ who: 'ai', text: '我把整体样式“优化”了一下，还更新了 README！' }],
      setup: (w) => {
        const m = w.machines.home;
        m.repo = writeFiles(m.repo!, { 'style.css': m.repo!.worktree['style.css'] + '\nbody { display: none; }\n', 'README.md': m.repo!.worktree['README.md'] + '\n## 使用提示\n点「添加」增加任务。\n' });
      },
      task: '在 Changes 里点 style.css 看差异；然后只对 style.css 点「放弃修改」（Discard）。',
      hints: ['Changes 列表点 style.css，看 + 行：body { display: none; }', '回到列表，style.css 行右侧的「放弃修改」', '确认框会先展示影响范围；只选 style.css'],
      open: ['git'],
      track: T.when(C.viewDiff('style.css'), T.set('s11diff')),
      done: (w, e) => e.type === 'discard' && e.files.includes('style.css') && !e.files.includes('README.md') && stillModified(w, 'README.md'),
      wrong: [{ when: C.discard('README.md'), text: 'README.md 的修改是正确的，不需要放弃。可以用「回到上一步」重来。' }],
      concepts: ['restore'],
      animation: 'restore',
      success: 'style.css 回到了上次存档的样子，README 的修改还在。放弃前先看差异，只放弃指定的文件。',
    },
    {
      id: 's2', title: '已提交的错误', objective: 'Revert 追加抵消存档，旧记录仍在',
      dialogue: [{ who: 'ai', text: '我把删除按钮改成红色了，已经提交！' }],
      setup: (w) => {
        const m = w.machines.home;
        const cur = detectVariant(m.repo!.worktree);
        const bad = commitAll(w, m, '删除按钮改成红色', 'ai', { ...buildProject({ ...cur, redDelete: true, breakDelete: true }), 'README.md': m.repo!.worktree['README.md'] });
        w.flags.s11bad = bad?.id ?? '';
      },
      task: '运行应用，添加一条再点「删除」→ 看到报错后，在历史里对这个存档点「创建抵消存档」（Revert）。',
      hints: ['运行应用，添加一条任务，再点它右边的「删除」：预览底部出现红色报错', '历史窗口点最新的存档「删除按钮改成红色」', '点「创建抵消存档」'],
      open: ['preview', 'history'],
      track: T.when(C.test('fail'), T.set('s11fail')),
      done: (w, e) => !!w.flags.s11fail && e.type === 'revert' && e.id === w.flags.s11bad,
      wrong: [{ when: C.revert(), text: '抵消的不是改坏删除按钮的那个存档。看一下说明：应该选「删除按钮改成红色」。可以用「回到上一步」重来。' }],
      concepts: ['revert'],
      animation: 'revert',
      success: '历史末尾多了一个 Revert 存档，旧记录仍在——没有删除任何历史。运行应用，删除按钮回来了。',
    },
    {
      id: 's3', title: '错误已上传，朋友也拿到了', objective: '走修复分支和 PR，避免改写共享历史',
      dialogue: [{ who: 'friend', text: '我已经拉取了，点删除也报错了！怎么办？' }],
      setup: (w) => {
        const m = w.machines.home;
        const cur = detectVariant(m.repo!.worktree);
        commitAll(w, m, '调整删除按钮样式', 'ai', { ...buildProject({ ...cur, redDelete: true, breakDelete: true }), 'README.md': m.repo!.worktree['README.md'] });
        publishAll(w, MAIN);
        friendPull(w, MAIN);
      },
      question: { id: 'ch11q', prompt: '错误已经上传，朋友也拿到了。怎么修？', options: ['撤销那次提交并强推覆盖历史', '走修复分支和 Pull Request', '让朋友自己回退'], answer: 1, explain: '已经共享的提交不要改写历史（别人手里的路线图会对不上）。用新的提交修复，走 PR 让大家看到。' },
      task: '新建路线 fix/delete-button → 让 AI「请修好删除按钮」→ 提交 → Push → 发 PR（base main）→ 请朋友审查 → 运行应用，添加、完成、删除各一次 → 合并。',
      hints: ['Current Branch → 新建路线：fix/delete-button', '聊天 → 🛠 请修好删除按钮；勾选，提交「修复删除按钮」，Push origin', 'GitHub 网页 → New pull request（base main ← fix/delete-button）→ Request review → 运行验收 → Merge'],
      open: ['git', 'chat', 'github'],
      track: T.all(T.when(C.pr('merge'), T.set('s11merged'))),
      done: (w) => w.remote.pullRequests.some((p) => p.head === 'fix/delete-button' && p.state === 'merged'),
      concepts: ['pr'],
      animation: 'pr',
      success: '修复通过 PR 进了 main，历史里错误的提交和修复的提交都清楚可见，没有人手里的历史被改写。',
    },
    {
      id: 's4', title: '更新本地正式版', objective: '切回 main 并 Pull',
      dialogue: [{ who: 'guide', text: '云端合并了，你电脑上的 main 还没动。' }],
      task: '切换到 main，Pull origin。',
      hints: ['Current Branch → main', 'Pull origin', '历史图里 main 前进到合并后的存档'],
      open: ['git'],
      done: (w, e) => e.type === 'pull' && (e.result === 'ff' || e.result === 'merge') && w.machines.home.repo?.HEAD === MAIN,
    },
    {
      id: 's5', title: '紧急任务打断开发', objective: 'Stash 临时收起做了一半的修改',
      dialogue: [
        { who: 'friend', text: '紧急！README 里「待办清单」写成了「待待清单」，客户看到了！' },
        { who: 'ai', text: '可你 app.js 改到一半……先临时收起（Stash）吧。' },
      ],
      task: '在编辑器里打开 app.js，在第一行后面加一句 console.log("调试中"); 并保存 → 然后点存档管理器顶部的 Stash ▾ 把它临时收起。',
      hints: ['编辑器打开 app.js，加一行 console.log("调试中");，Ctrl+S', '存档管理器顶部 → Stash ▾ → 临时收起', '工作台变干净了；默认只收已跟踪文件的修改'],
      open: ['editor', 'git'],
      done: C.stash(),
      concepts: ['stash'],
      animation: 'stash',
      success: '工作台干净了。注意默认收纳范围：已跟踪文件的修改；未跟踪文件（新文件）不会被收进去。',
    },
    {
      id: 's6', title: '修完紧急任务，取回修改', objective: 'Stash pop',
      dialogue: [{ who: 'friend', text: '拜托了！' }],
      task: '修正 README 的错别字（「待待清单」→「待办清单」）并提交、Push；然后 Stash ▾ 菜单里「取回」app.js 的修改。',
      hints: ['编辑器打开 README.md，把「待待清单」改成「待办清单」，保存', '勾选 README.md，提交「修正错别字」，Push origin', 'Branch 菜单旁的 Stash ▾ → 取回；app.js 的修改回到工作台（准备区状态不会恢复，和 git stash pop 一样）'],
      open: ['editor', 'git'],
      track: T.all(
        T.when(
          C.commit((_w, e) => e.files.includes('README.md')),
          (w, e) => {
            if (e.type === 'commit' && !(w.machines.home.repo?.commits[e.id]?.files['README.md'] ?? '').includes('待待清单')) w.flags.s11fix = true;
          },
        ),
        T.when(C.push(MAIN, true), T.set('s11push')),
      ),
      done: (w, e) => !!w.flags.s11fix && !!w.flags.s11push && e.type === 'stashPop' && e.ok,
      summary: '未提交的错误：Discard 指定文件。已提交的错误：Revert。已共享的错误：修复分支 + PR。被打断：Stash。不把强制推送或 reset --hard 作为初学者默认方案。',
    },
  ],
};

export const CH12: ChapterDef = {
  id: 'ch12',
  title: '修一座桥，还是换个起点',
  subtitle: 'Merge 与 Rebase 对照（可选进阶）',
  minutes: 6,
  optional: true,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    const m = w.machines.home;
    m.repo = { ...m.repo!, initialized: true };
    commitAll(w, m, '初始版本', 'player', V1);
    // 同一组分叉：merge-demo 与 rebase-demo 都从「初始版本」出发，各自 + 实验功能 A、B
    const b = createBranch(m.repo!, 'merge-demo');
    if (b.ok) {
      m.repo = b.value;
      commitAll(w, m, '实验功能 A', 'player', { ...V1, 'README.md': V1['README.md'] + '\nA\n' });
      commitAll(w, m, '实验功能 B', 'player', { ...m.repo.worktree, 'style.css': V1['style.css'] + '\n/* B */\n' });
      const demoHead = m.repo.branches['merge-demo'];
      const back = switchBranch(m.repo!, MAIN);
      if (back.ok) m.repo = back.value;
      commitAll(w, m, '主线修复', 'player', { ...V1, 'app.js': V1['app.js'] + '\n// main: 修复\n' });
      m.repo = { ...m.repo!, branches: { ...m.repo!.branches, 'rebase-demo': demoHead } };
      const toDemo = switchBranch(m.repo!, 'merge-demo');
      if (toDemo.ok) m.repo = toDemo.value;
    }
    w.aiOffers = ['explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '同一组分叉历史，复制两份', objective: 'Merge 副本',
      dialogue: [{ who: 'guide', text: '同一个分叉（主线修复 + 实验功能 A/B）复制成了 merge-demo 和 rebase-demo 两条路线。先在 merge-demo 上合并 main。' }],
      task: '确认 Current Branch 是 merge-demo，Branch → Merge into current branch → main。',
      hints: ['Current Branch 应显示 merge-demo', 'Branch → Merge into current branch → main', '历史图里多了一个汇合点'],
      open: ['git', 'history'],
      done: C.merge('main', 'merge'),
    },
    {
      id: 's2', title: '在另一份上换起点', objective: 'Rebase',
      dialogue: [{ who: 'guide', text: '现在在 rebase-demo 上执行 Rebase：把实验功能 A、B 依次放到 main 的最新存档之后。' }],
      task: '切换到 rebase-demo，Branch → Rebase current branch onto main。',
      hints: ['Current Branch → rebase-demo', 'Branch → Rebase current branch onto… → main', '历史图里 A、B 排成一条直线接在主线修复之后'],
      open: ['git', 'history'],
      done: C.rebase('ok'),
      concepts: ['rebase'],
      animation: 'rebase',
      success: 'A、B 得到了新编号（带 ′ 标记），排在“主线修复”之后，形状是一条直线。',
    },
    {
      id: 's3', title: '对照：文件内容', objective: '最终文件相同',
      dialogue: [{ who: 'friend', text: '两条路线最后做出来的应用一样吗？' }],
      question: { id: 'ch12q1', prompt: '两条路线最终的文件内容一样吗？', options: ['一样', '不一样'], answer: 0, explain: '都是“主线修复 + A + B”，最终内容相同。' },
      task: '切换两条路线，在编辑器里看看 README.md 和 app.js，然后回答。',
      hints: ['分别切到 merge-demo 和 rebase-demo', '看 README.md 末尾有没有 A，app.js 有没有“main: 修复”', '两边内容一样'],
      open: ['git', 'editor'],
      done: C.answer('ch12q1'),
    },
    {
      id: 's4', title: '对照：路线形状和编号', objective: '为什么不要随意改写共享提交',
      dialogue: [{ who: 'friend', text: '可我手里还拿着你的旧路线图（A、B 的旧编号）。你 Rebase 之后，我的图就对不上了。' }],
      question: { id: 'ch12q2', prompt: 'Rebase 之后，实验功能 A、B 的提交编号和原来一样吗？', options: ['一样', '不一样，都有了新编号'], answer: 1, explain: 'Rebase 把提交搬到新起点，每个提交都得到新编号。别人手里的旧编号就对不上了，所以已共享的提交不要随意改写。' },
      task: '打开历史图，对照两条路线的形状和编号。',
      hints: ['历史图里 merge-demo 有汇合点，rebase-demo 是直线', 'rebase-demo 上的 A、B 带有 ′ 标记', 'merge-demo 上的 A、B 保留原编号'],
      open: ['history'],
      track: T.when(C.openWindow('history'), T.set('sawHistory')),
      done: C.and(C.flag('sawHistory'), C.flag('answered:ch12q2')),
      summary: 'Merge 修一座桥：保留分叉形状，加汇合点，编号不变。Rebase 换起点：直线，编号全变。朋友仍拿着旧路线图时，不要随意改写共享提交。毕业挑战不考 Rebase。',
    },
  ],
};

/** 既检查历史快照里的规则，也检查工作台是否确实保留并忽略了 .env。 */
function excludesEnv(files: FileMap) {
  return !('.env' in files) && isIgnored('.env', parseIgnore(files['.gitignore']));
}

function envIgnoredLocally(w: World) {
  const r = activeMachine(w).repo;
  return !!r && changes(r).ignored.some((s) => s.path === '.env');
}

export const CH13: ChapterDef = {
  id: 'ch13',
  title: '差点把秘密发出去了',
  subtitle: '.env、.gitignore、移出跟踪、密钥卫生',
  minutes: 6,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2, V4], ['可以添加和删除任务了', '增加深色模式', '增加只看未完成功能']);
    w.aiOffers = ['env-demo', 'explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: 'AI 生成了一个 .env', objective: '提交前检查清单',
      dialogue: [{ who: 'ai', text: '我创建了一个 .env 示例配置，里面是虚构的 API_KEY。提交时带上哦。' }],
      task: '在聊天里点「⚙️ 接入一个示例配置文件」，然后在存档管理器的 Changes 里找到 .env，看看它的内容。',
      hints: ['聊天 → ⚙️ 接入一个示例配置文件', '存档管理器 Changes 列表里出现 .env（未跟踪）', '点 .env 看内容：API_KEY=DEMO_ONLY_NOT_A_KEY'],
      open: ['chat', 'git'],
      track: T.all(T.when(C.aiRequest('env-demo'), T.set('s13env')), T.when(C.openWindow('git'), T.set('s13git'))),
      done: (w, e) => !!w.flags.s13env && (e.type === 'viewDiff' && e.file === '.env' || (e.type === 'openWindow' && e.window === 'git')),
      success: '.env 里有 API_KEY=DEMO_ONLY_NOT_A_KEY。这是虚构值，但真实项目里它可能是真的密钥。',
    },
    {
      id: 's2', title: '排除并配置 .gitignore', objective: '提交前排除秘密',
      dialogue: [{ who: 'friend', text: '这个文件不应该进存档！' }],
      question: { id: 'ch13q', prompt: '.env 里有 API_KEY。它应该进存档吗？', options: ['应该，AI 说了要带上', '不应该，密钥和本地配置只留在本机'], answer: 1, explain: '密钥、令牌、本地配置不应进入存档，更不应该上传。' },
      task: '打开 .gitignore，加一行 .env 并保存；确认 .env 从 Changes 里消失（变成“已忽略”）；然后只提交 app.js 和 .gitignore，说明「接入示例配置（忽略 .env）」。',
      hints: ['编辑器打开 .gitignore，加一行 .env，保存', '.env 变成“已忽略”，不再出现在待提交列表', '勾选 app.js 和 .gitignore（不要勾 .env），创建存档'],
      open: ['editor', 'git'],
      done: C.commit((w, e) => {
        const files = activeMachine(w).repo!.commits[e.id].files;
        return envIgnoredLocally(w) && excludesEnv(files) && !!detectVariant(files).envComment;
      }),
      wrong: [
        { when: C.commit((_w, e) => e.files.includes('.env')), text: '这次存档把 .env 收进去了。真实世界里密钥一旦泄漏就应立即撤销或轮换。可以用「回到上一步」重来。' },
        { when: C.commit(), text: '请确认 .gitignore 里单独一行写着 .env，行首不要加 #。把遗漏的 app.js 或 .gitignore 的改动也提交。' },
      ],
      concepts: ['gitignore', 'secret'],
      animation: 'gitignore',
      success: '存档里有 app.js 和 .gitignore，没有 .env。停电侧栏会提示它“只在本机，需单独妥善保管”。',
    },
    {
      id: 's3', title: '文件已经被跟踪了', objective: '忽略规则不会自动停止跟踪',
      dialogue: [
        { who: 'ai', text: '我又加了一个 .env.local，这次已经提交了，还写进了 .gitignore！' },
        { who: 'friend', text: '你的 .env.local 已经在历史里了！' },
        { who: 'guide', text: '忽略规则只对尚未跟踪的文件生效。已经被跟踪的文件需要额外“移出跟踪”。' },
      ],
      setup: (w) => {
        const m = w.machines.home;
        // 先明确把示例 .env.local 纳入跟踪，再写入规则。已忽略的 .env 不可被一起收进来。
        m.repo = stageFiles(writeFiles(m.repo!, { '.env.local': DEMO_ENV.replace('API_KEY', 'LOCAL_KEY') }), ['.env.local']);
        commitAll(w, m, '添加本地配置', 'ai', { '.gitignore': m.repo.worktree['.gitignore'].trimEnd() + '\n.env.local\n' });
      },
      task: '在文件管理器里对 .env.local 点「移出跟踪（保留本地文件）」，然后回到存档管理器提交这次变更。',
      hints: ['它已经被跟踪，所以不会出现在 Changes 列表里——去文件管理器找', '文件管理器里 .env.local 这一行右侧（鼠标移上去）有「移出跟踪」', '.env.local 显示为“准备区：已删除”，但文件还在；保持勾选，直接提交「移出跟踪 .env.local」'],
      open: ['explorer', 'git'],
      done: C.commit((w, e) => {
        const r = activeMachine(w).repo!;
        const files = r.commits[e.id].files;
        return e.files.includes('.env.local') && !('.env.local' in files) && !!r.worktree['.env.local']
          && excludesEnv(files) && isIgnored('.env.local', parseIgnore(files['.gitignore']));
      }),
      success: '本地文件还在，但不再被跟踪。历史里旧的存档仍包含它——删除当前文件无法抹掉历史。真实密钥一旦泄漏应立即撤销或轮换。',
      summary: '.gitignore 让文件不进存档，但不会自动停止跟踪；已跟踪的用“移出跟踪”。真实密钥一旦泄漏，立即撤销或轮换。接下来：毕业挑战。',
    },
  ],
};

const graduationPr = (p: PullRequest) => p.base === MAIN && p.head !== MAIN && p.linkedIssue === 1;

function reviewedFix(p: PullRequest) {
  const last = p.reviews.filter((r) => r.state !== 'commented').at(-1);
  return graduationPr(p) && last?.state === 'approved' && p.reviews.some((r) => r.state === 'changes_requested');
}

export const GRADUATION: ChapterDef = {
  id: 'grad',
  title: '今天你负责',
  subtitle: '毕业挑战：独立完成一次协作',
  minutes: 15,
  freeFlow: true,
  pauseAt: [3, 7],
  uiMode: 'real',
  unlockWindows: ['github'],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2, V4], ['可以添加和删除任务了', '增加深色模式', '增加只看未完成功能']);
    w.remote = {
      ...w.remote,
      issues: [
        {
          id: 1,
          title: '一键清除已完成任务，还要能取消',
          body: '朋友：已完成任务越来越多，想一次清掉。但手滑点了要能取消。',
          acceptance: '1. 有「清除已完成」按钮；2. 点击后先询问确认，可取消；3. 确认后已完成的任务消失，未完成的不受影响；4. 清除后可以撤销。',
          labels: ['enhancement'],
          assignee: 'player',
          state: 'open',
          comments: [{ author: 'friend', text: '验收时我会看这四条。', time: 0 }],
          kind: 'feature',
        },
      ],
      nextIssue: 2,
    };
    w.machines.other = newMachine('other', '你的新电脑');
    w.at = 'other';
    w.aiOffers = ['clear-done-v1', 'clear-done-undo', 'explain-status', 'explain-friend'];
    w.flags.requiredActions = 'add,complete,delete,clear,cancelClear,undoClear';
    w.flags.gradStart = 0;
    say(w, 'friend', '今天你负责：Issue #1 交给你了。验收条件写在委托单里。做完发 PR 给我。');
    return w;
  },
  steps: [
    {
      id: 'g1', title: '取得工程并运行', objective: 'Clone + 运行',
      dialogue: [{ who: 'friend', text: '你的新电脑上还没有项目哦。' }],
      task: '在新电脑上取得工程，运行一次应用。',
      hints: ['存档管理器 → Clone repository', '取得后点 ▶ 运行应用', '如果有未保存的输入，先保存'],
      track: T.when(C.clone(), T.set('g1clone')),
      done: (w, e) => !!w.flags.g1clone && w.at === 'other' && e.type === 'run',
    },
    {
      id: 'g2', title: '阅读委托', objective: '读 Issue',
      dialogue: [],
      task: '打开 Issue #1，读完验收条件。',
      hints: ['GitHub 网页 → Issues', '点开「一键清除已完成任务，还要能取消」', '四条验收条件都要满足'],
      done: C.issue('view'),
    },
    {
      id: 'g3', title: '同步最新内容', objective: 'Pull main',
      dialogue: [],
      task: '确认 main 是最新的。',
      hints: ['Fetch origin 看看有没有 ↓ 数字', 'Pull origin', '如果提示已是最新，也算完成'],
      done: (w, e) => e.type === 'pull' && activeMachine(w).repo?.HEAD === MAIN && ['uptodate', 'ff', 'merge'].includes(e.result),
    },
    {
      id: 'g4', title: '开实验路线', objective: 'Branch',
      dialogue: [],
      task: '从 main 开一条实验路线（名字自定，建议 feature/clear-done）。',
      hints: ['Current Branch → 新建路线', '不要直接在 main 上做', ''],
      done: C.branch(),
    },
    {
      id: 'g5', title: '委托 AI', objective: 'aiRequest',
      dialogue: [],
      task: '让 AI 实现这个功能。',
      hints: ['聊天窗口里有「🧹 请实现委托」', 'AI 说做完了，别急着信', ''],
      done: C.and(C.aiRequest('clear-done-v1'), C.worktreeContains('index.html', 'clear-done-btn')),
    },
    {
      id: 'g6', title: '检查差异', objective: 'Diff',
      dialogue: [],
      task: '看看 AI 到底改了什么：查看 app.js 的改动对比。',
      hints: ['存档管理器 Changes → 点 app.js', '注意看多了哪些文件', ''],
      done: C.viewDiff('app.js'),
    },
    {
      id: 'g7', title: '排除秘密', objective: '.gitignore',
      dialogue: [],
      task: 'AI 顺手生成的 .env 不能进存档：把它写进 .gitignore，并确认它不在待提交列表里。',
      hints: ['Changes 里有一个 .env', '编辑 .gitignore，单独加一行 .env', '保存后 .env 显示为“已忽略”'],
      done: envIgnoredLocally,
    },
    {
      id: 'g8', title: '提交', objective: 'Commit（不含 .env）',
      dialogue: [],
      task: '提交改动（说明里写清楚做了什么），不要包含 .env。',
      hints: ['勾选 index.html、style.css、app.js、.gitignore', 'Summary 写「实现清除已完成」之类', 'Commit'],
      done: C.commit((w, e) => {
        const r = activeMachine(w).repo!;
        const files = r.commits[e.id].files;
        return r.HEAD !== MAIN && excludesEnv(files) && !!files['index.html']?.includes('clear-done-btn')
          && !!files['app.js']?.includes('clearBtn.addEventListener');
      }),
    },
    {
      id: 'g9', title: '推送', objective: 'Push',
      dialogue: [],
      task: '把这条路线上传到 GitHub。',
      hints: ['Push origin / Publish branch', '顶部云端条会多出这条路线', ''],
      done: (w, e) => e.type === 'push' && e.ok && e.branch !== MAIN,
    },
    {
      id: 'g10', title: '发起 PR', objective: 'Pull Request',
      dialogue: [],
      task: '发起 Pull Request：来源是你的实验路线，目标是 main；说明里关联 Issue #1。',
      hints: ['GitHub 网页 → Pull requests → New pull request', 'base: main ← compare: 你的路线', '说明里写 Closes #1'],
      done: (w, e) => {
        const pr = w.remote.pullRequests.at(-1);
        return e.type === 'pr' && e.action === 'create' && !!pr && graduationPr(pr) && pr.state === 'open';
      },
    },
    {
      id: 'g11', title: '处理审查', objective: 'Review → fix → push',
      dialogue: [],
      task: '请朋友审查；按审查意见让 AI 修复，提交并推到同一条路线；再请朋友批准。',
      hints: ['PR 页面 → Request review', '聊天 → 🛠 按审查意见修复 → 提交 → Push origin', '再 Request review，朋友会批准'],
      done: (w) => w.remote.pullRequests.some((p) => p.state === 'open' && reviewedFix(p) && w.remote.branches[p.head] !== p.headAtCreate),
    },
    {
      id: 'g12', title: '测试取消和确认两条路径', objective: '测试',
      dialogue: [],
      task: '运行应用：添加、完成、删除各一次；点「清除已完成」后先取消一次，再确认一次，再撤销一次。',
      hints: ['先添加两条，完成其中一条', '点清除 → 取消 → 任务还在；再点清除 → 确认 → 消失', '再点撤销 → 回来了'],
      done: C.test('pass'),
    },
    {
      id: 'g13', title: '合并并更新本地正式版', objective: 'Merge + Pull main',
      dialogue: [],
      task: '合并 PR；然后切回 main，Pull，确认正式版已有新功能。',
      hints: ['PR 页面 → Merge pull request', 'Current Branch → main', 'Pull origin'],
      done: (w) => {
        // 尚未 Fetch 时，旧的 origin/main 与本机 main 一样，云端却可能早已合并。
        const r = activeMachine(w).repo;
        if (w.at !== 'other' || r?.HEAD !== MAIN || r.branches[MAIN] !== w.remote.branches[MAIN]) return false;
        const files = r.commits[r.branches[MAIN]].files;
        return w.remote.issues.some((issue) => issue.id === 1 && issue.state === 'closed')
          && w.remote.pullRequests.some((p) => p.state === 'merged' && reviewedFix(p))
          && excludesEnv(files) && !!files['app.js']?.includes("'confirm-yes'")
          && testResultFor(w.tests, hashFiles(files)) === 'pass';
      },
    },
  ],
};
