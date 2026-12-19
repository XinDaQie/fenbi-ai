'use strict';
const $=id=>document.getElementById(id),size=512,historyStack=[],faces=[];
let current,erase=false,stroke=null,orbit=null,yaw=-32,pitch=-24;
let editing=false,valid=true,progress=1,frame=0,layout,destination=1,paused=false;
function orient(ease=false){
 const elevation=Math.sin(-pitch*Math.PI/180);
 $('cube').style.setProperty('--ground-alpha',progress===1?Math.max(0,Math.min(1,(elevation-.02)/.32)):0);
 $('cube').classList.toggle('ease',ease);
 $('cube').style.transform=`rotateX(${pitch}deg) rotateY(${yaw}deg)`;
}
function select(face){
 current=face;$('selected').textContent=`当前面 · ${face.name}`;
 for(const f of faces)f.side.classList.toggle('active',f===face);
}
function save(f){
 historyStack.push({f,pixels:f.ctx.getImageData(0,0,size,size)});
 if(historyStack.length>32)historyStack.shift();$('undo').disabled=false;
}
function paint(e){
 if(!stroke||stroke.id!==e.pointerId)return;
 const {f,prev}=stroke,ctx=f.ctx;
 // The browser inverse-transforms pointer offsets into the canvas's own plane.
 const x=e.offsetX*size/f.side.clientWidth,y=e.offsetY*size/f.side.clientHeight;
 ctx.globalCompositeOperation=erase?'destination-out':'source-over';ctx.lineWidth=erase?56:10;ctx.lineCap='round';ctx.strokeStyle='#172d42';
 ctx.beginPath();ctx.moveTo(...(prev||[x-.01,y]));ctx.lineTo(x,y);ctx.stroke();stroke.prev=[x,y];
}
const faceTypes=[
 ['前',[0,0,1],[1,0,0],'#fff'],['左',[-1,0,0],[0,0,1],'#eef3f8'],['右',[1,0,0],[0,0,-1],'#e3ebf3'],
 ['后',[0,0,-1],[-1,0,0],'#fff'],['上',[0,-1,0],[1,0,0],'#f6fafc'],['下',[0,1,0],[1,0,0],'#ecf1f8']
];
for(const [name,normal,right,paper] of faceTypes){
 const side=document.createElement('canvas');side.width=side.height=size;
 side.className='face';side.setAttribute('aria-label',name+'面');side.style.setProperty('--paper',paper);$('cube').append(side);
 const f={name,side,normal,right,ctx:side.getContext('2d',{willReadFrequently:true})};faces.push(f);
 side.onpointerdown=e=>{
  if(stroke||orbit||frame||e.button)return;e.stopPropagation();
  select(f);save(f);side.setPointerCapture(e.pointerId);
  stroke={id:e.pointerId,f};paint(e);
 };
 side.onpointermove=paint;
 side.onlostpointercapture=e=>{if(stroke?.id===e.pointerId)stroke=null};
}
$('undo').onclick=()=>{
 if(stroke||orbit)return;
 const entry=historyStack.pop();if(!entry)return;
 const {f,pixels}=entry;f.ctx.putImageData(pixels,0,0);select(f);
 $('undo').disabled=!historyStack.length;
};
$('clear').onclick=()=>{save(current);current.ctx.clearRect(0,0,size,size);};
for(const id of ['pen','erase'])$(id).onclick=()=>{
 erase=id==='erase';
 $('pen').setAttribute('aria-pressed',!erase);$('erase').setAttribute('aria-pressed',erase);
 $('cube').classList.toggle('erasing',erase);
};
const stage=$('stage');
stage.onpointerdown=e=>{
 if(orbit||stroke||frame||e.button)return;stage.setPointerCapture(e.pointerId);orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
};
stage.onpointermove=e=>{
 if(orbit?.id!==e.pointerId)return;
 yaw=orbit.yaw+(e.clientX-orbit.x)*.65;pitch=Math.max(-90,Math.min(90,orbit.pitch-(e.clientY-orbit.y)*.65));orient();
};
stage.onlostpointercapture=()=>orbit=null;
// Use the same hinge solver as the question card. Convert its x-right, y-back,
// z-up basis to CSS space, keeping the same canvas on each physical face.
const {add,sub,mul,cross,dot}=studyGeometry;
const css=([x,y,z])=>[x,-z,-y];
function makeLayout(cells){
 const ordered=cells.slice().sort((a,b)=>degree(b)-degree(a));
 function degree(a){return cells.filter(b=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1).length}
 const model=studyGeometry.solve({kind:'net',faces:ordered});
 const bindings=model.fold(1).map(({u,v})=>{
  const normal=cross(css(u),css(v));
  const face=faces.find(f=>dot(f.normal,normal)>.999);
  return {face,c:Math.round(dot(face.right,css(u))),s:Math.round(dot(face.right,css(v)))};
 });
 return t=>model.fold(t).map(({p,u,v},i)=>{
  const {face,c,s}=bindings[i],a=css(u),b=css(v);
  return {face,center:add(css(p),mul(add(a,b),.5)),u:add(mul(a,c),mul(b,s)),v:sub(mul(b,c),mul(a,s)),n:cross(a,b)};
 });
}
function positionFace(face,u,v,n,offset,side){
 const matrix=[...u,0,...v,0,...n,0,...mul(offset,side),1].map(x=>Math.abs(x)<1e-8?0:x);
 face.side.style.transform='matrix3d('+matrix.join(',')+')';
}
function render(){
 if(!layout)return;
 $('cube').classList.toggle('partial',progress>0&&progress<1);
 const parts=layout(progress);
 const corners=parts.flatMap(({center,u,v})=>[-.5,.5].flatMap(i=>[-.5,.5].map(j=>add(center,add(mul(u,i),mul(v,j))))));
 const bounds=[0,1,2].map(k=>{const values=corners.map(p=>p[k]);return [Math.min(...values),Math.max(...values)]});
 const center=bounds.map(([a,b])=>(a+b)/2);
 const [w,h,d]=bounds.map(([a,b])=>b-a);
 const side=Math.max(1,Math.min((stage.clientWidth-36)/Math.max(1.8,w+.56*d),(stage.clientHeight-88)/Math.max(1.8,h+.42*d+.23*w*progress)));
 $('cube').style.setProperty('--side',side+'px');
 for(const {face,u,v,n,center:p} of parts){
  positionFace(face,u,v,n,sub(p,center),side);
 }
}
function setProgress(t){
 progress=t;yaw=-32*t;pitch=-24*t;orient();render();
 $('angle').value=Math.round(t*90);$('degrees').textContent=$('angle').value+'°';
 $('fold').textContent=frame?'暂停':t===1?'展开':'折成正方体';
}
function stop(){
 cancelAnimationFrame(frame);frame=0;paused=false;$('cube').classList.remove('moving');
}
function animate(target){
 stop();destination=target;
 if(progress===target||matchMedia('(prefers-reduced-motion: reduce)').matches){setProgress(target);return}
 const from=progress,start=performance.now(),duration=Math.max(280,1500*Math.abs(target-from));
 $('cube').classList.add('moving');$('fold').textContent='暂停';
 function tick(now){
  const t=Math.min(1,Math.max(0,(now-start)/duration));
  if(t===1){stop();setProgress(target);return}
  setProgress(from+(target-from)*(1-Math.cos(t*Math.PI))/2);
  frame=requestAnimationFrame(tick);
 }
 frame=requestAnimationFrame(tick);
}
$('angle').oninput=()=>{stop();setProgress(Number($('angle').value)/90)};
$('fold').onclick=()=>{
 if(frame){stop();paused=true;$('fold').textContent=destination?'继续折叠':'继续展开'}
 else animate(paused?destination:progress===1?0:1);
};
$('reset').onclick=()=>{yaw=-32*progress;pitch=-24*progress;orient(true)};

