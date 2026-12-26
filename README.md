# GitSave · 第一次和 AI 一起开发

一款简体中文的互动教学游戏：你经营一家只有自己和 AI 助手的小工作室，在模拟的 AI 编程工作流里做出一个待办应用，并学会用 Git / GitHub 跟另一台电脑上的朋友协作。

通关时，你应能在接近 GitHub Desktop 和 GitHub 网页的英文界面里独立完成一次协作，并回答：**AI 改了什么？我能找回哪个版本？朋友看到的是哪份？电脑坏了会丢什么？**

> 纯静态前端。玩家无须安装 Git、登录 GitHub 或提供任何密钥；只操作虚拟文件，不访问你的真实工程。

## 在 Windows 上试玩

收到单文件版 `GitSave.html` 后，用 Edge 或 Chrome 直接打开即可。无需安装开发工具。浏览器会在本地保存进度，换浏览器或移动文件可能读不到原来的进度。

如果要自己制作单文件版，在项目目录安装依赖后运行 `npm run build:offline`，将生成的 `dist-offline/GitSave.html` 发给朋友即可。常规部署仍然使用 `npm run build` 生成的 `dist/`。

## 开发环境（Windows PowerShell）

```powershell
# 1. 进入项目目录
cd Z:\workspace\GitSave

# 2. 安装依赖（需要 Node.js 20.19+ 或 22.12+）
npm install

# 3. 启动开发服务器
npm run dev
# 打开终端里打印的地址（默认 http://localhost:5173）
```

或者直接运行脚本：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1   # 检查 Node、安装依赖
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1   # 启动开发服务器
powershell -ExecutionPolicy Bypass -File .\scripts\build.ps1   # 生产构建并本地预览
```

生产构建产物在 `dist/`，可以放在任何静态文件服务器上，或部署到 GitHub Pages（见下文）。

## 三个最常见的问题

**如何直接进入「如果现在停电了？」演练？**

- 随时点击左上角的 **「⚡ 如果现在停电了？」** 按钮。侧栏是非阻塞的，可以固定观察。
- 在侧栏里切到 **「🧪 事故演练」** 标签，选择 *停电重启 / 换电脑 / AI 改坏 / 朋友视角* 之一：**先猜一下 → 模拟出事 → 看看实际结果 → 回到演练前**。演练在隔离副本上进行，不会破坏主进度。
- 想用预设的"危险状态"练习：顶部 **章节地图 → ⚡ 事故挑战 → 进入事故挑战沙盒**。

**如何重置进度？**

- 右上角 **⚙ 设置 → 清空进度**（会展示影响范围并再次确认）。进度保存在浏览器 localStorage 中，清空后回到序章。
- 只想重练某一章：右侧剧情面板底部 **「重开本章」**（从章首快照重新开始）。
- **「回到上一步」** 会同时恢复项目和任务进度，真实 Git 没有这个按钮。刷新页面会清空回溯记录。
- **「继续剧情」** 可以从沙盒回到离开时的章节，找回原先的文件和未保存的输入。四类事故要分别查看结果才会计入挑战进度。

**哪些行为与真实 Git / GitHub Desktop 不同？** 见文末 [已知模拟限制](#已知模拟限制与真实-git--github-desktop-的差异)。

## 玩法概览

- **三种语言模式**随时切换：新手（生活语言）→ 中英对照 → 真实软件（英文按钮，点 ⓘ 看中文解释）。
- **首屏**从「运行应用」开始。宽屏并排显示当前任务的两个窗口，窄屏用标签切换窗口。右上角的「任务」可以收起或展开任务面板。按剧情解锁文件管理器、编辑器、存档管理器（GitHub Desktop 风格）、GitHub 网页、历史图、图鉴。
- **存档位置**随课程逐步显示。Push 会把存档副本从下方的电脑送到上方的 GitHub。Fetch 只更新「上次查到的云端」，Pull 还会把更新整合到本地路线。
- **⚡ 停电侧栏**：每次编辑、保存、暂存、提交、同步、切换路线、撤销或朋友操作后即时重算，结论都带"结果 + 文件/存档名 + 原因 + 可选行动"。检查只读，按钮只定位操作，执行前由你确认。
- **三种模式**：剧情（15 章：序章 + 01–13 + 毕业挑战）、自由沙盒（带目标的场景）、事故挑战。
- **图鉴**随进度解锁，可搜索、重播动画，含"程序员会怎么做"的命令（不要求背诵）。**随机辨析练习**覆盖 Save/Commit、Push/Pull、Fetch/Pull、Clone/Pull、Branch/Fork、Merge/Rebase、Pull/PR、Issue/PR、Restore/Revert、Commit/Release，每题都能进沙盒实际操作验证。
- **毕业挑战**只给自然语言需求和验收条件，隐藏强制引导，中途随机暂停两次让你预测三种事故并实际演练验证，通关后输出能力报告、可重练场景和可打印中文速查表。

## 项目结构

```
src/
  engine/        纯逻辑：Git 引擎、三方合并、Diff、.gitignore、停电预测器（只读）、事故演练、预览构建
  data/          待办应用源码模板（AI 写的"项目文件"）、标签、图鉴、辨析练习
  curriculum/    课程配置：类型、条件助手、章节脚本（chapters-a/b/c）、AI 提示词脚本、沙盒场景
  store/         Zustand 状态：统一的世界变更入口、课程状态机、持久化
  components/    界面：窗口（预览/聊天/编辑器/文件管理器/存档管理器/GitHub 网页/历史图/图鉴/练习/速查表）、停电侧栏、演练面板、弹窗
