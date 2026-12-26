// 序章 · 01 · 02 · 03 · 04
import type { ChapterDef } from '../types';
import type { World } from '@/engine/types';
import { hashFiles } from '@/engine/hash';
import { C, T } from '../cond';
import { createWorld, commitAll, newMachine } from '@/engine/world';
import { buildProject, readTitle, DEFAULT_TITLE } from '@/data/project';
import { activeMachine, unsavedBuffers } from '@/engine/predictor';

const V1 = buildProject();

function background(css: string) {
  // 只看这次练习中 :root 的背景变量，忽略注释、空格和十六进制字母大小写。
  const root = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/:root\s*\{([^}]*)\}/)?.[1];
  return root?.match(/--bg\s*:\s*([^;]+)/)?.[1].trim().toLowerCase();
}

export const PROLOGUE: ChapterDef = {
  id: 'prologue',
  title: '我做出了一款应用',
  subtitle: '先体验成功：运行、改标题、保存',
  minutes: 4,
  unlockWindows: ['preview', 'chat', 'editor', 'explorer'],
  buildWorld: () => {
    const w = createWorld();
    w.aiOffers = ['explain-status'];
    w.flags.requiredActions = 'add,complete,delete';
    return w;
  },
  steps: [
    {
      id: 'p1', title: '委托 AI 制作待办应用', objective: '认识预览窗口与项目文件',
      dialogue: [
        { who: 'ai', text: '我把待办应用做好了：index.html、style.css、app.js 三个文件。点「▶ 运行」试试！' },
      ],
      task: '点击预览窗口里的「▶ 运行应用」，看看 AI 做出来的待办应用。',
      hints: ['先找到「待办应用预览」窗口', '清单插画下方有绿色的运行按钮', '点击「▶ 运行应用」，应用会出现在预览区域'],
      open: ['preview'],
      done: C.run(),
      success: '应用跑起来了。这就是你的“作品”。',
    },
    {
      id: 'p2', title: '先体验成功', objective: '亲手完成添加、完成、删除',
      dialogue: [{ who: 'ai', text: '能打开吗？试试添加一条任务：「给朋友看我的作品」。' }],
      task: '在应用里添加一条任务，勾选它完成，再删除它。',
      hints: ['在输入框里打字，然后点「添加」', '任务右边的「完成」和「删除」按钮可以点', '三步都做一遍：添加 → 完成 → 删除'],
      open: ['preview'],
      track: T.all(T.previewAction('p2Actions')),
      done: (w, e) => e.type === 'preview' && ['add', 'complete', 'delete'].every((a) => String(w.flags.p2Actions ?? '').split(',').includes(a)),
      success: '添加、完成、删除都成功了。这就是一个“能用的版本”。',
    },
    {
      id: 'p3', title: '改标题', objective: '在编辑器里修改文件内容',
      dialogue: [{ who: 'ai', text: '想不想把标题改成你喜欢的？打开 index.html，找到 <h1 id="app-title">，把里面的文字改掉。先不用保存。' }],
      task: '打开 index.html，把 <h1 id="app-title"> 里的标题改成你喜欢的名字（先不要保存）。',
      hints: ['在文件管理器或编辑器起始页点 index.html', '找到 <h1 id="app-title">待办清单</h1>，改中间的文字', '直接在编辑器里打字即可；标签上会出现一个圆点 ●'],
      open: ['editor'],
      done: (w, e) => {
        if (e.type !== 'edit' || e.file !== 'index.html') return false;
        const title = readTitle(activeMachine(w).editor.buffers).trim();
        return !!title && title !== DEFAULT_TITLE;
      },
      wrong: [{
        when: (w, e) => e.type === 'edit' && e.file === 'index.html' &&
          !activeMachine(w).editor.buffers['index.html']?.includes('<title>待办清单</title>'),
        text: '上面的 <title> 只改浏览器标签。往下找 <h1 id="app-title">，那里的文字才会显示在应用里。',
      }],
      success: '编辑器标签上出现了圆点 ●：你有还没保存的输入。',
    },
    {
      id: 'p4', title: '先猜一下：如果现在停电了？', objective: '预测未保存输入的命运',
      dialogue: [{ who: 'friend', text: '想象一下，刚改完标题，还没来得及按 Ctrl+S 就停电了。' }],
      question: {
        id: 'p4', prompt: '假设新标题还没保存，突然停电重启后它还在吗？', options: ['还在，我明明已经打字了', '不在，输入还没保存'], answer: 1, allowAny: true,
        explain: '重启后文件里只剩上一次保存的标题。如果你已经按过 Ctrl+S，新标题就留下来了。',
      },
      task: '先选一个答案，再点左上角的「⚡ 如果现在停电了？」，看「突然停电」的依据。',
      hints: ['⚡ 按钮固定在窗口左上角', '点开后找到「突然停电，重启这台电脑」', '看第一句结论和它给出的“依据”'],
      open: ['preview'],
      track: T.when(C.blackout('power'), T.set('sawPower')),
      done: (w) => !!w.flags.sawPower && !!w.flags['answered:p4'],
      success: '结论写了“依据”：编辑器标签上有圆点的文件才有未保存输入。预测只读，不会替你保存。',
      concepts: [],
    },
    {
      id: 'p5', title: '保存并验证', objective: '保存 = 把输入写进文件',
      dialogue: [{ who: 'ai', text: '想让标题留下来，按 Ctrl+S 或点「保存」把输入写进文件，再运行看看。' }],
      task: '保存 index.html（Ctrl+S 或「保存」按钮；如果刚才已经保存过就不用再保存），然后重新运行应用。',
      hints: ['编辑器工具栏有「保存」按钮', '保存后标签上的圆点会消失', '再点一次 ▶ 运行应用，看标题变没变'],
      open: ['editor', 'preview'],
      done: (w, e) => {
        if (e.type !== 'run' || unsavedBuffers(activeMachine(w)).includes('index.html')) return false;
        const title = readTitle(activeMachine(w).lastRun?.files ?? {}).trim();
        return !!title && title !== DEFAULT_TITLE;
      },
      wrong: [{ when: C.run(), text: '先把 <h1 id="app-title"> 里的新标题保存到 index.html，再运行应用。' }],
      success: '保存后文件变了，运行的应用标题也变了。',
      concepts: ['save'],
      animation: 'save',
      summary: '应用 = 一组文件。改文件 → 保存 → 运行。这一章还没讲 Git，但你已经知道“编辑器里的输入”和“电脑里的文件”是两回事。下一章：AI 把文件改坏了怎么办？',
    },
  ],
};

