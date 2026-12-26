// 从当前项目文件生成隔离的预览文档（srcdoc + sandbox，禁止访问宿主存储和外部网络）。

import type { FileMap, Todo } from './types';

const BOOTSTRAP = (todosJson: string) => `(function () {
  var INITIAL = ${todosJson};
  var mem = {};
  if (INITIAL && INITIAL.length) mem['todos'] = JSON.stringify(INITIAL);
  function send(msg) { try { parent.postMessage(Object.assign({ __gs: true }, msg), '*'); } catch (e) {} }
  var store = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); send({ type: 'storage', key: k, value: String(v) }); },
    removeItem: function (k) { delete mem[k]; send({ type: 'storage', key: k, value: null }); }
  };
  window.__todoStore = store;
  try { Object.defineProperty(window, 'localStorage', { value: store, configurable: true, writable: true }); } catch (e) {}
  var lastError = null;
  var finishPending = null;
  function showError(msg) {
    var box = document.getElementById('__gs_error');
    if (!box) {
      box = document.createElement('pre');
      box.id = '__gs_error';
      box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;background:#c94f5d;color:#fff;padding:8px;border-radius:6px;font:12px/1.4 Consolas,monospace;white-space:pre-wrap;z-index:9999';
      (document.body || document.documentElement).appendChild(box);
    }
    box.textContent = '⚠ 应用出错：' + msg;
  }
  window.addEventListener('error', function (e) {
    lastError = (e && e.message) ? e.message : '脚本错误';
    showError(lastError);
    send({ type: 'error', message: lastError });
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var msg = e && e.reason ? String(e.reason) : '未处理的 Promise 错误';
    showError(msg);
    send({ type: 'error', message: msg });
  });
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var btn = t && t.closest ? t.closest('[data-gs-action]') : null;
    if (!btn) return;
    // Each click owns its result. Flush the previous action before the next
    // click can reset its error or change the list again.
    if (finishPending) finishPending();
    var action = btn.getAttribute('data-gs-action');
    var before = mem['todos'];
    lastError = null;
    var finish = function () {
      if (finishPending !== finish) return;
      finishPending = null;
      send({ type: 'action', action: action, ok: !lastError, error: lastError, todos: mem['todos'] || null, changed: before !== mem['todos'] });
    };
    finishPending = finish;
    // The default action of clicking Add submits the form after click dispatch.
    setTimeout(finish, 0);
  }, true);
})();`;

const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`;

export function buildPreviewSrcdoc(files: FileMap, todos: Todo[]): { srcdoc: string; notes: string[] } {
  const notes: string[] = [];
  let html = files['index.html'];
  if (!html) {
    html = '<!DOCTYPE html><html><body><p>缺少 index.html</p></body></html>';
    notes.push('缺少 index.html');
  }
  const css = files['style.css'] ?? '';
  if (!files['style.css']) notes.push('缺少 style.css');
  const js = files['app.js'] ?? '';
  if (!files['app.js']) notes.push('缺少 app.js');
  const bootstrap = `<script>${BOOTSTRAP(JSON.stringify(todos ?? [])).replace(/<\/script/gi, '<\\/script')}</script>`;
  const scriptTag = `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
  const styleTag = `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;
  let linked = false;
  html = html.replace(/<link[^>]*href=["']style\.css["'][^>]*>/i, () => {
    linked = true;
    return styleTag;
  });
  if (!linked) {
    html = html.replace(/<\/head>/i, `${styleTag}</head>`);
    if (!/<\/head>/i.test(html)) html = styleTag + html;
  }
  let scripted = false;
  html = html.replace(/<script[^>]*src=["']app\.js["'][^>]*>\s*<\/script>/i, () => {
    scripted = true;
    return `${bootstrap}\n${scriptTag}`;
  });
  if (!scripted) {
    html = html.replace(/<\/body>/i, `${bootstrap}\n${scriptTag}</body>`);
    if (!/<\/body>/i.test(html)) html += bootstrap + scriptTag;
  }
  html = html.replace(/<head([^>]*)>/i, (_m, attrs) => `<head${attrs}>${CSP}`);
  if (!/<head[^>]*>/i.test(html)) html = html.replace(/<html[^>]*>/i, (m) => `${m}<head>${CSP}</head>`);
  return { srcdoc: html, notes };
}
