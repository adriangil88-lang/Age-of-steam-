// ===== Age of Steam Deluxe engine — part 3: game flow =====
'use strict';
const E = require('./engine2.js');
const {K,TILES,NEWCITY,COLORS,TURNS_BY_PLAYERS,makeRng} = E;

const ACTIONS = ['FIRST_MOVE','FIRST_BUILD','ENGINEER','LOCOMOTIVE','URBANIZATION','PRODUCTION','TURN_ORDER'];
const ACTION_NAMES = {FIRST_MOVE:'Primer movimiento',FIRST_BUILD:'Primera construcción',ENGINEER:'Ingeniero',LOCOMOTIVE:'Locomotora',URBANIZATION:'Urbanización',PRODUCTION:'Producción',TURN_ORDER:'Orden de turno (pasar)'};
const PCOLORS = ['blue','green','yellow','pink','gray','orange'];
const MAX_SHARES = 15;

class Game {
  constructor(M, nP, opts) {
    opts=opts||{};
    this.M=M; this.nP=nP; this.rng=makeRng(opts.seed||Date.now()&0xffffffff);
    this.B=E.newBoard(M);
    this.cfg=Object.assign({}, M.cfg);
    this.players=[]; this.events=[]; this.log=[];
    for (let i=0;i<nP;i++) this.players.push({id:i,color:PCOLORS[i],name:(opts.names&&opts.names[i])||('Jugador '+(i+1)),
      cash:this.cfg.startCash!=null?this.cfg.startCash:10, shares:2, income:0, loco:this.cfg.startLoco||1, elim:false, action:null, pass:false, locoUsed:false});
    this.turn=1; this.maxTurns=(this.cfg.turns && this.cfg.turns[nP]) || TURNS_BY_PLAYERS[nP];
    if (this.cfg.turnsDelta) this.maxTurns+=this.cfg.turnsDelta;
    this.bag={red:20,blue:20,purple:20,yellow:20,black:16,white:0};
    if (this.cfg.useWhite) this.bag.white=14;
    this.display=[];
    for (const sec of ['L','D']) for (let n=1;n<=6;n++) for (let r=0;r<3;r++) this.display.push({sec,col:String(n),row:r,cube:null});
    for (const l of ['A','B','C','D']) for (let r=0;r<2;r++) this.display.push({sec:'L',col:l,row:r,cube:null});
    for (const l of ['E','F','G','H']) for (let r=0;r<2;r++) this.display.push({sec:'D',col:l,row:r,cube:null});
    this.goods=new Map(); // node id -> [colors]
    this.order=[]; this.phase='setup'; this.pending=null; this.turnId=0; this.chq=[];
    this.over=false; this.result=null; this.build=null;
    this.setup();
  }
  ev(t,d){ this.events.push(Object.assign({t},d||{})); }
  snapState(){ const o={}; for(const k of Object.keys(this)){ if(['M','cfg','rng','events','log'].includes(k)||typeof this[k]==='function') continue; o[k]=this[k]; }
    if(o.B) o.B=Object.assign({},o.B,{M:null});
    return {d:structuredClone(o),rs:this.rng.get(),ev:this.events.length,lg:this.log.length}; }
  restoreState(s){ const d=structuredClone(s.d); if(d.B) d.B.M=this.M; Object.assign(this,d); this.rng.set(s.rs); this.events.length=s.ev; this.log.length=s.lg; }
  say(s){ this.log.push(s); this.ev('log',{s}); }
  draw(colorFilter){
    const list=[]; for (const c of Object.keys(this.bag)) { if(colorFilter&&!colorFilter(c)) continue; for(let i=0;i<this.bag[c];i++) list.push(c); }
    if(!list.length) return null;
    const c=list[this.rng.int(list.length)]; this.bag[c]--; return c;
  }
  goodsAt(id){ if(!this.goods.has(id)) this.goods.set(id,[]); return this.goods.get(id); }
  setup(){
    const M=this.M;
    if (this.cfg.setup) { this.cfg.setup(this); }
    else {
      // fill display
      for (const b of this.display) b.cube=this.draw();
      if(this.cfg.townGoods) for (const [id] of M.towns) for(let i=0;i<this.cfg.townGoods;i++) { if(this.cfg.townGoodsColor) this.goodsAt(id).push(this.cfg.townGoodsColor); else this.goodsAt(id).push(this.draw()); }
      for (const [id,c] of M.cities) { const n=this.cfg.cityGoodsOf?this.cfg.cityGoodsOf(c.name):((this.cfg.cityGoods&&this.cfg.cityGoods[c.name]!=null)?this.cfg.cityGoods[c.name]:2); for(let i=0;i<n;i++) this.goodsAt(id).push(this.draw()); }
    }
    if(this.cfg.afterSetup) this.cfg.afterSetup(this);
    // initial order by dice (random permutation)
    const idx=[...Array(this.nP).keys()]; for(let i=idx.length-1;i>0;i--){const j=this.rng.int(i+1);[idx[i],idx[j]]=[idx[j],idx[i]];}
    this.order=idx;
    this.say('Comienza la partida: '+M.name+' · '+this.nP+' jugador(es) · '+this.maxTurns+' turnos.');
    if(this.cfg.orderFirst){ this.phase='order'; this.startBidding(); } else { this.phase='issue'; this.queue=this.order.slice(); }
    this.advance();
  }
  alive(){ return this.players.filter(p=>!p.elim); }
  cityOwnerColor(id){ const M=this.M; if(M.cities.has(id)) return M.cities.get(id).color; const l=this.B.newCity.get(id); return l?NEWCITY[l].color:null; }
  acceptsColor(id,col){
    if (this.cfg.accepts) { const r=this.cfg.accepts(this,id,col); if(r!=null) return r; }
    const c=this.M.cities.get(id);
    if (c && c.multi) return c.multi.includes(col);
    return this.cityOwnerColor(id)===col;
  }

