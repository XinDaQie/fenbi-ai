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
const studyBatch={
 async load(){
  const {batchConcurrency:n}=await chrome.storage.local.get('batchConcurrency').catch(()=>({}));
  return Number.isInteger(n)&&n>=1&&n<=10?n:3;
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
