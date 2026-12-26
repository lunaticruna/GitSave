// 三种语言模式：新手（生活语言）→ 中英对照 → 真实软件（英文按钮，保留可点击的中文解释）

export type UiMode = 'novice' | 'bilingual' | 'real';

export const UI_MODES: { id: UiMode; name: string; desc: string }[] = [
  { id: 'novice', name: '新手', desc: '只用生活语言' },
  { id: 'bilingual', name: '中英对照', desc: '中文 · English' },
  { id: 'real', name: '真实软件', desc: '英文按钮，点一下看中文解释' },
];

export interface TermDef {
  en: string;
  novice: string;
  bilingual: string;
  real: string;
  explain: string;
}

export const TERMS = {
  save: { en: 'Save', novice: '保存', bilingual: '保存 · Save', real: 'Save', explain: 'Save（保存）：把编辑器里的内容写进电脑里的文件。只影响这台电脑，不进入历史。' },
  stage: { en: 'Stage', novice: '放进准备区', bilingual: '放进准备区 · Stage', real: 'Stage', explain: 'Stage（暂存）：把所选内容的当前版本放进准备区，准备打包进下一个存档。' },
  unstage: { en: 'unstage', novice: '移出准备区', bilingual: '移出准备区 · Unstage', real: 'Unstage', explain: 'Unstage：把文件移出准备区，这次存档不会收进它。' },
  commit: { en: 'Commit', novice: '创建存档', bilingual: '创建存档 · Commit', real: 'Commit to main', explain: 'Commit（提交）：准备区的快照成为本地历史里一个可命名、可找回的节点。只在这台电脑里。' },
  repository: { en: 'Repository', novice: '项目档案室', bilingual: '项目档案室 · Repository', real: 'Repository', explain: 'Repository（仓库）：一个带历史记录的项目文件夹。' },
  diff: { en: 'Diff', novice: '改动对比', bilingual: '改动对比 · Diff', real: 'Diff', explain: 'Diff（差异）：带 − 的是旧内容，带 + 的是新内容。' },
  history: { en: 'History', novice: '历史', bilingual: '历史 · History', real: 'History', explain: 'History（历史）：所有存档按时间排成的记录。' },
  branch: { en: 'Branch', novice: '新建路线', bilingual: '新建路线 · Branch', real: 'New branch', explain: 'Branch（分支）：从同一个存档出发的另一条路线，适合放心试验。' },
  switch: { en: 'Switch', novice: '切换路线', bilingual: '切换路线 · Switch / Checkout', real: 'Checkout', explain: 'Switch / Checkout（切换）：移动“你现在站在哪条路”，工作台文件随之更新。' },
  merge: { en: 'Merge', novice: '合并路线', bilingual: '合并路线 · Merge', real: 'Merge', explain: 'Merge（合并）：把另一条路线的成果带进当前路线。' },
  ff: { en: 'Fast-forward', novice: '直接前进', bilingual: '直接前进 · Fast-forward', real: 'Fast-forward', explain: 'Fast-forward（快进）：当前路线没有新改动时，合并只是把标记向前移。' },
  rebase: { en: 'Rebase', novice: '换个起点', bilingual: '换个起点 · Rebase', real: 'Rebase', explain: 'Rebase（变基）：把自己的独立修改依次放到新起点上，会得到新编号。' },
  revert: { en: 'Revert', novice: '创建抵消存档', bilingual: '创建抵消存档 · Revert', real: 'Revert', explain: 'Revert（还原）：在末尾追加一个抵消某次修改的新存档，旧记录仍在。' },
  restore: { en: 'Restore / Discard', novice: '放弃修改', bilingual: '放弃修改 · Discard', real: 'Discard changes', explain: 'Restore / Discard（丢弃）：把工作台文件恢复成准备区或上次存档的样子，未存档的修改会丢。' },
  stash: { en: 'Stash', novice: '临时收起', bilingual: '临时收起 · Stash', real: 'Stash', explain: 'Stash（储藏）：把做了一半的修改临时收起来，稍后取回。默认不包含未跟踪文件。' },
  remote: { en: 'Remote', novice: '云端地址', bilingual: '云端地址 · Remote', real: 'Remote', explain: 'Remote（远程）：电脑记住的远端项目地址，通常叫 origin。' },
  publish: { en: 'Publish', novice: '发布到 GitHub', bilingual: '发布到 GitHub · Publish', real: 'Publish repository', explain: 'Publish（发布）：第一次把本地项目推到 GitHub，建立云端副本。' },
  clone: { en: 'Clone', novice: '取得项目', bilingual: '取得项目 · Clone', real: 'Clone repository', explain: 'Clone（克隆）：把云端项目连同全部历史下载到这台电脑。' },
  push: { en: 'Push', novice: '上传到云端', bilingual: '上传到云端 · Push', real: 'Push origin', explain: 'Push（推送）：把本地提交的副本向上送到云端。电脑里的原件仍在。' },
  pull: { en: 'Pull', novice: '取回并合并', bilingual: '取回并合并 · Pull', real: 'Pull origin', explain: 'Pull（拉取）：先检查云端，再把新记录整合到当前路线。' },
  fetch: { en: 'Fetch', novice: '只检查云端', bilingual: '只检查云端 · Fetch', real: 'Fetch origin', explain: 'Fetch（获取）：只更新“上次查到的云端情况”，工作台不动。' },
  tracking: { en: 'Tracking branch', novice: '上次查到的云端情况', bilingual: '上次查到的云端情况 · origin/main', real: 'origin/main', explain: '远程跟踪引用（如 origin/main）：上次 Fetch/Pull/Push 时，云端那条路线所在的位置。' },
  untracked: { en: 'Untracked file', novice: '未跟踪文件', bilingual: '未跟踪文件 · Untracked', real: 'Untracked', explain: 'Untracked（未跟踪）：从未进入任何存档的新文件，不会被 Clone 或 Push 带走。' },
  gitignore: { en: '.gitignore', novice: '忽略清单', bilingual: '忽略清单 · .gitignore', real: '.gitignore', explain: '.gitignore：列出永远不放进存档的文件。已经被跟踪的文件不受影响。' },
  conflict: { en: 'Conflict', novice: '冲突', bilingual: '冲突 · Conflict', real: 'Conflict', explain: 'Conflict（冲突）：两边改了同一个地方，Git 不知道听谁的，需要你决定。' },
  issue: { en: 'Issue', novice: '委托单', bilingual: '委托单 · Issue', real: 'Issues', explain: 'Issue（议题）：GitHub 上的一张委托单，用来描述缺陷、需求、改进或讨论。' },
  pr: { en: 'Pull Request', novice: '成果验收申请', bilingual: '成果验收申请 · Pull Request', real: 'Pull request', explain: 'Pull Request（拉取请求，简称 PR）：请项目维护者看看我的成果，合适就收进目标路线。' },
  review: { en: 'Review', novice: '审查', bilingual: '审查 · Review', real: 'Review changes', explain: 'Review（审查）：别人检查你的改动，可以要求修改或批准。' },
  fileschanged: { en: 'Files changed', novice: '改了哪些文件', bilingual: '改了哪些文件 · Files changed', real: 'Files changed', explain: 'Files changed：PR 里查看改动对比（Diff）的页面。' },
  fork: { en: 'Fork', novice: '复制一份到自己账号', bilingual: '复制到自己账号 · Fork', real: 'Fork', explain: 'Fork（复刻）：在自己账号下建立可独立发展的仓库副本。' },
  tag: { en: 'Tag', novice: '贴标签', bilingual: '贴标签 · Tag', real: 'Tag', explain: 'Tag（标签）：给重要历史节点贴一个固定的名字，例如 v1.0。' },
  release: { en: 'Release', novice: '发布版本', bilingual: '发布版本 · Release', real: 'Releases', explain: 'Release（发布）：围绕某个版本向用户发布说明和可下载成果。' },
  head: { en: 'HEAD', novice: '你现在站的位置', bilingual: '当前位置 · HEAD', real: 'HEAD', explain: 'HEAD：你现在站在哪条路线、哪个存档上。' },
  upstream: { en: 'upstream', novice: '对应的上传路线', bilingual: '对应的上传路线 · upstream', real: 'upstream', explain: 'upstream（上游）：本地路线对应云端哪条路线，Push/Pull 默认就往那里走。' },
} satisfies Record<string, TermDef>;

export type TermKey = keyof typeof TERMS;

export function termLabel(key: TermKey, mode: UiMode, branch?: string): string {
  const t = TERMS[key];
  const raw = mode === 'novice' ? t.novice : mode === 'bilingual' ? t.bilingual : t.real;
  if (key === 'commit' && branch) return mode === 'real' ? `Commit to ${branch}` : `${raw}（${branch}）`;
  return raw;
}

export function termEn(key: TermKey): string {
  return TERMS[key].en;
}
