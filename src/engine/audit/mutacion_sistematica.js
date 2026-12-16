// uso: node mut.js <slot> <start> <count>
const fs=require('fs'),cp=require('child_process');
const SRC='/home/claude/aos_work',[slot,start,count]=process.argv.slice(2).map(Number);
const files=['engine2.js','engine3.js','rules.js'];
const ops=[[/ === /g,' !== '],[/ !== /g,' === '],[/ < /g,' <= '],[/ > /g,' >= '],[/ <= /g,' < '],[/ >= /g,' > '],[/ && /g,' || '],[/ \|\| /g,' && '],[/===/g,'!=='],[/!==/g,'==='],[/&&/g,'||'],[/\|\|/g,'&&'],[/<=/g,'<'],[/>=/g,'>'],[/ \+ 1\b/g,' + 0'],[/ - 1\b/g,' - 0'],[/Math\.ceil/g,'Math.floor'],[/Math\.max/g,'Math.min'],[/Math\.min/g,'Math.max']];
// enumerar mutantes deterministas
const all=[];
for(const f of files){const s=fs.readFileSync(SRC+'/'+f,'utf8');for(const [re,rep] of ops){let m;const r=new RegExp(re.source,'g');while((m=r.exec(s))){all.push({f,idx:m.index,len:m[0].length,rep});}}}
// muestreo determinista
let seed=12345;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
const order=all.map((x,i)=>[rnd(),i]).sort((a,b)=>a[0]-b[0]).map(x=>all[x[1]]);
const dir='/tmp/mut/w'+slot;cp.execSync(`rm -rf ${dir}; cp -r ${SRC} ${dir}`);
const out=[];
for(let k=start;k<Math.min(start+count,order.length);k++){const mu=order[k];const s=fs.readFileSync(SRC+'/'+mu.f,'utf8');
 const line=s.slice(0,mu.idx).split('\n').length;
 fs.writeFileSync(dir+'/'+mu.f,s.slice(0,mu.idx)+mu.rep+s.slice(mu.idx+mu.len));
 let killed=null;
 const run=(c,t)=>{try{const o=cp.execSync(c,{cwd:dir,timeout:t,stdio:['ignore','pipe','pipe']}).toString();return o;}catch(e){return 'CRASH '+((e.stdout||'')+'').slice(-100);}};
 let o=run('node audit/loop_test.js; node audit/bid_test.js; node audit/finish_test.js; node audit/trans_test.js; node smoke.js',60000);
 if(/CRASH|FALLO|aceptados\(mal\) [1-9]|PUJA (?!OK)|ERR|bad [1-9]/.test(o)&&!/aceptados\(mal\) 0[\s\S]*PUJA OK[\s\S]*TODO OK/.test(o))killed='escenario';
 else if(/aceptados\(mal\) [1-9]|FALLO|ERR|CRASH/.test(o))killed='escenario';
 if(!killed){o=run('MAPS=rustbelt,western,germany,poland N=3 SEED=9100 node audit/oracle2.js',120000);if(/CRASH/.test(o)||!/VIOLACIONES 0/.test(o))killed='oracle2';}
 out.push({k,f:mu.f,line,from:s.substr(mu.idx,mu.len),to:mu.rep,killed});
 fs.writeFileSync(dir+'/'+mu.f,s);
 fs.appendFileSync('/tmp/mut/res'+slot+'.jsonl',JSON.stringify(out[out.length-1])+'\n');
}
