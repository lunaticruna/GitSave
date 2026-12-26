// 05 · 06 · 07 · 08 · 09
import type { ChapterDef } from '../types';
import { C, T } from '../cond';
import { createWorld, commitAll, publishAll, friendClone, friendCommitAndPush, say } from '@/engine/world';
import { buildProject } from '@/data/project';
import { activeMachine } from '@/engine/predictor';
import { createBranch, MAIN, switchBranch, testResultFor, versionFiles } from '@/engine/git';
import { hashFiles } from '@/engine/hash';
import type { FileMap, World } from '@/engine/types';

const T1 = '我的待办清单';
const V1 = buildProject({ title: T1 });
const V2 = buildProject({ dark: true, title: T1 });
const V3 = buildProject({ dark: true, deleteBug: true, title: T1 });
const V4 = buildProject({ dark: true, filter: 'ok', title: T1 });

/** 当前工作台内容是否有测试通过记录 */
function testPass(w: World): boolean {
  const m = activeMachine(w);
  return !!m.repo && testResultFor(w.tests, hashFiles(versionFiles(m.repo))) === 'pass';
}

function syncedBase(w: ReturnType<typeof createWorld>, variants: FileMap[], messages: string[], authors: ('player' | 'ai')[] = []) {
  w.machines.home.repo = { ...w.machines.home.repo!, initialized: true };
  variants.forEach((f, i) => commitAll(w, w.machines.home, messages[i] ?? `版本${i + 1}`, authors[i] ?? 'player', f));
  publishAll(w);
  friendClone(w);
  w.flags.requiredActions = 'add,complete,delete';
  return w;
}

