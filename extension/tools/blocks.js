
'use strict';const $=s=>document.querySelector(s),cv=$('canvas'),ctx=cv.getContext('2d'),colors=['#487ff2','#ff994a','#22b89a','#a076e5','#e45d83','#e9bd37','#46b6e4'],dirs=[[1,0,0],[0,1,0],[0,0,1]],sum=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),key=p=>p.join(','),all=()=>parts.flatMap(p=>p.cells),cur=()=>parts.find(p=>p.id===sel),color=p=>colors[(p.id-1)%colors.length];
let parts=[],sel=0,next=1,mode='move',historyStack=[],yaw,pitch,center,zoom,base,W,H,pan,faces=[],drag,timer;
const shape=new URLSearchParams(location.search).get('shape')==='1';
if(shape){
 document.body.classList.add('shape');document.title='方块搭建 · 粉笔精读';$('header strong').textContent='方块搭建';
 $('#cellGroup').append($('#floating'));
 $('#floating').textContent='悬空方块';
 cv.setAttribute('aria-label','方块搭建画布');$('#views').hidden=false;
 for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>fit(button.dataset.view);
}
function viewState(name){
 if(shape)for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===name);
}
function msg(t){$('#notice').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#notice').textContent='',2300)}
function save(){historyStack.push(JSON.stringify([parts,sel,next]));if(historyStack.length>100)historyStack.shift()}
let selectedCell=-1;
const levels=[0,0,2];
function reset(sample){
 levels.splice(0,3,0,0,2);
 if(next>1)save();
 parts=!sample?[]:shape?[{id:1,cells:[[0,0,0]]}]:[
  {id:1,cells:[[0,0,0],[0,1,0],[0,0,1],[0,1,1],[1,0,0],[1,1,0]]},
  {id:2,cells:[[4,0,0],[4,1,0],[4,0,1],[4,1,1],[3,0,1],[3,1,1]]}
 ];
 next=parts.length+1;sel=parts.length;mode=shape?'add':'move';fit();ui();
}
function fit(view='free'){
 const previous=center&&{yaw,pitch,center,zoom,base,pan};hover=null;
 viewState(view);yaw=view==='side'?-Math.PI/2:view==='free' ? .57:0;
 pitch=view==='top'?Math.PI/2:view==='free' ? .52:0;
 pan=[0,0];zoom=1;
 let a=all();if(!a.length)a=[[0,0,0]];const span=[];
 center=dirs.map((_,i)=>{const vs=a.map(c=>c[i]),l=Math.min(...vs),r=Math.max(...vs);span.push(r-l+1);return (l+r)/2});
 const [x,y,z]=span,w=Math.abs(Math.cos(yaw))*x+Math.abs(Math.sin(yaw))*y,
  h=Math.cos(pitch)*z+Math.sin(pitch)*(Math.abs(Math.sin(yaw))*x+Math.abs(Math.cos(yaw))*y);
 base=Math.min(110,Math.max(100,W-inset-42)/(w+.4),Math.max(100,H-145)/(h+.4));
 animate(previous?{camera:previous}:null);draw();
}
const flags=p=>p.cells.map((_,i)=>!!p.black?.[i]),countBlack=p=>p?.black?.filter(Boolean).length||0;
const icons={
 floating:'M12 2 4 6v8l8 4 8-4V6zM4 6l8 4 8-4M12 10v8M4 21h3m3 0h4m3 0h3',
 projection:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
 plusCell:'M4 12h16M12 4v16',minusCell:'M4 12h16',mark:'M4 16 16 4l4 4L8 20H4zM14 6l4 4',erase:'M3 14 14 3l7 7-10 10H9zM8 9l7 7M11 20h10',
 add:'M12 2 3 7v10l9 5 3-2M3 7l9 5 9-5-9-5M12 12v10M16 15h6M19 12v6',del:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
 merge:'M3 4h8v6h3v4h-3v6H3zM14 4h7v16h-7',mono:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 3v18M8 5v14M5 7v10'
};
for(const b of document.querySelectorAll('nav button')){
 const title=b.textContent;b.title=title;b.setAttribute('aria-label',title);
 b.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[b.id]}"/></svg><span>${title}</span>`;
 if(b.dataset.mode)b.onclick=()=>{mode=b.dataset.mode;ui()};
}
let mono=false,seeThrough=false;
$('#projection').onclick=()=>{
 seeThrough=!seeThrough;$('#projection').setAttribute('aria-pressed',seeThrough);draw();
};
$('#mono').onclick=()=>{mono=!mono;$('#mono').setAttribute('aria-pressed',mono);ui()};
$('#erase').onclick=()=>{save();cur().black=[];ui()};
function ui(){
 const p=cur();$('#erase').disabled=!countBlack(p);$('#undo').disabled=!historyStack.length;$('#del').disabled=!p;$('#merge').disabled=parts.length<2;
 const list=$('#list');const scroll=list.scrollLeft;
 list.innerHTML=parts.map(q=>`<button data-id="${q.id}" aria-pressed="${q===p}" class="${q===p?'chosen':''}" title="${q.cells.length} 格，已标记 ${countBlack(q)} 格"><i style="--c:${color(q)}"></i>零件 ${q.id}</button>`).join('');
 list.scrollLeft=scroll;
 const selected=list.querySelector('.chosen');
 if(selected&&(selected.offsetLeft<scroll||selected.offsetLeft+selected.offsetWidth>scroll+list.clientWidth))list.scrollLeft=selected.offsetLeft-12;
 for(const b of document.querySelectorAll('nav [data-mode]')){
  b.classList.toggle('on',mode===b.dataset.mode);b.setAttribute('aria-pressed',mode===b.dataset.mode);
 }
 if(!shape||mode!=='move'||!p?.cells[selectedCell])selectedCell=-1;
 const lift=selectedCell>=0;
 $('#plane').hidden=mode!=='float'&&!lift;
 $('#plane').classList.toggle('lift',lift);
 if(lift)$('#level').textContent='高度 '+p.cells[selectedCell][2];
 for(const [id,label,symbol,alt] of [['#lower','下移','−','减一格'],['#higher','上移','＋','加一格']]){
  $(id).textContent=lift?label:symbol;$(id).setAttribute('aria-label',lift?label:alt);
 }
 $('#turn').hidden=shape||!p||mode!=='move';
 $('#stats').textContent=shape?`${all().length} 个方块`:`${parts.length} 个零件　·　${all().length} 格`;
 if(shape)$('#hint').textContent=p&&mode==='move'?'拖动方块移动 · 点选方块调高度':p?'拖动空白旋转视角 · 滚轮缩放':'点击画布放置第一个方块';draw();
}
function allowed(cells){const used=new Set(parts.filter(q=>q.id!==sel).flatMap(q=>q.cells.map(key)));return cells.every(c=>!used.has(key(c)))}
function change(cells,turn){
 if(!allowed(cells)){turns.length=0;return msg('位置被占用，请先移开零件')}
 const p=cur();save();animate({p,start:p.cells,turn});p.cells=cells;ui();
}
// Keep the part centered as far as the integer grid permits.
const turns=[];
let turnPreview=null;
function rotation(p,i){
 const u=(i+1)%3,v=(i+2)%3;
 const pivot=dirs.map((_,j)=>{const a=p.cells.map(c=>c[j]);return (Math.min(...a)+Math.max(...a))/2});
 const mixed=!Number.isInteger(pivot[u]+pivot[v]);
 const offsetU=mixed?Math.min(...p.cells.map(c=>c[u]))+Math.max(...p.cells.map(c=>c[v])):pivot[u]+pivot[v];
 const offsetV=mixed?Math.min(...p.cells.map(c=>c[v]))-Math.min(...p.cells.map(c=>c[u])):pivot[v]-pivot[u];
 const cells=p.cells.map(c=>{const d=c.slice();d[u]=offsetU-c[v];d[v]=offsetV+c[u];return d});
 // With unequal side parities the grid-aligned pivot is half a cell off center.
 pivot[u]=(offsetU-offsetV)/2;pivot[v]=(offsetU+offsetV)/2;
 return {cells,turn:{u,v,pivot,i}};
}
function rotatePart(i){
 if(motion?.turn&&cur()===motion.p){turns.push(i);return}
 if(motion&&motion.p!==cur())turns.length=0;
 const p=cur();if(!p)return;
 const {cells,turn}=rotation(p,i);change(cells,turn);
}
function hideTurnPreview(){
 if(!turnPreview)return;
 turnPreview=null;repaint();
}
function bindPreview(button,plan,apply){
 function preview(){
  const p=cur();if(!p||mode!=='move'||drag||turnPreview?.button===button)return;
  const next=plan(p);if(!next)return;
  turnPreview={...next,button,p,start:p.cells,time:performance.now()};repaint();
 }
 button.onpointerenter=button.onpointerdown=preview;
 button.onfocus=()=>{if(button.matches(':focus-visible'))preview()};
 button.onpointerleave=button.onpointercancel=button.onblur=()=>{if(turnPreview?.button===button)hideTurnPreview()};
 button.onclick=()=>{hideTurnPreview();apply()};
}
for(const b of document.querySelectorAll('[data-axis]')){
 const i=Number(b.dataset.axis);
 bindPreview(b,p=>{
  if(shape)return;
  const plan=rotation(p,i);return {...plan,blocked:!allowed(plan.cells)};
 },()=>rotatePart(i));
}
// Preview and commit use the very same grid translation and collision test.
function liftPlan(p,step){
 const index=shape?selectedCell:null;
 if(shape&&!p.cells[index])return;
 const cells=p.cells.map((a,j)=>index==null||j===index?sum(a,[0,0,step]):a);
 const blocked=!allowed(cells)||shape&&p.cells.some((c,j)=>j!==index&&key(c)===key(cells[index]));
 return {step,index,cells,blocked};
}
for(const [id,step] of shape?[['#lower',-1],['#higher',1]]:[['#up',1],['#down',-1]]){
 bindPreview($(id),p=>liftPlan(p,step),()=>{
  const p=cur();if(!p||mode!=='move'||drag)return;
  const plan=liftPlan(p,step);if(!plan)return;
  if(!shape)return change(plan.cells);
  if(plan.blocked)return msg('这一格已有方块');
  const start=p.cells;save();p.cells=plan.cells;
  animate({p,start,index:plan.index});ui();
 });
}
for(const [id,step] of [['#lower',-1],['#higher',1]]){
 const lift=$(id).onclick;
 $(id).onclick=()=>{
  if(mode==='float'){levels[planeAxis()]+=step;draw();return}
  lift?.();
 };
}
$('#list').onclick=e=>{const b=e.target.closest('button');if(b){sel=+b.dataset.id;mode='move';ui()}};
$('#add').onclick=()=>{let a=all(),x=a.length?Math.max(...a.map(c=>c[0]))+2:0;save();sel=next++;parts.push({id:sel,cells:[[x,0,0]]});mode='add';fit();ui()};function remove(){parts=parts.filter(q=>q.id!==sel);sel=parts.at(-1)?.id||0;if(!sel)mode=shape?'add':'move'}
$('#del').onclick=()=>{save();remove();ui()};$('#undo').onclick=()=>{animate(null);[parts,sel,next]=JSON.parse(historyStack.pop());ui()};$('#demo').onclick=()=>reset(true);$('#clearAll').onclick=()=>reset(false);$('#fit').onclick=()=>fit();
$('#merge').onclick=()=>{let a=all(),todo=[a[0]],left=new Set(a.map(key));left.delete(key(a[0]));for(let c of todo)for(let d of dirs)for(let k of [-1,1]){let n=sum(c,mul(d,k));if(left.delete(key(n)))todo.push(n)}if(left.size)return msg('请让所有方格通过面相连');save();parts=[{id:sel,cells:a,black:parts.flatMap(flags)}];ui();msg('已合并，可撤销恢复分件')};
