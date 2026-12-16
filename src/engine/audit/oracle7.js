// ORÁCULO 7 — Urbanización exhaustiva. Cada casilla × cada letra en estados reales de partidas IA; esperado calculado del texto:
// "New City tile solo en hex con Town; gratis; el jugador aún construye 3; se retira la ficha previa; no sobre otra Nueva Ciudad."
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,western,germany,france,poland,hungary,finland,barbados,stlucia').split(',');
const N=+(process.env.N||2),MAXST=6000,EVERY=+(process.env.EVERY||11);
const V={},C={};const viol=(id,m)=>{(V[id]=V[id]||[]).push(m)},cnt=id=>C[id]=(C[id]||0)+1;
const hashB=G=>JSON.stringify([[...G.B.hex].map(([h,x])=>[h,x.tile,x.town,x.paths.map(q=>[q.a,q.b,q.o])]).sort(),[...G.B.newCity],G.B.supply,G.B.disks,[...G.goods].map(([k,v])=>[k,v.slice()]),G.bag,G.players.map(p=>p.cash)]);
const setUrban=G=>{ if(!G.build) return null; G.build.stage='urban'; G.pending=null; G.advance(); return G.pending; };
let probes=0;
for(const k of maps){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
  for(let n=0;n<N;n++){ const nP=k==='barbados'?1:k==='stlucia'?2:3+n%3; const G=new E.Game(M,nP,{seed:6100+n}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8})); let st=0;
    while(!G.over&&st<MAXST){ st++; const pd=G.pending; if(!pd) break; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0);
      if(pd.type==='build'&&G.turn>=2&&st%EVERY===0&&G.build&&G.build.stage==='track'&&G.build.placed===0&&!G.cfg.noUrbanTest){
        const snap=G.snapState(); const cfg=G.cfg, B=G.B;
        const exT=[...M.cells].filter(([h,c])=>c.t==='town').map(([h])=>h).filter(h=>(cfg.urbanReplace||!B.newCity.has(h))&&!(cfg.noUrban&&cfg.noUrban.includes(h)));
        const used=new Set([...B.newCity.values()].concat(B.removedLetters||[]).concat(cfg.removedNewCities||[]));
        const exL='ABCDEFGH'.split('').filter(l=>!used.has(l));
        const p2=setUrban(G);
        if(!exT.length||!exL.length){ cnt('NOOFFER'); if(p2&&p2.type==='urban') viol('OFFER',k+': ofrece urbanizar sin casillas/letras posibles'); }
        else { cnt('OFFER'); if(!p2||p2.type!=='urban') viol('OFFER',k+' t'+G.turn+': no ofrece urbanización con '+exT.length+' pueblos y '+exL.length+' letras');
          else { const sT=[...p2.towns].sort((a,b)=>a-b).join(), eT=exT.slice().sort((a,b)=>a-b).join(), sL=[...p2.letters].sort().join(), eL=exL.join();
            if(sT!==eT) viol('OFFER',k+' pueblos ofrecidos ≠ esperados'); if(sL!==eL) viol('OFFER',k+' letras ofrecidas '+sL+' ≠ '+eL);
            // negativas
            const nonTown=[...M.cells].filter(([h,c])=>c.t!=='town').slice(0,200).filter((_,i)=>i%25===0).map(([h])=>h);
            const s2=G.snapState(); const h0=hashB(G);
            for(const h of nonTown){ cnt('NEG'); const r=G.act({h,letter:exL[0]}); if(r.ok) viol('NEG',k+': aceptó New City en casilla no-pueblo '+h); if(hashB(G)!==h0) viol('NEG',k+': estado cambió tras rechazo'); }
            for(const [h] of B.newCity){ cnt('NEG'); const r=G.act({h,letter:exL[0]}); if(r.ok&&!cfg.urbanReplace) viol('NEG',k+': New City sobre otra New City'); G.restoreState(s2); }
            for(const l of used){ cnt('NEG'); const r=G.act({h:exT[0],letter:l}); if(r.ok) viol('NEG',k+': letra usada/retirada '+l+' aceptada'); G.restoreState(s2); }
            // positivas: muestra de combinaciones
            const combos=[]; for(const h of exT) for(const l of exL) combos.push([h,l]); const pick=combos.filter((_,i)=>i%Math.max(1,Math.floor(combos.length/24))===0);
            for(const [h,l] of pick){ G.restoreState(s2); probes++; cnt('POS');
              const before=new Map([...B.hex].map(([x,v])=>[x,JSON.stringify(v.paths.map(q=>[q.a,q.b]))])); const hadTile=B.hex.get(h); const sup0={...B.supply}, disks0=B.disks; const cash0=G.players[G.build.p].cash; const goodsH=(G.goods.get(h)||[]).slice(); const left0=G.build.left; const bag0={...G.bag};
              const r=G.act({h,letter:l}); if(!r.ok){ viol('POS',k+' '+h+l+': rechaza urbanización legal: '+(r.why||'')); continue; }
              const B2=G.B; if(B2.newCity.get(h)!==l) viol('POS',k+': letra no colocada'); if(B2.hex.has(h)) viol('POS',k+': queda ficha de vía en el hex urbanizado');
              if(hadTile){ const tk=hadTile.tile; if(B2.supply[tk]!==sup0[tk]+1) viol('POS',k+': ficha retirada no vuelve a la reserva'); if(hadTile.town&&B2.disks!==disks0+1) viol('POS',k+': disco de pueblo no vuelve'); }
              if(G.players[G.build.p].cash!==cash0) viol('POS',k+': la urbanización no es gratis');
              for(const [x,v] of B2.hex){ if(x===h) continue; if(before.get(x)!==JSON.stringify(v.paths.map(q=>[q.a,q.b]))) viol('POS',k+': cambió la vía de otro hex '+x); }
              if(!cfg.onUrbanize&&goodsH.length&&(G.goods.get(h)||[]).length&&!B.newCity.has(h)) viol('POS',k+': cubos del pueblo no retirados');
              if(!(G.pending&&G.pending.type==='build'&&G.build.left===left0)&&!(G.pending&&G.pending.type==='choice')) viol('POS',k+': tras urbanizar no sigue construir 3 fichas (left '+G.build.left+'/'+left0+', pend '+(G.pending&&G.pending.type)+')');
            } } }
        G.restoreState(snap); }
      const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } } } }
console.log('COMPROBACIONES',JSON.stringify(C));let t=0;for(const id in V){t+=V[id].length;console.log(id,V[id].length,'ej:',V[id].slice(0,3).join(' | '));}
console.log(t?'VIOLACIONES '+t:'ORACULO7 OK');process.exit(t?1:0);
