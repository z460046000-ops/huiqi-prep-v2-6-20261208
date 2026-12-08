// 12-02 上传资料按设计稿改版的截图核对（design-specs/figma-1201/08、08b、09）：
// 1) 设计稿同款政策（住建场景征集：1 份必填 + 2 份选填）进整理申报材料 → 面板 → 传一个读不出文字的 PDF → 重新上传 txt、传一张照片；
// 2) 主流程（舜宇 → 揭榜挂帅）：选政策后出现面板，必传文件传齐后才出下一步；
// 3) 入口“整理申报材料”：选政策 → 填企业 → 确认条件 → 面板；AI 自动提取、整理；
// 4) 复现 verify-regen-precheck.mjs 第 5 步（抽屉里重新上传后「企业名称一致」变为通过），失败时打印现场；
// 5) 输入框卡的“+”和拖拽：一次传多个文件，按文件名自动对应，对不上的让用户选；收起 / 展开；删除。
// 运行：本地服务在 8774 端口时，node verify-figma-upload.mjs
// 截图存到 design-specs/figma-1201/：check-08-上传资料.png、check-09-报错.png、check-08b-上传后.png
// 上传用的 PDF、txt 在内存里生成，图片取 assets/default-avatar.png，不往项目里放文件。
// 注：GLM 执行会话里 node 脚本被权限拦截，这个脚本写完后没有跑过，第一次运行请以实际输出为准。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');

const BASE = 'http://localhost:8774/';
const OUT = 'design-specs/figma-1201/';
const COMPANY = '浙江舜宇光学有限公司';
const JINJIAN = '北京久其金建科技有限公司';
const DESIGN_POLICY = 'bj-zjw-scenarios-2026';                       // 设计稿里的政策（今天已截止，匹配结果里不出现，下面直接建任务选它）
const FORM = '北京市住房城乡建设领域创新应用场景表';
const FORM_FILE = `${FORM}.pdf`;
const TEXT_FILE = `${FORM}.txt`;
const PANEL = '#adviser-chat-form [data-upload-panel]';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

// 一个够不上的 PDF（读不出文字）：按设计稿凑到 424.05 KB。
const pdfBytes = (size = 434227) => {
  const head = '%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>\nendobj\ntrailer\n<</Size 4/Root 1 0 R>>\n%%EOF\n';
  return Buffer.from(head + `%${'A'.repeat(Math.max(0, size - head.length - 2))}\n`);
};
const pdf = pdfBytes();
const pdf2 = pdfBytes(2048);
const png = readFileSync(new URL('assets/default-avatar.png', import.meta.url));
const txt = body => ({ name: TEXT_FILE, mimeType: 'text/plain', buffer: Buffer.from(body) });
const watch = page => { const errors = []; page.on('pageerror', error => errors.push(`pageerror: ${error}`)); page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); }); return errors; };
const step = async (title, run) => { console.log(`\n---------- ${title} ----------`); try { await run(); } catch (error) { check(`${title}：脚本执行完成`, false, String(error).slice(0, 700)); } };

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