  // ---------- flow ----------
  advance(){
    for(let guard=0;guard<100000;guard++){
      if(this.over) { this.pending=null; return; }
      if(this.chq.length){ this.pending=this.chq[0]; return; }
      const ph=this.phase;
      if (ph==='issue') {
        while(this.queue.length && this.players[this.queue[0]].elim) this.queue.shift();
        if(this.queue.length){ const p=this.queue[0]; const pl=this.players[p];
          const max=Math.min(MAX_SHARES-pl.shares, this.cfg.maxIssuePerTurn||99);
          this.pending={type:'issue',p,max}; return; }
        if(this.cfg.orderFirst){ this.phase='actions'; this.queue=this.order.filter(i=>!this.players[i].elim); continue; }
        this.phase='order'; this.startBidding(); continue;
      }
      if (ph==='order') {
        if(this.orderPay){ const op=this.orderPay; const asked=op.stage===0?op.first:op.other; this.pending={type:'firstpay',p:asked,stage:op.stage,first:op.first,cash:this.players[asked].cash,fee:op.fee}; return; }
        if(this.bid && this.bid.done===false){ this.pending=this.bidPending(); return; }
        if(this.cfg.orderFirst){ this.phase='issue'; this.queue=this.order.slice(); continue; }
        this.phase='actions'; this.queue=this.order.filter(i=>!this.players[i].elim); continue;
      }
      if (ph==='actions') {
        if(this.queue.length){ const p=this.queue[0];
          const cnt={}; for(const x of this.players){ if(x.action) cnt[x.action]=(cnt[x.action]||0)+1; }
          const avail=this.availableActions().filter(a=>(cnt[a]||0)<(this.cfg.actionCap?this.cfg.actionCap(this,a):1));
          if(!avail.length){ this.queue.shift(); continue; }
          this.pending={type:'action',p,avail}; return; }
        this.phase='build'; this.startBuild(); continue;
      }
      if (ph==='build') {
        if(this.buildStep()) return; this.phase='move1'; this.startMove(1); continue;
      }
      if (ph==='move1'||ph==='move2') {
        if(this.moveStep()) return;
        if(ph==='move1'){ this.phase='move2'; this.startMove(2); continue; }
        this.phase='income'; continue;
      }
      if (this.cfg.pauseAuto && !this.noticed && (ph==='income'||ph==='expenses'||ph==='reduction'||ph==='growthroll') ) { this.noticed=true; this.pending={type:'notice',p:-1,phase:ph}; return; }
      if (ph==='income') { this.noticed=false; this.doIncome(); this.phase='expenses'; continue; }
      if (ph==='expenses') { this.noticed=false; this.doExpenses(); this.phase='reduction'; continue; }
      if (ph==='reduction') { this.noticed=false; this.doReduction(); this.phase='growth'; this.startGrowth(); continue; }
      if (ph==='growth') { if(this.growthStep()) return; this.phase='growthroll'; continue; }
      if (ph==='growthroll') { this.noticed=false; this.doGrowth(); this.phase='advance'; continue; }
      if (ph==='advance') { this.endTurn(); if(this.over) { this.pending=null; return; } if(this.cfg.orderFirst){ this.phase='order'; this.startBidding(); } else { this.phase='issue'; this.queue=this.order.slice(); } continue; }
    }
    throw new Error('advance loop');
  }
  availableActions(){ let a=ACTIONS.slice(); if(this.cfg.actions) a=this.cfg.actions(this,a); return a; }

  act(a){
    const pd=this.pending; if(!pd) return {ok:false,why:'No hay decisión pendiente.'};
    let r;
    switch(pd.type){
      case 'issue': r=this.doIssue(pd,a); break;
      case 'bid': r=this.doBid(pd,a); break;
      case 'action': r=this.doAction(pd,a); break;
      case 'urban': r=this.doUrban(pd,a); break;
      case 'build': r=this.doBuild(pd,a); break;
      case 'move': r=this.doMove(pd,a); break;
      case 'production': r=this.doProduction(pd,a); break;
      case 'firstpay': r=this.doFirstPay(pd,a); break;
      case 'choice': r=this.doChoice(pd,a); break;
      case 'notice': r={ok:true}; break;
      default: r={ok:false,why:'?'};
    }
    if(r&&r.ok) this.advance();
    return r;
  }