export const CH05: ChapterDef = {
  id: 'ch05',
  title: '到底往哪边送',
  subtitle: 'Push / Pull / Fetch 的方向；分叉与整合',
  minutes: 8,
  unlockWindows: ['quiz'],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2], ['可以添加和删除任务了', '增加深色模式']);
    w.aiOffers = ['explain-status', 'explain-friend'];
    return w;
  },
  steps: [
    {
      id: 's1', title: 'AI 说“我已经提交啦”', objective: '谁有新东西？谁需要它？→ Push',
      dialogue: [
        { who: 'friend', text: '你说 AI 把标题改成了「我的小计划」，可我打开 GitHub 怎么还是老样子？' },
      ],
      setup: (w) => {
        commitAll(w, w.machines.home, '标题改为我的小计划', 'ai', buildProject({ dark: true, title: '我的小计划', keepInput: true }));
      },
      question: { id: 'ch05q1', prompt: '谁有新东西？谁需要它？', options: ['我的电脑有新东西，朋友需要它', '朋友有新东西，我需要它'], answer: 0, explain: '刚开始时，电脑有三个存档，云端只有两个。新东西在你这边。' },
      task: '在存档管理器选一个动作：向上「上传」（Push origin）还是向下「取回」（Pull origin）？让朋友能看到 #3。',
      hints: ['看存档管理器顶部的方向提示：↑1 表示有 1 个存档待上传', '云端在上、电脑在下：新东西在电脑里 → 向上送', '点「Push origin」'],
      open: ['git'],
      done: C.push(MAIN, true),
      wrong: [{ when: C.pull(), text: '取回（Pull）之后什么都没变：云端暂时没有新内容，朋友依然看不到。新东西在你这边，应该向上送。' }],
      concepts: ['push'],
      animation: 'push',
      success: '你把 #3 的副本推到了 GitHub（Push）。朋友打开网页就能看到，朋友的电脑还在 #2，要等他自己取回。',
    },
    {
      id: 's2', title: '朋友上传了修复', objective: '向下获取并整合 → Pull',
      dialogue: [{ who: 'friend', text: '之前添加任务后，输入框里的字一直留着。我修好了，已经上传。' }],
      setup: (w) => {
        friendCommitAndPush(w, '添加后清空输入框', (cur) => ({
          ...cur, 'app.js': cur['app.js'].replace('  addTodo(text);', "  addTodo(text);\n  input.value = '';"),
        }));
      },
      question: { id: 'ch05q2', prompt: '谁有新东西？谁需要它？', options: ['朋友有新东西，我需要它', '我有新东西，朋友需要它'], answer: 0, explain: '朋友刚上传时，云端比你的电脑多一个存档。' },
      task: '做一个动作，让电脑拿到修复：先试试方向，看看结果。',
      hints: ['先点 Fetch origin 看看 ↑↓ 数字', '↓1 表示云端有 1 条新记录待取回', '点「Pull origin」'],
      open: ['git'],
      done: C.pull('ff'),
      wrong: [{ when: C.push(MAIN, false), text: '推送被拒绝：云端有你没有的新记录。这不是出错，是 Git 在保护朋友的成果。先取回（Pull）。' }],
      concepts: ['pull'],
      animation: 'pull',
      success: '先检查云端，再整合到当前路线：Pull。点「运行应用」，试试添加任务。输入框现在会自动清空。',
    },
    {
      id: 's3', title: '只想看看朋友做了什么', objective: 'Fetch 只更新“上次查到的云端情况”',
      dialogue: [
        { who: 'friend', text: '我又改了点样式，推上去了。' },
        { who: 'ai', text: '想看看朋友做了什么，但先不动我们的应用？' },
      ],
      setup: (w) => {
        friendCommitAndPush(w, '缩小任务行间距', (cur) => ({
          ...cur, 'style.css': cur['style.css'].replace('padding: 10px 0;', 'padding: 6px 0;'),
        }));
      },
      task: '执行「只检查云端」（Fetch origin），然后打开停电侧栏，看“上次检查”的变化。',
      hints: ['存档管理器 → Fetch origin', '点左上角 ⚡', '看「朋友能看到吗」一段里的“上次检查时”'],
      open: ['git'],
      track: T.all(T.when(C.fetch(), T.set('s3fetch')), T.when(C.blackout(), T.set('sawBlackout'))),
      done: (w) => !!w.flags.s3fetch && w.flags.sawBlackout === true && (activeMachine(w).repo?.tracking['origin/main'] ?? '') !== (activeMachine(w).repo?.branches[MAIN] ?? ''),
      wrong: [{ when: C.pull('ff'), text: '应用也一起更新了。点「回到上一步」撤销这次取回，再选「只检查云端」。' }],
      success: '已查到新记录：origin/main 指向新存档，但你的 main 和工作台没变，运行效果也没变。',
      concepts: ['fetch', 'tracking'],
      animation: 'fetch',
    },
    {
      id: 's4', title: '双方各自改了不同文件', objective: '推送被拒 → 先整合、测试、再推送',
      dialogue: [
        { who: 'ai', text: '我在 README 加了一段说明，提交了。' },
        { who: 'friend', text: '我也改了 app.js。点「添加」后光标会回到输入框，可以接着打字。' },
      ],
      setup: (w) => {
        const m = w.machines.home;
        commitAll(w, m, 'README 增加说明', 'ai', { ...m.repo!.worktree, 'README.md': m.repo!.worktree['README.md'] + '\n## 协作\n改动前先 Pull。\n' });
        friendCommitAndPush(w, '添加完成后焦点回到输入框', (cur) => ({
          ...cur, 'app.js': cur['app.js'].replace("  input.value = '';", "  input.value = '';\n  input.focus();"),
        }));
      },
      task: '先试着 Push origin → 被拒绝后，打开历史图看“共同起点”和两边的新记录 → Pull origin 整合 → 运行应用，添加、完成、删除各做一次 → 再 Push。',
      hints: ['先 Push，看看拒绝的原因', '历史图里 origin/main 和 main 从同一个节点分叉', 'Pull 之后会多一个汇合点；运行应用做一次完整测试，再 Push'],
      open: ['git', 'preview', 'history'],
      track: T.when(C.pull('merge'), T.set('s4merged')),
      // 可以先整合再推送。提前推送后，允许补测同一存档，无需制造改动重推。
      done: (w, e) => {
        const r = activeMachine(w).repo!;
        return !!w.flags.s4merged && r.HEAD === MAIN && r.branches[MAIN] === w.remote.branches[MAIN]
          && (C.push(MAIN)(w, e) || C.test()(w, e)) && C.headTestedPass()(w, e);
      },
      wrong: [
        { when: C.push(MAIN, false), text: '推送被拒绝：朋友的新记录在云端，你们从共同起点分叉了。先 Pull 整合，测试通过后再 Push。' },
        { when: C.push(MAIN), text: '已经上传。现在点「运行应用」，添加、完成、删除各做一次，补测上传的这个版本。' },
      ],
      concepts: ['merge', 'ff'],
      animation: 'merge',
      success: '合并产生了一个汇合点。现在上传的这一版也通过了测试。这里默认采用合并策略，其他配置可能不同（例如 rebase）。',
    },
    {
      id: 's5', title: '口诀与复练', objective: '随机场景复练，不依赖固定选项位置',
      dialogue: [{ who: 'guide', text: '口诀：我改好了，推上去。别人改了，拉回来。只想看看，先检查。' }],
      task: '复练：下面会随机出现场景，选出正确的动作。答对两道不同的题就过关。选完会告诉你原因。',
      hints: ['先问自己：谁有新东西？', '新东西在我这边 → Push；在云端 → Pull；只想看看 → Fetch', '认真读每个场景的第一句话'],
      syncDrill: 2,
      done: C.scenarioDone(2),
      summary: '我改好了，推上去（Push）。别人改了，拉回来（Pull）。只想看看，先检查（Fetch）。下一章：放心试，别动正式版。',
    },
  ],
};

