// V2.4 验收：主流程（首页输入企业 → 选项 → 确认画像 → 匹配结果 → 政策抽屉）+ 白话解读失败场景。
// 运行：本地服务在 8774 端口时，node verify-v24.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');

const BASE = 'http://localhost:8774/';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const context = await browser.newContext();
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(String(error)));

try {
  // ---------- 主流程（新规则：第一轮只填企业名称，确认画像后匹配） ----------
  await page.goto(BASE, { waitUntil: 'load' });
  await page.fill('#start-company-name', '北京久其金建科技有限公司');
  await page.press('#start-company-name', 'Enter');
  // 12-02 新流程：首页回车直接进对话页，问题面板在输入框上方；下面点一个选项，再点 intake-confirm（现在是输入框卡的发送按钮）开始匹配。
  await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
  check('首页第一轮不再出选择题（.intake-question 为 0）', await page.locator('[data-home-intake] .intake-question').count() === 0);
  await page.click('#adviser-chat-form [data-ask-panel] [data-key="stage"][data-value="成长期"]');
  await page.waitForSelector('[data-action="intake-confirm"]', { timeout: 10000 });
  await page.click('[data-action="intake-confirm"]');
  await page.waitForSelector('#match-result-heading', { timeout: 30000 });
  await page.waitForSelector('.match-policy-grid .match-policy', { timeout: 10000 });

  // 0) 新规则：正在申报期内、且北京企业按 G1–G4 能进候选的政策出现；已截止政策不参与匹配
  const resultText = await page.$eval('.match-result', node => node.textContent);
  check('结果里出现揭榜挂帅项目（2026-12-11 截止）', resultText.includes('揭榜挂帅'));
  check('已截止政策不参与匹配（住建场景征集不出现）', !resultText.includes('住房城乡建设领域创新应用场景'));
  check('档位文案用「待确定」（只填名称、可判断条件不足 2 条）', resultText.includes('待确定'));
  check('旧文案「暂无法判断」不再出现', !resultText.includes('暂无法判断'));
  check('结果只显示匹配度、不显示达标度分数', resultText.includes('匹配度') && !resultText.includes('达标度'));
  check('按政策追问卡片出现（员工人数等待补充）', await page.locator('.intake-followup').count() >= 1);

  // 1) 类型筛选：新类型、固定顺序、只含有政策的类型
  const chips = await page.$$eval('.match-type-filter [data-type-pick]', nodes => nodes.map(node => node.textContent.trim()));
  console.log('  类型筛选按钮：', chips.join(' / '));
  check('类型筛选出现新类型（税收优惠/财政补贴；资质荣誉类政策均已截止不再出现）', ['税收优惠', '财政补贴'].every(type => chips.includes(type)) && (chips.includes('全部类型') || chips.includes('全部')) && !chips.includes('资质荣誉'));
  check('类型筛选不含旧类型（研发支持/资质培育/数字化改造）', !chips.some(type => ['研发支持', '资质培育', '数字化改造', '金融支持', '应用推广'].includes(type)));

  // 2) 一期不出现服务推荐
  check('页面没有服务卡（.interpret-services / .svc-section 为 0）', await page.locator('.interpret-services, .svc-section').count() === 0);
  check('匹配结果没有经营风险卡（.diag-card 为 0）', await page.locator('.diag-card').count() === 0);

  // 3) 匹配结果气泡底部有点赞 / 点踩
  check('匹配结果气泡有点赞点踩（.feedback-row ≥ 1）', await page.locator('.match-result .feedback-row').count() >= 1);

  // 4) 助手气泡有「重新生成」
  check('助手气泡有重新生成按钮（≥ 1）', await page.locator('.chat-regen-button').count() >= 1);

  // 5) 打开第一条政策抽屉（新规则下第一条按档位、达标度、截止时间排序）
  await page.locator('.match-policy-grid .match-policy-open').first().click();
  await page.waitForSelector('#match-drawer .interpret-overview', { timeout: 10000 });
  const drawerText = await page.$eval('#match-drawer', node => node.textContent);
  check('抽屉里出现「政策类型」', drawerText.includes('政策类型'));
  check('抽屉里显示满足条数、不显示分值口径和达标度分数', /满足 \d+\/\d+ 条/.test(drawerText) && !drawerText.includes('分值口径') && !/达标度 \d+ 分/.test(drawerText));
  check('抽屉里出现诊断四块（已满足 / 待补充 / 申报前请确认之一）', drawerText.includes('已满足') || drawerText.includes('待补充') || drawerText.includes('申报前请确认'));
  check('抽屉里没有「支持方向」', !drawerText.includes('支持方向'));
  check('抽屉里没有服务卡', await page.locator('#match-drawer .interpret-services, #match-drawer .svc-section').count() === 0);
  check('抽屉（政策解读）有点赞点踩', await page.locator('#match-drawer .feedback-row').count() >= 1);

  // 6) 点踩展开原因，点一个即记录
  await page.locator('#match-drawer .feedback-row [data-feedback-vote="dislike"]').first().click();
  await page.waitForSelector('.feedback-reasons', { timeout: 5000 });
  check('点踩后展开原因选项', await page.locator('.feedback-reasons .feedback-reason').count() === 5);
  await page.locator('.feedback-reasons .feedback-reason').first().click();
  const feedback = await page.evaluate(() => JSON.parse(localStorage.getItem('huiqi-feedback-v24') || '[]'));
  const lastFeedback = feedback.at(-1);
  check('评价写入 localStorage huiqi-feedback-v24（含 position/action/reason）', Boolean(lastFeedback) && lastFeedback.reason !== '' && 'position' in lastFeedback && 'action' in lastFeedback, JSON.stringify(lastFeedback || {}));

  // 7) 重新生成：800ms「正在重新生成…」后恢复，并写记录
  await page.locator('#match-drawer .match-drawer-close').first().click().catch(()=>{}); await page.waitForTimeout(500);
  await page.locator('.chat-regen-button').first().click();
  await page.waitForSelector('.chat-regen-pending', { timeout: 3000 });
  check('点击重新生成后显示「正在重新生成…」', (await page.locator('.chat-regen-pending').count()) === 1);
  await page.waitForSelector('.chat-regen-pending', { state: 'detached', timeout: 5000 });
  check('约 800ms 后气泡内容恢复', await page.locator('.chat-regen-button').count() >= 1);
  const regen = await page.evaluate(() => JSON.parse(localStorage.getItem('huiqi-regenerate-v24') || '[]'));
  check('重新生成写入 localStorage huiqi-regenerate-v24（含 role）', regen.length > 0 && 'role' in regen.at(-1), JSON.stringify(regen.at(-1) || {}));

  // 8) 「以原文为准 / 见政策原文」是链接（可开场景 12 或本抽屉内检查）
  const confLinks = await page.locator('#match-drawer a.conf-tag, #match-drawer a.conf-link').count();
  console.log('  抽屉内 conf 链接数：', confLinks, '（政策不同可能为 0，可用场景 12 核对）');

  await page.keyboard.press('Escape');
  await page.waitForSelector('#match-drawer', { state: 'detached', timeout: 5000 });

  // ---------- 场景 22：白话解读失败 ----------
  await page.goto(`${BASE}#scenarios`, { waitUntil: 'load' });
  await page.waitForSelector('[data-action="scenario-run"][data-index="22"]', { timeout: 10000 });
  await page.click('[data-action="scenario-run"][data-index="22"]');
  await page.waitForSelector('#match-drawer .interpret-overview', { timeout: 30000 });
  const failedDrawer = await page.$eval('#match-drawer', node => node.textContent);
  check('白话解读失败：抽屉里没有摘要段（.interpret-summary 为 0）', await page.locator('#match-drawer .interpret-summary').count() === 0);
  check('白话解读失败：没有重试按钮', await page.locator('#match-drawer [data-action="interpret-retry"]').count() === 0);
  check('白话解读失败：要素照常显示（政策类型等字段仍在）', failedDrawer.includes('政策类型') && failedDrawer.includes('适用地区'));

  // ---------- 汇总 ----------
  check('无 pageerror', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300));
} catch (error) {
  check('脚本执行完成', false, String(error).slice(0, 500));
} finally {
  await context.close();
  await browser.close();
}

const failed = results.filter(item => !item.ok);
console.log(failed.length ? `\n${failed.length} 项未通过` : '\n全部通过');
process.exit(failed.length ? 1 : 0);
