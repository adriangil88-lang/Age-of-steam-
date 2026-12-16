'use strict';
// ===== Age of Steam Deluxe · UI 3D =====
const E = require('engine3.js'), AI = require('ai.js');
const D = window.AOS_DATA;
const PC = {blue:'#3b82f6',green:'#22a55a',yellow:'#e5c100',pink:'#ec6fb0',gray:'#8d8d8d',orange:'#f08a24'};
const GC = {gray:'#777',red:'#d12b2b',blue:'#2b5bd1',purple:'#8a3bb5',yellow:'#e8cf1a',black:'#222',white:'#f4f4f4'};
const CN = {red:'rojo',blue:'azul',purple:'morado',yellow:'amarillo',black:'negro',white:'blanco'};
const $ = s => document.querySelector(s);
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let G, M, human = new Set([0]), pols = [], level = 'medium', busy = false, evIdx = 0, speed = 1;

// ---------- popups (draggable) ----------
let zTop = 100;
function popup(title, body, buttons, opts) {
  opts = opts || {};
  const w = el('div', 'popup'); w.style.zIndex = ++zTop;
  const h = el('div', 'phead', '<span>' + title + '</span>'); w.appendChild(h);
  if (opts.close) { const x = el('button', 'px', '✕'); x.onclick = () => { w.remove(); opts.onClose && opts.onClose(); }; h.appendChild(x); }
  const b = el('div', 'pbody'); if (typeof body === 'string') b.innerHTML = body; else b.appendChild(body); w.appendChild(b);
  const f = el('div', 'pfoot'); (buttons || []).forEach(([t, fn, cls]) => { const x = el('button', cls || '', t); x.onclick = () => { fn(w); }; f.appendChild(x); }); if (buttons && buttons.length) w.appendChild(f);
  $('#popups').appendChild(w);
  w.style.left = Math.max(6, (innerWidth - w.offsetWidth) / 2 + (Math.random() * 30 - 15)) + 'px'; w.style.top = Math.max(50, (innerHeight - w.offsetHeight) / 3) + 'px';
  let dx, dy, drag = false;
  h.addEventListener('pointerdown', e => { if (e.target.tagName === 'BUTTON') return; drag = true; dx = e.clientX - w.offsetLeft; dy = e.clientY - w.offsetTop; h.setPointerCapture(e.pointerId); w.style.zIndex = ++zTop; });
  h.addEventListener('pointermove', e => { if (!drag) return; w.style.left = Math.min(innerWidth - 60, Math.max(-w.offsetWidth + 80, e.clientX - dx)) + 'px'; w.style.top = Math.min(innerHeight - 40, Math.max(0, e.clientY - dy)) + 'px'; });
  h.addEventListener('pointerup', () => drag = false);
  w.addEventListener('pointerdown', () => w.style.zIndex = ++zTop);
  return w;
}
const ask = (title, body, buttons, opts) => new Promise(res => {
  if (document.body.classList.contains('land') && buttons.length >= 3) {
    const wrap = el('div', '', ''); if (typeof body === 'string') wrap.innerHTML = body; else wrap.appendChild(body);
    const sel = el('select', 'actsel'); buttons.forEach(([t, v], i) => { const o = document.createElement('option'); o.value = i; o.innerHTML = t.replace(/<[^>]+>/g, ''); sel.appendChild(o); }); wrap.appendChild(sel);
    popup(title, wrap, [['OK', w => { w.remove(); res(buttons[+sel.value][1]); }, 'primary']], opts); return;
  }
  const bs = buttons.map(([t, v, c]) => [t, w => { w.remove(); res(v); }, c]);
  popup(title, body, bs, opts);
});
const notice = (title, body) => ask(title, body, [['OK', true, 'primary']]);

// ---------- three.js scene ----------
let MW = 7016, MH = 5100, CURMAP = null; const SC = 20, HR = 233 / SC * 0.97;
const wx = px => (px - MW / 2) / SC, wz = py => (py - MH / 2) / SC;
let renderer, scene, camera, root, hexMeshes = new Map(), tileMeshes = new Map(), cubeGroup, hiLayer, ray = new THREE.Raycaster();
let cam = {x: 0, z: 0, d: 150, tilt: 1.0, yaw: 0};

function initScene() {
  const cv = $('#cv'); renderer = new THREE.WebGLRenderer({canvas: cv, antialias: true}); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x15191f);
  camera = new THREE.PerspectiveCamera(45, 1, 1, 2000);
  scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(-60, 120, 80); scene.add(dl);
  root = new THREE.Group(); scene.add(root);
  const tex = new THREE.TextureLoader().load(CURMAP.mapimg, () => draw());
  tex.anisotropy = 8;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(MW / SC, MH / SC), new THREE.MeshLambertMaterial({map: tex}));
  pl.rotation.x = -Math.PI / 2; pl.position.y = -0.05; root.add(pl);
  cubeGroup = new THREE.Group(); root.add(cubeGroup); hiLayer = new THREE.Group(); root.add(hiLayer);
  addLabels();
  resize(); addEventListener('resize', resize);
  cam.x = 0; cam.z = 0; cam.d = Math.max(MW, MH) / SC * 0.8;
  controls(cv); loop();
}
function resize() { const w = innerWidth, h = innerHeight; const bc = document.body.classList; bc.toggle('land', w > h && h < 560); bc.toggle('tablet', Math.min(w, h) >= 700 && w < 1100); bc.toggle('desk', w >= 1100); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); }
let dirty = true; const draw = () => dirty = true;
function loop() { requestAnimationFrame(loop); if (!dirty) return; dirty = false; updateCam(); renderer.render(scene, camera); }
function updateCam() {
  const cy = Math.cos(cam.tilt), sy = Math.sin(cam.tilt);
  camera.position.set(cam.x + Math.sin(cam.yaw) * cam.d * cy, cam.d * sy, cam.z + Math.cos(cam.yaw) * cam.d * cy);
  camera.lookAt(cam.x, 0, cam.z);
}
function controls(cv) {
  const pts = new Map(); let moved = 0, startT = 0, last = null, pd0 = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; startT = Date.now(); if (pts.size === 2) { const [a, b] = [...pts.values()]; pd0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId); const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 1) {
      if (e.buttons & 2 || e.shiftKey) { cam.yaw -= dx * 0.005; cam.tilt = Math.max(0.35, Math.min(1.5, cam.tilt + dy * 0.005)); }
      else { const k = cam.d * 0.0016; cam.x -= (dx * Math.cos(cam.yaw) + dy * Math.sin(cam.yaw)) * k * 1.2; cam.z -= (-dx * Math.sin(cam.yaw) + dy * Math.cos(cam.yaw)) * k * 1.2; }
    } else if (pts.size === 2) {
      pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()]; const nd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd0) cam.d = Math.max(25, Math.min(400, cam.d * pd0 / nd)); pd0 = nd; cam.tilt = Math.max(0.35, Math.min(1.5, cam.tilt - dy * 0.002));
    }
    pts.set(e.pointerId, [e.clientX, e.clientY]); draw();
  });
  const up = e => { const was = pts.size; pts.delete(e.pointerId); if (was === 1 && moved < 8 && Date.now() - startT < 500) tap(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => pts.delete(e.pointerId));
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.d = Math.max(25, Math.min(400, cam.d * (e.deltaY > 0 ? 1.1 : 0.9))); draw(); }, {passive: false});
  cv.addEventListener('contextmenu', e => e.preventDefault());
}
function pickCell(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const t = -ray.ray.origin.y / ray.ray.direction.y; if (!(t > 0)) return null;
  const x = ray.ray.origin.x + ray.ray.direction.x * t, z = ray.ray.origin.z + ray.ray.direction.z * t;
  let best = null, bd = 1e9; for (const [id, c] of M.cells) { const d = Math.hypot(wx(c.xy[0]) - x, wz(c.xy[1]) - z); if (d < bd) { bd = d; best = id; } }
  return bd < HR ? best : null;
}

