// 验证项目工作区的行为与保存边界；不启动浏览器，不检查画面。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.POLICY_JSDOM_PATH || '/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base = new URL('./', import.meta.url);
const html = readFileSync(new URL('index.html', base), 'utf8');
const scripts = [...new JSDOM(html).window.document.querySelectorAll('script[src]')].map(script => ({ name: script.getAttribute('src'), text: readFileSync(new URL(script.getAttribute('src'), base), 'utf8') }));
const windows = [];
const results = [];
const tick = () => new Promise(resolve => setTimeout(resolve, 32));
function boot(saved, hash = '#dashboard') {
  const dom = new JSDOM(html, { url: `https://demo.test/policy/index.html${hash}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const errors = [];
  const scrollCalls = [];
  w.scrollTo = (...args) => scrollCalls.push(args);
  w.confirm = () => true;
  w.console.error = (...args) => errors.push(args.map(String).join(' '));
  w.addEventListener('error', event => errors.push(String(event.error || event.message)));
  if (saved) w.localStorage.setItem('huiqi-policy-demo-v1', saved);
  scripts.forEach(script => w.eval(`${script.text}\n//# sourceURL=${script.name}`));
  windows.push(w);
  return { w, d: w.document, S: w.PolicyStore, W: w.PolicyWorkspace, errors, scrollCalls };
}
async function route(env, name, params = {}) {
  env.w.PolicyUI.navigate(name, params);
  await tick();
  assert.equal(env.errors.length, 0, env.errors.join('\n'));
  assert(!env.d.querySelector('#page-content').textContent.includes('当前页面未能打开'), '工作区不应进入错误页');
}
async function click(env, selector) {
  const node = env.d.querySelector(selector);
  assert(node, `没有找到入口：${selector}`);
  node.click();
  await tick();
  assert.equal(env.errors.length, 0, env.errors.join('\n'));
}
async function send(env, text) {
  const form = env.d.querySelector('#adviser-chat-form');
  assert(form, '应显示当前事项对话');
  form.querySelector('textarea').value = text;
  form.querySelector('textarea').dispatchEvent(new env.w.Event('input', { bubbles: true }));
  form.dispatchEvent(new env.w.Event('submit', { bubbles: true, cancelable: true }));
  await tick();
  assert.equal(env.errors.length, 0, env.errors.join('\n'));
}
const selected = env => env.d.querySelector('.work-status-card.is-selected')?.dataset.work;
const cardIds = env => [...env.d.querySelectorAll('.work-status-card')].map(card => card.dataset.work);
const chatRegion = env => env.d.querySelector('.adviser-card > .chat-scroll-region');
const chatMessages = env => chatRegion(env)?.querySelector(':scope > .chat-messages');
const chatText = env => chatMessages(env)?.textContent || '';
function writeChatDraft(env, text) {
  const input = env.d.querySelector('#adviser-message');
  assert(input, '应保留独立的对话输入框');
  input.value = text;
  input.dispatchEvent(new env.w.Event('input', { bubbles: true }));
}
function assertCurrentIdentity(env) {
  const work = selected(env);
  const persona = env.w.PolicyPersonas.get(work);
  const card = env.d.querySelector(`.work-status-card[data-work="${work}"]`);
  const panel = env.d.querySelector('#workspace-panel');
  const chat = env.d.querySelector('.adviser-card');
  assert.equal(card?.getAttribute('role'), 'tab');
  assert.equal(card?.id, `expert-tab-${work}`);
  assert.equal(card?.getAttribute('aria-selected'), 'true');
  assert.equal(env.d.querySelector('.workspace-status-grid')?.getAttribute('role'), 'tablist');
  assert.equal(panel?.getAttribute('role'), 'tabpanel');
  assert.equal(panel?.getAttribute('aria-labelledby'), card.id);
  assert.equal(chat?.dataset.chatWork, work);
  assert(card?.getAttribute('aria-label').includes(persona.name));
  assert(card?.querySelector('.work-card-icon svg'));
  assert.equal(card?.querySelector('.work-card-portrait'), null);
  assert.equal(chat?.querySelector('header h2')?.textContent, persona.name);
  assert.equal(chat?.querySelector('.chat-expert-avatar')?.style.getPropertyValue('--portrait-x'), `${persona.x}%`);
  assert.equal(chat?.querySelector('.chat-expert-avatar')?.style.getPropertyValue('--portrait-y'), `${persona.y}%`);
  assert.equal(env.d.querySelector('#adviser-chat-form')?.dataset.work, work);
  assert.equal(env.d.querySelector('.workspace-result')?.dataset.resultWork, work);
  env.d.querySelectorAll('.work-status-card').forEach(tab => {
    assert.equal(tab.getAttribute('aria-controls'), 'workspace-panel');
    assert.equal(tab.getAttribute('aria-selected'), String(tab.dataset.work === work));
    assert.equal(tab.tabIndex, tab.dataset.work === work ? 0 : -1);
  });
}
function hasCSSDeclaration(css, selector, property, valuePattern) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(([, selectors, body]) => {
    if (!selectors.split(',').some(item => item.trim().endsWith(selector))) return false;
    const value = body.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i'))?.[1]?.trim();
    return value !== undefined && valuePattern.test(value);
  });
}
async function check(name, fn) { await fn(); results.push(name); }
try {
  const e = boot();
  const a = 'task-innovation', b = 'task-digital', review = 'task-review';
  await check('专家状态卡和对话归属主栏，整体进度与资料归属右栏', async () => {
    await route(e, 'task', { task: a, work: 'diagnosis' });
    const workspace = e.d.querySelector('.project-workspace');
    const body = workspace?.querySelector(':scope > .workspace-body');
    const main = body?.querySelector(':scope > .workspace-main');
    const context = body?.querySelector(':scope > aside.workspace-context');
    assert(main && context, '工作区应有独立主栏和右侧项目上下文');
    assert(main.querySelector(':scope > .project-workspace-header'), '返回与项目标题属于主栏');
    const conversation = main.querySelector('.workspace-conversation');
    assert(conversation, '专家选择和当前对话应归在同一个主栏容器');
    assert(conversation.querySelector('.workspace-expert-strip > nav.workspace-status-grid'), '专家卡应归属对话区域');
    assert(conversation.querySelector(':scope > section#workspace-panel.workspace-panel'), '当前专家内容应放在专家卡下方');
    assert.equal(context.firstElementChild?.classList.contains('workspace-context-index'), true);
    assert.equal(e.d.querySelector('.project-progress'), null, '不再显示进度条');
    assert.equal(context.querySelectorAll('.workspace-context-index > .context-card').length,2);
    assert.equal(main.querySelectorAll('.workspace-tabs,[data-action=workspace-tab]').length,0);
    assert.equal(context.tabIndex,0);
    assert(!context.querySelector('.work-status-card'), '专家卡不应移入右侧项目上下文');
    assert(context.querySelector('.workspace-context-index .workspace-summary'));
    assert(context.querySelector('.workspace-context-index .workspace-result'));
    assert(context.querySelector('.workspace-context-index .workspace-source-list'));
    assert.deepEqual([...context.querySelectorAll('.workspace-context-index > .context-card h2')].map(n=>n.textContent),['企业画像','输出内容']);
    assert(context.querySelector('.workspace-summary details.workspace-company-materials .workspace-source-list'));
    assert(context.querySelector('.workspace-result .workspace-output-item.is-current'));
    assert.equal(e.d.querySelectorAll('.work-status-card').length, 3);
    assert.equal(e.d.querySelectorAll('.work-card-icon').length, 3);
    assert.equal(e.d.querySelectorAll('.work-human-avatar').length, 0);
    assert.equal(e.d.querySelectorAll('.task-stepper').length, 0);
    assert.equal(e.d.querySelector('.work-status-card[data-work=assembly] h2').textContent, '政策申报辅助');
    assert.match(e.d.querySelector('.workspace-summary').textContent, /4\/6/);
    assert.equal(e.d.querySelectorAll('#recent-projects .recent-project').length, 3);
    assert.equal(e.d.querySelector('#recent-projects [aria-current="page"]').dataset.task, a);
  });
  await check('员工固定顺序，只标已完成、等你处理和建议下一步', async () => {
    assert.deepEqual(cardIds(e), ['match', 'assembly', 'guidance']);
    assert.equal(e.d.querySelector('[data-work="assembly"].work-status-card').dataset.status, 'ready');
    assert.equal(e.d.querySelector('[data-work="guidance"].work-status-card').dataset.status, 'open');
    assert(!e.d.querySelector('.workspace-status-grid').textContent.includes('等待'), '员工条不应表达必须等前一步');
  });
  await check('点击事项时专家、会话与右侧成果同步切换', async () => {
    assertCurrentIdentity(e);
    await click(e, '.work-status-card[data-work="assembly"]');
    assert.equal(selected(e), 'assembly');
    assert.equal(e.d.querySelector('.adviser-card h2').textContent, '材料组稿专员');
    assert.equal(e.d.querySelector('.adviser-card').dataset.chatWork, 'assembly');
    assert.equal(e.d.querySelector('.workspace-result h2').textContent, '输出内容');
    assert.equal(e.d.querySelector('.workspace-output-item.is-current').dataset.outputWork,'assembly');
    assert.equal(e.d.querySelector('#adviser-chat-form').dataset.work, 'assembly');
    assertCurrentIdentity(e);
    await click(e, '.work-status-card[data-work="match"]');
    assert.equal(e.d.querySelector('.adviser-card h2').textContent, '政策匹配顾问');
    assert.equal(e.d.querySelector('.workspace-result h2').textContent, '输出内容');
    assert.equal(e.d.querySelector('.workspace-output-item.is-current').dataset.outputWork,'match');
    assertCurrentIdentity(e);
    for (const work of ['match', 'assembly', 'guidance']) {
      await click(e, `.work-status-card[data-work="${work}"]`);
      assertCurrentIdentity(e);
    }
  });
  await check('专家 Tab 支持左右与首尾键，切换后保留选中卡片焦点', async () => {
    const order = cardIds(e);
    let current = selected(e);
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowRight', 'ArrowLeft']) {
      const index = order.indexOf(current);
      const expected = order[key === 'Home' ? 0 : key === 'End' ? order.length - 1 : (index + (key === 'ArrowRight' ? 1 : -1) + order.length) % order.length];
      const tab = e.d.querySelector(`#expert-tab-${current}`);
      tab.focus();
      const event = new e.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      tab.dispatchEvent(event);
      await tick();
      assert(event.defaultPrevented, `${key} 应由专家 Tab 处理`);
      assert.equal(selected(e), expected);
      assert.equal(e.d.activeElement?.id, `expert-tab-${expected}`);
      assert.deepEqual(cardIds(e), order, '键盘切换不应重排整行专家');
      assertCurrentIdentity(e);
      current = expected;
    }
  });
  await check('同项目交流中整行卡片顺序固定，状态更新不跳位', async () => {
    await click(e, '.work-status-card[data-work="assembly"]');
    const prior = cardIds(e);
    const task = e.S.getTask(a);
    assert(e.S.updateTask(a, { requirements: task.requirements.map(item => ({ ...item, status: 'ready' })), steps: { assembly: true, review: true } }));
    e.w.PolicyUI.refresh();
    assert.deepEqual(cardIds(e), prior);
    assert.equal(selected(e), 'assembly');
    assert.equal(e.d.querySelector('.work-status-card.is-selected').dataset.status, 'done');
    assert.equal(e.d.querySelector('.adviser-card h2').textContent, '材料组稿专员');
    await click(e, '.work-status-card[data-work="match"]');
    assert.deepEqual(cardIds(e), prior);
    await click(e, '.work-status-card[data-work="assembly"]');
    assert.deepEqual(cardIds(e), prior);
  });
  await check('离开再回来，员工顺序始终固定', async () => {
    await route(e, 'task', { task: b, work: 'match' });
    await route(e, 'task', { task: a, work: 'assembly' });
    assert.deepEqual(cardIds(e), ['match', 'assembly', 'guidance']);
  });
  await check('各事项消息隔离，聊天不隐式执行业务操作', async () => {
    const beforeSteps = JSON.stringify(e.S.getTask(a).steps);
    await send(e, '组稿事项专属问题：来源怎么整理？');
    assert.match(chatText(e), /组稿事项专属问题/);
    assert.equal(JSON.stringify(e.S.getTask(a).steps), beforeSteps);
    await click(e, '.work-status-card[data-work="match"]');
    assert(!chatText(e).includes('组稿事项专属问题'));
    await send(e, '档案事项专属问题：企业信息如何核对？');
    await click(e, '.work-status-card[data-work="assembly"]');
    assert.match(chatText(e), /组稿事项专属问题/);
    assert(!chatText(e).includes('档案事项专属问题'));
    assert.equal(e.S.getTask(a).messages.filter(message => message.workId === 'assembly').length, 2);
    assert.equal(e.S.getTask(a).messages.filter(message => message.workId === 'match').length, 2);
  });
  await check('长短对话使用内部滚动区，角色头像姓名与独立输入区完整', async () => {
    const task = e.S.getTask(a);
    const expert = e.w.PolicyPersonas.get('assembly');
    const longerMessages = Array.from({ length: 8 }, (_, index) => [
      { role: 'user', text: `长对话核对 ${index + 1}：${'请核对已有资料。'.repeat(25)}`, workId: 'assembly', expertId: expert.id },
      { role: 'assistant', text: `记录 ${index + 1}：${'材料需要逐项核对。'.repeat(25)}`, workId: 'assembly', expertId: expert.id },
    ]).flat();
    assert(e.S.updateTask(a, { messages: [...task.messages, ...longerMessages] }));
    e.w.PolicyUI.refresh();
    const region = chatRegion(e);
    const chat = e.d.querySelector('.adviser-card');
    const composer = chat.querySelector(':scope > .chat-composer');
    const messages = chatMessages(e);
    assert(region && messages && composer);
    assert.equal(chat.children.length, 3, '对话应由身份栏、消息滚动区和输入区组成');
    assert.equal(chat.firstElementChild.tagName, 'HEADER');
    assert(region.querySelector('.chat-messages > .chat-message-row .chat-confirmation-bubble'), '确认内容应作为专家消息放在内部滚动区');
    assert(!region.querySelector('.chat-work-action'),'旧跳转卡不应再显示');
    assert(!region.querySelector('#adviser-chat-form'), '输入框不应滚入历史消息');
    assert(composer.querySelector('#adviser-chat-form'));
    assert(composer.querySelector('.chat-suggestions'));
    assert(messages.querySelectorAll('.chat-context').length <= 1, '重绘不应重复插入当前事项说明');
    const count = messages.querySelectorAll(':scope > .chat-message-row').length;
    assert(count > 15, '长对话验证应包含多轮记录');
    messages.querySelectorAll(':scope > .chat-message-row').forEach(row => {
      const user = row.classList.contains('is-user');
      assert(user || row.classList.contains('is-assistant'));
      assert(row.querySelector(':scope > .chat-message-avatar'));
      assert.equal(row.querySelector('.chat-message-name')?.textContent, user ? '企业负责人' : expert.name);
      assert(row.querySelector('.chat-message-body > .chat-message'),'文本与确认卡都应使用同一专家消息气泡');
    });
    await click(e, '.work-status-card[data-work="match"]');
    assert(chatMessages(e).querySelectorAll(':scope > .chat-message-row').length < count);
    assert(!chatText(e).includes('长对话核对'));
    assertCurrentIdentity(e);
    await click(e, '.work-status-card[data-work="assembly"]');
    assert.equal(chatMessages(e).querySelectorAll(':scope > .chat-message-row').length, count);
    assertCurrentIdentity(e);
  });
  await check('每个项目事项分别恢复消息滚动位置与未发送草稿', async () => {
    assert.equal(typeof e.w.PolicyChat.captureView, 'function');
    assert.equal(typeof e.w.PolicyChat.restoreView, 'function');
    writeChatDraft(e, '研发项目组稿：尚未发送的要求');
    chatRegion(e).scrollTop = 245;
    assert.equal(e.w.PolicyChat.captureView(), true);
    chatRegion(e).scrollTop = 1;
    e.d.querySelector('#adviser-message').value = '临时改动';
    assert.equal(e.w.PolicyChat.restoreView(), true);
    assert.equal(chatRegion(e).scrollTop, 245);
    assert.equal(e.d.querySelector('#adviser-message').value, '研发项目组稿：尚未发送的要求');
    e.d.querySelector('.workspace-context').scrollTop = 137;
    const callsBefore = e.scrollCalls.length;
    await click(e, '.work-status-card[data-work="match"]');
    assert.equal(e.d.querySelector('.workspace-context').scrollTop, 137, '同项目重绘应保留右栏位置');
    chatRegion(e).scrollTop = 37;
    writeChatDraft(e, '企业档案：另一份未发送草稿');
    await click(e, '.work-status-card[data-work="assembly"]');
    assert.equal(chatRegion(e).scrollTop, 245);
    assert.equal(e.d.querySelector('#adviser-message').value, '研发项目组稿：尚未发送的要求');
    await click(e, '.work-status-card[data-work="match"]');
    assert.equal(chatRegion(e).scrollTop, 37);
    assert.equal(e.d.querySelector('#adviser-message').value, '企业档案：另一份未发送草稿');
    assert.equal(e.scrollCalls.length, callsBefore, '切换同项目专家不能滚动整个页面');
    await route(e, 'task', { task: b, work: 'assembly' });
    chatRegion(e).scrollTop = 91;
    writeChatDraft(e, '数字项目：独立草稿');
    await route(e, 'task', { task: a, work: 'assembly' });
    assert.equal(chatRegion(e).scrollTop, 245);
    assert.equal(e.d.querySelector('#adviser-message').value, '研发项目组稿：尚未发送的要求');
    await route(e, 'task', { task: b, work: 'assembly' });
    assert.equal(chatRegion(e).scrollTop, 91);
    assert.equal(e.d.querySelector('#adviser-message').value, '数字项目：独立草稿');
    await route(e, 'task', { task: a, work: 'assembly' });
    e.d.querySelector('.workspace-context').scrollTop = 137;
  });
  await check('同项目刷新与发送不滚动全页，跨路由继续按原方式归位', async () => {
    const before = e.scrollCalls.length;
    e.w.PolicyUI.refresh();
    await tick();
    assert.equal(e.scrollCalls.length, before);
    assert.equal(chatRegion(e).scrollTop, 245);
    assert.equal(e.d.querySelector('.workspace-context').scrollTop, 137);
    assert.equal(e.d.querySelector('#adviser-message').value, '研发项目组稿：尚未发送的要求');
    await send(e, '仅验证同项目发送后的页面位置');
    assert.equal(e.scrollCalls.length, before);
    assert.equal(e.d.querySelector('#adviser-message').value, '', '发送后应清空当前输入而不恢复已发送草稿');
    await route(e, 'dashboard');
    assert(e.scrollCalls.length > before, '离开项目页面仍应保留原有页面归位行为');
    const afterDashboard = e.scrollCalls.length;
    await route(e, 'task', { task: b, work: 'match' });
    assert(e.scrollCalls.length > afterDashboard, '进入其他项目仍应按项目导航归位');
    await route(e, 'task', { task: a, work: 'assembly' });
  });
  await check('切换项目后恢复各自事项与对话，刷新继续保留选择', async () => {
    await click(e, `#recent-projects [data-task="${b}"]`);
    await click(e, '.work-status-card[data-work="match"]');
    await send(e, '数字项目专属问题：匹配依据是什么？');
    assert(!chatText(e).includes('组稿事项专属问题'));
    await click(e, `#recent-projects [data-task="${a}"]`);
    assert.equal(selected(e), 'assembly');
    assert.match(chatText(e), /组稿事项专属问题/);
    assert(!chatText(e).includes('数字项目专属问题'));
    const restored = boot(e.w.localStorage.getItem(e.S.storageKey), `#task?task=${a}`);
    assert.equal(selected(restored), 'assembly');
    assert.match(chatText(restored), /组稿事项专属问题/);
    assert.equal(restored.S.getTask(b).selectedWorkId, 'match');
  });
  await check('资料与版本入口绑定所属项目，错误项目参数不污染版本归属', async () => {
    for (const id of [a, b]) {
      const task = e.S.getTask(id);
      assert(e.S.updateTask(id, { sources: task.sources.map(source => source.id === 'business-license' ? { ...source, text: `${id} 唯一企业资料`, provided: true } : source) }));
    }
    await route(e, 'task', { task: a, work: 'profile' });
    const sourceButtons = [...e.d.querySelectorAll('.workspace-source-list [data-action="view-source"]')];
    assert(sourceButtons.length > 0);
    assert(sourceButtons.every(button => button.dataset.task === a));
    await click(e, '.workspace-source-list [data-id="business-license"]');
    assert.equal(e.d.querySelector('#source-form').dataset.task, a);
    assert.equal(e.d.querySelector('#source-text').value, `${a} 唯一企业资料`);
    await route(e, 'source', { task: b, id: 'business-license', work: 'profile' });
    assert.equal(e.d.querySelector('#source-form').dataset.task, b);
    assert.equal(e.d.querySelector('#source-text').value, `${b} 唯一企业资料`);
    const version = e.S.saveVersion(a, [{ id: 'company', title: '企业信息', body: 'A 项目版本正文', sourceIds: ['business-license'] }], '项目隔离验证');
    assert(version);
    await route(e, 'task', { task: a, work: 'review' });
    const links = [...e.d.querySelectorAll('.workspace-version-list [data-route="version"]')];
    assert.equal(links.length, 1);
    assert.equal(links[0].dataset.id, version.id);
    assert.equal(links[0].dataset.task, a);
    await click(e, '.workspace-version-list [data-route="version"]');
    assert.match(e.d.querySelector('.mat-version-document').textContent, /A 项目版本正文/);
    await route(e, 'version', { task: b, id: version.id });
    assert.equal(e.S.getState().activeTaskId, a);
    assert.equal(e.d.querySelector('.project-heading h1').textContent, e.S.getTask(a).title);
    await route(e, 'task', { task: b, work: 'review' });
    assert.equal(e.d.querySelectorAll('.workspace-version-list [data-route="version"]').length, 0);
    await route(e, 'task', { task: review, work: 'review' });
    assert.equal(e.d.querySelector('.workspace-version-list [data-route="version"]').dataset.id, 'version-seed-v1');
  });
  await check('旧项目级 general 对话迁移、保留与折叠展示', async () => {
    const saved = JSON.parse(e.w.localStorage.getItem(e.S.storageKey));
    const task = saved.tasks.find(item => item.id === a);
    task.messages.unshift({ role: 'user', text: '旧版项目沟通记录' }, { role: 'assistant', text: '旧版项目答复记录' });
    const legacy = boot(JSON.stringify(saved), `#task?task=${a}&work=diagnosis`);
    const history = legacy.d.querySelector('.chat-project-history');
    assert(history);
    assert.match(history.textContent, /旧版项目沟通记录/);
    assert.match(history.textContent, /旧版项目答复记录/);
    assert(!history.hasAttribute('open'));
    assert.equal(history.parentElement, chatRegion(legacy), '旧项目记录也应留在消息滚动区');
    assert.equal(legacy.S.getTask(a).messages[0].workId, 'general');
    assert.equal(legacy.S.getTask(a).messages[0].expertId, 'policy-adviser');
    assert(!chatText(legacy).includes('旧版项目沟通记录'));
  });
  await check('资料在右侧展开，中间持续对话，切专家不替换正在编辑的文档', async () => {
    const f=boot();
    await route(f,'task',{task:a,work:'profile'});
    await click(f,'.workspace-portrait-edit');
    assert.equal(f.d.querySelector('.workspace-document'),null,'企业档案不再打开独立页面');
    assert.equal(f.d.querySelector('.adviser-card').dataset.chatWork,'profile');
    assert.equal(f.d.querySelector('#profile-form'),null);
    await route(f,'source',{task:a,id:'business-license',work:'profile'});
    assert(f.d.querySelector('.workspace-body.is-document-open'));
    assert(f.d.querySelector('.adviser-card'), '抽屉打开时对话还在');
    assert(f.d.querySelector('.workspace-context .workspace-document .workspace-content #source-form'));
    assert(f.d.querySelector('.workspace-main .adviser-card'));
    assert.equal(f.d.querySelectorAll('.workspace-tabs,[data-action="workspace-tab"]').length,0);
    const text=f.d.querySelector('#source-text');
    const original=f.S.getTask(a).sources.find(source=>source.id==='business-license').text;
    text.value='保留但尚未保存的资料正文';
    text.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    f.d.querySelector('.workspace-content').scrollTop=93;
    await click(f,'.work-status-card[data-work="match"]');
    assert.equal(f.d.querySelector('.project-workspace').dataset.viewRoute,'source');
    assert.equal(f.d.querySelector('.adviser-card h2').textContent,'政策匹配顾问');
    assert.equal(f.d.querySelector('#source-text').value,'保留但尚未保存的资料正文');
    assert.equal(f.d.querySelector('.workspace-content').scrollTop,93);
    assert.equal(f.S.getTask(a).sources.find(source=>source.id==='business-license').text,original,'草稿不能提前写入资料');
    await send(f,'聊天不应丢掉右侧资料编辑');
    assert.equal(f.d.querySelector('#source-text').value,'保留但尚未保存的资料正文');
    await click(f,'.workspace-document-toolbar [data-route="task"]');
    assert.equal(f.d.querySelector('.workspace-document'),null);
    assert.equal(f.d.querySelector('.workspace-context-index').hidden,false);
    await route(f,'source',{task:a,id:'business-license',work:'profile'});
    assert.equal(f.d.querySelector('#source-text').value,'保留但尚未保存的资料正文');
    await route(f,'source',{task:b,id:'business-license',work:'profile'});
    assert.notEqual(f.d.querySelector('#source-text').value,'保留但尚未保存的资料正文');
  });
  await check('资料正文与组稿草稿分别保留，保存后状态更新且版本正文保持独立',async()=>{
    const f=boot();
    const sourceId='business-license';
    const existing=f.S.getTask(a).sources.find(source=>source.id===sourceId).text;
    await route(f,'source',{task:a,id:sourceId,work:'profile'});
    let input=f.d.querySelector('#source-text');
    input.value='A项目未保存的营业执照资料';input.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    await click(f,'.work-status-card[data-work="assembly"]');
    assert.equal(f.d.querySelector('#source-text').value,'A项目未保存的营业执照资料');
    assert.equal(f.S.getTask(a).sources.find(source=>source.id===sourceId).text,existing);
    await send(f,'核对这份企业资料');
    assert.equal(f.d.querySelector('#source-text').value,'A项目未保存的营业执照资料');
    await route(f,'source',{task:b,id:sourceId});
    assert.notEqual(f.d.querySelector('#source-text').value,'A项目未保存的营业执照资料');
    input=f.d.querySelector('#source-text');input.value='B项目独立草稿';input.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    await route(f,'source',{task:a,id:sourceId});
    assert.equal(f.d.querySelector('#source-text').value,'A项目未保存的营业执照资料');
    f.d.querySelector('#source-form').dispatchEvent(new f.w.Event('submit',{bubbles:true,cancelable:true}));await tick();
    assert.equal(f.S.getTask(a).sources.find(source=>source.id===sourceId).text,'A项目未保存的营业执照资料');
    await route(f,'source',{task:b,id:sourceId});
    assert.equal(f.d.querySelector('#source-text').value,'B项目独立草稿');
    await route(f,'assembly',{task:a});
    const editor=f.d.querySelector('[data-mat-section="0"]');
    assert(editor,'既有组稿编辑器应在右侧可用');
    editor.value='组稿未保存内容';editor.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    await click(f,'.work-status-card[data-work="match"]');
    await send(f,'检查政策条件');
    assert.equal(f.d.querySelector('[data-mat-section="0"]').value,'组稿未保存内容');
    await click(f,'.workspace-document-toolbar [data-route="task"]');
    await route(f,'assembly',{task:a});
    assert.equal(f.d.querySelector('[data-mat-section="0"]').value,'组稿未保存内容');
    assert.equal(f.S.getState().versions.filter(version=>version.taskId===a).length,0);
    f.d.querySelector('#assembly-form').dispatchEvent(new f.w.Event('submit',{bubbles:true,cancelable:true}));await tick();
    const saved=f.S.getState().versions.find(version=>version.taskId===a);
    assert(saved);assert.equal(saved.sections[0].body,'组稿未保存内容');
    assert.equal(f.d.querySelector('.workspace-document'),null,'保存后回到对话');
    assert(f.d.querySelector('.workspace-main #adviser-chat-form'));
  });
  await check('点击正文输入、标签与空白不会被外层视图标记误识别为导航',async()=>{
    const f=boot();await route(f,'source',{task:a,id:'business-license',work:'profile'});
    const hash=f.w.location.hash,input=f.d.querySelector('#source-text');
    input.value='点击编辑时必须保留这份未保存内容';
    input.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    for(const selector of ['#source-text','label[for="source-text"]','.source-context','.workspace-content','.project-heading h1','.adviser-card .chat-context']){
      await click(f,selector);
      assert.equal(f.w.location.hash,hash,selector+' 不应改变路由');
      assert.equal(f.d.querySelector('#source-text'),input,selector+' 不应重绘编辑区');
      assert.equal(input.value,'点击编辑时必须保留这份未保存内容');
    }
    assert.equal(f.d.querySelector('.project-workspace').hasAttribute('data-route'),false);
    assert(!f.d.querySelector('#source-form').textContent.includes('只使用已提供的企业事实'));
    await click(f,'.workspace-document-toolbar [data-route="task"]');
    assert.equal(f.d.querySelector('.workspace-document'),null,'真实导航按钮应继续工作');
  });
  await check('全站滚动条隐藏但滚动容器和键盘入口保留',async()=>{
    for(const name of ['styles.css','landing.css']){
      const css=readFileSync(new URL(name,base),'utf8');
      assert.match(css,/scrollbar-width:\s*none/);
      assert.match(css,/\*::\-webkit-scrollbar\s*\{[^}]*display:\s*none/);
      const dom=new JSDOM(`<style>${css}</style>`);assert(dom.window.document.styleSheets[0].cssRules.length>0);dom.window.close();
    }
    const css=readFileSync(new URL('project-workspace.css',base),'utf8');
    assert(!/scrollbar-gutter:\s*stable|scrollbar-width:\s*thin/.test(css));
    assert(hasCSSDeclaration(css,'.workspace-content','overflow-y',/^auto$/));
    assert(hasCSSDeclaration(css,'.chat-scroll-region','overflow-y',/^auto$/));
    const f=boot();await route(f,'task',{task:a});
    assert.equal(f.d.querySelector('.chat-scroll-region').tabIndex,0);
    assert.equal(f.d.querySelector('.workspace-context').tabIndex,0);
    assert.equal(f.d.querySelectorAll('.expert-scroll-control').length,2);
    assert([...f.d.querySelectorAll('.expert-scroll-control')].every(button=>button.hidden));
    await route(f,'source',{task:a,id:'business-license',work:'profile'});assert.equal(f.d.querySelector('.workspace-content').tabIndex,0);
  });
  await check('CSS 声明包含视口高度、可收缩主区和独立消息滚动分区', async () => {
    const css = readFileSync(new URL('project-workspace.css', base), 'utf8');
    assert.match(css, /100dvh/, '项目页面应使用动态视口高度');
    for (const selector of ['.workspace-body', '.workspace-main', '.workspace-conversation', '.workspace-panel', '.adviser-card']) {
      assert(hasCSSDeclaration(css, selector, 'min-height', /^0(?:px)?$/), `${selector} 需要允许 flex/grid 主区收缩`);
    }
    assert(hasCSSDeclaration(css, '.adviser-card', 'display', /^flex$/));
    assert(hasCSSDeclaration(css, '.adviser-card', 'flex-direction', /^column$/));
    assert(hasCSSDeclaration(css, '.chat-scroll-region', 'overflow-y', /^auto$/));
    assert(hasCSSDeclaration(css, '.chat-scroll-region', 'min-height', /^0(?:px)?$/));
    assert(hasCSSDeclaration(css, '.chat-composer', 'flex-shrink', /^0$/) || hasCSSDeclaration(css, '.chat-composer', 'flex', /^0\s+0(?:\s+auto)?$/));
    assert(hasCSSDeclaration(css, '.workspace-context', 'overflow-y', /^auto$/));
    assert(hasCSSDeclaration(css, '.chat-messages', 'overflow', /^visible$/), '历史内容应由外层消息区统一滚动');
  });
  await check('后台 Logo 与落地页开始使用双向链接', async () => {
    assert.equal(e.d.querySelector('.sidebar .brand').getAttribute('href'), 'landing.html');
    assert.equal(e.d.querySelector('.mobile-header a').getAttribute('href'), 'landing.html');
    const landing = new JSDOM(readFileSync(new URL('landing.html', base), 'utf8')).window.document;
    const starts = [...landing.querySelectorAll('a')].filter(anchor => anchor.textContent.trim().startsWith('开始使用'));
    assert(starts.length >= 2);
    assert(starts.every(anchor => anchor.getAttribute('href') === 'index.html#dashboard'));
  });
  await check('右侧输出区分当前材料与历史版本，最近两版比较保持当前项目',async()=>{
    const f=boot(),task=f.S.getState().tasks[0],other=f.S.getState().tasks[1];
    const v1=f.S.saveVersion(task.id,[{id:'company',title:'企业信息',body:'初版企业资料正文',sourceIds:['business-license']}],'首版');assert(v1);
    const v2=f.S.saveVersion(task.id,[{id:'company',title:'企业信息',body:'新版企业资料正文',sourceIds:['business-license']}],'修订');assert(v2);
    await route(f,'task',{task:task.id,work:'assembly'});
    const output=f.d.querySelector('.workspace-output-item[data-output-work=assembly]');assert.equal(output.disabled,false);
    const links=[...f.d.querySelectorAll('.workspace-version-item')];assert.equal(links.length,2);assert(links.every(n=>n.dataset.task===task.id));
    assert(links.every(n=>n.querySelector('time').dateTime));
    const compare=f.d.querySelector('.workspace-compare-link');assert(compare);
    const params=new URLSearchParams(compare.hash.split('?')[1]);assert.equal(params.get('left'),v1.id);assert.equal(params.get('right'),v2.id);
    compare.click();await tick();assert.equal(f.S.getState().activeTaskId,task.id);
    assert(f.d.querySelector('.workspace-document .mat-compare-columns'));assert.match(f.d.querySelector('.mat-compare-columns').textContent,/初版企业资料正文/);assert.match(f.d.querySelector('.mat-compare-columns').textContent,/新版企业资料正文/);
    const quotes=JSON.stringify(f.S.getState().versions);
    const sources=f.S.getTask(task.id).sources.map(source=>source.id==='business-license'?{...source,text:source.text+'更新后的企业资料'}:source);
    assert(f.S.updateTask(task.id,{sources}));await route(f,'task',{task:task.id,work:'assembly'});
    assert.equal(f.d.querySelector('.workspace-output-item[data-output-work=assembly]').disabled,true);
    assert.equal(f.d.querySelectorAll('.workspace-version-item').length,2);assert.equal(JSON.stringify(f.S.getState().versions),quotes);
    await route(f,'task',{task:other.id,work:'assembly'});assert.equal(f.d.querySelectorAll('.workspace-version-item').length,0);
  });
  console.log(JSON.stringify({ passed: results.length, mode: 'DOM-and-storage-only', checks: results }, null, 2));
} finally {
  windows.forEach(w => w.close());
}
