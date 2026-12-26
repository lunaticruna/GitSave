import type { ReactNode } from 'react';
import { X, AppWindow, Bot, FilePenLine, FolderOpen, Archive, GitFork, Cloud, BookOpen, Target, Printer } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useGame } from '@/store/game';
import type { WindowId } from '@/curriculum';
import { useSetting } from '../utils';

export const WINDOW_META: Record<WindowId, { title: string; short: string; icon: ReactNode; real: string }> = {
  preview: { title: '待办应用预览', short: '预览', icon: <AppWindow size={16} aria-hidden />, real: 'Preview' },
  chat: { title: 'AI 助手', short: 'AI', icon: <Bot size={16} aria-hidden />, real: 'AI Chat' },
  editor: { title: '编辑器', short: '编辑器', icon: <FilePenLine size={16} aria-hidden />, real: 'Editor' },
  explorer: { title: '文件管理器', short: '文件', icon: <FolderOpen size={16} aria-hidden />, real: 'File Explorer' },
  git: { title: '存档管理器', short: '存档', icon: <Archive size={16} aria-hidden />, real: 'GitHub Desktop' },
  history: { title: '历史图', short: '历史', icon: <GitFork size={16} aria-hidden />, real: 'History' },
  github: { title: 'GitHub 网页', short: 'GitHub', icon: <Cloud size={16} aria-hidden />, real: 'GitHub' },
  encyclopedia: { title: '图鉴', short: '图鉴', icon: <BookOpen size={16} aria-hidden />, real: 'Glossary' },
  quiz: { title: '辨析练习', short: '练习', icon: <Target size={16} aria-hidden />, real: 'Quiz' },
  cheatsheet: { title: '速查表', short: '速查表', icon: <Printer size={16} aria-hidden />, real: 'Cheat Sheet' },
};

export function Window({ id, children, toolbar, actions, className }: { id: WindowId; children: ReactNode; toolbar?: ReactNode; actions?: ReactNode; className?: string }) {
  const focused = useGame((s) => s.focused === id);
  const close = useGame((s) => s.closeWindow);
  const mode = useSetting('uiMode');
  const reduce = useReducedMotion();
  const meta = WINDOW_META[id];
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      className={`window h-full w-full ${focused ? 'window-focused' : ''} ${className ?? ''}`}
      aria-label={meta.title}
      data-window={id}
    >
      <header className="win-title">
        <span className="shrink-0 text-accent-dark">{meta.icon}</span>
        <span className="truncate">{mode === 'real' ? meta.real : mode === 'bilingual' ? `${meta.title} · ${meta.real}` : meta.title}</span>
        {toolbar && <div className="win-tools flex min-w-0 flex-wrap items-center gap-1">{toolbar}</div>}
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
