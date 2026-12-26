import { useMemo, useState } from 'react';
import { Search, Lock, Terminal, Play, Check } from 'lucide-react';
import { Window } from '../ui/Window';
import { useGame } from '@/store/game';
import { GLOSSARY, BONUS_SCENARIOS, type GlossaryCard, type AnimKind } from '@/data/glossary';
import { motion, useReducedMotion } from 'motion/react';

const ZONES = [
  { id: 'worktree', label: '工作台', x: 50 },
  { id: 'stage', label: '准备区', x: 150 },
  { id: 'history', label: '本地历史', x: 250 },
  { id: 'tracking', label: '上次查到的云端', x: 350 },
  { id: 'cloud', label: 'GitHub 云端', x: 450 },
];
const zx = (id: string) => ZONES.find((z) => z.id === id)?.x ?? 50;

const ANIM: Record<AnimKind, { path: string[]; note: string } | null> = {
  none: null,
  save: { path: ['worktree', 'worktree'], note: '保存：编辑器 → 工作台文件。历史不变。' },
  stage: { path: ['worktree', 'stage'], note: 'Stage：把所选内容的当前版本放进准备区。' },
  commit: { path: ['stage', 'history'], note: 'Commit：准备区快照成为本地历史节点。云端不动。' },
  push: { path: ['history', 'cloud'], note: 'Push：提交副本向上送到云端。电脑里原件仍在。' },
  fetch: { path: ['cloud', 'tracking'], note: 'Fetch：只更新“上次查到的云端情况”。工作台不动。' },
  pull: { path: ['cloud', 'tracking', 'history', 'worktree'], note: 'Pull：先 Fetch，再整合到当前路线和工作台。' },
  clone: { path: ['cloud', 'history', 'worktree'], note: 'Clone：整个项目和历史下载到这台电脑。' },
  publish: { path: ['history', 'cloud'], note: 'Publish：第一次把项目推到 GitHub，建立云端副本。' },
  branch: { path: ['history', 'history'], note: 'Branch：从同一个存档出发增加一条路线标记。' },
  merge: { path: ['history', 'history'], note: 'Merge：把另一条路线的成果带进当前路线；两边都有进展时多一个汇合点。' },
  rebase: { path: ['history', 'history'], note: 'Rebase：把自己的提交依次放到新起点，得到新编号。' },
  revert: { path: ['history', 'history'], note: 'Revert：末尾追加一个抵消存档，旧记录仍在。' },
  restore: { path: ['history', 'worktree'], note: 'Restore / Discard：工作台文件恢复成存档里的样子。' },
  stash: { path: ['worktree', 'worktree'], note: 'Stash：把修改临时收起，稍后取回。' },
  pr: { path: ['cloud', 'cloud'], note: 'Pull Request：请维护者验收并合并（在云端完成）。' },
  issue: { path: ['cloud', 'cloud'], note: 'Issue：GitHub 上的委托单，不会自动改代码。' },
  conflict: { path: ['worktree', 'worktree'], note: 'Conflict：两边改了同一个地方，需要你决定。' },
  fork: { path: ['cloud', 'cloud'], note: 'Fork：在自己账号下建立仓库副本。' },
  tag: { path: ['history', 'history'], note: 'Tag：给重要存档贴一个固定名字。' },
  release: { path: ['cloud', 'cloud'], note: 'Release：围绕版本向用户发布说明和下载包（GitHub 功能）。' },
  diff: { path: ['worktree', 'worktree'], note: 'Diff：带 − 的是旧内容，带 + 的是新内容。' },
  gitignore: { path: ['worktree', 'worktree'], note: '.gitignore：让指定文件不进入准备区和存档。' },
  tracking: { path: ['cloud', 'tracking'], note: '远程跟踪引用：上次 Fetch/Pull/Push 时云端路线的位置。' },
};

