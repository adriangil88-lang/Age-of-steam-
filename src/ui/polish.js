// ===== Pulido de producto: sonido, animación, avisos, pistas, tutorial, estadísticas, accesibilidad =====
(function(){
const PS = (()=>{ try{ return Object.assign({sound:true,vol:.6,symbols:false,ts:1,contrast:false,saver:false,tutDone:false},JSON.parse(localStorage.getItem('aos_polish')||'{}')); }catch(e){ return {sound:true,vol:.6,symbols:false,ts:1,contrast:false,saver:false,tutDone:false}; } })();
const savePS=()=>{ try{ localStorage.setItem('aos_polish',JSON.stringify(PS)); }catch(e){} };
// ---------- sonido (sintetizado, sin archivos) ----------
let AC=null, master=null;
function ac(){ if(!PS.sound) return null; try{ if(!AC){ AC=new (window.AudioContext||window.webkitAudioContext)(); master=AC.createGain(); master.connect(AC.destination); } master.gain.value=PS.vol; if(AC.state==='suspended') AC.resume(); }catch(e){ return null; } return AC; }
function tone(f,d,type,v,f2,t0){ const c=ac(); if(!c) return; const t=c.currentTime+(t0||0); const o=c.createOscillator(), g=c.createGain(); o.type=type||'sine'; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+d); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v||.3,t+.012); g.gain.exponentialRampToValueAtTime(0.0001,t+d); o.connect(g); g.connect(master); o.start(t); o.stop(t+d+.02); }
function noise(d,v,t0,hp){ const c=ac(); if(!c) return; const t=c.currentTime+(t0||0); const n=Math.floor(c.sampleRate*d), b=c.createBuffer(1,n,c.sampleRate), a=b.getChannelData(0); for(let i=0;i<n;i++) a[i]=(Math.random()*2-1)*(1-i/n); const s=c.createBufferSource(); s.buffer=b; const g=c.createGain(); g.gain.value=v||.2; const f=c.createBiquadFilter(); f.type='highpass'; f.frequency.value=hp||800; s.connect(f); f.connect(g); g.connect(master); s.start(t); }
const SFX={
  click:()=>tone(1500,.04,'square',.05),
  place:()=>{ tone(150,.14,'sine',.5,60); noise(.05,.25,0,1500); },
  coin:()=>{ tone(988,.09,'triangle',.25); tone(1319,.16,'triangle',.25,null,.07); },
  whistle:()=>{ tone(620,.28,'sine',.22,880); tone(880,.35,'sine',.2,700,.25); },
  chug:()=>{ for(let i=0;i<5;i++) noise(.07,.12,i*.11,300); tone(110,.5,'sawtooth',.06,90); },
  dice:()=>{ for(let i=0;i<7;i++) noise(.03,.2,i*.06+Math.random()*.02,1200); },
  bell:()=>{ tone(660,.5,'sine',.18); tone(990,.6,'sine',.1,null,.02); },
  error:()=>tone(130,.25,'square',.12,90),
  win:()=>{ [523,659,784,1047].forEach((f,i)=>tone(f,.35,'triangle',.25,null,i*.14)); },
  turn:()=>{ tone(784,.12,'sine',.2); tone(1047,.2,'sine',.2,null,.1); }
};
window.SFX=SFX;
document.addEventListener('pointerdown',e=>{ ac(); if(e.target.closest&&e.target.closest('button')) SFX.click(); },true);
// ---------- hook: líneas del registro → sonidos ----------
const _logLine=logLine;
logLine=function(s){ _logLine(s); try{ s=String(s);
  if(/ coloca /.test(s)&&!/Nueva Ciudad/.test(s)&&!/cubo en el Panel/.test(s)) SFX.place();
  else if(/entrega un cubo/.test(s)){ SFX.chug(); setTimeout(SFX.coin,550); }
  else if(/locomotora/.test(s)) SFX.whistle();
  else if(/Dados de crecimiento/.test(s)) SFX.dice();
  else if(/Cobro de ingresos|emite|recibe \$/.test(s)) SFX.coin();
  else if(/elimina|insolvencia/.test(s)) SFX.error();
  else if(/Fin de la partida/.test(s)) SFX.win();
  else if(/^— Turno/.test(s)) SFX.bell(); }catch(e){} };