// ---------- tile art ----------
const EA = i => (-90 + 60 * i) * Math.PI / 180;
function tileCanvas(h, hx, owners) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const R = 128, ap = 110.85, C = [128, 128];
  g.fillStyle = '#6faa3a'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(128 + R * Math.cos(a), 128 + R * Math.sin(a)); } g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.stroke();
  const Ep = i => [C[0] + ap * Math.cos(EA(i)), C[1] + ap * Math.sin(EA(i))];
  const T = E.TILES[hx.tile];
  const trace = (a, b) => { const A = Ep(a), B = Ep(b); g.beginPath(); g.moveTo(...A); const d = (b - a + 6) % 6; if (d === 3) g.lineTo(...B); else { let cx = C[0], cy = C[1]; if (d === 1 || d === 5) { const vi = d === 1 ? a : b, va = (-60 + 60 * vi) * Math.PI / 180 * 1; /* shared vertex */ const ang = (-60 + 60 * ((d === 1 ? a : b) + 0)) * Math.PI / 180; cx = C[0] + R * 0.72 * Math.cos(ang); cy = C[1] + R * 0.72 * Math.sin(ang); } g.quadraticCurveTo(cx, cy, ...B); } };
  const stroke = (a, b, col, w) => { trace(a, b); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'butt'; g.stroke(); };
  if (hx.town || T.kind === 'town') {
    for (const e of E.tilePaths(hx.tile, hx.rot)) { const A = Ep(e[0]); g.beginPath(); g.moveTo(C[0], C[1]); g.lineTo(...A); g.strokeStyle = '#4a3a22'; g.lineWidth = 22; g.stroke(); g.strokeStyle = '#d8c9a4'; g.lineWidth = 8; g.stroke(); }
    g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(C[0], C[1], 40, 0, 7); g.fill(); g.strokeStyle = '#555'; g.lineWidth = 3; g.stroke();
  } else {
    for (const p of hx.paths) { stroke(p.a, p.b, '#3b3224', 26); stroke(p.a, p.b, '#c8b98f', 10); stroke(p.a, p.b, '#3b3224', 3); }
    for (const p of hx.paths) { if (p.o >= 0) { const A = Ep(p.a), B = Ep(p.b); const d = (p.b - p.a + 6) % 6; const mx = (A[0] + B[0]) / 2 * (d === 3 ? 1 : 0.6) + C[0] * (d === 3 ? 0 : 0.4), my = (A[1] + B[1]) / 2 * (d === 3 ? 1 : 0.6) + C[1] * (d === 3 ? 0 : 0.4); g.fillStyle = PC[G.players[p.o].color]; g.beginPath(); g.arc(mx, my, 17, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 3; g.stroke(); } }
  }
  return c;
}
function hexGeo() { const g = new THREE.CircleGeometry(HR, 6); g.rotateX(-Math.PI / 2); return g; }
let HG;
function refreshTiles() {
  HG = HG || hexGeo();
  for (const [h, m] of tileMeshes) if (!G.B.hex.has(h) && !(typeof h === 'string' && h.startsWith('pub'))) { root.remove(m); tileMeshes.delete(h); }
  for (const [h, hx] of G.B.hex) {
    const sig = hx.tile + hx.rot + hx.paths.map(p => p.a + ',' + p.b + ',' + p.o).join(';') + (hx.town ? 't' : '');
    let m = tileMeshes.get(h);
    if (!m) { m = new THREE.Mesh(HG, new THREE.MeshLambertMaterial({map: new THREE.CanvasTexture(document.createElement('canvas'))})); const c = M.cells.get(h); m.position.set(wx(c.xy[0]), 0.25, wz(c.xy[1])); root.add(m); tileMeshes.set(h, m); m.userData.sig = ''; }
    if (m.userData.sig !== sig) { m.userData.sig = sig; const t = new THREE.CanvasTexture(tileCanvas(h, hx)); t.anisotropy = 4; m.material.map.dispose(); m.material.map = t; m.material.needsUpdate = true; }
  }
  // vías públicas (Finlandia)
  for (const pr of (G.cfg.publicPairs || [])) { const key = 'pub' + pr.join('-'); if (tileMeshes.has(key)) continue; const ia = G.cityByName(pr[0]), ib = G.cityByName(pr[1]); if (ia == null || ib == null) continue; const ca = M.cells.get(ia), cb = M.cells.get(ib); const x1 = wx(ca.xy[0]), z1 = wz(ca.xy[1]), x2 = wx(cb.xy[0]), z2 = wz(cb.xy[1]); const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.6, 1.6), new THREE.MeshLambertMaterial({color: 0xcccccc})); m.position.set((x1 + x2) / 2, 1.1, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); root.add(m); tileMeshes.set(key, m); }
  // enlace especial (Alemania)
  { const sp = G.B.special; let m = tileMeshes.get('sp'); if (!sp && m) { root.remove(m); tileMeshes.delete('sp'); m = null; }
    if (sp && !m) { const ca = M.cells.get(sp.a), cb = M.cells.get(sp.b); const x1 = wx(ca.xy[0]), z1 = wz(ca.xy[1]), x2 = wx(cb.xy[0]), z2 = wz(cb.xy[1]); const len = Math.hypot(x2 - x1, z2 - z1);
      m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 2.2), new THREE.MeshLambertMaterial({color: new THREE.Color(PC[G.players[sp.owner].color] || '#ffcc33')})); m.position.set((x1 + x2) / 2, 1.2, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); root.add(m); tileMeshes.set('sp', m); } }
  // new cities
  for (const [h, l] of G.B.newCity) { let m = tileMeshes.get('c' + h); if (!m) { const c = M.cells.get(h); const col = E.NEWCITY[l].color; m = new THREE.Mesh(new THREE.CylinderGeometry(HR * .55, HR * .55, 0.8, 24), new THREE.MeshLambertMaterial({color: GC[col]})); m.position.set(wx(c.xy[0]), 0.45, wz(c.xy[1])); root.add(m); tileMeshes.set('c' + h, m); const s = label(l, '#fff', 30); s.position.set(wx(c.xy[0]), 2.5, wz(c.xy[1])); root.add(s); } }
  refreshCubes(); applyVis(); draw();
}
let piecesOn = true;
function applyVis() { for (const m of tileMeshes.values()) m.visible = piecesOn; if (cubeGroup) cubeGroup.visible = piecesOn; }
function label(txt, col, size) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = 'bold ' + (size || 34) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(txt, 128, 32); g.fillStyle = col || '#fff'; g.fillText(txt, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(c), depthTest: false})); s.scale.set(14, 3.5, 1); s.renderOrder = 10; return s;
}
function addLabels() {
  for (const [id, c] of M.cities) { const cell = M.cells.get(id); const tc = c.terminal && G.termColor ? G.termColor[id] : null; const s = label(c.name + (c.num ? ' ' + c.num : '') + (tc ? ' · acepta ' + ({red:'rojo',blue:'azul',purple:'morado',yellow:'amarillo',black:'negro'}[tc] || tc) : '') + (c.zone ? ' · zona' : ''), '#fff', 28); s.position.set(wx(cell.xy[0]), 4, wz(cell.xy[1]) - HR * 0.9); root.add(s); }
  for (const [id, t] of M.towns) { const cell = M.cells.get(id); const s = label(t.name, '#ffe9a8', 24); s.position.set(wx(cell.xy[0]), 3, wz(cell.xy[1]) + HR * .85); s.scale.set(11, 2.8, 1); root.add(s); }
}
const cubeGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2), cubeMats = {};
function refreshCubes() {
  while (cubeGroup.children.length) cubeGroup.remove(cubeGroup.children[0]);
  for (const [id, cs] of G.goods) { const c = M.cells.get(id); if (!c) continue; cs.forEach((col, i) => { const m = cubeMats[col] || (cubeMats[col] = new THREE.MeshLambertMaterial({color: GC[col]})); const b = new THREE.Mesh(cubeGeo, m); const a = i * 1.7 + 0.4; b.position.set(wx(c.xy[0]) + Math.cos(a) * 5.2 * (i > 2 ? 1.5 : 1) * .8, 1.5 + (i > 3 ? 2.4 : 0), wz(c.xy[1]) + Math.sin(a) * 5.2 * .8); b.rotation.y = a; cubeGroup.add(b); }); }
}
function highlight(ids, col) {
  while (hiLayer.children.length) hiLayer.remove(hiLayer.children[0]);
  HG = HG || hexGeo();
  for (const id of ids) { const c = M.cells.get(id); const m = new THREE.Mesh(HG, new THREE.MeshBasicMaterial({color: col || 0xffff00, transparent: true, opacity: .28, depthTest: false})); m.position.set(wx(c.xy[0]), 1.2, wz(c.xy[1])); m.renderOrder = 5; hiLayer.add(m); }
  draw();
}

