import type { ChatWho } from '@/engine/types';

const COLORS: Record<ChatWho, string> = {
  ai: 'bg-accent text-white',
  friend: 'bg-amber text-white',
  guide: 'bg-olive text-white',
  player: 'bg-ink text-white',
  system: 'bg-ink-3 text-white',
};

export const NAMES: Record<ChatWho, string> = {
  ai: 'AI 助手',
  friend: '朋友',
  guide: '引导',
  player: '你',
  system: '系统',
};

/** 轻量角色头像：圆形底色 + 极简表情 */
export function Avatar({ who, size = 28 }: { who: ChatWho; size?: number }) {
  return (
    <span className={`avatar ${COLORS[who]}`} style={{ width: size, height: size }} aria-label={NAMES[who]}>
      <svg width={size - 10} height={size - 10} viewBox="0 0 20 20" fill="none" aria-hidden>
        {who === 'ai' && (
          <>
            <rect x="3" y="6" width="14" height="10" rx="3" fill="white" opacity="0.9" />
            <circle cx="7.5" cy="11" r="1.3" fill="#0f8b8d" />
            <circle cx="12.5" cy="11" r="1.3" fill="#0f8b8d" />
            <path d="M7 13.5h6" stroke="#0f8b8d" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M10 6V3" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="10" cy="2.5" r="1.3" fill="white" />
          </>
        )}
        {who === 'friend' && (
          <>
            <circle cx="10" cy="10" r="7" fill="white" opacity="0.9" />
            <circle cx="7.5" cy="9" r="1.1" fill="#d98c2b" />
            <circle cx="12.5" cy="9" r="1.1" fill="#d98c2b" />
            <path d="M7 12.5c1 1.2 5 1.2 6 0" stroke="#d98c2b" strokeWidth="1.2" strokeLinecap="round" />
          </>
        )}
        {who === 'guide' && (
          <>
            <circle cx="10" cy="10" r="7" fill="white" opacity="0.9" />
            <path d="M7 10.5l2 2 4-4.5" stroke="#6b8e23" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {(who === 'player' || who === 'system') && (
          <>
            <circle cx="10" cy="7.5" r="3" fill="white" opacity="0.9" />
            <path d="M4.5 16c1-3 4-4 5.5-4s4.5 1 5.5 4" fill="white" opacity="0.9" />
          </>
        )}
      </svg>
    </span>
  );
}
