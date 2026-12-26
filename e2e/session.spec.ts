import { test, expect } from '@playwright/test';
import { enterChapter } from './helpers';

test('事故挑战只算已看结果的事故类型，刷新后能找回剧情里的未保存输入', async ({ page }) => {
  await page.goto('./');
  await enterChapter(page, 'ch02');
  await page.getByRole('region', { name: '编辑器' }).getByRole('button', { name: /style.css/ }).first().click();
  await page.getByTestId('editor-textarea').fill('/* 暂时先不保存 */');
  await page.getByRole('navigation').getByText('章节地图').click();
  await page.getByTestId('map-tab-drill').click();
  await page.getByTestId('start-drill-challenge').click();
  await page.getByTestId('tab-drill').click();
  const panel = page.getByRole('complementary', { name: '场景' });
  for (const kind of ['power', 'power', 'disk', 'ai', 'friend']) {
    await expect(panel).not.toContainText('✓ 已完成');
    await page.getByTestId('drill-' + kind).click();
    await page.getByTestId('drill-run').click();
    await page.getByTestId('drill-result').click();
    await expect(page.getByTestId('drill-results')).toBeVisible();
  }
  await page.getByTestId('drill-end').click();
  await expect(panel).toContainText('✓ 已完成');
  await page.reload();
  await page.getByRole('navigation').getByText('章节地图').click();
  await page.getByTestId('resume-story').click();
  await expect(page.getByTestId('editor-textarea')).toHaveValue('/* 暂时先不保存 */');
});
