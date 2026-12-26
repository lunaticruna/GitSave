import { useEffect, useState } from 'react';
import { Save, Play, X, FileCode, Circle } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { activeMachine, unsavedBuffers } from '@/engine/predictor';
import { fileIcon } from '../utils';

export function EditorWindow() {
  const w = useActiveWorld();
  const openFile = useGame((s) => s.openFile);
  const editBuffer = useGame((s) => s.editBuffer);
  const saveFile = useGame((s) => s.saveFile);
  const closeFile = useGame((s) => s.closeFile);
  const run = useGame((s) => s.run);
  const m = activeMachine(w);
  const files = m.repo?.worktree ?? {};
  const open = m.editor.open;
  const buffer = open ? m.editor.buffers[open] : undefined;
  const disk = open ? files[open] : undefined;
  const dirty = open ? unsavedBuffers(m).includes(open) : false;
  const tabs = Object.keys(m.editor.buffers);
  const otherDirty = (f: string) => unsavedBuffers(m).includes(f);
  const [caret, setCaret] = useState(0);
  const lines = buffer?.split('\n').length ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (open) saveFile(open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saveFile]);

  return (
    <Window
      id="editor"
      toolbar={
        <>
          <button type="button" className="btn btn-sm" onClick={() => saveFile(open ?? undefined)} disabled={!open || !dirty} title="Ctrl+S">
            <Save size={13} /> 保存{dirty ? '' : '（无改动）'}
          </button>
          <button type="button" className="btn btn-sm" onClick={run} title="运行磁盘上的文件">
            <Play size={13} /> 运行
          </button>
        </>
      }
    >
      <div className="flex h-full min-h-[320px] flex-col">
        {tabs.length > 0 && (
          <div className="flex shrink-0 overflow-x-auto border-b border-paper-2 bg-paper-2/40" role="tablist" aria-label="打开的文件">
            {tabs.map((f) => (
              <div key={f} className={`group flex items-center gap-1 border-r border-paper-3 px-2 py-1 text-[12px] ${f === open ? 'bg-white text-ink' : 'text-ink-2'}`}>
                <button type="button" role="tab" aria-selected={f === open} className="flex items-center gap-1" onClick={() => openFile(f)}>
                  <span>{fileIcon(f)}</span>
                  <span className="font-mono">{f}</span>
                  {otherDirty(f) && (
                    <span className="text-amber" title="有未保存的输入">
                      <Circle size={8} fill="currentColor" />
                    </span>
                  )}
                </button>
                <button type="button" className="btn btn-ghost btn-icon h-5 w-5" onClick={() => closeFile(f)} aria-label={`关闭 ${f}`}>
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        {open && buffer !== undefined ? (
          <div className="relative flex min-h-0 flex-1">
            <textarea
              className="mono absolute inset-0 z-10 resize-none bg-transparent px-3 py-2 text-transparent caret-ink selection:bg-accent/30 focus:outline-none"
              style={{ caretColor: '#2b2f36' }}
              value={buffer}
              onChange={(e) => {
                editBuffer(open, e.target.value);
                setCaret(e.target.selectionStart ?? 0);
              }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
              spellCheck={false}
              aria-label={`编辑 ${open}`}
              data-testid="editor-textarea"
            />
            <div className="mono pointer-events-none absolute inset-0 overflow-hidden px-3 py-2 whitespace-pre" aria-hidden>
              {buffer.split('\n').map((l, i) => (
                <div key={i} className="flex">
                  <span className="diff-no">{i + 1}</span>
                  <span className="whitespace-pre">{l || ' '}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center text-ink-3">
            <FileCode size={28} />
            <div>没有打开的文件。从文件管理器点一个文件，或：</div>
            <div className="flex flex-wrap justify-center gap-1">
              {Object.keys(files).map((f) => (
                <button key={f} type="button" className="chip" onClick={() => openFile(f)}>
                  {fileIcon(f)} <span className="font-mono">{f}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex shrink-0 items-center gap-3 border-t border-paper-2 bg-paper-2/40 px-3 py-1 text-[11px] text-ink-2">
          {open ? (
            <>
              <span>
                行 {buffer?.slice(0, caret).split('\n').length ?? 1}，共 {lines} 行
              </span>
              {dirty ? (
                <span className="flex items-center gap-1 text-amber">
                  <Circle size={9} fill="currentColor" /> 未保存的输入：只在编辑器里，还没写进文件
                </span>
              ) : (
                <span className="text-olive">✓ 已保存：文件里就是这版内容</span>
              )}
              <span className="text-ink-3">磁盘文件：{disk === undefined ? '不存在' : '存在'}</span>
            </>
          ) : (
            <span>编辑器里的输入不会自动保存。按 Ctrl+S 或点「保存」写进电脑里的文件。</span>
          )}
        </div>
      </div>
    </Window>
  );
}
