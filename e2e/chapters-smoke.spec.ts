import { test, expect } from '@playwright/test';
import { enterChapter, expectToast } from './helpers';

const IDS = ['prologue', 'ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'ch08', 'ch09', 'ch10', 'ch11', 'ch12', 'ch13', 'grad'];

for (const id of IDS) {
  test(`章节冒烟：${id} 能进入并渲染`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
    });
    await page.goto('./');
    await enterChapter(page, id);
    await expect(page.getByRole('complementary', { name: '剧情与任务' })).toBeVisible();
    await expect(page.getByRole('button', { name: /如果现在停电了/ })).toBeVisible();
    await expect(page.getByRole('region', { name: '待办应用预览' })).toBeVisible();
    if (id === 'grad') {
      await expect(page.getByRole('button', { name: '真实软件' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('验收条件', { exact: false }).first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

test('朋友无权访问私有项目：上传 ≠ 可见；授权后才能看到', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation', { name: '菜单' }).getByRole('button', { name: '章节地图' }).click();
  await page.getByTestId('map-tab-sandbox').click();
  await page.getByTestId('scenario-friend-access').click();
  await expect(page.getByRole('status').filter({ hasText: '场景：朋友无权访问私有项目' })).toBeVisible();
  // 进入沙盒时停电侧栏会自动打开（非阻塞）
  const sidebar = page.locator('#blackout-sidebar');
  await expect(sidebar).toBeVisible();
  await sidebar.getByRole('button', { name: /朋友能看到吗/ }).click();
  await expect(sidebar.getByText(/朋友无权访问这个私有项目/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('toolbar', { name: '窗口' }).getByRole('button', { name: 'GitHub 网页' }).click();
  await page.getByTestId('persona-friend').click();
  await expect(page.getByTestId('friend-404')).toBeVisible();
  await page.getByRole('group', { name: '查看身份' }).getByRole('button', { name: '我' }).click();
  await page.getByTestId('grant-access').click();
  await expectToast(page, '已给朋友访问权限');
  await page.getByTestId('persona-friend').click();
  await expect(page.getByRole('tab', { name: /Code/ })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '已完成' }).first()).toBeVisible();
});

test('毕业挑战（UI）：新电脑 Clone → 读委托 → Pull，触发随机暂停', async ({ page }) => {
  await page.goto('./');
  await enterChapter(page, 'grad');
  await page.getByRole('toolbar', { name: '窗口' }).getByRole('button', { name: '存档管理器' }).click();
  const git = page.getByRole('region', { name: 'GitHub Desktop' }).or(page.getByRole('region', { name: '存档管理器' }));
  await expect(git).toBeVisible();
  await git.getByTestId('clone-button').click();
  await expectToast(page, /Clone|取得项目/);
  await page.getByRole('region', { name: /Preview|待办应用预览/ }).getByRole('button', { name: /Run|运行应用/ }).click();
  await page.getByRole('toolbar', { name: '窗口' }).getByRole('button', { name: 'GitHub 网页' }).click();
  await page.getByRole('tab', { name: /Issues/ }).click();
  await page.getByTestId('issue-1').click();
  await git.getByRole('button', { name: /Pull origin/ }).click();
  await expect(page.getByTestId('modal-pause')).toBeVisible();
  await page.getByTestId('pause-answer-power-0').click();
  await page.getByTestId('pause-answer-disk-0').click();
  await page.getByTestId('pause-answer-friend-0').click();
  await page.getByTestId('pause-continue').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
