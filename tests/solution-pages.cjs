// 需预先安装 Playwright 和 Chromium，运行 node tests/solution-pages.cjs。
// 只使用临时配置、模拟题和内存缓存，不需要登录粉笔、运行 Setup 或配置模型。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const spa = 'https://spa.fenbi.com';
const exercise = spa + '/ti/exam/exercise/demo';
const solution = spa + '/ti/exam/solution/demo';
const search = spa + '/ti/view/questions/key/sample-key?flags=extra&questionId=123';
const regular = spa + '/ti/view/questions/solution?questionIds=123';
const card = `<section class="ti-container">
  <div class="title-left"><span class="title-index">1.</span> 单选题</div>
  <div class="question-choice-container"><app-format-html>下列说法错误的是（ ）。</app-format-html>
    ${['一小时有十分钟', '一分钟有六十秒', '一周有七天', '一天有二十四小时'].map((text,i) =>
      '<div class="choice-radio"><span class="input-radio' + (i===1?' wrong':'') + '">' +
      'ABCD'[i] + '</span><div class="input-text">' + text + '</div></div>').join('')}
  </div>
  <app-solution-overall><span class="correct-answer">A</span></app-solution-overall>
</section>`;

function mockNative(){
  const cache = new Map();
  self.lookups = [];
  self.calls = 0;
  chrome.runtime.sendNativeMessage = async (_,m) => {
    const hit = cache.get(m.url);
    if(m.action==='cacheIndex'){
      self.lookups.push(m.url);
      return {entries:hit?{1:hit.digest}:{}};
    }
    if(m.action==='cacheRead')return {record:hit.record,version:'1'};
    if(m.action==='cacheWrite'){
      cache.set(m.url,m);
      return {ok:true,version:'1'};
    }
    throw Error('Unexpected message: '+m.action);
  };
  chrome.runtime.connectNative = () => {
    let respond;
    return {
      onMessage:{addListener(fn){respond=fn}},onDisconnect:{addListener(){}},disconnect(){},
      postMessage(m){
        if(m.action!=='analyze')throw Error('Unexpected port: '+m.action);
        self.calls++;
        const lesson = {
          idea:'比较时间单位的换算。',ideaFocus:'时间单位的换算',independentAnswer:'A',
          choices:{
            A:{verdict:'应选（错误）',why:'一小时等于六十分钟。',whyFocus:'六十分钟',errorQuotes:['十分钟']},
            B:{verdict:'不选（正确）',why:'一分钟为六十秒。',errorQuotes:['六十秒']},
            C:{verdict:'不选（正确）',why:'表述正确。',whyFocus:'未出现的短语'},
            D:{verdict:'不选（正确）',why:'表述正确。'}
          }
        };
        queueMicrotask(()=>respond({model:'mock',lesson}));
      }
    };
  };
}

function prepareCopy(dir){
  fs.cpSync(path.join(__dirname,'..','extension'),dir,{recursive:true});
  const file = name => path.join(dir,name);
  const manifest = JSON.parse(fs.readFileSync(file('manifest.json'),'utf8'));
  delete manifest.key;
  manifest.permissions = ['storage'];
  delete manifest.host_permissions;
  fs.writeFileSync(file('manifest.json'),JSON.stringify(manifest));
  fs.writeFileSync(file('worker.js'),'('+mockNative.toString()+')();\n'+fs.readFileSync(file('worker.js'),'utf8'));
  // Only the test copy exposes the analysis text and the registered DOM ranges.
  const source = fs.readFileSync(file('read.js'),'utf8').replaceAll("attachShadow({mode:'closed'})","attachShadow({mode:'open'})");
  fs.writeFileSync(file('read.js'),source+`
    document.addEventListener('testRanges',()=>{
      document.body.dataset.ranges=JSON.stringify(Array.from(
        CSS.highlights.get('fenbi-study-choice-error')||[],r=>r.toString()));
    });`);
}

async function check(context){
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const page = context.pages()[0];
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const url = new URL(route.request().url());
    if(route.request().resourceType()!=='document')return route.abort();
    const content = url.origin===spa ? (url.href===exercise?'':card)
      : '<iframe width="900" height="640" src="'+exercise+'"></iframe>';
    return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><body>'+content});
  });

  await page.goto('https://www.fenbi.com/spa/pwa/remote/exam/'+encodeURIComponent(exercise));
  const frame = page.frames().find(f=>f.url()===exercise);
  await frame.locator('html[data-lite-reading]').waitFor({state:'attached'});
  assert.equal(await frame.locator('fenbi-study-action').count(),0);
  await frame.evaluate(url=>history.replaceState({},'',url),solution);
  await frame.evaluate(html=>{document.body.innerHTML=html},card);
  const action = frame.locator('fenbi-study-action .go');
  await action.waitFor();
  assert.equal(await worker.evaluate(()=>self.calls),0);
  await action.click();
  await frame.getByText(/本题已缓存/).first().waitFor();
  const ranges = () => frame.evaluate(()=>{
    document.dispatchEvent(new Event('testRanges'));
    return JSON.parse(document.body.dataset.ranges);
  });
  assert.deepEqual(await ranges(),['十分钟']);
  assert.deepEqual(await frame.locator('.solveKey').allTextContents(),['时间单位的换算','六十分钟']);
  assert.deepEqual(await frame.locator('[data-fs-choice]').evaluateAll(rows=>rows.map(r=>r.dataset.fsChoice)),
    ['right','wrong','wrong','wrong']);
  const size = () => frame.locator('.input-text').first().evaluate(el=>getComputedStyle(el).fontSize);
  assert.equal(await size(),'16px');
  await action.click();
  assert.equal(await size(),'18px');
  assert.deepEqual(await ranges(),[]);
  await frame.goto(solution);
  await frame.locator('.solveKey').first().waitFor();
  assert.deepEqual(await ranges(),['十分钟']);
  assert.equal(await worker.evaluate(()=>self.calls),1);

  await page.goto(search);
  await page.locator('fenbi-study-action .go').click();
  await page.getByText(/本题已缓存/).first().waitFor();
  await page.goto(regular);
  await page.locator('.solveKey').first().waitFor();
  assert.equal(await worker.evaluate(()=>self.calls),2);
  assert.deepEqual(await worker.evaluate(()=>self.lookups),[solution,solution,regular,regular]);
  assert.deepEqual(errors,[]);
}

async function main(){
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'fenbi-pages-'));
  let context;
  try{
    prepareCopy(tmp);
    context = await chromium.launchPersistentContext('',{
      channel:'chromium',headless:true,
      args:['--disable-extensions-except='+tmp,'--load-extension='+tmp]
    });
    await check(context);
    console.log('PASS 课前预习、搜题、选非题标注、收起还原和缓存复用');
  }finally{
    try{await context?.close()}
    finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
