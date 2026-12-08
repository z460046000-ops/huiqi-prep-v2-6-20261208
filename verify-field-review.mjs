// V2.6 字段核对回归：先 `python3 -m http.server 8776` 起静态服务，再 `node verify-field-review.mjs`。截图落在 design-specs/field-review-1207/。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');
const BASE = 'http://127.0.0.1:8776/';
const OUT = '/Users/zhangzhengao/Documents/Agentwan/designs/2026-12-07-huiqi-prep-v2.6/design-specs/field-review-1207/';
const COMPANY = '广州中望龙腾软件股份有限公司', POLICY = 'bj-zjw-scenarios-2026';
const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
let dialogChoice = 'accept'; page.on('dialog', d => dialogChoice === 'accept' ? d.accept() : d.dismiss());
const text = sel => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const shot = async name => { await page.waitForTimeout(350); await page.screenshot({ path: OUT + name }); };
try {
  await page.goto(BASE, { waitUntil: 'load' });
  const taskId = await page.evaluate(({ name, policyId }) => {
    const S = window.PolicyStore, M = window.PolicyMatch;
    const task = S.createTask({ title: `${name} · 政策申报`, request: `为${name}准备申报材料。`, company: { name, ...M.apiProfile(name) }, intake: { stage: 'ready', answers: {}, files: [] } });
    const apply = document.createElement('button'); apply.type = 'button'; apply.hidden = true;
    Object.assign(apply.dataset, { action: 'match-apply', task: task.id, policy: policyId }); document.body.append(apply); apply.click(); apply.remove();
    return task.id;
  }, { name: COMPANY, policyId: POLICY });
  await page.waitForSelector('.fg-up.is-simple .fg-up-card.is-required input[data-source-generate]', { timeout: 15000 });
  const files = [
    { name: '博锐传感_企业基本情况登记表.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('企业名称 常州博锐传感技术股份有限公司\n') },
    { name: '博锐传感_近三年经济效益和经营情况.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('营收\n') },
    { name: '营业执照副本.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') },
    { name: '营业执照副本扫描件.png', mimeType: 'image/png', buffer: Buffer.from('png') },
  ];
  check('空态（89-10637 简版）：无区块/分组/单选，必填卡两个 80×80 上传按钮并排', await page.locator('.fg-up.is-simple').count() === 1 && await page.locator('.fg-up-section').count() === 0 && await page.locator('.fg-up-card.is-required .fg-up-tile').count() === 2 && await page.locator('.fg-up-card.is-required .fg-up-mode').count() === 0 && (await text('.fg-up-card.is-required .fg-up-fold')).includes('待上传'));
  await shot('00a-空态简版.png');
  await page.locator('input[data-source-generate]').first().setInputFiles(files);
  await page.waitForSelector('#match-drawer .field-review', { timeout: 15000 });
  check('批量上传后抽屉打开，进入字段核对', await page.locator('#match-drawer .field-review').count() === 1);
  check('有了核对中的材料（单必填）→ 面板仍在输入框卡里，仍是简版卡；气泡里不带面板', await page.locator('#adviser-chat-form .fg-up').count() === 1 && await page.locator('.chat-messages .fg-up').count() === 0 && await page.locator('.fg-up-section').count() === 0);
  check('抽屉顶部一行汇总句（浅蓝底，≤ 44 高）', (await text('#match-drawer .fg-cmp-stat')).includes('待你处理 7 项') && (await text('#match-drawer .fg-cmp-stat')).includes('内容有冲突 3') && (await page.$eval('#match-drawer .fg-cmp-stat', n => n.getBoundingClientRect().height)) <= 44, await text('#match-drawer .fg-cmp-stat'));
  check('五个分组都在，顺序 = 冲突 / 需人工 / 待核实 / 待补充 / 已填', JSON.stringify(await page.$$eval('#match-drawer .field-group', ns => ns.map(n => n.dataset.group))) === JSON.stringify(['conflict', 'manual_only', 'low_confidence', 'missing', 'filled']));
  check('默认：冲突、需人工展开；待核实、待补充、已填折叠', JSON.stringify(await page.$$eval('#match-drawer .field-group', ns => ns.map(n => n.dataset.open))) === JSON.stringify(['true', 'true', 'false', 'false', 'false']));
  check('冲突行有 3 个候选', await page.locator('#match-drawer [data-field-row="company"] .field-chip').count() === 3);
  check('底部操作栏三个按钮；有冲突时「生成并上传」禁用、「保存字段」禁用', await page.locator('#match-drawer .field-review-footer .button').count() === 3 && await page.locator('#match-drawer [data-action="field-render"]').isDisabled() && await page.locator('#match-drawer [data-action="field-save"]').isDisabled());
  check('图片没读出文字 → 黄条降级提示', (await text('#match-drawer .field-review-degraded')).includes('没解析出文字'), await text('#match-drawer .field-review-degraded'));
  check('材料块：区块 / 分组「项目申报材料」/ 卡片三层；标题带「—— AI 组稿」无查看；说明行右侧「重新生成」+ 一行汇总右侧「继续核对」；无文件行/换资料', (await text('.fg-up-card .fg-up-head')).includes('—— AI 组稿') && await page.locator('.fg-up-card .fr-head-act').count() === 0 && (await text('.fg-up-card .fr-lead')).includes('待你处理 7') && (await text('.fg-up-card .fr-lead .fr-open')).includes('继续核对') && await page.locator('.fg-up-card.is-required .fr-file').count() === 0 && (await text('.fg-up-card.is-required .fr-lead .fr-regen')) === '重新生成' && !(await page.locator('.fg-up-card.is-required').textContent()).includes('换资料') && (await text('.fg-up-card .fg-up-fold')).includes('待核对 7 项'));
  await page.locator('#match-drawer .match-drawer-close').click(); await page.waitForTimeout(300);
  await shot('00-材料块-待核对.png');
  await page.locator('.fg-up-card .fr-open').click();
  await page.waitForSelector('#match-drawer .field-review', { timeout: 5000 });
  check('点「继续核对」打开抽屉', await page.locator('#match-drawer .field-review').count() === 1);
  await page.locator('#match-drawer .match-drawer-close').click(); await page.waitForTimeout(200);
  await page.locator('.fg-up-card .fr-open').click();
  await page.waitForSelector('#match-drawer .field-review', { timeout: 5000 });
  await shot('01-核对中-默认.png');

  // 选候选
  await page.locator('#match-drawer [data-field-row="company"] .field-chip').first().click();
  check('点候选后：输入框带入值、「1 项未保存」、「保存字段」可点', await page.$eval('#match-drawer [data-field-input="company"]', i => i.value) === COMPANY && (await text('#match-drawer .field-unsaved')).includes('1 项未保存') && !(await page.locator('#match-drawer [data-action="field-save"]').isDisabled()));
  // 手填一个需人工
  await page.locator('#match-drawer [data-field-input="recommend_unit"]').fill('广州市工业和信息化局');
  check('手填后「2 项未保存」', (await text('#match-drawer .field-unsaved')).includes('2 项未保存'));
  await shot('02-核对中-有未保存修改.png');

  // 关闭守卫：取消 → 留下
  await page.locator('#match-drawer .match-drawer-scrim').click({ position: { x: 200, y: 400 }, force: true });
  check('有未保存修改点空白 → 页内确认框（继续核对 / 不保存 / 保存并关闭）', await page.locator('.fr-dialog').count() === 1 && (await page.locator('.fr-dialog h3').textContent()).includes('2 项改动还没保存') && (await page.locator('.fr-dialog .button').allTextContents()).join('|') === '继续核对|不保存|保存并关闭');
  await shot('22-未保存确认框.png');
  await page.locator('.fr-dialog .fr-dialog-text').click();
  check('点「继续核对」→ 确认框关掉，抽屉和改动都在', await page.locator('.fr-dialog').count() === 0 && await page.locator('#match-drawer').count() === 1 && (await text('#match-drawer .field-unsaved')).includes('2 项未保存'));

  // 重新补缺
  await page.locator('#match-drawer [data-action="field-refill"]').click();
  await page.waitForTimeout(500);
  check('重新补缺：待补充 6→3、待核实 8→11，新补行高亮，toast', (await text('#match-drawer .fg-cmp-stat')).includes('待补充 3') && (await text('#match-drawer .fg-cmp-stat')).includes('待核实 11') && await page.locator('#match-drawer tr.is-new').count() === 3 && await page.locator('#match-drawer .field-group[data-group="low_confidence"]').getAttribute('data-open') === 'true', await text('#toast').catch(() => ''));
  await shot('03-重新补缺后.png');

  // 保存字段
  await page.locator('#match-drawer [data-action="field-save"]').click();
  await page.waitForTimeout(400);
  check('保存字段：冲突 3→2（企业名称变已填），显示「已保存」', (await text('#match-drawer .fg-cmp-stat')).includes('内容有冲突 2') && (await text('#match-drawer .field-saved')) === '已保存' && await page.$eval('#match-drawer [data-field-row="recommend_unit"] .field-status', n => n.className).then(c => c.includes('is-filled')));
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), 'huiqi-field-review-v26');
  check('保存落到 localStorage（下次进来还在）', Object.values(stored).some(j => j.fields.find(f => f.id === 'company')?.status === 'filled'));
  await shot('04-保存字段后.png');

  // 刷新后还在
  await page.goto(BASE + '#task?task=' + taskId + '&work=assembly', { waitUntil: 'load' });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.fg-up-card .fr-open', { timeout: 15000 });
  { const stat = await text('.fg-up-card .fr-lead').catch(() => ''); check('刷新后材料块显示「核对中」进度和「继续核对」', stat.includes('待你处理 5') && (await text('.fg-up-card .fr-open').catch(() => '')).includes('继续核对'), stat); }
  await page.locator('.fg-up-card .fr-open').first().click();
  await page.waitForSelector('#match-drawer .field-review', { timeout: 10000 });
  check('刷新后重新打开：核对状态还在（企业名称已填）', await page.$eval('#match-drawer [data-field-row="company"] .field-status', n => n.className).then(c => c.includes('is-filled')));

  // 全部确认
  if (await page.locator('#match-drawer .field-group[data-group="low_confidence"]').getAttribute('data-open') === 'false') await page.locator('#match-drawer [data-action="field-group-toggle"][data-group="low_confidence"]').click();
  await page.locator('#match-drawer [data-action="field-confirm-all"]').click();
  await page.waitForTimeout(300);
  check('「全部确认」：11 项待核实一次进未保存', (await text('#match-drawer .field-unsaved')).includes('11 项未保存'), await text('#match-drawer .field-unsaved').catch(()=>''));
  await page.locator('#match-drawer [data-action="field-save"]').click(); await page.waitForTimeout(300);
  check('保存后待核实清零、已填 +11', (await text('#match-drawer .fg-cmp-stat')).includes('待核实 0') && (await text('#match-drawer .fg-cmp-stat')).includes('已填 21 项'));
  // 解决剩余冲突 → 生成
  for (const id of ['credit', 'apply_date']) await page.locator(`#match-drawer [data-field-row="${id}"] .field-chip`).first().click();
  await page.locator('#match-drawer [data-action="field-save"]').click();
  await page.waitForTimeout(300);
  check('冲突清零 → 「生成并上传」可点', !(await page.locator('#match-drawer [data-action="field-render"]').isDisabled()));
  await page.locator('#match-drawer [data-action="field-render"]').click();
  await page.waitForSelector('#match-drawer .field-review.is-busy', { timeout: 5000 });
  await shot('05-生成中.png');
  await page.waitForSelector('#match-drawer .field-rendered', { timeout: 15000 });
  check('生成后：顶部横幅 + 下载 Word 按钮', (await text('#match-drawer .field-rendered strong')) === '已生成并上传到材料清单' && (await text('#match-drawer .field-rendered .button')) === '下载 Word' && await page.locator('#match-drawer .field-review-footer').count() === 0);
  await shot('06-已生成.png');

  // 下载
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.locator('#match-drawer .field-rendered .button').click()]);
  check('点击下载 Word 真的下载', Boolean(download), download?.suggestedFilename());
  // 重新核对
  await page.locator('#match-drawer [data-action="field-review-reopen"]').click();
  await page.waitForSelector('#match-drawer .field-review-footer', { timeout: 5000 });
  check('「重新核对」回到核对态', await page.locator('#match-drawer .field-review').count() === 1);
  // 关闭 → 卡片
  await page.locator('#match-drawer .match-drawer-close').click();
  await page.waitForTimeout(300);
  check('关闭后回到页面：材料块显示已上传的成稿文件', await page.locator('.fg-up-card[data-status="ready"]').count() >= 1, await text('.fg-up-card[data-status="ready"] .fg-up-title').catch(() => ''));
  await shot('07-页面材料卡.png');
} catch (e) { check('脚本执行完成', false, String(e).slice(0, 600)); }
check('无页面报错', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${results.filter(r => r.ok).length}/${results.length} 通过`);
