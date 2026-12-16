// ORÁCULO 2 (independiente del oráculo 1 y del análisis de red del motor).
// Reconstruye desde cero (a) el grafo de enlaces a partir de las fichas puestas, (b) la lista completa de movimientos legales,
// (c) un libro de cuentas «sombra» (efectivo, ingresos, acciones) a partir de los eventos, (d) los PV finales y (e) la secuencia de fases.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,western,germany,france,poland,hungary,finland,barbados,stlucia').split(',');
const N=+(process.env.N||4), S0=+(process.env.SEED||9100); const V={}; let checks={};
const viol=(id,m)=>{(V[id]=V[id]||[]).push(m);}; const cnt=id=>checks[id]=(checks[id]||0)+1;
const redT=i=>i>49?10:i>=41?8:i>=31?6:i>=21?4:i>=11?2:0;

// ---- (a) grafo propio: inundación por puntos de unión, sin union-find ----
function myLinks(G){
  const M=G.M,B=G.B; const paths=[]; const at=new Map();
  for(const [h,hx] of B.hex) hx.paths.forEach((p,i)=>{ const k=paths.length; paths.push({h,i,a:p.a,b:p.b,o:p.o}); at.set(h+':'+p.a,k); if(p.b>=0) at.set(h+':'+p.b,k); });
  const isCity=n=>M.cities.has(n)||B.newCity.has(n);
  const nbrs=k=>{ const p=paths[k]; const out=[],ends=[]; for(const e of [p.a,p.b]){ if(e<0){ ends.push({node:p.h}); continue; } const n=M.nb.get(p.h)[e];
      if(n===-1||n===undefined){ ends.push({off:true}); continue; } if(isCity(n)){ ends.push({node:n}); continue; }
      const q=at.get(n+':'+((e+3)%6)); if(q!==undefined) out.push(q); else ends.push({open:true}); } return {out,ends}; };
  const seen=new Set(); const links=[]; let off=0;
  paths.forEach((_,k0)=>{ if(seen.has(k0)) return; const comp=[]; const st=[k0]; seen.add(k0); const ends=[];
    while(st.length){ const k=st.pop(); comp.push(k); const {out,ends:en}=nbrs(k); ends.push(...en); for(const q of out) if(!seen.has(q)){ seen.add(q); st.push(q); } }
    if(ends.some(e=>e.off)) off++;
    const nodes=ends.filter(e=>e.node!==undefined).map(e=>e.node);
    const owners=[...new Set(comp.map(k=>paths[k].o).filter(o=>o>=0))];
    const complete=ends.length===2&&nodes.length===2&&nodes[0]!==nodes[1];
    const real=comp.filter(k=>paths[k].b>=0).length;
    links.push({pk:comp.map(k=>paths[k].h+':'+[paths[k].a,paths[k].b].sort((x,y)=>x-y).join('-')),key:comp.map(k=>paths[k].h+'.'+paths[k].i).sort().join('|'),nodes:nodes.slice().sort((x,y)=>x-y),complete,owners,sections:real+1,hexes:new Set(comp.map(k=>paths[k].h)),ends});
  });
  return {links,off};
}
function sectionsOfPlayer(G,p){ let s=0; for(const l of myLinks(G).links) if(l.complete&&l.owners.length===1&&l.owners[0]===p) s+=l.sections; return s; }


const cloneHex=B=>{ const m=new Map(); for(const [h,x] of B.hex) m.set(h,{tile:x.tile,town:x.town,paths:x.paths.map(q=>({a:q.a,b:q.b,o:q.o}))}); return m; };
const serH=x=>x?x.tile+'/'+x.paths.map(q=>pairKey(q)).sort().join(','):'';
const pairKey=q=>[q.a,q.b].sort((x,y)=>x-y).join('-');
function total(G){const t={}; const add=c=>t[c]=(t[c]||0)+1; for(const c in G.bag) t[c]=(t[c]||0)+G.bag[c];
  for(const b of G.display) if(b.cube) add(b.cube); for(const [,cs] of G.goods) for(const c of cs) add(c);
  if(G.zoneReserve) for(const c of G.zoneReserve) add(c);
  if(G.prod) for(const c of G.prod.cubes) add(c);
  for(const q of G.chq||[]){ if(q.data&&q.data.cube) add(q.data.cube); if(q.data&&q.data.cubes) for(const c of q.data.cubes) add(c); } return t; }
// ¿toda la vía de p está conectada a una ciudad a través de su propia vía (los pueblos conectan)?
function connectedOK(G,p,L){ const M=G.M,B=G.B; const mine=L.links.filter(l=>l.owners.includes(p)); const isCity=n=>M.cities.has(n)||B.newCity.has(n);
  const reach=new Set(); for(const l of mine) for(const e of l.ends) if(e.node!==undefined&&isCity(e.node)) reach.add(e.node);
  let ch=true; while(ch){ ch=false; for(const l of mine){ const ns=l.ends.filter(e=>e.node!==undefined).map(e=>e.node); if(ns.some(n=>reach.has(n))) for(const n of ns) if(!reach.has(n)){ reach.add(n); ch=true; } } }
  const bad=mine.filter(l=>!l.ends.some(e=>e.node!==undefined&&reach.has(e.node))); return bad; }

