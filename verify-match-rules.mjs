// 匹配规则核对（2026-11-26《政策匹配流程与规则手册（分三口）》）：
// 对三个企业画像各跑一遍完整三步（筛选 → 达标度 → 定档），打印每条政策的候选、筛选结果、归口、
// 逐条条件判定与分值、达标度、档位。用页面里的 window.PolicyRulesDebug.matchDebug，不依赖交互。
// 运行：本地服务在 8774 端口时，node verify-match-rules.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/playwright@1.62.1/node_modules/playwright');

const BASE = 'http://localhost:8774/';
const CASES = [
  { name: '北京久其金建科技有限公司', answers: { revenue: '5000万-1亿', rdFee: '800', tax: '300', rdShare: '10-15%' }, note: '补齐数值字段的画像' },
  { name: '北京久其金建科技有限公司', answers: { compliance: '严重失信', revenue: '5000万-1亿', rdFee: '800' }, note: '有严重失信记录' },
  { name: '北京久其金建科技有限公司', answers: {}, note: '只填企业名称' },
];

const STATUS = { open: '正在申报', notice: '政策方向', closed: '已截止' };
const JUDGE = { ready: '达到', missing: '未达到', unknown: '待补充', tbc: '需确认' };
const line = (text, depth = 0) => console.log(`${'  '.repeat(depth)}${text}`);

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage();
try {
  await page.goto(BASE, { waitUntil: 'load' });
  for (const testCase of CASES) {
    console.log(`\n===== ${testCase.name}${testCase.note ? `（${testCase.note}）` : ''} =====`);
    const debug = await page.evaluate(([name, answers]) => window.PolicyRulesDebug.matchDebug(name, answers), [testCase.name, testCase.answers]);
    line(`企业事实：${JSON.stringify(debug.facts)}`);
    for (const item of debug.policies) {
      const gates = (item.gate || []).map(fail => `${fail.code}:${fail.reason}`).join('；');
      const head = `${item.inScope ? '' : '[已截止，不参与匹配] '}${item.title}`;
      line(`${head}`);
      line(`  发文机构：${item.agency} → 归口「${item.bureau}」｜状态：${STATUS[item.status]}｜${item.inScope && !gates ? '进入候选' : gates ? `第①步筛选拦截：${gates}` : '不参与'}`, 1);
      if (item.inScope && !gates) {
        for (const condition of item.conditions) {
          line(`${condition.label}｜要求：${condition.require}｜现状：${condition.current}｜判定：${JUDGE[condition.status]}${condition.exceed ? '（超过，优势项）' : ''}｜分值 w=${condition.w}${condition.isRequired ? '｜必备' : ''}`, 2);
        }
        line(`达标度 C=${item.score === null ? '—（可判断条件少于 2 条）' : item.score}｜档位：${item.grade}`, 1);
      }
    }
  }
  console.log('\n===== 归口抽查 =====');
  const bureaus = await page.evaluate(() => window.PolicyPublicPolicies.map(policy => `${policy.agency} → ${window.PolicyRulesDebug.bureauOf(policy)}`));
  for (const row of bureaus) console.log(`  ${row}`);
} catch (error) {
  console.error('运行失败：', error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
