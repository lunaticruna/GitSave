import { expect, test } from '@playwright/test';
import { enterChapter } from './helpers';

for (const [timing, path] of [
  ['normal', '第二步首次请 AI 修复'],
  ['early', '第一步发现故障后提前请 AI 修复'],
  ['twice', '第一步提前请 AI 修复，第二步再修一次'],
] as const) {
  test(`第 1 章：${path}，点「完成」触发故障后可以找旧文件`, async ({ page }) => {
    await page.goto('./');
    await enterChapter(page, 'ch01');
    const story = page.getByRole('complementary', { name: '剧情与任务' });
    const next = story.getByRole('button', { name: '进入下一步' });
    const preview = page.getByRole('region', { name: '待办应用预览' });
    const run = preview.getByRole('button', { name: '运行应用' });
    const frame = preview.frameLocator('iframe');
    const input = frame.getByPlaceholder('今天要做什么？');
    const add = frame.getByRole('button', { name: '添加', exact: true });
    const fix = page.getByRole('region', { name: 'AI 助手' }).getByRole('button', { name: /添加按钮没反应/ });

    await story.getByRole('button', { name: '继续', exact: true }).click();
    await expect(fix).toHaveCount(0);
    await run.click();
    await frame.getByRole('button', { name: /深色模式/ }).click();
    await input.fill('12111');
    await add.click();
    await expect(preview.getByRole('alert')).toContainText('null');
    await expect(next).toBeVisible();
    if (timing !== 'normal') await fix.click();
    await next.click();

    await expect(story.getByRole('heading', { name: '让 AI 再修一次' })).toBeVisible();
    if (timing !== 'early') await fix.click();
    await run.click();
    await input.fill('12111');
    await add.click();
    const row = frame.getByRole('listitem').filter({ hasText: '12111' });
    await expect(row).toBeVisible();
    // 监听器必须成功注册。加载时报错会导致按钮无响应，玩家无法触发本步骤的失败事件。
    await expect(preview.getByRole('alert')).toHaveCount(0);
    await expect(preview.getByText('✗ 测试失败')).toHaveCount(0);
    await expect(next).toHaveCount(0);
    await row.getByRole('button', { name: '完成', exact: true }).click();
    await expect(preview.getByRole('alert')).toContainText('todoList is not defined');
    await expect(preview.getByText('✗ 测试失败')).toBeVisible();
    await expect(next).toBeVisible();
    await next.click();
    await expect(story.getByRole('heading', { name: '找旧文件' })).toBeVisible();
  });
}
