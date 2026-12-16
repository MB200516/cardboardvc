import {execSync as x} from 'child_process';import fs from 'fs';
const sh=c=>{console.log('\n$ '+c);try{console.log(x(c,{encoding:'utf8',stdio:['pipe','pipe','pipe']}))}catch(e){console.log(e.stdout+e.stderr)}};
fs.rmSync('.demo',{recursive:true,force:true});fs.mkdirSync('.demo');fs.copyFileSync('examples/base.otio','.demo/timeline.otio');
process.chdir('.demo');const v='node ../vc.js ';
sh(v+'init timeline.otio');sh(v+'branch editor-b');
fs.copyFileSync('../examples/a.otio','timeline.otio');sh(v+'diff');sh(v+'commit -m "A: tighten interview, cut outro, broll"');
sh(v+'checkout editor-b');fs.copyFileSync('../examples/b.otio','timeline.otio');sh(v+'commit -m "B: grade, broll, caption"');
sh(v+'checkout main');sh(v+'merge editor-b');
sh(v+'merge editor-b --take del:outro=a --take trim:interview:tail=both --take insert:V1@intro=both');sh(v+'log');