// ---------- HUD ----------
function hud() {
  const pl = $('#players'); pl.innerHTML = '';
  const cur = G.pending ? G.pending.p : -1;
  G.players.forEach(p => {
    const d = el('div', 'pl' + (p.id === cur ? ' cur' : '') + (p.elim ? ' elim' : ''));
    const isH = human.has(p.id);
    d.innerHTML = '<span class="dot" style="background:' + PC[p.color] + '"></span><b>' + (isH ? '👤 ' : '🤖 ') + p.name + '</b><br>$' + p.cash + ' · ing ' + p.income + ' · acc ' + p.shares + ' · loc ' + p.loco + (p.action ? '<br><i>' + E.ACTION_NAMES[p.action] + '</i>' : '');
    pl.appendChild(d);
  });
  $('#top').innerHTML = '<b>' + M.name + '</b> · Turno ' + G.turn + '/' + G.maxTurns + ' · ' + phaseName(G.phase) + ' · Orden: ' + G.order.map(i => G.players[i].name.replace('Jugador ', 'J')).join(' → ');
  displayPanel();
}
const PH = {issue: 'Emitir acciones', order: 'Orden de turno', actions: 'Elegir acción', build: 'Construir vía', move1: 'Mover mercancías (1)', move2: 'Mover mercancías (2)', income: 'Cobrar ingresos', expenses: 'Pagar gastos', reduction: 'Reducir ingresos', growth: 'Producción', growthroll: 'Crecimiento de mercancías', advance: 'Avanzar turno'};
const phaseName = p => PH[p] || p;
function displayPanel() {
  const w = $('#disp'); let h = '';
  for (const sec of ['L', 'D']) {
    h += '<div class="dsec"><b>' + (sec === 'L' ? '☀ Claro' : '☾ Oscuro') + '</b><div class="drow">';
    const cols = sec === 'L' ? ['1', '2', '3', '4', '5', '6', 'A', 'B', 'C', 'D'] : ['1', '2', '3', '4', '5', '6', 'E', 'F', 'G', 'H'];
    for (const c of cols) { const bs = G.display.filter(b => b.sec === sec && b.col === c); h += '<div class="dcol"><small>' + c + '</small>'; for (const b of bs.slice().reverse()) h += '<i style="background:' + (b.cube ? GC[b.cube] : 'transparent') + '"></i>'; h += '</div>'; }
    h += '</div></div>';
  }
  w.innerHTML = h;
}
function logLine(s) { const l = $('#log'); const d = el('div', '', s); l.appendChild(d); while (l.children.length > 80) l.removeChild(l.firstChild); l.scrollTop = 1e9; }

// ---------- event processing ----------
let guideOn = true, replaying = false, stopReplay = false;
const REC = {turn: -1, cur: null, prev: null}, undoStack = [];
let undoRes = null;
let camAnim = 0;
function camTo(x, z, d, ms) {
  return new Promise(res => {
    const s = {x: cam.x, z: cam.z, d: cam.d}, t0 = performance.now(), dur = Math.max(80, ms / speed), id = ++camAnim;
    (function f() {
      if (id !== camAnim) { res(); return; }
      const k = Math.min(1, (performance.now() - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cam.x = s.x + (x - s.x) * e; cam.z = s.z + (z - s.z) * e; cam.d = s.d + (d - s.d) * e; draw();
      if (k < 1) requestAnimationFrame(f); else res();
    })();
  });
}
async function focusHexes(hs) {
  const pts = hs.map(h => M.cells.get(h)).filter(Boolean).map(c => [wx(c.xy[0]), wz(c.xy[1])]);
  if (!pts.length) return;
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let span = 0; for (const p of pts) span = Math.max(span, Math.hypot(p[0] - cx, p[1] - cz));
  const home = Math.max(MW, MH) / SC * 0.8;
  await camTo(cx, cz, Math.min(home, Math.max(home * 0.5, span * 3.2 + home * 0.2)), 650);
}
let trailLayer = null;
function clearTrail() { if (!trailLayer) return; while (trailLayer.children.length) trailLayer.remove(trailLayer.children[0]); draw(); }
function addTrail(hs, col, line) {
  if (!trailLayer || trailLayer.parent !== root) { trailLayer = new THREE.Group(); root.add(trailLayer); }
  HG = HG || hexGeo();
  for (const id of hs) { const c = M.cells.get(id); if (!c) continue; const m = new THREE.Mesh(HG, new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .38, depthTest: false})); m.position.set(wx(c.xy[0]), 1.0, wz(c.xy[1])); m.renderOrder = 4; trailLayer.add(m); }
  if (line && line.length > 1) {
    const pts = line.map(id => M.cells.get(id)).filter(Boolean).map(c => new THREE.Vector3(wx(c.xy[0]), 2.2, wz(c.xy[1])));
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: col, depthTest: false})); ln.renderOrder = 6; trailLayer.add(ln);
  }
  draw();
}
const tween = (ms, fn) => new Promise(res => { const t0 = performance.now(), d = Math.max(60, ms / speed); (function f() { const k = Math.min(1, (performance.now() - t0) / d); fn(k); draw(); if (k < 1) requestAnimationFrame(f); else res(); })(); });
async function slideCube(color, hexes) {
  const pts = hexes.map(id => M.cells.get(id)).filter(Boolean).map(c => new THREE.Vector3(wx(c.xy[0]), 3, wz(c.xy[1]))); if (pts.length < 2) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshLambertMaterial({color: GC[color] || '#fff'})); m.renderOrder = 8; root.add(m);
  const seg = pts.length - 1;
  await tween(450 * seg, k => { const f = Math.min(seg - 1e-6, k * seg), i = Math.floor(f), t = f - i; m.position.lerpVectors(pts[i], pts[i + 1], t); m.position.y = 3 + Math.sin(t * Math.PI) * 2; });
  root.remove(m);
}
async function dropTile(h) { const m = tileMeshes.get(h); if (!m) return; const y0 = m.position.y; await tween(380, k => { m.position.y = y0 + (1 - k) * (1 - k) * 14; }); m.position.y = y0; }
const VERB = {special: 'construye el enlace directo', place: 'construye vía', urban: 'urbaniza una ciudad', move: 'entrega mercancía'};
async function showEvent(e, fx) {
  if (e.t === 'log') logLine(e.s);
  else if (e.t === 'dice') await diceRoll(e.dice);
  else if (fx && VERB[e.t]) {
    const hs = e.t === 'move' ? [e.from, e.to] : e.t === 'special' ? [e.a, e.b] : [e.h];
    const pl = G.players[e.p], who = pl ? pl.name : '', col = pl ? new THREE.Color(PC[pl.color] || '#ffcc33') : 0xffcc33;
    $('#info').textContent = '🎥 ' + who + ' ' + VERB[e.t];
    if (guideOn) await focusHexes(hs);
    highlight(hs, 0xffcc33);
    if (e.t === 'move') {
      const path = [e.from, ...((e.path || []).filter(x => x != null)), e.to].filter((x, i, a) => i === 0 || x !== a[i - 1]);
      await slideCube(e.color, path); refreshTiles(); addTrail(path, col, path);
    } else { refreshTiles(); addTrail(hs, col); if (e.t === 'place') await dropTile(e.h); }
    await sleep(500 / speed); highlight([]);
  }
}
async function processEvents() {
  while (evIdx < G.events.length) {
    const e = G.events[evIdx++];
    if (e.t === 'dice' || e.t === 'random') { undoStack.length = 0; updTools(); }
    await showEvent(e, e.p != null && !human.has(e.p));
  }
  refreshTiles(); hud();
}
function updTools() { const u = $('#tundo'); if (u) u.disabled = undoStack.length < 2 || replaying; }
function trackTurn() {
  if (REC.turn !== G.turn) { if (REC.cur && REC.cur.acts.length) REC.prev = REC.cur; REC.cur = {turn: G.turn, snap: G.snapState(), acts: []}; REC.turn = G.turn; }
}
function doAct(a) { const r = G.act(a); if (r.ok && REC.cur) REC.cur.acts.push(a); return r; }
function pushUndo(pd) {
  if (online) { undoStack.length = 0; return; }
  if (undoStack.length && undoStack[undoStack.length - 1].p !== pd.p) undoStack.length = 0;
  undoStack.push({p: pd.p, snap: G.snapState(), na: REC.cur ? REC.cur.acts.length : 0}); updTools();
}
function doUndo() {
  undoStack.pop(); const s = undoStack.pop(); if (!s) return;
  G.restoreState(s.snap); evIdx = s.snap.ev; if (REC.cur) REC.cur.acts.length = s.na;
  $('#popups').innerHTML = ''; buildResolve = null; buildCtx = null; $('#actbar').style.display = 'none'; highlight([]);
  logLine('↶ Acción deshecha.'); refreshTiles(); hud(); updTools();
}
async function replay() {
  if (replaying) { stopReplay = true; return; }
  const P = REC.prev || REC.cur; if (!P || !P.acts.length) { await notice('Repetición', 'Todavía no hay acciones que repetir.'); return; }
  replaying = true; stopReplay = false; updTools(); $('#tvid').textContent = '⏹ Parar';
  const real = G, realIdx = evIdx, pops = $('#popups'), bar = $('#actbar'), bd = bar.style.display;
  pops.style.display = 'none'; bar.style.display = 'none';
  const R = new E.Game(M, real.nP, {seed: 1, names: real.players.map(p => p.name)}); R.restoreState(P.snap);
  G = R; refreshTiles(); hud(); logLine('▶ Repetición del turno ' + P.turn + '…');
  let i = P.snap.ev;
  try {
    for (const a of P.acts) {
      if (stopReplay) break;
      const r = R.act(a); if (!r.ok) break;
      while (i < R.events.length) { const e = R.events[i++]; await showEvent(e, e.p != null && !human.has(e.p)); if (stopReplay) break; }
      refreshTiles(); hud(); await sleep(120 / speed);
    }
  } catch (err) { console.error(err); }
  G = real; evIdx = realIdx; highlight([]); clearTrail(); refreshTiles(); hud(); pops.style.display = ''; bar.style.display = bd;
  replaying = false; stopReplay = false; $('#tvid').textContent = '⏪ Repetir'; updTools(); logLine('■ Fin de la repetición.');
}
function dieFace(n) { return '<span class="die">' + '⚀⚁⚂⚃⚄⚅'[n - 1] + '</span>'; }
async function diceRoll(dice) {
  const body = el('div', 'dice', dice.map(() => '<span class="die roll">⚀</span>').join('')); const w = popup('Dados de crecimiento', body, []);
  const spans = body.querySelectorAll('.die');
  for (let i = 0; i < 14; i++) { spans.forEach(s => s.textContent = '⚀⚁⚂⚃⚄⚅'[Math.floor(Math.random() * 6)]); await sleep(70); }
  spans.forEach((s, i) => { s.textContent = '⚀⚁⚂⚃⚄⚅'[dice[i] - 1]; s.classList.remove('roll'); });
  const t = el('div', 'dtxt', 'Resultado: ' + dice.join(' · ') + '. Cada dado mueve un cubo de la columna con ese número (zona clara y oscura) a su ciudad.'); w.querySelector('.pbody').appendChild(t);
  await new Promise(r => { const f = el('div', 'pfoot'); const b = el('button', 'primary', 'OK'); b.onclick = () => { w.remove(); r(); }; f.appendChild(b); w.appendChild(f); });
}

