// Oráculo 5: escenarios del texto literal (pujas 2-5 jugadores, reducción de ingresos, VP, gastos/insolvencia).
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs');
const mk=(n,seed)=>{const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../rustbelt.json'))),'rustbelt');const G=new E.Game(M,n,{seed});while(G.pending&&G.pending.type==='issue')G.act({n:3});return G;};
let fails=0;const ok=(c,m)=>{if(!c){console.log('FALLO',m);fails++;}};
// Puja: esperado calculado del texto: 1.º en retirarse 0; últimos dos completo; resto mitad hacia arriba.
function bidCase(n,script,expPay){
  const G=mk(n,7);const o=G.order.slice();const c0=G.players.map(p=>p.cash);
  for(const [i,a] of script){const r=G.act(a(o));ok(r.ok,`N=${n} acción ${i}`);}
  o.forEach((p,i)=>ok(c0[p]-G.players[p].cash===expPay[i],`N=${n} jugador pos${i} paga ${c0[p]-G.players[p].cash} esperado ${expPay[i]}`));
  return G;
}
// N=3: o0 bid1, o1 drop, o2 bid2, o0 bid3, o2 drop -> o0 gana paga 3, o2 (último en caer) 2, o1 0
bidCase(3,[[0,o=>({bid:1})],[1,o=>({drop:true})],[2,o=>({bid:2})],[3,o=>({bid:3})],[4,o=>({drop:true})]].map(([i,f])=>[i,f]),[3,0,2]);
// N=4: o0 b2, o1 drop(0), o2 b3, o3 b4, o0 b5, o2 drop (mitad de 3 =2), o3 b6, o0 drop (full 5) -> o3 paga 6
bidCase(4,[[0,o=>({bid:2})],[1,o=>({drop:true})],[2,o=>({bid:3})],[3,o=>({bid:4})],[4,o=>({bid:5})],[5,o=>({drop:true})],[6,o=>({bid:6})],[7,o=>({drop:true})]],[5,0,2,6]);
// Reducción de ingresos (texto): >49:-10, 41-49:-8, 31-40:-6, 21-30:-4, 11-20:-2, ≤10:0
const exp=i=>i>49?10:i>=41?8:i>=31?6:i>=21?4:i>=11?2:0;
for(let i=0;i<=70;i++){const G=mk(3,1);G.players.forEach(p=>p.income=i);G.doReduction();ok(G.players[0].income===i-exp(i),`reducción ${i}`);}
// VP: 3 por $ de ingreso + 1 por tramo completo − 3 por acción emitida
{const G=mk(3,1);G.players[0].income=12;G.players[0].shares=4;const s=G.scores()[0];ok(s.vp===36-12+s.track,'VP fórmula');}
// Gastos: $1 por acción + $1 por enlace de locomotora; insolvencia reduce ingreso $1 por $ faltante; <0 elimina
{const G=mk(3,1);const p=G.players[0];p.shares=3;p.loco=2;p.cash=5;p.income=4;G.doExpenses();ok(p.cash===0&&p.income===4,'gastos exactos');}
{const G=mk(3,1);const p=G.players[0];p.shares=3;p.loco=2;p.cash=2;p.income=4;G.doExpenses();ok(p.cash===0&&p.income===1&&!p.elim,'falta 3 → ingreso -3');}
{const G=mk(3,1);const p=G.players[0];p.shares=3;p.loco=2;p.cash=0;p.income=4;G.doExpenses();ok(p.elim===true,'ingreso <0 → eliminado');}
// Documentado (sin regla textual para 2 jugadores): último en caer = también "último de los dos" → paga completo
{const G=mk(2,7);const o=G.order.slice();const c0=G.players.map(p=>p.cash);G.act({bid:1});G.act({bid:2});G.act({bid:3});G.act({drop:true});
 ok(c0[o[0]]-G.players[o[0]].cash===3,'2J ganador paga completo');
 ok(c0[o[1]]-G.players[o[1]].cash===0,'2J: el 1.º en caer paga 0 aunque hubiera pujado (texto literal)');}
console.log(fails?'FALLOS '+fails:'ORACULO5 OK');process.exit(fails?1:0);
