// FUZZ + LEGALIDAD EXHAUSTIVA (oráculo 3). Independiente del motor:
//  A) para estados reales de partida, TODA combinación casilla×ficha×rotación×jugador: ¿legal según mi implementación del reglamento?
//     debe coincidir con evalPlacement del motor (ni una legal rechazada, ni una ilegal aceptada).
//  B) acciones ilegales fabricadas (pujas, acciones, emisiones, movimientos, fichas): el motor debe rechazarlas SIN alterar el estado.
//  C) evalPlacement sin «keep» no puede dejar huella en el tablero.
const E=require('../engine3.js'),E2=require('../engine2.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,germany,hungary,poland,france,western,finland').split(',');
const GAP=+(process.env.GAP||4); const NG=+(process.env.NG||1); const SAMPLES=+(process.env.SAMPLES||6), SEED=+(process.env.SEED||4400);
const V={}; const viol=(id,m)=>{(V[id]=V[id]||[]).push(m);}; const C={};
const cnt=(k,n)=>C[k]=(C[k]||0)+(n||1);
const pk=(a,b)=>[a,b].sort((x,y)=>x-y).join('-');
const cloneHex=B=>{ const m=new Map(); for(const [h,x] of B.hex) m.set(h,{tile:x.tile,town:x.town,paths:x.paths.map(q=>({a:q.a,b:q.b,o:q.o}))}); return m; };
// ---- grafo propio (misma idea que oracle2, repetida aquí para que el fichero sea autónomo) ----
function links(M,B,hex){ const paths=[],at=new Map(); for(const [h,hx] of hex) hx.paths.forEach((p,i)=>{ const k=paths.length; paths.push({h,i,a:p.a,b:p.b,o:p.o,r:p.r}); at.set(h+':'+p.a,k); if(p.b>=0) at.set(h+':'+p.b,k); });
  const isC=n=>M.cities.has(n)||B.newCity.has(n); const seen=new Set(),out=[];
  const nb=k=>{ const p=paths[k],o=[],en=[]; for(const e of [p.a,p.b]){ if(e<0){ en.push({node:p.h}); continue; } const n=M.nb.get(p.h)[e]; if(n===-1||n===undefined){ en.push({off:1}); continue; } if(isC(n)){ en.push({node:n}); continue; } const q=at.get(n+':'+((e+3)%6)); if(q!==undefined) o.push(q); else en.push({open:1}); } return {o,en}; };
  paths.forEach((_,k0)=>{ if(seen.has(k0)) return; const comp=[],ends=[],st=[k0]; seen.add(k0); while(st.length){ const k=st.pop(); comp.push(k); const {o,en}=nb(k); ends.push(...en); for(const q of o) if(!seen.has(q)){ seen.add(q); st.push(q); } }
    const nodes=ends.filter(e=>e.node!==undefined).map(e=>e.node); out.push({ps:comp.map(k=>paths[k]),ends,nodes,owners:[...new Set(comp.map(k=>paths[k].o).filter(o=>o>=0))],complete:ends.length===2&&nodes.length===2&&nodes[0]!==nodes[1],loop:ends.length===2&&nodes.length===2&&nodes[0]===nodes[1]}); });
  return out; }
function connectedAll(M,B,L,p){ const isC=n=>(M.cities.has(n)&&!M.cities.get(n).zone)||B.newCity.has(n); const mine=L.filter(l=>l.owners.includes(p)); const reach=new Set(); for(const l of mine) for(const n of l.nodes) if(isC(n)) reach.add(n);
  let ch=true; while(ch){ ch=false; for(const l of mine) if(l.nodes.some(n=>reach.has(n))) for(const n of l.nodes) if(!reach.has(n)){ reach.add(n); ch=true; } } return mine.every(l=>l.nodes.some(n=>reach.has(n))); }
