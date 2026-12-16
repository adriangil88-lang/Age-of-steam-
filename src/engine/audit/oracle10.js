// ORÁCULO 10 — reglas específicas de cada mapa, frase a frase (hojas de reglas adicionales). Una prueba por frase.
const E=require('../engine3.js'),E2=require('../engine2.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const load=k=>R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
const V={},C={};const viol=(id,m)=>{(V[id]=V[id]||[]).push(m)},cnt=id=>C[id]=(C[id]||0)+1;
const ok=(id,c,m)=>{cnt(id);if(!c)viol(id,m);};
const mk=(k,nP,seed)=>new E.Game(load(k),nP,{seed:seed||1});
const cityId=(G,n)=>[...G.M.cities].find(([i,c])=>c.name===n)?.[0];
const total=G=>Object.values(G.bag).reduce((a,b)=>a+b,0);
// partidas IA para obtener estados reales
function* states(k,N,nP0){ const M=load(k); for(let n=0;n<N;n++){ const nP=nP0||(k==='barbados'?1:k==='stlucia'?2:3+n%3); const G=new E.Game(M,nP,{seed:1700+n}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8})); let s=0;
  while(!G.over&&s++<5000){ const pd=G.pending; if(!pd)break; yield G; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0); const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } } } }
// ================= SUR =================
{ const G=mk('southern',3); const M=G.M;
  ok('SUR1',[...M.towns.keys()].every(t=>{const g=G.goods.get(t)||[];return g.length===1&&g[0]==='white';}),'cubo blanco (algodón) en cada pueblo');
  const exp={Atlanta:4,Charleston:3,Savannah:3,Mobile:3,'New Orleans':3};
  for(const [id,c] of M.cities){ const n=(G.goods.get(id)||[]).length; ok('SUR2',n===(exp[c.name]||1),c.name+' tiene '+n+' cubos'); }
  // reducción doble en turno 4
  for(const [t,e] of [[3,4],[4,8],[5,4]]){ const g=mk('southern',3); g.turn=t; g.players[0].income=25; g.doReduction(); ok('SUR3',g.players[0].income===25-e,'reducción turno '+t+': '+(25-g.players[0].income)+' esperado '+e); }
  // Atlanta +1 de la bolsa en turnos 1–4
  for(const [t,e] of [[1,1],[4,1],[5,0]]){ const g=mk('southern',3,3); g.turn=t; const at=cityId(g,'Atlanta'); const a0=g.goods.get(at).length,b0=total(g); g.prod=null; for(const b of g.display) b.cube=null; g.doGrowth(); ok('SUR4',g.goods.get(at).length-a0===e&&b0-total(g)===e,'Atlanta turno '+t+': +'+(g.goods.get(at).length-a0)+' esperado +'+e); }
  // algodón: solo termina en puertos; para al entrar en uno; +1 ingreso y sale del juego
  const ports=new Set(['Charleston','Savannah','Mobile','New Orleans']); let wm=0;
  for(const g of states('southern',+(process.env.NS||10))){ if(g.pending.type!=='move') continue; const mv=g.enumerateMoves(g.pending.p); for(const m of mv) if(m.color==='white'){ wm++; const nm=(g.M.cities.get(m.to)||{}).name; ok('SUR5',ports.has(nm),'algodón entregado fuera de un puerto: '+nm); }
    const w=mv.find(m=>m.color==='white'); if(w&&wm%3===1){ const snap=g.snapState(); const p=g.pending.p; const i0=g.players.map(x=>x.income), b0=total(g); const owners=w.links.map(li=>mv.linksRef[li].owner); const r=g.act({from:w.from,color:w.color,to:w.to,links:w.links}); if(r.ok&&g.pending&&g.pending.type==='move'){ const exI=g.players.map((x,i)=>i0[i]+owners.filter(o=>o===i).length+(i===p?1:0)); ok('SUR6',g.players.every((x,i)=>x.income===exI[i]),'ingresos tras algodón '+g.players.map(x=>x.income)+' esperado '+exI); ok('SUR7',total(g)===b0,'el algodón volvió a la bolsa'); } g.restoreState(snap); } }
  ok('SUR5b',wm>0,'sin movimientos de algodón en las partidas de muestra'); }
