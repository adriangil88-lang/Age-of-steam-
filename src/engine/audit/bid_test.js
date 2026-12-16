// Escenario del reglamento (puja con 5 jugadores): el 1.º en retirarse paga 0, los dos últimos pagan completo, el resto la mitad redondeando hacia arriba.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs');
const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../rustbelt.json'))),'rustbelt');
let fails=0; const ok=(c,m)=>{ if(!c){ console.log('FALLO',m); fails++; } else console.log('ok',m); };
const G=new E.Game(M,5,{seed:3}); const o=G.order.slice();
while(G.pending&&G.pending.type==='issue') G.act({n:3});
ok(G.pending&&G.pending.type==='bid','empieza la puja');
const cash0=G.players.map(p=>p.cash);
const script=[[o[0],{bid:2}],[o[1],{drop:true}],[o[2],{bid:5}],[o[3],{drop:true}],[o[4],{bid:6}],[o[0],{bid:7}],[o[2],{drop:true}],[o[4],{bid:8}],[o[0],{drop:true}]];
for(const [p,a] of script){ ok(G.pending&&G.pending.type==='bid'&&G.pending.p===p,'le toca a p'+p); const r=G.act(a); ok(r.ok,'acción '+JSON.stringify(a)); }
const pay=i=>cash0[i]-G.players[i].cash; const exp={[o[1]]:0,[o[3]]:0,[o[2]]:3,[o[0]]:7,[o[4]]:8};
for(const i of o) ok(pay(i)===exp[i],'p'+i+' paga '+pay(i)+' (esperado '+exp[i]+')');
ok(G.order.join()===[o[4],o[0],o[2],o[3],o[1]].join(),'orden nuevo '+G.order);
console.log(fails?'FALLOS '+fails:'PUJA OK'); process.exit(fails?1:0);
