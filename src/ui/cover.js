// Carátula del menú: piezas del propio juego (losetas hexagonales, vía, cubos de mercancía y locomotora) girando sobre una plataforma.
(function(){
  const cv=document.getElementById('cover'); if(!cv||!window.THREE) return;
  const T=window.THREE; let ren; try{ ren=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); }catch(e){ return; }
  ren.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  const sc=new T.Scene(); const cam=new T.PerspectiveCamera(32,1,0.1,100);
  sc.add(new T.HemisphereLight(0xffe2b8,0x3a2a4a,0.9));
  const d=new T.DirectionalLight(0xffb866,1.1); d.position.set(4,7,3); sc.add(d);
  const bl=new T.DirectionalLight(0x6f8fd8,0.5); bl.position.set(-5,3,-4); sc.add(bl);
  const g=new T.Group(); sc.add(g);
  const plat=new T.Mesh(new T.CylinderGeometry(3.3,3.4,0.25,64),new T.MeshStandardMaterial({color:0x3a2840,roughness:0.8}));
  plat.position.y=-0.2; g.add(plat);
  const rim=new T.Mesh(new T.TorusGeometry(3.35,0.06,8,96),new T.MeshStandardMaterial({color:0xe0a94a,metalness:0.6,roughness:0.35}));
  rim.rotation.x=Math.PI/2; rim.position.y=-0.07; g.add(rim);
  const hexGeo=new T.CylinderGeometry(1,1,0.18,6);
  const cols=[0x6a9a55,0x7aa860,0x86a458,0x5f8f5a,0xa58a58,0x6a9a55,0x7aa860];
  const pos=[[0,0],[1.75,1.0],[0,2.0],[-1.75,1.0],[-1.75,-1.0],[0,-2.0],[1.75,-1.0]];
  const tiles=[];
  pos.forEach((p,i)=>{ const m=new T.Mesh(hexGeo,new T.MeshStandardMaterial({color:cols[i],roughness:0.85})); m.position.set(p[0],0.0,p[1]); m.scale.set(0.93,1,0.93); g.add(m); tiles.push(m); });
  // vía: tubos entre centros de losetas
  const railM=new T.MeshStandardMaterial({color:0x2b2024,roughness:0.6});
  const path=[[0,-2.0],[0,0],[1.75,1.0],[0,2.0]];
  const pts=path.map(p=>new T.Vector3(p[0],0.16,p[1]));
  const curve=new T.CatmullRomCurve3(pts,false,'catmullrom',0.4);
  g.add(new T.Mesh(new T.TubeGeometry(curve,60,0.11,8,false),railM));
  const tie=new T.BoxGeometry(0.5,0.05,0.1);
  for(let i=0;i<22;i++){ const t=i/21; const p=curve.getPoint(t),tg=curve.getTangent(t); const m=new T.Mesh(tie,new T.MeshStandardMaterial({color:0x8a6a44})); m.position.set(p.x,0.1,p.z); m.rotation.y=-Math.atan2(tg.z,tg.x)+Math.PI/2*0; g.add(m); m.rotation.y=Math.atan2(-tg.z,tg.x); }
  // ciudades (cilindros de colores) y cubos de mercancía
  const cc={r:0xd6453d,b:0x3d6fd6,p:0x8a4fc0,y:0xe8c93a,k:0x2a2a2e};
  function city(x,z,c){ const m=new T.Mesh(new T.CylinderGeometry(0.42,0.46,0.22,24),new T.MeshStandardMaterial({color:cc[c],roughness:0.5})); m.position.set(x,0.2,z); g.add(m); return m; }
  city(0,-2.0,'r'); city(0,2.0,'b'); city(-1.75,-1.0,'y'); city(1.75,-1.0,'p');
  const cubes=[]; function cube(x,z,c,dy){ const m=new T.Mesh(new T.BoxGeometry(0.22,0.22,0.22),new T.MeshStandardMaterial({color:cc[c],roughness:0.4})); m.position.set(x,0.42+(dy||0),z); m.rotation.y=Math.random()*3; g.add(m); cubes.push(m); }
  cube(-0.12,-2.0,'b'); cube(0.14,-2.0,'y',0.0); cube(0,2.0,'r'); cube(0.14,2.05,'p'); cube(-1.75,-1.0,'r'); cube(1.75,-1.0,'k');
  // locomotora sencilla que recorre la vía
  const loco=new T.Group(); const body=new T.Mesh(new T.BoxGeometry(0.55,0.28,0.26),new T.MeshStandardMaterial({color:0xc2412d,roughness:0.5})); body.position.y=0.18; loco.add(body);
  const boiler=new T.Mesh(new T.CylinderGeometry(0.13,0.13,0.4,16),new T.MeshStandardMaterial({color:0x2b2b30,roughness:0.4})); boiler.rotation.z=Math.PI/2; boiler.position.set(0.3,0.26,0); loco.add(boiler);
  const chim=new T.Mesh(new T.CylinderGeometry(0.05,0.07,0.16,12),new T.MeshStandardMaterial({color:0xe0a94a,metalness:0.5,roughness:0.4})); chim.position.set(0.38,0.46,0); loco.add(chim);
  g.add(loco);
  let run=true, t0=performance.now();
  function size(){ const r=cv.getBoundingClientRect(); const w=Math.max(10,r.width),h=Math.max(10,r.height); ren.setSize(w,h,false); cam.aspect=w/h; const far=w/h<1.4?15.5:11.5; cam.position.set(0,far*0.62,far*0.78); cam.lookAt(0,0.2,0); cam.updateProjectionMatrix(); }
  window.addEventListener('resize',size); size();
  function loop(){ requestAnimationFrame(loop); const m=document.getElementById('setup'); if(!m||m.style.display==='none') { run=false; return; } run=true; if(cv.clientWidth&&Math.abs(cam.aspect-cv.clientWidth/cv.clientHeight)>0.01) size();
    const t=(performance.now()-t0)/1000; g.rotation.y=t*0.25; const u=(t*0.08)%1; const p=curve.getPoint(u),tg=curve.getTangent(u); loco.position.set(p.x,0.1,p.z); loco.rotation.y=Math.atan2(-tg.z,tg.x);
    cubes.forEach((c,i)=>{ c.position.y=0.42+Math.sin(t*1.6+i)*0.03; });
    ren.render(sc,cam); }
  loop();
})();
