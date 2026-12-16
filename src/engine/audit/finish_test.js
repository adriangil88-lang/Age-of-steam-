// Escenario (oráculo 2): al terminar la construcción toda la vía del jugador debe estar conectada a una ciudad; si no, «terminar» se rechaza.
const E=require('../engine3.js'),R=require('../rules.js'),fs=require('fs'),AI=require('../ai.js');
const pol=AI.Policy.fromJSON(JSON.parse(fs.readFileSync(__dirname+'/../ck_b.json')),0.8);
const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../rustbelt.json'))),'rustbelt');
let ok=0,bad=0,n=0;
for(let seed=1;seed<=6;seed++){ const G=new E.Game(M,3,{seed}); const ais=[0,1,2].map(()=>new AI.AIPlayer(pol,{temp:0.8})); let st=0;
  while(G.pending&&G.pending.type!=='build'&&st++<500){ const pd=G.pending; const r=G.act(ais[pd.p>=0?pd.p:0].decide(G)); if(!r.ok){ G.act({n:0,drop:true,action:pd.avail&&pd.avail[0],skip:true,pass:true}); } }
  if(!G.pending||G.pending.type!=='build') continue; const p=G.pending.p;
  // 1ª ficha junto a una ciudad, 2ª ficha aislada lejos de toda vía
  const city=[...M.cities.keys()][0]; let placed=false;
  for(const e of [0,1,2,3,4,5]){ const h=M.nb.get(city)[e]; if(h==null||h===-1||M.cities.has(h)||M.towns.has(h)) continue; const back=(e+3)%6; for(const tk of ['S','G','A']) for(let r=0;r<6&&!placed;r++){ if(!E.tilePaths(tk,r).some(pa=>pa[0]===back||pa[1]===back)) continue; const x=G.act({h,tile:tk,rot:r}); if(x.ok) placed=true; } if(placed) break; }
  if(!placed) continue;
  let iso=false; for(const [h,c] of M.cells){ if(iso) break; if(c.t!=='plain'||G.B.hex.has(h)) continue; const nb=M.nb.get(h); if(nb.some(x=>x!==-1&&(G.B.hex.has(x)||M.cities.has(x)||M.towns.has(x)))) continue; if(nb.some(x=>x===-1)) continue; for(const tk of ['S']) for(let r=0;r<6&&!iso;r++){ const x=G.act({h,tile:tk,rot:r}); if(x.ok) iso=true; } }
  if(!iso) continue; n++;
  const r=G.act({done:true}); if(r.ok) bad++; else ok++; }
console.log('escenarios',n,'rechazados',ok,'aceptados(mal)',bad); process.exit(bad||!n?1:0);
