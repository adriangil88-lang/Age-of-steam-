const E=require('./engine3.js'); const fs=require('fs'); const AI=require('./ai.js');
const raw=JSON.parse(fs.readFileSync('rustbelt.json')); raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const M=E.loadMap(raw);
const pol=new AI.Policy(null,1.0);
const t0=Date.now(); let steps=0;
const G=new E.Game(M,3,{seed:5}); const ais=[0,1,2].map(()=>new AI.AIPlayer(pol,{temp:1}));
while(!G.over&&steps<3000){steps++; const pd=G.pending; const a=ais[pd.p].decide(G); const r=G.act(a);
 if(!r.ok){ if(pd.type==='build') G.act({done:true}); else throw new Error('fail '+pd.type+JSON.stringify(a)+r.why);} }
console.log('steps',steps,'ms',Date.now()-t0,'over',G.over,JSON.stringify(G.scores()));