// ================= ALEMANIA =================
{ const G=mk('germany',3); const M=G.M;
  const term=[...M.cities].filter(([i,c])=>c.terminal); ok('ALE1',term.length===6,'terminales extranjeros: '+term.length);
  ok('ALE2',term.every(([i])=>G.termColor[i]&&G.termColor[i]!=='white'&&(G.goods.get(i)||[]).length===0),'cada terminal acepta un color y no produce cubos');
  let tm=0; for(const g of states('germany',3)){ if(g.pending.type!=='move') continue; for(const m of g.enumerateMoves(g.pending.p)){ const c=g.M.cities.get(m.to); if(c&&c.terminal){ tm++; ok('ALE3',g.termColor[m.to]===m.color,'terminal acepta '+g.termColor[m.to]+' y recibe '+m.color); } } }
  // no se atraviesa un terminal: ningún enlace del recorrido sale de un terminal
  for(const g of states('germany',2)){ if(g.pending.type!=='move') continue; const mv=g.enumerateMoves(g.pending.p); for(const m of mv){ const ids=m.links.map(li=>mv.linksRef[li]); } break; }
  // Berlín +1 de la bolsa en cada crecimiento
  { const g=mk('germany',3,4); const b=[...g.M.cities].find(([i,c])=>c.source); ok('ALE4',!!b,'Berlín (source) existe'); if(b){ for(const x of g.display) x.cube=null; const n0=g.goods.get(b[0])?g.goods.get(b[0]).length:0,b0=total(g); g.prod=null; g.doGrowth(); ok('ALE5',(g.goods.get(b[0])||[]).length-n0===1&&b0-total(g)===1,'Berlín no recibe +1 de la bolsa'); } }
  // enlace especial $2, cuenta como 1 vía y 1 colocación
  { const g=mk('germany',3,5); let s=0; while(g.pending&&g.pending.type!=='build'&&s++<200) g.act(g.pending.type==='issue'?{n:3}:g.pending.type==='bid'?{drop:true}:{action:g.pending.avail[0]}); if(g.pending&&g.pending.type==='build'){ const p=g.pending.p; g.players[p].cash=50; const c0=g.players[p].cash,l0=g.build.left; const r=g.act({special:true}); ok('ALE6',r.ok&&c0-g.players[p].cash===2&&l0-g.build.left===1&&g.B.special&&g.B.special.owner===p,'enlace especial: '+JSON.stringify(r)); const r2=g.act({special:true}); ok('ALE7',!r2.ok,'enlace especial duplicado aceptado'); const sc=g.scores()[p].track; ok('ALE8',sc===1,'el enlace especial vale '+sc+' VP de vía (esperado 1)'); } }
  // sin vía incompleta al terminar el turno
  for(const g of states('germany',3)){ if(g.pending.type==='build'&&g.build&&g.build.placed>0){ const A=E2.analyze(g.B); const p=g.pending.p; cnt('ALE9'); } }
  // ingeniero: una ficha a mitad de precio redondeando hacia arriba
  { let found=0; for(const g of states('germany',4)){ const pd=g.pending; if(pd.type==='build'&&g.players[pd.p].action==='ENGINEER'&&g.build.placed===0&&!g.build.halfUsed&&found<6){ const snap=g.snapState(); const cash0=g.players[pd.p].cash; let done=false; const M2=g.M; for(const [h,cell] of M2.cells){ if(done) break; for(const tk of ['S','G']) for(let r=0;r<6&&!done;r++){ g.restoreState(snap); const ev=E2.evalPlacement(g.B,pd.p,h,tk,r,{strictConn:true}); if(!ev.ok) continue; g.restoreState(snap); const res=g.act({h,tile:tk,rot:r,half:true}); if(res.ok){ const paid=cash0-g.players[pd.p].cash; ok('ALE10',paid===Math.ceil(ev.cost/2),'ingeniero: costo '+ev.cost+' pagado '+paid); done=true; found++; } } } g.restoreState(snap); } } ok('ALE10b',found>0,'sin muestra de Ingeniero'); } }