  doFirstPay(pd,a){
    const op=this.orderPay, pl=this.players[pd.p];
    const finish=(who,paid)=>{ const w=this.players[who]; if(paid){ w.cash-=op.fee; this.ev('pay',{p:who,amt:op.fee}); } this.order=[who].concat(this.players.filter(x=>!x.elim&&x.id!==who).map(x=>x.id)); this.stFirst=who; this.say(w.name+' es el primer jugador'+(paid?' y paga $'+op.fee+'.':' gratis.')); this.orderPay=null; };
    if(a.pay && pl.cash>=op.fee){ finish(pd.p,true); return {ok:true}; }
    if(a.pay) return {ok:false,why:'No tienes $'+op.fee+'.'};
    this.say(pl.name+' no paga los $'+op.fee+'.');
    if(op.stage===0 && this.players[op.other].cash>=op.fee){ op.stage=1; return {ok:true}; }
    finish(op.first,false); return {ok:true};
  }
  // ---------- issue ----------
  doIssue(pd,a){
    const n=Math.max(0,Math.min(pd.max,a.n|0)); const pl=this.players[pd.p];
    pl.shares+=n; pl.cash+=5*n; this.queue.shift();
    this.ev('issue',{p:pd.p,n});
    if(n) this.say(pl.name+' emite '+n+' acción(es) y recibe $'+(5*n)+'.');
    return {ok:true};
  }

  // ---------- generic choices (interrupt the flow) ----------
  askChoice(p,kind,prompt,options,data){
    options=options.filter(o=>o!=null); if(!options.length) return null;
    if(options.length===1 && !(this.cfg.alwaysAsk)){ this.onChoice({kind,p,data:data||{}},options[0]); return options[0].id; }
    this.chq.push({type:'choice',p,kind,prompt,options,data:data||{}}); return undefined;
  }
  doChoice(pd,a){
    const o=pd.options.find(x=>x.id===a.pick); if(!o) return {ok:false,why:'Opción no válida.'};
    this.chq.shift(); this.onChoice(pd,o); return {ok:true};
  }
  onChoice(pd,o){ if(pd.kind==='keepcube'){ const [k]=o.id.split(':'); if(k==='keep') this.goodsAt(pd.data.h).push(pd.data.cube); else this.bag[pd.data.cube]++; this.say(this.players[pd.p].name+(k==='keep'?' conserva':' devuelve a la bolsa')+' el cubo '+pd.data.cube+'.'); return; } if(this.cfg.onChoice) this.cfg.onChoice(this,pd,o); }
  // ---------- bidding ----------
  startBidding(){
    if (this.cfg.noBidding || this.alive().length<2) { this.bid=null; return; }
    if (this.cfg.customOrder) { this.cfg.customOrder(this); this.bid=null; return; }
    const act=this.order.filter(i=>!this.players[i].elim);
    this.bid={active:act.slice(), cur:0, best:0, bids:{}, dropped:[], passed:{}, done:false, ordIdx:act.slice()};
    for (const i of act) this.bid.bids[i]=0;
  }
  bidPending(){
    const b=this.bid; const p=b.active[b.cur];
    const pl=this.players[p];
    return {type:'bid',p,min:b.best+1,max:pl.cash,canPass:pl.pass===true && !b.passed[p],best:b.best,bids:Object.assign({},b.bids),active:b.active.slice()};
  }
  doBid(pd,a){
    const b=this.bid, p=pd.p, pl=this.players[p];
    if(a.drop){ b.dropped.push(p); b.active.splice(b.cur,1); this.ev('bid',{p,drop:true}); this.say(pl.name+' se retira de la puja.'); }
    else if(a.pass){ if(!pd.canPass) return {ok:false,why:'No puedes pasar.'}; b.passed[p]=true; pl.pass=false; b.cur=(b.cur+1)%b.active.length; this.ev('bid',{p,pass:true}); this.say(pl.name+' pasa (acción Orden de turno).'); }
    else { const v=a.bid|0; if(v<pd.min||v>pd.max) return {ok:false,why:'Puja no válida (mín. $'+pd.min+', máx. $'+pd.max+').'}; b.best=v; b.bids[p]=v; b.cur=(b.cur+1)%b.active.length; this.ev('bid',{p,v}); this.say(pl.name+' puja $'+v+'.'); }
    if (b.cur>=b.active.length) b.cur=0;
    if (b.active.length<=1) this.finishBidding();
    return {ok:true};
  }
  finishBidding(){
    const b=this.bid; b.done=true;
    const N=b.ordIdx.length; const winner=b.active[0];
    const finalOrder=new Array(N);
    // dropouts fill from the back: first dropout last
    let pos=N-1; const pay={};
    b.dropped.forEach((p,i)=>{ finalOrder[pos--]=p; pay[p]= i===0?0:Math.ceil(b.bids[p]/2); });
    // last two participants: the winner and last dropout pay in full; "last two" = winner + last to drop out
    const lastDrop=b.dropped.length? b.dropped[b.dropped.length-1]:null;
    if (lastDrop!==null) pay[lastDrop]= (b.dropped.length===1)?0:b.bids[lastDrop]; // 1.º en caer paga 0 "aunque hubiera pujado" (también con 2 jugadores)
    finalOrder[0]=winner; pay[winner]=b.bids[winner];
    // positions 0..pos hold winner and nobody else (since N-1 dropouts); fine
    for (const p of Object.keys(pay)) { const pl=this.players[p]; const amt=Math.min(pl.cash,pay[p]); pl.cash-=amt; if(amt) this.ev('pay',{p:+p,amt}); }
    this.order=finalOrder.filter(x=>x!==undefined);
    for(const pl of this.players) pl.pass=false;
    // eliminated players are not in the order (kept out)
    this.say('Nuevo orden de turno: '+this.order.map(i=>this.players[i].name).join(' → ')+'.');
    this.ev('order',{order:this.order.slice(),pay});
    this.bid=null;
  }

