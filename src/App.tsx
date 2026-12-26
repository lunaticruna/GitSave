import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { useGame } from '@/store/game';
import { TopBar } from './components/TopBar';
import { CloudStrip, SpatialBar, Taskbar } from './components/Strips';
import { Workspace } from './components/Workspace';
import { StoryPanel } from './components/StoryPanel';
import { BlackoutSidebar } from './components/sidebar/BlackoutSidebar';
import { Toasts, ConfirmDialog } from './components/ui/Overlays';
import { ChapterMap, ChapterComplete, SettingsModal, PauseModal, ReportModal, ConflictResolver, DiffModal } from './components/modals/Modals';

export default function App() {
  const [tasksOpen, setTasksOpen] = useState(() => !window.matchMedia('(max-width: 760px)').matches);
  const boot = useGame((s) => s.boot);
  const modal = useGame((s) => s.ui.modal);
  const reduce = useGame((s) => s.settings.reduceMotion);
  useEffect(() => {
    boot();
  }, [boot]);
  return (
    <MotionConfig reducedMotion={reduce ? 'always' : 'user'}>
    <div className={`flex h-dvh flex-col overflow-hidden ${reduce ? 'reduce-motion' : ''}`}>
      <TopBar tasksOpen={tasksOpen} onToggle={() => setTasksOpen(v => !v)} />
      <div className="relative flex min-h-0 flex-1">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <CloudStrip />
          <Workspace />
          <SpatialBar />
          <Taskbar />
          <BlackoutSidebar />
        </div>
        {tasksOpen && <button aria-label="返回工作台" className="absolute inset-0 z-20 hidden bg-ink/20 max-[760px]:block" onClick={() => setTasksOpen(false)} />}
        <div id="tasks" className="task-dock" hidden={!tasksOpen}>
          <StoryPanel />
        </div>
      </div>
      <Toasts />
      <ConfirmDialog />
      {modal === 'map' && <ChapterMap />}
      {modal === 'complete' && <ChapterComplete />}
      {modal === 'settings' && <SettingsModal />}
      {modal === 'pause' && <PauseModal />}
      {modal === 'report' && <ReportModal />}
      <ConflictResolver />
      <DiffModal />
    </div>
    </MotionConfig>
  );
}
