// The toolbar shares one layout for in-page panels and standalone tools.
// An extension reload can invalidate an already open tab. In that case
// storage calls throw synchronously, before they can return a promise.
async function liteRailPreference(key,value){
 try{
  if(!chrome.runtime.id)return;
  if(value===undefined)return (await chrome.storage.local.get(key))[key];
  await chrome.storage.local.set({[key]:value});
 }catch{/* The rail still works locally until the page is refreshed. */}
}
function mountLiteToolbox(root){
 const style=document.createElement('style');
 style.textContent=`
 .kit{position:fixed;right:0;top:16vh;display:flex;flex-direction:column;gap:3px;max-height:78vh;overflow:auto;scrollbar-width:none;overscroll-behavior:contain;padding:5px;pointer-events:auto;border:1px solid #d7e4e6;border-right:0;border-radius:13px 0 0 13px;background:#fff;box-shadow:0 4px 16px #1c384214}
 .kit button{display:flex;align-items:center;flex:none;justify-content:center;width:32px;height:32px;padding:0;white-space:nowrap;border-radius:8px;background:transparent;color:#294554;font:500 13px/1.25 'Microsoft YaHei',sans-serif}
 .kit svg{width:17px;height:17px;flex:none;fill:none;stroke:var(--accent,#167264);stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
 .kit .batchToggle{--accent:#3e6eae}.kit .blocks{--accent:#8061a9}.kit .notes{--accent:#aa642d}.kit .cube{--accent:#137b94}.kit .shape{--accent:#5967bc}
 .kit .settings{--accent:#506b7e}
 .kit :is(.cacheToggle,.blocks,.settings){position:relative;margin-top:8px}
 .kit :is(.cacheToggle,.blocks,.settings):before{content:'';position:absolute;left:4px;right:4px;top:-6px;border-top:1px solid #dce6eb}
 .kit button:hover{background:#eff5f6}.kit button:focus-visible{outline:2px solid #328978;outline-offset:-2px}
 .kit button[aria-expanded=true]{color:#0d6155;background:#e2f3ef}.kit .batchToggle[aria-expanded=true]{background:#e8f1fc;color:#245383}
 .kit .running{justify-content:center;font:600 12px/1.2 'Segoe UI',sans-serif;color:#28588b;background:#edf5ff}.kit .running::after{background:#4b86be}
 .kit button span{position:fixed;z-index:2;pointer-events:none;opacity:0;visibility:hidden;transform:translateX(-10px);background:#253d49;color:#fff;padding:6px 10px;border-radius:7px;font:500 12px/17px 'Microsoft YaHei',sans-serif;box-shadow:0 3px 10px #1938461a}
 .kit button:is(:hover,:focus-visible) span{opacity:1;visibility:visible;transform:translateX(0)}
 .kit.slim{padding:4px 1px}.kit.slim button{width:24px;height:30px}
 .kit button span{right:var(--tools-offset,51px)}
 .kit.edge{top:calc(50vh - 22px)}.kit.edge.open{top:68px;bottom:68px;height:fit-content;margin-block:auto;max-height:max(44px,calc(100vh - 136px))}.kit.edge.open button span{right:51px}
 .kit.open .handle{align-self:stretch;width:auto;height:24px;border-radius:7px;background:#edf4f5}
 .kit .handle{display:grid;place-items:center;color:#28675f}
 .kit .handle::before{content:'';width:6px;height:6px;box-sizing:content-box;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateX(2px) rotate(135deg)}
 .kit.open .handle::before{transform:translateX(-2px) rotate(-45deg)}
 .kit:not(.open){padding:0;border-radius:9px 0 0 9px;background:#e3f1ef;border-color:#cbdedc;box-shadow:0 2px 7px #19384614}
 .kit:not(.open) button:not(.handle){display:none}
 .kit:not(.open) .handle{width:20px;height:40px;border-radius:inherit}
 .kit.edge:not(.open) .handle{width:15px;height:42px}
 .kit .handle:hover{background:#d6ebe6;color:#12574f}
 @media(prefers-reduced-motion:no-preference){.kit button{transition:background-color .16s,color .16s}.kit button span{transition:transform .17s ease-out,opacity .14s,visibility .17s}}`;
 const rail=document.createElement('div');rail.className='kit';rail.setAttribute('role','group');rail.setAttribute('aria-label','学习工具');root.prepend(style,rail);
 const handle=document.createElement('button');handle.className='handle';handle.type='button';rail.append(handle);
 function expand(on){
  rail.classList.toggle('open',on);
  handle.setAttribute('aria-expanded',String(on));handle.setAttribute('aria-label',on?'收起学习工具':'展开学习工具');
 }
 let manual=false,touched=false;
 const narrow=()=>rail.classList.contains('edge');
 handle.onclick=()=>{
  const opening=!rail.classList.contains('open');
  if(!narrow()){
   touched=true;manual=!opening;
   liteRailPreference('liteToolsCollapsed',manual);
  }
  expand(opening);
 };
 expand(true);
 liteRailPreference('liteToolsCollapsed').then(collapsed=>{
  if(touched)return;
  manual=collapsed===true;
  if(!narrow())expand(!manual);
 }).catch(()=>{});
 function dismiss(){if(narrow()&&rail.classList.contains('open'))expand(false)}
 root.addEventListener('click',e=>{if(!handle.contains(e.target))dismiss()},true);
 function icon(b,path){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');line.setAttribute('d',path);svg.append(line);
  const label=document.createElement('span');label.textContent=b.textContent;b.setAttribute('aria-label',b.textContent);b.replaceChildren(svg,label);return label;
 }
 function launch(name,cls,action,path){
  const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=name;icon(b,path);rail.append(b);
  // The rail may collapse during click capture, before the button handler runs.
  let press;
  if(action==='addNote')b.onpointerdown=e=>{
   const rect=b.getBoundingClientRect();
   press={x:e.screenX,y:e.screenY,dx:rect.left-e.clientX,dy:rect.top-e.clientY};
  };
  b.onclick=async e=>{
   if(!e.isTrusted)return;
   try{
    const anchor=e.detail?press:null;press=null;
    const result=await chrome.runtime.sendMessage(action==='openSettings'?{action}:
     {action,anchor,width:screen.availWidth,height:screen.availHeight,left:screen.availLeft,top:screen.availTop});
    if(!result?.ok)throw Error();
   }catch{alert(`未能打开${name}，请刷新页面后重试。`)}
  };
 }
 return {rail,icon,dismiss,addWindows(){
  launch('添加笔记','notes','addNote','M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 0v18m3-13h5m-5 4h3');
  launch('立体拼合','blocks','openBlocks','M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12l9-5M3 7l9 5');
  launch('六面体','cube','openCube','M8 2h6v6h6v6h-6v6H8v-6H2V8h6zM8 8h6v6H8z');
  launch('方块搭建','shape','openShape','M9 2h6q1 0 1 1v6q0 1-1 1H9q-1 0-1-1V3q0-1 1-1ZM3.5 13h6q1 0 1 1v6q0 1-1 1h-6q-1 0-1-1v-6q0-1 1-1ZM14.5 13h6q1 0 1 1v6q0 1-1 1h-6q-1 0-1-1v-6q0-1 1-1Z');
  launch('设置','settings','openSettings','M19.6 10.1 21.9 10.4 21.9 13.6 19.6 13.9 18.7 16 20.1 17.9 17.9 20.1 16 18.7 13.9 19.6 13.6 21.9 10.4 21.9 10.1 19.6 8 18.7 6.1 20.1 3.9 17.9 5.3 16 4.4 13.9 2.1 13.6 2.1 10.4 4.4 10.1 5.3 8 3.9 6.1 6.1 3.9 8 5.3 10.1 4.4 10.4 2.1 13.6 2.1 13.9 4.4 16 5.3 17.9 3.9 20.1 6.1 18.7 8ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z');
 },align(gap){
  const layout=gap>=43?'icons':gap>=27?'slim':'edge';
  if(rail.classList.contains(layout))return;
  rail.className='kit '+layout;expand(!narrow()&&!manual);
  root.host.style.setProperty('--tools-offset',(gap>=43?51:gap>=27?35:23)+'px');
 }};
}
