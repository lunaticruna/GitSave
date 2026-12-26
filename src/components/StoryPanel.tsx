import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Lightbulb, RotateCcw, Home, Check, Lock, Shuffle, ExternalLink } from 'lucide-react';
import { useGame } from '@/store/game';
import { CHAPTERS, SCENARIOS } from '@/curriculum';
import { Avatar, NAMES } from './ui/Avatar';
import { Term } from './ui/Term';
import { WINDOW_META } from './ui/Window';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

const SYNC_SCENES = [
  { text: 'AI 刚提交了 2 个存档，朋友说 GitHub 上看不到。', answer: 'push', why: '新东西在你电脑里 → 向上送（Push origin）' },
  { text: '朋友上传了一个修复，你的应用还是旧版。', answer: 'pull', why: '新东西在云端 → 向下取并整合（Pull origin）' },
  { text: '你想看看朋友改了什么，但今天不想动自己的应用。', answer: 'fetch', why: '只检查（Fetch origin），工作台不动' },
  { text: '你换了一台新电脑，上面还没有项目。', answer: 'clone', why: '第一次取得项目用 Clone repository' },
  { text: '云端有 3 条新记录，你也有 1 个未上传的存档。', answer: 'pull', why: '先取回整合（Pull），测试通过后再 Push' },
  { text: '你在实验路线提交了一个功能，想让朋友在网页上看到这条路线。', answer: 'push', why: '新东西在你这边 → Push origin（Publish branch）' },
  { text: '朋友说他刚 Pull 过了，问你怎么他网页上还没有你的修改。你还没提交。', answer: 'none', why: '既没存档也没上传：先 Commit，再 Push。这里没有“只做一个动作”就能解决的办法。' },
];
const ACTIONS = ['push', 'pull', 'fetch', 'clone', 'none'] as const;

function shuffleAnswers() {
  const choices = [...ACTIONS];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
}

function SyncDrill({ need }: { need: number }) {
  const answer = useGame((s) => s.syncDrillAnswer);
  const ok = useGame((s) => s.world.flags.scenarioOk);
  const solved = useGame((s) => s.world.flags.syncSolved);
  const seen = new Set(String(solved ?? '').split(','));
  const [order, setOrder] = useState(shuffleAnswers);
  const [scene, setScene] = useState(() => {
    const available = SYNC_SCENES.map((_, i) => i).filter(i => !seen.has(String(i)));
    return available[Math.floor(Math.random() * available.length)] ?? 0;
  });
  const [picked, setPicked] = useState<string | null>(null);
  const done = typeof ok === 'number' ? ok : 0;
  const cur = SYNC_SCENES[scene];
  const scored = picked !== null;
  const next = () => {
    for (let n = 1; n <= SYNC_SCENES.length; n++) {
      const candidate = (scene + n) % SYNC_SCENES.length;
      if (!seen.has(String(candidate))) {
        setScene(candidate);
        break;
      }
    }
    setPicked(null);
    setOrder(shuffleAnswers());
  };
  return (
    <div className="card mt-2">
      <div className="mb-2 flex items-center justify-between text-[13px]">
        <span className="font-semibold">场景复练 · 已答对 {done}/{need}</span>
        {done < need && <button type="button" className="chip" onClick={next}>
          <Shuffle size={12} /> {scored ? '下一题' : '换一个'}
        </button>}
      </div>
      <p className="mb-2 font-medium">{cur.text}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {order.map((id) => (
          <button key={id} type="button" disabled={scored || done >= need}
            className={`btn ${id === 'none' ? 'col-span-2' : ''} ${scored && id === cur.answer ? 'answer-correct' : ''}`}
            onClick={() => {
              if (scored || done >= need) return;
              setPicked(id);
              answer(id === cur.answer, id, scene);
            }}>
            {id === 'none' ? '先创建存档，再上传' : <Term k={id} />}
          </button>
        ))}
      </div>
      {scored && <div role="status" className={`callout mt-2 ${picked === cur.answer ? 'callout-ok' : 'callout-warn'}`}>
        {picked === cur.answer ? '✓ 对了。' : '再看一下修改在哪边。'}{cur.why}
      </div>}
    </div>
  );
}

