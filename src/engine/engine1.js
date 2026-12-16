// ===== Age of Steam Deluxe engine — part 1: geometry, tiles, map =====
'use strict';
const DIRS = [[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]]; // N NE SE S SW NW (flat-top, doubled coords)
const K = (c,k) => (c+16)*128 + (k+16);
const KC = id => (id>>7)-16, KK = id => (id&127)-16;

// Track tile catalogue (rotation 0). kind: simple | coexist | crossing | town
const TILES = {
  S:   {kind:'simple',  paths:[[0,3]], n:48, name:'Recta'},
  G:   {kind:'simple',  paths:[[0,2]], n:55, name:'Curva suave'},
  A:   {kind:'simple',  paths:[[0,1]], n:7,  name:'Curva cerrada'},
  CGG: {kind:'coexist', paths:[[5,1],[4,2]], n:1, name:'Coexistente: curvas suaves'},
  CLA: {kind:'coexist', paths:[[5,0],[4,2]], n:1, name:'Coexistente: suave + cerrada (izq.)'},
  CRA: {kind:'coexist', paths:[[0,1],[4,2]], n:1, name:'Coexistente: suave + cerrada (der.)'},
  CSA: {kind:'coexist', paths:[[5,2],[0,1]], n:1, name:'Coexistente: recta + cerrada'},
  XGS: {kind:'crossing',paths:[[5,3],[4,1]], n:4, name:'Cruce: suave + recta'},
  XGG: {kind:'crossing',paths:[[3,1],[4,2]], n:3, name:'Cruce: dos suaves'},
  XSS: {kind:'crossing',paths:[[0,3],[4,1]], n:4, name:'Cruce: dos rectas'},
  T1:  {kind:'town', exits:[0],       n:3, name:'Pueblo: 1 salida'},
  T3L: {kind:'town', exits:[5,0,3],   n:2, name:'Pueblo: 3 salidas izq.'},
  T3R: {kind:'town', exits:[0,1,3],   n:2, name:'Pueblo: 3 salidas der.'},
  T3H: {kind:'town', exits:[0,1,2],   n:2, name:'Pueblo: 3 salidas misma mitad'},
  T3S: {kind:'town', exits:[5,1,3],   n:2, name:'Pueblo: 3 salidas estrella'},
};
const TILE_KEYS = Object.keys(TILES);
// precompute unique rotations
for (const tk of TILE_KEYS) {
  const t = TILES[tk]; t.rots = []; const seen = new Set();
  for (let r=0;r<6;r++) {
    let sig;
    if (t.kind==='town') sig = t.exits.map(e=>(e+r)%6).sort().join(',');
    else sig = t.paths.map(p=>[(p[0]+r)%6,(p[1]+r)%6].sort((a,b)=>a-b).join('-')).sort().join('|');
    if (!seen.has(sig)) { seen.add(sig); t.rots.push(r); }
  }
}
function tilePaths(tk, rot) {
  const t = TILES[tk];
  if (t.kind==='town') return t.exits.map(e=>[(e+rot)%6,-1]);
  return t.paths.map(p=>[(p[0]+rot)%6,(p[1]+rot)%6]);
}
const samePath = (a,b)=> (a[0]===b[0]&&a[1]===b[1])||(a[0]===b[1]&&a[1]===b[0]);

// ===== Map loading =====
// raw: {id,name,cells:{"c,k":{t}},cities:[{c,k,name,color,num,light}],towns:[{c,k,name}], ...cfg}
function loadMap(raw) {
  const M = {id:raw.id, name:raw.name, raw, cells:new Map(), cities:new Map(), towns:new Map(), nb:new Map(), cfg:raw.cfg||{}};
  for (const [key,v] of Object.entries(raw.cells)) {
    const [c,k] = key.split(',').map(Number);
    if (v.t==='water') continue;
    M.cells.set(K(c,k), {t:v.t, c, k, xy:v.xy, box:v.box});
  }
  for (const ct of raw.cities) {
    const id = K(ct.c,ct.k);
    M.cells.set(id, {t:'city', c:ct.c, k:ct.k, xy:ct.xy});
    M.cities.set(id, {id, name:ct.name, color:ct.color, num:ct.num, light:ct.light, c:ct.c, k:ct.k, multi:ct.multi||null, multiSide:ct.multiSide||null, multiNums:ct.multiNums||null, terminal:!!ct.terminal, source:!!ct.source, zone:!!ct.zone});
  }
  for (const tw of raw.towns) {
    const id = K(tw.c,tw.k);
    M.cells.set(id, {t:'town', c:tw.c, k:tw.k, xy:tw.xy, terrain:tw.terrain||'plain'});
    M.towns.set(id, {id, name:tw.name, c:tw.c, k:tw.k});
  }
  const blocked = new Set((raw.blockedEdges||[]).map(e=>e.join(',')));
  for (const [id,cell] of M.cells) {
    const arr = [];
    for (let e=0;e<6;e++) {
      const n = K(cell.c+DIRS[e][0], cell.k+DIRS[e][1]);
      const ok = M.cells.has(n) && !blocked.has(id+','+e) && !(M.cfg.noTrackHex && M.cfg.noTrackHex.includes(n) && false);
      arr.push(ok ? n : -1);
    }
    M.nb.set(id, arr);
  }
  return M;
}

// ===== RNG (seeded) =====
function makeRng(seed) {
  let s = (seed>>>0) || 123456789;
  const f = () => { s ^= s<<13; s>>>=0; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; };
  f.int = n => Math.floor(f()*n);
  f.get = () => s; f.set = v => { s=v>>>0; };
  return f;
}
const COLORS = ['red','blue','purple','yellow','black'];
const NEWCITY = {A:{color:'red',light:true},B:{color:'blue',light:true},C:{color:'black',light:true},D:{color:'black',light:true},
                 E:{color:'yellow',light:false},F:{color:'purple',light:false},G:{color:'black',light:false},H:{color:'black',light:false}};
const TURNS_BY_PLAYERS = {1:10,2:10,3:10,4:8,5:7,6:6};
module.exports = {DIRS,K,KC,KK,TILES,TILE_KEYS,tilePaths,samePath,loadMap,makeRng,COLORS,NEWCITY,TURNS_BY_PLAYERS};