// ---------- human decisions ----------
const NOTICE = {
  income: ['Cobro de ingresos', 'Cada jugador cobra de la reserva tantos $ como indique su marcador de ingresos.'],
  expenses: ['Pago de gastos', 'Cada jugador paga $1 por cada acción emitida y $1 por cada nivel de locomotora. Si no puede pagar, baja su ingreso $1 por cada $ pendiente; si queda por debajo de $0 es eliminado.'],
  reduction: ['Reducción de ingresos', 'Tabla: ingresos ≥50 → −10 · 41–49 → −8 · 31–40 → −6 · 21–30 → −4 · 11–20 → −2 · ≤10 → 0.'],
  growthroll: ['Crecimiento de mercancías', 'Se tiran los dados (uno por jugador). Cada resultado mueve cubos de esa columna del Panel de Mercancías a la ciudad con ese número (zona clara y luego oscura).'],
};
async function humanDecide() {
  const pd = G.pending, p = pd.p, pl = G.players[p];
  switch (pd.type) {
    case 'firstpay': {
      const can = pl.cash >= pd.fee;
      const txt = pd.stage === 0 ? 'Eres el primero en el orden de turno. Pagar $' + pd.fee + ' para ir primero; si no pagas, el otro jugador podrá pagarlos para ir primero él. Tienes $' + pl.cash + '.'
        : 'El primer jugador no ha pagado. ¿Pagas $' + pd.fee + ' para ir primero tú? Si tampoco pagas, irá primero el otro gratis. Tienes $' + pl.cash + '.';
      const b = [['No pagar', false]]; if (can) b.unshift(['Pagar $' + pd.fee, true]);
      const v = await ask(pl.name + ': ¿pagar para ir primero?', txt, b); return {pay: !!v};
    }
    case 'issue': {
      const btns = []; for (let n = 0; n <= pd.max; n++) btns.push([n === 0 ? 'Ninguna' : n + ' (+$' + 5 * n + ')', n]);
      const n = await ask(pl.name + ': emitir acciones', 'Cada acción da $5 ahora, pero cuesta $1 por turno y resta 3 PV al final. Tienes ' + pl.shares + '.', btns.slice(0, 16));
      return {n};
    }
    case 'bid': {
      return await new Promise(res => {
        let v = pd.min; const body = el('div', 'bid');
        const upd = () => { body.querySelector('b').textContent = '$' + v; };
        body.innerHTML = '<div>Puja actual: $' + pd.best + ' · Tu efectivo: $' + pl.cash + '</div><div class="stepper"><button>−</button><b></b><button>+</button></div>';
        const [m, pl_] = body.querySelectorAll('.stepper button'); m.onclick = () => { v = Math.max(pd.min, v - 1); upd(); }; pl_.onclick = () => { v = Math.min(pd.max, v + 1); upd(); };
        const b = [];
        if (pd.max >= pd.min) b.push(['Pujar', w => { w.remove(); res({bid: v}); }, 'primary']);
        if (pd.canPass) b.push(['Pasar (ficha)', w => { w.remove(); res({pass: true}); }]);
        b.push(['Retirarse', w => { w.remove(); res({drop: true}); }]);
        popup(pl.name + ': orden de turno', body, b); upd();
      });
    }
    case 'action': {
      const a = await ask(pl.name + ': elige acción', 'Cada acción solo puede elegirla un jugador.', pd.avail.map(x => [E.ACTION_NAMES[x], x]));
      return {action: a};
    }
    case 'urban': return await urbanUI(pd, pl);
    case 'build': return await buildUI(pd, pl);
    case 'move': return await moveUI(pd, pl);
    case 'choice': {
      const i = await ask(pl.name + ': ' + (pd.title || 'Decisión'), pd.prompt, pd.options.map(o => [o.label, o.id]));
      return {pick: i};
    }
    case 'production': {
      const labels = pd.boxes.map(i => { const b = G.display[i]; return [(b.sec === 'L' ? '☀' : '☾') + ' columna ' + b.col + ' (fila ' + (b.row + 1) + ')', i]; });
      const i = await ask(pl.name + ': Producción', 'Coloca el cubo <b style="color:' + GC[pd.cube] + '">' + CN[pd.cube] + '</b> en una casilla vacía del Panel de Mercancías.', labels);
      return {box: i};
    }
  }
}
async function urbanUI(pd, pl) {
  const t = await ask(pl.name + ': Urbanización', 'Puedes colocar una Ciudad Nueva sobre un pueblo (o pasar).', [['No urbanizar', null], ...pd.towns.map(h => [M.towns.get(h).name, h])]);
  if (t == null) return {skip: true};
  const l = await ask('Ciudad nueva', 'Elige la ficha de ciudad nueva:', pd.letters.map(x => [x + ' (' + CN[E.NEWCITY[x].color] + ')', x]));
  return {h: t, letter: l};
}
let buildResolve = null, buildCtx = null;
function buildUI(pd, pl) {
  return new Promise(res => {
    buildResolve = res; buildCtx = {pd, pl};
    const bar = $('#actbar'); bar.innerHTML = '<span>' + pl.name + ': toca un hexágono para construir · quedan ' + pd.left + ' fichas · $' + pl.cash + '</span>';
    const d = el('button', 'primary', 'Terminar construcción'); d.onclick = () => finishBuild({done: true}); bar.appendChild(d);
    if (G.cfg.specialLink && !G.B.special && pd.left > 0 && pl.cash >= G.cfg.specialLink.cost) { const s = el('button', '', 'Enlace ' + G.cfg.specialLink.a + ' – ' + G.cfg.specialLink.b + ' ($' + G.cfg.specialLink.cost + ')'); s.onclick = () => finishBuild({special: true}); bar.appendChild(s); }
    const u = el('button', '', 'Deshacer'); u.onclick = () => finishBuild({undo: true}); bar.appendChild(u); bar.style.display = 'flex';
    const An = E.analyze(G.B); const hs = new Set();
    const gen = AI.genBuild(G, pd.p); gen.cands.forEach(c => hs.add(c.h)); highlight([...hs], 0x66ff66); buildCtx.hs = hs; buildCtx.gen = gen;
  });
}
function finishBuild(a) { const r = buildResolve; buildResolve = null; $('#actbar').style.display = 'none'; highlight([]); r && r(a); }
async function onBuildTap(h) {
  const {gen, pl} = buildCtx; const opts = gen.cands.filter(c => c.h === h); if (!opts.length) return;
  const body = el('div', 'tgrid');
  opts.forEach(c => {
    const hx = {tile: c.tile, rot: c.rot, town: E.TILES[c.tile].kind === 'town', paths: E.TILES[c.tile].kind === 'town' ? [] : E.tilePaths(c.tile, c.rot).map(p => ({a: p[0], b: p[1], o: -1}))};
    const cv = tileCanvas(h, hx); cv.style.width = '84px'; const cell = el('button', 'tcell'); cell.appendChild(cv); cell.appendChild(el('div', '', '$' + c.cost + ' · ' + E.TILES[c.tile].name)); cell.onclick = () => { w.remove(); finishBuild({h, tile: c.tile, rot: c.rot}); }; body.appendChild(cell);
  });
  const w = popup(M.cells.get(h).t === 'town' ? 'Pueblo' : 'Construir aquí', body, [], {close: true});
}
async function moveUI(pd, pl) {
  const mv = G.enumerateMoves(pd.p); const links = mv.linksRef;
  const body = el('div', 'mlist'); const list = [];
  mv.forEach(m => { const f = G.M.cities.get(m.from) ? G.M.cities.get(m.from).name : (G.M.towns.get(m.from) ? G.M.towns.get(m.from).name : 'Ciudad ' + (G.B.newCity.get(m.from) || '')); const t = G.M.cities.get(m.to) ? G.M.cities.get(m.to).name : 'Ciudad ' + (G.B.newCity.get(m.to) || ''); const own = m.links.map(li => links[li].owner); list.push([ '<span class="cube" style="background:' + GC[m.color] + '"></span> ' + f + ' → ' + t + ' · ' + m.links.length + ' enl. · ingresa a: ' + own.map(o => o < 0 ? '—' : G.players[o].name.replace('Jugador ', 'J')).join(','), {from: m.from, color: m.color, to: m.to, links: m.links}, m]); });
  const btns = list.map(l => [l[0], l[1]]); if (pd.locoOk) btns.push(['⚙ Mejorar locomotora (renuncias a mover)', {loco: true}]); btns.push(['Pasar', {pass: true}]);
  const hs = new Set(); mv.forEach(m => { hs.add(m.from); hs.add(m.to); }); highlight([...hs], 0x66aaff);
  const a = await ask(pl.name + ': mover mercancía (ronda ' + pd.round + ')', 'Elige un movimiento:', btns.slice(0, 40)); highlight([]);
  return a;
}
let lastTap = {h: null, t: 0};
function tap(cx, cy) { const h = pickCell(cx, cy); if (h == null) return; const now = Date.now(); const dbl = lastTap.h === h && now - lastTap.t < 380; lastTap = {h, t: now}; if (dbl && !buildResolve) { hexDetail(h); return; } if (buildResolve) onBuildTap(h); else { const c = M.cells.get(h); const t = G.B.hex.get(h); const gs = G.goods.get(h); $('#info').textContent = (c.t === 'city' ? M.cities.get(h).name : c.t === 'town' ? M.towns.get(h).name : c.t) + (gs && gs.length ? ' · mercancías: ' + gs.map(x => CN[x]).join(', ') : '') + (t ? ' · ' + E.TILES[t.tile].name : ''); } }

