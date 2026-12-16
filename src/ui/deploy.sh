#!/bin/sh
# Uso: sh deploy.sh  → genera la carpeta de Pages en /home/claude/age-of-steam-
set -e
R=/home/claude/age-of-steam-
cd /home/claude/aos_ui && python3 build.py 2600 >/dev/null
V=$(date +%Y%m%d%H%M%S)
cp aos.html $R/index.html; cp icon-192.png icon-512.png $R/
cat > $R/manifest.json <<'M'
{"name":"Age of Steam Deluxe","short_name":"Age of Steam","start_url":"./","scope":"./","display":"standalone","orientation":"any","background_color":"#2c1f33","theme_color":"#2c1f33","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}
M
cat > $R/sw.js <<S
const V='aos-v$V';
const FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{ self.skipWaiting(); e.waitUntil(caches.open(V).then(c=>c.addAll(FILES))); });
self.addEventListener('activate',e=>{ e.waitUntil((async()=>{ const ks=await caches.keys(); const first=!ks.some(k=>k!==V); await Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k))); await self.clients.claim(); if(first){ for(const c of await self.clients.matchAll({includeUncontrolled:true})) c.postMessage({t:'ready'}); } })()); });
self.addEventListener('fetch',e=>{ const r=e.request; if(r.method!=='GET') return; e.respondWith((async()=>{ const c=await caches.open(V); const hit=await c.match(r,{ignoreSearch:true}); if(hit) return hit; try{ const n=await fetch(r); if(n.ok&&new URL(r.url).origin===location.origin) c.put(r,n.clone()); return n; }catch(err){ if(r.mode==='navigate') return (await c.match('./index.html'))||Response.error(); return Response.error(); } })()); });
S
# fuentes
mkdir -p $R/src/ui $R/src/engine
cp app.js polish.js polish2.js pwa.js cover.js style.css build.py deploy.sh $R/src/ui/
cp ../aos_work/*.js ../aos_work/*.json $R/src/engine/ 2>/dev/null || true
rm -rf $R/src/engine/audit; cp -r ../aos_work/audit $R/src/engine/audit
cat > $R/README.md <<'D'
# Age of Steam Deluxe digital
Juego 3D sin conexión (PWA). Se sirve con GitHub Pages desde `index.html`; `sw.js` cambia de versión en cada subida y la app avisa «Hay una versión nueva».
Fuentes en `src/`. Reglas auditadas en `src/engine/audit/` (RULESAUDIT.md, SENTENCIAS.md, SENTENCIAS_MAPAS.md).
D
echo "version aos-v$V"
