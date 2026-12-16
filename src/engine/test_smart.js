const E=require('./engine3.js'); const fs=require('fs');
const raw=JSON.parse(fs.readFileSync('rustbelt.json')); raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const M=E.loadMap(raw);
function candidates(G,p){
  const out=[]; const B=G.B; const An=E.analyze(B);
  for(const [h,cell] of M.cells){ if(cell.t==='city'||B.newCity.has(h)) continue;
    for(const tk of E.TILE_KEYS){ const T=E.TILES[tk]; if(T.kind==='town'&&cell.t!=='town') continue;
      for(const rot of T.rots){ const r=E.evalPlacement(B,p,h,tk,rot,{strictConn:true,An}); if(r.ok&&r.cost<=G.players[p].cash) out.push({h,tile:tk,rot,cost:r.cost}); } } }
  return out;
}
function invariants(G){
  const An=E.analyze(G.B);
  for(const ch of An.chains){ if(ch.conflict) throw new Error('conflict chain'); if(ch.loop) throw new Error('loop chain'); }
  for(const p of G.players){ if(p.elim) continue; if(!E.connectedToCity(G.B,An,p.id)) throw new Error('disconnected owner '+p.id+' turn '+G.turn+' phase '+G.phase); }
}
let stats={games:0,links:0,delivered:0,builds:0,maxLinks:0,elims:0,tiles:0};
function run(seed,nP){
  const G=new E.Game(M,nP,{seed}); let steps=0;
  while(!G.over && steps<5000){ steps++;
    const pd=G.pending; const rng=G.rng; let a;
    switch(pd.type){
      case 'issue': a={n:G.turn<=2? Math.min(pd.max,3):Math.min(pd.max,rng.int(2))}; break;
      case 'bid': a= (pd.max<pd.min||rng()<0.6)? {drop:true}:{bid:pd.min}; break;
      case 'action': a={action:pd.avail[rng.int(pd.avail.length)]}; break;
      case 'urban': a= {skip:true}; break;
      case 'build': { if(pd.left<=0){a={done:true};break;} const c=candidates(G,pd.p); if(!c.length){a={done:true};break;} const x=c[rng.int(c.length)]; a={h:x.h,tile:x.tile,rot:x.rot}; stats.builds++; break; }
      case 'move': { const mv=G.enumerateMoves(pd.p); if(mv.length){const m=mv[rng.int(mv.length)]; a={from:m.from,color:m.color,to:m.to,links:m.links}; stats.delivered++;} else a={pass:true}; break; }
      case 'production': a={box:pd.boxes[rng.int(pd.boxes.length)]}; break;
    }
    const r=G.act(a);
    if(!r.ok){ if(pd.type==='build') G.act({done:true}); else throw new Error('fail '+pd.type+' '+JSON.stringify(a)+r.why); }
    invariants(G);
  }
  const An=E.analyze(G.B); stats.links+=An.chains.filter(c=>c.complete).length; stats.games++; stats.elims+=G.players.filter(p=>p.elim).length; stats.tiles+=An.P.length;
  return G;
}
for(let s=1;s<=12;s++) run(s,3+(s%3));
console.log(stats);
const G=run(99,4); console.log(JSON.stringify(G.scores()));
