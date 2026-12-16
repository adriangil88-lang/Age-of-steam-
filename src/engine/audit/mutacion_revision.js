const fs=require('fs'),cp=require('child_process');
const SRC='/home/claude/aos_work',[slot,part,parts]=process.argv.slice(2).map(Number);
const surv=fs.readdirSync('/tmp/mut').filter(f=>/^res\d+\.jsonl$/.test(f)).flatMap(f=>fs.readFileSync('/tmp/mut/'+f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter(x=>!x.killed);
const ops={};const dir='/tmp/mut/r'+slot;cp.execSync(`rm -rf ${dir}; cp -r ${SRC} ${dir}`);
for(let i=part;i<surv.length;i+=parts){const x=surv[i];const s=fs.readFileSync(SRC+'/'+x.f,'utf8');
 const lines=s.split('\n');let off=0;for(let l=1;l<x.line;l++)off+=lines[l-1].length+1;
 const at=s.indexOf(x.from,off);if(at<0||s.slice(0,at).split('\n').length!==x.line){console.log('no loc',x);continue;}
 fs.writeFileSync(dir+'/'+x.f,s.slice(0,at)+x.to+s.slice(at+x.from.length));
 const run=(c,t)=>{try{return cp.execSync(c,{cwd:dir,timeout:t,stdio:['ignore','pipe','pipe']}).toString();}catch(e){return 'CRASH '+(e.stdout||'');}};
 let k=null,o;
 if(x.f!=='rules.js'){o=run('SAMPLES=10 GAP=3 NG=2 MAPS=rustbelt node audit/fuzz_legal.js',150000);if(/CRASH/.test(o)||!/VIOLACIONES 0/.test(o))k='fuzz';}
 if(!k){o=run('MAPS=southern,france,hungary,finland,barbados,stlucia N=3 SEED=31000 node audit/oracle2.js',150000);if(/CRASH/.test(o)||!/VIOLACIONES 0/.test(o))k='oracle2-resto';}
 fs.writeFileSync(dir+'/'+x.f,s);
 fs.appendFileSync('/tmp/mut/re'+slot+'.jsonl',JSON.stringify({f:x.f,line:x.line,from:x.from,to:x.to,k})+'\n');}
