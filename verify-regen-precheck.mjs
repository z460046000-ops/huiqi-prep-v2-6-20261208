// V2.4 增量验证：1) 「重新生成」只留在 AI 生成结果的气泡上；2) 材料预审第 5 项「企业名称一致」。
// 运行：本地服务在 8774 端口时，node verify-regen-precheck.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');

const BASE = 'http://localhost:8774/';
const COMPANY = '北京久其金建科技有限公司';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const context = await browser.newContext();
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(String(error)));
// match.js 若有语法错误，加载即抛 SyntaxError（script 标签内联执行失败不计 pageerror，用 console error 兜底）
page.on('console', message => { if (message.type() === 'error') pageErrors.push(message.text()); });

// 取每个助手气泡的引导文字和是否带「重新生成」
const bubbleStates = () => page.$$eval('.chat-message-row.is-assistant .chat-message-body', nodes => nodes.map(node => ({
  text: node.textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
  regen: Boolean(node.querySelector('.chat-regen-button')),
})));

try {
  // ---------- 1. 主流程：首页输入企业 → 选项 → 确认画像 ----------
  await page.goto(BASE, { waitUntil: 'load' });
  await page.fill('#start-company-name', COMPANY);
  await page.press('#start-company-name', 'Enter');
  // 12-02 新流程：首页回车直接进对话页，问题面板在输入框上方；下面点一个选项，第 44 行点“发送”（即原来的 intake-confirm）开始匹配。
  await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
  await page.click('#adviser-chat-form [data-ask-panel] [data-key="stage"][data-value="成长期"]');
  await page.waitForSelector('#adviser-chat-form [data-action="intake-confirm"]', { timeout: 10000 });

  // 画像确认阶段：对话里只有引导 / 确认气泡，全部不应有「重新生成」
  let bubbles = await bubbleStates();
  const guideCount = bubbles.filter(item => item.text.includes('先了解几项情况') || item.text.includes('请核对企业画像')).length;
  check('画像确认阶段出现引导 / 确认气泡', guideCount >= 2, JSON.stringify(bubbles.map(item => item.text.slice(0, 24))));
  check('「先了解几项情况」「请核对企业画像」气泡都没有「重新生成」', bubbles.filter(item => item.text.includes('先了解几项情况') || item.text.includes('请核对企业画像')).every(item => !item.regen));
  check('画像确认阶段全页没有「重新生成」按钮', await page.locator('.chat-regen-button').count() === 0);

  // ---------- 2. 确认画像 → 匹配结果 ----------
  await page.click('[data-action="intake-confirm"]');
  await page.waitForSelector('#match-result-heading', { timeout: 30000 });
  await page.waitForSelector('.match-policy-grid .match-policy', { timeout: 10000 });
  bubbles = await bubbleStates();
  const resultBubble = bubbles.find(item => (item.text.includes('比对完了') || item.text.includes('已匹配到')));
  check('匹配结果气泡（「比对完了」）带「重新生成」', Boolean(resultBubble?.regen), JSON.stringify(resultBubble || {}));
  check('历史里的引导 / 确认气泡仍没有「重新生成」', bubbles.filter(item => item.text.includes('先了解几项情况') || item.text.includes('请核对企业画像')).every(item => !item.regen));
  const regenTotal = await page.locator('.chat-regen-button').count();
  check('这一页「重新生成」只出现在结果气泡（共 1 个）', regenTotal === 1, `实际 ${regenTotal} 个`);

  // ---------- 3. 选第一条政策，上传含其他公司名的 txt ----------
  await page.locator('.match-policy-grid [data-action="match-apply"]').first().click();
  await page.waitForSelector('input[data-source-upload]', { timeout: 15000 });
  // 选一个可传文字文件的上传口（排除照片 / 视频的 media 项）
  const upload = page.locator('input[data-source-upload][accept*="txt"]').first();
  const uploadCount = await page.locator('input[data-source-upload][accept*="txt"]').count();
  check('材料卡出现可上传文字文件的上传口', uploadCount >= 1, `实际 ${uploadCount} 个`);
  await upload.setInputFiles({
    name: '研发项目情况说明.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(`${COMPANY} 2026 年度研发项目情况说明\n本企业 2026 年投入研发费用 500 万元，研发人员 30 人，形成 2 项发明专利申请。\n合作单位：北京某某科技有限公司，双方按 6:4 分担费用。\n`),
  });
  await page.waitForSelector('[data-action="material-review"]', { timeout: 15000 });

  // ---------- 4. 打开材料预审抽屉 ----------
  await page.locator('[data-action="material-review"]').first().click();
  await page.waitForSelector('#match-drawer .review-block.precheck', { timeout: 10000 });
  const drawerText = (await page.$eval('#match-drawer', node => node.textContent)).replace(/\s+/g, ' ');
  check('预审清单出现「企业名称一致」', drawerText.includes('企业名称一致'));
  const nameRow = await page.$$eval('#match-drawer .precheck-list li', nodes => nodes.map(li => ({
    label: li.querySelector('b')?.textContent || '',
    state: li.querySelector('.precheck-state')?.className || '',
    text: li.textContent.replace(/\s+/g, ' '),
  })));
  const row = nameRow.find(item => item.label === '企业名称一致');
  check('「企业名称一致」记「不符合」', Boolean(row) && row.state.includes('is-fail'), JSON.stringify(row || {}));
  check('依据写明不一致的公司名和登记名称', Boolean(row) && row.text.includes('北京某某科技有限公司') && row.text.includes(`和工商登记名称“${COMPANY}”不一致`), JSON.stringify(row?.text || ''));
  const orderOk = drawerText.indexOf('企业名称一致') > drawerText.indexOf('可核实性') && drawerText.indexOf('可核实性') > 0;
  check('「企业名称一致」排在「可核实性」之后', orderOk);
  check('AI 建议里有改法：把名称改成工商登记名称', drawerText.includes(`把名称改成工商登记名称“${COMPANY}”`));
  const aiItems = await page.$$eval('#match-drawer .review-ai-item', nodes => nodes.map(node => node.textContent.replace(/\s+/g, ' ')));
  check('AI 建议条目里出现名称不一致一条（原文 / 问题 / 改法）', aiItems.some(text => text.includes('北京某某科技有限公司') && text.includes('不一致') && text.includes('把名称改成工商登记名称')), JSON.stringify(aiItems));

  // ---------- 5. 对照：材料里只写本企业名时应「通过」 ----------
  await page.locator('#match-drawer .review-file-actions input[data-source-upload]').first().setInputFiles({
    name: '研发项目情况说明.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(`${COMPANY} 2026 年度研发项目情况说明\n本企业 2026 年投入研发费用 500 万元，研发人员 30 人。\n`),
  });
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll('#match-drawer .precheck-list li')];
    const row = rows.find(li => li.querySelector('b')?.textContent === '企业名称一致');
    return row && !row.querySelector('.precheck-state')?.className.includes('is-fail');
  }, { timeout: 10000 }).then(() => check('换成只含本企业名的材料后，「企业名称一致」变为通过')).catch(() => check('换成只含本企业名的材料后，「企业名称一致」变为通过', false));
  const passText = (await page.$eval('#match-drawer', node => node.textContent)).replace(/\s+/g, ' ');
  check('通过时依据写「材料里的企业名称和工商登记一致」', passText.includes('材料里的企业名称和工商登记一致'));

  check('无页面 / 控制台错误（含 match.js 语法错误）', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300));
} catch (error) {
  check('脚本执行完成', false, String(error).slice(0, 500));
} finally {
  await context.close();
  await browser.close();
}

const failed = results.filter(item => !item.ok);
console.log(failed.length ? `\n${failed.length} 项未通过` : '\n全部通过');
process.exit(failed.length ? 1 : 0);
