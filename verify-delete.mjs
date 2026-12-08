// 删除只发生在全新JSDOM的测试存储中，不连接用户浏览器、不访问真实项目。
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.POLICY_JSDOM_PATH || '/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base=new URL('./',import.meta.url),html=readFileSync(new URL('index.html',base),'utf8');
const scriptDom=new JSDOM(html);
const scripts=[...scriptDom.window.document.querySelectorAll('script[src]')].map(node=>{
  const file=node.getAttribute('src').split(/[?#]/)[0];return {file,text:readFileSync(new URL(file,base),'utf8')};
});scriptDom.window.close();
const windows=[],passed=[],tick=()=>new Promise(resolve=>setTimeout(resolve,32));
function boot(saved={},hash='#dashboard'){
  const dom=new JSDOM(html,{url:`https://delete-fixture.test/policy/index.html${hash}`,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,errors=[],prompts=[],confirmState={answer:true};
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
  w.confirm=message=>{prompts.push(String(message));return confirmState.answer;};
  w.console.error=(...args)=>errors.push(args.map(String).join(' '));
  w.addEventListener('error',event=>errors.push(String(event.error || event.message)));
  for(const [key,value] of Object.entries(saved))w.localStorage.setItem(key,value);
  for(const script of scripts)w.eval(`${script.text}\n//# sourceURL=${script.file}`);
  windows.push(w);assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(typeof w.PolicyStore.deleteTask,'function','删除API应已加载');
  return {w,d:w.document,S:w.PolicyStore,errors,prompts,confirmState};
}
const q=(e,selector)=>e.d.querySelector(selector),qa=(e,selector)=>[...e.d.querySelectorAll(selector)];
const records=e=>JSON.stringify({tasks:e.S.getState().tasks,versions:e.S.getState().versions,activeTaskId:e.S.getState().activeTaskId,draft:e.S.getState().draft});
const stored=e=>e.w.localStorage.getItem(e.S.storageKey);
function snapshot(e){return Object.fromEntries(Array.from({length:e.w.localStorage.length},(_,i)=>{const key=e.w.localStorage.key(i);return [key,e.w.localStorage.getItem(key)];}));}
function noErrors(e){assert.equal(e.errors.length,0,e.errors.join('\n'));assert(!q(e,'#page-content')?.textContent.includes('当前页面未能打开'));}
async function click(e,selector){const node=typeof selector==='string'?q(e,selector):selector;assert(node,`入口不存在：${selector}`);node.click();await tick();noErrors(e);}
async function route(e,name,params={}){e.w.PolicyUI.navigate(name,params);await tick();noErrors(e);}
async function change(e,selector,value){const node=q(e,selector);assert(node,selector);node.value=value;node.dispatchEvent(new e.w.Event('change',{bubbles:true}));await tick();noErrors(e);}
function fill(e,selector,value){const input=q(e,selector);assert(input,selector);input.value=value;input.dispatchEvent(new e.w.Event('input',{bubbles:true}));}
const deleteSelector=id=>`button[data-action="delete-project"][data-task="${id}"]`;
function versionTask(e){const version=e.S.getState().versions[0];assert(version,'需要有版本的测试项目');return e.S.getTask(version.taskId);}
function assertScope(e,task,versionCount){
  const prompt=e.prompts.at(-1);assert(prompt?.includes(task.title),'确认应说明项目名称');
  assert(new RegExp(`(?:${versionCount}\\s*(?:个|份|条)?[^。；\\n]{0,14}版本|版本[^。；\\n]{0,14}${versionCount})`).test(prompt),'确认应说明关联版本数量');
  assert(/对话/.test(prompt) && /资料/.test(prompt),'确认应包含对话和资料范围');
}
async function check(name,fn){await fn();passed.push(name);}
try{
  await check('最近对话保留删除入口，取消确认不改变任何记录',async()=>{
    const e=boot(),task=versionTask(e),count=e.S.getState().versions.filter(version=>version.taskId===task.id).length;
    assert(q(e,`#recent-projects ${deleteSelector(task.id)}`));
    const before=records(e),raw=stored(e),hash=e.w.location.hash;e.confirmState.answer=false;
    await click(e,`#recent-projects ${deleteSelector(task.id)}`);assertScope(e,task,count);
    assert.equal(records(e),before);assert.equal(stored(e),raw);assert.equal(e.w.location.hash,hash);
  });
  await check('确认删除仅级联目标项目的版本，其他项目资料和来源快照不变',async()=>{
    const e=boot(),target=versionTask(e);
    const survivors=JSON.parse(JSON.stringify(e.S.getState().tasks.filter(task=>task.id!==target.id)));
    const keep=survivors[0];assert(keep);
    const version=e.S.saveVersion(keep.id,[{id:'company',title:'企业资料',body:'保留项目版本正文',sourceIds:[keep.sources[0].id]}],'不可受其他项目删除影响');assert(version);
    const versionsBefore=JSON.stringify(e.S.getState().versions.filter(item=>item.taskId!==target.id));
    const active=e.S.getState().activeTaskId;
    await click(e,`#recent-projects ${deleteSelector(target.id)}`);
    assert.equal(e.S.getTask(target.id),null);assert.equal(e.S.getState().versions.some(item=>item.taskId===target.id),false);
    for(const task of survivors)assert.equal(JSON.stringify(e.S.getTask(task.id)),JSON.stringify(task));
    assert.equal(JSON.stringify(e.S.getState().versions),versionsBefore);
    assert.equal(e.S.getState().activeTaskId,active,'删除非活动项目不应切换活动项目');
    assert(!q(e,`#recent-projects ${deleteSelector(target.id)}`));
    const saved=JSON.parse(stored(e));assert(!saved.tasks.some(task=>task.id===target.id));assert(!saved.versions.some(item=>item.taskId===target.id));
    assert.equal(saved.schemaVersion,1);
  });
  await check('删除当前项目或当前材料版本所属项目后回工作台',async()=>{
    for(const byVersion of [false,true]){
      const e=boot(),target=versionTask(e),version=e.S.getState().versions.find(item=>item.taskId===target.id);
      await route(e,byVersion?'version':'task',byVersion?{id:version.id}:{task:target.id,work:'assembly'});
      assert.equal(e.S.getState().activeTaskId,target.id);
      await click(e,`#recent-projects ${deleteSelector(target.id)}`);
      assert.equal(e.w.location.hash.split('?')[0],'#dashboard');assert.equal(e.S.getTask(target.id),null);
      const active=e.S.getState().activeTaskId;assert(active && e.S.getTask(active),'仍有项目时活动ID应指向剩余项目');
      assert.equal(q(e,'.project-workspace:not(.is-start)'),null);
    }
  });
  await check('存储失败回滚删除，内存记录和本机持久化快照保持原样',async()=>{
    const e=boot(),target=versionTask(e);e.S.setActiveTask(target.id);
    const before=records(e),raw=stored(e),proto=e.w.Storage.prototype,original=proto.setItem;
    proto.setItem=function(){throw new e.w.DOMException('测试存储空间不足','QuotaExceededError');};
    try{assert.equal(e.S.deleteTask(target.id),false);}finally{proto.setItem=original;}
    assert.equal(records(e),before);assert.equal(stored(e),raw);assert(e.S.getTask(target.id));
    assert(e.S.getState().versions.some(version=>version.taskId===target.id));
    assert(e.S.getState().storageError,'删除失败应提供保存错误信息');
    const restored=boot(snapshot(e));assert(restored.S.getTask(target.id));
  });
  await check('最后一个项目删除后保持空态，刷新不恢复示例且不存在ID不改记录',async()=>{
    const e=boot();e.S.setActiveTask(e.S.getState().tasks[0].id);
    const before=records(e),raw=stored(e);assert.equal(e.S.deleteTask('not-a-real-project'),false);
    assert.equal(records(e),before);assert.equal(stored(e),raw);
    for(const task of [...e.S.getState().tasks])assert.equal(e.S.deleteTask(task.id),true);
    assert.equal(e.S.getState().tasks.length,0);assert.equal(e.S.getState().versions.length,0);assert.equal(e.S.getState().activeTaskId,null);
    await route(e,'home-classic');assert.equal(qa(e,'#recent-projects .recent-project').length,0);
    assert(q(e,'#company-start-form'),'项目为空时仍应提供企业名启动入口');
    const restored=boot(snapshot(e));assert.equal(restored.S.getState().tasks.length,0);assert.equal(restored.S.getState().versions.length,0);assert.equal(restored.S.getState().activeTaskId,null);
    assert(q(restored,'#company-start-form'),'刷新空记录后仍可开始新项目');
  });
  await check('删除其他项目不打断当前对话和未保存资料，不改来源或材料历史',async()=>{
    const e=boot(),target=versionTask(e),current=e.S.getState().tasks.find(task=>task.id!==target.id);assert(current);
    await route(e,'task',{task:current.id,work:'assembly'});fill(e,'#adviser-message','当前项目独立聊天草稿');
    const chatHash=e.w.location.hash;
    await click(e,`#recent-projects ${deleteSelector(target.id)}`);
    assert.equal(e.w.location.hash,chatHash);assert.equal(q(e,'#adviser-message').value,'当前项目独立聊天草稿');
    const other=e.S.getState().tasks.find(task=>task.id!==current.id);assert(other);
    const source=current.sources[0],body=source.text,priorSources=JSON.stringify(e.S.getTask(current.id).sources);
    const version=e.S.saveVersion(current.id,[{id:'company',title:'企业情况',body:'保留的材料草稿',sourceIds:[source.id]}]);assert(version);
    const snapshotBody=JSON.stringify(version);
    await route(e,'source',{task:current.id,id:source.id,work:'profile'});fill(e,'#source-text','当前项目尚未保存的企业资料');
    const sourceHash=e.w.location.hash;
    await click(e,`#recent-projects ${deleteSelector(other.id)}`);
    assert.equal(e.w.location.hash,sourceHash);assert.equal(q(e,'#source-text').value,'当前项目尚未保存的企业资料');
    assert.equal(e.S.getTask(current.id).sources.find(item=>item.id===source.id).text,body);
    assert.equal(JSON.stringify(e.S.getTask(current.id).sources),priorSources);assert.equal(JSON.stringify(e.S.getState().versions.find(item=>item.id===version.id)),snapshotBody);
    await route(e,'task',{task:current.id,work:'assembly'});assert.equal(q(e,'#adviser-message').value,'当前项目独立聊天草稿');
  });
  await check('批量机会删除关联项目后恢复可选，并可重新创建独立项目',async()=>{
    const e=boot();await change(e,'#user-type','researcher');await route(e,'batch');
    const row=qa(e,'tr[data-opportunity]').find(item=>!item.querySelector('[data-batch-select]').disabled);assert(row);
    const key=row.dataset.opportunity,box=row.querySelector('[data-batch-select]');box.checked=true;box.dispatchEvent(new e.w.Event('change',{bubbles:true}));
    await click(e,'[data-action="batch-create"]');
    let associated=qa(e,'tr[data-opportunity]').find(item=>item.dataset.opportunity===key);const previousId=associated?.dataset.task;assert(previousId && e.S.getTask(previousId));
    await click(e,`#recent-projects ${deleteSelector(previousId)}`);
    assert.equal(e.w.location.hash.split('?')[0],'#batch');associated=qa(e,'tr[data-opportunity]').find(item=>item.dataset.opportunity===key);assert(associated);
    assert(!associated.dataset.task);const next=associated.querySelector('[data-batch-select]');assert(!next.disabled);
    next.checked=true;next.dispatchEvent(new e.w.Event('change',{bubbles:true}));await click(e,'[data-action="batch-create"]');
    associated=qa(e,'tr[data-opportunity]').find(item=>item.dataset.opportunity===key);assert(associated?.dataset.task);assert.notEqual(associated.dataset.task,previousId);
    assert.equal(e.S.getState().tasks.filter(task=>task.request.includes(`申报机会编号：${key}\n`)).length,1);
  });
  console.log(JSON.stringify({passed:passed.length,mode:'isolated-JSDOM-storage',checks:passed,realUserDataTouched:false,visualInspection:false,deployed:false},null,2));
}finally{windows.forEach(w=>w.close());}
