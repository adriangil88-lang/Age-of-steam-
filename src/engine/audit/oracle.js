// Oráculo independiente: partidas IA vs IA con invariantes recalculadas desde el reglamento.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'southern,western,germany,france,poland,hungary,finland,barbados,stlucia,rustbelt').split(',');
const N=+(process.env.N||5); const V={}; const viol=(id,m)=>{(V[id]=V[id]||[]).push(m);};
const redTable=i=>i>49?10:i>=41?8:i>=31?6:i>=21?4:i>=11?2:0;
function total(G){const t={}; const add=c=>t[c]=(t[c]||0)+1; for(const c in G.bag) t[c]=(t[c]||0)+G.bag[c];
  for(const b of G.display) if(b.cube) add(b.cube); for(const [,cs] of G.goods) for(const c of cs) add(c);
  if(G.zoneReserve) for(const c of G.zoneReserve) add(c);
  if(G.prod){ for(const c of G.prod.cubes) add(c);} for(const q of G.chq||[]){ if(q.data&&q.data.cube&&q.kind!=="polprod"&&q.kind!=="keepcube") add(q.data.cube); if(q.kind==="polprod"||q.kind==="keepcube") add(q.data.cube); if(q.data&&q.data.cubes) for(const c of q.data.cubes) add(c); } return t;}
