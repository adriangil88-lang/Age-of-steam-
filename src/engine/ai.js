// ===== Age of Steam AI: learned softmax policies (self-play REINFORCE) =====
'use strict';
const E = require('./engine3.js');
const {K,KC,KK,TILES,DIRS} = E;

const NB=22, ND=4, NBF=NB+ND+4;   // build feature slots
const NM=19;                    // move feature slots
const NI=10, NBID=13, NACT=7*6, NUR=8, NPR=8, NCH=18; const CHK=['polprod','frprod','hunprod','trans','ewbonus','keepcube'];
const NFP=6;
const DIMS={firstpay:NFP,issue:NI,bid:NBID,action:NACT,urban:NUR,build:NBF,move:NM,production:NPR,choice:NCH};

function hexDist(a,b){ const dc=Math.abs(KC(a)-KC(b)), dk=Math.abs(KK(a)-KK(b)); return dc+Math.max(0,(dk-dc)/2); }

// ---------- default (prior) weights ----------
function priorWeights(){
  const W={}; for(const t in DIMS) W[t]=new Float64Array(DIMS[t]);
  const b=W.build; b[0]=-0.6; b[1]=-0.7; b[2]=-0.6; b[3]=0.1; b[4]=0.0; b[5]=0.2; b[6]=-0.2; b[7]=-0.3; b[8]=2.0; b[9]=1.2; b[10]=1.0; b[11]=1.6; b[12]=0.5; b[13]=0.4; b[14]=0.3; b[15]=0.2; b[16]=-0.2; b[17]=-0.2; b[18]=-0.1; b[19]=0.5;
  b[NB]=-0.3; b[NB+1]=-1.2; b[NB+2]=0.2; b[NB+3]=0.3; b[18]=3.0; b[20]=-9.0; b[21]=-1.0;
  const m=W.move; m[0]=1.0; m[1]=0.8; m[2]=1.4; m[3]=-0.3; m[4]=0.2; m[5]=0.1; m[6]=0.0; m[7]=0.3; m[8]=0.0; m[9]=0.0; m[10]=-0.5; m[11]=0.2; m[12]=-0.5; m[13]=-1.5; m[14]=-0.5; m[15]=-5.0;
  const i=W.issue; i[0]=1.2; i[1]=-1.4; i[2]=-0.3; i[3]=-0.5; i[4]=0.5; i[5]=-0.2; i[6]=-0.6; i[7]=0.3; i[9]=-6.0;
  const d=W.bid; d[0]=0.6; d[1]=0.0; d[2]=0.0; d[3]=-1.2; d[4]=-3.0; d[5]=-0.3; d[6]=0.0; d[7]=-0.5; d[9]=-6.0;
  const u=W.urban; u[0]=0.2; u[1]=0.4; u[2]=-0.15; u[3]=0.2; u[4]=0.0; u[5]=0.0; u[6]=0.0; u[7]=0.0;
  return W;
}

class Policy {
  constructor(W, temp){ this.W=W||priorWeights(); this.temp=temp||1.0; }
  clone(){ const W={}; for(const t in this.W) W[t]=Float64Array.from(this.W[t]); return new Policy(W,this.temp); }
  toJSON(){ const o={}; for(const t in this.W) o[t]=Array.from(this.W[t]); return o; }
  static fromJSON(o,temp){ const W=priorWeights(); for(const t in o) if(W[t]) for(let i=0;i<W[t].length&&i<o[t].length;i++) W[t][i]=o[t][i]; if(!W.build[NB+6]) W.build[NB+6]=0.8; return new Policy(W,temp); }
  scores(type,feats){ const w=this.W[type]; return feats.map(f=>{ let s=0; for(let i=0;i<f.length;i++) s+=w[i]*f[i]; return s; }); }
  probs(type,feats,temp){
    const T=temp||this.temp; const sc=this.scores(type,feats); let mx=-1e9; for(const s of sc) if(s>mx) mx=s;
    let z=0; const p=sc.map(s=>{ const e=Math.exp((s-mx)/T); z+=e; return e; }); return p.map(e=>e/z);
  }
  pick(type,feats,rng,temp,greedy){
    const p=this.probs(type,feats,temp);
    if(greedy){ let bi=0; for(let i=1;i<p.length;i++) if(p[i]>p[bi]) bi=i; return {i:bi,p}; }
    let r=rng(), a=0; for(let i=0;i<p.length;i++){ a+=p[i]; if(r<=a) return {i,p}; } return {i:p.length-1,p};
  }
}

