#!/usr/bin/env node
// vc: git-like version control for timelines. Store: .vc/{objects,refs,HEAD.json}
import fs from 'fs';import crypto from 'crypto';import {parseOTIO,toOTIO,diff,merge3} from './core.js';
const D='.vc',R=p=>JSON.parse(fs.readFileSync(p)),W=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,1));
const HEAD=()=>R(D+'/HEAD.json'),ref=b=>`${D}/refs/${b}.json`,obj=h=>R(`${D}/objects/${h}.json`),work=()=>parseOTIO(R(HEAD().file));
const save=c=>{const s=JSON.stringify(c),h=crypto.createHash('sha1').update(s).digest('hex').slice(0,8);fs.writeFileSync(`${D}/objects/${h}.json`,s);return h};
const tip=b=>R(ref(b)).commit,cur=()=>tip(HEAD().branch);
const anc=h=>{const s=new Set(),q=[h];while(q.length){const x=q.pop();if(!x||s.has(x))continue;s.add(x);q.push(...obj(x).parents)}return s};
const base=(a,b)=>{const A=anc(a),q=[b],seen=new Set();while(q.length){const x=q.shift();if(A.has(x))return x;if(seen.has(x))continue;seen.add(x);q.push(...obj(x).parents)}};
const fmt=o=>`  ${o.op.padEnd(6)} ${o.id}${o.key?'.'+o.key+'='+o.to:''}${o.op==='trim'?` head=${o.head??'-'} tail=${o.tail??'-'}`:''}${o.after!==undefined&&o.op!=='delete'?` (${o.track} after ${o.after})`:''}`;
const [cmd,...a]=process.argv.slice(2);
if(cmd==='init'){fs.mkdirSync(D+'/objects',{recursive:true});fs.mkdirSync(D+'/refs',{recursive:true});
 const tl=parseOTIO(R(a[0]));W(a[0],toOTIO(tl)); // stamps stable clip ids into the file
 W(D+'/HEAD.json',{branch:'main',file:a[0]});W(ref('main'),{commit:save({tl,parents:[],msg:'init'})});console.log('initialised on main')}
else if(cmd==='commit'){const b=HEAD().branch,h=save({tl:work(),parents:[tip(b)],msg:a[a.indexOf('-m')+1]||''});W(ref(b),{commit:h});console.log(`[${b} ${h}]`)}
else if(cmd==='branch'){W(ref(a[0]),{commit:cur()});console.log('branch '+a[0])}
else if(cmd==='checkout'){const h=HEAD();W(h.file,toOTIO(obj(tip(a[0])).tl));W(D+'/HEAD.json',{...h,branch:a[0]});console.log('on '+a[0])}
else if(cmd==='log'){let h=cur();while(h){const c=obj(h);console.log(h,c.parents.length>1?'(merge)':'',c.msg);h=c.parents[0]}}
else if(cmd==='diff'){const from=a[0]?obj(tip(a[0])).tl:obj(cur()).tl;(a[0]?obj(cur()).tl:null);
 diff(a[0]?obj(cur()).tl:obj(cur()).tl,a[0]?from:work()).forEach(o=>console.log(fmt(o)))}
else if(cmd==='merge'){const b=HEAD().branch,ours=cur(),theirs=tip(a[0]),bs=base(ours,theirs),takes={};
 a.forEach((x,i)=>{if(x==='--take'){const[k,v]=a[i+1].split('=');takes[k]=v}});
 const r=merge3(obj(bs).tl,obj(ours).tl,obj(theirs).tl,takes);
 console.log(`merge base ${bs}: A=${r.opsA.length} ops, B=${r.opsB.length} ops`);
 r.conflicts.forEach(c=>console.log(`CONFLICT [${c.kind}] ${c.msg}\n    resolve: --take ${c.key}=a|b|both  (current: ${takes[c.key]||'unresolved'})`));
 r.warnings.forEach(w=>console.log(`WARNING  [${w.kind}] ${w.msg}`));
 const open=r.conflicts.filter(c=>!takes[c.key]);
 if(open.length){console.log(`\n${open.length} unresolved conflict(s). Nothing committed.`);process.exit(1)}
 W(HEAD().file,toOTIO(r.merged));W(ref(b),{commit:save({tl:r.merged,parents:[ours,theirs],msg:`merge ${a[0]}`})});console.log('merged and committed')}
else console.log('usage: vc init <file.otio> | commit -m msg | branch n | checkout n | log | diff [branch] | merge <branch> [--take key=a|b|both]');
