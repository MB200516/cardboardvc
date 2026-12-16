// Semantic diff + three-way merge for timelines (OTIO-compatible IR). No dependencies.
export const clone=o=>JSON.parse(JSON.stringify(o));
export function parseOTIO(o){return{name:o.name||'timeline',tracks:o.tracks.children.map(t=>({name:t.name,kind:t.kind,
 items:t.children.map((c,i)=>{const s=c.source_range,m=c.metadata?.vc||{};
  return{id:m.id||`${t.name}-${c.name}-${i}`,name:c.name,media:c.media_reference?.target_url||c.name,
   start:s.start_time.value,dur:s.duration.value,params:m.params||{}}})}))}}
const RT=v=>({OTIO_SCHEMA:'RationalTime.1',value:v,rate:24});
export const toOTIO=tl=>({OTIO_SCHEMA:'Timeline.1',name:tl.name,tracks:{OTIO_SCHEMA:'Stack.1',children:tl.tracks.map(t=>({
 OTIO_SCHEMA:'Track.1',name:t.name,kind:t.kind,children:t.items.map(c=>({OTIO_SCHEMA:'Clip.1',name:c.name,
 media_reference:{OTIO_SCHEMA:'ExternalReference.1',target_url:c.media},
 source_range:{OTIO_SCHEMA:'TimeRange.1',start_time:RT(c.start),duration:RT(c.dur)},metadata:{vc:{id:c.id,params:c.params}}}))}))}});
const idx=tl=>{const m={};tl.tracks.forEach(t=>t.items.forEach((item,i)=>m[item.id]={t:t.name,i,item,prev:t.items[i-1]?.id??null}));return m};
const lis=a=>{const L=a.map(()=>1),P=a.map(()=>-1);let b=-1;
 a.forEach((v,i)=>{for(let j=0;j<i;j++)if(a[j]<v&&L[j]+1>L[i]){L[i]=L[j]+1;P[i]=j}if(b<0||L[i]>L[b])b=i});
 const s=new Set();for(let i=b;i>=0;i=P[i])s.add(i);return s};

// Typed ops: add / delete / move (LIS-based, so one move != many) / trim (per edge) / param
export function diff(base,o){const B=idx(base),O=idx(o),ops=[];
 for(const id in O)if(!B[id])ops.push({op:'add',id,track:O[id].t,after:O[id].prev});
 for(const id in B)if(!O[id])ops.push({op:'delete',id});
 for(const t of o.tracks){const same=t.items.filter(x=>B[x.id]?.t===t.name),keep=lis(same.map(x=>B[x.id].i));
  t.items.forEach(x=>{if(!B[x.id])return;
   if(B[x.id].t!==t.name||!keep.has(same.indexOf(x)))ops.push({op:'move',id:x.id,track:t.name,after:O[x.id].prev})})}
 for(const id in O)if(B[id]){const a=B[id].item,b=O[id].item,ae=a.start+a.dur,be=b.start+b.dur;
  if(a.start!==b.start||ae!==be)ops.push({op:'trim',id,head:a.start!==b.start?b.start:undefined,tail:ae!==be?be:undefined});
  for(const k of new Set([...Object.keys(a.params),...Object.keys(b.params)]))
   if(a.params[k]!==b.params[k])ops.push({op:'param',id,key:k,to:b.params[k]})}
 return ops}

