'use strict';
const studyGeometry=(()=>{
const axes=[[1,0,0],[0,1,0],[0,0,1]],add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,n)=>a.map(x=>x*n),sub=(a,b)=>add(a,mul(b,-1)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u],length3=a=>Math.hypot(...a),unit=a=>mul(a,1/length3(a)),mean=a=>mul(a.reduce(add),1/a.length),key=a=>a.slice(0,3).join(','),turn=(v,n,a)=>add(add(mul(v,Math.cos(a)),mul(cross(n,v),Math.sin(a))),mul(n,dot(n,v)*(1-Math.cos(a))));
function check(ok,msg='模型坐标不完整，请核对原图或重新分析。'){if(!ok)throw Error(msg)}
const list=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max,point=p=>list(p,3,3)&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=100);
function connected(cells){const rest=new Map(cells.map(c=>[key(c),c])),queue=[cells[0]];rest.delete(key(cells[0]));for(const p of queue)for(const d of axes)for(const s of [-1,1]){const k=key(add(p.slice(0,3),mul(d,s)));if(rest.has(k)){queue.push(rest.get(k));rest.delete(k)}}return !rest.size}
function groups(cells){
 const ids=new Map(),rest=new Set(cells);let count=0;
 while(rest.size){const queue=[rest.values().next().value];rest.delete(queue[0]);
  for(const p of queue){ids.set(key(p),count);for(const q of rest)if(axes.reduce((s,_,k)=>s+Math.abs(p[k]-q[k]),0)===1){queue.push(q);rest.delete(q)}}count++
 }return {ids,count}
}
function sequence(cells,front,left){
 const seq=[cells];
 function matches(a){return [front,left].every((rows,k)=>rows.every((r,i)=>[...r].every((color,j)=>{
  const hit=a.filter(p=>p[2]===rows.length-1-i&&p[k]===(k?r.length-1-j:j)).sort((p,q)=>p[1-k]-q[1-k])[0];
  return color===(!hit?'.':hit[3]?'G':'W');
 })))}
 while(true){let prev=seq[0],next;
  for(const p of prev){const smaller=prev.filter(q=>q!==p);if(matches(smaller)){next=smaller;break}}
  if(!next)break;seq.unshift(next)
 }return seq
}
function views({front,left}){
 check(list(front,1,4)&&list(left,front.length,front.length)&&[front,left].every(rows=>rows.every(r=>typeof r==='string'&&/^[WG.]{1,3}$/.test(r)&&r.length===rows[0].length)),'目前支持宽、深各 3 格以内，高 4 格以内的主视图和左视图。');
 const layers=front.map((line,i)=>{
  const cells=[],options=[];
  for(let y=0;y<left[i].length;y++)for(let x=0;x<line.length;x++)if(line[x]!=='.'&&left[i].at(-1-y)!=='.')cells.push([x,y,front.length-1-i]);
  for(let mask=1;mask<2**cells.length;mask++){
   const a=cells.filter((_,j)=>mask>>j&1),ink=new Map();let ok=true;
   for(const [k,row] of [line,[...left[i]].reverse()].entries())for(let j=0;j<row.length;j++){
    if(row[j]==='.')continue;const p=a.find(p=>p[k]===j);if(!p||ink.has(p)&&ink.get(p)!==row[j]){ok=false;break}ink.set(p,row[j]);
   }
   if(ok)options.push(a.map(p=>[...p,ink.get(p)==='G'?1:0]));
  }
  check(options.length,'两张投影的形状或颜色不兼容，请核对识别结果。');return options.sort((a,b)=>a.length-b.length)
 });
 const min=layers.reduceRight((a,l)=>[a[0]+l[0].length,...a],[0]);let count=0,solutions=[],visits=0;
 function visit(i,remaining,chosen){
  check(++visits<200000,'候选布局过多，暂不判断最小值。');
  if(i===layers.length){if(!remaining&&connected(chosen)){count++;if(count<=60)solutions.push(chosen)}return}
  for(const layer of layers[i]){if(layer.length+min[i+1]>remaining)break;visit(i+1,remaining-layer.length,chosen.concat(layer))}
 }
 for(let n=min[0];!count&&n<=layers.length*9;n++)visit(0,n,[]);
 check(count,'找不到完全通过面相连的布局，请核对投影。');
 const sizes=new Map(solutions.map(a=>[a,sequence(a,front,left).length]));
 solutions.sort((a,b)=>sizes.get(b)-sizes.get(a));
 return {kind:'views',front,left,solutions,title:`最少 ${solutions[0].length} 块`,note:`各层合计至少 ${min[0]} 块。逐一检查颜色与面连接，最少方案共 ${count} 种。隐藏块默认白色。`}
}
function blocks({target,parts,option}){
 function valid(a){return list(a,1,42)&&a.every(p=>list(p,3,4)&&point(p.slice(0,3))&&p.slice(0,3).every(Number.isInteger)&&(p.length===3||[0,1].includes(p[3])))&&new Set(a.map(key)).size===a.length}
 check(valid(target));const model={kind:'blocks',solutions:[target],title:`${target.length} 块 · 立体还原`,note:'按模型识别的坐标绘制，请核对遮挡位置。'};
 if(!parts?.length)return model;
 check(list(parts,2,2)&&parts.every(valid));
 const occupied=new Map(target.map(p=>[key(p),p[3]||0]));
 function placements(part){const out=[];for(const x of axes)for(const y of axes)if(x!==y)for(const a of [-1,1])for(const b of [-1,1]){
  const u=mul(x,a),v=mul(y,b),w=cross(u,v),rot=part.map(([i,j,k])=>add(add(mul(u,i),mul(v,j)),mul(w,k)));
  for(const p of target){const shift=sub(p.slice(0,3),rot[0]),cells=rot.map(q=>add(q,shift));if(cells.every((q,i)=>occupied.get(key(q))===(part[i][3]||0)))out.push(cells.map(q=>[...q,occupied.get(key(q))]))}
 }return out}
 if(parts[0].length+parts[1].length===target.length){const [one,two]=parts.map(placements),sig=a=>a.map(key).sort().join('|'),lookup=new Map(two.map(b=>[sig(b),b]));for(const a of one){const used=new Set(a.map(key)),b=lookup.get(sig(target.filter(c=>!used.has(key(c)))));if(b){model.pieces=[a,b];model.colored=target.some(p=>p[3]===1);model.title=`${/^[A-Z]$/.test(option)?option+' · ':''}拼合验证通过`;model.note=`两件各 ${a.length}、${b.length} 块。仅用旋转和平移即可覆盖目标。滑动查看对齐后的分离位置。`;return model}}}
 model.title='未能拼合';model.note='识别出的两个零件无法无重叠地覆盖目标。仅展示目标，请核对模型的判断。';return model;
}
function net({faces}){
 check(list(faces,6,6));
 const coord=v=>Number.isFinite(v)&&v>=0&&v<=1;
 faces=faces.map(f=>({lines:[],dots:[],fills:[],...f}));
 check(faces.every(f=>list(f.dots,0,24)&&f.dots.every(p=>list(p,3,3)&&p.every(coord)&&p[2]>0&&p[2]<=Math.min(p[0],p[1],1-p[0],1-p[1])+.000001)&&
  list(f.fills,0,12)&&f.fills.every(poly=>list(poly,3,24)&&poly.every(p=>list(p,2,2)&&p.every(coord)))));
 check(faces.every(f=>Number.isInteger(f.x)&&Number.isInteger(f.y)&&Math.abs(f.x)<10&&Math.abs(f.y)<10&&list(f.lines,0,40)&&f.lines.every(l=>list(l,4,4)&&l.every(v=>Number.isFinite(v)&&v>=0&&v<=1))));
 const root=faces[0];function fold(t){const map=new Map([[root,{p:[0,0,0],u:axes[0],v:mul(axes[2],-1)}]]);for(const [f,{p,u,v}] of map)for(const g of faces){const dx=g.x-f.x,dy=g.y-f.y;if(map.has(g)||Math.abs(dx)+Math.abs(dy)!==1)continue;
  const a=Math.PI*t/2,r=turn(u,v,-dx*a),d=turn(v,u,dy*a);map.set(g,{p:add(p,dx===1?u:dx===-1?mul(r,-1):dy===1?v:mul(d,-1)),u:r,v:d})
 }return [...map].map(([f,b])=>({...b,lines:f.lines,dots:f.dots,fills:f.fills,index:faces.indexOf(f)}))}
 check(new Set(fold(1).map(({u,v})=>cross(u,v).map(Math.round).join())).size===6,'展开图不能折成六个不同的面，请检查格子位置。');return {kind:'net',fold,title:'六面体折叠',note:'从印有图案的一面观察。拖动滑块折叠，旋转核对公共棱两边的线段。'}
}
function cut({solids,points}){
 check(list(points,3,3)&&points.every(point)&&list(solids,1,8)&&solids.every(a=>list(a,4,32)&&a.every(point)));
 const [p,q,r]=points,n=unit(cross(sub(q,p),sub(r,p)));check(point(n),'三个截点不能共线。');const u=unit(sub(r,q)),v=cross(n,u),xy=a=>[dot(a,u),dot(a,v)];
 function hull(cells){const ps=[];for(const a of cells)for(const b of cells){let h=dot(sub(a,p),n),j=dot(sub(b,p),n);if(Math.abs(h)<1e-8)ps.push(a);else if(h*j<0)ps.push(add(a,mul(sub(b,a),h/(h-j))))}
  const sorted=[...new Map(ps.map(a=>[xy(a).map(x=>x.toFixed(7)).join(),a])).values()].sort((a,b)=>dot(sub(a,b),u)||dot(sub(a,b),v));
  function half(arr){let h=[];for(const c of arr){while(h.length>1&&dot(cross(sub(h.at(-1),h.at(-2)),sub(c,h.at(-1))),n)<=1e-8)h.pop();h.push(c)}h.pop();return h}return half(sorted).concat(half(sorted.reverse()))}
 const polygons=solids.map(hull).filter(a=>a.length>=3);check(polygons.length,'截平面未穿过识别出的立体。');
 const edges=[];for(const a of solids)for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  const d=sub(a[j],a[i]),normals=[];for(const c of a){const m=unit(cross(d,sub(c,a[i])));if(!point(m))continue;const h=a.map(b=>dot(sub(b,a[i]),m));if(Math.min(...h)>=-1e-6||Math.max(...h)<=1e-6)normals.push(m)}if(normals.some(m=>Math.abs(dot(m,normals[0]))<.99999))edges.push([a[i],a[j]])}
 return {kind:'cut',polygons,edges,points,n,title:'平面截切',note:'青色区域为各凸体与平面的交集。内部接缝只表示分块，尺寸依据图片估计。'}
}
// A bounded list of geometric primitives and keyframes, never executable model code.
function planar({shapes,captions}){
 check(list(shapes,1,64));
 const pair=p=>list(p,2,2)&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=200);
 const figures=shapes.map(s=>{
  check(['line','polygon','circle','dot','text'].includes(s?.type));
  if(s.type==='text')check(pair(s.center)&&typeof s.text==='string'&&s.text.trim()&&s.text.length<=12);
  else if(s.type==='circle'||s.type==='dot')check(pair(s.center)&&(s.type==='dot'||Number.isFinite(s.radius)&&s.radius>0&&s.radius<=100));
  else check(list(s.points,s.type==='polygon'?3:2,64)&&s.points.every(pair));
  const frames=s.keys??[[0,0,0]];
  check(list(frames,1,12));
  const keys=frames.map(row=>{
   check(list(row,2,6)&&row.every(Number.isFinite));
   const [x,y,angle=0,sx=1,sy=1,alpha=1]=row;
   check(Math.max(Math.abs(x),Math.abs(y))<=200&&Math.abs(angle)<=1440&&Math.max(Math.abs(sx),Math.abs(sy))<=6&&alpha>=0&&alpha<=1);
   return [x,y,angle,sx,sy,alpha];
  });
  return {...s,keys};
 });
 const segments=Math.max(...figures.map(f=>f.keys.length))-1;
 check(segments>0&&figures.some(f=>f.keys.some(row=>row.some((n,i)=>n!==f.keys[0][i]))));
 return {kind:'planar',title:'平面推演',figures,segments,note:'',captions:Array.isArray(captions)?captions.slice(0,12).map(t=>typeof t==='string'?t.slice(0,90):''):[]};
}
function wire({vertices,edges}){
 check(list(vertices,2,96)&&vertices.every(point)&&list(edges,1,200));
 check(edges.every(edge=>list(edge,2,3)&&edge[0]!==edge[1]&&edge.slice(0,2).every(n=>Number.isInteger(n)&&n>=0&&n<vertices.length)));
 const center=mean(vertices),points=vertices.map(p=>sub(p,center)),radius=Math.max(...points.map(length3));
 check(radius>0);
 return {kind:'wire',title:'立体线框',points,edges,radius,note:'拖动改变观察方向，虚线表示辅助线或隐藏棱。'};
}
// Declarative 3-D drawing interface. Only bounded numeric transforms and primitives.
function drawing({objects,title}){
 check(list(objects,1,48));
 let segments=0,budget=0;
 const shapes=objects.map(o=>{
  const {type,points,axis=[0,0,1],pivot=[0,0,0],keys=[[0,0,0]],color}=o;
  check(['line','face','point'].includes(type)&&list(points,type==='face'?3:type==='line'?2:1,type==='point'?1:32)&&points.every(point));
  check((budget+=points.length)<=512&&point(axis)&&length3(axis)>.00001&&point(pivot)&&list(keys,1,12));
  const frames=keys.map(row=>{
   check(list(row,3,5)&&row.every(Number.isFinite)&&point(row.slice(0,3)));
   const [x,y,z,a=0,opacity=1]=row;check(Math.abs(a)<=1440&&opacity>=0&&opacity<=1);
   return [x,y,z,a*Math.PI/180,opacity];
  });
  segments=Math.max(segments,frames.length-1);
  return {type,points,axis:unit(axis),pivot,frames,dashed:o.dashed===true,
   label:typeof o.label==='string'?o.label.slice(0,12):'',
   color:typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?color:type==='face'?'#bfe8d8':'#253f56'};
 });
 // Keep the scale fixed during playback. Static objects need no rotation envelope.
 const poses=shapes.flatMap(o=>o.frames.map(f=>({
  pivot:add(o.pivot,f.slice(0,3)),
  points:o.points.map(p=>add(add(o.pivot,turn(sub(p,o.pivot),o.axis,f[3])),f.slice(0,3))),
  rotates:o.frames.some(row=>row[3]!==f[3])
 })));
 const center=mean(poses.flatMap(p=>p.points));
 const radius=Math.max(.1,...poses.map(({points,pivot,rotates})=>rotates
  ?length3(sub(pivot,center))+Math.max(...points.map(p=>length3(sub(p,pivot))))
  :Math.max(...points.map(p=>length3(sub(p,center))))));
 return {kind:'drawing',title:typeof title==='string'&&title.trim()?title.slice(0,28):'空间推演',note:'',shapes,center,radius,segments};
}
const adapters=new Map([['drawing',drawing],['wire',wire],['planar',planar],['views',views],['blocks',blocks],['net',net],['cut',cut]]);
function solve(scene){
 const fn=adapters.get(scene?.kind);
 check(fn,'暂不支持该三维模型。');return fn(scene)
}
return {solve,turn,sequence,groups,axes,add,mul,sub,dot,cross,mean,key};
})();
