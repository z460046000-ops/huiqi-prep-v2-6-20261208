// 批量模块的DOM与状态保留验证；不启动浏览器、不检查视觉、不访问外部服务。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.POLICY_JSDOM_PATH || '/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base=new URL('./',import.meta.url);
const html=readFileSync(new URL('index.html',base),'utf8');
const scriptDocument=new JSDOM(html);
const scripts=[...scriptDocument.window.document.querySelectorAll('script[src]')].map(el=>{
  const file=el.getAttribute('src').split(/[?#]/)[0];
  return {file,text:readFileSync(new URL(file,base),'utf8')};
});
scriptDocument.window.close();
const windows=[],passed=[];
const tick=()=>new Promise(resolve=>setTimeout(resolve,32));
function boot(saved={},hash='#dashboard'){
  const dom=new JSDOM(html,{url:`https://batch.test/policy/index.html${hash}`,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,errors=[];
  w.scrollTo=()=>{};w.confirm=()=>true;
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.console.error=(...args)=>errors.push(args.map(String).join(' '));
  w.addEventListener('error',event=>errors.push(String(event.error || event.message)));
  for(const [key,value] of Object.entries(saved))w.localStorage.setItem(key,value);
  for(const script of scripts)w.eval(`${script.text}\n//# sourceURL=${script.file}`);
  windows.push(w);
  assert.equal(errors.length,0,errors.join('\n'));
  assert(w.PolicyBatch,'应加载独立批量模块');
  return {w,d:w.document,S:w.PolicyStore,B:w.PolicyBatch,errors};
}
const q=(e,s)=>e.d.querySelector(s),qa=(e,s)=>[...e.d.querySelectorAll(s)];
const rows=e=>qa(e,'tr[data-opportunity]');
const eligibleRows=e=>rows(e).filter(row=>{const input=row.querySelector('input[data-batch-select]');return input && !input.disabled;});
const selectedBoxes=e=>qa(e,'input[data-batch-select]:checked');
const hidden=node=>!node || node.hidden || Boolean(node.closest('[hidden]'));
function storageSnapshot(e){return Object.fromEntries(Array.from({length:e.w.localStorage.length},(_,i)=>{const key=e.w.localStorage.key(i);return[key,e.w.localStorage.getItem(key)];}));}
function assertNoErrors(e){assert.equal(e.errors.length,0,e.errors.join('\n'));assert(!q(e,'#page-content')?.textContent.includes('当前页面未能打开'));}
async function click(e,selector){const node=typeof selector==='string'?q(e,selector):selector;assert(node,`入口不存在：${selector}`);node.click();await tick();assertNoErrors(e);}
async function change(e,selector,value){const node=typeof selector==='string'?q(e,selector):selector;assert(node,`输入不存在：${selector}`);node.value=value;node.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();assertNoErrors(e);}
async function route(e,name,params={}){e.w.PolicyUI.navigate(name,params);await tick();assertNoErrors(e);}
async function setRole(e,role){await change(e,'#user-type',role);assert.equal(e.B.getRole(),role);assert.equal(q(e,'#user-type').value,role);}
async function openBatch(e){await setRole(e,'researcher');await click(e,'a[data-nav="batch"]');assert.equal(e.w.location.hash.split('?')[0],'#batch');assert(rows(e).length>0);}
async function mode(e,value){await click(e,`[data-action="batch-mode"][data-mode="${value}"]`);assert(q(e,value==='policy'?'#batch-policy':'#batch-company'));}
function mark(e,box){assert(box && !box.disabled);box.checked=true;box.dispatchEvent(new e.w.Event('change',{bubbles:true}));}
async function chooseSelectablePolicy(e,minimum=1){
  await mode(e,'policy');
  const values=[...q(e,'#batch-policy').options].filter(option=>option.value && !option.disabled).map(option=>option.value);
  for(const value of values){await change(e,'#batch-policy',value);if(eligibleRows(e).length>=minimum)return value;}
  assert.fail(`政策测试数据应包含至少${minimum}家可选择企业`);
}
async function check(name,fn){await fn();passed.push(name);}
try{
  await check('默认企业视角、研究员入口与切换不修改业务记录',async()=>{
    const e=boot();
    assert.equal(e.B.getRole(),'enterprise');assert.equal(q(e,'#user-type')?.value,'enterprise');
    assert(hidden(q(e,'a[data-nav="batch"]')),'企业视角不显示研究员批量入口');
    const tasks=JSON.stringify(e.S.getState().tasks),versions=JSON.stringify(e.S.getState().versions);
    await setRole(e,'researcher');assert(!hidden(q(e,'a[data-nav="batch"]')));
    await click(e,'a[data-nav="batch"]');assert(rows(e).length>0);
    await setRole(e,'enterprise');assert(hidden(q(e,'a[data-nav="batch"]')));
    assert.equal(JSON.stringify(e.S.getState().tasks),tasks);
    assert.equal(JSON.stringify(e.S.getState().versions),versions);
    assert.notEqual(e.B.storageKey,e.S.storageKey,'批量与原业务状态必须使用不同存储键');
  });
  await check('两个方向可操作，方向或选定对象变化清空旧勾选',async()=>{
    const e=boot();await openBatch(e);const first=await chooseSelectablePolicy(e);
    mark(e,eligibleRows(e)[0].querySelector('input[data-batch-select]'));assert(selectedBoxes(e).length>0);
    const otherPolicy=[...q(e,'#batch-policy').options].find(option=>option.value && option.value!==first && !option.disabled);
    assert(otherPolicy,'应提供多个政策用于切换');await change(e,'#batch-policy',otherPolicy.value);assert.equal(selectedBoxes(e).length,0);
    await chooseSelectablePolicy(e);mark(e,eligibleRows(e)[0].querySelector('input[data-batch-select]'));
    await mode(e,'company');assert.equal(selectedBoxes(e).length,0);
    const companySelect=q(e,'#batch-company');const current=companySelect.value;
    let selectedCompany=current;
    for(const option of [...companySelect.options].filter(option=>option.value && !option.disabled)){
      await change(e,'#batch-company',option.value);if(eligibleRows(e).length){selectedCompany=option.value;break;}
    }
    assert(eligibleRows(e).length,'企业方向应有可核对政策');mark(e,eligibleRows(e)[0].querySelector('input[data-batch-select]'));
    const otherCompany=[...q(e,'#batch-company').options].find(option=>option.value && option.value!==selectedCompany && !option.disabled);
    assert(otherCompany,'应提供多个企业用于切换');await change(e,'#batch-company',otherCompany.value);assert.equal(selectedBoxes(e).length,0);
    await mode(e,'policy');assert.equal(selectedBoxes(e).length,0);
  });
  await check('授权不足或明确不匹配行禁选，全选只勾选可处理机会',async()=>{
    const e=boot();await openBatch(e);
    let unauthorized=false,unmatched=false;
    await mode(e,'policy');
    const values=[...q(e,'#batch-policy').options].filter(option=>option.value && !option.disabled).map(option=>option.value);
    for(const value of values){
      await change(e,'#batch-policy',value);
      for(const row of rows(e)){
        const input=row.querySelector('input[data-batch-select]');assert(input,'每条机会应有明确可选状态');
        const noAuthorization=row.dataset.authorized==='false';
        const noMatch=row.dataset.match==='unmatched';
        if(noAuthorization){unauthorized=true;assert(input.disabled,'未经授权的企业不可批量创建');}
        if(noMatch){unmatched=true;assert(input.disabled,'明确不匹配的机会不可批量创建');}
      }
    }
    assert(unauthorized,'测试数据需覆盖未授权企业');assert(unmatched,'测试数据需覆盖不匹配机会');
    await chooseSelectablePolicy(e,2);const eligible=eligibleRows(e).length;
    await click(e,'#batch-select-all');assert.equal(selectedBoxes(e).length,eligible);
    assert(selectedBoxes(e).every(input=>!input.disabled));
    await click(e,'#batch-select-all');assert.equal(selectedBoxes(e).length,0);
  });
  await check('批量创建为各企业建立独立空项目，历史任务和版本不变',async()=>{
    const e=boot();await openBatch(e);await chooseSelectablePolicy(e,2);
    const originalTasks=JSON.parse(JSON.stringify(e.S.getState().tasks)),originalVersions=JSON.stringify(e.S.getState().versions);
    const chosen=eligibleRows(e).slice(0,2);const keys=chosen.map(row=>row.dataset.opportunity);
    assert.equal(new Set(keys).size,2);for(const row of chosen)mark(e,row.querySelector('input[data-batch-select]'));
    await click(e,'[data-action="batch-create"]');
    const oldIds=new Set(originalTasks.map(task=>task.id));const created=e.S.getState().tasks.filter(task=>!oldIds.has(task.id));
    assert.equal(created.length,2);assert.equal(new Set(created.map(task=>task.company.name)).size,2,'应分别为不同企业建立项目');
    assert.equal(new Set(created.map(task=>task.id)).size,2);
    for(const key of keys){
      const project=created.find(task=>task.request.includes(`申报机会编号：${key}`));assert(project,'机会应关联唯一新项目');
      assert(Object.values(project.steps).every(step=>step===false),'新项目必须从0/5开始');
      assert(project.sources.every(source=>source.provided===false && !source.text.trim()),'不能复制演示企业原始资料');
      assert(project.requirements.every(item=>item.status!=='ready'),'匹配结果不能代替企业资料核对');
      assert.equal(project.messages.length,0);
      const row=rows(e).find(item=>item.dataset.opportunity===key);assert(row);assert.equal(row.dataset.task,project.id);
      const entry=row.querySelector('[data-route="task"]');assert(entry,'已建项目应有继续处理入口');assert.equal(entry.dataset.task,project.id);
    }
    for(const original of originalTasks)assert.equal(JSON.stringify(e.S.getTask(original.id)),JSON.stringify(original));
    assert.equal(JSON.stringify(e.S.getState().versions),originalVersions);
    const total=e.S.getState().tasks.length;
    await click(e,'[data-action="batch-create"]');assert.equal(e.S.getState().tasks.length,total,'重复点击创建不应重复建项目');
    const restored=boot(storageSnapshot(e),'#batch');assert.equal(restored.B.getRole(),'researcher');
    assert.equal(q(restored,'#user-type').value,'researcher');
    for(const key of keys){const row=rows(restored).find(item=>item.dataset.opportunity===key);assert(row,'刷新应保留当前政策与机会');assert(row.dataset.task);assert(restored.S.getTask(row.dataset.task));}
    assert.equal(restored.S.getState().tasks.length,total);
    await click(restored,'[data-action="batch-create"]');assert.equal(restored.S.getState().tasks.length,total);
  });
  await check('企业方向多政策选择刷新后保留，跨方向关联同一机会且不重复建项',async()=>{
    const e=boot();await openBatch(e);await mode(e,'company');
    let companyId='',companyName='';
    const choices=[...q(e,'#batch-company').options].filter(option=>option.value && !option.disabled).map(option=>({id:option.value,name:option.textContent.trim()}));
    for(const choice of choices){
      await change(e,'#batch-company',choice.id);
      if(eligibleRows(e).length>=2){companyId=choice.id;companyName=choice.name;break;}
    }
    assert(companyId,'测试数据应有一家企业对应至少两项可跟进政策');
    const chosen=eligibleRows(e).slice(0,2),keys=chosen.map(row=>row.dataset.opportunity);
    for(const row of chosen)mark(e,row.querySelector('input[data-batch-select]'));
    const priorIds=new Set(e.S.getState().tasks.map(task=>task.id));
    const restored=boot(storageSnapshot(e),'#batch');
    assert.equal(restored.B.getRole(),'researcher');assert.equal(q(restored,'#user-type').value,'researcher');
    assert(q(restored,'#batch-company'),'刷新后应仍位于企业找政策方向');
    assert.equal(q(restored,'#batch-company').value,companyId);
    assert.deepEqual(selectedBoxes(restored).map(input=>input.value).sort(),keys.slice().sort(),'刷新应保留尚未创建的机会勾选');
    await click(restored,'[data-action="batch-create"]');
    const created=restored.S.getState().tasks.filter(task=>!priorIds.has(task.id));
    assert.equal(created.length,2);assert.equal(new Set(created.map(task=>task.id)).size,2);
    assert(created.every(task=>task.company.name===companyName),'同一企业应保留一致企业身份');
    assert.equal(new Set(created.map(task=>task.policyId)).size,2,'每条政策机会应建立独立申报项目');
    for(const task of created){
      assert(restored.w.PolicyData.policies.some(policy=>policy.id===task.policyId));
      assert(Object.values(task.steps).every(step=>step===false),'新项目不应继承初筛完成状态');
      assert(task.sources.every(source=>!source.provided && !source.text.trim()));
      assert.equal(task.messages.length,0);
      const key=keys.find(key=>task.request.includes(`申报机会编号：${key}\n`));assert(key);
      const row=rows(restored).find(row=>row.dataset.opportunity===key);assert(row);assert.equal(row.dataset.task,task.id);
    }
    const total=restored.S.getState().tasks.length;
    await mode(restored,'policy');
    for(const task of created){
      await change(restored,'#batch-policy',task.policyId);
      const key=keys.find(key=>task.request.includes(`申报机会编号：${key}\n`));
      const row=rows(restored).find(row=>row.dataset.opportunity===key);assert(row,'同一机会应出现在另一匹配方向');
      assert.equal(row.dataset.task,task.id);assert(row.querySelector('input[data-batch-select]').disabled,'已关联项目不得再次勾选');
      assert.equal(row.querySelector('[data-route="task"]').dataset.task,task.id);
      await click(restored,'[data-action="batch-create"]');
      assert.equal(restored.S.getState().tasks.length,total,'切换方向不能重复创建已有机会');
    }
  });
  await check('切换用户视角保留未发送对话、事项与资料草稿',async()=>{
    const e=boot(),taskId=e.S.getState().tasks[0].id;
    await route(e,'task',{task:taskId,work:'assembly'});
    let input=q(e,'#adviser-message');assert(input);input.value='角色切换前尚未发送的组稿要求';input.dispatchEvent(new e.w.Event('input',{bubbles:true}));
    await setRole(e,'researcher');await setRole(e,'enterprise');
    await route(e,'task',{task:taskId,work:'assembly'});
    assert.equal(q(e,'#adviser-message').value,'角色切换前尚未发送的组稿要求');
    assert.equal(e.S.getTask(taskId).selectedWorkId,'assembly');
    assert.equal(e.S.getTask(taskId).messages.length,0,'角色切换不能将草稿当作已发送消息');
    const sourceId=e.S.getTask(taskId).sources[0].id;
    const original=e.S.getTask(taskId).sources.find(source=>source.id===sourceId).text;
    await route(e,'source',{task:taskId,id:sourceId,work:'profile'});
    input=q(e,'#source-text');assert(input);input.value='尚未提交的企业资料草稿';input.dispatchEvent(new e.w.Event('input',{bubbles:true}));
    await setRole(e,'researcher');await setRole(e,'enterprise');
    await route(e,'source',{task:taskId,id:sourceId,work:'profile'});
    assert.equal(q(e,'#source-text').value,'尚未提交的企业资料草稿');
    assert.equal(e.S.getTask(taskId).sources.find(source=>source.id===sourceId).text,original,'未保存草稿不能改写资料');
  });
  console.log(JSON.stringify({passed:passed.length,mode:'DOM-and-storage-only',checks:passed,visualInspection:false,deployed:false},null,2));
}finally{windows.forEach(w=>w.close());}
