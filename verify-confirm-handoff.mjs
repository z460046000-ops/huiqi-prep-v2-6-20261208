// 确认后的员工交接：隔离 DOM、本机测试存储，不操作用户浏览器。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { JSDOM } = require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base = new URL('./', import.meta.url), html = readFileSync(new URL('index.html', base), 'utf8');
const parser = new JSDOM(html);
const scripts = [...parser.window.document.querySelectorAll('script[src]')].map(node => readFileSync(new URL(node.getAttribute('src'), base), 'utf8'));
parser.window.close();
const windows = [], checks = [], tick = () => new Promise(resolve => setTimeout(resolve, 28));
const q = (e, selector) => e.d.querySelector(selector), json = value => JSON.stringify(value);
const current = e => q(e, '.adviser-card')?.dataset.chatWork;
const versionsFor = (e, taskId) => e.S.getState().versions.filter(version => version.taskId === taskId);
function boot() {
  const dom = new JSDOM(html, { url: 'https://handoff.test/policy/index.html#dashboard', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, errors = [];
  w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {}; w.confirm = () => true; w.HTMLElement.prototype.scrollIntoView = function () {};
  w.console.error = (...args) => errors.push(args.map(String).join(' '));
  w.addEventListener('error', event => errors.push(String(event.error || event.message)));
  scripts.forEach(script => w.eval(script)); windows.push(w);
  const e = { w, d: w.document, S: w.PolicyStore, errors }; noErrors(e); return e;
}
function noErrors(e) { assert.equal(e.errors.length, 0, e.errors.join('\n')); assert(!q(e, '#page-content').textContent.includes('当前页面未能打开')); }
async function route(e, name, params = {}) { e.w.PolicyUI.navigate(name, params); await tick(); noErrors(e); }
async function click(e, selector) { const button = q(e, selector); assert(button, selector); button.click(); await tick(); noErrors(e); }
function fill(e, selector, value) { const input = q(e, selector); assert(input, selector); input.value = value; input.dispatchEvent(new e.w.Event('input', { bubbles: true })); }
async function submit(e, selector) { const form = q(e, selector); assert(form, selector); form.dispatchEvent(new e.w.Event('submit', { bubbles: true, cancelable: true })); await tick(); noErrors(e); }
async function confirm(e) { if (q(e, '.chat-confirmation-row [data-action="confirm-work"]')) { await click(e, '.chat-confirmation-row [data-action="confirm-work"]'); return; } if (q(e, '.chat-card-open.button-primary')) { await click(e, '.chat-card-open'); await click(e, '.workspace-document [data-action="mat-confirm"]'); } }
async function check(name, fn) { await fn(); checks.push(name); console.log(`通过：${name}`); }
function assertChat(e, taskId, work) {
  const params = new URLSearchParams(e.w.location.hash.split('?')[1]);
  assert.equal(e.w.location.hash.split('?')[0], '#task'); assert.equal(params.get('task'), taskId); assert.equal(params.get('work'), work);
  assert.equal(params.has('experts'), false); assert.equal(current(e), work);
  assert.equal(q(e, '.workspace-document'), null); assert(!q(e, '.workspace-context-index').hidden);
  const persona = e.w.PolicyPersonas.get(work), tab = q(e, `#expert-tab-${work === 'review' ? 'guidance' : work}`);
  assert(tab); assert.equal(tab.getAttribute('aria-selected'), 'true'); assert.equal(e.d.activeElement, tab);
  assert.equal(q(e, '.adviser-card header h2').textContent, persona.name);
  assert.equal(q(e, '.chat-expert-avatar').style.getPropertyValue('--portrait-x'), `${persona.x}%`);
  assert.equal(q(e, '.chat-expert-avatar').style.getPropertyValue('--portrait-y'), `${persona.y}%`);
  assert.equal(q(e, '#workspace-panel').getAttribute('aria-labelledby'), tab.id);
}
function create(e, name, ready = true) {
  const task = e.S.createTask({ title: `${name} · 申报`, company: { name, region: '杭州市', industry: '软件与信息服务' } }); assert(task);
  assert(e.S.updateTask(task.id, {
    sources: task.sources.map(source => ({ ...source, provided: ready, text: ready ? `${source.name}\n企业提交的已核对资料，含项目记录与对应证明。` : '' })),
    requirements: task.requirements.map(item => ({ ...item, status: ready ? 'ready' : 'missing' })),
    steps: { profile: true, match: true, diagnosis: true },
    messages: [{ role: 'assistant', text: `${name}的原有沟通记录`, workId: 'review', expertId: 'material-reviewer' }],
  })); return task.id;
}
async function saveActualVersion(e, taskId, note) {
  await route(e, 'assembly', { task: taskId, work: 'assembly' }); await click(e, '[data-action="mat-generate"]');
  if (note) fill(e, '#mat-version-note', note);
  await submit(e, '#assembly-form'); const version = versionsFor(e, taskId).at(-1); assert(version); return version;
}
async function invokeVersionConfirm(e, versionId) {
  const button = e.d.createElement('button'); button.dataset.action = 'mat-confirm'; button.dataset.versionId = versionId;
  assert.equal(e.w.PolicyMaterials.handleClick(button), true); await tick(); noErrors(e);
}

try {
  const e = boot(), originalTasks = json(e.S.getState().tasks), originalVersions = json(e.S.getState().versions);
  let mainId, mainVersion;
  await check('企业资料在对话里确认后进入匹配员工纯对话并聚焦选中Tab', async () => {
    assert.equal(typeof e.w.PolicyUI.advanceWork, 'function');
    const task = e.S.createTask({ title: '档案交接', company: { name: '档案交接企业', region: '', industry: '' } }); assert(task); mainId = task.id;
    e.S.updateTask(mainId, { company: { region: '杭州市', industry: '软件与信息服务' } });
    await route(e, 'task', { task: mainId, work: 'profile' }); await confirm(e); assertChat(e, mainId, 'match');
    assert.equal(e.S.getTask(mainId).steps.profile, true); assert.equal(e.w.PolicyUI.getPendingDraft(mainId), null);
  });
  await check('实际保存材料后确认草稿，交给人工核对员工且关闭资料页', async () => {
    const task = e.S.getTask(mainId);
    assert(e.S.updateTask(mainId, {
      sources: task.sources.map(source => ({ ...source, provided: true, text: `${source.name}\n企业提交的核对资料。` })),
      requirements: task.requirements.map(item => ({ ...item, status: 'ready' })), steps: { match: true, diagnosis: true },
      messages: [{ role: 'assistant', text: '保留原有核对记录', workId: 'review', expertId: 'material-reviewer' }],
    }));
    mainVersion = await saveActualVersion(e, mainId, '交接用首版');
    assert.equal(q(e, '.workspace-document'), null, '保存后回到对话'); assert.equal(versionsFor(e, mainId).length, 1);
    await route(e, 'task', { task: mainId, work: 'assembly' });
    assert.equal(e.S.getTask(mainId).steps.assembly, true); assert.equal(e.S.getTask(mainId).steps.review, false);
  });
  await check('最终核对成功进入办理指引员工，5/5完成且保留消息和历史正文', async () => {
    const snapshot = json(mainVersion), messages = json(e.S.getTask(mainId).messages), count = e.S.getState().versions.length;
    assert.equal(e.S.getWorkConfirmation(mainId, 'assembly').nextWork, 'guidance');
    await confirm(e); assertChat(e, mainId, 'guidance');
    const task = e.S.getTask(mainId); assert.equal(task.status, 'done'); assert(Object.values(task.steps).every(Boolean));
    assert.equal(e.d.querySelectorAll('.work-status-card').length, 3);
    assert.equal(versionsFor(e, mainId)[0].status, 'confirmed'); assert.equal(e.S.getState().versions.length, count);
    assert.equal(json(mainVersion), snapshot); assert.equal(json(task.messages), messages);
    const stable = json(task); await invokeVersionConfirm(e, mainVersion.id); assertChat(e, mainId, 'guidance');
    assert.equal(json(e.S.getTask(mainId)), stable); assert.equal(e.S.getState().versions.length, count);
  });
  await check('版本页不能确认旧版冒充当前输出，最新版确认后同样交给办理指引', async () => {
    const taskId = create(e, '版本页交接企业'), first = await saveActualVersion(e, taskId, '首版');
    const second = await saveActualVersion(e, taskId, '修订版'), firstSnapshot = json(first), secondSnapshot = json(second);
    await route(e, 'version', { id: first.id }); const before = e.w.location.hash;
    await click(e, '[data-action="mat-confirm"]');
    assert.equal(e.w.location.hash, before); assert(q(e, '.workspace-document')); assert.equal(e.S.getTask(taskId).steps.review, false);
    assert.equal(versionsFor(e, taskId)[0].status, 'draft'); assert.equal(versionsFor(e, taskId)[1].status, 'draft');
    await route(e, 'version', { id: second.id }); await click(e, '[data-action="mat-confirm"]'); assertChat(e, taskId, 'guidance');
    assert.equal(e.S.getTask(taskId).status, 'done'); assert.equal(versionsFor(e, taskId)[1].status, 'confirmed');
    assert.equal(json(first), firstSnapshot); assert.equal(json(second), secondSnapshot); assert.equal(versionsFor(e, taskId).length, 2);
  });
  await check('未保存编辑、缺项和来源已变化均不交接，原项目与历史版本保持不变', async () => {
    const missingId = create(e, '缺项企业', false);
    await route(e, 'task', { task: missingId, work: 'assembly' }); const noVersionHash = e.w.location.hash;
    await confirm(e); assert.equal(e.w.location.hash, noVersionHash); assert.equal(e.S.getTask(missingId).steps.assembly, false);
    const missingVersion = await saveActualVersion(e, missingId, '待补稿');
    await route(e, 'task', { task: missingId, work: 'assembly' }); const reviewHash = e.w.location.hash, missingSnapshot = json(missingVersion);
    await confirm(e); assert.equal(e.w.location.hash, reviewHash); assert.equal(e.S.getTask(missingId).steps.review, false);
    const taskId = create(e, '未保存资料企业'), version = await saveActualVersion(e, taskId, '核对稿'), snapshot = json(version);
    const source = e.S.getTask(taskId).sources[0];
    await route(e, 'source', { task: taskId, id: source.id, work: 'review' }); fill(e, '#source-text', `${source.text}\n尚未保存`);
    await route(e, 'version', { id: version.id }); const versionHash = e.w.location.hash;
    await click(e, '[data-action="mat-confirm"]'); assert.equal(e.w.location.hash, versionHash); assert.equal(e.S.getTask(taskId).steps.review, false);
    await route(e, 'source', { task: taskId, id: source.id, work: 'review' }); fill(e, '#source-text', source.text);
    await route(e, 'assembly', { task: taskId, work: 'review' });
    const body = q(e, '[data-mat-section="0"]').value; fill(e, '[data-mat-section="0"]', `${body}\n未保存正文`);
    await route(e, 'version', { id: version.id }); await click(e, '[data-action="mat-confirm"]'); assert.equal(e.w.location.hash, versionHash);
    await route(e, 'assembly', { task: taskId, work: 'review' }); fill(e, '[data-mat-section="0"]', body);
    const task = e.S.getTask(taskId); assert(e.S.updateTask(taskId, { sources: task.sources.map(item => item.id === source.id ? { ...item, text: `${item.text}\n更新后的资料` } : item) }));
    await route(e, 'version', { id: version.id }); await click(e, '[data-action="mat-confirm"]'); assert.equal(e.w.location.hash, versionHash);
    assert.equal(e.S.getTask(taskId).steps.review, false); assert.equal(json(version), snapshot); assert.equal(json(missingVersion), missingSnapshot);
    const seedIds = new Set(JSON.parse(originalTasks).map(item => item.id));
    assert.equal(json(e.S.getState().tasks.filter(item => seedIds.has(item.id))), originalTasks);
    assert.equal(json(e.S.getState().versions.slice(0, JSON.parse(originalVersions).length)), originalVersions);
  });
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally { windows.forEach(window => window.close()); }