tests/           Vitest：引擎、预测器、store 流程、全章节通关
e2e/             Playwright：冒烟、章节流程、全章节进入、毕业挑战、截图
docs/            课程配置说明
```

课程如何配置、如何扩展新章节，见 [docs/CURRICULUM.md](docs/CURRICULUM.md)。

## 常用命令

```powershell
npm run dev        # 开发服务器
npm run typecheck  # TypeScript 类型检查
npm test           # Vitest：引擎 + 预测器 + store + 全章节通关
npm run build      # 类型检查 + 生产构建（输出 dist/）
npm run preview    # 预览生产构建
npm run e2e        # Playwright 端到端测试（会先构建）
npm run verify     # typecheck + test + build
```

### Playwright 浏览器

`playwright.config.ts` 会优先使用本机已安装的 Chrome / Edge（很多企业网络会拦截 Playwright 自带浏览器的下载）。如果想用 Playwright 自带的 Chromium：

```powershell
npx playwright install chromium
$env:PW_CHANNEL = "chromium"
npx playwright test
```

还可以用环境变量 `PW_EXECUTABLE_PATH` 指向本机的 Chromium 可执行文件。设置后会优先使用该路径。

## 部署到 GitHub Pages

1. 把仓库推到 GitHub，在仓库 Settings → Pages 里把 Source 设为 **GitHub Actions**。
2. 推送到 `main` 分支即可触发 `.github/workflows/deploy.yml`：它会安装、类型检查、跑单测、以子路径 `/<repo>/` 构建并发布。
3. 如果是用户/组织站点（`<user>.github.io`），把工作流里的 `BASE_PATH` 改成 `./`。

也可以手动：`npm run build` 后把 `dist/` 目录发布到任意静态托管。默认 `base: './'`，支持子路径。

## 本次回归验证（Linux + Chromium）

| 项目 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test`（Vitest） | 88 个用例通过，包含引擎、预测器、会话隔离、旧存档恢复与全章节通关 |
| `npm run build` | 通过，默认生成静态站点 |
| `npm run e2e`（Playwright） | 46 个用例通过，包含第 1 章按顺序修、提前修和重复修三条操作路径 |
| `npm run build:offline` | 在断网的 Chromium 中直接打开本地 HTML，验证待办应用、刷新恢复和第 5 章上传 |

