// Notes are anchored to DOM ranges. Never split or replace Fenbi text nodes.
function stemNotes(stem,sentences,marks,summary){
 if(!Array.isArray(marks)||!marks.length)return null;
 const walker=document.createTreeWalker(stem,NodeFilter.SHOW_TEXT),pos=[],anchors=new Map();
 let text='',node,cursor=0;
 while(node=walker.nextNode()){
  if(node.parentElement.closest('script,style,[hidden]'))continue;
  for(let i=0;i<node.length;i++)if(!/\s/.test(node.data[i])){text+=node.data[i];pos.push([node,i])}
 }
 for(const {n,text:value} of sentences){
  const source=value.replace(/【题干图\d+】|\s/g,'');if(!source)continue;
  const start=text.indexOf(source,cursor);if(start<0)continue;
  anchors.set(n,{source,start});cursor=start+source.length;
 }
 const items=[];
 for(const [i,m] of marks.entries()){
  const anchor=anchors.get(Number(m?.n));if(!anchor||typeof m?.quote!=='string')continue;
  const key=m.quote.replace(/\s/g,''),at=anchor.source.indexOf(key);
  if(!key||at<0||anchor.source.indexOf(key,at+1)>=0)continue;
  const start=anchor.start+at,end=start+key.length;
  if(items.some(x=>start<x.end&&end>x.start))continue;
  const range=new Range(),last=pos[end-1];range.setStart(...pos[start]);range.setEnd(last[0],last[1]+1);
  if(range.cloneContents().querySelector('img,table,svg,math'))continue;
  const note=typeof m.note==='string'?m.note.trim().replace(/\s+/g,' '):'';
  items.push({range,start,end,index:i+1,note:note===m.quote?'':note,circle:m.kind==='circle'&&key.length<=6,from:Number(m.from)});
 }
 if(!items.length)return null;
 const box=stem.parentElement,host=document.createElement('fenbi-study-ink');
 host.setAttribute('aria-hidden','true');
 const root=host.attachShadow({mode:'closed'}),style=document.createElement('style');
 style.textContent=`:host{all:initial;display:block;position:absolute;inset:0 auto auto 0;width:0;height:0;z-index:1;overflow:visible;pointer-events:none;user-select:none}
 svg{position:absolute;inset:0;overflow:visible;pointer-events:none}text{font:12px 'Microsoft YaHei',sans-serif;letter-spacing:0;text-anchor:middle}`;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('width','1');svg.setAttribute('height','1');root.append(style,svg);box.append(host);
 const blocks=new Set(items.filter(x=>x.note).map(x=>x.range.startContainer.parentElement.closest('p')||stem).filter(b=>stem.contains(b)));
 const measure=document.createElement('canvas').getContext('2d');measure.font="12px 'Microsoft YaHei',sans-serif";
 let active=false,frame=0;
 function draw(){
  frame=0;if(!active||!host.isConnected)return;
  const origin=host.getBoundingClientRect(),bounds=box.getBoundingClientRect();
  const area=document.createRange();area.selectNodeContents(stem);
  const lines=[...area.getClientRects()].filter(r=>r.height&&r.width&&r.height<36);
  const occupied=[],labels=new Map(),fragment=document.createDocumentFragment();
  function shape(tag,attrs){
   const el=document.createElementNS(ns,tag);
   for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
   fragment.append(el);return el;
  }
  const overlaps=(a,b)=>a.left<b.right+4&&a.right+4>b.left&&a.top<b.bottom+1&&a.bottom+1>b.top;
  const obstacles=[...stem.querySelectorAll('img,math,svg')].map(e=>e.getBoundingClientRect());
  for(const item of items){
   const rects=[...item.range.getClientRects()].filter(r=>r.width&&r.height);
   if(!rects.length)continue;
   const r=rects.reduce((a,b)=>a.width>b.width?a:b);
   const circle=item.circle&&rects.every(t=>Math.abs(t.top-r.top)<3);
   const color=circle?'#b05732':'#18756d';
   if(circle){
    const left=Math.min(...rects.map(t=>t.left)),right=Math.max(...rects.map(t=>t.right));
    shape('ellipse',{cx:(left+right)/2-origin.left,cy:r.top+r.height/2-origin.top,rx:(right-left)/2+3,ry:r.height/2+1.5,stroke:color,'stroke-width':1.35,fill:'none'});
   }
   if(!item.note)continue;
   const w=measure.measureText(item.note).width+3;
   const center=r.left+r.width/2,x=Math.max(bounds.left+w/2,Math.min(bounds.right-w/2,center));
   const y=r.bottom+4,label={left:x-w/2,right:x+w/2,top:y,bottom:y+14};
   if(w>bounds.width||Math.abs(center-x)>r.width/2+12||label.bottom>bounds.bottom||[...occupied,...obstacles,...lines].some(t=>overlaps(label,t)))continue;
   shape('text',{x:x-origin.left,y:y+11-origin.top,fill:color}).textContent=item.note;
   occupied.push(label);labels.set(item.index,label);
  }
  // Use the gap between annotations only. Never run arrows through another line.
  for(const {index,from} of items){
   const a=labels.get(from),b=labels.get(index);if(!a||!b||Math.abs(a.top-b.top)>3)continue;
   const dir=a.left<b.left?1:-1,start=dir>0?a.right+5:a.left-5,end=dir>0?b.left-5:b.right+5;
   const y=a.top+7,gap={left:Math.min(start,end),right:Math.max(start,end),top:y-3,bottom:y+3};
   if((end-start)*dir<14||gap.right-gap.left>200||[...occupied,...obstacles,...lines].some(t=>overlaps(gap,t)))continue;
   const x=end-origin.left;
   shape('path',{d:`M${start-origin.left} ${y-origin.top}H${x}m${-dir*4} -3l${dir*4} 3l${-dir*4} 3`,stroke:'#538c85','stroke-width':1.2,'stroke-linecap':'round',fill:'none'});
   occupied.push(gap);
  }
  // Reserve space only when a visible annotation reaches the analysis card.
  // Subtract our previous adjustment so repeated resize events stay stable.
  const previous=parseFloat(summary.style.marginTop)||12;
  const end=Math.max(...occupied.map(label=>label.bottom));
  const margin=occupied.length?Math.max(12,Math.ceil(previous+end+16-summary.getBoundingClientRect().top)):12;
  if(margin!==previous)summary.style.marginTop=margin+'px';
  svg.replaceChildren(fragment);
 }
 function schedule(){if(active&&!frame)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(schedule);
 function show(on){
  if(active===on)return;active=on;
  for(const b of blocks)b.toggleAttribute('data-fs-study-lines',on);
  if(on){
   if(getComputedStyle(box).position==='static')box.setAttribute('data-fs-study-anchor','');
   observer.observe(box);for(const b of blocks)observer.observe(b);
   stem.addEventListener('load',schedule,true);document.fonts.ready.then(schedule);schedule();
  }else{
   summary.style.removeProperty('margin-top');
   box.removeAttribute('data-fs-study-anchor');observer.disconnect();stem.removeEventListener('load',schedule,true);
   cancelAnimationFrame(frame);frame=0;svg.replaceChildren();
  }
 }
 return {items,show,dispose(){show(false);host.remove()}};
}
