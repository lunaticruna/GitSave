import { useEffect } from 'react';
import { useGame } from '@/store/game';
import { TopBar } from './components/TopBar';
import { CloudStrip, SpatialBar, Taskbar } from './components/Strips';
import { Workspace } from './components/Workspace';
import { StoryPanel } from './components/StoryPanel';
import { BlackoutSidebar } from './components/sidebar/BlackoutSidebar';
import { Toasts, ConfirmDialog } from './components/ui/Overlays';
import { ChapterMap, ChapterComplete, SettingsModal, PauseModal, ReportModal, ConflictResolver, DiffModal } from './components/modals/Modals';

export default function App() {
  const boot = useGame((s) => s.boot);
  const modal = useGame((s) => s.ui.modal);
  const reduce = useGame((s) => s.settings.reduceMotion);
  useEffect(() => {
    boot();
  }, [boot]);
  return (
    <div className={`flex h-screen flex-col overflow-hidden ${reduce ? 'reduce-motion' : ''}`}>
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <CloudStrip />
          <Workspace />
          <SpatialBar />
          <Taskbar />
          <BlackoutSidebar />
        </div>
        <StoryPanel />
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
  );
}