export const CH06: ChapterDef = {
  id: 'ch06',
  title: '放心试，别动正式版',
  subtitle: 'Branch / Switch；功能分支与正式版的区别；切换保护',
  minutes: 7,
  unlockWindows: ['github'],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, { ...V1, 'README.md': V1['README.md'] + '\n## 快捷键\n- Enter 添加任务\n' }], ['可以添加和删除任务了', '更新说明文档']);
    w.aiOffers = ['dark-good', 'explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '建立实验路线', objective: '从可用的 main 创建 feature/dark-mode',
      dialogue: [
        { who: 'friend', text: '深色模式能不能先在别处试？别动正式版。' },
        { who: 'guide', text: '从可用的 main 创建一条实验路线 feature/dark-mode（Branch）。' },
      ],
      task: '打开存档管理器顶部的「Current Branch: main」，在「新建路线」里输入 feature/dark-mode，再点加号。',
      hints: ['存档管理器顶部 Current Branch 下拉 → 新建路线', '名字输入 feature/dark-mode', '创建后打开历史图，看两枚标记指向同一个存档'],
      open: ['git', 'history'],
      done: C.branch('feature/dark-mode'),
      concepts: ['branch', 'head'],
      animation: 'branch',
      success: '历史图里出现两枚标记（main 和 feature/dark-mode），起初指向同一个存档。',
    },
    {
      id: 's2', title: '让 AI 改界面并提交', objective: '在实验路线上工作',
      dialogue: [{ who: 'ai', text: '这条路线上我可以放心改了！叫我一声。' }],
      task: '在聊天里点「🌙 请添加深色模式」，然后勾选改动、说明写「增加深色模式」、创建存档。',
      hints: ['聊天 → 🌙 请添加深色模式', '存档管理器勾选 3 个文件', '说明写「增加深色模式」，点创建存档'],
      open: ['chat', 'git'],
      done: C.commit((w, e) => {
        const r = w.machines.home.repo!;
        const files = r.commits[e.id].files;
        return r.HEAD === 'feature/dark-mode' && files['index.html']?.includes('id="theme-btn"')
          && files['app.js']?.includes('themeBtn.addEventListener') && files['style.css']?.includes('body.dark');
      }),
      wrong: [{ when: C.commit(), text: '实验路线需要网页、样式和脚本这三份改动。切到 feature/dark-mode，把缺的文件也存下来。' }],
      success: '实验路线前进了一步，main 还停在原处。',
    },
    {
      id: 's3', title: '来回切换', objective: 'Switch 更新工作台',
      dialogue: [{ who: 'guide', text: '来回切换（Switch），看看工作台文件和运行效果怎么变。' }],
      task: '切换到 main，运行一次应用；再切回 feature/dark-mode，再运行一次。',
      hints: ['Current Branch 下拉切换到 main', '点 ▶ 运行应用：没有深色按钮', '再切回 feature/dark-mode 运行：按钮回来了'],
      track: T.ranOnBranch(),
      done: (w) => activeMachine(w).repo?.HEAD === 'feature/dark-mode' && ['main', 'feature/dark-mode'].every((b) => String(w.flags.ranOn ?? '').split(',').includes(b)),
      concepts: ['switch'],
      success: '切换路线会更新工作台：main 上没有深色按钮，feature/dark-mode 上有。',
    },
    {
      id: 's4', title: '上传实验路线', objective: 'Publish branch',
      dialogue: [{ who: 'friend', text: '我想在你的 GitHub 上分别打开两条路线看看。' }],
      task: '点「Publish branch」把 feature/dark-mode 上传。',
      hints: ['存档管理器顶部有「Publish branch」', '上传后云端条会多一条 feature/dark-mode', '注意 main 没有变化'],
      done: C.push('feature/dark-mode', true),
      success: '云端多了一条路线。注意：正式版 main 没变。',
    },
    {
      id: 's5', title: '朋友看两条路线', objective: '云端有功能分支 ≠ 正式版有该功能',
      dialogue: [{ who: 'friend', text: '网页上我能切到 feature/dark-mode 吗？' }],
      task: '打开 GitHub 网页，把分支切到 feature/dark-mode 看看文件，和刚才的 main 对比。',
      hints: ['任务栏 → GitHub 网页', '左上角的分支切换器选 feature/dark-mode', 'index.html 里有 theme-btn；切回 main 就没有了'],
      open: ['github'],
      done: C.web('switchBranch', 'feature/dark-mode'),
      success: '网页上能分别打开两条路线。但云端有功能分支，不代表正式版 main 已有该功能。',
    },
    {
      id: 's6', title: '切换保护', objective: '工作台有可能被覆盖的改动时阻止切换',
      dialogue: [{ who: 'ai', text: '我顺手改了 style.css 的按钮颜色，还没存档。现在切换到 main 会怎样？' }],
      setup: (w) => {
        const m = w.machines.home;
        m.repo = { ...m.repo!, worktree: { ...m.repo!.worktree, 'style.css': m.repo!.worktree['style.css'] + '\n#add-btn { background: #d98c2b; }\n' } };
        say(w, 'ai', '我在 feature/dark-mode 上改了 style.css（已保存，未提交）。');
      },
      question: { id: 'ch06q', prompt: '现在直接切换到 main 会怎样？', options: ['能切换，修改自动跟过去', '会被拒绝，因为会覆盖没存档的修改'], answer: 1, explain: 'style.css 在两条路线上内容不同，直接切换会丢掉你的修改，Git 会拒绝。' },
      task: '试试切换到 main；被拒绝后，先为 style.css 创建存档，再切换。',
      hints: ['Current Branch 下拉选 main，看拒绝原因', '存档管理器勾选 style.css，写说明，创建存档', '再切换到 main 就成功了'],
      track: T.when(C.switch('main', false), T.set('ch06refused')),
      done: (w, e) => !!w.flags.ch06refused && e.type === 'switch' && e.to === 'main' && e.ok,
      wrong: [{ when: C.switch('main', false), text: '切换被拒绝：Git 发现 style.css 在两条路线上内容不同，直接切换会覆盖你的修改。先存档（Commit）或放弃（Discard）。' }],
      summary: '路线（Branch）让试验不影响正式版；切换（Switch）会更新工作台，遇到会覆盖的修改会拒绝。下一章：两份成果我都想要。',
    },
  ],
};