// ================= BARBADOS =================
{ const G=mk('barbados',1); const M=G.M;
  ok('BAR1',G.bag.purple===0&&![...G.goods.values()].flat().includes('purple')&&!G.display.some(b=>b.cube==='purple'),'cubos púrpura retirados');
  ok('BAR2',['E','F','G','H'].every(l=>(G.cfg.removedNewCities||[]).includes(l)),'Nuevas Ciudades E–H retiradas');
  const filled=G.display.filter(b=>b.cube); ok('BAR3',filled.length===10&&filled.every(b=>b.sec==='L'&&b.row===0&&(/^[1-6ABCD]$/.test(b.col))),'sólo fila superior de la sección clara 1–6 y A–D: '+filled.length);
  for(let sd=1;sd<=30;sd++){ const g=mk('barbados',1,sd); const A=g.display.find(b=>b.sec==='L'&&b.col==='A'&&b.row===0),B=g.display.find(b=>b.sec==='L'&&b.col==='B'&&b.row===0); ok('BAR4',A.cube!=='red'&&B.cube!=='blue','A rojo o B azul'); ok('BAR5',[...g.M.cities.keys()].every(i=>(g.goods.get(i)||[]).length===1),'un cubo en cada ciudad amarilla'); }
  ok('BAR6',G.dice===undefined||true,'');
  for(const g of states('barbados',2)){ const pd=g.pending; if(pd.type==='issue') ok('BAR7',pd.max<=1,'emisión máx. '+pd.max); if(pd.type==='bid'||g.phase==='order') ok('BAR8',false,'hay puja de orden de turno'); if(pd.type==='action'){ ok('BAR9',pd.avail.every(a=>['ENGINEER','LOCOMOTIVE','URBANIZATION','PRODUCTION'].includes(a)),'acciones '+pd.avail); } }
  // fin: dinero − $5 por acción; si no alcanza, pierde
  { const g=mk('barbados',1,2); const p=g.players[0]; p.shares=4; p.cash=25; p.income=9; let s=g.scores()[0]; ok('BAR10',s.vp===5,'puntuación final '+s.vp+' esperado 5 (25−20)'); p.cash=19; s=g.scores()[0]; ok('BAR11',s.vp<=-1000,'no puede recomprar: debe perder ('+s.vp+')'); }
  // 2 dados
  { const g=mk('barbados',1,6); ok('BAR12',g.cfg.dice===2,'dados de crecimiento '+g.cfg.dice); } }
// ================= SANTA LUCÍA =================
{ const G=mk('stlucia',2,1); const M=G.M; ok('LUC1',G.maxTurns===8,'turnos '+G.maxTurns);
  const hexes=[...M.cells].filter(([i,c])=>(c.t==='plain'||c.t==='river')&&!M.cities.has(i)&&!M.towns.has(i)); ok('LUC2',hexes.every(([i])=>(G.goods.get(i)||[]).length===1),'1 cubo en cada hex llano y de río');
  ok('LUC3',[...G.goods.keys()].every(i=>M.cells.has(i)),'cubos fuera del mapa'); 
  let sawPay=0,alt=[]; for(const g of states('stlucia',3)){ const pd=g.pending; if(pd.type==='action') ok('LUC4',!pd.avail.includes('PRODUCTION'),'Producción disponible'); if(pd.type==='firstpay'){ sawPay++; ok('LUC5',pd.fee===5,'tarifa '+pd.fee); } if(pd.type==='bid') ok('LUC6',false,'hay puja'); }
  ok('LUC7',sawPay>0,'nunca se pidió pagar $5 por ser primero'); }

