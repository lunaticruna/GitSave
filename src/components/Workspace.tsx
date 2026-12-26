import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGame, ALL_WINDOWS } from '@/store/game';
import { PreviewWindow } from './windows/PreviewWindow';
import { ChatWindow } from './windows/ChatWindow';
import { EditorWindow } from './windows/EditorWindow';
import { ExplorerWindow } from './windows/ExplorerWindow';
import { GitClientWindow } from './windows/GitClientWindow';
import { GitHubWindow } from './windows/GitHubWindow';
import { HistoryWindow } from './windows/HistoryWindow';
import { EncyclopediaWindow } from './windows/EncyclopediaWindow';
import { QuizWindow } from './windows/QuizWindow';
import { CheatSheetWindow } from './windows/CheatSheetWindow';
import { WINDOW_META } from './ui/Window';
import { CHAPTERS, type WindowId } from '@/curriculum';

const RENDER: Record<WindowId, ReactNode> = {
  preview: <PreviewWindow />,
  chat: <ChatWindow />,
  editor: <EditorWindow />,
  explorer: <ExplorerWindow />,
  git: <GitClientWindow />,
  github: <GitHubWindow />,
  history: <HistoryWindow />,
  encyclopedia: <EncyclopediaWindow />,
  quiz: <QuizWindow />,
  cheatsheet: <CheatSheetWindow />,
};

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1100px)');
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return narrow;
}

export function Workspace() {
  const windows = useGame((s) => s.windows);
  const focused = useGame((s) => s.focused);
  const focus = useGame((s) => s.openWindow);
  const narrow = useNarrow();
  const open = ALL_WINDOWS.filter((id) => windows[id]);
  const active = open.includes(focused) ? focused : open[0];
  const chapter = useGame((s) => s.progress.chapter);
  const step = useGame((s) => s.progress.step);
  const sandbox = useGame((s) => s.mode === 'sandbox');
  const desktop = useRef<HTMLDivElement>(null);
  // Focus inside an already visible window must never shift the pointer's target
  // between pointerdown and click. Only navigation from outside reveals a row.
  const pointerFocus = useRef<WindowId | null>(null);
  const tabs = useRef<HTMLDivElement>(null);
  // Keep every open app mounted (including the preview iframe). Pair the task's
  // tools by CSS order only, so changing focus cannot move a button mid-click.
  const requested: WindowId[] = sandbox ? ['git','history'] : CHAPTERS[chapter]?.steps[step]?.open ?? [];
  const ordered = [...new Set([...requested, ...open])].filter(id => windows[id]);
  const layout = ordered.join(',');
  useLayoutEffect(() => {
    const panel = desktop.current?.querySelector<HTMLElement>('[data-pane="' + active + '"]');
    const clickedHere = pointerFocus.current === active;
    pointerFocus.current = null;
    if (panel && desktop.current && !clickedHere) {
      const container = desktop.current;
      const row = panel.offsetTop - parseFloat(getComputedStyle(container).paddingTop);
      container.scrollTop = row;
    }
    tabs.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, layout, narrow, chapter, step]);
  if (!open.length) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center text-ink-2">
        <div>
          <div className="text-2xl">🪟</div>
          所有窗口都关掉了。从底部任务栏打开一个窗口继续。
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {narrow && open.length > 1 && (
        <div ref={tabs} className="flex shrink-0 gap-1 overflow-x-auto whitespace-nowrap px-2 py-1 [&>button]:shrink-0" role="tablist" aria-label="切换窗口">
          {open.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={id === active} className={`chip ${id === active ? 'chip-on' : ''}`} onClick={() => focus(id)}>
              {WINDOW_META[id].icon} {WINDOW_META[id].title}
            </button>
          ))}
        </div>
      )}
      <div ref={desktop} className="desktop-grid" data-single={narrow}
        data-welcome={!narrow && open.length === 2 && windows.preview && windows.chat}>
        {open.map((id) => {
          const index = ordered.indexOf(id);
          const full = !narrow && index % 2 === 0 && index === ordered.length - 1;
          return (
            <div key={id} className="desktop-pane" data-pane={id} hidden={narrow && id !== active}
              onMouseDown={() => {
                if (focused !== id) {
                  pointerFocus.current = id;
                  focus(id);
                }
              }}
              style={{order:index, gridColumn:full ? '1 / -1' : undefined}}>
              {RENDER[id]}
            </div>
          );
        })}
      </div>
    </div>
  );
}
