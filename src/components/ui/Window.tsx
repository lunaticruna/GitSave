import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '@/store/game';
import type { WindowId } from '@/curriculum';
import { useSetting } from '../utils';

export const WINDOW_META: Record<WindowId, { title: string; short: string; icon: ReactNode; real: string }> = {
  preview: { title: '待办应用预览', short: '预览', icon: <span>▶</span>, real: 'Preview' },
  chat: { title: 'AI 助手', short: 'AI', icon: <span>🤖</span>, real: 'AI Chat' },
  editor: { title: '编辑器', short: '编辑器', icon: <span>📝</span>, real: 'Editor' },
  explorer: { title: '文件管理器', short: '文件', icon: <span>📁</span>, real: 'File Explorer' },
  git: { title: '存档管理器', short: '存档', icon: <span>🗂️</span>, real: 'GitHub Desktop' },
  history: { title: '历史图', short: '历史', icon: <span>🌳</span>, real: 'History' },
  github: { title: 'GitHub 网页', short: 'GitHub', icon: <span>🐙</span>, real: 'GitHub' },
  encyclopedia: { title: '图鉴', short: '图鉴', icon: <span>📖</span>, real: 'Glossary' },
  quiz: { title: '辨析练习', short: '练习', icon: <span>🎯</span>, real: 'Quiz' },
  cheatsheet: { title: '速查表', short: '速查表', icon: <span>🖨️</span>, real: 'Cheat Sheet' },
};

export function Window({ id, children, toolbar, actions, className }: { id: WindowId; children: ReactNode; toolbar?: ReactNode; actions?: ReactNode; className?: string }) {
  const focused = useGame((s) => s.focused === id);
  const focus = useGame((s) => s.openWindow);
  const close = useGame((s) => s.closeWindow);
  const mode = useSetting('uiMode');
  const reduce = useReducedMotion();
  const meta = WINDOW_META[id];
  return (
    <motion.section
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      className={`window h-full w-full ${focused ? 'window-focused' : ''} ${className ?? ''}`}
      onMouseDown={() => {
        if (!focused) focus(id);
      }}
      aria-label={meta.title}
      data-window={id}
    >
      <header className="win-title">
        <span className="text-[14px] leading-none">{meta.icon}</span>
        <span>{mode === 'real' ? meta.real : mode === 'bilingual' ? `${meta.title} · ${meta.real}` : meta.title}</span>
        {toolbar && <div className="ml-3 flex min-w-0 flex-1 items-center gap-1 overflow-hidden">{toolbar}</div>}
        <div className="win-actions">
          {actions}
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => close(id)} aria-label={`关闭${meta.title}`} title="关闭">
            <X size={14} />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </motion.section>
  );
}
