// ORÁCULO 3 — invariantes de ESTADO + determinismo + deshacer. Independiente de los oráculos 1 y 2 (no usa eventos ni sus grafos):
// tras CADA acción recalcula sobre el estado crudo (B.hex, goods, jugadores) las leyes que el reglamento exige siempre.
// Además: (R) reproducir la partida con las mismas acciones debe dar el mismo estado final; (U) snapState/restoreState + repetir la acción = mismo resultado.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js'),T=require('../engine1.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,western,germany,france,poland,hungary,finland,barbados,stlucia').split(',');
const N=+(process.env.N||3),S0=+(process.env.SEED||4242),MAXST=8000; const V={},C={};
const viol=(id,m)=>{(V[id]=V[id]||[]).push(m)}, cnt=id=>C[id]=(C[id]||0)+1;
const load=(k)=>R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
const hash=G=>JSON.stringify([G.players.map(p=>[p.cash,p.income,p.shares,p.loco,p.elim,p.action]),[...G.B.hex].map(([h,x])=>[h,x.tile,x.town,x.paths.map(q=>[q.a,q.b,q.o])]).sort(),[...G.goods].map(([k,v])=>[k,v.slice().sort()]).sort(),G.bag,G.display.map(b=>b.cube),G.turn,G.phase,G.B.supply,G.B.disks,[...G.B.newCity]]);
const NB=(M,h,e)=>{const n=M.nb.get(h)[e];return n===-1?undefined:n};
function inv(G,k,tag){
  const M=G.M,B=G.B,isCity=n=>M.cities.has(n)||B.newCity.has(n);
  // I1 conservación de fichas y discos de pueblo
  const used={}; let towns=0; for(const [h,x] of B.hex){ used[x.tile]=(used[x.tile]||0)+1; if(x.town)towns++; }
  for(const kk of T.TILE_KEYS){ cnt('I1'); const tot=(B.supply[kk]||0)+(used[kk]||0); if(tot!==T.TILES[kk].n) viol('I1',k+' '+tag+': ficha '+kk+' suma '+tot+' ≠ '+T.TILES[kk].n); }
  cnt('I1b'); if(towns+B.disks!==8) viol('I1b',k+' '+tag+': discos de pueblo '+towns+'+'+B.disks);
  // I2 geometría
  for(const [h,x] of B.hex){ cnt('I2'); if(isCity(h)) viol('I2',k+' '+tag+': ficha sobre ciudad '+h);
    const hc=M.cells.get(h); if(!hc) viol('I2',k+' '+tag+': hex inexistente '+h);
    const tile=T.TILES[x.tile]; if(!tile) viol('I2',k+' '+tag+': ficha desconocida '+x.tile);
    for(const q of x.paths) for(const e of [q.a,q.b]) if(e>=0){ if(e>5) viol('I2',k+' borde>5'); if(NB(M,h,e)===undefined&&!x.town) viol('I2',k+' '+tag+': vía sale del tablero '+h+' e'+e); } }
  // I3 vías de distinto dueño nunca se tocan directamente (fuera de pueblos/ciudades)
  for(const [h,x] of B.hex){ if(x.town||M.towns.has(h)) continue; for(const q of x.paths) for(const e of [q.a,q.b]){ if(e<0) continue; const n=NB(M,h,e); if(n===undefined||isCity(n)) continue; const y=B.hex.get(n); if(!y||y.town||M.towns.has(n)) continue; const r=y.paths.find(z=>z.a===(e+3)%6||z.b===(e+3)%6); cnt('I3'); if(r&&q.o>=0&&r.o>=0&&q.o!==r.o) viol('I3',k+' '+tag+': vías de J'+q.o+' y J'+r.o+' se tocan en '+h+'/'+n); } }
  // I4 jugadores
  const acts=new Set(); for(const p of G.players){ cnt('I4'); if(p.cash<0&&!p.elim) viol('I4',k+' '+tag+': efectivo negativo J'+p.id+' '+p.cash); if(p.loco<1||p.loco>6) viol('I4',k+' '+tag+': locomotora '+p.loco); if(p.shares<2||p.shares>E.MAX_SHARES) viol('I4',k+' '+tag+': acciones '+p.shares); if(p.income<0&&!p.elim) viol('I4',k+' '+tag+': ingreso<0 sin eliminar J'+p.id); if(p.action){ if(acts.has(p.action)&&!(k==='france'&&p.action==='URBANIZATION')) viol('I4',k+' '+tag+': acción repetida '+p.action); acts.add(p.action);} }
  // I5 cubos: ninguno en sitios imposibles, nada negativo
  for(const [n,cs] of G.goods){ cnt('I5'); if(cs.length&&!(M.cities.has(n)||M.towns.has(n)||B.newCity.has(n)||(M.zones&&M.zones.has&&M.zones.has(n))||(k==='stlucia'&&M.cells.has(n)))) viol('I5',k+' '+tag+': cubos en nodo no válido '+n); }
  for(const c in G.bag) if(G.bag[c]<0) viol('I5',k+' bolsa negativa '+c);
  // I6 una vía por casilla máx. 2 caminos y sin bordes duplicados
  for(const [h,x] of B.hex){ cnt('I6'); const used=new Set(); for(const q of x.paths) for(const e of [q.a,q.b]) if(e>=0){ if(used.has(e)&&!x.town) viol('I6',k+' '+tag+': borde repetido en '+h+' e'+e); used.add(e); } }
}
const done=[];
for(const k of maps){ if(!fs.existsSync(__dirname+'/../'+k+'.json')) continue;
 for(let n=0;n<N;n++){
  const nP=k==='barbados'?1:k==='stlucia'?2:3+n%4; const seed=S0+n*7;
  const mk=()=>new E.Game(load(k),nP,{seed});
  let G; try{G=mk();}catch(e){viol('INIT',k+': '+e.message);continue;}
  const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:+(process.env.TEMP||0.8)})); const log=[]; let st=0, undoChecks=0; const hl=[];
  inv(G,k,'ini');
  while(!G.over&&st<MAXST){ st++; const pd=G.pending; if(!pd) break; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0);
    const doUndo=(st%97===0&&undoChecks<6);
    let snap=null,h0=null; if(doUndo){ snap=G.snapState(); h0=hash(G); }
    const aj=JSON.parse(JSON.stringify(a)); const r=G.act(a); log.push(aj); hl.push(hash(G));
    if(!r.ok){ // acción rechazada: el estado no debe cambiar... (la IA a veces propone ilegal) y se usa recuperación
      if(pd.type==='build'){ log.push({done:true}); G.act({done:true}); hl.push(hash(G)); } else { const b={n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}; log.push(b); G.act(b); hl.push(hash(G)); } }
    if(doUndo&&r.ok){ const h1=hash(G); G.restoreState(snap); cnt('U'); if(hash(G)!==h0) viol('U',k+' paso '+st+': restoreState no devuelve el estado previo'); const r2=G.act(a); if(!r2.ok||hash(G)!==h1) viol('U',k+' paso '+st+': repetir la acción tras restaurar da otro resultado'); undoChecks++; }
    inv(G,k,'t'+G.turn+' paso '+st); }
  // R: reproducción determinista
  if(G.over){ cnt('R'); const G2=mk(); let ok=true; let i=0; for(const a of log){ if(G2.over) break; const r=G2.act(a); if(process.env.DBGR&&i<hl.length&&hash(G2)!==hl[i]&&ok){ ok=false; console.log('DIVERGE',k,n,'paso',i,JSON.stringify(a).slice(0,200),r.ok,r.why); } i++; }
    if(hash(G2)!==hash(G)) viol('R',k+' n'+n+': reproducir las mismas acciones da otro estado final'); }
  else viol('END',k+' n'+n+': la partida no terminó en '+MAXST+' pasos');
  // F: puntos finales: cada total = 3*ingreso + tramos - 3*acciones (recalculado aparte)
  if(G.over&&!G.cfg.finalScore){ for(const s of G.scores()){ cnt('F'); if(s.vp!==3*s.income+s.track-3*s.shares+(G.cfg.extraVP?G.cfg.extraVP(G,s):0)) viol('F',k+' PV inconsistentes'); } }
  done.push(k+' n'+n+' pasos '+st); }
}
console.log('COMPROBACIONES',JSON.stringify(C)); const t=Object.values(V).reduce((a,b)=>a+b.length,0); for(const id of Object.keys(V)){ console.log(id,V[id].length,V[id].slice(0,4).join(' | ')); } console.log('VIOLACIONES',t);