// ---------- animación de colocación de fichas ----------
const _rt=refreshTiles;
refreshTiles=function(){ const before=new Set(tileMeshes.keys()); _rt(); try{ if(typeof replaying!=='undefined'&&replaying) return; const nw=[...tileMeshes.entries()].filter(([k])=>!before.has(k)); if(nw.length&&nw.length<=4&&before.size>0) for(const [k,m] of nw){ const y0=m.position.y; let t0=null; m.position.y=y0+7; m.scale.set(.7,.7,.7); const step=ts=>{ if(t0==null) t0=ts; const u=Math.min(1,(ts-t0)/420); const e=1-Math.pow(1-u,3); const bounce=u<1?Math.sin(u*Math.PI*2.2)*(1-u)*1.4:0; m.position.y=y0+(1-e)*7+bounce*.8; const s=.7+.3*e; m.scale.set(s,s,s); draw(); if(u<1) requestAnimationFrame(step); else { m.position.y=y0; m.scale.set(1,1,1); draw(); } }; requestAnimationFrame(step); } }catch(e){} };
// ---------- símbolos para daltonismo ----------
const SYM={red:'▲',blue:'●',purple:'◆',yellow:'■',black:'★',white:'○',gray:'✚'};
const _rc=refreshCubes;
refreshCubes=function(){ _rc(); if(!PS.symbols) return; try{ const ch=[...cubeGroup.children]; for(const b of ch){ const col=Object.keys(cubeMats).find(k=>cubeMats[k]===b.material); if(!col) continue; const s=label(SYM[col]||'?',col==='yellow'||col==='white'?'#000':'#fff',46); s.scale.set(3.4,1.2,1); s.position.copy(b.position); s.position.y+=2.4; cubeGroup.add(s); } }catch(e){} };
// ---------- aviso de turno + flotantes de dinero ----------
let prevStat=null, prevTurn=-1; const STATS=[];
const _hud=hud;
hud=function(){ _hud(); try{
  const pd=G.pending; const mine=pd&&human.has(pd.p)&&pd.type!=='notice';
  let bn=$('#turnbanner'); if(!bn){ bn=el('div'); bn.id='turnbanner'; $('#game').appendChild(bn); }
  if(mine){ bn.className='mine'; bn.innerHTML='👉 <b>'+G.players[pd.p].name+'</b>: '+phaseName(G.phase); } else if(pd&&pd.p>=0){ bn.className='ai'; bn.innerHTML='⏳ Juega '+G.players[pd.p].name+' · '+phaseName(G.phase); } else bn.className='';
  if(mine&&(!prevStat||prevStat.last!==pd.p+'|'+G.phase+'|'+G.turn)){ SFX.turn(); }
  const cards=[...document.querySelectorAll('#players .pl')];
  const cur=G.players.map(p=>({c:p.cash,i:p.income}));
  if(prevStat&&prevStat.cur.length===cur.length){ cur.forEach((v,i)=>{ const dc=v.c-prevStat.cur[i].c, di=v.i-prevStat.cur[i].i; if((dc||di)&&cards[i]){ const f=el('div','flyup',(dc?(dc>0?'+$':'−$')+Math.abs(dc):'')+(dc&&di?' · ':'')+(di?(di>0?'+':'−')+Math.abs(di)+' ing':'')); f.style.color=(dc<0||di<0)&&!(dc>0||di>0)?'#ff7b7b':'#7dff9a'; cards[i].appendChild(f); setTimeout(()=>f.remove(),1700); } }); }
  prevStat={cur,last:pd?pd.p+'|'+G.phase+'|'+G.turn:''};
  if(G.turn!==prevTurn){ prevTurn=G.turn; STATS.push({turn:G.turn,inc:G.players.map(p=>p.income),cash:G.players.map(p=>p.cash),vp:G.scores?G.scores().map(s=>s.vp):[]}); }
}catch(e){} };
// ---------- pistas de la IA ----------
function hint(){ try{ const pd=G.pending; if(!pd||!human.has(pd.p)||pd.type==='notice'){ popup('Pista','Ahora no es tu turno de decidir.',[['OK',w=>w.remove(),'primary']]); return; }
  const rs=G.rng.get?G.rng.get():null; const pol=new AI.AIPlayer(curPol,{temp:.12}); let a; try{ a=pol.decide(G); } finally{ if(rs!=null&&G.rng.set) G.rng.set(rs); }
  let txt=''; try{ txt=describeAct(pd,a); }catch(e){} if(!txt) txt=a&&a.done?'Terminar la construcción.':JSON.stringify(a);
  const hs=[]; if(a&&a.h!=null) hs.push(a.h); if(a&&a.from!=null) hs.push(a.from); if(a&&a.to!=null) hs.push(a.to); if(hs.length){ highlight(hs,0x4dd0ff); const c=M.cells.get(hs[0]); if(c) camTo(wx(c.xy[0]),wz(c.xy[1]),null,600); }
  popup('💡 Pista de la IA','La IA (nivel difícil) jugaría:<br><b>'+txt+'</b><br><small>Es solo una sugerencia; tú decides.</small>',[['Entendido',w=>{ w.remove(); },'primary']]); }catch(e){ popup('Pista','No he podido calcular una pista aquí.',[['OK',w=>w.remove(),'primary']]); } }
