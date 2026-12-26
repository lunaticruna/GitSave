import { useEffect, useMemo, useRef } from 'react';
import { Play, Check, X, Minus, AlertTriangle, Database } from 'lucide-react';
import { readTitle } from '@/data/project';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { buildPreviewSrcdoc } from '@/engine/preview';
import { hashFiles } from '@/engine/hash';
import { unsavedBuffers, activeMachine } from '@/engine/predictor';
import { testResultFor, versionFiles } from '@/engine/git';

const ACTION_LABEL: Record<string, string> = { add: '添加任务', complete: '勾选完成', delete: '删除任务', clear: '清除已完成', cancelClear: '取消清除', undoClear: '撤销清除' };

/** The checklist is the first runnable project, not a second navigation control. */
function Checklist() {
  return (
    <svg aria-hidden viewBox="0 0 260 164" className="checklist">
      <ellipse cx="127" cy="148" rx="87" ry="8" fill="#d6dcca"/>
      <circle cx="128" cy="84" r="76" fill="#d7eadb"/>
      <g stroke="#234d46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path fill="#ffc66a" d="M43 44h46l12 14h85q7 0 7 8v72H47q-9 0-9-9V52q0-8 5-8Z"/>
        <g transform="rotate(8 135 85)">
          <rect x="79" y="20" width="108" height="120" rx="8" fill="#fffdf4"/>
          <rect x="105" y="14" width="52" height="14" rx="5" fill="#fff0c2"/>
          {[48,72,96].map(y => <g key={y}>
            <rect x="94" y={y-6} width="13" height="13" rx="3" fill="#f6f9ef" />
            <path d={`M118 ${y}h47`} stroke="#74a599" strokeWidth="4"/>
            {y !== 96 && <path d={`M97 ${y}l5 5 10-14`} stroke="#08776c" strokeWidth="4"/>}
          </g>)}
        </g>
        <path fill="#67bc9d" d="M50 94q2-9 10-9h59l12 11h75q7 0 5 8l-11 32q-2 6-10 6H45q-7 0-6-7Z"/>
        <path stroke="#f5ffe8" strokeWidth="4" d="M61 104h37"/>
        <circle cx="198" cy="116" r="23" fill="#ffcd75"/>
        <path strokeWidth="5" d="m187 116 7 7 15-16"/>
        <path d="M51 18v14m-7-7h14m147 19 10-9m-5 19h14m-22-25 2-10M21 97h9m-5-5v10" />
      </g>
    </svg>
  );
}

export function PreviewWindow() {
  const w = useActiveWorld();
  const runKey = useGame((s) => s.ui.runKey);
  const previewError = useGame((s) => s.ui.previewError);
  const run = useGame((s) => s.run);
  const onMsg = useGame((s) => s.onPreviewMessage);
  const drill = useGame((s) => s.drill);
  const m = activeMachine(w);
  const runHash = m.lastRun?.hash ?? null;
  const currentHash = m.repo ? hashFiles(versionFiles(m.repo)) : '';
  // 旧存档没有运行快照。磁盘已变时要求重新运行，避免拿新代码给旧版本打分。
  const files = m.lastRun?.files ?? (runHash === currentHash ? m.repo?.worktree : undefined);
  const stale = runHash !== null && (runHash !== currentHash ||
    ['index.html', 'style.css', 'app.js'].some(f => files?.[f] !== m.repo?.worktree[f]));
  // 每次运行、切换电脑、演练或回溯都会更新 runKey。文件按运行快照读取，待办变更不能重载 iframe。
  const srcdoc = useMemo(() => (!m.repo || !files || runHash === null ? null : buildPreviewSrcdoc(files, m.todos).srcdoc), [runKey, runHash, m.id]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const required = String(w.flags.requiredActions ?? 'add,complete,delete').split(',');
  const acts = m.lastRun?.actions ?? {};
  const headTest = testResultFor(w.tests, currentHash);
  const unsavedN = unsavedBuffers(m).length;

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || d.__gs !== true) return;
      if (ev.source !== frameRef.current?.contentWindow) return;
      onMsg(d, runKey);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onMsg, runKey]);

  return (
    <Window
      id="preview"
      toolbar={srcdoc && (
        <>
          <button type="button" className="btn btn-primary btn-sm" onClick={run}>
            <Play size={13} /> 运行应用
          </button>
          {stale && (
            <span className="flex items-center gap-1 rounded-md bg-amber-soft px-2 py-0.5 text-[11px] text-amber" title="文件改了，运行中的还是上一次的版本">
              <AlertTriangle size={11} /> 文件已修改，重新运行才能看到
            </span>
          )}
        </>
      )}
    >
      <div className="flex h-full min-h-[320px] flex-col">
        <div className="relative min-h-0 flex-1 bg-[#f3efe6]">
          {srcdoc ? (
            <iframe ref={frameRef} key={runKey} title="待办应用预览" sandbox="allow-scripts allow-forms" srcDoc={srcdoc} className="h-full w-full border-0 bg-white" />
          ) : (
            <div className="preview-start">
              <Checklist />
              <h2>{m.repo ? readTitle(m.repo.worktree) : '这台电脑上还没有项目'}</h2>
              {m.repo ? (
                <button type="button" className="btn btn-primary launch" onClick={run}>
                  <Play size={17} fill="currentColor" /> 运行应用
                </button>
              ) : (
                <p>{w.remote.exists ? '从存档管理器取得项目后，就能运行了。' : '先把原电脑的存档发布到云端。'}</p>
              )}
            </div>
          )}
          {previewError && (
            <div className="absolute inset-x-2 bottom-2 rounded-md bg-rose px-3 py-2 text-[12px] text-white shadow" role="alert">
              ⚠ 应用出错：{previewError}
            </div>
          )}
          {drill && <span className="absolute left-2 top-2 rounded bg-amber px-1.5 py-0.5 text-[10px] font-semibold text-white">演练副本</span>}
        </div>
        <div hidden={!srcdoc} className="shrink-0 border-t border-paper-2 bg-paper-2/40 px-3 py-1.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-ink-2">这次运行的验收：</span>
            {required.map((a) => {
              const st = acts[a];
              return (
                <span key={a} className={`flex items-center gap-1 ${st?.ok ? 'text-olive' : st && !st.ok ? 'text-rose' : 'text-ink-3'}`}>
                  {st?.ok ? <Check size={12} /> : st ? <X size={12} /> : <Minus size={12} />}
                  {ACTION_LABEL[a] ?? a}
                  {st && !st.ok && st.error && <span className="ml-1 max-w-[160px] truncate text-rose" title={st.error}>（{st.error}）</span>}
                </span>
              );
            })}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
            <span>
              这个版本的记录：
              {headTest === 'pass' ? <span className="text-olive">✓ 测试通过</span> : headTest === 'fail' ? <span className="text-rose">✗ 测试失败</span> : <span className="text-ink-3">还没测试</span>}
            </span>
            {unsavedN > 0 && (
              <span className="text-amber">
                <AlertTriangle size={11} className="mr-0.5 inline" />
                有 {unsavedN} 个文件未保存，运行的是磁盘上的版本
              </span>
            )}
            <span className="text-ink-3">
              <Database size={11} className="mr-0.5 inline" />
              待办数据 {m.todos.length} 条，存在浏览器里，不在项目文件里；提交源码不会备份它
            </span>
          </div>
        </div>
      </div>
    </Window>
  );
}
