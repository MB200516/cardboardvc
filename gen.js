import fs from 'fs';import {sample,toOTIO} from './core.js';
const s=sample();for(const[k,v]of[['base',s.base],['a',s.A],['b',s.B]])fs.writeFileSync(`examples/${k}.otio`,JSON.stringify(toOTIO(v),null,1));
console.log('wrote examples/{base,a,b}.otio');