// Three-way merge. Result starts from A; B's non-conflicting ops are replayed on top.
// res = {conflictKey: 'a'|'b'|'both'}  (default 'a')
export function merge3(base,A,B,res={}){
 const da=diff(base,A),db=diff(base,B),conflicts=[],warnings=[],R=clone(A),bad=new Set(),BI=idx(B),AI=idx(A);
 const add=(key,kind,msg,ids=[])=>{conflicts.push({key,kind,msg,pick:res[key]||'a'});ids.forEach(i=>bad.add(i))};
 for(const id of new Set([...da,...db].map(o=>o.id))){
  const ma=da.filter(o=>o.id===id&&o.op!=='add'),mb=db.filter(o=>o.id===id&&o.op!=='add');if(!ma.length||!mb.length)continue;
  const dA=ma.some(o=>o.op==='delete'),dB=mb.some(o=>o.op==='delete');
  if(dA!==dB){add('del:'+id,'delete-vs-modify',`${dA?'A':'B'} deleted "${id}" while the other branch modified it`,[id]);continue}
  if(dA)continue;
  const ta=ma.find(o=>o.op==='trim'),tb=mb.find(o=>o.op==='trim');
  if(ta&&tb)for(const e of['head','tail'])if(ta[e]!==undefined&&tb[e]!==undefined&&ta[e]!==tb[e])
   add(`trim:${id}:${e}`,'trim-same-edge',`both trimmed the ${e} of "${id}" differently (A=${ta[e]}, B=${tb[e]})`,[id]);
  for(const p of ma.filter(o=>o.op==='param'))for(const q of mb.filter(o=>o.op==='param'))
   if(p.key===q.key&&p.to!==q.to)add(`param:${id}:${p.key}`,'param-clash',`"${id}".${p.key}: A=${p.to}, B=${q.to}`,[id]);
  const va=ma.find(o=>o.op==='move'),vb=mb.find(o=>o.op==='move');
  if(va&&vb&&(va.track!==vb.track||va.after!==vb.after))add('move:'+id,'move-clash',`both moved "${id}" to different places`,[id])}
 const slot=o=>o.track+'@'+o.after,aa=da.filter(o=>o.op==='add'),ab=db.filter(o=>o.op==='add');
 const slots=new Set(aa.map(slot).filter(s=>ab.some(o=>slot(o)===s)));
 for(const s of slots)add('insert:'+s,'insert-same-point',`both inserted at ${s.replace('@',' after ')} (order is ambiguous)`);
 const place=(item,t,after,kind)=>{let tr=R.tracks.find(x=>x.name===t);if(!tr)R.tracks.push(tr={name:t,kind:kind||'Video',items:[]});
  tr.items.splice((after?tr.items.findIndex(x=>x.id===after):-1)+1,0,item)};
 const rm=id=>R.tracks.forEach(t=>t.items=t.items.filter(x=>x.id!==id)),f=id=>R.tracks.flatMap(t=>t.items).find(x=>x.id===id);
 for(const o of db){if(bad.has(o.id))continue;
  if(o.op==='add'){if(!slots.has(slot(o)))place(clone(BI[o.id].item),o.track,o.after)}
  else if(o.op==='delete')rm(o.id);
  else if(o.op==='move'){const it=f(o.id);if(it){rm(o.id);place(it,o.track,o.after)}}
  else if(o.op==='trim'){const c=f(o.id);if(c){const e=o.tail??c.start+c.dur;c.start=o.head??c.start;c.dur=e-c.start}}
  else if(o.op==='param'){const c=f(o.id);if(c)o.to===undefined?delete c.params[o.key]:c.params[o.key]=o.to}}
 for(const c of conflicts){const p=c.pick;
  if(c.kind==='insert-same-point'){const s=c.key.slice(7),as=aa.filter(o=>slot(o)===s),bs=ab.filter(o=>slot(o)===s);
   if(p==='b')as.forEach(o=>rm(o.id));
   if(p!=='a'){let after=p==='both'?as.at(-1).id:bs[0].after;bs.forEach(o=>{place(clone(BI[o.id].item),o.track,after);after=o.id})}}
  else{const id=c.key.split(':')[1];
   if(p==='b'){rm(id);if(BI[id])place(clone(BI[id].item),BI[id].t,BI[id].prev)}
   if(p==='both'&&BI[id]&&!f(id+'~b')){const cp=clone(BI[id].item);cp.id=id+'~b';place(cp,BI[id].t+'+',null)}}}
 // Tier 2: clean merges whose meaning may have changed
 const touched=(d,id)=>d.some(o=>o.id===id&&o.op!=='param'&&o.op!=='add');
 for(const[d,other,I,w]of[[da,db,AI,'A'],[db,da,BI,'B']])for(const o of d)if(o.op==='add'){
  const an=I[o.id]?.item.params.anchor;if(an&&touched(other,an))warnings.push({kind:'anchor-drift',msg:`${w} added "${o.id}" anchored to "${an}", which the other branch trimmed/moved/deleted`})}
 const all=R.tracks.flatMap(t=>t.items),ids=new Set(all.map(x=>x.id));
 for(const c of all){const p=c.params;
  if(p.anchor&&!ids.has(p.anchor))warnings.push({kind:'dangling-anchor',msg:`"${c.id}" is anchored to missing "${p.anchor}"`});
  if(p.mediaDur&&c.start+c.dur>p.mediaDur)warnings.push({kind:'out-of-media',msg:`"${c.id}" runs past its source media`});
  const q=p.link&&all.find(x=>x!==c&&x.params.link===p.link);
  if(q&&c.id<q.id&&c.dur!==q.dur)warnings.push({kind:'link-split',msg:`linked "${c.id}" and "${q.id}" now differ in length (${c.dur} vs ${q.dur})`})}
 return{merged:R,conflicts,warnings,opsA:da,opsB:db}}

const c=(id,media,start,dur,params={})=>({id,name:id,media,start,dur,params});
export function sample(){
 const base={name:'launch-video',tracks:[
  {name:'V1',kind:'Video',items:[c('intro','intro.mp4',0,48,{mediaDur:200}),c('interview','int.mp4',100,240,{link:'L1',mediaDur:400}),c('outro','outro.mp4',0,72)]},
  {name:'V2',kind:'Video',items:[]},
  {name:'A1',kind:'Audio',items:[c('music','m.wav',0,360,{vol:0.8}),c('interview_a','int.wav',100,240,{link:'L1'})]}]};
 const A=clone(base),B=clone(base),v=x=>x.tracks[0].items;
 v(A)[1].start=120;v(A)[1].dur=210;v(A).pop();v(A).splice(1,0,c('broll_a','b1.mp4',0,24));A.tracks[2].items[0].params.vol=0.4;
 v(B)[1].dur=220;v(B)[2].params.color='cool';v(B)[0].params.color='warm';v(B).splice(1,0,c('broll_b','b2.mp4',0,30));
 B.tracks[1].items.push(c('caption','cap',0,60,{anchor:'interview'}));
 return{base,A,B}}