for(const k of maps){ if(!fs.existsSync(__dirname+'/../'+k+'.json')) continue;
 for(let n=0;n<N;n++){
  const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);const nP=k==='barbados'?1:k==='stlucia'?2:(2+n%4>6?6:2+n%4);
  let G; try{G=new E.Game(M,nP,{seed:(+process.env.SEED||100)+n});}catch(e){viol('INIT',k+': '+e.message);continue;}
  const wrap=(name,fn)=>{ const o=G[name].bind(G); G[name]=function(){ const b=G.players.map(p=>({inc:p.income,cash:p.cash,sh:p.shares,lo:p.loco,el:p.elim})); const r=o(); fn(b); return r; }; };
  wrap('doIncome',b=>G.players.forEach((p,i)=>{ if(!b[i].el&&p.cash!==b[i].cash+b[i].inc) ID('INCOME','p'+i+' cobró '+(p.cash-b[i].cash)+' y su ingreso era '+b[i].inc); }));
  wrap('doExpenses',b=>G.players.forEach((p,i)=>{ if(b[i].el||M.cfg.expenses) return; const exp=b[i].sh+b[i].lo; if(b[i].cash>=exp){ if(p.cash!==b[i].cash-exp) ID('EXP','p'+i+' gastos mal: '+(b[i].cash-p.cash)+' vs '+exp); } else { if(p.cash!==0) ID('EXP','p'+i+' sin fondos y cash '+p.cash); if(!p.elim&&!M.cfg.noBankrupt&&p.income!==b[i].inc-(exp-b[i].cash)) ID('EXP','p'+i+' ingreso tras impago '+p.income+' vs '+(b[i].inc-(exp-b[i].cash))); } }));
  wrap('doReduction',b=>G.players.forEach((p,i)=>{ if(b[i].el||M.cfg.reduction) return; const e=Math.max(0,b[i].inc-redTable(b[i].inc)); if(p.income!==e) ID('RED','p'+i+' ingreso '+b[i].inc+' → '+p.income+' esperado '+e); }));
  { const om=G.doMove.bind(G); G.doMove=function(pd,a){ const pl=G.players[pd.p]; const lo=pl.loco; const nev=G.events.length; const incB=G.players.map(x=>x.income); const lcB=pl.loco; const r=om(pd,a); if(r.ok){ G.players.forEach((x,i)=>{ if(x.elim&&x.income!==incB[i]) ID('MOVE','jugador eliminado cobró ingreso'); }); if(a.loco){ if(pl.loco!==lcB+1||pl.loco>6) ID('LOCO','locomotora '+lcB+'→'+pl.loco); G.__lt=G.__lt||{}; const kk=G.turn+'-'+pd.p; if(G.__lt[kk]) ID('LOCO','dos mejoras de locomotora por movimiento en el mismo turno'); G.__lt[kk]=1; } } if(r.ok&&!a.pass&&!a.loco){ const ev=G.events.slice(nev).find(e=>e.t==='move'); if(ev){ const mv=a; if(mv.links.length>lo) ID('MOVE','recorrió '+mv.links.length+' enlaces con locomotora '+lo); if(new Set(mv.links).size!==mv.links.length) ID('MOVE','enlace repetido en un recorrido'); if(mv.from===mv.to) ID('MOVE','origen=destino'); if(mv.links.length<1) ID('MOVE','recorrido sin enlaces'); } } return r; }; }
  { const of=G.finishBuild.bind(G); const E2=require('../engine2.js'); G.finishBuild=function(){ const bp=G.build&&G.build.p; const key=G.turnId+'-'+bp; const r=of(); if(bp!=null){ const touched=(G.__tk===key&&G.__touched)||new Set(); const A=E2.analyze(G.B); for(const ch of A.chains){ if(ch.owner!==bp||ch.complete) continue; const hs=ch.paths.map(pi=>A.P[pi].h); if(!hs.some(h=>touched.has(h))) ID('LAPSE','p'+bp+' conserva vía sin terminar que no tocó este turno'); } } return r; }; }
  { const ob=G.doBuild.bind(G); const E1=require('../engine1.js'); const plain=!M.cfg.costFn&&!M.cfg.flatCost&&!M.cfg.townFree&&!M.cfg.townBase&&!M.cfg.townPerExit&&!M.cfg.townReplaceCost&&!M.cfg.placeCostFn&&!M.cfg.replaceCostFn&&!M.cfg.halfCost;
    G.doBuild=function(pd,a){ const old=a.h!=null?G.B.hex.get(a.h):null; const oldTile=old&&old.tile; const nev=G.events.length; const oldPairs=old&&!old.town&&old.tile&&E1.TILES[old.tile].kind!=='town'?old.paths.map(x=>[x.a,x.b].sort().join()):null; const oldOwn=old?old.paths.map(x=>x.o):null; const oldTown=old&&E1.TILES[old.tile].kind==='town'; const r=ob(pd,a);
      if(r.ok&&a.tile){ const key=G.turnId+'-'+pd.p; if(G.__tk!==key){G.__tk=key;G.__touched=new Set();} G.__touched.add(a.h);
        const nw=G.B.hex.get(a.h); if(old&&nw){ const np=nw.paths.map(x=>[x.a,x.b].sort().join());
          const lost=oldPairs?oldPairs.filter(x=>!np.includes(x)):[];
          if(oldTown&&!E1.TILES[nw.tile]) ID('REPL','ficha inexistente');
          if(oldTown){ const oe=old.paths.map(x=>x.a); const ne=nw.paths.map(x=>x.a); for(const e of oe) if(!ne.includes(e)) ID('REPL','pueblo: se perdió una salida existente en '+a.h); }
          else if(lost.length){ /* redirección: solo permitido si las vías perdidas son mías o sin dueño */ lost.forEach(x=>{ const i=oldPairs.indexOf(x); if(oldOwn[i]!==-1&&oldOwn[i]!==pd.p) ID('REPL','se modificó vía de otro jugador (p'+oldOwn[i]+') en '+a.h); }); }
          const eq=oldPairs&&oldPairs.length===np.length&&oldPairs.every(x=>np.includes(x)); if(eq) ID('REPL','sustitución sin cambio en '+a.h);
        } }
      if(r.ok&&plain&&a.tile){ const ev=G.events.slice(nev).find(e=>e.t==='place'); if(ev){ const cell=M.cells.get(a.h); const T=E1.TILES[a.tile]; let exp; const ends=T.kind==='town'?T.exits.length:T.paths.length*2;
        if(cell.t==='town'){ exp=old?3:1+ends; } else if(!old){ const base=T.kind==='simple'?2:T.kind==='coexist'?3:4; exp=base+(cell.t==='river'?1:cell.t==='mount'?2:0); } else { exp=(E1.TILES[oldTile].kind==='simple'&&T.kind==='crossing')?3:2; }
        if(ev.cost!==exp&&!(M.cfg.engineerHalf)) ID('COST','casilla '+cell.t+' ficha '+a.tile+(old?' (sustituye '+oldTile+')':'')+': motor $'+ev.cost+' esperado $'+exp); } } return r; }; }
  if(!M.cfg.growth&&!M.cfg.beforeGrowth&&!M.cfg.afterGrowth&&!M.cfg.growSecs&&!M.cfg.bothSides&&!M.cfg.hexCubes&&M.cfg.dice==null){ const og=G.doGrowth.bind(G);
    G.doGrowth=function(){ const disp=G.display.map(b=>({sec:b.sec,col:b.col,cube:b.cube})); const gb=new Map([...G.goods].map(([h,c])=>[h,c.slice()])); const nev=G.events.length; og(); const dice=(G.events.slice(nev).find(e=>e.t==='dice')||{dice:[]}).dice;
      if(dice.length!==G.nP) ID('GROW','dados '+dice.length+' vs jugadores '+G.nP);
      const exp=new Map([...gb].map(([h,c])=>[h,c.slice()])); const add=(h,c)=>{ if(!exp.has(h)) exp.set(h,[]); exp.get(h).push(c); };
      for(const sec of ['L','D']){ for(let n=1;n<=6;n++){ const cnt=dice.filter(d=>d===n).length; const city=[...M.cities.values()].find(c=>c.multi?(c.multiSide===sec&&c.multiNums&&c.multiNums.includes(n)):(c.num===n&&c.light===(sec==='L'))); if(!city) continue; let m=0; for(const b of disp){ if(m>=cnt) break; if(b.sec===sec&&b.col===String(n)&&b.cube){ add(city.id,b.cube); b.cube=null; m++; } } }
        for(const [h,l] of G.B.newCity){ for(const b of disp) if(b.sec===sec&&b.col===l&&b.cube){ add(h,b.cube); b.cube=null; } } }
      for(const [h,c] of exp){ const got=(G.goods.get(h)||[]).slice().sort().join(); if(got!==c.slice().sort().join()) ID('GROW','ciudad '+h+' tiene '+got+' esperado '+c.slice().sort().join()); }
      G.display.forEach((b,i)=>{ if((b.cube||null)!==(disp[i].cube||null)) ID('GROW','casilla '+i+' del panel: motor '+b.cube+' esperado '+disp[i].cube); }); }; }
  const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:+(process.env.TEMP||0.8)}));
  const t0=total(G); let st=0; let lastTurn=1; let BS=null; let TK=0,BC={},BSEQ=[],MSEQ={},TK2=0,BSEQ2=[],MSEQ2={}; const ID=(r,m)=>viol(r,k+' p'+nP+' s'+n+' paso'+st+': '+m);
  while(!G.over&&st<8000){ st++; const pd=G.pending; if(!pd)break;
   const before=G.players.map(p=>({inc:p.income,cash:p.cash,sh:p.shares,loco:p.loco}));
   const isRed=false; const a=ais[pd.p>=0?pd.p:0].decide(G);
   if(pd.type==='bid'){ if(!BS){ BS={cash:G.players.map(p=>p.cash),bid:{},drops:[],n:G.players.filter(p=>!p.elim).length}; } if(a.drop) BS.drops.push(pd.p); else if(!a.pass&&a.bid) BS.bid[pd.p]=a.bid; }
   { if(G.turn!==TK2){ TK2=G.turn; BSEQ2=[]; MSEQ2={}; }
     if(pd.type==='build'&&!BSEQ2.length){ const fb=G.players.find(p=>p.action==='FIRST_BUILD'&&!p.elim); const exp0=fb?fb.id:G.order.filter(i=>!G.players[i].elim)[0]; if(!M.cfg.buildFirst&&pd.p!==exp0) ID('ORDER','construye primero p'+pd.p+' esperado p'+exp0); }
     if(pd.type==='move'&&!(MSEQ2[pd.round]||[]).length){ const fm=G.players.find(p=>p.action==='FIRST_MOVE'&&!p.elim); const exp0=fm?fm.id:G.order.filter(i=>!G.players[i].elim)[0]; if(pd.p!==exp0) ID('ORDER','mueve primero p'+pd.p+' esperado p'+exp0+' (ronda '+pd.round+') acts '+G.players.map(p=>p.action)+' orden '+G.order+' cola '+G.moveQueue); }
     if(pd.type==='build'&&!BSEQ2.includes(pd.p)) BSEQ2.push(pd.p); if(pd.type==='move'){ (MSEQ2[pd.round]=MSEQ2[pd.round]||[]); if(!MSEQ2[pd.round].includes(pd.p)) MSEQ2[pd.round].push(pd.p); } }
   const r=G.act(a);
   if(!r.ok){ID('REJ','IA propuso acción rechazada en '+pd.type+': '+(r.why||''));if(pd.type==='build')G.act({done:true});else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true});}
   if(k==='western'&&pd.type==='build'&&!G.B.transDone&&(a.done)){ const A=require('../engine2.js').analyze(G.B); const mine=A.chains.filter(c=>c.owner===pd.p); const par=mine.map((_,i)=>i); const f=x=>par[x]===x?x:(par[x]=f(par[x])); const bn=new Map(); mine.forEach((c,i)=>{for(const e of c.ends) if(e.kind==='node'){ if(bn.has(e.id)) par[f(i)]=f(bn.get(e.id)); else bn.set(e.id,i);}}); if(new Set(mine.map((_,i)=>f(i))).size>1) ID('WEST-CONTIG','vía no contigua de p'+pd.p+' al terminar'); }
   if(BS&&(!G.pending||G.pending.type!=='bid')&&pd.type==='bid'){ const N=BS.n; const surv=G.players.filter(p=>!p.elim).map(p=>p.id).find(i=>!BS.drops.includes(i)); const exp={}; BS.drops.forEach((p,i)=>{ exp[p]=(i===0)?0:(i===BS.drops.length-1?(BS.bid[p]||0):Math.ceil((BS.bid[p]||0)/2)); }); exp[surv]=BS.bid[surv]||0;
     if(process.env.DBG) console.log('BIDCHK',N,JSON.stringify(exp)); if(!M.cfg.noBidding&&N>=2) for(const p in exp){ const paid=BS.cash[p]-G.players[p].cash; if(paid!==Math.min(BS.cash[p],exp[p])) ID('BID','p'+p+' pagó '+paid+' esperado '+exp[p]+' (pujas '+JSON.stringify(BS.bid)+', retiradas '+BS.drops+')'); } BS=null; }
   if(pd.type==='build'&&(a.tile||a.done)){ const A=require('../engine2.js').analyze(G.B); for(const ch of A.chains){ if(ch.conflict) ID('OWN','cadena con dos dueños (vía conectada a vía rival)'); if(ch.complete&&ch.nodes[0]===ch.nodes[1]&&!M.cfg.allowLoops) ID('LOOP','enlace completo que une una ciudad/pueblo consigo mismo'); } }
   { const key=G.turn; if(key!==TK){ TK=key; BC={}; BSEQ=[]; MSEQ={}; }
     if(pd.type==='build'&&!BSEQ.includes(pd.p)) BSEQ.push(pd.p);
     if(pd.type==='move'){ (MSEQ[pd.round]=MSEQ[pd.round]||[]); if(!MSEQ[pd.round].includes(pd.p)) MSEQ[pd.round].push(pd.p); }
     if(pd.type==='build'&&r.ok&&(a.tile||a.special)){ BC[pd.p]=(BC[pd.p]||0)+1; const lim=(G.players[pd.p].action==='ENGINEER'&&!M.cfg.engineerHalf)?4:3; if(BC[pd.p]>lim&&!M.cfg.buildLimit&&!M.cfg.engineerHalf) ID('BUILD','p'+pd.p+' colocó '+BC[pd.p]+' fichas (límite '+lim+')'); }
     if(pd.type==='move'&&pd.round===2&&!(G.moveQueue||[]).length&&MSEQ[1]&&MSEQ[2]){ /* orden comprobado abajo */ } }
   const t=total(G); for(const c in t0){ if(c==='white'&&M.cfg.cottonRemoved){ if(t[c]>t0[c]) ID('CUBES','blancos aumentan'); continue;} if(c==='purple'&&k==='barbados') continue; if((t[c]||0)!==t0[c]&&!M.cfg.hexCubes&&!M.cfg.zone) ID('CUBES','cubos '+c+': '+(t[c]||0)+' vs '+t0[c]); }
   for(const p of G.players){ if(p.loco>6||p.loco<1) ID('LOCO','locomotora '+p.loco); if(p.shares>15) ID('SHARES','acciones '+p.shares); if(p.income<0&&!p.elim) ID('INC','ingreso negativo'); if(!p.elim&&(p.cash<0||Number.isNaN(p.cash)||Number.isNaN(p.income))&&G.phase!=='expenses') ID('CASH','efectivo negativo '+p.cash+' fase '+G.phase); }
  }
  if(!G.over) ID('END','la partida no terminó');
  // puntuación independiente
  if(G.over){ for(const r of G.scores()){ const p=G.players[r.p]; if(!p||p.elim||k==='barbados') continue; const exp=3*p.income+r.track-3*p.shares; if(Math.abs(r.vp-exp)>0) ID('VP','vp '+r.vp+' esperado '+exp); } }
 }}
let tot=0; for(const id in V){ tot+=V[id].length; console.log(id,V[id].length,'ej:',V[id][0]); } console.log('VIOLACIONES',tot);