// ---------- potential (delivery value) ----------
function potential(G,p,graph){
  const {adj,links}=graph; let total=0, mine=0, n=0;
  const maxL=Math.max(2,G.players[p].loco);
  for(const [node,cubes] of G.goods){ if(!cubes.length||!adj.has(node)) continue;
    for(const col of new Set(cubes)){
      // BFS shortest path to matching city
      const q=[[node,[]]]; const seen=new Set([node]); let found=null;
      for(let qi=0;qi<q.length&&!found;qi++){ const [u,path]=q[qi]; if(path.length>=maxL) continue;
        for(const {to,li} of adj.get(u)||[]){ if(seen.has(to)) continue; seen.add(to);
          const np=path.concat(li);
          if(G.isNodeCity(to)&&G.acceptsColor(to,col)){ found=np; break; }
          q.push([to,np]); } }
      if(found){ n++; total+=found.length; for(const li of found) if(links[li].owner===p) mine++; }
    } }
  return {total,mine,n};
}

const _tg={k:null,v:null};
function tg(G){ const key=G.turnId+':'+G.turn+':'+G.B.newCity.size; if(_tg.k===key&&_tg.G===G) return _tg.v; const o={}; for(const col of E.COLORS){ o[col]=[]; for(const id of [...G.M.cities.keys(),...G.B.newCity.keys()]) if(G.acceptsColor(id,col)) o[col].push(id); } _tg.k=key; _tg.G=G; _tg.v=o; return o; }
// ---------- build candidates ----------
function genBuild(G,p){
  const B=G.B,M=G.M; const An=E.analyze(B); const cands=[];
  const pl=G.players[p];
  const isCity=id=>M.cities.has(id)||B.newCity.has(id);
  const epOwner=new Map(); // key h*8+e -> owner
  for(const q of An.P){ epOwner.set(q.h*8+q.a,q.ref.o); if(q.b>=0) epOwner.set(q.h*8+q.b,q.ref.o); }
  const R=new Set(); const tileHexes=new Set(); const otherFrontier=new Set();
  for(const id of [...M.cities.keys(),...B.newCity.keys()]){ const nb=M.nb.get(id); for(let e=0;e<6;e++) if(nb[e]!==-1&&!isCity(nb[e])) R.add(nb[e]); }
  for(const ch of An.chains){
    const mineOrFree = ch.owner===p||ch.owner===-1;
    for(const pi of ch.paths){ const q=An.P[pi];
      [q.a,q.b].forEach((e,w)=>{ if(e<0) return; if(An.epi[pi][w].kind==='open'&&!An.epi[pi][w].edge){ const n=M.nb.get(q.h)[e]; if(n!==-1){ if(mineOrFree) R.add(n); else otherFrontier.add(n); } } });
      if(mineOrFree) { R.add(q.h); tileHexes.add(q.h); }
    }
  }
  const attach=(h,e)=>{ const n=M.nb.get(h)[e]; if(n===-1) return false; if(isCity(n)) return true; const o=epOwner.get(n*8+((e+3)%6)); return o===p||o===-1; };
  const before={complete:An.chains.filter(c=>c.complete).length, mine:An.chains.filter(c=>c.complete&&c.owner===p).reduce((s,c)=>s+c.len,0)};
  for(const h of R){ const cell=M.cells.get(h); if(!cell||cell.t==='city'||B.newCity.has(h)) continue;
    if(G.cfg.canBuild){ const ok=G.cfg.canBuild(G,p,{h}); if(ok&&ok.ok===false) continue; }
    const hasTile=B.hex.has(h);
    for(const tk of E.TILE_KEYS){ const T=TILES[tk]; if(T.kind==='town'&&cell.t!=='town') continue; if(B.supply[tk]<=0) continue;
      for(const rot of T.rots){
        if(!hasTile){ const defs=E.tilePaths(tk,rot); if(!defs.some(d=>attach(h,d[0])||(d[1]>=0&&attach(h,d[1])))) continue; }
        const r=E.evalPlacement(B,p,h,tk,rot,{strictConn:true,An});
        if(!r.ok) continue;
        let cost=r.cost; if(G.cfg.adjustCost) cost=G.cfg.adjustCost(G,p,r,{h,tile:tk,rot},cost);
        if(cost>pl.cash) continue;
        cands.push({h,tile:tk,rot,cost,r});
      } } }
  return {cands,An,before,otherFrontier,epOwner};
}

