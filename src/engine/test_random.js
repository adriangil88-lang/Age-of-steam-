const E=require('./engine3.js'); const fs=require('fs');
const raw=JSON.parse(fs.readFileSync('rustbelt.json'));
raw.cfg={cityGoods:{Pittsburgh:3,Wheeling:3}};
const M=E.loadMap(raw);
function candidates(G,p){
  const out=[]; const B=G.B; const An=E.analyze(B);
  for(const [h,cell] of M.cells){ if(cell.t==='city'||B.newCity.has(h)) continue;
    for(const tk of E.TILE_KEYS){ const T=E.TILES[tk]; if(T.kind==='town'&&cell.t!=='town') continue;
      for(const rot of T.rots){ const r=E.evalPlacement(B,p,h,tk,rot,{strictConn:true,An}); if(r.ok&&r.cost<=G.players[p].cash) out.push({h,tile:tk,rot,cost:r.cost}); } } }
  return out;
}
function run(seed,nP){
  const G=new E.Game(M,nP,{seed}); let steps=0;
  while(!G.over && steps<20000){ steps++;
    const pd=G.pending; const rng=G.rng; let a;
    switch(pd.type){
      case 'issue': a={n:rng.int(3)%(pd.max+1)}; break;
      case 'bid': a= (rng()<0.5||pd.max<pd.min)? (pd.canPass&&rng()<.5?{pass:true}:{drop:true}) : {bid:pd.min+rng.int(Math.min(3,pd.max-pd.min+1))}; break;
      case 'action': a={action:pd.avail[rng.int(pd.avail.length)]}; break;
      case 'urban': a= rng()<0.5?{skip:true}:{h:pd.towns[rng.int(pd.towns.length)],letter:pd.letters[rng.int(pd.letters.length)]}; break;
      case 'build': { if(pd.left<=0||rng()<0.15){a={done:true};break;} const c=candidates(G,pd.p); if(!c.length){a={done:true};break;} const x=c[rng.int(c.length)]; a={h:x.h,tile:x.tile,rot:x.rot}; break; }
      case 'move': { const mv=G.enumerateMoves(pd.p); if(mv.length&&rng()<0.9){const m=mv[rng.int(mv.length)]; a={from:m.from,color:m.color,to:m.to,links:m.links};} else if(pd.locoOk&&rng()<.5) a={loco:true}; else a={pass:true}; break; }
      case 'production': a={box:pd.boxes[rng.int(pd.boxes.length)]}; break;
    }
    const r=G.act(a);
    if(!r.ok){ if(pd.type==='build'||pd.type==='bid'||pd.type==='urban'||pd.type==='move') { if(pd.type==='build') G.act({done:true}); else if(pd.type==='bid') G.act({drop:true}); else if(pd.type==='urban') G.act({skip:true}); else G.act({pass:true}); } else throw new Error('act fail '+pd.type+' '+JSON.stringify(a)+' '+r.why); }
  }
  return {G,steps};
}
for(const [seed,nP] of [[1,3],[2,4],[3,5],[4,2]]){
  const t=Date.now(); const {G,steps}=run(seed,nP);
  console.log('seed',seed,'players',nP,'over',G.over,'steps',steps,'ms',Date.now()-t);
  if(G.over) console.log(JSON.stringify(G.scores().map(s=>[s.p,s.vp,s.income,s.track,s.shares,s.elim])));
}
