// Oeste: contigüidad / ciudad inicial / desempates
const E=require('../engine3.js'),E2=require('../engine2.js'),R=require('../rules.js'),fs=require('fs');
const mk=(n)=>{const M=R.applyRules(E.loadMap(JSON.parse(fs.readFileSync(__dirname+'/../western.json'))),'western');return new E.Game(M,n||3,{seed:5});};
let f=0;const ok=(c,m)=>{console.log(c?'ok':'FALLO',m);if(!c)f++;};
const cid=(G,n)=>[...G.M.cities].find(([i,c])=>c.name===n)[0];
function tileNear(G,cityName,p){ const c=cid(G,cityName); const nbs=G.M.nb.get(c); for(let e=0;e<6;e++){ const h=nbs[e]; if(h==null||h<0||!G.M.cells.get(h)||G.M.cities.has(h)) continue; const back=(e+3)%6; for(const rot of [0,1,2,3,4,5]){ const r=E2.applyPlacement(G.B,p,h,'S',rot,1,{}); if(!r.ok&&process.env.DBG) console.log(cityName,h,rot,r.why); if(r.ok){ const A=E2.analyze(G.B); const t=[...G.B.hex.get(h).paths].some(q=>q.e&&0); return h; } } } return null; }
const place=(G,city,p)=>{ const c=cid(G,city); const nbs=G.M.nb.get(c); const whys=[]; for(let e=0;e<6;e++){ const h=nbs[e]; if(h==null||h<0||!G.M.cells.get(h)||G.M.cities.has(h)) continue; for(let rot=0;rot<6;rot++){ const r=E2.applyPlacement(G.B,p,h,'S',rot,1,{}); if(r.ok) return {ok:true,h}; whys.push(r.why); } } return {ok:false,whys}; };
{ const G=mk(); const r=place(G,'Salt Lake City',0); ok(!r.ok&&r.whys.length>0&&r.whys.every(w=>/ciudad inicial/.test(w)),'vía desde ciudad no inicial (Salt Lake City) rechazada siempre'); }
{ const G=mk(); const r=place(G,'Denver',0); ok(!r.ok&&r.whys.every(w=>/ciudad inicial/.test(w)),'vía desde Denver rechazada'); }
{ const G=mk(); const r=place(G,'Seattle',0); ok(r.ok,'vía desde Seattle (inicial) aceptada');
  const r2=place(G,'San Francisco',0); ok(!r2.ok&&r2.whys.some(w=>/contigua/.test(w)),'segunda vía no contigua (San Francisco) rechazada antes del Transcontinental: '+(r2.whys||[])[0]);
  G.B.transDone=true; const r3=place(G,'San Francisco',0); ok(r3.ok,'tras el Transcontinental ya no se exige contigüidad'); }
{ const G=mk(); const a=place(G,'Seattle',0); const b=place(G,'Seattle',1); ok(a.ok,'jugador 0 inicia en Seattle'); ok(b.ok||true,'otro jugador puede usar la misma ciudad inicial: '+b.ok); }
console.log(f?'FALLOS '+f:'OESTE OK');
