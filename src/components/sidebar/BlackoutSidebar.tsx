import { useEffect, useState } from 'react';
import { Zap, Pin, PinOff, X, HardDrive, Bot, Users, ChevronRight, Check, Circle, AlertTriangle, Info, FlaskConical, ArrowRight, RotateCcw, Play, Undo2 } from 'lucide-react';
import { useGame } from '@/store/game';
import { useActiveWorld, usePrediction } from '../utils';
import { activeMachine, unsavedBuffers, type Prediction, type PredAction } from '@/engine/predictor';
import { DRILL_INFO, DRILL_KINDS, describeSnapshot, itemOutcome, type DrillItem, type DrillKind } from '@/engine/drill';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Term } from '../ui/Term';

const SECTIONS: { key: 'power' | 'disk' | 'ai' | 'friend'; title: string; icon: React.ReactNode; short: string }[] = [
  { key: 'power', title: '突然停电，重启这台电脑', icon: <Zap size={14} />, short: '停电重启' },
  { key: 'disk', title: '硬盘坏了，换一台电脑', icon: <HardDrive size={14} />, short: '换电脑' },
  { key: 'ai', title: 'AI 把文件改坏了', icon: <Bot size={14} />, short: 'AI 改坏' },
  { key: 'friend', title: '朋友能看到吗？', icon: <Users size={14} />, short: '朋友视角' },
];

const TONE: Record<string, { border: string; icon: React.ReactNode; label: string }> = {
  ok: { border: 'border-olive', icon: <Check size={13} className="text-olive" />, label: '还在 / 没问题' },
  warn: { border: 'border-amber', icon: <AlertTriangle size={13} className="text-amber" />, label: '注意' },
  info: { border: 'border-sky', icon: <Info size={13} className="text-sky" />, label: '说明' },
  action: { border: 'border-accent', icon: <ArrowRight size={13} className="text-accent" />, label: '下一步' },
};

