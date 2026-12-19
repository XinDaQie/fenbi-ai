'use strict';
// Each choice selects local data. Only the visible scene owns a canvas.
function mountStudyCases(parent,data,onEdit,allowRepair){
 let {items,shared}=data;
 const validScene=s=>s&&typeof s.kind==='string'&&s.kind!=='cases';
 if(allowRepair&&Array.isArray(items)){
  if(!validScene(shared))shared=null;
  const used=new Set();
  items=items.slice(0,6).flatMap((item,i)=>{
   const note=typeof item?.note==='string'?item.note.slice(0,180):'';
   const scene=validScene(item?.scene)?item.scene:null;
   if(!scene&&!shared&&!note.trim())return [];
   let label=typeof item?.label==='string'?item.label.trim().slice(0,12):'';
   if(!label||used.has(label))label='情况 '+(i+1);
   while(used.has(label))label+='·';
   used.add(label);
   const at=Number.isFinite(item?.at)&&item.at>=0&&item.at<=1?item.at:undefined;
   const view=Array.isArray(item?.view)&&item.view.length===2&&item.view.every(v=>Number.isFinite(v)&&Math.abs(v)<=360)?item.view:undefined;
   return [{...item,scene,note,label,at,view}];
  });
  if(!items.length&&shared)return mountStudyMotion(parent,shared,null,true,shared.still===true);
  data={...data,shared,items};
 }
 const validItem=item=>typeof item?.label==='string'&&item.label.trim()&&item.label.length<=12&&
  (item.note==null||typeof item.note==='string'&&item.note.length<=180)&&
  (item.scene!=null?validScene(item.scene):shared!=null||item.note?.trim())&&
  (item.at==null||Number.isFinite(item.at)&&item.at>=0&&item.at<=1)&&
  (item.view==null||Array.isArray(item.view)&&item.view.length===2&&item.view.every(v=>Number.isFinite(v)&&Math.abs(v)<=360));
 if(!Array.isArray(items)||items.length<(allowRepair?1:2)||items.length>6||!items.every(validItem)||
    new Set(items.map(i=>i.label.trim())).size!==items.length||shared!=null&&!validScene(shared))throw Error('对比数据无效。');
 const host=document.createElement('fenbi-study-cases'),root=host.attachShadow({mode:'closed'});
 root.innerHTML=`<style>
 :host{all:initial;display:block;margin:12px 0 0;font:14px/1.65 'Microsoft YaHei',sans-serif;color:#234348}
 .choices{display:flex;flex-wrap:wrap;gap:6px}button{font:inherit;font-size:13px;border:1px solid #bedad7;border-radius:7px;background:#fff;color:#11665b;padding:4px 12px;cursor:pointer}
 button:hover{border-color:#168978}button[aria-pressed=true]{background:#117568;border-color:#117568;color:#fff}
 .note,.error{margin-top:8px;overflow-wrap:anywhere;white-space:pre-wrap}.error{color:#9e4416}.note:empty,.error:empty{display:none}
 </style><div class="choices" role="group" aria-label="切换演示情况"></div><div class="note" aria-live="polite"></div><div class="error" role="alert"></div><div class="stage"></div>`;
 const $=q=>root.querySelector(q),buttons=[];
 let child,currentScene,currentStill,active=-1,visible=false;
 function select(index){
  const item=items[index],scene=item.scene??data.shared,still=item.still===true||scene?.still===true;
  const edit=next=>{
   if(item.scene)item.scene=next;else data.shared=next;
   onEdit?.(data);
  };
  if(scene!==currentScene||still!==currentStill){
   let next=null;
   if(scene)try{next=mountStudyMotion($('.stage'),scene,edit,allowRepair,still)}
   catch(error){if(!allowRepair||!item.note)throw error}
   child?.dispose();child=next;currentScene=scene;currentStill=still;
  }
  active=index;
  for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',String(index===i));
  $('.note').textContent=item.note||'';$('.error').textContent='';
  child?.position(item.at,item.view);child?.show(visible);
 }
 for(const [index,item] of items.entries()){
  const b=document.createElement('button');b.type='button';b.textContent=item.label;
  b.onclick=()=>{try{select(index)}catch{$('.error').textContent='这一项没有可绘制的图形，已保留当前演示。'}};
  $('.choices').append(b);buttons.push(b);
 }
 for(let i=0;i<items.length;i++){
  try{select(i);break}catch(error){if(!allowRepair||i===items.length-1)throw error}
 }
 parent.append(host);
 return {host,get active(){return items[active].label},get canvasHeight(){return child?.canvasHeight},
  show(on){visible=on;child?.show(on)},dispose(){child?.dispose();host.remove()}};
}
function mountStudyMotion(parent,data,onEdit,allowRepair=false,modelOnly=false){
 if(!modelOnly&&data?.kind==='cases')return mountStudyCases(parent,data,onEdit,allowRepair);
 const {solve,turn,sequence,groups,axes,add,mul,sub,dot,cross,mean,key}=studyGeometry;
 let solid,repair='';
 try{solid=solve(data,modelOnly)}catch(error){
  const grid=rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=4&&rows.every(r=>typeof r==='string'&&/^[WG.]{1,3}$/.test(r)&&r.length===rows[0].length);
  if(!allowRepair)throw error;
  if(data?.kind==='views'&&grid(data.front)&&grid(data.left)&&data.front.length===data.left.length){
   repair=error.message;solid=data;
  }else{
   solid=studyGeometry.preview(data);
   if(!solid)throw error;
   if(solid.still)modelOnly=true;
  }
 }
 const flat=solid.kind==='planar';
 const host=document.createElement('fenbi-study-solid'),root=host.attachShadow({mode:'closed'});
 // Only fixed extension markup is used here. Model strings go through textContent.
 root.innerHTML=`<style>
 :host{all:initial;display:block;margin-top:12px;color:#214451;font:13px/1.5 'Segoe UI','Microsoft YaHei',sans-serif;border:1px solid #d4e4e7;background:white;border-radius:10px;overflow:hidden}
 *{box-sizing:border-box}[hidden]{display:none!important}.row,.controls,#ladder,#steps{display:flex;align-items:center;flex-wrap:wrap;gap:6px}.row,.controls,#ladder{padding:9px 12px}#ladder{padding-top:0}#name{margin-right:auto;font-weight:600}
 button,select{border:1px solid #d9e5e8;border-radius:6px;background:white;padding:4px 9px;font:inherit;color:inherit;cursor:pointer}button:hover{background:#eff8f6}.active,#play,button[aria-pressed=true]{background:#117568;color:white}input{flex:1;min-width:60px;accent-color:#117568}output{min-width:38px}
 .scene{position:relative;background:radial-gradient(ellipse,#fff,#eff6f8)}canvas{display:block;width:100%;height:var(--fs-scene-height,clamp(270px,39vh,390px));cursor:grab;touch-action:none}canvas:active{cursor:grabbing}.hint{position:absolute;bottom:7px;text-align:center;width:100%;pointer-events:none;color:#597686;font-size:11px}#result{font-size:12px;color:#486674;padding:0 12px 10px}
 .controls select{max-width:130px}#result:empty{display:none}.scene.flat canvas{height:var(--fs-scene-height,clamp(210px,30vh,305px));cursor:default}.flat .hint{display:none}
 .zoom{display:inline-flex;align-items:center;border:1px solid #d9e5e8;border-radius:7px;background:#f6fafb}
 .zoom button{padding:3px 7px;min-width:28px;background:transparent;border:0;font-size:16px;line-height:21px;color:#16645f}
 .zoom button:hover:enabled{background:#e0f2ef}.zoom button:disabled{opacity:.36;cursor:default}
 .zoom #zoomReset{font-size:12px;font-variant-numeric:tabular-nums;min-width:48px;padding:3px 4px}
 .scene.flat.zoomed canvas{cursor:grab;touch-action:none}.scene.flat.zoomed canvas:active{cursor:grabbing}
 #edit{padding:0 12px 10px}summary{cursor:pointer;color:#026c65}#maps{display:flex;gap:18px;flex-wrap:wrap;padding:7px 0}.map{display:grid;gap:2px;margin-top:4px}.map button{width:22px;height:22px;padding:0;border:1px solid #6c8194;border-radius:3px}.map .G{background:#737d88}.map .blank{border:1px dashed #c6d0d9;background:#f3f7f8}#editError{color:#aa491e;margin-left:8px}
 </style><div class="row"><span id="name"></span><button id="front">主视</button><button id="left">左视</button><button id="top">俯视</button><button id="xray" aria-pressed="false">透视</button><button id="reset">复位</button>
 <div class="zoom" role="group" aria-label="画面缩放"><button id="zoomOut" title="缩小" aria-label="缩小画面">−</button><button id="zoomReset" title="恢复原始大小并居中">100%</button><button id="zoomIn" title="放大" aria-label="放大画面">+</button></div></div>
 <div class="scene"><canvas></canvas><div class="hint"></div></div><div class="controls"><button id="play">播放</button><label for="progress"></label><input id="progress" type="range" min="0" max="1000" value="0"><output></output><select aria-label="切换布局"></select><select id="speed" aria-label="播放速度"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select><button id="reverse" aria-pressed="false">倒放</button></div><div id="ladder" hidden><div id="steps"></div><button id="group">连通组着色</button></div><div id="result"></div><details id="edit" hidden><summary>核对灰白格</summary><div id="maps"></div><small>点击切换白、灰、空格</small> <button id="apply">重新计算</button><span id="editError"></span></details><slot></slot>`;
 const $=q=>root.querySelector(q),all=q=>[...root.querySelectorAll(q)],canvas=$('canvas'),ctx=canvas.getContext('2d');
 let view=window;
 for(const button of all('button'))button.type='button';
 let visible=false,xray=data.xray===true&&!flat;
 $('#xray').hidden=flat||solid.kind==='wire'||solid.kind==='cut';
 $('#xray').setAttribute('aria-pressed',String(xray));
 $('#xray').onclick=()=>{xray=!xray;$('#xray').setAttribute('aria-pressed',String(xray));draw()};
let sequenceCells,component,groupColor=false;
let model,t=0,yaw,pitch,zoom=1,panX=0,panY=0,frame,drag,layout=0;
// Store offsets as fractions of the canvas so moving between windows keeps the view.
function boundPan(v){
 const limit=Math.max(0,(zoom-1)/2);
 return Math.max(-limit,Math.min(limit,v));
}
function setZoom(value){
 const previous=zoom;
 zoom=Math.min(3,Math.max(.4,value));
 panX=boundPan(panX*zoom/previous);panY=boundPan(panY*zoom/previous);
 $('#zoomReset').textContent=Math.round(zoom*100)+'%';
 $('#zoomOut').disabled=zoom<=.4;$('#zoomIn').disabled=zoom>=3;
 $('.scene').classList.toggle('zoomed',zoom>1);
 if(flat)canvas.style.touchAction=zoom>1?'none':'auto';
 $('.hint').textContent=zoom>1?'拖动旋转 · Shift + 拖动平移 · 双击复位':'拖动旋转 · Shift + 滚轮缩放 · 双击复位';
}
$('#zoomIn').onclick=()=>{setZoom(zoom+.25);draw()};
$('#zoomOut').onclick=()=>{setZoom(zoom-.25);draw()};
$('#zoomReset').onclick=()=>{setZoom(1);draw()};
const ink='#253f56',colors=['#d4eceb','#f8deb8','#dae6ff','#eedff8','#bfe8d8','#ffdcd2'];
// Interpolate transforms rather than morphing or resampling the source pictures.
function interpolate(rows,progress){
 const p=progress*(rows.length-1),i=Math.floor(p),a=rows[i],b=rows[i+1]||a;
 const k=(1-Math.cos(Math.PI*(p-i)))/2;
 return a.map((v,j)=>v+(b[j]-v)*k);
}
function drawFlat(w,h){
 const scale=Math.min(w,h)/110;
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale*zoom,scale*zoom);ctx.translate(-50,-50);
 for(const shape of model.figures){
  const [x,y,angle,sx,sy,opacity]=interpolate(shape.keys,t);
  if(opacity===0)continue;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle*Math.PI/180);ctx.scale(sx,sy);ctx.globalAlpha=opacity;
  ctx.beginPath();ctx.strokeStyle=shape.accent===true?'#008674':ink;ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2/scale;
  if(shape.type==='text'){
   ctx.font=`600 ${14/scale}px "Microsoft YaHei",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(shape.text,...shape.center);ctx.restore();continue;
  }
  if(shape.dashed===true)ctx.setLineDash([4/scale,4/scale]);
  if(shape.type==='circle'||shape.type==='dot')ctx.arc(...shape.center,shape.type==='circle'?shape.radius:2,0,Math.PI*2);
  else{for(const p of shape.points)ctx.lineTo(...p);if(shape.type==='polygon')ctx.closePath()}
  if(shape.fill===true||shape.type==='dot')ctx.fill();ctx.stroke();ctx.restore();
 }
 ctx.restore();
}
let manual=null,dragFrame=0;
function basis(){
 if(manual)return manual;
 const c=Math.cos(yaw),s=Math.sin(yaw),h=Math.sin(pitch),g=Math.cos(pitch);
 const right=[c,s,0],down=[s*h,-c*h,-g];return {right,down,eye:cross(down,right)};
}
function draw(){
 if(!model||!visible)return;

 const W=canvas.clientWidth,H=canvas.clientHeight,d=Math.min(2,view.devicePixelRatio||devicePixelRatio);if(!W||!H)return;
 if(canvas.width!==Math.round(W*d)||canvas.height!==Math.round(H*d)){canvas.width=Math.round(W*d);canvas.height=Math.round(H*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);ctx.lineJoin='round';ctx.lineCap='round';
 if(panX||panY)ctx.translate(panX*W,panY*H);
 if(flat)return drawFlat(W,H);
 const {right,down,eye}=basis(),h=eye[2];
 const xy=p=>[dot(p,right),dot(p,down)];let center,scale;
 function fit(ps){const arr=ps.map(xy),bounds=[0,1].map(k=>{const v=arr.map(a=>a[k]);return [Math.min(...v),Math.max(...v)]});center=bounds.map(([lo,hi])=>(hi+lo)/2);scale=zoom*Math.min(...bounds.map(([lo,hi],i)=>((i?H-76:W-76)/Math.max(.1,hi-lo))))}
 function proj(p){const [x,y]=sub(xy(p),center);return [W/2+x*scale,H/2-6+y*scale]}
 function path(ps,fill=null,stroke=ink,width=1.65){ctx.beginPath();for(const p of ps)ctx.lineTo(...proj(p));if(ps.length>2)ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
 // A translucent grid behind the model, never an opaque plane across its underside.
 function ground(points,unit){
  if(!points.length||!Number.isFinite(scale)||scale<=0)return;
  let x0=Infinity,y0=Infinity,z=Infinity,x1=-Infinity,y1=-Infinity;
  for(const [x,y,v] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);z=Math.min(z,v);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  const step=unit||Math.max((x1-x0)/5,(y1-y0)/5,19/scale);
  const x=(x0+x1)/2,y=(y0+y1)/2,r=step*6;
  z-=step*.045;
  const [cx,cy]=proj([x,y,z]);
  ctx.save();
  const fade=ctx.createRadialGradient(cx,cy,0,cx,cy,r*scale);
  fade.addColorStop(0,'#7396b987');fade.addColorStop(.6,'#96afc858');fade.addColorStop(1,'#b9d1e600');
  ctx.strokeStyle=fade;ctx.lineWidth=1;ctx.beginPath();
  ctx.globalAlpha=h<0?.28:1;
  const count=Math.abs(h)<.025?0:6;
  for(let i=-count;i<=count;i++){
   ctx.moveTo(...proj([x-r,y+i*step,z]));ctx.lineTo(...proj([x+r,y+i*step,z]));
   if(count){ctx.moveTo(...proj([x+i*step,y-r,z]));ctx.lineTo(...proj([x+i*step,y+r,z]))}
  }
  ctx.stroke();ctx.restore();
 }
 function label(p,letter){const [x,y]=proj(p);ctx.fillStyle=ink;ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.stroke();ctx.fill();ctx.font='bold 15px Segoe UI';ctx.strokeText(letter,x+7,y-5);ctx.fillText(letter,x+7,y-5)}
 if(model.kind==='drawing'){
  center=[0,0];scale=zoom*Math.max(1,Math.min(W-70,H-55))/(2*model.radius);
  const layers=[];
  for(const o of model.shapes){
   const [x,y,z,angle,alpha]=interpolate(o.frames,t);if(!alpha)continue;
   const shift=sub(add(o.pivot,[x,y,z]),model.center);
   const ps=o.points.map(p=>add(shift,turn(sub(p,o.pivot),o.axis,angle)));
   layers.push({o,ps,alpha,z:dot(mean(ps),eye)});
  }
  ground(layers.flatMap(layer=>layer.ps));
  ctx.save();
  for(const {o,ps,alpha} of layers.sort((a,b)=>a.z-b.z)){
   ctx.globalAlpha=alpha*(xray&&o.type==='face' ? .28 : 1);ctx.setLineDash(o.dashed?[5,4]:[]);
   if(o.type==='point'){
    const [x,y]=proj(ps[0]);ctx.fillStyle=o.color;ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
   }else if(o.type==='face')path(ps,o.color,ink,1.3);
   else{ctx.beginPath();for(const p of ps)ctx.lineTo(...proj(p));ctx.strokeStyle=o.color;ctx.lineWidth=2.3;ctx.stroke()}
   if(o.label){ctx.setLineDash([]);label(mean(ps),o.label)}
  }
  ctx.restore();return;
 }
 if(model.kind==='wire'){
  center=[0,0];scale=zoom*Math.max(1,Math.min(W-48,H-65))/(2*model.radius);
  ground(model.points);
  ctx.save();
  for(const [a,b,style] of model.edges){
   ctx.setLineDash(style===2?[5,4]:[]);
   path([model.points[a],model.points[b]],null,style===1?'#008674':style===2?'#8699aa':ink,style===1?2.6:1.6);
  }
  ctx.restore();return;
 }
 if(model.kind==='cut'){
  const {edges,polygons,points}=model;
  fit(!polygons.length?[...edges.flat(),...points]:t===1||!edges.length?polygons.flat():edges.flat());
  ground(edges.flat());ctx.globalAlpha=polygons.length?1-t:1;for(const edge of edges)path(edge,null,'#7895a7',1.45);ctx.globalAlpha=1;for(const poly of polygons)path(poly,'#24a78e92','#0f7266',2);points.forEach((p,i)=>label(p,'PQR'[i]));return
 }
 if(model.kind==='net'){
  const faces=model.fold(t).map(({p,u,v,lines,dots,fills,index})=>{const point=(x,y)=>add(p,add(mul(u,x),mul(v,y))),corners=[[0,0],[1,0],[1,1],[0,1]].map(q=>point(...q));return {point,corners,lines,dots,fills,index,z:dot(mean(corners),eye),normal:-dot(cross(u,v),eye)}});
  const corners=faces.flatMap(f=>f.corners);fit(corners);ground(corners,1);
  for(const f of faces.sort((a,b)=>a.z-b.z)){
   if(Math.abs(f.normal)<.001)continue;
   ctx.globalAlpha=xray ? .25 : 1;path(f.corners,f.normal>0?colors[f.index]:'#eef3f7');ctx.globalAlpha=1;
   if(f.normal<0&&!xray)continue;
   ctx.globalAlpha=f.normal<0 ? .42 : 1;
   for(const poly of f.fills)path(poly.map(p=>f.point(...p)),ink,ink,.6);
   for(const [x,y,r] of f.dots)path(Array.from({length:32},(_,i)=>f.point(x+r*Math.cos(i*Math.PI/16),y+r*Math.sin(i*Math.PI/16))),ink,ink,.5);
   for(const [x,y,a,b] of f.lines)path([f.point(x,y),f.point(a,b)],null,ink,2);
   ctx.globalAlpha=1;
  }
  return
 }
 const {pieces,solutions}=model,parts=pieces||[model.kind==='views'?sequenceCells:solutions[layout]],separation=pieces?sub(mean(parts[1]),mean(parts[0])):axes[0];
 const axis=separation.map(Math.abs).indexOf(Math.max(...separation.map(Math.abs))),move=mul(axes[axis],(Math.sign(separation[axis])||1)*t*1.6);
 const cubes=parts.flatMap((arr,i)=>arr.map(([x,y,z,k])=>({id:key([x,y,z]),p:add([x,y,pieces?z:z*(1+t*1.35)],pieces?mul(move,i?1:-1):[0,0,0]),i,k})));
 const faces=[];for(const {p,i,k,id} of cubes)for(let a=0;a<3;a++){
  if(Math.abs(eye[a])<.00001)continue;const mid=add(p,mul(axes[a],Math.sign(eye[a])*.5));const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(mid,add(mul(axes[(a+1)%3],x*.5),mul(axes[(a+2)%3],y*.5))));faces.push({p,corners,i,k,a,id})
 }
 fit(faces.flatMap(f=>f.corners));
 ground(cubes.map(({p:[x,y,z]})=>[x,y,z-.5]),1);
 ctx.globalAlpha=xray ? .32 : 1;
 for(const {corners,i,k,a,id} of faces.sort((a,b)=>dot(sub(a.p,b.p),eye))){const base=groupColor&&model.kind==='views'?['#69c5ac','#efab56','#96a6e3','#d88493','#7db7cf','#c6a0ce'][component.ids.get(id)%6]:pieces&&!model.colored?i?'#f7b669':'#5fc7ba':k?'#737d88':'#fff';path(corners,base);if(a!==2&&Math.abs(eye[a])<.9999){ctx.fillStyle=a?'#17375209':'#12315b18';ctx.fill()}}
 ctx.globalAlpha=1;
}
const camera=!modelOnly&&Array.isArray(data.camera)&&data.camera.length>=2&&data.camera.length<=12&&data.camera.every(r=>Array.isArray(r)&&r.length===2&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<=1440))?data.camera:null;
const phases=!modelOnly&&!flat&&Array.isArray(data.phases)&&data.phases.length>=2&&data.phases.length<=12&&data.phases.every(v=>Number.isFinite(v)&&v>=0&&v<=1)?data.phases.map(v=>[v]):null;
const captions=modelOnly?[]:flat?solid.captions:Array.isArray(data.captions)?data.captions.slice(0,11).map(v=>typeof v==='string'?v.slice(0,90):''):[];
let playhead=0;
function pose(){manual=null;if(camera){[yaw,pitch]=interpolate(camera,playhead).map(x=>x*Math.PI/180);return}yaw=.61+(model.kind==='wire'?2*Math.PI*t:model.kind==='blocks'&&!model.pieces||model.kind==='views'?t*Math.PI/2:0);pitch=.48;if(model.kind==='drawing'&&!model.segments)yaw+=2*Math.PI*t;if(model.kind==='net'){yaw=.65*t;pitch=.42*t}if(model.kind==='cut'){let n=model.n;if(n[2]<0)n=mul(n,-1);yaw=.72*(1-t)+Math.atan2(n[0],-n[1])*t;pitch=.56*(1-t)+Math.asin(Math.min(1,n[2]))*t}}
function stop(){if(frame)view.cancelAnimationFrame(frame);frame=0;$('#play').textContent=(direction===1?playhead>=1:playhead<=0)?'重播':'播放'}
function progress(v){if(!model)return;playhead=v;t=phases&&model.kind!=='drawing'?interpolate(phases,v)[0]:v;
 if(captions.length){
  const caption=captions[Math.min(captions.length-1,Math.floor(v*captions.length))];
  const message=[model.note,caption].filter(Boolean).join(' · ');
  if($('#result').textContent!==message)$('#result').textContent=message;
 }
 $('#progress').value=v*1000;$('output').textContent=model.kind==='net'?Math.round(90*t)+'°':Math.round(v*100)+'%';pose();draw()}
function steps(){
 $('#ladder').hidden=model.kind!=='views';groupColor=false;$('#group').setAttribute('aria-pressed','false');
 if(model.kind!=='views')return;
 const seq=sequence(model.solutions[layout],model.front,model.left),box=$('#steps'),label=document.createElement('small');box.replaceChildren();
 for(const a of seq){const b=document.createElement('button');b.textContent=a.length+' 块';box.append(b);b.onclick=()=>{
  sequenceCells=a;component=groups(a);for(const el of box.children)el.classList.toggle('active',el===b);
  label.textContent=component.count===1?'已连通':`投影吻合 · 仍分 ${component.count} 组`;
  groupColor=false;$('#group').setAttribute('aria-pressed',groupColor);draw();
 }}box.lastChild.click();box.append(label)
}
$('#group').onclick=()=>{groupColor=!groupColor;$('#group').setAttribute('aria-pressed',groupColor);draw()};
function show(next){
 $('.scene').hidden=false;$('.controls').hidden=modelOnly;model=next;stop();layout=0;setZoom(1);
 if(modelOnly){
  if(flat)model.title='平面模型';
  if(model.kind==='drawing')model.title='立体模型';
  if(model.kind==='net'&&!model.still){model.title='六面体模型';model.note='旋转查看各面的图案和相邻关系。'}
  if(model.pieces)model.note='两件经旋转和平移可拼合为目标。';
 }
 $('#name').textContent=model.title;$('#result').textContent=model.note;
 const s=$('select');s.replaceChildren();s.hidden=!(model.solutions?.length>1);if(!s.hidden)model.solutions.forEach((_,i)=>s.add(new Option(`方案 ${i+1} / ${model.solutions.length}`,i)));
 for(const el of all('#front,#left,#top,#reset'))el.hidden=flat;
 $('.scene').classList.toggle('flat',flat);
 $('label').textContent=flat||phases||model.kind==='drawing'?'进度':model.kind==='wire'?'视角':model.kind==='net'?'折叠':model.kind==='cut'?'截面':model.pieces?'拆分':'分层';
 t=0;pose();steps();progress(modelOnly&&['net','cut'].includes(model.kind)?1:0);stop();
}
$('select').onchange=e=>{if(!model)return;layout=+e.target.value;steps();draw()};
let direction=1;
$('#reverse').onclick=()=>{direction*=-1;$('#reverse').setAttribute('aria-pressed',String(direction<0));if(!frame)$('#play').click()};
$('#play').onclick=()=>{
 if(!model)return;if(frame){stop();return}
 if((direction===1&&playhead>=1)||(direction===-1&&playhead<=0))progress(direction===1?0:1);
 const duration=Math.max(1800,Math.min(20000,Number.isFinite(data.duration)?data.duration*1000:Math.max(1,model.segments||0,captions.length,(phases?.length||1)-1,(camera?.length||1)-1)*2400));
 let last=view.performance.now();$('#play').textContent='暂停';
 function tick(now){
  const delta=Math.max(0,Math.min(100,now-last));last=now;
  progress(Math.max(0,Math.min(1,playhead+direction*delta*Number($('#speed').value)/duration)));
  if(direction===1?playhead<1:playhead>0)frame=view.requestAnimationFrame(tick);else stop();
 }
 frame=view.requestAnimationFrame(tick);
};
$('#progress').oninput=e=>{progress(e.target.value/1000);stop()};
for(const [id,x,y] of [['front',0,0],['left',-Math.PI/2,0],['top',0,Math.PI/2]])$('#'+id).onclick=()=>{if(!model)return;stop();if(model.kind==='views'){groupColor=false;$('#group').setAttribute('aria-pressed','false');progress(0)}manual=null;yaw=x;pitch=y;setZoom(1);draw()};
$('#reset').onclick=canvas.ondblclick=()=>{if(!model)return;stop();pose();setZoom(1);draw()};
// Rotate in screen space, including at the poles and after a fold flips the camera.
canvas.onpointerdown=e=>{
 if(!model||drag||e.button)return;
 const pan=zoom>1&&(flat||e.shiftKey);
 if(flat&&!pan)return;
 if(!pan)stop();
 canvas.setPointerCapture(e.pointerId);
 drag={...(pan?{panX,panY}:basis()),pan,x:e.clientX,y:e.clientY,id:e.pointerId};
};
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 if(drag.pan){
  panX=boundPan(drag.panX+(e.clientX-drag.x)/Math.max(1,canvas.clientWidth));
  panY=boundPan(drag.panY+(e.clientY-drag.y)/Math.max(1,canvas.clientHeight));
  draw();return;
 }
 const dx=(e.clientX-drag.x)*.009,dy=(e.clientY-drag.y)*.009;
 const mix=(a,b,r)=>add(mul(a,Math.cos(r)),mul(b,Math.sin(r)));
 const right=mix(drag.right,drag.eye,dx),depth=mix(drag.eye,drag.right,-dx);
 const down=mix(drag.down,depth,dy);manual={right,down,eye:cross(down,right)};
 if(!dragFrame)dragFrame=view.requestAnimationFrame(()=>{dragFrame=0;draw()});
};
canvas.onlostpointercapture=()=>drag=null;
function wheel(e){if(!e.shiftKey)return;e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.001));draw()}
function arm(e){canvas.onwheel=e.shiftKey?wheel:null}
function disarm(){canvas.onwheel=null}
function leave(){disarm();view.removeEventListener('keydown',arm);view.removeEventListener('keyup',arm);view.removeEventListener('blur',disarm)}
canvas.onpointerenter=e=>{arm(e);view.addEventListener('keydown',arm);view.addEventListener('keyup',arm);view.addEventListener('blur',disarm)};
canvas.onpointerleave=leave;
 if(solid.kind==='views'){
  $('#edit').hidden=false;
  const draft={kind:'views',front:[...solid.front],left:[...solid.left]};
  for(const [key,title] of [['front','主视图'],['left','左视图']]){
   const box=document.createElement('div'),grid=document.createElement('div');box.textContent=title;box.append(grid);$('#maps').append(box);
   grid.className='map';grid.style.gridTemplateColumns=`repeat(${draft[key][0].length},22px)`;
   draft[key].forEach((row,i)=>[...row].forEach((_,j)=>{
    const b=document.createElement('button');b.type='button';grid.append(b);
    function paint(){const c=draft[key][i][j];b.className=c==='.'?'blank':c;b.title=title+`第${i+1}行第${j+1}列 · `+({W:'白',G:'灰','.':'空'})[c];b.setAttribute('aria-label',b.title)}
    b.onclick=()=>{const r=draft[key][i];draft[key][i]=r.slice(0,j)+({W:'G',G:'.','.':'W'})[r[j]]+r.slice(j+1);paint();$('#editError').textContent=''};paint();
   }));
  }
  $('#apply').onclick=()=>{try{const next=solve(structuredClone(draft));show(next);$('.row').hidden=false;repair='';onEdit?.(structuredClone(draft));$('#editError').textContent='';$('#edit').open=false}catch(e){$('#editError').textContent=e.message+(model?' 原演示已保留。':'')}};
 }
 if(repair){
  for(const el of all('.row,.scene,.controls'))el.hidden=true;
  $('#edit').open=true;$('#result').textContent=repair;
 }else show(solid);
 if(flat)canvas.ondblclick=()=>{stop();setZoom(1);progress(0)};
 parent.append(host);
 let observer=new ResizeObserver(draw);
 function toggle(on){
  // A hidden opener may stop receiving animation frames. Rebind to the window
  // that owns the canvas without rebuilding the model, camera or playhead.
  const owner=canvas.ownerDocument?.defaultView||window;
  if(visible===on&&view===owner)return;
  const resume=on&&!!frame;
  if(visible){
   stop();leave();drag=null;
   if(dragFrame)view.cancelAnimationFrame(dragFrame);
   dragFrame=0;observer.disconnect();
  }
  if(owner!==view){view=owner;observer=new view.ResizeObserver(draw)}
  visible=on;
  if(on){observer.observe(canvas);if(resume)$('#play').click()}
  else canvas.width=canvas.height=1;
 }
 function position(at,view){
  if(!model)return;
  setZoom(1);stop();
  if(!modelOnly)progress(at??0);else pose();
  if(!flat&&view){[yaw,pitch]=view.map(v=>v*Math.PI/180);manual=null;draw()}
  else if(modelOnly)draw();
 }
 return {host,position,get canvasHeight(){return canvas.clientHeight},show:toggle,dispose(){toggle(false);leave();host.remove()}};
}