// ---- (b) movimientos legales propios ----
function myMoves(G,pl,L){
  const M=G.M,B=G.B; const adj=new Map(); const comp=L.links.filter(l=>l.complete);
  for(const l of comp){ const [a,b]=l.nodes; for(const [x,y] of [[a,b],[b,a]]){ if(!adj.has(x)) adj.set(x,[]); adj.get(x).push({to:y,l}); } }
  const colorOf=n=>M.cities.has(n)?M.cities.get(n).color:(B.newCity.has(n)?E.NEWCITY[B.newCity.get(n)].color:null);
  const out=new Map(); const ownerOf=new Map(L.links.map(l=>[l.key,l.owners]));
  for(const [node,cubes] of G.goods){ if(!adj.has(node)) continue;
    for(const col of new Set(cubes)){ const seen=new Set([node]); const path=[];
      const dfs=u=>{ for(const {to,l} of adj.get(u)||[]){ if(seen.has(to)||path.length>=pl.loco) continue; path.push(l.key); seen.add(to);
          const cc=M.cities.get(to); if(cc&&cc.multi?cc.multi.includes(col):colorOf(to)===col) out.set(node+'>'+to+'|'+col+'|'+path.join('/'),path.map(x=>ownerOf.get(x))); else dfs(to); path.pop(); seen.delete(to); } };
      dfs(node); } }
  return out;
}

