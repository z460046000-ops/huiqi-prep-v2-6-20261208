// 隔离DOM验证：首页能力入口、独立会话、窄快讯和公开案例；不操作用户浏览器。
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {JSDOM}=require('/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base=new URL('./',import.meta.url),html=readFileSync(new URL('index.html',base),'utf8');
const parser=new JSDOM(html);
const scripts=[...parser.window.document.querySelectorAll('script[src]')].map(node=>readFileSync(new URL(node.getAttribute('src'),base),'utf8'));
parser.window.close();
const windows=[],checks=[],tick=()=>new Promise(resolve=>setTimeout(resolve,25));
const services=['profile','search','interpret','diagnosis','assembly','guidance'];
const workFor={profile:'profile',search:'match',interpret:'match',diagnosis:'assembly',assembly:'assembly',guidance:'guidance'};
function boot({saved,hash='#home-classic',reduced=false}={}) {
  const dom=new JSDOM(html,{url:`https://expert.test/policy/index.html${hash}`,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,errors=[],timers=new Map();let timerId=100000;
  const nativeSet=w.setTimeout.bind(w),nativeClear=w.clearTimeout.bind(w);
  w.setTimeout=(fn,delay,...args)=>delay===w.PolicyHomeFeed?.rotationInterval ? (timers.set(++timerId,()=>fn(...args)),timerId) : nativeSet(fn,delay,...args);
  w.clearTimeout=id=>{if(!timers.delete(id))nativeClear(id);};
  w.matchMedia=()=>({matches:reduced,addEventListener(){},removeEventListener(){}});
  w.scrollTo=()=>{};w.confirm=()=>true;
  w.console.error=(...args)=>errors.push(args.map(String).join(' '));
  w.addEventListener('error',event=>errors.push(String(event.error || event.message)));
  if(saved)w.localStorage.setItem('huiqi-policy-demo-v1',saved);
  scripts.forEach(script=>w.eval(script));windows.push(w);
  const e={w,d:w.document,S:w.PolicyStore,errors,timers};noErrors(e);return e;
}
const q=(e,s)=>e.d.querySelector(s),qa=(e,s)=>[...e.d.querySelectorAll(s)];
function noErrors(e){assert.equal(e.errors.length,0,e.errors.join('\n'));assert(!q(e,'#page-content').textContent.includes('当前页面未能打开'));}
async function route(e,name,params={}){e.w.PolicyUI.navigate(name,params);await tick();noErrors(e);}
async function click(e,selector){const node=q(e,selector);assert(node,selector);node.click();await tick();noErrors(e);}
function fill(e,selector,text){const node=q(e,selector);assert(node,selector);node.value=text;node.dispatchEvent(new e.w.Event('input',{bubbles:true}));}
async function submit(e,selector){q(e,selector).dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);}
async function check(name,fn){await fn();checks.push(name);}
function assertIdentity(e,service) {
  const work=workFor[service],person=e.w.PolicyPersonas.get(service==='interpret'?'match':service==='diagnosis'?'assembly':service);
  const chat=q(e,'.adviser-card');assert.equal(chat.dataset.chatWork,work);
  assert.equal(q(e,'.adviser-card header h2').textContent,person.name);
  assert.equal(q(e,'.chat-expert-avatar').style.getPropertyValue('--portrait-x'),`${person.x}%`);
  assert.equal(q(e,'.chat-expert-avatar').style.getPropertyValue('--portrait-y'),`${person.y}%`);
  assert.equal(q(e,'.workspace-result').dataset.resultWork,work);
  assert.equal(q(e,'.workspace-result h2').textContent,'输出内容');
  assert.equal(q(e,'.workspace-output-item.is-current')?.dataset.outputWork,work==='profile'?undefined:({interpret:'match',review:'assembly'}[work] || work));
  assert.equal(q(e,'.work-status-card[aria-selected=true]')?.dataset.work,work==='profile'?undefined:work);
  assert.equal(qa(e,'.is-capability-grid .work-status-card').length,3);
}
try {
  await check('首页隐藏旧创建入口，能力标题突出，六卡为可操作按钮',async()=>{
    const e=boot();assert(q(e,'.create-button').hidden);assert.equal(q(e,'.company-start-page h1').textContent,'只需企业名称，帮您找到能申报的政策');assert(q(e,'.company-start-page>.home-policy-ticker:first-child'),'快讯应在页面最顶部');
    assert.equal(q(e,'[data-nav=dashboard]').textContent.trim(),'政策匹配');assert(q(e,'[data-nav=services]').hidden);
    assert.equal(q(e,'label[for=start-company-name]').textContent,'只需企业名称，帮您找到能申报的政策');
    assert(q(e,'#company-start-form button').textContent.includes('立即匹配政策'));
    assert.deepEqual(qa(e,'.start-expert-card').map(card=>card.dataset.service),services);
    for(const service of services){
      const card=q(e,`button.start-expert-body[data-service="${service}"]`);assert(card);assert.equal(card.type,'button');
      assert.notEqual(card.querySelector('h2').textContent,e.w.PolicyPersonas.get(service).name);
      assert.equal(card.querySelector('.start-expert-name').textContent,e.w.PolicyPersonas.get(service).name);
    }
  });
  await check('点击六专家分别进入对应入口，不使用活动企业、不静默创建项目',async()=>{
    const e=boot(),before=JSON.stringify(e.S.getState().tasks),versions=JSON.stringify(e.S.getState().versions);
    for(const service of services){
      await route(e,'home-classic');await click(e,`[data-action=home-expert][data-service="${service}"]`);
      assert.equal(e.w.location.hash.split('?')[0],'#expert');
      assert.equal(new URLSearchParams(e.w.location.hash.split('?')[1]).get('service'),service);
      assert.equal(q(e,'.expert-entry-conversation h1').textContent,e.w.PolicyPersonas.get(service).name);
      assert(q(e,'#company-start-form[data-service]'));
      assert.equal(q(e,'#start-company-name').value,'');
      for(const task of e.S.getState().tasks)assert(!q(e,'#page-content').textContent.includes(task.company.name));
      assert.equal(JSON.stringify(e.S.getState().tasks),before);assert.equal(JSON.stringify(e.S.getState().versions),versions);
    }
    await route(e,'expert',{service:'interpret',task:'nonexistent'});
    assert(q(e,'.expert-entry-page'));assert.equal(JSON.stringify(e.S.getState().tasks),before);
  });
  await check('显式输入企业名建项后进入所选专家，头像、成果与会话一致且0/5起步',async()=>{
    for(const service of services){
      const e=boot(),oldIds=new Set(e.S.getState().tasks.map(task=>task.id));
      await click(e,`[data-action=home-expert][data-service="${service}"]`);
      fill(e,'#start-company-name',`独立企业-${service}`);await submit(e,'#company-start-form');
      const added=e.S.getState().tasks.filter(task=>!oldIds.has(task.id));assert.equal(added.length,1);
      const task=added[0];assert.equal(task.company.name,`独立企业-${service}`);
      assert.equal(task.company.region,'');assert.equal(task.company.industry,'');
      assert(Object.values(task.steps).every(done=>!done));assert(task.sources.every(source=>!source.provided && !source.text));
      assert.equal(task.selectedWorkId,workFor[service]);assertIdentity(e,service);
    }
  });
  await check('六会话隔离、刷新保持新角色，旧核对/通用消息和材料历史保留',async()=>{
    const e=boot(),task=e.S.getState().tasks[0],versions=JSON.stringify(e.S.getState().versions);
    e.S.updateTask(task.id,{messages:[{role:'assistant',text:'旧核对记录',workId:'review',expertId:'material-reviewer'},{role:'assistant',text:'旧通用记录',workId:'general',expertId:'policy-adviser'}]});
    for(const service of services){
      await route(e,'expert',{service,task:task.id});assertIdentity(e,service);
      fill(e,'#adviser-message',`独立消息-${service}`);await submit(e,'#adviser-chat-form');
      for(const other of services.filter(key=>workFor[key]!==workFor[service]))assert(!q(e,'.chat-messages').textContent.includes(`独立消息-${other}`));
    }
    const restored=boot({saved:e.w.localStorage.getItem(e.S.storageKey),hash:`#expert?service=guidance&task=${task.id}`});assertIdentity(restored,'guidance');
    assert(q(restored,'.chat-messages').textContent.includes('独立消息-guidance'));
    await route(restored,'expert',{service:'interpret',task:task.id});assertIdentity(restored,'interpret');
    assert(q(restored,'.chat-messages').textContent.includes('独立消息-interpret'));
    const current=restored.S.getTask(task.id);assert(current.messages.some(message=>message.text==='旧核对记录' && message.workId==='review'));
    assert(current.messages.some(message=>message.text==='旧通用记录' && message.workId==='general'));
    assert.equal(JSON.stringify(restored.S.getState().versions),versions);
    await click(restored,'.work-status-card[data-work=guidance]');assertIdentity(restored,'guidance');
    await click(restored,'.guidance-step[data-route=guidance]');assertIdentity(restored,'guidance');assert(q(restored,'.workspace-document'));
    await click(restored,'.workspace-document-toolbar [data-route=expert]');assertIdentity(restored,'guidance');assert.equal(q(restored,'.workspace-document'),null);
  });
  await check('首页草稿与各专家未提交企业名分别保留，返回不误绑定项目',async()=>{
    const e=boot(),before=e.S.getState().tasks.length;
    fill(e,'#start-company-name','首页未提交企业');await click(e,'[data-action=home-expert][data-service=interpret]');
    fill(e,'#start-company-name','解读未提交企业');await route(e,'expert',{service:'guidance'});
    assert.equal(q(e,'#start-company-name').value,'');await route(e,'expert',{service:'interpret'});
    assert.equal(q(e,'#start-company-name').value,'解读未提交企业');await route(e,'home-classic');
    assert.equal(q(e,'#start-company-name').value,'首页未提交企业');assert.equal(e.S.getState().tasks.length,before);
  });
  await check('政策快讯仅一条，前后切换与暂停可用，离开清理定时器',async()=>{
    const e=boot();assert.equal(qa(e,'.home-policy-ticker .home-policy-link').length,1);assert.equal(e.timers.size,1);
    const first=q(e,'.home-policy-link').href;
    await click(e,'[data-action=home-feed-next]');assert.notEqual(q(e,'.home-policy-link').href,first);
    await click(e,'[data-action=home-feed-previous]');assert.equal(q(e,'.home-policy-link').href,first);
    await click(e,'[data-action=home-feed-pause]');assert.equal(e.timers.size,0);assert.equal(q(e,'[data-action=home-feed-pause]').getAttribute('aria-pressed'),'true');
    await click(e,'[data-action=home-feed-pause]');assert.equal(e.timers.size,1);
    q(e,'.home-policy-ticker').dispatchEvent(new e.w.Event('mouseenter'));assert.equal(e.timers.size,0);
    q(e,'.home-policy-ticker').dispatchEvent(new e.w.Event('mouseleave'));assert.equal(e.timers.size,1);
    await route(e,'services');assert.equal(e.timers.size,0);
    await route(e,'home-classic');assert.equal(e.timers.size,1);
    const fn=[...e.timers.values()][0];e.timers.clear();fn();assert.notEqual(q(e,'.home-policy-link').href,first);
    const reduced=boot({reduced:true});assert.equal(reduced.timers.size,0);await click(reduced,'[data-action=home-feed-next]');
    const css=readFileSync(new URL('home-feed.css',base),'utf8');assert.match(css,/\.home-policy-ticker\{[^}]*height:60px/);assert.equal(e.w.PolicyHomeFeed.rotationInterval,5000);
  });
  await check('政策日期块与原文同步，非法日期不进入轮播，控制按钮保持键盘焦点',async()=>{
    const e=boot();
    const verifyRecord=()=>{
      const record=e.w.PolicyPublicPolicies.find(item=>item.sourceUrl===q(e,'.home-policy-link').href);assert(record);
      const [year,month,day]=record.publishedAt.split('-');
      assert.equal(q(e,'.home-policy-date').dateTime,record.publishedAt);
      assert.equal(q(e,'.home-policy-date-month').textContent,`${Number(month)}月`);
      assert.equal(q(e,'.home-policy-date-day').textContent,day);
      assert(q(e,'.home-policy-published').textContent.includes('发布日期'));
      assert(q(e,'.home-policy-date').getAttribute('aria-label').includes(year));
      assert.equal(q(e,'.home-policy-link').textContent,record.title);
    };
    verifyRecord();await click(e,'[data-action=home-feed-next]');verifyRecord();
    const button=q(e,'[data-action=home-feed-next]');button.focus();assert.equal(e.timers.size,0);
    button.dispatchEvent(new e.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));verifyRecord();assert.equal(e.d.activeElement,button);
    q(e,'#start-company-name').focus();assert.equal(e.timers.size,1);
    const real=e.w.PolicyPublicPolicies;
    e.w.PolicyPublicPolicies=[...real,{id:'invalid',title:'无效日期',publishedAt:'2026-02-30',sourceUrl:'https://invalid.example/date'}];
    await route(e,'home-classic');assert.equal(q(e,'[data-home-feed-count]').textContent.split('/')[1],String(real.length));
    for(let i=0;i<real.length;i++){await click(e,'[data-action=home-feed-next]');assert.notEqual(q(e,'.home-policy-link').textContent,'无效日期');}
  });
  await check('企业扶持案例保留金额、项目及官方原文，不归因到本平台',async()=>{
    const e=boot(),cards=qa(e,'.home-grant-card');assert.equal(cards.length,3);
    for(const record of e.w.PolicyLandingData.cases){
      const card=cards.find(node=>node.textContent.includes(record.displayName));assert(card);
      assert(card.textContent.includes(record.project));assert.equal(card.querySelector('.home-grant-amount').textContent,record.amount);
      const link=card.querySelector('.home-grant-source');assert.equal(link.href,record.sourceUrl);assert(link.rel.includes('noopener'));
    }
    assert(!q(e,'.home-grants').textContent.includes('通过本平台'));
  });
  console.log(JSON.stringify({passed:checks.length,checks,visualInspection:false,realUserDataTouched:false},null,2));
} finally {windows.forEach(w=>w.close());}
