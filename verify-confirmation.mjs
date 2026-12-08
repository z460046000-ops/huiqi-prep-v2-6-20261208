// 五环节确认的隔离 DOM 验证；不打开浏览器，不修改用户已保存内容。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { JSDOM } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base = new URL('./', import.meta.url);
const html = readFileSync(new URL('index.html', base), 'utf8');
const parser = new JSDOM(html);
const scripts = [...parser.window.document.querySelectorAll('script[src]')].map(node => readFileSync(new URL(node.getAttribute('src'), base), 'utf8'));
parser.window.close();
const windows = [], checks = [];
const tick = () => new Promise(resolve => setTimeout(resolve, 28));
const q = (e, selector) => e.d.querySelector(selector);
const qa = (e, selector) => [...e.d.querySelectorAll(selector)];
const json = value => JSON.stringify(value);
const business = ({ selectedWorkId, updatedAt, ...task }) => json(task);
const current = e => q(e, '.adviser-card')?.dataset.chatWork;
const confirmButton = e => q(e, '.chat-confirmation-row [data-action="confirm-work"]') || q(e, '.chat-card-open.button-primary');
function boot({ saved, hash = '#dashboard' } = {}) {
  const dom = new JSDOM(html, { url: `https://confirmation.test/policy/index.html${hash}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, errors = [];
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {}; w.confirm = () => true;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.console.error = (...args) => errors.push(args.map(String).join(' '));
  w.addEventListener('error', event => errors.push(String(event.error || event.message)));
  if (saved) w.localStorage.setItem('huiqi-policy-demo-v1', saved);
  scripts.forEach(script => w.eval(script));
  windows.push(w);
  const e = { w, d: w.document, S: w.PolicyStore, errors };
  noErrors(e); return e;
}
function noErrors(e) {
  assert.equal(e.errors.length, 0, e.errors.join('\n'));
  assert(!q(e, '#page-content').textContent.includes('当前页面未能打开'));
}
async function route(e, name, params = {}) { e.w.PolicyUI.navigate(name, params); await tick(); noErrors(e); }
async function click(e, selector) { const node = q(e, selector); assert(node, selector); node.click(); await tick(); noErrors(e); }
function fill(e, selector, value) {
  const node = q(e, selector); assert(node, selector); node.value = value;
  node.dispatchEvent(new e.w.Event('input', { bubbles: true }));
}
async function submit(e, selector) {
  const form = q(e, selector); assert(form, selector);
  form.dispatchEvent(new e.w.Event('submit', { bubbles: true, cancelable: true })); await tick(); noErrors(e);
}
async function confirm(e) { const button = confirmButton(e); if (!button) return; button.click(); await tick(); noErrors(e); const inDrawer = button.classList.contains('chat-card-open') && q(e, '.workspace-document [data-action="mat-confirm"]'); if (inDrawer) { inDrawer.click(); await tick(); noErrors(e); } }
async function check(name, fn) { await fn(); checks.push(name); console.log(`通过：${name}`); }
function newTask(e, name = '确认流程测试企业') {
  const task = e.S.createTask({ title: `${name} · 申报`, company: { name, region: '杭州市', industry: '软件与信息服务' } });
  assert(task); return task.id;
}
function fullSources(e, id) {
  const task = e.S.getTask(id);
  assert(e.S.updateTask(id, {
    sources: task.sources.map(source => ({ ...source, provided: true, text: `${source.name}\n企业提供的核对内容，项目记录及对应证明。` })),
    requirements: task.requirements.map(item => ({ ...item, status: 'ready' })),
  }));
}
function model(e, id, work) { return e.S.getWorkConfirmation(id, work); }
function storeConfirm(e, id, work) { const value = model(e, id, work); return e.S.confirmWork(id, work, value.fingerprint, ['assembly', 'review'].includes(work) ? value.versionId : ''); }
function assertBubble(e, work) {
  const row = q(e, `.chat-message-row.is-assistant.chat-confirmation-row[data-confirmation-work="${work}"]`);
  assert(row); assert(row.querySelector('.chat-message-expert-avatar'));
  assert.equal(row.querySelector('.chat-message-name').textContent, e.w.PolicyPersonas.get(work).name);
  assert(row.querySelector('.chat-assistant.chat-confirmation-bubble'));
  assert.equal(qa(e, '.chat-work-action').length, 0);
  assert(q(e, '.adviser-card > .chat-scroll-region .chat-confirmation-row'));
  assert(q(e, '.adviser-card > .chat-composer #adviser-chat-form'));
}

try {
  const e = boot(), id = newTask(e), other = 'task-digital';
  const otherBefore = business(e.S.getTask(other));
  const legacyVersions = json(e.S.getState().versions);
  await check('五环节确认沿用当前专家对话气泡，不改变六能力会话', async () => {
    for (const work of ['profile', 'match', 'assembly', 'review']) {
      await route(e, 'task', { task: id, work });
      if (work === 'assembly') {  assert(q(e, '.match-policy [data-action="match-drawer"]'), '没选政策时在对话里选，不显示阻断'); assert(!confirmButton(e)); }
      if (work === 'review') { assert(q(e, '.chat-assistant.chat-confirmation-bubble [data-work="match"]'), '没选政策时引导去选，不显示阻断'); assert(!confirmButton(e)); }
      else if (work !== 'assembly') assertBubble(e, work);
      assert.equal(qa(e, '.work-status-card').length, 3);
      assert.equal(current(e), work);
    }
    for (const service of ['guidance']) {
      await route(e, 'expert', { task: id, service });
      assert.equal(qa(e, '.work-status-card').length, 3);
      assert.equal(current(e), service);
      assert.equal(qa(e, '.chat-confirmation-row').length, 0);
      assert(service === 'interpret' ? q(e, '.match-policy-open') : q(e, '.chat-assistant.chat-confirmation-bubble'));
    }
  });
  await check('只要企业名称就能确认；确认后前往匹配并聚焦', async () => {
    const incomplete = e.S.createTask({ title: '资料待补', company: { name: '仅名称企业', region: '', industry: '' } });
    await route(e, 'task', { task: incomplete.id, work: 'profile' });
    await confirm(e); assert.equal(e.S.getTask(incomplete.id).steps.profile, true, '只要企业名称，不要求地区行业');
    await route(e, 'task', { task: id, work: 'profile' });
    await confirm(e); assert.equal(current(e), 'match'); assert.equal(e.S.getTask(id).steps.profile, true);
    assert.equal(e.d.activeElement.id, 'expert-tab-match');
    assert.equal(new URLSearchParams(e.w.location.hash.split('?')[1]).has('experts'), false);
  });
  await check('匹配必须明确执行，差距确认不替用户补齐材料', async () => {
    await confirm(e); assert.equal(current(e), 'match'); assert.equal(e.S.getTask(id).steps.match, false);
    await click(e, '.chat-confirmation-actions [data-action="run-match"]');
    assert.equal(e.S.getTask(id).steps.match, true); assert.equal(current(e), 'match');
    await confirm(e); assert.equal(current(e), 'assembly');
    assert.equal(e.S.getTask(id).steps.diagnosis, true, '到这一步就直接核对');
    const requirements = json(e.S.getTask(id).requirements), sources = json(e.S.getTask(id).sources);
    assert(e.S.getTask(id).requirements.some(item => item.status !== 'ready'));
    await confirm(e); assert.equal(current(e), 'assembly');
    assert.equal(json(e.S.getTask(id).requirements), requirements); assert.equal(json(e.S.getTask(id).sources), sources);
    assert.equal(e.S.getTask(id).steps.assembly, false);
  });
  let pendingVersion;
  await check('实际保存草稿才能进入人工核对；必填资料没齐不能最终确认', async () => {
    await confirm(e); assert.equal(current(e), 'assembly');
    await route(e, 'assembly', { task: id, work: 'assembly' });
    await click(e, '[data-action="mat-generate"]');
    assert.equal(e.w.PolicyMaterials.hasUnsavedDraft(id), true);
    await confirm(e); assert.equal(current(e), 'assembly');
    assert.equal(e.S.getState().versions.filter(version => version.taskId === id).length, 0);
    await submit(e, '#assembly-form');
    pendingVersion = e.S.getState().versions.find(version => version.taskId === id);
    assert(pendingVersion); assert.equal(e.w.PolicyMaterials.hasUnsavedDraft(id), false);
    assert.equal(e.S.getTask(id).status, 'review'); assert.equal(pendingVersion.status, 'draft');
    await route(e, 'expert', { task: id, service: 'assembly' });
    assert.equal(qa(e, '.work-status-card').length, 3);
    await confirm(e); assert.equal(current(e), 'assembly', '必填资料没齐不能确认');
    assert.equal(confirmButton(e), null); assert.equal(e.S.getTask(id).steps.review, false);
    assert.equal(e.S.getState().versions.find(version => version.id === pendingVersion.id).status, 'draft');
  });
  let currentVersion, pendingSnapshot;
  await check('当前资料生成新版本；旧正文与对话保留，组稿未保存修改阻止确认', async () => {
    pendingSnapshot = json(pendingVersion);
    fullSources(e, id);
    await route(e, 'assembly', { task: id, work: 'assembly' }); await click(e, '[data-action="mat-generate"]');
    await submit(e, '#assembly-form');
    currentVersion = e.S.getState().versions.filter(version => version.taskId === id).at(-1);
    assert.equal(currentVersion.number, 2); assert.equal(json(pendingVersion), pendingSnapshot);
    await route(e, 'assembly', { task: id, work: 'assembly' });
    const original = q(e, '[data-mat-section="0"]').value;
    fill(e, '[data-mat-section="0"]', `${original}\n未保存段落`);
    await route(e, 'task', { task: id, work: 'assembly' });
    assert.equal(e.w.PolicyUI.getPendingDraft(id).route, 'assembly'); await confirm(e); assert.equal(current(e), 'assembly');
    await route(e, 'assembly', { task: id, work: 'assembly' }); fill(e, '[data-mat-section="0"]', original);
    assert.equal(e.w.PolicyUI.getPendingDraft(id), null);
    await route(e, 'task', { task: id, work: 'assembly' }); assert(confirmButton(e), '补齐后可以确认');
    await route(e, 'task', { task: id, work: 'review' });
    fill(e, '#adviser-message', '保留本次核对记录'); await submit(e, '#adviser-chat-form');
    assert(e.S.getTask(id).messages.some(message => message.text === '保留本次核对记录'));
  });
  await check('原始资料及企业未保存草稿阻止旧版本确认，且项目间隔离', async () => {
    const source = e.S.getTask(id).sources[0];
    await route(e, 'source', { task: id, id: source.id, work: 'review' });
    fill(e, '#source-text', `${source.text}\n未保存资料`);
    await confirm(e); assert.equal(e.S.getTask(id).steps.review, false);
    assert.equal(e.S.getTask(id).sources[0].text, source.text);
    assert.match(q(e, '#toast').textContent, /原始资料有未保存/);
    await route(e, 'version', { id: currentVersion.id });
    await click(e, '[data-action="mat-confirm"]');
    assert.equal(e.S.getState().versions.find(version => version.id === currentVersion.id).status, 'draft');
    await route(e, 'task', { task: other, work: 'profile' });
    assert.equal(e.w.PolicyUI.getPendingDraft(other), null);
    await route(e, 'source', { task: id, id: source.id, work: 'review' }); fill(e, '#source-text', source.text);
    assert.equal(e.w.PolicyUI.getPendingDraft(id), null);
  });
  await check('资料快照与政策门槛由状态层重新校验，过期按钮无效', async () => {
    await route(e, 'task', { task: id, work: 'review' });
    const stale = model(e, id, 'review'), task = e.S.getTask(id), source = task.sources[0];
    assert.equal(stale.ready, true);
    assert(e.S.updateTask(id, { sources: task.sources.map(item => item.id === source.id ? { ...item, text: `${item.text}\n已更新正文` } : item) }));
    assert.equal(e.S.confirmWork(id, 'review', stale.fingerprint, stale.versionId).ok, false);
    assert.equal(e.S.confirmVersion(currentVersion.id), false);
    assert.match(e.S.getVersionBlockers(currentVersion.id).join(' '), /资料已更新/);
    assert(e.S.updateTask(id, { sources: task.sources }));
    assert(e.S.updateTask(id, { policyId: 'digital-upgrade' }));
    assert.match(e.S.getVersionBlockers(currentVersion.id).join(' '), /申报项目已变更/);
    assert(e.S.updateTask(id, { policyId: currentVersion.policyId }));
    assert.equal(e.S.getVersionBlockers(pendingVersion.id).some(reason => /尚待补充或核对/.test(reason)), false, '内容里的待补标记不拦截');
    e.w.PolicyUI.refresh();
    const forged = confirmButton(e); forged.dataset.task = other;
    const previous = json(e.S.getTask(other)); forged.click(); await tick();
    assert.equal(json(e.S.getTask(other)), previous); assert.equal(e.S.getTask(id).steps.review, false);
  });
  await check('最终确认改变当前项目且可重复确认，刷新读取真实状态与办理入口', async () => {
    await route(e, 'task', { task: id, work: 'review' });
    const beforeVersions = e.S.getState().versions.length, messages = json(e.S.getTask(id).messages);
    await confirm(e);
    assert.equal(e.S.getTask(id).status, 'done'); assert.equal(e.S.getTask(id).steps.review, true);
    assert.equal(e.S.getState().versions.find(version => version.id === currentVersion.id).status, 'confirmed');
    assert.equal(current(e), 'guidance'); assert.equal(q(e, '#expert-tab-guidance')?.getAttribute('aria-selected'), 'true');
    assert.equal(q(e, '.workspace-document'), null); assert.equal(e.d.activeElement?.id, 'expert-tab-guidance');
    const stable = json(e.S.getTask(id)); assert.equal(storeConfirm(e, id, 'review').ok, true); assert.equal(json(e.S.getTask(id)), stable);
    assert.equal(e.S.getState().versions.length, beforeVersions); assert.equal(json(e.S.getTask(id).messages), messages);
    assert.equal(business(e.S.getTask(other)), otherBefore); assert.equal(json(e.S.getState().versions.slice(0, JSON.parse(legacyVersions).length)), legacyVersions);
    assert.equal(json(pendingVersion), pendingSnapshot);
    const restored = boot({ saved: e.w.localStorage.getItem(e.S.storageKey), hash: `#task?task=${id}&work=review` });
    assert.equal(restored.S.getTask(id).status, 'done'); assert.equal(confirmButton(restored), null);
    assert.match(q(restored, '.chat-confirmation-bubble').textContent, /材料已确认/);
    assert(restored.S.getTask(id).messages.some(message => message.text === '保留本次核对记录'));
    await click(restored, '.chat-confirmation-actions [data-work="guidance"]'); assert.equal(current(restored), 'guidance');
  });
  await check('没有模板不能把资料清单当成申请稿确认；确认重复不新增版本', async () => {
    const noTemplate = newTask(e, '无模板企业');
    assert(e.S.updateTask(noTemplate, { policyId: 'growth-consulting', steps: { profile: true, match: true, diagnosis: true } }));
    assert.equal(model(e, noTemplate, 'assembly').ready, false);
    assert.match(model(e, noTemplate, 'assembly').reasons.join(' '), /尚未提供申报模板/);
    const count = e.S.getState().versions.length; assert.equal(storeConfirm(e, noTemplate, 'assembly').ok, false);
    assert.equal(e.S.getState().versions.length, count); assert.equal(e.S.getTask(noTemplate).steps.assembly, false);
  });
  await check('长确认卡首次露出头像标题，发送后露出最新回答，已存位置与零尺寸回退保留', async () => {
    const g = boot({ hash: '#task?task=task-innovation&work=diagnosis' }), taskId = 'task-innovation';
    g.S.updateTask(taskId, { messages: [
      { role: 'user', text: '还需要补哪些资料？', workId: 'assembly', expertId: 'application-adviser' },
      { role: 'assistant', text: '请补充清单中的证明资料。', workId: 'assembly', expertId: 'application-adviser' },
    ] });
    g.w.PolicyUI.refresh();
    const chat = g.w.PolicyChat, region = q(g, '.adviser-card > .chat-scroll-region');
    const confirmation = q(g, '.chat-confirmation-row,.chat-prep-row');
    const reply = qa(g, '.chat-messages > .chat-message-row.is-assistant').find(row => row.querySelector('p.chat-assistant:not(.chat-context)'));
    assert(confirmation && reply);
    let height = 300, confirmationHeight = 700, pageScrolls = 0;
    g.w.scrollTo = () => { pageScrolls++; };
    g.w.HTMLElement.prototype.scrollIntoView = function () { pageScrolls++; };
    Object.defineProperty(region, 'clientHeight', { configurable: true, get: () => height });
    Object.defineProperty(region, 'scrollHeight', { configurable: true, get: () => 640 + confirmationHeight });
    const bounds = (contentTop, elementHeight) => ({ top: 100 + contentTop - region.scrollTop, bottom: 100 + contentTop + elementHeight - region.scrollTop, height: elementHeight });
    region.getBoundingClientRect = () => ({ top: 100, bottom: 100 + height, height });
    confirmation.getBoundingClientRect = () => bounds(600, confirmationHeight);
    reply.getBoundingClientRect = () => bounds(340, 130);
    chat.forgetTask(taskId); region.scrollTop = 0;
    chat.restoreView(); assert.equal(region.scrollTop, 590, '长卡顶部应留出10px');
    fill(g, '#adviser-message', '未发送的追问'); region.scrollTop = 75; chat.captureView();
    region.scrollTop = 0; q(g, '#adviser-message').value = ''; chat.restoreView();
    assert.equal(region.scrollTop, 75); assert.equal(q(g, '#adviser-message').value, '未发送的追问');
    chat.restoreView({ followLatest: true }); assert.equal(region.scrollTop, 180, '应露出真实回答底部，而非确认卡底部');
    chat.forgetTask(taskId); confirmationHeight = 150; region.scrollTop = 0;
    chat.restoreView(); assert.equal(region.scrollTop, 490, '短卡仍定位列表底部');
    chat.forgetTask(taskId); height = 0; region.scrollTop = 0;
    chat.restoreView(); assert.equal(region.scrollTop, 790, '零尺寸环境保持原scrollHeight回退');
    assert.equal(pageScrolls, 0, '对话定位不能滚动整个页面'); noErrors(g);
  });
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally { windows.forEach(window => window.close()); }