// ---------- tutorial guiado ----------
function coach(steps){ let i=0; const ov=el('div','coach'); document.body.appendChild(ov); const show=()=>{ const s=steps[i]; ov.innerHTML=''; const t=s.sel&&document.querySelector(s.sel); const sp=el('div','spot'); ov.appendChild(sp); if(t&&t.offsetParent!==null){ const r=t.getBoundingClientRect(); Object.assign(sp.style,{left:r.left-6+'px',top:r.top-6+'px',width:r.width+12+'px',height:r.height+12+'px'}); } else Object.assign(sp.style,{left:'50%',top:'50%',width:'0',height:'0'});
    const card=el('div','ccard','<b>'+s.t+'</b><p>'+s.b+'</p><div class="cnav"><span>'+(i+1)+'/'+steps.length+'</span></div>'); const nx=el('button','primary',i<steps.length-1?'Siguiente':'¡A jugar!'); nx.onclick=()=>{ if(++i>=steps.length){ ov.remove(); PS.tutDone=true; savePS(); } else show(); }; const sk=el('button','', 'Saltar'); sk.onclick=()=>{ ov.remove(); PS.tutDone=true; savePS(); }; card.querySelector('.cnav').append(sk,nx); ov.appendChild(card); const r=t?t.getBoundingClientRect():null; card.style.top=r&&r.top<innerHeight/2?Math.min(innerHeight-200,r.bottom+16)+'px':'auto'; card.style.bottom=r&&r.top<innerHeight/2?'auto':'16px'; }; show(); }
function tutorial(){ coach([
 {t:'Bienvenido a Age of Steam',b:'Construyes ferrocarriles, mueves mercancías por ellas y cobras ingresos. Gana quien tenga más puntos al final: 3 por ingreso, 1 por enlace completado, −3 por acción emitida.'},
 {sel:'#top',t:'Barra de estado',b:'Arriba ves el mapa, el turno, la fase y el orden de juego. El cartel inferior te dice cuándo te toca decidir.'},
 {sel:'#players',t:'Jugadores',b:'Dinero, ingreso, acciones emitidas y locomotora de cada uno. Verás aparecer +$ y −$ al cobrar y pagar.'},
 {sel:'#disp',t:'Panel de mercancías',b:'Los cubos de aquí crecen en las ciudades según los dados al final de cada turno.'},
 {sel:'#tools',t:'Herramientas',b:'↶ Deshacer · ⏪ Repetir el turno rival · 💡 Pista de la IA · 📖 Reglas · ⚙ Ajustes (sonido, daltonismo, texto grande).'},
 {sel:'#actbar',t:'Tu turno',b:'Al construir, los hexágonos verdes son legales. Toca uno, elige ficha y giro, y confirma. Doble toque en el mapa muestra los detalles de la casilla.'} ]); }
window.AOS_TUT=tutorial;
// ---------- herramientas y ajustes ----------
const _it=initTools;
initTools=function(){ _it(); const t=$('#tools'); const mk=(id,txt,fn,title)=>{ const b=el('button','',txt); b.id=id; b.title=title; b.onclick=fn; t.appendChild(b); };
  mk('thint','💡 Pista',hint,'La IA sugiere una jugada');
  mk('tmute',PS.sound?'🔊':'🔇',()=>{ PS.sound=!PS.sound; savePS(); $('#tmute').textContent=PS.sound?'🔊':'🔇'; if(PS.sound) SFX.coin(); },'Sonido'); };
