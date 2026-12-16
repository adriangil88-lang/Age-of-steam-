// ===== Pulido 2: tren animado, globos de coste, guía contextual, semilla/partida diaria, logros =====
(function(){
const $q=s=>document.querySelector(s);
// ---------- 1) tren animado por la vía ----------
let moveP=null; const _se=showEvent;
showEvent=async function(e,fx){ if(e.t==='move'){ moveP=e.p; return _se(e,true); } return _se(e,fx); };
let smokeTex=null; function smoke(){ if(!smokeTex){ const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'); const r=g.createRadialGradient(32,32,2,32,32,30); r.addColorStop(0,'rgba(255,255,255,.9)'); r.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=r; g.fillRect(0,0,64,64); smokeTex=new THREE.CanvasTexture(c); } return smokeTex; }
slideCube=async function(color,hexes){
  const pts=hexes.map(id=>M.cells.get(id)).filter(Boolean).map(c=>new THREE.Vector3(wx(c.xy[0]),2.6,wz(c.xy[1]))); if(pts.length<2) return;
  const pc=new THREE.Color((G.players[moveP]&&PC[G.players[moveP].color])||'#c33');
  const tr=new THREE.Group(); const body=new THREE.Mesh(new THREE.BoxGeometry(4.6,2.6,2.6),new THREE.MeshLambertMaterial({color:pc})); body.position.y=0; tr.add(body);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.6,2.6),new THREE.MeshLambertMaterial({color:0x222222})); cab.position.set(-1.4,1.9,0); tr.add(cab);
  const ch=new THREE.Mesh(new THREE.CylinderGeometry(.55,.7,1.7,10),new THREE.MeshLambertMaterial({color:0x111111})); ch.position.set(1.4,2,0); tr.add(ch);
  const wg=new THREE.Mesh(new THREE.BoxGeometry(3.4,1.6,2.4),new THREE.MeshLambertMaterial({color:0x6b4a2b})); wg.position.set(-4.6,-.4,0); tr.add(wg);
  const cu=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshLambertMaterial({color:GC[color]||'#fff'})); cu.position.set(-4.6,1.2,0); tr.add(cu);
  tr.renderOrder=8; root.add(tr); const puffs=[]; let lastP=0;
  try{ SFX.whistle(); }catch(e){}
  const seg=pts.length-1;
  await tween(520*seg,k=>{ const f=Math.min(seg-1e-6,k*seg),i=Math.floor(f),t=f-i; const a=pts[i],b=pts[i+1]; tr.position.lerpVectors(a,b,t); tr.rotation.y=-Math.atan2(b.z-a.z,b.x-a.x); tr.position.y=2.6+Math.sin(t*Math.PI*4)*.15;
    const now=performance.now(); if(now-lastP>110){ lastP=now; const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:smoke(),transparent:true,opacity:.8,depthTest:false})); sp.scale.set(2.2,2.2,1); const dx=Math.cos(tr.rotation.y), dz=-Math.sin(tr.rotation.y); sp.position.set(tr.position.x+dx*1.4,5,tr.position.z+dz*1.4); sp.renderOrder=9; sp.userData.t0=now; root.add(sp); puffs.push(sp); }
    for(const sp of puffs){ const u=(now-sp.userData.t0)/900; sp.position.y=5+u*4; sp.material.opacity=Math.max(0,.8*(1-u)); const s=2.2+u*3; sp.scale.set(s,s,1); } });
  root.remove(tr); const fade=performance.now(); for(const sp of puffs) root.remove(sp); draw();
};
// ---------- 2) globos de coste / ingreso ----------
function bubble(h,html,ms){ const old=$q('#bub'); if(old) old.remove(); const c=M.cells.get(h); if(!c) return; const v=new THREE.Vector3(wx(c.xy[0]),3,wz(c.xy[1])); camera.updateMatrixWorld(); v.project(camera); const r=renderer.domElement.getBoundingClientRect(); const x=(v.x*.5+.5)*r.width+r.left, y=(-v.y*.5+.5)*r.height+r.top; const b=el('div','',html); b.id='bub'; b.style.left=Math.max(8,Math.min(innerWidth-8,x))+'px'; b.style.top=Math.max(60,y-14)+'px'; document.body.appendChild(b); setTimeout(()=>{ if(b.parentNode) b.remove(); },ms||4200); }
let mvCache=null;
const _tap=tap;
tap=function(cx,cy){ _tap(cx,cy); try{ const h=pickCell(cx,cy); if(h==null) return; const pd=G.pending; if(!pd||!human.has(pd.p)) return;
  if(buildResolve&&buildCtx){ const opts=buildCtx.gen.cands.filter(c=>c.h===h); if(!opts.length){ bubble(h,'🚫 Aquí no puedes construir ahora'); return; } const min=Math.min(...opts.map(c=>c.cost)), max=Math.max(...opts.map(c=>c.cost)); const cash=buildCtx.pl.cash; bubble(h,'🔨 '+opts.length+' opción(es) de ficha<br>Coste <b>$'+(min===max?min:min+'–'+max)+'</b> · te quedarían <b>$'+(cash-min)+'</b>'); }
  else if(pd.type==='move'){ if(!mvCache||mvCache.pd!==pd) mvCache={pd,mv:G.enumerateMoves(pd.p)}; const mv=mvCache.mv; const ms=mv.filter(m=>m.to===h||m.from===h); if(!ms.length){ bubble(h,'Sin entregas posibles aquí'); return; } const lines=ms.slice(0,4).map(m=>{ const own={}; m.links.forEach(li=>{ const o=mv.linksRef[li].owner; own[o]=(own[o]||0)+1; }); const mine=own[pd.p]||0; const nm=id=>hexName(id); return '<span class="cube" style="background:'+GC[m.color]+'"></span> '+nm(m.from)+' → '+nm(m.to)+'<br>&nbsp;&nbsp;'+m.links.length+' enlaces · reparte +'+m.links.length+' de ingreso (tú +'+mine+')'; }); bubble(h,lines.join('<br>'),6000); } }catch(e){} };