// Eleven nets up to rotation and reflection. The editor also accepts invalid
// arrangements, but never replaces the last usable layout with one.
const templates=[
 '.#../####/.#..','.#../####/..#.','#.../####/#...','#.../####/.#..',
 '#.../####/..#.','#.../####/...#','##../.###/.#..','##../.###/..#.',
 '##../.###/...#','##../.##./..##','###../..###'
];
const gridSize=6,tiles=[],choices=[];
let cells=[];
const invalid=document.createElement('div');invalid.id='invalid';invalid.setAttribute('role','status');stage.after(invalid);
function refresh(index=-1){
 stop();
 tiles.forEach((b,i)=>b.setAttribute('aria-pressed',cells.some(p=>p.y*gridSize+p.x===i)));
 choices.forEach((b,i)=>b.setAttribute('aria-pressed',i===(index<0?templates.length:index)));
 $('count').textContent=cells.length+' / 6';
 let error='';
 if(cells.length!==6)error=cells.length<6?'还需选择 '+(6-cells.length)+' 个格子':'展开图有误，需移除 '+(cells.length-6)+' 个格子';
 else{
  try{layout=makeLayout(cells)}
  catch{error='展开图有误，无法折成正方体。\n请检查是否有格子断开或折叠后重叠。'}
 }
 valid=!error;
 invalid.textContent=error;invalid.hidden=valid;
 for(const id of ['stage','tip','reset'])$(id).hidden=!valid;
 for(const id of ['fold','angle','clear'])$(id).disabled=!valid;
 $('rotate').disabled=$('mirror').disabled=$('empty').disabled=!cells.length;
 setProgress(0);
}
function patternCells(pattern){
 const rows=pattern.split('/'),left=Math.floor((gridSize-rows[0].length)/2),top=Math.floor((gridSize-rows.length)/2);
 return rows.flatMap((row,y)=>[...row].flatMap((v,x)=>v==='#'?[{x:x+left,y:y+top}]:[]));
}
function pick(pattern,index){
 cells=patternCells(pattern);
 refresh(index);
}
for(const [i,pattern] of templates.entries()){
 const b=document.createElement('button'),rows=pattern.split('/');
 b.title='模板 '+(i+1);b.setAttribute('aria-label',b.title);
 const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg');
 icon.setAttribute('viewBox',`0 0 ${rows[0].length*10} ${rows.length*10}`);icon.setAttribute('aria-hidden','true');
 rows.forEach((row,y)=>[...row].forEach((v,x)=>{
  if(v!=='#')return;
  const r=document.createElementNS(ns,'rect');
  for(const [attr,value] of Object.entries({x:x*10,y:y*10,width:9,height:9,rx:1}))r.setAttribute(attr,value);
  icon.append(r);
 }));
 b.append(icon);b.onclick=()=>pick(pattern,i);$('templates').append(b);choices.push(b);
}
const custom=document.createElement('button');custom.textContent='自定义';custom.title='从空白开始绘制展开图';
custom.onclick=$('empty').onclick=()=>{cells=[];refresh()};
$('templates').append(custom);choices.push(custom);
for(let y=0;y<gridSize;y++)for(let x=0;x<gridSize;x++){
 const b=document.createElement('button');b.setAttribute('aria-label',`第 ${y+1} 行第 ${x+1} 列`);
 b.onclick=()=>{
  const i=cells.findIndex(p=>p.x===x&&p.y===y);
  if(i<0)cells.push({x,y});else cells.splice(i,1);
  refresh();
 };
 $('cells').append(b);tiles.push(b);
}
$('rotate').onclick=()=>{cells=cells.map(({x,y})=>({x:gridSize-1-y,y:x}));refresh()};
$('mirror').onclick=()=>{cells=cells.map(({x,y})=>({x:gridSize-1-x,y}));refresh()};
$('netMode').onclick=()=>{
 if(stroke||orbit)return;
 editing=!editing;stop();
 $('editor').hidden=$('foldBar').hidden=!editing;
 $('netMode').setAttribute('aria-expanded',editing);$('netMode').textContent=editing?'返回正方体':'展开图';
 if(!valid){
  if(editing)refresh();
  else{
   invalid.hidden=true;$('stage').hidden=$('reset').hidden=$('tip').hidden=$('clear').disabled=false;
   setProgress(1);
  }
 }else animate(editing?0:1);
};
pick(templates[0],0);select(faces[0]);setProgress(1);
new ResizeObserver(render).observe(stage);