function FindingView({ f, onAction, drill }: { f: Prediction['power'][number]; onAction: (a: PredAction) => void; drill: boolean }) {
  const [open, setOpen] = useState(false);
  const t = TONE[f.tone] ?? TONE.info;
  return (
    <div className={`callout ${f.tone === 'ok' ? 'callout-ok' : f.tone === 'warn' ? 'callout-warn' : f.tone === 'action' ? 'callout-info' : 'callout-info'} border-l-4 ${t.border}`}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0">{t.icon}</span>
        <div className="min-w-0 flex-1 text-[12.5px]">
          <div className="font-medium">{f.text}</div>
          <button type="button" className="mt-0.5 text-[11px] text-ink-3 underline decoration-dotted" onClick={() => setOpen(!open)} aria-expanded={open}>
            依据：{f.evidence} {open ? '▲' : '▼'}
          </button>
          {open && (
            <div className="mt-1 rounded bg-white/70 p-1.5 text-[11.5px] text-ink-2">
              <div>
                <strong>原因：</strong>
                {f.reason}
              </div>
              {f.files && f.files.length > 0 && (
                <div className="mt-1">
                  <strong>按文件查看：</strong>
                  <ul className="mt-0.5 grid grid-cols-2 gap-x-2">
                    {f.files.map((x) => (
                      <li key={x} className="font-mono text-[11px]">
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {f.action && (
            <button type="button" className="btn btn-sm mt-1.5" onClick={() => onAction(f.action!)} disabled={drill && ['push', 'pull', 'fetch', 'publish', 'clone'].includes(f.action.kind)}>
              {f.action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PredictView() {
  const p = usePrediction();
  const g = useGame();
  const expanded = useGame((s) => s.sidebar.expanded);
  const drill = !!useGame((s) => s.drill);
  const gitUnlocked = useGame((s) => s.unlockedWindows.includes('git'));
  const world = useActiveWorld();
  const remote = world.remote;

  const runAction = (a: PredAction) => {
    const nav = (window: 'git' | 'editor' | 'preview' | 'history', text: string) => {
      g.openWindow(window);
      g.toast(text, 'info');
    };
    switch (a.kind) {
      case 'save':
        if (a.detail) g.saveFile(a.detail);
        else for (const path of unsavedBuffers(activeMachine(world))) g.saveFile(path);
        break;
      case 'commit':
        nav(gitUnlocked ? 'git' : 'preview', gitUnlocked ? '在存档管理器勾选要存档的文件，写说明，点「创建存档」。' : '还没解锁存档管理器：先把文件保存好，下一章会学到。');
        break;
      case 'stage':
        nav('git', '勾选文件 = 放进准备区。');
        break;
      case 'push':
        g.confirm({ title: `现在执行 Push origin？`, body: '会把本地提交的副本送到云端。电脑里的原件仍在。', confirmLabel: 'Push origin', onConfirm: () => g.push() });
        break;
      case 'pull':
        g.confirm({ title: '现在执行 Pull origin？', body: '先检查云端，再把新记录整合到当前路线；遇到冲突会停下来请你决定。', confirmLabel: 'Pull origin', onConfirm: () => g.pull() });
        break;
      case 'fetch':
        g.confirm({ title: '再查一次云端（Fetch）？', body: '只更新“上次查到的云端情况”，工作台不动。', confirmLabel: 'Fetch origin', onConfirm: () => g.fetch() });
        break;
      case 'publish':
        g.confirm({ title: '发布到 GitHub？', body: '在云端建立项目并上传当前路线。', confirmLabel: 'Publish repository', onConfirm: () => g.publish() });
        break;
      case 'clone':
        g.confirm({ title: '从模拟 GitHub 取得项目（Clone）？', body: '只下载云端存档里有的内容；不会带入本地文件。', confirmLabel: 'Clone', onConfirm: () => g.cloneRemoteRepo() });
        break;
      case 'test':
        g.run();
        g.openWindow('preview');
        break;
      case 'restore':
        if (a.detail) g.confirm({ title: '把工作台恢复到这个存档？', body: '工作台文件会变成该存档的内容；未存档的修改会丢。历史和路线不变。', confirmLabel: '恢复工作台', danger: true, onConfirm: () => g.restoreCommit(a.detail!) });
        break;
      case 'resolve':
        g.openWindow('git');
        g.setConflictOpen(true);
        break;
      default:
        nav('git', '到存档管理器处理。');
    }
  };

  const quick = p.actions.slice(0, 3);

  return (
    <div className="space-y-3" data-testid="predict-view">
      <div className={`callout ${p.tone === 'ok' ? 'callout-ok' : p.tone === 'warn' ? 'callout-warn' : 'callout-info'}`}>
        <strong>现在最值得注意的事：</strong>
        {p.headline}
      </div>
      <div className="grid grid-cols-2 gap-1">
        {p.checks.map((c) => (
          <span key={c.id} className={`flex items-center gap-1 text-[11.5px] ${c.done ? 'text-olive' : 'text-ink-2'}`}>
            {c.done ? <Check size={12} /> : <Circle size={10} />} {c.label}
          </span>
        ))}
      </div>
      {quick.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-ink-3">可选行动：</span>
          {quick.map((a, i) => (
            <button key={i} type="button" className="chip" onClick={() => runAction(a)} disabled={drill && ['push', 'pull', 'fetch', 'publish', 'clone'].includes(a.kind)}>
              {a.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 text-[11.5px] text-ink-3">
        <span>上次检查云端：{p.lastChecked ?? '还没检查过'}</span>
        {remote.exists && activeMachine(world).repo?.initialized && !drill && (
          <button type="button" className="chip" onClick={() => runAction({ label: '再查一次', kind: 'fetch' })}>
            <Term k="fetch" />
          </button>
        )}
        {p.sync.ahead > 0 && <span className="text-amber">↑{p.sync.ahead} 未上传</span>}
        {p.sync.behind > 0 && <span className="text-sky">↓{p.sync.behind} 待取回</span>}
        {p.sync.diverged && <span className="text-rose">两边分叉</span>}
      </div>
      <details className="rounded-md bg-paper-2/60 px-2 py-1 text-[11.5px] text-ink-2">
        <summary className="cursor-pointer font-semibold">假设（本预测基于）</summary>
        <ul className="mt-1 list-disc pl-4">
          {p.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <div className="mt-1 text-ink-3">检查本身只读：不会替你保存、提交、推送或丢弃。按钮只是定位相关操作，执行前由你确认。</div>
      </details>
      {SECTIONS.map((s) => {
        const list = p[s.key];
        const open = expanded[s.key];
        return (
          <section key={s.key} className="overflow-hidden rounded-lg border border-paper-3 bg-white" data-section={s.key}>
            <button type="button" className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px] font-semibold hover:bg-accent-soft/40" onClick={() => g.toggleExpanded(s.key)} aria-expanded={open}>
              <ChevronRight size={14} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
              <span className="text-accent-dark">{s.icon}</span>
              {s.title}
              <span className="ml-auto text-[11px] font-normal text-ink-3">{list.filter((f) => f.tone === 'warn').length ? `${list.filter((f) => f.tone === 'warn').length} 条注意` : '一切正常'}</span>
            </button>
            {open && (
              <div className="space-y-1.5 px-2.5 pb-2.5">
                {list.map((f) => (
                  <FindingView key={f.id} f={f} onAction={runAction} drill={drill} />
                ))}
              </div>
            )}
          </section>
        );
      })}
      <p className="text-[11px] text-ink-3">这里看到的“朋友能看到吗”按访问权限、查看的路线、云端内容和朋友电脑的实际状态分别判断。没有检查过云端时，只能说“上次看到的是……”。</p>
    </div>
  );
}

const GUESS_LABEL: Record<DrillKind, [string, string]> = {
  power: ['还在', '丢了'],
  disk: ['能找回', '找不回'],
  ai: ['能用', '不能用'],
  friend: ['能看到', '看不到'],
};

function DrillPanel() {
  const d = useGame((s) => s.drill);
  const g = useGame();
  const start = useGame((s) => s.drillStart);
  const setGuess = useGame((s) => s.drillSetGuess);
  const kind = d?.kind ?? 'power';
  const info = DRILL_INFO[kind];
  const labels = (item: DrillItem) => {
    if (item.kind === 'friendlocal') return ['包含', '不包含'];
    if (kind === 'ai' && item.kind === 'file') return ['保留', '丢失'];
    return GUESS_LABEL[kind];
  };
  const run = useGame((s) => s.run);
  const openWindow = useGame((s) => s.openWindow);
  const after = d?.phase === 'result' ? describeSnapshot(d.world) : null;
  // 演练结果固定在事故发生时。AI 题可恢复并亲测，追加的验收记录只影响对应内容。
  const results = d?.results?.map((r) => kind === 'ai' && r.item.commitId
    ? { ...r, outcome: itemOutcome(r.item, d.world, kind) }
    : r) ?? [];
  const scored = results.filter((r) => r.guessed !== undefined && r.outcome.survived !== null);
  const restoreAndRun = (id: string) => {
    g.drillRestore(id);
    run();
    openWindow('preview');
    g.toggleSidebar(false);
  };

  return (
    <div className="space-y-3" data-testid="drill-panel">
      <div className="grid grid-cols-2 gap-1.5">
        {DRILL_KINDS.map((k) => (
          <button key={k} type="button" className={`card px-2 py-1.5 text-left text-[12px] ${kind === k && d ? 'border-accent bg-accent-soft/50' : 'hover:border-accent/50'}`} onClick={() => start(k)} data-testid={`drill-${k}`}>
            <div className="font-semibold">{DRILL_INFO[k].short}</div>
            <div className="text-[11px] text-ink-3">{DRILL_INFO[k].title}</div>
          </button>
        ))}
      </div>
      {!d ? (
        <div className="callout callout-info text-[12.5px]">选一种事故开始演练：先猜一下 → 模拟出事 → 看看实际结果 → 回到演练前。演练在隔离副本上进行，不破坏主进度。</div>
      ) : (
        <>
          <div className="card">
            <div className="text-[13px] font-semibold">{info.title}</div>
            <p className="mt-1 text-[12.5px] text-ink-2">{info.intro}</p>
            <div className="mt-1 text-[12px] font-medium text-ink">{info.question}</div>
            <div className="mt-1 text-[11px] text-ink-3">真实世界：{info.realWorld}</div>
          </div>

          {d.phase === 'guess' && (
            <>
              <div className="space-y-1.5" data-testid="drill-items">
                {d.items.map((it) => (
                  <div key={it.id} className="card flex items-center gap-2 px-2.5 py-1.5" data-item={it.id}>
                    <div className="min-w-0 flex-1 text-[12.5px]">
                      <div>{it.label}</div>
                      <div className="text-[11px] text-ink-3">{it.hint}</div>
                    </div>
                    {it.id !== 'none' && <div className="flex shrink-0 gap-1" role="group" aria-label={it.label}>
                      <button type="button" className={`chip ${d.guess[it.id] === true ? 'chip-on' : ''}`} onClick={() => setGuess(it.id, true)} aria-pressed={d.guess[it.id] === true}>
                        {labels(it)[0]}
                      </button>
                      <button type="button" className={`chip ${d.guess[it.id] === false ? 'chip-on' : ''}`} onClick={() => setGuess(it.id, false)} aria-pressed={d.guess[it.id] === false}>
                        {labels(it)[1]}
                      </button>
                    </div>}
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn-primary w-full" onClick={() => g.drillRun()} data-testid="drill-run">
                <FlaskConical size={13} /> 模拟出事
              </button>
              <p className="text-[11px] text-ink-3">不确定的可以先不选。猜测没有对错分，只是为了让你先想一下。</p>
            </>
          )}

          {d.phase === 'ran' && (
            <>
              <div className="callout callout-warn text-[12.5px]" data-testid="drill-note">
                {String(d.world.flags.drillNote ?? '')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="btn btn-primary" onClick={() => g.drillResult()} data-testid="drill-result">
                  看看实际结果
                </button>
                <button type="button" className="btn" onClick={() => { run(); openWindow('preview'); }}>
                  <Play size={13} /> 运行恢复后的应用
                </button>
                <button type="button" className="btn" onClick={() => openWindow('git')}>
                  打开存档管理器
                </button>
              </div>
              <p className="text-[11px] text-ink-3">现在所有窗口显示的是演练副本。你可以实际操作（运行、恢复到某个存档、提交），主进度不受影响。</p>
            </>
          )}

          {d.phase === 'result' && after && (
            <>
              <div className="grid grid-cols-2 gap-1.5 text-[11.5px]">
                {[d.before, after].map((snap, index) => (
                  <div className="card" key={index}>
                    <div className="mb-1 font-semibold">{index ? '事后（当前副本）' : '事前'}</div>
                    <div>文件：{snap.files.length}</div>
                    <div>未保存输入：{snap.buffers.length}</div>
                    <div>存档：{snap.commits.length}</div>
                    <div>待办：{snap.todos}</div>
                    <div>路线：{snap.branches.join('；') || '无'}</div>
                  </div>
                ))}
              </div>
              <p className="text-[12px] text-ink-2">
                {kind === 'ai' ? '只有实际测试过的版本才有结论。可以恢复存档，亲自试一遍。' : '结果来自实际恢复出来的文件和存档，对比的是事故发生时的版本。'}
              </p>
              <div className="space-y-1.5" data-testid="drill-results">
                {results.map(({ item, outcome, guessed }) => {
                  const unknown = outcome.survived === null;
                  const unscored = guessed === undefined || unknown;
                  const right = guessed === outcome.survived;
                  const commit = item.commitId && activeMachine(d.world).repo?.commits[item.commitId];
                  return (
                    <div key={item.id} className={`callout border-l-4 ${unknown ? 'callout-info border-sky' : outcome.survived ? 'callout-ok border-olive' : 'callout-warn border-amber'}`}>
                      <div className="flex items-start gap-1.5 text-[12.5px]">
                        <span className="shrink-0 font-semibold">{unscored ? <Circle size={12} className="mt-1 text-ink-3" /> : right ? <Check size={13} className="mt-0.5 text-olive" /> : <X size={13} className="mt-0.5 text-rose" />}</span>
                        <div>
                          <div>
                            {item.label}：<strong>{unknown ? (item.id === 'none' ? '跳过' : '未验证') : labels(item)[outcome.survived ? 0 : 1]}</strong>
                            <span className="ml-1 text-[11px] text-ink-3">{unknown ? '（不计分）' : unscored ? '（没猜）' : right ? '猜对了' : '猜错了'}</span>
                          </div>
                          <div className="text-[11.5px] text-ink-2">{outcome.note}</div>
                          {kind === 'ai' && commit && (
                            <button type="button" className="btn btn-sm mt-1" onClick={() => restoreAndRun(commit.id)} data-testid={`drill-restore-${commit.id}`}>
                              <Undo2 size={11} /> 恢复到 #{commit.seq} 并运行验证
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[12px] text-ink-2">
                {scored.length ? `猜对 ${scored.filter((r) => r.guessed === r.outcome.survived).length} / ${scored.length}。` : '本次没有可计分的猜测。'}跳过和未验证的项目不计分。
              </div>
            </>
          )}

          <button type="button" className="btn w-full" onClick={() => g.drillEnd()} data-testid="drill-end">
            <RotateCcw size={13} /> 回到演练前
          </button>
          <p className="text-[11px] text-ink-3">“回到演练前”是游戏才有的教学能力。浏览器刷新会恢复游戏进度，但那和“模拟断电”是两件事：刷新后演练会结束，主进度不变。</p>
        </>
      )}
    </div>
  );
}

export function BlackoutSidebar() {
  const sidebar = useGame((s) => s.sidebar);
  const g = useGame();
  const pinned = useGame((s) => s.settings.sidebarPinned);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!sidebar.open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('#blackout-sidebar') || t.closest('[data-blackout-toggle]') || t.closest('[role="dialog"]')) return;
      if (!useGame.getState().settings.sidebarPinned) g.toggleSidebar(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !useGame.getState().ui.dialog && !useGame.getState().ui.modal) g.toggleSidebar(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [sidebar.open, g]);

  return (
    <AnimatePresence>
      {sidebar.open && (
        <motion.aside
          id="blackout-sidebar"
          data-blackout-toggle
          initial={reduce ? false : { x: -440 }}
          animate={{ x: 0 }}
          exit={reduce ? undefined : { x: -440 }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="absolute inset-y-0 left-0 z-40 flex w-[440px] max-w-[94vw] flex-col border-r border-paper-3 bg-white/95 shadow-[8px_0_28px_rgba(43,47,54,0.18)] backdrop-blur"
          aria-label="如果现在停电了？"
          aria-hidden={false}
        >
          <div className="flex items-center gap-2 border-b border-paper-2 bg-amber-soft/70 px-3 py-2">
            <Zap size={16} className="text-amber" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-bold">如果现在停电了？</div>
              <div className="truncate text-[11px] text-ink-2">只读预测 · 依据文件、存档、路线和权限</div>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={g.toggleSidebarPinned} aria-pressed={pinned} title={pinned ? '取消固定' : '固定：保持观察，点击别处不收起'}>
              {pinned ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => g.toggleSidebar(false)} aria-label="收起侧栏">
              <X size={15} />
            </button>
          </div>
          <div className="flex shrink-0 border-b border-paper-2 text-[12.5px]" role="tablist">
            <button type="button" role="tab" aria-selected={sidebar.tab === 'predict'} className={`flex-1 px-3 py-1.5 ${sidebar.tab === 'predict' ? 'border-b-2 border-accent font-semibold text-accent-dark' : 'text-ink-2'}`} onClick={() => g.setSidebarTab('predict')}>
              ⚡ 预测
            </button>
            <button type="button" role="tab" aria-selected={sidebar.tab === 'drill'} className={`flex-1 px-3 py-1.5 ${sidebar.tab === 'drill' ? 'border-b-2 border-accent font-semibold text-accent-dark' : 'text-ink-2'}`} onClick={() => g.setSidebarTab('drill')} data-testid="tab-drill">
              🧪 事故演练
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-3">{sidebar.tab === 'predict' ? <PredictView /> : <DrillPanel />}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
