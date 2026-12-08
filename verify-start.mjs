// 企业名称启动页：DOM与状态验证，不打开浏览器、不读取用户真实存储。
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.POLICY_JSDOM_PATH || '/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base=new URL('./',import.meta.url),html=readFileSync(new URL('index.html',base),'utf8');
const source=new JSDOM(html);
const scripts=[...source.window.document.querySelectorAll('script[src]')].map(node=>{
  const file=node.getAttribute('src').split(/[?#]/)[0];return {file,text:readFileSync(new URL(file,base),'utf8')};
});source.window.close();
const windows=[],passed=[],tick=()=>new Promise(resolve=>setTimeout(resolve,32));
function boot(saved={}){
  const dom=new JSDOM(html,{url:'https://start-fixture.test/policy/index.html#home-classic',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,errors=[];w.scrollTo=()=>{};w.confirm=()=>true;
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.console.error=(...args)=>errors.push(args.map(String).join(' '));for(const [key,value] of Object.entries(saved))w.localStorage.setItem(key,value);
  w.addEventListener('error',event=>errors.push(String(event.error || event.message)));
  w.eval("{const R=Date,T='2026-11-03T10:00:00+08:00';window.Date=class extends R{constructor(...a){a.length?super(...a):super(T)}static now(){return new R(T).getTime()}}}");
  for(const script of scripts)w.eval(`${script.text}\n//# sourceURL=${script.file}`);
  windows.push(w);assert.equal(errors.length,0,errors.join('\n'));
  return {w,d:w.document,S:w.PolicyStore,errors};
}
const q=(e,selector)=>e.d.querySelector(selector),qa=(e,selector)=>[...e.d.querySelectorAll(selector)];
function noErrors(e){assert.equal(e.errors.length,0,e.errors.join('\n'));assert(!q(e,'#page-content').textContent.includes('当前页面未能打开'));}
async function route(e,name,params={}){e.w.PolicyUI.navigate(name,params);await tick();noErrors(e);}
function fill(e,text){const input=q(e,'#start-company-name');assert(input);input.value=text;input.dispatchEvent(new e.w.Event('input',{bubbles:true}));}
async function submit(e){const form=q(e,'#company-start-form');assert(form);form.dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);for(let i=0;i<120&&q(e,'[data-understand]');i++)await new Promise(resolve=>setTimeout(resolve,50));await tick();noErrors(e);}
function storageValues(e){return Array.from({length:e.w.localStorage.length},(_,i)=>e.w.localStorage.getItem(e.w.localStorage.key(i)));}
async function uploadNext(e,text='资料正文：企业2023年研发投入120万元，项目团队8人，已形成目标、指标、创新思路、技术路线和研究基础。'){const input=q(e,'.chat-gap-row:not([data-status=ready]) [data-source-upload]');if(!input)return false;const {task,source}=input.dataset;Object.defineProperty(input,'files',{value:[{name:'资料.txt',text:async()=>text}],configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<40&&!e.S.getTask(task).sources.find(item=>item.id===source)?.provided;i++)await tick();await tick();noErrors(e);return true;}
async function finishStart(e,name){fill(e,name);q(e,'#company-start-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);q(e,'[data-home-intake] .button-primary')?.click();await tick();noErrors(e);}
async function check(name,fn){await fn();passed.push(name);}
try{
  await check('首页六位专家按资料、检索、解读、诊断、组稿、办理顺序排列',async()=>{
    const e=boot(),list=q(e,'ol.start-expert-row');assert(list);
    const cards=[...list.querySelectorAll('.start-expert-card')];assert.equal(cards.length,6);
    assert.deepEqual(cards.map(card=>card.dataset.service),['profile','search','interpret','diagnosis','assembly','guidance']);
    assert.equal(qa(e,'.dashboard-project-card,.dashboard-tabs,.dashboard-help,.batch-entry').length,0,'首页不应保留项目卡、筛选和额外业务入口');
    assert.deepEqual([...q(e,'.company-start-page').children].map(node=>node.className),['home-policy-ticker','home-start','home-experts','home-grants','home-closing home-bleed'],'首页叙事应以企业名称入口开始并以收尾行动结束');
    assert(qa(e,'#recent-projects .recent-project').length>0,'既有项目仍可从最近对话进入');
  });
  await check('启动表单只要求企业名，不额外索取地区、行业或申报目标',async()=>{
    const e=boot(),form=q(e,'#company-start-form');assert(form);
    const fields=[...form.querySelectorAll('input,textarea,select')];assert.equal(fields.length,1);
    assert.equal(fields[0].id,'start-company-name');assert.equal(fields[0].name,'companyName');
    assert.equal(fields[0].tagName,'INPUT');assert(!['hidden','checkbox','radio'].includes(fields[0].type));
    const submit=form.querySelector('button[type="submit"],button:not([type])');assert(submit);assert(submit.textContent.includes('立即匹配政策'));
    assert.equal(form.querySelector('[name="region"],[name="industry"],[name="request"],textarea'),null);
  });
  await check('空白企业名称不能创建项目',async()=>{
    const e=boot(),before=JSON.stringify(e.S.getState().tasks),versions=JSON.stringify(e.S.getState().versions),active=e.S.getState().activeTaskId;
    fill(e,'   ');await submit(e);
    assert.equal(JSON.stringify(e.S.getState().tasks),before);assert.equal(JSON.stringify(e.S.getState().versions),versions);
    assert.equal(e.S.getState().activeTaskId,active);assert.equal(e.w.location.hash,'#home-classic');assert(q(e,'#company-start-form'));
  });
  const waitFor=async(test,label)=>{for(let i=0;i<120;i++){if(test())return;await new Promise(resolve=>setTimeout(resolve,50));}assert.fail(`等待超时：${label}`);};
  const choose=(e,name,value)=>{if(['region','industry'].includes(name)){assert(e.S.updateTask(e.S.getState().activeTaskId,{company:{[name]:value}}));e.w.PolicyUI.refresh();return;}const input=q(e,`.intake-form input[name="${name}"][value="${value}"]`);assert(input,value);input.checked=true;input.dispatchEvent(new e.w.Event('change',{bubbles:true}));};
  const act=async(e,action)=>{const button=q(e,`[data-action=${action}]`);assert(button,action);button.click();await tick();noErrors(e);};
  const activeTask=e=>e.S.getTask(e.S.getState().activeTaskId);
  const applyIds=e=>qa(e,'.match-policy.is-open:not(.is-chosen) .match-policy-view').map(node=>node.dataset.policy);
  const finish=async e=>{await act(e,'intake-start');await waitFor(()=>q(e,'.match-result'),'结果页');noErrors(e);};
  await check('首页提交创建0步项目并直接进入资料助理对话，地区行业留待对话收集',async()=>{
    const e=boot(),prior=JSON.parse(JSON.stringify(e.S.getState().tasks)),oldIds=new Set(prior.map(task=>task.id)),versions=JSON.stringify(e.S.getState().versions);
    fill(e,'  测试企业名称  ');await submit(e);
    const added=e.S.getState().tasks.filter(task=>!oldIds.has(task.id));assert.equal(added.length,1);const task=added[0];
    assert.equal(task.company.name,'测试企业名称');assert.equal(task.company.region,'');assert.equal(task.company.industry,'');
    assert(Object.values(task.steps).every(step=>step===false));assert(task.sources.every(source=>!source.provided && !source.text.trim()));assert.equal(task.messages.length,0);
    assert.equal(e.w.location.hash.split('?')[0],'#task');const params=new URLSearchParams(e.w.location.hash.split('?')[1]);assert.equal(params.get('task'),task.id);assert.equal(params.get('work'),'profile');
    assert.equal(q(e,'.adviser-card').dataset.chatWork,'profile');assert(q(e,'.adviser-card .intake-form'),'表单卡片在对话内');assert(q(e,'.adviser-card').textContent.includes('测试企业名称'));
    for(const original of prior)assert.equal(JSON.stringify(e.S.getTask(original.id)),JSON.stringify(original));
    assert.equal(JSON.stringify(e.S.getState().versions),versions);
    await route(e,'home-classic');assert.equal(q(e,'#start-company-name').value,'','开始后不恢复已提交的企业名称');
  });
  await check('连续提交只建立一个项目',async()=>{
    const e=boot(),before=e.S.getState().tasks.length;fill(e,'连续提交测试企业');const form=q(e,'#company-start-form');
    form.dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);
    assert.equal(e.S.getState().tasks.length,before+1);
  });
  await check('专家入口和已有项目不出现资料卡片',async()=>{
    const e=boot();e.w.PolicyUI.navigate('task',{task:'task-innovation',work:'profile'});await tick();noErrors(e);assert.equal(q(e,'.intake-card'),null);assert(q(e,'.adviser-card'));
    await route(e,'expert',{service:'profile'});fill(e,'专家入口企业');await submit(e);assert.equal(activeTask(e).intake,undefined);assert.equal(q(e,'.intake-card'),null);
  });
  await check('新规则：对话卡片只填企业名称，不再逐题选 5 项，刷新路由不丢',async()=>{
    const e=boot();fill(e,'逐题企业');await submit(e);
    const visible=()=>qa(e,'.intake-question[data-question]').filter(node=>!node.hidden).length;
    assert.equal(qa(e,'.intake-question[data-question]').length,0,'追问字段不在第一轮出现');assert.equal(q(e,'input[name=region]'),null);assert.equal(q(e,'.intake-form input[name=industry]'),null);
    assert(q(e,'#intake-name'),'第一轮只问企业名称');assert(q(e,'.intake-form .match-hint').textContent.includes('按需追问'));
    assert.deepEqual(qa(e,'.intake-foot-actions button').map(node=>node.textContent.trim()),['确定']);
    const id=activeTask(e).id;await route(e,'home-classic');await route(e,'task',{task:id,work:'profile'});assert.equal(q(e,'#intake-name').value,'逐题企业');
  });
  await check('资料没收完时到政策匹配，直接在这里收集，不显示旧的确认卡',async()=>{
    const e=boot();fill(e,'未完成企业');await submit(e);const id=activeTask(e).id;await route(e,'task',{task:id,work:'match'});noErrors(e);
    assert.equal(q(e,'.adviser-card .chat-confirmation-row'),null);assert(q(e,'.adviser-card .intake-form'));assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');assert.equal(q(e,'[data-action=match-back]'),null);
  });
  await check('企业档案页已取消，旧入口回到资料助理对话',async()=>{
    const e=boot();e.w.location.hash='#profile?task=task-innovation';await tick();await tick();noErrors(e);
    assert.equal(q(e,'#profile-form'),null);assert.equal(q(e,'.adviser-card').dataset.chatWork,'profile');assert.equal(e.w.location.hash,'#task?task=task-innovation&work=profile');
    await route(e,'profile',{task:'task-digital'});assert.equal(new URLSearchParams(e.w.location.hash.split('?')[1]).get('task'),'task-digital');assert.equal(q(e,'.adviser-card').dataset.chatWork,'profile');
    e.w.location.hash='#profile?task=not-a-task';await tick();await tick();noErrors(e);assert(q(e,'.start-home'));
  });
  await check('对话里能改企业名称，地区在确认卡里选，改动使下游结果失效',async()=>{
    const e=boot();fill(e,'北京久其金建科技有限公司');await submit(e);const id=activeTask(e).id;
    const name=q(e,'#intake-name');assert.equal(name.value,'北京久其金建科技有限公司');name.value='  改好的名字  ';name.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);
    assert.equal(e.S.getTask(id).company.name,'改好的名字');assert.equal(e.S.getTask(id).title,'改好的名字 · 政策申报');assert(q(e,'.adviser-card').textContent.includes('改好的名字'));
    const again=q(e,'#intake-name');again.value='   ';again.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);assert.equal(e.S.getTask(id).company.name,'改好的名字','不能改成空名称');assert.equal(q(e,'#intake-name').value,'改好的名字');
    name.value='北京久其金建科技有限公司';name.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);
    await finish(e);assert.equal(e.S.getTask(id).steps.profile,true,'有企业名称就算确认');
    q(e,'[data-action=match-drawer][data-policy=bj-edz-jbgsh-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();assert.equal(e.S.getTask(id).steps.match,true);
    await route(e,'task',{task:id,work:'match'});q(e,'.workspace-portrait-edit').click();await tick();assert.equal(q(e,'.adviser-card').dataset.chatWork,'match','就地编辑不离开当前员工');q(e,'#portrait-name').value='又改的名字';q(e,'[data-action=portrait-save]').click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');assert.equal(e.S.getTask(id).company.region,'北京市','数据库带来的地区不被清掉');assert.equal(e.S.getTask(id).steps.match,false,'企业变了要重新选政策');
  });
  await check('专家入口的项目在对话里补地区行业，示例项目保留具体地区',async()=>{
    const e=boot();await route(e,'expert',{service:'profile'});fill(e,'专家入口企业');await submit(e);const id=activeTask(e).id;
    await route(e,'task',{task:id,work:'profile'});assert.equal(q(e,'.intake-card'),null);assert(q(e,'.chat-confirmation-row [data-action=intake-edit]'));
    q(e,'.chat-confirmation-row [data-action=intake-edit]').click();await tick();noErrors(e);assert(q(e,'.adviser-card .intake-form'));
    await route(e,'task',{task:'task-digital',work:'profile'});const region=e.S.getTask('task-digital').company.region;q(e,'.chat-confirmation-row [data-action=intake-edit]').click();await tick();noErrors(e);
    await finish(e);assert.equal(e.S.getTask('task-digital').company.region,region,'原有地区不被覆盖');
  });
  await check('不再有打码确认卡，上传入口在输入框，只记录文件名',async()=>{
    const e=boot();fill(e,'上传企业');await submit(e);assert.equal(q(e,'.intake-upload'),null);assert.equal(q(e,'.intake-mosaic'),null);assert(q(e,'#adviser-chat-form .intake-attach #intake-files'),'上传入口在输入框里');
    const input=q(e,'#intake-files');Object.defineProperty(input,'files',{value:[{name:'营业执照<b>.pdf',size:2048}]});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);
    const task=activeTask(e);assert.equal(task.intake.files.length,1);assert.equal(task.intake.files[0].name,'营业执照<b>.pdf');assert(task.sources.every(source=>!source.provided));
    assert(q(e,'#adviser-chat-form .intake-files').textContent.includes('营业执照<b>.pdf'));assert.equal(q(e,'.intake-files b'),null);assert.equal(q(e,'.chat-upload-mosaic'),null,'不是图片不打码展示');
    await act(e,'intake-remove-file');assert.equal(activeTask(e).intake.files.length,0);
  });
  await check('没选完也能匹配，只填名称只看全国政策，面板在政策列表右侧，未填项标为待补充',async()=>{
    const e=boot();fill(e,'最少信息企业');await submit(e);await finish(e);
    assert.equal(e.w.location.hash.split('?')[0],'#task');assert.equal(new URLSearchParams(e.w.location.hash.split('?')[1]).get('work'),'match');assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');assert(q(e,'.adviser-card .match-result'),'结果在匹配顾问对话里');assert(q(e,'.workspace-status-grid'),'顶部可切换员工');assert(q(e,'.workspace-context .workspace-portrait'),'画像在右栏');assert.equal(q(e,'.workspace-context .match-summary-group'),null,'右栏不重复匹配摘要');assert.equal(e.w.location.hash.includes('#match'),false);assert(q(e,'.workspace-portrait').textContent.includes('可申报政策'));
        // 2026-11-03 视角：地区未知只匹配全国政策（揭榜挂帅 open + 4 项政策方向），已截止的高新认定不出现
        assert.deepEqual(applyIds(e).sort(),['bj-edz-jbgsh-2026']);
    assert.equal(q(e,'.match-list-note'),null);assert.equal(q(e,'.match-chat-summary'),null);assert(q(e,'.match-policy-grid .match-policy'));
    assert.equal(q(e,'.match-more-button'),null,'没有折叠');assert.equal(q(e,'.match-result .button-primary'),null,'首条也不高亮按钮');for(const card of qa(e,'.adviser-card .match-policy'))assert.equal(card.querySelector('.match-policy-view').textContent.trim(),'查看');
    const opener=q(e,'.adviser-card .match-policy-open');opener.click();await tick();noErrors(e);assert(q(e,'#match-drawer .policy-review'),'点政策在抽屉看解读');assert.equal(q(e,'.adviser-card .policy-review'),null,'不在对话里展开');assert.equal(q(e,'#match-drawer [role=dialog]').getAttribute('aria-modal'),'true');assert.equal(e.d.activeElement,q(e,'.match-drawer-close'));
    e.d.dispatchEvent(new e.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(q(e,'#match-drawer'),null,'Esc关闭');assert.equal(e.d.activeElement,opener,'焦点回到政策');
  });
  await check('按地区筛选，别地政策不出现，行业限定政策按 G4 处理',async()=>{
    const e=boot();fill(e,'北京久其金建科技有限公司');await submit(e);await finish(e);
    assert.equal(activeTask(e).company.region,'北京市');assert.equal(activeTask(e).company.industry,'软件信息');
    const ids=applyIds(e);assert(ids.includes('bj-edz-jbgsh-2026'),'北京企业能匹配全国揭榜挂帅');assert(!ids.includes('zz-self-rd-2026'),'郑州政策被 G2 拦截');assert(!ids.includes('gz-hp-skilled-2025'),'黄埔政策被 G2 拦截');const first=q(e,'.match-policy.is-first');
    first.querySelector('[data-action=match-drawer]').click();await tick();assert(q(e,'.policy-review [data-dimension=region]').textContent.includes('北京市'));q(e,'[data-action=match-drawer-close]').click();await tick();
    const text=q(e,'.match-result').textContent;assert(!text.includes('郑州市'));assert(text.includes('商务部等9部门'));assert.equal(q(e,'.match-guide'),null);
  });
  await check('地方政策都截止时如实说明，只看全国政策，已选内容保留',async()=>{
    const e=boot();fill(e,'浙江企业');await submit(e);choose(e,'region','浙江省');await finish(e);
    assert.deepEqual(applyIds(e).sort(),['bj-edz-jbgsh-2026'],'浙江本地政策已截止，只剩全国揭榜挂帅');
    assert.equal(q(e,'#match-result-heading').textContent,'有 1 项政策正在申报');assert.equal(q(e,'.match-policy.is-closed'),null,'已截止政策不参与匹配、不展示');
    assert(q(e,'.workspace-portrait').textContent.includes('可申报政策'));
    const other=boot();fill(other,'其他地区企业');await submit(other);choose(other,'region','其他地区');await finish(other);
    assert.deepEqual(applyIds(other).sort(),['bj-edz-jbgsh-2026']);assert.equal(qa(other,'.match-policy').length,5,'其他地区只看全国政策');assert.equal(activeTask(other).company.region,'其他地区');assert.equal(activeTask(other).steps.profile,true);
  });
  await check('快到期的政策排前面并提示剩余天数，原文时间说明进入还要核实',async()=>{
    const e=boot();fill(e,'广东企业');await submit(e);choose(e,'region','广东省');choose(e,'industry','软件信息');await finish(e);
    assert.deepEqual(applyIds(e),['sz-ai-corpus-voucher-2026','bj-edz-jbgsh-2026'],'档位相同时截止近的在前');
    assert(q(e,'.match-policy.is-first').textContent.includes('还剩 7 天'));
    q(e,'.match-policy.is-first [data-action=match-drawer]').click();await tick();assert(q(e,'.interpret-time-note').textContent.includes('至少3个工作日'));
  });
  await check('申报政策更新当前项目不新建，各页面不出现undefined，回到对话可再看结果',async()=>{
    const e=boot();fill(e,'申报企业');await submit(e);const count=e.S.getState().tasks.length,id=activeTask(e).id;choose(e,'region','上海市');choose(e,'industry','新能源');await finish(e);
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(e.S.getState().tasks.length,count,'不新建项目');const task=e.S.getTask(id);assert.equal(task.policyId,'sh-smart-grid-2026');assert.equal(task.company.region,'上海市');
    assert.equal(e.w.location.hash.split('?')[0],'#task');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','点申报直接进申报');assert.equal(task.steps.match,true);assert.equal(q(e,'[data-action="confirm-work"]'),null,'不用二次确认');assert(q(e,'.chat-prep-status').textContent.includes('待补充材料'));assert(q(e,'.chat-prep-head').textContent.includes('正在为您申报「智能电网'));assert(q(e,'.chat-prep-status').textContent.includes('待核实'));assert.equal(q(e,'[data-action=mat-produce]'),null,'必传材料没传完不能整理');await route(e,'task',{task:id,work:'match'});assert(q(e,'.match-policy.is-chosen .match-policy-check'));assert(q(e,'.chat-confirmation-actions [data-work=assembly]'),'回到匹配可以接着去上传');assert.equal(q(e,'[data-action="confirm-work"]'),null);assert(!q(e,'#page-content').textContent.includes('undefined'));
    await route(e,'task',{task:id,work:'profile'});assert(q(e,'.adviser-card [data-action=intake-result]'),'资料助理可回看结果');q(e,'[data-action=intake-result]').click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');assert(q(e,'.match-result'),'回看结果不重放动画');
    await route(e,'policy',{task:id,id:task.policyId});assert(q(e,'#page-content').textContent.includes('智能电网'));assert(!q(e,'#page-content').textContent.includes('undefined'));
    for(const name of ['diagnosis','assembly','guidance']){await route(e,name,{task:id});assert(!q(e,'#page-content').textContent.includes('undefined'),name);}
    e.w.location.hash='#match?task='+id;await tick();await tick();noErrors(e);assert(q(e,'.start-home'),'已取消独立匹配页');
  });
  await check('抽屉里也能申报，申报后关闭抽屉，离开页面时抽屉一起关闭',async()=>{
    const e=boot();fill(e,'抽屉企业');await submit(e);await finish(e);const id=activeTask(e).id;
    q(e,'.adviser-card [data-action=match-drawer][data-policy=bj-application-scenarios-2026]').click();await tick();noErrors(e);q(e,'#match-drawer [data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(q(e,'#match-drawer'),null);assert.equal(e.S.getTask(id).policyId,'bj-application-scenarios-2026');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','申报后直接进申报');
    await route(e,'task',{task:id,work:'match'});q(e,'.adviser-card .match-policy-open').click();await tick();assert(q(e,'#match-drawer'));await route(e,'home-classic');assert.equal(q(e,'#match-drawer'),null);
  });
  await check('企业名称中的HTML在对话、解析和结果页都只作为文本',async()=>{
    const e=boot(),name='测试企业 <img src=x onerror="alert(1)"><script>alert(1)</script>',page=q(e,'#page-content');
    fill(e,name);await submit(e);assert.equal(page.querySelector('script,[onerror],[onload]'),null);assert(page.textContent.includes(name));
    assert.equal(page.querySelector('script,[onerror],[onload]'),null);await act(e,'intake-start');assert(q(e,'.adviser-card .match-orb'),'动画在匹配顾问对话里');assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');assert.equal(page.querySelector('script,[onerror],[onload]'),null);assert(page.textContent.includes(name));
    await waitFor(()=>q(e,'.match-result'),'结果页');assert.equal(page.querySelector('script,[onerror],[onload]'),null);assert(page.textContent.includes(name));
  });
  await check('从输入企业名称走到办理指引：公开政策用通用模板走完全流程',async()=>{
    const e=boot(),before=e.S.getState().versions.length;fill(e,'全流程企业');await submit(e);const id=activeTask(e).id;
    const confirm=async()=>{const direct=q(e,'.chat-confirmation-row [data-action="confirm-work"]');if(direct){direct.click();await tick();noErrors(e);return;}const open=q(e,'.chat-card-open.button-primary');assert(open,'查看按钮');assert.equal(open.textContent.trim(),'查看');assert(open.closest('.chat-confirmation-bubble').classList.contains('is-clickable'));assert(!open.closest('.chat-confirmation-bubble').textContent.includes('查看正文'));assert(!open.closest('.chat-confirmation-bubble').textContent.includes('去办理'));open.click();await tick();noErrors(e);const inDrawer=q(e,'.workspace-document [data-action=mat-confirm]');assert(inDrawer,'抽屉里确认');assert.equal(inDrawer.textContent.trim(),'确定');inDrawer.click();await tick();noErrors(e);};
    const reasons=work=>e.S.getWorkConfirmation(id,work).reasons;
    choose(e,'region','上海市');choose(e,'industry','新能源');await finish(e);
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(reasons('match').join('；'),'');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','点申报直接进申报');
    assert.equal(e.S.getTask(id).steps.diagnosis,true,'到诊断就直接核对');assert.equal(q(e,'[data-action=run-diagnosis]'),null);
    while(await uploadNext(e));for(let i=0;i<12&&q(e,'[data-action=mark-checked]');i++){q(e,'[data-action=mark-checked]').click();await tick();noErrors(e);}
    assert(e.S.getTask(id).requirements.every(item=>item.status==='ready'),JSON.stringify(e.S.getTask(id).requirements.map(item=>[item.label,item.status])));
    await route(e,'task',{task:id,work:'assembly'});assert.equal(reasons('diagnosis').join('；'),'');assert.equal(q(e,'.chat-prep-count').textContent,'已上传 4/4 项');
    await route(e,'assembly',{task:id,work:'assembly'});assert(q(e,'.mat-generic-note').textContent.includes('章节按这项政策'));assert(q(e,'#assembly-form').textContent.includes('联合申报协议'),'章节来自所选政策');assert.equal(q(e,'.mat-no-template'),null);
    q(e,'[data-action="mat-generate"]').click();await tick();noErrors(e);q(e,'#assembly-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);
    assert.equal(e.S.getState().versions.length,before+1);const version=e.S.getState().versions.filter(item=>item.taskId===id).at(-1);assert.equal(version.policyId,'sh-smart-grid-2026');assert.equal(version.companyName,'全流程企业');
    await route(e,'task',{task:id,work:'assembly'});assert.equal(reasons('assembly').join('；'),'');await confirm(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'guidance','组稿确认后直接办理');
    const task=e.S.getTask(id);assert.equal(task.status,'done');assert(Object.values(task.steps).every(Boolean));assert.equal(e.S.getState().versions.find(item=>item.id===version.id).status,'confirmed');
    assert(!q(e,'#page-content').textContent.includes('undefined'));
  });
  await check('首页是输入企业名称加三张步骤卡，箭头按钮，卡片用图标不放人像',async()=>{
    const e=boot();await route(e,'dashboard');const home=q(e,'.start-home');assert(home);assert.equal(q(e,'.project-workspace'),null);
    assert.equal(q(e,'.start-hero h1').textContent,'告诉我企业名称，为您匹配惠企政策');assert.equal(q(e,'.start-hero-form>p').textContent,'建立企业画像，匹配适用政策，辅助材料撰写，引导政策申报');assert.equal(q(e,'.start-art'),null,'3D 图标已去掉');const go=q(e,'.start-hero [type=submit]');assert.equal(go.textContent.trim(),'','只有箭头');assert(go.querySelector('svg'));assert(go.getAttribute('aria-label'));
    assert.equal(qa(e,'.start-step-card').length,5,'五个功能亮点');assert.deepEqual(qa(e,'.start-step-number').map(n=>n.textContent),['01','02','03','04','05']);assert.equal(qa(e,'.start-step-arrow').length,4,'最后一张不带箭头');assert.equal(qa(e,'.start-step-card .start-step-cta').length,5);assert(q(e,'#start-steps-heading').textContent.includes('一站完成'));assert(!home.textContent.includes('都有人帮你'));
    assert(!home.textContent.includes('理清我的企业情况'));
    for(const card of qa(e,'.start-step-card'))assert(card.querySelector('.start-step-icon svg path'),'每张卡都有图标');assert.deepEqual(qa(e,'.start-step-card').map(card=>card.dataset.work),['assembly','assembly','assembly','assembly','guidance'],'前四张都到申报辅助入口');
    assert.equal(home.querySelector('.start-steps img,.work-card-portrait,.role-avatar'),null,'不放人像');for(const name of ['顾问','助理','专员'])assert(!home.textContent.includes(name),name);
  });
  await check('新规则首页：填名称后原地展开确认提示，确定才建项目并开始匹配',async()=>{
    const e=boot();await route(e,'dashboard');const before=e.S.getState().tasks.length;assert.equal(q(e,'[data-home-intake]'),null);
    q(e,'#company-start-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();assert.equal(q(e,'[data-home-intake]'),null,'没填名称不展开');
    fill(e,'新首页企业');await submit(e);assert(q(e,'.start-home'),'还在首页');assert.equal(e.S.getState().tasks.length,before,'还没建项目');assert.equal(q(e,'#start-company-name').value,'新首页企业');
    assert.equal(qa(e,'[data-home-intake] .intake-question').length,0,'第一轮不出选择题');
    assert(q(e,'[data-home-intake] .start-intake-note').textContent.includes('只需企业名称'));
    assert.deepEqual(qa(e,'[data-home-intake] .intake-foot-actions button').map(node=>node.textContent.trim()),['确定，开始匹配']);
    q(e,'[data-home-intake] .button-primary').click();await tick();noErrors(e);const task=activeTask(e);
    assert.equal(e.S.getState().tasks.length,before+1);assert.equal(task.company.name,'新首页企业');assert.equal(task.steps.profile,true,'只要企业名称就算确认');
    assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');await waitFor(()=>q(e,'[data-action=match-drawer]'),'匹配结果');
    await route(e,'dashboard');assert.equal(q(e,'[data-home-intake]'),null,'下一个企业从头开始');assert.equal(q(e,'#start-company-name').value,'');
  });
  await check('从步骤卡进入：先问企业名称，名称也能从输入框发送',async()=>{
    const e=boot();await route(e,'dashboard');await route(e,'dashboard',{work:'guidance'});noErrors(e);
    assert.equal(q(e,'.project-workspace').dataset.work,'guidance');assert(q(e,'[data-route=dashboard]'),'能回首页');
    assert.equal(q(e,'#adviser-chat-form'),null,'这一步没有底部对话框');assert(q(e,'.adviser-card .chat-assistant ~ #company-start-form'),'名称在气泡里填');await finishStart(e,'输入框企业');
    const task=activeTask(e);assert.equal(task.company.name,'输入框企业');assert.equal(q(e,'.adviser-card').dataset.chatWork,'guidance');
    await route(e,'dashboard',{work:'profile'});assert(q(e,'.start-home'),'企业资料入口回到首页');
  });
  await check('不填企业情况也能选政策；材料没齐时最后确认引导继续上传',async()=>{
    const e=boot();fill(e,'跳过资料企业');await submit(e);const id=activeTask(e).id;
    q(e,'[data-action=intake-start]').click();await tick();noErrors(e);
    await waitFor(()=>q(e,'[data-action=match-drawer]'),'匹配结果');
    q(e,'[data-action=match-drawer]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(q(e,'.chat-confirmation-blockers'),null,'选政策这一步不要求企业资料');
    assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');
    assert.deepEqual([...e.S.getWorkConfirmation(id,'assembly').reasons].join(),'请先按资料组稿并保存一个材料版本','组稿可以跳过诊断');
    await route(e,'assembly',{task:id,work:'assembly'});q(e,'[data-action="mat-generate"]').click();await tick();q(e,'#assembly-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);
    await route(e,'task',{task:id,work:'review'});
    assert.equal(q(e,'.chat-confirmation-row [data-action="confirm-work"]'),null,'必要条件没满足时不摆确认按钮');
    assert.equal(q(e,'.chat-confirmation-actions .button-primary').textContent.trim(),'继续上传资料');
  });
  await check('政策申报辅助：先列政策要求和上传进度，上传能读出原文，看解析有原文、缺口和润色',async()=>{
    const e=boot();fill(e,'申报辅助企业');await submit(e);const id=activeTask(e).id;
    q(e,'[data-action=intake-start]').click();await tick();await waitFor(()=>q(e,'[data-action=match-drawer]'),'匹配结果');
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert(e.w.location.hash.startsWith('#task?'));assert.equal(q(e,'.workspace-document'),null,'不打开右侧页面');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');assert.equal(e.S.getTask(id).steps.diagnosis,true);
    assert.equal(q(e,'.chat-prep-count').textContent,'已上传 0/4 项');assert.equal(qa(e,'.chat-gap-row').length,6);assert(q(e,'.chat-gap-list').textContent.includes('诚信承诺书'));assert.equal(q(e,'[data-action=gap-edit]'),null,'不再有录入');assert(q(e,'.chat-gap-templates a'),'给出模板和指南入口');
    const upload=async file=>{const input=q(e,'.chat-gap-row[data-status=missing] [data-source-upload]');Object.defineProperty(input,'files',{value:[file],configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<20;i++)await tick();noErrors(e);};
    await upload({name:'申报书.txt',size:9,text:async()=>'我们公司的目标是搞很多研发,技术路线已明确。'});
    assert.equal(q(e,'.chat-prep-count').textContent,'已上传 1/4 项');const firstSource=e.S.getTask(id).sources.find(item=>item.name==='项目申报书');assert(firstSource.text.includes('技术路线'),'读出了原文');
    q(e,'[data-action=material-review]').click();await tick();noErrors(e);const drawer=q(e,'#match-drawer');assert.equal(drawer.querySelector('.review-file-link').textContent,'申报书.txt','原文只给文件链接');assert.equal(drawer.querySelector('.review-text'),null,'原文不展开');assert(drawer.querySelector('.review-file [data-source-upload]'),'可以重新上传');assert(drawer.querySelector('.review-file [data-action=material-delete]'),'可以删除');assert.equal(drawer.querySelector('.is-lack h3').textContent,'与政策差异');assert(drawer.querySelector('.is-lack').textContent.includes('“指标”'),'缺什么');assert(!drawer.querySelector('.is-lack').textContent.includes('“技术路线”'),'已有的不提');assert.equal(drawer.querySelector('.is-polish'),null,'不再有润色模块');const ai=drawer.querySelector('.review-ai');assert.equal(ai.querySelector('h3').textContent,'AI 建议');const aiItem=ai.querySelector('.review-ai-item');assert(aiItem,'逐条建议');assert.deepEqual([...aiItem.querySelectorAll('dt')].map(node=>node.textContent),['原文','问题','AI 建议']);assert(ai.textContent.includes('我们公司的目标'),'引用原文');assert(ai.textContent.includes('本企业'));assert(ai.textContent.includes('开展'));assert(ai.querySelector('.review-ai-download'),'模块内有下载');q(e,'[data-action=match-drawer-close]').click();await tick();
    await upload({name:'扫描件.pdf',size:9});assert.equal(q(e,'.chat-prep-count').textContent,'已上传 2/4 项');qa(e,'[data-action=material-review]')[1].click();await tick();noErrors(e);assert(q(e,'#match-drawer').textContent.includes('读不到文字'),'读不了如实说');q(e,'[data-action=match-drawer-close]').click();await tick();
    await route(e,'diagnosis',{task:id});assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','旧入口回到对话');assert(q(e,'.chat-prep-row'));
  });
  await check('右栏上面是企业画像、下面是输出物，画像随选择实时更新',async()=>{
    const e=boot();fill(e,'画像企业');await submit(e);const id=activeTask(e).id;
    assert.deepEqual(qa(e,'.workspace-context-index > .context-card h2').map(node=>node.textContent),['企业画像','输出内容']);
    assert.equal(q(e,'.project-progress'),null,'不再显示进度条');assert.equal(q(e,'.workspace-version-list'),null,'没有版本时不显示历史版本');
    assert.equal(q(e,'.workspace-output-item[data-output-work=profile]'),null,'企业画像不重复列入输出物');
    assert(q(e,'.workspace-summary').textContent.includes('已了解 4/9'));
    const input=q(e,'.adviser-card input[name=type][value="有限责任公司"]');input.checked=true;input.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);
    assert(q(e,'.workspace-summary').textContent.includes('已了解 5/9'));assert(q(e,'.workspace-portrait').textContent.includes('有限责任公司'));
  });
  await check('画像出来前先有理解过程，结束后才出现画像和表单',async()=>{
    const e=boot();fill(e,'理解过程企业');const form=q(e,'#company-start-form');form.dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);
    assert(q(e,'.adviser-card [data-understand]'));assert(q(e,'.workspace-context [data-understand]'));assert.equal(q(e,'.workspace-portrait'),null);assert.equal(q(e,'.intake-form'),null);
    assert(!q(e,'.adviser-card').textContent.includes('公开信息'),'不声称查过外部信息');
    await waitFor(()=>!q(e,'[data-understand]'),'理解结束');await tick();noErrors(e);assert(q(e,'.workspace-portrait'));assert(q(e,'.intake-form'));
  });
  await check('右栏就地补充画像：补空项不丢已选政策，取消不保存',async()=>{
    const e=boot();fill(e,'就地编辑企业');await submit(e);const id=activeTask(e).id;
    choose(e,'region','上海市');await finish(e);q(e,'[data-action=match-drawer]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    q(e,'.workspace-portrait-edit').click();await tick();q(e,'#portrait-stage').value=q(e,'#portrait-stage').options[1].value;q(e,'[data-action=portrait-cancel]').click();await tick();
    assert.equal(e.S.getTask(id).intake.answers.stage,undefined,'取消不保存');assert(q(e,'dl.workspace-portrait'));
    q(e,'.workspace-portrait-edit').click();await tick();q(e,'#portrait-stage').value='成长期（成长）';q(e,'[data-action=portrait-save]').click();await tick();noErrors(e);
    const task=e.S.getTask(id);assert.equal(task.steps.match,true,'补空项保留已选政策');assert.equal(task.intake.answers.stage,'成长期（成长）');
    assert(q(e,'dl.workspace-portrait').textContent.includes('成长期'));assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','保存后留在当前页');
  });
  await check('政策抽屉结构化展示真实字段，成功率之外不出现没有依据的数字',async()=>{
    const e=boot();fill(e,'抽屉企业');await submit(e);await finish(e);q(e,'.adviser-card .match-policy-open').click();await tick();noErrors(e);
    const drawer=q(e,'#match-drawer');assert(drawer.querySelector('.interpret-facts'));assert(drawer.querySelector('.interpret-score-result'));assert(drawer.textContent.includes('发布部门'));
    for(const word of ['获批企业','万元奖励'])assert(!drawer.textContent.includes(word),word);
  });
  await check('内置项目和示例资料不显示演示、虚构标记',async()=>{
    const e=boot();const dirty=value=>/演示|虚构/.test(JSON.stringify(value));
    assert(!dirty(e.w.PolicyData.seedTasks));assert(!dirty(e.w.PolicyData.seedVersions));assert(!dirty(e.w.PolicyData.policies));
    for(const params of [{task:'task-innovation',work:'profile'},{task:'task-innovation',work:'diagnosis'},{task:'task-review',work:'review'}]){await route(e,'task',params);assert(!/演示|虚构/.test(q(e,'#page-content').textContent),JSON.stringify(params));}
    await route(e,'policy',{task:'task-innovation',policy:'innovation-support'});assert(!/演示|虚构|模拟/.test(q(e,'#page-content').textContent));
  });
  await check('本机旧数据里的标记在读取时清理，版本引用仍和资料一致',async()=>{
    const e=boot();const key=e.S.storageKey;
    const state=JSON.parse(JSON.stringify(e.S.getState()));const task=state.tasks.find(item=>item.id==='task-review');
    task.company.name='杭州澄川数字科技有限公司（演示）';task.sources[0].text='【虚构企业资料】'+task.sources[0].text;
    const f=boot({[key]:JSON.stringify(state)});assert.equal(f.S.getTask('task-review').company.name,'杭州澄川数字科技有限公司');assert(!/（演示）|【虚构/.test(JSON.stringify(f.S.getState())));
  });
  await check('政策解读与匹配合成一步：点一条在对话里看对照和成功率，可追问，再接差距诊断',async()=>{
    const e=boot();fill(e,'解读匹配企业');await submit(e);const id=activeTask(e).id;await finish(e);await route(e,'task',{task:id,work:'interpret'});
    assert.equal(q(e,'.adviser-card').dataset.chatWork,'match','旧入口回到合并后的步骤');
    assert.deepEqual(qa(e,'.work-status-card').map(node=>node.dataset.work),['match','assembly','guidance']);assert.equal(q(e,'.work-status-card h2').textContent,'政策解读与匹配');
    for(const card of qa(e,'.adviser-card .match-policy'))assert(card.querySelector('.policy-score strong'),'每条都有成功率');assert(q(e,'.policy-score').textContent.includes('预估通过率'));assert(q(e,'.policy-score strong').textContent.endsWith('%'));
    assert.equal(qa(e,'.adviser-card .policy-score').length,8,'每条都有');assert(q(e,'.adviser-card').textContent.includes('已截止'),'已截止的标明状态');
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);assert(q(e,'#match-drawer .policy-review'));
    const task=e.S.getTask(id);assert.equal(task.interpretPolicyId,'sh-smart-grid-2026');assert.equal(task.steps.match,false,'解读不等于选定申报');
    const card=q(e,'.policy-review');assert(card.querySelector('.interpret-table'));assert(card.querySelector('[data-dimension=materials]').textContent.includes('必需材料'),'缺口写到材料');assert(card.querySelector('.interpret-score-result strong').textContent.endsWith('%'));assert.equal(q(e,'.workspace-document'),null);
    const ask=async text=>{q(e,'#adviser-message').value=text;q(e,'#adviser-chat-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);return e.S.getTask(id).messages.at(-1).text;};
    const policy=e.w.PolicyPublicPolicies.find(item=>item.id==='sh-smart-grid-2026');
    assert((await ask('申报条件怎么看？')).includes(policy.conditions[0]));assert((await ask('需要准备哪些材料？')).includes('所需材料'));assert((await ask('什么时候截止？')).includes('申报时间'));assert((await ask('原文在哪里看？')).includes(policy.sourceUrl));assert((await ask('成功率多少？')).includes('通过率'));
    assert(q(e,'.policy-review'),'追问后解读卡还在');
    q(e,'[data-action=match-drawer-close]').click();await tick();noErrors(e);assert.equal(q(e,'.policy-review'),null);assert(q(e,'.adviser-card [data-action=match-drawer]'));
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);
    q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');const applied=e.S.getTask(id);assert.equal(applied.policyId,'sh-smart-grid-2026');assert.equal(applied.steps.match,true);assert.equal(applied.steps.diagnosis,true,'到诊断就有结果');assert(q(e,'.chat-gap-list'));
  });
  await check('有地区行业数据时筛选并写进“企业有什么”，没有就不显示',async()=>{
    const e=boot();fill(e,'有画像企业');await submit(e);assert.equal(q(e,'.workspace-portrait').textContent.includes('所在地区'),false,'没有数据不显示');
    choose(e,'region','上海市');choose(e,'industry','新能源');assert(q(e,'.workspace-portrait').textContent.includes('上海市'),'有数据就显示');await finish(e);
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);assert.equal(q(e,'.policy-review [data-dimension=region]').dataset.state,'ready');assert(q(e,'.policy-review [data-dimension=region]').textContent.includes('上海市'));assert.equal(q(e,'.policy-review [data-dimension=industry]').dataset.state,'ready');assert(q(e,'.policy-review [data-dimension=industry]').textContent.includes('新能源'));
  });
  await check('政策匹配入口：进入空工作台，先问企业名称，再在对话里选所属行业等字段',async()=>{
    const e=boot();await route(e,'dashboard',{work:'interpret'});noErrors(e);const before=e.S.getState().tasks.length;
    assert.equal(q(e,'.work-status-card[aria-selected=true]').id,'expert-tab-match');assert(q(e,'.workspace-context .workspace-summary'));assert(q(e,'.adviser-card').textContent.includes('请先告诉我您的企业名称'));assert.equal(q(e,'.match-policy-open'),null,'没有名称时不列政策');assert(q(e,'.adviser-card #company-start-form'));
    fill(e,'匹配入口企业');q(e,'#company-start-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);assert.equal(e.S.getState().tasks.length,before,'点确定才建项目');assert.equal(q(e,'#start-company-name').value,'匹配入口企业');
    const intake=q(e,'.adviser-card [data-home-intake]');assert(intake,'字段在气泡里展开');assert.equal(intake.querySelector('legend').textContent,'所属行业');const industry=q(e,'[data-home-intake] input[name="industry"][value="新能源"]');industry.checked=true;industry.dispatchEvent(new e.w.Event('change',{bubbles:true}));assert.equal(qa(e,'[data-home-intake] .intake-question[data-question]:not([hidden])').length,1);
    q(e,'[data-home-intake] .button-primary').click();await tick();noErrors(e);await waitFor(()=>q(e,'.match-result .match-policy'),'结果页');const created=activeTask(e);assert.equal(e.S.getState().tasks.length,before+1);assert.equal(created.company.name,'匹配入口企业');assert.equal(created.company.industry,'新能源');assert.equal(q(e,'.adviser-card').dataset.chatWork,'match');
  });
  await check('政策申报辅助入口：进入空工作台，先问企业名称，发送后进项目',async()=>{
    const e=boot(),before=e.S.getState().tasks.length;await route(e,'dashboard',{work:'assembly'});noErrors(e);
    assert.equal(qa(e,'.work-status-card').length,3);assert.equal(q(e,'.work-status-card[aria-selected=true]').id,'expert-tab-assembly');assert(q(e,'.workspace-context .workspace-summary'),'右栏企业画像');assert.equal(qa(e,'.workspace-output-item[disabled]').length,3,'输出内容都待生成');assert.equal(q(e,'#start-draft-text'),null);assert(q(e,'.adviser-card #company-start-form'));
    assert(q(e,'.adviser-card').textContent.includes('请先告诉我您的企业名称，为您提供全方位的申报辅助'));assert.equal(q(e,'#start-company-name').placeholder,'输入企业名称');assert.equal(e.S.getState().tasks.length,before,'没填名称不建项目');const shown=()=>qa(e,'#company-start-form .intake-question:not([hidden]) legend').map(node=>node.textContent);const choose=(name,value)=>{const input=q(e,`#company-start-form input[name=${name}][value="${value}"]`);input.checked=true;input.dispatchEvent(new e.w.Event('change',{bubbles:true}));noErrors(e);};assert.deepEqual(shown(),['所属行业','企业类型'],'先给两个选择器');assert.equal(q(e,'#company-start-form [type=submit]'),null,'不再有箭头按钮');assert.equal(qa(e,'#company-start-form [data-action=home-intake-finish]').length,2,'保留跳过和确定');assert(q(e,'#company-start-form .intake-foot-actions').textContent.includes('跳过'));
    choose('type','国有企业');assert.deepEqual(shown(),['所属行业','企业类型'],'只选一项不展开');choose('industry','新能源');assert.deepEqual(shown(),['所属行业','企业类型','成长阶段'],'两项都选了才往下出');choose('stage','成长期（成长）');assert.deepEqual(shown(),['所属行业','企业类型','成长阶段','营业收入'],'逐项展开');
    q(e,'#expert-tab-match').click();await tick();noErrors(e);assert(e.w.location.hash.includes('work=interpret'));assert.equal(qa(e,'.work-status-card').length,3);q(e,'#expert-tab-assembly').click();await tick();noErrors(e);
    await finishStart(e,'入口企业');
    const enter=new e.w.KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true});q(e,'#adviser-message').value='还缺什么';q(e,'#adviser-message').dispatchEvent(enter);assert.equal(enter.defaultPrevented,false,'Shift+回车换行');q(e,'#adviser-message').dispatchEvent(new e.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await tick();noErrors(e);assert.equal(activeTask(e).messages.at(-1).role,'assistant','回车发送');
    assert.equal(activeTask(e).company.name,'入口企业');assert.equal(activeTask(e).intake.answers.type,'国有企业','选择器的值带进项目');assert.equal(activeTask(e).intake.answers.stage,'成长期（成长）','后面展开的也带进项目');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');assert.equal(q(e,'.workspace-document'),null,'不打开编辑抽屉');
    assert(q(e,'.adviser-card').textContent.includes('要申报的政策'),'先选政策');assert(q(e,'.adviser-card .match-policy'),'列出政策');assert.equal(q(e,'.chat-confirmation-bubble'),null,'没选政策不生成 Word');assert.equal(activeTask(e).steps.match,false);
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);assert.equal(activeTask(e).policyId,'sh-smart-grid-2026');assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');assert(q(e,'.chat-prep-row [data-source-generate]'),'选好政策后才有材料行');
  });
  await check('办理清单在对话气泡里，每一步打开右侧抽屉',async()=>{
    const e=boot();fill(e,'办理企业');await submit(e);const id=activeTask(e).id;q(e,'[data-action=intake-start]').click();await tick();await waitFor(()=>q(e,'[data-action=match-drawer]'),'匹配结果');
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();await route(e,'task',{task:id,work:'guidance'});noErrors(e);
    const steps=qa(e,'.adviser-card .guidance-step');assert.equal(steps.length,2);assert(steps[0].textContent.includes('检查申报材料'));assert.equal(q(e,'.workspace-document'),null);assert.equal(qa(e,'.chat-confirmation-bubble').length,0,'不再有“查看办理清单”按钮');
    steps[0].click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','没有材料时先去准备');await route(e,'task',{task:id,work:'guidance'});
    assert(e.S.saveVersion(id,[{id:'a',title:'项目申报书',body:'正文',sourceIds:[],sourceQuotes:[]}],'x'));e.w.PolicyUI.refresh();qa(e,'.adviser-card .guidance-step')[0].click();await tick();noErrors(e);assert(q(e,'.workspace-document [data-action=mat-section-download]'),'有材料时开抽屉，按份下载');assert.equal(q(e,'.workspace-document [data-action=mat-download]'),null,'抽屉顶部没有整份下载');assert.equal(q(e,'.workspace-document [data-mat-upload]'),null,'抽屉顶部没有上传修改稿');assert.equal(q(e,'.workspace-document .mat-version-summary'),null);assert.equal(q(e,'.workspace-document .mat-subtitle'),null);assert(q(e,'.workspace-document .version-review .score-orb'),'按这版材料重新评估');assert(q(e,'.workspace-document .version-review').textContent.includes('仅供参考'));assert(q(e,'.workspace-document').textContent.includes('项目申报书'),'全部内容');q(e,'.workspace-document-close').click();await tick();assert.equal(q(e,'.workspace-document'),null);
    qa(e,'.adviser-card .guidance-step')[1].click();await tick();noErrors(e);const drawer=q(e,'.workspace-document');assert(drawer.textContent.includes('国家科技管理信息系统'));assert.equal(drawer.querySelector('.guidance-detail a').getAttribute('href'),'http://service.most.gov.cn');assert(drawer.textContent.includes('本人'));assert(!drawer.textContent.includes('下载申报材料'),'第二步不重复下载');
    await route(e,'policy',{task:id,policy:'sh-smart-grid-2026',work:'guidance'});noErrors(e);const detail=q(e,'.workspace-document');assert(detail.querySelector('.match-policy-facts'),'政策详情用结构化卡');assert(!detail.textContent.includes('选用这个项目'));assert(!detail.textContent.includes('通用模板'));
  });
  await check('每一步都能上传附件，已选政策用角标，整张卡点开解读',async()=>{
    const e=boot();fill(e,'附件企业');await submit(e);const id=activeTask(e).id;
    for(const work of ['match','assembly','guidance']){await route(e,'task',{task:id,work});assert(q(e,'#adviser-chat-form #intake-files'),work);assert.equal(q(e,'#adviser-message').getAttribute('rows'),'1');}
    await route(e,'task',{task:id,work:'diagnosis'});const input=q(e,'#intake-files');Object.defineProperty(input,'files',{value:[{name:'资料.pdf',size:3}]});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);assert.equal(e.S.getTask(id).intake.files[0].name,'资料.pdf');
    await route(e,'task',{task:id,work:'match'});await finish(e);
    assert.equal(q(e,'.adviser-card .match-policy .text-button:not(.match-policy-view)'),null,'卡片上只有查看入口');
    q(e,'.adviser-card .match-policy-open').click();await tick();assert(q(e,'.policy-review'));
    q(e,'[data-action=match-drawer-close]').click();await tick();
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);await route(e,'task',{task:id,work:'match'});
    const chosen=q(e,'.match-policy.is-chosen');assert(chosen.querySelector('.match-policy-check'));assert.equal(chosen.querySelector('[data-action=match-apply]'),null);assert(chosen.querySelector('.match-policy-view').textContent.includes('查看'));
  });
  await check('每份材料可上传或智能生成：生成后算文件，可下载改完再上传；完成后有 AI 建议',async()=>{
    const e=boot();fill(e,'智能生成企业');await submit(e);const id=activeTask(e).id;await finish(e);
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(q(e,'[data-action=mark-ready]'),null,'用示例去掉');assert(!q(e,'.adviser-card').textContent.includes('用示例'));
    const row=()=>qa(e,'.chat-gap-row').find(node=>node.textContent.includes('项目申报书'));
    assert(row().querySelector('[data-source-upload]'));const picker=row().querySelector('[data-source-generate]');assert(picker,'智能生成');assert.equal(picker.multiple,true,'可批量');assert.equal(row().querySelector('.chat-gap-advice'),null,'没文件时没有建议');assert(row().querySelector('.chat-gap-check svg'));
    const pick=async(input,files)=>{Object.defineProperty(input,'files',{value:files,configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<20;i++)await tick();noErrors(e);};
    const source=picker.dataset.source;await pick(picker,[]);assert.equal(e.S.getTask(id).sources.find(item=>item.id===source).provided,false,'关掉选择窗口什么都不变');
    await pick(row().querySelector('[data-source-generate]'),[{name:'坏文件.txt',text:async()=>{throw new Error('x');}}]);assert.equal(e.S.getTask(id).sources.find(item=>item.id===source).provided,false,'读不到不生成');assert(q(e,'#toast').textContent.includes('读不到文字'));
    await pick(row().querySelector('[data-source-generate]'),[{name:'企业介绍.txt',text:async()=>'本项目目标是提升电网调度效率。\n研发投入120万元，技术路线采用分层架构。'},{name:'坏文件.txt',text:async()=>{throw new Error('x');}}]);
    const saved=e.S.getTask(id).sources.find(item=>item.id===source);assert.equal(saved.provided,true,'生成后算文件');assert.equal(saved.type,'generated');assert(saved.text.includes('依据文件：企业介绍.txt'));assert(saved.text.includes('一、目标'));assert(saved.text.includes('提升电网调度效率'));assert(saved.text.includes('【待补充：'),'没提取到的如实列出');assert(q(e,'#toast').textContent.includes('1 个文件读不到文字'));
    assert.equal(row().dataset.status,'ready');assert(row().querySelector('.chat-gap-state').textContent.includes('已生成'));assert(q(e,'.chat-prep-count').textContent.includes('1/'),'计入进度');
    const advice=row().querySelector('.chat-gap-advice');assert(advice.textContent.includes('AI 建议'));assert(advice.textContent.includes('还没写到'),'待补充的词算没写到');assert.equal(row().querySelector('.chat-gap-actions [data-action=material-review]'),null,'看解析并入查看');
    let saveAs='';e.w.URL.createObjectURL=()=>'blob:x';e.w.URL.revokeObjectURL=()=>{};const realClick=e.w.HTMLAnchorElement.prototype.click;e.w.HTMLAnchorElement.prototype.click=function(){saveAs=this.download;};row().querySelector('[data-action=mat-material-download]').click();await tick();noErrors(e);e.w.HTMLAnchorElement.prototype.click=realClick;assert.equal(saveAs,'项目申报书.doc');
    advice.querySelector('[data-action=material-review]').click();await tick();noErrors(e);assert(q(e,'#match-drawer .review-block.is-lack'),'查看打开解析抽屉');assert.equal(q(e,'.review-file-link').textContent,'项目申报书.doc');assert(q(e,'.review-ai').textContent.includes('【待补充：'),'生成稿的待补充进建议');saveAs='';e.w.HTMLAnchorElement.prototype.click=function(){saveAs=this.download;};q(e,'.review-file-link').click();await tick();assert.equal(saveAs,'项目申报书.doc','点链接下载');q(e,'.review-ai-download').click();await tick();assert.equal(saveAs,'项目申报书-AI建议.doc','下载建议');e.w.HTMLAnchorElement.prototype.click=realClick;noErrors(e);
    await pick(q(e,'.review-file [data-source-upload]'),[{name:'第二稿.txt',text:async()=>'第二稿正文。'}]);assert.equal(q(e,'.review-file-link').textContent,'第二稿.txt','抽屉里重新上传后内容跟着换');
    e.w.confirm=()=>false;q(e,'[data-action=material-delete]').click();await tick();assert.equal(e.S.getTask(id).sources.find(item=>item.id===source).provided,true,'取消删除不动');e.w.confirm=()=>true;q(e,'[data-action=material-delete]').click();await tick();noErrors(e);assert.equal(q(e,'#match-drawer'),null,'删除后关抽屉');assert.equal(e.S.getTask(id).sources.find(item=>item.id===source).provided,false,'删除后回到未上传');assert.equal(row().dataset.status,'missing');assert(row().querySelector('[data-source-generate]'),'删除后可以重新生成');
    await pick(row().querySelector('[data-source-generate]'),[{name:'企业介绍.txt',text:async()=>'项目目标是提升电网调度效率，投入 200 万元。'}]);row().querySelector('[data-action=material-review]').click();await tick();q(e,'[data-action=match-drawer-close]').click();await tick();
    await pick(row().querySelector('[data-source-upload]'),[{name:'改好的.txt',text:async()=>'目标 指标 创新思路 技术路线 研究基础，线下改好的正文，投入120万元，这段内容足够长足够长足够长足够长足够长足够长足够长足够长足够长足够长足够长足够长足够长足够长。'}]);
    assert.equal(e.S.getTask(id).sources.find(item=>item.id===source).type,'document','传回来后是普通上传');assert(row().querySelector('.chat-gap-state').textContent.includes('已上传'));assert.equal(row().querySelector('[data-action=mat-material-download]'),null);assert(!row().querySelector('.chat-gap-advice').textContent.includes('还没写到'),'改好后重新分析');
  });
  await check('版本抽屉按份操作：只换这一份存成新版本；必填齐了就能确认，内容问题只提示；选填材料不影响进度',async()=>{
    const e=boot();await route(e,'dashboard',{work:'assembly'});await finishStart(e,'按份操作企业');const id=activeTask(e).id;
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    const pick=async(input,file)=>{Object.defineProperty(input,'files',{value:[file],configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<30;i++)await tick();noErrors(e);};
    const rowOf=label=>qa(e,'.chat-gap-row').find(node=>node.textContent.includes(label));
    await pick(rowOf('项目申报书').querySelector('[data-source-upload]'),{name:'申报书.txt',text:async()=>'申报书正文，投入 200 万元。'});
    await pick(rowOf('联合申报协议').querySelector('[data-source-generate]'),{name:'申报材料-V1.txt',text:async()=>'联合申报协议已经签署完成\n【待补】请补充申报说明所需资料。\n【待补充：相关内容】\n依据文件：旧稿.txt'});
    const agreement=e.S.getTask(id).sources.find(item=>item.name==='联合申报协议');assert(agreement.text.includes('已经签署完成'));assert(!agreement.text.includes('【待补】'),'不带入旧稿的待补标记');assert(!agreement.text.includes('旧稿.txt'),'不带入旧稿的依据行');
    await pick(rowOf('诚信承诺书').querySelector('[data-source-upload]'),{name:'承诺书.txt',text:async()=>'诚信承诺书内容，签署日期 2026 年。'});
    await pick(rowOf('推荐函').querySelector('[data-source-generate]'),{name:'无关.txt',text:async()=>'完全无关的文字'});assert(e.S.getTask(id).sources.find(item=>item.name==='推荐函').text.includes('【待补充：相关内容】'));
    assert(rowOf('佐证材料').querySelector('.chat-gap-state').textContent.includes('选填'),'有一条选填材料');assert.equal(q(e,'.chat-prep-count').textContent,'已上传 4/4 项','选填不算进度');
    q(e,'[data-action=mark-checked]').click();await tick();noErrors(e);
    const saves=[];e.w.URL.createObjectURL=()=>'blob:x';e.w.URL.revokeObjectURL=()=>{};const realClick=e.w.HTMLAnchorElement.prototype.click;e.w.HTMLAnchorElement.prototype.click=function(){saves.push(this.download);};
    const versions=()=>e.S.getState().versions.filter(item=>item.taskId===id);assert.equal(versions().length,0,'查看前不生成');assert.equal(q(e,'[data-action=mat-produce]'),null,'没有开始整理');
    assert.equal(qa(e,'.chat-confirmation-blockers li').length,0,'内容问题不拦截');assert.equal(q(e,'.chat-confirmation-actions [data-action=mat-produce]'),null,'没有重新生成的死循环');const open=q(e,'.chat-card-open');assert(open.classList.contains('button-primary'),'查看是主按钮');assert.equal(q(e,'.chat-confirmation-row h3').textContent,'信息全部准备完成，请查看');assert.equal(q(e,'.chat-confirmation-facts'),null,'只说这一句');assert.equal(q(e,'.chat-confirmation-summary'),null);assert.deepEqual(qa(e,'.chat-confirmation-actions button').map(node=>node.textContent.trim()),['查看']);
    open.click();await tick();noErrors(e);assert.equal(versions().length,1,'点查看才生成');assert.equal(saves.length,0,'查看不下载');assert.equal(e.S.getWorkConfirmation(id,'assembly').ready,true,'必填齐了就能确认');assert.equal(q(e,'.workspace-document [data-action=mat-confirm]').textContent.trim(),'确定');const doc=()=>q(e,'.workspace-document');assert.equal(qa(e,'.workspace-document .mat-readonly-section').length,5);assert(q(e,'.workspace-document [data-action=mat-confirm]:not([aria-disabled=true])'),'抽屉里可以确认');assert.equal(doc().querySelector('[data-action=mat-download]'),null);assert.equal(doc().querySelector('.mat-version-summary'),null);
    const sectionOf=title=>qa(e,'.workspace-document .mat-readonly-section').find(node=>node.querySelector('h2').textContent.includes(title));for(const section of qa(e,'.workspace-document .mat-readonly-section')){assert(section.querySelector('.mat-section-head [data-action=mat-section-download]'),'每份有下载');assert(section.querySelector('[data-section-upload]'),'每份有上传入口');}assert(sectionOf('诚信承诺书').querySelector('[data-action=material-delete]'),'已传的可以删除');assert.equal(sectionOf('佐证材料').querySelector('[data-action=material-delete]'),null,'没传的选填不能删');assert(sectionOf('佐证材料').querySelector('.mat-section-actions').textContent.includes('上传'));assert(sectionOf('佐证材料').querySelector('.mat-body-text').textContent.includes('选填'));
    assert(sectionOf('推荐函').querySelector('.mat-section-flag'),'标出待补的那份');assert.equal(sectionOf('诚信承诺书').querySelector('.mat-section-flag'),null);
    saves.length=0;sectionOf('诚信承诺书').querySelector('[data-action=mat-section-download]').click();await tick();assert.deepEqual(saves,['诚信承诺书.doc'],'只下载这一份');
    const firstId=versions()[0].id,bodies=()=>versions().at(-1).sections.map(section=>section.body);const before=bodies();
    await pick(sectionOf('推荐函').querySelector('[data-section-upload]'),{name:'推荐函正式版.txt',text:async()=>'推荐函正式内容，盖章日期 2026 年 12 月。'});
    assert.equal(versions().length,2,'存成新版本');const after=bodies();assert.equal(after[3],'推荐函正式内容，盖章日期 2026 年 12 月。');assert.deepEqual([...after.slice(0,3),after[4]],[...before.slice(0,3),before[4]],'其余材料不动');assert.equal(e.S.getState().versions.find(item=>item.id===firstId).sections[3].body,before[3],'旧版本不变');assert(e.w.location.hash.includes(versions().at(-1).id),'打开新版本');assert.equal(e.S.getTask(id).sources.find(item=>item.name==='推荐函').fileName,'推荐函正式版.txt','材料跟着更新');assert.equal(q(e,'.workspace-document .mat-section-flag'),null,'补好后不再标');assert.equal(e.S.getVersionBlockers(versions().at(-1).id).length,0,'可以确认');assert(q(e,'.workspace-document [data-action=mat-confirm]:not([aria-disabled=true])'));
    await route(e,'version',{id:firstId,task:id,work:'assembly'});assert.equal(q(e,'.workspace-document [data-section-upload]'),null,'旧版本只能看和下载');assert(q(e,'.workspace-document [data-action=mat-section-download]'));
    await route(e,'task',{task:id,work:'assembly'});await pick(rowOf('佐证材料').querySelector('[data-source-upload]'),{name:'专利证书.txt',text:async()=>'专利证书内容，授权日期 2025 年。'});assert.equal(q(e,'.chat-confirmation-row h3').textContent,'信息全部准备完成，请查看','材料有更新也不报错');assert.equal(qa(e,'.chat-confirmation-blockers li').length,0);assert.equal(q(e,'[data-action=mat-produce]'),null,'没有重新生成');const count=versions().length;q(e,'.chat-card-open').click();await tick();noErrors(e);assert.equal(versions().length,count+1,'查看时自动生成新版本');assert(versions().at(-1).sections[4].body.includes('专利证书内容'),'选填材料进入新版本');assert.equal(e.S.getVersionBlockers(versions().at(-1).id).length,0);
    await route(e,'version',{id:versions().at(-1).id,task:id,work:'assembly'});e.w.confirm=()=>true;sectionOf('诚信承诺书').querySelector('[data-action=material-delete]').click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly');assert.equal(q(e,'.workspace-document'),null,'删除后回到对话');assert.equal(rowOf('诚信承诺书').dataset.status,'missing');assert(rowOf('诚信承诺书').querySelector('[data-source-generate]'),'删除后可以重新传');
    e.w.HTMLAnchorElement.prototype.click=realClick;
  });
  await check('材料正文超过红框高度才折叠，可展开和收起',async()=>{
    const e=boot();await route(e,'dashboard',{work:'assembly'});await finishStart(e,'折叠企业');const id=activeTask(e).id;e.w.PolicyMaterials.importDraft(id,'长正文');await tick();const version=e.S.getState().versions.filter(item=>item.taskId===id).at(-1);
    await route(e,'version',{id:version.id,task:id,work:'guidance'});noErrors(e);assert.equal(q(e,'.mat-body-toggle').hidden,true,'短材料不折叠');assert(!q(e,'.mat-body-clamp').classList.contains('is-long'));
    Object.defineProperty(e.w.HTMLElement.prototype,'scrollHeight',{get(){return this.classList.contains('mat-body-text')?1000:0},configurable:true});e.w.PolicyMaterials.syncBodyClamps();
    const toggle=()=>q(e,'.mat-body-toggle');assert.equal(toggle().hidden,false,'超长才有按钮');assert(q(e,'.mat-body-clamp').classList.contains('is-long'));assert.equal(toggle().textContent,'展开全部');toggle().click();await tick();noErrors(e);assert(q(e,'.mat-body-clamp').classList.contains('is-open'));assert.equal(toggle().textContent,'收起');assert.equal(toggle().getAttribute('aria-expanded'),'true');
    e.w.PolicyUI.refresh();await tick();assert(q(e,'.mat-body-clamp').classList.contains('is-open'),'刷新后保留展开');toggle().click();await tick();assert(!q(e,'.mat-body-clamp').classList.contains('is-open'));assert.equal(toggle().textContent,'展开全部');
  });
  await check('下载 Word 改好后上传回来，存成新版本；读不了的格式明确提示',async()=>{
    const e=boot();await route(e,'dashboard',{work:'assembly'});await finishStart(e,'上传企业');const id=activeTask(e).id;e.w.PolicyMaterials.importDraft(id,'原稿');await tick();noErrors(e);
    const first=e.S.getState().versions.filter(item=>item.taskId===id).at(-1);await route(e,'version',{id:first.id,task:id,work:'assembly'});
    assert(q(e,'.workspace-document [data-action=mat-section-download]'));const upload=()=>q(e,'.workspace-document [data-section-upload]');assert(upload());
    const send=async(file)=>{const input=upload();Object.defineProperty(input,'files',{value:[file],configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<40;i++){await tick();if(e.S.getState().versions.filter(item=>item.taskId===id).length>1)break;}noErrors(e);};
    await send({name:'旧版.doc',text:async()=>'\u0000binary'});assert.equal(e.S.getState().versions.filter(item=>item.taskId===id).length,1,'读不了不生成版本');assert(q(e,'#toast').textContent.includes('.docx'));
    await send({name:'改好的.doc',text:async()=>'<html><body><h1>已有稿子</h1><p>线下改好的正文</p></body></html>'});
    const next=e.S.getState().versions.filter(item=>item.taskId===id).at(-1);assert.equal(next.number,2);assert.equal(next.sections[0].id,'imported','沿用原章节');assert.equal(next.sections[0].body,'线下改好的正文','去掉 Word 第一行的材料名');assert(next.note.includes('改好的.doc'));
    assert.equal(first.sections[0].body,'原稿','旧版本不变');assert(e.w.location.hash.includes(next.id),'打开新版本');
  });
  await check('材料库按企业分tab，tab里按政策分组，没有创建和比较入口',async()=>{
    const e=boot();
    const add=(name,policyId)=>{const task=e.S.createTask({title:`${name}项目`,policyId,company:{name,region:'',industry:''}});e.S.saveVersion(task.id,[{id:'a',title:'第一章',body:'正文',sourceIds:[],sourceQuotes:[]},{id:'b',title:'第二章',body:'正文',sourceIds:[],sourceQuotes:[]}],'首版');return task;};
    add('甲企业','sh-smart-grid-2026');add('甲企业','bj-application-scenarios-2026');add('乙企业','sh-smart-grid-2026');
    await route(e,'library');const page=q(e,'#page-content');
    assert.equal(q(e,'[data-action=mat-new]'),null);assert.equal(q(e,'#version-compare-form'),null);assert(!page.textContent.includes('比较'));
    const tabs=qa(e,'.mat-company-tab').map(node=>node.textContent);assert(tabs.includes('甲企业')&&tabs.includes('乙企业'));assert.equal(new Set(tabs).size,tabs.length,'同一企业只有一个tab');assert.equal(qa(e,'.mat-company-tab[aria-current]').length,1);
    q(e,'.mat-company-tab[data-company="甲企业"]').click();await tick();noErrors(e);
    assert.equal(q(e,'.mat-company-tab[aria-current]').textContent,'甲企业');assert.equal(qa(e,'.mat-library-group').length,2,'两项政策两组');
    assert(page.textContent.includes('智能电网'));assert(page.textContent.includes('重点应用场景'));assert(page.textContent.includes('第一章、第二章'),'列出具体内容');
    q(e,'.mat-company-tab[data-company="乙企业"]').click();await tick();noErrors(e);assert.equal(qa(e,'.mat-library-group').length,1);assert(!page.textContent.includes('重点应用场景'));
    assert(q(e,'.mat-library-group [data-action=mat-download][data-version-id]'),'每行能下载');assert(q(e,'.mat-version-row .mat-version-time'),'时间单独一列');assert.equal(q(e,'.mat-subtitle'),null);assert.equal(q(e,'.mat-library-group [data-action=mat-assembly]'),null);assert.equal(q(e,'.mat-library-group [data-action=mat-version]'),null);
    q(e,'.mat-library-group [data-action=mat-chat]').click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'assembly','跳转到这个项目的会话');assert.equal(activeTask(e).company.name,'乙企业');assert.equal(q(e,'.workspace-document'),null);
  });
  await check('深圳语料券有官方模板和完整清单，下线政策的旧项目不丢',async()=>{
    const e=boot();fill(e,'语料企业');await submit(e);choose(e,'region','广东省');choose(e,'industry','软件信息');await finish(e);
    q(e,'[data-action=match-drawer][data-policy=sz-ai-corpus-voucher-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(qa(e,'.chat-gap-row').length,12);assert(q(e,'.chat-gap-list').textContent.includes('数据合规报告'));
    assert.deepEqual(qa(e,'.chat-gap-templates a').map(node=>node.textContent),['《2026年深圳市人工智能语料券专项资金》','申报指南','申请书参考模板及配套材料','在线预审要点']);
    const state=JSON.parse(JSON.stringify(e.S.getState()));state.tasks[0].policyId='sz-incubator-extension-2026';
    const f=boot({[e.S.storageKey]:JSON.stringify(state)});assert.equal(f.S.getTask(state.tasks[0].id).policyId,'no-policy');
  });
  await check('每条政策都有预估通过率，补资料后变高，差距诊断不放百分比',async()=>{
    const e=boot();fill(e,'打分企业');await submit(e);const id=activeTask(e).id;await finish(e);
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);
    const score=()=>Number(q(e,'.interpret-score-result>strong').textContent.replace('%',''));const before=score();assert(before>0&&before<=90,String(before));assert(q(e,'.interpret-score-result').textContent.includes('估算'));
    q(e,'#adviser-message').value='通过率多少？';q(e,'#adviser-chat-form').dispatchEvent(new e.w.Event('submit',{bubbles:true,cancelable:true}));await tick();noErrors(e);assert(e.S.getTask(id).messages.at(-1).text.includes(`${before}%`));
    q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    while(await uploadNext(e));
    await route(e,'task',{task:id,work:'match'});noErrors(e);q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);assert(score()>before,'补资料后分数变高');assert(score()<=90,'不到满分');assert(!q(e,'.policy-review [data-dimension=materials]').textContent.includes('0 项已上传'),'补过的计入已上传');
    await route(e,'task',{task:id,work:'diagnosis'});assert.equal(q(e,'.score-orb'),null,'申报辅助不放百分比');
    const closed=e.w.PolicyPublicPolicies.find(item=>item.id==='gd-ai-2027');assert(e.w.PolicyMatch.scoreText(e.S.getTask(id),closed).includes('预估通过率'),'已截止的也有');
  });
  await check('上传图片才打码展示；首页没有轮播，建项目后才有标签',async()=>{
    const e=boot();await route(e,'dashboard');assert.equal(q(e,'.home-win'),null);assert.equal(q(e,'.home-wins'),null);assert.equal(q(e,'.work-status-card'),null);
    fill(e,'标签企业');await submit(e);await act(e,'home-intake-finish');assert.equal(qa(e,'.work-status-card').length,3);assert.deepEqual(qa(e,'.work-status-card small').map(node=>node.textContent),['找政策、看缺口','备材料、看缺什么、润色','提交和办理']);
    assert.equal(e.w.PolicyMatch.uploadsMarkup(activeTask(e),'match'),'','没有图片时不显示');
  });
  await check('必填和核对项都齐了才提示查看，抽屉里点确定进入办理指引；AI 建议卡片整张可点',async()=>{
    const e=boot();fill(e,'产出企业');await submit(e);const id=activeTask(e).id;q(e,'[data-action=intake-start]').click();await tick();await waitFor(()=>q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]'),'匹配结果');
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    assert.equal(q(e,'[data-action=mat-produce]'),null);assert.equal(q(e,'.chat-confirmation-row'),null,'不再有单独的生成卡');
    while(await uploadNext(e));
    assert(!q(e,'.chat-prep-status').textContent.includes('待补充材料'));assert(q(e,'.chat-prep-status').textContent.includes('待核实'));
    assert.equal(q(e,'.chat-prep-go'),null,'没有开始整理');assert.equal(q(e,'.chat-card-open'),null,'还有待核实时不提示');
    const css=readFileSync(new URL('match.css',import.meta.url),'utf8');assert(css.includes(".chat-gap-advice .text-button::after{content:'';position:absolute;inset:0"),'查看按钮铺满 AI 建议卡片');assert(q(e,'.chat-gap-advice > [data-action=material-review]'));
    q(e,'[data-action=mark-checked]').click();await tick();noErrors(e);assert.equal(q(e,'.chat-confirmation-row h3').textContent,'信息全部准备完成，请查看');const open=q(e,'.chat-card-open.button-primary');assert.equal(open.textContent.trim(),'查看');assert(open.closest('.chat-confirmation-bubble').classList.contains('is-clickable'),'整张卡片可点');open.click();await tick();noErrors(e);assert.equal(e.S.getState().versions.filter(item=>item.taskId===id).length,1,'生成版本');assert(q(e,'.workspace-document'),'打开抽屉');const sure=q(e,'.workspace-document [data-action=mat-confirm]');assert.equal(sure.textContent.trim(),'确定');sure.click();await tick();noErrors(e);assert.equal(q(e,'.adviser-card').dataset.chatWork,'guidance','进入办理指引');assert.equal(e.S.getTask(id).steps.review,true);
  });
  await check('单条解读有数量对比，差的写进缺少什么，够的写进企业有什么，画像显示企业数量',async()=>{
    const e=boot();fill(e,'数量对比企业');await submit(e);const id=activeTask(e).id;await finish(e);
    const task=e.S.getTask(id);const policy=e.w.PolicyPublicPolicies.find(item=>item.id==='sh-smart-grid-2026');const metrics=e.w.PolicyMatch.policyMetrics(task,policy);assert.equal(metrics[0].label,'专利');assert.equal(metrics[0].need,3);
    q(e,'.adviser-card [data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();await tick();noErrors(e);
    const line=`政策需要 3 个专利，您目前有 ${metrics[0].have} 个`;assert(q(e,'.policy-review [data-dimension=patents]').textContent.includes(`${metrics[0].have} 个`));
    if(!metrics[0].met)assert(q(e,'.interpret-services h3').textContent.includes(`还差 ${3-metrics[0].have} 项专利`));
    assert(q(e,'.workspace-portrait').textContent.includes('专利数量'));
    const again=e.w.PolicyMatch.policyMetrics(e.S.getTask(id),policy);assert.equal(again[0].have,metrics[0].have,'同一企业每次一样');
  });
  await check('上传资料回显时打码，存的原文不变',async()=>{
    const e=boot();const masked=e.w.PolicyMatch.maskedHtml('法定代表人：张三丰，身份证110101199001011234，手机13812345678，账号6222021234567890123');
    for(const secret of ['三丰','199001011','1234567','2021234567890'])assert(!masked.includes(secret),secret);assert(masked.includes('class="masked"'));assert(masked.includes('138'));
    assert.equal(e.w.PolicyMatch.maskedHtml('研发费用 128 万元，<b>'),'研发费用 128 万元，&lt;b&gt;','不误伤普通数字，也转义');
    fill(e,'打码企业');await submit(e);const id=activeTask(e).id;q(e,'[data-action=intake-start]').click();await tick();await waitFor(()=>q(e,'[data-action=match-drawer]'),'匹配结果');
    q(e,'[data-action=match-drawer][data-policy=sh-smart-grid-2026]').click();q(e,'[data-action=interpret-apply]').click();await tick();noErrors(e);
    const input=q(e,'.chat-gap-row[data-status=missing] [data-source-upload]');Object.defineProperty(input,'files',{value:[{name:'申报书.txt',size:9,text:async()=>'负责人：李四，电话13812345678。'}],configurable:true});input.dispatchEvent(new e.w.Event('change',{bubbles:true}));for(let i=0;i<20;i++)await tick();noErrors(e);
    assert(e.S.getTask(id).sources.some(source=>source.text.includes('13812345678')),'存的是原文');q(e,'[data-action=material-review]').click();await tick();noErrors(e);const drawer=q(e,'#match-drawer');assert(!drawer.textContent.includes('13812345678'));assert(!drawer.textContent.includes('李四'));assert(drawer.querySelector('.masked'));
  });
  await check('公开政策不进入批量页和项目内演示检索的枚举',async()=>{
    const e=boot(),all=e.w.PolicyData.policies;assert.equal(all.filter(policy=>!policy.public).length,3);assert.equal(all.filter(policy=>policy.public&&!policy.noPolicy).length,8);assert(all.filter(policy=>policy.public).every(policy=>policy.template===true&&policy.genericTemplate===true));
  });
  await check('离开首页再返回保留待输入草稿，未提交名称仅保存在页面内存',async()=>{
    const e=boot(),draft='尚未提交的企业名草稿-QX20261102';
    fill(e,draft);assert(storageValues(e).every(value=>!String(value).includes(draft)));
    await route(e,'services');await route(e,'home-classic');assert.equal(q(e,'#start-company-name').value,draft);
    assert(storageValues(e).every(value=>!String(value).includes(draft)),'未提交的企业名称不得写入本机持久化状态');
    const fresh=boot();assert(!q(fresh,'#start-company-name').value.includes(draft),'新页面会话不应恢复页面内存草稿');
  });
  await check('超过八个项目时侧栏仍保留全部项目入口及最早项目',async()=>{
    const e=boot(),originalIds=e.S.getState().tasks.map(task=>task.id);
    while(e.S.getState().tasks.length<10){
      const index=e.S.getState().tasks.length;
      assert(e.S.createTask({company:{name:`侧栏完整性测试企业${index}`}}));
    }
    await route(e,'home-classic');
    const expectedIds=Array.from(e.S.getState().tasks,task=>task.id);
    const entries=qa(e,'#recent-projects .recent-project[data-route="task"]');
    assert.equal(entries.length,expectedIds.length);
    assert.equal(new Set(entries.map(entry=>entry.dataset.task)).size,expectedIds.length,'每个项目应有唯一入口');
    assert.deepEqual(entries.map(entry=>entry.dataset.task).sort(),expectedIds.slice().sort());
    for(const id of originalIds)assert(entries.some(entry=>entry.dataset.task===id),'最早项目入口也应保留');
    for(const id of expectedIds){
      const entry=q(e,`#recent-projects .recent-project[data-task="${id}"]`);assert(entry);entry.click();await tick();noErrors(e);
      assert.equal(e.S.getState().activeTaskId,id);
      assert.equal(q(e,'.project-workspace').dataset.task,id,'侧栏入口应打开对应项目');
    }
  });
  console.log(JSON.stringify({passed:passed.length,mode:'isolated-JSDOM-storage',checks:passed,visualInspection:false,deployed:false},null,2));
}finally{windows.forEach(w=>w.close());}
