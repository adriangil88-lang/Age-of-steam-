// ===== Reglas por mapa (hooks cfg). Se aplican sobre M.cfg tras cargar el JSON =====
'use strict';
let fs = null, path = null; try { fs = require('fs'); path = require('path'); } catch (e) { }
const { K } = require('./engine1.js');
function frDiff() { const d = fs ? JSON.parse(fs.readFileSync(path.join(__dirname, 'fr_diff.json'))) : (typeof window !== 'undefined' ? window.AOS_FRDIFF : null); const s = new Set(); for (const l of [...d.brown, ...d.black]) { const [c, k] = l.split(',').map(Number); s.add(K(c, k)); } return s; }
const goodsByName = (def, over) => name => (over && over[name] != null) ? over[name] : def;

const RULES = {
  southern: m => ({ cityGoods: { Atlanta: 4, Charleston: 3, Savannah: 3, Mobile: 3, 'New Orleans': 3 }, defaultGoods: 1,
    townGoods: 1, townGoodsColor: 'white', cottonRemoved: true,
    accepts: (g, id, col) => { if (col !== 'white') return null; const c = g.M.cities.get(id); return !!(c && ['Charleston','Savannah','Mobile','New Orleans'].includes(c.name)); },
    cottonPorts: ['Charleston', 'Savannah', 'Mobile', 'New Orleans'],
    afterGrowth: g => { if (g.turn <= 4) { const at = [...g.M.cities.values()].find(c => c.name === 'Atlanta'); if (at) { const x = g.draw(); if (x) { g.goodsAt(at.id).push(x); g.say('Un cubo de la bolsa va a Atlanta (turnos 1-4).'); } } } },
    reduction: (g, p, r) => (g.turn === 4 ? r * 2 : r),
    onUrbanize: (g, h, letter) => { /* el algodón del pueblo pasa a la Nueva Ciudad: se conserva */ } }),
  western: m => ({ costFn: (kind, cell) => { const add = kind === 'simple' ? 0 : kind === 'coexist' ? 1 : 2; if (cell.t === 'swamp' || cell.t === 'dgreen' || cell.t === 'river') return 4 + add; if (cell.t === 'mount') return 5 + add; return null; }, startCash: 20, defaultGoods: 2, townGoods: 1, eastWestBonus: 1,
    terrainCost: { swamp: 4, river: 4, mount: 5 },
    afterBuildTurn: (g, p) => { if (g.B.transDone) return; const W = ['San Francisco', 'Seattle', 'Los Angeles'], Ea = ['Duluth', 'Minneapolis', 'Des Moines', 'St. Louis', 'Memphis', 'Vicksburg', 'New Orleans'];
      const { adj, links } = g.linkGraph(); const nm = id => (g.M.cities.get(id) || {}).name; const starts = [...g.M.cities].filter(([i, c]) => W.includes(c.name)).map(([i]) => i);
      for (const s0 of starts) { const prev = new Map([[s0, null]]); const q = [s0]; let goal = null; while (q.length && goal == null) { const u = q.shift(); for (const e of (adj.get(u) || [])) { if (prev.has(e.to)) continue; prev.set(e.to, { u, li: e.li }); if (Ea.includes(nm(e.to))) { goal = e.to; break; } q.push(e.to); } }
        if (goal == null) continue; const owners = new Set(); for (let x = goal; prev.get(x); x = prev.get(x).u) { const o = links[prev.get(x).li].owner; if (o >= 0) owners.add(o); }
        g.B.transDone = true; const ow = [...owners]; const pay = (ids, amt) => { for (const i of ids) { g.players[i].income += amt; } g.ev('bonus', { trans: true }); g.say('Transcontinental: ' + ids.map(i => g.players[i].name).join(' y ') + ' ganan +' + amt + ' de ingreso.'); };
        if (ow.length === 1) pay(ow, 4); else if (ow.length === 2) pay(ow, 2); else if (ow.length > 2) { const opts = []; for (let i = 0; i < ow.length; i++) for (let j = i + 1; j < ow.length; j++) opts.push({ id: ow[i] + '-' + ow[j], label: g.players[ow[i]].name + ' y ' + g.players[ow[j]].name, v: 0 }); g.askChoice(p, 'trans', 'Transcontinental: ' + 'elige los dos ferrocarriles que ganan +2 de ingreso.', opts, {}); }
        return; } },
    validate: (B, An, p) => { if (B.transDone) return null; const SC = ['San Francisco', 'Seattle', 'Los Angeles', 'Duluth', 'Minneapolis', 'Des Moines', 'St. Louis', 'Memphis', 'Vicksburg', 'New Orleans'];
      const mine = An.chains.filter(c => c.owner === p); if (!mine.length) return null; const par = mine.map((_, i) => i); const f = x => par[x] === x ? x : (par[x] = f(par[x])); const byNode = new Map();
      mine.forEach((c, i) => { for (const e of c.ends) if (e.kind === 'node') { if (byNode.has(e.id)) par[f(i)] = f(byNode.get(e.id)); else byNode.set(e.id, i); } });
      const comps = new Set(mine.map((_, i) => f(i))); if (comps.size > 1) return 'Hasta que se realice el Transcontinental, toda tu vía debe ser contigua.';
      const ok = mine.some(c => c.ends.some(e => e.kind === 'node' && B.M.cities.has(e.id) && SC.includes(B.M.cities.get(e.id).name)));
      return ok ? null : 'Los ferrocarriles deben empezar en una ciudad inicial (Seattle, San Francisco, Los Angeles, Duluth, Minneapolis, Des Moines, St. Louis, Memphis, Vicksburg o New Orleans).'; },
    finishValid: (g, p, A) => { if (g.B.transDone) return null; const mine = A.chains.filter(c => c.owner === p); if (!mine.length) return null; const par = mine.map((_, i) => i); const f = x => par[x] === x ? x : (par[x] = f(par[x])); const byNode = new Map();
      mine.forEach((c, i) => { for (const e of c.ends) if (e.kind === 'node') { if (byNode.has(e.id)) par[f(i)] = f(byNode.get(e.id)); else byNode.set(e.id, i); } });
      return new Set(mine.map((_, i) => f(i))).size > 1 ? 'Hasta que se realice el Transcontinental, toda tu vía debe ser contigua.' : null; },
    afterDeliver: (g, p, m, links) => { const nm = id => { const c = g.M.cities.get(id); if (c) return c.name; if (g.B.newCity.has(id)) { const t = g.M.towns.get(id); return t ? t.name : null; } return null; };
      const W = ['San Francisco', 'Seattle', 'Los Angeles', 'Portland', 'San Diego'], Ea = ['Minneapolis', 'Des Moines', 'Duluth', 'St. Louis', 'Memphis', 'Vicksburg', 'New Orleans', 'Kansas City'];
      const a = nm(m.from), b = nm(m.to); if (!a || !b) return; if (!((W.includes(a) && Ea.includes(b)) || (Ea.includes(a) && W.includes(b)))) return;
      const owners = [...new Set(m.links.map(li => links[li].owner).filter(o => o >= 0 && !g.players[o].elim))]; if (!owners.length) return;
      g.askChoice(p, 'ewbonus', 'Entrega este–oeste: elige el ferrocarril recorrido que recibe el bono de +$1 de ingreso.', owners.map(o => ({ id: String(o), label: g.players[o].name, v: 0, mine: o === p })), {}); },
    onChoice: (g, pd, o) => { if (pd.kind === 'ewbonus') { const i = +o.id; g.players[i].income += 1; g.ev('bonus', { p: i, amt: 1 }); g.say(g.players[i].name + ' recibe el bono de +1 de ingreso por entrega este–oeste.'); } else if (pd.kind === 'trans') { const ids = o.id.split('-').map(Number); for (const i of ids) g.players[i].income += 2; g.ev('bonus', { trans: true }); g.say('Transcontinental: ' + ids.map(i => g.players[i].name).join(' y ') + ' ganan +2 de ingreso.'); } } }),
  germany: m => ({ specialLink: { a: 'Düsseldorf y Köln', b: 'Essen y Dortmund', cost: 2 }, defaultGoods: 2, cityGoods: { 'Königsberg': 3, Wien: 4, Copenhague: 0, Varsovia: 0, Rotterdam: 0, Amberes: 0, 'París': 0, Lyon: 0, 'Berlín': 0 },
    afterSetup: g => { g.termColor = {}; for (const [id, c] of g.M.cities) if (c.terminal) g.termColor[id] = g.draw(x => x !== 'white'); },
    accepts: (g, id, col) => { const c = g.M.cities.get(id); if (c && c.terminal) return g.termColor[id] === col; return null; },
    stopAtForeign: (g, to) => { const c = g.M.cities.get(to); return !!(c && c.terminal); },
    afterGrowth: g => { const b = [...g.M.cities.values()].find(c => c.source); if (b) { const x = g.draw(); if (x) g.goodsAt(b.id).push(x); } }, engineerHalf: true, noUnfinished: true, maxLinkTiles: 3 }),
  france: m => ({ costFn: (kind, cell) => { if (!m._frd) { m._frd = new Map(); const d = (fs ? JSON.parse(fs.readFileSync(path.join(__dirname, 'fr_diff.json'))) : window.AOS_FRDIFF); for (const l of d.brown) { const [c, k] = l.split(',').map(Number); m._frd.set(K(c, k), 2); } for (const l of d.black) { const [c, k] = l.split(',').map(Number); m._frd.set(K(c, k), 4); } }
      const b = m._frd.get(K(cell.c, cell.k)); if (b == null) return null; return b + (kind === 'simple' ? 0 : kind === 'coexist' ? 1 : 2); }, defaultGoods: 2, cityGoods: { 'París': 8, Lyon: 3, Niza: 1 }, noBankrupt: true,
    actionCap: (g, a) => (a === 'URBANIZATION' && g.turn === 1 ? 2 : 1), buildLimit: (g, pl, n) => (pl.action === 'URBANIZATION' ? 2 : n),
    productionStart: (g, prod) => { prod.cubes = []; const opts = [{ id: 'std', label: 'Producción estándar (2 cubos al Panel de Mercancías)', v: 0 }]; for (const [id, c] of g.M.cities) opts.push({ id: 'c' + id, label: 'Anunciar ' + c.name + ' y sacar un cubo para ella', v: 1 }); g.askChoice(prod.p, 'frprod', 'Producción (Francia): elige la producción estándar o anuncia una ciudad.', opts, {}); },
    onChoice: (g, pd, o) => { if (pd.kind !== 'frprod') return; if (o.id === 'std') { for (let i = 0; i < 2; i++) { const c = g.draw(); if (c) g.prod.cubes.push(c); } g.ev('random', {}); g.say(g.players[pd.p].name + ' elige la producción estándar.'); } else { const id = +o.id.slice(1); const c = g.draw(); g.ev('random', {}); if (c) { g.goodsAt(id).push(c); g.say(g.players[pd.p].name + ' anuncia ' + g.M.cities.get(id).name + ' y coloca allí un cubo ' + c + '.'); } } },
    canBuild: (g, p, a) => { if (!g._frd) g._frd = frDiff(); if (g._frd.has(a.h) && g.players[p].action !== 'ENGINEER') return { ok: false, why: 'En hexágonos marrones/negros solo se construye con la acción Ingeniero.' }; return null; } }),
  poland: m => ({ costFn: (kind, cell) => { const add = kind === 'simple' ? 0 : kind === 'coexist' ? 1 : 2; if (cell.t === 'mount') return 6 + add; if (cell.t === 'dgreen') return 4 + add; return null; }, defaultGoods: 2, cityGoods: { Varsovia: 3, Breslavia: 3, Gdansk: 3 }, afterPlace: (g, p, a, r0, nNew) => { if (g.M.towns.has(a.h) && !g.B.newCity.has(a.h)) { const hx = g.B.hex.get(a.h); if (hx && hx.paths.length === nNew) { g.players[p].income++; g.say(g.players[p].name + ' gana +1 de ingreso por el primer tramo a un pueblo vacío.'); } } },
    beforeGrowth: g => { const w = [...g.M.cities].find(([i, c]) => c.name === 'Varsovia'); if (w && g.bag.black > 0) { g.bag.black--; g.goodsAt(w[0]).push('black'); g.say('Un cubo negro de la bolsa va a Varsovia.'); } },
    productionStart: (g, prod) => { const x = g.draw(); g.ev('random', {}); if (!x) return; const opts = [...g.M.towns].filter(([id]) => !g.B.newCity.has(id)).map(([id, t]) => ({ id: String(id), label: t.name + ' (' + (g.goodsAt(id).length) + ' cubos)', v: g.goodsAt(id).length })); prod.cubes = []; prod.cube = x;
      if (!opts.length) { g.bag[x]++; return; } g.askChoice(prod.p, 'polprod', 'Producción (Polonia): coloca el cubo ' + x + ' sacado de la bolsa en cualquier Pueblo.', opts, { cube: x }); },
    onChoice: (g, pd, o) => { if (pd.kind === 'polprod') { g.goodsAt(isNaN(+o.id) ? o.id : (g.M.towns.has(o.id) ? o.id : +o.id)).push(pd.data.cube); g.ev('prodplace', { p: pd.p, town: o.id, color: pd.data.cube }); g.say(g.players[pd.p].name + ' coloca el cubo ' + pd.data.cube + ' en ' + o.label.replace(/ \(.*/, '') + '.'); } },
    terrainCost: { mount: 6, dgreen: 4 } }),
  hungary: m => ({ costFn: (kind) => (kind === 'simple' ? 3 : kind === 'coexist' ? 4 : 5), defaultGoods: 2, cityGoods: { 'Budapest': 3 }, startLoco: 2, turnsDelta: -1, flatCost: 3, noTrackInLake: true,
    moveOk: (g, pl, m, links) => m.links.some(li => links[li].owner >= 0 && links[li].owner !== pl.id), urbanReplace: true,
    productionStart: (g, prod) => { prod.cubes = []; prod.hun = true; },
    afterGrowth: g => { const pr = g.prod; if (!pr || !pr.hun) return; const cubes = []; for (let i = 0; i < 4; i++) { const c = g.draw(); if (c) cubes.push(c); } g.ev('random', {}); if (!cubes.length) return;
      g.say(g.players[pr.p].name + ' saca ' + cubes.length + ' cubos para Budapest.'); const bud = g.cityByName('Budapest'); const need = Math.min(2, cubes.length);
      const ask = (cs, left) => { if (left <= 0) { cs.forEach(c => g.bag[c]++); return; } g.askChoice(pr.p, 'hunprod', 'Producción (Hungría): elige un cubo para colocar en Budapest (' + left + ' por elegir).', cs.map((c, i) => ({ id: 'h' + i, label: 'Cubo ' + c, v: [...g.M.cities.values()].filter(z => z.color === c).length })), { cubes: cs, left, bud }); };
      ask(cubes, need); },
    onChoice: (g, pd, o) => { if (pd.kind !== 'hunprod') return; const i = +o.id.slice(1); const cs = pd.data.cubes.slice(); const c = cs.splice(i, 1)[0]; g.goodsAt(pd.data.bud).push(c); g.say(g.players[pd.p].name + ' coloca un cubo ' + c + ' en Budapest.'); const left = pd.data.left - 1; if (left <= 0) { cs.forEach(x => g.bag[x]++); return; } g.askChoice(pd.p, 'hunprod', 'Producción (Hungría): elige el siguiente cubo para Budapest.', cs.map((x, k) => ({ id: 'h' + k, label: 'Cubo ' + x, v: [...g.M.cities.values()].filter(z => z.color === x).length })), { cubes: cs, left, bud: pd.data.bud }); } }),
  finland: m => ({ defaultGoods: 2, cityGoods: { Suecia: 0, Rusia: 0 }, publicPairs: [['Espoo', 'Helsinki'], ['Helsinki', 'Vantaa']],
    afterSetup: g => { const ru = g.cityByName('Rusia'); for (let i = 0; i < 5; i++) { const c = g.draw(); if (c) g.goodsAt(ru).push(c); } g.zoneReserve = []; for (let i = 0; i < 5; i++) { const c = g.draw(); if (c) g.zoneReserve.push(c); } g.swedenOpen = false; },
    accepts: (g, id, col) => { const c = g.M.cities.get(id); if (!c || !c.zone) return null; if (c.name === 'Rusia') return g.goodsAt(id).length > 0; return g.swedenOpen && g.goodsAt(id).length > 0; },
    stopAtForeign: (g, to) => { const c = g.M.cities.get(to); return !!(c && c.zone); },
    onLoco: (g, pl) => { if (!g.swedenOpen && pl.loco >= 4) { g.swedenOpen = true; const sw = g.cityByName('Suecia'); for (const c of g.zoneReserve) g.goodsAt(sw).push(c); g.zoneReserve = []; g.ev('zone', { open: 'sweden' }); g.say(pl.name + ' llega al nivel 4 de locomotora: los 5 cubos pasan a Suecia, que acepta todos los colores.'); } },
    afterDeliver: (g, p, m) => { const c = g.M.cities.get(m.to); if (c && c.zone) { const z = g.goodsAt(m.to); if (z.length) { const x = z.pop(); g.bag[x]++; g.say('Se retira un cubo de la zona ' + c.name + '.'); } } } }),
  barbados: m => ({ solo: true, removedNewCities: ['E', 'F', 'G', 'H'],
    afterSetup: g => { g.bag.purple = 0; for (const b of g.display) { if (b.sec === 'D' || b.row > 0) { if (b.cube) g.bag[b.cube]++; b.cube = null; } }
      g.bag.purple = 0; for (const b of g.display) { if (b.sec === 'L' && b.row === 0) { if (b.cube) g.bag[b.cube]++; b.cube = null; } }
      for (const b of g.display) if (b.sec === 'L' && b.row === 0) { const ban = b.col === 'A' ? 'red' : b.col === 'B' ? 'blue' : null; b.cube = g.draw(x => x !== ban && x !== 'purple' && x !== 'white'); }
      g.bag.purple = 0; for (const [id, cs] of g.goods) for (let i = 0; i < cs.length; i++) if (cs[i] === 'purple') { const x = g.draw(); if (x) cs[i] = x; } }, defaultGoods: 1, turns: { 1: 10 }, noBidding: true, maxIssuePerTurn: 1,
    actions: (g, a) => { const all = ['ENGINEER', 'LOCOMOTIVE', 'URBANIZATION', 'PRODUCTION']; if (!g.bbUsed) g.bbUsed = []; let free = all.filter(x => !g.bbUsed.includes(x)); if (!free.length) { g.bbUsed = []; free = all; } return a.filter(x => free.includes(x)); },
    afterAction: (g, pl, act) => { if (!g.bbUsed) g.bbUsed = []; if (!g.bbUsed.includes(act)) g.bbUsed.push(act); if (g.bbUsed.length >= 4) { g.bbUsed = []; g.say('Se han usado las cuatro acciones: se retiran todos los marcadores.'); } }, dice: 2, buybackShare: 5,
    extraVP: (g, r) => (r.cash < 5 * r.shares ? -1000 : (r.cash - 5 * r.shares)) - (3 * r.income + r.track - 3 * r.shares) }),
  stlucia: m => ({ orderFirst: true, actions: (g, a) => a.filter(x => x !== 'PRODUCTION'), afterAction: (g, pl, act) => { if (act === 'TURN_ORDER') g.stTO = pl.id; }, afterSetup: g => { for (const [id, c] of g.M.cells) if (c.t === 'plain' || c.t === 'river') { if (g.M.cities.has(id) || g.M.towns.has(id)) continue; const x = g.draw(y => y !== 'white'); if (x) g.goodsAt(id).push(x); } }, defaultGoods: 0, hexCubes: true, noProduction: true, customOrder: g => { const al = g.players.filter(p => !p.elim).map(p => p.id); if (!al.length) return; if (g.stFirst == null) g.stFirst = al[g.rng.int(al.length)]; else { const i = al.indexOf(g.stFirst); g.stFirst = al[(i + 1) % al.length]; }
      if (g.stTO != null && !g.players[g.stTO].elim) { g.stFirst = g.stTO; } g.stTO = null;
      const other = al.find(i => i !== g.stFirst); g.order = [g.stFirst].concat(al.filter(i => i !== g.stFirst));
      if (other == null) return; g.orderPay = { first: g.stFirst, other, stage: 0, fee: 5 }; },
    growth: g => { g.say('Crecimiento de mercancías omitido en este mapa.'); }, turns: { 2: 8 } }),
  rustbelt: m => ({ defaultGoods: 2, cityGoods: { Pittsburgh: 3, Wheeling: 3 } })
};

function applyRules(M, key) {
  const f = RULES[key]; if (!f) return M;
  const extra = f(M); M.cfg = Object.assign({}, M.cfg, extra);
  if (extra.cityGoods || extra.defaultGoods != null) {
    const d = extra.defaultGoods != null ? extra.defaultGoods : 2;
    M.cfg.cityGoodsOf = name => (extra.cityGoods && extra.cityGoods[name] != null) ? extra.cityGoods[name] : d;
  }
  return M;
}
module.exports = { RULES, applyRules };
