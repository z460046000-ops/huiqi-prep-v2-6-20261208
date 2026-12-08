// 标题字形覆盖验证。仅读DOM文本与字体cmap，不启动浏览器或检查画面。
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.POLICY_JSDOM_PATH || '/Users/zhangzhengao/Documents/Agentwan/WanGoPlatform/node_modules/.pnpm/jsdom@29.1.1/node_modules/jsdom');
const base=new URL('./',import.meta.url);
const dom=new JSDOM(readFileSync(new URL('landing.html',base),'utf8'),{url:'https://font.test/policy/landing.html',runScripts:'outside-only'});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
for(const script of w.document.querySelectorAll('script[src]')){
  const name=script.getAttribute('src').split(/[?#]/)[0];
  w.eval(readFileSync(new URL(name,base),'utf8'));
}
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
const headings=[];
const selectors='h1,h2,.expert-copy h4,.team-card h3,.team-copy h3,footer h2';
function collect(){
  for(const node of w.document.querySelectorAll(selectors)){
    const text=node.textContent.trim().replace(/\s+/g,' ');
    if(text && !headings.includes(text))headings.push(text);
  }
}
collect();
w.document.querySelector('#teams-tab')?.click();collect();
for(const stage of w.document.querySelectorAll('[data-work-step]')){stage.click();collect();}
const characters=[...new Set(headings.join(''))].filter(char=>!/^\s$/u.test(char)).sort((a,b)=>a.codePointAt(0)-b.codePointAt(0));
w.close();
assert(headings.length>0,'没有采集到标题');
const input={headings,characters,text:characters.join('')};
if(process.argv.includes('--collect')){
  console.log(JSON.stringify(input));
}else{
  const fallback='/private/tmp/huiqi-font-tools/bin/python';
  const python=process.env.FONTTOOLS_PYTHON || (existsSync(fallback) ? fallback : 'python3');
  const result=spawnSync(python,['-c',`
import sys,json,hashlib
from pathlib import Path
from fontTools.ttLib import TTFont
base=Path(sys.argv[1])
value=json.load(sys.stdin)
old=TTFont(base/'assets/landing/policy-serif.woff2')
new=TTFont(base/'assets/landing/policy-serif-display-v2.woff2')
original=set(old.getBestCmap())
current=set(new.getBestCmap())
missing=[c for c in value['characters'] if ord(c) not in current]
old_missing=[c for c in value['characters'] if ord(c) not in original]
heading_coverage=[{'heading':s,'missing':''.join(c for c in s if not c.isspace() and ord(c) not in current)} for s in value['headings']]
assert not missing, '新字体缺字：'+''.join(missing)
assert new['OS/2'].usWeightClass==600,'字重必须为600'
assert 'fvar' not in new,'应为固定600字重'
metadata=json.loads((base/'assets/landing/font-display-v2-source.json').read_text())
assert metadata['outputSha256']==hashlib.sha256((base/'assets/landing/policy-serif-display-v2.woff2').read_bytes()).hexdigest(),'字体摘要与来源记录不一致'
print(json.dumps({'passed':True,'headingCount':len(value['headings']),'uniqueTitleCharacters':len(value['characters']),'oldMissingCharacters':''.join(old_missing),'newMissingCharacters':missing,'newCmapCharacters':len(current),'weight':new['OS/2'].usWeightClass,'headingCoverage':heading_coverage,'visualInspection':False},ensure_ascii=False,indent=2))
`,fileURLToPath(base)],{input:JSON.stringify(input),encoding:'utf8'});
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error(result.stderr || result.stdout || `字体检查失败：${result.status}`);
  process.stdout.write(result.stdout);
}
