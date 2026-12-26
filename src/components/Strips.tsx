import { Cloud, Zap, Pin, PinOff, Users, Lock, Eye, GitBranch, History, CircleDot, Laptop, FolderOpen } from 'lucide-react';
import { useGame } from '@/store/game';
import { useActiveWorld, usePrediction } from './utils';
import { changes, headCommit, syncState } from '@/engine/git';
import { unsavedBuffers } from '@/engine/predictor';
import { motion, useReducedMotion } from 'motion/react';
import { WINDOW_META } from './ui/Window';
import type { WindowId } from '@/curriculum';
import type { Zone } from '@/store/game';

export function zoneOn(flash: { zones: Zone[]; key: number } | null, zone: Zone) {
  return flash && flash.zones.includes(zone) ? 'zone-flash' : '';
}

/** 顶部云端条 + 常驻的停电按钮 */
export function CloudStrip() {
  const w = useActiveWorld();
  const p = usePrediction();
  const flash = useGame((s) => s.ui.flash);
  const sidebar = useGame((s) => s.sidebar);
  const toggleSidebar = useGame((s) => s.toggleSidebar);
  const openWindow = useGame((s) => s.openWindow);
  const unlocked = useGame((s) => s.unlockedWindows);
  const remote = w.remote;
  const drill = useGame((s) => s.drill);
  const branches = Object.entries(remote.branches);
  const friendRepo = w.friend.repo;
  const toneClass = p.tone === 'ok' ? 'border-olive/50 bg-olive-soft' : p.tone === 'warn' ? 'border-amber/60 bg-amber-soft' : 'border-sky/50 bg-sky-soft';
  const repoLabel = remote.exists ? `${remote.owner}/${remote.name}` : '未发布';
  const headlineTone = p.tone === 'ok' ? 'text-olive' : p.tone === 'warn' ? 'text-amber' : 'text-sky';
  return (
    <div className="no-print relative flex h-14 shrink-0 items-center gap-3 border-b border-paper-3 bg-gradient-to-b from-sky-soft/70 to-paper px-3">
      {/* 停电按钮：常驻 */}
      <button type="button" onClick={() => toggleSidebar()} className={`flex h-9 max-w-[520px] items-center gap-2 rounded-full border px-3 text-[12.5px] shadow-sm transition-colors hover:brightness-95 ${toneClass} ${sidebar.open ? 'ring-2 ring-accent/40' : ''}`} aria-expanded={sidebar.open} aria-controls="blackout-sidebar">
        <Zap size={14} className={headlineTone} />
        <span className="font-semibold text-ink">如果现在停电了？</span>
        <span className="truncate text-ink-2">{p.headline}</span>
      </button>
      <div className={`ml-auto flex items-center gap-2 rounded-lg border border-paper-3/0 bg-transparent px-2 py-1 ${zoneOn(flash, 'cloud')}`} data-zone="cloud">
        <Cloud size={16} className="text-sky" />
        <span className="text-[12px] font-semibold text-ink-2">GitHub 云端</span>
        <button type="button" className="chip" onClick={() => (unlocked.includes('github') ? openWindow('github') : toggleSidebar(true, 'friend'))} title={unlocked.includes('github') ? '打开 GitHub 网页' : '还没解锁 GitHub 网页：看停电侧栏里“朋友能看到吗”'}>
          {repoLabel}
        </button>
        {remote.exists ? (
          <>
            <span className="flex items-center gap-1 text-[11px] text-ink-3" title={remote.visibility === 'private' ? '私有项目' : '公开项目'}>
              {remote.visibility === 'private' ? <Lock size={12} /> : <Eye size={12} />} {remote.visibility === 'private' ? '私有' : '公开'}
            </span>
            {branches.length === 0 ? (
              <span className="text-[11px] text-ink-3">空项目</span>
            ) : (
              branches.slice(0, 3).map(([b, id]) => (
                <span key={b} className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] ${b === remote.defaultBranch ? 'border-accent/40 bg-white' : 'border-paper-3 bg-white/60'}`}>
                  <GitBranch size={11} /> {b} <span className="text-ink-3">#{remote.commits[id]?.seq ?? '?'}</span>
                </span>
              ))
            )}
            {branches.length > 3 && <span className="text-[11px] text-ink-3">+{branches.length - 3}</span>}
          </>
        ) : (
          <span className="text-[11px] text-amber">云端还没有项目</span>
        )}
        <span className={`flex items-center gap-1 rounded-md border border-paper-3 bg-white/70 px-1.5 py-0.5 text-[11px] ${zoneOn(flash, 'friend')}`} data-zone="friend" title="朋友电脑上的项目（他最后一次 Pull 时的状态）">
          <Users size={12} className="text-amber" />
          朋友的电脑：
          {friendRepo ? (
            <>
              {Object.entries(friendRepo.branches).slice(0, 2).map(([b, id]) => (
                <span key={b}>
                  {b} #{friendRepo.commits[id]?.seq}
                </span>
              ))}
            </>
          ) : (
            <span className="text-ink-3">还没有项目</span>
          )}
          {!remote.friendAccess && remote.visibility === 'private' && <span className="text-rose">无权限</span>}
        </span>
      </div>
      {drill && <span className="rounded-full bg-amber px-2 py-0.5 text-[11px] font-semibold text-white">演练中 · 隔离副本</span>}
    </div>
  );
}

/** 电脑内部固定空间关系：工作台 → 准备区 → 本地历史（↑ 云端） */
export function SpatialBar() {
  const w = useActiveWorld();
  const m = w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
  const repo = m.repo;
  const flash = useGame((s) => s.ui.flash);
  const openWindow = useGame((s) => s.openWindow);
  const unlocked = useGame((s) => s.unlockedWindows);
  const reduce = useReducedMotion();
  const cs = repo ? changes(repo) : null;
  const unsavedN = unsavedBuffers(m).length;
  const head = repo ? headCommit(repo) : null;
  const sync = repo ? syncState(repo) : null;
  const trackingId = repo ? repo.tracking[`origin/${repo.HEAD}`] : null;
  const trackingCommit = trackingId ? repo?.commits[trackingId] : null;
  const Box = ({ zone, icon, title, children, onClick, hint }: { zone: Zone; icon: React.ReactNode; title: string; children: React.ReactNode; onClick?: () => void; hint?: string }) => (
    <button type="button" onClick={onClick} title={hint} className={`flex min-w-[150px] flex-1 items-center gap-2 rounded-lg border border-paper-3 bg-white px-2 py-1.5 text-left text-[11.5px] transition-colors hover:border-accent/50 ${zoneOn(flash, zone)}`} data-zone={zone}>
      <span className="text-[14px]">{icon}</span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap font-semibold text-ink">{title}</span>
        <span className="block truncate whitespace-nowrap text-ink-2">{children}</span>
      </span>
    </button>
  );
  const Arrow = () => <span className="shrink-0 text-ink-3">→</span>;
  const Up = () => <span className="shrink-0 text-sky" title="Push 向上 / Pull、Fetch 向下">⇅</span>;
  return (
    <div className="no-print flex h-[72px] shrink-0 items-center gap-2 overflow-x-auto border-t border-paper-3 bg-paper-2/60 px-3">
      <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold text-ink">
        <Laptop size={14} /> {m.label}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <Box zone="worktree" icon="🛠️" title="工作台" onClick={() => openWindow(unlocked.includes('editor') ? 'editor' : 'preview')} hint="编辑器 + 电脑里的文件。保存只改这里，不进入历史">
          {m.repo ? `${Object.keys(m.repo.worktree).length} 个文件 · ${cs ? cs.unstaged.length : 0} 处未存档修改${unsavedN ? ` · ${unsavedN} 个未保存 ●` : ''}` : '还没有项目'}
        </Box>
        <Arrow />
        <Box zone="stage" icon="📦" title="准备区" onClick={() => unlocked.includes('git') && openWindow('git')} hint={unlocked.includes('git') ? '勾选的文件放在这里，下一次存档会收进它们' : '还没解锁：它用来挑选要放进下一个存档的内容'}>
          {cs ? `${cs.staged.length} 份内容` : '—'}
        </Box>
        <Arrow />
        <Box zone="history" icon="📚" title="本地历史" onClick={() => unlocked.includes('history') && openWindow('history')} hint={unlocked.includes('history') ? '所有存档（Commit）都在这台电脑里' : '还没解锁：存档记录'}>
          {head ? `${repo?.HEAD} · #${head.seq}${sync && sync.ahead ? ` · ↑${sync.ahead} 未上传` : ''}${sync && sync.behind ? ` · ↓${sync.behind} 待取回` : ''}` : '还没有存档'}
        </Box>
        <Up />
        <button type="button" onClick={() => (unlocked.includes('git') ? openWindow('git') : openWindow('preview'))} className={`flex min-w-[150px] flex-1 items-center gap-2 rounded-lg border border-dashed border-paper-3 bg-white/60 px-2 py-1.5 text-left text-[11.5px] hover:border-accent/50 ${zoneOn(flash, 'tracking')}`} data-zone="tracking" title="上次检查（Fetch/Pull/Push）时云端路线的位置。工作台不受它影响">
          <span className="text-[14px]">
            <History size={14} />
          </span>
          <span className="min-w-0">
            <span className="block whitespace-nowrap font-semibold text-ink">上次查到的云端</span>
            <span className="block truncate whitespace-nowrap text-ink-2">{trackingCommit ? `origin/${repo?.HEAD} · #${trackingCommit.seq}` : w.remote.exists ? '还没检查过：点 Fetch origin' : '云端还没有项目'}</span>
          </span>
        </button>
        <Up />
        <button type="button" onClick={() => (unlocked.includes('github') ? openWindow('github') : openWindow('preview'))} className={`flex min-w-[150px] flex-1 items-center gap-2 rounded-lg border border-dashed border-sky/40 bg-sky-soft/50 px-2 py-1.5 text-left text-[11.5px] hover:border-sky ${zoneOn(flash, 'cloud')}`} data-zone="cloud-bottom">
          <span className="text-[14px]">
            <Cloud size={14} className="text-sky" />
          </span>
          <span className="min-w-0">
            <span className="block whitespace-nowrap font-semibold text-ink">GitHub 云端</span>
            <span className="block truncate whitespace-nowrap text-ink-2">Push 向上 · Pull / Fetch 向下</span>
          </span>
        </button>
      </div>
      {flash?.unchanged && (
        <motion.span key={flash.key} initial={reduce ? false : { opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} className="hidden max-w-[220px] shrink-0 rounded-md border border-paper-3 bg-white px-2 py-1 text-[11px] text-ink-2 xl:block">
          <CircleDot size={11} className="mr-1 inline text-ink-3" />
          没变：{flash.unchanged.text}
        </motion.span>
      )}
    </div>
  );
}

/** 任务栏：窗口按钮 */
export function Taskbar() {
  const windows = useGame((s) => s.windows);
  const focused = useGame((s) => s.focused);
  const toggle = useGame((s) => s.toggleWindow);
  const unlocked = useGame((s) => s.unlockedWindows);
  const mode = useGame((s) => s.mode);
  const sidebar = useGame((s) => s.sidebar);
  const toggleSidebar = useGame((s) => s.toggleSidebar);
  const pinned = useGame((s) => s.settings.sidebarPinned);
  const togglePinned = useGame((s) => s.toggleSidebarPinned);
  const order: WindowId[] = ['preview', 'chat', 'editor', 'explorer', 'git', 'history', 'github', 'encyclopedia', 'quiz', 'cheatsheet'];
  return (
    <footer className="no-print flex h-11 shrink-0 items-center gap-1 overflow-hidden border-t border-paper-3 bg-white/80 px-2" role="toolbar" aria-label="窗口">
      <button type="button" className={`btn btn-sm whitespace-nowrap ${sidebar.open ? 'btn-primary' : ''}`} onClick={() => toggleSidebar()} title="如果现在停电了？">
        ⚡ 停电预测
      </button>
      {sidebar.open && (
        <button type="button" className="btn btn-ghost btn-icon" onClick={togglePinned} title={pinned ? '取消固定（点击其它地方会收起）' : '固定侧栏，保持观察'} aria-pressed={pinned}>
          {pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </button>
      )}
      <span className="mx-1 h-5 w-px shrink-0 bg-paper-3" />
      {order.map((id) => {
        const meta = WINDOW_META[id];
        const isUnlocked = unlocked.includes(id) || mode === 'sandbox' || id === 'cheatsheet';
        const open = windows[id];
        return (
          <button key={id} type="button" className={`btn btn-sm whitespace-nowrap ${open ? (focused === id ? 'btn-primary' : 'bg-accent-soft border-accent/40 text-accent-dark') : 'btn-ghost'}`} onClick={() => (isUnlocked ? toggle(id) : undefined)} title={isUnlocked ? meta.title : '还没解锁：跟着剧情往下走'} aria-pressed={open} aria-label={isUnlocked ? meta.title : `${meta.title}（未解锁）`}>
            <span>{isUnlocked ? meta.icon : '🔒'}</span>
            <span className={`${open ? 'inline' : 'hidden 2xl:inline'}`}>{meta.short}</span>
          </button>
        );
      })}
      <span className="ml-auto hidden shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-ink-3 2xl:flex">
        <FolderOpen size={12} /> 上方是云端，下方是电脑；电脑内从左到右：工作台 → 准备区 → 本地历史
      </span>
    </footer>
  );
}
