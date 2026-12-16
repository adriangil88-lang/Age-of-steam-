const E=require('./engine3.js'),R=require('./rules.js'),fs=require('fs'),AI=require('./ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync('ck_b.json')),0.8);
for(const k of ['southern','western','germany','france','poland','hungary','finland','barbados','stlucia']){
 try{const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(k+'.json'))),k);const nP=(k==='barbados')?1:(k==='stlucia'?2:3);
 const G=new E.Game(M,nP,{seed:11});const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8}));let st=0,bad=0;
 while(!G.over&&st<6000){st++;const pd=G.pending;if(!pd)break;const a=ais[pd.p>=0?pd.p:0].decide(G);const r=G.act(a);if(!r.ok){bad++;if(pd.type==='build')G.act({done:true});else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true});}}
 console.log(k,'over',G.over,'turn',G.turn,'steps',st,'bad',bad);}catch(e){console.log(k,'ERR',e.message.split('\n')[0]);}}
