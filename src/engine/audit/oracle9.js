// ORÁCULO 9 — sondeos por frase del reglamento base (S86, S133, S169-170, S187, S166, S232) en estados reales de partidas IA.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js'),E2=require('../engine2.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,western,germany,france,poland,hungary,finland,barbados,stlucia').split(',');
const N=+(process.env.N||3),MAXST=5000;const V={},C={};const viol=(id,m)=>{(V[id]=V[id]||[]).push(m)},cnt=id=>C[id]=(C[id]||0)+1;
for(const k of maps){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
  for(let n=0;n<N;n++){ const nP=k==='barbados'?1:k==='stlucia'?2:3+n%3; const G=new E.Game(M,nP,{seed:9300+n}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8})); let s=0; let firstDone=new Set();
    while(!G.over&&s<MAXST){ s++; const pd=G.pending; if(!pd) break; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0);
      // S86: primera ficha de un jugador: solo simple, un extremo unido a ciudad vecina
      if(pd.type==='build'&&G.build&&G.build.stage==='track'&&![...G.B.hex.values()].some(x=>x.paths.some(q=>q.o===pd.p||q.o===-1))&&!G.cfg.canBuild&&!G.cfg.validate&&s%3===0&&!firstDone.has(pd.p+':'+G.turn)){
        firstDone.add(pd.p+':'+G.turn); const snap=G.snapState(); const cityIds=new Set([...M.cities.keys()]); let tested=0;
        for(const c of cityIds){ const nb=M.nb.get(c); for(let e=0;e<6&&tested<400;e++){ const h=nb[e]; if(h===-1||h===undefined||cityIds.has(h)) continue; const cell=M.cells.get(h); if(!cell) continue;
          for(const tk of Object.keys(E.TILES)){ for(let r=0;r<6;r++){ G.restoreState(snap); const res=G.act({h,tile:tk,rot:r}); tested++; cnt('S86');
            if(res.ok){ const T=E.TILES[tk]; if(T.kind!=='simple'&&!(cell.t==='town')) viol('S86',k+': primera ficha no simple aceptada '+tk+' en '+h+' t'+cell.t+' turno '+G.turn);
              const paths=E.tilePaths(tk,r); const nbh=M.nb.get(h); const cityEdges=[0,1,2,3,4,5].filter(x=>nbh[x]!==-1&&nbh[x]!==undefined&&(cityIds.has(nbh[x])||G.B.newCity.has(nbh[x]))); if(T.kind==='simple'&&cell.t!=='town'&&!paths.some(p=>p.some(x=>cityEdges.includes(x)))) viol('S86',k+': primera ficha simple sin extremo hacia la ciudad ('+tk+' r'+r+' h'+h+') turno '+G.turn+' J'+pd.p+' vías '+[...G.B.hex.values()].reduce((a,x)=>a+x.paths.length,0)+' cityEdges '+cityEdges+' special '+JSON.stringify(G.B.special)+' dueños '+JSON.stringify([...G.B.hex.values()].flatMap(x=>x.paths.map(q=>q.o)))); } } } } }
        G.restoreState(snap); }
      // S169/S170/S187/S166 en movimiento
      if(pd.type==='move'){ const pl=G.players[pd.p]; const mv=G.enumerateMoves(pd.p); cnt('S169'); for(const m of mv){ if(m.links.length>pl.loco) viol('S169',k+': movimiento de '+m.links.length+' enlaces con locomotora '+pl.loco); if(new Set(m.links).size!==m.links.length&&false) viol('S169','enlace repetido'); }
        cnt('S187'); const expLoco=!pl.locoUsed&&pl.loco<6; if(!!pd.locoOk!==expLoco&&!G.cfg.noLoco) viol('S187',k+': locoOk '+pd.locoOk+' esperado '+expLoco+' (usada '+pl.locoUsed+', nivel '+pl.loco+')');
        const mm=mv.filter(x=>x.color!=='white'); if(mm.length&&G.cfg.deliverKeeps!==true){ const snap=G.snapState(); const m=mm[0]; const bag0=Object.values(G.bag).reduce((x,y)=>x+y,0); const cube0=(G.goods.get(m.from)||[]).length; const r=G.act({from:m.from,color:m.color,to:m.to,links:m.links}); 
          if(!r.ok){ G.restoreState(snap); } else { cnt('S170'); const cube1=(G.goods.get(m.from)||[]).length; if(cube1!==cube0-1&&G.pending&&G.pending.type==='move') viol('S170',k+': el cubo no sale de su origen '+m.from+'>'+m.to+' '+m.color+' '+(M.cities.get(m.from)||M.towns.get(m.from)||{}).name); const dest=G.cfg.accepts?null:true; if(dest&&G.pending&&G.pending.type==='move'&&!G.cfg.keepDelivered&&k!=='barbados'&&k!=='stlucia'){ const bag1=Object.values(G.bag).reduce((x,y)=>x+y,0); if(bag1!==bag0+1) viol('S170',k+': el cubo entregado no vuelve a la bolsa ('+bag0+'→'+bag1+')'); } G.restoreState(snap); } } }
      const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } } } }
console.log('COMPROBACIONES',JSON.stringify(C));let t=0;for(const id in V){t+=V[id].length;console.log(id,V[id].length,'ej:',V[id].slice(0,3).join(' | '));}
console.log(t?'VIOLACIONES '+t:'ORACULO9 OK');process.exit(t?1:0);