Playwright 覆盖：首屏与运行、停电侧栏只读、三种语言模式、刷新恢复、小屏切换窗口、第 5 章选错 Pull 的真实反馈、第 3 章只上传部分改动、第 4 章预测 vs 换机实际恢复、时间回溯、重开本章与清空进度、事故演练四步、全部 15 章进入冒烟、朋友无权访问私有项目（授权前后对照）、毕业挑战（Clone → 读委托 → Pull → 随机暂停）、第 10 章冲突全流程（推送被拒 → 拉取冲突 → 冲突文件不可勾选 → 决定 → 完成合并）、第 11 章删除按钮真实报错 → Revert 抵消指定存档。

新增回归覆盖了小屏切换、编辑器滚动、方向动画、切换电脑、重复答题和事故挑战。浏览器用例使用模拟视口。本次未在 Windows、macOS、手机真机、Firefox 或 Safari 上复测，也未部署线上站点。

## 已知模拟限制与真实 Git / GitHub Desktop 的差异

- **编辑器关闭自动保存**：预测假设未保存的输入断电即丢；真实软件的自动恢复可能找回部分内容，写入中断或硬件损坏也会改变结果。
- **时间回溯、重开本章、教学重置、回到演练前**：都是游戏才有的教学能力，界面上有明确标注；真实 Git 没有这些按钮。
- **Rebase** 只支持线性历史、最多 12 个提交；含合并节点的路线会提示改用 Merge。**Revert** 遇到冲突会拒绝并解释。**强制推送和 `reset --hard`** 不作为初学者方案提供。
- **.gitignore** 支持精确名、目录（末尾 `/`）、`*` `?` 通配、根锚定（开头 `/`）；不支持否定规则 `!` 和复杂 glob。
- **提交编号**由内容哈希得到 8 位短编号，不是真实 SHA；教学用的 `#1、#2…` 序号是全局递增的，不是 Git 的一部分。
- **勾选 = 准备区**：本游戏里存档管理器的勾选相当于命令行的 `git add`（记住放进准备区时的版本，之后再编辑的内容留在工作台）。真实 GitHub Desktop 的勾选是"提交时收进所选文件的最新内容"，不会保留较早的版本；界面上有这条说明。
- **Stash 取回**对应 `git stash pop` 的默认行为：修改回到工作台、不恢复准备区状态；收纳时的新文件回来时显示为"已放进准备区"。真实软件可用 `--index` 保留准备区状态。
- **Discard changes**（存档管理器里的「放弃修改」）与 GitHub Desktop 一致：取消暂存 + 恢复工作台，从未进入存档的新文件会被删除。命令行的 `git restore <file>` 只恢复工作台、`git restore --staged <file>` 只取消暂存，本游戏没有单独提供这两个按钮。
- **合并冲突**时冲突文件显示为"冲突待解决"（对应 git status 的 Unmerged paths），不能被勾选；本地未提交的修改会被带到合并后的工作台，若会被合并覆盖则先拒绝。冲突标记为 `<<<<<<< HEAD` / `>>>>>>> <对方路线>`。
- **Pull 默认采用合并策略**（产生汇合节点），不自动 rebase；推送被拒绝（非快进）时需要先 Pull。网页 "Merge pull request" 总是产生合并提交（`--no-ff`），与 GitHub 的 "Create a merge commit" 一致。
- **GitHub 网页**是原创视觉，明确标注为模拟：Issue / Pull Request / Review / Fork / Tag / Release 没有（也不强配）对应的 Git 命令。作者不能批准自己的 PR；合并 PR 前需要审查者批准，且该版本要有测试通过记录。
- **朋友的审查**是确定性脚本：根据 PR 里文件的真实内容判断"要求修改"还是"批准"，不会随机。
- **待办应用**在 `sandbox="allow-scripts allow-forms"` 的 iframe 里运行，带 CSP 禁止外部网络，`localStorage` 被替换为只与游戏通信的内存存储；待办数据不属于项目文件，不会被提交或上传。
- **远程跟踪引用**遵循真实语义：不 Fetch 就只能看到"上次检查"的情况；而"朋友电脑上的版本"按模拟里的实际状态显示（这是模拟器独有的全知视角，界面有说明）。
- 真实 GitHub 的按钮位置、权限模型（协作者、团队、组织）和网页布局比这里复杂得多；本游戏只覆盖一个人 + 一个朋友 + 一个私有项目的情形。
