// ===== Age of Steam Deluxe engine — part 2: track network analysis and building rules =====
'use strict';
const E1 = require('./engine1.js');
const {DIRS,K,TILES,tilePaths,samePath} = E1;

// ---- board state helpers ----
function newBoard(M) {
  return { M, hex:new Map(), supply:Object.fromEntries(E1.TILE_KEYS.map(k=>[k,TILES[k].n])), disks:8, newCity:new Map(), bornCtr:1 };
}
function cloneHex(h){ return {tile:h.tile, rot:h.rot, town:h.town, paths:h.paths.map(p=>({a:p.a,b:p.b,o:p.o,born:p.born}))}; }
function snapshot(B){
  const hex=new Map(); for(const [id,h] of B.hex) hex.set(id,cloneHex(h));
  return {hex, supply:Object.assign({},B.supply), disks:B.disks, newCity:new Map(B.newCity), bornCtr:B.bornCtr, special:B.special?Object.assign({},B.special):null};
}
function restore(B,s){
  B.hex=new Map(); for(const [id,h] of s.hex) B.hex.set(id,cloneHex(h));
  B.supply=Object.assign({},s.supply); B.disks=s.disks; B.newCity=new Map(s.newCity); B.bornCtr=s.bornCtr; B.special=s.special?Object.assign({},s.special):null;
}

// ---- network analysis ----
function analyze(B) {
  const M=B.M, P=[], ep=new Map();
  for (const [h,hx] of B.hex) hx.paths.forEach((p,i)=>{
    const id=P.length; P.push({h,i,a:p.a,b:p.b,ref:p,stub:p.b<0}); ep.set(h*8+p.a,id); if(p.b>=0) ep.set(h*8+p.b,id);
  });
  const par=P.map((_,i)=>i); const find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
  // endpoint info: [{kind:'node',id}|{kind:'path',pi}|{kind:'open'}]
  const epi=P.map(()=>[null,null]);
  P.forEach((p,pi)=>{
    [p.a,p.b].forEach((e,w)=>{
      if (e<0) { epi[pi][w]={kind:'node',id:p.h}; return; }
      const n=M.nb.get(p.h)[e];
      if (n===-1) { epi[pi][w]={kind:'open',edge:true}; return; }
      if (M.cities.has(n)||B.newCity.has(n)) { epi[pi][w]={kind:'node',id:n}; return; }
      const q=ep.get(n*8+((e+3)%6));
      if (q!==undefined) { epi[pi][w]={kind:'path',pi:q}; const a=find(pi),b=find(q); if(a!==b) par[a]=b; }
      else epi[pi][w]={kind:'open'};
    });
  });
  const comps=new Map();
  P.forEach((p,pi)=>{ const r=find(pi); if(!comps.has(r)) comps.set(r,{paths:[],ends:[]}); const c=comps.get(r); c.paths.push(pi);
    epi[pi].forEach(x=>{ if(x.kind!=='path') c.ends.push(x); }); });
  const chains=[]; const chainOf=new Array(P.length);
  for (const c of comps.values()) {
    const owners=new Set(c.paths.map(pi=>P[pi].ref.o)); owners.delete(-1);
    const nodes=c.ends.filter(x=>x.kind==='node').map(x=>x.id);
    const isLoop = c.ends.length===2 && nodes.length===2 && nodes[0]===nodes[1]; // un grupo de fichas no puede unir una ciudad/pueblo consigo mismo (p. ej. tras una Urbanización): no es enlace completado
    const complete = c.ends.length===2 && nodes.length===2 && !isLoop;
    const nonstub=c.paths.filter(pi=>!P[pi].stub).length;
    const ch={paths:c.paths, ends:c.ends, complete, nodes, owners:[...owners], owner: owners.size?[...owners][0]:-1, conflict:owners.size>1, len:nonstub+1, loop: isLoop, idx:chains.length};
    c.paths.forEach(pi=>chainOf[pi]=ch.idx); chains.push(ch);
  }
  return {P,chains,chainOf,epi};
}
// make ownership consistent inside chains after builder p acts; returns false on conflict
function normalizeOwners(B,An,p) {
  let ok=true;
  for (const ch of An.chains) {
    if (ch.conflict) { ok=false; continue; }
    if (ch.owners.length===1 && ch.owners[0]===p) {
      for (const pi of ch.paths) An.P[pi].ref.o=p;
    }
  }
  return ok;
}

