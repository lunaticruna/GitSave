import { useEffect, useState, type ReactNode } from 'react';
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
import type { WindowId } from '@/curriculum';

const WEIGHT: Record<WindowId, number> = { preview: 5, chat: 4, editor: 6, explorer: 5, git: 7, github: 8, history: 6, encyclopedia: 8, quiz: 6, cheatsheet: 8 };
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

const SPAN_CLASS: Record<number, string> = { 12: 'sm:col-span-12', 7: 'sm:col-span-7', 5: 'sm:col-span-5', 4: 'sm:col-span-4', 6: 'sm:col-span-6', 8: 'sm:col-span-8', 3: 'sm:col-span-3' };

export function Workspace() {
  const windows = useGame((s) => s.windows);
  const focused = useGame((s) => s.focused);
  const focus = useGame((s) => s.openWindow);
  const narrow = useNarrow();
  const open = ALL_WINDOWS.filter((id) => windows[id]);
  const effective = open.includes(focused) ? open : [focused, ...open.filter((id) => id !== focused)];
  const shown = narrow ? effective.slice(0, 1) : effective;
  const n = shown.length;
  // 列宽只取决于打开了哪些窗口（不随焦点变化），避免“点一下窗口就变布局”吞掉第一次点击
  const ranked = [...shown].sort((a, b) => WEIGHT[b] - WEIGHT[a]);
  const big = ranked[0];
  const spans = n <= 1 ? [12] : n === 2 ? (shown[0] === big ? [7, 5] : [5, 7]) : n === 3 ? shown.map((id) => (id === big ? 6 : 3)) : shown.map(() => 6);
  if (n === 0) {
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
        <div className="flex flex-wrap gap-1 border-b border-paper-2 bg-paper-2/40 px-2 py-1" role="tablist" aria-label="切换窗口">
          {open.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={id === shown[0]} className={`chip ${id === shown[0] ? 'chip-on' : ''}`} onClick={() => focus(id)}>
              {WINDOW_META[id].icon} {WINDOW_META[id].title}
            </button>
          ))}
        </div>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-2 overflow-auto p-2" style={{ gridAutoRows: n > 3 ? 'minmax(300px, 1fr)' : 'minmax(0, 1fr)' }}>
        {shown.map((id, i) => (
          <div key={id} className={`col-span-12 min-h-0 min-w-0 ${narrow ? '' : SPAN_CLASS[spans[i]]}`}>
            {RENDER[id]}
          </div>
        ))}
      </div>
    </div>
  );
}
