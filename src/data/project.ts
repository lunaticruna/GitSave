// 模拟项目「待办清单」的源码文件。AI 助手在剧情里“写”的文件都来自这里的变体构建器，
// 这样每次改动产生的 Diff 都只有真正变化的行。

import type { FileMap } from '@/engine/types';

export interface ProjectVariant {
  title?: string;
  dark?: boolean;
  filter?: 'none' | 'ok' | 'bug';
  /** 第 3 章起点已预留筛选控件，由后续脚本启用。 */
  filterSlot?: boolean;
  /** 第 5 章待修复：添加任务后输入框仍有原文。 */
  keepInput?: boolean;
  /** index.html 把输入框 id 改掉，而 app.js 没跟上 → 添加按钮报错 */
  brokenAdd?: boolean;
  /** 第 1 章的故意故障只在点击「完成」时触发，不能中断应用初始化 */
  brokenComplete?: boolean;
  /** 删除时把要保留的项过滤掉了 */
  deleteBug?: boolean;
  /** 把删除按钮改成红色（AI “改样式”） */
  redDelete?: boolean;
  /** 删除时调用不存在的函数 → 点删除报错（AI 改坏了） */
  breakDelete?: boolean;
  clearDone?: 'none' | 'v1' | 'undo';
  envComment?: boolean;
  /** 深色按钮的小修饰（实验路线“收尾”） */
  polish?: boolean;
  polish2?: boolean;
}

/** 从现有文件推断当前带有哪些功能，供 AI 补丁在原有基础上修改 */
export function detectVariant(files: FileMap): ProjectVariant {
  const html = files['index.html'] ?? '';
  const js = files['app.js'] ?? '';
  const css = files['style.css'] ?? '';
  return {
    title: readTitle(files),
    dark: html.includes('theme-btn'),
    filter: js.includes('currentFilter') ? (js.includes('不重新渲染整个列表') ? 'bug' : 'ok') : 'none',
    deleteBug: /t\.id === id\);/.test(js),
    redDelete: css.includes('.delete-btn { background: #c94f5d;'),
    breakDelete: js.includes('removeTodo(todos, id)'),
    polish: css.includes('.theme-btn:hover'),
    polish2: css.includes('.theme-btn { font-size: 13px; }'),
    clearDone: html.includes('confirm-bar') ? 'undo' : html.includes('clear-done-btn') ? 'v1' : 'none',
    envComment: js.includes('TODO: 从 .env'),
    brokenAdd: html.includes('id="task-input"'),
    brokenComplete: js.includes('todoList.map(') || js.includes('todoList.addEventListener('),
  };
}

export const DEFAULT_TITLE = '待办清单';

export function readTitle(files: FileMap): string {
  const m = (files['index.html'] ?? '').match(/<h1 id="app-title">([^<]*)<\/h1>/);
  return m ? m[1] : DEFAULT_TITLE;
}

export const README = (title: string) => `# ${title}

一个极简的待办应用：添加、完成、删除任务。

## 文件
- index.html  页面结构
- style.css   样式
- app.js      逻辑

## 运行
直接用浏览器打开 index.html。
`;

export const GITIGNORE_BASE = `node_modules/
.DS_Store
`;

function indexHtml(v: ProjectVariant): string {
  const title = v.title ?? DEFAULT_TITLE;
  const heading = v.dark
    ? `    <div class="topbar">\n      <h1 id="app-title">${title}</h1>\n      <button type="button" id="theme-btn" class="theme-btn" data-gs-action="theme">🌙 深色模式</button>\n    </div>`
    : `    <h1 id="app-title">${title}</h1>`;
  const filters = v.filterSlot || (v.filter && v.filter !== 'none') ? `    <div class="filters" hidden>\n      <button type="button" data-filter="all" class="active">全部</button>\n      <button type="button" data-filter="open">未完成</button>\n    </div>\n` : '';
  const clear = v.clearDone && v.clearDone !== 'none' ? `    <button type="button" id="clear-done-btn" class="clear-btn" data-gs-action="clearRequest">🧹 清除已完成</button>\n    <div id="confirm-bar" class="confirm-bar" hidden></div>\n` : '';
  const inputId = v.brokenAdd ? 'task-input' : 'todo-input';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="app">
${heading}
    <form id="todo-form" class="todo-form">
      <input id="${inputId}" type="text" placeholder="今天要做什么？" autocomplete="off">
      <button type="submit" id="add-btn" data-gs-action="add">添加</button>
    </form>
${filters}${clear}    <ul id="todo-list" class="todo-list"></ul>
    <p id="empty-hint" class="empty-hint">还没有任务，添加一条试试。</p>
  </main>
  <script src="app.js"></script>
</body>
</html>
`;
}

function styleCss(v: ProjectVariant): string {
  let css = `:root {
  --bg: #fffaf0;
  --fg: #2b2f36;
  --muted: #6b7280;
  --accent: #0f8b8d;
  --card: #ffffff;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
  background: var(--bg);
  color: var(--fg);
  transition: background .2s;
}
.app {
  max-width: 420px;
  overflow-wrap: anywhere;
  margin: 32px auto;
  padding: 24px;
  background: var(--card);
  border-radius: 12px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, .08);
}
h1 { font-size: 24px; margin: 0 0 16px; }
.todo-form { display: flex; gap: 8px; }
#todo-input, #task-input {
  flex: 1;
  min-width: 0;
  padding: 10px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font-size: 14px;
  background: var(--bg);
  color: var(--fg);
}
#add-btn {
  flex-shrink: 0;
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}
.todo-list { list-style: none; padding: 0; margin: 16px 0 0; }
.todo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid rgba(0, 0, 0, .06);
}
.todo-item.done .todo-text { text-decoration: line-through; color: var(--muted); }
.todo-actions button {
  margin-left: 6px;
  border: 1px solid #d1d5db;
  background: transparent;
  color: var(--fg);
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
}
.empty-hint { color: var(--muted); font-size: 14px; }
`;
  if (v.dark) {
    css += `body.dark {
  --bg: #1f2933;
  --fg: #e6edf3;
  --muted: #9aa5b1;
  --accent: #38b2ac;
  --card: #2a3440;
}
.topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.topbar h1 { margin: 0; }
.theme-btn {
  border: 1px solid #d1d5db;
  background: transparent;
  color: var(--fg);
  border-radius: 8px;
  padding: 6px 10px;
  cursor: pointer;
}
`;
  }
  if (v.polish) {
    css += `.theme-btn:hover { opacity: .8; }
