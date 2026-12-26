import { test, expect } from '@playwright/test';
import { advance, readAll, enterChapter, expectToast } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('第 3 章：只提交部分改动（只勾选两份修改），第三份留在工作台；三级提示按需展开', async ({ page }) => {
  await enterChapter(page, 'ch03');
  const chat = page.getByRole('region', { name: 'AI 助手' });
  await chat.getByRole('button', { name: /只看未完成任务/ }).click();
  await advance(page);
  const git = page.getByRole('region', { name: '存档管理器' });
  await git.getByTestId('diff-index.html').click();
  await expect(page.getByTestId('diff-modal')).toContainText('小助手的待办清单');
  await page.getByTestId('diff-modal').getByRole('button', { name: '关闭', exact: true }).first().click();
  await advance(page);
  await expect(git.getByTestId('stage-index.html')).not.toBeChecked();
  await git.getByTestId('stage-app.js').check();
  await git.getByTestId('stage-style.css').check();
  await expect(git.getByTestId('stage-app.js')).toBeChecked();
  await expect(git.getByTestId('stage-index.html')).not.toBeChecked();
  await git.getByTestId('commit-summary').fill('增加只看未完成功能');
  await git.getByTestId('commit-button').click();
  await expect(page.getByRole('status').filter({ hasText: '存档里只有两份修改' })).toBeVisible();
  await expect(git.getByTestId('changes-list').locator('[data-file="index.html"]')).toBeVisible();
  // 三级提示按需展开
  await page.getByRole('button', { name: /需要提示/ }).click();
  await page.getByRole('button', { name: /需要提示/ }).click();
  await expect(page.getByText(/提示 2/).first()).toBeVisible();
  await advance(page);
  await expect(page.getByText('想一想').first()).toBeVisible();
});

test('第 4 章：先预测再验证换机，云端发布后 Clone，对比预测与实际恢复结果', async ({ page }) => {
  await enterChapter(page, 'ch04');
  await page.getByRole('button', { name: /不能，它还没上传/ }).click();
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  const sidebar = page.locator('#blackout-sidebar');
  await sidebar.getByRole('button', { name: /硬盘坏了，换一台电脑/ }).click();
  await expect(sidebar.getByText(/云端还没有项目，换电脑什么都找不回/)).toBeVisible();
  await page.keyboard.press('Escape');
  await advance(page);
  await page.getByRole('button', { name: /新电脑/ }).click();
  await expectToast(page, '新电脑上什么都没有');
  await expect(page.getByText(/本地存档不会自动上网/).first()).toBeVisible();
  await page.getByRole('button', { name: /我的电脑/ }).click();
  await advance(page);
  const git = page.getByRole('region', { name: '存档管理器' });
  await git.getByRole('button', { name: /发布到 GitHub/ }).first().click();
  await expectToast(page, '已发布到 GitHub');
  await advance(page);
  await page.getByRole('button', { name: /新电脑/ }).click();
  await git.getByRole('button', { name: /取得项目|Clone/ }).click();
  await expectToast(page, '已取得项目');
  await page.getByRole('region', { name: '待办应用预览' }).getByRole('button', { name: '运行应用' }).click();
  await expectToast(page, '项目连同 2 个存档一起回来了');
  // 换机演练：预测 vs 实际
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  await page.getByTestId('tab-drill').click();
  await page.getByTestId('drill-disk').click();
  const items = page.getByTestId('drill-items').locator('[data-item]');
  const n = await items.count();
  for (let i = 0; i < n; i++) await items.nth(i).getByRole('button').first().click();
  await page.getByTestId('drill-run').click();
  await page.getByTestId('drill-result').click();
  await expect(page.getByTestId('drill-results')).toBeVisible();
  await expect(page.getByText(/猜对 \d+ \/ \d+/)).toBeVisible();
  await page.getByTestId('drill-end').click();
});

test('时间回溯：回到上一步能撤销一次提交', async ({ page }) => {
  await enterChapter(page, 'ch02');
  const editor = page.getByRole('region', { name: '编辑器' });
  await editor.getByRole('button', { name: /style.css/ }).first().click();
  const ta = page.getByTestId('editor-textarea');
  await ta.fill((await ta.inputValue()).replace('#fffaf0', '#eef5ff'));
  await editor.getByRole('button', { name: /^保存/ }).click();
  await ta.fill((await ta.inputValue()).replace('#eef5ff', '#ddffed'));
  await editor.getByRole('button', { name: /^保存/ }).click();
  await readAll(page);
  await advance(page, 3);
  const git = page.getByRole('region', { name: '存档管理器' });
  await expect(git).toBeVisible();
  for (const file of ['style.css', 'app.js', 'index.html']) await git.getByTestId('stage-' + file).check();
  await git.getByTestId('commit-summary').fill('可以添加和删除任务了');
  await git.getByTestId('commit-button').click();
  await expectToast(page, '已创建');
  await page.getByRole('button', { name: '回到上一步' }).click();
  await expectToast(page, '时间回溯');
  await expect(git.getByTestId('history-list')).toContainText('还没有存档');
});

test('重开本章与清空进度都需要确认，清空后回到序章', async ({ page }) => {
  await enterChapter(page, 'ch06');
  await expect(page.getByText('第 06 章', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: '重开本章' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认重开' }).click();
  await expectToast(page, '重开本章');
  await page.getByRole('button', { name: '设置' }).click();
  await page.getByTestId('clear-progress').click();
  await expect(page.getByRole('dialog').filter({ hasText: '清空全部进度' })).toBeVisible();
  await page.getByRole('button', { name: '确认清空' }).click();
  await expect(page.getByText('点击预览窗口里的「▶ 运行应用」')).toBeVisible();
});
