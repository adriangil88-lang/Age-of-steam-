// Oráculo 6 (método distinto): geometría de fichas desde la definición del texto, inventario 136, constantes de partida,
// y simetrías: rotaciones equivalentes de una ficha deben dar el mismo resultado (legalidad, coste) en estados reales de partidas IA.
const E=require('../engine3.js'),E2=require('../engine2.js'),R=require('../rules.js'),AI=require('../ai.js'),fs=require('fs');
const maps=['rustbelt','southern','western','germany','france','poland','hungary','finland','barbados','stlucia'];
let fails=0;const V={};const bad=(id,m)=>{fails++;V[id]=(V[id]||0)+1;if(V[id]<=3)console.log('VIOL',id,m);};const C={};const cnt=k=>C[k]=(C[k]||0)+1;
// ---- 1. Geometría independiente: clasificar cada ficha desde sus aristas
const dist=(a,b)=>{const d=Math.abs(a-b)%6;return Math.min(d,6-d);}; // 1 cerrada, 2 suave, 3 recta
const cross=(p,q)=>{const [a,b]=p,[c,d]=q;const bt=(x,l,h)=>{const lo=Math.min(l,h),hi=Math.max(l,h);return x>lo&&x<hi;};if([a,b].includes(c)||[a,b].includes(d))return false;return bt(c,a,b)!==bt(d,a,b);};
const exp={S:[3],G:[2],A:[1],CGG:[2,2],CLA:[1,2],CRA:[1,2],CSA:[1,3],XGS:[2,3],XGG:[2,2],XSS:[3,3]};
let total=0;
for(const [k,t] of Object.entries(E.TILES)){ cnt('TILE'); total+=t.n;
  if(t.kind==='town'){ if(!t.exits||t.exits.some(e=>e<0||e>5)||new Set(t.exits).size!==t.exits.length) bad('TILE',k+' salidas inválidas'); continue; }
  const ds=t.paths.map(p=>dist(p[0],p[1])).sort((a,b)=>a-b); if(ds.join()!==exp[k].join()) bad('TILE',k+' curvatura '+ds+' esperado '+exp[k]);
  const edges=t.paths.flat(); if(t.kind==='simple'&&t.paths.length!==1) bad('TILE',k+' simple debe tener 1 vía');
  if(t.kind==='coexist'&&(t.paths.length!==2||cross(t.paths[0],t.paths[1])||new Set(edges).size!==4)) bad('TILE',k+' coexistente: dos vías sin cruzarse ni compartir aristas');
  if(t.kind==='crossing'&&(t.paths.length!==2||!cross(t.paths[0],t.paths[1]))) bad('TILE',k+' cruce: las vías deben cruzarse');
}
if(total!==136) bad('INV','total fichas '+total+' ≠ 136');
const byKind={};for(const t of Object.values(E.TILES))byKind[t.kind]=(byKind[t.kind]||0)+t.n;
if(byKind.town!==11) bad('INV','fichas de pueblo '+byKind.town);
// rotaciones únicas = periodo geométrico
const sig=(tk,r)=>JSON.stringify(E.tilePaths(tk,r).map(p=>p.slice().sort((a,b)=>a-b)).sort());
for(const tk of Object.keys(E.TILES)){ const t=E.TILES[tk]; const u=new Set();for(let r=0;r<6;r++)u.add(sig(tk,r)); cnt('ROT'); if(t.rots&&t.rots.length!==u.size) bad('ROT',tk+' rots únicas '+t.rots.length+' vs '+u.size); }
// ---- 2. Constantes de partida del texto
for(const k of maps){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k); const nP=k==='barbados'?1:k==='stlucia'?2:3; const G=new E.Game(M,nP,{seed:1}); cnt('START');
  const west=k==='western'; for(const p of G.players){ if(p.shares!==2) bad('START',k+' acciones iniciales '+p.shares); if(p.income!==0) bad('START',k+' ingreso inicial'); if(!['hungary','finland'].includes(k)&&!west&&p.loco!==1&&!M.cfg.startLoco) bad('START',k+' loco inicial '+p.loco); }
  const tot=Object.values(G.bag).reduce((a,b)=>a+b,0)+[...G.goods.values()].reduce((a,c)=>a+c.length,0)+G.display.filter(b=>b.cube).length+(G.zoneReserve?G.zoneReserve.length:0)+(G.termColor?Object.keys(G.termColor).length:0);
  const expTot=96+((M.cfg.useWhite||k==='southern')?14:0); if(tot-(G.bag.purple===0&&k==='barbados'?20:0)!==expTot&&k!=='barbados') bad('START',k+' cubos totales '+tot+' ≠ '+expTot);
  if(G.maxTurns!==({1:10,2:10,3:10,4:8,5:7,6:6}[nP]+(M.cfg.turnsDelta||0))&&!(M.cfg.turns&&M.cfg.turns[nP])) bad('START',k+' turnos '+G.maxTurns);
}
// ---- 3. Simetría: rotaciones equivalentes → mismo resultado
const maxG=+(process.env.NG||2);
for(const k of maps){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k); const w=fs.existsSync(__dirname+'/../weights.json')?JSON.parse(fs.readFileSync(__dirname+'/../weights.json')):null;
  for(let gi=0;gi<maxG;gi++){ const nP=k==='barbados'?1:k==='stlucia'?2:3+gi%3; const G=new E.Game(M,nP,{seed:900+gi}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(w?new AI.Policy(w):undefined,{temp:0.8}));
    let steps=0; while(!G.over&&steps++<4000){ const pd=G.pending; if(!pd)break;
      if(pd.type==='build'&&steps%7===0){ const p=pd.p; const hasTrack=E2.analyze(G.B).chains.some(c=>c.owner===p); const hexes=[...G.M.cells.keys()].filter(()=>Math.random()<0.02).slice(0,12);
        for(const h of hexes) for(const tk of Object.keys(E.TILES)){ const seen=new Map(); for(let r=0;r<6;r++){ const s=sig(tk,r); const ev=E2.evalPlacement(G.B,p,h,tk,r,{strictConn:!hasTrack||!!G.cfg.strictOrder}); const key=ev.ok+'|'+(ev.ok?ev.cost:'')+'|'+(ev.ok?JSON.stringify(ev.added.length):''); cnt('SYM');
            if(seen.has(s)&&seen.get(s)!==key) bad('SYM',k+' h'+h+' '+tk+' rot '+r+' difiere de rotación equivalente: '+key+' vs '+seen.get(s)); seen.set(s,key); } } }
      let a; try{ a=ais[pd.p%ais.length].decide?ais[pd.p%ais.length].decide(G,pd):null; }catch(e){a=null;}
      if(!a){ const r=G.autoStep?G.autoStep():null; if(!r) break; continue; }
      const r=G.act(a); if(!r.ok){ G.act({done:true}); }
    } }
}
console.log('COMPROBACIONES',JSON.stringify(C));console.log(fails?'VIOLACIONES '+fails:'ORACULO6 OK');process.exit(fails?1:0);
