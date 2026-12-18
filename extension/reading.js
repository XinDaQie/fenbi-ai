const studyReading=(()=>{
 const fonts={'跟随粉笔':'','宋体':"'Times New Roman',SimSun,'宋体',serif",'微软雅黑':"'Microsoft YaHei',sans-serif",'仿宋':"'Times New Roman',FangSong,'仿宋',serif",'楷体':"'Times New Roman',KaiTi,'楷体',serif",'黑体':"SimHei,'黑体',sans-serif",'系统默认':'system-ui,sans-serif'};
 function normalize(value){
  const font=Object.hasOwn(fonts,value?.font)?value.font:'跟随粉笔',size=value?.size;
  return {font,size:Number.isInteger(size)&&size>=14&&size<=28?size:18};
 }
 function apply(el,values){const {font,size}=normalize(values);el.style.setProperty('--fs-family',fonts[font]);el.style.setProperty('--fs-size',size+'px')}
 return {fonts,normalize,apply,async load(){return normalize((await chrome.storage.local.get('studyReading')).studyReading)}};
})();

if(location.protocol==='https:'){
 const scope='.ti-container,.question-choice-container,.material-content,app-materials';
 let hide=true,reading,active=false;
 function sync(){
  const root=document.documentElement;if(!root)return;
  const exercise=location.pathname.startsWith('/ti/exam/exercise/');
  active=exercise||/^\/ti\/view\/questions\/solution\/?$/.test(location.pathname)||location.pathname.startsWith('/ti/exam/solution/');
  root.classList.toggle('fs-exercise',exercise&&hide);
  root.toggleAttribute('data-lite-reading',active&&!!reading);
  root.toggleAttribute('data-lite-font',active&&!!studyReading.fonts[reading?.font]);
  if(active&&reading)studyReading.apply(root,reading);
  else for(const name of ['--fs-family','--fs-size'])root.style.removeProperty(name);
 }
 sync();if(!document.documentElement){const init=new MutationObserver(()=>{if(document.documentElement){sync();init.disconnect()}});init.observe(document,{childList:true})}
 window.addEventListener('popstate',sync);window.navigation?.addEventListener('currententrychange',sync);
 chrome.storage.local.get(['hideTimer','studyReading']).then(p=>{hide=p.hideTimer!==false;reading=studyReading.normalize(p.studyReading);sync()});
 chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!('hideTimer' in changes||'studyReading' in changes))return;
  if(changes.hideTimer)hide=changes.hideTimer.newValue!==false;
  if(changes.studyReading)reading=studyReading.normalize(changes.studyReading.newValue);
  sync();
 });
 // Native lazy loading keeps URLs intact for inline display and batch analysis.
 function prepare(img){
  if(!img.closest(scope)||img.loading==='eager'||(img.complete&&img.naturalWidth))return;
  img.decoding='async';img.loading='lazy';
 }
 new MutationObserver(records=>{
  if(!active)return;
  for(const record of records)for(const node of record.addedNodes){
   if(node.nodeType!==1||node.localName.startsWith('fenbi-')||node.localName.startsWith('app-draft'))continue;
   if(node.localName==='img')prepare(node);
   else if(node.childElementCount)for(const img of node.querySelectorAll('img'))prepare(img);
  }
 }).observe(document,{childList:true,subtree:true});
}
