// 12-02 对话页按设计稿改版的截图核对（design-specs/figma-1201/02、03、04、05）：
// 问题面板 → 匹配动画 → 画像编辑 → 保存成功并重新匹配。每一站顺带检查该出现的文字和按钮，最后汇总 pageerror。
// 运行：本地服务在 8774 端口时，node verify-figma-chat.mjs
// 截图存到 design-specs/figma-1201/：check-02-信息收集.png、check-05-匹配动画.png、check-03-画像编辑.png、check-04-保存成功.png
// 注：GLM 执行会话里 node 脚本被权限拦截，这个脚本写完后没有跑过，第一次运行请以实际输出为准。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');

const BASE = 'http://localhost:8774/';
const OUT = 'design-specs/figma-1201/';
const COMPANY = '浙江舜宇光学有限公司';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 800 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(String(error)));
const text = selector => page.$eval(selector, node => node.textContent.replace(/\s+/g, ' ').trim());

try {
  // ---------- 1. 首页输入企业名称回车 → 对话页：问题面板 ----------
  await page.goto(BASE, { waitUntil: 'load' });
  await page.fill('#start-company-name', COMPANY);
  await page.press('#start-company-name', 'Enter');
  await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
  check('对话区有“正在处理 / 正在询问用户”', await text('.fg-process-title') === '正在处理' && (await text('.fg-status')).includes('正在询问用户'));
  const labels = await page.$$eval('[data-ask-panel] .fg-ask-label', nodes => nodes.map(node => node.textContent.trim()));
  check('问题面板 4 行：企业类型 / 成长阶段 / 所在地区 / 所属行业', JSON.stringify(labels) === JSON.stringify(['企业类型', '成长阶段', '所在地区', '所属行业']), JSON.stringify(labels));
  const picked = await page.$$eval('[data-ask-panel] .fg-ask-chip[aria-pressed="true"]', nodes => nodes.map(node => `${node.dataset.key}=${node.dataset.value}`).sort());
  check('企业接口带出的 3 项默认选中（企业类型 / 地区 / 行业）', JSON.stringify(picked) === JSON.stringify(['entityType=有限责任公司', 'industry=先进制造', 'region=宁波市']), JSON.stringify(picked));
  check('输入框不必填，placeholder 改成“可输入信息，AI自动匹配”', await page.$eval('#adviser-message', node => !node.required && node.placeholder) === '可输入信息，AI自动匹配');
  check('画像卡标题后面有“已了解 X/总数”', /已了解 \d+\/\d+/.test(await text('.fg-portrait-title')));
  await page.screenshot({ path: `${OUT}check-02-信息收集.png` });

  // ---------- 2. 选“成长期”→ 发送 → 匹配动画 ----------
  await page.click('[data-ask-panel] [data-key="stage"][data-value="成长期"]');
  check('选“成长期”后右侧画像卡同步', (await text('.workspace-summary')).includes('成长期'));
  await page.click('#adviser-chat-form [data-action="intake-confirm"]');
  await page.waitForSelector('.fg-orb', { timeout: 5000 });
  await page.screenshot({ path: `${OUT}check-05-匹配动画.png` });
  check('匹配动画：引导语、状态行、圆形、3 项清单', (await text('.fg-lead')).includes(`根据您的信息，正在帮「${COMPANY}」匹配。`) && (await text('.fg-status')).includes('正在匹配中') && (await text('.fg-orb-core')) === '正在匹配中' && await page.locator('.fg-step').count() === 3);
  await page.waitForSelector('#match-result-heading', { timeout: 30000 });
  check('匹配完成后标题改成“处理完成”', await text('.fg-process-title') === '处理完成');

  // ---------- 3. 点“编辑信息” → 画像编辑态 ----------
  await page.click('.workspace-portrait-edit');
  await page.waitForSelector('#portrait-stage', { timeout: 5000 });
  const fields = await page.locator('.workspace-portrait.is-editing [data-portrait-field]').count();
  check('编辑态：行变成输入框 / 下拉，底部有“取消 / 保存”，“编辑信息”隐藏', fields === 14 && await page.locator('.workspace-portrait-actions [data-action="portrait-save"]').count() === 1 && await page.locator('.workspace-portrait-edit').count() === 0, `字段 ${fields} 个`);
  await page.screenshot({ path: `${OUT}check-03-画像编辑.png` });

  // ---------- 4. 改一项点保存 → “保存成功” + 重新匹配 ----------
  await page.selectOption('#portrait-region', '上海市');
  await page.click('[data-action="portrait-save"]');
  await page.waitForSelector('#toast:not([hidden]).toast-success', { timeout: 5000 });
  check('保存后顶部提示“保存成功”', await text('#toast') === '保存成功');
  await page.waitForSelector('.fg-orb', { timeout: 5000 });
  check('对话里新增“企业画像信息变更成功，正在为您重新匹配”', (await text('.fg-lead')).includes(`「${COMPANY}」企业画像信息变更成功，正在为您重新匹配`));
  await page.screenshot({ path: `${OUT}check-04-保存成功.png` });
  await page.waitForSelector('#match-result-heading', { timeout: 30000 });
  check('重新匹配结束后结果刷新，画像卡已是新值', (await text('.workspace-summary')).includes('上海市'));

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
