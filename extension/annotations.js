// Notes are anchored to DOM ranges. Never split or replace Fenbi text nodes.
let studyTextMeasure;
// Older cached lessons have no quotes. Only use a single, explicit correction
// or a visibly delimited pair in a correspondence question.
function cachedChoiceErrors(text,why,matching){
 const pair=text.split(/—+|–+|-{2,}|→|↔|⇔/);
 if((matching||/对应错误|对应有误|搭配错误|配对错误/.test(why))&&pair.length===2&&
    pair.every(s=>s.length>=2&&s.length<=24&&!/[，；。]/.test(s)))return pair;
 const candidates=new Set();
 for(const m of why.matchAll(/(?:错误在于|错在|误将|误把|应将|并非|而非|而不是|不是指|不应是|不能是)(?:均|都|全部)?[“「‘"]?([^，。；、：！？”」’"（）,;!?]{2,32})/g)){
  const quote=m[1].split(/改为|改成|写成|说成|误作|错当成|当成|视为|当作/)[0].replace(/^由(?=.{3})/,'');
  if(quote.length>=2&&text.includes(quote))candidates.add(quote);
 }
 for(const m of why.matchAll(/[“「‘"]([^”」’"]{2,24})[”」’"](?:是错误的|错误|有误|应改为|应为|不正确)/g)){
  if(text.includes(m[1]))candidates.add(m[1]);
 }
 for(const m of why.matchAll(/(?:^|[，。；])([^，。；：]{2,18})(?:不是|无权|不具有|不具备)/g)){
  if(text.includes(m[1]))candidates.add(m[1]);
 }
 return candidates.size===1?[...candidates]:[];
}
function choiceErrorRanges({opt,info,matching,legacy}){
 const body=opt.querySelector('.input-text')||opt.querySelector('app-format-html');
 if(!body)return [];
 const clean=s=>typeof s==='string'?s.replace(/[\s\u200b\ufeff]/g,''):'';
 const pos=[];
 let text='';
 function walk(n){
  if(n.nodeType===3){
   for(let i=0;i<n.length;i++)if(clean(n.data[i])){pos.push([n,i]);text+=n.data[i]}
  }else if(n.nodeType===1){
   if(n.matches('img,svg,math,canvas,.katex,mjx-container,script,style,button,input,[hidden],.input-radio,.input-checkbox')){
    text+='\uFFFC';pos.push(null);
   }else for(const child of n.childNodes)walk(child);
  }
 }
 walk(body);
 const raw=info.errorQuotes;
 const quotes=Array.isArray(raw)?raw:legacy&&raw===undefined?
  cachedChoiceErrors(text,clean(info.why).replace(/\*\*/g,''),matching):[];
 if(!quotes.length||quotes.length>2)return [];
 const ranges=[],used=[];
 for(const item of quotes){
  const q=clean(item),at=text.indexOf(q),end=at+q.length;
  // Ambiguous, reworded or overlapping fragments are unsafe to highlight.
  if(!q||q.length>24||!/[a-z0-9\p{Script=Han}]/iu.test(q)||q.includes('\uFFFC')||
     at<0||text.indexOf(q,at+1)>=0||used.some(([a,b])=>at<b&&end>a)||
     q.replace(/[。；，、.!?！？]+$/,'')===text.replace(/[。；，、.!?！？]+$/,''))return [];
  const range=new Range(),last=pos[end-1];
  range.setStart(...pos[at]);range.setEnd(last[0],last[1]+1);
  if(clean(range.toString())!==q)return [];
  ranges.push(range);used.push([at,end]);
 }
 return ranges;
}
// A single document-wide Highlight can hold ranges from many open cards.
// Each lesson owns only its ranges; never wrap or replace Fenbi's text.
function choiceErrorInk(items){
 if(!items.length||!globalThis.CSS?.highlights||!globalThis.Highlight)return null;
 const registry=CSS.highlights,key='fenbi-study-choice-error';
 let visible=false,ranges=[];
 function refresh(){
  let layer=registry.get(key);
  if(layer)for(const range of ranges)layer.delete(range);
  ranges=visible?items.flatMap(choiceErrorRanges):[];
  if(ranges.length){
   if(!layer){layer=new Highlight();registry.set(key,layer)}
   for(const range of ranges)layer.add(range);
  }else if(layer&&!layer.size)registry.delete(key);
 }
 const observer=new MutationObserver(refresh);
 function show(on){
  if(on===visible)return;
  visible=on;observer.disconnect();
  if(on)for(const {opt} of items)observer.observe(opt,{childList:true,subtree:true,characterData:true});
  refresh();
 }
 return {show,dispose:()=>show(false)};
}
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
 svg.setAttribute('width','1');svg.setAttribute('height','1');root.append(style,svg);
 const blocks=new Set(items.filter(x=>x.note).map(x=>x.range.startContainer.parentElement.closest('p')||stem).filter(b=>stem.contains(b)));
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
   }else{
    // Draw only visible ranges, without invalidating the page-wide highlight registry.
    for(const t of rects)shape('path',{d:`M${t.left-origin.left} ${t.bottom-origin.top+1}h${t.width}`,stroke:color,'stroke-width':1.5,fill:'none'});
   }
   if(!item.note)continue;
   if(!studyTextMeasure){
    studyTextMeasure=document.createElement('canvas').getContext('2d');
    studyTextMeasure.font="12px 'Microsoft YaHei',sans-serif";
   }
   const w=studyTextMeasure.measureText(item.note).width+3;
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
 // Keep line spacing stable while suspending offscreen measurement and SVG work.
 let expanded=false;
 function show(on,near=on){
  if(expanded!==on){
   expanded=on;host.style.display=on?'block':'none';for(const b of blocks)b.toggleAttribute('data-fs-study-lines',on);
   if(!on){summary.style.removeProperty('margin-top');box.removeAttribute('data-fs-study-anchor')}
  }
  if(active===near)return;active=near;
  if(active){
   if(!host.isConnected)box.append(host);
   if(getComputedStyle(box).position==='static')box.setAttribute('data-fs-study-anchor','');
   observer.observe(box);for(const b of blocks)observer.observe(b);
   stem.addEventListener('load',schedule,true);if(document.fonts.status==='loading')document.fonts.ready.then(schedule);
   // ResizeObserver delivers the initial size. Do not draw twice on entry.
  }else{
   observer.disconnect();stem.removeEventListener('load',schedule,true);
   cancelAnimationFrame(frame);frame=0;
  }
 }
 return {items,show,dispose(){show(false);host.remove()}};
}

