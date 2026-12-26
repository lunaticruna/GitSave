import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { Window } from '../ui/Window';
import { useActiveWorld } from '../utils';
import { useGame } from '@/store/game';
import { Avatar, NAMES } from '../ui/Avatar';
import { AI_PROMPTS } from '@/curriculum/prompts';
import { timeLabel } from '../utils';

export function ChatWindow() {
  const w = useActiveWorld();
  const aiRequest = useGame((s) => s.aiRequest);
  const send = useGame((s) => s.chat);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const messages = w.chat.filter((m) => m.text.trim());
  const offers = w.aiOffers.map((id) => AI_PROMPTS[id]).filter(Boolean);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  return (
    <Window id="chat">
      <div className="flex h-full min-h-[320px] flex-col">
        <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          {messages.length === 0 && <div className="text-[12px] text-ink-3">和 AI 助手聊聊，或者点下面的建议。</div>}
          {messages.map((m) => (
            <div key={m.id} className={`flex gap-2 ${m.who === 'player' ? 'flex-row-reverse' : ''}`}>
              <Avatar who={m.who} />
              <div className={`max-w-[85%] ${m.who === 'player' ? 'text-right' : ''}`}>
                <div className="mb-0.5 text-[10.5px] text-ink-3">
                  {NAMES[m.who]} · {timeLabel(m.time)}
                </div>
                <div className={`inline-block rounded-xl px-3 py-1.5 text-left text-[13px] shadow-sm ${m.who === 'ai' ? 'rounded-tl-sm bg-accent-soft text-ink' : m.who === 'friend' ? 'rounded-tl-sm bg-amber-soft text-ink' : m.who === 'guide' ? 'rounded-tl-sm bg-olive-soft text-ink' : 'rounded-tr-sm bg-ink text-white'}`}>{m.text}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="shrink-0 border-t border-paper-2 bg-paper-2/40 p-2">
          {offers.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1">
              {offers.map((p) => (
                <button key={p.id} type="button" className="chip" onClick={() => aiRequest(p.id)} title="把这句话发给 AI">
                  <Sparkles size={11} /> {p.label}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
              setText('');
            }}
          >
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="对 AI 说点什么…（也可以点上面的建议）" aria-label="对 AI 说" />
            <button type="submit" className="btn btn-primary btn-icon" aria-label="发送">
              <Send size={14} />
            </button>
          </form>
        </div>
      </div>
    </Window>
  );
}
