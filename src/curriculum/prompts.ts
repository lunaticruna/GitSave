// AI 助手的确定性脚本：每个提示词对应固定的回复与文件补丁，不需要模型或密钥。
// AI 热情但会犯错——错误都写在补丁里，玩家要在后面的步骤里发现并处理。

import type { AiPromptDef } from './types';
import type { FileMap, World } from '@/engine/types';
import { buildProject, detectVariant, DEMO_ENV } from '@/data/project';
import { activeMachine, unsavedBuffers } from '@/engine/predictor';
import { writeFiles } from '@/engine/git';
import { say } from '@/engine/world';
import type { ProjectVariant } from '@/data/project';

export function activeRepo(w: World) {
  const m = activeMachine(w);
  if (!m.repo) m.repo = { initialized: false, worktree: {}, index: {}, commits: {}, branches: {}, HEAD: 'main', remotes: {}, tracking: {}, upstream: {}, stashes: [], inProgress: null };
  return m.repo;
}

/** 在现有功能基础上应用变体，只写入指定文件 */
export function aiPatch(w: World, change: ProjectVariant, files?: (keyof FileMap)[]): void {
  const repo = activeRepo(w);
  const current = detectVariant(repo.worktree);
  const next = buildProject({ ...current, ...change });
  const targets = files ?? (['index.html', 'style.css', 'app.js', 'README.md'] as const);
  const patch: FileMap = {};
  for (const f of targets) if (repo.worktree[f] !== next[f]) patch[f] = next[f];
  activeMachine(w).repo = writeFiles(repo, patch);
  for (const f of Object.keys(patch)) delete activeMachine(w).editor.buffers[f];
}

function refuseIfDirty(w: World, files: string[]): string | null {
  if (!activeMachine(w).repo) return '这台电脑还没有项目。先在存档管理器点「取得项目」（Clone），再来找我。';
  const dirty = unsavedBuffers(activeMachine(w)).filter((f) => files.includes(f));
  return dirty.length ? `你在编辑器里改了 ${dirty.join('、')} 还没保存，我先不动它。保存或放弃后再叫我。` : null;
}

const ALL = ['index.html', 'style.css', 'app.js', 'README.md'];