// Keep original images intact for zoom, copy and follow-up requests.
// Resolve quotations against the original text without inserting elements in the material.
function materialEvidence(parts,material,images,nodes,lesson){
 const clean=s=>typeof s==='string'?s.replace(/[\s\u200b\ufeff]/g,''):'';
 const requested=Array.isArray(lesson.materialMarks)?lesson.materialMarks.slice(0,8):[];
 if(!requested.length&&lesson.quote)requested.push({quote:lesson.quote});
 const pictures=new Map(),labels=new Map(),ranges=[],targets=[];
 for(const item of images){
  const match=/^材料图(\d+)$/.exec(item.label),img=nodes.get(item);
  if(!match||!img)continue;
  labels.set(img,'【'+item.label+'】');
  if(!item.formula)pictures.set(Number(match[1]),img);
 }
 const indexes=new Map();
 function index(part){
  if(indexes.has(part))return indexes.get(part);
  let text='';const positions=[];
  function walk(node){
   if(node.nodeType===3){
    for(let i=0;i<node.data.length;i++)if(clean(node.data[i])){
     text+=node.data[i];positions.push([node,i]);
    }
   }else if(node.nodeType===1&&!node.matches('script,style,button,input,.input-radio,.input-checkbox,fenbi-study-note,fenbi-material-note,[hidden]')){
    if(node.localName==='img'){
     text+=labels.get(node)||'\uFFFC';positions.length=text.length;
    }else for(const child of node.childNodes)walk(child);
   }
  }
  walk(parts[part]);
  const lines=new Map();let expected='';
  for(const p of material[part]?.paragraphs||[]){
   const start=expected.length;expected+=clean(p.text);
   lines.set(p.n,[start,expected.length]);
  }
  if(expected!==text)lines.clear();
  const result={text,positions,lines};indexes.set(part,result);return result;
 }
 for(const mark of requested){
  const quote=clean(mark?.quote);
  if(quote.length<2||quote.length>240||quote.includes('【材料图'))continue;
  const hits=[];
  for(let part=0;part<parts.length;part++){
   if(mark.part!=null&&Number(mark.part)!==part+1)continue;
   const {text,positions,lines}=index(part);
   const line=lines.get(Number(mark.n));
   if(mark.n!=null&&lines.size&&!line)continue;
   const [from,to]=line||[0,text.length];
   const at=text.indexOf(quote,from);
   if(at<0||at+quote.length>to)continue;
   const again=text.indexOf(quote,at+1);
   if(again>=0&&again+quote.length<=to){hits.length=0;break}
   hits.push([positions[at],positions[at+quote.length-1]]);
  }
  if(hits.length!==1)continue;
  const [start,last]=hits[0];if(!start||!last)continue;
  const range=new Range();range.setStart(...start);range.setEnd(last[0],last[1]+1);
  if(clean(range.toString())!==quote||range.cloneContents().querySelector('img,svg,math'))continue;
  ranges.push(range);targets.push(start[0].parentElement);
 }
 const ids=Array.isArray(lesson.materialFigures)?lesson.materialFigures.slice(0,6):[];
 if(lesson.figure)ids.push(lesson.figure);
 // Older records may refer to a material image only through a drawing instruction.
 const old=lesson.imageMarks??lesson.image_marks??lesson.marks;
 if(Array.isArray(old))for(const m of old.slice(0,48)){
  const match=/^材料图(\d+)$/.exec(String(m?.image??m?.label??'').replace(/[【】\s]/g,''));
  if(match)ids.push(match[1]);
 }
 const frames=[...new Set(ids.map(id=>pictures.get(Number(id))).filter(Boolean))];
 targets.push(...frames);
 if(!targets.length)return null;
 const key='fenbi-study-material',locations=[...new Set(targets)];
 let visible=false,next=0;
 function show(on){
  if(on===visible)return;
  visible=on;next=0;
  if(ranges.length&&globalThis.CSS?.highlights&&globalThis.Highlight){
   const registry=CSS.highlights;
   if(on&&!registry.has(key))registry.set(key,new Highlight());
   const layer=registry.get(key);
   if(layer){
    for(const range of ranges)on?layer.add(range):layer.delete(range);
    if(!layer.size)registry.delete(key);
   }
  }
  for(const img of frames)img.toggleAttribute('data-fs-material-focus',on);
 }
 return {show,dispose:()=>show(false),locate(){
  const target=locations[next];next=(next+1)%locations.length;
  target.scrollIntoView({block:'nearest',inline:'nearest'});
 }};
}
function pictureNotes(images,nodes,marks,isCurrent){
 if(!Array.isArray(marks)||!marks.length)return null;
 const entries=[];
 // Some vision providers wrap labels, number options separately or send normalized coordinates.
 marks=marks.slice(0,48).flatMap(m=>{
  if(!m||typeof m!=='object')return [];
  const label=String(m.image??m.label??'').normalize('NFKC').replace(/[【】\[\]\s]/g,'');
  const pool=images.filter(x=>!x.formula);
  let item=pool.find(x=>x.label===label);
  if(!item&&/^图?\d+$/.test(label))item=images[Number(label.replace('图',''))-1];
  if(!item){const prefix=label.match(/^(题干|材料|[A-Z])/i)?.[1].toUpperCase();const matches=pool.filter(x=>prefix?x.label.startsWith(prefix):!label);if(matches.length===1)item=matches[0]}
  const raw=m.box??m.bbox;if(!item||!Array.isArray(raw)||raw.length!==4)return [];
  if(!raw.every(x=>typeof x==='number'||typeof x==='string'&&x.trim()))return [];
  const box=raw.map(x=>Number(String(x).replace(/%$/,'')));
  const scale=Math.max(...box)<=1&&!raw.some(x=>String(x).includes('%'))?100:1;
  const kind=String(m.kind??m.type??'circle').toLowerCase();
  return [{...m,image:item.label,kind:['ellipse','rect','box'].includes(kind)?'circle':kind,box:box.map(x=>x*scale)}];
 });
 for(const item of images){
  const img=nodes.get(item);
  if(item.formula||item.label.startsWith('材料')||!img?.isConnected)continue;
  const valid=marks.slice(0,48).filter(m=>{
   if(m?.image!==item.label||!['circle','underline','line','arrow'].includes(m.kind))return false;
   if(!Array.isArray(m.box)||m.box.length!==4||!m.box.every(x=>Number.isFinite(x)&&x>=0&&x<=100))return false;
   const [x,y,r,b]=m.box;
   return m.kind==='circle'?x<r&&y<b:m.kind==='underline'?x<r:x!==r||y!==b;
  }).slice(0,12);
  if(!valid.length)continue;
  const host=document.createElement('fenbi-study-ink'),root=host.attachShadow({mode:'closed'});
  host.setAttribute('aria-hidden','true');
  host.style.cssText='all:initial;position:absolute;inset:0 auto auto 0;width:0;height:0;overflow:visible;z-index:2;pointer-events:none;user-select:none';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.style.cssText='position:absolute;pointer-events:none;overflow:hidden';root.append(svg);
  const anchor=img.closest('p,.input-text,.material-content,.question-choice-container')||img.parentElement;
  if(getComputedStyle(anchor).position==='static'||anchor.querySelector(':scope > [data-fs-picture-anchor]'))host.setAttribute('data-fs-picture-anchor','');
  anchor.append(host);entries.push({anchor,img,host,svg,valid,shared:item.label.startsWith('材料')});
 }
 if(!entries.length)return null;
 const palette=['#bf431e','#007970','#415fc0','#974491','#8f5a04','#276f93'];
 let index=0;
 for(const entry of entries)for(const mark of entry.valid)mark.color=palette[index++%palette.length];
 let active=false,frame=0;
 function draw(){
  frame=0;
  const current=isCurrent();
  for(const entry of entries){
   const {host,img,svg,valid,shared}=entry;
   const visible=active&&(!shared||current);
   svg.style.display=visible?'block':'none';if(!visible)continue;
   const rect=img.getBoundingClientRect(),origin=host.getBoundingClientRect();
   const w=rect.width,h=rect.height;if(!w||!h){svg.style.display='none';continue}
   const geometry=[w,h,rect.left-origin.left,rect.top-origin.top].join(',');
   if(entry.geometry===geometry)continue;
   entry.geometry=geometry;svg.replaceChildren();
   Object.assign(svg.style,{left:(rect.left-origin.left)+'px',top:(rect.top-origin.top)+'px',width:w+'px',height:h+'px'});
   function shape(tag,attrs){const el=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);return el}
   for(const m of valid){
    let [x,y,r,b]=m.box.map((v,i)=>v*(i%2?h:w)/100);
    const {color}=m;
    const pen={stroke:color,'stroke-width':1.9,'stroke-linecap':'round',fill:'none'};
    if(m.kind==='circle')shape('ellipse',{...pen,cx:(x+r)/2,cy:(y+b)/2,rx:(r-x)/2,ry:(b-y)/2});
    else{
     if(m.kind==='underline')y=b=Math.min(h-1,b);
     shape('line',{...pen,x1:x,y1:y,x2:r,y2:b});
     if(m.kind==='arrow'){
      const angle=Math.atan2(b-y,r-x),size=Math.min(9,Math.hypot(r-x,b-y)*.4);
      for(const a of [angle-.48,angle+.48])shape('line',{...pen,x1:r,y1:b,x2:r-size*Math.cos(a),y2:b-size*Math.sin(a)});
     }
    }
   }
  }
 }
 function refresh(){if(active&&!frame)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(refresh);
 function show(on){
  if(on===active)return;active=on;
  if(on){for(const {host,img,anchor} of entries){host.style.display='block';observer.observe(img);observer.observe(anchor);img.addEventListener('load',refresh)}refresh()}
  else{cancelAnimationFrame(frame);frame=0;observer.disconnect();for(const {host,img} of entries){host.style.display='none';img.removeEventListener('load',refresh)}}
 }
 return {refresh,show,dispose(){show(false);for(const e of entries)e.host.remove()}};
}
