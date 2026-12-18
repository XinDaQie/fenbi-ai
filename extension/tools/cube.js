'use strict';
const $=id=>document.getElementById(id),size=512,historyStack=[],faces=[];
let current,erase=false,stroke=null,orbit=null,yaw=-32,pitch=-24;
function orient(ease=false){
 const elevation=Math.sin(-pitch*Math.PI/180);
 $('cube').style.setProperty('--ground-alpha',Math.max(0,Math.min(1,(elevation-.02)/.32)));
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
for(const [name,turn,paper] of [
 ['前','rotateY(0deg)','#fff'],['左','rotateY(-90deg)','#eef3f8'],['右','rotateY(90deg)','#e3ebf3'],
 ['后','rotateY(180deg)','#fff'],['上','rotateX(90deg)','#f6fafc'],['下','rotateX(-90deg)','#ecf1f8']
]){
 const side=document.createElement('canvas');side.width=side.height=size;
 side.className='face';side.setAttribute('aria-label',name+'面');side.style.setProperty('--turn',turn);side.style.setProperty('--paper',paper);
 $('cube').append(side);
 const f={name,side,ctx:side.getContext('2d',{willReadFrequently:true})};faces.push(f);
 side.onpointerdown=e=>{
  if(stroke||orbit||e.button)return;e.stopPropagation();select(f);save(f);side.setPointerCapture(e.pointerId);
  stroke={id:e.pointerId,f};paint(e);
 };
 side.onpointermove=paint;
 side.onlostpointercapture=e=>{if(stroke?.id===e.pointerId)stroke=null};
}
$('undo').onclick=()=>{
 const entry=historyStack.pop();if(!entry)return;
 const {f,pixels}=entry;f.ctx.putImageData(pixels,0,0);select(f);$('undo').disabled=!historyStack.length;
};
$('clear').onclick=()=>{save(current);current.ctx.clearRect(0,0,size,size);};
for(const id of ['pen','erase'])$(id).onclick=()=>{
 erase=id==='erase';$('pen').setAttribute('aria-pressed',!erase);$('erase').setAttribute('aria-pressed',erase);
};
const stage=$('stage');
stage.onpointerdown=e=>{
 if(orbit||stroke||e.button)return;stage.setPointerCapture(e.pointerId);orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
};
stage.onpointermove=e=>{
 if(orbit?.id!==e.pointerId)return;
 yaw=orbit.yaw+(e.clientX-orbit.x)*.65;pitch=Math.max(-90,Math.min(90,orbit.pitch-(e.clientY-orbit.y)*.65));orient();
};
stage.onlostpointercapture=()=>orbit=null;
$('reset').onclick=()=>{yaw=-32;pitch=-24;orient(true)};
select(faces[0]);orient();
