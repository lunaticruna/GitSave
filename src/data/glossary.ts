// 图鉴卡片：英文全称、常见中文名、生活别名、何时用、影响范围、容易混淆的词、真实入口、可展开的命令。

export type AnimKind = 'save' | 'stage' | 'commit' | 'push' | 'fetch' | 'pull' | 'branch' | 'merge' | 'rebase' | 'revert' | 'restore' | 'stash' | 'clone' | 'publish' | 'pr' | 'issue' | 'conflict' | 'fork' | 'tag' | 'release' | 'diff' | 'gitignore' | 'tracking' | 'none';

export interface GlossaryCard {
  id: string;
  en: string;
  full?: string;
  zh: string;
  alias: string;
  when: string;
  scope: string;
  confusedWith: { id: string; why: string }[];
  desktop: string;
  web: string;
  commands: string[];
  chapter: string;
  anim: AnimKind;
}

export const GLOSSARY: GlossaryCard[] = [
  {
    id: 'save', en: 'Save', zh: '保存', alias: '把草稿写进本子', when: '每次在编辑器里改完内容，想让它留在文件里的时候。', scope: '只影响这台电脑上的文件；不进入历史，不上传。',
    confusedWith: [{ id: 'commit', why: 'Save 只写文件，Commit 才创建可找回的历史记录。' }], desktop: '编辑器里按 Ctrl+S', web: '网页编辑器里点 Commit changes 会同时保存并提交', commands: [], chapter: '序章', anim: 'save',
  },
  {
    id: 'repository', en: 'Repository', full: 'Repository', zh: '仓库', alias: '项目档案室', when: '想让一个文件夹开始记录历史的时候，初始化一次。', scope: '这个文件夹（含一个隐藏的 .git 存档库）。',
    confusedWith: [{ id: 'fork', why: 'Fork 是在 GitHub 上复制整个仓库到自己账号。' }], desktop: 'File → New repository / Add existing repository', web: 'New repository 按钮', commands: ['git init'], chapter: '01', anim: 'none',
  },
  {
    id: 'commit', en: 'Commit', full: 'Commit', zh: '提交', alias: '创建存档', when: '一组修改达到“以后想找回来”的状态时。', scope: '只在这台电脑的历史里；云端不动。',
    confusedWith: [{ id: 'push', why: 'Commit 只记录在本地，Push 才送到云端。' }, { id: 'save', why: 'Save 只写文件。' }], desktop: 'Changes → 勾选文件 → Summary → Commit to main', web: '网页编辑文件后点 Commit changes', commands: ['git add <file>', 'git commit -m "说明"'], chapter: '02', anim: 'commit',
  },
  {
    id: 'diff', en: 'Diff', full: 'Difference', zh: '差异', alias: '改动对比', when: '想知道一次修改到底改了什么，尤其是让 AI 改完之后。', scope: '只读，不改变任何东西。',
    confusedWith: [{ id: 'history', why: 'History 列出所有存档；Diff 看某一个存档或某次修改的具体内容。' }], desktop: 'History 里点提交，右侧看差异；Changes 里点文件', web: '提交页面 / PR 的 Files changed', commands: ['git diff', 'git diff --staged'], chapter: '03', anim: 'diff',
  },
  {
    id: 'stage', en: 'Stage', full: 'Staging area / Index', zh: '暂存', alias: '准备打包区', when: '想只把一部分修改放进下一个存档的时候。', scope: '只影响准备区，工作台文件不变。存档会收进准备区里的那个版本。',
    confusedWith: [{ id: 'commit', why: 'Stage 是挑选，Commit 是打包。' }, { id: 'tracking', why: '准备区（index）在本机；“上次查到的云端情况”是远程跟踪引用。' }], desktop: 'Changes 里勾选文件：Desktop 在点提交时收进所选文件的最新内容；本游戏的勾选相当于命令行的 git add，会记住放进准备区时的版本', web: '网页编辑器没有独立暂存区', commands: ['git add <file>', 'git restore --staged <file>'], chapter: '03', anim: 'stage',
  },
  {
    id: 'history', en: 'History', zh: '历史', alias: '存档记录', when: '想找回或查看某个版本的时候。', scope: '只读。', confusedWith: [{ id: 'diff', why: 'History 是列表，Diff 是某个存档的具体内容。' }], desktop: 'History 标签', web: 'Commits 链接', commands: ['git log --oneline --graph'], chapter: '02', anim: 'none',
  },
  {
    id: 'remote', en: 'Remote', full: 'Remote repository', zh: '远程仓库', alias: '云端地址', when: '想让电脑记住云端项目在哪的时候。通常叫 origin。', scope: '只是一个地址记录，不传输内容。',
    confusedWith: [{ id: 'publish', why: 'Publish 是第一次把项目推上去并建立这个地址。' }], desktop: 'Repository → Repository settings → Remote', web: '绿色 Code 按钮里的地址', commands: ['git remote add origin <url>', 'git remote -v'], chapter: '04', anim: 'none',
  },
  {
    id: 'publish', en: 'Publish repository', zh: '发布仓库', alias: '第一次送到云端', when: '本地项目还没有云端副本时。', scope: '在 GitHub 上创建项目，并把当前分支推上去。', confusedWith: [{ id: 'push', why: 'Publish 是第一次；之后的上传叫 Push。' }, { id: 'release', why: 'Release 是给用户发布版本说明和下载包。' }], desktop: 'Publish repository 按钮', web: '在网页上 New repository 后再 Push', commands: ['git remote add origin <url>', 'git push -u origin main'], chapter: '04', anim: 'publish',
  },
  {
    id: 'clone', en: 'Clone', full: 'Clone repository', zh: '克隆', alias: '取得整个项目', when: '在一条新电脑上第一次拿到项目时。', scope: '下载全部历史与文件；不会带上别人电脑上的未跟踪文件。', confusedWith: [{ id: 'pull', why: 'Clone 是第一次下载整个项目；Pull 是在已有项目上取回更新。' }], desktop: 'File → Clone repository', web: '绿色 Code 按钮', commands: ['git clone <url>'], chapter: '04', anim: 'clone',
  },
  {
    id: 'untracked', en: 'Untracked file', zh: '未跟踪文件', alias: '没进过存档的新文件', when: '新建了一个文件但还没有任何存档收进它时。', scope: '只在本机；Clone、Push、Pull 都不会带走它。', confusedWith: [{ id: 'gitignore', why: '被忽略的文件是未跟踪文件里“故意不收”的那部分。' }], desktop: 'Changes 列表里带“未跟踪”标记', web: '网页上看不到', commands: ['git status'], chapter: '04', anim: 'none',
  },
  {
    id: 'push', en: 'Push', full: 'Push', zh: '推送', alias: '上传到云端', when: '我改好了，想让别人（或另一台电脑）能看到。', scope: '把本地提交的副本送到云端；电脑里的原件仍在。被拒绝时先 Pull。', confusedWith: [{ id: 'pull', why: '方向相反：Push 向上送，Pull 向下取。' }, { id: 'pr', why: 'Pull Request 是“请维护者验收”，不是上传。' }], desktop: 'Push origin 按钮', web: '网页上不能直接 Push，需要上传文件或编辑', commands: ['git push origin main'], chapter: '05', anim: 'push',
  },
  {
    id: 'pull', en: 'Pull', full: 'Pull', zh: '拉取', alias: '取回并合并', when: '别人改了，我想拿到最新内容并整合到当前路线。', scope: '先 Fetch，再合并到当前路线；遇到冲突会停下来。', confusedWith: [{ id: 'fetch', why: 'Fetch 只看，Pull 看完还要合并。' }, { id: 'pr', why: 'Pull Request 是请别人验收你的成果。' }], desktop: 'Pull origin 按钮', web: '网页上对应 Sync fork / 下载 ZIP', commands: ['git pull origin main'], chapter: '05', anim: 'pull',
  },
  {
    id: 'fetch', en: 'Fetch', full: 'Fetch', zh: '获取', alias: '只检查云端', when: '只想看看朋友做了什么，暂时不改变当前应用。', scope: '只更新“上次查到的云端情况”（origin/main），工作台不动。', confusedWith: [{ id: 'pull', why: 'Pull = Fetch + 合并。' }], desktop: 'Fetch origin 按钮', web: '网页刷新就是云端真实情况，无需 Fetch', commands: ['git fetch origin'], chapter: '05', anim: 'fetch',
  },
  {
    id: 'tracking', en: 'Tracking branch', full: 'Remote-tracking branch', zh: '远程跟踪分支', alias: '上次查到的云端情况', when: '想知道“我上次检查时云端在哪”。', scope: '只读记录，Fetch/Pull/Push 时更新。', confusedWith: [{ id: 'remote', why: 'Remote 是地址，跟踪分支是位置记录。' }], desktop: 'History 里显示为 origin/main', web: '无对应', commands: ['git branch -vv'], chapter: '05', anim: 'tracking',
  },
  {
    id: 'branch', en: 'Branch', zh: '分支', alias: '路线', when: '想在不影响正式版的情况下试验。', scope: '从同一个存档出发增加路线标记；之后各自前进。', confusedWith: [{ id: 'fork', why: 'Branch 在同一个仓库里；Fork 是复制整个仓库到自己账号。' }, { id: 'switch', why: 'Branch 是新建，Switch 是移动当前位置。' }], desktop: 'Branch → New branch', web: 'Branch 切换器', commands: ['git branch feature/x', 'git switch -c feature/x'], chapter: '06', anim: 'branch',
  },
  {
    id: 'switch', en: 'Switch / Checkout', zh: '切换分支', alias: '换个地方站', when: '想在另一条路线上工作或查看它的文件。', scope: '移动当前位置（HEAD），工作台文件随之更新。有可能覆盖未存档修改时会拒绝。', confusedWith: [{ id: 'branch', why: 'Branch 新建路线，Switch 只是移动位置。' }], desktop: 'Current Branch 下拉', web: 'Branch 切换器', commands: ['git switch main', 'git checkout main'], chapter: '06', anim: 'none',
  },
  {
    id: 'merge', en: 'Merge', zh: '合并', alias: '把两条路接到一起', when: '两条路线都有想要的成果，要合到当前路线。', scope: '当前路线前进或增加一个汇合节点；对方路线不变。', confusedWith: [{ id: 'rebase', why: 'Merge 保留分叉并加汇合点；Rebase 把修改搬到新起点。' }], desktop: 'Branch → Merge into current branch', web: 'Pull request → Merge pull request', commands: ['git merge feature/x'], chapter: '07', anim: 'merge',
  },
  {
    id: 'ff', en: 'Fast-forward', full: 'Fast-forward merge', zh: '快进合并', alias: '直接前进', when: '当前路线没有新改动，合并只是把标记向前移。', scope: '不产生新节点。', confusedWith: [{ id: 'merge', why: '快进是合并没有分叉时的特殊情况。' }], desktop: '自动发生', web: '自动发生', commands: ['git merge --ff-only'], chapter: '07', anim: 'none',
  },
  {
    id: 'issue', en: 'Issue', zh: '议题', alias: '委托单', when: '要描述一个缺陷、需求、改进或发起讨论。', scope: '只是 GitHub 上的记录，不会自动改变代码。', confusedWith: [{ id: 'pr', why: 'Issue 描述要什么；PR 交付做了什么并请求验收。' }], desktop: 'Repository → View on GitHub → Issues', web: 'Issues 标签 → New issue', commands: [], chapter: '08', anim: 'issue',
  },
  {
    id: 'pr', en: 'Pull Request', full: 'Pull Request (PR)', zh: '拉取请求', alias: '成果验收与合并申请', when: '做完一个功能，请维护者检查并合并进目标路线。', scope: '一条路线的成果 → 另一条路线；合并前目标路线不变。', confusedWith: [{ id: 'pull', why: 'Pull 是把别人的更新带到我的电脑；PR 是请维护者收下我的成果。' }, { id: 'issue', why: 'Issue 是需求单，PR 是交付单。' }], desktop: 'Create Pull Request 按钮', web: 'Pull requests → New pull request', commands: [], chapter: '09', anim: 'pr',
  },
  {
    id: 'review', en: 'Review', full: 'Code review', zh: '代码审查', alias: '验收检查', when: '别人提交 PR 后，检查改动并要求修改或批准。', scope: '只影响 PR 的状态，不改动文件。作者不能批准自己的 PR。', confusedWith: [{ id: 'pr', why: 'Review 是 PR 里的一个动作。' }], desktop: '在 GitHub 网页上完成', web: 'Pull request → Files changed → Review changes', commands: [], chapter: '09', anim: 'none',
  },
  {
    id: 'fileschanged', en: 'Files changed', zh: '文件变动', alias: '改了哪些文件', when: '审查 PR 时查看具体改了什么。', scope: '只读。', confusedWith: [{ id: 'diff', why: 'Files changed 是 PR 里的 Diff 页面。' }], desktop: '在 GitHub 网页上查看', web: 'Pull request → Files changed', commands: [], chapter: '09', anim: 'diff',
  },
  {
    id: 'conflict', en: 'Conflict', full: 'Merge conflict', zh: '冲突', alias: '同一个地方，听谁的', when: '两边改了同一个地方，Git 无法自动决定。', scope: '合并暂停，等你决定；解决后继续完成合并。', confusedWith: [{ id: 'restore', why: 'Restore 是放弃修改；解决冲突是选择保留哪一方。' }], desktop: '提示冲突 → 打开编辑器 → 保存 → Continue', web: 'Resolve conflict 按钮', commands: ['git status', 'git merge --continue'], chapter: '10', anim: 'conflict',
  },
  {
    id: 'restore', en: 'Restore / Discard', full: 'git restore / Discard changes', zh: '恢复/丢弃', alias: '放弃这次修改', when: '未提交的改动是错的，想回到上一个版本。', scope: '只影响你选中的文件；会丢失没存档的修改。GitHub Desktop 的 Discard changes 会同时放弃准备区里的那部分；命令行 git restore <file> 只恢复工作台，git restore --staged <file> 只取消暂存。', confusedWith: [{ id: 'revert', why: 'Restore 针对未提交的修改；Revert 针对已提交的存档。' }, { id: 'conflict', why: '解决冲突是在两边之间做选择，不是放弃。' }], desktop: 'Changes 里右键 → Discard changes（= reset HEAD -- <file> + checkout -- <file>；新文件会被删除）', web: '无直接对应', commands: ['git restore <file>', 'git restore --staged <file>'], chapter: '11', anim: 'restore',
  },
  {
    id: 'revert', en: 'Revert', zh: '还原提交', alias: '创建抵消存档', when: '错误的修改已经提交了，想撤销它又保留历史。', scope: '在末尾追加一个新存档；旧记录仍在。', confusedWith: [{ id: 'restore', why: 'Restore 丢未提交修改；Revert 抵消已提交的修改。' }], desktop: 'History → 右键提交 → Revert', web: '无直接对应（可用 Revert 按钮生成 PR）', commands: ['git revert <commit>'], chapter: '11', anim: 'revert',
  },
  {
    id: 'stash', en: 'Stash', zh: '储藏', alias: '临时收起', when: '做了一半被打断，需要先切去处理别的事。', scope: '默认只收已跟踪文件的修改；未跟踪文件不会被收进去。', confusedWith: [{ id: 'commit', why: 'Stash 是临时收纳，不进入历史；Commit 是正式存档。' }], desktop: 'Branch → Stash changes / Restore', web: '无对应', commands: ['git stash', 'git stash pop', 'git stash -u'], chapter: '11', anim: 'stash',
  },
  {
    id: 'rebase', en: 'Rebase', zh: '变基', alias: '换个起点', when: '想让自己的提交排成一条直线，接在别人的最新修改之后。只对还没共享的提交做。', scope: '重写自己的提交编号；对方路线不变。已共享的提交不要随意改写。', confusedWith: [{ id: 'merge', why: 'Merge 多一个汇合点但保留原始编号；Rebase 直线但编号全变。' }], desktop: 'Branch → Rebase current branch', web: '无直接对应', commands: ['git rebase main'], chapter: '12', anim: 'rebase',
  },
  {
    id: 'gitignore', en: '.gitignore', full: '.gitignore file', zh: '忽略文件', alias: '忽略清单', when: '有些文件永远不该进存档：密钥、本地配置、构建产物。', scope: '只影响尚未跟踪的文件；已被跟踪的文件需要额外移出跟踪。', confusedWith: [{ id: 'untracked', why: '.gitignore 让文件不进入未跟踪列表。' }], desktop: '直接编辑 .gitignore 文件', web: '新建文件时选 .gitignore 模板', commands: ['echo .env >> .gitignore', 'git rm --cached .env'], chapter: '13', anim: 'gitignore',
  },
  {
    id: 'secret', en: 'Secrets hygiene', full: 'Secrets hygiene', zh: '密钥卫生', alias: '不要把秘密发出去', when: 'AI 生成了含密钥、令牌、密码的文件时。', scope: '.env 只在本机，需单独妥善保管。真实密钥一旦泄漏应立即撤销或轮换。', confusedWith: [{ id: 'gitignore', why: '忽略规则是工具，密钥卫生是原则。' }], desktop: '提交前检查 Changes 列表', web: '仓库安全设置里的 Secret scanning', commands: [], chapter: '13', anim: 'none',
  },
  {
    id: 'fork', en: 'Fork', zh: '复刻', alias: '复制一份到自己账号', when: '对别人的项目没有写权限，想在自己的副本上修改。', scope: '在你的账号下新建一个仓库副本，之后可以提 PR 回原项目。', confusedWith: [{ id: 'branch', why: 'Branch 在同一个仓库内；Fork 是跨账号复制整个仓库。' }, { id: 'clone', why: 'Clone 下载到电脑；Fork 是 GitHub 上的账号级复制。' }], desktop: 'File → Clone repository 里选择 Fork', web: '右上角 Fork 按钮', commands: [], chapter: '图鉴补充', anim: 'fork',
  },
  {
    id: 'tag', en: 'Tag', full: 'Git tag', zh: '标签', alias: '给存档贴名字', when: '想标记一个重要版本，例如 v1.0。', scope: '只是一个指向某个存档的固定名字，不改变历史。', confusedWith: [{ id: 'branch', why: '分支会随着新提交移动；标签固定在一个存档上。' }, { id: 'release', why: 'Tag 是 Git 里的标记；Release 是 GitHub 上的发布页面。' }], desktop: 'History → 右键提交 → Create tag', web: 'Releases → Choose a tag', commands: ['git tag v1.0', 'git push origin v1.0'], chapter: '图鉴补充', anim: 'tag',
  },
  {
    id: 'release', en: 'Release', full: 'GitHub Release', zh: '发布', alias: '向用户发布版本', when: '版本准备好了，想给用户发布说明和可下载的成果。', scope: 'GitHub 页面，基于一个 Tag；不是 Git 命令。', confusedWith: [{ id: 'commit', why: 'Commit 是存档；Release 是面向用户的发布。' }, { id: 'tag', why: 'Tag 是 Git 标记；Release 是 GitHub 上的版本发布页。' }], desktop: 'Repository → View on GitHub → Releases', web: 'Releases → Draft a new release', commands: [], chapter: '图鉴补充', anim: 'release',
  },
  {
    id: 'head', en: 'HEAD', full: 'HEAD', zh: '当前位置', alias: '你现在站在哪', when: '理解“我现在在哪条路线、哪个存档上”。', scope: '只是一个指针。切换路线时移动。', confusedWith: [{ id: 'branch', why: '分支是路线；HEAD 是你站的位置。' }], desktop: 'Current Branch 显示', web: '分支切换器显示', commands: ['git status'], chapter: '06', anim: 'none',
  },
];

export const GLOSSARY_MAP: Record<string, GlossaryCard> = Object.fromEntries(GLOSSARY.map((c) => [c.id, c]));

/** 小场景解锁补充卡片 */
export const BONUS_SCENARIOS = [
  { card: 'fork', title: '朋友的项目你改不了', text: '你想给朋友的项目加一个功能，但没有写入权限。先在自己账号下复制一份（Fork），再在自己的副本里开路线修改，最后给原项目发 Pull Request。' },
  { card: 'tag', title: '这个版本要记住', text: '深色模式上线了，以后可能要回来找它。给这个存档贴一个固定名字 v1.0（Tag）。它和路线不同：路线会随新提交移动，标签永远指着这一个存档。' },
  { card: 'release', title: '向用户发布', text: '版本准备好后，在 GitHub 的 Releases 页面写下更新说明，附上可下载的成果。这是 GitHub 的功能，不是 Git 命令；它通常基于一个 Tag。' },
];