function CardAnim({ kind }: { kind: AnimKind }) {
  const [run, setRun] = useState(0);
  const reduce = useReducedMotion();
  const a = ANIM[kind];
  if (!a) return null;
  return (
    <div className="rounded-md bg-paper-2/50 p-2" data-testid={`anim-${kind}`}>
      <svg width="500" height="70" viewBox="0 0 500 70" className="w-full">
        {ZONES.map((z, i) => (
          <g key={z.id}>
            <rect x={z.x - 40} y={22} width={80} height={30} rx={8} fill={z.id === 'cloud' ? '#e3edf8' : z.id === 'tracking' ? '#fff' : '#fff'} stroke={z.id === 'cloud' ? '#3b82c4' : z.id === 'tracking' ? '#0f8b8d' : '#ddd5c4'} strokeDasharray={z.id === 'tracking' ? '3 2' : undefined} />
            <text x={z.x} y={41} textAnchor="middle" fontSize={10} fill="#2b2f36">
              {z.label}
            </text>
            {i < ZONES.length - 1 && (
              <text x={(z.x + ZONES[i + 1].x) / 2} y={41} textAnchor="middle" fontSize={11} fill="#8a919c">
                {z.id === 'tracking' ? '⇅' : '→'}
              </text>
            )}
          </g>
        ))}
        {run > 0 && !reduce && (
          <motion.circle r={7} fill="#0f8b8d" initial={{ cx: zx(a.path[0]), cy: 37 }} animate={{ cx: a.path.map((p) => zx(p)), cy: 37 }} transition={{ duration: 0.6 * a.path.length, times: a.path.map((_, i) => i / (a.path.length - 1 || 1)), repeat: 1 }} key={run} />
        )}
        {run > 0 && reduce && <circle r={7} fill="#0f8b8d" cx={zx(a.path[a.path.length - 1])} cy={37} />}
      </svg>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-ink-2">{a.note}</span>
        <button type="button" className="btn btn-sm" onClick={() => setRun((r) => r + 1)}>
          <Play size={11} /> 重播动画
        </button>
      </div>
    </div>
  );
}