export const AI_PROMPTS: Record<string, AiPromptDef> = {
  'dark-broken': {
    id: 'dark-broken',
    label: '🌙 能加一个深色模式吗？',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { dark: true, brokenAdd: true }, ['index.html', 'style.css', 'app.js']);
      say(w, 'ai', '深色模式加好啦！右上角有切换按钮。运行看看效果吧～');
    },
  },
  'fix-add': {
    id: 'fix-add',
    label: '🛠 添加按钮没反应，请修好它',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { brokenAdd: false, brokenComplete: true }, ['index.html', 'app.js']);
      say(w, 'ai', '修好了！我把输入框的 id 对上了，还顺手把列表变量改了个名字，更清楚。');
    },
  },
  'filter-sneaky': {
    id: 'filter-sneaky',
    label: '➕ 请添加：只看未完成任务',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      // 标题改动仅在 HTML。单独存档脚本和样式仍能启用原有控件。
      aiPatch(w, { filter: 'ok' }, ['style.css', 'app.js']);
      aiPatch(w, { title: '小助手的待办清单' }, ['index.html']);
      say(w, 'ai', '搞定！加了「全部 / 未完成」筛选，一共改了 3 个文件。要不要顺便看看效果？');
    },
  },
  'dark-good': {
    id: 'dark-good',
    label: '🌙 请添加深色模式（这次请自己测试一下）',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { dark: true, brokenAdd: false }, ['index.html', 'style.css', 'app.js']);
      say(w, 'ai', '深色模式加好了，这次我测过添加和删除都能用。运行看看～');
    },
  },
  'fix-delete': {
    id: 'fix-delete',
    label: '🛠 请修好删除按钮',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { deleteBug: false, breakDelete: false }, ['app.js']);
      say(w, 'ai', '删除修好了：之前把删除的逻辑弄错了，现在改回来了。');
    },
  },
  'break-delete': {
    id: 'break-delete',
    label: '🎨 把删除按钮改成红色',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { redDelete: true, breakDelete: true }, ['style.css', 'app.js']);
      say(w, 'ai', '样式调整完成！删除按钮现在更醒目了（大概）。');
    },
  },
  'implement-filter': {
    id: 'implement-filter',
    label: '🧩 请实现委托 #1：只看未完成任务',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { filter: 'bug' }, ['index.html', 'style.css', 'app.js']);
      say(w, 'ai', '实现完成！加了筛选按钮，勾选完成时只更新那一行，性能更好。可以请朋友验收了。');
    },
  },
  'fix-review': {
    id: 'fix-review',
    label: '🛠 请按审查意见修复',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { filter: 'ok' }, ['app.js']);
      say(w, 'ai', '抱歉漏了！现在勾选完成后会重新渲染列表，「未完成」视图里不会再留着已完成的任务。');
    },
  },
  'env-demo': {
    id: 'env-demo',
    label: '⚙️ 接入一个示例配置文件',
    requires: (w) => refuseIfDirty(w, ['app.js']),
    run: (w) => {
      aiPatch(w, { envComment: true }, ['app.js']);
      const repo = activeRepo(w);
      activeMachine(w).repo = writeFiles(repo, { '.env': DEMO_ENV });
      say(w, 'ai', '我创建了一个 .env 示例配置，里面是虚构的 API_KEY。记得提交时带上哦。');
    },
  },
  'clear-done-v1': {
    id: 'clear-done-v1',
    label: '🧹 请实现委托：一键清除已完成任务',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { clearDone: 'v1' }, ['index.html', 'style.css', 'app.js']);
      const repo = activeRepo(w);
      activeMachine(w).repo = writeFiles(repo, { '.env': DEMO_ENV });
      say(w, 'ai', '做好了！点「🧹 清除已完成」就能一次清掉所有已完成的任务。我还顺手加了个 .env 配置文件，提交时一起带上吧。');
    },
  },
  'clear-done-undo': {
    id: 'clear-done-undo',
    label: '🛠 按审查意见：清除前要确认，并且能撤销',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { clearDone: 'undo' }, ['index.html', 'style.css', 'app.js']);
      say(w, 'ai', '补上了：点清除会先问“确认吗？”，清除后还有「撤销」按钮。');
    },
  },
  'dark-polish': {
    id: 'dark-polish',
    label: '✨ 深色模式按钮再润色一下',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { polish: true }, ['style.css']);
      say(w, 'ai', '加了悬停效果，深色模式算完成啦。');
    },
  },
  'finish-dark': {
    id: 'finish-dark',
    label: '✨ 把深色模式收尾',
    requires: (w) => refuseIfDirty(w, ALL),
    run: (w) => {
      aiPatch(w, { polish2: true }, ['style.css']);
      say(w, 'ai', '微调了按钮字号，深色模式正式完成！');
    },
  },
  'explain-status': {
    id: 'explain-status',
    label: '🤔 现在的状态帮我总结一下？',
    run: (w) => {
      const repo = activeMachine(w).repo;
      if (!repo) return say(w, 'ai', w.remote.exists ? '这台电脑上没有项目，先从云端取得一份（Clone）。' : '先在旧电脑上把项目发布到 GitHub，新电脑才能取得它。');
      say(w, 'ai', repo.initialized ? '我看了一下：改动要先「创建存档」才会进入历史，再「上传」才会到云端。点顶部的 ⚡ 可以看到详细预测。' : '这个文件夹还没有档案室，文件改坏了可没有后悔药。要先建一个吗？');
    },
  },
  'explain-friend': {
    id: 'explain-friend',
    label: '🤔 为什么朋友看不到我的改动？',
    run: (w) => {
      say(w, 'ai', '朋友看到的是 GitHub 网页上的内容。你的改动要经过「创建存档」再「上传到云端」两步，网页上才会有。');
    },
  },
};
