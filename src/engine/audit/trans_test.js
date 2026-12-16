// Prueba de escenario: Transcontinental (1, 2 y 3 ferrocarriles) y bonificación este–oeste, construyendo una vía real entre ciudades.
const E=require('../engine3.js'),R=require('../rules.js'),E2=require('../engine2.js'),fs=require('fs');
function mk(){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../western.json'))),'western'); return {M,G:new E.Game(M,3,{seed:5})}; }
const W=['San Francisco','Seattle','Los Angeles'],Ea=['Duluth','Minneapolis','Des Moines','St. Louis','Memphis','Vicksburg','New Orleans'];
function bfs(M,s,goal){ const prev=new Map([[s,null]]); const q=[s]; while(q.length){ const u=q.shift(); const nbs=M.nb.get(u); for(let e=0;e<6;e++){ const v=nbs[e]; if(v===-1||v==null||prev.has(v)||!M.cells.get(v)) continue; if(M.cities.has(v)&&v!==goal) continue; if(M.towns&&M.towns.has(v)) continue; prev.set(v,{u,e}); if(v===goal){ const st=[]; let x=v; while(prev.get(x)){ st.push(prev.get(x)); x=prev.get(x).u; } return st.reverse(); } q.push(v); } } return null; }
function findPath(M){ const id=n=>[...M.cities].find(([i,c])=>c.name===n)[0]; const way=['San Francisco','Salt Lake City','Denver','Des Moines'].map(id); let steps=[]; for(let i=0;i<way.length-1;i++){ const st=bfs(M,way[i],way[i+1]); if(!st) throw new Error('sin camino '+i); steps=steps.concat(st); } return {steps}; }
function build(M,G,p){ const P=findPath(M); if(!P) throw new Error('sin camino'); const steps=P.steps; // steps[i]={u,e}: de u hacia el borde e
  const hexes=[]; const tiles=[];
  for(let i=0;i<steps.length-1;i++){ const hh=M.nb.get(steps[i].u)[steps[i].e]; if(M.cities.has(hh)) continue; hexes.push(hh); const idx=hexes.length-1; const inE=(steps[i].e+3)%6; const outE=steps[i+1].e;  const key=['S','G','A'].find(k=>E.TILES[k].rots.some(r=>E.tilePaths(k,r).some(pa=>(pa[0]===inE&&pa[1]===outE)||(pa[0]===outE&&pa[1]===inE)))); if(!key) throw new Error('sin ficha'); const rot=E.TILES[key].rots.find(r=>E.tilePaths(key,r).some(pa=>(pa[0]===inE&&pa[1]===outE)||(pa[0]===outE&&pa[1]===inE)));
    const r=E2.applyPlacement(G.B,p,hh,key,rot,1,{}); if(!r.ok) throw new Error('colocación '+i+': '+r.why); tiles.push(hh); }
  return {hexes,P}; }
function setOwners(G,hexes,owners){ const A=E2.analyze(G.B); const chs=A.chains.filter(c=>c.owner===0||c.owners.length); chs.forEach((c,k)=>{ const o=owners[Math.min(owners.length-1,Math.floor(k*owners.length/chs.length))]; for(const pi of c.paths) A.P[pi].ref.o=o; }); console.log('  cadenas:',chs.length); }
let fails=0; const ok=(c,m)=>{ if(!c){ console.log('FALLO',m); fails++; } else console.log('ok',m); };
for(const owners of [[0],[0,1],[0,1,2]]){
  const {M,G}=mk(); G.B.transDone=false; const inc0=G.players.map(p=>p.income);
  const {hexes}=build(M,G,0); setOwners(G,hexes,owners);
  G.cfg.afterBuildTurn(G,0);
  const d=G.players.map((p,i)=>p.income-inc0[i]);
  if(owners.length===1) ok(d[0]===4&&d[1]===0&&d[2]===0,'1 ferrocarril: +4 → '+d);
  else if(owners.length===2) ok(d[0]===2&&d[1]===2&&d[2]===0,'2 ferrocarriles: +2 y +2 → '+d);
  else { ok(G.chq.length===1&&G.chq[0].kind==='trans','3 ferrocarriles: el constructor elige dos (pregunta pendiente)'); const q=G.chq[0]; const o=q&&q.options? q.options[0]:null; if(o){ G.onChoice({p:q.p||0,kind:'trans',data:q.data||{}},o); const d2=G.players.map((p,i)=>p.income-inc0[i]); ok(d2.reduce((a,b)=>a+b,0)===4&&d2.filter(x=>x===2).length===2,'3 ferrocarriles: reparte +2 y +2 → '+d2); } }
  ok(G.B.transDone===true,'Transcontinental marcada como realizada (no se repite)');
}
console.log(fails?('FALLOS '+fails):'TRANSCONTINENTAL OK');
// ---- bonificación este–oeste ----
{ const {M,G}=mk(); G.B.transDone=true; const {hexes}=build(M,G,0); setOwners(G,hexes,[0,1,2]); G.players[0].loco=6; G.players[1].loco=6;
  const id=n=>[...M.cities].find(([i,c])=>c.name===n)[0]; const sf=id('San Francisco'), dm=id('Des Moines'); const col=M.cities.get(dm).color;
  for(const [k,v] of G.goods) v.length=0; G.goods.set(sf,[col]); const inc0=G.players.map(p=>p.income);
  const mv=G.enumerateMoves(0).filter(m=>m.from===sf&&m.to===dm); ok(mv.length>=1,'existe recorrido SF→Des Moines ('+mv.length+')');
  G.moveQueue=[0,0]; const m=mv[0]; const r=G.doMove({p:0,locoOk:true},{from:m.from,color:m.color,to:m.to,links:m.links});
  ok(r.ok,'entrega aceptada'); const d=G.players.map((p,i)=>p.income-inc0[i]); ok(d.reduce((a,b)=>a+b,0)===3,'3 enlaces = +3 de ingreso repartido → '+d);
  const q=G.chq.find(x=>x.kind==='ewbonus'); ok(!!q,'el jugador elige a qué ferrocarril va el +1 este–oeste');
  if(q){ G.onChoice({kind:'ewbonus',p:q.p,data:q.data||{}},q.options[0]); const d2=G.players.map((p,i)=>p.income-inc0[i]); ok(d2.reduce((a,b)=>a+b,0)===4,'tras elegir: +1 adicional → '+d2); }
  // entrega oeste→oeste no da bono
  const {M:M2,G:G2}=mk(); G2.B.transDone=true; }
console.log(fails?('FALLOS '+fails):'TODO OK');