for(const k of maps){ if(!fs.existsSync(__dirname+'/../'+k+'.json')) continue;
 for(let n=0;n<N;n++){
  const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
  const nP=k==='barbados'?1:k==='stlucia'?2:(3+n%4>6?6:3+n%4);
  let G; try{G=new E.Game(M,nP,{seed:S0+n});}catch(e){viol('INIT',k+': '+e.message);continue;}
  const C=M.cfg; if(process.env.STRESS&&!M.cfg.solo){ G.players.forEach((p,i)=>{ p.income=[12,22,35,44,52,30][i%6]; p.loco=[3,6,5,2,4,1][i%6]; p.cash=40; }); } const plainMove=!C.moveOk&&!C.linkBlocked&&!C.stopAtForeign&&!C.hexCubes&&!C.publicPairs&&!C.specialLink&&!C.maxLinks&&!C.accepts&&!C.cottonRemoved&&!C.multi;
  const plainLedger=!C.expenses&&!C.reduction&&!C.afterDeliver&&!C.adjustCost&&!C.costFn&&!C.terrainCost&&!C.flatCost&&!C.engineerHalf&&!C.noBankrupt&&!C.extraVP&&!C.buybackShare&&!C.eastWestBonus&&!C.afterPlace&&!C.afterBuildTurn&&!C.noBidding&&!C.startCash&&!C.afterAction&&!C.growth&&!C.solo&&!C.hexCubes&&!C.cottonRemoved&&!C.onUrbanize&&!C.afterGrowth;
  const ID=(r,m)=>viol(r,k+' p'+nP+' s'+n+' t'+G.turn+': '+m);
  // libro sombra
  const sh=G.players.map(p=>({cash:p.cash,inc:p.income,sh:p.shares,elim:false,loco:p.loco}));
  const sync=()=>G.players.forEach((p,i)=>{ sh[i].cash=p.cash; sh[i].inc=p.income; sh[i].sh=p.shares; sh[i].loco=p.loco; sh[i].elim=p.elim; });
  const compare=(where)=>{ if(!plainLedger) return; G.players.forEach((p,i)=>{ cnt('LEDGER');
      if(p.cash!==sh[i].cash) ID('LEDGER',where+': p'+i+' efectivo motor '+p.cash+' sombra '+sh[i].cash);
      if(p.income!==sh[i].inc) ID('LEDGER',where+': p'+i+' ingreso motor '+p.income+' sombra '+sh[i].inc);
      if(p.shares!==sh[i].sh) ID('LEDGER',where+': p'+i+' acciones motor '+p.shares+' sombra '+sh[i].sh); if(p.elim!==sh[i].elim) ID('LEDGER',where+': p'+i+' eliminado motor '+p.elim+' sombra '+sh[i].elim); }); };
  const seq=[]; const PH=['issue','bid','order','action','place','undo','urban','pass','loco','move','income','expenses','elim','reduction','random','prodplace','dice','grow','turn','endbuild','special','cotton','pay','log']; let phaseMax=0;
  const ORD={issue:1,bid:2,order:2,pay:2,action:3,urban:4,place:4,undo:4,special:4,endbuild:4,pass:5,move:5,cotton:5,income:6,expenses:7,elim:7,reduction:8,random:9,prodplace:9,dice:9,grow:9,turn:10};
  let evI=0; const nTurnAct=new Set();
  const processEvents=()=>{ for(;evI<G.events.length;evI++){ const e=G.events[evI]; if(e.t==='log') continue; deep(e);
      const o=ORD[e.t]; if(o&&!(C.orderFirst)){ if(o<phaseMax&&e.t!=='loco'&&e.t!=='pay'&&e.t!=='prodplace'&&e.t!=='grow'&&e.t!=='pass'&&!(e.t==='cotton')) ID('PHASE','evento «'+e.t+'» fuera de secuencia (fase '+phaseMax+')'); if(e.t==='turn') phaseMax=0; else phaseMax=Math.max(phaseMax,o); cnt('PHASE'); }
      if(e.t==='issue'){ sh[e.p].sh+=e.n; sh[e.p].cash+=5*e.n; }
      else if(e.t==='pay'){ sh[e.p].cash-=e.amt; }
      else if(e.t==='place'){ sh[e.p].cash-=e.cost; }
      else if(e.t==='undo'){ sync(); }
      else if(e.t==='elim'){ sh[e.p].el2=true; }
      else if(e.t==='action'){ nTurnAct.add(e.t); if(e.action==='LOCOMOTIVE'&&sh[e.p].loco<6) sh[e.p].loco++; }
      else if(e.t==='move'){ const gp=G.__lastPd; let own=null; if(gp&&gp.__own&&gp.__lastKey) own=gp.__own.get(gp.__lastKey); if(own){ for(const ow of own) for(const o of ow) if(!(sh[o].elim||sh[o].el2)) sh[o].inc++; const eg=e.gains.slice().sort().join(); const mg=[].concat(...own.map(ow=>ow.filter(o=>!(sh[o].elim||sh[o].el2)))).sort().join(); if(eg!==mg) ID('GAINS','ingresos del recorrido motor ['+eg+'] propio ['+mg+']'); cnt('GAINS'); } else for(const g of e.gains) sh[g].inc++; }
      else if(e.t==='income'){ sh.forEach(s=>{ if(!s.elim) s.cash+=s.inc; }); }
      else if(e.t==='expenses'){ sh.forEach((s,i)=>{ if(s.elim) return; const ex=s.sh+s.loco; if(s.cash>=ex) s.cash-=ex; else { const ow=ex-s.cash; s.cash=0; s.inc-=ow; if(s.inc<0&&plainLedger) s.elim=true; } }); }
      else if(e.t==='reduction'){ sh.forEach(s=>{ if(!s.elim) s.inc=Math.max(0,s.inc-redT(s.inc)); }); }
      else if(e.t==='loco'){ let q=evI-1; while(q>0&&(G.events[q].t==='log'||G.events[q].t==='zone')) q--; const pe=G.events[q]; if(!(pe&&pe.t==='action'&&pe.p===e.p&&pe.action==='LOCOMOTIVE')&&sh[e.p].loco<6) sh[e.p].loco++; }
    } };

  const T0=total(G); { const ini=G.players.every(p=>p.shares===2&&p.income===0)&&true; cnt('SETUP');
    if(!C.startCash&&!C.solo&&!C.setup&&!C.afterSetup){ for(const p of G.players){ if(p.cash!==10||p.shares!==2||p.income!==0||p.loco!==(C.startLoco||1)) ID('SETUP','estado inicial de p'+p.id+': $'+p.cash+' acc '+p.shares+' ing '+p.income+' loco '+p.loco); }
      if([...G.order].sort().join()!==[...Array(nP).keys()].join()) ID('SETUP','orden inicial no es permutación');
      if(G.display.some(b=>!b.cube)) ID('SETUP','el panel de mercancías no empieza lleno');
      const exp={red:20,blue:20,purple:20,yellow:20,black:16,white:(G.cfg.useWhite||C.cottonRemoved)?14:0}; for(const c in exp) if((T0[c]||0)!==exp[c]) ID('SETUP','cubos '+c+' '+(T0[c]||0)+' vs '+exp[c]); } }
  const S={order:G.order.slice(),bids:null,pays:[],acts:[],actSeq:null,actIdx:0,passEl:new Set(),tAct:{},bl:[],ml:[],bsnap:null,bc:{},urb:{},lastPlacer:null,passed:{}};

  const plainCost=!C.costFn&&!C.terrainCost&&!C.flatCost&&!C.adjustCost&&!C.engineerHalf&&!C.replaceCostFn&&!C.townFree&&!C.halfCost&&!C.urbanReplace&&!C.placeCostFn&&!C.townBase&&!C.townPerExit&&!C.townReplaceCost;
  const nlim=pid=>G.players[pid].action==='ENGINEER'&&!C.engineerHalf?4:3;
  const seqOK=!C.orderFirst&&!C.customOrder&&!C.solo&&!C.noBidding;
  S.actSeq=S.order.filter(i=>true); S.lc={};
  const deep=(e)=>{
    const PRE=G.__PRE||{}; 
    if(e.t==='turn'){ S.prevEv=S.evl||[]; S.evl=[]; S.passEl=new Set(Object.entries(S.tAct).filter(([,a])=>a==='TURN_ORDER').map(([q])=>+q)); S.tAct={}; S.bl=[]; S.ml=[]; S.lc={}; S.urb={}; S.passed={}; S.actIdx=0; S.actSeq=S.order.filter(i=>!(sh[i].elim||sh[i].el2)); }
    if(e.t==='pay'&&S.bids) S.pays.push(e);
    if(e.t==='bid'&&seqOK){ if(!S.bids) S.bids={active:S.order.filter(i=>!(sh[i].elim||sh[i].el2)),cur:0,best:0,b:{},dropped:[],cb:(PRE.cash||G.players.map(x=>x.cash))};
      const B=S.bids; const ex=B.active[B.cur]; cnt('BIDSEQ'); if(ex!==e.p) ID('BIDSEQ','le tocaba pujar a p'+ex+' y actúa p'+e.p);
      if(e.drop){ B.dropped.push(e.p); B.active.splice(B.cur,1); }
      else if(e.pass){ if(!S.passEl.has(e.p)||S.passed[e.p]) ID('BIDPASS','p'+e.p+' pasa sin tener derecho (acción Orden de turno del turno anterior, una vez)'); S.passed[e.p]=1; B.cur=(B.cur+1)%B.active.length; }
      else { if(!(e.v>B.best)) ID('BID','puja '+e.v+' no supera '+B.best); if(e.v>B.cb[e.p]) ID('BID','puja '+e.v+' > dinero '+B.cb[e.p]); if(e.v<1) ID('BID','puja inferior a $1'); B.best=e.v; B.b[e.p]=e.v; B.cur=(B.cur+1)%B.active.length; }
      if(B.cur>=B.active.length) B.cur=0; }
    if(e.t==='order'){ const B=S.bids; if(B&&seqOK){ cnt('BIDPAY'); const N=B.active.length+B.dropped.length; const win=B.active[0]; const fo=[win].concat(B.dropped.slice().reverse()); const pay={};
        B.dropped.forEach((q,i)=>{ const bq=B.b[q]||0; pay[q]= i===0?0:(i===B.dropped.length-1?bq:Math.ceil(bq/2)); }); pay[win]=B.b[win]||0;
        if(fo.join()!==e.order.join()) ID('BIDORDER','nuevo orden motor ['+e.order+'] propio ['+fo+']');
        for(const q in pay){ const paid=S.pays.filter(x=>x.p===+q).reduce((a,x)=>a+x.amt,0); const ex=Math.min(B.cb[q],pay[q]); if(paid!==ex) ID('BIDPAY','p'+q+' pagó '+paid+' esperado '+ex+' (pujas '+JSON.stringify(B.b)+', retiradas '+B.dropped+')'); } }
      S.order=e.order.slice(); S.actSeq=S.order.filter(i=>!(sh[i].elim||sh[i].el2)); S.actIdx=0; S.bids=null; S.pays=[]; }
    (S.evl=S.evl||[]).push([e.t,e.p,e.action||'']); if(e.t==='action'){ S.tAct[e.p]=e.action; if(seqOK&&S.actSeq){ cnt('ACTSEQ'); const ex=S.actSeq[S.actIdx++]; if(ex!==e.p) ID('ACTSEQ','elige acción p'+e.p+' pero tocaba p'+ex); }
      if(Object.values(S.tAct).filter(x=>x===e.action).length>1&&!C.actionCap) ID('ACTION','acción '+e.action+' elegida dos veces'); }
    if(e.t==='issue'){ if(sh[e.p].sh>15) ID('SHARES','más de 15 acciones emitidas'); }
    if(e.t==='move'||e.t==='pass'||e.t==='loco'){ let q=evI-1; while(q>0&&(G.events[q].t==='log'||G.events[q].t==='zone')) q--; const pe=G.events[q]; const actLoco=e.t==='loco'&&pe&&pe.t==='action'&&pe.p===e.p&&pe.action==='LOCOMOTIVE';
      if(!actLoco){ S.ml.push(e.p); if(e.t==='loco'){ S.lc[e.p]=(S.lc[e.p]||0)+1; if(S.lc[e.p]>1) ID('LOCO','p'+e.p+' mejora la locomotora dos veces en el mismo turno'); } } }
    if(e.t==='special'&&typeof firstTile!=='undefined') firstTile[e.p]=1; if(e.t==='place'||e.t==='special'){ S.bc[e.p]=(S.bc[e.p]||0)+1; S.lastPlacer=e.p; if(S.bc[e.p]>nlim(e.p)&&!C.buildLimit&&!C.engineerHalf) ID('BUILDLIM','p'+e.p+' coloca '+S.bc[e.p]+' (máx '+nlim(e.p)+')'); }
    if(e.t==='undo'&&S.lastPlacer!=null) S.bc[S.lastPlacer]=Math.max(0,(S.bc[S.lastPlacer]||0)-1);
    if(e.t==='place'){ cnt('PLACE'); const old=PRE.hex&&PRE.hex.get(e.h); const nw=G.B.hex.get(e.h); const T=E.TILES[e.tile]; const cell=M.cells.get(e.h); const isTown=M.towns.has(e.h);
      if(!cell||cell.t==='city') ID('PLACE','ficha sobre '+(cell&&cell.t)); if(T.kind==='town'&&!isTown) ID('PLACE','ficha dedicada de pueblo fuera de un pueblo');
      if(!nw){ ID('PLACE','no hay ficha tras colocar'); return; }
      if(!old&&PRE.hex===null) return;
      if(old){ const newSet=new Set(nw.paths.map(pairKey)); const oldSet=new Set(old.paths.map(pairKey));
        if(isTown){ const ne=nw.paths.map(q=>q.a); for(const x of old.paths.map(q=>q.a)) if(!ne.includes(x)) ID('REPL','el pueblo pierde la salida '+x); if(old.paths.length===nw.paths.length&&[...newSet].every(x=>oldSet.has(x))) ID('REPL','sustitución sin cambio (pueblo)'); }
        else { const Lp=myLinks({M,B:{hex:PRE.hex,newCity:PRE.nc}}); const lost=old.paths.map((q,i)=>({q,i})).filter(x=>!newSet.has(pairKey(x.q)));
          for(const {q,i} of lost){ if(q.o!==-1&&q.o!==e.p) ID('REPL','altera la vía de p'+q.o); const lk=Lp.links.find(l=>l.key.split('|').includes(e.h+'.'+i)); if(lk&&lk.complete) ID('REPL','redirige una vía de enlace completo'); }
          if(!lost.length&&old.paths.length===nw.paths.length) ID('REPL','sustitución sin cambio'); }
        for(const q of old.paths) if(q.o>=0&&q.o!==e.p){ const m=nw.paths.find(z=>pairKey(z)===pairKey(q)); if(!m||m.o!==q.o) ID('REPL','vía de p'+q.o+' alterada o con otro dueño'); } }
      if(plainCost){ const ends=T.kind==='town'?T.exits.length:T.paths.length*2; let ex;
        if(isTown) ex=old?3:1+ends; else if(!old){ const b=T.kind==='simple'?2:T.kind==='coexist'?3:4; ex=b+(cell.t==='river'?1:cell.t==='mount'?2:0); } else ex=(E.TILES[old.tile].kind==='simple'&&T.kind==='crossing')?3:2;
        if(cell.t!=='dgreen'&&e.cost!==ex) ID('COST','casilla '+cell.t+(isTown?' (pueblo)':'')+' ficha '+e.tile+(old?' sobre '+old.tile:'')+': motor $'+e.cost+' esperado $'+ex); cnt('COST'); } }
    if(e.t==='urban'){ cnt('URBAN'); if(S.bsnap){ (S.bsnap.urb=S.bsnap.urb||[]).push(e.h); } const nc=G.B.newCity; if(!M.towns.has(e.h)) ID('URBAN','Nueva Ciudad fuera de un pueblo'); if(!C.urbanReplace&&PRE.nc&&PRE.nc.has(e.h)) ID('URBAN','Nueva Ciudad sobre otra Nueva Ciudad'); if(G.B.hex.has(e.h)) ID('URBAN','la ficha anterior no se retiró');
      if(nc.get(e.h)!==e.letter) ID('URBAN','letra '+nc.get(e.h)+' vs '+e.letter); if([...nc.values()].filter(x=>x===e.letter).length>1) ID('URBAN','letra repetida'); if(nc.size>8) ID('URBAN','más de 8 Nuevas Ciudades');
      if(G.players[e.p].action!=='URBANIZATION') ID('URBAN','Urbanización sin elegir la acción'); S.urb[e.p]=(S.urb[e.p]||0)+1; if(S.urb[e.p]>1&&!C.urbanTwice) ID('URBAN','dos Nuevas Ciudades en el mismo turno de p'+e.p); }
    if(e.t==='elim'){ const Lc=myLinks(G); if(Lc.links.some(l=>!l.complete&&l.owners.includes(e.p))) ID('ELIM','p'+e.p+' eliminado conserva vía sin terminar'); cnt('ELIM'); }
    if(e.t==='endbuild'){ S.bl.push(e.p); const bs=S.bsnap; cnt('ENDBUILD');
      if(bs&&bs.p===e.p){ const nowL=myLinks(G); const preSet=new Set(); for(const [h,x] of bs.hex) for(const q of x.paths) preSet.add(h+':'+pairKey(q)); const fresh=l=>l.pk.some(x=>!preSet.has(x)); const preL=myLinks({M,B:{hex:bs.hex,newCity:bs.nc}}); const touched=new Set(); for(const [h,x] of G.B.hex) if(serH(x)!==serH(bs.hex.get(h))) touched.add(h); for(const h of bs.hex.keys()) if(!G.B.hex.has(h)) touched.add(h);
        const uh=new Set(bs.urb||[]); const tn=[...touched].filter(h=>!uh.has(h)).length; if(tn>nlim(e.p)&&!C.buildLimit&&!C.engineerHalf) ID('BUILDLIM','p'+e.p+' modificó '+tn+' casillas (máx '+nlim(e.p)+')');
        for(const l of nowL.links){ if(l.owners.includes(e.p)&&!l.complete){ if(!fresh(l)) ID('LAPSE','p'+e.p+' conserva vía sin terminar no ampliada este turno'); } if(l.owners.length>1) ID('OWN','cadena con dos dueños'); if(l.hexes.size&&fresh(l)&&!l.pk.every(x=>!preSet.has(x)&&false)&&l.owners.some(o=>o!==e.p)) ID('OWN','cadena tocada por p'+e.p+' con dueño ajeno '+l.owners); }
        const pk=new Map(preL.links.filter(l=>l.complete).map(l=>[l.key,l.owners.join()])); for(const l of nowL.links) if(l.complete&&pk.has(l.key)&&pk.get(l.key)!==l.owners.join()) ID('OWN','el dueño de un enlace completo cambió ('+pk.get(l.key)+' → '+l.owners+')');
        const bad=connectedOK(G,e.p,nowL); if(bad.length&&!C.noConnectRule) ID('CONNECT','p'+e.p+' deja '+bad.length+' tramo(s) propios sin conexión a una ciudad'); }
      S.bsnap=null; }
    if(e.t==='income'){ cnt('SEQ'); const alive=S.order.filter(i=>!(sh[i].elim||sh[i].el2)); const fb=Object.entries(S.tAct).find(([,a])=>a==='FIRST_BUILD'); const fm=Object.entries(S.tAct).find(([,a])=>a==='FIRST_MOVE'); const qq=f=>f?[+f[0]].concat(alive.filter(i=>i!==+f[0])):alive;
      if(seqOK&&!C.buildFirst&&!C.actions){ if(S.bl.join()!==qq(fb).join()) ID('BUILDSEQ','construyen en orden ['+S.bl+'] esperado ['+qq(fb)+']'); const em=qq(fm).concat(qq(fm)); if(S.ml.join()!==em.join()&&process.env.DUMP){ console.log('PREV',JSON.stringify(S.prevEv),'CUR',JSON.stringify(S.evl));  let i=G.events.length-60; console.log(JSON.stringify(G.events.slice(i).filter(x=>['move','loco','pass','action','turn','pay','income','endbuild'].includes(x.t)).map(x=>[x.t,x.p,x.action||x.n||'',x.gains?JSON.stringify(x.gains):''])).slice(0,1800)); } if(S.ml.join()!==em.join()) ID('MOVESEQ','mueven en orden ['+S.ml+'] esperado ['+em+']'); } }
  };

  if(!C.growth&&!C.beforeGrowth&&!C.afterGrowth&&!C.growSecs&&!C.bothSides&&!C.hexCubes&&C.dice==null){ const og=G.doGrowth.bind(G);
    G.doGrowth=function(){ const disp=G.display.map(b=>({sec:b.sec,col:b.col,row:b.row,cube:b.cube})); const gb=new Map([...G.goods].map(([h,c])=>[h,c.slice()])); const nev=G.events.length; og();
      const de=G.events.slice(nev).find(e=>e.t==='dice'); const dice=de?de.dice:[]; cnt('GROWTH');
      if(dice.length!==nP) ID('GROWTH','dados '+dice.length+' vs jugadores '+nP); if(dice.some(d=>d<1||d>6||d!==(d|0))) ID('GROWTH','dado fuera de rango');
      const exp=new Map([...gb].map(([h,c])=>[h,c.slice()])); const add=(h,c)=>{ if(!exp.has(h)) exp.set(h,[]); exp.get(h).push(c); };
      const rowsOf=(sec,col)=>disp.filter(b=>b.sec===sec&&b.col===col).sort((x,y)=>x.row-y.row);
      for(const sec of ['L','D']){ for(let q=1;q<=6;q++){ const n=dice.filter(d=>d===q).length; const city=[...M.cities.values()].find(c=>c.multi?(c.multiSide===sec&&c.multiNums&&c.multiNums.includes(q)):(c.num===q&&c.light===(sec==='L'))); if(!city||!n) continue; let m=0; for(const b of rowsOf(sec,String(q))){ if(m>=n) break; if(b.cube){ add(city.id,b.cube); b.cube=null; m++; } } }
        for(const l of (sec==='L'?['A','B','C','D']:['E','F','G','H'])) for(const [h,ll] of G.B.newCity) if(ll===l) for(const b of rowsOf(sec,l)) if(b.cube){ add(h,b.cube); b.cube=null; } }
      for(const [h,c] of exp){ const got=(G.goods.get(h)||[]).slice().sort().join(); if(got!==c.slice().sort().join()) ID('GROWTH','ciudad '+h+' tiene '+got+' esperado '+c.slice().sort().join()); }
      G.display.forEach((b,i)=>{ if((b.cube||null)!==(disp[i].cube||null)) ID('GROWTH','panel casilla '+i+': motor '+b.cube+' esperado '+disp[i].cube); }); }; }
  const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:+(process.env.TEMP||0.8)}));
  let st=0; const firstTile={}; const usedAct={}; let lastTurn=0;
  while(!G.over&&st<8000){ st++; const pd=G.pending; if(!pd) break;
    if(G.turn!==lastTurn){ lastTurn=G.turn; for(const p of G.players) usedAct[p.id]=null; }
    // (b) comprobación de movimientos legales
    if(pd.type==='move'){ const pl=G.players[pd.p]; const L=myLinks(G);
      // grafo propio vs. grafo del motor
      const eng=G.linkGraph().links.filter(l=>l.paths&&l.paths.length&&!l.special&&!l.public); const A=require('../engine2.js').analyze(G.B);
      const engKeys=new Set(eng.map(l=>l.paths.map(pi=>A.P[pi].h+'.'+A.P[pi].i).sort().join('|'))); const mine=L.links.filter(l=>l.complete); const mineKeys=new Set(mine.map(l=>l.key)); cnt('GRAPH');
      for(const x of mineKeys) if(!engKeys.has(x)) ID('GRAPH','enlace completo que el motor no ve: '+x);
      for(const x of engKeys) if(!mineKeys.has(x)) ID('GRAPH','el motor ve un enlace completo que no lo es: '+x);
      for(const l of L.links){ if(l.owners.length>1) ID('OWN','cadena con '+l.owners.length+' dueños'); }
      if(L.off) ID('EDGE','hay vía que sale del tablero');
      if(!plainMove){ pd.__pre=null; } else { const mm=myMoves(G,pl,L); const em=G.enumerateMoves(pd.p); const eset=new Set(em.map(m=>m.from+'>'+m.to+'|'+m.color+'|'+m.links.map(li=>{ const ch=em.linksRef[li]; return ch.paths.map(pi=>A.P[pi].h+'.'+A.P[pi].i).sort().join('|'); }).join('/'))); cnt('MOVES');
      pd.__own=mm; pd.__keyOf=m=>m.from+'>'+m.to+'|'+m.color+'|'+m.links.map(li=>{ const ch=em.linksRef[li]; return ch.paths.map(pi=>A.P[pi].h+'.'+A.P[pi].i).sort().join('|'); }).join('/');
      for(const x of mm.keys()) if(!eset.has(x)) ID('MOVES','legal no ofrecido por el motor: '+x.slice(0,80));
      for(const x of eset) if(!mm.has(x)) ID('MOVES','el motor ofrece un movimiento ilegal: '+x.slice(0,80));
      } }

    const PRE={cash:G.players.map(x=>x.cash),hex:(pd.type==='build'||pd.type==='urban')?cloneHex(G.B):null,nc:new Map(G.B.newCity),tot:null};
    if((pd.type==='build'||pd.type==='urban')&&!S.bsnap){ S.bsnap={p:pd.p,hex:PRE.hex,nc:new Map(G.B.newCity),turn:G.turn}; S.bc[pd.p]=0; }
    G.__PRE=PRE;
    const a=ais[pd.p>=0?pd.p:0].decide(G);
    if(pd.type==='action'&&a.action){ if(Object.values(usedAct).includes(a.action)&&!(C.actionCap)) ID('ACTION','acción repetida '+a.action); usedAct[pd.p]=a.action; }
    G.__lastPd=pd; if(pd.__keyOf&&a.from!==undefined) pd.__lastKey=pd.__keyOf(a); const r=G.act(a);
    if(!r.ok){ ID('REJ','acción de la IA rechazada en '+pd.type+': '+(r.why||'')); if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); }
    processEvents();
    // movimiento: ingreso propio
    if(pd.type==='move'&&r.ok&&a.from!==undefined&&plainMove&&!C.afterDeliver){ const ev=G.events.slice().reverse().find(e=>e.t==='move'); }
    if(pd.type==='build'&&r.ok&&a.tile){ const A=myLinks(G); if(A.off) ID('EDGE','una ficha saca la vía del tablero');
      const hx=G.B.hex.get(a.h); if(G.M.cities.has(a.h)||G.B.newCity.has(a.h)) ID('CITYHEX','ficha sobre ciudad'); cnt('CITYHEX');
      // primera ficha de cada jugador adyacente a una ciudad
      if(!firstTile[pd.p]&&!C.noFirstAdj){ firstTile[pd.p]=1; if([...G.B.hex].some(([hh,xx])=>hh!==a.h&&xx.paths.some(q=>q.o===pd.p))){ cnt('FIRST'); } else { const touches=hx.paths.some(p=>[p.a,p.b].some(e=>{ if(e<0) return false; const nb=G.M.nb.get(a.h)[e]; return nb!==-1&&(G.M.cities.has(nb)||G.B.newCity.has(nb)); })); if(!touches&&k!=='western'&&k!=='germany'&&k!=='finland'&&!C.strictOrder) { ID('FIRST','primera ficha de p'+pd.p+' no toca ninguna ciudad'); if(process.env.DUMP) console.log('FIRSTDBG',JSON.stringify(a),JSON.stringify(hx.paths),JSON.stringify(G.M.nb.get(a.h)),'nc',JSON.stringify([...G.B.newCity]),'cities',JSON.stringify([...G.M.cities.keys()]),'pend',pd.type,'OWN1',JSON.stringify([...G.B.hex].filter(([h,x])=>x.paths.some(q=>q.o===pd.p)).map(([h,x])=>[h,x.tile,x.town,x.paths.map(q=>[q.a,q.b,q.o])])), G.events.filter(x=>x.t==='urban').length); } cnt('FIRST'); } }
      // tablero de fichas: suministro
      const use={}; for(const [,h] of G.B.hex) if(h.tile) use[h.tile]=(use[h.tile]||0)+1; for(const t in use) if(use[t]>E.TILES[t].n) ID('SUPPLY','más fichas '+t+' ('+use[t]+') que las existentes ('+E.TILES[t].n+')'); cnt('SUPPLY');
      if(G.B.newCity.size>8) ID('SUPPLY','más de 8 Nuevas Ciudades'); }
    if(k==='rustbelt'&&pd.type==='build'&&r.ok&&a.tile){ const ev=G.events.slice().reverse().find(e=>e.t==='place'); /* coste propio desde la ficha anterior no disponible aquí; ver oráculo 1 */ }

    { const t=total(G); if(!C.hexCubes&&!C.zone&&!C.cottonRemoved&&k!=='barbados'){ for(const c in T0) if((t[c]||0)!==T0[c]) ID('CUBES','cubos '+c+': '+(t[c]||0)+' vs '+T0[c]); cnt('CUBES'); } }
    compare(pd.type+' (paso '+st+')');
  }
  if(!G.over){ ID('END','la partida no terminó'); continue; }
  // (d) PV finales propios
  const L=myLinks(G); const res=G.players.map(p=>({p:p.id,elim:p.elim,vp:0,track:0}));
  for(const l of L.links) if(l.complete&&l.owners.length===1) res[l.owners[0]].track+=l.sections*(C.trackVP||1);
  if(G.B.special&&G.B.special.owner>=0) res[G.B.special.owner].track+=(C.trackVP||1);
  const own=G.players.filter(p=>!p.elim); cnt('VP');
  for(const r of res){ const p=G.players[r.p]; r.vp=3*p.income+r.track-3*p.shares; if(C.extraVP) r.vp+=C.extraVP(G,{p:r.p,track:r.track,income:p.income,shares:p.shares}); }
  const sc=G.scores(); for(const s of sc){ const mine=res[s.p]; if(mine.track!==s.track) ID('VP','vía p'+s.p+' motor '+s.track+' propio '+mine.track); if(!C.extraVP&&mine.vp!==s.vp) ID('VP','PV p'+s.p+' motor '+s.vp+' propio '+mine.vp); }
  if(!C.finalScore&&G.result&&G.result.ranking){ const rk=res.filter(r=>!r.elim).sort((x,y)=>y.vp-x.vp||G.players[y.p].cash-G.players[x.p].cash||y.track-x.track); cnt('RANK'); const top=rk[0]; if(top&&G.result.ranking.length){ const w=G.result.ranking[0]; const wr=res[w]; if(wr.vp<top.vp) ID('RANK','gana p'+w+' con '+wr.vp+' pero p'+top.p+' tiene '+top.vp); else if(wr.vp===top.vp&&G.players[w].cash<G.players[top.p].cash) ID('RANK','desempate por dinero mal'); } }
  // número de turnos
  const exT={2:10,3:10,4:8,5:7,6:6}[nP]; if(!G.players.every(p=>p.elim)&&!C.turns&&!C.turnsDelta&&k!=='stlucia'&&k!=='barbados'&&k!=='western'&&G.turn!==(exT||G.turn)) ID('TURNS','turnos '+G.turn+' esperados '+exT);
 }}
let tot=0; for(const id in V){ tot+=V[id].length; console.log(id,V[id].length,'ej:',V[id][0]); }
console.log('COMPROBACIONES',JSON.stringify(checks)); console.log('VIOLACIONES',tot);