// ---------- AI ----------
const LEVELS = {easy: {temp: 2.2, w: 'easy'}, medium: {temp: 1.0, w: 'medium'}, hard: {temp: 0.35, w: 'hard'}};
let curPol = null;
function lsKey() { return 'aos_w_' + level; }
function makeAIs(n) { const L = LEVELS[level]; let wj = D.weights[L.w] || D.weights.hard; if (L.w === 'hard' && D.weights.hard_solo && G && G.cfg && G.cfg.solo) wj = D.weights.hard_solo; try { const sv = localStorage.getItem(lsKey()); if (sv) wj = JSON.parse(sv); } catch (e) { }
  const pol = AI.Policy.fromJSON(wj, L.temp); curPol = pol; return Array.from({length: n}, () => { const a = new AI.AIPlayer(pol, {temp: L.temp}); a.rec = []; return a; }); }

// ---------- main loop ----------
async function run() {
  while (!G.over) {
    await processEvents(); const pd = G.pending; if (!pd) break; hud(); trackTurn();
    let a, r;
    if (pd.type === 'notice') { undoStack.length = 0; updTools(); const [t, b] = NOTICE[pd.phase]; await notice(t, b); a = {}; }
    else if (human.has(pd.p)) {
      pushUndo(pd); autoSave();
      a = await Promise.race([humanDecide(), new Promise(res => { undoRes = online ? null : res; })]);
      undoRes = null;
      if (a === 'UNDO') { doUndo(); continue; }
      if (SET.confirm && !(await confirmAct(pd, a))) { undoStack.pop(); updTools(); highlight([]); continue; }
    }
    else if (online) { undoStack.length = 0; updTools(); $('#info').textContent = '⏳ Esperando al rival…'; a = await online.next(); }
    else { undoStack.length = 0; updTools(); await sleep(pd.type === 'build' ? 260 / speed : 160 / speed); a = pols[pd.p].decide(G); }
    if (human.has(pd.p) && pd.type !== 'notice') clearTrail();
    if (online && human.has(pd.p) && pd.type !== 'notice') online.send({t: 'act', a});
    r = doAct(a);
    if (!r.ok) { if (human.has(pd.p)) { await notice('No válido', r.why || 'Acción no válida.'); if (pd.type === 'build') continue; } else if (pd.type === 'build') { if (!doAct({done: true}).ok) doAct({undo: true}); } else { doAct(fallback(pd)); } }
  }
  await processEvents(); endGame();
}
function endGame() {
  try { if (CUR) localStorage.setItem('aos_saves', JSON.stringify(loadSaves().filter(x => x.id !== CUR.id))); } catch (e) {}
  const s = G.scores().slice().sort((a, b) => b.vp - a.vp);
  const rows = s.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>' + r.name + (r.elim ? ' (eliminado)' : '') + '</td><td>' + r.income + '</td><td>' + r.track + '</td><td>' + r.shares + '</td><td><b>' + r.vp + '</b></td></tr>').join('');
  popup('Fin de la partida', '<table class="sc"><tr><th>#</th><th>Jugador</th><th>Ingreso</th><th>Vía</th><th>Acc.</th><th>PV</th></tr>' + rows + '</table><small>PV = 3×ingreso + enlaces completados − 3×acciones.</small>', [['Nueva partida', () => location.reload(), 'primary']]);
  learnFromGame();
}
function learnFromGame() { // aprendizaje REINFORCE en el navegador tras cada partida (se guarda en este dispositivo)
  try {
    const sc = G.scores(), nP = sc.length, v = sc.map(s => s.elim ? s.vp - 20 : s.vp), m = v.reduce((a, b) => a + b, 0) / nP;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / nP) + 8;
    const R = v.map((x, i) => 0.5 * (x - m) / sd + 0.5 * Math.max(-2, Math.min(2, x / 15)) + (sc[i].elim ? -0.3 : 0.3));
    const grad = {}, cn = {}; for (const t in AI.DIMS) grad[t] = new Float64Array(AI.DIMS[t]);
    pols.forEach((a, pi) => { if (!a || !a.rec) return; for (const d of a.rec) { const w = grad[d.type]; cn[d.type] = (cn[d.type] || 0) + 1; for (let k = 0; k < d.feats.length; k++) { const c = (k === d.i ? 1 : 0) - d.p[k]; if (c === 0) continue; const f = d.feats[k]; for (let j = 0; j < f.length; j++) w[j] += R[pi] * c * f[j]; } } });
    const LR = 0.02; for (const t in grad) { const n = Math.max(1, cn[t] || 1) / nP; for (let j = 0; j < grad[t].length; j++) curPol.W[t][j] += LR * grad[t][j] / n / Math.sqrt(nP); }
    localStorage.setItem(lsKey(), JSON.stringify(curPol.toJSON()));
  } catch (e) { }
}

