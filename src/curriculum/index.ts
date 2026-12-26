import type { ChapterDef } from './types';
import { PROLOGUE, CH01, CH02, CH03, CH04 } from './chapters/chapters-a';
import { CH05, CH06, CH07, CH08, CH09 } from './chapters/chapters-b';
import { CH10, CH11, CH12, CH13, GRADUATION } from './chapters/chapters-c';

export const CHAPTERS: ChapterDef[] = [PROLOGUE, CH01, CH02, CH03, CH04, CH05, CH06, CH07, CH08, CH09, CH10, CH11, CH12, CH13, GRADUATION];

export const CHAPTER_INDEX: Record<string, number> = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i]));

export { PROLOGUE, CH01, CH02, CH03, CH04, CH05, CH06, CH07, CH08, CH09, CH10, CH11, CH12, CH13, GRADUATION };
export * from './types';
export { C, T } from './cond';
export { AI_PROMPTS } from './prompts';
export { SCENARIOS, SCENARIO_LIST, DRILL_CHALLENGE } from './scenarios';