// ---- legalidad propia de una colocación ----
function legalMine(G,p,h,tk,rot){ const M=G.M,B=G.B,cell=M.cells.get(h),T=E.TILES[tk]; if(!cell||cell.t==='city'||B.newCity.has(h)||cell.noBuild) return false; if((B.supply[tk]||0)<=0) return false;
  const isTown=cell.t==='town'; if(T.kind==='town'&&!isTown) return false; const old=B.hex.get(h)||null; const def=E.tilePaths(tk,rot); const nb=M.nb.get(h);
  const hex=cloneHex(B); let paths; const pre=links(M,B,B.hex);
  if(isTown){ const ne=new Set(def.flatMap(x=>x).filter(v=>v>=0)); const oe=old?old.paths.map(q=>q.a):[]; for(const e of oe) if(!ne.has(e)) return false; const add=[...ne].filter(e=>!oe.includes(e));
    if(old&&!add.length) return false; if(!old&&!ne.size) return false; if(!old&&T.kind!=='town'&&B.disks<=0) return false; for(const e of add) if(nb[e]===-1) return false;
    paths=(old?old.paths.map(q=>({a:q.a,b:-1,o:q.o})):[]).concat(add.map(e=>({a:e,b:-1,o:p}))); }
  else { if(T.kind==='town') return false; const op=old?old.paths.map((q,i)=>({a:q.a,b:q.b,o:q.o,i})):[]; const used=new Set(); const keep=[]; const lostIdx=[];
    for(const q of op){ const j=def.findIndex((d,ji)=>!used.has(ji)&&pk(d[0],d[1])===pk(q.a,q.b)); if(j>=0){ used.add(j); keep.push({a:q.a,b:q.b,o:q.o}); } else lostIdx.push(q); }
    const free=def.map((_,j)=>j).filter(j=>!used.has(j)); if(lostIdx.length>free.length) return false;
    // cada vía perdida debe poder redirigirse a una vía nueva distinta
    const info=q=>{ const lk=pre.find(l=>l.ps.some(x=>x.h===h&&x.i===q.i)); const conn=[q.a,q.b].filter(e=>{ const n=nb[e]; if(n===-1||n===undefined) return false; if(M.cities.has(n)||B.newCity.has(n)) return true; return B.hex.has(n)&&B.hex.get(n).paths.some(z=>z.a===(e+3)%6||z.b===(e+3)%6); }); return {lk,conn,open:2-conn.length}; };
    const red=[]; const assign=(i,usedJ)=>{ if(i===lostIdx.length) return true; const q=lostIdx[i],inf=info(q); if(!(q.o===p||q.o===-1)||(inf.lk&&inf.lk.complete)||inf.open===0) return false;
      for(const j of free){ if(usedJ.has(j)) continue; const d=def[j]; if(!inf.conn.every(e=>d[0]===e||d[1]===e)) continue; usedJ.add(j); red.push({a:d[0],b:d[1],o:q.o,j}); if(assign(i+1,usedJ)) return true; red.pop(); usedJ.delete(j); } return false; };
    if(!assign(0,new Set())) return false; const redJ=new Set(red.map(x=>x.j)); const added=free.filter(j=>!redJ.has(j));
    if(!lostIdx.length&&!added.length&&old) return false;
    for(const x of red.concat(added.map(j=>({a:def[j][0],b:def[j][1]})))) if(nb[x.a]===-1||nb[x.b]===-1) return false;
    paths=keep.concat(red.map(x=>({a:x.a,b:x.b,o:x.o,r:1}))).concat(added.map(j=>({a:def[j][0],b:def[j][1],o:p}))); var redirected=red; }
  hex.set(h,{tile:tk,paths}); const L=links(M,B,hex);
  for(const l of L){ if(l.owners.length>1) return false; if(l.loop&&l.ps.some(x=>x.h===h)) return false; if(l.ps.some(x=>x.h===h&&x.r)&&l.owners.some(o=>o!==p)) return false; }
  // vías propias del jugador tras la colocación
  const own=L.filter(l=>l.owners.length===1&&l.owners[0]===p||(l.owners.length===0&&false)); // cadenas ya de p
  const claimed=L.filter(l=>l.owners.length===1&&l.owners[0]===p); if(claimed.length>20) return false;
  { const never=[...B.hex.values()].every(x=>x.paths.every(q=>q.o!==p&&q.o!==-1)); const hasT0=links(M,B,B.hex).some(l=>l.owners.includes(p)); if(never&&(!hasT0||G.cfg.strictOrder)&&!G.cfg.firstAnyTile){ if(T.kind!=='simple') return false; const isC=n=>n>=0&&((M.cities.has(n)&&!M.cities.get(n).zone)||B.newCity.has(n)); if(!def.some(pp=>pp.some(e=>e>=0&&isC(nb[e])))) return false; } }
  const hasTrack=links(M,B,B.hex).some(l=>l.owners.includes(p)); if(!hasTrack||G.cfg.strictOrder){ const Lc=L.map(l=>({...l,owners:l.owners.length?l.owners:(l.ps.some(x=>x.h===h&&x.o===p)?[p]:[])})); if(!connectedAll(M,B,Lc,p)) return false; }
  return true; }
const hashB=G=>JSON.stringify([[...G.B.hex].map(([h,x])=>[h,x.tile,x.rot,x.town,x.paths.map(q=>[q.a,q.b,q.o,q.born])]),G.B.supply,G.B.disks,[...G.B.newCity]]);
const hashG=G=>JSON.stringify([G.players.map(p=>[p.cash,p.income,p.shares,p.loco,p.elim,p.action,p.pass]),G.order,G.bag,G.display.map(b=>b.cube),[...G.goods],G.turn,G.pending&&[G.pending.type,G.pending.p]])+hashB(G);