let CUR = null, online = null;
function start(nP, nh, lv, sv, onl) {
  level = lv; human = new Set(onl ? [onl.me] : [...Array(nh).keys()]); online = onl || null;
  const sel = sv ? sv.cfg.sel : $('#mp').value, key = sel.split(':')[0], easyVar = sel.endsWith(':easy'); const raw = D.maps[key]; CURMAP = raw; MW = raw.mw; MH = raw.mh; raw.cfg = raw.cfg_hint ? raw.cfg_hint : raw.cfg || {}; M = E.loadMap(raw);
  M = require('rules.js').applyRules(M, key); if (easyVar) M.cfg.cityGoodsOf = () => 2;
  M.cfg = Object.assign({}, M.cfg, {pauseAuto: true});
  G = new E.Game(M, nP, {seed: window.AOS_SEED || undefined, names: Array.from({length: nP}, (_, i) => onl ? (human.has(i) ? 'Tú (J' + (i + 1) + ')' : 'Rival (J' + (i + 1) + ')') : human.has(i) ? 'Jugador ' + (i + 1) : 'IA ' + (i + 1))});
  if (sv) G.restoreState(deser(sv.state));
  if (onl) G.players.forEach((p, i) => { p.name = human.has(i) ? 'Tú (J' + (i + 1) + ')' : 'Rival (J' + (i + 1) + ')'; });
  if (onl && onl.host) onl.send({t: 'start', sel, state: ser({d: G.snapState().d, rs: G.rng.get(), ev: 0, lg: 0})});
  CUR = {id: sv ? sv.id : 'g' + Date.now(), cfg: {sel, nP, nh, lv}, name: sv ? sv.name : M.name + ' · ' + nP + 'J · ' + new Date().toLocaleString()};
  pols = makeAIs(nP); REC.turn = -1; REC.cur = REC.prev = null; undoStack.length = 0; evIdx = 0; $('#setup').style.display = 'none'; $('#game').style.display = 'block';
  initScene(); initTools(); refreshTiles(); hud(); run();
}
window.addEventListener('DOMContentLoaded', () => {
  const mp = $('#mp'); for (const m of D.meta) { const o = document.createElement('option'); o.value = m.key; o.textContent = m.name; mp.appendChild(o); }
  const fillPl = () => { const m = D.meta.find(x => x.key === mp.value); const np = $('#np'); np.innerHTML = ''; for (const n of m.players) { const o = document.createElement('option'); o.value = n; o.textContent = n; np.appendChild(o); } np.value = m.players.includes(3) ? 3 : m.players[0]; fillH(); };
  const fillH = () => { const n = +$('#np').value, h = $('#nh'); h.innerHTML = ''; for (let i = (n === 1 ? 1 : 0); i <= Math.min(n, 3); i++) { const o = document.createElement('option'); o.value = i; o.textContent = i; h.appendChild(o); } h.value = Math.min(1, n); };
  mp.onchange = fillPl; fillPl();
  $('#go').onclick = () => start(+$('#np').value, +$('#nh').value, $('#lv').value);
  $('#np').onchange = fillH; fillSaves(); $('#onl').onclick = onlineUI;
});



// ---------- settings & confirmation ----------
const SET = {confirm: false};
try { Object.assign(SET, JSON.parse(localStorage.getItem('aos_set') || '{}')); } catch (e) {}
function saveSet() { try { localStorage.setItem('aos_set', JSON.stringify(SET)); } catch (e) {} }
function hexName(h) { const c = M.cities.get(h) || M.towns.get(h); return c ? c.name : (G.B.newCity.get(h) ? 'Ciudad ' + G.B.newCity.get(h) : 'hex ' + h); }
function describeAct(pd, a) {
  if (a.skip) return 'No urbanizar.';
  switch (pd.type) {
    case 'firstpay': return a.pay ? 'Pagar $' + pd.fee + ' para ir primero.' : 'No pagar para ir primero.';
    case 'issue': return a.n ? 'Emitir ' + a.n + ' acción(es) y recibir $' + 5 * a.n + '.' : 'No emitir acciones.';
    case 'bid': return a.bid != null ? 'Pujar $' + a.bid + '.' : a.pass ? 'Pasar usando la ficha de pasar.' : 'Retirarte de la puja.';
    case 'action': return 'Elegir la acción «' + E.ACTION_NAMES[a.action] + '».';
    case 'urban': return 'Colocar la ciudad nueva ' + a.letter + ' sobre ' + hexName(a.h) + '.';
    case 'build': if (a.special) return 'Construir el enlace directo ' + G.cfg.specialLink.a + ' – ' + G.cfg.specialLink.b + ' por $' + G.cfg.specialLink.cost + '.'; if (a.done) return 'Terminar la construcción.'; if (a.undo) return 'Deshacer la última ficha colocada.'; return 'Colocar «' + (E.TILES[a.tile] ? E.TILES[a.tile].name : a.tile) + '» en ' + hexName(a.h) + '.';
    case 'move':
      if (a.pass) return 'Pasar sin mover mercancía.'; if (a.loco) return 'Mejorar la locomotora (renuncias a mover).';
      return 'Mover mercancía: ' + ((a.color ? CN[a.color] + ' ' : '') + 'de ' + hexName(a.from) + ' a ' + hexName(a.to)) + '.';
    case 'choice': { const o = pd.options.find(x => x.id === a.pick); return 'Elegir: ' + (o ? o.label : a.pick) + '.'; }
    case 'production': { const b = G.display[a.box]; return 'Colocar el cubo ' + CN[pd.cube] + ' en la columna ' + (b ? b.col : '?') + '.'; }
  }
  return 'Ejecutar la acción.';
}
async function confirmAct(pd, a) {
  const hs = a.h != null ? [a.h] : (a.from != null ? [a.from, a.to] : []); if (hs.length) highlight(hs, 0x66ffcc);
  const v = await ask('Confirmar acción', '<b>' + describeAct(pd, a) + '</b>', [['Confirmar', true, 'primary'], ['Cancelar', false]]);
  return v;
}
function openSettings() {
  const b = el('div', '', '<label style="display:block;margin:6px 0"><input type="checkbox" id="setconf"> Confirmar mis acciones (resumen con Confirmar / Cancelar antes de ejecutar)</label>');
  const w = popup('Ajustes', b, [['Cerrar', w => w.remove(), 'primary']]);
  const c = w.querySelector('#setconf'); c.checked = SET.confirm; c.onchange = () => { SET.confirm = c.checked; saveSet(); };
}


// ---------- double tap details ----------
const TERR = {plain: 'Llanura', river: 'Río', mountain: 'Montaña', lake: 'Lago', city: 'Ciudad', town: 'Pueblo', hill: 'Colina', sea: 'Mar'};
function hexDetail(h) {
  const c = M.cells.get(h), t = G.B.hex.get(h), gs = G.goods.get(h) || [];
  let nm = c.t === 'city' ? M.cities.get(h).name : c.t === 'town' ? M.towns.get(h).name : (TERR[c.t] || c.t);
  const nc = G.B.newCity.get(h); if (nc) nm = 'Ciudad nueva ' + nc + ' (' + CN[E.NEWCITY[nc].color] + ')';
  let b = '<div><b>' + nm + '</b> · terreno: ' + (TERR[c.t] || c.t) + '</div>';
  if (c.t === 'city' && M.cities.get(h).color) b += '<div>Color de la ciudad: ' + (CN[M.cities.get(h).color] || M.cities.get(h).color) + '</div>';
  if (t) {
    b += '<div>Ficha de vía: <b>' + E.TILES[t.tile].name + '</b> (rotación ' + t.rot + ')</div>';
    const ps = t.paths || []; if (ps.length) b += '<div>Tramos: ' + ps.map(p => 'lado ' + p.a + '–' + p.b + ' → ' + (p.o >= 0 && G.players[p.o] ? G.players[p.o].name : 'sin propietario')).join('<br>') + '</div>';
  } else b += '<div>Sin ficha de vía.</div>';
  b += '<div>Mercancías: ' + (gs.length ? gs.map(x => '<span class="cube" style="background:' + GC[x] + '"></span> ' + CN[x]).join(' · ') : 'ninguna') + '</div>';
  highlight([h], 0xffff66);
  popup('Ubicación', b, [], {close: true, onClose: () => highlight([])});
}
function playerDetail(id) {
  const p = G.players[id];
  const b = '<div><b>' + p.name + '</b> (' + p.color + ')</div><div>Efectivo $' + p.cash + ' · Ingresos ' + p.income + '</div><div>Acciones emitidas: ' + p.shares + ' · Locomotora: ' + p.loco + '</div><div>Acción elegida: ' + (p.action ? E.ACTION_NAMES[p.action] : '—') + '</div>' + (p.elim ? '<div>Eliminado por insolvencia</div>' : '');
  popup('Jugador', b, [], {close: true});
}
function zoomDisplay() {
  const w = popup('Panel de mercancías', '<div id="dzoom"></div>', [], {close: true}); const d = w.querySelector('#dzoom'); d.innerHTML = $('#disp').innerHTML; d.style.zoom = 2;
}
let lastUI = {k: '', t: 0};
document.addEventListener('pointerup', e => {
  if (!G || !e.target.closest) return; let k = '', fn = null;
  const pl = e.target.closest('#players .pl'); if (pl) { const i = [...$('#players').children].indexOf(pl); k = 'p' + i; fn = () => playerDetail(i); }
  else if (e.target.closest('#disp')) { k = 'd'; fn = zoomDisplay; }
  if (!fn) return; const now = Date.now();
  if (lastUI.k === k && now - lastUI.t < 400) { lastUI = {k: '', t: 0}; fn(); } else lastUI = {k, t: now};
});


