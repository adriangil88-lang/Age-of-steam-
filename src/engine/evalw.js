const E=require('./engine3.js'); const fs=require('fs'); const AI=require('./ai.js');
const KEY=process.env.MAP||'rustbelt'; const raw=JSON.parse(fs.readFileSync(KEY+'.json')); if(KEY==='rustbelt') raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const M=require('./rules.js').applyRules(E.loadMap(raw),KEY); const f=process.argv[2]; const T=+process.argv[3]||0.5;
const pol=f==='prior'?new AI.Policy(null,T):AI.Policy.fromJSON(JSON.parse(fs.readFileSync(f)),T);
let el=0,tot=0,vp=0,links=0,n=0,surv=0;
for(let s=1;s<=(+process.env.NG||30);s++){const nP=KEY==='barbados'?1:KEY==='stlucia'?2:3+s%3;const G=new E.Game(M,nP,{seed:5000+s});const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:T}));let st=0;
 while(!G.over&&st<4000){st++;const pd=G.pending;const a=ais[pd.p].decide(G);const r=G.act(a);if(!r.ok){if(pd.type==='build')G.act({done:true});else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true,box:pd.boxes&&pd.boxes[0]});}}
 const sc=G.scores();el+=sc.filter(x=>x.elim).length;tot+=nP;vp+=sc.reduce((a,x)=>a+x.vp,0)/nP;n++;links+=E.analyze(G.B).chains.filter(c=>c.complete).length;surv+=G.turn;}
console.log(KEY,f,'elim%',(100*el/tot).toFixed(0),'avgVP',(vp/n).toFixed(1),'links/game',(links/n).toFixed(1),'avgTurnEnd',(surv/n).toFixed(1));
