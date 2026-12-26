import { BookOpen, Map, Settings, Target, Printer, Laptop, Monitor } from 'lucide-react';
import { useGame } from '@/store/game';
import { CHAPTERS } from '@/curriculum';
import { UI_MODES } from '@/data/labels';
import { useActiveWorld } from './utils';

export function TopBar() {
  const progress = useGame((s) => s.progress);
  const mode = useGame((s) => s.mode);
  const setUiMode = useGame((s) => s.setUiMode);
  const openModal = useGame((s) => s.openModal);
  const openWindow = useGame((s) => s.openWindow);
  const uiMode = useGame((s) => s.settings.uiMode);
  const ch = CHAPTERS[progress.chapter];
  const world = useActiveWorld();
  const switchMachine = useGame((s) => s.switchMachine);
  const hasOther = !!world.machines.other;
  const stepLabel = ch ? (ch.freeFlow ? `${progress.checkpoints.length}/${ch.steps.length} 项验收` : `步骤 ${progress.step + 1}/${ch.steps.length}`) : '';
  return (
    <header className="no-print flex h-12 shrink-0 items-center gap-2 border-b border-paper-3 bg-white/70 px-3 backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold tracking-tight text-accent-dark">GitSave</span>
        <span className="hidden text-[12px] text-ink-3 md:inline">第一次和 AI 一起开发</span>
      </div>
      {ch && mode === 'story' && (
        <div className="ml-2 hidden items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-[12px] lg:flex">
          <span className="font-semibold text-ink">{progress.chapter === 0 ? '序章' : progress.chapter >= 14 ? '毕业挑战' : `第 ${String(progress.chapter).padStart(2, '0')} 章`} · {ch.title}</span>
          <span className="text-ink-3">{stepLabel}</span>
          <span className="text-ink-3">· 约 {ch.minutes} 分钟</span>
        </div>
      )}
      {mode === 'sandbox' && <span className="ml-2 rounded-full bg-sky-soft px-3 py-1 text-[12px] font-semibold text-sky">自由沙盒</span>}
      <nav className="ml-2 flex items-center gap-1" aria-label="菜单">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openModal('map')} title="章节地图 / 沙盒 / 事故挑战">
          <Map size={14} /> <span className="hidden sm:inline">章节地图</span>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openWindow('encyclopedia')} title="图鉴">
          <BookOpen size={14} /> <span className="hidden sm:inline">图鉴</span>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openWindow('quiz')} title="随机辨析练习">
          <Target size={14} /> <span className="hidden sm:inline">练习</span>
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openWindow('cheatsheet')} title="可打印速查表">
          <Printer size={14} /> <span className="hidden sm:inline">速查表</span>
        </button>
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {hasOther && (
          <div className="hidden items-center gap-1 rounded-md border border-paper-3 bg-white p-0.5 text-[12px] md:flex" role="group" aria-label="当前电脑">
            <button type="button" className={`flex items-center gap-1 rounded px-2 py-0.5 ${world.at === 'home' ? 'bg-accent text-white' : 'text-ink-2 hover:bg-paper-2'}`} onClick={() => switchMachine('home')}>
              <Laptop size={12} /> {world.machines.home.label}
            </button>
            <button type="button" className={`flex items-center gap-1 rounded px-2 py-0.5 ${world.at === 'other' ? 'bg-accent text-white' : 'text-ink-2 hover:bg-paper-2'}`} onClick={() => switchMachine('other')}>
              <Monitor size={12} /> {world.machines.other?.label ?? '新电脑'}
            </button>
          </div>
        )}
        <div className="flex items-center rounded-md border border-paper-3 bg-white p-0.5" role="group" aria-label="语言模式">
          {UI_MODES.map((m) => (
            <button key={m.id} type="button" title={m.desc} className={`rounded px-2 py-0.5 text-[12px] ${uiMode === m.id ? 'bg-accent text-white' : 'text-ink-2 hover:bg-paper-2'}`} onClick={() => setUiMode(m.id)} aria-pressed={uiMode === m.id}>
              {m.name}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-icon" onClick={() => openModal('settings')} aria-label="设置" title="设置">
          <Settings size={15} />
        </button>
      </div>
    </header>
  );
}
