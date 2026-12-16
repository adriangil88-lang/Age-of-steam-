const E=require('./engine3.js'); const fs=require('fs'); const AI=require('./ai.js');
const raw=JSON.parse(fs.readFileSync('rustbelt.json')); raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const R=require('./rules.js'); const KEYS=(process.env.MAPS||'rustbelt').split(',');
const MAPSET=KEYS.map(k=>{ const r=JSON.parse(fs.readFileSync(k+'.json')); if(k==='rustbelt') r.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}}; return {k,M:R.applyRules(E.loadMap(r),k)}; });
let M=MAPSET[0].M;
const N=+process.argv[2]||200, OUT=process.argv[3]||'weights.json', LR=+process.argv[4]||0.03;
let pol=fs.existsSync(OUT)?AI.Policy.fromJSON(JSON.parse(fs.readFileSync(OUT)),1.0):new AI.Policy(null,1.0);
function play(seed,nP,pols,temps){
  const G=new E.Game(M,nP,{seed}); const ais=[]; for(let i=0;i<nP;i++){ const a=new AI.AIPlayer(pols[i],{temp:temps[i]}); a.rec=[]; ais.push(a); }
  let st=0;
  while(!G.over&&st<4000){ st++; const pd=G.pending; const a=ais[pd.p].decide(G); const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act(fallback(pd)); } }
  return {G,ais};
}
function fallback(pd){ switch(pd.type){case 'issue':return {n:0};case 'bid':return {drop:true};case 'action':return {action:pd.avail[0]};case 'urban':return {skip:true};case 'build':return {done:true};case 'move':return {pass:true};case 'production':return {box:pd.boxes[0]};case 'choice':return {pick:pd.options[0].id};} }
function rewards(sc){ const v=sc.map(s=>s.elim?s.vp-20:s.vp); const m=v.reduce((a,b)=>a+b,0)/v.length; const sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)+8; return v.map((x,i)=>0.5*(x-m)/sd+0.5*Math.max(-2,Math.min(2,x/15))+(sc[i].elim?-0.3:0.3)); }
let avgVP=0,cnt=0;
for(let g=1;g<=N;g++){
  const mm=MAPSET[g%MAPSET.length]; M=mm.M; const nP=mm.k==='barbados'?1:mm.k==='stlucia'?2:3+(g%3); const pols=Array(nP).fill(pol); const {G,ais}=play(1000+g+(+process.env.OFF||0),nP,pols,Array(nP).fill(1.0));
  const sc=G.scores(); const R=rewards(sc);
  const grad={}; for(const t in AI.DIMS) grad[t]=new Float64Array(AI.DIMS[t]); const cn={};
  ais.forEach((a,pi)=>{ for(const d of a.rec){ const w=grad[d.type]; cn[d.type]=(cn[d.type]||0)+1; for(let k=0;k<d.feats.length;k++){ const c=((k===d.i)?1:0)-d.p[k]; if(c===0) continue; const f=d.feats[k]; for(let j=0;j<f.length;j++) w[j]+=R[pi]*c*f[j]; } } });
  for(const t in grad){ const n=Math.max(1,cn[t]||1)/nP; for(let j=0;j<grad[t].length;j++) pol.W[t][j]+=LR*grad[t][j]/n/Math.sqrt(nP); }
  avgVP+=sc.reduce((a,s)=>a+s.vp,0)/nP; cnt++;
  if(g%20===0){ console.log('game',g,'avgVP',(avgVP/cnt).toFixed(1),'elims',sc.filter(s=>s.elim).length,'/',nP); avgVP=0;cnt=0; fs.writeFileSync(OUT,JSON.stringify(pol.toJSON())); }
}
fs.writeFileSync(OUT,JSON.stringify(pol.toJSON()));