`;
  }
  if (v.polish2) {
    css += `.theme-btn { font-size: 13px; }
`;
  }
  if (v.filter && v.filter !== 'none') {
    css += `.filters { display: flex; gap: 8px; margin-top: 16px; }
.filters button {
  border: 1px solid #d1d5db;
  background: transparent;
  color: var(--fg);
  border-radius: 999px;
  padding: 4px 12px;
  cursor: pointer;
}
.filters button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
`;
  }
  if (v.redDelete) {
    css += `.delete-btn { background: #c94f5d; color: #fff; }
`;
  }
  if (v.clearDone && v.clearDone !== 'none') {
    css += `.clear-btn {
  margin-top: 16px;
  border: 1px dashed #d1d5db;
  background: transparent;
  color: var(--fg);
  border-radius: 8px;
  padding: 6px 10px;
  cursor: pointer;
}
.confirm-bar {
  margin-top: 12px;
  padding: 10px;
  border-radius: 8px;
  background: rgba(15, 139, 141, .12);
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.confirm-bar[hidden] { display: none; }
.confirm-bar button {
  border: 1px solid #d1d5db;
  background: var(--card);
  color: var(--fg);
  border-radius: 6px;
  padding: 4px 10px;
  cursor: pointer;
}
`;
  }
  return css;
}

function appJs(v: ProjectVariant): string {
  const extraElements = v.dark ? `const themeBtn = document.getElementById('theme-btn');\n` : '';
  const load = v.filter && v.filter !== 'none' ? `const todos = currentFilter === 'open' ? loadTodos().filter((t) => !t.done) : loadTodos();` : `const todos = loadTodos();`;
  const completeSource = v.brokenComplete ? 'todoList' : 'todos';
  let listHandler: string;
  if (v.filter === 'bug') {
    listHandler = `list.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  let todos = loadTodos();
  if (btn.dataset.gsAction === 'complete') {
    todos = ${completeSource}.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    saveTodos(todos);
    // 只更新这一行的样式，不重新渲染整个列表
    const li = btn.closest('li');
    li.classList.toggle('done');
    btn.textContent = btn.textContent === '完成' ? '撤销' : '完成';
    return;
  } else if (btn.dataset.gsAction === 'delete') {
    todos = todos.filter((t) => t.id !== id);
  }
  saveTodos(todos);
  renderTodos();
});`;
  } else {
    const del = v.breakDelete ? 'todos = removeTodo(todos, id);' : v.deleteBug ? 'todos = todos.filter((t) => t.id === id);' : 'todos = todos.filter((t) => t.id !== id);';
    listHandler = `list.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  let todos = loadTodos();
  if (btn.dataset.gsAction === 'complete') {
    todos = ${completeSource}.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
  } else if (btn.dataset.gsAction === 'delete') {
    ${del}
  }
  saveTodos(todos);
  renderTodos();
});`;
  }
  let extra = '';
  if (v.filter && v.filter !== 'none') {
    extra += `let currentFilter = 'all';
const filters = document.querySelector('.filters');
filters.hidden = false;
filters.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  currentFilter = b.dataset.filter;
  for (const btn of filters.querySelectorAll('button')) btn.classList.toggle('active', btn === b);
  renderTodos();
});
`;
  }
  if (v.dark) {
    extra += `themeBtn.addEventListener('click', () => {
  document.body.classList.toggle('dark');
  themeBtn.textContent = document.body.classList.contains('dark') ? '☀ 浅色模式' : '🌙 深色模式';
});
`;
  }
  if (v.clearDone === 'v1') {
    extra += `const clearBtn = document.getElementById('clear-done-btn');