const CH01_TITLE = '我的待办清单';

// 旧存档把拼错的变量用在注册监听器时，预览加载就报错。仅替换原版教学脚本，
// 保留玩家改过的文件、编辑器草稿、待办数据和关卡进度。
export function restoreChapterOne(w: World, step: number) {
  const m = activeMachine(w);
  const repo = m.repo;
  if (!repo || repo.initialized || step > 1) return;
  const js = repo.worktree['app.js'];
  if (!js?.includes('todoList.addEventListener(')) return;
  const fixed = buildProject({ title: CH01_TITLE, dark: true, brokenComplete: true })['app.js'];
  const legacy = fixed.replace('list.addEventListener(', 'todoList.addEventListener(')
    .replace('todoList.map(', 'todos.map(');
  if (js !== legacy) return;
  repo.worktree['app.js'] = fixed;
  if (m.editor.buffers['app.js'] === legacy) m.editor.buffers['app.js'] = fixed;
  const run = m.lastRun;
  if (run?.files?.['app.js'] === legacy) {
    run.files['app.js'] = fixed;
    run.hash = hashFiles(run.files);
    run.actions = {};
  }
  w.flags.s2fix = true;
}

export const CH01: ChapterDef = {
  id: 'ch01',
  title: '怎么连添加按钮都坏了',
  subtitle: '文件会被覆盖；引出 Git 存档管理器',
  minutes: 6,
  unlockWindows: ['explorer', 'git'],
  buildWorld: () => {
    const w = createWorld();
    const files = buildProject({ dark: true, brokenAdd: true, title: CH01_TITLE });
    w.machines.home.repo = { ...w.machines.home.repo!, worktree: files, index: {} };
    w.machines.home.repo.initialized = false;
    w.flags.chapterFiles = JSON.stringify(files);
    w.aiOffers = ['explain-status'];
    w.flags.requiredActions = 'add,complete,delete';
    return w;
  },
  steps: [
    {
      id: 's1', title: '试试深色模式', objective: '亲自试出故障',
      dialogue: [
        { who: 'ai', text: '我给应用加了深色模式！右上角有切换按钮。运行看看效果～' },
        { who: 'friend', text: '上次改完，连添加按钮都按不动了……' },
      ],
      task: '运行应用，先切换深色模式看看，然后试着添加一条任务。',
      hints: ['预览窗口 → ▶ 运行应用', '在输入框里打字，点「添加」', '看预览底部的红色错误提示：Cannot read properties of null'],
      open: ['preview'],
      track: T.all(
        T.when(C.preview('add', false), (w) => {
          w.flags.s1fail = true;
          w.aiOffers = ['fix-add', 'explain-status'];
        }),
        T.when(C.test('fail'), T.set('s1recorded')),
        T.when(C.aiRequest('fix-add'), T.set('s2fix')),
      ),
      done: C.preview('add', false),
      success: '点「添加」没反应，应用报错了。预览下方的测试记录会把这次内容标记为“失败”。',
    },
    {
      id: 's2', title: '让 AI 再修一次', objective: '体验“越修越乱”',
      dialogue: [{ who: 'ai', text: '咦，我这边是好的呀……让我修修看。你在聊天里叫我。' }],
      task: '请 AI 修好「添加」。如果已经请它修过，直接点「运行应用」。添加一条待办，再点它右边的「完成」。这一关要找出新故障。',
      hints: ['聊天窗口里有几个快捷按钮，点「🛠 添加按钮没反应」', 'AI 改完文件后，再点 ▶ 运行应用', '先添加一条任务，再点它右边的「完成」'],
      open: ['chat', 'preview'],
      track: T.when(C.aiRequest('fix-add'), T.set('s2fix')),
      done: (w, e) => !!w.flags.s2fix && e.type === 'preview' && e.action === 'complete' && !e.ok,
      success: '你找到了新故障！「添加」修好了，「完成」却坏了。这一步已经通过。接下来，去找找之前能用的版本。',
    },
    {
      id: 's3', title: '找旧文件', objective: '发现文件已被覆盖',
      dialogue: [
        { who: 'friend', text: '你有没有留一份能用的版本？' },
        { who: 'guide', text: '先看看文件夹里有没有旧文件。' },
      ],
      task: '打开文件管理器，看看 app.js 现在的内容。',
      hints: ['任务栏里有「文件管理器」按钮', '双击 app.js 在编辑器里打开', '文件只有一个：它的内容已经被覆盖了'],
      open: ['explorer'],
      done: C.or(C.openWindow('explorer'), C.openFile('app.js')),
      success: '文件夹里只有一个 app.js，内容已经被新版本覆盖。电脑不会自动替你保留旧版本。',
    },
    {
      id: 's4', title: '复制文件夹的困境', objective: '体会“项目_最终版”式管理的混乱',
      dialogue: [
        { who: 'friend', text: '我以前会把文件夹复制一份，叫「项目_最终版」。' },
        { who: 'ai', text: '那再改一次叫什么？「项目_最终版2」？' },
      ],
      task: '在文件管理器点三下「复制一份文件夹」，看看会发生什么。',
      hints: ['文件管理器右侧有「复制一份文件夹」按钮', '每点一次就多一个副本，名字越来越离谱', '点三次，看看副本列表'],
      open: ['explorer'],
      done: (w) => activeMachine(w).copies.length >= 3,
      success: '「项目_新版2」「项目_最终版」「项目_真的最终版」……哪一份才是能用的？说不清，还占地方。',
    },
    {
      id: 's5', title: '教学重置', objective: '明确标注游戏才有的能力',
      dialogue: [{ who: 'guide', text: '这个游戏提供「教学重置」，把文件恢复到本章开始的状态。注意：真实电脑没有这个功能，它是游戏才有的教学能力。' }],
      task: '在文件管理器点「教学重置（仅本游戏）」，把文件恢复到本章开始的状态。',
      hints: ['文件管理器右侧有「教学重置（仅本游戏）」按钮', '会先展示影响范围，确认后才会执行', '真实工作里没有这个按钮——所以才需要 Git'],
      open: ['explorer'],
      done: C.teachingReset(),
      success: '文件和副本都回到了本章开始的样子。注意：教学重置只能回到预设起点，真实电脑没有这个功能。真实工作里，我们需要一个专门记录每个版本的工具。',
    },
    {
      id: 's6', title: '认识存档管理器', objective: '建立项目档案室（Repository）',
      dialogue: [
        { who: 'guide', text: '程序员用 Git 管理版本；图形化工具 GitHub Desktop 长这样。我们把它叫「存档管理器」。' },
        { who: 'ai', text: '先给文件夹建立一个「项目档案室」（Repository）吧！' },
      ],
      task: '打开「存档管理器」，点击「建立项目档案室」。',
      hints: ['任务栏里有「存档管理器」按钮', '窗口里显示“这个文件夹还没有档案室”', '点「建立项目档案室」'],
      open: ['git'],
      done: C.init(),
      concepts: ['repository'],
      success: '档案室建好了。现在它还没有任何存档，下一章我们来创建第一个。',
      summary: '文件会被覆盖，复制文件夹会乱。Git 用“档案室”记录每个版本。下一章：给今天的成果留个存档。',
    },
  ],
};