// ---- cost model ----
function terrainSurcharge(M,cell,kind){
  const cfg=M.cfg;
  const t=cell.t;
  const base = kind==='simple'?2:kind==='coexist'?3:4;
  if (cell.box) return cell.box+(kind==='simple'?0:kind==='coexist'?1:2);
  if (cfg.costFn) { const r=cfg.costFn(kind,cell,'place'); if(r!=null) return r; }
  if (t==='river') return base+1;
  if (t==='mount') return base+2;
  if (t==='dgreen') return base+(cfg.dgreenExtra!=null?cfg.dgreenExtra:2);
  return base;
}

// ---- placement evaluation ----
// returns {ok, why, cost, apply()} ; does not mutate unless apply called
function evalPlacement(B,p,h,tk,rot,opts) {
  opts=opts||{};
  const neverBuilt=[...B.hex.values()].every(x=>x.paths.every(q=>q.o!==p&&q.o!==-1)); // S86
  const M=B.M, cell=M.cells.get(h), T=TILES[tk];
  if (!T || !Number.isInteger(rot) || rot<0 || rot>5) return {ok:false,why:'Ficha o rotación inexistente.'};
  if (!cell || cell.t==='city' || B.newCity.has(h)) return {ok:false,why:'No se puede construir vía en una ciudad.'};
  if (B.supply[tk]<=0) return {ok:false,why:'No quedan fichas de ese tipo.'};
  if (cell.noBuild) return {ok:false,why:'No se puede colocar vía en esta casilla.'};
  const isTown = cell.t==='town';
  if (T.kind==='town' && !isTown) return {ok:false,why:'Las fichas de pueblo solo van en pueblos.'};
  const old = B.hex.get(h)||null;
  const newDef = tilePaths(tk,rot);
  let finalPaths=[], cost=0, added=[], redirected=[];
  const nb=M.nb.get(h);
  const An0 = opts.An||analyze(B);
  if (isTown) {
    const exitsNew = new Set(newDef.flatMap(x=>x).filter(v=>v>=0));
    const oldExits = old? old.paths.map(x=>x.a):[];
    for (const e of oldExits) if(!exitsNew.has(e)) return {ok:false,why:'Debe mantener las vías existentes del pueblo.'};
    for (const p0 of old?old.paths:[]) finalPaths.push({a:p0.a,b:-1,o:p0.o,born:p0.born});
    for (const e of exitsNew) if(!oldExits.includes(e)) { finalPaths.push({a:e,b:-1,o:p,born:-2}); added.push(e); }
    if (old && added.length===0 && old.tile===tk && old.rot===rot) return {ok:false,why:'Sin cambios.'};
    if (!old && finalPaths.length===0) return {ok:false,why:'Sin salidas.'};
    if (old && added.length===0) return {ok:false,why:'Debe añadir alguna conexión.'};
    cost = old ? (M.cfg.townReplaceCost!=null?M.cfg.townReplaceCost:3) : (M.cfg.townBase!=null?M.cfg.townBase:1) + (M.cfg.townPerExit!=null?M.cfg.townPerExit:1)*finalPaths.length;
    if (!old && T.kind!=='town' && B.disks<=0) return {ok:false,why:'No quedan discos de pueblo.'};
    for (const e of added) if (nb[e]===-1) return {ok:false,why:'La vía saldría del tablero o iría a un lago.'};
    if (M.cfg.townFree) cost=M.cfg.townFree;
  } else {
    if (T.kind==='town') return {ok:false,why:'Ficha de pueblo en casilla sin pueblo.'};
    const oldPaths = old? old.paths.map((x,i)=>({a:x.a,b:x.b,o:x.o,i})):[];
    const matchedOld = new Set(), matchedNew = new Set();
    oldPaths.forEach((op,oi)=>{ newDef.forEach((np,ni)=>{ if(!matchedNew.has(ni)&&!matchedOld.has(oi)&&samePath([op.a,op.b],np)){matchedOld.add(oi);matchedNew.add(ni);} }); });
    const remOld=oldPaths.map((_,i)=>i).filter(i=>!matchedOld.has(i));
    const remNew=newDef.map((_,i)=>i).filter(i=>!matchedNew.has(i));
    if (remOld.length>remNew.length) return {ok:false,why:'No se puede eliminar vía existente.'};
    // pair redirects: try permutations
    const res=[];
    const tryPair=(idx,usedNew,acc)=>{
      if (idx===remOld.length) { res.push(acc.slice()); return; }
      const oi=remOld[idx], op=oldPaths[oi];
      const pi=An0.P.findIndex(q=>q.h===h&&q.i===oi);
      const ch=An0.chains[An0.chainOf[pi]];
      const info=An0.epi[pi];
      const connected=[op.a,op.b].filter((e,w)=>info[w].kind!=='open');
      const open=[op.a,op.b].filter((e,w)=>info[w].kind==='open');
      if (!(op.o===p||op.o===-1)) return;
      if (ch.complete) return;
      if (open.length===0) return;
      for (const ni of remNew) {
        if (usedNew.has(ni)) continue;
        const np=newDef[ni];
        if (!connected.every(e=>e<0||np[0]===e||np[1]===e)) continue;
        usedNew.add(ni); acc.push([oi,ni]); tryPair(idx+1,usedNew,acc); acc.pop(); usedNew.delete(ni);
      }
    };
    tryPair(0,new Set(),[]);
    if (remOld.length>0 && res.length===0) return {ok:false,why:'Solo se puede redirigir el extremo de una sección sin terminar propia o sin dueño.'};
    const pairing = remOld.length? res[0]: [];
    const pairedNew=new Set(pairing.map(x=>x[1]));
    // build final paths
    for (const oi of matchedOld) { const op=oldPaths[oi]; finalPaths.push({a:op.a,b:op.b,o:op.o,born:old.paths[oi].born}); }
    for (const [oi,ni] of pairing) { const op=oldPaths[oi]; finalPaths.push({a:newDef[ni][0],b:newDef[ni][1],o:op.o,born:old.paths[oi].born,redir:true}); redirected.push(ni); }
    for (const ni of remNew) if(!pairedNew.has(ni)) { finalPaths.push({a:newDef[ni][0],b:newDef[ni][1],o:p,born:-2}); added.push(ni); }
    if (!old) {
      cost = terrainSurcharge(M,cell,T.kind);
      if (M.cfg.placeCostFn) cost = M.cfg.placeCostFn(T,cell,tk);
    } else {
      if (remOld.length===0 && added.length===0) return {ok:false,why:'Sin cambios.'};
      const oldKind=TILES[old.tile].kind;
      cost = (oldKind==='simple'&&T.kind==='crossing')?3:2;
      if (remOld.length>0 && added.length===0 && T.kind==='simple') cost=2; // redirect
      if (M.cfg.replaceCostFn) cost=M.cfg.replaceCostFn(old,T,cell,remOld.length>0,added.length>0);
    }
    // sanity: tile type matches path pairing (complex tiles must keep both)
    // endpoints legal for new/redirected
    for (const ni of [...added,...redirected]) { const np=newDef[ni]; if(nb[np[0]]===-1||nb[np[1]]===-1) return {ok:false,why:'La vía saldría del tablero, iría a un lago o cruzaría un borde infranqueable.'}; }
    if (!old && T.kind==='simple' && M.cfg.noEmptySimple) {}
  }
  // simulate (with minimal undo)
  const oldHexRef=old; const owChanges=[];
  const hx={tile:tk,rot,town:false,paths:finalPaths};
  const oldTileKey=old?old.tile:null;
  const disksBefore=B.disks;
  B.supply[tk]--; if(oldTileKey) B.supply[oldTileKey]++;
  if (isTown) { const hadDisk=!!(old&&old.town); const needDisk = T.kind!=='town'; if(needDisk&&!hadDisk) B.disks--; if(!needDisk&&hadDisk) B.disks++; hx.town=needDisk; }
  B.hex.set(h,hx);
  const An=analyze(B);
  let why=null;
  for (const ch of An.chains) {
    if (ch.conflict) { why='La vía se conectaría directamente a la de otro jugador.'; break; }
    if (ch.loop && ch.paths.some(pi=>An.P[pi].h===h)) { why='Una vía no puede conectar una ciudad o pueblo consigo mismo.'; break; }
    // una redirección sin dueño tampoco puede conectar directamente con la vía de otro jugador
    if (ch.paths.some(pi=>An.P[pi].h===h&&An.P[pi].ref.redir) && ch.owners.some(o=>o!==p)) { why='La vía se conectaría directamente a la de otro jugador.'; break; }
  }
  for (const fp of finalPaths) delete fp.redir;
  if (!why) {
    for (const ch of An.chains) if (ch.owners.length===1 && ch.owners[0]===p) for (const pi of ch.paths) { const rf=An.P[pi].ref; if(rf.o!==p){ owChanges.push([rf,rf.o]); rf.o=p; } }
    const An2=analyze(B);
    if (countSections(An2,p)>20) why='No quedan discos de propiedad de vía (máx. 20).';
    if (!why && M.cfg.validate) why=M.cfg.validate(B,An2,p);
    if (!why && opts.strictConn && !connectedToCity(B,An2,p)) why='Toda la vía debe conectar con una ciudad a través de la vía del propio jugador.';
    if (!why && opts.strictConn && neverBuilt && !M.cfg.firstAnyTile) { // S86: la primera ficha de cada jugador es simple, junto a una ciudad y con un extremo conectado a ella
      const nbh=M.nb.get(h)||[]; const isC=n=>n>=0&&((M.cities.has(n)&&!M.cities.get(n).zone)||B.newCity.has(n));
      if (T.kind!=='simple') why='La primera ficha de vía de cada jugador debe ser una ficha simple.';
      else if (!tilePaths(tk,rot).some(pp=>pp.some(e=>e>=0&&isC(nbh[e])))) why='La primera ficha de cada jugador debe estar junto a una ciudad con un extremo de vía conectado a ella.';
    }
  }
  const result={ok:!why,why,cost,h,tk,rot,added,redirected,old:!!old,isTown};
  if (opts.keep && result.ok) { /* keep applied */ }
  else {
    for (const [rf,o] of owChanges) rf.o=o;
    if (oldHexRef) B.hex.set(h,oldHexRef); else B.hex.delete(h);
    B.supply[tk]++; if(oldTileKey) B.supply[oldTileKey]--; B.disks=disksBefore;
  }
  return result;
}
function countSections(An,p){ let n=0; for(const ch of An.chains) if(ch.owner===p) n++; return n; }
// every p-owned chain must reach a City through p-owned chains / nodes
function connectedToCity(B,An,p){
  const M=B.M;
  const mine=An.chains.filter(ch=>ch.owner===p);
  if(!mine.length) return true;
  const reached=new Set(); const nodeSeen=new Set();
  const queue=[];
  for (const ch of mine) for (const e of ch.ends) if(e.kind==='node' && ((M.cities.has(e.id)&&!M.cities.get(e.id).zone)||B.newCity.has(e.id))) { if(!reached.has(ch.idx)){reached.add(ch.idx);queue.push(ch);} }
  while(queue.length){
    const ch=queue.pop();
    for (const e of ch.ends) if(e.kind==='node' && !((M.cities.has(e.id)&&!M.cities.get(e.id).zone)||B.newCity.has(e.id)) && !nodeSeen.has(e.id)) {
      nodeSeen.add(e.id);
      for (const c2 of mine) if(!reached.has(c2.idx) && c2.ends.some(x=>x.kind==='node'&&x.id===e.id)) { reached.add(c2.idx); queue.push(c2); }
    }
  }
  return mine.every(ch=>reached.has(ch.idx));
}
function applyPlacement(B,p,h,tk,rot,turnId,opts){
  const r=evalPlacement(B,p,h,tk,rot,Object.assign({keep:true},opts||{}));
  if(!r.ok) return r;
  // tag born for new paths
  const hx=B.hex.get(h);
  for (const pa of hx.paths) if(pa.born===-2) pa.born=turnId;
  const An=analyze(B); normalizeOwners(B,An,p);
  return r;
}

// ---- urbanization ----
function canUrbanize(B,h,letter){
  const M=B.M, cell=M.cells.get(h);
  if(!cell||cell.t!=='town') return false;
  if(B.newCity.has(h) && !M.cfg.urbanReplace) return false;
  for (const l of B.newCity.values()) if(l===letter && B.newCity.get(h)!==letter) return false;
  if (B.removedLetters && B.removedLetters.includes(letter)) return false;
  return true;
}
function applyUrbanize(B,h,letter){
  const old=B.hex.get(h);
  if(old){ B.supply[old.tile]++; if(old.town) B.disks++; B.hex.delete(h); }
  B.newCity.set(h,letter);
}

module.exports = Object.assign({}, E1, {newBoard,snapshot,restore,analyze,normalizeOwners,evalPlacement,applyPlacement,connectedToCity,countSections,canUrbanize,applyUrbanize,terrainSurcharge});
