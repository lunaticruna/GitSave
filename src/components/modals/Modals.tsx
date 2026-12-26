import { useEffect, useState } from 'react';
import { Check, Lock, X, Zap, FlaskConical, Box, Trash2, Printer, Play } from 'lucide-react';
import { useGame } from '@/store/game';
import { CHAPTERS, SCENARIO_LIST, DRILL_CHALLENGE, SCENARIOS } from '@/curriculum';
import { GLOSSARY } from '@/data/glossary';
import { SKILL_LABEL } from '@/store/game';
import { UI_MODES } from '@/data/labels';
import { DRILL_KINDS, DRILL_INFO, type DrillKind } from '@/engine/drill';
import { resolveMarkers } from '../windows/GitHubWindow';
import { DiffView } from '../ui/DiffView';
import { mergeText } from '@/engine/merge3';
import { activeMachine } from '@/engine/predictor';
import { fileDiffFor } from '../windows/GitClientWindow';

function Modal({ children, title, wide, testId, onClose }: { children: React.ReactNode; title?: string; wide?: boolean; testId?: string; onClose?: () => void }) {
  const closeModal = useGame((s) => s.closeModal);
  const close = onClose ?? closeModal;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={close} data-testid={testId}>
      <div className={`card max-h-[92vh] w-full overflow-auto shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-start justify-between gap-2">
          {title ? <h2 className="text-[17px] font-bold">{title}</h2> : <span />}
          <button type="button" className="btn btn-ghost btn-icon" onClick={close} aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ChapterMap() {
  const progress = useGame((s) => s.progress);
  const enter = useGame((s) => s.enterChapter);
  const paused = useGame((s) => s.storySession);
  const inStory = useGame((s) => s.mode === 'story');
  const resumeStory = useGame((s) => s.resumeStory);
  const startScenario = useGame((s) => s.startScenario);
  const drillStart = useGame((s) => s.drillStart);
  const closeModal = useGame((s) => s.closeModal);
  const openWindow = useGame((s) => s.openWindow);
  const [tab, setTab] = useState<'story' | 'sandbox' | 'drill'>('story');
  const completed = new Set(progress.completed);
  return (
    <Modal title="章节地图" wide testId="modal-map">
      {paused && (
        <button type="button" className="btn btn-primary mb-3" data-testid="resume-story" onClick={resumeStory}>
          <Play size={13} /> 继续剧情 · {CHAPTERS[paused.progress.chapter].title} · 第 {paused.progress.step + 1} 步
        </button>
      )}
      <div className="mb-3 flex gap-1" role="tablist">
        {(['story', 'sandbox', 'drill'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`btn btn-sm ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)} data-testid={`map-tab-${t}`}>
            {t === 'story' ? '📖 剧情' : t === 'sandbox' ? '🧪 自由沙盒' : '⚡ 事故挑战'}
          </button>
        ))}
      </div>
      {tab === 'story' && (
        <ol className="grid gap-1.5 md:grid-cols-2" data-testid="chapter-list">
          {CHAPTERS.map((ch, i) => {
            const done = completed.has(ch.id);
            const current = progress.chapter === i;
            const visited = i === 0 || completed.has(CHAPTERS[i - 1].id) || current || completed.has(ch.id);
            return (
              <li key={ch.id}>
                <button type="button" className={`card flex w-full items-center gap-2 px-3 py-2 text-left ${current ? 'border-accent bg-accent-soft/40' : 'hover:border-accent/60'}`} onClick={() => { if (current && paused) resumeStory(); else if (current && inStory) closeModal(); else enter(i); }} data-testid={`chapter-${ch.id}`} data-status={done ? 'done' : current ? 'current' : visited ? 'open' : 'preview'}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${done ? 'bg-olive text-white' : current ? 'bg-accent text-white' : 'bg-paper-2 text-ink-2'}`}>{done ? <Check size={14} /> : i === 0 ? '序' : i === 14 ? '🎓' : String(i).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold">
                      {ch.title}
                      {ch.optional && <span className="ml-1 text-[11px] font-normal text-ink-3">可选进阶</span>}
                      {!visited && <span className="ml-1 text-[11px] font-normal text-ink-3">可提前体验</span>}
                    </span>
                    <span className="block truncate text-[11.5px] text-ink-2">
                      {ch.subtitle} · 约 {ch.minutes} 分钟
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {tab === 'sandbox' && (
        <div data-testid="scenario-list">
          <p className="mb-2 text-[12.5px] text-ink-2">每个场景都准备了真实状态和明确目标。随便操作，不影响剧情进度。</p>
          <div className="grid gap-1.5 md:grid-cols-2">
            {SCENARIO_LIST.map((s) => (
              <button key={s.id} type="button" className="card flex items-center gap-2 px-3 py-2 text-left hover:border-accent/60" onClick={() => { startScenario(s.id); closeModal(); }} data-testid={`scenario-${s.id}`}>
                <Box size={16} className="shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold">{s.title}</span>
                  <span className="block text-[11.5px] text-ink-2">{s.brief}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {tab === 'drill' && (
        <div data-testid="drill-challenge">
          <p className="mb-2 text-[12.5px] text-ink-2">进入带“危险状态”的沙盒，用 ⚡ 侧栏预测，再用演练验证四种事故。</p>
          <button type="button" className="btn btn-primary mb-3" onClick={() => { startScenario(DRILL_CHALLENGE.id); closeModal(); }} data-testid="start-drill-challenge">
            <Zap size={13} /> 进入事故挑战沙盒
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            {DRILL_KINDS.map((k) => (
              <button key={k} type="button" className="card px-3 py-2 text-left hover:border-accent/60" onClick={() => { drillStart(k); openWindow('preview'); closeModal(); }} data-testid={`map-drill-${k}`}>
                <div className="text-[13px] font-semibold">{DRILL_INFO[k].short}</div>
                <div className="text-[11.5px] text-ink-2">{DRILL_INFO[k].title}</div>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11.5px] text-ink-3">直接开始演练会在当前进度上做隔离副本；想用预设的“危险状态”练，请进入事故挑战沙盒。</p>
        </div>
      )}
    </Modal>
  );
}

export function ChapterComplete() {
  const progress = useGame((s) => s.progress);
  const ch = CHAPTERS[progress.chapter];
  const next = useGame((s) => s.nextChapter);
  const restart = useGame((s) => s.restartChapter);
  const close = useGame((s) => s.closeModal);
  const openModal = useGame((s) => s.openModal);
  const openWindow = useGame((s) => s.openWindow);
  const concepts = [...new Set(ch?.steps.flatMap((s) => s.concepts ?? []) ?? [])];
  const last = ch?.steps[ch.steps.length - 1];
  return (
    <Modal title={`${progress.chapter === 0 ? '序章' : progress.chapter >= 14 ? '毕业挑战' : `第 ${String(progress.chapter).padStart(2, '0')} 章`} · ${ch?.title} 完成`} testId="modal-complete">
      <div className="callout callout-ok mb-3">
        <strong>一句总结：</strong>
        {last?.summary ?? '做得好！'}
      </div>
      {concepts.length > 0 && (
        <div className="mb-3">
          <div className="mb-1 text-[12.5px] font-semibold">本章解锁的图鉴：</div>
          <div className="flex flex-wrap gap-1.5" data-testid="complete-cards">
            {concepts.map((c) => (
              <button key={c} type="button" className="chip" onClick={() => { close(); openWindow('encyclopedia'); }}>
                {GLOSSARY.find((x) => x.id === c)?.en ?? c}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={next} data-testid="next-chapter">
          {progress.chapter >= 14 ? '回到章节地图' : '进入下一章'} →
        </button>
        <button type="button" className="btn" onClick={() => { close(); restart(); }}>
          重练本章
        </button>
        <button type="button" className="btn" onClick={() => openModal('map')}>
          章节地图
        </button>
        <button type="button" className="btn" onClick={() => { close(); openWindow('encyclopedia'); }}>
          查看图鉴
        </button>
      </div>
    </Modal>
  );
}

export function SettingsModal() {
  const settings = useGame((s) => s.settings);
  const setUiMode = useGame((s) => s.setUiMode);
  const setReduce = useGame((s) => s.setReduceMotion);
  const clear = useGame((s) => s.clearProgress);
  const confirm = useGame((s) => s.confirm);
  const close = useGame((s) => s.closeModal);
  const openWindow = useGame((s) => s.openWindow);
  return (
    <Modal title="设置" testId="modal-settings">
      <div className="mb-3">
        <div className="mb-1 text-[12.5px] font-semibold">语言模式（随时可切换）</div>
        <div className="grid gap-1.5">
          {UI_MODES.map((m) => (
            <button key={m.id} type="button" className={`card flex items-center gap-2 px-3 py-2 text-left ${settings.uiMode === m.id ? 'border-accent bg-accent-soft/40' : ''}`} onClick={() => setUiMode(m.id)} aria-pressed={settings.uiMode === m.id} data-testid={`mode-${m.id}`}>
              <span className="text-[13px] font-semibold">{m.name}</span>
              <span className="text-[12px] text-ink-2">{m.desc}</span>
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11.5px] text-ink-3">真实软件模式里，英文按钮带虚线边框，点一下就能看到中文解释。</p>
      </div>
      <label className="mb-3 flex items-center gap-2 text-[13px]">
        <input type="checkbox" checked={settings.reduceMotion} onChange={(e) => setReduce(e.target.checked)} data-testid="reduce-motion" />
        减弱动画（也会自动跟随系统的“减少动态效果”设置）
      </label>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => { close(); openWindow('cheatsheet'); }}>
          <Printer size={13} /> 打印速查表
        </button>
      </div>
      <div className="rounded-md border border-rose/40 bg-rose-soft p-2 text-[12.5px]">
        <div className="mb-1 font-semibold text-rose">清空进度</div>
        会删除本地保存的剧情进度、图鉴、练习记录和模拟状态，回到序章。此操作不可撤销。
        <div className="mt-2">
          <button type="button" className="btn btn-danger btn-sm" onClick={() => confirm({ title: '清空全部进度？', body: '包括章节进度、图鉴、练习记录和当前模拟状态。会先再确认一次。', impact: ['剧情进度', '图鉴与练习记录', '模拟的项目与云端状态'], confirmLabel: '确认清空', danger: true, onConfirm: () => { close(); clear(); } })} data-testid="clear-progress">
            <Trash2 size={13} /> 清空进度
          </button>
        </div>
      </div>
      <p className="mt-2 text-[11.5px] text-ink-3">进度保存在浏览器的 localStorage 里。无需安装 Git、登录 GitHub 或提供任何密钥。</p>
    </Modal>
  );
}

export function PauseModal() {
  const pause = useGame((s) => s.pause);
  const answer = useGame((s) => s.pauseAnswer);
  const openDrill = useGame((s) => s.pauseOpenDrill);
  const cont = useGame((s) => s.pauseContinue);
  const reopen = useGame((s) => s.openModal);
  const drill = useGame((s) => s.drill);
  if (!pause) return null;
  const allAnswered = pause.questions.every((q) => q.choice !== undefined);
  return (
    <Modal title={`随机暂停 ${pause.index + 1}/2 · 先预测，再验证`} testId="modal-pause">
      <p className="mb-2 text-[12.5px] text-ink-2">任务暂停一下。根据当前项目状态，预测下面三件事的结果。猜错没关系，接着用演练验证。</p>
      <div className="space-y-2">
        {pause.questions.map((q, i) => {
          const kindInfo = DRILL_INFO[q.kind];
          return (
            <div key={i} className="card" data-testid={`pause-q-${q.kind}`}>
              <div className="mb-1 text-[11px] font-semibold text-ink-3">
                {kindInfo.short}
              </div>
              <div className="mb-1.5 text-[13px]">{q.prompt}</div>
              {q.choice === undefined ? (
                <div className="flex gap-1.5">
                  {q.options.map((o, j) => (
                    <button key={o} type="button" className="btn btn-sm" onClick={() => answer(i, j)} data-testid={`pause-answer-${q.kind}-${j}`}>
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <div className={`callout ${q.choice === q.answer ? 'callout-ok' : 'callout-warn'}`}>
                  {q.choice === q.answer ? '✓ 猜对了。' : `✗ 实际是「${q.options[q.answer]}」。`} {q.explain}
                  {pause.drillKind !== q.kind && (
                    <button type="button" className="btn btn-sm ml-2" onClick={() => openDrill(q.kind)} data-testid={`pause-drill-${q.kind}`}>
                      <FlaskConical size={11} /> 实际演练验证
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-2">
        {drill && (
          <button type="button" className="btn" onClick={() => reopen('pause')}>
            回到暂停问题
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={cont} data-testid="pause-continue">
          继续挑战 →
        </button>
        {!allAnswered && <span className="text-[11.5px] text-ink-3">也可以先不答，直接继续。</span>}
      </div>
    </Modal>
  );
}

export function ReportModal() {
  const world = useGame((s) => s.world);
  const quiz = useGame((s) => s.quiz);
  const startScenario = useGame((s) => s.startScenario);
  const close = useGame((s) => s.closeModal);
  const openWindow = useGame((s) => s.openWindow);
  const progress = useGame((s) => s.progress);
  const counts = new Map<string, number>();
  for (const l of world.log) counts.set(l.skill, (counts.get(l.skill) ?? 0) + 1);
  const required = ['clone', 'pull', 'branch', 'stage', 'commit', 'push', 'pr', 'test', 'merge'];
  const used = (k: string) => (counts.get(k) ?? 0) > 0 || (k === 'pr' && world.remote.pullRequests.length > 0) || (k === 'merge' && world.remote.pullRequests.some((p) => p.state === 'merged')) || (k === 'clone' && !!world.machines.other?.repo);
  const drillKinds = String(world.flags.drillKinds ?? '').split(',').filter(Boolean);
  return (
    <Modal title="🎓 能力报告 · 今天你负责" wide testId="modal-report">
      <div className="callout callout-ok mb-3">
        你独立完成了一次协作：取得工程、阅读委托、同步、开路线、委托 AI、检查差异、排除秘密、提交、推送、发起 PR、处理审查、测试两条路径、合并并更新本地正式版。
        {progress.checkpoints.length}/13 项验收通过。
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card">
          <div className="mb-1.5 text-[12.5px] font-semibold">能力清单（按实际操作记录）</div>
          <ul className="grid grid-cols-2 gap-x-2 text-[12.5px]" data-testid="report-skills">
            {required.map((k) => (
              <li key={k} className="flex items-center gap-1">
                <span className={used(k) ? 'text-olive' : 'text-ink-3'}>{used(k) ? <Check size={12} /> : <Lock size={10} />}</span>
                {SKILL_LABEL[k]}
                <span className="text-[11px] text-ink-3">×{counts.get(k) ?? 0}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 text-[12px] text-ink-2">
            辨析练习：答对 {quiz.correct}/{quiz.answered} · 事故演练：{drillKinds.length ? drillKinds.map((k) => DRILL_INFO[k as DrillKind].short).join('、') : '还没做'}
          </div>
        </div>
        <div className="card">
          <div className="mb-1.5 text-[12.5px] font-semibold">可重练场景</div>
          <div className="grid grid-cols-2 gap-1">
            {['commit-vs-push', 'push-vs-pull-b', 'fetch-vs-pull', 'pr-flow', 'restore-vs-revert-a', 'merge-vs-rebase', 'clone-vs-pull'].map((id) => (
              <button key={id} type="button" className="chip justify-start" onClick={() => { close(); startScenario(id); }} data-testid={`report-scenario-${id}`}>
                <Play size={11} /> {SCENARIOS[id]?.title}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm mt-2" onClick={() => { close(); openWindow('cheatsheet'); }}>
            <Printer size={12} /> 可打印中文速查表
          </button>
          <p className="mt-2 text-[11.5px] text-ink-3">通关不考 Rebase。真实 GitHub / GitHub Desktop 的按钮位置可能略有不同，但方向、范围和“先问谁有新东西”是一样的。</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-primary" onClick={close}>
          继续
        </button>
      </div>
    </Modal>
  );
}

export function ConflictResolver() {
  const open = useGame((s) => s.ui.conflictOpen);
  const setOpen = useGame((s) => s.setConflictOpen);
  const resolve = useGame((s) => s.resolveConflict);
  const w = useGame((s) => s.drill ? s.drill!.world : s.world);
  const repo = activeMachine(w).repo;
  const [custom, setCustom] = useState<Record<string, string>>({});
  if (!open || !repo?.inProgress) return null;
  const p = repo.inProgress;
  const oursId = p.original.head;
  const theirsFiles = p.theirsCommit ? repo.commits[p.theirsCommit]?.files ?? {} : {};
  const baseFiles = p.base ? repo.commits[p.base]?.files ?? {} : {};
  const oursFiles = oursId ? repo.commits[oursId]?.files ?? {} : {};
  const files = p.conflicts;
  return (
    <Modal title={`解决冲突：${p.theirsLabel}`} wide testId="conflict-resolver" onClose={() => setOpen(false)}>
      <p className="mb-2 text-[12.5px] text-ink-2">两边改了同一个地方，Git 不知道听谁的。并排看三份版本，然后决定保留哪一方，或者自己写一个。AI 只能提建议，决定权在你。</p>
      <div className="space-y-3">
        {files.map((f) => {
          const done = p.resolved[f] !== undefined;
          const cur = repo.worktree[f] ?? '';
          return (
            <div key={f} className={`card ${done ? 'border-olive' : ''}`} data-testid={`conflict-${f}`}>
              <div className="mb-1 flex items-center gap-2">
                <span className="font-mono text-[13px]">{f}</span>
                {done ? <span className="text-[12px] text-olive">✓ 已决定</span> : <span className="text-[12px] text-amber">待决定</span>}
              </div>
              <div className="mb-2 grid grid-cols-3 gap-1.5 text-[11px]">
                <div>
                  <div className="mb-0.5 font-semibold text-ink-2">共同原文（起点）</div>
                  <pre className="mono max-h-40 overflow-auto rounded bg-paper-2/60 p-1.5 whitespace-pre">{baseFiles[f] ?? '（无）'}</pre>
                </div>
                <div>
                  <div className="mb-0.5 font-semibold text-accent-dark">我的 · {p.original.branch}</div>
                  <pre className="mono max-h-40 overflow-auto rounded bg-accent-soft/50 p-1.5 whitespace-pre">{oursFiles[f] ?? '（无）'}</pre>
                </div>
                <div>
                  <div className="mb-0.5 font-semibold text-amber">朋友的 · {p.theirsLabel}</div>
                  <pre className="mono max-h-40 overflow-auto rounded bg-amber-soft/60 p-1.5 whitespace-pre">{theirsFiles[f] ?? '（无）'}</pre>
                </div>
              </div>
              {!done && (
                <>
                  <DiffView a={baseFiles[f]} b={oursFiles[f]} />
                  <DiffView a={baseFiles[f]} b={theirsFiles[f]} />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => resolve(f, resolveMarkers(cur, 'ours'), 'ours')} data-testid={`keep-ours-${f}`}>
                      保留我的
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => resolve(f, resolveMarkers(cur, 'theirs'), 'theirs')} data-testid={`keep-theirs-${f}`}>
                      用朋友的
                    </button>
                  </div>
                  <div className="mt-1.5">
                    <div className="mb-0.5 text-[11.5px] font-semibold text-ink-2">或者自己写一个（文件当前内容，含 &lt;&lt;&lt;&lt;&lt;&lt;&lt; ======= &gt;&gt;&gt;&gt;&gt;&gt;&gt; 标记）</div>
                    <textarea className="input mono" rows={5} value={custom[f] ?? cur} onChange={(e) => setCustom({ ...custom, [f]: e.target.value })} aria-label={`自定义 ${f}`} data-testid={`custom-${f}`} />
                    <button type="button" className="btn btn-sm mt-1" onClick={() => resolve(f, custom[f] ?? cur, 'custom')} disabled={(custom[f] ?? cur).includes('<<<<<<<')} data-testid={`use-custom-${f}`}>
                      使用这个版本
                    </button>
                    {(custom[f] ?? cur).includes('<<<<<<<') && <span className="ml-2 text-[11px] text-rose">还有冲突标记，先删掉它们</span>}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn" onClick={() => setOpen(false)}>
          稍后决定（回到存档管理器）
        </button>
        <button type="button" className="btn btn-primary" disabled={files.some((f) => p.resolved[f] === undefined)} onClick={() => setOpen(false)} data-testid="conflict-done">
          完成决定，去完成合并
        </button>
      </div>
      <span className="sr-only">{mergeText('', '', '', { ours: '', theirs: '' }).text}</span>
    </Modal>
  );
}

export function DiffModal() {
  const file = useGame((s) => s.ui.diffFile);
  const close = useGame((s) => s.closeDiff);
  const w = useGame((s) => s.drill ? s.drill!.world : s.world);
  const repo = activeMachine(w).repo;
  if (!file) return null;
  const d = repo?.initialized ? fileDiffFor(repo, file) : { a: undefined, b: repo?.worktree[file], title: '新文件' };
  return (
    <Modal title={`改动对比 · ${file}`} wide testId="diff-modal" onClose={close}>
      <div className="mb-1 text-[11.5px] text-ink-3">{d.title}</div>
      <div className="card p-0">
        <DiffView a={d.a} b={d.b} />
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn" onClick={close}>
          关闭
        </button>
      </div>
    </Modal>
  );
}
