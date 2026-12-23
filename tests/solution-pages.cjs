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
const paper = spa + '/ti/exam/solution/review';
const perfect = spa + '/ti/exam/solution/perfect';
const search = spa + '/ti/view/questions/key/sample-key?flags=extra&questionId=123';
const regular = spa + '/ti/view/questions/solution?questionIds=123';
function question(n,result,rate,seconds=8){
  const picked = {wrong:1,correct:0,unanswered:-1}[result];
  return `<section class="ti-container ${result}">
  <div class="title-left"><span class="title-index">${n}.</span> 单选题</div>
  <div class="question-choice-container"><app-format-html>下列说法错误的是（ ）。</app-format-html>
    ${['一小时有十分钟', '一分钟有六十秒', '一周有七天', '一天有二十四小时'].map((text,i) =>
      '<div class="choice-radio"><span class="input-radio' + (i===picked?' '+result:'') + '">' +
      'ABCD'[i] + '</span><div class="input-text">' + text + '</div></div>').join('')}
  </div>
  <app-solution-overall><span class="correct-answer">A</span>
    <span class="correct-rate">${rate}%</span><span class="answer-time">${seconds}秒</span>
  </app-solution-overall>
  <div id="section-keypoint-${n}"><span class="solution-keypoint-item-name">时间单位</span></div>
  <div id="section-solution-${n}">解析 一小时等于六十分钟。<app-discussion-preview>模拟讨论</app-discussion-preview></div>
  <div id="section-note-${n}">模拟笔记</div>
</section>`;
}
const card = question(1,'wrong',45);
// Leave the same side margins as a desktop solution page so the toolbar stays open.
const layout = '<style>body{width:80%;margin:50px auto}.ti-container{padding:25px 0}</style>' +
  '<app-report-overall>共计3题</app-report-overall>';
const pages = new Map([
  [exercise,''],
  [paper,layout + card + question(2,'correct',75) + question(3,'unanswered',44)],
  [perfect,layout + question(1,'correct',45) + question(2,'correct',75,90) + question(3,'correct',44)]
]);

