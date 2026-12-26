import {test, expect} from '@playwright/test';
import {enterChapter} from './helpers';

test.use({viewport:{width:1366,height:768}});
test.beforeEach(async ({page}) => {await page.goto('./')});

test('U01 小屏点 AI 标签后显示 AI 内容', async ({page}) => {
  await page.setViewportSize({width:820,height:600});
  await page.getByRole('tab',{name:/AI 助手/}).click();
  await expect(page.getByRole('region',{name:'AI 助手'})).toBeVisible({timeout:1500});
});
test('U02 在文件末尾输入时，屏幕能看见末尾文字', async ({page}) => {
  await enterChapter(page,'ch02');
  const editor = page.getByRole('region',{name:'编辑器'});
  await editor.getByRole('button',{name:/style.css/}).first().click();
  const input = page.getByTestId('editor-textarea');
  await input.press('Control+End');
  await input.press('Enter');
  await input.pressSequentially('/* end */');
  await expect(input).toHaveValue(/end \*\/$/);
  // 可见的原生输入框，或与之联动的文字层
  const transparent = await input.evaluate(e => getComputedStyle(e).color === 'rgba(0, 0, 0, 0)');
  if (transparent) await expect(editor.getByText('/* end */',{exact:true})).toBeInViewport({timeout:1500});
});
test('U03 地图的事故挑战入口能进入预置沙盒', async ({page}) => {
  await page.getByRole('navigation').getByText('章节地图').click();
  await page.getByTestId('map-tab-drill').click();
  await page.getByTestId('start-drill-challenge').click();
  await expect(page.getByRole('complementary',{name:'场景'})).toContainText('事故挑战',{timeout:1500});
});
test('U04 未取得项目的新电脑不应还能操作上一台电脑的应用', async ({page}) => {
  await enterChapter(page,'ch04');
  await page.getByRole('button',{name:'运行应用'}).click();
  const add = page.frameLocator('iframe[title="待办应用预览"]').getByRole('button',{name:'添加'});
  await expect(add).toBeVisible();
  await page.getByRole('button',{name:/新电脑/}).click();
  await expect(add).toBeHidden({timeout:1500});
});
test('U05 按提示先查看换机依据再答对，也应过关', async ({page}) => {
  await enterChapter(page,'ch04');
  await page.getByRole('button',{name:/如果现在停电了/}).click();
  await page.getByRole('button',{name:/硬盘坏了，换一台电脑/}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:/不能，它还没上传/}).click();
  await expect(page.getByRole('button',{name:'进入下一步'})).toBeVisible({timeout:1500});
});
test('U06 从已上传的 main 新建分支，不应把共有历史说成未上传', async ({page}) => {
  await enterChapter(page,'ch06');
  await page.getByTestId('current-branch').click();
  await page.getByTestId('new-branch-name').fill('feature/dark-mode');
  await page.getByTestId('new-branch-submit').click();
  await expect(page.getByTestId('current-branch')).toContainText('feature/dark-mode');
  await expect(page.getByRole('button',{name:/如果现在停电了/})).not.toContainText('2 个存档还没上传',{timeout:1500});
});

// 通过正常点击进入第 5 章复练。题库随机开场，“换一个”可遍历当前七题。
async function syncQuiz(page: import('@playwright/test').Page) {
  await enterChapter(page, 'ch05');
  const git = page.getByRole('region',{name:'存档管理器'});
  const act = (name:RegExp) => git.getByRole('button',{name}).first().click();
  const next = async () => {
    const more = page.getByRole('button',{name:'继续',exact:true});
    for (let i=0; i<5 && await more.count(); i++) await more.click();
    await page.getByRole('button',{name:'进入下一步'}).click({timeout:3000});
  };
  await page.getByRole('button',{name:/我的电脑有新东西/}).click();
  await act(/上传到云端/); await next();
  await page.getByRole('button',{name:/朋友有新东西，我需要它/}).first().click();
  await act(/取回并合并/); await next();
  await act(/只检查云端/);
  await page.getByRole('button',{name:/如果现在停电了/}).click();
  await page.keyboard.press('Escape'); await next();
  await act(/上传到云端/); await act(/取回并合并/);
  await page.getByRole('region',{name:'待办应用预览'}).getByRole('button',{name:'运行应用'}).click();
  const app=page.frameLocator('iframe[title="待办应用预览"]');
  await app.getByPlaceholder('今天要做什么？').fill('测试');
  for (const name of ['添加','完成','删除']) {
    await app.getByRole('button',{name,exact:true}).first().click();
    await page.waitForTimeout(120);
  }
  await expect(page.getByText('✓ 测试通过').first()).toBeVisible();
  await act(/上传到云端/); await next();
  return page.getByRole('complementary',{name:'剧情与任务'});
}
test('U07 尚未提交的复练题应有可选的正确答案',async ({page})=>{
  const quiz=await syncQuiz(page);
  for(let i=0;i<7;i++){
    if(await quiz.getByText(/朋友说他刚 Pull/).count()){
      await quiz.getByRole('button', {name: '先创建存档，再上传'}).click();
      await expect(quiz.getByText('场景复练 · 已答对 1/2')).toBeVisible();
      return;
    }
    await quiz.getByText('换一个').click();
  }
  throw new Error('没有找到尚未提交的场景');
});
test('U08 一道题只记一次，不能在反馈倒计时内连点刷分',async ({page})=>{
  const quiz=await syncQuiz(page);
  const q=quiz.getByText(/AI 刚提交了 2 个存档/);
  for(let i=0;i<7 && !(await q.count());i++) await quiz.getByText('换一个').click();
  await expect(q).toBeVisible();
  const up = quiz.getByRole('button',{name:'上传到云端',exact:true});
  await up.click();
  await expect(up).toBeDisabled();
  await expect(quiz).toContainText('已答对 1/2');
  await quiz.getByRole('button',{name:'下一题'}).click();
  await expect(q).toHaveCount(0);
});