export const CH07: ChapterDef = {
  id: 'ch07',
  title: '两份成果我都想要',
  subtitle: '快进合并与三方合并；验收',
  minutes: 6,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2, V3], ['可以添加和删除任务了', '增加深色模式', '调整任务列表'], ['player', 'player', 'ai']);
    const m = w.machines.home;
    const b = createBranch(m.repo!, 'feature/dark-mode');
    if (b.ok) {
      m.repo = b.value;
      commitAll(w, m, '深色模式按钮润色', 'player', buildProject({ dark: true, deleteBug: true, polish: true, title: T1 }));
      const back = switchBranch(m.repo!, MAIN);
      if (back.ok) m.repo = back.value;
      const q = createBranch(m.repo!, 'feature/quick-fix');
      if (q.ok) {
        m.repo = q.value;
        commitAll(w, m, '修正 README 错别字', 'friend', { 'README.md': V1['README.md'] + '\n（已修正说明）\n' });
        const back2 = switchBranch(m.repo!, MAIN);
        if (back2.ok) m.repo = back2.value;
      }
    }
    publishAll(w, 'feature/dark-mode');
    publishAll(w, 'feature/quick-fix');
    publishAll(w, MAIN);
    w.remote.branches['feature/dark-mode'] = m.repo!.branches['feature/dark-mode'];
    w.remote.commits = { ...w.remote.commits, ...m.repo!.commits };
    w.aiOffers = ['fix-delete', 'finish-dark', 'explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '正式路线没动时直接前进', objective: '快进（Fast-forward）',
      dialogue: [{ who: 'guide', text: '先把小修小补的路线 feature/quick-fix 合进 main，看看会发生什么。' }],
      question: { id: 'ch07q1', prompt: '你现在站在哪条路？', options: ['main（正式版）', 'feature/dark-mode'], answer: 0, explain: 'Current Branch 显示 main。合并会把别人的成果带进你站的路线。' },
      task: '确认 Current Branch 是 main，然后 Branch → Merge into current branch → feature/quick-fix。',
      hints: ['看存档管理器顶部 Current Branch', 'Branch 菜单 → Merge into current branch', '选 feature/quick-fix；历史图里 main 的标记直接前进，没有新节点'],
      open: ['git', 'history'],
      done: C.merge('feature/quick-fix', 'ff'),
      concepts: ['merge', 'ff'],
      animation: 'merge',
      success: 'main 没有新改动，所以标记直接前进（快进 Fast-forward），没有新节点。',
    },
    {
      id: 's2', title: '正式路线修好删除功能', objective: '在 main 上独立进展',
      dialogue: [{ who: 'friend', text: '删除按钮还是坏的！点了任务没删掉，其它全没了。' }],
      task: '确认在 main 上：点「🛠 请修好删除按钮」，提交「修好删除功能」，然后 Push origin。',
      hints: ['聊天 → 🛠 请修好删除按钮', '存档管理器勾选 app.js，说明「修好删除功能」', 'Push origin'],
      open: ['chat', 'git'],
      track: T.all(T.when(C.commit(), T.set('s2commit')), T.when(C.push(MAIN, true), T.set('s2push'))),
      done: (w) => !!w.flags.s2commit && !!w.flags.s2push && w.machines.home.repo?.HEAD === MAIN,
      success: 'main 前进了一步。实验路线还停在老地方，两边各有进展了。',
    },
    {
      id: 's3', title: '实验路线完成深色模式', objective: '在 feature 路线上独立进展',
      dialogue: [{ who: 'ai', text: '轮到实验路线收尾了。' }],
      task: '切换到 feature/dark-mode，点「✨ 把深色模式收尾」，提交「深色模式完成」，然后 Push origin。',
      hints: ['Current Branch 切到 feature/dark-mode', '聊天 → ✨ 把深色模式收尾；勾选 style.css，提交「深色模式完成」', 'Push origin'],
      open: ['git', 'chat'],
      track: T.all(T.when(C.commit(), T.set('s3commit')), T.when(C.push('feature/dark-mode', true), T.set('s3push'))),
      done: (w) => !!w.flags.s3commit && !!w.flags.s3push && w.machines.home.repo?.HEAD === 'feature/dark-mode',
      success: '现在两条路线各有独立的存档，从同一个节点分叉。',
    },
    {
      id: 's4', title: '把实验成果合进正式版', objective: '三方合并产生汇合节点',
      dialogue: [{ who: 'guide', text: '先问自己：你现在站在哪条路？想把谁的成果带到这里？' }],
      question: { id: 'ch07q2', prompt: '想把深色模式带进正式版，应该怎么做？', options: ['站在 feature/dark-mode，把 main 合并进来', '站在 main，把 feature/dark-mode 合并进来'], answer: 1, explain: '合并会把对方的成果带进你站的路线。正式版在 main。' },
      task: '切换到 main，Branch → Merge into current branch → feature/dark-mode。',
      hints: ['先切到 main', 'Branch → Merge into current branch → feature/dark-mode', '历史图里多了一个有两个父节点的汇合点'],
      open: ['git', 'history'],
      done: C.merge('feature/dark-mode', 'merge'),
      concepts: ['merge'],
      animation: 'merge',
      success: '这次两边都有独立进展，所以多了一个汇合节点（两个父节点）。动画里两条线汇到一起。',
    },
    {
      id: 's5', title: '验收', objective: '同时测试删除和深色模式',
      dialogue: [{ who: 'friend', text: '合并完先测一下删除和深色模式，别又把能用的弄坏了。' }],
      task: '运行应用：添加、完成、删除各做一次，再切换一次深色模式，让测试记录变为通过。',
      hints: ['点 ▶ 运行应用', '添加 → 完成 → 删除，再点深色按钮', '预览下方的测试清单全打勾后，会记录“通过”'],
      open: ['preview'],
      track: T.when(C.preview('theme', true), T.set('s5theme')),
      done: (w) => !!w.flags.s5theme && testPass(w),
      summary: '合并（Merge）：对方路线不变，当前路线前进或增加汇合点。正式版没动时是快进；两边都有进展时多一个汇合点。下一章：朋友留了一张委托单。',
    },
  ],
};