export function StoryPanel() {
  const progress = useGame((s) => s.progress);
  const mode = useGame((s) => s.mode);
  const scenario = useGame((s) => s.scenario);
  const chat = useGame((s) => s.world.chat);
  const history = useGame((s) => s.history);
  const continueStory = useGame((s) => s.continueStory);
  const revealHint = useGame((s) => s.revealHint);
  const rewind = useGame((s) => s.rewind);
  const restart = useGame((s) => s.restartChapter);
  const openWindow = useGame((s) => s.openWindow);
  const openModal = useGame((s) => s.openModal);
  const answerQ = useGame((s) => s.answer);
  const taskBody = useRef<HTMLDivElement>(null);
  const focus = useGame((s) => s.focused);
  const drilling = useGame((s) => !!s.drill);
  const drillCount = useGame((s) => Number(s.world.flags.drillDone ?? 0));
  const canResume = useGame((s) => !!s.storySession);
  const resume = useGame((s) => s.resumeStory);
  useEffect(() => { if (taskBody.current) taskBody.current.scrollTop = 0; }, [progress.chapter,progress.step]);
  const unlocked = useGame((s) => s.unlockedWindows);
  const reduce = useReducedMotion();
  const ch = CHAPTERS[progress.chapter];
  const step = ch?.steps[progress.step];

  if (mode === 'sandbox') {
    const def = scenario ? SCENARIOS[scenario.id] : null;
    return (
      <aside className="story-panel no-print flex shrink-0 flex-col border-l border-paper-3 bg-white/60 p-3" aria-label="场景">
        <div className="mb-2 flex items-center justify-between">
          <span className="rounded-full bg-sky-soft px-2 py-0.5 text-[12px] font-semibold text-sky">自由沙盒</span>
          <button type="button" className="btn btn-sm" onClick={() => openModal('map')}>
            <Home size={13} /> 章节地图
          </button>
        </div>
        {canResume && <button className="btn mb-3" onClick={resume}>继续剧情</button>}
        {def && (
          <div className="card">
            <h3 className="text-[14px] font-semibold">{def.title}</h3>
            <p className="mt-1 text-[12.5px] text-ink-2">{def.brief}</p>
            <div className="callout callout-info mt-2">
              <strong>目标：</strong>
              {def.goal}
            </div>
            {scenario?.id === 'drill-challenge' && (
              <div className="mt-2 text-[13px] font-medium text-accent-dark" aria-live="polite">
                已查看 {drillCount} / 4 种事故的结果
                <progress aria-label="已演练事故种类" className="mt-1 block h-2 w-full accent-accent" value={drillCount} max={4} />
              </div>
            )}
            {scenario?.done ? (
              <div className="callout callout-ok mt-2" role="status">
                ✓ 已完成
              </div>
            ) : (
              <div className="mt-2 text-[12px] text-ink-3">按目标实际操作，完成后会打勾。</div>
            )}
            {def.hint && <details className="mt-2 text-[12px] text-ink-2">
              <summary className="cursor-pointer">提示</summary>
              {def.hint}
            </details>}
          </div>
        )}
        <p className="mt-3 text-[11.5px] text-ink-3">沙盒里的操作不会影响剧情进度。随时回到章节地图切换场景。</p>
      </aside>
    );
  }

  if (!ch || !step) return null;
  const lines = step.dialogue.slice(0, progress.line);
  const hasMoreLines = progress.line < step.dialogue.length;
  const feedback = progress.feedback;
  const isFree = ch.freeFlow;
  const currentCheckpoint = ch.steps.find((s) => !progress.checkpoints.includes(s.id));
  const focusStep = isFree ? currentCheckpoint ?? ch.steps[ch.steps.length - 1] : step;
  const q = focusStep.question;
  const qAnswered = q ? !!progress.answered[q.id] || !!useGame.getState().world.flags[`answered:${q.id}`] : false;
  const openLinks = (focusStep.open ?? []).filter((id) => unlocked.includes(id) && focus !== id);

  return (
    <aside className="story-panel no-print flex shrink-0 flex-col border-l border-paper-3 bg-white/60" aria-label="剧情与任务">
      <div className="px-4 pt-4 pb-2">
        <div className="text-[11px] font-semibold tracking-wide text-ink-3">
          {progress.chapter === 0 ? '序章' : progress.chapter >= 14 ? '毕业挑战' : `第 ${String(progress.chapter).padStart(2, '0')} 章`} · {ch.title}
        </div>
        {!isFree && (
          <div className="mt-0.5 flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">{step.title}</h2>
            <span className="text-[11px] text-ink-3 tabular">
              {progress.step + 1}/{ch.steps.length}
            </span>
          </div>
        )}
        <p className="mt-1 text-[12px] text-ink-2">{q || isFree ? null : focusStep.objective}</p>
      </div>

      <div className="progress-line" aria-hidden>{ch.steps.map((s, i) =>
        <i key={s.id} data-done={isFree ? progress.checkpoints.includes(s.id) : i < progress.step || (i === progress.step && progress.stepDone)} data-active={s.id === focusStep.id} />
      )}</div>
      <div ref={taskBody} className="min-h-0 flex-1 overflow-auto px-4 py-3">
        {drilling && <div className="callout callout-warn mb-3">正在演练。退出副本即可继续剧情。<button className="btn btn-sm mt-1" onClick={() => useGame.getState().toggleSidebar(true)}>查看演练</button></div>}
        {isFree && (
          <div className="card mb-2">
            <div className="mb-1 text-[12px] font-semibold">验收条件（顺序随意，允许不同的合理路径）</div>
            <ul className="space-y-1">
              {ch.steps.map((s) => {
                const done = progress.checkpoints.includes(s.id);
                return (
                  <li key={s.id} className={`flex items-start gap-1.5 text-[12.5px] ${done ? 'text-ink-3 line-through' : 'text-ink'}`}>
                    <span className={`mt-0.5 ${done ? 'text-olive' : 'text-ink-3'}`}>{done ? <Check size={13} /> : <Lock size={11} className="mt-1" />}</span>
                    <span>{s.task}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <AnimatePresence initial={false}>
          {!(progress.chapter === 0 && progress.step === 0) && lines.map((l, i) => (
            <motion.div key={`${step.id}-${i}`} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`mb-2 flex gap-2 ${i === lines.length - 1 ? '' : 'opacity-80'}`}>
              <Avatar who={l.who} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-ink-3">{NAMES[l.who]}</div>
                <div className="rounded-lg rounded-tl-sm bg-white px-2.5 py-1.5 text-[13px] shadow-sm">{l.text}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {hasMoreLines && (
          <button type="button" className="btn btn-primary mb-2" disabled={drilling} onClick={continueStory}>
            继续 <ChevronRight size={14} />
          </button>
        )}

        {!isFree && (
          <div className="card task-note">
            <div className="mb-1 text-[12px] font-semibold tracking-wide text-accent-dark">要做的事</div>
            <p className="leading-relaxed">{step.task}</p>
            {openLinks.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {openLinks.map((id) => (
                  <button key={id} type="button" className="chip" onClick={() => openWindow(id)}>
                    <ExternalLink size={11} /> 打开{WINDOW_META[id].title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {q && !(progress.stepDone && qAnswered && !isFree && (step.animation === 'push' || step.animation === 'pull')) && (
          <div className="card mt-2">
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-amber">{q.allowAny ? '先猜一下（没有惩罚）' : '想一想'}</div>
            <p className="mb-2 text-[13px] font-medium">{q.prompt}</p>
            {!qAnswered ? (
              <div className="flex flex-col gap-1.5">
                {q.options.map((o, i) => (
                  <button key={o} type="button" className="btn justify-start" disabled={drilling} onClick={() => answerQ(q.id, i)}>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-paper-3 text-[11px]">{String.fromCharCode(65 + i)}</span>
                    {o}
                  </button>
                ))}
              </div>
            ) : (
              <div className="callout callout-info">{q.explain}</div>
            )}
          </div>
        )}

        {step.syncDrill && !drilling && <SyncDrill key={step.id} need={step.syncDrill} />}

        {feedback && (
          <div className={`callout mt-2 ${feedback.kind === 'success' ? 'callout-ok' : feedback.kind === 'wrong' ? 'callout-warn' : 'callout-info'}`} role="status">
            {feedback.kind === 'success' ? '✓ ' : feedback.kind === 'wrong' ? '换种做法：' : ''}
            {feedback.text}
            {feedback.kind === 'success' && focusStep.animation && unlocked.includes('encyclopedia') && (
              <button type="button" className="btn btn-sm ml-2" onClick={() => openWindow('encyclopedia')} data-testid="replay-animation">
                去图鉴看动画
              </button>
            )}
          </div>
        )}

        {!isFree && progress.stepDone && !hasMoreLines && (
          <button type="button" className="btn btn-primary mt-2 w-full" disabled={drilling} onClick={continueStory}>
            {progress.step + 1 >= ch.steps.length ? '查看本章总结' : '进入下一步'} <ChevronRight size={14} />
          </button>
        )}
        {isFree && progress.checkpoints.length >= ch.steps.length && (
          <button type="button" className="btn btn-primary mt-2 w-full" onClick={() => openModal('report')}>
            查看能力报告
          </button>
        )}

        <div className="mt-3">
          <button type="button" className="chip" onClick={revealHint} disabled={progress.hints >= 3}>
            <Lightbulb size={12} /> 需要提示？({progress.hints}/3)
          </button>
          <div className="mt-1.5 space-y-1">
            {focusStep.hints.slice(0, progress.hints).map((h, i) => (
              <div key={i} className="rounded-md bg-amber-soft px-2 py-1 text-[12px]">
                <span className="mr-1 font-semibold text-amber">提示 {i + 1}</span>
                {h}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-paper-2 px-3 py-2 text-[11.5px]">
        <div className="flex flex-wrap gap-1">
          <button type="button" className="btn btn-sm" onClick={rewind} disabled={!history.length || drilling} title="教学用时间回溯：真实 Git 没有这个按钮">
            <RotateCcw size={12} /> 回到上一步
          </button>
          <button type="button" className="btn btn-sm" onClick={restart} title="从章首快照重新开始本章">
            重开本章
          </button>

        </div>
        <p className="mt-1 text-ink-3">仅在游戏里可以回溯和重开。</p>
        {chat.length > 0 && <span className="sr-only">对话记录在 AI 聊天窗口</span>}
      </div>
    </aside>
  );
}