clearBtn.addEventListener('click', () => {
  const todos = loadTodos();
  saveTodos(todos.filter((t) => !t.done));
  renderTodos();
});
`;
  } else if (v.clearDone === 'undo') {
    extra += `const clearBtn = document.getElementById('clear-done-btn');
const confirmBar = document.getElementById('confirm-bar');
let pendingClear = [];
clearBtn.addEventListener('click', () => {
  const todos = loadTodos();
  pendingClear = todos.filter((t) => t.done);
  confirmBar.innerHTML = '';
  confirmBar.hidden = false;
  const msg = document.createElement('span');
  if (!pendingClear.length) {
    msg.textContent = '没有已完成的任务';
    confirmBar.append(msg);
    return;
  }
  msg.textContent = \`要清除 \${pendingClear.length} 条已完成任务吗？\`;
  const yes = document.createElement('button');
  yes.id = 'confirm-yes';
  yes.textContent = '确认清除';
  yes.dataset.gsAction = 'clear';
  const no = document.createElement('button');
  no.id = 'confirm-no';
  no.textContent = '取消';
  no.dataset.gsAction = 'cancelClear';
  confirmBar.append(msg, yes, no);
});
confirmBar.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'confirm-yes') {
    const todos = loadTodos();
    saveTodos(todos.filter((t) => !t.done));
    renderTodos();
    confirmBar.innerHTML = '';
    const msg = document.createElement('span');
    msg.textContent = \`已清除 \${pendingClear.length} 条\`;
    const undo = document.createElement('button');
    undo.id = 'undo-btn';
    undo.textContent = '撤销';
    undo.dataset.gsAction = 'undoClear';
    confirmBar.append(msg, undo);
  } else if (b.id === 'confirm-no') {
    confirmBar.hidden = true;
  } else if (b.id === 'undo-btn') {
    const todos = loadTodos();
    saveTodos([...todos, ...pendingClear].sort((a, b) => a.id - b.id));
    pendingClear = [];
    confirmBar.hidden = true;
    renderTodos();
  }
});
`;
  }
  const envComment = v.envComment ? `// TODO: 从 .env 读取 API_KEY（示例配置，请勿提交真实密钥）\n` : '';
  return `// ${v.title ?? DEFAULT_TITLE} · 由 AI 助手生成
${envComment}const STORAGE_KEY = 'todos';
const storage = window.__todoStore || window.localStorage;

const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const list = document.getElementById('todo-list');
const emptyHint = document.getElementById('empty-hint');
${extraElements}
function loadTodos() {
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY)) || [];
  } catch (e) {
    return [];
  }
}

function saveTodos(todos) {
  storage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

function renderTodos() {
  ${load}
  list.innerHTML = '';
  emptyHint.style.display = todos.length ? 'none' : 'block';
  for (const t of todos) {
    const li = document.createElement('li');
    li.className = 'todo-item' + (t.done ? ' done' : '');
    li.dataset.id = t.id;
    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = t.text;
    const actions = document.createElement('span');
    actions.className = 'todo-actions';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'done-btn';
    doneBtn.textContent = t.done ? '撤销' : '完成';
    doneBtn.dataset.gsAction = 'complete';
    doneBtn.dataset.id = t.id;
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = '删除';
    delBtn.dataset.gsAction = 'delete';
    delBtn.dataset.id = t.id;
    actions.append(doneBtn, delBtn);
    li.append(text, actions);
    list.appendChild(li);
  }
}

function addTodo(text) {
  const todos = loadTodos();
  todos.push({ id: Date.now(), text, done: false });
  saveTodos(todos);
  renderTodos();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addTodo(text);${v.keepInput ? '' : `\n  input.value = '';`}
});

${listHandler}

${extra}
renderTodos();
`;
}

export function buildProject(v: ProjectVariant = {}): FileMap {
  const title = v.title ?? DEFAULT_TITLE;
  return {
    'index.html': indexHtml(v),
    'style.css': styleCss(v),
    'app.js': appJs(v),
    'README.md': README(title),
    '.gitignore': GITIGNORE_BASE,
  };
}

/** AI 改坏 app.js：用于事故演练 */
export function breakAppJs(appJsText: string): string {
  if (appJsText.includes("document.getElementById('todo-list')")) {
    return appJsText.replace("document.getElementById('todo-list')", 'null');
  }
  return `throw new Error('AI 改坏了 app.js');\n${appJsText}`;
}

export const DEMO_ENV = `# 示例配置（虚构值，不是真实密钥）
API_KEY=DEMO_ONLY_NOT_A_KEY
BASE_URL=https://example.invalid
`;