// ---------- feature builders ----------
function turnFrac(G){ return (G.turn-1)/Math.max(1,G.maxTurns-1); }
function buildFeatures(G,p,gen,graph0,pot0){
  const B=G.B,M=G.M; const pl=G.players[p]; const tf=turnFrac(G);
  const feats=[]; const options=[];
  const isCity=id=>M.cities.has(id)||B.newCity.has(id);
  for(const c of gen.cands){
    const f=new Float64Array(NBF); const T=TILES[c.tile]; const r=c.r;
    f[0]=1; f[1]=c.cost/6; f[2]=(pl.cash-c.cost)<pl.cash*0.4?1:0; f[3]=T.kind==='coexist'?1:0; f[4]=T.kind==='crossing'?1:0; f[5]=r.isTown?1:0; f[6]=r.old?1:0; f[7]=r.redirected&&r.redirected.length?1:0;
    const cell=M.cells.get(c.h); f[16]=cell.t==='mount'?1:(cell.t==='river'?0.5:0); f[17]=tf*c.cost/6; f[18]=0;
    // adjacency
    const defs=E.tilePaths(c.tile,c.rot); let extends_=0,fromCity=0,cubes=0;
    for(const d of defs) for(const e of d){ if(e<0) continue; const n=M.nb.get(c.h)[e]; if(n===-1) continue; if(isCity(n)){ fromCity=1; cubes=Math.max(cubes,(G.goods.get(n)||[]).length); } else { const o=gen.epOwner.get(n*8+((e+3)%6)); if(o!==undefined) extends_=1; } }
    { const need=Math.max(0,pl.shares+pl.loco-Math.max(0,pl.income)); f[20]=((pl.cash-c.cost)<need)?1:0; f[21]=Math.max(0,(need+1-(pl.cash-c.cost)))/5; }
    f[12]=extends_; f[13]=fromCity; f[14]=cubes/4;
    f[15]=gen.otherFrontier.has(c.h)?1:0;
    { let nr=0; for(const e of [0,1,2,3,4,5]){ const n=M.nb.get(c.h)[e]; if(n!==-1&&gen.epOwner.has(n*8+((e+3)%6))&&gen.epOwner.get(n*8+((e+3)%6))!==p) nr=1; } f[NB+ND]=nr; f[NB+ND+1]=(fromCity&&gen.otherFrontier.has(c.h))?1:0; }
    { let best=0; if(extends_||fromCity){
      for(const d of defs) for(const e of d){ if(e<0) continue; const n=M.nb.get(c.h)[e]; if(n===-1||isCity(n)) continue;
        for(const [A,cs] of G.goods){ if(!cs.length) continue; for(const col of new Set(cs)) for(const Bc of tg(G)[col]||[]){ if(Bc===A) continue;
          const dAB=hexDist(A,Bc); if(dAB>7) continue; if(hexDist(A,c.h)>dAB+0.5) continue;
          const pr=hexDist(c.h,Bc)-hexDist(n,Bc); if(pr>0.5){ const v=pr/(1+hexDist(n,Bc)/3)*(1.2-dAB/10); if(v>best) best=v; } } } }
      }
      f[18]=best; }
    options.push(c); feats.push(f);
  }
  // evaluate link completion & potential for promising candidates (apply/undo)
  const snapKeys=[];
  for(let i=0;i<options.length;i++){
    const c=options[i];
    // quick check whether candidate may complete a link: simulate
    const snap=E.snapshot(B);
    const rr=E.evalPlacement(B,p,c.h,c.tile,c.rot,{strictConn:true,keep:true});
    if(rr.ok){
      const An2=E.analyze(B); const comp=An2.chains.filter(x=>x.complete);
      const nComplete=comp.length; const mineVP=comp.filter(x=>x.owner===p).reduce((s,x)=>s+x.len,0);
      feats[i][8]=Math.max(0,nComplete-gen.before.complete);
      feats[i][9]=(mineVP-gen.before.mine)/6;
      if(nComplete>gen.before.complete){ const g2=G.linkGraph(); const p2=potential(G,p,g2); feats[i][10]=(p2.total-pot0.total)/3; feats[i][11]=(p2.mine-pot0.mine)/3; feats[i][19]=(p2.n-pot0.n)/2; }
    }
    E.restore(B,snap);
  }
  return {options,feats};
}
function specialFeatures(G,p){ const f=new Float64Array(NBF); const pl=G.players[p]; f[NB+6]=1; f[NB+7]=pl.cash/20; return f; }
function doneFeatures(G,p,left){ const f=new Float64Array(NBF); const pl=G.players[p]; f[NB]=1; f[NB+1]=left/3; f[NB+2]=pl.cash/20; f[NB+3]=turnFrac(G); return f; }

