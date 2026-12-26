import { useState, type ReactNode } from 'react';
import { TERMS, termLabel, type TermKey } from '@/data/labels';
import { useSetting } from '../utils';

/** 三种语言模式下的术语：
 * 新手 → 生活语言；中英对照 → 中文 · English；真实软件 → 英文按钮，ⓘ 可点击查看中文解释。
 * 作为按钮文字使用时（as="span"），点击文字执行外层动作，只有 ⓘ 会弹出解释，不会吞掉点击。 */
export function Term({ k, branch, as: Tag = 'span', className, children }: { k: TermKey; branch?: string; as?: 'span' | 'button'; className?: string; children?: ReactNode }) {
  const mode = useSetting('uiMode');
  const [open, setOpen] = useState(false);
  const label = termLabel(k, mode, branch);
  const text = children ?? label;
  if (mode !== 'real') {
    return Tag === 'button' ? (
      <button type="button" className={className}>
        {text}
      </button>
    ) : (
      <span className={className}>{text}</span>
    );
  }
  const t = TERMS[k];
  const info = (
    <span
      className="term-info"
      role="button"
      tabIndex={0}
      aria-label={`中文解释：${t.en}`}
      aria-expanded={open}
      onClick={(e) => {
        e.stopPropagation();
        setOpen((o) => !o);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }
      }}
    >
      ⓘ
    </span>
  );
  const pop = open ? (
    <span className="term-pop" role="tooltip">
      <strong className="text-accent-dark">{t.en}</strong> · {t.novice}
      <br />
      {t.explain}
    </span>
  ) : null;
  if (Tag === 'button') {
    return (
      <span className={`relative inline-flex ${className ?? ''}`}>
        <button type="button" className="term-real" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={t.explain}>
          {text} {info}
        </button>
        {pop}
      </span>
    );
  }
  return (
    <span className={`relative inline-flex ${className ?? ''}`} title={t.explain}>
      <span className="term-real">
        {text} {info}
      </span>
      {pop}
    </span>
  );
}

/** 新手模式下用生活语言，真实模式下用英文；中英对照两者都显示 */
export function Say({ zh, en }: { zh: string; en: string }) {
  const mode = useSetting('uiMode');
  if (mode === 'novice') return <>{zh}</>;
  if (mode === 'bilingual')
    return (
      <>
        {zh} <span className="text-ink-3">· {en}</span>
      </>
    );
  return <span className="font-medium text-accent-dark">{en}</span>;
}
