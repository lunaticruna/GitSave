import { expect, type Page } from '@playwright/test';

/** 读完全部对白，然后（如果步骤已完成）进入下一步。 */
export async function advance(page: Page, steps = 1) {
  for (let i = 0; i < steps; i++) {
    await readAll(page);
    const next = page.getByRole('button', { name: /进入下一步|查看本章总结/ });
    const visible = await next
      .first()
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (!visible) return false;
    await next.first().click();
    await page.waitForTimeout(60);
  }
  return true;
}

export async function readAll(page: Page) {
  for (let k = 0; k < 10; k++) {
    const more = page.getByRole('button', { name: /^继续/ });
    const visible = await more
      .first()
      .waitFor({ state: 'visible', timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (!visible) return;
    await more.first().click();
    await page.waitForTimeout(60);
  }
}

export async function enterChapter(page: Page, id: string) {
  await page.getByRole('navigation', { name: '菜单' }).getByRole('button', { name: '章节地图' }).click();
  await page.getByTestId(`chapter-${id}`).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.getByRole('status').filter({ hasText: text }).first()).toBeVisible({ timeout: 8000 });
}