export const CH08: ChapterDef = {
  id: 'ch08',
  title: '朋友留了一张委托单',
  subtitle: 'Issue：需求、完成条件、标签、指派、评论',
  minutes: 6,
  unlockWindows: ['github'],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2, V4], ['可以添加和删除任务了', '增加深色模式', '增加只看未完成功能']);
    w.aiOffers = ['explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '建立委托单', objective: 'Issue 用来描述需求',
      dialogue: [{ who: 'friend', text: '我想要一个「一键清除已完成任务」的功能。你能在 GitHub 上开一张委托单吗？' }],
      task: '打开 GitHub 网页 → Issues → New issue，标题写「一键清除已完成任务」。',
      hints: ['任务栏 → GitHub 网页', '顶部标签 Issues → New issue', '标题写「一键清除已完成任务」，点 Submit'],
      open: ['github'],
      done: C.issue('create'),
      success: '委托单（Issue）建好了，编号 #1。',
    },
    {
      id: 's2', title: '写清需求和完成条件', objective: '好的委托单可以被验收',
      dialogue: [{ who: 'guide', text: '写清“要什么”和“怎样算做完”，别人才能验收。' }],
      task: '在委托单里填写需求描述和完成条件（例如：点按钮后已完成的任务消失，未完成的不受影响）。',
      hints: ['打开刚建的 Issue，点编辑', '需求描述和完成条件两个框都填', '保存'],
      open: ['github'],
      done: C.issue('edit'),
    },
    {
      id: 's3', title: '标签、评论、指派', objective: '组织委托单',
      dialogue: [{ who: 'friend', text: '顺便加个标签、指派一下负责人？' }],
      task: '给委托单添加标签（如 enhancement）、指派负责人、写一条评论。',
      hints: ['Issue 右侧有 Labels / Assignees', '三个动作都要做一次', '写一条评论，比如“这周做”'],
      open: ['github'],
      track: T.all(T.when(C.issue('label'), T.set('s8label')), T.when(C.issue('assign'), T.set('s8assign')), T.when(C.issue('comment'), T.set('s8comment'))),
      done: (w) => !!w.flags.s8label && !!w.flags.s8assign && !!w.flags.s8comment,
    },
    {
      id: 's4', title: '委托单不会自动变功能', objective: 'Issue 只是记录',
      dialogue: [{ who: 'ai', text: '我看看……写完委托单，应用会自己变吗？' }],
      task: '运行应用，看看有没有「清除已完成」按钮。',
      hints: ['点 ▶ 运行应用', '应用没有任何变化', '写完委托单并不会自动增加功能，它只是记录'],
      open: ['preview'],
      done: C.run(),
      success: '应用没有任何变化。委托单只是记录，还要有人去实现。',
    },
    {
      id: 's5', title: '缺陷、需求、改进、讨论', objective: '区分四种委托单',
      dialogue: [{ who: 'guide', text: '缺陷（bug）：本该工作的坏了；需求（feature）：想要的新能力；改进（enhancement）：让已有的更好用；讨论（discussion）：还没想清楚，先聊聊。' }],
      question: { id: 'ch08q', prompt: '「点删除按钮没反应」应该建成哪种委托单？', options: ['缺陷（bug）', '新需求（enhancement）', '讨论（discussion）'], answer: 0, explain: '删除本该工作，坏了就是缺陷。' },
      task: '回答问题。',
      hints: ['先问：这个功能本来该工作吗？', '该工作却坏了 → 缺陷', ''],
      done: C.answer('ch08q'),
      concepts: ['issue'],
      animation: 'issue',
      summary: 'Issue 描述要什么，不会自动改代码。下一章：AI 说做完了，可以直接收下吗？',
    },
  ],
};

