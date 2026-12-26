import { test, expect } from '@playwright/test';
import { advance, enterChapter, expectToast, readAll } from './helpers';

test('第 11 章：删除按钮真的会报错（可被验收记录捕获）→ Revert', async ({ page }) => {
  await page.goto('./');
  await enterChapter(page, 'ch11');
  const git = page.getByRole('region', { name: '存档管理器' });
  await expect(git).toBeVisible();
  // s1：只放弃 style.css
  await git.getByTestId('diff-style.css').click();
  await expect(page.getByTestId('diff-modal')).toContainText('display: none');
  await page.getByTestId('diff-modal').getByRole('button', { name: '关闭', exact: true }).first().click();
  const row = git.getByTestId('changes-list').locator('[data-file="style.css"]');
  await row.hover();
  await git.getByTestId('discard-style.css').click();
  await page.getByRole('dialog').getByRole('button', { name: '放弃修改' }).click();
  await expectToast(page, 'style.css 回到了上次存档的样子');
  await advance(page);
  // s2：运行应用，点删除会报错 → 记录失败 → Revert
  await page.getByRole('region', { name: '待办应用预览' }).getByRole('button', { name: '运行应用' }).click();
  const frame = page.frameLocator('iframe[title="待办应用预览"]');
  await frame.getByPlaceholder('今天要做什么？').fill('一条会被误删的任务');
  await frame.getByRole('button', { name: '添加' }).click();
  await frame.getByRole('button', { name: '删除' }).click();
  await expect(page.getByRole('alert')).toContainText('removeTodo is not defined');
  await expect(page.getByText('✗ 测试失败').first()).toBeVisible();
  await advance(page);
  const history = page.getByRole('region', { name: '历史图' });
  await history.getByTestId('node-5').click();
  await expect(history.getByTestId('commit-detail')).toContainText('删除按钮改成红色');
  await history.getByTestId('revert-button').click();
  await page.getByRole('dialog').getByRole('button', { name: '创建抵消存档' }).click();
  await expectToast(page, '旧记录仍在');
  // 抵消存档出现在历史末尾，旧记录仍在
  await expect(git.getByTestId('history-list')).toContainText('Revert "删除按钮改成红色"');
  await expect(git.getByTestId('history-list')).toContainText('删除按钮改成红色');
  await history.getByTestId('node-6').click();
  await expect(history.getByTestId('commit-detail')).toContainText('Revert "删除按钮改成红色"');
  await advance(page);
});

test('第 10 章：推送被拒 → 拉取冲突（未合并文件不能被勾选）→ 决定 → 完成合并', async ({ page }) => {
  await page.goto('./');
  await enterChapter(page, 'ch10');
  const m = await page.evaluate(() => JSON.parse(localStorage.getItem('gitsave-save-v1') ?? '{}').state.world.machines.home.repo.worktree['index.html']);
  const editor = page.getByRole('region', { name: '编辑器' });
  await editor.getByRole('button', { name: /index.html/ }).first().click();
  await page.getByTestId('editor-textarea').fill(m.replace('<h1 id="app-title">待办清单</h1>', '<h1 id="app-title">我的小计划</h1>'));
  await editor.getByRole('button', { name: /^保存/ }).click();
  const git = page.getByRole('region', { name: '存档管理器' });
  await git.getByTestId('stage-index.html').check();
  await git.getByTestId('commit-summary').fill('标题改为我的小计划');
  await git.getByTestId('commit-button').click();
  await readAll(page);
  await advance(page);
  await git.getByRole('button', { name: /上传到云端/ }).click();
  await expectToast(page, '推送被拒绝');
  await git.getByRole('button', { name: /取回并合并/ }).click();
  await expect(page.getByTestId('conflict-banner')).toContainText('需要你决定');
  await expect(git.getByTestId('stage-index.html')).toBeDisabled();
  await expect(git.getByTestId('changes-list').locator('[data-file="index.html"]')).toHaveAttribute('data-status', /冲突待解决/);
  await readAll(page);
  await advance(page);
  await git.getByTestId('resolve-index.html').click();
  await expect(page.getByTestId('conflict-resolver')).toContainText('<<<<<<< HEAD');
  await page.getByTestId('keep-ours-index.html').click();
  await page.getByTestId('conflict-done').click();
  await readAll(page);
  await advance(page);
  await git.getByTestId('continue-merge').click();
  await expectToast(page, '合并完成');
  await page.getByRole('region', { name: '待办应用预览' }).getByRole('button', { name: '运行应用' }).click();
  await expect(page.frameLocator('iframe[title="待办应用预览"]').getByRole('heading', { name: '我的小计划' })).toBeVisible();
});
