import { Cloud, Zap, Users, Lock, Eye, GitBranch, History, Laptop, Archive, Files, Package } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { useGame, ALL_WINDOWS } from '@/store/game';
import { useActiveWorld, usePrediction } from './utils';
import { changes, headCommit, syncState } from '@/engine/git';
import { unsavedBuffers } from '@/engine/predictor';
import { useReducedMotion } from 'motion/react';
import { WINDOW_META } from './ui/Window';
import type { Zone } from '@/store/game';

export function zoneOn(flash: { zones: Zone[]; key: number } | null, zone: Zone) {
  return flash && flash.zones.includes(zone) ? 'zone-flash' : '';
}

function useLessonLevel() {
  return useGame(s => s.mode === 'story' && !s.drill ? s.progress.chapter : 99);
}

/** 顶部云端条 + 常驻的停电按钮 */
export function CloudStrip() {
  const w = useActiveWorld();
  const lesson = useLessonLevel();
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
    <div className="no-print cloud-strip relative flex min-h-14 shrink-0 items-center gap-3 border-b border-paper-3 bg-gradient-to-b from-sky-soft/70 to-paper px-3">
      {/* 停电按钮：常驻 */}
      <button type="button" onClick={() => toggleSidebar()} data-blackout-toggle className={`power-toggle flex h-9 min-w-0 max-w-[520px] items-center gap-2 rounded-full border px-3 text-[12.5px] shadow-sm transition-colors hover:brightness-95 ${toneClass} ${sidebar.open ? 'ring-2 ring-accent/40' : ''}`} aria-expanded={sidebar.open} aria-controls="blackout-sidebar">
        <Zap size={14} className={headlineTone} />
        <span className="shrink-0 font-semibold text-ink">如果现在停电了？</span>
        <span className="truncate text-ink-2">{p.headline}</span>
      </button>
      {lesson < 4 ? <span className="ml-auto flex items-center gap-2 whitespace-nowrap text-[13px] text-ink-2"><Laptop size={16} /> 我的电脑</span> :
      <div className={`ml-auto flex min-w-0 items-center overflow-x-auto whitespace-nowrap gap-2 rounded-lg border border-paper-3/0 bg-transparent px-2 py-1 ${zoneOn(flash, 'cloud')}`} data-zone="cloud">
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
      </div>}
      {drill && <span className="shrink-0 rounded-full bg-amber-soft px-2 py-1 text-xs font-semibold text-amber">演练中 · 隔离副本</span>}
    </div>
  );
}

/** 电脑内部固定空间关系：工作台 → 准备区 → 本地历史（↑ 云端） */
export function SpatialBar() {
  const w = useActiveWorld();
  const lesson = useLessonLevel();
  const m = w.at === 'other' && w.machines.other ? w.machines.other : w.machines.home;
  const repo = m.repo;
  const flash = useGame((s) => s.ui.flash);
  const openWindow = useGame((s) => s.openWindow);
  const unlocked = useGame((s) => s.unlockedWindows);
  const transfer = useTransfer();
  const cs = repo ? changes(repo) : null;
  const unsavedN = unsavedBuffers(m).length;
  const head = repo ? headCommit(repo) : null;
  const sync = repo ? syncState(repo) : null;
  const trackingId = repo ? repo.tracking[`origin/${repo.HEAD}`] : null;
  const trackingCommit = trackingId ? repo?.commits[trackingId] : null;
  if (lesson < 1) return null;
  return (
    <div className="no-print storage-path" aria-label="存档位置">
      <button type="button" onClick={() => openWindow('editor')} data-zone="worktree" className={zoneOn(flash, 'worktree')}>
        <Files /><span>工作台<small>{!repo ? '还没有项目' : unsavedN ? `${unsavedN} 个文件未保存` : `${Object.keys(repo.worktree).length} 个文件 · ${(cs?.unstaged.length ?? 0) + (cs?.untracked.length ?? 0)} 处改动`}</small></span>
      </button>
      {lesson >= 2 && <>
        <i>→</i>
        <button type="button" data-zone="stage" onClick={() => openWindow('git')} className={zoneOn(flash,'stage')}>
          <Package /><span>准备区<small>{cs?.staged.length ?? 0} 份待存档</small></span>
        </button>
        <i>→</i>
        <button type="button" data-zone="history" onClick={() => openWindow(unlocked.includes('history') ? 'history' : 'git')} className={zoneOn(flash,'history')}>
          <Archive /><span>本地历史<small title={head?.message}>{head ? `#${head.seq} · ${repo?.HEAD}` : '还没有存档'}</small></span>
        </button>
      </>}
      {lesson >= 4 && <>
        <i>⇅</i>
        {lesson >= 5 && <>
          <button type="button" data-zone="tracking" className={zoneOn(flash,'tracking')} onClick={() => openWindow('git')} title="只显示上次检查时的记录">
            <History /><span>上次查到的云端<small>{trackingCommit ? `#${trackingCommit.seq} · origin/${repo?.HEAD}` : '暂无记录'}</small></span>
          </button>
          <i>⇅</i>
        </>}
        <button type="button" data-zone="cloud-bottom" onClick={() => openWindow(unlocked.includes('github') ? 'github' : 'git')}>
          <Cloud /><span>GitHub 云端<small>{!w.remote.exists ? '还没发布' : !sync?.hasUpstream ? '未关联这条路线' : sync.diverged ? '双方都有更新' : sync.ahead ? `↑ ${sync.ahead} 待上传` : sync.behind ? `↓ ${sync.behind} 待取回` : '↑ 上传 · ↓ 取回'}</small></span>
        </button>
      </>}
      <span ref={transfer} aria-hidden className="transfer-note" />
    </div>
  );
}

