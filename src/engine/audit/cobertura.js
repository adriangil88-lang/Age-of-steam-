const fs=require('fs'),path=require('path');
const files=fs.readdirSync('/tmp/cov').map(f=>JSON.parse(fs.readFileSync('/tmp/cov/'+f)));
const want=['engine1.js','engine2.js','engine3.js','rules.js'];
for(const w of want){const full='/home/claude/aos_work/'+w;const src=fs.readFileSync(full,'utf8');const cov=new Uint8Array(src.length).fill(1);
 // mark uncovered ranges (count 0) from all runs: a char covered if any run executed it
 const any=new Uint8Array(src.length);
 for(const d of files)for(const r of d.result){if(!r.url.endsWith('/'+w))continue;
  const m=new Uint8Array(src.length).fill(1);
  const fns=r.functions.slice();
  // apply ranges in order: outer first
  for(const f of fns)for(const rg of f.ranges){for(let i=rg.startOffset;i<Math.min(rg.endOffset,src.length);i++)m[i]=rg.count>0?1:0;}
  for(let i=0;i<src.length;i++)if(m[i])any[i]=1;}
 const lines=src.split('\n');let off=0;const un=[];
 lines.forEach((l,i)=>{const s=off,e=off+l.length;off=e+1;if(!l.trim()||/^\s*(\/\/|[}\])]*;?,?$)/.test(l))return;let c=0,t=0;for(let k=s;k<e;k++)if(src[k]!==' '){t++;if(any[k])c++;}if(t&&c===0)un.push(i+1);});
 fs.writeFileSync('/tmp/uncov_'+w+'.txt',un.map(n=>n+': '+lines[n-1].trim().slice(0,150)).join('\n'));
 console.log(w,'lineas',lines.length,'sin cubrir',un.length);}