export const CH02: ChapterDef = {
  id: 'ch02',
  title: '给今天的成果留个存档',
  subtitle: '保存会覆盖；创建第一个 Commit；三种事故',
  minutes: 6,
  unlockWindows: ['history', 'encyclopedia'],
  buildWorld: () => {
    const w = createWorld();
    const m = w.machines.home;
    m.repo = { ...m.repo!, initialized: true, worktree: buildProject({ title: '我的待办清单' }) };
    w.aiOffers = ['explain-status'];
    w.flags.requiredActions = 'add,complete,delete';
    return w;
  },
  steps: [
    {
      id: 's1', title: '保存会覆盖', objective: '看到文件内容被覆盖',
      dialogue: [
        { who: 'ai', text: '咱们先改一下背景色，看看文件是怎么变的。' },
        { who: 'friend', text: '等等，改之前我想先弄清楚：改了还能回来吗？' },
      ],
      task: '打开 style.css，找到 --bg: #fffaf0;。把 #fffaf0 改为 #eef5ff，按 Ctrl+S；再改为 #ddffed，重新保存。',
      hints: ['从文件管理器或编辑器起始页点 style.css', '第二行是背景颜色，只替换 # 开头的部分，保留分号', '换一次颜色，就按一次 Ctrl+S。重复保存同一个颜色不算变化'],
      open: ['editor'],
      track: T.when(C.save('style.css'), (w) => {
        const color = background(activeMachine(w).repo?.worktree['style.css'] ?? '');
        const valid = color && (globalThis.CSS?.supports?.('color', color) ?? /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color));
        w.flags.bgUnchanged = !valid || color === (w.flags.lastBg ?? background(V1['style.css']));
        if (!color || w.flags.bgUnchanged) return;
        w.flags.lastBg = color;
        w.flags.s1saves = Number(w.flags.s1saves ?? 0) + 1;
      }),
      done: C.flagGte('s1saves', 2),
      wrong: [{ when: C.and(C.save('style.css'), C.flag('bgUnchanged')), text: '这次没有检测到新的颜色。试试把第二行改成 --bg: #ddffed; 再保存。' }],
      success: '文件里只剩最后一次的颜色——上一次的被覆盖了。这就是为什么需要“存档”。',
    },
    {
      id: 's2', title: '第一次存档', objective: '跟着对白创建第一次 Commit',
      dialogue: [
        { who: 'ai', text: '添加和删除都能用了。现在来试试深色模式？' },
        { who: 'friend', text: '上次改完，连添加按钮都按不动了。咱们能留一份现在能用的版本吗？' },
        { who: 'guide', text: '打开存档管理器：勾选改动的文件，写一句说明，点「创建存档」。' },
      ],
      task: '首次存档要带上整个应用。勾选 index.html、style.css、app.js，说明写「可以添加和删除任务了」，点「创建存档」。',
      hints: ['在存档管理器的 Changes 列表，勾选网页 index.html、样式 style.css 和逻辑 app.js', '下方 Summary 输入框写一句说明', '点「创建存档」；注意看空间关系条：变化的是“准备区”和“本地历史”，云端没变'],
      open: ['git'],
      done: C.commit((w, e) => {
        const r = activeMachine(w).repo!;
        const files = r.commits[e.id].files;
        return ['index.html', 'style.css', 'app.js'].every((p) => files[p] && files[p] === r.worktree[p]);
      }),
      wrong: [
        { when: C.commit(), text: '还没有存下完整应用。看看 Changes 里哪份最新内容没收进去，勾选遗漏的文件再提交一次即可。' },
        { when: C.save(), text: '保存只是写进文件。要留一份能找回的版本，用存档管理器的「创建存档」。' },
        { when: C.stage(), text: '放进准备区只是“挑选”，还要点「创建存档」才会进入历史。' },
      ],
      concepts: ['commit'],
      animation: 'commit',
      success: '电脑里亮起一张带时间的卡片，云端没有变化。以后你就能找到这个版本了。程序员把这一步叫作提交（Commit）。它现在只在这台电脑里。',
    },
    {
      id: 's3', title: '查看历史', objective: '认识 History',
      dialogue: [{ who: 'guide', text: '每个存档都记在「历史」里，带着你写的说明。' }],
      task: '打开「历史」窗口，找到刚才的存档。',
      hints: ['任务栏 → 历史', '找到历史图里最新的节点', '点它能看到说明和文件'],
      open: ['history'],
      done: C.openWindow('history'),
    },
    {
      id: 's4', title: '对比三种事故', objective: '用停电侧栏区分重启 / AI 改坏 / 换电脑',
      dialogue: [{ who: 'friend', text: '那如果停电了、硬盘坏了、或者 AI 又改坏了呢？' }],
      task: '打开停电侧栏，分别展开「重启」「AI 改坏」「换电脑」三段。',
      hints: ['点左上角 ⚡ 按钮', '侧栏里三段可以分别展开', '三段都点开一次，右侧会打勾'],
      track: T.sawSection(),
      done: (w) => ['power', 'ai', 'disk'].every((s) => String(w.flags.sawSections ?? '').split(',').includes(s)),
      success: '重启：存档还在。AI 改坏：可以找回刚才记录的三个文件。换电脑：云端还没有项目，存档找不回来。',
    },
    {
      id: 's5', title: '验收', objective: '能指出哪个动作创建可命名的历史记录',
      dialogue: [{ who: 'guide', text: '最后一个问题。' }],
      question: {
        id: 'ch02q', prompt: '下面哪个动作会创建一条可以写说明、以后能找回的历史记录？', options: ['保存文件（Save）', '创建存档（Commit）', '运行应用'], answer: 1,
        explain: '只有 Commit 会在历史里创建可命名的节点。Save 只写文件，运行只是查看效果。',
        wrongExplain: '再想想：哪个动作会在“历史”里多出一张带说明的卡片？',
      },
      task: '回答问题。',
      hints: ['看看历史窗口里那张卡片是怎么来的', '保存不会改变历史', '答案是“创建存档”'],
      done: C.answer('ch02q'),
      summary: '保存写文件，提交（Commit）留版本。停电重启不丢已保存的文件；换电脑时，没上传的存档找不回来。下一章：AI 还顺手改了什么？',
    },
  ],
};

