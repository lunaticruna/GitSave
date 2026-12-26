// 随机辨析练习：每题都能进入沙盒实际操作验证。

export interface QuizQuestion {
  id: string;
  pair: string;
  question: string;
  options: [string, string];
  answer: 0 | 1;
  explain: string;
  scenario: string;
}

const q = (pair: string, question: string, options: [string, string], answer: 0 | 1, explain: string, scenario: string): QuizQuestion => ({ id: `${pair}-${answer}-${question.length}`, pair, question, options, answer, explain, scenario });

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  q('save-commit', '你刚在编辑器里改完 app.js，按了 Ctrl+S。这一步叫什么？', ['保存 Save', '提交 Commit'], 0, 'Save 只是把内容写进电脑里的文件，不会创建历史记录。再按一次“创建存档”才是 Commit。', 'save-vs-commit'),
  q('save-commit', '朋友说：“留一份现在能用的版本，以后能找回来。”你应该做什么？', ['保存 Save', '提交 Commit'], 1, '只有 Commit 才会创建可命名、可找回的历史记录；Save 不会。', 'save-vs-commit'),
  q('commit-push', '你创建了一个存档，朋友打开 GitHub 却看不到。少了哪一步？', ['Push', 'Commit'], 0, 'Commit 只记录在这台电脑里；Push 把它送到云端，朋友才能看到。', 'commit-vs-push'),
  q('commit-push', 'AI 助手说“我已经提交啦！”。它做的动作最可能是？', ['Commit', 'Push'], 0, '“提交”就是 Commit，只在这台电脑里；朋友不会因此看到。', 'commit-vs-push'),
  q('push-pull', '你电脑上有 3 个存档，云端只有 2 个。应该做什么？', ['Push', 'Pull'], 0, '你这边有新东西，向上送：Push。', 'push-vs-pull-a'),
  q('push-pull', '朋友上传了修复，你电脑还是旧版。应该做什么？', ['Push', 'Pull'], 1, '云端有新东西，向下取并整合：Pull。', 'push-vs-pull-b'),
  q('fetch-pull', '只想看看朋友做了什么，暂时不改变当前应用。应该做什么？', ['Fetch', 'Pull'], 0, 'Fetch 只更新“上次查到的云端情况”，工作台不动。', 'fetch-vs-pull'),
  q('fetch-pull', '你 Fetch 之后，运行应用发现效果没变。要让当前路线拿到新记录，还要做什么？', ['Pull', 'Fetch'], 0, 'Pull = Fetch + 合并到当前路线。', 'fetch-vs-pull'),
  q('clone-pull', '新电脑上第一次拿到项目，用哪个动作？', ['Clone', 'Pull'], 0, 'Clone 下载整个项目和全部历史；Pull 用于已有项目的更新。', 'clone-vs-pull'),
  q('clone-pull', '已经有项目了，想拿到最新修改，用哪个动作？', ['Clone', 'Pull'], 1, '已有项目用 Pull 取回并整合。', 'clone-vs-pull'),
  q('branch-fork', '想在同一个项目里试验深色模式，不动正式版。用哪个？', ['Branch', 'Fork'], 0, 'Branch 在同一个仓库里增加路线；Fork 是在 GitHub 上复制整个仓库到自己账号。', 'branch-vs-fork'),
  q('branch-fork', '你想改别人的项目，但没有写入权限。先做什么？', ['Branch', 'Fork'], 1, '先 Fork 到自己账号，再在自己的副本里开分支修改。', 'branch-vs-fork'),
  q('merge-rebase', '想把实验路线的成果带进 main，并且保留“两边各自发展过”的形状。用哪个？', ['Merge', 'Rebase'], 0, 'Merge 产生汇合节点，保留分叉形状。', 'merge-vs-rebase'),
  q('merge-rebase', '朋友已经拿到你的路线图，现在最不该做的是？', ['Merge', 'Rebase'], 1, 'Rebase 会改写提交编号，别人手里的旧路线图就对不上了。共享过的提交不要随意改写。', 'merge-vs-rebase'),
  q('pull-pr', '“请维护者看看我的成果，合适就收进目标路线。”这是？', ['Pull', 'Pull Request'], 1, 'Pull Request 是验收与合并申请；Pull 是把别人的更新带到我的电脑。', 'pr-flow'),
  q('pull-pr', '“把别人最新的修改带到我的电脑。”这是？', ['Pull', 'Pull Request'], 0, 'Pull 取回并整合；Pull Request 是请求合并。', 'fetch-vs-pull'),
  q('issue-pr', '朋友想要“只看未完成任务”，你先在 GitHub 上写一张单子说明需求。这是？', ['Issue', 'Pull Request'], 0, 'Issue 描述要什么；PR 交付做了什么。', 'issue-flow'),
  q('issue-pr', 'AI 实现了功能并上传了路线，你请朋友验收合并。这是？', ['Issue', 'Pull Request'], 1, 'PR 附带改动对比并请求合并。', 'pr-flow'),
  q('restore-revert', 'AI 改坏了 style.css，还没提交。你想只放弃这个文件的修改。用哪个？', ['Discard / Restore', 'Revert'], 0, 'Restore 针对未提交的修改；Revert 针对已提交的存档。', 'restore-vs-revert-a'),
  q('restore-revert', '错误的修改已经提交为 #4，想撤销它但保留历史。用哪个？', ['Discard / Restore', 'Revert'], 1, 'Revert 追加一个抵消提交，旧记录仍在。', 'restore-vs-revert-b'),
  q('commit-release', '给用户发布 v1.0 的说明和下载包，用哪个？', ['Commit', 'Release'], 1, 'Release 是 GitHub 上面向用户的发布；Commit 只是存档。', 'tag-release'),
  q('commit-release', '“添加和删除都能用了，留一份现在的版本。”这是？', ['Commit', 'Release'], 0, '这是创建存档 Commit。', 'save-vs-commit'),
];

export function randomQuestions(n: number, exclude: string[] = []): QuizQuestion[] {
  const pool = QUIZ_QUESTIONS.filter((x) => !exclude.includes(x.id));
  const out: QuizQuestion[] = [];
  while (out.length < n && pool.length) {
    const i = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
