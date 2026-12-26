import type { FileMap } from './types';

/** 稳定的短哈希（FNV-1a 两个变体），用于提交编号与内容指纹。 */
export function hashStr(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x5bd1e995) >>> 0;
    h2 ^= h2 >>> 15;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 8);
}

export function hashFiles(files: FileMap): string {
  const keys = Object.keys(files).sort();
  return hashStr(keys.map((k) => k + '\u0000' + files[k]).join('\u0001'));
}

export function isEqualFiles(a: FileMap | undefined, b: FileMap | undefined): boolean {
  if (!a || !b) return a === b;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}
