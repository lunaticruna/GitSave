// 简化版 .gitignore 匹配：支持精确名、目录（末尾 /）、通配符 * ?、根锚定（开头 /）。
// 不支持否定规则（!）与复杂 glob，遇到时不匹配（调用方可在界面解释限制）。

export function parseIgnore(content: string | undefined): string[] {
  if (!content) return [];
  return content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
}

function globToRe(g: string): RegExp {
  const esc = g
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0000/g, '.*');
  return new RegExp('^' + esc + '$');
}

export function isIgnored(path: string, patterns: string[]): boolean {
  const segs = path.split('/');
  for (const raw of patterns) {
    if (raw.startsWith('!')) continue;
    let p = raw;
    let dirOnly = false;
    let anchored = false;
    if (p.endsWith('/')) {
      dirOnly = true;
      p = p.slice(0, -1);
    }
    if (p.startsWith('\\#') || p.startsWith('\\!')) p = p.slice(1);
    if (p.startsWith('/')) {
      anchored = true;
      p = p.slice(1);
    }
    if (!p) continue;
    const re = globToRe(p);
    const targets: string[] = [];
    if (dirOnly) {
      for (let i = 0; i < segs.length - 1; i++) targets.push(segs.slice(0, i + 1).join('/'));
    } else if (anchored || p.includes('/')) {
      targets.push(path);
    } else {
      targets.push(path);
      for (const s of segs.slice(0, -1)) targets.push(s);
    }
    if (targets.some((t) => re.test(t))) return true;
  }
  return false;
}
