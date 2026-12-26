import { useState } from 'react';
import { Shuffle, FlaskConical, Check, X, Trophy } from 'lucide-react';
import { Window } from '../ui/Window';
import { useGame } from '@/store/game';
import { randomQuestions, type QuizQuestion } from '@/data/quiz';
import { GLOSSARY_MAP } from '@/data/glossary';
import { SCENARIOS } from '@/curriculum';

const PAIRS = ['Save / Commit', 'Commit / Push', 'Push / Pull', 'Fetch / Pull', 'Clone / Pull', 'Branch / Fork', 'Merge / Rebase', 'Pull / Pull Request', 'Issue / Pull Request', 'Restore / Revert', 'Commit / Release'];

export function QuizWindow() {
  const quiz = useGame((s) => s.quiz);
  const answer = useGame((s) => s.quizAnswer);
  const startScenario = useGame((s) => s.startScenario);
  const [history, setHistory] = useState<string[]>([]);
  const [q, setQ] = useState<QuizQuestion | null>(() => randomQuestions(1, [])[0]);
  const [choice, setChoice] = useState<number | null>(null);

  const next = () => {
    const n = randomQuestions(1, [q?.id ?? '', ...history])[0];
    setHistory((h) => [q?.id ?? '', ...h].slice(0, 6));
    setQ(n);
    setChoice(null);
  };
  const pick = (i: number) => {
    if (!q || choice !== null) return;
    setChoice(i);
    answer(q.id, i === q.answer);
  };
  const cardA = q ? GLOSSARY_MAP[q.options[0].split(' ')[0].toLowerCase()] ?? GLOSSARY_MAP[q.options[0].toLowerCase()] : null;

  return (
    <Window id="quiz" toolbar={<span className="text-[11.5px] text-ink-3">随机辨析：每题都能进沙盒实际操作验证</span>}>
      <div className="flex h-full min-h-[420px] flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <Trophy size={14} className="text-amber" />
          <span>
            已答 {quiz.answered} 题 · 答对 {quiz.correct} 题{quiz.answered ? `（${Math.round((quiz.correct / quiz.answered) * 100)}%）` : ''}
          </span>
          <span className="text-ink-3">覆盖：{PAIRS.join(' · ')}</span>
        </div>
        {q && (
          <div className="card" data-testid="quiz-question">
            <div className="mb-1 text-[11px] font-semibold tracking-wide text-accent-dark">场景</div>
            <p className="mb-3 text-[14px] font-medium">{q.question}</p>
            <div className="grid gap-2 md:grid-cols-2">
              {q.options.map((o, i) => {
                const isAnswer = i === q.answer;
                const picked = i === choice;
                const cls = choice === null ? 'hover:border-accent/60' : isAnswer ? 'border-olive bg-olive-soft' : picked ? 'border-rose bg-rose-soft' : 'opacity-60';
                return (
                  <button key={o} type="button" className={`card flex items-center gap-2 text-left text-[13.5px] ${cls}`} onClick={() => pick(i)} disabled={choice !== null} data-testid={`quiz-option-${i}`}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-paper-3 text-[12px]">{String.fromCharCode(65 + i)}</span>
                    <span className="flex-1">{o}</span>
                    {choice !== null && isAnswer && <Check size={16} className="text-olive" />}
                    {picked && !isAnswer && <X size={16} className="text-rose" />}
                  </button>
                );
              })}
            </div>
            {choice !== null && (
              <div className={`callout mt-3 ${choice === q.answer ? 'callout-ok' : 'callout-warn'}`} data-testid="quiz-explain">
                {choice === q.answer ? '✓ 答对了。' : `✗ 你选了「${q.options[choice]}」。正确的是「${q.options[q.answer]}」。`}
                <br />
                {q.explain}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={next}>
            <Shuffle size={13} /> 下一题（随机）
          </button>
          {q && (
            <button type="button" className="btn btn-primary" onClick={() => startScenario(q.scenario)} data-testid="quiz-verify">
              <FlaskConical size={13} /> 去沙盒实际操作验证
            </button>
          )}
        </div>
        <div className="text-[11.5px] text-ink-3">
          沙盒会为这道题准备一个真实状态：{q ? SCENARIOS[q.scenario]?.title : ''}。完成目标后回到章节地图继续剧情。
        </div>
        {cardA ? <span className="sr-only">{cardA.when}</span> : null}
      </div>
    </Window>
  );
}