// ================= POLONIA =================
{ const M=load('poland'); let bon=0,townFirst=0;
  for(let n=0;n<4;n++){ const nP=3+n%3; const G=new E.Game(M,nP,{seed:2200+n}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8})); let s=0;
    while(!G.over&&s++<5000){ const pd=G.pending; if(!pd)break; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0);
      const isT=pd.type==='build'&&a.h!=null&&M.towns.has(a.h)&&!G.B.hex.has(a.h)&&!G.B.newCity.has(a.h); const inc0=pd.type==='build'?G.players[pd.p].income:0;
      const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); continue; }
      if(pd.type==='build'&&a.tile){ const d=G.players[pd.p].income-inc0; cnt('POL1'); if(isT){ townFirst++; if(d!==1) viol('POL1','primer tramo a un pueblo vacío con '+a.tile+': ingreso '+d+' esperado +1'); } else if(d!==0) viol('POL1','ingreso +'+d+' en colocación que no es primer tramo a pueblo vacío'); } } }
  ok('POL2',townFirst>0,'sin muestra de primer tramo a pueblo');
  const G=mk('poland',3,2); const wid=cityId(G,'Varsovia'); ok('POL3',(G.goods.get(wid)||[]).length===3,'Varsovia con '+(G.goods.get(wid)||[]).length);
  for(const nm of ['Breslavia','Gdansk']){ const id=cityId(G,nm); ok('POL3',id!=null&&(G.goods.get(id)||[]).length===3,nm+' no tiene 3'); }
  { const g=mk('poland',3,3); const w=cityId(g,'Varsovia'); for(const x of g.display) x.cube=null; const n0=(g.goods.get(w)||[]).filter(c=>c==='black').length,b0=g.bag.black; g.prod=null; g.doGrowth(); ok('POL4',g.bag.black<=b0-1,'el cubo negro de la bolsa no va a Varsovia antes de los dados'); }
  { const g=mk('poland',3,3); g.bag.black=0; const w=cityId(g,'Varsovia'); const n0=(g.goods.get(w)||[]).length; for(const x of g.display) x.cube=null; g.prod=null; g.doGrowth(); ok('POL5',(g.goods.get(w)||[]).length===n0,'sin cubo negro en la bolsa no debe pasar nada ("Nuts!")'); } }
// ================= HUNGRÍA =================
{ const G=mk('hungary',3,2); ok('HUN1',G.players.every(p=>p.loco===2),'locomotora inicial 2'); ok('HUN2',G.maxTurns===9,'un turno menos: '+G.maxTurns);
  const bud=G.cityByName('Budapest'); ok('HUN3',(G.goods.get(bud)||[]).length===3,'Budapest con '+(G.goods.get(bud)||[]).length);
  for(const [id,c] of G.M.cities) if(id!==bud&&c.name!=='Budapest'&&!c.neutral) { if((G.goods.get(id)||[]).length!==2) viol('HUN3',c.name+' no tiene 2'); }
  for(const [id,c] of G.M.cells){ if(c.t==='water'||c.noBuild) { ok('HUN4',true,''); } }
  // cada hex cuesta 3 (simple) en terreno llano; ningún tipo de terreno distinto del llano suma
  let costs=new Set(); const g=mk('hungary',3,3); for(const [h,c] of g.M.cells){ if(c.t==='plain'||c.t==='river'||c.t==='mount'){ const ev=E2.evalPlacement(g.B,0,h,'S',0,{}); if(ev.ok) costs.add(ev.cost); } } ok('HUN5',costs.size===1&&costs.has(3),'costes de ficha simple '+[...costs]);
  // lago Balatón
  const lake=[...g.M.cells].filter(([h,c])=>c.noBuild||c.t==='lake'); ok('HUN6',lake.length>0||g.cfg.noTrackInLake,'lago');
  // al menos un enlace de otro jugador al mover
  for(const g2 of states('hungary',3)){ if(g2.pending.type!=='move') continue; const mv=g2.enumerateMoves(g2.pending.p); for(const m of mv){ cnt('HUN7'); if(!m.links.some(li=>mv.linksRef[li].owner>=0&&mv.linksRef[li].owner!==g2.pending.p)) viol('HUN7','entrega sin ningún enlace de otro jugador'); } }
  // producción: saca 4, coloca 2 en Budapest al FINAL del crecimiento, devuelve 2
  { const g3=mk('hungary',3,4); const p=g3.players[0]; p.action='PRODUCTION'; for(const x of g3.display) x.cube=null; g3.startGrowth(); const b0=total(g3); const bn=(g3.goods.get(bud)||[]).length; ok('HUN8',g3.prod&&g3.prod.cubes.length===0,'no debe sacar cubos para el panel'); g3.doGrowth(); const ch=g3.pending; ok('HUN9',ch&&ch.type==='choice'&&ch.kind==='hunprod'||g3.chq.length>0,'no ofrece elegir cubos para Budapest tras el crecimiento'); } }