  // ---------- actions ----------
  doAction(pd,a){
    if(!pd.avail.includes(a.action)) return {ok:false,why:'Acción no disponible.'};
    const pl=this.players[pd.p]; pl.action=a.action; this.queue.shift();
    this.ev('action',{p:pd.p,action:a.action}); this.say(pl.name+' elige «'+ACTION_NAMES[a.action]+'».');
    if(a.action==='LOCOMOTIVE'){ if(pl.loco<6){ pl.loco++; if(this.cfg.onLoco) this.cfg.onLoco(this,pl); } this.ev('loco',{p:pd.p}); }
    if(a.action==='TURN_ORDER') pl.pass=true;
    if(this.cfg.afterAction) this.cfg.afterAction(this,pl,a.action);
    return {ok:true};
  }

  // ---------- build ----------
  startBuild(){
    const ord=this.order.filter(i=>!this.players[i].elim);
    const fb=this.players.find(p=>p.action==='FIRST_BUILD'&&!p.elim);
    this.buildQueue=ord.slice();
    if(fb){ this.buildQueue=[fb.id].concat(ord.filter(i=>i!==fb.id)); }
    this.build=null;
  }
  buildLimit(p){
    const pl=this.players[p]; let n=3;
    if(pl.action==='ENGINEER' && !this.cfg.engineerHalf) n=4;
    if(this.cfg.buildLimit) n=this.cfg.buildLimit(this,pl,n);
    return n;
  }
  buildStep(){
    for(;;){
      if(!this.build){
        while(this.buildQueue.length && this.players[this.buildQueue[0]].elim) this.buildQueue.shift();
        if(!this.buildQueue.length) return false;
        const p=this.buildQueue[0]; this.turnId=this.B.bornCtr++;
        this.build={p,left:this.buildLimit(p),spent:0,stage:this.players[p].action==='URBANIZATION'?'urban':'track',snaps:[],halfUsed:false,placed:0};
        this.turnTouched=new Set();
      }
      const bd=this.build;
      if(bd.stage==='urban'){
        const letters=Object.keys(NEWCITY).filter(l=>![...this.B.newCity.values()].includes(l)&&!(this.B.removedLetters||[]).includes(l)&&!(this.cfg.removedNewCities||[]).includes(l));
        const towns=[...this.M.towns.keys()].filter(t=>(this.cfg.urbanReplace||!this.B.newCity.has(t)) && !(this.cfg.noUrban&&this.cfg.noUrban.includes(t)));
        if(!letters.length||!towns.length){ bd.stage='track'; continue; }
        this.pending={type:'urban',p:bd.p,letters,towns}; return true;
      }
      this.pending={type:'build',p:bd.p,left:bd.left,cash:this.players[bd.p].cash,placed:bd.placed,canDone:this.canFinish(bd.p)}; return true;
    }
  }
  doUrban(pd,a){
    const bd=this.build;
    if(a.skip){ bd.stage='track'; return {ok:true}; }
    if(!E.canUrbanize(this.B,a.h,a.letter)||!pd.letters.includes(a.letter)||!pd.towns.includes(a.h)) return {ok:false,why:'No se puede urbanizar ahí.'};
    const before=this.B.hex.get(a.h); const oldLetter=this.B.newCity.get(a.h);
    E.applyUrbanize(this.B,a.h,a.letter);
    if(oldLetter){ this.B.removedLetters=(this.B.removedLetters||[]).concat([oldLetter]); for(const b of this.display) if(b.col===oldLetter&&b.cube){ this.bag[b.cube]++; b.cube=null; } this.say('La Nueva Ciudad '+oldLetter+' es sustituida y sale del juego.'); }
    if(oldLetter){ const gs=(this.goods.get(a.h)||[]).slice(); this.goods.set(a.h,[]); gs.forEach((c,i)=>{ this.askChoice(bd.p,'keepcube','Nueva Ciudad sustituida: ¿qué haces con el cubo '+c+'?',[{id:'keep:'+i,label:'Conservarlo en la nueva ciudad',v:1},{id:'ret:'+i,label:'Devolverlo a la bolsa',v:0}],{cube:c,h:a.h}); }); }
    else if(this.cfg.onUrbanize) this.cfg.onUrbanize(this,a.h,a.letter);
    else { const g=this.goods.get(a.h); if(g&&g.length){ for(const c of g) this.bag[c]++; this.goods.set(a.h,[]); } }
    // unfinished sections that lost their anchor stay but ownership is re-evaluated
    this.relapseAll();
    bd.stage='track'; this.ev('urban',{p:bd.p,h:a.h,letter:a.letter,removed:!!before});
    this.say(this.players[bd.p].name+' coloca la Nueva Ciudad '+a.letter+' en '+(this.M.towns.get(a.h)||{}).name+'.');
    return {ok:true};
  }
  // chains whose anchor disappeared and that are not connected to owner's city become unowned
  relapseAll(){
    const An=E.analyze(this.B);
    for(const p of this.players){ if(p.elim) continue;
      const mine=An.chains.filter(c=>c.owner===p.id);
      // owned unfinished chains that lack a city connection: release
      const okSet=this.connectedSet(An,p.id);
      for(const ch of mine) if(!okSet.has(ch.idx) && !ch.complete) for(const pi of ch.paths) An.P[pi].ref.o=-1;
    }
  }
  connectedSet(An,pid){
    const B=this.B,M=this.M; const mine=An.chains.filter(c=>c.owner===pid); const reached=new Set(); const seen=new Set(); const q=[];
    const isCity=id=>M.cities.has(id)||B.newCity.has(id);
    for(const ch of mine) for(const e of ch.ends) if(e.kind==='node'&&isCity(e.id)&&!reached.has(ch.idx)){reached.add(ch.idx);q.push(ch);}
    while(q.length){ const ch=q.pop(); for(const e of ch.ends) if(e.kind==='node'&&!isCity(e.id)&&!seen.has(e.id)){ seen.add(e.id); for(const c2 of mine) if(!reached.has(c2.idx)&&c2.ends.some(x=>x.kind==='node'&&x.id===e.id)){reached.add(c2.idx);q.push(c2);} } }
    return reached;
  }
  placementCost(p,r){
    // cost adjusted by map/engineer rules
    let cost=r.cost;
    const pl=this.players[p];
    if(pl.action==='ENGINEER' && this.cfg.engineerHalf && !this.build.halfUsed) { /* chosen by player on use */ }
    return cost;
  }
  doBuild(pd,a){
    const bd=this.build; const pl=this.players[bd.p];
    if(a.done){ if(!this.canFinish(bd.p)) return {ok:false,why:this.finishWhy(bd.p)}; this.finishBuild(); return {ok:true}; }
    if(a.undo){ if(!bd.snaps.length) return {ok:false,why:'Nada que deshacer.'}; const s=bd.snaps.pop(); E.restore(this.B,s.snap); pl.cash=s.cash; bd.left=s.left; bd.placed=s.placed; bd.halfUsed=s.halfUsed; this.ev('undo',{}); return {ok:true,keepPending:true}; }
    if(bd.left<=0) return {ok:false,why:'No quedan más fichas por colocar este turno.'};
    if(a.special){ const sl=this.cfg.specialLink; if(!sl) return {ok:false,why:'Este mapa no tiene enlace especial.'}; if(this.B.special) return {ok:false,why:'El enlace especial ya está construido.'};
      const ca=this.cityByName(sl.a), cb=this.cityByName(sl.b); if(ca==null||cb==null) return {ok:false,why:'Ciudades del enlace no encontradas.'};
      if(pl.cash<sl.cost) return {ok:false,why:'No tienes dinero suficiente ($'+sl.cost+').'};
      bd.snaps.push({snap:E.snapshot(this.B),cash:pl.cash,left:bd.left,placed:bd.placed,halfUsed:bd.halfUsed});
      this.B.special={owner:bd.p,a:ca,b:cb}; pl.cash-=sl.cost; bd.left--; bd.placed++; bd.spent+=sl.cost;
      this.ev('special',{p:bd.p,a:ca,b:cb}); this.say(pl.name+' construye el enlace directo '+sl.a+' – '+sl.b+' por $'+sl.cost+'.'); return {ok:true,cost:sl.cost}; }
    const ctx=this.cfg.canBuild?this.cfg.canBuild(this,bd.p,a):null;
    if(ctx&&ctx.ok===false) return ctx;
    const snap0=E.snapshot(this.B);
    const hasTrack=E.analyze(this.B).chains.some(c=>c.owner===bd.p);
    const r=E.evalPlacement(this.B,bd.p,a.h,a.tile,a.rot,{strictConn:!hasTrack||!!this.cfg.strictOrder,keep:true});
    if(!r.ok) return r;
    let cost=r.cost;
    if(this.cfg.adjustCost) cost=this.cfg.adjustCost(this,bd.p,r,a,cost);
    let half=false;
    if(pl.action==='ENGINEER' && this.cfg.engineerHalf && !bd.halfUsed && a.half){ cost=Math.ceil(cost/2); half=true; }
    if(cost>pl.cash){ E.restore(this.B,snap0); return {ok:false,why:'No tienes dinero suficiente ($'+cost+').'}; }
    // commit (r.snap holds the pre-state)
    bd.snaps.push({snap:snap0,cash:pl.cash,left:bd.left,placed:bd.placed,halfUsed:bd.halfUsed});
    const hx=this.B.hex.get(a.h);
    const wasNew=[]; for(const pa of hx.paths) if(pa.born===-2){ pa.born=this.turnId; wasNew.push(pa); }
    const An=E.analyze(this.B); E.normalizeOwners(this.B,An,bd.p);
    pl.cash-=cost; bd.left--; bd.placed++; bd.spent+=cost; if(half) bd.halfUsed=true;
    this.ev('place',{p:bd.p,h:a.h,tile:a.tile,rot:a.rot,cost});
    this.say(pl.name+' coloca '+TILES[a.tile].name+' por $'+cost+'.');
    if(this.cfg.afterPlace) this.cfg.afterPlace(this,bd.p,a,r,wasNew.length);
    return {ok:true,cost};
  }
  cityByName(n){ for(const [id,c] of this.M.cities) if(c.name===n) return id; return null; }
  canFinish(p){ const An=E.analyze(this.B); if(!E.connectedToCity(this.B,An,p)) return false; if(this.cfg.finishValid && this.cfg.finishValid(this,p,An)) return false; return true; }
  finishWhy(p){ const An=E.analyze(this.B); if(!E.connectedToCity(this.B,An,p)) return 'Toda tu vía debe quedar conectada con una ciudad a través de tu propia vía (o deshaz fichas).'; return (this.cfg.finishValid&&this.cfg.finishValid(this,p,An))||''; }
  finishBuild(){
    const bd=this.build; const p=bd.p;
    // lapse ownership of unfinished sections not extended this turn
    const An=E.analyze(this.B);
    for(const ch of An.chains){ if(ch.owner!==p||ch.complete) continue;
      const ext=ch.paths.some(pi=>An.P[pi].ref.born===this.turnId);
      if(!ext) for(const pi of ch.paths) An.P[pi].ref.o=-1;
    }
    if(this.cfg.noUnfinished){ const hasUnf=()=>{ const A=E.analyze(this.B); return A.chains.some(c=>!c.complete&&c.paths.some(pi=>A.P[pi].ref.o===p)); };
      let guard=0; while(hasUnf() && bd.snaps.length && guard++<20){ const s=bd.snaps.pop(); E.restore(this.B,s.snap); this.players[p].cash=s.cash; this.say(this.players[p].name+' no puede dejar vía sin completar: se deshace la última ficha.'); } }
    if(this.cfg.afterBuildTurn) this.cfg.afterBuildTurn(this,p);
    this.buildQueue.shift(); this.build=null;
    this.ev('endbuild',{p});
  }

