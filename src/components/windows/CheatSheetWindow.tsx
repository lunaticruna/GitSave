import { Printer } from 'lucide-react';
import { Window } from '../ui/Window';
import { TERMS, type TermKey } from '@/data/labels';

const ROWS: { key: TermKey; when: string; ask: string }[] = [
  { key: 'save', when: '改完文件，想留在电脑里', ask: '只写文件；不进历史、不上传' },
  { key: 'stage', when: '只挑一部分修改进下一个存档', ask: '勾选 = 放进准备区' },
  { key: 'commit', when: '想留一份能找回、能写说明的版本', ask: '只在这台电脑里' },
  { key: 'push', when: '我改好了，让别人能看到', ask: '向上送；被拒先 Pull' },
  { key: 'pull', when: '别人改了，我要最新内容', ask: '向下取并整合；冲突会停' },
  { key: 'fetch', when: '只想看看云端有什么', ask: '工作台不动' },
  { key: 'branch', when: '想试验，不动正式版', ask: '从同一存档出发的新路线' },
  { key: 'switch', when: '换到另一条路线上工作', ask: '工作台随之更新；会覆盖时拒绝' },
  { key: 'merge', when: '两条路线的成果都要', ask: '对方不变；可能多汇合点' },
  { key: 'rebase', when: '让自己的提交排成直线（进阶）', ask: '新编号；共享过的别改写' },
  { key: 'revert', when: '错误的修改已经提交', ask: '追加抵消存档；旧记录仍在' },
  { key: 'restore', when: '未提交的修改是错的', ask: '丢未存档修改；先看 Diff' },
  { key: 'stash', when: '做一半被打断', ask: '默认不收未跟踪文件' },
  { key: 'clone', when: '新电脑第一次拿项目', ask: '只下载存档里有的' },
  { key: 'publish', when: '第一次把项目送上 GitHub', ask: '建立云端副本与 Remote' },
  { key: 'issue', when: '描述缺陷 / 需求 / 改进 / 讨论', ask: '只是记录，不改代码' },
  { key: 'pr', when: '请维护者验收并合并', ask: '不是 Pull；作者不能自批' },
  { key: 'conflict', when: '两边改了同一个地方', ask: '由你决定保留哪一方' },
  { key: 'gitignore', when: '密钥、本地配置不进存档', ask: '已跟踪的需移出跟踪' },
];

export function CheatSheetWindow() {
  return (
    <Window id="cheatsheet" toolbar={<span className="text-[11.5px] text-ink-3">可打印 · 中文速查表</span>}>
      <div className="print-area flex h-full min-h-[420px] flex-col p-3">
        <div className="mb-2 flex items-center justify-between no-print">
          <div className="text-[14px] font-bold">GitSave 中文速查表</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()} data-testid="print-cheatsheet">
            <Printer size={13} /> 打印 / 另存为 PDF
          </button>
        </div>
        <h1 className="text-[18px] font-bold">GitSave 中文速查表</h1>
        <p className="mb-2 text-[12px] text-ink-2">口诀：我改好了，推上去。别人改了，拉回来。只想看看，先检查。</p>
        <table className="w-full border-collapse text-[12px]" data-testid="cheatsheet-table">
          <thead>
            <tr className="bg-paper-2 text-left">
              <th className="border border-paper-3 px-2 py-1">英文</th>
              <th className="border border-paper-3 px-2 py-1">中文</th>
              <th className="border border-paper-3 px-2 py-1">什么时候用</th>
              <th className="border border-paper-3 px-2 py-1">先问自己</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.key}>
                <td className="border border-paper-3 px-2 py-1 font-mono">{TERMS[r.key].real}</td>
                <td className="border border-paper-3 px-2 py-1">{TERMS[r.key].novice}</td>
                <td className="border border-paper-3 px-2 py-1">{r.when}</td>
                <td className="border border-paper-3 px-2 py-1">{r.ask}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2 className="mt-3 text-[14px] font-bold">三种事故分开看</h2>
        <ul className="list-disc pl-5 text-[12px]">
          <li>停电重启：只在编辑器里的输入会丢；已保存的文件、准备区、存档都还在。</li>
          <li>硬盘坏了：只能从云端找回已上传的存档；未提交、未上传、未跟踪、Stash、浏览器数据都找不回。</li>
          <li>AI 改坏：回到最近一次测试通过的存档；最新提交不等于可用。</li>
        </ul>
        <h2 className="mt-3 text-[14px] font-bold">朋友能看到吗？</h2>
        <ul className="list-disc pl-5 text-[12px]">
          <li>网页：看权限、看路线、看云端有没有这个提交。云端有功能分支 ≠ 正式版有该功能。</li>
          <li>他的电脑：看他最后一次 Pull。网页能看到 ≠ 他电脑上的文件已更新。</li>
        </ul>
      </div>
    </Window>
  );
}
