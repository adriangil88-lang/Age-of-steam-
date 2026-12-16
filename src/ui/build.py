import base64,json,io,re,sys
from PIL import Image
W='/home/claude/aos_work/'
mods={}
for n in ['engine1','engine2','engine3','ai','rules']:
    mods[n+'.js']=open(W+n+'.js').read()
bundle='const __M={},__C={};const __D={'+','.join('"%s":function(module,exports,require){%s\n}'%(k,v) for k,v in mods.items())+'};\nfunction require(n){n=n.replace("./","");if(__C[n])return __C[n].exports;const m={exports:{}};__C[n]=m;__D[n](m,m.exports,require);return m.exports;}\n'
import os
A='/home/claude/aos_dl/assets/'
def fn(i): return A+[f for f in os.listdir(A) if f.startswith(i)][0]
q=int(sys.argv[1]) if len(sys.argv)>1 else 1800
def prep(imgid,rot):
    im=Image.open(fn(imgid)).convert('RGB')
    if rot==90: im=im.transpose(Image.ROTATE_90)
    W0,H0=im.size; s=q/max(W0,H0); im=im.resize((round(W0*s),round(H0*s)),Image.LANCZOS)
    b=io.BytesIO();im.save(b,'JPEG',quality=82);return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode(),W0,H0

wts=json.load(open(W+'weights.json'))
try: we=json.load(open(W+'weights_easy.json'))
except: we=wts
try: wm=json.load(open(W+'weights_medium.json'))
except: wm=wts
KEYS=[('rustbelt','Rust Belt',[2,3,4,5,6]),('southern','Southern US',[2,3,4,5,6]),('western','Western US',[2,3,4,5,6]),('germany','Alemania',[2,3,4,5,6]),('france','Francia',[2,3,4,5,6]),('poland','Polonia',[2,3,4,5,6]),('hungary','Hungría',[2,3,4,5,6]),('finland','Finlandia',[2,3,4,5,6]),('barbados','Barbados (solitario)',[1]),('barbados:easy','Barbados (solitario, variante fácil)',[1]),('stlucia','Santa Lucía',[2])]
maps={};meta=[]
for k,nm,pl in KEYS:
    if ':' in k:
        meta.append({'key':k,'name':nm,'players':pl}); continue
    d=json.load(open(W+k+'.json')); img,w,h=prep(d['img'],d.get('rot',0)); d['mapimg']=img; d['mw']=w if d.get('rot',0)==0 else h; d['mh']=h if d.get('rot',0)==0 else w
    maps[k]=d; meta.append({'key':k,'name':nm,'players':pl})
PD=[('1004807188471519048','Reglamento base · Age of Steam Deluxe Edition'),('1004807188471527229','Reglas adicionales · Suiza / Nueva Inglaterra / Pittsburgh'),('1004807188471528079','Reglas adicionales · Francia / Polonia / Hungría / Finlandia')]
pdfs=[{'name':n,'b64':base64.b64encode(open('/home/claude/aos_dl/%s.pdf'%i,'rb').read()).decode()} for i,n in PD]
data={'maps':maps,'pdfs':pdfs,'meta':meta,'frdiff':json.load(open(W+'fr_diff.json')),'weights':{'easy':we,'medium':wm,'hard':wts,'hard_solo':json.load(open(W+'weights_solo.json'))}}
pdfjs=open('/home/claude/aos_ui/node_modules/pdfjs-dist/build/pdf.min.js').read()
pdfw=open('/home/claude/aos_ui/node_modules/pdfjs-dist/build/pdf.worker.min.js').read().replace('</script','<\\/script')
three=open('/home/claude/aos_ui/node_modules/three/build/three.min.js').read()
html=f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Age of Steam"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#2c1f33"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>Age of Steam Deluxe</title><style>{open('style.css').read()}</style></head><body>
<div id="setup"><canvas id="cover"></canvas><div class="cv-shade"></div><div class="cv-title"><div class="eyebrow">Edición Deluxe</div><h1>AGE OF <span>STEAM</span></h1><div class="sub">☕ ferrocarriles, mercancías y buena compañía</div></div><div class="box cozy"><div id="saves"></div><label>Mapa</label><select id="mp"></select><label>Jugadores</label><select id="np"><option>2</option><option selected>3</option><option>4</option><option>5</option><option>6</option></select><label>Humanos</label><select id="nh"><option>0</option><option selected>1</option><option>2</option><option>3</option></select><label>Dificultad IA</label><select id="lv"><option value="easy">Fácil</option><option value="medium" selected>Medio</option><option value="hard">Difícil</option></select><button id="go">▶ Empezar la partida</button><details><summary>🌐 Jugar online</summary><button id="onl" class="sec">🌐 Partida online (2 jugadores)</button></details></div></div>
<div id="game"><canvas id="cv"></canvas><div id="top"></div><div id="players"></div><div id="disp"></div><div id="log"></div><div id="info">Arrastra: mover · rueda/pellizco: zoom · Mayús+arrastrar: girar</div><div id="tools"></div><div id="actbar"></div></div><div id="popups"></div>
<script>{three}</script><script>{pdfjs}</script><script id="pdfworker" type="text/plain">{pdfw}</script><script>window.AOS_DATA={json.dumps(data)};window.AOS_FRDIFF=window.AOS_DATA.frdiff;</script><script>{bundle}{open('app.js').read()}</script><script>{open('cover.js').read()}</script><script>{open('polish.js').read()}</script><script>{open('polish2.js').read()}</script><script>{open('pwa.js').read()}</script></body></html>'''
open('/home/claude/aos_ui/aos.html','w').write(html)
print(len(html)/1e6,'MB')
