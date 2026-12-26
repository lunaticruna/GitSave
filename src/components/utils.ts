import { useMemo } from 'react';
import { useGame } from '@/store/game';
import type { World } from '@/engine/types';
import { predict, type Prediction } from '@/engine/predictor';

/** 当前生效的世界：演练中返回演练副本 */
export function useActiveWorld(): World {
  const drill = useGame((s) => s.drill);
  const world = useGame((s) => s.world);
  return drill ? drill.world : world;
}

export function useActive(): World {
  return useActiveWorld();
}

export function usePrediction(): Prediction {
  const w = useActiveWorld();
  return useMemo(() => predict(w), [w]);
}

export function useSetting<T extends keyof ReturnType<typeof useGame.getState>['settings']>(key: T) {
  return useGame((s) => s.settings[key]);
}

export const fmtCommit = (c: { seq: number; message: string } | null | undefined) => (c ? `#${c.seq}「${c.message}」` : '（没有存档）');

export const shortHash = (id: string) => id.slice(0, 6);

export const AUTHOR_NAME: Record<string, string> = { player: '你', ai: 'AI 助手', friend: '朋友' };

export const FILE_ICON: Record<string, string> = {
  html: '🌐',
  css: '🎨',
  js: '📜',
  md: '📘',
  txt: '📝',
  env: '🔑',
  local: '🔑',
};

export function fileIcon(name: string): string {
  if (name === '.gitignore') return '🚫';
  if (name.startsWith('.env')) return '🔑';
  const ext = name.split('.').pop() ?? '';
  return FILE_ICON[ext] ?? '📄';
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

export function timeLabel(clock: number): string {
  const h = 9 + Math.floor(clock / 60) % 9;
  const m = Math.floor(clock % 60);
  return `${pad2(h)}:${pad2(m)}`;
}