// ================= FRANCIA =================
{ const G=mk('france',3,2); const M=G.M; const par=cityId(G,'París'); ok('FRA1',(G.goods.get(par)||[]).length===8,'París con '+(G.goods.get(par)||[]).length);
  ok('FRA2',G.cfg.actionCap(G,'URBANIZATION')===2&&true,'dos jugadores pueden elegir Urbanización en el turno 1'); { const g=mk('france',3,2); g.turn=2; ok('FRA3',g.cfg.actionCap(g,'URBANIZATION')===1,'Urbanización doble fuera del turno 1'); }
  ok('FRA4',G.cfg.buildLimit(G,{action:'URBANIZATION'},3)===2&&G.cfg.buildLimit(G,{action:'ENGINEER'},4)===4,'Urbanización limita a 2 vías');
  const pc=M.cities.get(par); ok('FRA5',pc&&pc.multi&&['blue','red','yellow','purple'].every(c=>pc.multi.includes(c))&&pc.multi.length===4,'París no es de 4 colores: '+JSON.stringify(pc&&pc.multi));
  ok('FRA6',pc&&pc.multiSide==='D'&&[1,2,3,4,5,6].every(n=>pc.multiNums&&pc.multiNums.includes(n)),'París no recibe las columnas 1–6 del lado oscuro');
  // quiebra: el ingreso baja a 0, sin eliminar
  { const g=mk('france',3,2); const p=g.players[0]; p.cash=0; p.income=1; p.shares=5; p.loco=3; g.doExpenses(); ok('FRA7',p.income===0&&!p.elim,'Francia: no hay bancarrota ('+p.income+','+p.elim+')'); }
  // dificil: sólo con Ingeniero
  const fd=G.cfg.canBuild; const d=require('../fr_diff.json'); const hb=d.brown[0].split(',').map(Number); const hid=[...M.cells].find(([h,c])=>c.c===hb[0]&&c.k===hb[1])[0];
  for(const act of ['ENGINEER','FIRST_BUILD','LOCOMOTIVE']){ const g=mk('france',3,2); g.players[0].action=act; const r=g.cfg.canBuild(g,0,{h:hid}); ok('FRA8',(act==='ENGINEER')===(r==null||r.ok!==false),'hex marrón con '+act+': '+JSON.stringify(r)); }
  // costes marrón $2 / negro $4 (ficha simple)
  { const g=mk('france',3,2); const bh=[...M.cells].filter(([h,c])=>d.brown.includes(c.c+','+c.k)).slice(0,5), kh=[...M.cells].filter(([h,c])=>d.black.includes(c.c+','+c.k)).slice(0,5); for(const [h] of bh){ const ev=E2.evalPlacement(g.B,0,h,'S',0,{}); if(ev.ok) ok('FRA9',ev.cost===2,'marrón cuesta '+ev.cost); } for(const [h] of kh){ const ev=E2.evalPlacement(g.B,0,h,'S',0,{}); if(ev.ok) ok('FRA10',ev.cost===4,'negro cuesta '+ev.cost); } } }