function CardDetail({ card, onClose }: { card: GlossaryCard; onClose: () => void }) {
  const go = (id: string) => {
    const el = document.querySelector(`[data-card="${id}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      (el as HTMLElement).click();
    }
  };
  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-ink/30 p-4" role="dialog" aria-modal="true" aria-label={card.en} onClick={onClose}>
      <div className="card max-h-[90vh] w-full max-w-2xl overflow-auto shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="glossary-detail">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[18px] font-bold">
              {card.full && card.full !== card.en ? `${card.en}（${card.full}）` : card.en}
            </h3>
            <div className="text-[13px] text-ink-2">
              常见中文名：{card.zh} · 生活别名：{card.alias}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>
        <CardAnim kind={card.anim} />
        <dl className="mt-3 grid grid-cols-[90px_1fr] gap-y-1.5 text-[13px]">
          <dt className="font-semibold text-ink-2">何时用</dt>
          <dd>{card.when}</dd>
          <dt className="font-semibold text-ink-2">影响范围</dt>
          <dd>{card.scope}</dd>
          <dt className="font-semibold text-ink-2">容易混淆</dt>
          <dd>
            {card.confusedWith.length === 0 ? '—' : card.confusedWith.map((c) => (
              <div key={c.id} className="mb-1">
                <button type="button" className="chip mr-1" onClick={() => go(c.id)}>
                  {GLOSSARY.find((x) => x.id === c.id)?.en ?? c.id}
                </button>
                {c.why}
              </div>
            ))}
          </dd>
          <dt className="font-semibold text-ink-2">真实入口</dt>
          <dd>
            <div>
              <strong>GitHub Desktop：</strong>
              {card.desktop}
            </div>
            <div>
              <strong>GitHub 网页：</strong>
              {card.web}
            </div>
          </dd>
        </dl>
        {card.commands.length > 0 && (
          <details className="mt-2 rounded-md bg-ink px-3 py-2 text-ink">
            <summary className="cursor-pointer text-[12.5px] font-semibold text-white">
              <Terminal size={12} className="mr-1 inline" /> 程序员会怎么做（不要求背诵或使用终端）
            </summary>
            <ul className="mt-1 space-y-0.5 font-mono text-[12px] text-accent-soft">
              {card.commands.map((cmd) => (
                <li key={cmd}>$ {cmd}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="mt-2 text-[11.5px] text-ink-3">在「{card.chapter}」解锁。网页专属操作（Issue / Pull Request / Fork / Release）没有对应的 Git 命令。</div>
      </div>
    </div>
  );
}

export function EncyclopediaWindow() {
  const concepts = useGame((s) => s.concepts);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const unlock = (id: string) => useGame.setState((s) => ({ concepts: s.concepts.includes(id) ? s.concepts : [...s.concepts, id] }));
  const list = useMemo(() => GLOSSARY.filter((c) => (filter === 'unlocked' ? concepts.includes(c.id) : filter === 'locked' ? !concepts.includes(c.id) : true)).filter((c) => !q || [c.en, c.full, c.zh, c.alias, c.when].join(' ').toLowerCase().includes(q.toLowerCase())), [q, filter, concepts]);
  const openCard = open ? GLOSSARY.find((c) => c.id === open) : null;
  const bonusLocked = BONUS_SCENARIOS.filter((b) => !concepts.includes(b.card));
  return (
    <Window id="encyclopedia">
      <div className="flex h-full min-h-[420px] flex-col p-2">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Search size={14} className="text-ink-3" />
          <input className="input max-w-[260px]" placeholder="搜索：Commit、提交、存档、Push…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜索图鉴" data-testid="glossary-search" />
          <div className="flex rounded-md border border-paper-3 bg-white p-0.5 text-[12px]" role="group" aria-label="筛选">
            {(['all', 'unlocked', 'locked'] as const).map((f) => (
              <button key={f} type="button" className={`rounded px-2 py-0.5 ${filter === f ? 'bg-accent text-white' : 'text-ink-2'}`} onClick={() => setFilter(f)}>
                {f === 'all' ? '全部' : f === 'unlocked' ? `已解锁 ${concepts.length}` : '未解锁'}
              </button>
            ))}
          </div>
          <span className="text-[11.5px] text-ink-3">随剧情解锁；随时可搜索、重播动画。</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4" data-testid="glossary-grid">
            {list.map((c) => {
              const unlocked = concepts.includes(c.id);
              return (
                <button key={c.id} type="button" data-card={c.id} data-testid={`card-${c.id}`} className={`card text-left transition-colors ${unlocked ? 'hover:border-accent/60' : 'opacity-70'}`} onClick={() => setOpen(unlocked ? c.id : null)} title={unlocked ? c.when : `在「${c.chapter}」解锁`}>
                  <div className="flex items-center gap-1.5">
                    {unlocked ? <Check size={13} className="text-olive" /> : <Lock size={12} className="text-ink-3" />}
                    <span className="truncate text-[13px] font-semibold">{unlocked ? c.en : '？？？'}</span>
                  </div>
                  <div className="text-[11.5px] text-ink-2">{unlocked ? `${c.zh} · ${c.alias}` : `在「${c.chapter}」解锁`}</div>
                </button>
              );
            })}
          </div>
          {list.length === 0 && <div className="py-6 text-center text-[12.5px] text-ink-3">没有匹配的卡片。</div>}
          {bonusLocked.length > 0 && (
            <div className="mt-3">
              <div className="mb-1 text-[12px] font-semibold">补充卡片：用小场景解锁</div>
              <div className="grid gap-2 md:grid-cols-3">
                {BONUS_SCENARIOS.map((b) => (
                  <div key={b.card} className="card flex flex-col gap-1" data-testid={`bonus-${b.card}`}>
                    <div className="text-[12.5px] font-semibold">{b.title}</div>
                    <p className="text-[12px] text-ink-2">{b.text}</p>
                    {concepts.includes(b.card) ? (
                      <span className="text-[12px] text-olive">✓ 已解锁 {GLOSSARY.find((c) => c.id === b.card)?.en}</span>
                    ) : (
                      <button type="button" className="btn btn-sm self-start" onClick={() => unlock(b.card)}>
                        我读懂了，解锁卡片
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {openCard && <CardDetail card={openCard} onClose={() => setOpen(null)} />}
    </Window>
  );
}
