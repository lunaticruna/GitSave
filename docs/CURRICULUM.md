# 课程配置说明（docs/CURRICULUM.md）

课程是独立的 TypeScript 配置，位于 `src/curriculum/`。界面只读取同一份 `World` 状态，动画由操作结果驱动；课程本身不直接操作界面。

## 目录

```
src/curriculum/
  types.ts          ChapterDef / StepDef / AiPromptDef / ScenarioDef / ActionEvent
  cond.ts           条件助手 C.* 与追踪器 T.*
  prompts.ts        AI 助手的确定性脚本（每个提示词 = 固定回复 + 文件补丁）
  scenarios.ts      自由沙盒场景（复练、辨析练习验证、毕业报告里的"可重练场景"）
  chapters/
    chapters-a.ts   序章、01–04
    chapters-b.ts   05–09
    chapters-c.ts   10–13、毕业挑战
  index.ts          CHAPTERS 数组（顺序即章节顺序）
```

## 一个步骤包含什么

```ts
{
  id: 's2',                         // 唯一 id
  title: '第一次存档',               // 玩家看到的日常语言标题
  objective: '跟着对白创建第一次 Commit',   // learningObjective
  dialogue: [{ who: 'ai', text: '…' }, { who: 'friend', text: '…' }],  // 每次说一两句
  task: '打开存档管理器，勾选文件…',   // 要做的事
  hints: ['一级提示', '二级提示', '三级提示'],   // 按需展开，不扣分
  question: { id, prompt, options, answer, allowAny?, explain, wrongExplain? },  // 先猜一下
  setup: (w) => { … },              // initialState：进入步骤时对世界做的设置（AI 改文件、朋友推送…）
  open: ['git'],                    // availableActions：这一步会打开/需要的窗口
  animation: 'commit',              // 成功后重播的图鉴动画（对应 data/glossary.ts 的 AnimKind）
  done: C.commit(),                 // successConditions：以实际项目状态或动作结果判定
  track: T.when(C.save(), T.set('saved')),   // 记录"先 A 再 B"之类的中间状态（写在 w.flags）
  wrong: [{ when: C.save(), text: '保存只是写进文件…' }],   // failureFeedback：允许选错，解释真实结果
  concepts: ['commit'],             // unlockedConcepts：解锁图鉴卡片
  success: '电脑里亮起一张带时间的卡片…',   // 成功反馈
  summary: '…',                     // 章末一句总结（最后一步）
  syncDrill: 2,                     // 可选：随机场景复练需要答对几次
}
```

章节 `ChapterDef` 还包含：`id, title, subtitle, minutes, optional, freeFlow, pauseAt, uiMode, unlockWindows, buildWorld(), steps[]`。

## 判定规则（防止"只点下一步就通关"）

- `done` 只在真实事件发生后判定（`ActionEvent`：edit/save/stage/commit/push/pull/fetch/branch/switch/merge/rebase/revert/stash/clone/publish/preview/test/answer/drill*/issue/pr/web/…），而且大多数条件同时检查世界状态（分支、文件内容、提交图、可达性、权限）。
- `track` 在 `done` 之前运行，可把中间状态写进 `w.flags`。
- `wrong` 不阻塞、不扣分，只在剧情面板给出"换种做法"的提示；玩家随时可以「回到上一步」。
- `freeFlow: true`（毕业挑战）时，`steps` 是验收清单：任意顺序、允许不同合理路径，每完成一项就打勾，全部完成后输出能力报告。`pauseAt: [3, 7]` 指定完成第 N 项后插入"随机暂停"（预测三种事故 → 可实际演练验证）。

## 条件助手

`cond.ts` 里的 `C` 是可组合的条件：`C.commit(pred?)`, `C.push(branch?, ok?)`, `C.merge(branch, result)`, `C.answer(qid)`, `C.preview(action, ok)`, `C.flag(key)`, `C.headTestedPass()`, `C.synced()`, `C.fileStatus(path, 'staged'|'unstaged'|'untracked'|'ignored'|'clean')`, `C.and/or/not`…。`T` 是追踪器：`T.set`, `T.count`, `T.when`, `T.all`, `T.previewAction`, `T.ranOnBranch`…

## AI 提示词脚本

`prompts.ts` 里每个 `AiPromptDef` 包含 `id, label, requires?, run(w)`。`run` 在世界草稿上原地修改：通常调用 `aiPatch(w, variant, files)`（基于 `data/project.ts` 的构建器生成新的文件内容，只写入真正变化的文件，因此 Diff 只显示变化的行）并 `say(w, 'ai', '…')`。AI 的错误（弄坏添加按钮、顺手改标题、漏掉筛选刷新、生成 `.env`）都写在补丁里，由后续步骤让玩家发现和处理。不需要模型或密钥。

## 添加一章

1. 在 `chapters-*.ts` 里定义 `ChapterDef`，实现 `buildWorld()`（可用 `@/engine/world.ts` 的 `createWorld / commitAll / publishAll / friendClone / friendCommitAndPush / recordTest` 快速搭出初始状态）。
2. 把它加进 `index.ts` 的 `CHAPTERS` 数组。
3. 在 `tests/walkthrough.test.ts` 里补一段通关脚本（用 store API 走通每一步），保证没有死路。
4. 如需新的窗口解锁，设置 `unlockWindows`；如需新的图鉴卡片，在 `data/glossary.ts` 添加并在步骤的 `concepts` 里引用。

## 将来可扩展的方向（本次不开发）

终端与命令行课程、依赖与包管理、环境变量与配置、自动构建与部署。`StepDef` 已预留 `setup / open / animation`，新增课程只需增加对应的窗口与 `ActionEvent` 类型。