export const CH03: ChapterDef = {
  id: 'ch03',
  title: 'AI 还顺手改了什么',
  subtitle: 'Changes、Diff、只选需要的修改（Stage）',
  minutes: 7,
  unlockWindows: [],
  buildWorld: () => {
    const w = createWorld();
    w.machines.home.repo = { ...w.machines.home.repo!, initialized: true };
    commitAll(w, w.machines.home, '可以添加和删除任务了', 'player', buildProject({ title: '我的待办清单', filterSlot: true }));
    w.aiOffers = ['filter-sneaky', 'explain-status'];
    w.flags.requiredActions = 'add,complete,delete';
    return w;
  },
  steps: [
    {
      id: 's1', title: '让 AI 加功能', objective: 'AI 一次改了三个文件',
      dialogue: [
        { who: 'ai', text: '我来加一个「只看未完成任务」的筛选？你在聊天里点一下就行。' },
        { who: 'friend', text: 'AI 改完，你看过它到底改了什么吗？' },
      ],
      task: '在聊天窗口点「➕ 请添加：只看未完成任务」。',
      hints: ['打开聊天窗口', '点「➕ 请添加：只看未完成任务」', 'AI 会回复“改了 3 个文件”'],
      open: ['chat'],
      done: C.and(C.aiRequest('filter-sneaky'), C.worktreeContains('app.js', 'currentFilter')),
      success: 'AI 说改了 3 个文件。它说的都对吗？去存档管理器看看。',
    },
    {
      id: 's2', title: '查看改动', objective: '用带加减符号的 Diff 找出意外修改',
      dialogue: [{ who: 'guide', text: 'Changes 列表里，点文件名能看到带 + / − 的改动对比（Diff）。' }],
      task: '打开存档管理器，在 Changes 里点 index.html 查看差异。',
      hints: ['存档管理器左侧是 Changes 列表', '点 index.html 这一行', '看带 − 和 + 的行：标题被改成了什么？'],
      open: ['git'],
      done: C.viewDiff('index.html'),
      concepts: ['diff'],
      animation: 'diff',
      success: '看到了吗？标题被改成了「小助手的待办清单」——AI 顺手改的。带 − 的是旧内容，带 + 的是新内容。',
    },
    {
      id: 's3', title: '只选需要的两份修改', objective: '像挑选要打包的东西一样 Stage',
      dialogue: [{ who: 'guide', text: '像挑选要打包的东西一样，只选需要的修改：index.html 不要勾。' }],
      task: '只勾选 app.js 和 style.css（index.html 不要勾），说明写「增加只看未完成功能」，创建存档。',
      hints: ['只勾 app.js 和 style.css，index.html 保持不勾（勾选 = 放进准备区）', 'Summary 里写说明', '点「创建存档」'],
      open: ['git'],
      done: C.commit((w, e) => {
        const r = activeMachine(w).repo!;
        const files = r.commits[e.id].files;
        return e.files.length === 2 && e.files.includes('app.js') && e.files.includes('style.css')
          && files['index.html']?.includes('class="filters"') && files['index.html'].includes('我的待办清单')
          && files['app.js']?.includes('currentFilter') && r.worktree['index.html'] !== files['index.html'];
      }),
      wrong: [{ when: C.commit((w, e) => e.files.includes('index.html') && !(w.machines.home.repo?.commits[e.id]?.files['index.html'] ?? '').includes('我的待办清单')), text: '这次存档把标题修改也收进去了。用「回到上一步」撤回这次提交，取消勾选 index.html 再提交。' }],
      concepts: ['stage'],
      animation: 'stage',
      success: '存档里只有两份修改；index.html 的标题改动仍留在工作台（Changes 里还在）。',
    },
    {
      id: 's4', title: '存档后工作台还有东西', objective: '确认工作台与存档是分开的',
      dialogue: [{ who: 'friend', text: '那标题的修改现在算进存档了吗？' }],
      question: { id: 'ch03q1', prompt: 'index.html 的标题修改现在在哪？', options: ['已经进入存档', '还在工作台，没进存档'], answer: 1, explain: '勾选 = 放进准备区；没勾选的修改留在工作台。' },
      task: '看看 Changes 列表确认，然后回答。',
      hints: ['看 Changes 列表里还有谁', 'index.html 还在列表里，说明它没进存档', ''],
      done: C.answer('ch03q1'),
    },
    {
      id: 's5', title: '暂存后继续编辑', objective: '猜存档会收进哪一版',
      dialogue: [{ who: 'ai', text: '最后一个挑战：准备区里的版本和工作台最新版本，可能不是同一份。' }],
      question: { id: 'ch03q2', prompt: '先把 style.css 的版本 A 放进准备区，再改成 B 并保存。存档会收进哪一版？', options: ['A（准备区里的）', 'B（最新的）', '两版都收'], answer: 0, explain: '存档只记录准备区里的版本；后来编辑的 B 留在工作台。' },
      task: '实际做一遍：改 style.css → 勾选它（放进准备区）→ 再改一次并保存 → 创建存档 → 在历史里点开存档，看它收进的是哪一版。',
      hints: ['编辑器里改 style.css 任意一行并保存', '存档管理器里勾选 style.css（此时准备区是 A）', '再改一次并保存，然后创建存档；历史里点开最新存档看 style.css'],
      open: ['editor', 'git'],
      done: C.commit((w, e) => e.files.includes('style.css') && (w.machines.home.repo?.commits[e.id]?.files['style.css'] ?? '') !== (w.machines.home.repo?.worktree['style.css'] ?? '')),
      concepts: ['stage'],
      animation: 'stage',
      success: '存档只记录了准备区里的 A；B 仍在工作台，Changes 里仍能看到 style.css。',
      summary: 'AI 改了什么，用 Diff 看；存什么，用勾选（Stage）挑。下一章：新电脑上怎么是空的？',
    },
  ],
};

