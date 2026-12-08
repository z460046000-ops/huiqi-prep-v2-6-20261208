// 多材料自动收起 + 读不出文字状态回归：先 `python3 -m http.server 8776`，再 `node verify-upload-collapse.mjs`。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');
const OUT = '/Users/zhangzhengao/Documents/Agentwan/designs/2026-12-07-huiqi-prep-v2.6/design-specs/field-review-1207/';
const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,200)));
const ok = (n, c, x='') => console.log(`${c?'PASS':'FAIL'}  ${n}${x?'  '+x:''}`);
const text = s => page.$eval(s, n => n.textContent.replace(/\s+/g,' ').trim());
await page.goto('http://127.0.0.1:8776/#scenarios', { waitUntil: 'load' });
await page.waitForSelector('[data-action="scenario-run"]', { timeout: 15000 });
await page.locator('.scenario-row', { hasText: '多材料（自动收起' }).locator('[data-action="scenario-run"]').click();
await page.waitForSelector('#adviser-chat-form .fg-up-card.is-required .fg-up-dropzone input[data-source-upload]', { timeout: 40000, state: 'attached' });
const card = page.locator('.fg-up-card.is-required').first();
const ctext = async sel => (await card.locator(sel).first().textContent()).replace(/\s+/g,' ').trim();
ok('多材料空态：区块/分组版贴输入框，材料 1 带单选 + 大拖拽区并默认展开', await page.locator('#adviser-chat-form .fg-up-section').count() === 1 && await card.locator('.fg-up-mode').count() === 2 && await card.locator('.fg-up-dropzone').count() === 1 && !(await card.getAttribute('class')).includes('is-collapsed') && (await ctext(' .fg-up-fold')).includes('待上传'));
// 读不出文字：PDF
await card.locator('input[data-source-upload]').setInputFiles({ name: '项目申报书.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
await page.waitForSelector('.fg-up-card.is-required .fg-up-alert', { timeout: 15000 });
ok('读不出文字：提示条 + 红框文件卡，无拖拽区', (await ctext(' .fg-up-alert')).includes('无法读取') && await card.locator('.fg-up-file.is-error').count() === 1 && await card.locator('.fg-up-dropzone').count() === 0);
await page.locator('.fg-up-section').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
await page.screenshot({ path: OUT + '14-读不出文字.png' });
// 删掉文件卡 → 回到待上传（展开）
await card.locator('.fg-up-file-remove').click(); await page.waitForTimeout(400);
ok('删除后回到分组版空态并展开（贴输入框）', await page.locator('#adviser-chat-form .fg-up-section').count() === 1 && await card.locator('.fg-up-dropzone').count() === 1 && !(await card.getAttribute('class')).includes('is-collapsed'));
// 传能读的 txt → 已上传，自动收起
await card.locator('input[data-source-upload]').setInputFiles({ name: '场景表.txt', mimeType: 'text/plain', buffer: Buffer.from('场景名称：测试\n申报单位：测试企业\n') });
await card.locator('.fg-up-file').first().waitFor({ timeout: 15000, state: 'attached' }); await page.waitForTimeout(400);
ok('传好后自动收起（已上传 1 个文件 ⌄），面板仍在输入框卡里', (await card.getAttribute('class')).includes('is-collapsed') && (await ctext(' .fg-up-fold')).includes('已上传 1 个文件') && await page.locator('#adviser-chat-form .fg-up-section').count() === 1);
await page.screenshot({ path: OUT + '15-自动收起.png' });
// 手动展开 → 记住
await card.locator('.fg-up-fold').click(); await page.waitForTimeout(200);
ok('手动展开生效', !(await card.getAttribute('class')).includes('is-collapsed'));
await browser.close();