  // ---------- goods movement ----------
  linkGraph(){
    const An=E.analyze(this.B); const adj=new Map(); const links=[];
    for(const ch of An.chains) if(ch.complete){
      const li=links.length; links.push(ch);
      const [a,b]=ch.nodes;
      if(!adj.has(a)) adj.set(a,[]); if(!adj.has(b)) adj.set(b,[]);
      adj.get(a).push({to:b,li}); adj.get(b).push({to:a,li});
    }
    for(const pr of (this.cfg.publicPairs||[])){ const a=this.cityByName(pr[0]), b=this.cityByName(pr[1]); if(a==null||b==null) continue; const li=links.length; links.push({nodes:[a,b],ends:[],owner:-1,complete:true,paths:[],len:1,public:true,owners:[],idx:-1});
      if(!adj.has(a)) adj.set(a,[]); if(!adj.has(b)) adj.set(b,[]); adj.get(a).push({to:b,li}); adj.get(b).push({to:a,li}); }
    const sp=this.B.special; if(sp){ const li=links.length; links.push({nodes:[sp.a,sp.b],ends:[],owner:sp.owner,complete:true,paths:[],len:1,special:true,owners:[sp.owner],idx:-1});
      if(!adj.has(sp.a)) adj.set(sp.a,[]); if(!adj.has(sp.b)) adj.set(sp.b,[]); adj.get(sp.a).push({to:sp.b,li}); adj.get(sp.b).push({to:sp.a,li}); }
    return {An,adj,links};
  }
  startMove(round){
    const ord=this.order.filter(i=>!this.players[i].elim);
    const fm=this.players.find(p=>p.action==='FIRST_MOVE'&&!p.elim);
    this.moveQueue=ord.slice(); if(fm) this.moveQueue=[fm.id].concat(ord.filter(i=>i!==fm.id));
    this.moveRound=round; if(round===1) for(const p of this.players) p.locoUsed=false;
  }
  moveStep(){
    while(this.moveQueue.length && this.players[this.moveQueue[0]].elim) this.moveQueue.shift();
    if(!this.moveQueue.length) return false;
    this.pending={type:'move',p:this.moveQueue[0],round:this.moveRound,locoOk:!this.players[this.moveQueue[0]].locoUsed && this.players[this.moveQueue[0]].loco<6}; return true;
  }
  hexCubeMoves(pl,An,adj,links,out,maxLinks){
    for(const [hx,cubes] of this.goods){
      if(!cubes.length||adj.has(hx)||this.M.cities.has(hx)||this.M.towns.has(hx)) continue;
      const ch=An.chains.find(c=>c.paths.some(pi=>An.P[pi].h===hx)); if(!ch||!ch.nodes.length) continue;
      let li=links.indexOf(ch); if(li<0){ li=links.length; links.push(ch); }
      for(const col of new Set(cubes)) for(const e of new Set(ch.nodes)){
        const path=[li]; const seen=new Set([e]);
        const check=(n)=>this.isNodeCity(n)&&this.acceptsColor(n,col);
        if(check(e)) out.push({from:hx,color:col,to:e,links:path.slice(),nodes:null});
        const dfs=(u)=>{ for(const {to,li:l2} of adj.get(u)||[]){ if(l2===li||seen.has(to)||path.length>=maxLinks) continue; path.push(l2); seen.add(to);
          if(check(to)) out.push({from:hx,color:col,to,links:path.slice(),nodes:null}); else dfs(to); path.pop(); seen.delete(to); } };
        dfs(e);
      }
    }
  }
  enumerateMoves(p){
    const pl=this.players[p]; const {An,adj,links}=this.linkGraph(); const out=[];
    const maxLinks=this.cfg.maxLinks?this.cfg.maxLinks(this,pl):pl.loco;
    for(const [node,cubes] of this.goods){
      if(!cubes.length) continue; if(!adj.has(node)) continue;
      for(const col of new Set(cubes)){
        const path=[]; const seen=new Set([node]);
        const dfs=(u)=>{
          for(const {to,li} of adj.get(u)||[]){
            if(seen.has(to)||path.length>=maxLinks) continue;
            if(this.cfg.linkBlocked && this.cfg.linkBlocked(this,u,to,col,links[li])) continue;
            const ok=this.isNodeCity(to)&&this.acceptsColor(to,col);
            path.push(li); seen.add(to);
            if(ok) out.push({from:node,color:col,to,links:path.slice(),nodes:null});
            else if(!(this.cfg.stopAtForeign&&this.cfg.stopAtForeign(this,to,col))) dfs(to);
            path.pop(); seen.delete(to);
          }
        };
        dfs(node);
      }
    }
    if(this.cfg.hexCubes) this.hexCubeMoves(pl,An,adj,links,out,maxLinks);
    let res=out; if(this.cfg.moveOk) res=out.filter(m=>this.cfg.moveOk(this,pl,m,links));
    res.linksRef=links;
    return res;
  }
  isNodeCity(id){ return this.M.cities.has(id)||this.B.newCity.has(id); }
  doMove(pd,a){
    const pl=this.players[pd.p];
    if(a.pass){ this.moveQueue.shift(); this.ev('pass',{p:pd.p}); return {ok:true}; }
    if(a.loco){ if(!pd.locoOk) return {ok:false,why:'Ya aumentaste la locomotora este turno (o es nivel máximo).'}; pl.loco++; if(this.cfg.onLoco) this.cfg.onLoco(this,pl); pl.locoUsed=true; this.moveQueue.shift(); this.ev('loco',{p:pd.p}); this.say(pl.name+' mejora su locomotora a '+pl.loco+' enlaces.'); return {ok:true}; }
    const moves=this.enumerateMoves(pd.p);
    const m=moves.find(x=>x.from===a.from&&x.color===a.color&&x.to===a.to&&x.links.join()===a.links.join());
    if(!m) return {ok:false,why:'Movimiento no válido.'};
    const links=moves.linksRef;
    const g=this.goodsAt(m.from); g.splice(g.indexOf(m.color),1); if(m.color==='white'&&this.cfg.cottonRemoved){ if(this.players[pd.p]) this.players[pd.p].income++; this.ev('cotton',{p:pd.p}); } else this.bag[m.color]++;
    const gains=[];
    for(const li of m.links){ const ch=links[li]; if(ch.owner>=0 && !this.players[ch.owner].elim){ this.players[ch.owner].income++; gains.push(ch.owner); } }
    if(this.cfg.afterDeliver) this.cfg.afterDeliver(this,pd.p,m,links);
    this.moveQueue.shift();
    this.ev('move',{p:pd.p,from:m.from,to:m.to,color:m.color,links:m.links.map(li=>links[li].paths.map(pi=>0)),gains,path:this.pathHexes(m,links)});
    this.say(pl.name+' entrega un cubo '+m.color+' ('+m.links.length+' enlace(s)).');
    return {ok:true};
  }
  pathHexes(m,links){
    const An=E.analyze(this.B); const hs=[];
    for(const li of m.links) for(const pi of links[li].paths) hs.push(An.P[pi]&&An.P[pi].h);
    return hs;
  }