try {
  await step('1. 设计稿同款政策：面板 → 读不出文字 → 重新上传', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 800 } });
    const page = await context.newPage();
    const errors = watch(page);
    page.on('dialog', dialog => dialog.accept());
    const text = selector => page.$eval(selector, node => node.textContent.replace(/\s+/g, ' ').trim());
    const style = (selector, props) => page.$eval(selector, (node, keys) => { const r = node.getBoundingClientRect(), s = getComputedStyle(node); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), ...Object.fromEntries(keys.map(key => [key, s[key]])) }; }, props);
    await page.goto(BASE, { waitUntil: 'load' });
    await page.evaluate(({ name, policyId }) => {
      const S = window.PolicyStore, M = window.PolicyMatch;
      const task = S.createTask({ title: `${name} · 政策申报`, request: `为${name}准备申报材料。`, company: { name, ...M.apiProfile(name) }, intake: { stage: 'ready', answers: {}, files: [] } });
      // 同 scenarios.js：造一个看不见的“申报”按钮点一下，走原来选政策的逻辑（chooseStep）。
      const apply = document.createElement('button');
      apply.type = 'button';
      apply.hidden = true;
      Object.assign(apply.dataset, { action: 'match-apply', task: task.id, policy: policyId });
      document.body.append(apply);
      apply.click();
      apply.remove();
    }, { name: COMPANY, policyId: DESIGN_POLICY });
    await page.waitForSelector(PANEL, { timeout: 15000 });

    check('对话区：用户消息小标签“整理申报材料”+ 企业名', (await text('.fg-upload .chat-user-chip')).includes('整理申报材料') && (await text('.fg-upload .chat-user-text')) === COMPANY);
    const lead = await text('.fg-upload');
    check('对话区先说一句引导（N、X、Y 对得上）', lead.includes('根据匹配的政策需要上传 3 个文件。麻烦您上传相关文件（1份必填文件，2份选填文件），之后我来审核文件的匹配度。'), lead);
    check('引导语上面是“正在处理”，下面是状态行“正在询问用户”', (await text('.fg-upload .fg-process-title')) === '正在处理' && (await text('.fg-upload .fg-status')) === '正在询问用户');
    const form = await style('#adviser-chat-form', ['borderTopColor', 'borderRadius', 'backgroundColor']);
    const placeholder = await page.$eval('#adviser-message', node => ({ placeholder: node.placeholder, required: node.required }));
    check('材料面板在输入框卡里（同一张白卡），placeholder 已换、输入框不必填', placeholder.placeholder === '拖拽文件到此区域或点击 ＋ 上传，可多份文件一起上传AI会自动识别。' && placeholder.required === false && form.backgroundColor === 'rgb(255, 255, 255)' && form.borderRadius === '16px', JSON.stringify({ form, placeholder }));
    check('对话里不再有旧的材料卡气泡（.prep-bubble 为 0）', await page.locator('.adviser-card .prep-bubble').count() === 0);
    const cards = await page.$$eval(`${PANEL} .fg-up-card`, nodes => nodes.map(node => ({ tag: node.querySelector('.fg-up-tag').textContent.trim(), title: node.querySelector('.fg-up-title').textContent.trim(), note: node.querySelector('.fg-up-note')?.textContent.trim() || '', entries: [...node.querySelectorAll('.fg-up-entry-title')].map(n => n.textContent.trim()), tiles: node.querySelectorAll('.fg-up-tile').length, info: node.querySelectorAll('.help-tip').length, fold: Boolean(node.querySelector('[data-action="upload-fold"]')) })));
    check('3 块材料：1 必填（材料1：… + 两个入口并排）+ 2 选填，每块有 ⓘ 和右上角 ×', cards.length === 3 && cards[0].tag === '必填' && cards[0].title === `材料1：${FORM}` && cards[0].entries.join('|') === `上传${FORM}|上传多个文件AI自动提取、整理` && cards[0].tiles === 2 && cards[0].info === 3 && cards[0].fold && cards.slice(1).every(card => card.tag === '选填' && card.tiles === 1 && !card.entries.length && card.info === 1 && card.fold), JSON.stringify(cards));
    const panel = await style(PANEL, ['borderBottomWidth']);
    const tile = await style(`${PANEL} .fg-up-tile`, ['borderTopStyle', 'borderRadius']);
    const [entry, entry2] = [await style(`${PANEL} .fg-up-entry:nth-child(1)`, ['backgroundColor', 'borderRadius']), await style(`${PANEL} .fg-up-entry:nth-child(2)`, ['backgroundColor', 'borderRadius'])];
    const tag = await style(`${PANEL} .fg-up-tag`, ['backgroundColor', 'color']);
    check('面板在卡片内部，下边有 1px 分隔线', panel.y > form.y && panel.y + panel.h < form.y + form.h && panel.borderBottomWidth === '1px', JSON.stringify({ form, panel }));
    check('上传按钮 80×80、虚线边框、圆角 8；两个入口各占一半、间距 12、背景 #f7f7f7、圆角 8', tile.w === 80 && tile.h === 80 && tile.borderTopStyle === 'dashed' && tile.borderRadius === '8px' && entry.w === entry2.w && entry2.x - (entry.x + entry.w) === 12 && entry.backgroundColor === 'rgb(247, 247, 247)' && entry.borderRadius === '8px', JSON.stringify({ tile, entry, entry2 }));
    check('必填标签：背景 #ffece8、文字 #f53f3f、高 20', tag.backgroundColor === 'rgb(255, 236, 232)' && tag.color === 'rgb(245, 63, 63)' && tag.h === 20, JSON.stringify(tag));
    check('官方模板链接跟在引导语下面', (await text('.fg-upload .chat-gap-templates')).includes('官方模板'), await text('.fg-upload .chat-gap-templates').catch(() => '（没有）'));
    check('顶部步骤：完成的第一步圆里是对勾（序号隐藏）', await page.$eval('.step-card.is-done', node => getComputedStyle(node.querySelector('.step-num')).display === 'none' && getComputedStyle(node.querySelector('.step-icon'), '::before').content !== 'none' && getComputedStyle(node.querySelector('.step-icon'), '::after').content === 'none'));
    await page.screenshot({ path: `${OUT}check-08-上传资料.png` });

    // 读不出文字：传一个 PDF
    await page.locator('input[data-source-upload][accept*="pdf"]').first().setInputFiles({ name: FORM_FILE, mimeType: 'application/pdf', buffer: pdf });
    await page.waitForSelector(`${PANEL} .fg-up-file.is-error`, { timeout: 15000 });
    const alert = await style(`${PANEL} .fg-up-alert`, ['backgroundColor', 'color', 'borderRadius', 'padding']);
    const bad = await style(`${PANEL} .fg-up-file.is-error`, ['borderTopColor', 'borderTopWidth', 'borderRadius', 'padding']);
    const badNote = await style(`${PANEL} .fg-up-file.is-error .fg-up-file-note`, ['color', 'fontSize']);
    check('读不出文字：材料块里出现红色提示条（背景 #ffece8、文字 #f53f3f、圆角 8、内边距 8 12）', (await text(`${PANEL} .fg-up-alert`)) === '您上传的文件无法读取相关文字，请重新核对并上传。' && alert.backgroundColor === 'rgb(255, 236, 232)' && alert.color === 'rgb(245, 63, 63)' && alert.borderRadius === '8px' && alert.padding === '8px 12px', JSON.stringify(alert));
    check('文件卡边框变红（1px #f53f3f），文件名下方红字“请重新上传”，下面保留“+ 上传”虚线按钮', bad.borderTopColor === 'rgb(245, 63, 63)' && bad.borderTopWidth === '1px' && (await text(`${PANEL} .fg-up-file.is-error strong`)) === FORM_FILE && (await text(`${PANEL} .fg-up-file.is-error .fg-up-file-note`)) === '请重新上传' && badNote.color === 'rgb(245, 63, 63)' && await page.locator(`${PANEL} .fg-up-tile.is-wide`).count() === 1 && (await page.$eval(`${PANEL} .fg-up-file-icon`, node => node.getAttribute('class'))) === 'fg-up-file-icon is-pdf', JSON.stringify({ bad, badNote }));
    check('红色提示条只在这一块里（其它材料块没有）', await page.locator(`${PANEL} .fg-up-alert`).count() === 1);
    // 等顶部提示消失再截图（设计稿里没有提示条）
    await page.waitForTimeout(3200);
    await page.$eval(PANEL, node => { node.scrollTop = 0; });
    await page.screenshot({ path: `${OUT}check-09-报错.png` });

    // 选填照片：传一张图片
    await page.locator(`${PANEL} .fg-up-card`).nth(1).locator('input[data-source-upload]').setInputFiles({ name: '应用效果照片.png', mimeType: 'image/png', buffer: png });
    await page.waitForSelector(`${PANEL} .fg-up-thumb img`, { timeout: 15000 });
    const thumb = await style(`${PANEL} .fg-up-thumb`, ['borderRadius']);
    const remove = await style(`${PANEL} .fg-up-thumb-remove`, ['backgroundColor', 'color']);
    check('图片类显示 80×80 缩略图（圆角 8），右上角 16px 黑色圆形白色 ×', thumb.w === 80 && thumb.h === 80 && thumb.borderRadius === '8px' && remove.w === 16 && remove.h === 16 && remove.backgroundColor === 'rgb(0, 0, 0)' && remove.color === 'rgb(255, 255, 255)', JSON.stringify({ thumb, remove }));

    // 重新上传：点文件卡下面的“+ 上传”虚线按钮，换成能读出文字的 txt
    await page.locator(`${PANEL} .fg-up-tile.is-wide input`).setInputFiles(txt('场景名称：建筑工程数字孪生平台\n申报单位：测试企业\n场景类别：BIM 与数字孪生\n技术方案：平台分层架构。\n落地应用案例：3 个项目。\n成效：工期缩短 20%。\n专利：2 项。\n软著：3 项。\n'));
    await page.waitForSelector(`${PANEL} .fg-up-file:not(.is-error)`, { timeout: 15000 });
    const good = await style(`${PANEL} .fg-up-file`, ['borderTopColor', 'borderRadius', 'padding']);
    check('重新上传后恢复：文件卡（文件名、大小 KB、右侧删除图标），红色提示条消失；文件卡占左边一半', (await text(`${PANEL} .fg-up-file strong`)) === TEXT_FILE && /^\d+\.\d{2} KB$/.test(await text(`${PANEL} .fg-up-file-note`)) && await page.locator(`${PANEL} .fg-up-alert`).count() === 0 && await page.locator(`${PANEL} .fg-up-file-remove`).count() === 1 && await page.locator(`${PANEL} .fg-up-tile.is-wide`).count() === 0 && good.borderTopColor === 'rgb(236, 236, 236)' && good.borderRadius === '8px' && good.padding === '10px 12px' && good.x - panel.x === 12 && Math.abs(good.w - (panel.w / 2 - 18)) <= 1, JSON.stringify({ good, panel }));
    await page.waitForTimeout(3200);
    await page.$eval(PANEL, node => { node.scrollTop = 0; });
    await page.screenshot({ path: `${OUT}check-08b-上传后.png` });

    // 收起 / 展开
    const fold = page.locator(`${PANEL} .fg-up-fold`).nth(2);
    const video = `${PANEL} .fg-up-card:nth-of-type(3)`;
    await fold.click();
    check('点右上角 × 收起这一块（只剩块头），按钮变成“展开”', await page.$eval(video, node => node.classList.contains('is-collapsed') && getComputedStyle(node.querySelector('.fg-up-body')).display === 'none') && await fold.getAttribute('aria-expanded') === 'false' && (await text(`${PANEL} .fg-up-fold-open`)) === '展开');
    await fold.click();
    check('再点“展开”恢复', await page.$eval(video, node => !node.classList.contains('is-collapsed') && getComputedStyle(node.querySelector('.fg-up-body')).display !== 'none') && await fold.getAttribute('aria-expanded') === 'true');
    // 删除
    await page.locator(`${PANEL} .fg-up-thumb-remove`).click();
    await page.waitForSelector(`${PANEL} .fg-up-thumb`, { state: 'detached', timeout: 10000 });
    check('点缩略图的 × 删除后，这块回到上传按钮', await page.locator(`${PANEL} .fg-up-card`).nth(1).locator('.fg-up-tile').count() === 1);
    // 材料抽屉
    await page.locator(`${PANEL} .fg-up-file-open`).click();
    await page.waitForSelector('#match-drawer .review-block.precheck', { timeout: 10000 });
    check('点文件卡打开材料抽屉（预审清单、AI 建议）', await page.locator('#match-drawer .review-ai').count() === 1);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#match-drawer', { state: 'detached', timeout: 5000 });

    // 输入框卡的“+”：一次传多个文件
    await page.setInputFiles('#intake-files', [{ name: FORM_FILE, mimeType: 'application/pdf', buffer: pdf }, { name: '其他说明.pdf', mimeType: 'application/pdf', buffer: pdf2 }]);
    await page.waitForSelector(`${PANEL} .fg-up-assign`, { timeout: 15000 });
    check('“+”一次传多个文件：文件名对得上的进了对应材料，对不上的让用户选', await page.locator(`${PANEL} .fg-up-assign`).count() === 1 && (await text(`${PANEL} .fg-up-assign`)).includes('其他说明.pdf') && (await text(`${PANEL} .fg-up-file strong`)) === FORM_FILE, await text(`${PANEL} .fg-up-assign`));
    await page.locator(`${PANEL} .fg-up-assign select`).selectOption('__none');
    await page.locator(`${PANEL} .fg-up-assign [data-action="check-assign"]`).click();
    await page.waitForSelector(`${PANEL} .fg-up-assign`, { state: 'detached', timeout: 5000 });
    check('选“不属于清单”后点确定，提示消失', true);
    // 拖拽：在页面里造一个带文件的 drop 事件
    await page.evaluate(name => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['场景名称：测试\n申报单位：测试企业\n技术方案：平台。\n落地应用案例：2 个。\n成效：成本下降。\n专利：1 项。\n软著：2 项。\n'], name, { type: 'text/plain' }));
      document.querySelector('#adviser-chat-form[data-upload]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, TEXT_FILE);
    await page.waitForFunction(name => document.querySelector('[data-upload-panel] .fg-up-file strong')?.textContent === name && !document.querySelector('[data-upload-panel] .fg-up-file.is-error'), TEXT_FILE, { polling: 200, timeout: 15000 });
    check('文件拖到输入框卡上，也会自动对应到材料', true);

    check('无 pageerror / 控制台错误', errors.length === 0, errors.join(' | ').slice(0, 400));
    await context.close();
  });

  await step('2. 主流程：舜宇 → 匹配 → 揭榜挂帅 → 整理申报材料', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 800 } });
    const page = await context.newPage();
    const errors = watch(page);
    const text = selector => page.$eval(selector, node => node.textContent.replace(/\s+/g, ' ').trim());
    await page.goto(BASE, { waitUntil: 'load' });
    await page.fill('#start-company-name', COMPANY);
    await page.press('#start-company-name', 'Enter');
    await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
    await page.click('#adviser-chat-form [data-action="intake-confirm"]');
    await page.waitForSelector('#match-result-heading', { timeout: 30000 });
    await page.click(`.match-policy-grid [data-action="match-apply"][data-policy="bj-edz-jbgsh-2026"]`);
    await page.waitForSelector(PANEL, { timeout: 15000 });
    const lead = await text('.fg-upload');
    check('选政策后进入整理申报材料：一句引导（只有必填时不写“0份选填”）', lead.includes('根据匹配的政策需要上传 1 个文件。麻烦您上传相关文件（1份必填文件），之后我来审核文件的匹配度。') && (await text('.fg-upload .fg-status')) === '正在询问用户', lead);
    check('面板里有 1 块必填材料，两个入口', await page.locator(`${PANEL} .fg-up-card`).count() === 1 && (await text(`${PANEL} .fg-up-card`)).includes('上传多个文件AI自动提取、整理'));
    check('必传文件没传时没有下一步（.chat-confirmation-row 为 0）', await page.locator('.adviser-card .chat-confirmation-row').count() === 0);
    await page.locator('input[data-source-upload][accept*="txt"]').first().setInputFiles({ name: '揭榜挂帅项目申报书.txt', mimeType: 'text/plain', buffer: Buffer.from('榜单任务：智能网联汽车数据平台。\n研究内容：车路云一体化。\n技术路线：分层架构。\n考核指标：时延低于 100 毫秒。\n应用示范：2 个园区。\n经费预算：500 万元。\n') });
    await page.waitForSelector('.adviser-card .chat-confirmation-row', { timeout: 15000 });
    check('必传文件传齐后出现“材料传好了”和下一步', (await text('.adviser-card')).includes('材料传好了') && (await text(`${PANEL} .fg-up-file strong`)) === '揭榜挂帅项目申报书.txt');
    check('无 pageerror / 控制台错误', errors.length === 0, errors.join(' | ').slice(0, 400));
    await context.close();
  });

  await step('3. 入口“整理申报材料”：选政策 → 填企业 → 确认条件 → 面板', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 800 } });
    const page = await context.newPage();
    const errors = watch(page);
    const text = selector => page.$eval(selector, node => node.textContent.replace(/\s+/g, ' ').trim());
    await page.goto(`${BASE}#dashboard?work=assembly`, { waitUntil: 'load' });
    // 入口 2 先在输入框里输入政策名称（回车），从结果里选一项，再填企业名称。
    await page.waitForSelector('#pick-message', { timeout: 10000 });
    await page.fill('#pick-message', '揭榜挂帅');
    await page.press('#pick-message', 'Enter');
    await page.waitForSelector('.policy-pick-list button.policy-pick', { timeout: 10000 });
    await page.locator('.policy-pick-list button.policy-pick').first().click();
    await page.waitForSelector('.company-inline-form input', { timeout: 10000 });
    await page.locator('.company-inline-form input').fill(JINJIAN);
    await page.locator('.company-inline-form button[type="submit"]').click();
    await page.waitForSelector('[data-action="policy-check-confirm"]', { timeout: 15000 });
    check('确认条件之前还没有材料面板', await page.locator(PANEL).count() === 0);
    await page.click('[data-action="policy-check-confirm"]');
    await page.waitForSelector(PANEL, { timeout: 15000 });
    check('确认后出现面板，对话里先说对照结果，再说一句引导', (await text('.fg-upload')).includes('对照完了') && (await text('.fg-upload')).includes('根据匹配的政策需要上传 1 个文件') && await page.locator('.fg-upload .chat-message-row.is-user').count() === 0, (await text('.fg-upload')).slice(0, 120));
    // AI 自动提取、整理：第二个入口一次传两份资料
    await page.locator(`${PANEL} [data-source-generate]`).setInputFiles([
      { name: '企业介绍.txt', mimeType: 'text/plain', buffer: Buffer.from('本项目是榜单任务智能网联汽车数据平台。\n研究内容：车路云一体化。\n技术路线：分层架构，边缘计算。\n考核指标：时延低于 100 毫秒，接入 1000 台设备。\n应用示范：在 2 个园区落地。\n经费预算：人工费 200 万元，设备费 300 万元。\n') },
      { name: '项目记录.txt', mimeType: 'text/plain', buffer: Buffer.from('2026 年已开展预研，完成需求整理。\n') },
    ]);
    await page.waitForSelector(`${PANEL} .fg-up-file`, { timeout: 20000 });
    check('“上传多个文件AI自动提取、整理”生成初稿：文件卡写“AI 已生成”', (await text(`${PANEL} .fg-up-file strong`)) === '“揭榜挂帅”项目申报书.doc' && (await text(`${PANEL} .fg-up-file-note`)) === 'AI 已生成' && await page.locator('.adviser-card .chat-confirmation-row').count() === 1, await text(`${PANEL} .fg-up-card`));
    check('无 pageerror / 控制台错误', errors.length === 0, errors.join(' | ').slice(0, 400));
    await context.close();
  });

  await step('4. 复现 verify-regen-precheck.mjs 第 5 步（抽屉里重新上传）', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = watch(page);
    const state = () => page.evaluate(() => {
      const task = window.PolicyStore.getState().tasks[0];
      const source = task?.sources.find(item => item.provided || item.fileName) || task?.sources[0];
      return {
        drawer: Boolean(document.querySelector('#match-drawer')),
        precheck: document.querySelectorAll('#match-drawer .precheck-list li').length,
        rows: [...document.querySelectorAll('#match-drawer .precheck-list li')].map(li => `${li.querySelector('b')?.textContent}:${li.querySelector('.precheck-state')?.className || ''}`),
        file: document.querySelector('#match-drawer .review-file-link')?.textContent.trim() || '',
        toast: document.querySelector('#toast')?.hidden ? '' : document.querySelector('#toast')?.textContent.trim(),
        source: source ? { id: source.id, provided: source.provided, fileName: source.fileName, text: source.text.slice(0, 40) } : null,
        company: task?.company.name,
      };
    });
    await page.goto(BASE, { waitUntil: 'load' });
    await page.fill('#start-company-name', JINJIAN);
    await page.press('#start-company-name', 'Enter');
    await page.waitForSelector('#adviser-chat-form [data-ask-panel]', { timeout: 10000 });
    await page.click('#adviser-chat-form [data-ask-panel] [data-key="stage"][data-value="成长期"]');
    await page.waitForSelector('#adviser-chat-form [data-action="intake-confirm"]', { timeout: 10000 });
    await page.click('[data-action="intake-confirm"]');
    await page.waitForSelector('#match-result-heading', { timeout: 30000 });
    await page.waitForSelector('.match-policy-grid .match-policy', { timeout: 10000 });
    await page.locator('.match-policy-grid [data-action="match-apply"]').first().click();
    await page.waitForSelector('input[data-source-upload]', { timeout: 15000 });
    await page.locator('input[data-source-upload][accept*="txt"]').first().setInputFiles({ name: '研发项目情况说明.txt', mimeType: 'text/plain', buffer: Buffer.from(`${JINJIAN} 2026 年度研发项目情况说明\n本企业 2026 年投入研发费用 500 万元，研发人员 30 人，形成 2 项发明专利申请。\n合作单位：北京某某科技有限公司，双方按 6:4 分担费用。\n`) });
    await page.waitForSelector('[data-action="material-review"]', { timeout: 15000 });
    await page.locator('[data-action="material-review"]').first().click();
    await page.waitForSelector('#match-drawer .review-block.precheck', { timeout: 10000 });
    check('抽屉里「企业名称一致」先是不符合', (await state()).rows.includes('企业名称一致:precheck-state is-fail'), JSON.stringify(await state()));
    await page.locator('#match-drawer .review-file-actions input[data-source-upload]').first().setInputFiles({ name: '研发项目情况说明.txt', mimeType: 'text/plain', buffer: Buffer.from(`${JINJIAN} 2026 年度研发项目情况说明\n本企业 2026 年投入研发费用 500 万元，研发人员 30 人。\n`) });
    // 和原脚本同一个条件、同一种等待；超时后再直接查一次，分清是“条件没满足”还是“等待本身没返回”。
    const passed = await page.waitForFunction(() => {
      const row = [...document.querySelectorAll('#match-drawer .precheck-list li')].find(li => li.querySelector('b')?.textContent === '企业名称一致');
      return Boolean(row) && !row.querySelector('.precheck-state')?.className.includes('is-fail');
    }, null, { timeout: 10000 }).then(() => true).catch(() => false);
    check('换成只含本企业名的材料后，「企业名称一致」变为通过', passed);
    if (!passed) console.log('  第 5 步失败时的现场：', JSON.stringify(await state()), '\n  直接检查条件（true 说明条件已满足，只是等待没返回）：', await page.evaluate(() => {
      const row = [...document.querySelectorAll('#match-drawer .precheck-list li')].find(li => li.querySelector('b')?.textContent === '企业名称一致');
      return Boolean(row) && !row.querySelector('.precheck-state')?.className.includes('is-fail');
    }), '\n  页面 / 控制台错误：', errors.join(' | ').slice(0, 800) || '无');
    check('无 pageerror / 控制台错误', errors.length === 0, errors.join(' | ').slice(0, 400));
    await context.close();
  });
} finally {
  await browser.close();
}

const failed = results.filter(item => !item.ok);
console.log(failed.length ? `\n${failed.length} 项未通过` : '\n全部通过');
process.exit(failed.length ? 1 : 0);
