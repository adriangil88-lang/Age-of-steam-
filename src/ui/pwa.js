// ===== PWA: offline + aviso de versión nueva =====
(function(){
if(!('serviceWorker' in navigator)||!/^https?:/.test(location.protocol)) return;
const hadCtl=!!navigator.serviceWorker.controller; let reg=null;
function bar(){ if(document.getElementById('updBar')) return; const b=document.createElement('div'); b.id='updBar'; b.innerHTML='<span>✨ Hay una versión nueva</span>'; const u=document.createElement('button'); u.textContent='Actualizar'; u.onclick=()=>location.reload(); const x=document.createElement('button'); x.textContent='✕'; x.className='x'; x.onclick=()=>b.remove(); b.append(u,x); document.body.appendChild(b); }
navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(hadCtl) bar(); });
navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{ reg=r; const chk=()=>{ try{ r.update(); }catch(e){} }; document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') chk(); }); addEventListener('pageshow',chk); setInterval(chk,30*60*1000); }).catch(()=>{});
function st(t){ let e=document.getElementById('offTag'); if(!e){ e=document.createElement('div'); e.id='offTag'; document.body.appendChild(e); } e.textContent=t; clearTimeout(e._t); e._t=setTimeout(()=>e.remove(),4000); }
navigator.serviceWorker.addEventListener('message',e=>{ if(e.data&&e.data.t==='ready') st('✅ Instalación completa: ya funciona sin conexión'); });
addEventListener('offline',()=>st('📴 Sin conexión · el juego sigue funcionando'));
})();