  // ---------- income, expenses, reduction ----------
  doIncome(){ for(const p of this.players){ if(p.elim) continue; p.cash+=p.income; } this.ev('income',{}); this.say('Cobro de ingresos.'); }
  doExpenses(){
    for(const p of this.players){ if(p.elim) continue;
      let exp=p.shares+p.loco; if(this.cfg.expenses) exp=this.cfg.expenses(this,p,exp);
      if(p.cash>=exp){ p.cash-=exp; }
      else { const owe=exp-p.cash; p.cash=0; p.income-=owe; if(p.income<0){ if(this.cfg.noBankrupt){ p.income=0; } else this.eliminate(p); } }
    }
    this.ev('expenses',{}); this.say('Pago de gastos.');
  }
  eliminate(p){
    p.elim=true; this.say(p.name+' queda eliminado por insolvencia.'); this.ev('elim',{p:p.id});
    const An=E.analyze(this.B);
    for(const ch of An.chains) if(ch.owner===p.id && !ch.complete) for(const pi of ch.paths) An.P[pi].ref.o=-1;
    this.order=this.order.filter(i=>i!==p.id);
  }
  doReduction(){
    for(const p of this.players){ if(p.elim) continue;
      let r=0; const i=p.income;
      if(i>49) r=10; else if(i>=41) r=8; else if(i>=31) r=6; else if(i>=21) r=4; else if(i>=11) r=2;
      if(this.cfg.reduction) r=this.cfg.reduction(this,p,r);
      p.income=Math.max(0,p.income-r);
    }
    this.ev('reduction',{}); this.say('Reducción de ingresos.');
  }