// ---------- 3) guía contextual (tutorial guiado de verdad) ----------
let GUIDE=false; const seen=new Set();
const TIPS={
 issue:['Emitir acciones','Cada acción te da $5 ya, pero te cuesta $1 por turno y −3 PV al final. En tu primer turno suele convenir <b>emitir 1–2</b> para tener dinero con el que construir. Elige un botón.'],
 firstpay:['Orden de turno','Pagar para ir primero te deja elegir antes las acciones. Si dudas, no pagues.'],
 bid:['Puja por el orden','Quien más puja elige primero. Empieza por el mínimo; puedes retirarte o usar la ficha de pasar.'],
 action:['Elegir acción','Cada acción solo la elige un jugador. <b>Ingeniero</b> = 4 fichas de vía; <b>Locomotora</b> = más alcance; <b>Urbanización</b> = ciudad nueva; <b>Producción</b> = cubo extra; <b>Primer movimiento</b> mueve antes.'],
 build:['Construir vía','Los hexágonos <b style="color:#7dff9a">verdes</b> son legales. Toca uno: verás un globo con el coste y las fichas posibles. Tu primera ficha debe ser simple y partir de una ciudad. Al acabar pulsa «Terminar construcción».'],
 move:['Mover mercancías','Toca un hexágono azul: el globo muestra las entregas posibles y cuánto ingreso reparten. Cada enlace da +1 de ingreso a su dueño. Elige en la lista; la locomotora limita los enlaces.'],
 urban:['Urbanización','Puedes convertir un pueblo en ciudad nueva, o pasar.'],
 production:['Producción','Coloca el cubo en una casilla vacía del panel de mercancías.'],
 choice:['Decisión','Elige una opción; lo que decidas aquí lo decides tú, no el motor.']
};
function tip(type){ if(!GUIDE||seen.has(type)||!TIPS[type]) return; seen.add(type); const old=$q('#gtip'); if(old) old.remove(); const [t,b]=TIPS[type]; const d=el('div','','<b>🎓 '+t+'</b><p>'+b+'</p>'); d.id='gtip'; const ok=el('button','primary','Entendido'); ok.onclick=()=>d.remove(); const off=el('button','','Salir de la guía'); off.onclick=()=>{ GUIDE=false; d.remove(); }; const r=el('div','cnav'); r.append(off,ok); d.appendChild(r); document.body.appendChild(d); }
const _hud=hud; hud=function(){ _hud(); try{ const pd=G.pending; if(pd&&human.has(pd.p)&&pd.type!=='notice'){ if(pd.type==='build'||pd.type==='move'||pd.type==='issue'||pd.type==='action'||pd.type==='bid'||pd.type==='urban'||pd.type==='production'||pd.type==='firstpay'||pd.type==='choice') tip(pd.type); } }catch(e){} };
// ---------- 4) semilla y partida del día ----------
function dailySeed(){ const d=new Date(); return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate(); }
function strSeed(s){ let h=2166136261; for(const ch of String(s)){ h^=ch.charCodeAt(0); h=Math.imul(h,16777619); } return (h>>>0)||1; }
function seedFrom(v){ v=String(v||'').trim(); if(!v) return undefined; return /^\d+$/.test(v)?(+v||1):strSeed(v); }
let curSeedLabel='';
addEventListener('DOMContentLoaded',()=>{ try{ const box=$q('#setup .box.cozy'); const go=$q('#go'); if(!box||!go) return;
  const lab=el('label','','Semilla (opcional: misma semilla = mismo tablero y dados)'); const inp=document.createElement('input'); inp.id='seed'; inp.placeholder='p. ej. 1234 o una palabra'; inp.style.cssText='width:100%;padding:10px;font-size:16px;border-radius:12px;border:1px solid rgba(240,179,71,.25);background:#2a1d31;color:#fff2de;box-sizing:border-box';
  go.parentNode.insertBefore(lab,go); go.parentNode.insertBefore(inp,go);
  const row=el('div','','<button id="daily" class="sec">📅 Partida del día (semilla de hoy)</button><button id="guided" class="sec">🎓 Tutorial guiado (Rust Belt, 1 vs IA)</button>'); go.parentNode.insertBefore(row,go.nextSibling);
  go.addEventListener('click',()=>{ AOS_SEED=seedFrom(inp.value); curSeedLabel=inp.value?String(inp.value):''; },true);
  $q('#daily').onclick=()=>{ window.AOS_SEED=dailySeed(); curSeedLabel='del día '+dailySeed(); window.AOS_DAILY=true; start(+$q('#np').value,+$q('#nh').value,$q('#lv').value); };
  $q('#guided').onclick=()=>{ $q('#mp').value='rustbelt'; window.AOS_SEED=777; curSeedLabel=''; GUIDE=true; seen.clear(); start(2,1,'easy'); };
}catch(e){ console.log(e); } });
Object.defineProperty(window,'AOS_SEED',{get(){ return window.__seed; },set(v){ window.__seed=v; },configurable:true});
// la semilla visible en la barra superior
const _hud2=hud; hud=function(){ _hud2(); try{ if(window.__seed){ const t=$q('#top'); t.innerHTML+=' · 🎲 '+window.__seed; } }catch(e){} };
// ---------- 5) logros ----------
const AL={ first:['🚂','Primera entrega','Entrega tu primera mercancía.'], eng:['🏗','Ingeniero','Coloca 4 fichas de vía en un turno.'], loco6:['⚙','Locomotora a tope','Llega a locomotora 6.'], inc30:['💰','Magnate','Alcanza 30 de ingreso.'], trans:['🌎','Transcontinental','Participa en el Transcontinental del mapa Oeste.'], win:['🏆','Campeón','Gana una partida.'], noshares:['🧘','Sin deudas','Gana sin haber emitido acciones.'], hard:['🧠','Domador de IA','Gana contra la IA difícil.'], daily:['📅','Constante','Termina una partida del día.'], surv:['🛡','Superviviente','Termina una partida sin ser eliminado.'] };
let ACH={}; try{ ACH=JSON.parse(localStorage.getItem('aos_ach')||'{}'); }catch(e){}
function unlock(k){ if(ACH[k]) return; ACH[k]=Date.now(); try{ localStorage.setItem('aos_ach',JSON.stringify(ACH)); }catch(e){} const a=AL[k]; const t=el('div','','<span style="font-size:26px">'+a[0]+'</span><div><b>Logro: '+a[1]+'</b><br><small>'+a[2]+'</small></div>'); t.className='toast'; document.body.appendChild(t); try{ SFX.win(); }catch(e){} setTimeout(()=>t.remove(),4200); }
let engCount=0;
const _ll=logLine; logLine=function(s){ _ll(s); try{ s=String(s); if(/^— Turno/.test(s)) engCount=0; for(const p of human){ const nm=G.players[p].name; if(s.startsWith(nm+' ')){ if(/ coloca /.test(s)&&!/Nueva Ciudad|cubo en el Panel/.test(s)&&++engCount>=4) unlock('eng'); if(/entrega un cubo/.test(s)) unlock('first'); if(/mejora su locomotora a 6/.test(s)) unlock('loco6'); } } if(/Transcontinental:/.test(s)) for(const p of human) if(s.includes(G.players[p].name)) unlock('trans'); }catch(e){} };
const _hud3=hud; hud=function(){ _hud3(); try{ for(const p of human) if(G.players[p].income>=30) unlock('inc30'); }catch(e){} };
const _eg=endGame; endGame=function(){ _eg(); try{ const sc=G.scores().slice().sort((a,b)=>b.vp-a.vp); const top=sc[0]; const hp=[...human][0]; const me=G.players[hp]; if(me&&!me.elim) unlock('surv'); if(top&&top.name===me.name){ unlock('win'); if(me.shares===0) unlock('noshares'); if(level==='hard') unlock('hard'); } if(window.__seed&&/del día/.test(curSeedLabel)) unlock('daily'); }catch(e){} };
const _it=initTools; initTools=function(){ _it(); const b=el('button','','🏆'); b.id='tach'; b.title='Logros'; b.onclick=()=>{ const n=Object.keys(AL).length, got=Object.keys(ACH).length; const rows=Object.entries(AL).map(([k,a])=>'<div class="ach'+(ACH[k]?' on':'')+'"><span>'+a[0]+'</span><div><b>'+a[1]+'</b><br><small>'+a[2]+'</small></div></div>').join(''); popup('🏆 Logros ('+got+'/'+n+')',rows,[['Cerrar',w=>w.remove(),'primary']],{close:true}); }; $q('#tools').appendChild(b); };
})();