for(const k of maps){ if(!fs.existsSync(__dirname+'/../'+k+'.json')) continue;
  const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k); const cfg=M.cfg; const skipLegal=cfg.validate||cfg.canBuild||cfg.noEmptySimple;
  for(let gi=0;gi<NG;gi++){ const nP=k==='barbados'?1:k==='stlucia'?2:3+gi%4; const G=new E.Game(M,nP,{seed:SEED+gi}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8}));
  let st=0,sampled=0,step=0,bcount=0; const ID=(r,m)=>viol(r,k+' t'+G.turn+': '+m);
  while(!G.over&&st++<6000){ const pd=G.pending; if(!pd) break;
    // ---- B: acciones ilegales deben rechazarse sin tocar el estado ----
    const h0=hashG(G); const bad=[];
    const tryBad=(a,why)=>{ const r=G.act(a); cnt('FUZZ_B'); if(r.ok){ ID('FUZZ','el motor ACEPTÓ una acción ilegal ('+why+') en '+pd.type+': '+JSON.stringify(a).slice(0,80)); } else if(hashG(G)!==h0) ID('FUZZ','acción rechazada ('+why+') pero el estado cambió en '+pd.type); };
    if(pd.type==='bid'){ const cash=G.players[pd.p].cash; tryBad({bid:0},'puja 0'); tryBad({bid:-3},'puja negativa'); tryBad({bid:cash+1},'puja > dinero'); if(pd.min>1) tryBad({bid:pd.min-1},'puja ≤ la mayor'); if(!pd.canPass) tryBad({pass:true},'pasar sin derecho'); if(pd.min!==undefined&&pd.max!==undefined&&pd.max!==cash) ID('FUZZ','máx de puja '+pd.max+' ≠ dinero '+cash); }
    if(pd.type==='action'){ tryBad({action:'NO_EXISTE'},'acción inexistente'); const taken=G.players.map(p=>p.action).filter(Boolean); for(const t of taken) if(!(G.cfg.actionCap&&G.cfg.actionCap(G,t)>1)) tryBad({action:t},'acción ya elegida'); }
    if(pd.type==='build'&&!G.pending.stage||pd.type==='build'){ const city=[...M.cities.keys()][0]; tryBad({h:city,tile:'S',rot:0},'ficha sobre ciudad'); tryBad({h:999999,tile:'S',rot:0},'casilla inexistente'); tryBad({h:[...M.cells.keys()][0],tile:'ZZ',rot:0},'ficha inexistente'); }
    if(pd.type==='move'){ tryBad({from:-1,color:'red',to:-2,links:[0]},'movimiento inventado'); }
    // ---- A/C: legalidad exhaustiva en estados de construcción ----
    if(pd.type==='build'&&!skipLegal&&sampled<SAMPLES&&(bcount++%GAP===0)){ sampled++;
      const bd=G.build||{}; const hAll=hashG(G); const players=[...new Set([pd.p,(pd.p+1)%nP])]; let nl=0,ne=0;
      const near=h=>G.B.hex.has(h)||M.nb.get(h).some(x=>x!==-1&&(G.B.hex.has(x)||G.B.newCity.has(x)||M.cities.has(x)||M.towns.has(x))); let rc=0; for(const p of players) for(const [h,cell] of M.cells){ if(cell.t==='city') continue; if(!near(h)&&(rc++%9)) continue; for(const tk in E.TILES){ const seenRot=new Set(); for(let r=0;r<6;r++){ const key=JSON.stringify(E.tilePaths(tk,r).map(x=>pk(x[0],x[1])).sort()); if(seenRot.has(key)) continue; seenRot.add(key);
        const hasTrack=E2.analyze(G.B).chains.some(c=>c.owner===p); const eng=E2.evalPlacement(G.B,p,h,tk,r,{strictConn:!hasTrack||!!G.cfg.strictOrder}); const mine=legalMine(G,p,h,tk,r); cnt('LEGAL_A');
        if(!!eng.ok!==mine){ ID('LEGAL','p'+p+' casilla '+h+'('+cell.t+') ficha '+tk+' rot '+r+(G.B.hex.has(h)?' sobre '+G.B.hex.get(h).tile:'')+': motor '+(eng.ok?'ACEPTA':'rechaza («'+eng.why+'»)')+' / reglamento '+(mine?'legal':'ilegal')); }
        if(eng.ok) nl++; else ne++; } } }
      if(hashG(G)!==hAll) ID('PURE','evalPlacement sin keep alteró el estado'); cnt('PURE'); }
    step++;
    const a=ais[pd.p>=0?pd.p:0].decide(G); const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } }
}}
let tot=0; for(const id in V){ tot+=V[id].length; console.log(id,V[id].length); for(const m of V[id].slice(0,4)) console.log('   ',m.slice(0,230)); }
console.log('COMPROBACIONES',JSON.stringify(C)); console.log('VIOLACIONES',tot);
