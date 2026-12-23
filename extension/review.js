// The numerical evidence always comes from Fenbi's current solution page.
// The model only explains and groups the locally identified items.
const studyPaperReview=(()=>{
 const css=new CSSStyleSheet();
 css.replaceSync([
  '.panel>header .weakToggle{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;color:#09685f;border:1px solid #b7dfd6;border-radius:8px;background:#edfaf6;font:600 13px/20px "Microsoft YaHei",sans-serif;margin-left:5px}',
  '.weakToggle:before{content:"✦";font-size:15px}.panel>header .weakToggle:is(:hover,[aria-expanded=true]){color:white;background:#08786b;border-color:#08786b}',
  '.weakBox{border:1px solid #cbe6de;border-radius:12px;background:linear-gradient(110deg,#f2fbf8,#fafdfd);margin:0 0 16px;padding:14px 16px;color:#264442;line-height:1.6}',
  '.weakHead,.weakActions,.weakTitle,.weakRefs,.weakFooter{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.weakHead{justify-content:space-between}',
  '.weakHead strong{font-size:15px}.weakBox small{color:#526e72;font-size:12px}.weakBox button{font-size:12px;font-weight:600;border-radius:7px}.weakBox button:hover{filter:brightness(.95)}',
  '.weakActions button{padding:5px 12px}.weakActions .subtle{background:white;border:1px solid #bedbd5;color:#126c64;padding:4px 10px}.weakActions .halt{background:#a34c39}',
  '.weakBox .weakInfo{display:block;margin:5px 0 0}.weakBox .weakWarn{color:#9a4c16}.weakIntro{margin:9px 0 4px;color:#104e49;font-size:14px}',
  '.weakRows{margin-top:10px}.weakRow{display:grid;grid-template-columns:minmax(130px,1fr) 116px minmax(0,1.3fr);align-items:center;gap:6px 17px;padding:8px 0;border-top:1px solid #dcece7}',
  '.weakTitle{gap:7px}.weakTitle strong{font-size:14px}.weakRank{background:#d9f0e9;color:#0d665c;min-width:22px;text-align:center;font-size:12px;font-weight:700;border-radius:6px;padding:1px 4px}',
  '.weakRow .weakRate{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.weakRate i{display:block;border-radius:5px;background:#dcece8;height:4px;margin-top:4px;overflow:hidden}.weakRate i i{background:#21907f;margin-top:0}',
  '.weakRefs{gap:5px}.weakRefs button{flex:none;min-width:34px;padding:2px 7px;font-size:12px;font-weight:500;line-height:20px;border:1px solid #c9dbe0;color:#48636c;background:#f1f6f8}',
  '.weakRefs .miss{background:#fff0ed;border-color:#f3cec7;color:#ad392e}.weakRefs .slow{background:#fff6e6;border-color:#efd6a6;color:#93590b}.weakRefs button:hover{box-shadow:inset 0 0 0 1px currentColor}',
  '.weakBox details>summary{cursor:pointer;color:#166c64;width:fit-content;font-weight:600;margin-top:9px;font-size:12px}.weakBox details>summary:focus-visible{outline:2px solid #187895}',
  '.weakCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(255px,100%),1fr));gap:10px;margin-top:12px;align-items:stretch}',
  '.weakCard{background:#fff;border:1px solid #d5e8e2;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:7px}.weakCard .weakRefs{margin-top:auto;padding-top:3px}',
  '.weakCard p,.weakBox p{margin:0}.weakPractice{padding-top:7px;border-top:1px dashed #dce8e5;color:#185f55}.weakPractice b{margin-right:7px}.weakFooter{margin-top:10px;justify-content:space-between}',
  '@container (max-width:630px){.weakBox{padding:11px}.weakRow{grid-template-columns:1fr auto;gap:6px}.weakRow .weakRefs{grid-column:1/-1}.weakRate i{display:none}.weakCards{grid-template-columns:1fr}}'
 ].join('\n'));
 const clip=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length<=n?s:s.slice(0,n-1)+'…'};
 const clean=(s,n)=>clip(String(s||'').replace(/https?:\/\/\S+|sk-[\w-]{10,}|[\w.+-]+@[\w.-]+\.\w+|\b1[3-9]\d{9}\b/gi,'[已省略]'),n);
 function primary(row,category){
  const labels=Array.from(row.c.querySelectorAll('.solution-keypoint-item-name'),el=>clean(el.textContent,45)).filter(Boolean);
  const label=labels.at(-1)||clean(row.topic,45);
  return label&&label!=='考点'?label:(category||'未标注考点');
 }
 function summarize(view,target){
  const rows=view.rows,groups=new Map(),cases=[],levels=new Map(),byNumber=new Map(),correct=[];
  const total=Math.max(rows.length,view.exam.total||0);
  const overview={total,known:0,right:0,wrong:0,blank:0,late:0,levels:[]};
  const stamp=[];
  for(const row of rows){
   if(!['正确','错误','未答'].includes(row.result))continue;
   const category=clean(view.categories.get(row.c),32),topic=primary(row,category);
   const id=JSON.stringify([category,topic]);
   if(!groups.has(id))groups.set(id,{group:groups.size+1,category,topic,count:0,right:0,wrong:0,blank:0,late:0,issues:[],easy:0});
   const g=groups.get(id),limit=target(row),seconds=row.t;
   const late=row.result!=='未答'&&seconds!=null&&seconds>limit;
   const bucket=row.result==='错误'?'wrong':row.result==='未答'?'blank':'right';
   const level=levels.get(row.level)||{level:row.level,count:0,right:0,wrong:0,blank:0};
   levels.set(row.level,level);
   level.count++;level[bucket]++;overview.known++;overview[bucket]++;g.count++;g[bucket]++;
   if(late){overview.late++;g.late++}
   if(bucket==='wrong'&&row.level==='简单')g.easy++;
   stamp.push([row.n,g.group,topic,category,row.result,row.rate,seconds,limit,row.text]);
   const item={n:row.n,group:g.group,result:row.result,late,seconds,limit,rate:row.rate};
   if(bucket==='right'&&!late){correct.push({g,item});continue}
   g.issues.push(item);cases.push(item);byNumber.set(row.n,item);
  }
  overview.levels=[...levels.values()];
  // Perfect papers give no evidence of a deficit. Offer optional practice on
  // a few demanding items, without treating them as mistakes or timeouts.
  const consolidate=overview.right===total&&total>0;
  if(consolidate){
   overview.consolidate=true;
   const weight=({item:r})=>(r.seconds||0)/r.limit+(100-(r.rate??100))/100;
   correct.sort((a,b)=>weight(b)-weight(a));
   for(const {item,g} of correct){
    if(g.issues.length)continue;
    item.practice=true;g.issues.push(item);cases.push(item);byNumber.set(item.n,item);
    if(cases.length===3)break;
   }
  }
  const allTopics=[...groups.values()],topics=allTopics.filter(g=>g.issues.length);
  topics.sort((a,b)=>consolidate?cases.indexOf(a.issues[0])-cases.indexOf(b.issues[0]):
   b.wrong-a.wrong||b.easy-a.easy||b.wrong/b.count-a.wrong/a.count||b.blank-a.blank||b.late-a.late||a.group-b.group);
  return {overview,topics,allTopics,cases,byNumber,signature:JSON.stringify([total,stamp])};
 }
 // Extract text only on explicit request. Keep notes, discussions, drafts,
 // pictures, URLs and previous conversations out of the review.
 function excerpt(card,limit){
  const stem=card.querySelector('.question-choice-container > app-format-html');
  const text=el=>el?.textContent?.trim()||'';
  const answer=card.querySelector('app-solution-overall');
  const letters=el=>{
   const a=text(el).toUpperCase().replace(/^(正确答案|你的答案)|[\s、,，]/g,'');
   return /^(?:[A-Z]{1,12}|正确|错误|√|×)$/.test(a)?a:'';
  };
  const key=letters(answer?.querySelector('.correct-answer'));
  const options=Array.from(card.querySelectorAll('.question-choice-container :is(.choice-radio,.choice-checkbox)'));
  const picked=letters(answer?.querySelector('.your-answer:not(.error-prone)'))||
   options.map((el,i)=>el.querySelector(':is(.input-radio,.input-checkbox):is(.correct,.wrong)')?String.fromCharCode(65+i):'').join('');
  const out={stem:clean(text(stem),limit)};
  if(stem?.querySelector('img,svg,canvas'))out.imageOmitted=true;
  if(key)out.answer=key;
  if(picked)out.picked=picked;
  if(limit<60)return out;
  const tagged=options.map((el,i)=>{
   const letter=String.fromCharCode(65+i);
   if(!(key+picked).includes(letter))return '';
   const value=text(el.querySelector('.input-text,app-format-html'));
   return value?letter+' '+value:'';
  }).filter(Boolean).join(' / ');
  if(tagged)out.options=clean(tagged,Math.min(120,limit));
  const section=card.querySelector('[id^="section-solution-"]');
  if(section){
   const copy=section.cloneNode(true);
   for(const el of copy.querySelectorAll('script,style,input,textarea,button,iframe,video,app-discussion-preview,app-solution-note,[class*="comment"],[class*="discussion"],[id^="section-"]'))el.remove();
   out.explanation=clean(text(copy).replace(/^解析\s*/,''),limit);
  }
  return out;
 }
 function payload(data,view){
  const {overview,allTopics,cases}=data;
  const slim=allTopics.map(({group,category,topic,count,right,wrong,blank,late})=>({group,category,topic,count,right,wrong,blank,late}));
  const make=limit=>({overview,topics:slim,cases:cases.map(item=>{
   return limit?{...item,...excerpt(view.byNumber.get(item.n),limit)}:item;
  })});
  // Reserve space for all personal results before allocating the text budget.
  const base=make(0),room=38000-JSON.stringify(base).length;
  if(room<0)throw Error('本卷记录过多，无法一次安全发送。下方仍可查看完整考点统计。');
  const limit=Math.min(170,Math.floor((room/cases.length-80)/3));
  if(limit<30)return base;
  const detailed=make(limit);
  return JSON.stringify(detailed).length<=40000?detailed:base;
 }
 function validate(reply,data){
  if(reply?.error)throw studyTokens.error(reply.error,reply.usage);
  const lesson=reply?.lesson,used=new Set(),plan=[];
  const line=(value,n)=>typeof value==='string'?clip(value,n):'';
  if(Array.isArray(lesson?.plan))for(const entry of lesson.plan.slice(0,5)){
   const topic=line(entry?.topic,48),reason=line(entry?.reason,140),practice=line(entry?.practice,150);
   if(!topic||!reason||!practice||!Array.isArray(entry.numbers))continue;
   const numbers=[...new Set(entry.numbers.filter(n=>['string','number'].includes(typeof n)&&/^\d+$/.test(String(n))).map(Number))];
   if(!numbers.length||numbers.some(n=>!data.byNumber.has(n)||used.has(n)))continue;
   numbers.forEach(n=>used.add(n));
   plan.push({topic,reason,practice,numbers});
  }
  const idea=line(lesson?.idea,180);
  if(!idea||!plan.length)throw studyTokens.error('模型没有返回可核对的复习建议，请重试或切换模型。',reply?.usage);
  return {idea,plan,model:line(reply.model,80),usage:reply.usage};
 }
 // Keep the cache independent of model switches, live site-wide percentages
 // and minor whitespace changes. Never persist stems or the request payload.
 function identity(view,data){
  const nums=pred=>view.rows.filter(pred).map(r=>r.n);
  const score=JSON.stringify([data.overview.total,nums(r=>r.result==='错误'),nums(r=>r.result==='未答'),nums(r=>data.byNumber.get(r.n)?.late)]);
  const text=el=>(el?.textContent||'').replace(/[\s\u200b\ufeff]/g,'');
  const content=view.rows.map(r=>{
   const choices=[...r.c.querySelectorAll('.question-choice-container :is(.choice-radio,.choice-checkbox)')];
   return [r.n,r.t,text(r.c.querySelector('.question-choice-container > app-format-html')),
    text(r.c.querySelector('app-solution-overall .correct-answer')),
    choices.map(el=>[text(el.querySelector('.input-text,app-format-html')),!!el.querySelector(':is(.input-radio,.input-checkbox):is(.correct,.wrong)')])];
  });
  return {score,content:JSON.stringify(content)};
 }
 function create({view,header,add,button,active,target,profile,send,session,title,digest}){
  view.shadow.adoptedStyleSheets=[...view.shadow.adoptedStyleSheets,css];
  let opened=false,slot,data,job,result,notice='',detailsOpen=false,checking=false,saving=false,cached=false;
  let revision=0;
  const toggle=button(header,'AI 薄弱点',()=>{
   opened=!opened;toggle.setAttribute('aria-expanded',String(opened));
   view.refreshReview();
   view.details.scrollTop=0;
  },'weakToggle');
  toggle.title='按考点查看失分和用时，选择是否生成 AI 复习建议';
  toggle.hidden=true;toggle.setAttribute('aria-expanded','false');
  function discard(){
   revision++;checking=saving=cached=false;
   job?.controller.abort();job=null;result=null;notice='';detailsOpen=false;
  }
  function cacheChanged(s){
   if(!active()||s!==session())return;
   if(!s.loaded){discard();data=null}
   if(s.review){
    if(!job&&!result)data=null;
    opened=true;toggle.setAttribute('aria-expanded','true');
   }
   view.markReview(!!s.review?.record);
   view.refreshReview();
  }
  async function storeReview(s,stamp){
   if(!result||!active()||session()!==s||s.disabled||s.indexFailed||s.review?.error)return;
   const current=revision,expected=s.review,report=result;
   const valid=()=>current===revision&&active()&&session()===s&&result===report;
   saving=true;cached=false;repaint();
   try{
    const record={schema:1,score:stamp.score,digest:await digest(stamp.content),result:report};
    if(!valid())return;
    const saved=await studyCache.send('cacheWriteReview',{path:view.path,title:title(),ifVersion:expected?.version||'',record});
    if(!valid())return;
    if(!saved.ok||!saved.version)throw Error(saved.disabled?'自动缓存已关闭':'缓存助手未响应，请检查本机版本。');
    s.review={record,version:saved.version};cached=true;
    view.markReview(true);view.cachePanel?.schedule();
   }catch(error){
    if(valid())notice='复盘未保存。'+clip(error.message,140);
   }finally{if(valid()){saving=false;repaint()}}
  }
  async function restoreReview(s){
   const record=s?.review?.record;
   if(!record||!data||data.overview.known!==data.overview.total||!data.cases.length)return;
   const current=++revision,stamp=identity(view,data);
   const valid=()=>current===revision&&active()&&session()===s;
   checking=true;
   try{
    if(record.schema!==1||stamp.score!==record.score||(!record.imported&&record.digest!==await digest(stamp.content))){
     if(valid())notice='题目或作答记录已变化，未套用旧复盘。可按当前试卷重新生成。';
     return;
    }
    if(!valid())return;
    const old=record.result;
    // A small change to the site-wide success rate can reorder practice
    // suggestions on a perfect paper. Keep the original question links.
    if(data.overview.consolidate&&Array.isArray(old?.plan)){
     for(const p of old.plan)for(const n of Array.isArray(p?.numbers)?p.numbers:[]){
      const row=view.rows.find(r=>r.n===n);
      if(row&&!data.byNumber.has(n))data.byNumber.set(n,{n,practice:true,result:row.result,seconds:row.t,rate:row.rate});
     }
    }
    const parsed=validate({lesson:old,model:old.model,usage:old.usage},data);
    if(parsed.plan.length!==old.plan.length)throw Error('题号已变化');
    result={...parsed,elapsed:old.elapsed};cached=true;notice='';
    // Bind a pre-upgrade in-memory report to the first verified full paper.
    if(record.imported){checking=false;await storeReview(s,stamp)}
   }catch(error){
    if(valid())notice='无法核对旧复盘，未调用模型。请确认试卷内容。';
   }finally{if(valid()){checking=false;repaint()}}
  }
  function mount(parent){
   slot=null;
   if(!opened)return;
   const next=summarize(view,target);
   if(data&&next.signature!==data.signature){
    const had=job||result;discard();
    if(had)notice='试卷数据已变化，已更新统计。请按新数据重新生成建议。';
   }
   const changed=!data||data.signature!==next.signature;
   data=next;
   slot=add(parent,'section','','weakBox');
   slot.setAttribute('aria-label','本卷薄弱点');
   if(changed)restoreReview(session());
   repaint();
  }
  function refs(parent,items){
   const links=add(parent,'div','','weakRefs');
   for(const item of items){
    const row=view.rows.find(r=>r.n===item.n);
    const miss=item.result==='错误',blank=item.result==='未答';
    const tag=miss?'错':blank?'未答':item.practice?'第':'慢';
    const b=button(links,tag+' '+item.n+(item.practice?' 题':''),()=>{if(active()&&row.c.isConnected)view.jump(row)},miss?'miss':blank?'blank':item.practice?'practice':'slow');
    b.title='回看第 '+item.n+' 题 · '+item.result+(item.late?' · 超时':'')+
     (item.seconds!=null?' · 用时 '+item.seconds+' 秒':'')+(item.rate!=null?' · 全站正确率 '+item.rate+'%':'');
    b.setAttribute('aria-label',b.title);
   }
  }
  function topicRows(parent,groups){
   const list=add(parent,'div','','weakRows');
   for(const g of groups){
    const row=add(list,'div','','weakRow'),title=add(row,'div','','weakTitle');
    add(title,'strong',g.topic).title=g.category;
    const focus=g.issues[0];
    const note=focus.practice?[focus.seconds!=null?'用时 '+focus.seconds+' 秒':'',focus.rate!=null?'全站正确率 '+focus.rate+'%':''].filter(Boolean).join(' · '):
     g.wrong>=2?'错 '+g.wrong+' 题':g.count===1?'仅 1 题':g.wrong?'错 1 题':g.blank?'待补做':'需提速';
    add(title,'small',note);
    const rate=add(row,'div','答对 '+g.right+'/'+g.count+' · '+Math.round(g.right/g.count*100)+'%','weakRate');
    add(add(rate,'i'),'i').style.width=g.right/g.count*100+'%';
    refs(row,g.issues);
   }
  }
  function repaint(){
   if(!slot||!data)return;
   const {overview:o,topics,cases,byNumber}=data;
   slot.replaceChildren();
   const head=add(slot,'div','','weakHead'),title=add(head,'div','','weakTitle');
   add(title,'strong',o.consolidate?'满分巩固':result?'复习优先级':'本卷薄弱点');
   add(title,'small','已识别 '+o.known+'/'+o.total+' 题'+(o.consolidate?' · 未发现失分或超时':cases.length?' · '+cases.length+' 题待复习':''));
   const actions=add(head,'div','','weakActions');
   if(!o.known||!cases.length||o.known<o.total){
    const msg=!o.known?'没有个人作答记录，暂不能判断薄弱点。':
     o.known<o.total?'还有 '+(o.total-o.known)+' 题未读取或结果未知。请先加载完整试卷，避免按部分题目分析。':
     '本卷没有错题、未答题或已识别的超时题，暂未发现需要优先复习的考点。';
    add(slot,'small',msg,'weakInfo');
    if(topics.length)topicRows(slot,topics);
    return;
   }
   const current=profile(),s=session();
   if(!s?.loaded||checking){
    add(slot,'small','正在核对本卷缓存…','weakInfo');return;
   }
   if(job){
    button(actions,'停止生成',()=>{job?.controller.abort();job=null;notice='已停止等待。已发送的请求可能产生费用。';repaint()},'halt');
    add(slot,'small','正在使用 '+job.name+' 整理复习建议…','weakInfo').setAttribute('role','status');
   }else{
    if(result){
     const b=button(actions,'复制清单',async()=>{
     const text=[result.idea,...result.plan.map((p,i)=>(i+1)+'. '+p.topic+'（第 '+p.numbers.join('、')+' 题）\n'+p.reason+'\n练习建议　'+p.practice)].join('\n\n');
     try{await navigator.clipboard.writeText(text);b.textContent='已复制'}
     catch{b.textContent='请直接选中文字复制'}
     },'subtle');
    }
    const runBtn=button(actions,result?'重新生成':o.consolidate?'生成巩固建议':'生成复习建议',run,'weakRun');
    runBtn.disabled=!current||saving;
    runBtn.title='调用当前模型一次，可能产生费用';
    const hint=cached?'复盘已缓存 · 查看不消耗额度，重新生成才会调用模型。':
     saving?'正在加密保存复盘…':(current?.name||'正在读取模型')+' · '+(result?'重新生成将':'生成时将')+'发送本卷统计及 '+cases.length+' 道题的文字摘要，可能产生费用。';
    add(slot,'small',hint,'weakInfo');
    if(s.disabled)add(slot,'small','自动缓存已关闭，本次复盘只保留在当前页面。','weakInfo weakWarn');
    if(s.indexFailed||s.review?.error)add(slot,'small',s.review?.error||'无法读取复盘缓存，请刷新页面后重试。','weakInfo weakWarn');
   }
   if(notice)add(slot,'small',notice,'weakInfo weakWarn').setAttribute('role','alert');
   if(result){
    add(slot,'div',result.idea,'weakIntro');
    const cards=add(slot,'div','','weakCards');
    result.plan.forEach((item,i)=>{
     const el=add(cards,'div','','weakCard'),heading=add(el,'div','','weakTitle');
     add(heading,'span',String(i+1).padStart(2,'0'),'weakRank');
     add(heading,'strong',item.topic);
     add(el,'p',item.reason);
     const task=add(el,'p','','weakPractice');
     add(task,'b','练法');task.append(item.practice);
     refs(el,item.numbers.map(n=>byNumber.get(n)));
    });
    const foot=add(slot,'div','','weakFooter');
    studyTokens.show(add(foot,'small'),(cached?'原请求 · ':'')+result.model+' · '+result.elapsed+' 秒',result.usage);
    add(foot,'small',o.consolidate?'本卷全部答对，以下练习仅供巩固。':'仅依据本套题，单题失误建议先复查。');
   }
   if(!result)topicRows(slot,topics.slice(0,3));
   const rest=result?topics:topics.slice(3);
   if(rest.length){
    const details=add(slot,'details');
    add(details,'summary',result?'查看考点统计（'+topics.length+'）':'其余 '+rest.length+' 个考点');
    details.open=detailsOpen;
    details.ontoggle=()=>{if(details.isConnected)detailsOpen=details.open};
    topicRows(details,rest);
   }
   add(slot,'small',o.consolidate?'按相对用时和全站正确率，选出最多 3 个考点供巩固。点题号回看原题。':'点题号回看原题。每题按一个主考点统计，缺少考点时按题型归类。慢表示答对但超时。','weakInfo');
  }
  async function run(){
   const s=session();
   if(job||saving||checking||!s?.loaded||!active()||!profile())return;
   if(result&&!confirm('重新生成会再次调用当前模型，成功后替换本卷复盘。继续吗？'))return;
   const stamp=identity(view,data);
   const {id,name}=profile(),controller=new AbortController(),start=performance.now();
   const request=job={controller,name};
   notice='';repaint();
   const valid=()=>job===request&&active()&&s===session()&&!controller.signal.aborted;
   try{
    const check=await chrome.runtime.sendMessage({action:'batchModel',profile:id});
    if(!valid())return;
    if(!check?.ready)throw Error(check?.error||'当前模型未配置完整，请先检查接口和密钥。');
    const reply=await send(id,payload(data,view),controller.signal);
    if(!valid())return;
    const parsed=validate(reply,data);
    const latest=summarize(view,target),now=identity(view,latest);
    if(now.score!==stamp.score||now.content!==stamp.content)throw Error('作答数据发生变化，本次结果未保存。');
    result={...parsed,model:parsed.model||name,elapsed:((performance.now()-start)/1000).toFixed(1)};
    detailsOpen=false;cached=false;job=null;repaint();
    await storeReview(s,stamp);
   }catch(error){
    if(valid())notice=studyCache.expired(error)?studyCache.refreshMessage:clip(error.message,190)||'复盘失败，请重试。';
   }finally{if(job===request){job=null;repaint()}}
  }
  return {mount,repaint,cacheChanged,busy:()=>!!job||saving,setVisible(open){
   toggle.hidden=!open;if(!open)slot=null;
   if(open&&session()?.review?.record){opened=true;toggle.setAttribute('aria-expanded','true')}
  },dispose(){discard();slot=data=null}};
 }
 return {create};
})();