// Visualise the copy between actual DOM anchors, even after resizing the task pane.
// Read the label once per event, never restart an animation on an unrelated edit.
function useTransfer() {
  const ref = useRef<HTMLSpanElement>(null);
  const flash = useGame(s => s.ui.flash);
  const reduce = useGame(s => s.settings.reduceMotion);
  const prefersReduced = useReducedMotion();
  useLayoutEffect(() => {
    const chip = ref.current;
    if (!flash || !chip || useGame.getState().drill) return;
    const upload = flash.action === 'push' || flash.action === 'publish';
    const fetch = flash.action === 'fetch';
    if (!upload && !fetch && flash.action !== 'pull' && flash.action !== 'clone') return;
    chip.textContent = '';
    const cloud = document.querySelector('[data-zone="cloud"]');
    const local = document.querySelector(fetch ? '[data-zone="tracking"]' : '[data-zone="history"]');
    if (!cloud || !local) return;
    const { world } = useGame.getState();
    const r = world.machines[world.at]?.repo;
    // A divergent Pull downloads the remote tip, then creates a merge locally.
    const commit = r && (upload ? headCommit(r) : r.commits[r.tracking['origin/' + r.HEAD]]);
    if (!commit || !chip.animate) return;
    chip.textContent = `${upload ? '↑ 上传副本' : fetch ? '↓ 只更新记录' : '↓ 取回到电脑'}  #${commit.seq}`;
    const point = (el:Element) => {
      const box = el.getBoundingClientRect();
      const x = Math.max(8, Math.min(window.innerWidth - chip.offsetWidth - 8, box.left + (box.width - chip.offsetWidth) / 2));
      return { transform: `translate(${x}px,${box.top + (box.height - chip.offsetHeight) / 2}px)` };
    };
    const from = point(upload ? local : cloud);
    const to = point(upload ? cloud : local);
    const anim = chip.animate(
      reduce || prefersReduced ? [{...to, opacity:1}, {...to,opacity:1}] :
        [{...from, opacity:0}, {...from, opacity:1,offset:.12}, {...to,opacity:1,offset:.67}, {...to,opacity:0}],
      { duration: reduce || prefersReduced ? 900 : 1450, easing:'ease-in-out' }
    );
    return () => anim.cancel();
  }, [flash, reduce, prefersReduced]);
  return ref;
}

/** 任务栏：窗口按钮 */
export function Taskbar() {
  const windows = useGame((s) => s.windows);
  const focused = useGame((s) => s.focused);
  const focus = useGame(s => s.openWindow);
  const unlocked = useGame(s => s.unlockedWindows);
  const dock = useRef<HTMLElement>(null);
  const chapter = useGame(s => s.progress.chapter);
  const step = useGame(s => s.progress.step);
  const mode = useGame(s => s.mode);
  const flash = useGame(s => s.ui.flash);
  useLayoutEffect(() => {
    dock.current?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  }, [focused, chapter, step, mode]);
  return (
    <footer className="no-print taskbar" ref={dock} role="toolbar" aria-label="窗口">
      {ALL_WINDOWS.filter(id => {
        if (['quiz','encyclopedia','cheatsheet'].includes(id)) return windows[id];
        if (mode === 'story' && chapter === 0 && step < 2 && !['preview', 'chat'].includes(id)) return false;
        return unlocked.includes(id);
      }).map(id => {
        const meta = WINDOW_META[id];
        return (
          <button key={id} type="button" onClick={() => focus(id)} title={meta.title}
            aria-label={meta.title} aria-current={windows[id] && focused === id} data-open={windows[id]}>
            {meta.icon} {meta.short}
          </button>
        );
      })}
      {flash?.unchanged && <span key={flash.key} className="fade-up ml-auto hidden shrink-0 text-xs text-ink-2 xl:block">{flash.unchanged.text}</span>}
    </footer>
  );
}