export const CH09: ChapterDef = {
  id: 'ch09',
  title: 'AI 说做完了，可以直接收下吗',
  subtitle: 'Pull Request、Review、Files changed、合并与更新本地',
  minutes: 9,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    syncedBase(w, [V1, V2], ['可以添加和删除任务了', '增加深色模式']);
    w.remote = { ...w.remote, issues: [{ id: 1, title: '只看未完成任务', body: '希望有一个筛选：只看未完成的任务。', acceptance: '点「未完成」后列表只显示未完成项；点「全部」恢复。', labels: ['enhancement'], assignee: 'player', state: 'open', comments: [], kind: 'feature' }], nextIssue: 2 };
    w.aiOffers = ['implement-filter', 'fix-review', 'explain-status'];
    return w;
  },
  steps: [
    {
      id: 's1', title: '开一条功能路线', objective: '在单独路线实现委托',
      dialogue: [{ who: 'friend', text: '委托单 #1 给你了！记得在单独路线上做。' }],
      task: '从 main 新建路线 feature/filter。',
      hints: ['Current Branch → 新建路线', '名字 feature/filter', '确认当前在 main 上再新建'],
      open: ['git'],
      done: C.branch('feature/filter'),
    },
    {
      id: 's2', title: '委托 AI 实现并上传', objective: '提交并 Publish branch',
      dialogue: [{ who: 'ai', text: '叫我就行！' }],
      task: '在聊天里点「🧩 请实现委托 #1」，然后提交「实现只看未完成」，再 Push（Publish branch）这条路线。',
      hints: ['聊天 → 🧩 请实现委托 #1', '勾选 3 个文件，说明「实现只看未完成」，创建存档', 'Push origin / Publish branch'],
      open: ['chat', 'git'],
      track: T.all(T.when(C.commit(), T.set('s9commit')), T.when(C.push('feature/filter', true), T.set('s9push'))),
      done: (w) => !!w.flags.s9commit && !!w.flags.s9push,
      success: '功能路线已经上传。但 AI 说“做完了”，能直接收下吗？',
    },
    {
      id: 's3', title: '发起 Pull Request', objective: '选对来源与目标；关联委托单',
      dialogue: [{ who: 'guide', text: 'Pull 是把别人的更新带到我的电脑。Pull Request 是请项目维护者看看我的成果，合适就收进目标路线。' }],
      task: 'GitHub 网页 → Pull requests → New pull request：base 选 main，compare 选 feature/filter；标题「只看未完成任务」，说明里写 Closes #1。',
      hints: ['base 是目标路线 main；compare（head）是你的成果路线 feature/filter', '标题与说明随便写，但说明里要有 Closes #1', '点 Create pull request'],
      open: ['github'],
      done: C.pr('create'),
      wrong: [{ when: C.pr('create'), text: '方向反了：base 是目标路线 main，compare 是你的成果路线 feature/filter。关掉这个 PR 重新建一个吧。' }],
      concepts: ['pr'],
      animation: 'pr',
      success: 'PR 建好了，关联了 #1。合并后委托单会自动关闭。',
    },
    {
      id: 's4', title: '朋友审查', objective: 'Review 与 Files changed',
      dialogue: [{ who: 'friend', text: '我来审查！' }],
      task: '在 PR 页面点「Request review」请朋友审查；然后打开 Files changed 看看他指的是什么。',
      hints: ['PR 页面右侧 → Request review', '朋友的审查意见出现在对话里', '点 Files changed 标签看改动对比'],
      open: ['github'],
      track: T.all(T.when(C.pr('requestReview'), T.set('s9review')), T.when(C.web('tab', 'files'), T.set('s9files'))),
      done: (w) => !!w.flags.s9review && !!w.flags.s9files,
      concepts: ['review', 'fileschanged'],
      success: '朋友在 Files changed 里发现：勾选完成后，「未完成」视图里那条任务还留着。他要求修改。',
    },
    {
      id: 's5', title: '让 AI 修复，推到同一条路线', objective: 'PR 自动更新',
      dialogue: [{ who: 'friend', text: '修好后推到同一条路线就行，PR 会自动更新。' }],
      task: '点「🛠 请按审查意见修复」→ 提交「修复筛选刷新」→ Push origin。',
      hints: ['聊天 → 🛠 请按审查意见修复', '勾选 app.js，说明「修复筛选刷新」，创建存档', 'Push origin；回到 PR 页面，提交数从 1 变成 2'],
      open: ['chat', 'git'],
      track: T.all(T.when(C.aiRequest('fix-review'), T.set('s9fix')), T.when(C.push('feature/filter', true), T.set('s9fixpush'))),
      done: (w) => !!w.flags.s9fix && !!w.flags.s9fixpush,
      success: 'PR 自动更新了：同一个申请，现在包含 2 个提交。',
    },
    {
      id: 's6', title: '批准、验收、合并', objective: '作者不能批准自己的申请；验收后才合并',
      dialogue: [{ who: 'friend', text: '这次没问题了。不过你测过了吗？合并前先验收。' }],
      task: '再点「Request review」→ 朋友批准 → 运行应用做一次完整测试（添加、完成、删除、切换筛选）→ 回到 PR 点「Merge pull request」。',
      hints: ['PR 页面 → Request review', '运行应用：添加 → 完成 → 删除 → 点「未完成」筛选', '回到 PR 页面，Merge pull request 按钮亮起后点击'],
      open: ['github', 'preview'],
      track: T.all(T.when(C.pr('approve'), T.set('s9approved')), T.when(C.web('tab', 'files'), T.set('s9files2'))),
      done: C.pr('merge'),
      wrong: [{ when: C.pr('approve'), text: '作者不能批准自己的申请。请朋友（审查者）来批准。' }],
      success: '合并完成：正式版 main 现在包含「只看未完成」，委托单 #1 自动关闭。',
    },
    {
      id: 's7', title: '更新电脑上的 main', objective: '云端合并后，本机尚未拉取',
      dialogue: [{ who: 'guide', text: '打开停电侧栏，看看“朋友能看到吗”和“朋友电脑上的版本”。' }],
      question: { id: 'ch09q', prompt: '云端已经合并。你电脑上的 main 现在是什么版本？', options: ['已经是合并后的最新版', '还是旧版，需要 Pull'], answer: 1, explain: '网页上的合并只改变云端；你电脑上的 main 要 Pull 才会更新。' },
      task: '打开停电侧栏看“朋友能看到吗”一段；然后切换到 main，Pull origin。',
      hints: ['点 ⚡ → 朋友能看到吗', '存档管理器切到 main', 'Pull origin；历史图里 main 前进了'],
      open: ['git'],
      track: T.all(
        T.when(C.blackout(), T.set('s9blackout')),
        T.when(C.and(C.onBranch(MAIN), C.or(C.pull('ff'), C.pull('merge'))), T.set('s9pulled')),
      ),
      done: C.and(C.flag('s9blackout'), C.flag('answered:ch09q'), C.flag('s9pulled'), C.onBranch(MAIN)),
      summary: 'Pull 把别人的更新带到我的电脑；Pull Request 是请维护者验收我的成果。审查发现问题 → 修复 → 推同一条路线 → PR 自动更新。下一章：同一个地方，听谁的？',
    },
  ],
};