test('首屏关闭窗口后能恢复，收起任务面板不会重载正在运行的应用', async ({page}) => {
  const run = page.getByRole('button', {name: '运行应用', exact: true});
  await expect(run).toBeInViewport({ratio:1});
  await expect(page.locator('[data-zone=tracking]')).toHaveCount(0);
  await page.getByRole('button',{name:'关闭待办应用预览'}).click();
  await page.getByRole('toolbar',{name:'窗口'}).getByRole('button',{name:'待办应用预览'}).click();
  await run.click();
  const input = page.frameLocator('iframe').getByPlaceholder('今天要做什么？');
  await input.fill('还没有点添加');
  await page.getByRole('button',{name:'任务',exact:true}).click();
  await expect(page.getByRole('complementary',{name:'剧情与任务'})).toBeHidden();
  await page.setViewportSize({width:820,height:600});
  await page.getByRole('tab',{name:'AI 助手'}).click();
  await page.getByRole('tab',{name:'待办应用预览'}).click();
  await expect(input).toHaveValue('还没有点添加');
});

test('1366 × 768 上传、检查、取回都显示对应的版本，检查后本地不变',async ({page})=>{
  await enterChapter(page,'ch05');
  const git=page.getByRole('region',{name:'存档管理器'});
  const transfer=page.locator('.transfer-note');
  await expect(git.getByTestId('commit-button')).toBeInViewport({ratio:1});
  await expect(page.getByRole('region',{name:'待办应用预览'})).toBeInViewport({ratio:.99});
  await page.getByRole('button',{name:/我的电脑有新东西/}).click();
  await git.getByRole('button',{name:/上传到云端/}).click();
  await expect(transfer).toHaveText('↑ 上传副本 #3');
  await expect(page.locator('[data-zone=friend]')).toContainText('#2');
  await page.getByRole('button',{name:'进入下一步'}).click();
  await git.getByRole('button',{name:/只检查云端/}).click();
  await expect(transfer).toHaveText('↓ 只更新记录 #4');
  await expect(page.locator('[data-zone=history]')).toContainText('#3');
  await git.getByRole('button',{name:/取回并合并/}).click();
  await expect(transfer).toHaveText('↓ 取回到电脑 #4');
  await expect(page.locator('[data-zone=history]')).toContainText('#4');
});

test('小尺寸双栏中，创建分支按钮完整可见',async ({page})=>{
  await page.setViewportSize({width:1120,height:700});
  await enterChapter(page,'ch06');
  await page.getByTestId('current-branch').click();
  await expect(page.getByTestId('new-branch-submit')).toBeInViewport({ratio:1});
});

test('序章改网页标题不能误过关，运行后显示实际改过的应用标题', async ({page}) => {
  const next = page.getByRole('button',{name:'进入下一步'});
  const run = page.getByRole('region',{name:'待办应用预览'}).getByRole('button',{name:'运行应用'});
  await run.click();
  await next.click();
  const app=page.frameLocator('iframe');
  await app.getByPlaceholder('今天要做什么？').fill('第一次测试');
  for (const name of ['添加','完成','删除']) await app.getByRole('button',{name,exact:true}).first().click();
  await next.click();
  await page.getByRole('region',{name:'编辑器'}).getByRole('button',{name:/index.html/}).first().click();
  const input=page.getByTestId('editor-textarea');
  const html=await input.inputValue();
  await input.fill(html.replace('<title>待办清单','<title>仅修改标签'));
  await expect(next).toHaveCount(0);
  await input.fill(html.replace('>待办清单</h1>','>我的新清单</h1>'));
  await next.click();
  await page.getByRole('button',{name:/不在，输入还没保存/}).click();
  await page.getByRole('button',{name:/如果现在停电了/}).click();
  await page.keyboard.press('Escape');
  await next.click();
  await input.press('Control+s');
  await run.click();
  await expect(app.getByRole('heading',{name:'我的新清单'})).toBeVisible();
  await expect(page.getByRole('button',{name:'查看本章总结'})).toBeVisible();
});