  // ---------- goods growth ----------
  startGrowth(){
    const pr=this.players.find(p=>p.action==='PRODUCTION'&&!p.elim);
    this.prod=null;
    if(pr && !(this.cfg.noProduction)){
      this.prod={p:pr.id,cubes:[]};
      if(this.cfg.productionStart) this.cfg.productionStart(this,this.prod);
      else { for(let i=0;i<2;i++){ const c=this.draw(); if(c) this.prod.cubes.push(c); } this.ev('random',{}); }
    }
  }
  growthStep(){
    if(this.prod && this.prod.cubes.length){
      const empty=this.display.filter(b=>!b.cube);
      if(!empty.length){ this.prod.cubes.forEach(c=>this.bag[c]++); this.prod.cubes=[]; return false; }
      this.pending={type:'production',p:this.prod.p,cube:this.prod.cubes[0],left:this.prod.cubes.length,boxes:empty.map(b=>this.display.indexOf(b))}; return true;
    }
    return false;
  }
  doProduction(pd,a){
    const b=this.display[a.box]; if(!b||b.cube) return {ok:false,why:'Casilla no vacía.'};
    b.cube=this.prod.cubes.shift(); this.ev('prodplace',{p:pd.p,box:a.box,color:b.cube}); this.say(this.players[pd.p].name+' coloca un cubo en el Panel de Mercancías.');
    return {ok:true};
  }
  doGrowth(){
    if(this.cfg.growth){ this.cfg.growth(this); return; }
    if(this.cfg.beforeGrowth) this.cfg.beforeGrowth(this);
    const nd=this.cfg.dice!=null?this.cfg.dice:this.nP;
    const dice=[]; for(let i=0;i<nd;i++) dice.push(1+this.rng.int(6));
    this.ev('dice',{dice}); this.say('Dados de crecimiento: '+dice.join(', ')+'.');
    this.growSections(dice,this.cfg.growSecs||['L','D']);
    if(this.cfg.afterGrowth) this.cfg.afterGrowth(this);
  }
  cityFor(num,sec){
    const light=sec==='L';
    for(const c of this.M.cities.values()){ if(c.multi){ if(c.multiSide===(light?'L':'D') && c.multiNums && c.multiNums.includes(num)) return c.id; continue; } if(c.num===num&&c.light===light) return c.id; }
    if(this.cfg.bothSides){ for(const c of this.M.cities.values()) if(c.num===num) return c.id; }
    return null;
  }
  growSections(dice,secs){
    for(const sec of secs){
      for(let n=1;n<=6;n++){
        const cnt=dice.filter(d=>d===n).length; if(!cnt) continue;
        let city=this.cityFor(n,sec); if(city==null) continue;
        let moved=0;
        for(const b of this.display){ if(moved>=cnt) break; if(b.sec===sec&&b.col===String(n)&&b.cube){ this.goodsAt(city).push(b.cube); this.ev('grow',{from:this.display.indexOf(b),to:city,color:b.cube}); b.cube=null; moved++; } }
      }
      const letters=sec==='L'?['A','B','C','D']:['E','F','G','H'];
      for(const l of letters){ for(const [h,ll] of this.B.newCity) if(ll===l){ for(const b of this.display) if(b.sec===sec&&b.col===l&&b.cube){ this.goodsAt(h).push(b.cube); this.ev('grow',{from:this.display.indexOf(b),to:h,color:b.cube}); b.cube=null; } } }
    }
  }
  endTurn(){
    for(const p of this.players) p.action=null;
    if(this.cfg.endTurn) this.cfg.endTurn(this);
    if(this.turn>=this.maxTurns||this.alive().length===0){ this.finish(); return; }
    this.turn++; this.ev('turn',{turn:this.turn}); this.say('— Turno '+this.turn+' —');
  }
  // ---------- scoring ----------
  scores(){
    const An=E.analyze(this.B); const res=this.players.map(p=>({p:p.id,name:p.name,elim:p.elim,income:p.income,shares:p.shares,track:0,vp:0,cash:p.cash}));
    for(const ch of An.chains) if(ch.complete && ch.owner>=0){ const w=this.cfg.trackVP||1; res[ch.owner].track+=ch.len*w; }
    if(this.B.special && this.B.special.owner>=0) res[this.B.special.owner].track+=(this.cfg.trackVP||1);
    for(const r of res){ r.vp=3*r.income+r.track-3*r.shares; if(this.cfg.extraVP) r.vp+=this.cfg.extraVP(this,r); }
    return res;
  }
  finish(){
    this.over=true; const s=this.scores();
    if(this.cfg.finalScore) { this.result=this.cfg.finalScore(this,s); }
    else {
      const rank=s.filter(r=>!r.elim).sort((a,b)=>b.vp-a.vp||b.cash-a.cash||b.track-a.track||(this.rng()-0.5));
      this.result={scores:s,ranking:rank.map(r=>r.p)};
    }
    this.ev('end',{result:this.result}); this.say('Fin de la partida.');
  }
}
module.exports = Object.assign({}, E, {Game,ACTIONS,ACTION_NAMES,PCOLORS,MAX_SHARES});
