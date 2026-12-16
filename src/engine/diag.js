const E=require('./engine3.js'); const fs=require('fs'); const AI=require('./ai.js');
const raw=JSON.parse(fs.readFileSync('rustbelt.json')); raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const M=E.loadMap(raw); const pol=new AI.Policy(null,0.5);
for(const seed of [11,12,13]){
const G=new E.Game(M,3,{seed}); const ais=[0,1,2].map(()=>new AI.AIPlayer(pol,{temp:0.7}));
let lastT=0,st=0;
while(!G.over&&st<3000){st++; if(G.turn!==lastT){lastT=G.turn; console.log('T',G.turn,G.players.map(p=>`${p.cash}$/i${p.income}/s${p.shares}${p.elim?'X':''}`).join(' | '));}
 const pd=G.pending; const a=ais[pd.p].decide(G); const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else break;} }
console.log('---');}