// ---------- saved games ----------
function ser(v) { return JSON.stringify(v, (k, x) => x instanceof Map ? {__m: [...x]} : x instanceof Set ? {__s: [...x]} : x); }
function deser(t) { return JSON.parse(t, (k, x) => x && typeof x === 'object' && x.__m ? new Map(x.__m) : x && typeof x === 'object' && x.__s ? new Set(x.__s) : x); }
function loadSaves() { try { return JSON.parse(localStorage.getItem('aos_saves') || '[]'); } catch (e) { return []; } }
function autoSave() {
  if (!CUR || replaying || online) return;
  try {
    const sn = G.snapState(); const rec = {id: CUR.id, name: CUR.name, ts: Date.now(), cfg: CUR.cfg, turn: G.turn, state: ser(sn.d ? {d: sn.d, rs: sn.rs, ev: 0, lg: 0} : sn)};
    let l = loadSaves().filter(x => x.id !== rec.id); l.unshift(rec); l = l.slice(0, 8);
    while (true) { try { localStorage.setItem('aos_saves', JSON.stringify(l)); break; } catch (e) { if (l.length <= 1) break; l.pop(); } }
  } catch (e) { console.error(e); }
}
function fillSaves() {
  const box = $('#saves'); if (!box) return; const l = loadSaves(); box.innerHTML = '';
  if (!l.length) { box.style.display = 'none'; return; } box.style.display = 'block'; box.appendChild(el('label', '', 'Partidas guardadas'));
  l.forEach(sv => {
    const r = el('div', 'svrow'); r.appendChild(el('span', '', sv.name + ' · turno ' + sv.turn));
    const go = el('button', 'primary', 'Continuar'); go.onclick = () => start(sv.cfg.nP, sv.cfg.nh, sv.cfg.lv, sv);
    const del = el('button', '', '🗑'); del.onclick = () => { localStorage.setItem('aos_saves', JSON.stringify(loadSaves().filter(x => x.id !== sv.id))); fillSaves(); };
    r.appendChild(go); r.appendChild(del); box.appendChild(r);
  });
}


// ---------- online (WebRTC, sin servidor) ----------
const b64e = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))), b64d = t => JSON.parse(decodeURIComponent(escape(atob(t.trim()))));
function makeLink(me) {
  const L = {me, host: me === 0, q: [], waiters: [], pc: null, ch: null, ready: null, onstart: null};
  L.send = m => { try { if (!(L.ch && L.ch.readyState === 'open')) return; const t = JSON.stringify(m), n = Math.ceil(t.length / 12000) || 1; for (let i = 0; i < n; i++) L.ch.send(JSON.stringify({t: 'chunk', i, n, d: t.slice(i * 12000, (i + 1) * 12000)})); } catch (e) { console.error(e); } };
  L.buf = [];
  L.next = () => new Promise(r => { if (L.q.length) r(L.q.shift()); else L.waiters.push(r); });
  L.onmsg = ev => { let m = JSON.parse(ev.data); if (m.t === 'chunk') { L.buf.push(m.d); if (m.i < m.n - 1) return; m = JSON.parse(L.buf.join('')); L.buf = []; } if (m.t === 'act') { if (L.waiters.length) L.waiters.shift()(m.a); else L.q.push(m.a); } else if (m.t === 'start' && L.onstart) L.onstart(m); };
  L.pc = new RTCPeerConnection({iceServers: [{urls: 'stun:stun.l.google.com:19302'}]});
  L.ready = new Promise(r => { L.openRes = r; });
  L.setCh = ch => { L.ch = ch; ch.onmessage = L.onmsg; ch.onopen = () => L.openRes(); };
  L.gather = () => new Promise(res => { if (L.pc.iceGatheringState === 'complete') return res(); const f = () => { if (L.pc.iceGatheringState === 'complete') { L.pc.removeEventListener('icegatheringstatechange', f); res(); } }; L.pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 5000); });
  return L;
}
function onlineUI() {
  const body = el('div', 'onl', '<div>Juego directo entre dos navegadores, sin servidor. Hace falta pasar un código una vez (mensaje, WhatsApp…) y luego se juega en tiempo real. Ambos deben tener la partida abierta.</div>');
  const mapSel = el('select'); for (const m of D.meta) { if (m.players.indexOf(2) < 0 || m.key.indexOf(':') >= 0) continue; const o = document.createElement('option'); o.value = m.key; o.textContent = m.name; mapSel.appendChild(o); }
  const lab = el('label', '', 'Mapa (2 jugadores, si creas la partida)'); lab.style.display = 'block'; lab.style.marginTop = '8px';
  const hostB = el('button', 'primary', 'Crear partida'), joinB = el('button', '', 'Unirme a una partida');
  const row = el('div'); row.style.cssText = 'display:flex;gap:6px;margin-top:8px'; row.appendChild(hostB); row.appendChild(joinB);
  const area = el('div'); area.style.marginTop = '8px';
  body.appendChild(lab); body.appendChild(mapSel); body.appendChild(row); body.appendChild(area);
  const w = popup('🌐 Partida online', body, [], {close: true});
  const ta = (ph) => { const t = el('textarea'); t.rows = 4; t.placeholder = ph; t.style.cssText = 'width:100%;font-size:11px;margin-top:4px'; return t; };
  const cp = (t) => { const b = el('button', '', 'Copiar código'); b.onclick = () => { t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand('copy'); } b.textContent = 'Copiado ✓'; }; return b; };
  hostB.onclick = async () => {
    area.innerHTML = 'Generando código…'; const L = makeLink(0); L.setCh(L.pc.createDataChannel('aos'));
    await L.pc.setLocalDescription(await L.pc.createOffer()); await L.gather();
    area.innerHTML = '<div><b>1.</b> Envía este código a tu rival:</div>'; const t1 = ta(''); t1.value = b64e(L.pc.localDescription); t1.readOnly = true; area.appendChild(t1); area.appendChild(cp(t1));
    area.appendChild(el('div', '', '<b>2.</b> Pega aquí su código de respuesta:')); const t2 = ta('Código de respuesta'); area.appendChild(t2);
    const go = el('button', 'primary', 'Conectar'); area.appendChild(go); const st = el('div', '', ''); area.appendChild(st);
    go.onclick = async () => { try { await L.pc.setRemoteDescription(b64d(t2.value)); st.textContent = 'Conectando…'; await Promise.race([L.ready, new Promise((_, r) => setTimeout(r, 25000))]); w.remove(); $('#mp').value = mapSel.value; start(2, 2, 'medium', null, L); } catch (e) { st.textContent = 'No se pudo conectar: ' + e; } };
    L.sel = mapSel.value; mapSel.onchange = () => { L.sel = mapSel.value; };
    L.pc.__L = L; window.__hostSel = () => mapSel.value;
  };
  joinB.onclick = () => {
    area.innerHTML = '<div><b>1.</b> Pega el código que te envió el anfitrión:</div>'; const t1 = ta('Código de la partida'); area.appendChild(t1);
    const go = el('button', 'primary', 'Generar respuesta'); area.appendChild(go); const out = el('div'); area.appendChild(out);
    go.onclick = async () => {
      try {
        const L = makeLink(1); L.pc.ondatachannel = e => L.setCh(e.channel);
        await L.pc.setRemoteDescription(b64d(t1.value)); await L.pc.setLocalDescription(await L.pc.createAnswer()); await L.gather();
        out.innerHTML = '<div><b>2.</b> Envía este código al anfitrión y espera:</div>'; const t2 = ta(''); t2.value = b64e(L.pc.localDescription); t2.readOnly = true; out.appendChild(t2); out.appendChild(cp(t2));
        const st = el('div', '', 'Esperando al anfitrión…'); out.appendChild(st);
        L.onstart = m => { w.remove(); $('#mp').value = m.sel; start(2, 2, 'medium', {cfg: {sel: m.sel, nP: 2, nh: 2, lv: 'medium'}, state: m.state, id: 'online', name: 'online'}, L); };
      } catch (e) { out.textContent = 'Código no válido: ' + e; }
    };
  };
}

