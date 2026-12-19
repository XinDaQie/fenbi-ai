'use strict';
let right,down,eye,unit,hover=null,frame=0;
let inset=0,motion=null,origin;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function animate(effect){
 if(!effect?.turn)turns.length=0;
 motion=effect&&!reduced.matches?{...effect,time:performance.now()}:null;
 repaint();
}
const mix=(a,b,t)=>a+(b-a)*t,blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
let offset,gridSpan;
function proj(c){
 const x=c[0]-origin[0],y=c[1]-origin[1],z=c[2]-origin[2];
 const k=unit;
 return [(W+inset)/2+offset[0]+k*(x*right[0]+y*right[1]),H/2+offset[1]+k*(x*down[0]+y*down[1]+z*down[2])];
}
// A visual guide only. It never enters hit testing or limits the z coordinate.
const floorLevel=cubes=>Math.min(0,...cubes.map(q=>q.pos[2]))-.5;
function ground(cubes){
 if(eye[2]<=.02||!cubes.length||eye[2]>.99999)return;
 const z=floorLevel(cubes)-.03;
 const fade=Math.min(1,(eye[2]-.02)/.32);
 const limit=Math.min(16,Math.max(3,Math.floor(gridSpan*.45)));
 const x=Math.round(origin[0])-.5,y=Math.round(origin[1])-.5;
 ctx.save();ctx.globalAlpha=fade*(seeThrough ? .4 : 1);ctx.lineWidth=1;
 const [cx,cy]=proj([x+.5,y+.5,z]);
 const grad=ctx.createRadialGradient(cx,cy,0,cx,cy,unit*(limit+.45));
 grad.addColorStop(0,'#a3b8cd99');grad.addColorStop(.58,'#acc2d55a');grad.addColorStop(1,'#c5d6e100');
 ctx.strokeStyle=grad;ctx.beginPath();
 for(let i=-limit;i<=limit+1;i++){
  ctx.moveTo(...proj([x+i,y-limit,z]));ctx.lineTo(...proj([x+i,y+limit+1,z]));
  ctx.moveTo(...proj([x-limit,y+i,z]));ctx.lineTo(...proj([x+limit+1,y+i,z]));
 }
 ctx.stroke();ctx.fillStyle='#43699520';ctx.beginPath();
 for(const {pos:[a,b]} of cubes){
  ctx.moveTo(...proj([a-.5,b-.5,z]));ctx.lineTo(...proj([a+.5,b-.5,z]));ctx.lineTo(...proj([a+.5,b+.5,z]));ctx.lineTo(...proj([a-.5,b+.5,z]));ctx.closePath();
 }
 ctx.fill();ctx.restore();
}
function facePath(a,i,n,axes=dirs,scale=1){
 const mid=sum(a,mul(n,.5*scale)),path=new Path2D();
 for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
  const pt=sum(sum(mid,mul(axes[(i+1)%3],x*.5*scale)),mul(axes[(i+2)%3],y*.5*scale));
  path.lineTo(...proj(pt));
 }
 path.closePath();return path;
}
function hit(x,y){
 for(let i=faces.length-1;i>=0;i--)if(ctx.isPointInPath(faces[i].t,x*devicePixelRatio,y*devicePixelRatio))return faces[i];
}
// Intersect an orthographic cursor ray with a grid plane. Near the horizon
// use the most face-on vertical plane so a small movement stays predictable.
function planeAxis(){return Math.abs(eye[2])>=.25 ? 2 : Math.abs(eye[0])>Math.abs(eye[1]) ? 0 : 1}
function floatingCell({x,y}){
 const i=planeAxis(),[cx,cy]=proj(origin);
 const point=sum(origin,sum(mul(right,(x-cx)/unit),mul(down,(y-cy)/unit)));
 return sum(point,mul(eye,(levels[i]-point[i])/eye[i])).map(Math.round);
}
function guide(cell,cubes){
 const bottom=floorLevel(cubes);
 if(cell[2]-.5<=bottom||Math.abs(eye[2])>.99999)return;
 const foot=[cell[0],cell[1],bottom];
 ctx.save();ctx.strokeStyle='#12916199';ctx.lineWidth=1.2;ctx.setLineDash([4,4]);
 ctx.beginPath();ctx.moveTo(...proj(foot));ctx.lineTo(...proj(sum(cell,[0,0,-.5])));ctx.stroke();
 const path=facePath(foot,2,[0,0,0]);ctx.fillStyle='#12916118';ctx.fill(path);ctx.stroke(path);ctx.restore();
}
function spin(a,{u,v},t){
 const angle=t*Math.PI/2,d=a.slice(),c=Math.cos(angle),s=Math.sin(angle);
 d[u]=a[u]*c-a[v]*s;d[v]=a[u]*s+a[v]*c;return d;
}
function rotated(pos,turn,t){
 return sum(turn.pivot,spin(sum(pos,mul(turn.pivot,-1)),turn,t));
}
// A display-only overlay. Preview geometry is never added to faces or history.
function previewTurn({p,turn,start,cells,blocked,time,step,index}){
 const t=reduced.matches?1:Math.min(1,(performance.now()-time)/(turn?520:310));
 if(t<1)repaint();
 const phase=(1-Math.cos(Math.PI*t))/2,axes=turn?dirs.map(d=>spin(d,turn,phase)):dirs;
 const ink=blocked?'#bd303f':'#007963';
 const positions=start.flatMap((a,j)=>index!=null&&j!==index?[]:[{a,j,pos:t===1?cells[j]:turn?rotated(a,turn,phase):blend(a,cells[j],phase)}]);
 const occupied=new Set(positions.map(q=>key(q.a)));
 ctx.save();ctx.setLineDash([5,3]);ctx.lineWidth=1.7;
 for(const {pos,j,a} of positions.sort((a,b)=>dot(a.pos,eye)-dot(b.pos,eye))){
  axes.forEach((d,k)=>{
   const side=dot(d,eye),sign=Math.sign(side);
   if(Math.abs(side)<1e-7||occupied.has(key(sum(a,mul(dirs[k],sign)))))return;
   const path=facePath(pos,k,mul(d,sign),axes);
   ctx.fillStyle=blocked?'#ef46515c':p.black?.[j]?'#122735aa':'#35e7bb70';
   ctx.fill(path);ctx.strokeStyle=ink;ctx.stroke(path);
  });
 }
 if(!turn){
  const points=positions.map(q=>proj(q.a));
  const x=Math.min(W-20,Math.max(...points.map(p=>p[0]))+unit*.72+10);
  const y=Math.max(45,Math.min(H-90,points.reduce((a,p)=>a+p[1],0)/points.length));
  const delta=step*Math.max(32,Math.min(95,Math.abs(unit*down[2])));
  const end=Math.max(16,Math.min(H-70,y-delta));
  ctx.setLineDash([]);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,end);
  for(const sign of [-1,1]){ctx.moveTo(x,end);ctx.lineTo(x+sign*6,end+step*10)}
  ctx.strokeStyle='white';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
  ctx.restore();return;
 }
 const {i,u,v,pivot}=turn;
 const extent=Math.max(...start.map(a=>Math.abs(a[i]-pivot[i])))+1;
 const axis=dirs[i],line=(a,b)=>{ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()};
 const top=proj(sum(pivot,mul(axis,extent)));
 ctx.strokeStyle=ink;ctx.lineWidth=2;line(proj(sum(pivot,mul(axis,-extent))),top);
 ctx.setLineDash([]);
 // Choose a radial start whose projected arc stays readable even edge-on.
 const radius=Math.max(.9,Math.max(...start.map(a=>Math.hypot(a[u]-pivot[u],a[v]-pivot[v])))+.65);
 const offset=Math.atan2(dot(dirs[v],right),dot(dirs[u],right));
 const angle=Math.hypot(right[u],right[v])>.25?offset-Math.PI*.75:Math.atan2(down[v],down[u])-Math.PI*.75;
 const arc=Array.from({length:25},(_,k)=>{
  const d=angle+k*Math.PI/48;
  return proj(sum(pivot,sum(mul(dirs[u],radius*Math.cos(d)),mul(dirs[v],radius*Math.sin(d)))));
 });
 const [x,y]=arc.at(-1),prev=arc.at(-3),dir=Math.atan2(y-prev[1],x-prev[0]);
 ctx.lineCap='round';ctx.beginPath();for(const pt of arc)ctx.lineTo(...pt);
 for(const d of [-.52,.52]){ctx.moveTo(x,y);ctx.lineTo(x-12*Math.cos(dir+d),y-12*Math.sin(dir+d))}
 ctx.strokeStyle='white';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
 ctx.font='bold 15px Segoe UI';ctx.fillStyle=ink;ctx.strokeStyle='white';ctx.lineWidth=4;
 ctx.strokeText('XYZ'[i],top[0]+5,top[1]-5);ctx.fillText('XYZ'[i],top[0]+5,top[1]-5);
 ctx.restore();
}
function draw(){
 const elapsed=motion?(performance.now()-motion.time)/(motion.camera?300:motion.turn?300:150):1;
 if(elapsed>=1){
  const next=motion?.turn&&motion.p===cur()&&mode==='move'&&turns.length;
  motion=null;
  if(next){rotatePart(turns.shift());if(motion)return}else turns.length=0;
 }else repaint();
 const t=motion?.turn||motion?.camera?(1-Math.cos(Math.PI*elapsed))/2:1-Math.pow(1-Math.min(1,elapsed),3),cam=motion?.camera;
 const yawNow=cam?yaw+Math.atan2(Math.sin(cam.yaw-yaw),Math.cos(cam.yaw-yaw))*(1-t):yaw;
 const pitchNow=cam?mix(cam.pitch,pitch,t):pitch;
 const s=Math.sin(yawNow),c=Math.cos(yawNow),h=Math.sin(pitchNow),g=Math.cos(pitchNow);
 right=[c,s,0];down=[s*h,-c*h,-g];eye=[s*g,-c*g,h];unit=cam?mix(cam.base*cam.zoom,base*zoom,t):base*zoom;
 origin=cam?blend(cam.center,center,t):center;offset=cam?blend(cam.pan,pan,t):pan;
 ctx.clearRect(0,0,W,H);faces=[];ctx.lineJoin='round';
 // Rotate the local basis and the cube centers together, retaining rigid edges.
 const cubes=[];
 for(const p of parts){
  const moving=motion?.p===p&&motion.start,rotating=moving&&motion.turn;
  const axes=rotating?dirs.map(d=>spin(d,rotating,t)):dirs;
  p.cells.forEach((a,j)=>{
   let pos=a;
   if(moving){
    pos=rotating?rotated(moving[j],rotating,t):blend(moving[j],a,t);
   }
   if(drag?.preview&&p===drag.f.p)pos=drag.preview[j];
   cubes.push({p,a,local:rotating?moving[j]:a,pos,axes,black:p.black?.[j],z:dot(pos,eye),scale:motion?.added===a ? .25+.75*t : 1});
  });
 }
 if(motion?.removed){const {a,p,black}=motion.removed;cubes.push({a,p,black,pos:a,axes:dirs,z:dot(a,eye),scale:1-t,ghost:true})}
 gridSpan=Math.max(7,2.6*Math.max(0,...cubes.map(q=>Math.hypot(...sum(q.pos,mul(origin,-1)))))+3);
 ground(cubes);
 cubes.sort((a,b)=>a.z-b.z);
 const isolated=motion?.start||drag?.preview;
 // Expose the vacated faces while a single block is between grid positions.
 const floatingIndex=drag?.preview?drag.index:motion?.index;
 const loose=shape&&floatingIndex!=null?cur()?.cells[floatingIndex]:null;
 const cellKey=(p,a)=>isolated?p.id+':'+key(a):key(a);
 const occupied=new Set(cubes.filter(q=>q.scale===1&&q.a!==loose).map(q=>cellKey(q.p,q.local)));
 // Only the three edges at the far corner are missing from the front faces.
 if(seeThrough){
  ctx.save();ctx.setLineDash([4,4]);ctx.lineWidth=1;ctx.globalAlpha=.48;
  for(const {p,pos,axes,scale,a,local=a} of cubes){
   const signs=axes.map(d=>Math.sign(dot(d,eye)));
   const exposed=dirs.map((d,i)=>scale!==1||!occupied.has(cellKey(p,sum(local,mul(d,-signs[i])))));
   const edges=axes.map((d,i)=>mul(d,scale*signs[i]));
   const corner=sum(pos,mul(edges.reduce(sum),-.5));
   ctx.strokeStyle=mono?'#27292c':color(p);ctx.beginPath();
   edges.forEach((e,i)=>{
    if(!exposed[(i+1)%3]||!exposed[(i+2)%3])return;
    ctx.moveTo(...proj(corner));ctx.lineTo(...proj(sum(corner,e)));
   });ctx.stroke();
  }
  ctx.restore();
 }
 for(const {a,local=a,pos,axes,scale,p,black,ghost} of cubes)axes.forEach((d,i)=>{
  const side=dot(d,eye);
  if(Math.abs(side)<1e-8)return;
  const n=mul(d,Math.sign(side)),neighbor=sum(local,mul(dirs[i],Math.sign(side)));
  const internal=a!==loose&&scale===1&&occupied.has(cellKey(p,neighbor));
  if(internal&&!seeThrough)return;
  const t=facePath(pos,i,n,axes,scale);
  const weights=d.map(v=>v*v);
  const light=weights[2]*.30+weights[1]*.035-weights[0]*.21;
  const opacity=seeThrough ? (black ? .78 : internal ? .055 : .21) : 1;
  ctx.globalAlpha=opacity;
  ctx.fillStyle=black?'#242529':mono?'#eff0f2':color(p);ctx.fill(t);
  ctx.fillStyle=light<0?'#102459':'#fff';ctx.globalAlpha=opacity*Math.abs(light)*(black ? .4 : mono ? .55 : 1);ctx.fill(t);ctx.globalAlpha=1;
  if(seeThrough){
   ctx.strokeStyle=black?'#bbc3cf':mono?'#27292c':color(p);
   ctx.globalAlpha=internal&&!black ? .22 : .86;
   ctx.lineWidth=internal ? 1 : p.id===sel ? 1.8 : 1.25;
   if(internal)ctx.setLineDash([4,4]);
   ctx.stroke(t);ctx.globalAlpha=1;
   if(internal)ctx.setLineDash([]);
  }else{
   ctx.strokeStyle=black?'#86898f':mono?'#27292c':p.id===sel?'#ffffffed':'#ffffffaa';ctx.lineWidth=mono||black?1.35:p.id===sel?2:1.25;ctx.stroke(t);
  }
  if(selectedCell>=0&&p.cells[selectedCell]===a&&!internal){
   ctx.strokeStyle='#063c36';ctx.lineWidth=4;ctx.stroke(t);
   ctx.strokeStyle='#59ffd2';ctx.lineWidth=2;ctx.stroke(t);
  }
  // Internal faces are visible for inspection only.
  if(!ghost&&!internal)faces.push({p,a,t,neighbor});
 });
 if(turnPreview&&(cur()!==turnPreview.p||cur().cells!==turnPreview.start||mode!=='move'||drag||
    turnPreview.index!=null&&turnPreview.index!==selectedCell))turnPreview=null;
 if(turnPreview&&!motion)previewTurn(turnPreview);
 const hint=$('#turnHint');
 hint.hidden=!turnPreview||!!motion;
 if(!hint.hidden){
  const {turn,step,blocked}=turnPreview;
  const action=turn?'绕 '+'XYZ'[turn.i]+' 轴转 90°':step>0?'上移一格':'下移一格';
  const label=action+' · '+(blocked?'红色虚影处已被占用':turn?'绿色虚影为旋转后的位置':'绿色虚影为移动后的位置');
  if(hint.textContent!==label)hint.textContent=label;
  hint.classList.toggle('blocked',turnPreview.blocked);
 }
 if(mode==='float'){
  const i=planeAxis(),label=['深度 X','深度 Y','高度'][i]+' '+levels[i];
  if($('#level').textContent!==label)$('#level').textContent=label;
 }
 // Preview faces never enter the pick list or change the stored model.
 if(!hover||drag?.moved||motion||mode==='move')return;
 const floating=mode==='float';
 const f=floating?{neighbor:floatingCell(hover)}:hit(hover.x,hover.y),deleting=mode==='remove';
 if(!f)return;
 ctx.lineWidth=2;
 if(deleting||mode==='mark'){
  ctx.fillStyle=deleting?'#ff394fbf':'#19233280';ctx.strokeStyle=deleting?'#b82c43':'#304364';
  for(const face of faces)if(face.a===f.a){ctx.fill(face.t);ctx.stroke(face.t)}
 }else{
  const blocked=floating&&occupied.has(key(f.neighbor));
  if(floating)guide(f.neighbor,cubes);
  ctx.strokeStyle=blocked?'#b82c43':'#129161';ctx.setLineDash([5,3]);
  dirs.forEach((d,i)=>{
   const side=eye[i];
   if(Math.abs(side)<1e-8)return;
   const t=facePath(f.neighbor,i,mul(d,Math.sign(side)));
   ctx.fillStyle=blocked?'#ff394f88':['#04ad7166','#24c98a77','#69e5a999'][i];ctx.fill(t);ctx.stroke(t);
  });ctx.setLineDash([]);
 }
}
function repaint(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
function resize(){const r=devicePixelRatio;inset=parseFloat(getComputedStyle(cv.parentElement).getPropertyValue('--inset'));W=cv.clientWidth;H=cv.clientHeight;cv.width=W*r;cv.height=H*r;ctx.setTransform(r,0,0,r,0,0);if(center)draw()}
resize();reset(true);window.onresize=()=>{if(!document.body.classList.contains('testing'))resize()};
function pointer(e){return {x:e.offsetX,y:e.offsetY}}
cv.oncontextmenu=e=>e.preventDefault();
cv.onwheel=e=>{
 e.preventDefault();if(drag)return;hover=pointer(e);
 const delta=(e.deltaY||e.deltaX)*(e.deltaMode===1?16:1);
 zoom=Math.min(5,Math.max(.15,zoom*Math.exp(-.0015*delta)));draw();
};
cv.onpointerleave=window.onblur=()=>{hover=null;hideTurnPreview();repaint()};
cv.onpointerdown=e=>{
 if(drag)return;if(motion){animate(null);draw()}cv.setPointerCapture(e.pointerId);hover=pointer(e);
 const {x,y}=hover,f=hit(x,y),kind=e.button?'pan':mode==='float'||!f?'view':mode==='move'?'piece':'edit';
 drag={id:e.pointerId,x,y,f,kind,yaw,pitch,pan,start:f?.p.cells,...hover};
 if(shape&&kind==='piece')drag.index=f.p.cells.indexOf(f.a);
};
function shiftPiece(d,x,y){

 // Near the horizon drag in the vertical plane instead of dividing by a tiny sine.
 const h=Math.sin(pitch),flat=Math.abs(h)<.25;
 const delta=mul(right,x/unit);
 return sum(delta,flat?[0,0,-y/unit]:mul([Math.sin(yaw),-Math.cos(yaw),0],y/(unit*h)));
}
cv.onpointermove=e=>{
 const d=drag;hover=pointer(e);
 if(!d){cv.style.cursor=mode==='float'?'crosshair':hit(hover.x,hover.y)?'pointer':'grab';repaint();return}
 if(d.id!==e.pointerId)return;
 const x=e.offsetX-d.x,y=e.offsetY-d.y;if(!d.moved&&Math.hypot(x,y)<5)return;
 d.moved=true;cv.style.cursor='grabbing';
 if(d.kind==='pan')pan=sum(d.pan,[x,y]);
 else if(d.kind==='view'){if(shape&&document.querySelector('[data-view][aria-pressed=true]'))viewState('free');yaw=d.yaw-x*.009;pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,d.pitch+y*.008))}
 else if(d.index!=null){
  const delta=shiftPiece(d,x,y);
  d.preview=d.start.slice();d.preview[d.index]=sum(d.f.a,delta);
  d.target=sum(d.f.a,delta.map(Math.round));
  d.blocked=d.start.some((a,i)=>i!==d.index&&key(a)===key(d.target));
  if(d.blocked)cv.style.cursor='not-allowed';
 }
 else if(d.kind==='piece'){
  sel=d.f.p.id;const raw=shiftPiece(d,x,y),delta=raw.map(Math.round),a=d.start.map(c=>sum(c,delta));
  if(allowed(a)){d.preview=d.start.map(c=>sum(c,raw));if(!d.saved&&delta.some(Boolean)){save();d.saved=true}d.f.p.cells=a}
 }
 repaint();
};
cv.onpointercancel=()=>{drag=hover=null;ui()};
cv.onpointerup=e=>{
 const d=drag;if(!d||e.pointerId!==d.id)return;drag=null;hover=null;
 if(d.index!=null)selectedCell=d.index;
 if(shape&&mode==='move'&&d.kind==='view'&&!d.moved){selectedCell=-1;ui();return}
 if(d.preview&&d.index!=null){
  if(d.blocked)msg('这一格已有方块');
  else if(key(d.target)!==key(d.f.a)){save();d.f.p.cells[d.index]=d.target}
  animate({p:d.f.p,start:d.preview,index:d.index});
 }else if(d.preview)animate({p:d.f.p,start:d.preview});
 if(d.moved||d.kind==='pan'){ui();return}
 if(mode==='float'){
  const cell=floatingCell(d);
  if(all().some(a=>key(a)===key(cell))){draw();return msg('这一格已有方块')}
  save();
  if(!shape||!cur()){sel=next++;parts.push({id:sel,cells:[]})}
  cur().cells.push(cell);animate({added:cell});ui();return;
 }
 const f=d.f;
 if(!f){if(!parts.length&&(shape||mode==='add'))$('#add').click();else draw();return}
 if(mode==='move'){sel=f.p.id;ui();return}
 save();sel=f.p.id;
 if(mode==='mark'){
  const j=f.p.cells.indexOf(f.a),bits=flags(f.p);bits[j]=!bits[j];f.p.black=bits;
 }else if(mode==='remove'){
  animate({removed:{a:f.a,p:f.p,black:f.p.black?.[f.p.cells.indexOf(f.a)]}});
  f.p.black=flags(f.p).filter((_,i)=>f.p.cells[i]!==f.a);f.p.cells=f.p.cells.filter(c=>c!==f.a);if(!f.p.cells.length)remove();
 }else{f.p.cells.push(f.neighbor);animate({added:f.neighbor})}
 ui();
};
