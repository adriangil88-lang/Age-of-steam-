// Escenario (oráculo 2): un grupo de fichas no puede unir un Pueblo consigo mismo (reglamento, «Completed Railroad Links»).
const E=require('../engine3.js'),R=require('../rules.js'),E2=require('../engine2.js'),fs=require('fs');
let tested=0,rejected=0,bad=[];
for(const k of ['rustbelt','germany','southern','hungary']){
  const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
  for(const [T] of M.towns){ const nb=M.nb.get(T);
    for(let e=0;e<6;e++){ const n1=nb[e],n2=nb[(e+1)%6]; if(n1==null||n2==null||n1===-1||n2===-1||M.cities.has(n1)||M.cities.has(n2)||M.towns.has(n1)||M.towns.has(n2)) continue;
      const G=new E.Game(M,3,{seed:1}); const B=G.B; const place=(h,tks,want)=>{ for(const tk of tks) for(let r=0;r<6;r++){ const ps=E.tilePaths(tk,r); if(!want(ps)) continue; const ev=E2.evalPlacement(B,0,h,tk,r,{strictConn:false}); if(ev.ok){ const ap=E2.applyPlacement(B,0,h,tk,r,1,{}); if(ap.ok) return true; } } return false; };
      const eT=(e+1)%6, eN=e; // desde n1: aristas hacia T y hacia n2
      const d1T=nb[e]===n1? (M.nb.get(n1).indexOf(T)):-1, d1N=M.nb.get(n1).indexOf(n2), d2T=M.nb.get(n2).indexOf(T), d2N=M.nb.get(n2).indexOf(n1);
      if([d1T,d1N,d2T,d2N].some(x=>x<0)) continue;
      const okT=place(T,['T3H','T3L','T3R','T3S','T1'].filter(x=>true),ps=>ps.some(p=>p[0]===(e)) && ps.some(p=>p[0]===((e+1)%6)));
      if(!okT) continue;
      const has=(ps,a,b)=>ps.some(p=>(p[0]===a&&p[1]===b)||(p[0]===b&&p[1]===a));
      if(!place(n1,['A','G','S'],ps=>has(ps,d1T,d1N))) continue;
      // intento de cerrar el bucle
      let acc=false; for(const tk of ['A','G','S']) for(let r=0;r<6;r++){ if(!has(E.tilePaths(tk,r),d2N,d2T)) continue; const ev=E2.evalPlacement(B,0,n2,tk,r,{strictConn:false}); if(ev.ok) acc=true; }
      tested++; if(acc) bad.push(k+' T'+T+' e'+e); else rejected++; } } }
console.log('escenarios',tested,'rechazados',rejected,'aceptados(mal)',bad.length,bad.slice(0,3).join(';')); process.exit(bad.length||!tested?1:0);
