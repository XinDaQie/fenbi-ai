// Shared by the settings page and the closed shadow root on solution pages.
const studyCache=(()=>{
 const refreshMessage='插件连接已失效，请刷新当前页面。';
 let invalid=false,probe;
 function expired(error){
  if(invalid)return true;
  try{invalid=!chrome.runtime?.id||/^extension context invalidated\.?$/i.test(String(error?.message||error||'').trim())}
  catch{invalid=true}
  return invalid;
 }
 // One failed call should not permanently disable the whole page. Check the
 // extension itself, independently of the selected model and native helper.
 function verify(){
  if(!probe)probe=(async()=>{
   try{
    const result=await chrome.runtime.sendMessage({action:'studyPing'});
    if(result?.ok&&chrome.runtime.id)invalid=false;
   }catch{/* Only a fresh page can reconnect a genuinely invalid context. */}
   return !invalid;
  })().finally(()=>{probe=null});
  return probe;
 }
 async function send(action,params={},retry=true){
  if(expired())throw Error(refreshMessage);
  let result,failure;
  try{
   // sendMessage can throw synchronously, before it returns a promise.
   result=await chrome.runtime.sendMessage({action,...params});
  }catch(e){failure=e}
  if((failure||!result||result.error)&&expired(failure||result?.error)){
   if(!await verify())throw Error(refreshMessage);
   // Retry reads once. Never replay a write or deletion automatically.
   if(retry&&['cacheRead','cacheIndex','cacheList','cacheInfo'].includes(action))return send(action,params,false);
   throw Error('缓存连接刚刚恢复，请重试。');
  }
  if(!result||result.error)throw Error(result?.error||'无法连接缓存助手，请重新加载插件。');
  return result;
 }
 function size(bytes){
  if(bytes<1024)return bytes+' B';
  if(bytes<1048576)return (bytes/1024).toFixed(1)+' KB';
  return (bytes/1048576).toFixed(2)+' MB';
 }
 async function list(settings=false){
  const action=settings?'cacheInfo':'cacheList',result=await send(action);
  const items=new Map();
  for(let page=result,offset=0;;){
   if(!Array.isArray(page.papers))throw Error('请运行 Setup.cmd 更新缓存助手。');
   for(const item of page.papers)items.set(item.id,item);
   offset+=page.papers.length;
   if(!page.papers.length||offset>=page.total)break;
   page=await send(action,{offset});
  }
  return {...result,papers:[...items.values()]};
 }
 const pages=new WeakMap(),perPage=5;
 function rows(container,papers,remove,canOpen){
  const pref=pages.get(container)||{page:0,query:''};pages.set(container,pref);
  if(!papers.length){pref.page=0;pref.query=''}
  container.replaceChildren();
  function node(parent,tag,cls,text=''){
   const el=document.createElement(tag);el.className=cls;el.textContent=text;
   if(tag==='button')el.type='button';
   parent.append(el);return el;
  }
  const search=node(container,'input','paperSearch');
  search.type='search';search.placeholder='搜索试卷或练习';search.setAttribute('aria-label',search.placeholder);
  search.value=pref.query;search.hidden=papers.length<=perPage&&!pref.query;
  const list=node(container,'div','paperEntries'),pager=node(container,'div','paperPager');
  const prev=node(pager,'button','','上一页'),label=node(pager,'span',''),next=node(pager,'button','','下一页');
  label.setAttribute('aria-live','polite');
  function render(){
   const term=pref.query.trim().toLowerCase();
   const matches=term?papers.filter(p=>p.title?.toLowerCase().includes(term)):papers;
   const count=Math.ceil(matches.length/perPage);
   pref.page=Math.max(0,Math.min(pref.page,count-1));
   prev.disabled=pref.page===0;next.disabled=pref.page+1>=count;
   pager.hidden=count<=1;label.textContent=(pref.page+1)+' / '+count;
   list.replaceChildren();
   if(!matches.length){node(list,'small','paperEmpty',term?'没有匹配的试卷':'暂无缓存');return}
   for(const item of matches.slice(pref.page*perPage,(pref.page+1)*perPage)){
    const row=node(list,'div','paperRow'),link=node(row,'a','paperLink');
    link.title=item.title||'无法读取的试卷';
    node(link,'span','paperTitle',link.title);
    if(/^https:\/\/spa\.fenbi\.com\/ti\/(?:exam\/solution\/|view\/questions\/solution\?questionIds=)/.test(item.url)){
     // Fenbi's solution header calls history.back(). A fresh tab has no
     // previous entry. Let the browser navigate normally, including Ctrl+click.
     link.href=item.url+'#study-cache';link.target='_self';link.rel='noopener noreferrer';
     if(canOpen)link.onclick=e=>{
      if(e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      if(!canOpen(item))e.preventDefault();
     };
    }
    const meta=node(link,'small','paperMeta');
    node(meta,'span','paperCount',item.count+' 题');
    const date=new Date(item.updated);
    if(item.count&&Number.isFinite(+date)){
     const digits=n=>String(n).padStart(2,'0');
     const stamp=date.getFullYear()+'-'+digits(date.getMonth()+1)+'-'+digits(date.getDate())+' '+digits(date.getHours())+':'+digits(date.getMinutes());
     node(meta,'time','',stamp).dateTime=date.toISOString();
    }
    if(remove){
     const del=node(row,'button','paperDelete','删除');
     del.setAttribute('aria-label','删除缓存 '+link.title);del.onclick=()=>remove(item);
    }
   }
  }
  search.oninput=()=>{pref.query=search.value;pref.page=0;render()};
  prev.onclick=()=>{pref.page--;render()};next.onclick=()=>{pref.page++;render()};
  render();
 }
 const css=`.paperList{font:14px/1.55 'Microsoft YaHei',sans-serif;color:#233f49;min-width:0}
.paperList [hidden]{display:none!important}
.paperList .paperSearch{display:block;width:100%;box-sizing:border-box;padding:7px 10px;background:#f8fafb;border:1px solid #dce6e9;border-radius:8px;font:inherit;font-size:13px;color:inherit;margin:0 0 7px}
.paperList .paperSearch:focus{outline:2px solid #4c988d;outline-offset:-1px}
.paperList .paperRow{display:flex;gap:8px;align-items:center;padding:10px 9px;border-radius:9px}
.paperList .paperRow:hover,.paperList .paperRow:focus-within{background:#f1f8f6}
.paperList .paperLink{display:block;min-width:0;flex:1;text-decoration:none;color:#205455;line-height:1.5}
.paperList .paperLink[href]:hover{color:#007666}
.paperList .paperTitle{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:14px;font-weight:600}
.paperList .paperMeta{display:flex;align-items:center;gap:9px;margin-top:4px;font:12px/1.5 'Segoe UI','Microsoft YaHei',sans-serif;color:#667d85;font-variant-numeric:tabular-nums}
.paperList .paperCount{padding:1px 7px;border-radius:5px;color:#147163;background:#e7f4f1}
.paperList .paperEmpty{display:block;text-align:center;padding:21px 0;font-size:13px;color:#637780}
.paperList .paperPager{display:flex;align-items:center;justify-content:center;gap:15px;padding:10px 0 4px;border-top:1px solid #e6edef;color:#5e757c;font-size:13px;font-variant-numeric:tabular-nums}
.paperList button{margin:0;padding:4px 9px;font:inherit;font-size:12px;line-height:20px;border:1px solid #d6e4e5;color:#17685c;background:white;border-radius:7px;cursor:pointer}
.paperList button:hover:enabled{background:#eaf5f2}
.paperList button:disabled{opacity:.45;cursor:default}
.paperList .paperDelete{color:#9f4941;background:transparent;border-color:transparent}
.paperList .paperDelete:hover:enabled{background:#fcece9}`;
 return {send,list,rows,size,css,expired,verify,refreshMessage};
})();