const _os=openSettings;
openSettings=function(){ _os(); try{ const ws=document.querySelectorAll('#popups .popup'); const w=ws[ws.length-1]; const b=w.querySelector('.pbody');
  const row=(h)=>{ const d=el('div','prow',h); b.appendChild(d); return d; };
  let d=row('<label>Volumen <input type="range" min="0" max="1" step=".05" id="pvol"></label>'); const v=d.querySelector('input'); v.value=PS.vol; v.oninput=()=>{ PS.vol=+v.value; savePS(); if(master) master.gain.value=PS.vol; }; v.onchange=()=>SFX.coin();
  d=row('<label><input type="checkbox" id="psym"> Símbolos en los cubos (daltonismo)</label>'); let c=d.querySelector('input'); c.checked=PS.symbols; c.onchange=()=>{ PS.symbols=c.checked; savePS(); refreshCubes(); draw(); };
  d=row('<label><input type="checkbox" id="pcon"> Alto contraste</label>'); c=d.querySelector('input'); c.checked=PS.contrast; c.onchange=()=>{ PS.contrast=c.checked; savePS(); applyPS(); };
  d=row('<label>Tamaño del texto <input type="range" min="1" max="1.5" step=".1" id="pts"></label>'); const s=d.querySelector('input'); s.value=PS.ts; s.oninput=()=>{ PS.ts=+s.value; savePS(); applyPS(); };
  d=row('<label><input type="checkbox" id="psav"> Ahorro de batería (menos resolución)</label>'); c=d.querySelector('input'); c.checked=PS.saver; c.onchange=()=>{ PS.saver=c.checked; savePS(); applyPS(); };
  const tb=el('button','','🎓 Ver el tutorial'); tb.onclick=()=>{ w.remove(); tutorial(); }; b.appendChild(tb); }catch(e){} };
function applyPS(){ document.documentElement.style.setProperty('--ts',PS.ts); document.body.classList.toggle('hc',PS.contrast); try{ renderer.setPixelRatio(PS.saver?1:Math.min(devicePixelRatio,2)); resize(); }catch(e){} }
// ---------- resumen final con gráfica ----------
const _eg=endGame;
endGame=function(){ _eg(); try{ SFX.win(); const cv=document.createElement('canvas'); cv.width=520; cv.height=260; cv.style.cssText='width:100%;max-width:520px;background:#1b1420;border-radius:10px'; const g=cv.getContext('2d'); const n=G.players.length; const T=STATS.length; if(T>1){ const mx=Math.max(1,...STATS.flatMap(s=>s.inc)); const X=i=>40+i*(470/(T-1)), Y=v=>230-v/mx*200; g.strokeStyle='#4a3a55'; g.fillStyle='#bba'; g.font='11px sans-serif'; for(let k=0;k<=4;k++){ const v=Math.round(mx*k/4); g.beginPath(); g.moveTo(40,Y(v)); g.lineTo(510,Y(v)); g.stroke(); g.fillText(v,8,Y(v)+4); } STATS.forEach((s,i)=>g.fillText(s.turn,X(i)-4,248));
    for(let p=0;p<n;p++){ g.strokeStyle=PC[G.players[p].color]; g.lineWidth=3; g.beginPath(); STATS.forEach((s,i)=>{ const x=X(i),y=Y(s.inc[p]); i?g.lineTo(x,y):g.moveTo(x,y); }); g.stroke(); } }
  const leg=G.players.map(p=>'<span style="color:'+PC[p.color]+'">● '+p.name+'</span>').join(' · ');
  const wrap=el('div','',''); wrap.appendChild(cv); wrap.appendChild(el('div','',leg+'<br><small>Ingreso por turno.</small>'));
  popup('📈 Resumen de la partida',wrap,[['Cerrar',w=>w.remove(),'primary']],{close:true}); }catch(e){} };
// ---------- arranque ----------
addEventListener('load',()=>{ applyPS(); });
const _st=start;
start=function(){ const r=_st.apply(this,arguments); setTimeout(()=>{ try{ applyPS(); if(!PS.tutDone&&!(typeof online!=='undefined'&&online)) tutorial(); }catch(e){} },900); return r; };
})();