// ---------- tools bar ----------
function initTools() {
  const t = $('#tools'); t.innerHTML = '';
  const mk = (id, txt, fn, title) => { const b = el('button', '', txt); b.id = id; b.title = title || ''; b.onclick = fn; t.appendChild(b); return b; };
  mk('tvid', '⏪ Repetir', replay, 'Ver de nuevo el turno anterior del rival');
  mk('tundo', '↶ Deshacer', () => { if (undoStack.length >= 2 && undoRes && !replaying) undoRes('UNDO'); }, 'Deshacer acciones de tu turno (hasta antes de un evento aleatorio)').disabled = true;
  mk('tspd', '⏱ x1', () => { speed = speed === 1 ? 0.5 : 1; $('#tspd').textContent = speed === 1 ? '⏱ x1' : '⏱ x½'; }, 'Velocidad de la IA y de la repetición');
  mk('tcam', '🎥 Cámara', () => { guideOn = !guideOn; $('#tcam').style.opacity = guideOn ? 1 : .5; }, 'La cámara sigue a la IA');
  mk('tvis', '👁 Fichas', () => { piecesOn = !piecesOn; $('#tvis').style.opacity = piecesOn ? 1 : .5; applyVis(); draw(); }, 'Ver el mapa sin fichas / con fichas');
  mk('tset', '⚙ Ajustes', openSettings, 'Ajustes');
  mk('tpdf', '📖 Reglas', openPdfViewer, 'Reglamentos y ayudas en PDF');
}
// ---------- PDF viewer ----------
let pdfLib = null, pdfDocs = {}, pdfText = {};
function b64ToU8(b) { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function norm(x) { return x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
async function getPdf(i) {
  if (!pdfLib) {
    pdfLib = window.pdfjsLib; const w = document.getElementById('pdfworker');
    pdfLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([w.textContent], {type: 'text/javascript'}));
  }
  if (!pdfDocs[i]) pdfDocs[i] = await pdfLib.getDocument({data: b64ToU8(D.pdfs[i].b64)}).promise;
  return pdfDocs[i];
}
async function pageItems(i, n) {
  const k = i + ':' + n; if (pdfText[k]) return pdfText[k];
  const pg = await (await getPdf(i)).getPage(n); const tc = await pg.getTextContent();
  return pdfText[k] = tc.items.filter(it => it.str !== undefined);
}
function openPdfViewer() {
  if (document.getElementById('pdfv')) return;
  if (!D.pdfs || !D.pdfs.length) { notice('Reglas', 'No hay PDFs incluidos.'); return; }
  const v = el('div', ''); v.id = 'pdfv';
  const sel = el('select'); D.pdfs.forEach((p, i) => { const o = document.createElement('option'); o.value = i; o.textContent = p.name; sel.appendChild(o); });
  const q = el('input'); q.type = 'search'; q.placeholder = 'Buscar palabra…';
  const go = el('button', 'primary', 'Buscar'), all = el('label', 'pall', '<input type="checkbox" id="pall"> todos'), x = el('button', '', '✕');
  const head = el('div', 'pvh'); [sel, q, go, all, x].forEach(n => head.appendChild(n));
  const res = el('div', 'pvr'), pages = el('div', 'pvp'); const st = el('div', 'pvs', '');
  v.appendChild(head); v.appendChild(st); v.appendChild(res); v.appendChild(pages); document.body.appendChild(v);
  x.onclick = () => v.remove();
  let cur = -1, vps = {}, hl = null;
  async function load(i, scrollTo) {
    if (cur !== i) {
      cur = i; pages.innerHTML = ''; vps = {}; st.textContent = 'Cargando…';
      const doc = await getPdf(i); const wpx = Math.min(pages.clientWidth - 8 || 600, 1000);
      for (let n = 1; n <= doc.numPages; n++) {
        const pg = await doc.getPage(n); const v1 = pg.getViewport({scale: 1}); const sc = wpx / v1.width, dpr = Math.min(2, window.devicePixelRatio || 1);
        const vp = pg.getViewport({scale: sc});
        const box = el('div', 'pvpg'); box.id = 'pvpg' + n; box.style.width = vp.width + 'px'; box.style.height = vp.height + 'px';
        const cv = document.createElement('canvas'); cv.width = vp.width * dpr; cv.height = vp.height * dpr; cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px';
        box.appendChild(cv); pages.appendChild(box); vps[n] = vp;
        pg.render({canvasContext: cv.getContext('2d'), viewport: pg.getViewport({scale: sc * dpr})});
      }
      st.textContent = doc.numPages + ' páginas';
    }
    if (scrollTo) { const b = document.getElementById('pvpg' + scrollTo); if (b) pages.scrollTop = b.offsetTop - 4; }
  }
  async function mark(i, n, from, to) {
    pages.querySelectorAll('.pvhl').forEach(e => e.remove());
    const box = document.getElementById('pvpg' + n), vp = vps[n]; if (!box || !vp) return;
    const items = await pageItems(i, n); let pos = 0;
    for (const it of items) {
      const len = it.str.length, a = Math.max(from, pos), b = Math.min(to, pos + len);
      if (b > a && len) {
        const tx = pdfLib.Util.transform(vp.transform, it.transform); const wI = it.width * vp.scale, hI = Math.hypot(tx[2], tx[3]);
        const r = el('div', 'pvhl'); r.style.left = (tx[4] + wI * (a - pos) / len) + 'px'; r.style.top = (tx[5] - hI) + 'px'; r.style.width = (wI * (b - a) / len) + 'px'; r.style.height = hI * 1.15 + 'px'; box.appendChild(r);
      }
      pos += len + 1;
    }
  }
  async function search() {
    const term = norm(q.value.trim()); res.innerHTML = ''; if (!term) { res.style.display = 'none'; return; }
    res.style.display = 'block'; res.textContent = 'Buscando…'; const out = [];
    const idxs = document.getElementById('pall').checked ? D.pdfs.map((_, i) => i) : [+sel.value];
    for (const i of idxs) {
      const doc = await getPdf(i);
      for (let n = 1; n <= doc.numPages; n++) {
        const items = await pageItems(i, n); const txt = items.map(t => t.str).join(' '); const nt = norm(txt); let p = 0, c = 0;
        while ((p = nt.indexOf(term, p)) >= 0 && c < 30) { out.push({i, n, p, snip: txt.slice(Math.max(0, p - 40), p + term.length + 60)}); p += term.length; c++; }
      }
    }
    res.innerHTML = ''; res.appendChild(el('div', 'pvc', out.length + ' resultado(s)'));
    out.slice(0, 200).forEach(o => {
      const b = el('button', 'pvres', '<b>' + D.pdfs[o.i].name.slice(0, 22) + '… p.' + o.n + '</b> ' + o.snip.replace(/</g, '&lt;'));
      b.onclick = async () => { if (+sel.value !== o.i) sel.value = o.i; await load(o.i, o.n); await mark(o.i, o.n, o.p, o.p + term.length); res.style.display = 'none'; };
      res.appendChild(b);
    });
  }
  sel.onchange = () => load(+sel.value); go.onclick = search; q.onkeydown = e => { if (e.key === 'Enter') search(); };
  setTimeout(() => load(0), 30);
}

window.__aos={tapBuild:()=>{ if(!buildCtx||!buildResolve) return false; const h=[...buildCtx.hs][0]; if(h==null) return false; onBuildTap(h); return true; },G:()=>G};
