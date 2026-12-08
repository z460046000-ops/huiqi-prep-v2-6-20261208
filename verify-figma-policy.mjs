// 12-02 政策列表和政策详情按设计稿改版的截图核对（design-specs/figma-1201/06、07）：
// 匹配结果（引导语、筛选行、一列政策卡）→ 打开第一条政策的详情抽屉（AI 建议、概况卡、逐项对照表、底部按钮），顺带检查原有的交互还在，最后汇总 pageerror。
// 运行：本地服务在 8774 端口时，node verify-figma-policy.mjs
// 截图存到 design-specs/figma-1201/：check-06-政策列表.png、check-07-详情.png、check-07b-对照表.png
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
// match.js 若有语法错误，script 加载失败不触发 pageerror，用 console error 兜底。
page.on('console', message => { if (message.type() === 'error') pageErrors.push(message.text()); });
const text = selector => page.$eval(selector, node => node.innerText.replace(/\s+/g, ' ').trim());
const visibleCount = selector => page.$$eval(selector, nodes => nodes.filter(node => node.offsetParent !== null && !node.hidden).length);

try {
  // ---------- 1. 首页输入企业名称回车 → 发送 → 匹配结果 ----------
  await page.goto(BASE, { waitUntil: 'load' });
  await page.fill('#start-company-name', COMPANY);
  await page.press('#start-company-name', 'Enter');
  await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
  await page.click('#adviser-chat-form [data-action="intake-confirm"]');
  await page.waitForSelector('#match-result-heading', { timeout: 30000 });
  await page.waitForSelector('.match-policy-grid .match-policy', { timeout: 10000 });

  // 引导语（heading 里还有一段只给读屏的 sr-only 文字，这里只取页面上显示的那句）
  const lead = await page.$eval('#match-result-heading', node => [...node.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent).join('').trim());
  check('结果第一句是“已匹配到N项惠企政策，可根据您的需求进行选择。详细信息如下：”', /^已匹配到\d+项惠企政策，可根据您的需求进行选择。详细信息如下：$/.test(lead), lead);
  // 筛选行
  const chips = await page.$$eval('.match-type-filter [data-type-pick]', nodes => nodes.map(node => ({ text: node.textContent.trim(), on: node.getAttribute('aria-pressed') === 'true' })));
  check('类型筛选第一个是“全部”且选中', chips[0]?.text === '全部' && chips[0]?.on, JSON.stringify(chips));
  check('“仅看进行中”在筛选行里，默认不勾选', await page.$eval('.match-result-bar [data-only-open]', node => !node.checked));
  // 卡片
  const cards = await page.$$eval('.match-policy-grid .match-policy', nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { x: Math.round(box.x), w: Math.round(box.width), grade: node.querySelector('.fg-grade-text')?.textContent.trim() || '', first: node.classList.contains('is-first'), apply: Boolean(node.querySelector('[data-action="match-apply"]')), subsidy: node.querySelector('.fg-subsidy')?.innerText.replace(/\s+/g, ' ').trim() || '', title: node.querySelector('.match-policy-open')?.textContent.trim() || '', type: node.dataset.type };
  }));
  check('结果至少 3 张政策卡', cards.length >= 3, `实际 ${cards.length} 张`);
  check('政策卡是一列（每张卡左边界、宽度相同）', cards.length > 0 && cards.every(card => card.x === cards[0].x && card.w === cards[0].w), JSON.stringify(cards.map(card => [card.x, card.w])));
  check('每张卡只显示匹配度档位（高 / 中 / 低 / 待确定）', cards.every(card => /^(高|中|低|待确定)$/.test(card.grade)), JSON.stringify(cards.map(card => card.grade)));
  check('档位为“高”的第一张是首选推荐（渐变底，is-first）', cards.filter(card => card.first).length <= 1 && (!cards.some(card => card.grade === '高') || cards.find(card => card.grade === '高').first));
  check('进行中的政策卡上有“申报”入口（match-apply）', cards.some(card => card.apply));
  const subsidyOk = await page.evaluate(() => [...document.querySelectorAll('.match-policy-grid .match-policy')].every(card => {
    const title = card.querySelector('.match-policy-open')?.textContent.trim();
    const policy = window.PolicyPublicPolicies.find(item => item.title === title);
    return Boolean(policy) && Boolean(card.querySelector('.fg-subsidy')) === Boolean(policy.subsidy);
  }));
  check('有 subsidy 的政策才显示“最高补贴金额”这一行，没有的不显示', subsidyOk);
  check('补贴行都以“最高补贴金额：”开头', cards.every(card => !card.subsidy || card.subsidy.startsWith('最高补贴金额：')), JSON.stringify(cards.map(card => card.subsidy).filter(Boolean)));
  const cardText = await text('.match-result');
  check('结果里不出现“达标度”分数', !cardText.includes('达标度'));
  await page.screenshot({ path: `${OUT}check-06-政策列表.png` });

  // 筛选、仅看进行中
  const picked = chips.find(chip => chip.text && chip.text !== '全部');
  if (picked) {
    await page.click(`.match-type-filter [data-type-pick="${picked.text}"]`);
    const left = await page.$$eval('.match-policy-grid .match-policy', nodes => nodes.filter(node => !node.hidden).map(node => node.dataset.type));
    check(`点“${picked.text}”后只剩这一类政策`, left.length > 0 && left.every(type => type === picked.text), JSON.stringify(left));
    await page.click('.match-type-filter [data-type-pick=""]');
  }
  await page.check('.match-result-bar [data-only-open]');
  // “仅看进行中”靠样式隐藏（.only-open），所以按实际显示的卡片数算。
  const onlyOpenLeft = await page.$$eval('.match-policy-grid .match-policy', nodes => ({ shown: nodes.filter(node => node.offsetParent !== null).length, open: nodes.filter(node => node.classList.contains('is-open')).length }));
  check('勾选“仅看进行中”后只剩进行中的政策', onlyOpenLeft.shown === onlyOpenLeft.open, `显示 ${onlyOpenLeft.shown} 张，进行中 ${onlyOpenLeft.open} 张`);
  await page.uncheck('.match-result-bar [data-only-open]');

  // ---------- 2. 打开第一条政策的详情抽屉 ----------
  await page.locator('.match-policy-grid .match-policy-open').first().click();
  await page.waitForSelector('#match-drawer .policy-review', { timeout: 10000 });
  await page.waitForTimeout(300);
  const panel = await page.$eval('#match-drawer .match-drawer-panel', node => ({ width: Math.round(node.getBoundingClientRect().width), bg: getComputedStyle(node).backgroundColor, x: Math.round(node.getBoundingClientRect().x) }));
  check('抽屉宽 680、贴右侧、白底', panel.width === 680 && panel.x === 1440 - 680 && panel.bg === 'rgb(255, 255, 255)', JSON.stringify(panel));
  check('抽屉标题是“政策详情”', (await text('#match-drawer-title')) === '政策详情');
  const order = await page.evaluate(() => ['.fg-advice', '.interpret-overview', '.interpret-comparison', '.interpret-more', '.interpret-disclaimer', '.feedback-row'].map(selector => {
    const node = document.querySelector(`#match-drawer ${selector}`);
    return `${selector}:${node ? Math.round(node.getBoundingClientRect().top) : '无'}`;
  }));
  const tops = await page.evaluate(() => ['.fg-advice', '.interpret-overview', '.interpret-comparison', '.interpret-more', '.interpret-disclaimer', '.feedback-row'].map(selector => {
    const node = document.querySelector(`#match-drawer ${selector}`);
    return node ? node.getBoundingClientRect().top : null;
  }));
  const present = tops.filter(top => top !== null);
  check('顺序：AI 建议 → 政策概况 → 逐项对照表 → 其余模块（自上而下）', present.length >= 4 && present.every((top, index) => index === 0 || top > present[index - 1]), order.join(' '));
  // AI 建议
  check('AI 建议块：标题“AI建议”，正文一句，说“匹配度”', (await text('#match-drawer .fg-advice h3')) === 'AI建议' && (await text('#match-drawer .fg-advice p')).includes('匹配度'));
  // 概况卡
  const factLabels = await page.$$eval('#match-drawer .interpret-facts dt', nodes => nodes.map(node => node.textContent.trim()));
  check('概况卡四项：政策类型 / 适用地区 / 申报时间 / 发布机构', JSON.stringify(factLabels) === JSON.stringify(['政策类型', '适用地区', '申报时间', '发布机构']), JSON.stringify(factLabels));
  const factsRow = await page.$$eval('#match-drawer .interpret-facts > div', nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)));
  check('四项概况在同一行', factsRow.length === 4 && factsRow.every(top => top === factsRow[0]), JSON.stringify(factsRow));
  check('概况卡右侧有匹配度大字和“匹配度 ⓘ”', (await text('#match-drawer .interpret-overview .fg-grade-label')).startsWith('匹配度') && /^(高|中|低|待确定)$/.test(await text('#match-drawer .interpret-overview .fg-grade-text')));
  check('概况卡里有“申报前确认项”', (await text('#match-drawer .fg-confirm h4')) === '申报前确认项');
  const confirmItems = await page.locator('#match-drawer .fg-confirm li').count();
  if (confirmItems > 2) {
    await page.click('#match-drawer .fg-confirm .fg-collapse');
    const collapsed = await page.evaluate(() => ({ open: document.querySelector('#match-drawer .fg-confirm').dataset.open, shown: [...document.querySelectorAll('#match-drawer .fg-confirm li')].filter(node => node.offsetParent !== null).length, label: document.querySelector('#match-drawer .fg-collapse-label').textContent }));
    check('点“收起”后申报前确认项只留前两条，文字变“展开”', collapsed.open === 'false' && collapsed.shown === 2 && collapsed.label === '展开', JSON.stringify(collapsed));
    await page.click('#match-drawer .fg-confirm .fg-collapse');
    check('再点“展开”恢复全部', (await page.evaluate(() => document.querySelector('#match-drawer .fg-confirm').dataset.open)) === 'true' && await visibleCount('#match-drawer .fg-confirm li') === confirmItems);
  } else check('申报前确认项不超过两条时不出现收起按钮', await page.locator('#match-drawer .fg-confirm .fg-collapse').count() === 0);
  await page.screenshot({ path: `${OUT}check-07-详情.png` });

  // 逐项对照表
  const stat = await text('#match-drawer .fg-cmp-stat');
  check('统计句：有X项符合政策要求，有Y项不符合政策要求，有Z项需确认', /^当前企业相关信息有\d+项符合政策要求，有\d+项不符合政策要求，有\d+项需确认$/.test(stat), stat);
  const groups = await page.$$eval('#match-drawer .fg-cmp', nodes => nodes.map(node => ({ title: node.querySelector('.fg-cmp-head span').textContent.trim(), rows: node.querySelectorAll('tbody tr').length, heads: [...node.querySelectorAll('thead th')].map(th => th.innerText.replace(/\s+/g, ' ').trim()) })));
  check('分组名只用：符合项 / 不符合项 / 待确认项，且每组都有行', groups.length > 0 && groups.every(group => ['符合项', '不符合项', '待确认项'].includes(group.title) && group.rows > 0), JSON.stringify(groups));
  check('列表是：维度 / 政策要求 / 企业信息 / 状态（不符合项多一列“操作”）', groups.every(group => JSON.stringify(group.heads.slice(0, 4)) === JSON.stringify(['维度', '政策要求', '企业信息', '状态']) && (group.title !== '不符合项' || group.heads[4] === '操作')), JSON.stringify(groups.map(group => group.heads)));
  const counted = await page.$$eval('#match-drawer .fg-cmp tbody tr', nodes => nodes.reduce((sum, node) => { sum[node.dataset.state] = (sum[node.dataset.state] || 0) + 1; return sum; }, {}));
  const statNumbers = (stat.match(/\d+(?=项)/g) || []).map(Number);
  check('统计句的三个数和表格行数对得上', statNumbers.length === 3 && statNumbers[0] === (counted.ready || 0) && statNumbers[1] === (counted.missing || 0) && statNumbers[2] === (counted.tbc || 0) + (counted.unknown || 0), `${JSON.stringify(counted)} / ${JSON.stringify(statNumbers)}`);
  check('“待补充”的行在待确认项里，状态写“待补充”，企业信息格可以点着补充', await page.$$eval('#match-drawer .fg-cmp tbody tr[data-state="unknown"]', nodes => nodes.length === 0 || nodes.every(node => node.closest('.fg-cmp').querySelector('.fg-cmp-head span').textContent.trim() === '待确认项' && node.querySelector('.comparison-state').textContent.trim() === '待补充' && Boolean(node.querySelector('[data-action="interpret-todo"]')))));
  // 分组收起 / 展开
  await page.click('#match-drawer .fg-cmp-head');
  check('点组头收起这一组', await page.evaluate(() => document.querySelector('#match-drawer .fg-cmp').dataset.open === 'false') && await visibleCount('#match-drawer .fg-cmp-body') === groups.length - 1);
  await page.click('#match-drawer .fg-cmp-head');
  check('再点组头展开', await visibleCount('#match-drawer .fg-cmp-body') === groups.length);
  await page.$eval('#match-drawer .fg-cmp-stat', node => node.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}check-07b-对照表.png` });

  // 对照表里的编辑 / 补充入口：点了出现输入框，Esc 退出、不改数据
  if (await page.locator('#match-drawer .fg-cmp [data-action="interpret-todo"]').count()) {
    await page.locator('#match-drawer .fg-cmp [data-action="interpret-todo"]').first().click();
    check('点“编辑 / 待补充”后原格变成输入框', await page.locator('#interpret-field').count() === 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check('按 Esc 退出编辑，输入框消失', await page.locator('#interpret-field').count() === 0 && await page.locator('#match-drawer .policy-review').count() === 1);
  } else check('对照表里有编辑 / 补充入口', false);
  // 差距诊断、点赞点踩还在
  check('对照表后面有差距诊断四块（已满足 / 差距 / 待补充 / 申报前请确认 之一）', await page.locator('#match-drawer .interpret-diagnosis .diag-block').count() >= 1);
  check('抽屉里有点赞点踩', await page.locator('#match-drawer .feedback-row').count() >= 1);
  // 底部操作栏
  const footer = await page.$eval('#match-drawer .interpret-footer', node => ({ height: Math.round(node.getBoundingClientRect().height), primary: node.querySelector('.button-primary')?.textContent.trim() || '', close: node.querySelector('.fg-close')?.textContent.trim() || '', bottomGap: Math.round(window.innerHeight - node.getBoundingClientRect().bottom) }));
  check('底部操作栏高 64、贴底，按钮是“申报”“关闭”', footer.height === 64 && footer.bottomGap === 0 && ['申报这项政策','先准备材料','查看办理指引','去准备材料','去申报','看办理指引'].includes(footer.primary) && footer.close === '关闭', JSON.stringify(footer));
  const bodyTop = await page.$eval('#match-drawer .match-drawer-body', node => node.scrollTop);
  check('抽屉内容区可以滚动（内容比一屏长）', bodyTop >= 0 && await page.$eval('#match-drawer .match-drawer-body', node => node.scrollHeight > node.clientHeight));
  await page.click('#match-drawer .interpret-footer .fg-close');
  await page.waitForSelector('#match-drawer', { state: 'detached', timeout: 5000 });
  check('点“关闭”抽屉收起', true);

  // ---------- 3. 再点卡片右侧匹配度那一块（不是按钮）打开详情，点“申报”进入下一步 ----------
  // 这一块不接收鼠标、由铺满卡片的标题按钮接住，Playwright 的 click 会判定被遮挡，所以按坐标点。
  await page.locator('.match-policy-grid .match-policy').first().scrollIntoViewIfNeeded();
  const gradeBox = await page.locator('.match-policy-grid .match-policy .fg-grade').first().boundingBox();
  await page.mouse.click(gradeBox.x + gradeBox.width / 2, gradeBox.y + 8);
  await page.waitForSelector('#match-drawer .policy-review', { timeout: 10000 });
  check('点卡片右侧匹配度区域也能打开详情', true);
  await page.click('#match-drawer .interpret-footer .button-primary');
  await page.waitForSelector('#match-drawer', { state: 'detached', timeout: 5000 });
  // 没有申报模板的政策直接进办理指引，其余进整理申报材料。
  const hash = await page.evaluate(() => decodeURIComponent(location.hash));
  check('抽屉里点“申报”选定这项政策，进入下一步（整理申报材料 / 办理指引）', /work=(assembly|guidance)/.test(hash), hash);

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
