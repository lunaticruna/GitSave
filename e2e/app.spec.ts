import { test, expect } from '@playwright/test';
import { readAll, expectToast } from './helpers';

test('冒烟：首屏直接呈现待办应用、AI 聊天和一个能完成的小任务', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.getByText('GitSave')).toBeVisible();
  await expect(page.getByRole('region', { name: '待办应用预览' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'AI 助手' })).toBeVisible();
  await expect(page.getByText('要做的事')).toBeVisible();
  await expect(page.getByText('点击预览窗口里的「▶ 运行应用」')).toBeVisible();
  // 常驻的停电按钮 + 一句话
  await expect(page.getByRole('button', { name: /如果现在停电了/ })).toBeVisible();
  // 运行应用
  await page.getByRole('button', { name: '运行应用' }).click();
  const frame = page.frameLocator('iframe[title="待办应用预览"]');
  await expect(frame.getByRole('button', { name: '添加' })).toBeVisible();
  await frame.getByPlaceholder('今天要做什么？').fill('给朋友看我的作品');
  await frame.getByRole('button', { name: '添加' }).click();
  await expect(frame.getByText('给朋友看我的作品')).toBeVisible();
  await frame.getByRole('button', { name: '完成' }).click();
  await frame.getByRole('button', { name: '删除' }).click();
  await expect(page.getByText('✓ 测试通过')).toBeVisible();
  expect(errors.filter((e) => !e.includes('favicon'))).toEqual([]);
});

test('停电侧栏：打开、三段事故、依据可展开、假设明确、预测只读', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByText('要做的事')).toBeVisible();
  const before = await page.evaluate(() => localStorage.getItem('gitsave-save-v1'));
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  const sidebar = page.locator('#blackout-sidebar');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByText(/现在最值得注意的事/)).toBeVisible();
  await sidebar.getByRole('button', { name: /硬盘坏了，换一台电脑/ }).click();
  await expect(sidebar.getByText(/云端(还)?没有项目/)).toBeVisible();
  await sidebar.getByRole('button', { name: /AI 把文件改坏了/ }).click();
  await sidebar.getByText(/假设（本预测基于）/).click();
  await expect(sidebar.getByText(/断电后硬盘完好/)).toBeVisible();
  const after = await page.evaluate(() => localStorage.getItem('gitsave-save-v1'));
  // 只读预测不改变保存的模拟状态（时钟不计）
  const a = JSON.parse(after ?? '{}').state;
  const b = JSON.parse(before ?? '{}').state;
  expect(JSON.stringify(a.world.machines)).toBe(JSON.stringify(b.world.machines));
  expect(a.world.clock).toBe(b.world.clock);
  await page.keyboard.press('Escape');
  await expect(sidebar).toBeHidden();
});

test('三种语言模式随时切换，真实模式下英文按钮带中文解释', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '中英对照' }).click();
  await expect(page.getByText('AI 助手 · AI Chat')).toBeVisible();
  await page.getByRole('button', { name: '真实软件' }).click();
  await expect(page.getByText('Preview', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新手' }).click();
  await expect(page.getByRole('region', { name: '待办应用预览' })).toBeVisible();
});

test('刷新恢复进度；小屏可切换窗口并保留方向提示；减弱动画', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '运行应用' }).click();
  await expect(page.getByRole('status').filter({ hasText: '应用跑起来了' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '进入下一步' })).toBeVisible();
  await page.setViewportSize({ width: 820, height: 600 });
  await expect(page.getByRole('tablist', { name: '切换窗口' })).toBeVisible();
  await expect(page.getByRole('button', { name: /上次查到的云端/ })).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: '章节地图' }).click();
  await page.getByTestId('chapter-ch05').click();
  // 学到同步时，小屏仍保留方向提示：工作台 → 准备区 → 本地历史 ⇅ 云端
  for (const name of [/工作台/, /准备区/, /本地历史/, /上次查到的云端/, /GitHub 云端/]) await expect(page.getByRole('button', { name }).first()).toBeVisible();
  await page.getByRole('button', { name: '设置' }).click();
  await page.getByTestId('reduce-motion').check();
  await expect(page.locator('.reduce-motion')).toHaveCount(1);
  await page.getByTestId('modal-settings').getByRole('button', { name: '关闭' }).click();
});

test('第 5 章：选错 Pull 得到真实结果与解释，再 Push 完成', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation', { name: '菜单' }).getByRole('button', { name: '章节地图' }).click();
  await page.getByTestId('chapter-ch05').click();
  await page.getByRole('button', { name: /我的电脑有新东西/ }).click();
  const git = page.getByRole('region', { name: '存档管理器' });
  await expect(git).toBeVisible();
  await git.getByRole('button', { name: /取回并合并/ }).click();
  await expect(page.getByRole('status').filter({ hasText: '朋友依然看不到' })).toBeVisible();
  await git.getByRole('button', { name: /上传到云端/ }).click();
  await expectToast(page, '已上传');
  await readAll(page);
  await expect(page.getByRole('button', { name: '进入下一步' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /图鉴解锁：Push/ }).first()).toBeVisible();
});

test('事故演练：先猜、模拟出事、看结果、回到演练前，主进度不变', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation', { name: '菜单' }).getByRole('button', { name: '章节地图' }).click();
  await page.getByTestId('chapter-ch05').click();
  await page.getByRole('button', { name: /如果现在停电了/ }).click();
  await page.getByTestId('tab-drill').click();
  await page.getByTestId('drill-disk').click();
  const items = page.getByTestId('drill-items').locator('[data-item]');
  const n = await items.count();
  expect(n).toBeGreaterThan(0);
  await items.first().getByRole('button').first().click();
  await page.getByTestId('drill-run').click();
  await expect(page.getByTestId('drill-note')).toContainText('Clone');
  await page.getByTestId('drill-result').click();
  await expect(page.getByTestId('drill-results')).toBeVisible();
  await expect(page.getByText(/结果来自实际恢复出来的文件和存档/)).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gitsave-save-v1') ?? '{}').state.world.machines.home.repo.branches.main);
  await page.getByTestId('drill-end').click();
  await expect(page.getByText(/已回到演练前/)).toBeVisible();
  const saved2 = await page.evaluate(() => JSON.parse(localStorage.getItem('gitsave-save-v1') ?? '{}').state.world.machines.home.repo.branches.main);
  expect(saved2).toBe(saved);
});