class AIPlayer {
  constructor(policy, opts){ this.pol=policy; this.temp=(opts&&opts.temp)||1.0; this.greedy=!!(opts&&opts.greedy); this.rec=null; this.learn=false; }
  record(type,feats,i,p){ if(this.rec) this.rec.push({type,feats,i,p}); }
  choose(G,type,feats){
    const r=this.pol.pick(type,feats,G.rng,this.temp,this.greedy); this.record(type,feats,r.i,r.p); return r.i;
  }
  decide(G){
    const pd=G.pending; const p=pd.p; const pl=G.players[p]; const tf=turnFrac(G); const remT=G.maxTurns-G.turn+1;
    switch(pd.type){
      case 'firstpay': {
        const opts=pl.cash>=pd.fee?[{pay:true},{pay:false}]:[{pay:false}]; const o2=G.players[(pd.stage===0?G.orderPay.other:G.orderPay.first)];
        const feats=opts.map(o=>{ const f=new Float64Array(NFP); f[0]=o.pay?1:0; f[1]=o.pay?pl.cash/20:0; f[2]=o.pay?pl.income/10:0; f[3]=o.pay?tf:0; f[4]=o.pay&&pd.stage===1?1:0; f[5]=o.pay?(pl.cash-pd.fee)/20:0; return f; });
        const i=this.choose(G,'firstpay',feats); return opts[i];
      }
      case 'issue': {
        const feats=[]; for(let n=0;n<=pd.max;n++){ const f=new Float64Array(NI); f[0]=n/3; f[1]=n*n/9; f[2]=n*remT/10; f[3]=n*tf; f[4]=n*(pl.cash<10?1:0)/3; f[5]=n*(pl.income>=10?1:0)/3; f[6]=n*pl.shares/8; f[7]=n===0?1:0; f[8]=(pl.cash+5*n)/20; f[9]=Math.max(0,(pl.shares+n+pl.loco+2-Math.max(0,pl.income)-(pl.cash+5*n)))/10; feats.push(f); }
        const i=this.choose(G,'issue',feats); return {n:i};
      }
      case 'bid': {
        const opts=[{drop:true}]; if(pd.canPass) opts.push({pass:true});
        const vs=new Set([pd.min,pd.min+1,pd.min+2,pd.min+3,pd.min+5,pd.max]); for(const v of [...vs]) if(v>=pd.min&&v<=pd.max) opts.push({bid:v});
        const feats=opts.map(o=>{ const f=new Float64Array(NBID); if(o.drop){ f[0]=1; f[8]=pd.best/10; } else if(o.pass){ f[1]=1; f[8]=pd.best/10; } else { f[2]=1; f[3]=o.bid/10; f[4]=pl.cash?o.bid/pl.cash:1; f[5]=(o.bid-pd.best)/5; f[6]=pd.active.indexOf(p)/Math.max(1,G.nP); f[7]=tf*o.bid/10; f[9]=Math.max(0,(pl.shares+pl.loco+1-Math.max(0,pl.income)-(pl.cash-o.bid)))/3; }  const rc=Math.max(0,...G.players.filter(q=>!q.elim&&q.id!==p).map(q=>q.cash)); if(o.bid!==undefined){ f[10]=Math.max(0,(rc-o.bid))/20; f[11]=o.bid>pd.best?1:0; f[12]=(o.bid>pd.best&&rc<o.bid+3)?1:0; } return f; });
        const i=this.choose(G,'bid',feats); return opts[i];
      }
      case 'action': {
        const idx=E.ACTIONS; const feats=pd.avail.map(a=>{ const f=new Float64Array(NACT); const k=idx.indexOf(a)*6; f[k]=1; f[k+1]=tf; f[k+2]=pl.cash/20; f[k+3]=pl.income/10; f[k+4]=pl.loco/6; f[k+5]=G.order.indexOf(p)/Math.max(1,G.nP-1); return f; });
        const i=this.choose(G,'action',feats); return {action:pd.avail[i]};
      }
      case 'urban': {
        const opts=[{skip:true}]; const An=E.analyze(G.B); const mine=[]; for(const ch of An.chains) if(ch.owner===p) for(const pi of ch.paths) mine.push(An.P[pi].h);
        for(const h of pd.towns) for(const l of pd.letters){ opts.push({h,letter:l}); }
        const feats=opts.map(o=>{ const f=new Float64Array(NUR); if(o.skip){ f[0]=1; return f; }
          const col=G.display.filter(b=>b.col===o.letter&&b.cube).length; f[1]=col/2; let md=9; for(const m of mine) md=Math.min(md,hexDist(m,o.h)); f[2]=md/6; f[3]=(G.goods.get(o.h)||[]).length/2; f[4]=E.NEWCITY[o.letter].light?1:0; f[6]=tf; return f; });
        // restrict to top 12 by prior score to keep it light
        const i=this.choose(G,'urban',feats); return opts[i];
      }
      case 'build': {
        const gen=genBuild(G,p); const graph0=G.linkGraph(); const pot0=potential(G,p,graph0);
        const {options,feats}=buildFeatures(G,p,gen,graph0,pot0);
        const spOk=!!(G.cfg.specialLink&&!G.B.special&&pd.left>0&&pl.cash>=G.cfg.specialLink.cost);
        const all=feats.concat([doneFeatures(G,p,pd.left)]).concat(spOk?[specialFeatures(G,p)]:[]);
        if(pd.left<=0){ return pd.canDone===false?{undo:true}:{done:true}; }
        const i=this.choose(G,'build',all);
        if(spOk&&i===options.length+1) return {special:true};
        if(i===options.length) return pd.canDone===false?(options.length?{h:options[0].h,tile:options[0].tile,rot:options[0].rot}:{undo:true}):{done:true};
        const c=options[i]; return {h:c.h,tile:c.tile,rot:c.rot};
      }
      case 'move': {
        const mv=G.enumerateMoves(p); const links=mv.linksRef; const opts=[]; const feats=[];
        const gs=G.goods; const scar={}; for(const c of E.COLORS){ scar[c]=0; } for(const [,cs] of gs) for(const c of cs) scar[c]++; for(const b of G.display) if(b.cube) scar[b.cube]++;
        for(const m of mv){ const f=new Float64Array(NM); const my=m.links.filter(li=>links[li].owner===p).length; const ot=m.links.length-my;
          f[0]=1; f[1]=m.links.length/3; f[2]=my/3; f[3]=ot/3; f[4]=(scar[m.color]||0)/20; f[5]=tf*m.links.length/3; f[6]=m.links.length===pl.loco?1:0; f[7]=my>0?1:0; f[8]=ot>0&&my===0?1:0; f[9]=(G.goods.get(m.from)||[]).length/4; { const mx=Math.max(...G.players.filter(q=>!q.elim).map(q=>q.income)); const own=new Set(m.links.map(li=>links[li].owner).filter(o=>o>=0&&o!==p)); f[16]=[...own].some(o=>G.players[o].income>=mx)?1:0; f[17]=[...own].some(o=>G.players[o].income<mx)?1:0; f[18]=(G.players[p].income<mx&&my>0)?1:0; } opts.push({from:m.from,color:m.color,to:m.to,links:m.links}); feats.push(f); }
        if(pd.locoOk){ const f=new Float64Array(NM); f[10]=1; f[11]=tf; f[12]=pl.loco/6; f[15]=((pl.cash+Math.max(0,pl.income))<pl.shares+pl.loco+3)?1:0; opts.push({loco:true}); feats.push(f); }
        { const f=new Float64Array(NM); f[13]=1; f[14]=mv.length>0?1:0; opts.push({pass:true}); feats.push(f); }
        const i=this.choose(G,'move',feats); return opts[i];
      }
      case 'choice': {
        const n=pd.options.length;
        const feats=pd.options.map((o,k)=>{ const f=new Float64Array(NCH); f[0]=1; f[1]=n>1?k/(n-1):0; f[2]=(o.v||0)/10; f[3]=pl.cash/20; f[4]=tf; f[5]=o.mine?1:0; const ki=CHK.indexOf(pd.kind); if(ki>=0){ f[6+ki]=1; f[12+ki]=(o.v||0)/5; } return f; });
        const i=this.choose(G,'choice',feats); return {pick:pd.options[i].id};
      }
      case 'production': {
        const feats=pd.boxes.map(bi=>{ const b=G.display[bi]; const f=new Float64Array(NPR); f[0]=1; f[1]=isNaN(+b.col)?1:0; f[2]=b.sec==='D'?1:0; f[3]=b.row/2; const city=isNaN(+b.col)?null:G.cityFor(+b.col,b.sec); f[4]=city!=null&&G.acceptsColor(city,pd.cube)?1:0; f[5]=isNaN(+b.col)?0:(+b.col)/6; return f; });
        const i=this.choose(G,'production',feats); return {box:pd.boxes[i]};
      }
    }
    throw new Error('AI: unknown decision '+pd.type);
  }
}

module.exports={Policy,AIPlayer,priorWeights,DIMS,genBuild,potential,hexDist};
