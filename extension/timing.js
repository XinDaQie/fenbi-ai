const studyTiming=(()=>{
 const valid=n=>Number.isInteger(n)&&n>=1&&n<=3600;
 const words=text=>[...new Set(String(text||'').split(/[\s,，、;；]+/).filter(Boolean))];
 function normalize(value){
  if(Array.isArray(value?.rules))return {rules:value.rules.filter(r=>valid(r?.seconds)&&typeof r.names==='string'&&words(r.names).length),fallback:valid(value.fallback)?value.fallback:60};
  // Preserve previous per-category targets, including custom values.
  const rules=[];
  for(const [name,n] of Object.entries({'数量关系':90,'资料分析':90,'判断推理':60})){
   const seconds=valid(value?.[name])?value[name]:n,group=rules.find(r=>r.seconds===seconds);
   if(group)group.names+='、'+name;else rules.push({names:name,seconds});
  }
  return {rules,fallback:valid(value?.其他题型)?value.其他题型:60};
 }
 function limit(settings,name){
  const label=name.replace(/\s/g,'').toLowerCase();
  return settings.rules.find(r=>words(r.names).some(word=>label.includes(word.toLowerCase())))?.seconds??settings.fallback;
 }
 return {words,normalize,limit,defaults:normalize(),async load(){return normalize((await chrome.storage.local.get('studySeconds')).studySeconds)}};
})();
const studyTokens=(()=>{
 const format=new Intl.NumberFormat('zh-CN');
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 function label(usage){
  if(valid(usage?.total))return '消耗 '+format.format(usage.total)+' Tokens';
  // Partial counts must never be presented as the total.
  if(valid(usage?.input))return '输入消耗 '+format.format(usage.input)+' Tokens';
  if(valid(usage?.output))return '输出消耗 '+format.format(usage.output)+' Tokens';
  return usage===undefined?'Token 未记录':'Token 未返回';
 }
 function show(el,prefix,usage){
  const details=[];
  for(const [key,name] of [['input','输入'],['cached','其中缓存命中'],['output','输出'],['reasoning','其中推理']]){
   if(valid(usage?.[key]))details.push(name+' '+format.format(usage[key]));
  }
  el.title=details.join(' · ');
  el.textContent=[prefix,label(usage)].filter(Boolean).join(' · ');
 }
 function error(message,usage){
  return Error(usage===undefined?message:message+' · '+label(usage));
 }
 return {show,error};
})();
const studyBatch={
 async load(){
  const {batchConcurrency:n}=await chrome.storage.local.get('batchConcurrency').catch(()=>({}));
  return Number.isInteger(n)&&n>=1&&n<=10?n:3;
 }
};
const studyDemo={
 defaultPrompt:'请结合本题和已发送的追问生成可播放的动画，从已知条件分步演示到结果。立体题展示折叠、拼合或转动观察的过程，平面题演示关键变化。需要对比时可增加切换按钮。核对题干和选项，说明尽量简短。',
 normalize(text){
  return typeof text==='string'&&text.trim()?text.trim().slice(0,1200):this.defaultPrompt;
 },
 async load(){
  return this.normalize((await chrome.storage.local.get('demoPrompt')).demoPrompt);
 },
 async save(value){
  const text=value.trim();
  if(!text||text.length>1200)throw Error('请输入 1 到 1200 字。');
  if(/\bsk-[\w-]{10,}|bearer\s+\S+|-----BEGIN .*PRIVATE KEY|(?:api[_-]?key|access_token)\s*[:=]/i.test(text)){
   throw Error('提示词可能包含密钥，请移除后再保存。');
  }
  if(text===this.defaultPrompt)await chrome.storage.local.remove('demoPrompt');
  else await chrome.storage.local.set({demoPrompt:text});
  return text;
 }
};
const studyWeb={
 key:id=>'studyWeb:'+id,
 async get(id){const key=this.key(id);return (await chrome.storage.local.get(key))[key]===true},
 set(id,on){return chrome.storage.local.set({[this.key(id)]:on===true})}
};
const studyProfiles=(()=>{
 function normalize(value){
  const list=[{id:'default',name:value?.list?.find(p=>p.id==='default')?.name||'默认接口'},...(value?.list||[]).filter(p=>/^[a-f0-9]{32}$/.test(p.id))];
  return {list,active:list.some(p=>p.id===value?.active)?value.active:'default'};
 }
 return {normalize,async load(){return normalize((await chrome.storage.local.get('studyProfiles')).studyProfiles)},save:studyProfiles=>chrome.storage.local.set({studyProfiles})};
})();
