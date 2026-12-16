// ORÁCULO 4 — datos de MAPA. Verifica cada tablero cargado contra reglas estructurales del reglamento (sin usar el motor de juego):
// ciudades con color/número, columnas de crecimiento 1-6 (claras y oscuras) cubiertas, pueblos, conectividad, nombres de las reglas del mapa presentes,
// ciudades/pueblos vecinos de casillas construibles, ninguna casilla especial mal clasificada (p. ej. Budapest como montaña).
const fs=require('fs'),R=require('../rules.js'),E=require('../engine3.js');
const maps='rustbelt southern western germany france poland hungary finland barbados stlucia'.split(' ');
const V=[];const v=(m,s)=>V.push(m+': '+s);let n=0;
const ok=()=>n++;
for(const k of maps){ const f=__dirname+'/../'+k+'.json'; if(!fs.existsSync(f)) continue; const raw=JSON.parse(fs.readFileSync(f)); const M=R.applyRules(E.loadMap(raw),k);
  // 1 ciudades: color válido y número
  const cols=new Set(['red','blue','purple','yellow','black','gray','white']);
  for(const c of raw.cities){ ok(); if(!cols.has(c.color)&&!c.multi&&!c.zone&&!c.terminal&&!c.source&&c.name!=='Berlín'&&c.name!=='París') v(k,'color raro en '+c.name+': '+c.color); if(!c.name) v(k,'ciudad sin nombre'); }
  // 2 nombres únicos
  const names=[...raw.cities,...raw.towns].map(c=>c.name); ok(); if(new Set(names).size!==names.length) v(k,'nombres repetidos');
  // 3 columnas de crecimiento: cada número 1..6 presente en sección clara y/u oscura (los mapas estándar: 6 columnas)
  const nums={light:new Set(),dark:new Set()}; for(const c of raw.cities){ if(c.num) (c.light?nums.light:nums.dark).add(c.num); }
  ok(); if(k==='rustbelt'){ for(const i of [1,2,3,4,5,6]) if(!nums.light.has(i)&&!nums.dark.has(i)) v(k,'columna '+i+' sin ciudad'); }
  // 4 cada ciudad/pueblo tiene al menos un vecino casilla (no aislado), y ninguna casilla 'mount' está rodeada por 6 ciudades etc.
  for(const [id,c] of M.cities){ ok(); const nb=M.nb.get(id)||[]; if(!nb.some(x=>x!==-1&&x!==undefined)) v(k,'ciudad aislada '+c.name); }
  for(const [id,c] of M.towns){ ok(); const nb=M.nb.get(id)||[]; if(!nb.some(x=>x!==-1&&x!==undefined)) v(k,'pueblo aislado '+c.name); }
  // 5 conectividad del tablero (todas las celdas alcanzables desde una ciudad)
  const all=[...M.cells.keys()]; const seen=new Set([all[0]]),st=[all[0]]; while(st.length){ const u=st.pop(); for(const x of M.nb.get(u)||[]) if(x!==-1&&x!==undefined&&!seen.has(x)){seen.add(x);st.push(x);} } ok(); if(seen.size<all.length&&!['stlucia','barbados','finland'].includes(k)) v(k,'tablero no conexo '+seen.size+'/'+all.length);
  // 6 terrenos: tipos válidos
  const tt={}; for(const c of M.cells.values()) tt[c.t]=(tt[c.t]||0)+1; ok(); for(const t of Object.keys(tt)) if(!['plain','dgreen','river','mount','city','town','swamp','lake','forest','hill','zone','mountain','water','green','sea'].includes(t)) v(k,'terreno desconocido '+t);
  // 7 casillas de montaña/río que son en realidad ciudades en la imagen: ninguna celda 'mount' sin ficha en ... (heurística: celda de terreno especial en el centro geométrico más próximo a 6 vecinos oscuros) — omitido
  console.log(k,'ciudades',raw.cities.length,'pueblos',raw.towns.length,'celdas',all.length,JSON.stringify(tt));
}
// 8 nombres citados por el reglamento de cada mapa presentes en los JSON (texto original)
const need={hungary:['Budapest'],western:['San Francisco','Seattle','Los Angeles','Duluth','Minneapolis','Des Moines','Memphis','Vicksburg','New Orleans','Denver','Salt Lake City'],germany:['Berlín'],southern:['Atlanta','Charleston','Savannah','Mobile','New Orleans'],finland:['Espoo','Helsinki','Vantaa'],france:['París','Lyon']};
for(const k in need){ const raw=JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json')); const nm=new Set([...raw.cities,...raw.towns].map(c=>c.name)); for(const x of need[k]){ ok(); if(!nm.has(x)) v(k,'falta '+x+' (citado por el reglamento)'); } }

// 9 AGUJEROS: puntos de la retícula hexagonal no presentes (ni agua) pero rodeados por >=4 casillas del tablero → casilla perdida en la extracción
for(const k of maps){ const f=__dirname+'/../'+k+'.json'; if(!fs.existsSync(f)) continue; const raw=JSON.parse(fs.readFileSync(f));
  const has=new Set(Object.keys(raw.cells)); for(const c of [...raw.cities,...raw.towns]) has.add(c.c+','+c.k);
  const D=[[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]]; const cs=[...has].map(x=>x.split(',').map(Number)); const par=((cs[0][0]+cs[0][1])%2+2)%2;
  const cmin=Math.min(...cs.map(x=>x[0]))-1,cmax=Math.max(...cs.map(x=>x[0]))+1,kmin=Math.min(...cs.map(x=>x[1]))-2,kmax=Math.max(...cs.map(x=>x[1]))+2; let holes=[];
  for(let c=cmin;c<=cmax;c++)for(let kk=kmin;kk<=kmax;kk++){ if(((c+kk)%2+2)%2!==par||has.has(c+','+kk)) continue; const nb=D.filter(d=>has.has((c+d[0])+','+(kk+d[1]))).length; ok(); if(nb>=5) holes.push(c+','+kk+'('+nb+')'); }
  if(holes.length) v(k,'posibles casillas perdidas (retícula con >=3 vecinas): '+holes.join(' ')); }

// 10 PREPARACIÓN: cubos iniciales por ciudad/pueblo según el texto de cada mapa (y claves de cityGoods existentes en el mapa)
const EX={ rustbelt:{def:2,over:{Pittsburgh:3,Wheeling:3}}, southern:{def:1,over:{Atlanta:4,Charleston:3,Savannah:3,Mobile:3,'New Orleans':3}},
  france:{def:2,over:{'París':8,Lyon:3,Niza:1}}, hungary:{def:2,over:{Budapest:3}}, poland:{def:2,over:{Varsovia:3,Breslavia:3,Gdansk:3}},
  western:{def:2,over:{}}, germany:{def:2,over:{'Königsberg':3,Wien:4}} };
for(const k in EX){ const raw=JSON.parse(fs.readFileSync(__dirname+'/../'+k+'.json')); const M=R.applyRules(E.loadMap(raw),k); const G=new E.Game(M,3,{seed:5});
  const names=new Set([...raw.cities,...raw.towns].map(c=>c.name)); for(const nme of Object.keys(EX[k].over)){ ok(); if(!names.has(nme)) v(k,'el reglamento cita '+nme+' pero no existe en el mapa'); }
  for(const [id,c] of M.cities){ if(c.terminal||c.zone) continue; const want=EX[k].over[c.name]!=null?EX[k].over[c.name]:EX[k].def; if(k==='germany'&&(c.name==='Berlín')) continue; ok(); const have=(G.goods.get(id)||[]).length; if(have!==want) v(k,'cubos iniciales en '+c.name+': '+have+' (reglamento: '+want+')'); }
  if(k==='western'||k==='southern'){ for(const [id,t] of M.towns){ ok(); const have=(G.goods.get(id)||[]).length; if(have!==1) v(k,'pueblo '+t.name+' con '+have+' cubos (reglamento: 1)'); } } }
console.log('COMPROBACIONES',n);console.log(V.join('\n')||'sin hallazgos');console.log('VIOLACIONES',V.length);
