import { test } from '@playwright/test';
import { enterChapter, readAll } from './helpers';

test('screens', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '运行应用' }).click();
  const frame = page.frameLocator('iframe[title="待办应用预览"]');
  await frame.getByPlaceholder('今天要做什么？').fill('给朋友看我的作品');
  await frame.getByRole('button', { name: '添加' }).click();
  await frame.getByPlaceholder('今天要做什么？').fill('学会 Push 和 Pull');
  await frame.getByRole('button', { name: '添加' }).click();
  await page.screenshot({ path: 'test-results/shot-1-prologue.png' });

  await enterChapter(page, 'ch05');
  await page.getByRole('button', { name: /我的电脑有新东西/ }).click();
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  const sidebar = page.locator('#blackout-sidebar');
  await sidebar.getByRole('button', { name: /朋友能看到吗/ }).click();
  await sidebar.getByRole('button', { name: /AI 把文件改坏了/ }).click();
  await page.screenshot({ path: 'test-results/shot-2-ch05-sidebar.png' });
  await page.keyboard.press('Escape');

  await enterChapter(page, 'ch09');
  await readAll(page);
  await page.getByRole('button', { name: '真实软件' }).click();
  await page.getByRole('toolbar', { name: '窗口' }).getByRole('button', { name: 'GitHub 网页' }).click();
  await page.getByRole('tab', { name: /Issues/ }).click();
  await page.getByTestId('issue-1').click();
  await page.screenshot({ path: 'test-results/shot-3-github-real.png' });

  await enterChapter(page, 'ch07');
  await page.getByRole('button', { name: '新手' }).click();
  await page.getByRole('toolbar', { name: '窗口' }).getByRole('button', { name: '历史图' }).click();
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  await page.getByTestId('tab-drill').click();
  await page.getByTestId('drill-power').click();
  await page.screenshot({ path: 'test-results/shot-4-history-drill.png' });
});
