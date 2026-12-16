// ORÁCULO 8 — fases Emitir acciones / Puja / Elegir acción, sondeo exhaustivo en estados reales (snap/restore):
// cada opción posible (incluidas las ilegales) se prueba y se compara con el texto del reglamento.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const maps=(process.env.MAPS||'rustbelt,southern,western,germany,france,poland,hungary,finland,barbados,stlucia').split(',');
const N=+(process.env.N||3),MAXST=5000,PR=+(process.env.PR||0.35);
const V={},C={};const viol=(id,m)=>{(V[id]=V[id]||[]).push(m)},cnt=id=>C[id]=(C[id]||0)+1;
const st=G=>JSON.stringify([G.players.map(p=>[p.cash,p.income,p.shares,p.loco,p.elim,p.action,p.pass]),G.bid&&[G.bid.best,G.bid.bids,G.bid.dropped,G.bid.passed,G.bid.cur],G.queue,G.order]);
const ALL=['FIRST_MOVE','FIRST_BUILD','ENGINEER','LOCOMOTIVE','URBANIZATION','PRODUCTION','TURN_ORDER'];
const rnd=(()=>{let s=12345;return()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff;})();
for(const k of maps){ const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json'))),k);
  for(let n=0;n<N;n++){ const nP=k==='barbados'?1:k==='stlucia'?2:2+n%5; const G=new E.Game(M,nP,{seed:8100+n}); const ais=Array.from({length:nP},()=>new AI.AIPlayer(pol,{temp:0.8})); let s=0;
    while(!G.over&&s<MAXST){ s++; const pd=G.pending; if(!pd) break; const rs0=G.rng.get(); const a=ais[pd.p>=0?pd.p:0].decide(G); G.rng.set(rs0);
      if(rnd()<PR){
        const snap=G.snapState(); const h0=st(G); const pl=G.players[pd.p];
        if(pd.type==='issue'){
          const exMax=Math.min(15-pl.shares,G.cfg.maxIssuePerTurn||99); cnt('ISSUE'); if(pd.max!==exMax) viol('ISSUE',k+' máx. emisión '+pd.max+' ≠ '+exMax);
          for(const q of [0,1,2,3,pd.max,pd.max+1,pd.max+3]){ G.restoreState(snap); let pl=G.players[pd.p]; const sh=pl.shares,ca=pl.cash; const r=G.act({n:q}); pl=G.players[pd.p]; const ap=Math.max(0,Math.min(exMax,q)); cnt('ISSUE'); if(!r.ok||pl.shares!==sh+ap||pl.cash!==ca+5*ap) viol('ISSUE',k+' emitir '+q+': acciones '+sh+'→'+pl.shares+' dinero '+ca+'→'+pl.cash+' (esperado +'+ap+')'); }
          G.restoreState(snap); }
        if(pd.type==='bid'){ let b=G.bid; cnt('BID');
          const exMin=b.best+1; if(pd.min!==exMin||exMin<1) viol('BID',k+' puja mínima '+pd.min+' ≠ '+exMin);
          const tookTO=pl.action==='TURN_ORDER'; const exPass=tookTO&&!b.passed[pd.p]; if(!!pd.canPass!==exPass&&(pl.action!==undefined)) { if(!!pd.canPass!==(pl.pass===true&&!b.passed[pd.p])) viol('BID',k+' pase permitido '+pd.canPass+' ≠ '+exPass); }
          const tries=[{bid:0},{bid:b.best},{bid:b.best+1},{bid:pl.cash},{bid:pl.cash+1},{bid:NaN},{bid:-5},{pass:true},{drop:true}];
          for(const t of tries){ G.restoreState(snap); const r=G.act(t); cnt('BID'); const b=G.bid||null;
            if(t.drop){ if(!r.ok) viol('BID',k+' no deja retirarse'); else if(!G.bid&&false){} }
            else if(t.pass){ if(r.ok!==!!pd.canPass) viol('BID',k+' pase: motor '+r.ok+' esperado '+!!pd.canPass); }
            else { const v=t.bid|0; const legal=Number.isInteger(t.bid)&&v>=exMin&&v>=1&&v<=pl.cash; if(r.ok!==legal) viol('BID',k+' puja '+t.bid+' (mín '+exMin+', efectivo '+pl.cash+'): motor '+r.ok+' esperado '+legal); }
            if(!r.ok&&st(G)!==h0) viol('BID',k+' estado cambió tras puja rechazada'); }
          // orden de turno de puja: tras una puja válida habla el siguiente jugador activo
          if(pd.min<=pl.cash){ G.restoreState(snap); b=G.bid; const act0=b.active.slice(), i0=b.cur; const r=G.act({bid:pd.min}); if(r.ok&&G.bid&&G.pending&&G.pending.type==='bid'){ const exp=act0[(i0+1)%act0.length]; cnt('BIDSEQ'); if(G.pending.p!==exp) viol('BIDSEQ',k+' habla J'+G.pending.p+' esperado J'+exp); } }
          G.restoreState(snap); }
        if(pd.type==='action'){ cnt('ACT'); const taken=G.players.map(x=>x.action).filter(Boolean);
          if(!G.cfg.actions&&!G.cfg.actionCap){ const ex=ALL.filter(x=>!taken.includes(x)); if(pd.avail.slice().sort().join()!==ex.slice().sort().join()) viol('ACT',k+' acciones disponibles ['+pd.avail+'] ≠ ['+ex+']'); }
          for(const x of pd.avail){ G.restoreState(snap); let pl=G.players[pd.p]; const lo=pl.loco; const r=G.act({action:x}); pl=G.players[pd.p]; cnt('ACT'); if(!r.ok){ viol('ACT',k+' rechaza acción disponible '+x); continue; }
            if(pl.action!==x) viol('ACT',k+' acción no asignada '+x);
            if(x==='LOCOMOTIVE'){ const ex=Math.min(6,lo+1); if(pl.loco!==ex) viol('ACT',k+' Locomotora inmediata: '+lo+'→'+pl.loco+' esperado '+ex); }
            else if(pl.loco!==lo) viol('ACT',k+' '+x+' cambió la locomotora'); }
          for(const x of ALL.filter(y=>!pd.avail.includes(y)).concat(['NO_EXISTE'])){ G.restoreState(snap); const r=G.act({action:x}); cnt('ACT'); if(r.ok) viol('ACT',k+' acepta acción no disponible '+x); if(st(G)!==h0) viol('ACT',k+' estado cambió tras acción rechazada'); }
          G.restoreState(snap); }
      }
      const r=G.act(a); if(!r.ok){ if(pd.type==='build') G.act({done:true}); else G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } } } }
console.log('COMPROBACIONES',JSON.stringify(C));let t=0;for(const id in V){t+=V[id].length;console.log(id,V[id].length,'ej:',V[id].slice(0,3).join(' | '));}
console.log(t?'VIOLACIONES '+t:'ORACULO8 OK');process.exit(t?1:0);