function mockNative(){
  const cache = new Map();
  const reviews = new Map();
  self.reviews = [];
  self.lookups = [];
  self.calls = 0;
  self.cacheMessages = [];
  chrome.runtime.sendNativeMessage = async (_,m) => {
    self.cacheMessages.push({action:m.action,url:m.url});
    const answers = cache.get(m.url) || new Map();
    if(m.action==='cacheIndex'){
      self.lookups.push(m.url);
      const entries = Object.fromEntries(Array.from(answers,([number,item])=>[number,item.digest]));
      return {entries,review:reviews.get(m.url)};
    }
    if(m.action==='cacheWriteReview'){
      if((reviews.get(m.url)?.version||'')!==m.ifVersion)throw Error('复盘版本冲突');
      const version = String(self.reviews.length);
      reviews.set(m.url,{record:m.record,version});
      return {ok:true,version};
    }
    if(m.action==='cacheRead')return {record:answers.get(m.number).record,version:'1'};
    if(m.action==='cacheWrite'){
      answers.set(m.number,m);
      cache.set(m.url,answers);
      return {ok:true,version:'1'};
    }
    throw Error('Unexpected message: '+m.action);
  };
  chrome.runtime.connectNative = () => {
    let respond;
    return {
      onMessage:{addListener(fn){respond=fn}},onDisconnect:{addListener(){}},disconnect(){},
      postMessage(m){
        if(m.action==='status')return queueMicrotask(()=>respond({profile:m.profile,model:'mock',hasKey:true}));
        if(m.action==='review'){
          self.reviews.push(m.review);
          const lesson = {idea:'先复习时间换算。复盘第'+self.reviews.length+'次',plan:[
            {topic:'时间单位',reason:'小时与分钟的换算有误。',practice:'把两小时换成分钟。',numbers:[1]},
            {topic:'无效引用',reason:'题号越界。',practice:'不应展示。',numbers:[99]}
          ]};
          return queueMicrotask(()=>respond({model:'mock',lesson}));
        }
        if(m.action!=='analyze')throw Error('Unexpected port: '+m.action);
        self.calls++;
        if(self.comparisonCase){
          self.sentAnswer = m.question.fenbiReference?.answer;
          const {independentAnswer,comparison} = self.comparisonCase;
          const choices = {};
          for(const [key] of m.question.options){
            choices[key] = {verdict:key===independentAnswer?'正确':'错误',why:'用于检查答案核对。'};
          }
          const lesson = {idea:'模拟解析。',independentAnswer,comparison,choices};
          return queueMicrotask(()=>respond({model:'mock',lesson}));
        }
        const lesson = {
          idea:'比较时间单位的换算。分析第'+self.calls+'次',ideaFocus:'时间单位的换算',independentAnswer:'A',
          choices:{
            A:{verdict:'应选（错误）',why:'一小时等于六十分钟。',whyFocus:'六十分钟',errorQuotes:['十分钟']},
            B:{verdict:'不选（正确）',why:'一分钟为六十秒。',errorQuotes:['六十秒']},
            C:{verdict:'不选（正确）',why:'表述正确。',whyFocus:'未出现的短语'},
            D:{verdict:'不选（正确）',why:'表述正确。'}
          }
        };
        queueMicrotask(()=>respond({model:'mock',lesson,usage:{input:890,output:344,total:1234}}));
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

async function checkDetails(page,expand=false){
  const toggle=page.locator('.analysisStats .statsToggle').first();
  const details=page.locator('.analysisStats .statsText').first();
  await toggle.waitFor();
  await details.filter({hasText:'本题已缓存'}).waitFor({state:'attached'});
  assert.equal(await toggle.innerText(),'展开详情');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await details.isVisible(),false);
  assert.equal(await page.locator('.analysisBody').first().isVisible(),true);
  assert.equal(await page.locator('.choiceReason').first().isVisible(),true);
  if(expand){
    await toggle.click();
    assert.equal(await details.isVisible(),true);
    assert.equal(await toggle.innerText(),'收起详情');
    assert.match(await details.innerText(),/分析用时.*秒.*1,?234\s*Token/);
  }
}

async function check(context){
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  // A previously expanded preference must not leak into a new paper.
  await worker.evaluate(()=>chrome.storage.local.set({analysisStatsFolded:false}));
  const page = context.pages()[0];
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const url = new URL(route.request().url());
    if(route.request().resourceType()!=='document')return route.abort();
    const content = url.origin===spa ? (pages.get(url.href)??card)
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
  await checkDetails(frame,true);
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
  await checkDetails(frame);
  assert.deepEqual(await ranges(),['十分钟']);
  assert.equal(await worker.evaluate(()=>self.calls),1);

  await page.goto(search);
  await page.locator('fenbi-study-action .go').click();
  await checkDetails(page,true);
  await page.goto(regular);
  await page.locator('.solveKey').first().waitFor();
  await checkDetails(page);
  assert.equal(await worker.evaluate(()=>self.calls),2);
  assert.deepEqual(await worker.evaluate(()=>self.lookups),[solution,solution,regular,regular]);
  await checkReview(page,worker);
  await checkSwitch(page,worker);
  await checkJudgements(page,worker);
  assert.deepEqual(errors,[]);
}

async function checkJudgements(page,worker){
  const tick = '<svg class="true-false-icon" viewBox="0 0 15 12"><path d="M1 6 L6 11 L14 1"/></svg>';
  const cross = '<svg class="true-false-icon" viewBox="0 0 12 12"><path d="M1 1 L11 11"/><path d="M11 1 L1 11"/></svg>';
  const other = '<svg class="true-false-icon" viewBox="0 0 16 16"><path d="M1 1L5 0Z"/></svg>';
  const same = {referenceAnswer:'B',status:'same'};
  const unknown = {referenceAnswer:'',status:'unknown'};
  const cases = [
    // name, official markup, AI answer, model comparison, badge, reference sent to model
    ['cross',cross,'B',same,'一致','B'],
    ['search',cross,'B',unknown,'一致','B'],
    ['tick',tick,'A',undefined,'一致','A'],
    ['tick-wrong',tick,'B',same,'不一致','A'],
    ['cross-wrong',cross,'A',unknown,'不一致','B'],
    ['reason-conflict',cross,'B',{status:'different',difference:'依据有分歧'},'不一致','B'],
    ['no-data','','B',unknown,'未核对',undefined],
    ['unknown-icon',other,'A',unknown,'未核对',undefined],
    ['no-ai',tick,'',unknown,'未核对','A'],
    ['unknown-ai',cross,'不确定',unknown,'未核对','B'],
    ['two-icons',tick+cross,'A',unknown,'未核对',undefined],
    ['letter','B','错误',unknown,'一致','B'],
    ['mark','√','对',undefined,'一致','A'],
    ['check','✔️',true,unknown,'一致','A'],
    ['times','✕',false,unknown,'一致','B'],
    ['false','×','B（错误）',unknown,'一致','B'],
    ['aria','<svg aria-label="正确"></svg>','正确',unknown,'一致','A'],
    ['late','','B',unknown,'未核对',undefined],
    ['ordinary-unknown','A','A',unknown,'未核对','A'],
    ['ordinary-same','B','B',same,'一致','B'],
    ['ordinary-diff','B','A',same,'不一致','B']
  ];
  function judgement(answer){
    return `<section class="ti-container">
      <div class="title-left"><span class="title-index">1.</span> 判断题</div>
      <div class="question-choice-container"><app-format-html>一小时等于十分钟。（ ）</app-format-html>
        <div class="choice-radio"><span class="input-radio true"></span><div class="input-text">正确</div></div>
        <div class="choice-radio"><span class="input-radio false"></span><div class="input-text">错误</div></div>
      </div>
      <app-solution-overall>
        <span class="correct-answer">${answer}</span>
        <span class="your-answer wrong-answer">${cross}</span>
        <span class="error-prone wrong-answer">${tick}</span>
      </app-solution-overall>
    </section>`;
  }
  const badge = page.locator('.summary .match');
  const counts = () => worker.evaluate(()=>[self.calls,self.cacheMessages.filter(m=>m.action==='cacheWrite').length]);
  for(const [name,markup,independentAnswer,comparison,expected,reference] of cases){
    await worker.evaluate(v=>{self.comparisonCase=v},{independentAnswer,comparison});
    const url = name==='search' ? spa+'/ti/view/questions/key/sample?questionId=202' : spa+'/ti/exam/solution/'+name;
    pages.set(url,name.startsWith('ordinary-') ? card.replace('correct-answer">A','correct-answer">'+markup) : judgement(markup));
    await page.goto(url);
    await page.locator('fenbi-study-action .go').click();
    await page.locator('.statsText').filter({hasText:'本题已缓存'}).waitFor({state:'attached'});
    assert.equal(await badge.innerText(),expected,name);
    assert.equal(await worker.evaluate(()=>self.sentAnswer),reference,name);
    assert.equal(await page.locator('.difference').count(),Number(expected==='不一致'),name);
    const before = await counts();
    await page.reload();
    await badge.waitFor();
    assert.equal(await badge.innerText(),expected,name+' 缓存恢复');
    if(name==='search')assert.match(await badge.getAttribute('title'),/仅核对选项/);
    if(name==='late'){
      await page.locator('.correct-answer').evaluate((el,svg)=>{el.innerHTML=svg},cross);
      await page.locator('.match').filter({hasText:/^一致$/}).waitFor();
      assert.equal(await page.locator('.choiceReason').count(),2);
    }
    assert.deepEqual(await counts(),before,name+' 不重复请求或写入');
  }
  await worker.evaluate(()=>{delete self.comparisonCase});
  console.log('PASS 判断题勾叉、延迟加载、答案分歧、旧缓存和普通单选题，共 '+cases.length+' 组');
}

async function checkSwitch(page,worker){
  const prefix = spa+'/ti/exam/solution/';
  const first = prefix+'demo-paper-a?routecs=xingce&examcatid=1';
  const second = prefix+'demo-paper-b?routecs=sydw&examcatid=2';
  const third = prefix+'demo-paper-c';
  const report = page.locator('.reviewToggle');
  const summary = page.locator('.analysisBody').first();
  const suggestion = page.locator('.weakIntro');
  const start = await worker.evaluate(()=>[self.calls,self.reviews.length,self.cacheMessages.length]);
  const messages = () => worker.evaluate(n=>self.cacheMessages.slice(n),start[2]);
  // Reuse the same questions (including question numbers and answers). Only
  // the paper URL distinguishes the three sets of cached results.
  for(const url of [first,second,third])pages.set(url,pages.get(paper));
  async function switchTo(mode,url){
    const old = await page.locator('fenbi-study-lite').elementHandle();
    await page.evaluate(({mode,url})=>{
      if(mode==='back'||mode==='forward')history[mode]();
      else history[mode]({},'',url+'#detail');
    },{mode,url});
    await page.waitForFunction(el=>!el.isConnected,old);
    await report.waitFor();
    await old.dispose();
    assert.equal(await page.evaluate(()=>window.sameDocument),true);
    assert.equal(page.url().split('#')[0],url);
  }
  async function checkPaper(seq,create){
    if(create)await page.locator('.ti-container.wrong fenbi-study-action .go').click();
    await checkDetails(page,create);
    assert.match(await summary.innerText(),new RegExp('分析第'+(start[0]+seq)+'次'));
    await report.click();
    if(create){
      await page.locator('.weakToggle').click();
      await page.locator('.weakRun').click();
    }
    await page.getByText(/复盘已缓存/).first().waitFor();
    assert.match(await suggestion.innerText(),new RegExp('复盘第'+(start[1]+seq)+'次'));
    await report.click();
    assert.equal(await page.locator('.cacheWarning').count(),0);
  }
  await page.goto(first);
  await page.evaluate(()=>{window.sameDocument=true});
  await checkPaper(1,true);
  await switchTo('pushState',second);
  await checkPaper(2,true);
  await switchTo('back',first);
  await checkPaper(1,false);
  await switchTo('forward',second);
  await checkPaper(2,false);
  await switchTo('replaceState',third);
  await checkPaper(3,true);
  await switchTo('replaceState',first);
  await checkPaper(1,false);
  await page.goto(third);
  await checkPaper(3,false);
  assert.deepEqual(await worker.evaluate(()=>[self.calls,self.reviews.length]),[start[0]+3,start[1]+3]);
  const log = await messages();
  for(const action of ['cacheWrite','cacheWriteReview']){
    assert.deepEqual(log.filter(m=>m.action===action).map(m=>m.url),[first,second,third]);
  }
  assert.deepEqual(log.filter(m=>m.action==='cacheIndex').map(m=>m.url),[first,second,first,second,third,first,third]);
  assert.deepEqual(log.filter(m=>m.action==='cacheRead').map(m=>m.url),[first,second,first,third]);
  console.log('PASS 3套相同题目独立保存分析与复盘、同页切换、前进后退、重新打开，复用缓存无额外调用');
}

async function checkReview(page,worker){
  const review = page.locator('.reviewToggle');
  const suggestions = page.locator('.weakCard');
  const requests = () => worker.evaluate(()=>self.reviews);
  const calls = await worker.evaluate(()=>self.calls);
  await page.goto(paper);
  await review.click();
  const level = name => page.locator('button.level[data-level="'+name+'"]');
  const numbers = page.locator('.levelNumbers button');
  for(const [name,n] of [['简单','2'],['较难','3'],['中等','1']]){
    await level(name).click();
    assert.deepEqual(await numbers.allTextContents(),[n]);
  }
  await level('中等').click();
  assert.equal(await page.locator('.levelNumbers').isVisible(),false);
  await page.locator('.weakToggle').click();
  await page.locator('.weakRun').waitFor();
  assert.equal((await requests()).length,0);
  await page.locator('.weakRun').click();
  await page.getByText(/复盘已缓存/).first().waitFor();
  assert.deepEqual(await suggestions.locator('strong').allTextContents(),['时间单位']);
  const [request] = await requests();
  assert.deepEqual(request.cases.map(r=>r.n),[1,3]);
  assert.equal(request.overview.right,1);
  assert.doesNotMatch(JSON.stringify(request),/模拟笔记|模拟讨论/);

  await page.reload();
  await review.click();
  await suggestions.first().waitFor();
  assert.equal((await requests()).length,1);
  await page.locator('.question-choice-container > app-format-html').first().evaluate(el=>{
    el.textContent = '替换题干，检查旧复盘是否失效。';
  });
  await suggestions.first().waitFor({state:'detached'});
  assert.equal((await requests()).length,1);
  await page.reload();
  await review.click();
  await suggestions.first().waitFor();
  await level('中等').click();
  await numbers.click();
  assert.equal(await page.locator('.panel').isVisible(),false);
  await page.locator('.batchToggle').click();
  assert.equal(await page.locator('.batchBox input:checked').count(),0);
  const wrong = page.locator('.wrongRun');
  await wrong.click();
  await page.locator('.wrongHint').filter({hasText:'已全部分析'}).waitFor();
  assert.equal(await wrong.isDisabled(),true);
  assert.equal(await worker.evaluate(()=>self.calls),calls+1);
  assert.equal(await page.locator('.ti-container.wrong .choiceReason').count(),4);
  assert.equal(await page.locator('.ti-container:not(.wrong) .choiceReason').count(),0);
  await checkDetails(page,true);
  await page.locator('.ti-container.correct fenbi-study-action .go').click();
  await page.locator('.ti-container.correct .analysisStats .statsText').waitFor();
  await page.locator('.ti-container.correct .statsToggle').first().click();
  assert.equal(await page.locator('.analysisStats .statsText:visible').count(),0);
  await page.locator('.ti-container.wrong .statsToggle').first().click();
  assert.equal(await page.locator('.analysisStats .statsText:visible').count(),2);

  const previous = await worker.evaluate(async()=>(await chrome.storage.local.get('analysisStatsFolded')).analysisStatsFolded);
  assert.equal(previous,false);

  // A perfect score can still include a question that exceeded its time limit.
  await page.goto(perfect);
  await review.click();
  await page.locator('.weakToggle').click();
  await page.locator('.weakBox').waitFor();
  assert.equal(await page.locator('.weakRefs .slow').innerText(),'慢 2');
  assert.equal(await page.locator('.weakRun').innerText(),'生成复习建议');
  await page.locator('.answer-time').nth(1).evaluate(el=>{el.textContent='8秒'});
  await page.getByText('满分巩固',{exact:true}).waitFor();
  assert.equal(await page.locator('.weakRun').innerText(),'生成巩固建议');
  assert.equal((await requests()).length,1);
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
    console.log('PASS 课前预习、搜题、选非题标注、收起还原、详情默认收起和同页联动、整卷复盘、缓存复用、难度筛选和错题批量分析');
  }finally{
    try{await context?.close()}
    finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
