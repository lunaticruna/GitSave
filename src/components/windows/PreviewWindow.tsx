import { useEffect, useMemo, useRef } from 'react';
import { Play, Check, X, Minus, AlertTriangle, Database } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { buildPreviewSrcdoc } from '@/engine/preview';
import { hashFiles } from '@/engine/hash';
import { unsavedBuffers, activeMachine } from '@/engine/predictor';
import { testResultFor, versionFiles } from '@/engine/git';

const ACTION_LABEL: Record<string, string> = { add: '添加任务', complete: '勾选完成', delete: '删除任务', clear: '清除已完成', cancelClear: '取消清除', undoClear: '撤销清除' };

export function PreviewWindow() {
  const w = useActiveWorld();
  const runKey = useGame((s) => s.ui.runKey);
  const previewError = useGame((s) => s.ui.previewError);
  const run = useGame((s) => s.run);
  const onMsg = useGame((s) => s.onPreviewMessage);
  const drill = useGame((s) => s.drill);
  const m = activeMachine(w);
  const files = m.repo?.worktree ?? {};
  const runHash = m.lastRun?.hash ?? null;
  const currentHash = m.repo ? hashFiles(versionFiles(m.repo)) : '';
  const stale = runHash !== null && runHash !== currentHash;
  const neverRun = runHash === null;
  const srcdoc = useMemo(() => (runHash === null ? null : buildPreviewSrcdoc(files, m.todos).srcdoc), [runKey]); // eslint-disable-line react-hooks/exhaustive-deps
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
      onMsg(d);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onMsg]);

  return (
    <Window
      id="preview"
      toolbar={
        <>
          <button type="button" className="btn btn-primary btn-sm" onClick={run}>
            <Play size={13} /> 运行应用
          </button>
          {stale && (
            <span className="flex items-center gap-1 rounded-md bg-amber-soft px-2 py-0.5 text-[11px] text-amber" title="文件改了，运行中的还是上一次的版本">
              <AlertTriangle size={11} /> 文件已修改，重新运行才能看到
            </span>
          )}
          {neverRun && <span className="text-[11px] text-ink-3">点「运行应用」启动</span>}
        </>
      }
    >
      <div className="flex h-full min-h-[320px] flex-col">
        <div className="relative min-h-0 flex-1 bg-[#f3efe6]">
          {srcdoc ? (
            <iframe ref={frameRef} key={runKey} title="待办应用预览" sandbox="allow-scripts allow-forms" srcDoc={srcdoc} className="h-full w-full border-0 bg-white" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-ink-3">
              <span className="text-3xl">▶</span>
              <span>应用还没有运行。点上方「运行应用」。</span>
            </div>
          )}
          {previewError && (
            <div className="absolute inset-x-2 bottom-2 rounded-md bg-rose px-3 py-2 text-[12px] text-white shadow" role="alert">
              ⚠ 应用出错：{previewError}
            </div>
          )}
          {drill && <span className="absolute left-2 top-2 rounded bg-amber px-1.5 py-0.5 text-[10px] font-semibold text-white">演练副本</span>}
        </div>
        <div className="shrink-0 border-t border-paper-2 bg-paper-2/40 px-3 py-1.5 text-[11.5px]">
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