export const CH04: ChapterDef = {
  id: 'ch04',
  title: '新电脑上怎么是空的',
  subtitle: '本地存档不会自动上网；Publish、Clone、未跟踪文件',
  minutes: 7,
  unlockWindows: ['github'],
  buildWorld: () => {
    const w = createWorld();
    w.machines.home.repo = { ...w.machines.home.repo!, initialized: true };
    commitAll(w, w.machines.home, '可以添加和删除任务了', 'player', buildProject({ title: '我的待办清单' }));
    commitAll(w, w.machines.home, '增加深色模式', 'player', buildProject({ dark: true, title: '我的待办清单' }));
    w.machines.home.repo = { ...w.machines.home.repo!, worktree: { ...w.machines.home.repo!.worktree, '草稿-新功能想法.txt': '只看未完成？\n一键清除已完成？\n' } };
    w.machines.home.editor = { open: null, buffers: {} };
    w.machines.other = newMachine('other', '新电脑');
    w.aiOffers = ['explain-status', 'explain-friend'];
    w.flags.requiredActions = 'add,complete,delete';
    return w;
  },
  steps: [
    {
      id: 's1', title: '先猜一下', objective: '预测换机后的结果',
      dialogue: [{ who: 'friend', text: '我在我家电脑上登录了 GitHub，想看看你的项目。' }],
      question: { id: 'ch04q', prompt: '如果你现在换一台电脑登录 GitHub，能下载到这个项目吗？', options: ['能，GitHub 上有', '不能，它还没上传到 GitHub'], answer: 1, explain: '存档只在你电脑里。云端还没有项目。' },
      task: '打开停电侧栏的「换电脑」一段，看看依据，然后回答。',
      hints: ['点左上角 ⚡', '展开「硬盘坏了，换一台电脑」', '依据写的是“GitHub 上还没有这个项目”'],
      track: T.when(C.blackout('disk'), T.set('sawDisk')),
      done: C.and(C.flag('sawDisk'), C.flag('answered:ch04q')),
    },
    {
      id: 's2', title: '验证：换机', objective: '亲眼看到本地存档没有自动上网',
      dialogue: [{ who: 'friend', text: '我登录了 GitHub，没找到你的项目啊。' }],
      task: '点顶部的「切换到新电脑」，看看新电脑上有什么。',
      hints: ['顶部有一个电脑切换按钮', '切换后打开文件管理器看看', '文件夹是空的，存档管理器也找不到项目'],
      open: ['explorer'],
      done: C.switchMachine('other'),
      success: '新电脑上什么都没有：文件夹是空的，存档管理器里也没有项目。本地存档不会自动上网。',
    },
    {
      id: 's3', title: '回到旧电脑，建立云端项目', objective: 'Publish 与 Remote',
      dialogue: [
        { who: 'guide', text: '回到旧电脑，把项目发布到 GitHub。' },
        { who: 'ai', text: 'Remote 就是电脑记住的远端地址，通常叫 origin。' },
      ],
      task: '切回「我的电脑」，在存档管理器点「发布到 GitHub」（Publish repository）。',
      hints: ['顶部切回「我的电脑」', '存档管理器顶部有「发布到 GitHub」', '发布后顶部云端条会显示 origin/main 和 2 个存档'],
      open: ['git'],
      done: C.publish(),
      concepts: ['remote', 'publish'],
      success: 'GitHub 上出现了项目，main 路线带着 2 个存档。Remote 就是电脑记住的这个云端地址。',
    },
    {
      id: 's4', title: '在新电脑取得项目', objective: 'Clone 下载项目与历史',
      dialogue: [{ who: 'friend', text: '现在我在新电脑上也能拿到了吗？' }],
      task: '再切换到新电脑，在存档管理器点「Clone repository」取得项目，然后运行应用。',
      hints: ['切到新电脑', '存档管理器 → Clone repository', '取得后点 ▶ 运行应用'],
      open: ['git'],
      track: T.when(C.clone(), T.set('s4clone')),
      done: (w, e) => !!w.flags.s4clone && w.at === 'other' && e.type === 'run',
      concepts: ['clone'],
      animation: 'clone',
      success: '项目连同 2 个存档一起回来了。注意：待办数据是空的——它存在旧电脑的浏览器里。',
    },
    {
      id: 's5', title: '未跟踪的草稿', objective: '解释未跟踪文件为什么没跟过来',
      dialogue: [{ who: 'friend', text: '咦，你之前说的那个草稿文件呢？' }],
      question: { id: 'ch04q2', prompt: '旧电脑文件夹里有一个「草稿-新功能想法.txt」，它没跟过来。为什么？', options: ['因为它是未跟踪文件，从未进入存档', '因为 Clone 出错了'], answer: 0, explain: '未跟踪文件不在任何存档里，Clone 只下载存档里有的文件。' },
      task: '在新电脑的文件管理器里找找这个文件，然后回答。',
      hints: ['打开文件管理器', '列表里没有「草稿-新功能想法.txt」', '它从未被勾选进存档，所以不在历史里'],
      done: C.answer('ch04q2'),
      concepts: ['untracked'],
      summary: '本地存档不会自动上网。Publish 建立云端项目（Remote 是地址），Clone 在新电脑取得项目与历史；未跟踪文件不会跟过来。下一章：到底往哪边送？',
    },
  ],
};