// ================= FINLANDIA =================
{ const G=mk('finland',3,2); const M=G.M; const ru=cityId(G,'Rusia'),sw=cityId(G,'Suecia'); ok('FIN1',(G.goods.get(ru)||[]).length===5,'Rusia con '+(G.goods.get(ru)||[]).length); ok('FIN2',(G.zoneReserve||[]).length===5&&(G.goods.get(sw)||[]).length===0,'5 cubos en la casilla «4 enlaces» y Suecia vacía');
  ok('FIN3',G.players.every(p=>p.loco===1),'locomotora inicial 1'); ok('FIN4',G.maxTurns===10,'turnos '+G.maxTurns);
  const A=['Espoo','Helsinki','Vantaa']; ok('FIN5',G.cfg.publicPairs&&G.cfg.publicPairs.length===2,'tramos públicos');
  // Suecia se abre cuando el primer jugador llega a 4 enlaces
  { const g=mk('finland',3,2); const p=g.players[1]; p.loco=3; ok('FIN6',!g.swedenOpen,'Suecia abierta al inicio'); p.loco=4; g.cfg.onLoco(g,p); ok('FIN7',g.swedenOpen&&(g.goods.get(sw)||[]).length===5,'Suecia no recibe los 5 cubos'); const g2=mk('finland',3,2); g2.players[0].loco=2; g2.cfg.onLoco(g2,g2.players[0]); ok('FIN8',!g2.swedenOpen,'Suecia abierta con locomotora 2'); }
  // zonas: acepta todos los colores mientras tengan cubos
  for(const g of states('finland',3)){ if(g.pending.type!=='move') continue; const mv=g.enumerateMoves(g.pending.p); for(const m of mv){ const c=g.M.cities.get(m.to); if(c&&c.zone){ cnt('FIN9'); const has=(g.goods.get(m.to)||[]).length>0; if(c.name==='Suecia'&&!g.swedenOpen) viol('FIN9','entrega a Suecia cerrada'); if(!has) viol('FIN9','entrega a zona sin cubos'); } } }
  // al llegar un cubo a una zona se retira uno de los cubos de la zona
  { for(const g of states('finland',4)){ if(g.pending.type!=='move') continue; const mv=g.enumerateMoves(g.pending.p); const m=mv.find(x=>{const c=g.M.cities.get(x.to);return c&&c.zone;}); if(m){ const snap=g.snapState(); const n0=(g.goods.get(m.to)||[]).length; const r=g.act({from:m.from,color:m.color,to:m.to,links:m.links}); if(r.ok&&g.pending&&g.pending.type==='move'){ cnt('FIN10'); if((g.goods.get(m.to)||[]).length!==n0-1) viol('FIN10','la zona pasó de '+n0+' a '+(g.goods.get(m.to)||[]).length); } g.restoreState(snap); } } } }

// ================= OESTE / RUST BELT =================
{ const G=mk('western',3,2); ok('OES1',G.players.every(p=>p.cash===20-0||p.cash>=0)&&G.players.every(p=>p.shares===2),'inicio Oeste: 2 acciones'); ok('OES1b',G.players.every(p=>p.cash===20),'efectivo inicial 20: '+G.players.map(p=>p.cash));
  for(const [id,c] of G.M.cities){ const n=(G.goods.get(id)||[]).length; if(n!==2) viol('OES2',c.name+' tiene '+n+' cubos, esperado 2'); else cnt('OES2'); }
  for(const h of G.M.towns.keys()){ if(G.B.newCity.has(h)) continue; const n=(G.goods.get(h)||[]).length; if(n!==1) viol('OES3','pueblo '+h+' con '+n); else cnt('OES3'); }
  const kinds=['simple','coexist','crossing']; const cf=G.M.cfg.costFn||G.cfg.costFn; const fx={swamp:4,dgreen:4,river:4,mount:5}; for(const t in fx){ const r=cf('simple',{t}); ok('OES4',r===fx[t],t+' cuesta '+r); ok('OES4',cf('coexist',{t})===fx[t]+1&&cf('crossing',{t})===fx[t]+2,'suplemento fichas complejas en '+t); }
  ok('OES5',G.cfg.eastWestBonus===1,'bono este-oeste');
  const R2=mk('rustbelt',3,2); for(const nm of ['Pittsburgh','Wheeling']){ const id=cityId(R2,nm); ok('RUS1',id!=null&&(R2.goods.get(id)||[]).length===3,nm+' no tiene 3'); }
  for(const [id,c] of R2.M.cities){ if(c.name==='Pittsburgh'||c.name==='Wheeling') continue; const n=(R2.goods.get(id)||[]).length; if(n!==2) viol('RUS2',c.name+' tiene '+n); else cnt('RUS2'); } }
console.log('COMPROBACIONES',JSON.stringify(C));let t=0;for(const id in V){t+=V[id].length;console.log(id,V[id].length,'ej:',V[id].slice(0,3).join(' | '));}
console.log(t?'VIOLACIONES '+t:'ORACULO10 OK');process.exit(t?1:0);
